import { ImageResponse } from 'next/server';
import { createElement } from 'react';
import { NextRequest } from 'next/server';
import prisma from 'prisma/prisma';
import { chains } from '@/utils/config';
import { getBountyOgContext } from '@/utils/generateMetadata';
import BountyClaimPreviewCard, { getClaimImageLayout, type ClaimPreviewContributor } from '@/components/og/BountyClaimPreviewCard';
import type { Netname } from '@/utils/types';

export const runtime = 'nodejs';

import { loadLogo, loadFont, loadProfiles, resolveImage, readPng, staticCard } from '@/utils/ogMedia';

const CACHE_CONTROL = 'public, s-maxage=3600';
const PLACEHOLDER_CACHE_CONTROL = 'public, s-maxage=300, stale-while-revalidate=600';
const MAX_DB_ID = 2147483647;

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

export async function GET(request: NextRequest) {
  const started = Date.now();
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
    const [claimImage, fontData, logo, profiles] = await Promise.all([
      typeof claim.url === 'string' && claim.url.trim()
        ? resolveImage(claim.url, context + ':artwork', true)
        : Promise.resolve(null),
      loadFont(),
      loadLogo(),
      loadProfiles([claim.issuer, ...contributorAddresses], context),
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
          logo,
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
      return readPng(image);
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

    console.info('claim-og', { context, ms: Date.now() - started, bytes: png.byteLength, usingPlaceholder });
    return new Response(png, {
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': cacheControl,
      },
    });
  } catch (error) {
    console.error('Error generating claim OG image:', error);
    return staticCard();
  }
}
