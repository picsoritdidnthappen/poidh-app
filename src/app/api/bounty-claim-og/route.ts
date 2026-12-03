import { ImageResponse } from 'next/og';
import { createElement } from 'react';
import { NextRequest } from 'next/server';
import { isIP } from 'node:net';
import prisma from 'prisma/prisma';
import { chains } from '@/utils/config';
import { generateMetadataForBounty } from '@/utils/generateMetadata';
import type { Netname } from '@/utils/types';

export const runtime = 'nodejs';

const WIDTH = 1200;
const HEIGHT = 630;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_JSON_BYTES = 512 * 1024;
const CACHE_CONTROL = 'public, s-maxage=3600, stale-while-revalidate=86400';

// Do not allow arbitrary IPs, credentials or cleartext HTTP in a URL supplied
// by a claimant. Never follow redirects to a new (potentially unsafe) host.
function publicHttpsUrl(value: string, base?: string): string | null {
  const input = value.trim().startsWith('ipfs://')
    ? `https://gateway.pinata.cloud/ipfs/${value.trim().slice(7)}`
    : value.trim();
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
    headers: { Accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif,application/json' },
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
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return 'image/png';
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
  if (bytes.length >= 12 && bytes.toString('ascii',0,4) === 'RIFF' && bytes.toString('ascii',8,12) === 'WEBP') return 'image/webp';
  if (bytes.length >= 6 && ['GIF87a','GIF89a'].includes(bytes.toString('ascii',0,6))) return 'image/gif';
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

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const netname = url.searchParams.get('netname');
  const rawBounty = url.searchParams.get('bounty') ?? '';
  const rawClaim = url.searchParams.get('claim') ?? '';
  if (
    !netname ||
    !Object.prototype.hasOwnProperty.call(chains, netname) ||
    !/^\d{1,12}$/.test(rawBounty) ||
    !/^[1-9]\d{0,11}$/.test(rawClaim)
  ) {
    return new Response('Invalid claim', { status: 400 });
  }

  const bountyId = Number(rawBounty);
  const claimId = Number(rawClaim);
  const net = netname as Netname;
  const chain = chains[net];

  const claim = await prisma.claims.findFirst({
    where: {
      id: claimId,
      bountyId,
      chainId: chain.id,
      ban: { none: {} },
    },
    select: { id: true, title: true, url: true },
  });
  if (!claim) return new Response('Claim not found', { status: 404 });

  // Reuse the standard bounty OG image as the design foundation.
  const metadata = await generateMetadataForBounty({
    params: { id: String(bountyId), netname: net },
  });
  const originalOgUrl = metadataImageUrl(metadata.openGraph?.images);
  const appOrigin = new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://poidh.xyz').origin;
  const baseImage = originalOgUrl && new URL(originalOgUrl, appOrigin).origin === appOrigin
    ? await resolveImage(originalOgUrl)
    : null;
  const claimImage = await resolveImage(claim.url);

  // If the image is unavailable, keep the original bounty card rather than
  // publishing a misleading placeholder as a claim image.
  if (!claimImage && baseImage) {
    return new Response(new Uint8Array(baseImage.bytes), {
      headers: { 'Content-Type': baseImage.mime, 'Cache-Control': CACHE_CONTROL },
    });
  }

  const baseLayer = baseImage
    ? createElement('img', {
        src: baseImage.src,
        alt: 'Bounty card',
        width: WIDTH,
        height: HEIGHT,
        style: { position: 'absolute', top: 0, left: 0, width: WIDTH, height: HEIGHT },
      })
    : createElement(
        'div',
        { style: { display: 'flex', flexDirection: 'column', padding: 72 } },
        createElement('div', { style: { fontWeight: 900, fontSize: 72 } }, 'poidh'),
        createElement('div', { style: { fontSize: 42, marginTop: 45 } }, `claim #${claim.id}`)
      );

  const claimLayer = claimImage
    ? createElement(
        'div',
        {
          style: {
            display: 'flex',
            position: 'absolute',
            right: 48,
            top: 88,
            width: 430,
            height: 445,
            padding: 10,
            border: '5px solid #fff',
            borderRadius: 24,
            backgroundColor: '#163a55',
            boxShadow: '0 12px 30px rgba(0,0,0,0.45)',
          },
        },
        createElement('img', {
          src: claimImage.src,
          alt: claim.title,
          width: 400,
          height: 415,
          style: { width: '100%', height: '100%', objectFit: 'contain', borderRadius: 12 },
        })
      )
    : null;

  const labelLayer = createElement(
    'div',
    {
      style: {
        position: 'absolute',
        right: 60,
        top: 28,
        display: 'flex',
        fontSize: 29,
        fontWeight: 800,
        padding: '8px 19px',
        borderRadius: 12,
        backgroundColor: '#f15e5f',
      },
    },
    `claim #${claim.id}`
  );

  const imageTree = createElement(
    'div',
    {
      style: {
        display: 'flex',
        width: WIDTH,
        height: HEIGHT,
        position: 'relative',
        backgroundColor: '#0b3153',
        color: '#fff',
        overflow: 'hidden',
      },
    },
    baseLayer,
    claimLayer,
    labelLayer
  );

  return new ImageResponse(imageTree, {
    width: WIDTH,
    height: HEIGHT,
    headers: { 'Cache-Control': CACHE_CONTROL },
  });
}
