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
const MAX_PATTERN_LENGTH = 4096;
const MAX_TERMS = 20;
const MAX_MATCHED_WALLETS = 10000;
const suffixes = ['.wei', '.gwei', '.eth', '.degen'] as const;
type Suffix = (typeof suffixes)[number];
const suffixField = { '.wei': 'wei', '.gwei': 'gwei', '.eth': 'ens', '.degen': 'degenName' } as const;
const nameFields = ['wei', 'gwei', 'ens', 'degenName'] as const;
class FilterError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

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
// Bind a single JSON value, regardless of the number of matched wallets.
// IN is a membership test, so overlapping terms cannot duplicate event rows.
const matchingEvent = (wallets: string[], scope: Scope) => {
  if (!wallets.length) return Prisma.sql`FALSE`;
  const match = (column: Prisma.Sql) => wallets.length === 1
    ? Prisma.sql`LOWER(${column}) = ${wallets[0]}`
    : Prisma.sql`LOWER(${column}) IN (SELECT jsonb_array_elements_text(${JSON.stringify(wallets)}::jsonb))`;
  return scope === 'wallet'
    ? match(Prisma.sql`t.address`)
    : Prisma.sql`EXISTS (SELECT 1 FROM "Bounties" owner_bounty
        WHERE owner_bounty.id = t.bounty_id AND owner_bounty.chain_id = t.chain_id
          AND ${match(Prisma.sql`owner_bounty.issuer`)})`;
};

function validDay(input: string | null): input is string {
  if (!input || !/^\d{4}-\d{2}-\d{2}$/.test(input)) return false;
  const time = Date.parse(`${input}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === input;
}

// Only allow explicit addresses, exact cached names and supported suffixes.
// No user-supplied regular expressions or arbitrary SQL LIKE patterns.
function parsePattern(input: string) {
  if (!input.trim() || input.length > MAX_PATTERN_LENGTH) {
    throw new FilterError('Enter a wallet address, cached name or supported suffix (max 4096 characters).');
  }
  const parts = input.split('|');
  if (parts.length > MAX_TERMS) throw new FilterError(`Use at most ${MAX_TERMS} terms separated by |.`);
  const terms = new Set<string>();
  for (const raw of parts) {
    const term = raw.trim().toLowerCase();
    if (!term || term.length > 255) throw new FilterError('Each filter term must contain 1–255 characters.');
    if (addressPattern.test(term)) { terms.add(term); continue; }
    const suffix = term.startsWith('*') ? term.slice(1) : term;
    if (suffixes.includes(suffix as Suffix)) { terms.add(`*${suffix}`); continue; }
    if (term.startsWith('0x') || term.startsWith('.') || /[\s*?+^$(){}\[\]\\%]/u.test(term)) {
      throw new FilterError(`Unsupported filter term: ${term}. Use exact names, 0x addresses, or *.wei / *.gwei / *.eth / *.degen.`);
    }
    terms.add(term);
  }
  return [...terms].sort();
}

// Exact names are pinned to a resolved address. Suffixes stay symbolic in URLs,
// and are evaluated against the cached profiles whenever the API runs.
async function resolvePattern(input: string) {
  const terms = parsePattern(input);
  const addresses = new Set(terms.filter((term) => addressPattern.test(term)));
  const canonical = new Set(addresses);
  const wildcards = terms.filter((term) => term.startsWith('*'));
  const names = terms.filter((term) => !addressPattern.test(term) && !term.startsWith('*'));
  const select = { address: true, wei: true, gwei: true, ens: true, degenName: true } as const;

  if (names.length) {
    const match = { in: names, mode: 'insensitive' as const };
    const users = await prisma.usersExtra.findMany({
      where: { OR: [{ wei: match }, { gwei: match }, { ens: match }, { degenName: match }] },
      select,
      take: MAX_MATCHED_WALLETS + 1,
    });
    if (users.length > MAX_MATCHED_WALLETS) throw new FilterError('Name lookup returned too many profiles. Use 0x addresses.');
    // Verify exact strings even if the database uses case-insensitive LIKE semantics.
    const matches = new Map(names.map((name) => [name, new Set<string>()]));
    for (const user of users) {
      if (!addressPattern.test(user.address)) continue;
      for (const field of nameFields) {
        const name = user[field]?.toLowerCase();
        if (name) matches.get(name)?.add(user.address.toLowerCase());
      }
    }
    for (const name of names) {
      const found = [...(matches.get(name) ?? [])];
      if (found.length !== 1) throw new FilterError(found.length > 1
        ? `Multiple cached wallets match ${name}. Enter a 0x address instead.`
        : `Name not found in cached poidh profiles: ${name}. Enter a 0x address instead.`, found.length > 1 ? 409 : 404);
      addresses.add(found[0]); canonical.add(found[0]);
    }
  }

  if (wildcards.length) {
    const filters = wildcards.map((term) => {
      const suffix = term.slice(1) as Suffix;
      const match = { endsWith: suffix, mode: 'insensitive' as const };
      // Keep the field choice explicit; no dynamically interpolated SQL identifiers.
      switch (suffixField[suffix]) {
        case 'wei': return { wei: match };
        case 'gwei': return { gwei: match };
        case 'ens': return { ens: match };
        case 'degenName': return { degenName: match };
      }
    });
    const users = await prisma.usersExtra.findMany({
      where: { OR: filters }, select: { address: true }, take: MAX_MATCHED_WALLETS + 1,
    });
    if (users.length > MAX_MATCHED_WALLETS) throw new FilterError('Suffix matches too many cached profiles (limit 10,000). Use a narrower list of wallets.');
    for (const user of users) if (addressPattern.test(user.address)) addresses.add(user.address.toLowerCase());
    for (const term of wildcards) canonical.add(term);
  }
  if (addresses.size > MAX_MATCHED_WALLETS) throw new FilterError('Filter matches too many wallets (limit 10,000). Use a narrower list.');
  return { pattern: [...canonical].sort().join('|'), wallets: [...addresses].sort() };
}

type ResolvedFilter = Awaited<ReturnType<typeof resolvePattern>>;
async function summary(resolved: ResolvedFilter, scope: Scope) {
  const { pattern: wallet, wallets } = resolved;
  if (!wallets.length) return NextResponse.json({ ...aggregateGroupedAnalytics([], new Date(), []), walletFilter: { wallet, scope, matchedWallets: 0 } }, { headers: cache });
  const filter = matchingEvent(wallets, scope);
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
  return NextResponse.json({ ...aggregateGroupedAnalytics(rows, new Date(), volumeRows), walletFilter: { wallet, scope, matchedWallets: wallets.length } }, { headers: cache });
}

async function transactions(params: URLSearchParams, resolved: ResolvedFilter, scope: Scope) {
  const from = params.get('from');
  const to = params.get('to') || from;
  const offset = Number(params.get('offset') || '0');
  // Quarterly drilldowns need up to 92 days; permit a bounded one-year range.
  if (!validDay(from) || !validDay(to) || from < '2026-01-01' || to < from ||
      Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`) > 365 * 86400000 ||
      !Number.isSafeInteger(offset) || offset < 0 || offset > 100000) return invalid('Invalid transaction date range or offset.');
  const start = Math.floor(Date.parse(`${from}T00:00:00Z`) / 1000);
  const end = Math.floor(Date.parse(`${to}T00:00:00Z`) / 1000) + 86400;
  if (!resolved.wallets.length) return NextResponse.json({ items: [], total: 0, hasMore: false }, { headers: cache });
  const filter = matchingEvent(resolved.wallets, scope);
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
    if (name !== null && wallet === null && scope === null && !params.has('detail')) {
      const resolved = await resolvePattern(name);
      return NextResponse.json({ pattern: resolved.pattern, matchedWallets: resolved.wallets.length,
        ...(addressPattern.test(resolved.pattern) ? { address: resolved.pattern } : {}),
        source: 'cached poidh profiles and explicit addresses' }, { headers: noStore });
    }
    if (!wallet || (scope !== 'wallet' && scope !== 'bounties') || name !== null) return invalid('Invalid wallet or scope.');
    if (params.has('detail') && params.get('detail') !== '1') return invalid('Invalid detail parameter.');
    const resolved = await resolvePattern(wallet);
    return params.get('detail') === '1' ? await transactions(params, resolved, scope) : await summary(resolved, scope);
  } catch (error) {
    if (error instanceof FilterError) return invalid(error.message, error.status);
    console.error('poidh wallet analytics error', error);
    return invalid('Unable to load wallet analytics right now.', 503);
  }
}
