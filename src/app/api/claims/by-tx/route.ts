import { NextRequest, NextResponse } from 'next/server';
import prisma from 'prisma/prisma';

export const dynamic = 'force-dynamic';

const networks = new Map([
  ['mainnet', 1],
  ['arbitrum', 42161],
  ['base', 8453],
]);

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Cache-Control': 'no-store',
};

// Look up public indexed records only. An empty result cannot establish
// whether a transaction was mined, reverted, or has yet to be indexed.
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const chain = params.get('chain') ?? '';
  const chainId = networks.get(chain);
  const tx = (params.get('tx') ?? '').toLowerCase();
  if (!chainId || !/^0x[0-9a-f]{64}$/.test(tx)) {
    return NextResponse.json(
      { error: 'Use mainnet, arbitrum or base and a full transaction hash.' },
      { status: 400, headers }
    );
  }

  try {
    const rows = await prisma.transactions.findMany({
      where: {
        chainId,
        tx,
        action: 'claim created',
        bounty: { ban: { none: {} } },
        claim: { is: { ban: { none: {} } } },
      },
      select: {
        timestamp: true,
        bounty: { select: { id: true, onChainId: true } },
        claim: { select: { id: true, onChainId: true, issuer: true } },
      },
      orderBy: { index: 'asc' },
    });

    // A single transaction can contain more than one claim.
    const claims = rows.flatMap(({ bounty, claim, timestamp }) =>
      claim
        ? [
            {
              bountyId: bounty.id,
              onChainBountyId: bounty.onChainId,
              claimId: claim.id,
              onChainId: claim.onChainId,
              issuerAddress: claim.issuer,
              createdAt: timestamp.toString(),
              claimUrl: `https://poidh.xyz/${chain}/bounty/${bounty.id}?claim=${claim.id}`,
            },
          ]
        : []
    );

    return NextResponse.json(
      {
        chain,
        chainId,
        tx,
        status: claims.length ? 'indexed' : 'no_public_match',
        claims,
        generatedAt: new Date().toISOString(),
        note: 'Check the onchain receipt. A missing entry alone is never a reason to resend.',
      },
      { headers }
    );
  } catch {
    return NextResponse.json(
      { error: 'Claim lookup temporarily unavailable.' },
      { status: 503, headers: { ...headers, 'Retry-After': '10' } }
    );
  }
}
