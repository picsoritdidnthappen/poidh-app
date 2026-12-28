// These are example sizes only. No account or bounty data goes to the quote provider.
export const sampleUsdc = [25, 100, 250] as const;
export const fundingMarkets = {
  mainnet: { id: 1, name: 'Ethereum', slug: 'ethereum' },
  base: { id: 8453, name: 'Base', slug: 'base' },
  arbitrum: { id: 42161, name: 'Arbitrum', slug: 'arbitrum' },
} as const;
export type FundingNetwork = keyof typeof fundingMarkets;

export function marketPath(network: FundingNetwork) {
  return `/bridge/solana/usdc/${fundingMarkets[network].slug}/eth/`;
}
