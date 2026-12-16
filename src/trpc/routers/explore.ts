import { z } from 'zod';
import { Prisma } from 'generated/prisma/client';
import prisma from 'prisma/prisma';
import { baseProcedure } from '../init';

type ExploreRow = {
  id: number; chainId: number; onChainId: number; title: string;
  description: string; amount: string; issuer: string; createdAt: number;
  inProgress: boolean; isCanceled: boolean; isMultiplayer: boolean;
  isVoting: boolean; hasParticipants: boolean; amountSort: number;
  album: string; claimCount: number; sortKey: number;
};

const inputSchema = z.object({
  keyword: z.string().max(120).default(''),
  status: z.enum(['open', 'voting', 'completed', 'all']).default('open'),
  sort: z.enum(['newest', 'oldest', 'highest', 'lowest', 'fewest', 'most']).default('newest'),
  chain: z.enum(['all', '1', '8453', '42161', '666666666']).default('all'),
  minReward: z.number().finite().min(0).max(1_000_000).default(0),
  claims: z.enum(['any', 'zero', 'few', 'many']).default('any'),
  album: z.string().max(120).default(''),
  mode: z.enum(['all', 'solo', 'open']).default('all'),
  limit: z.number().int().min(1).max(30).default(15),
  cursor: z.object({
    key: z.number().finite(),
    chainId: z.number().int(),
    id: z.number().int().nonnegative(),
  }).nullish(),
});

// No user-provided SQL fragments. All text/numeric inputs are bound parameters.
function likeLiteral(text: string) {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export const exploreRouter = {
  bounties: baseProcedure.input(inputSchema).query(async ({ input }) => {
    const filters: Prisma.Sql[] = [
      Prisma.sql`NOT b.is_canceled`,
      Prisma.sql`b.chain_id IN (1, 8453, 42161, 666666666)`,
      Prisma.sql`NOT EXISTS (SELECT 1 FROM "Ban" x WHERE x.bounty_id = b.id AND x.chain_id = b.chain_id)`,
    ];
    if (input.status === 'open') filters.push(Prisma.sql`b.in_progress AND NOT b.is_voting`);
    if (input.status === 'voting') filters.push(Prisma.sql`b.in_progress AND b.is_voting`);
    if (input.status === 'completed') filters.push(Prisma.sql`NOT b.in_progress`);
    if (input.chain !== 'all') filters.push(Prisma.sql`b.chain_id = ${Number(input.chain)}`);
    if (input.minReward > 0) filters.push(Prisma.sql`e.amount_sort >= ${input.minReward}`);
    if (input.mode !== 'all') filters.push(Prisma.sql`b.is_multiplayer = ${input.mode === 'open'}`);
    if (input.album.trim()) filters.push(Prisma.sql`LOWER(e.album) = LOWER(${input.album.trim()})`);
    if (input.keyword.trim()) {
      const pattern = `%${likeLiteral(input.keyword.trim())}%`;
      filters.push(Prisma.sql`(b.title ILIKE ${pattern} OR b.description ILIKE ${pattern})`);
    }

    const countsFirst = input.claims !== 'any' || input.sort === 'fewest' || input.sort === 'most';
    const asc = ['oldest', 'lowest', 'fewest'].includes(input.sort);
    const direction = asc ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    const comparison = asc ? Prisma.sql`>` : Prisma.sql`<`;
    const key = input.sort === 'highest' || input.sort === 'lowest'
      ? Prisma.sql`r.amount_sort`
      : input.sort === 'fewest' || input.sort === 'most'
      ? Prisma.sql`r.claim_count`
      : Prisma.sql`r.created_at`;
    const keyType = input.sort === 'highest' || input.sort === 'lowest'
      ? Prisma.sql`double precision`
      : Prisma.sql`numeric`;
    const claimFilter = input.claims === 'zero' ? Prisma.sql`r.claim_count = 0`
      : input.claims === 'few' ? Prisma.sql`r.claim_count BETWEEN 1 AND 5`
      : input.claims === 'many' ? Prisma.sql`r.claim_count >= 6` : Prisma.sql`TRUE`;
    const afterCursor = input.cursor
      ? Prisma.sql`(${key}, r.chain_id, r.id) ${comparison} (${input.cursor.key}::${keyType}, ${input.cursor.chainId}, ${input.cursor.id})`
      : Prisma.sql`TRUE`;

    // Count only public claims. For ordinary date/reward browsing, first
    // select the page and then count its claims, rather than aggregating the
    // entire matching history. Claim-count filters/sorts count before paging.
    const countClaims = (scope: Prisma.Sql) => Prisma.sql`
      SELECT c.bounty_id, c.chain_id, COUNT(*)::int AS claim_count
      FROM "Claims" c JOIN ${scope} s ON s.id = c.bounty_id AND s.chain_id = c.chain_id
      WHERE NOT EXISTS (SELECT 1 FROM "Ban" x WHERE x.claim_id = c.id AND x.chain_id = c.chain_id)
      GROUP BY c.bounty_id, c.chain_id`;
    const pageFrom = (scope: Prisma.Sql) => Prisma.sql`
      SELECT r.*, ${key} AS sort_key FROM ${scope} r
      WHERE ${claimFilter} AND ${afterCursor}
      ORDER BY ${key} ${direction}, r.chain_id ${direction}, r.id ${direction}
      LIMIT ${input.limit + 1}`;
    const paging = countsFirst ? Prisma.sql`
      counts AS (${countClaims(Prisma.sql`eligible`)}),
      ranked AS (SELECT e.*, COALESCE(c.claim_count, 0)::int AS claim_count
        FROM eligible e LEFT JOIN counts c ON c.bounty_id = e.id AND c.chain_id = e.chain_id),
      page AS (${pageFrom(Prisma.sql`ranked`)})`
      : Prisma.sql`
      page AS (${pageFrom(Prisma.sql`eligible`)}),
      counts AS (${countClaims(Prisma.sql`page`)})`;

    const rows = await prisma.$queryRaw<ExploreRow[]>(Prisma.sql`
      WITH eligible AS (
        SELECT b.id, b.chain_id, b.created_at, e.amount_sort, e.album
        FROM "Bounties" b JOIN "BountiesExtra" e ON e.bounty_id = b.id AND e.chain_id = b.chain_id
        WHERE ${Prisma.join(filters, ' AND ')}
      ), ${paging}
      SELECT b.id, b.chain_id AS "chainId", b.on_chain_id AS "onChainId",
        b.title, b.description, b.amount, b.issuer,
        b.created_at::double precision AS "createdAt", b.in_progress AS "inProgress",
        b.is_canceled AS "isCanceled", b.is_multiplayer AS "isMultiplayer", b.is_voting AS "isVoting",
        p.amount_sort AS "amountSort", p.album,
        ${countsFirst ? Prisma.sql`p.claim_count` : Prisma.sql`COALESCE(c.claim_count, 0)::int`} AS "claimCount",
        EXISTS (SELECT 1 FROM "ParticipationsBounties" t WHERE t.bounty_id = b.id AND t.chain_id = b.chain_id LIMIT 1 OFFSET 1) AS "hasParticipants",
        p.sort_key::double precision AS "sortKey"
      FROM page p JOIN "Bounties" b ON b.id = p.id AND b.chain_id = p.chain_id
      ${countsFirst ? Prisma.empty : Prisma.sql`LEFT JOIN counts c ON c.bounty_id = p.id AND c.chain_id = p.chain_id`}
      ORDER BY p.sort_key ${direction}, p.chain_id ${direction}, p.id ${direction}`);
    const page = rows.slice(0, input.limit);
    const last = page[page.length - 1];
    return {
      items: page.map(({ sortKey, ...bounty }) => ({ ...bounty, hasClaims: bounty.claimCount > 0 })),
      nextCursor: rows.length > input.limit && last
        ? { key: last.sortKey, chainId: last.chainId, id: last.id }
        : undefined,
    };
  }),
};
