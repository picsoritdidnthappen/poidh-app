'use client';

import {
  createContext,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ArrowUp, ArrowDown } from 'lucide-react';
import { useAccount } from 'wagmi';
import { useConnectModal } from '@rainbow-me/rainbowkit';
import { TRPCClientError } from '@trpc/client';
import { trpc, trpcClient } from '@/trpc/client';
import { useSession } from '@/components/auth/SessionProvider';
import { SignInCancelledError } from '@/utils/sessionClient';
import { toastError } from '@/utils/errors';

type VoteValue = -1 | 0 | 1;

type VoteSummary = {
  claimId: number;
  upvotes: number;
  downvotes: number;
  score: number;
  voterCount: number;
  myVote: VoteValue;
  myWeight: number;
};

type VoteContextValue = {
  summaries: Map<number, VoteSummary>;
  pending: Set<number>;
  requiresPoints: (claimId: number) => boolean;
  vote: (
    claimId: number,
    direction: -1 | 1
  ) => Promise<void>;
};

const ClaimVoteContext =
  createContext<VoteContextValue | null>(null);

export function ClaimVoteProvider({
  chainId,
  bountyId,
  claimIds,
  children,
}: {
  chainId: number;
  bountyId: number;
  claimIds: number[];
  children: ReactNode;
}) {
  const account = useAccount();
  const { openConnectModal } = useConnectModal();
  const { withSession, isSignedIn } = useSession();
  const utils = trpc.useUtils();

  const address = account.address?.toLowerCase();
  const addressRef = useRef(address);
  addressRef.current = address;

  const [pending, setPending] = useState<Set<number>>(
    new Set()
  );

  const pendingRef = useRef<Set<number>>(new Set());

  const [ineligible, setIneligible] = useState<
    Record<number, string>
  >({});

  const supportedChainId =
    chainId === 1 ||
    chainId === 8453 ||
    chainId === 42161
      ? chainId
      : null;

  // Batch loaded claims rather than issuing a query
  // for each individual voting component.
  const uniqueIds = [...new Set(claimIds)].sort(
    (a, b) => a - b
  );

  const batches: number[][] = [];

  for (let i = 0; i < uniqueIds.length; i += 50) {
    batches.push(uniqueIds.slice(i, i + 50));
  }

  const inputs: {
    chainId: 1 | 42161 | 8453;
    bountyId: number;
    claimIds: number[];
    viewer?: string;
  }[] =
    supportedChainId === null
      ? []
      : batches.map((ids) => ({
          chainId: supportedChainId,
          bountyId,
          claimIds: ids,
          viewer: isSignedIn ? address : undefined,
        }));

  const queries = trpc.useQueries((t) =>
    inputs.map((input) =>
      t.claims.voteSummaries(input, {
        staleTime: 15_000,
        refetchOnWindowFocus: false,
      })
    )
  );

  const summaries = new Map<number, VoteSummary>();

  for (const query of queries) {
    for (const summary of query.data ?? []) {
      summaries.set(summary.claimId, summary);
    }
  }

  const vote = async (
    claimId: number,
    direction: -1 | 1
  ) => {
    if (
      supportedChainId === null ||
      pendingRef.current.has(claimId) ||
      !summaries.has(claimId)
    ) {
      return;
    }

    if (!address) {
      openConnectModal?.();
      return;
    }

    const network = supportedChainId;

    pendingRef.current.add(claimId);
    setPending(new Set(pendingRef.current));

    setIneligible((previous) => {
      const next = { ...previous };
      delete next[claimId];
      return next;
    });

    try {
      await withSession(async () => {
        if (addressRef.current !== address) {
          throw new SignInCancelledError();
        }

        let currentVote =
          summaries.get(claimId)?.myVote ?? 0;

        // Signing in may reveal an existing vote that
        // was not visible in the anonymous summaries.
        if (!isSignedIn) {
          const fresh =
            await trpcClient.claims.voteSummaries.query({
              chainId: network,
              bountyId,
              claimIds: [claimId],
              viewer: address,
            });

          currentVote = fresh[0]?.myVote ?? 0;
        }

        if (addressRef.current !== address) {
          throw new SignInCancelledError();
        }

        const nextVote: VoteValue =
          currentVote === direction ? 0 : direction;

        return trpcClient.claims.vote.mutate({
          claimId,
          bountyId,
          chainId: network,
          value: nextVote,
        });
      });

      // Refresh the shared totals for both the grid
      // and the full-screen claim viewer.
      await utils.claims.voteSummaries.invalidate();
    } catch (error) {
      if (error instanceof SignInCancelledError) {
        return;
      }

      if (
        error instanceof TRPCClientError &&
        error.data?.code === 'FORBIDDEN' &&
        error.message.includes('at least 1 poidh point')
      ) {
        setIneligible((previous) => ({
          ...previous,
          [claimId]: address,
        }));
      } else {
        toastError('failed to vote on claim', error);
      }
    } finally {
      pendingRef.current.delete(claimId);
      setPending(new Set(pendingRef.current));
    }
  };

  return (
    <ClaimVoteContext.Provider
      value={{
        summaries,
        pending,
        vote,
        requiresPoints: (claimId) =>
          !!address && ineligible[claimId] === address,
      }}
    >
      {children}
    </ClaimVoteContext.Provider>
  );
}

export default function ClaimVoteButtons({
  claimId,
}: {
  claimId: number;
}) {
  const context = useContext(ClaimVoteContext);

  // Claims displayed outside bounty pages do not
  // need to load voting data yet.
  if (!context) return null;

  const summary = context.summaries.get(claimId);
  const isPending = context.pending.has(claimId);
  const disabled = isPending || !summary;
  const currentVote = summary?.myVote ?? 0;

  const buttonClass = (direction: -1 | 1) =>
    `flex h-10 w-10 items-center justify-center
     rounded-full transition-colors
     disabled:opacity-50 disabled:cursor-not-allowed ${
       currentVote === direction
         ? 'bg-poidhRed text-white'
         : 'text-white/70 hover:bg-white/15 hover:text-white'
     }`;

  return (
    <div className='flex flex-col items-center gap-2'>
      <div
        className='inline-flex items-center gap-2 rounded-full border border-white/20 bg-poidhBlue/95 dark:bg-[#132b47] px-1 py-1 shadow-md'
        role='group'
        aria-label='community claim voting'
        aria-busy={isPending}
      >
        <button
          type='button'
          aria-label='upvote claim'
          aria-pressed={currentVote === 1}
          disabled={disabled}
          onClick={(event) => {
            event.stopPropagation();
            void context.vote(claimId, 1);
          }}
          className={buttonClass(1)}
        >
          <ArrowUp size={22} strokeWidth={2.5} />
        </button>

        <span
          className='min-w-10 text-center font-mono text-sm font-semibold tabular-nums text-white'
          aria-live='polite'
          title={
            summary
              ? `${summary.upvotes} weighted upvotes · ${summary.downvotes} weighted downvotes · ${summary.voterCount} voters`
              : 'loading votes'
          }
        >
          {summary?.score ?? '—'}
        </span>

        <button
          type='button'
          aria-label='downvote claim'
          aria-pressed={currentVote === -1}
          disabled={disabled}
          onClick={(event) => {
            event.stopPropagation();
            void context.vote(claimId, -1);
          }}
          className={buttonClass(-1)}
        >
          <ArrowDown size={22} strokeWidth={2.5} />
        </button>
      </div>

      {context.requiresPoints(claimId) && (
        <div
          role='alert'
          className='max-w-xs text-center text-xs text-white/90 normal-case'
        >
          <p>
            you need at least 1 poidh point to vote on
            claims
          </p>
          <a
            href='https://docs.poidh.xyz/features/poidh-score.html'
            target='_blank'
            rel='noopener noreferrer'
            onClick={(event) => event.stopPropagation()}
            className='mt-1 inline-block underline underline-offset-2 hover:text-white'
          >
            learn how to earn poidh points
          </a>
        </div>
      )}
    </div>
  );
}
