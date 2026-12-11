import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '../../../../../generated/prisma/client';
import prisma from 'prisma/prisma';
import {
  actionGroup, aggregateGroupedAnalytics, ANALYTICS_START_TIMESTAMP, chainFor,
  type GroupedTransactionCount, type GroupedEthVolume,
} from '@/poidhAnalytics';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const PAGE_SIZE = 100;
const addressPattern = /^0x[0-9a-f]{40}$/i;
type Scope = 'wallet' | 'bounties';
type TransactionRow = {
  tx: string; chainId: number; bountyId: number; action: string;
  timestamp: { toString(): string }; title: string | null; total: number;
};
const noStore = { 'Cache-Control': 'no-store' };
const cache = { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=300' };
const invalid = (error: string, status = 400) => NextResponse.json({ error }, { status, headers: noStore });

// All filters below refer to the indexed event alias t. Values are bound by Prisma;
// never interpolate user input into raw SQL strings.
const v3 = Prisma.sql`(t.chain_id = 1 OR
  (t.chain_id = 42161 AND t.bounty_id >= 180) OR
  (t.chain_id = 8453 AND t.bounty_id >= 986))`;
const matchingEvent = (wallet: string, scope: Scope) => scope === 'wallet'
  ? Prisma.sql`LOWER(t.address) = ${wallet}`
  : Prisma.sql`EXISTS (SELECT 1 FROM "Bounties" owner_bounty
      WHERE owner_bounty.id = t.bounty_id AND owner_bounty.chain_id = t.chain_id
        AND LOWER(owner_bounty.issuer) = ${wallet})`;

function validDay(input: string | null): input is string {
  if (!input || !/^\d{4}-\d{2}-\d{2}$/.test(input)) return false;
  const time = Date.parse(`${input}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === input;
}

// Use poidh's already cached reverse-name records, not live RPC calls.
// These are historical profile associations, NOT proof of current name ownership.
async function resolveCachedName(input: string) {
  const name = input.trim();
  if (!name || name.length > 255) return invalid('Enter a valid name or wallet address.');
  if (addressPattern.test(name)) return NextResponse.json({ address: name.toLowerCase() }, { headers: noStore });
  const match = { equals: name, mode: 'insensitive' as const };
  const users = await prisma.usersExtra.findMany({
    where: { OR: [{ wei: match }, { gwei: match }, { ens: match }, { degenName: match }] },
    select: { address: true },
    take: 2,
  });
  if (users.length !== 1 || !addressPattern.test(users[0].address)) {
    return invalid(users.length > 1 ? 'Multiple cached wallets match this name. Enter a 0x address.' : 'Name not found in cached poidh profiles. Enter a 0x address.', users.length > 1 ? 409 : 404);
  }
  return NextResponse.json({ address: users[0].address.toLowerCase(), source: 'cached poidh profile' }, { headers: noStore });
}

async function summary(wallet: string, scope: Scope) {
  const filter = matchingEvent(wallet, scope);
  // One indexed transaction per chain/hash. Classify by first matching event.
  const rows = await prisma.$queryRaw<GroupedTransactionCount[]>`
    WITH first_event AS (
      SELECT DISTINCT ON (t.chain_id, LOWER(t.tx)) t.chain_id, t.action, t.timestamp
      FROM "Transactions" t
      WHERE t.timestamp >= ${ANALYTICS_START_TIMESTAMP}::numeric
        AND ${v3} AND ${filter}
      ORDER BY t.chain_id, LOWER(t.tx), t."index" ASC
    )
    SELECT TO_CHAR(TO_TIMESTAMP(timestamp::double precision) AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS date,
      chain_id AS "chainId", action, COUNT(*)::integer AS count
    FROM first_event GROUP BY 1, 2, 3 ORDER BY 1 ASC
  `;

  // Reconstruct initial funding using ALL movements for relevant bounties,
  // even movements by other users. Only filter the resulting volume events.
  // Wallet scope reflects event attribution, not wallet cash flow or earnings.
  const volumeRows = await prisma.$queryRaw<GroupedEthVolume[]>`
    WITH relevant_bounties AS (
      SELECT DISTINCT t.chain_id, t.bounty_id
      FROM "Transactions" t
      WHERE t.timestamp >= ${ANALYTICS_START_TIMESTAMP}::numeric
        AND ${v3} AND ${filter}
        AND (t.action IN ('bounty created', 'claim accepted') OR t.action ~ '^[+][0-9]+([.][0-9]+)? eth$')
    ), signed_movements AS (
      SELECT t.chain_id, t.bounty_id, SUM(SPLIT_PART(t.action, ' ', 1)::numeric) AS net_added_eth
      FROM "Transactions" t
      JOIN relevant_bounties r ON r.chain_id = t.chain_id AND r.bounty_id = t.bounty_id
      WHERE t.action ~ '^[+-][0-9]+([.][0-9]+)? eth$'
      GROUP BY t.chain_id, t.bounty_id
    ), funding_events AS (
      SELECT TO_CHAR(TO_TIMESTAMP(t.timestamp::double precision) AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS date,
        t.chain_id,
        CASE WHEN t.action = 'bounty created' THEN 'bounty created' ELSE 'funding' END AS action,
        CASE WHEN t.action = 'bounty created' THEN GREATEST(0::numeric,
          b.amount::numeric / 1000000000000000000::numeric - COALESCE(m.net_added_eth, 0))
          ELSE SUBSTRING(SPLIT_PART(t.action, ' ', 1) FROM 2)::numeric END AS eth_amount
      FROM "Transactions" t
      JOIN relevant_bounties r ON r.chain_id = t.chain_id AND r.bounty_id = t.bounty_id
      JOIN "Bounties" b ON b.id = t.bounty_id AND b.chain_id = t.chain_id
      LEFT JOIN signed_movements m ON m.bounty_id = t.bounty_id AND m.chain_id = t.chain_id
      WHERE t.timestamp >= ${ANALYTICS_START_TIMESTAMP}::numeric AND ${v3} AND ${filter}
        AND (t.action = 'bounty created' OR t.action ~ '^[+][0-9]+([.][0-9]+)? eth$')
    ), accepted_bounties AS (
      SELECT DISTINCT ON (t.chain_id, t.bounty_id) t.chain_id, t.bounty_id, t.timestamp, t.address
      FROM "Transactions" t
      JOIN relevant_bounties r ON r.chain_id = t.chain_id AND r.bounty_id = t.bounty_id
      WHERE t.action = 'claim accepted' AND ${v3}
      ORDER BY t.chain_id, t.bounty_id, t.timestamp ASC, t."index" ASC, t.tx ASC
    ), payout_events AS (
      SELECT TO_CHAR(TO_TIMESTAMP(t.timestamp::double precision) AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS date,
        t.chain_id, 'claim accepted' AS action,
        GREATEST(0::numeric, b.amount::numeric / 1000000000000000000::numeric) AS eth_amount
      FROM accepted_bounties t
      JOIN "Bounties" b ON b.id = t.bounty_id AND b.chain_id = t.chain_id
      WHERE t.timestamp >= ${ANALYTICS_START_TIMESTAMP}::numeric AND ${filter}
        AND b.in_progress = false AND b.is_canceled = false
    ), volume_events AS (
      SELECT * FROM funding_events UNION ALL SELECT * FROM payout_events
    )
    SELECT date, chain_id AS "chainId", action, SUM(eth_amount)::text AS eth
    FROM volume_events GROUP BY date, chain_id, action ORDER BY date ASC
  `;
  return NextResponse.json({ ...aggregateGroupedAnalytics(rows, new Date(), volumeRows), walletFilter: { wallet, scope } }, { headers: cache });
}

async function transactions(params: URLSearchParams, wallet: string, scope: Scope) {
  const from = params.get('from');
  const to = params.get('to') || from;
  const offset = Number(params.get('offset') || '0');
  // Quarterly drilldowns need up to 92 days; permit a bounded one-year range.
  if (!validDay(from) || !validDay(to) || from < '2026-01-01' || to < from ||
      Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`) > 365 * 86400000 ||
      !Number.isSafeInteger(offset) || offset < 0 || offset > 100000) return invalid('Invalid transaction date range or offset.');
  const start = Math.floor(Date.parse(`${from}T00:00:00Z`) / 1000);
  const end = Math.floor(Date.parse(`${to}T00:00:00Z`) / 1000) + 86400;
  const filter = matchingEvent(wallet, scope);
  const rows = await prisma.$queryRaw<TransactionRow[]>`
    WITH first_event AS (
      SELECT DISTINCT ON (t.chain_id, LOWER(t.tx))
        t.tx, t.chain_id, t.bounty_id, t.action, t.timestamp
      FROM "Transactions" t
      WHERE t.timestamp >= ${start}::numeric AND t.timestamp < ${end}::numeric
        AND ${v3} AND ${filter}
      ORDER BY t.chain_id, LOWER(t.tx), t."index" ASC
    )
    SELECT c.tx, c.chain_id AS "chainId", c.bounty_id AS "bountyId", c.action,
      c.timestamp, b.title, COUNT(*) OVER()::integer AS total
    FROM first_event c LEFT JOIN "Bounties" b ON b.id = c.bounty_id AND b.chain_id = c.chain_id
    ORDER BY c.timestamp DESC, c.chain_id ASC, c.tx ASC
    LIMIT ${PAGE_SIZE} OFFSET ${offset}
  `;
  const items = rows.map((tx) => {
    const network = chainFor(tx.chainId)!;
    return { tx: tx.tx, timestamp: Number(tx.timestamp.toString()), chainId: tx.chainId,
      chain: network.label, action: tx.action, group: actionGroup(tx.action), bountyId: tx.bountyId,
      title: tx.title || `Bounty #${tx.bountyId}`, explorerUrl: `${network.explorer}${tx.tx}`,
      bountyUrl: `/${network.slug}/bounty/${tx.bountyId}` };
  });
  const total = rows.length ? rows[0].total : offset;
  return NextResponse.json({ items, total, hasMore: rows.length > 0 && offset + rows.length < total }, { headers: cache });
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const name = params.get('name');
  const wallet = params.get('wallet');
  const scope = params.get('scope');
  try {
    if (name !== null && wallet === null && scope === null && !params.has('detail')) return await resolveCachedName(name);
    if (!wallet || !addressPattern.test(wallet) || (scope !== 'wallet' && scope !== 'bounties') || name !== null) return invalid('Invalid wallet or scope.');
    if (params.has('detail') && params.get('detail') !== '1') return invalid('Invalid detail parameter.');
    return params.get('detail') === '1' ? await transactions(params, wallet.toLowerCase(), scope) : await summary(wallet.toLowerCase(), scope);
  } catch (error) {
    console.error('poidh wallet analytics error', error);
    return invalid('Unable to load wallet analytics right now.', 503);
  }
}
