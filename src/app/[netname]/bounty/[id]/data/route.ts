import { NextRequest, NextResponse } from 'next/server';
import prisma from 'prisma/prisma';
import type { Netname, ChainId, Currency } from '@/utils/types';

const CHAIN_IDS: Record<Netname, ChainId> = {
  mainnet: 1,
  arbitrum: 42161,
  base: 8453,
  degen: 666666666,
};

const CURRENCIES: Record<Netname, Currency> = {
  mainnet: 'eth',
  arbitrum: 'eth',
  base: 'eth',
  degen: 'degen',
};

const APP_URL = 'https://poidh.xyz';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

const CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=0, must-revalidate',
  'Vercel-CDN-Cache-Control':
    'public, max-age=60, stale-while-revalidate=300, stale-if-error=3600',
};

function isVoteStartAction(action: string) {
  return action.toLowerCase().includes('submitted for vote');
}

function isVoteResolutionAction(action: string) {
  const normalized = action
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return (
    normalized.includes('vote resolved') ||
    normalized.includes('voting resolved') ||
    normalized.includes('resolved vote') ||
    normalized.includes('resolved voting') ||
    (normalized.includes('resolve') &&
      (normalized.includes('vote') || normalized.includes('voting')))
  );
}

function getVotingState(bounty: {
  inProgress: boolean;
  isVoting: boolean;
  isCanceled: boolean;
  transactions: {
    action: string;
    tx: string;
    timestamp: {
      toString(): string;
    };
  }[];
}) {
  const latestVoteStart = bounty.transactions.find((transaction) =>
    isVoteStartAction(transaction.action)
  );

  const latestVoteResolution = bounty.transactions.find((transaction) =>
    isVoteResolutionAction(transaction.action)
  );

  const voteStartedAt = latestVoteStart
    ? latestVoteStart.timestamp.toString()
    : null;

  let resolutionFoundInHistory = false;

  if (latestVoteStart && latestVoteResolution) {
    try {
      resolutionFoundInHistory =
        BigInt(latestVoteResolution.timestamp.toString()) >=
        BigInt(latestVoteStart.timestamp.toString());
    } catch {
      resolutionFoundInHistory =
        Number(latestVoteResolution.timestamp.toString()) >=
        Number(latestVoteStart.timestamp.toString());
    }
  }

  /*
   * Older indexed records may contain the vote start but not a
   * recognizable vote-resolution transaction.
   *
   * If the bounty has since been completed, that vote can no longer
   * be unresolved.
   */
  const resolvedByFinalBountyState =
    latestVoteStart !== undefined && !bounty.inProgress && !bounty.isCanceled;

  const voteResolved = resolutionFoundInHistory || resolvedByFinalBountyState;

  /*
   * A completed or canceled bounty can never have a vote that is
   * currently in progress.
   */
  const votingInProgress =
    bounty.inProgress && bounty.isVoting && !voteResolved && !bounty.isCanceled;

  return {
    votingInProgress,
    voteResolved,
    voteStartedAt,

    /*
     * Only expose a resolution transaction if we actually found one.
     * A completed historical bounty may therefore have:
     *
     * voteResolved: true
     * voteResolution: null
     */
    voteResolution:
      resolutionFoundInHistory && latestVoteResolution
        ? {
            tx: latestVoteResolution.tx,
            action: latestVoteResolution.action,
            timestamp: latestVoteResolution.timestamp.toString(),
          }
        : null,
  };
}

function getBountyStatus(
  bounty: {
    inProgress: boolean;
    isCanceled: boolean;
  },
  votingInProgress: boolean
) {
  if (bounty.isCanceled) {
    return {
      status: 'canceled',
      statusLabel: 'Canceled',
      statusEmoji: '❌',
      acceptingClaims: false,
    };
  }

  if (!bounty.inProgress) {
    return {
      status: 'completed',
      statusLabel: 'Completed',
      statusEmoji: '✅',
      acceptingClaims: false,
    };
  }

  return {
    status: 'in_progress',
    statusLabel: 'In progress',
    statusEmoji: '💰',
    acceptingClaims: !votingInProgress,
  };
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

export async function GET(
  _req: NextRequest,
  { params }: { params: { netname: string; id: string } }
) {
  const slug = params.netname as Netname;
  const chainId = CHAIN_IDS[slug];
  const id = Number(params.id);

  if (!chainId) {
    return NextResponse.json(
      { error: 'unknown chain' },
      {
        status: 400,
        headers: CORS_HEADERS,
      }
    );
  }

  if (Number.isNaN(id)) {
    return NextResponse.json(
      { error: 'invalid bounty id' },
      {
        status: 400,
        headers: CORS_HEADERS,
      }
    );
  }

  try {
    const bounty = await prisma.bounties.findUniqueOrThrow({
      where: {
        id_chainId: {
          id,
          chainId,
        },
      },

      include: {
        ban: {
          take: 1,
        },

        participations: {
          select: {
            userAddress: true,
          },

          take: 2,
        },

        extra: true,

        transactions: {
          select: {
            claimId: true,
            action: true,
            tx: true,
            timestamp: true,
          },

          orderBy: {
            timestamp: 'desc',
          },
        },
      },
    });

    const { participations, extra, transactions, ...bountyData } = bounty;

    const { amountSort, ...extraData } = extra;

    const votingState = getVotingState({
      inProgress: bounty.inProgress,
      isVoting: bounty.isVoting,
      isCanceled: bounty.isCanceled,
      transactions,
    });

    const bountyStatus = getBountyStatus(bounty, votingState.votingInProgress);

    const [claims, comments] = await Promise.all([
      prisma.claims.findMany({
        where: {
          bountyId: id,
          chainId,

          ban: {
            none: {},
          },
        },

        orderBy: [
          {
            isAccepted: 'desc',
          },
          {
            id: 'desc',
          },
        ],
      }),

      prisma.comments.findMany({
        where: {
          bountyId: id,
          chainId,
          deletedAt: null,
        },

        include: {
          reactions: {
            select: {
              type: true,
            },
          },
        },

        orderBy: {
          createdAt: 'asc',
        },
      }),
    ]);

    const uniqueUsers = [
      ...new Set([
        ...claims.map((claim) => claim.issuer.toLowerCase()),
        ...comments.map((comment) => comment.userAddress.toLowerCase()),
      ]),
    ];

    // Public data requests are read-only. Use cached identities without
    // triggering live name resolution, Neynar requests or cache writes.
    const cachedUsers = uniqueUsers.length
      ? await prisma.usersExtra.findMany({
          where: {
            address: { in: uniqueUsers },
          },
          select: {
            address: true,
            gwei: true,
            wei: true,
            ens: true,
            degenName: true,
            farcasterTag: true,
            twitterTag: true,
          },
        })
      : [];

    const nameByAddress = new Map(
      cachedUsers.map((user) => [
        user.address.toLowerCase(),
        user.gwei || user.wei || user.ens || user.degenName || null,
      ])
    );

    const neynarByAddress = new Map(
      cachedUsers.map((user) => [user.address.toLowerCase(), user])
    );

    // The existing bounty query already loads these events. Only assign
    // creation times from claim creation, never from a vote or payout.
    const createdById = new Map<number, (typeof transactions)[number]>();
    for (const event of transactions) {
      if (event.claimId !== null && event.action === 'claim created') {
        createdById.set(event.claimId, event);
      }
    }
    const claimsData = claims.map((claim) => {
      const created = createdById.get(claim.id);
      const issuerLower = claim.issuer.toLowerCase();

      const neynarUser = neynarByAddress.get(issuerLower);

      return {
        claimId: claim.id,
        onChainId: claim.onChainId,
        claimUrl: `${APP_URL}/${slug}/bounty/${id}?claim=${claim.id}`,
        creationTx: created?.tx ?? null,
        createdAt: created?.timestamp.toString() ?? null,
        uri: claim.url,

        isAccepted: claim.isAccepted,

        issuerAddress: claim.issuer,

        issuerName: nameByAddress.get(issuerLower) ?? null,

        farcasterHandle: neynarUser?.farcasterTag ?? null,

        twitterHandle: neynarUser?.twitterTag ?? null,

        profileUrl: `${APP_URL}/account/${issuerLower}`,

        profileDataUrl: `${APP_URL}/account/${issuerLower}/data`,

        title: claim.title,
        description: claim.description,
      };
    });

    const acceptedClaim = claimsData.find((claim) => claim.isAccepted);

    const winningClaim = acceptedClaim
      ? {
          claimId: acceptedClaim.claimId,
          onChainId: acceptedClaim.onChainId,
          claimUrl: acceptedClaim.claimUrl,
          createdAt: acceptedClaim.createdAt,
          creationTx: acceptedClaim.creationTx,

          title: acceptedClaim.title,

          description: acceptedClaim.description,

          uri: acceptedClaim.uri,

          winner: {
            address: acceptedClaim.issuerAddress,

            name: acceptedClaim.issuerName,

            farcasterHandle: acceptedClaim.farcasterHandle,

            twitterHandle: acceptedClaim.twitterHandle,

            profileUrl: acceptedClaim.profileUrl,

            profileDataUrl: acceptedClaim.profileDataUrl,
          },
        }
      : null;

    const commentsData = comments.map((comment) => {
      const authorLower = comment.userAddress.toLowerCase();

      const neynarUser = neynarByAddress.get(authorLower);

      const { upvotes, downvotes } = comment.reactions.reduce(
        (acc, reaction) => {
          if (reaction.type === 'upvote') {
            acc.upvotes += 1;
          } else if (reaction.type === 'downvote') {
            acc.downvotes += 1;
          }

          return acc;
        },
        {
          upvotes: 0,
          downvotes: 0,
        }
      );

      return {
        commentId: comment.id,
        parentId: comment.parentId,
        body: comment.body,
        createdAt: comment.createdAt,

        authorAddress: comment.userAddress,
        isBountyIssuer: authorLower === bounty.issuer.toLowerCase(),

        authorName: nameByAddress.get(authorLower) ?? null,

        farcasterHandle: neynarUser?.farcasterTag ?? null,

        twitterHandle: neynarUser?.twitterTag ?? null,

        profileUrl: `${APP_URL}/account/${authorLower}`,

        profileDataUrl: `${APP_URL}/account/${authorLower}/data`,

        upvotes,
        downvotes,
      };
    });

    return NextResponse.json(
      {
        ...bountyData,

        description:
          bountyData.chainId === 8453 && bountyData.id === 1520
            ? bountyData.description.replace(
                /^fully offline AI models as far as I could,/,
                'I spent October pushing small, fully offline AI models as far as I could,'
              )
              : bountyData.chainId === 1 && bountyData.id === 51
                ? `${bountyData.description.trimEnd()}\n\n**📅 Deadline to submit a claim: December 31, 2026 at 11:59 PM PST.**`
              : bountyData.chainId === 8453 && bountyData.id === 1617
              ? bountyData.description
                  .replace(/\r?\nBounty #002 — Give Your Agent a Computational Research Laboratory[\s\S]*$/, '')
                  .replace(
                    'https://github.com/ivxxbeats/DartLab-Genome/discussions/8',
                    'https://github.com/ivxxbeats/DartLab-Genome/discussions/12'
                  )
              : bountyData.chainId === 8453 && bountyData.id === 1618
              ? bountyData.description
                  .replace(
                    /^(Official rules and submission thread:\r?\n)#12[ \t]*$/m,
                    '$1https://github.com/ivxxbeats/DartLab-Genome/discussions/8'
                  )
                  .replace(
                    /^(Companion research bounty:\r?\n)#8[ \t]*$/m,
                    '$1https://github.com/ivxxbeats/DartLab-Genome/discussions/12'
                  )
              : bountyData.description,

        extra: extraData,

        status: bountyStatus.status,

        statusLabel: bountyStatus.statusLabel,

        statusEmoji: bountyStatus.statusEmoji,

        acceptingClaims: bountyStatus.acceptingClaims,

        votingInProgress: votingState.votingInProgress,

        voteResolved: votingState.voteResolved,

        voteStartedAt: votingState.voteStartedAt,

        voteResolution: votingState.voteResolution,

        winningClaim,

        generatedAt: new Date().toISOString(),
        claimCount: claimsData.length,
        hasClaims: claimsData.length > 0,

        hasParticipants: participations.length > 1,

        priceUsd: amountSort,

        currency: CURRENCIES[slug],

        url: `${APP_URL}/${slug}/bounty/${id}`,

        skillUrl: `${APP_URL}/skill.md`,

        docsUrl: 'https://docs.poidh.xyz/',

        githubUrl: 'https://github.com/picsoritdidnthappen/poidh-app',

        claims: claimsData,
        comments: commentsData,
      },
      {
        headers: {
          ...CORS_HEADERS,
          ...CACHE_HEADERS,
        },
      }
    );
  } catch {
    return NextResponse.json(
      {
        error: 'not found',
      },
      {
        status: 404,
        headers: CORS_HEADERS,
      }
    );
  }
}



