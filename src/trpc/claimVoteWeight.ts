import prisma from 'prisma/prisma';
import { scoreETH, scoreDegen } from './routers/accounts';

const ETH_CHAIN_IDS = [1, 8453, 42161];
const DEGEN_CHAIN_ID = 666666666;

export const MAX_CLAIM_VOTE_WEIGHT = 10;

export function getVotingWeight(poidhScore: number): number {
  if (!Number.isFinite(poidhScore)) {
    throw new Error('Invalid poidh score');
  }

  if (poidhScore < 1) return 1;

  return Math.min(
    MAX_CLAIM_VOTE_WEIGHT,
    2 + Math.floor(Math.log2(poidhScore))
  );
}

export async function getClaimVotingPower(walletAddress: string) {
  const address = walletAddress.toLowerCase();

  const [rows, userExtra] = await Promise.all([
    prisma.leaderboard.findMany({
      where: {
        address,
        chainId: {
          in: [...ETH_CHAIN_IDS, DEGEN_CHAIN_ID],
        },
      },
      select: {
        chainId: true,
        earned: true,
        paid: true,
        nfts: true,
      },
    }),
    prisma.usersExtra.findFirst({
      where: {
        address: {
          equals: address,
          mode: 'insensitive',
        },
      },
      select: {
        extraPoints: true,
      },
    }),
  ]);

  const ethStats = rows.filter((row) =>
    ETH_CHAIN_IDS.includes(row.chainId)
  );

  const degenStats = rows.find(
    (row) => row.chainId === DEGEN_CHAIN_ID
  );

  const ethScore = scoreETH({
    earned: ethStats.reduce(
      (sum, row) => sum + Number(row.earned ?? 0),
      0
    ),
    paid: ethStats.reduce(
      (sum, row) => sum + Number(row.paid ?? 0),
      0
    ),
    NFTheld: ethStats.reduce(
      (sum, row) => sum + Number(row.nfts ?? 0),
      0
    ),
  });

  const degenScore = scoreDegen({
    earned: Number(degenStats?.earned ?? 0),
    paid: Number(degenStats?.paid ?? 0),
    NFTheld: Number(degenStats?.nfts ?? 0),
  });

  const poidhScore = Math.round(
    degenScore +
      ethScore +
      Number(userExtra?.extraPoints ?? 0)
  );

  return {
    poidhScore,
    weight: getVotingWeight(poidhScore),
  };
}
