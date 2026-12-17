import prisma from 'prisma/prisma';
import { baseProcedure } from '../init';
import { z } from 'zod';
import { mainnetPublicClient, degenPublicClient } from '@/utils/publicClients';
import { DEGENNAMERESABI, WEINAMESABI, GWEINAMESABI } from '@/constant';
import abi from '@/constant/abi/abi';
import { getChainById } from '@/utils/config';
import { ChainId } from '@/utils/types';

const POSITIVE_NAME_CACHE_TTL = 10 * 24 * 60 * 60 * 1000;
const NEGATIVE_NAME_CACHE_TTL = 24 * 60 * 60 * 1000;
const MAX_NEGATIVE_CACHE_ENTRIES = 20_000;

type NameService = 'gwei' | 'wei' | 'ens' | 'degen';

/*
 * Cache unsuccessful name lookups so wallets without registered
 * names do not repeatedly generate unnecessary RPC requests.
 *
 * This cache is local to the current server instance.
 */
const negativeNameCache = new Map<string, number>();

/*
 * Deduplicate concurrent identity-resolution requests for the
 * same wallet, including database queries and RPC requests.
 */
const pendingNameLookups = new Map<string, Promise<string | null>>();

async function lookupName(
  service: NameService,
  address: string,
  resolve: () => Promise<string | null>
): Promise<string | null> {
  const key = `${service}:${address}`;
  const expiresAt = negativeNameCache.get(key);

  if (expiresAt !== undefined) {
    if (expiresAt > Date.now()) {
      return null;
    }

    negativeNameCache.delete(key);
  }

  /*
   * RPC errors intentionally propagate to the caller.
   * A failed RPC request must not be treated as confirmation
   * that a wallet has no registered name.
   */
  const name = await resolve();

  if (name) {
    negativeNameCache.delete(key);
    return name;
  }

  /*
   * Bound memory consumption by evicting the oldest entry
   * when the cache reaches its maximum size.
   */
  if (negativeNameCache.size >= MAX_NEGATIVE_CACHE_ENTRIES) {
    const oldestKey = negativeNameCache.keys().next().value;

    if (oldestKey !== undefined) {
      negativeNameCache.delete(oldestKey);
    }
  }

  negativeNameCache.set(
    key,
    Date.now() + NEGATIVE_NAME_CACHE_TTL
  );

  return null;
}

// Cache only ETH quotes per process. Other currencies retain the existing lookup.
async function readRate() {
  return prisma.price.findFirst({
    orderBy: { id: 'desc' },
    select: { ethUsd: true, degenUsd: true },
  });
}
let rateCache: { expires: number; result: ReturnType<typeof readRate> } | undefined;
function latestRate() {
  if (rateCache && rateCache.expires > Date.now()) return rateCache.result;
  const result = readRate();
  rateCache = { expires: Date.now() + 300_000, result };
  const clear = () => { if (rateCache?.result === result) rateCache = undefined; };
  void result.then(rate => { if (!rate) clear(); }, clear);
  return result;
}

export const web3Router = {
  fetchPrice: baseProcedure
    .input(
      z.object({
        currency: z.enum(['eth', 'degen']),
      })
    )
    .query(async ({ input }) => {
      const rate = input.currency === 'eth'
        ? await latestRate()
        : await prisma.price.findFirst({ take: 1, orderBy: { id: 'desc' } });

      if (!rate) {
        const response = await fetch(
          `https://api.coinbase.com/v2/exchange-rates?currency=${input.currency}`
        );
        const body = await response.json();
        return Number(body.data.rates.USD);
      }

      return input.currency === 'degen'
        ? Number(rate.degenUsd)
        : Number(rate.ethUsd);
    }),

  fetchHumanReadableName: baseProcedure
    .input(
      z.object({
        address: z.string(),
      })
    )
    .query(async ({ input }) => {
      return getHumanReadableName(input.address);
    }),
};

export async function getEverHadExternalContributor({
  chainId,
  bountyId,
}: {
  chainId: number;
  bountyId: number;
}): Promise<boolean | null> {
  try {
    const chain = getChainById({
      chainId: chainId as ChainId,
    });

    return await chain.provider.readContract({
      abi,
      address: chain.contracts.mainContract as `0x${string}`,
      functionName: 'everHadExternalContributor',
      args: [BigInt(bountyId)],
    });
  } catch {
    // A failed RPC read should not break the bounty page. The caller can
    // fall back to the current live-participant behavior instead.
    return null;
  }
}

export async function getHumanReadableName(
  address: string
): Promise<string | null> {
  /*
   * Reject invalid addresses before making database or RPC requests.
   */
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
    return null;
  }

  const normalizedAddress = address.toLowerCase() as `0x${string}`;

  /*
   * Reuse an existing resolution request if another component,
   * API endpoint or page is already resolving this wallet.
   */
  const pending = pendingNameLookups.get(normalizedAddress);

  if (pending) {
    return pending;
  }

  const request = resolveHumanReadableName(normalizedAddress).finally(
    () => {
      pendingNameLookups.delete(normalizedAddress);
    }
  );

  pendingNameLookups.set(normalizedAddress, request);

  return request;
}

async function resolveHumanReadableName(
  address: `0x${string}`
): Promise<string | null> {
  const tenDaysAgo = new Date(
    Date.now() - POSITIVE_NAME_CACHE_TTL
  );

  const user = await prisma.usersExtra.findFirst({
    select: { lastUpdated: true, ens: true, gwei: true, wei: true, degenName: true },
    where: {
      address,
    },
  });

  /*
   * Emergency RPC consumption control.
   *
   * When enabled, continue displaying previously cached names
   * without making any live name-resolution RPC requests.
   *
   * This does not disable Ethereum Mainnet or affect other
   * blockchain functionality.
   */
  if (process.env.DISABLE_LIVE_NAME_RESOLUTION === 'true') {
    return (
      user?.gwei ||
      user?.wei ||
      user?.ens ||
      user?.degenName ||
      null
    );
  }

  /*
   * 1. Resolve .gwei name.
   */
  if (!user || !user.gwei || user.lastUpdated < tenDaysAgo) {
    try {
      const gweiName = await lookupName('gwei', address, () =>
        mainnetPublicClient.readContract({
          abi: GWEINAMESABI,
          address: '0x9D51D507BC7264d4fE8Ad1cf7Fe191933A0a81d6',
          functionName: 'reverseResolve',
          args: [address],
        })
      );

      if (gweiName) {
        await prisma.usersExtra.upsert({
          where: { address },
          update: {
            gwei: gweiName,
            lastUpdated: new Date(),
          },
          create: {
            address,
            gwei: gweiName,
            lastUpdated: new Date(),
          },
        });

        return gweiName;
      }
    } catch {
      // Preserve existing cached names during RPC failures.
    }
  }

  if (user?.gwei) {
    return user.gwei;
  }

  /*
   * 2. Resolve .wei name.
   */
  if (!user || !user.wei || user.lastUpdated < tenDaysAgo) {
    try {
      const weiName = await lookupName('wei', address, () =>
        mainnetPublicClient.readContract({
          abi: WEINAMESABI,
          address: '0x0000000000696760E15f265e828DB644A0c242EB',
          functionName: 'reverseResolve',
          args: [address],
        })
      );

      if (weiName) {
        await prisma.usersExtra.upsert({
          where: { address },
          update: {
            wei: weiName,
            lastUpdated: new Date(),
          },
          create: {
            address,
            wei: weiName,
            lastUpdated: new Date(),
          },
        });

        return weiName;
      }
    } catch {
      // Preserve existing cached names during RPC failures.
    }
  }

  if (user?.wei) {
    return user.wei;
  }

  /*
   * 3. Resolve ENS name.
   */
  if (!user || !user.ens || user.lastUpdated < tenDaysAgo) {
    try {
      const ensName = await lookupName('ens', address, () =>
        mainnetPublicClient.getEnsName({
          address,
        })
      );

      if (ensName) {
        await prisma.usersExtra.upsert({
          where: { address },
          update: {
            ens: ensName,
            lastUpdated: new Date(),
          },
          create: {
            address,
            ens: ensName,
            lastUpdated: new Date(),
          },
        });

        return ensName;
      }
    } catch {
      // Preserve existing cached names during RPC failures.
    }
  }

  if (user?.ens) {
    return user.ens;
  }

  /*
   * 4. Resolve legacy .degen name.
   */
  if (!user || !user.degenName || user.lastUpdated < tenDaysAgo) {
    try {
      const degenName = await lookupName('degen', address, () =>
        degenPublicClient.readContract({
          abi: DEGENNAMERESABI,
          address: '0x4087fb91A1fBdef05761C02714335D232a2Bf3a1',
          functionName: 'defaultNames',
          args: [address],
        })
      );

      if (degenName) {
        await prisma.usersExtra.upsert({
          where: { address },
          update: {
            degenName: `${degenName}.degen`,
            lastUpdated: new Date(),
          },
          create: {
            address,
            degenName: `${degenName}.degen`,
            lastUpdated: new Date(),
          },
        });

        return `${degenName}.degen`;
      }
    } catch {
      // Preserve existing cached names during RPC failures.
    }
  }

  return user?.degenName ?? null;
}
