import BountyPreviewCard, {
  type FarcasterUser,
  visibleContributorLimit,
} from '@/components/og/BountyPreviewCard';
import { ImageResponse, NextRequest } from 'next/server';
import type { ChainId } from '@/utils/types';
import { loadFont, loadLogo, loadProfiles, readPng, staticCard } from '@/utils/ogMedia';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const started = Date.now();
  const params = new URL(request.url).searchParams;
  const imageFormat = params.get('imageFormat') === 'preview' ? 'preview' : 'og';
  const title = params.get('title');
  const amount = params.get('amount');
  const chainId = Number(params.get('chainId')) as ChainId;
  const usd = params.get('usd');
  const rate = params.get('currencyRate');
  const raw = params.get('participants');
  if (!title || !amount || !/^\d{1,78}$/.test(amount) ||
      ![1, 8453, 42161, 666666666].includes(chainId) || raw === null ||
      (usd !== null ? !/^\d{1,21}\.\d{2}$/.test(usd) :
        !rate || !Number.isFinite(Number(rate)) || Number(rate) < 0)) {
    return new Response('Invalid bounty parameters', { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  const participants = [...new Set(raw.split(',').map(a => a.trim().toLowerCase())
    .filter(a => /^0x[0-9a-f]{40}$/.test(a)))].slice(0, 8);
  const context = 'bounty-og:' + chainId + ':' + imageFormat;
  try {
    const [font, logo, profiles] = await Promise.all([
      loadFont(), loadLogo(),
      loadProfiles(participants.slice(0, visibleContributorLimit(imageFormat)), context),
    ]);
    const farcasterParticipants: Record<string, FarcasterUser[]> = {};
    profiles.forEach(({ label, pfpUrl }, address) => {
      farcasterParticipants[address] = [{ username: label, pfp_url: pfpUrl || '' }];
    });
    const render = async (minimal: boolean) => {
      const card = await BountyPreviewCard({
        bountyData: {
          title, amount, chainId, currencyRate: Number(rate), displayUsd: usd ?? undefined,
          participants: minimal ? [] : participants,
        },
        farcasterParticipants: minimal ? {} : farcasterParticipants,
        imageFormat, logo,
      });
      const image = new ImageResponse(card, {
        width: imageFormat === 'og' ? 1200 : 600,
        height: imageFormat === 'og' ? 630 : 400,
        fonts: [{ name: 'GeistMono', data: font, style: 'normal' }],
      });
      // Rendering happens while the stream is read. Catch failures before sending headers.
      return readPng(image);
    };
    let minimal = false;
    const png = await render(false).catch(error => {
      if (!participants.length) throw error;
      minimal = true;
      console.warn('Retrying bounty OG without contributors', { context });
      return render(true);
    });
    console.info('bounty-og', { context, ms: Date.now() - started, bytes: png.byteLength, minimal });
    return new Response(png, { headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'Vercel-CDN-Cache-Control': minimal ? 'public, max-age=60' :
        'public, max-age=3600, stale-while-revalidate=86400, stale-if-error=86400',
    } });
  } catch (error) {
    console.error('Bounty OG fallback', { context, ms: Date.now() - started, error });
    return staticCard();
  }
}
