import { useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import { useSearchParams } from 'next/navigation';
import { FormControl, MenuItem, Select } from '@mui/material';
import { useQuery, useInfiniteQuery } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';

import { trpc, trpcClient } from '@/trpc/client';
import { useChainInfo } from '@/hooks/useChainInfo';
import InfiniteScroll from 'react-infinite-scroller';
import ClaimList, { ClaimListSkeleton } from '../claims/ClaimList';
import {
  ClaimViewerProvider,
  useClaimViewer,
} from '../claims/ClaimViewerContext';
import { CommentsIcon, SortIcon } from '@/components/global/Icons';
import { ChainId } from '@/utils/types';
import { ClaimVoteProvider } from '../claims/ClaimVoteButtons';

const PAGE_SIZE = 10;
const SKELETON_COUNT = 4;

type ClaimSortType = 'date' | 'votes';

// Open the linked claim once, including when changing sort modes.
function OpenLinkedClaim({
  claimId,
  claimKey,
  openedRef,
}: {
  claimId: number | null;
  claimKey: string;
  openedRef: MutableRefObject<string | null>;
}) {
  const viewer = useClaimViewer();

  useEffect(() => {
    if (
      claimId === null ||
      !viewer ||
      !viewer.claimIds.includes(claimId) ||
      openedRef.current === claimKey
    ) {
      return;
    }

    openedRef.current = claimKey;
    viewer.openClaim(claimId);
  }, [claimId, claimKey, openedRef, viewer]);

  return null;
}

export default function BountyClaims({
  bountyId,
}: {
  bountyId: number;
}) {
  const chain = useChainInfo();

  const [infiniteEnabled, setInfiniteEnabled] = useState(true);
  const [sortType, setSortType] =
    useState<ClaimSortType>('date');

  const [sortRevision, setSortRevision] = useState(0);

  const openedLinkedClaimRef = useRef<string | null>(null);

  const searchParams = useSearchParams();
  const rawClaimId = searchParams.get('claim');

  const linkedClaimId =
    rawClaimId && /^[1-9]\d{0,11}$/.test(rawClaimId)
      ? Number(rawClaimId)
      : null;

  const supportedChainId: 1 | 8453 | 42161 | null =
    chain.id === 1 ||
    chain.id === 8453 ||
    chain.id === 42161
      ? chain.id
      : null;

  const isRanked =
    sortType === 'votes' && supportedChainId !== null;

  // Preserve the existing date-based pagination.
  const dateClaims = trpc.claims.fetchBountyClaims.useInfiniteQuery(
    {
      bountyId,
      chainId: chain.id,
      limit: PAGE_SIZE,
    },
    {
      getNextPageParam: (lastPage) => lastPage.nextCursor,
      enabled: !isNaN(bountyId) && !isRanked,
    }
  );

  // Retrieve a snapshot of the complete bounty ranking.
  // Voting updates totals without reshuffling the cards.
  const rankedIds = useQuery({
    queryKey: [
      'claim-vote-ranking',
      chain.id,
      bountyId,
      sortRevision,
    ],
    queryFn: async () => {
      if (supportedChainId === null) {
        return [];
      }

      return trpcClient.claims.rankClaimIds.query({
        chainId: supportedChainId,
        bountyId,
      });
    },
    enabled: isRanked && !isNaN(bountyId),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  // Retrieve only one page of actual claim data at a time.
  const rankedClaims = useInfiniteQuery({
    // Share the existing claims query namespace so
    // claim settlement refetches can refresh these pages.
    queryKey: [
      ...getQueryKey(trpc.claims.fetchBountyClaims),
      {
        type: 'infinite',
        input: {
          chainId: chain.id,
          bountyId,
          sortType: 'votes',
          sortRevision,
          rankedIds: rankedIds.data,
        },
      },
    ],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const ids = rankedIds.data ?? [];

      if (supportedChainId === null) {
        return {
          items: [],
          nextCursor: undefined,
        };
      }

      const pageIds = ids.slice(
        pageParam,
        pageParam + PAGE_SIZE
      );

      const items = pageIds.length
        ? await trpcClient.claims.fetchRankedClaims.query({
            chainId: supportedChainId,
            bountyId,
            claimIds: pageIds,
          })
        : [];

      const nextOffset = pageParam + pageIds.length;

      return {
        items,
        nextCursor:
          nextOffset < ids.length
            ? nextOffset
            : undefined,
      };
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: isRanked && rankedIds.data !== undefined,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  const claims = isRanked ? rankedClaims : dateClaims;

  const isLoading =
    claims.isLoading ||
    (isRanked && rankedIds.isPending);

  const hasError =
    claims.isError ||
    (isRanked && rankedIds.isError);

  const changeSort = (newSort: ClaimSortType) => {
    if (newSort === sortType) return;

    // Switching back to votes creates a fresh ranking.
    if (newSort === 'votes') {
      setSortRevision((previous) => previous + 1);
    }

    setSortType(newSort);
  };

  // Shared claims may be older than the first page.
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

  const { data: votingClaim } =
    trpc.claims.fetchVotingClaimByBountyId.useQuery({
      bountyId,
      chainId: chain.id,
    });

  trpc.bounties.fetchVoting.useQuery(
    { bountyId, chainId: chain.id },
    { enabled: !!votingClaim }
  );

  const handleScrollToComments = () => {
    setInfiniteEnabled(false);

    document
      .getElementById('comments-section')
      ?.scrollIntoView({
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

  // Keep newly accepted claims at the top if claim
  // details are refreshed during a ranked session.
  if (isRanked) {
    pageClaims.sort(
      (a, b) => Number(b.isAccepted) - Number(a.isAccepted)
    );
  }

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
      ? {
          ...linkedClaimData,
          chainId: linkedClaimData.chainId as ChainId,
        }
      : null;

  const loadedClaims = extraLinkedClaim
    ? [extraLinkedClaim, ...pageClaims]
    : pageClaims;

  // Match the ClaimList display order.
  const claimIds = [
    ...(votingClaim ? [votingClaim.id] : []),
    ...loadedClaims
      .filter((claim) => claim.id !== votingClaim?.id)
      .map((claim) => claim.id),
  ];

  return (
    <div>
      <div className='flex flex-row justify-between gap-x-2 py-4 pb-2 border-b border-dashed'>
        <div className='flex items-center gap-3'>
          {bountyClaimsCount.data === undefined ? (
            <span className='h-5 w-20 rounded bg-white/10 animate-pulse' />
          ) : (
            <span>
              {Number(bountyClaimsCount.data) || 0} claims
            </span>
          )}

          {supportedChainId !== null && (
            <FormControl className='h-[36px] md:h-[42px]'>
              <Select
                id='claim-sort-select'
                value={sortType}
                inputProps={{
                  'aria-label': 'sort claims',
                }}
                className='h-full py-0 rounded-full'
                sx={{
                  color: 'white',
                  '& .MuiSvgIcon-root': { color: 'white' },
                  '& fieldset': {
                    borderColor: 'white',
                  },
                  '&:hover .MuiOutlinedInput-notchedOutline': {
                    borderColor: 'white !important',
                  },
                  '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                    borderColor: 'white !important',
                  },
                }}
                MenuProps={{
                  sx: {
                    '& .MuiPaper-root': {
                      backdropFilter: 'blur(8px)',
                      background:
                        'linear-gradient(to top, rgba(209, 236, 255, 0.2) 10%, rgba(209, 236, 255, 0.1) 30%, rgba(209, 236, 255, 0.05) 50%)',
                      color: '#FFF',
                      marginTop: '0.25rem',
                    },
                    '& .MuiMenuItem-root': {
                      fontFamily: 'GeistMono-Regular',
                      fontSize: '0.875rem',
                    },
                  },
                }}
                renderValue={() => <SortIcon size={18} />}
                onChange={(e) =>
                  changeSort(e.target.value as ClaimSortType)
                }
              >
                <MenuItem value='votes' className='color-white'>
                  by votes
                </MenuItem>

                <MenuItem value='date' className='color-white'>
                  by date
                </MenuItem>
              </Select>
            </FormControl>
          )}
        </div>

        <div
          onClick={handleScrollToComments}
          className='flex items-center px-2 py-1 rounded-md cursor-pointer hover:bg-white/20 transition-colors'
        >
          <CommentsIcon size={24} />
        </div>
      </div>

      {isLoading ? (
        <ClaimListSkeleton
          count={
            bountyClaimsCount.data === undefined
              ? SKELETON_COUNT
              : Math.min(
                  Number(bountyClaimsCount.data),
                  PAGE_SIZE
                )
          }
        />
      ) : hasError && !claims.data ? (
        <div className='flex flex-col items-center justify-center min-h-[15vh] mt-10 gap-3 text-center text-sm text-[#D1ECFF]'>
          <span>could not load claims</span>

          <button
            type='button'
            className='underline underline-offset-2'
            onClick={() => {
              if (isRanked && rankedIds.isError) {
                void rankedIds.refetch();
              } else {
                void claims.refetch();
              }
            }}
          >
            try again
          </button>
        </div>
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
            <OpenLinkedClaim
              claimId={
                validLinkedClaim ? linkedClaimId : null
              }
              claimKey={`${chain.id}-${bountyId}-${linkedClaimId}`}
              openedRef={openedLinkedClaimRef}
            />

            <InfiniteScroll
              key={`${chain.id}-${bountyId}-${sortType}-${sortRevision}`}
              loadMore={async () =>
                infiniteEnabled &&
                (await claims.fetchNextPage())
              }
              hasMore={
                infiniteEnabled &&
                !!claims.hasNextPage &&
                !claims.isFetchingNextPage
              }
              loader={
                <div
                  key='loader'
                  className='animate-pulse text-center'
                >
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
