import { NextRequest, NextResponse } from 'next/server';
import prisma from 'prisma/prisma';

const CHAIN_SLUGS: Record<number, string> = {
  1: 'mainnet',
  42161: 'arbitrum',
  8453: 'base',
  666666666: 'degen',
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

const CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=30, stale-while-revalidate=300',
  'Vercel-CDN-Cache-Control': 'public, s-maxage=60',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  const limit = Math.min(
    Number(req.nextUrl.searchParams.get('limit')) || 20,
    100
  );
  const cursor = req.nextUrl.searchParams.get('cursor');

  const bounties = await prisma.bounties.findMany({
    include: {
      _count: {
        select: { claims: { where: { ban: { none: {} } } } },
      },
      participations: {
        select: { userAddress: true },
        take: 2,
      },
      extra: { select: { amountSort: true } },
    },
    where: {
      inProgress: true,
      isCanceled: false,
      isVoting: false,
      ban: { none: {} },
      ...(cursor ? { createdAt: { lt: Number(cursor) } } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });

  const items = bounties.map(({ _count, participations, extra, ...b }) => ({
    ...b,
    createdAt: b.createdAt.toNumber(),
    claimCount: _count.claims,
    hasClaims: _count.claims > 0,
    hasParticipants: participations.length > 1,
    priceUsd: extra.amountSort,
    url: `https://poidh.xyz/${CHAIN_SLUGS[b.chainId]}/bounty/${b.id}`,
  }));

  const nextCursor =
    items.length === limit ? items[items.length - 1].createdAt : null;

  return NextResponse.json(
    { items, nextCursor, generatedAt: new Date().toISOString() },
    { headers: { ...CORS_HEADERS, ...CACHE_HEADERS } }
  );
}



