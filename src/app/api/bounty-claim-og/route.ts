import { ImageResponse } from 'next/server';
import { createElement } from 'react';
import { NextRequest } from 'next/server';
import { BlockList, isIP } from 'node:net';
import { lookup } from 'node:dns/promises';
import { request as httpsRequest } from 'node:https';
import { checkServerIdentity } from 'node:tls';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import prisma from 'prisma/prisma';
import { chains } from '@/utils/config';
import { resolveHumanReadableNames } from '@/utils/web3';
import { getBountyOgContext } from '@/utils/generateMetadata';
import BountyClaimPreviewCard, { getClaimImageLayout, type ClaimPreviewContributor } from '@/components/og/BountyClaimPreviewCard';
import type { Netname } from '@/utils/types';

export const runtime = 'nodejs';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
// The app's own upload gateway may serve full-resolution camera photos.
// Keep the existing lower cap for arbitrary external hosts and avatars.
const MAX_OWN_UPLOAD_BYTES = 12 * 1024 * 1024;
const OWN_UPLOAD_HOST = 'beige-impossible-dragon-883.mypinata.cloud';
const MAX_JSON_BYTES = 512 * 1024;
const CACHE_CONTROL = 'public, s-maxage=3600';
const PLACEHOLDER_CACHE_CONTROL = 'public, s-maxage=300, stale-while-revalidate=600';
const FETCH_TIMEOUT_MS = 5000;
const MAX_DB_ID = 2147483647;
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
    const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
    if (
      url.protocol !== 'https:' ||
      (url.port && url.port !== '443') ||
      url.username ||
      url.password ||
      !hostname.includes('.') ||
      isIP(hostname.replace(/^\[|\]$/g, '')) !== 0 ||
      hostname === 'localhost' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal')
    ) {
      return null;
    }
    url.hostname = hostname;
    url.hash = '';
    return url.toString();
  } catch {
    return null;
  }
}

// Deny non-public and special-use IPv4 ranges, including carrier-grade NAT,
// link-local/cloud metadata, loopback, documentation and multicast space.
const blockedAddresses = new BlockList();
const blockedV4: Array<[string, number]> = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10],
  ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24],
  ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 3],
];
for (const [address, prefix] of blockedV4) {
  blockedAddresses.addSubnet(address, prefix, 'ipv4');
}

// Only globally routed IPv6 unicast is eligible; exclude special-purpose
// allocations and transition mechanisms inside that range as well.
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
const blockedV6: Array<[string, number]> = [
  ['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20],
];
for (const [address, prefix] of blockedV6) {
  blockedAddresses.addSubnet(address, prefix, 'ipv6');
}

function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !blockedAddresses.check(address, 'ipv4');
  if (family === 6) {
    return globalV6.check(address, 'ipv6') &&
      !blockedAddresses.check(address, 'ipv6');
  }
  return false;
}

type BoundedImageResponse = { bytes: Buffer; contentType: string };

async function fetchBounded(rawUrl: string, maxBytes: number, context: string): Promise<BoundedImageResponse | null> {
  const safeUrl = publicHttpsUrl(rawUrl);
  if (!safeUrl) {
    console.warn('Claim OG media rejected', { context, reason: 'unsafe URL' });
    return null;
  }
  const url = new URL(safeUrl);
  const warn = (reason: string, details: Record<string, unknown> = {}) =>
    console.warn('Claim OG media rejected', { context, host: url.hostname, reason, ...details });

  // One deadline for DNS, TLS and the entire response body.
  const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
  return new Promise((resolve) => {
    const finish = (result: BoundedImageResponse | null) => {
      signal.removeEventListener('abort', onAbort);
      resolve(result);
    };
    const onAbort = () => { warn('download deadline exceeded'); finish(null); };
    signal.addEventListener('abort', onAbort, { once: true });

    void (async () => {
      try {
        const addresses = await lookup(url.hostname, { all: true, verbatim: true });
        if (signal.aborted || !addresses.length ||
            addresses.some(({ address }) => !isPublicAddress(address))) {
          if (!signal.aborted) warn('DNS returned no eligible public addresses');
          finish(null);
          return;
        }

        // Connect to the already-validated IP, never resolve the hostname a
        // second time. Keep the original hostname for SNI, Host and TLS checks.
        // Prefer IPv4 when available for hosting environments without IPv6 egress.
        const target = addresses.find(({ family }) => family === 4) ?? addresses[0];
        const req = httpsRequest({
          hostname: target.address,
          family: target.family,
          port: 443,
          path: url.pathname + url.search,
          method: 'GET',
          agent: false,
          servername: url.hostname,
          rejectUnauthorized: true,
          checkServerIdentity: (_hostname, cert) => checkServerIdentity(url.hostname, cert),
          signal,
          headers: {
            Host: url.host,
            Accept: 'image/png,image/jpeg,image/webp,image/gif,application/json',
            'Accept-Encoding': 'identity',
          },
        }, (response) => {
          response.on('error', () => finish(null));
          response.on('aborted', () => finish(null));
          response.on('close', () => {
            if (!response.complete) finish(null);
          });

          // Native HTTPS does not follow redirects. Only accept a 2xx body.
          const status = response.statusCode ?? 0;
          const announcedLength = Number(response.headers['content-length']);
          const encoding = response.headers['content-encoding'];
          if (status < 200 || status >= 300 || announcedLength > maxBytes ||
              (encoding && encoding.toLowerCase() !== 'identity')) {
            warn('HTTP status, download size or content encoding rejected', { status, announcedLength, maxBytes, encoding });
            finish(null);
            response.destroy();
            return;
          }

          const contentType = (response.headers['content-type'] ?? '').toLowerCase();
          const limit = contentType.includes('json') ? Math.min(maxBytes, MAX_JSON_BYTES) : maxBytes;
          if (announcedLength > limit) {
            warn('announced body exceeds limit', { announcedLength, limit });
            finish(null);
            response.destroy();
            return;
          }
          const chunks: Buffer[] = [];
          let length = 0;
          response.on('data', (chunk: Buffer) => {
            length += chunk.length;
            if (length > limit) {
              warn('body exceeds limit', { limit });
              finish(null);
              response.destroy();
              return;
            }
            chunks.push(chunk);
          });
          response.on('end', () => {
            if (!response.complete || length > limit || signal.aborted) {
              finish(null);
              return;
            }
            finish({ bytes: Buffer.concat(chunks, length), contentType });
          });
        });
        req.on('error', (error: NodeJS.ErrnoException) => {
          if (!signal.aborted) warn('HTTPS request failed', { code: error.code ?? 'unknown' });
          finish(null);
        });
        req.end();
      } catch (error) {
        if (!signal.aborted) warn('DNS or connection failed', { code: (error as NodeJS.ErrnoException)?.code ?? 'unknown' });
        finish(null);
      }
    })();
  });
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

async function resolveImage(rawUri: string, context: string, isClaimArtwork = false): Promise<{ src: string; mime: string; bytes: Buffer } | null> {
  const url = publicHttpsUrl(rawUri);
  if (!url) {
    console.warn('Claim OG media rejected', { context, reason: 'unsafe or invalid media URL' });
    return null;
  }
  const byteLimit = (target: string) => isClaimArtwork && new URL(target).hostname === OWN_UPLOAD_HOST
    ? MAX_OWN_UPLOAD_BYTES : MAX_IMAGE_BYTES;
  const warn = (reason: string, details: Record<string, unknown> = {}) =>
    console.warn('Claim OG media rejected', { context, reason, ...details });

  try {
    let response = await fetchBounded(url, byteLimit(url), context);
    if (!response) return null;

    let mime = supportedMime(response.bytes);
    if (!mime && response.bytes.length <= MAX_JSON_BYTES) {
      try {
        const json = JSON.parse(response.bytes.toString('utf8')) as { image?: unknown };
        if (typeof json.image !== 'string' || !json.image.trim()) {
          warn('metadata has no image', { contentType: response.contentType });
          return null;
        }
        const nestedUrl = publicHttpsUrl(json.image, url);
        if (!nestedUrl) { warn('unsafe metadata image URL'); return null; }
        response = await fetchBounded(nestedUrl, byteLimit(nestedUrl), context + ':metadata-image');
        if (!response) return null;
        mime = supportedMime(response.bytes);
      } catch {
        warn('unsupported image or invalid JSON', { contentType: response?.contentType, bytes: response?.bytes.length });
        return null;
      }
    }

    if (!mime) { warn('unsupported image format', { contentType: response.contentType, bytes: response.bytes.length }); return null; }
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

async function frostClaimImage(
  image: { src: string; bytes: Buffer },
  imageFormat: 'og' | 'preview'
): Promise<{ src: string; hasFrosting: boolean }> {
  try {
    const { default: sharp } = await import('sharp');
    const { imageSize, borderSize, captionHeight } = getClaimImageLayout(imageFormat);
    const size = imageSize - borderSize * 2;
    const fadeHeight = Math.min(size, Math.round(captionHeight * 56 / 40));
    const sigma = 7 * size / 176;

    // Crop first, matching the centered object-fit: cover used on the homepage.
    // Flatten transparent artwork against the card's existing image background.
    // Decode only the first frame of animated media and cap decoded pixels.
    const square = await sharp(image.bytes, {
      animated: false,
      limitInputPixels: 25_000_000,
    })
      .timeout({ seconds: 5 })
      .rotate()
      .resize(size, size, { fit: 'cover', position: 'centre' })
      .flatten({ background: '#163a55' })
      .png()
      .toBuffer();

    // Render the homepage's bottom fade: transparent at the top, white 8%
    // halfway down, black 20% at the bottom. Use premultiplied-alpha
    // interpolation for the white-to-black transition.
    const fade = Buffer.alloc(size * fadeHeight * 4);
    for (let y = 0; y < fadeHeight; y++) {
      const t = y / (fadeHeight - 1);
      const white = t <= 0.5 ? 0.08 * t * 2 : 0.08 * (2 - t * 2);
      const black = t <= 0.5 ? 0 : 0.20 * (t * 2 - 1);
      const alpha = white + black;
      const gray = alpha > 0 ? Math.round(255 * white / alpha) : 0;
      for (let x = 0; x < size; x++) {
        const offset = (y * size + x) * 4;
        fade[offset] = gray;
        fade[offset + 1] = gray;
        fade[offset + 2] = gray;
        fade[offset + 3] = Math.round(255 * alpha);
      }
    }

    const faded = await sharp(square)
      .composite([{
        input: fade,
        raw: { width: size, height: fadeHeight, channels: 4 },
        top: size - fadeHeight,
        left: 0,
      }])
      .png()
      .toBuffer();

    // Blur the entire faded square first so the strip samples neighboring
    // pixels above it, just like a browser backdrop-filter. Crop afterward.
    const blurred = await sharp(faded).blur(sigma).png().toBuffer();
    const strip = await sharp(blurred)
      .extract({ left: 0, top: size - captionHeight, width: size, height: captionHeight })
      .composite([{
        input: {
          create: {
            width: size,
            height: captionHeight,
            channels: 4,
            background: { r: 255, g: 255, b: 255, alpha: 0.14 },
          },
        },
      }])
      .png()
      .toBuffer();

    const frosted = await sharp(faded)
      .composite([{ input: strip, left: 0, top: size - captionHeight }])
      .png()
      .toBuffer();

    return { src: `data:image/png;base64,${frosted.toString('base64')}`, hasFrosting: true };
  } catch (error) {
    // Signal processing failure. The caller retries with trusted local art
    // instead of passing potentially oversized/corrupt external bytes to Satori.
    console.warn('Claim OG frosting failed:', error);
    return { src: image.src, hasFrosting: false };
  }
}

// Reuse the existing bounty OG identity lookup, in a single batch for the
// claimant and at most four contributors. All avatars still go through the
// same bounded public-HTTPS media resolver and Sharp preprocessing.
async function loadClaimProfiles(addresses: string[], context: string): Promise<Map<string, ClaimPreviewContributor>> {
  const unique = [...new Set(addresses.map((address) => address.toLowerCase()))];
  type User = { address: string; farcasterTag: string | null; pfpUrl: string | null };
  const usersByAddress = new Map<string, User>();
  try {
    const response = await fetch(
      `${APP_URL}/api/trpc/neynar.usersData?input=${encodeURIComponent(
        JSON.stringify({ json: { addresses: unique } })
      )}`,
      { next: { revalidate: 300 }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }
    );
    if (response.ok) {
      const json = await response.json();
      const users: unknown = json?.result?.data?.json;
      if (Array.isArray(users)) {
        for (const user of users) {
          if (typeof user?.address !== 'string') continue;
          const address = user.address.toLowerCase();
          if (!unique.includes(address)) continue;
          usersByAddress.set(address, {
            address,
            farcasterTag: typeof user.farcasterTag === 'string' && user.farcasterTag.trim() ? user.farcasterTag.trim() : null,
            pfpUrl: typeof user.pfpUrl === 'string' && user.pfpUrl.trim() ? user.pfpUrl : null,
          });
        }
      }
    }
  } catch {
    // Identity service outages must not prevent image generation.
  }
  const unresolved = unique.filter((address) => !usersByAddress.get(address)?.farcasterTag);
  const names = unresolved.length
    ? await resolveHumanReadableNames(unresolved).catch(() => ({} as Record<string, string>))
    : {} as Record<string, string>;
  const profiles = await Promise.all(unique.map(async (address): Promise<ClaimPreviewContributor> => {
    const user = usersByAddress.get(address);
    let pfpUrl: string | null = null;
    if (user?.pfpUrl) {
      try {
        const avatar = await resolveImage(user.pfpUrl, context + ':avatar:' + address.slice(0, 6));
        if (avatar) {
          const { default: sharp } = await import('sharp');
          const png = await sharp(avatar.bytes, { animated: false, limitInputPixels: 25_000_000 })
            .timeout({ seconds: 5 })
            .rotate()
            .resize(108, 108, { fit: 'cover', position: 'centre' })
            .png()
            .toBuffer();
          pfpUrl = `data:image/png;base64,${png.toString('base64')}`;
        }
      } catch (error) {
        console.warn('Claim OG avatar preprocessing failed', { context, error });
      }
    }
    const match = names?.[address];
    const resolvedName = typeof match === 'string' && match.length > 0 ? match : null;
    return { address, label: user?.farcasterTag || resolvedName || address.slice(0, 6), pfpUrl };
  }));
  return new Map(profiles.map((profile) => [profile.address, profile]));
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const netname = url.searchParams.get('netname');
  const rawBounty = url.searchParams.get('bounty') ?? '';
  const rawClaim = url.searchParams.get('claim') ?? '';
  const rawFormat = url.searchParams.get('imageFormat');
  // Only default bounty metadata selects the celebration image variant.
  const wantsWinnerCard = url.searchParams.get('v') === 'winner-1';
  const imageFormat = rawFormat === 'preview' ? 'preview' : 'og';

  if (
    !netname ||
    !Object.prototype.hasOwnProperty.call(chains, netname) ||
    !/^(0|[1-9]\d{0,9})$/.test(rawBounty) ||
    !/^[1-9]\d{0,9}$/.test(rawClaim) ||
    (rawFormat !== null && rawFormat !== 'og' && rawFormat !== 'preview') ||
    ['netname', 'bounty', 'claim', 'imageFormat'].some(
      (key) => url.searchParams.getAll(key).length > 1
    )
  ) {
    return new Response('Invalid claim URL', { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  const bountyId = Number(rawBounty);
  const claimId = Number(rawClaim);
  const net = netname as Netname;
  const chain = chains[net];
  if (!Number.isSafeInteger(bountyId) || !Number.isSafeInteger(claimId) ||
      bountyId > MAX_DB_ID || claimId > MAX_DB_ID) {
    return new Response('Invalid claim ID', { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }

  try {
    // Validate the requested claim first, before fetching the bounty and price.
    const requestedClaim = await prisma.claims.findFirst({
      where: {
        id: claimId,
        bountyId,
        chainId: chain.id,
        ban: { none: {} },
        bounty: { is: { ban: { none: {} } } },
      },
      select: { id: true, url: true, title: true, issuer: true, isAccepted: true },
    });
    if (!requestedClaim) {
      return new Response('Claim not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
    }
    // Fetch the exact same bounty/price/participant data as ordinary OG cards.
    // The image variant is selected by metadata, but winner eligibility
    // must always be verified against indexed state.
    const ogContext = await getBountyOgContext(net, bountyId);
    if (!ogContext || ogContext.bounty.ban.length) {
      return new Response('Bounty not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
    }
    const { bounty, bountyData } = ogContext;
    // Preserve the original preview-data validation now that the data is
    // passed directly rather than extracted from a generated image URL.
    if (!bountyData.title || bountyData.amount == null ||
        String(bountyData.amount) === '' || !Number.isFinite(bountyData.currencyRate)) {
      return new Response('Bounty preview data unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }
    // Never substitute a different claim's artwork. A celebration image
    // requires both the internal variant and a confirmed, accepted claim.
    const claim = requestedClaim;
    const isWinner = wantsWinnerCard && claim.isAccepted &&
      !bounty.inProgress && !bounty.isCanceled;
    const contributorAddresses = isWinner ? bountyData.participants.slice(0, 4) : [];
    const contributorCount = isWinner ? bounty.participations.length : 0;
    const isPreview = imageFormat === 'preview';
    const context = `${net}/${bountyId}/${claim.id}`;
    const [claimImage, fontData, profiles] = await Promise.all([
      typeof claim.url === 'string' && claim.url.trim()
        ? resolveImage(claim.url, context + ':artwork', true)
        : Promise.resolve(null),
      loadFont(),
      loadClaimProfiles([claim.issuer, ...contributorAddresses], context),
    ]);
    const profileFor = (address: string): ClaimPreviewContributor =>
      profiles.get(address.toLowerCase()) ?? { address, label: address.slice(0, 6), pfpUrl: null };
    const claimantProfile = profileFor(claim.issuer);
    const contributors = contributorAddresses.map(profileFor);

    // Same deterministic seed as the homepage, even for broken media.
    const placeholderSeed = `${chain.id}-${claim.id}-${claim.issuer}`;
    const placeholderImage = getClaimPlaceholderImage(placeholderSeed);

    // The placeholder is a locally generated SVG, not untrusted SVG input.
    const placeholderMedia = {
      src: placeholderImage,
      bytes: Buffer.from(placeholderImage.slice(placeholderImage.indexOf(',') + 1), 'base64'),
    };

    let usingPlaceholder = !claimImage;
    let prepared = await frostClaimImage(claimImage ?? placeholderMedia, imageFormat);
    if (!prepared.hasFrosting && !usingPlaceholder) {
      console.warn('Claim OG artwork preprocessing failed; using placeholder', { context });
      usingPlaceholder = true;
      prepared = await frostClaimImage(placeholderMedia, imageFormat);
    }
    const render = async (media: { src: string; hasFrosting: boolean }, pfpUrl: string | null, includeContributorAvatars = true) => {
      const image = new ImageResponse(
        createElement(BountyClaimPreviewCard, {
          bountyData,
          claimImage: media.src,
          claimImageHasFrosting: media.hasFrosting,
          claimTitle: claim.title,
          claimId: claim.id,
          claimantAddress: claim.issuer,
          claimantPfpUrl: pfpUrl,
          claimantLabel: claimantProfile.label,
          isWinner,
          contributors: includeContributorAvatars ? contributors : contributors.map((participant) => ({ ...participant, pfpUrl: null })),
          contributorCount,
          imageFormat,
        }),
        {
          width: isPreview ? 600 : 1200,
          height: isPreview ? 400 : 630,
          fonts: [{ name: 'GeistMono', data: fontData, style: 'normal' }],
        }
      );
      // ImageResponse renders lazily. Await the stream inside the try/catch.
      return await image.arrayBuffer();
    };

    let png: ArrayBuffer;
    let cacheControl = usingPlaceholder ? PLACEHOLDER_CACHE_CONTROL : CACHE_CONTROL;
    try {
      png = await render(prepared, claimantProfile.pfpUrl);
    } catch (error) {
      console.warn('Claim OG first render failed', { context, usingPlaceholder, hasAvatar: !!claimantProfile.pfpUrl, error });
      cacheControl = PLACEHOLDER_CACHE_CONTROL;
      // A broken avatar must not cause good claim artwork to be discarded.
      try {
        if (!claimantProfile.pfpUrl && !contributors.some((participant) => participant.pfpUrl)) throw error;
        png = await render(prepared, null, false);
      } catch (retryError) {
        if (usingPlaceholder) throw retryError;
        console.warn('Claim OG artwork render failed; using placeholder', { context, error: retryError });
        usingPlaceholder = true;
        const fallback = await frostClaimImage(placeholderMedia, imageFormat);
        png = await render(fallback, null, false);
      }
    }

    if (usingPlaceholder) {
      console.info('Claim OG using generated artwork', { context, resolvedImage: !!claimImage });
    }

    return new Response(png, {
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': cacheControl,
      },
    });
  } catch (error) {
    console.error('Error generating claim OG image:', error);
    return new Response('Failed to generate claim OG image', {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
