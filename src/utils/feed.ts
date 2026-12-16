// Shared filter values (safe to import from both client and server).
export const FEED_TYPES = ['all', 'bounties', 'claims', 'wins', 'funding', 'comments', 'drafts', 'votes'] as const;
export type FeedType = typeof FEED_TYPES[number];
export const FEED_CHAINS = ['all', '1', '8453', '42161', '666666666'] as const;
export type FeedChain = typeof FEED_CHAINS[number];
export const feedTypeLabels: Record<FeedType, string> = {
  all: 'all activity', bounties: '💰 bounties', claims: '📸 claims', wins: '🏆 wins',
  funding: '💸 funding', comments: '💬 comments', drafts: '📝 drafts', votes: '🗳️ votes',
};
export const feedChainLabels: Record<FeedChain, string> = {
  all: 'all chains', '1': 'ethereum', '8453': 'base', '42161': 'arbitrum', '666666666': 'degen (legacy)',
};
export function draftChainFor(chain: FeedChain) {
  return chain === '1' ? 'mainnet' : chain === '8453' ? 'base' : chain === '42161' ? 'arbitrum' : undefined;
}
export function relativeFeedTime(timestampMs: number, now = Date.now()) {
  if (!Number.isFinite(timestampMs)) return '';
  const seconds = Math.max(0, Math.floor((now - timestampMs) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestampMs).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(days >= 365 ? { year: 'numeric' } : {}) });
}
