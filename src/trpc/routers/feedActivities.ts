import prisma from 'prisma/prisma';
import type { Prisma } from 'generated/prisma/client';
import { z } from 'zod';
import { baseProcedure } from '../init';
import { FEED_TYPES, FEED_CHAINS } from '@/utils/feed';

// A separate feed procedure keeps the existing accounts.activities API and
// notification polling unchanged. Filter and page each source before merging.
const cursorSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('tx'), timestampMs: z.number().int().nonnegative().max(8640000000000000), chainId: z.number().int(), tx: z.string().max(200), index: z.number().int() }),
  z.object({ kind: z.literal('comment'), timestampMs: z.number().int().nonnegative().max(8640000000000000), id: z.number().int() }),
]);
type Cursor = z.infer<typeof cursorSchema>;
const claimSelect = { id: true, chainId: true, title: true, url: true, issuer: true } as const;
const bountySelect = { id: true, chainId: true, title: true, issuer: true, amount: true } as const;

function txAfter(cursor: Cursor): Prisma.TransactionsWhereInput {
  const second = String(Math.floor(cursor.timestampMs / 1000));
  if (cursor.kind === 'comment') return { timestamp: { lte: second } };
  return { OR: [
    { timestamp: { lt: second } },
    { timestamp: second, chainId: { lt: cursor.chainId } },
    { timestamp: second, chainId: cursor.chainId, tx: { lt: cursor.tx } },
    { timestamp: second, chainId: cursor.chainId, tx: cursor.tx, index: { lt: cursor.index } },
  ] };
}
function commentAfter(cursor: Cursor): Prisma.CommentsWhereInput {
  const date = new Date(cursor.timestampMs);
  return cursor.kind === 'tx' ? { createdAt: { lt: date } } : { OR: [
    { createdAt: { lt: date } }, { createdAt: date, id: { lt: cursor.id } },
  ] };
}
// Comments precede transactions at the same instant. Transaction hashes are
// indexed hexadecimal strings; use the same descending key order in both sources.
function compareCursor(a: Cursor, b: Cursor) {
  if (a.timestampMs !== b.timestampMs) return b.timestampMs - a.timestampMs;
  if (a.kind === 'comment' && b.kind === 'comment') return b.id - a.id;
  if (a.kind === 'tx' && b.kind === 'tx') {
    return b.chainId - a.chainId || (a.tx < b.tx ? 1 : a.tx > b.tx ? -1 : 0) || b.index - a.index;
  }
  return a.kind === 'comment' ? -1 : 1;
}

// Cache only the public first page of transactions per chain and filter,
// including the unified 'all' key. Comments and winner lookups stay live.
async function readTransactions(filters: Prisma.TransactionsWhereInput[], take: number) {
  return prisma.transactions.findMany({
    where: { AND: filters },
    include: { bounty: { select: bountySelect }, claim: { select: claimSelect } },
    orderBy: [{ timestamp: 'desc' }, { chainId: 'desc' }, { tx: 'desc' }, { index: 'desc' }],
    take,
  });
}
const recent = new Map<string, { expires: number; rows: ReturnType<typeof readTransactions> }>();
function publicTransactions(key: string, filters: Prisma.TransactionsWhereInput[]) {
  const cached = recent.get(key);
  if (cached && cached.expires > Date.now()) return cached.rows;
  const rows = readTransactions(filters, 11);
  recent.set(key, { expires: Date.now() + 15_000, rows });
  void rows.catch(() => {
    if (recent.get(key)?.rows === rows) recent.delete(key);
  });
  return rows;
}

export const feedActivities = baseProcedure.input(z.object({
  address: z.string().regex(/^0x[a-fA-F0-9]{40}$/).optional(),
  type: z.enum(FEED_TYPES).default('all'),
  chain: z.enum(FEED_CHAINS).default('all'),
  limit: z.number().int().min(1).max(30).default(10),
  cursor: cursorSchema.nullish(),
})).query(async ({ input }) => {
  const address = input.address?.toLowerCase();
  const chain = input.chain === 'all' ? {} : { chainId: Number(input.chain) };
  const includeTxs = input.type !== 'comments' && input.type !== 'drafts';
  const includeComments = input.type === 'all' || input.type === 'comments';
  const take = input.limit + 1;
  if (!includeTxs && !includeComments) return { items: [], nextCursor: undefined };

  // Preserve the personal feed's definition of relevance: own actions,
  // created/funded bounties, own claims, own comments and direct replies.
  const [createdBounties, fundedBounties, authoredComments] = address
    ? await Promise.all([
        prisma.bounties.findMany({ where: { issuer: address, ban: { none: {} }, ...chain }, select: { id: true, chainId: true } }),
        prisma.participationsBounties.findMany({ where: { userAddress: address, bounty: { ban: { none: {} } }, ...chain }, select: { bountyId: true, chainId: true } }),
        includeComments ? prisma.comments.findMany({ where: { userAddress: address, deletedAt: null, ...chain }, select: { id: true } }) : Promise.resolve([]),
      ]) : [[], [], []];
  const byChain = new Map<number, Set<number>>();
  const addRelevant = (chainId: number, bountyId: number) => {
    const ids = byChain.get(chainId) ?? new Set<number>();
    ids.add(bountyId);
    byChain.set(chainId, ids);
  };
  createdBounties.forEach((bounty) => addRelevant(bounty.chainId, bounty.id));
  fundedBounties.forEach((participation) => addRelevant(participation.chainId, participation.bountyId));
  const relevantBounties = Array.from(byChain, ([chainId, ids]) => ({ chainId, bountyId: { in: Array.from(ids) } }));
  const authoredIds = authoredComments.map((comment) => comment.id);

  const txFilters: Prisma.TransactionsWhereInput[] = [
    // Same visibility rules as accounts.activities, with no hidden claims.
    { action: { not: 'bounty canceled' } },
    { bounty: { ban: { none: {} } } },
    { OR: [{ claimId: null }, { claim: { is: { ban: { none: {} } } } }] },
    chain,
  ];
  // Match the exact action strings rendered by the existing Activity component.
  // Do not let invisible logs use up slots before pagination.
  if (input.type === 'all') txFilters.push({ OR: [
    { action: { in: ['bounty created', 'claim created', 'claim accepted', 'voted'] } },
    { action: { startsWith: '+' } }, { action: { startsWith: '-' } },
    { action: { contains: 'submitted for vote' } },
  ] });
  if (input.type === 'bounties') txFilters.push({ action: 'bounty created' });
  if (input.type === 'claims') txFilters.push({ action: 'claim created' });
  if (input.type === 'wins') txFilters.push({ action: 'claim accepted' });
  if (input.type === 'funding') txFilters.push({ OR: [{ action: { startsWith: '+' } }, { action: { startsWith: '-' } }] });
  if (input.type === 'votes') txFilters.push({ OR: [{ action: 'voted' }, { action: { contains: 'submitted for vote' } }] });
  if (address) txFilters.push({ OR: [ { address }, ...relevantBounties, { claim: { is: { issuer: address } } } ] });
  if (input.cursor) txFilters.push(txAfter(input.cursor));

  const commentFilters: Prisma.CommentsWhereInput[] = [
    { deletedAt: null, bounty: { ban: { none: {} } } }, chain,
  ];
  if (address) commentFilters.push({ OR: [
    { userAddress: address }, ...relevantBounties,
    ...(authoredIds.length ? [{ parentId: { in: authoredIds } }] : []),
  ] });
  if (input.cursor) commentFilters.push(commentAfter(input.cursor));

  const [txs, comments] = await Promise.all([
    !includeTxs ? Promise.resolve([]) :
      !address && !input.cursor && (input.type === 'all' || input.type === 'wins') && input.limit === 10
        ? publicTransactions(input.type + ":" + input.chain, txFilters)
        : readTransactions(txFilters, take),
    includeComments ? prisma.comments.findMany({
      where: { AND: commentFilters },
      select: { id: true, body: true, parentId: true, bountyId: true, chainId: true, userAddress: true, createdAt: true, bounty: { select: bountySelect } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take,
    }) : Promise.resolve([]),
  ]);

  const ordered = [
    ...txs.map((tx) => ({ kind: 'tx' as const, tx, cursor: { kind: 'tx', timestampMs: Number(tx.timestamp) * 1000, chainId: tx.chainId, tx: tx.tx, index: tx.index } satisfies Cursor })),
    ...comments.map((comment) => ({ kind: 'comment' as const, comment, cursor: { kind: 'comment', timestampMs: comment.createdAt.getTime(), id: comment.id } satisfies Cursor })),
  ].sort((a, b) => compareCursor(a.cursor, b.cursor));
  const page = ordered.slice(0, input.limit);

  // Only hydrate the rows that actually appear on this page. No per-card DB
  // requests. Never replace an explicit claim link or display a banned claim.
  const missingWinners = new Map<string, { bountyId: number; chainId: number }>();
  const parentIds = new Set<number>();
  for (const item of page) {
    if (item.kind === 'tx' && item.tx.action === 'claim accepted' && !item.tx.claim && item.tx.claimId == null) {
      const { bountyId, chainId } = item.tx;
      missingWinners.set(`${chainId}:${bountyId}`, { bountyId, chainId });
    }
    if (item.kind === 'comment' && item.comment.parentId !== null) parentIds.add(item.comment.parentId);
  }
  const [winners, parents] = await Promise.all([
    missingWinners.size ? prisma.claims.findMany({
      where: { OR: Array.from(missingWinners.values()), isAccepted: true },
      select: { ...claimSelect, bountyId: true, ban: { select: { id: true }, take: 1 } },
    }) : Promise.resolve([]),
    parentIds.size ? prisma.comments.findMany({ where: { id: { in: Array.from(parentIds) }, deletedAt: null }, select: { id: true, body: true, userAddress: true } }) : Promise.resolve([]),
  ]);
  type Winner = typeof winners[number];
  const winnersByBounty = new Map<string, Winner | null>();
  for (const winner of winners) {
    const key = `${winner.chainId}:${winner.bountyId}`;
    // If there are multiple accepted claims, don't guess which one was selected.
    winnersByBounty.set(key, winnersByBounty.has(key) || winner.ban.length ? null : winner);
  }
  const parentMap = new Map(parents.map((parent) => [parent.id, { id: parent.id, body: parent.body, address: parent.userAddress }]));
  const items = page.map((item) => {
    if (item.kind === 'tx') {
      const { tx } = item;
      const winner = tx.action === 'claim accepted' && tx.claimId == null && !tx.claim
        ? winnersByBounty.get(`${tx.chainId}:${tx.bountyId}`) : null;
      const claim = tx.claim ?? (winner ? { id: winner.id, chainId: winner.chainId, title: winner.title, url: winner.url, issuer: winner.issuer } : null);
      return { ...tx, claim, timestamp: tx.timestamp.toString(), timestampMs: item.cursor.timestampMs, comment: null };
    }
    const { comment } = item;
    const parent = comment.parentId !== null ? parentMap.get(comment.parentId) ?? null : null;
    return {
      tx: `comment-${comment.chainId}-${comment.id}`, index: comment.id,
      bounty: comment.bounty, claim: null, bountyId: comment.bountyId, claimId: null,
      chainId: comment.chainId, address: comment.userAddress,
      action: comment.parentId !== null ? 'reply created' : 'comment created',
      timestamp: Math.floor(item.cursor.timestampMs / 1000).toString(), timestampMs: item.cursor.timestampMs,
      comment: { id: comment.id, body: comment.body, parentId: comment.parentId, replyToAddress: parent?.address ?? null, parent },
    };
  });
  return { items, nextCursor: ordered.length > input.limit ? page[page.length - 1]?.cursor : undefined };
});
