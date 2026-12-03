import type { Metadata } from 'next';
import prisma from 'prisma/prisma';
import BountyPage from './BountyPage';
import { getQueryClient, HydrateClient, trpc } from '@/trpc/server';
import { chains } from '@/utils/config';
import { generateMetadataForBounty } from '@/utils/generateMetadata';
import type { Netname } from '@/utils/types';

type PageProps = {
  params: { netname: string; id: string };
  searchParams: {
    showSuccessCreationModal?: string;
    claim?: string | string[];
  };
};

const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL || 'https://poidh.xyz'
).replace(/\/$/, '');
const MAX_DB_ID = 2147483647;

export async function generateMetadata({
  params,
  searchParams,
}: PageProps): Promise<Metadata> {
  const rawClaimId = searchParams?.claim;

  // Leave layout.tsx in charge of metadata for ordinary bounty links.
  if (typeof rawClaimId !== 'string' || !/^[1-9]\d{0,9}$/.test(rawClaimId)) {
    return {};
  }

  if (!Object.prototype.hasOwnProperty.call(chains, params.netname) ||
      !/^(0|[1-9]\d{0,9})$/.test(params.id)) {
    return {};
  }

  const claimId = Number(rawClaimId);
  const bountyId = Number(params.id);
  const chain = chains[params.netname as keyof typeof chains];

  if (
    !chain ||
    !Number.isSafeInteger(claimId) ||
    !Number.isSafeInteger(bountyId) ||
    claimId > MAX_DB_ID ||
    bountyId > MAX_DB_ID
  ) {
    return {};
  }

  // Only public claims on public parent bounties receive claim-specific cards.
  const claim = await prisma.claims.findFirst({
    where: {
      id: claimId,
      bountyId,
      chainId: chain.id,
      ban: { none: {} },
      bounty: { is: { ban: { none: {} } } },
    },
    select: { id: true, title: true },
  });

  if (!claim) return {};

  const metadata = await generateMetadataForBounty({
    params: { id: params.id, netname: params.netname as Netname },
  });

  const shareUrl = new URL(`/${params.netname}/bounty/${bountyId}`, APP_URL);
  shareUrl.searchParams.set('claim', String(claimId));

  const imageUrl = new URL('/api/bounty-claim-og', APP_URL);
  imageUrl.searchParams.set('netname', params.netname);
  imageUrl.searchParams.set('bounty', String(bountyId));
  imageUrl.searchParams.set('claim', String(claimId));

  // Keep Farcaster's existing frame data, but point its image and click
  // destination to the claim-specific card and bounty URL.
  const other = { ...(metadata.other ?? {}) };
  const rawFrame = metadata.other?.['fc:frame'];
  if (typeof rawFrame === 'string') {
    try {
      const frame = JSON.parse(rawFrame);
      if (frame && typeof frame === 'object') {
        // Farcaster uses the 600x400 preview instead of the 1200x630 OG image.
        const farcasterImageUrl = new URL(imageUrl.toString());
        farcasterImageUrl.searchParams.set('imageFormat', 'preview');
        frame.imageUrl = farcasterImageUrl.toString();
        if (frame.button?.action) {
          frame.button.action.url = shareUrl.toString();
        }
        other['fc:frame'] = JSON.stringify(frame);
      }
    } catch {
      // Preserve the original frame if its data cannot be parsed.
    }
  }

  const ogImage = {
    url: imageUrl.toString(),
    width: 1200,
    height: 630,
    type: 'image/png' as const,
    alt: `${claim.title} on poidh`,
  };

  return {
    ...metadata,
    openGraph: {
      ...metadata.openGraph,
      url: shareUrl.toString(),
      images: [ogImage],
    },
    twitter: {
      ...metadata.twitter,
      card: 'summary_large_image',
      images: [imageUrl.toString()],
    },
    other,
  };
}

export default async function Bounty({
  params,
  searchParams,
}: PageProps) {
  const chain = chains[params.netname as keyof typeof chains];
  const id = Number(params.id);
  // Load the main bounty data on the server so it's in the first HTML
  // instead of popping in and pushing the page down
  if (chain && params.netname !== 'degen' && !Number.isNaN(id)) {
    const queryClient = getQueryClient();
    // A failed query just loads in the browser instead
    await Promise.allSettled([
      queryClient.query(
        trpc.bounties.fetch.queryOptions({ id, chainId: chain.id })
      ),
      queryClient.query(
        trpc.bounties.participations.queryOptions({
          bountyId: id,
          chainId: chain.id,
        })
      ),
      queryClient.query(
        trpc.web3.fetchPrice.queryOptions({ currency: chain.currency })
      ),
    ]);
  }
  return (
    <HydrateClient>
      <BountyPage params={params} searchParams={searchParams} />
    </HydrateClient>
  );
}
