import { NextResponse } from 'next/server';
import prisma from 'prisma/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TTL = 10 * 60 * 1000;
type RankedBounty = { id: number; chainId: number; title: string; transactions: number };
type RankedUser = { address: string; label: string; pfpUrl: string | null; transactions: number };
type LatestBounty = { id: number; chainId: number; title: string; amount: string; usd: number | null; createdAt: number };
type Snapshot = { trendingBounties: RankedBounty[]; trendingUsers: RankedUser[]; latestBounties: LatestBounty[] };

let cached: { data: Snapshot; expiresAt: number } | undefined;
let inFlight: Promise<Snapshot> | undefined;

async function readTrending(): Promise<Snapshot> {
  const now = Math.floor(Date.now() / 1000);
  const since = now - 7 * 24 * 60 * 60;
  // Only indexed, public events on supported chains; count each chain/hash
  // once per bounty or actor even if multiple logs came from that transaction.
  // The indexed address is an activity actor, not necessarily the tx sender.
  const rows = await prisma.$queryRaw<{ snapshot: Snapshot }[]>`
    WITH recent AS MATERIALIZED (
      SELECT t.chain_id, t.bounty_id, LOWER(t.tx) AS tx,
        LOWER(t.address) AS actor, t.action, LOWER(b.issuer) AS bounty_issuer,
        LOWER(c.issuer) AS claim_issuer
      FROM "Transactions" t
      JOIN "Bounties" b ON b.id = t.bounty_id AND b.chain_id = t.chain_id
      LEFT JOIN "Claims" c ON c.id = t.claim_id AND c.chain_id = t.chain_id AND c.bounty_id = b.id
      WHERE t.timestamp >= ${since}::numeric AND t.timestamp <= ${now}::numeric
        AND t.chain_id IN (1, 8453, 42161)
        AND t.tx <> '' AND NOT b.is_canceled AND t.action <> 'bounty canceled'
        AND NOT EXISTS (SELECT 1 FROM "Ban" x WHERE x.bounty_id = b.id AND x.chain_id = b.chain_id)
        AND (t.claim_id IS NULL OR (c.id IS NOT NULL AND NOT EXISTS (
          SELECT 1 FROM "Ban" x WHERE x.claim_id = c.id AND x.chain_id = c.chain_id
        )))
    ), bounty_counts AS (
      SELECT chain_id, bounty_id, COUNT(DISTINCT tx)::int AS transactions
      FROM recent GROUP BY chain_id, bounty_id
      ORDER BY transactions DESC, chain_id ASC, bounty_id ASC LIMIT 5
    ), trending_bounties AS (
      SELECT b.id, b.chain_id AS "chainId", b.title, r.transactions
      FROM bounty_counts r JOIN "Bounties" b ON b.id = r.bounty_id AND b.chain_id = r.chain_id
    ), actors AS (
      SELECT chain_id, tx, CASE
        WHEN action = 'bounty created' THEN bounty_issuer
        WHEN action = 'claim created' THEN COALESCE(claim_issuer, actor)
        ELSE actor END AS address
      FROM recent
      -- A payout recipient is not automatically the wallet that confirmed it.
      WHERE action <> 'claim accepted' OR actor = bounty_issuer
    ), user_counts AS (
      SELECT address, COUNT(DISTINCT (chain_id, tx))::int AS transactions
      FROM actors
      WHERE address ~ '^0x[0-9a-f]{40}$'
        AND address <> '0x0000000000000000000000000000000000000000'
      GROUP BY address ORDER BY transactions DESC, address ASC LIMIT 5
    ), trending_users AS (
      SELECT r.address, r.transactions,
        COALESCE(NULLIF(u.farcaster_tag, ''), NULLIF(u.gwei, ''), NULLIF(u.wei, ''), NULLIF(u.ens, ''),
          LEFT(r.address, 6) || '…' || RIGHT(r.address, 4)) AS label,
        CASE WHEN NULLIF(u.farcaster_tag, '') IS NOT NULL AND u.pfp_url LIKE 'https://%' THEN u.pfp_url ELSE NULL END AS "pfpUrl"
      FROM user_counts r LEFT JOIN "UsersExtra" u ON u.address = r.address
    ), latest_bounties AS (
      SELECT b.id, b.chain_id AS "chainId", b.title, b.amount,
        e.amount_sort AS usd, b.created_at::double precision AS "createdAt"
      FROM "Bounties" b
      LEFT JOIN "BountiesExtra" e ON e.bounty_id = b.id AND e.chain_id = b.chain_id
      WHERE b.chain_id IN (1, 8453, 42161)
        AND b.in_progress AND NOT b.is_voting AND NOT b.is_canceled
        AND NOT EXISTS (SELECT 1 FROM "Ban" x WHERE x.bounty_id = b.id AND x.chain_id = b.chain_id)
      ORDER BY b.created_at DESC, b.chain_id DESC, b.id DESC LIMIT 5
    )
    SELECT jsonb_build_object(
      'trendingBounties', COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.transactions DESC, r."chainId", r.id) FROM trending_bounties r), '[]'::jsonb),
      'trendingUsers', COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.transactions DESC, r.address) FROM trending_users r), '[]'::jsonb),
      'latestBounties', COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r."createdAt" DESC, r."chainId" DESC, r.id DESC) FROM latest_bounties r), '[]'::jsonb)
    ) AS snapshot`;
  if (!rows[0]?.snapshot) throw new Error('Missing trending snapshot');
  return rows[0].snapshot;
}

async function getTrending() {
  if (cached && cached.expiresAt > Date.now()) return cached;
  if (!inFlight) {
    inFlight = readTrending().then((data) => {
      cached = { data, expiresAt: Date.now() + TTL };
      return data;
    }).finally(() => { inFlight = undefined; });
  }
  const data = await inFlight;
  return cached ?? { data, expiresAt: Date.now() + TTL };
}

export async function GET() {
  try {
    const { data, expiresAt } = await getTrending();
    const remaining = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
    return NextResponse.json(data, {
      headers: { 'Cache-Control': `public, max-age=0, s-maxage=${remaining}, stale-while-revalidate=60` },
    });
  } catch (error) {
    console.error('Feed trending lookup failed', error instanceof Error ? error.message : error);
    return NextResponse.json({ error: 'Trending activity temporarily unavailable' }, {
      status: 503, headers: { 'Cache-Control': 'no-store' },
    });
  }
}
