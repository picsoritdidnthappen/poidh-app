import { NextResponse } from 'next/server';
import prisma from 'prisma/prisma';
import type { PublicBountyDraft } from '@/components/feed/DraftActivity';

export const runtime = 'nodejs';
const pageSize = 20;
const cidPattern = /^b[a-z2-7]{30,120}$/;
type Pin = {
  ipfs_pin_hash?: string;
  date_pinned?: string;
  metadata?: { name?: string; keyvalues?: Record<string, string> };
};
type Discussion = {
  id: number;
  cid: string;
  author: string;
  body: string;
  createdAt: Date;
  reply: boolean;
};

async function pins(jwt: string, creator: string, chain: string | null, offset: number, cid?: string) {
  const url = new URL('https://api.pinata.cloud/data/pinList');
  url.searchParams.set('status', 'pinned');
  url.searchParams.set('metadata[name]', 'poidh-bounty-draft');
  url.searchParams.set('pageLimit', '100');
  url.searchParams.set('pageOffset', String(offset));
  if (cid) url.searchParams.set('hashContains', cid);
  url.searchParams.set('metadata[keyvalues]', JSON.stringify({
    type: { value: 'bounty-draft', op: 'eq' },
    ...(!cid ? { creator: { value: creator, op: 'eq' } } : {}),
    ...(chain ? { chain: { value: chain, op: 'eq' } } : {}),
  }));
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${jwt}` },
    next: { revalidate: 60 },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Draft lookup unavailable');
  const { rows } = await response.json() as { rows: Pin[] };
  if (!Array.isArray(rows)) throw new Error('Invalid draft response');
  return rows;
}

// Pinata holds ownership and chain metadata. Include older drafts too,
// since a new comment can arrive on a draft from any previous page.
async function ownedDrafts(jwt: string, address: string, chain: string | null) {
  const drafts = new Map<string, PublicBountyDraft>();
  for (let offset = 0; ; offset += 100) {
    const rows = await pins(jwt, address, chain, offset);
    for (const row of rows) {
      const cid = row.ipfs_pin_hash;
      const createdAt = row.date_pinned;
      const v = row.metadata?.keyvalues;
      if (row.metadata?.name !== 'poidh-bounty-draft' || v?.type !== 'bounty-draft' ||
          !cid || !cidPattern.test(cid) || !createdAt || !Number.isFinite(Date.parse(createdAt)) ||
          v.creator?.toLowerCase() !== address || !v.title?.trim() || typeof v.amount !== 'string' ||
          (v.chain !== 'base' && v.chain !== 'mainnet' && v.chain !== 'arbitrum') ||
          (chain && chain !== v.chain)) continue;
      drafts.set(cid, { cid, createdAt, creator: address, chain: v.chain, title: v.title,
        amount: v.amount, url: `/d/${cid}`, currency: 'ETH', status: 'draft' });
    }
    if (rows.length < 100) return drafts;
    if (offset >= 100000) throw new Error('Draft lookup limit exceeded');
  }
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const address = params.get('address')?.toLowerCase() ?? '';
  const chain = params.get('chain');
  const offset = Number(params.get('offset') ?? 0);
  if (!/^0x[a-f0-9]{40}$/.test(address) ||
      (chain !== null && !['base', 'mainnet', 'arbitrum'].includes(chain)) ||
      !Number.isSafeInteger(offset) || offset < 0 || offset > 100000) {
    return NextResponse.json({ error: 'Invalid draft filters' }, { status: 400 });
  }

  const jwt = process.env.PINATA_DRAFTS_READ_JWT?.trim();
  if (!jwt) return NextResponse.json({ error: 'Drafts unavailable' }, { status: 503 });
  try {
    const own = await ownedDrafts(jwt, address, chain);
    const cids = [...own.keys()];
    // Only filtered views need to resolve the chains of other people's drafts.
    // Restrict lookups to threads with actual incoming direct replies.
    const matching: string[] = [];
    if (chain) {
      const threads = await prisma.$queryRaw<{ cid: string }[]>`
        SELECT DISTINCT p.cid FROM "IdeaComments" p
        JOIN "IdeaComments" c ON c.parent_id = p.id AND c.cid = p.cid
        WHERE p.user_address = ${address} AND p.deleted_at IS NULL
          AND c.user_address <> ${address} AND c.deleted_at IS NULL`;
      const foreign = threads.filter(t => !own.has(t.cid) && cidPattern.test(t.cid));
      for (let i = 0; i < foreign.length; i += 4) {
        await Promise.all(foreign.slice(i, i + 4).map(async ({ cid }) => {
          const rows = await pins(jwt, address, chain, 0, cid);
          if (rows.some(r => r.ipfs_pin_hash === cid && r.metadata?.keyvalues?.chain === chain))
            matching.push(cid);
        }));
      }
    }

    // At most own.size earlier events can be draft creations. Skip only
    // comments guaranteed to precede this combined page.
    const skip = Math.max(0, offset - own.size);
    const start = offset - skip;
    const comments = await prisma.$queryRaw<Discussion[]>`
      SELECT c.id, c.cid, c.user_address AS author, c.body, c.created_at AS "createdAt",
             (p.id IS NOT NULL) AS reply
      FROM "IdeaComments" c
      LEFT JOIN "IdeaComments" p ON p.id = c.parent_id AND p.cid = c.cid
        AND p.user_address = ${address} AND p.deleted_at IS NULL
      WHERE c.deleted_at IS NULL AND c.user_address <> ${address}
        AND (c.cid = ANY(${cids}::text[]) OR
             (p.id IS NOT NULL AND (${chain === null} OR c.cid = ANY(${matching}::text[]))))
      ORDER BY c.created_at DESC, c.id DESC
      LIMIT ${start + pageSize + 1} OFFSET ${skip}`;
    const events = [
      ...Array.from(own.values(), draft => ({ draft, createdAt: draft.createdAt })),
      ...comments.filter(c => cidPattern.test(c.cid)).map(c => ({
        comment: { ...c, title: own.get(c.cid)?.title }, createdAt: c.createdAt.toISOString(),
      })),
    ].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return NextResponse.json({
      events: events.slice(start, start + pageSize),
      nextOffset: events.length > start + pageSize ? offset + pageSize : null,
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return NextResponse.json({ error: 'Draft activity temporarily unavailable' }, { status: 502 });
  }
}
