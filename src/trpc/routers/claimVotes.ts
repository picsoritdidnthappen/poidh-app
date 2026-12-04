import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import prisma from 'prisma/prisma';
import { authedProcedure, baseProcedure } from '../init';
import { getClaimVotingPower } from '../claimVoteWeight';

const chainIdSchema = z.union([
  z.literal(1),
  z.literal(8453),
  z.literal(42161),
]);

const idSchema = z.number().int().min(0).max(2147483647);

const addressSchema = z.string().regex(/^0x[a-fA-F0-9]{40}$/);

const voteSchema = z.union([
  z.literal(-1),
  z.literal(0),
  z.literal(1),
]);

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

export const claimVotingProcedures = {
  // Rank all public claims within a bounty by weighted
  // community votes, regardless of pagination.
  rankClaimIds: baseProcedure
    .input(
      z.object({
        chainId: chainIdSchema,
        bountyId: idSchema,
      })
    )
    .query(async ({ input }) => {
      const claims = await prisma.claims.findMany({
        where: {
          chainId: input.chainId,
          bountyId: input.bountyId,
          ban: { none: {} },
          bounty: {
            is: {
              ban: { none: {} },
            },
          },
        },
        select: {
          id: true,
          isAccepted: true,
        },
      });

      if (!claims.length) return [];

      const scores = new Map<number, number>();
      const claimIds = claims.map((claim) => claim.id);

      // Process large bounties in batches to avoid
      // excessive database query parameters.
      for (let i = 0; i < claimIds.length; i += 1000) {
        const totals = await prisma.claimVotes.groupBy({
          by: ['claimId', 'value'],
          where: {
            chainId: input.chainId,
            claimId: {
              in: claimIds.slice(i, i + 1000),
            },
          },
          _sum: {
            weight: true,
          },
        });

        for (const total of totals) {
          scores.set(
            total.claimId,
            (scores.get(total.claimId) ?? 0) +
              total.value * (total._sum.weight ?? 0)
          );
        }
      }

      return claims
        .sort((a, b) => {
          // Accepted claims always retain priority.
          if (a.isAccepted !== b.isAccepted) {
            return a.isAccepted ? -1 : 1;
          }

          const scoreDifference =
            (scores.get(b.id) ?? 0) -
            (scores.get(a.id) ?? 0);

          // Highest score first, newest first on ties.
          return scoreDifference || b.id - a.id;
        })
        .map((claim) => claim.id);
    }),

  // Fetch a small batch of claims while preserving
  // the ranking order supplied by the client.
  fetchRankedClaims: baseProcedure
    .input(
      z.object({
        chainId: chainIdSchema,
        bountyId: idSchema,
        claimIds: z.array(idSchema).max(50),
      })
    )
    .query(async ({ input }) => {
      const claimIds = [...new Set(input.claimIds)];

      if (!claimIds.length) return [];

      const claims = await prisma.claims.findMany({
        where: {
          chainId: input.chainId,
          bountyId: input.bountyId,
          id: { in: claimIds },
          ban: { none: {} },
          bounty: {
            is: {
              ban: { none: {} },
            },
          },
        },
      });

      const claimsById = new Map(
        claims.map((claim) => [claim.id, claim])
      );

      // Preserve the requested ranking order.
      return claimIds.flatMap((id) => {
        const claim = claimsById.get(id);
        return claim ? [claim] : [];
      });
    }),

  // Retrieve weighted community vote totals in batches.
  voteSummaries: baseProcedure
    .input(
      z.object({
        chainId: chainIdSchema,
        bountyId: idSchema,
        claimIds: z.array(idSchema).max(100),
        viewer: addressSchema.optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      const claimIds = [...new Set(input.claimIds)];

      if (!claimIds.length) return [];

      const session = await ctx.getSession();

      const address =
        session &&
        input.viewer?.toLowerCase() ===
          session.address.toLowerCase()
          ? session.address.toLowerCase()
          : undefined;

      // Only include public claims belonging to this bounty.
      const claims = await prisma.claims.findMany({
        where: {
          id: { in: claimIds },
          chainId: input.chainId,
          bountyId: input.bountyId,
          ban: { none: {} },
          bounty: {
            is: {
              ban: { none: {} },
            },
          },
        },
        select: {
          id: true,
        },
      });

      const validIds = claims.map((claim) => claim.id);

      if (!validIds.length) return [];

      const where = {
        chainId: input.chainId,
        claimId: { in: validIds },
      };

      const [totals, myVotes] = await Promise.all([
        prisma.claimVotes.groupBy({
          by: ['claimId', 'value'],
          where,
          _sum: {
            weight: true,
          },
          _count: {
            _all: true,
          },
        }),
        address
          ? prisma.claimVotes.findMany({
              where: {
                ...where,
                address,
              },
              select: {
                claimId: true,
                value: true,
                weight: true,
              },
            })
          : Promise.resolve([]),
      ]);

      const summaries = new Map<number, VoteSummary>();

      for (const claimId of validIds) {
        summaries.set(claimId, {
          claimId,
          upvotes: 0,
          downvotes: 0,
          score: 0,
          voterCount: 0,
          myVote: 0,
          myWeight: 0,
        });
      }

      for (const total of totals) {
        const summary = summaries.get(total.claimId);

        if (!summary) continue;

        if (total.value === 1) {
          summary.upvotes = total._sum.weight ?? 0;
        }

        if (total.value === -1) {
          summary.downvotes = total._sum.weight ?? 0;
        }

        summary.voterCount += total._count._all;
      }

      for (const vote of myVotes) {
        const summary = summaries.get(vote.claimId);

        if (!summary) continue;

        summary.myVote = vote.value === 1 ? 1 : -1;
        summary.myWeight = vote.weight;
      }

      return [...summaries.values()].map((summary) => ({
        ...summary,
        score: 1 + summary.upvotes - summary.downvotes,
      }));
    }),

  // Cast, reverse or remove a community claim vote.
  // This is entirely independent of onchain bounty voting.
  vote: authedProcedure
    .input(
      z.object({
        claimId: idSchema,
        bountyId: idSchema,
        chainId: chainIdSchema,
        value: voteSchema,
      })
    )
    .mutation(async ({ ctx, input }) => {
      const address = ctx.session.address.toLowerCase();

      const voteKey = {
        claimId: input.claimId,
        chainId: input.chainId,
        address,
      };

      // Users can always remove their own existing vote,
      // even if their poidh score has since decreased.
      if (input.value === 0) {
        await prisma.claimVotes.deleteMany({
          where: voteKey,
        });

        return { ok: true, weight: 0 };
      }

      // Claims are indexed through database views, so
      // validate existence and moderation status here.
      const claim = await prisma.claims.findFirst({
        where: {
          id: input.claimId,
          chainId: input.chainId,
          bountyId: input.bountyId,
          ban: { none: {} },
          bounty: {
            is: {
              ban: { none: {} },
            },
          },
        },
        select: {
          id: true,
        },
      });

      if (!claim) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'claim not found',
        });
      }

      // Calculate voting power on the server.
      // Never trust a score or weight supplied by the client.
      const { poidhScore, weight } =
        await getClaimVotingPower(address);

      if (poidhScore < 1 || weight < 1) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'you need at least 1 poidh point to vote on claims',
        });
      }

      await prisma.claimVotes.upsert({
        where: {
          claimId_chainId_address: voteKey,
        },
        create: {
          ...voteKey,
          value: input.value,
          weight,
        },
        update: {
          value: input.value,
          weight,
        },
      });

      return {
        ok: true,
        weight,
      };
    }),
};
