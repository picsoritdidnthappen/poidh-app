import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';

import { trpc } from '@/trpc/client';
import { useChainInfo } from '@/hooks/useChainInfo';
import InfiniteScroll from 'react-infinite-scroller';
import ClaimList, { ClaimListSkeleton } from '../claims/ClaimList';
import { ClaimViewerProvider, useClaimViewer } from '../claims/ClaimViewerContext';
import { CommentsIcon } from '@/components/global/Icons';
import { ChainId } from '@/utils/types';
import { ClaimVoteProvider } from '../claims/ClaimVoteButtons';

const PAGE_SIZE = 9;
const SKELETON_COUNT = 3;

// Open the linked claim once. Closing its viewer should not reopen it.
function OpenLinkedClaim({ claimId }: { claimId: number | null }) {
  const viewer = useClaimViewer();
  const openedRef = useRef<number | null>(null);

  useEffect(() => {
    if (
      claimId === null ||
      !viewer ||
      !viewer.claimIds.includes(claimId) ||
      openedRef.current === claimId
    ) {
      return;
    }

    openedRef.current = claimId;
    viewer.openClaim(claimId);
  }, [claimId, viewer]);

  return null;
}

export default function BountyClaims({ bountyId }: { bountyId: number }) {
  const chain = useChainInfo();
  const [infiniteEnabled, setInfiniteEnabled] = useState(true);
  const searchParams = useSearchParams();
  const rawClaimId = searchParams.get('claim');
  const linkedClaimId =
    rawClaimId && /^[1-9]\d{0,11}$/.test(rawClaimId)
      ? Number(rawClaimId)
      : null;

  const claims = trpc.claims.fetchBountyClaims.useInfiniteQuery(
    {
      bountyId,
      chainId: chain.id,
      limit: PAGE_SIZE,
    },
    {
      getNextPageParam: (lastPage) => lastPage.nextCursor,
      enabled: !isNaN(bountyId),
    }
  );

  // A shared claim may be much older than the first page of claims.
  // Fetch it directly instead of loading every page in between.
  const linkedClaim = trpc.claims.fetch.useQuery(
    {
      claimId: linkedClaimId ?? 0,
      chainId: chain.id,
    },
    {
      enabled: linkedClaimId !== null && !isNaN(bountyId),
      retry: false,
    }
  );

  const bountyClaimsCount = trpc.bounties.claimsCount.useQuery(
    {
      bountyId,
      chainId: chain.id,
    },
    {
      enabled: !isNaN(bountyId),
    }
  );

  const { data: votingClaim } = trpc.claims.fetchVotingClaimByBountyId.useQuery({
    bountyId,
    chainId: chain.id,
  });

  // Voting mounts only once the claims have loaded, so start its query now
  trpc.bounties.fetchVoting.useQuery(
    { bountyId, chainId: chain.id },
    { enabled: !!votingClaim }
  );

  const handleScrollToComments = () => {
    setInfiniteEnabled(false);
    document.getElementById('comments-section')?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
    setTimeout(() => {
      setInfiniteEnabled(true);
    }, 1000);
  };

  const pageClaims =
    claims.data?.pages.flatMap((page) =>
      (page.items || []).map((item) => ({
        ...item,
        chainId: item.chainId as ChainId,
      }))
    ) ?? [];

  // Only include claims belonging to this bounty on this chain.
  // Avoid duplicating a claim already present on the page or in voting.
  const linkedClaimData = linkedClaim.data;
  const validLinkedClaim =
    !!linkedClaimData &&
    linkedClaimData.bountyId === bountyId &&
    linkedClaimData.chainId === chain.id;

  const extraLinkedClaim =
    validLinkedClaim &&
    linkedClaimData &&
    !pageClaims.some((item) => item.id === linkedClaimData.id) &&
    linkedClaimData.id !== votingClaim?.id
      ? { ...linkedClaimData, chainId: linkedClaimData.chainId as ChainId }
      : null;

  const loadedClaims = extraLinkedClaim
    ? [extraLinkedClaim, ...pageClaims]
    : pageClaims;

  // Match the ClaimList display order:
  // voting claim first, followed by all other claims.
  // Avoid including the voting claim twice.
  const claimIds = [
    ...(votingClaim ? [votingClaim.id] : []),
    ...loadedClaims
      .filter((claim) => claim.id !== votingClaim?.id)
      .map((claim) => claim.id),
  ];

  return (
    <div>
      <div className='flex flex-row justify-between gap-x-2 py-4 pb-2 border-b border-dashed'>
        <div className='flex items-center'>
          {bountyClaimsCount.data === undefined ? (
            <span className='h-5 w-20 rounded bg-white/10 animate-pulse' />
          ) : (
            <span>{Number(bountyClaimsCount.data) || 0} claims</span>
          )}
        </div>
        <div
          onClick={handleScrollToComments}
          className='flex items-center px-2 py-1 rounded-md cursor-pointer hover:bg-white/20 transition-colors'
        >
          <CommentsIcon size={24} />
        </div>
      </div>

      {claims.isLoading ? (
        <ClaimListSkeleton
          count={
            bountyClaimsCount.data === undefined
              ? SKELETON_COUNT
              : Math.min(Number(bountyClaimsCount.data), PAGE_SIZE)
          }
        />
      ) : !claims.data || loadedClaims.length === 0 ? (
        <div className='flex items-center justify-center min-h-[15vh] mt-10 text-center text-sm text-[#D1ECFF]'>
          no claims yet. submit yours first!
        </div>
      ) : (
        <ClaimVoteProvider
          key={`${chain.id}-${bountyId}`}
          chainId={chain.id}
          bountyId={bountyId}
          claimIds={claimIds}
        >
        <ClaimViewerProvider
          key={`${chain.id}-${bountyId}`}
          claimIds={claimIds}
          totalClaims={Math.max(
            claimIds.length,
            Number(bountyClaimsCount.data) || 0
          )}
          hasNextPage={!!claims.hasNextPage}
          isFetchingNextPage={claims.isFetchingNextPage}
          loadMore={async () => {
            await claims.fetchNextPage();
          }}
        >
          <OpenLinkedClaim claimId={validLinkedClaim ? linkedClaimId : null} />
          <InfiniteScroll
            loadMore={async () =>
              infiniteEnabled && (await claims.fetchNextPage())
            }
            hasMore={
              infiniteEnabled &&
              claims.hasNextPage &&
              !claims.isFetchingNextPage
            }
            loader={
              <div key='loader' className='animate-pulse text-center'>
                Loading more...
              </div>
            }
            threshold={300}
          >
            <ClaimList
              votingClaim={
                votingClaim
                  ? {
                      ...votingClaim,
                      chainId: votingClaim.chainId as ChainId,
                    }
                  : null
              }
              claims={loadedClaims}
            />
          </InfiniteScroll>
        </ClaimViewerProvider>
        </ClaimVoteProvider>
      )}
    </div>
  );
}
