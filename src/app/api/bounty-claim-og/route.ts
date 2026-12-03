import { ImageResponse } from 'next/server';
import { createElement } from 'react';
import { NextRequest } from 'next/server';
import { isIP } from 'node:net';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import prisma from 'prisma/prisma';
import { chains } from '@/utils/config';
import { resolveHumanReadableNames } from '@/utils/web3';
import { generateMetadataForBounty } from '@/utils/generateMetadata';
import BountyClaimPreviewCard from '@/components/og/BountyClaimPreviewCard';
import type { BountyPreviewData } from '@/components/og/BountyPreviewCard';
import type { ChainId, Netname } from '@/utils/types';

export const runtime = 'nodejs';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_JSON_BYTES = 512 * 1024;
const CACHE_CONTROL = 'public, s-maxage=3600, stale-while-revalidate=86400';
const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || 'https://poidh.xyz').replace(/\/$/, '');

let fontPromise: Promise<ArrayBuffer> | null = null;

function loadFont(): Promise<ArrayBuffer> {
  if (!fontPromise) {
    fontPromise = readFile(
      join(process.cwd(), 'public', 'fonts', 'GeistMono-Regular.ttf')
    )
      .then((data) => Uint8Array.from(data).buffer as ArrayBuffer)
      .catch((error) => {
        fontPromise = null;
        throw error;
      });
  }

  return fontPromise;
}

// Claim images may be hosted externally. Reject obvious local/internal URLs,
// credentials, non-HTTPS schemes, IP literals, and redirects before fetching.
function publicHttpsUrl(value: string, base?: string): string | null {
  const trimmed = value.trim();
  const input = trimmed.startsWith('ipfs://')
    ? `https://gateway.pinata.cloud/ipfs/${trimmed.slice(7)}`
    : trimmed;

  try {
    const url = new URL(input, base);
    const hostname = url.hostname.toLowerCase();
    if (
      url.protocol !== 'https:' ||
      (url.port && url.port !== '443') ||
      url.username ||
      url.password ||
      !hostname.includes('.') ||
      isIP(hostname) !== 0 ||
      hostname === 'localhost' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal')
    ) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

async function fetchBounded(url: string, maxBytes: number) {
  const response = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
    headers: {
      Accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif,application/json',
    },
  });

  if (!response.ok || !response.body) return null;
  const announcedLength = Number(response.headers.get('content-length'));
  if (announcedLength > maxBytes) return null;

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }

  return {
    bytes: Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))),
    contentType: (response.headers.get('content-type') ?? '').toLowerCase(),
  };
}

function supportedMime(bytes: Buffer): string | null {
  if (
    bytes.length >= 8 &&
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  ) return 'image/png';
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 12 &&
    bytes.toString('ascii', 0, 4) === 'RIFF' &&
    bytes.toString('ascii', 8, 12) === 'WEBP'
  ) return 'image/webp';
  if (bytes.length >= 6 && ['GIF87a', 'GIF89a'].includes(bytes.toString('ascii', 0, 6))) {
    return 'image/gif';
  }
  return null;
}

async function resolveImage(rawUri: string): Promise<{ src: string; mime: string; bytes: Buffer } | null> {
  const url = publicHttpsUrl(rawUri);
  if (!url) return null;

  try {
    let response = await fetchBounded(url, MAX_IMAGE_BYTES);
    if (!response) return null;

    let mime = supportedMime(response.bytes);
    if (!mime && (response.contentType.includes('json') || response.bytes.length <= MAX_JSON_BYTES)) {
      try {
        const json = JSON.parse(response.bytes.toString('utf8')) as { image?: unknown };
        if (typeof json.image !== 'string' || !json.image.trim()) return null;
        const nestedUrl = publicHttpsUrl(json.image, url);
        if (!nestedUrl) return null;
        response = await fetchBounded(nestedUrl, MAX_IMAGE_BYTES);
        if (!response) return null;
        mime = supportedMime(response.bytes);
      } catch {
        return null;
      }
    }

    if (!mime) return null;
    return {
      src: `data:${mime};base64,${response.bytes.toString('base64')}`,
      mime,
      bytes: response.bytes,
    };
  } catch {
    return null;
  }
}

// Match getGenerativePlaceholderImageUrl in ClaimMediaParts.tsx.
// That module is client-only; keep this server-side equivalent dependency-free.
function getClaimPlaceholderImage(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
    hash |= 0;
  }
  hash = Math.abs(hash);

  const palette = ['#F45B5B', '#FFD166', '#118AB2', '#7B61FF', '#06D6A0', '#F4A261'];
  const background = palette[hash % palette.length];
  const accent1 = palette[(hash + 2) % palette.length];
  const accent2 = palette[(hash + 4) % palette.length];
  const vx = (28 + ((hash >> 2) % 38)) * 4;
  const hy = (30 + ((hash >> 4) % 36)) * 4;
  const sx = (8 + ((hash >> 6) % 58)) * 4;
  const sy = (8 + ((hash >> 8) % 58)) * 4;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
    <rect width="400" height="400" fill="${background}"/>
    <rect x="${vx}" y="0" width="4" height="400" fill="#102A43"/>
    <rect x="0" y="${hy}" width="400" height="4" fill="#102A43"/>
    <rect x="${vx}" y="0" width="${400 - vx}" height="${hy}" fill="${accent1}"/>
    <rect x="${sx}" y="${sy}" width="96" height="96" fill="#102A43"/>
    <rect x="${sx + 4}" y="${sy + 4}" width="88" height="88" fill="${accent2}"/>
  </svg>`;

  // Inline trusted, locally generated SVG; no additional network request.
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

function metadataImageUrl(images: unknown): string | null {
  const first = Array.isArray(images) ? images[0] : images;
  if (typeof first === 'string') return first;
  if (first instanceof URL) return first.toString();
  if (first && typeof first === 'object' && 'url' in first) {
    const url = first.url;
    if (typeof url === 'string') return url;
    if (url instanceof URL) return url.toString();
  }
  return null;
}


/**
 * This is the existing bounty OG name-resolution order, applied to
 * one claimant address instead of a list of contributor addresses.
 * Farcaster username -> ENS/.wei/etc -> shortened wallet.
 */
async function loadClaimantProfile(address: string): Promise<{
  label: string;
  pfpUrl: string | null;
}> {
  const fallbackLabel = `${address.slice(0, 6)}...${address.slice(-4)}`;
  let farcasterTag: string | null = null;
  let farcasterPfpUrl: string | null = null;

  // Same neynar.usersData endpoint and response fields as /api/og/bounty.
  try {
    const response = await fetch(
      `${APP_URL}/api/trpc/neynar.usersData?input=${encodeURIComponent(
        JSON.stringify({ json: { addresses: [address] } })
      )}`,
      { next: { revalidate: 300 } }
    );
    if (response.ok) {
      const json = await response.json();
      const users: Array<{
        address: string;
        farcasterTag: string | null;
        pfpUrl: string | null;
      }> = json?.result?.data?.json ?? [];

      const user = Array.isArray(users)
        ? users.find(
            (entry) =>
              typeof entry?.address === 'string' &&
              entry.address.toLowerCase() === address.toLowerCase()
          )
        : undefined;
      if (user) {
        farcasterTag =
          typeof user.farcasterTag === 'string' && user.farcasterTag.length > 0
            ? user.farcasterTag
            : null;
        farcasterPfpUrl =
          typeof user.pfpUrl === 'string' && user.pfpUrl.length > 0
            ? user.pfpUrl
            : null;
      }
    }
  } catch {
    // Non-fatal, like the existing bounty OG Farcaster lookup.
  }

  // Match BountyPreviewCard's resolveHumanReadableNames fallback.
  let resolvedName: string | null = null;
  if (!farcasterTag) {
    try {
      const names = await resolveHumanReadableNames([address]);
      const match = names?.[address];
      resolvedName = typeof match === 'string' && match.length > 0 ? match : null;
    } catch {
      // A name-service outage must not break claim image generation.
    }
  }

  // Keep the OG renderer from depending on a third-party avatar fetch.
  const avatar = farcasterPfpUrl ? await resolveImage(farcasterPfpUrl) : null;
  return {
    label: farcasterTag ?? resolvedName ?? fallbackLabel,
    pfpUrl: avatar?.src ?? null,
  };
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const netname = url.searchParams.get('netname');
  const rawBounty = url.searchParams.get('bounty') ?? '';
  const rawClaim = url.searchParams.get('claim') ?? '';
  const imageFormat = url.searchParams.get('imageFormat') === 'preview' ? 'preview' : 'og';

  if (
    !netname ||
    !Object.prototype.hasOwnProperty.call(chains, netname) ||
    !/^\d{1,12}$/.test(rawBounty) ||
    !/^[1-9]\d{0,11}$/.test(rawClaim)
  ) {
    return new Response('Invalid claim URL', { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const bountyId = Number(rawBounty);
  const claimId = Number(rawClaim);
  const net = netname as Netname;
  const chain = chains[net];
  if (!Number.isSafeInteger(bountyId) || !Number.isSafeInteger(claimId)) {
    return new Response('Invalid claim ID', { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  try {
    const claim = await prisma.claims.findFirst({
      where: {
        id: claimId,
        bountyId,
        chainId: chain.id,
        ban: { none: {} },
      },
      select: {
        id: true,
        url: true,
        title: true,
        issuer: true,
      },
    });

    if (!claim) {
      return new Response('Claim not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
    }

    // This is the exact data source used by the ordinary bounty OG card.
    // Parsing the generated URL preserves the same title, reward and USD rate.
    const metadata = await generateMetadataForBounty({
      params: { id: String(bountyId), netname: net },
    });
    const defaultOgUrl = metadataImageUrl(metadata.openGraph?.images);
    if (!defaultOgUrl) {
      return new Response('Bounty metadata unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }

    const defaultImageUrl = new URL(defaultOgUrl, APP_URL);
    if (defaultImageUrl.origin !== new URL(APP_URL).origin ||
        defaultImageUrl.pathname !== '/api/og/bounty') {
      return new Response('Bounty OG image unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }

    const input = defaultImageUrl.searchParams;
    const title = input.get('title');
    const amount = input.get('amount');
    const currencyRate = Number(input.get('currencyRate'));
    if (!title || !amount || !Number.isFinite(currencyRate)) {
      return new Response('Bounty preview data unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }

    const bountyData: BountyPreviewData = {
      title,
      amount,
      chainId: chain.id as ChainId,
      currencyRate,
      participants: [],
    };

    const claimImage = typeof claim.url === 'string' && claim.url.trim()
      ? await resolveImage(claim.url)
      : null;

    // Use the same seed as the homepage claim carousel. Missing, invalid,
    // unavailable or unsupported media still gets its own claim-specific card.
    const placeholderSeed = `${chain.id}-${claim.id}-${claim.issuer}`;
    const claimImageSrc = claimImage?.src ?? getClaimPlaceholderImage(placeholderSeed);

    const isPreview = imageFormat === 'preview';
    const [fontData, claimantProfile] = await Promise.all([
      loadFont(),
      loadClaimantProfile(claim.issuer),
    ]);

    return new ImageResponse(
      createElement(BountyClaimPreviewCard, {
        bountyData,
        claimImage: claimImageSrc,
        claimTitle: claim.title,
        claimId: claim.id,
        claimantAddress: claim.issuer,
        claimantPfpUrl: claimantProfile.pfpUrl,
        claimantLabel: claimantProfile.label,
        imageFormat,
      }),
      {
        width: isPreview ? 600 : 1200,
        height: isPreview ? 400 : 630,
        fonts: [{ name: 'GeistMono', data: fontData, style: 'normal' }],
        // Do not cache placeholders from temporary media outages.
        headers: { 'Cache-Control': claimImage ? CACHE_CONTROL : 'no-store' },
      }
    );
  } catch (error) {
    console.error('Error generating claim OG image:', error);
    return new Response('Failed to generate claim OG image', {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
