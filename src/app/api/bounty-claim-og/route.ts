import { ImageResponse } from 'next/server';
import { createElement } from 'react';
import { NextRequest } from 'next/server';
import { isIP } from 'node:net';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import prisma from 'prisma/prisma';
import { chains } from '@/utils/config';
import { generateMetadataForBounty } from '@/utils/generateMetadata';
import { resolveHumanReadableNames } from '@/utils/web3';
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
 * Resolve the public display name for a claim's submitter. Use Farcaster
 * when available, then the site's existing ENS/Wei name resolver, then
 * a shortened address. Avatar retrieval is independent of name fallback.
 */
async function loadClaimantProfile(address: string): Promise<{
  label: string;
  pfpUrl: string | null;
}> {
  const fallbackLabel = `${address.slice(0, 6)}...${address.slice(-4)}`;
  let farcasterLabel: string | null = null;
  let pfpUrl: string | null = null;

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

      const user = users.find(
        (entry) => entry.address.toLowerCase() === address.toLowerCase()
      );

      if (user) {
        farcasterLabel = user.farcasterTag?.trim() || null;
        const pfpImage = user.pfpUrl ? await resolveImage(user.pfpUrl) : null;
        pfpUrl = pfpImage?.src ?? null;
      }
    }
  } catch {
    // Profile lookup failure should not prevent card rendering.
  }

  if (farcasterLabel) {
    return { label: farcasterLabel, pfpUrl };
  }

  try {
    const resolvedNames = await resolveHumanReadableNames([address]);
    const name = resolvedNames[address] ?? resolvedNames[address.toLowerCase()];
    if (name?.trim()) {
      return { label: name.trim(), pfpUrl };
    }
  } catch {
    // If name resolution is unavailable, show the shortened wallet.
  }

  return { label: fallbackLabel, pfpUrl };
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

    const claimImage = await resolveImage(claim.url);
    if (!claimImage) {
      // A video, unavailable remote image, or unsupported format should
      // not produce an empty or misleading claim-specific card.
      const originalImage = await resolveImage(defaultImageUrl.toString());
      if (originalImage) {
        return new Response(new Uint8Array(originalImage.bytes), {
          headers: { 'Content-Type': originalImage.mime, 'Cache-Control': 'no-store' },
        });
      }
      return new Response('Claim image unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }

    const isPreview = imageFormat === 'preview';
    const [fontData, claimantProfile] = await Promise.all([
      loadFont(),
      loadClaimantProfile(claim.issuer),
    ]);

    // Force image rendering before returning the response: otherwise Satori
    // errors occur while the response streams and bypass this route's catch.
    const renderCard = async (showClaimByline: boolean): Promise<Uint8Array> => {
      const rendered = new ImageResponse(
        createElement(BountyClaimPreviewCard, {
          bountyData,
          claimImage: claimImage.src,
          claimTitle: claim.title,
          claimId: claim.id,
          claimantAddress: claim.issuer,
          claimantPfpUrl: claimantProfile.pfpUrl,
          claimantLabel: claimantProfile.label,
          imageFormat,
          showClaimByline,
        }),
        {
          width: isPreview ? 600 : 1200,
          height: isPreview ? 400 : 630,
          fonts: [{ name: 'GeistMono', data: fontData.slice(0), style: 'normal' }],
        }
      );
      return new Uint8Array(await rendered.arrayBuffer());
    };

    try {
      const png = await renderCard(true);
      return new Response(png, {
        headers: { 'Content-Type': 'image/png', 'Cache-Control': CACHE_CONTROL },
      });
    } catch (bylineError) {
      console.error('Claim OG byline failed; retrying prior layout:', bylineError);

      try {
        const png = await renderCard(false);
        return new Response(png, {
          headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' },
        });
      } catch (fallbackError) {
        console.error('Claim OG fallback failed; using ordinary bounty card:', fallbackError);
        const originalImage = await resolveImage(defaultImageUrl.toString());
        if (originalImage) {
          return new Response(new Uint8Array(originalImage.bytes), {
            headers: {
              'Content-Type': originalImage.mime,
              'Cache-Control': 'no-store',
            },
          });
        }
        throw fallbackError;
      }
    }
  } catch (error) {
    console.error('Error generating claim OG image:', error);
    return new Response('Failed to generate claim OG image', {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
