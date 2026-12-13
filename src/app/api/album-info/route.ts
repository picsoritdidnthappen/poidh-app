import { NextRequest, NextResponse } from 'next/server';
import prisma from 'prisma/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TTL = 10 * 60 * 1000;
const MAX_CACHED_ALBUMS = 40;
const MAX_IN_FLIGHT = 2;
const PAGE_SIZE = 24;
const CACHE_HEADERS = { 'Cache-Control': 'public, max-age=0, s-maxage=600, stale-while-revalidate=600' };

type Identity = { address: string; label: string; pfpUrl: string | null };
type Member = Identity & { transactions: number };
type Contributor = Identity & { usd: number };
type Winner = Identity & { wins: number };
type Snapshot = {
  founder: Identity | null;
  stats: { totalRewardsPaid: number | null; totalRewardsPaidWei: string; activeRewards: number | null; bounties: number; completed: number; claims: number; transactions: number; members: number };
  members: Member[];
  topContributors: Contributor[];
  topWinners: Winner[];
  contributorPricesAvailable: boolean;
};

// One aggregate query, no live prices, RPCs, identity lookups or cache writes
// to the database. All joins use the composite bounty/claim keys.
async function readAlbum(album: string): Promise<Snapshot> {
  const rows = await prisma.$queryRaw<{ snapshot: Snapshot }[]>`
    WITH album_bounties AS MATERIALIZED (
      SELECT b.id, b.chain_id, LOWER(b.issuer) AS issuer, b.created_at,
        b.in_progress, b.is_canceled, b.amount::numeric AS amount
      FROM "BountiesExtra" e
      JOIN "Bounties" b ON b.id = e.bounty_id AND b.chain_id = e.chain_id
      WHERE LOWER(e.album) = ${album}
        AND b.chain_id IN (1, 42161, 8453, 666666666)
        AND NOT EXISTS (SELECT 1 FROM "Ban" x WHERE x.bounty_id = b.id AND x.chain_id = b.chain_id)
    ), public_claims AS MATERIALIZED (
      SELECT c.id, c.chain_id, c.bounty_id, LOWER(c.issuer) AS issuer, c.is_accepted
      FROM "Claims" c JOIN album_bounties b ON b.id = c.bounty_id AND b.chain_id = c.chain_id
      WHERE NOT EXISTS (SELECT 1 FROM "Ban" x WHERE x.claim_id = c.id AND x.chain_id = c.chain_id)
    ), settled AS (
      SELECT b.id, b.chain_id FROM album_bounties b
      WHERE NOT b.in_progress AND NOT b.is_canceled
        AND EXISTS (SELECT 1 FROM "Claims" c WHERE c.bounty_id = b.id AND c.chain_id = b.chain_id AND c.is_accepted)
    ), events AS MATERIALIZED (
      SELECT t.chain_id, LOWER(t.tx) AS tx, LOWER(t.address) AS actor,
        LOWER(TRIM(t.action)) AS action, b.issuer AS bounty_issuer,
        c.issuer AS claim_issuer, b.id AS bounty_id
      FROM "Transactions" t
      JOIN album_bounties b ON b.id = t.bounty_id AND b.chain_id = t.chain_id
      LEFT JOIN public_claims c ON c.id = t.claim_id AND c.chain_id = t.chain_id AND c.bounty_id = b.id
      WHERE t.claim_id IS NULL OR c.id IS NOT NULL
    ), album_participants AS MATERIALIZED (
      SELECT b.id, b.chain_id, LOWER(p.user_address) AS address,
        p.amount::numeric AS amount, b.is_canceled
      FROM "ParticipationsBounties" p
      JOIN album_bounties b ON b.id = p.bounty_id AND b.chain_id = p.chain_id
    ), member_events AS (
      -- Use indexed bounty/claim issuers for creation events rather than
      -- crediting a potential gasless relayer. Other indexed event addresses
      -- represent the recorded participants, including refund/cancel events.
      SELECT chain_id, tx, CASE
        WHEN action = 'bounty created' THEN bounty_issuer
        WHEN action = 'claim created' THEN claim_issuer
        ELSE actor END AS address
      FROM events
    ), member_addresses AS (
      -- Membership is inclusive: one public participation is enough.
      -- Include creators (including the founder), all public claimants
      -- (including winners), and recorded contributors even if older
      -- transaction history is missing or the bounty was canceled.
      SELECT issuer AS address FROM album_bounties
      UNION SELECT issuer FROM public_claims
      UNION SELECT address FROM album_participants
      UNION SELECT address FROM member_events
    ), member_activity AS (
      SELECT address, COUNT(DISTINCT (chain_id, tx))::int AS transactions
      FROM member_events
      WHERE tx IS NOT NULL AND tx <> ''
      GROUP BY address
    ), members AS MATERIALIZED (
      SELECT a.address, COALESCE(m.transactions, 0)::int AS transactions
      FROM member_addresses a LEFT JOIN member_activity m USING(address)
      WHERE a.address ~ '^0x[0-9a-f]{40}$'
        AND a.address <> '0x0000000000000000000000000000000000000000'
    ), latest_price AS (
      SELECT eth_usd, degen_usd FROM "Price" ORDER BY id DESC LIMIT 1
    ), rates AS (
      SELECT x.chain_id, CASE WHEN x.chain_id = 666666666 THEN p.degen_usd ELSE p.eth_usd END AS usd
      FROM (VALUES (1), (42161), (8453), (666666666)) AS x(chain_id)
      LEFT JOIN latest_price p ON true
    ), amounts AS (
      SELECT b.*, CASE WHEN r.usd > 0 THEN b.amount / 1000000000000000000::numeric * r.usd END AS usd,
        s.id IS NOT NULL AS completed
      FROM album_bounties b JOIN rates r ON r.chain_id = b.chain_id
      LEFT JOIN settled s ON s.id = b.id AND s.chain_id = b.chain_id
    ), money AS (
      SELECT
        CASE WHEN COUNT(*) FILTER (WHERE completed AND amount > 0 AND usd IS NULL) > 0 THEN NULL
          ELSE COALESCE(SUM(usd) FILTER (WHERE completed), 0) END AS paid,
        CASE WHEN COUNT(*) FILTER (WHERE in_progress AND NOT is_canceled AND amount > 0 AND usd IS NULL) > 0 THEN NULL
          ELSE COALESCE(SUM(usd) FILTER (WHERE in_progress AND NOT is_canceled), 0) END AS active
      FROM amounts
    ), participation AS MATERIALIZED (
      SELECT id, chain_id, address, amount FROM album_participants
      WHERE NOT is_canceled
    ), participation_totals AS (
      SELECT id, chain_id, SUM(amount) AS total FROM participation GROUP BY id, chain_id
    ), funding AS (
      SELECT chain_id, address, amount FROM participation WHERE amount > 0
      UNION ALL
      -- Older/solo bounties may not have a participation row for their issuer.
      -- Only credit the unallocated balance, never count the full reward twice.
      SELECT b.chain_id, b.issuer, GREATEST(b.amount - COALESCE(p.total, 0), 0)
      FROM album_bounties b LEFT JOIN participation_totals p ON p.id = b.id AND p.chain_id = b.chain_id
      WHERE NOT b.is_canceled AND NOT EXISTS (
        SELECT 1 FROM participation x WHERE x.id = b.id AND x.chain_id = b.chain_id AND x.address = b.issuer
      )
    ), funding_values AS (
      SELECT f.address, CASE WHEN r.usd > 0 THEN f.amount / 1000000000000000000::numeric * r.usd END AS usd
      FROM funding f JOIN rates r ON r.chain_id = f.chain_id
      WHERE f.amount > 0 AND f.address ~ '^0x[0-9a-f]{40}$'
        AND f.address <> '0x0000000000000000000000000000000000000000'
    ), funding_status AS (
      SELECT NOT EXISTS (SELECT 1 FROM funding_values WHERE usd IS NULL) AS available
    ), top_contributors AS (
      SELECT f.address, SUM(f.usd) AS usd FROM funding_values f
      WHERE (SELECT available FROM funding_status)
      GROUP BY f.address ORDER BY usd DESC, f.address ASC LIMIT 3
    ), top_winners AS (
      SELECT c.issuer AS address, COUNT(DISTINCT (c.chain_id, c.bounty_id))::int AS wins
      FROM public_claims c JOIN settled s ON s.id = c.bounty_id AND s.chain_id = c.chain_id
      WHERE c.is_accepted AND c.issuer ~ '^0x[0-9a-f]{40}$'
      GROUP BY c.issuer ORDER BY wins DESC, c.issuer ASC LIMIT 3
    ), founder AS (
      SELECT issuer AS address FROM album_bounties
      WHERE NOT is_canceled
      ORDER BY created_at ASC, chain_id ASC, id ASC LIMIT 1
    ), addresses AS (
      SELECT address FROM members UNION SELECT address FROM founder
      UNION SELECT address FROM top_contributors UNION SELECT address FROM top_winners
    ), profiles AS MATERIALIZED (
      SELECT a.address,
        COALESCE(NULLIF(u.farcaster_tag, ''), NULLIF(u.gwei, ''), NULLIF(u.wei, ''), NULLIF(u.ens, ''), NULLIF(u.degen_name, ''), LEFT(a.address, 6)) AS label,
        CASE WHEN u.farcaster_tag IS NOT NULL AND u.pfp_url LIKE 'https://%' THEN u.pfp_url ELSE NULL END AS "pfpUrl"
      FROM addresses a LEFT JOIN "UsersExtra" u ON u.address = a.address
    )
    SELECT jsonb_build_object(
      'founder', (SELECT to_jsonb(p) FROM founder f JOIN profiles p USING(address)),
      'stats', jsonb_build_object(
        'totalRewardsPaid', (SELECT paid FROM money),
        'totalRewardsPaidWei', (SELECT COALESCE(SUM(amount) FILTER (WHERE completed AND chain_id IN (1, 42161, 8453)), 0)::text FROM amounts),
        'activeRewards', (SELECT active FROM money),
        'bounties', (SELECT COUNT(*) FROM album_bounties), 'completed', (SELECT COUNT(*) FROM settled),
        'claims', (SELECT COUNT(*) FROM public_claims),
        'transactions', (SELECT COUNT(DISTINCT (chain_id, tx)) FROM events), 'members', (SELECT COUNT(*) FROM members)
      ),
      'members', COALESCE((SELECT jsonb_agg(to_jsonb(p) || jsonb_build_object('transactions', m.transactions) ORDER BY m.transactions DESC, m.address ASC) FROM members m JOIN profiles p USING(address)), '[]'::jsonb),
      'topContributors', COALESCE((SELECT jsonb_agg(to_jsonb(p) || jsonb_build_object('usd', c.usd) ORDER BY c.usd DESC, c.address ASC) FROM top_contributors c JOIN profiles p USING(address)), '[]'::jsonb),
      'topWinners', COALESCE((SELECT jsonb_agg(to_jsonb(p) || jsonb_build_object('wins', w.wins) ORDER BY w.wins DESC, w.address ASC) FROM top_winners w JOIN profiles p USING(address)), '[]'::jsonb),
      'contributorPricesAvailable', (SELECT available FROM funding_status)
    ) AS snapshot
  `;
  if (!rows[0]?.snapshot) throw new Error('Album overview missing');
  return rows[0].snapshot;
}

// Next 13.5-compatible bounded per-instance cache. CDN additionally caches
// canonical responses; concurrent requests for an album share one DB query.
const cache = new Map<string, { value: Snapshot; expiresAt: number }>();
const pending = new Map<string, Promise<Snapshot>>();
async function getAlbum(album: string): Promise<Snapshot> {
  const cached = cache.get(album);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const existing = pending.get(album);
  if (existing) return existing;
  if (pending.size >= MAX_IN_FLIGHT) throw new Error('Album overview busy');
  const task = readAlbum(album).then((value) => {
    // Don't retain unbounded arbitrary/nonexistent album names in memory.
    if (value.stats.bounties > 0) {
      cache.delete(album);
      if (cache.size >= MAX_CACHED_ALBUMS) {
        const oldest = cache.keys().next().value;
        if (oldest !== undefined) cache.delete(oldest);
      }
      cache.set(album, { value, expiresAt: Date.now() + TTL });
    }
    return value;
  }).finally(() => pending.delete(album));
  pending.set(album, task);
  return task;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const album = (params.get('album') ?? '').toLowerCase();
  const mode = params.get('view') ?? 'overview';
  const rawPage = params.get('page') ?? '0';
  const search = (params.get('q') ?? '').trim().toLowerCase();
  const keys = [...params.keys()];
  if (!album || album.length > 128 || /[\x00-\x1f\x7f]/.test(album) ||
      !['overview', 'members'].includes(mode) || !/^\d{1,5}$/.test(rawPage) || search.length > 100 ||
      keys.some((key) => !['album', 'view', 'page', 'q'].includes(key) || params.getAll(key).length > 1) ||
      (mode === 'overview' && (params.has('page') || params.has('q')))) {
    return NextResponse.json({ error: 'Invalid album request' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  try {
    const snapshot = await getAlbum(album);
    if (mode === 'members') {
      const filtered = search ? snapshot.members.filter((m) => m.address.includes(search) || m.label.toLowerCase().includes(search)) : snapshot.members;
      const page = Number(rawPage);
      const start = page * PAGE_SIZE;
      return NextResponse.json({ items: filtered.slice(start, start + PAGE_SIZE), total: filtered.length, page, pageSize: PAGE_SIZE }, {
        // Search terms should not create unlimited CDN cache entries.
        headers: search ? { 'Cache-Control': 'no-store' } : CACHE_HEADERS,
      });
    }
    const { members, ...overview } = snapshot;
    // Keep the sidebar's existing 18 members. For OG images, take up to 25
    // members with cached PFPs from the full activity-ranked snapshot.
    // This is an in-memory filter, not another database or identity query.
    const ogMembers = members
      .filter((member) => typeof member.pfpUrl === 'string' && member.pfpUrl.length > 0)
      .slice(0, 25)
      .map(({ address, pfpUrl }) => ({ address, pfpUrl }));
    // Supply the top twelve ranked wallets regardless of whether they have a
    // PFP. The OG renderer skips wallets already represented by a loaded PFP.
    // Keep ogMembers unchanged for compatibility with older OG deployments.
    const ogFallbackMembers = members.slice(0, 12).map(({ address }) => address);
    return NextResponse.json({ ...overview, members: members.slice(0, 18), ogMembers, ogFallbackMembers }, { headers: CACHE_HEADERS });
  } catch (error) {
    console.warn('Album overview unavailable', error);
    return NextResponse.json({ error: 'Unable to load album info' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
