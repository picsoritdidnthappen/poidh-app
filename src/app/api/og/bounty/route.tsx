import BountyPreviewCard, {
  BountyPreviewData,
  visibleContributorLimit,
} from '@/components/og/BountyPreviewCard';
import BountyErrorCard from '@/components/og/BountyErrorCard';
import { ImageResponse, NextRequest } from 'next/server';
import { ChainId } from '@/utils/types';

export const runtime = 'edge';

const IMAGE_CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=0, must-revalidate',
  'Vercel-CDN-Cache-Control':
    'public, max-age=3600, stale-while-revalidate=86400, stale-if-error=86400',
};
let fontPromise: Promise<ArrayBuffer> | null = null;

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const imageFormat: 'og' | 'preview' =
      searchParams.get('imageFormat') === 'preview' ? 'preview' : 'og';
    const title = searchParams.get('title');
    const amount = searchParams.get('amount');
    const chainId = searchParams.get('chainId');
    const currencyRate = searchParams.get('currencyRate');
    const participants = searchParams.get('participants');

    // An empty contributor list is valid (e.g. a new or solo bounty).
    if (!title || !amount || !currencyRate || !chainId || participants === null) {
      return new Response('Missing or invalid parameters', {
        status: 400,
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    const participantAddresses = participants
      .split(',')
      .map((address) => address.trim())
      .filter(Boolean);

    const bountyPreviewData = {
      title,
      amount,
      chainId: Number(chainId) as ChainId,
      currencyRate: Number(currencyRate),
      participants: participantAddresses,
    } as BountyPreviewData;
    // Only the visible identities need enrichment, in the original rank order.
    const visibleAddresses = [...new Set(participantAddresses)].slice(0, visibleContributorLimit(imageFormat));
    const [fontData, farcasterParticipants] = await Promise.all([
      loadFont(),
      loadFarcasterParticipants(visibleAddresses),
    ]);
    return new ImageResponse(
      await BountyPreviewCard({
        bountyData: bountyPreviewData,
        farcasterParticipants,
        imageFormat,
      }),
      {
        width: imageFormat === 'og' ? 1200 : 600,
        height: imageFormat === 'og' ? 630 : 400,
        fonts: [
          { name: 'GeistMono', data: fontData, style: 'normal' },
        ],
        headers: IMAGE_CACHE_HEADERS,
      }
    );
  } catch (error) {
    console.error('Error generating bounty image:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
    return new ImageResponse(
      <BountyErrorCard message={`Failed to generate bounty image: ${errorMessage}`} />,
      {
        width: 600,
        height: 400,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  }
}

function loadFont(): Promise<ArrayBuffer> {
  if (!fontPromise) {
    const fontUrl = new URL(
      '../../../../../public/fonts/GeistMono-Regular.ttf',
      import.meta.url
    );
    fontPromise = fetch(fontUrl)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Failed to load GeistMono font: ${response.status}`);
        }
        return response.arrayBuffer();
      })
      .catch((error) => {
        fontPromise = null;
        throw error;
      });
  }
  return fontPromise;
}

async function loadFarcasterParticipants(addresses: string[]) {
  if (addresses.length === 0) return {};
  try {
    const uniqueAddresses = [...new Set(addresses)];
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_APP_URL}/api/trpc/neynar.usersData?input=${encodeURIComponent(
        JSON.stringify({ json: { addresses: uniqueAddresses } })
      )}`,
      { next: { revalidate: 300 } }
    );
    if (!res.ok) return {};
    const json = await res.json();
    const users: Array<{
      address: string;
      farcasterTag: string | null;
      pfpUrl: string | null;
    }> = json?.result?.data?.json ?? [];
    const result: {
      [address: string]: Array<{ username: string; pfp_url: string }>;
    } = {};
    for (const user of users) {
      if (user.farcasterTag) {
        result[user.address] = [
          { username: user.farcasterTag, pfp_url: user.pfpUrl ?? '' },
        ];
      }
    }
    return result;
  } catch {
    return {};
  }
}
