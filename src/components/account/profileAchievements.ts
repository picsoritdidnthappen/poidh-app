export type ProfileTotals = {
  raisedWei: string;
  ethPaid: number;
  ethEarned: number;
  degenPaid: number;
  degenEarned: number;
  completedCreatedBounties: number;
  completedBackedBounties: number;
  completedClaims: number;
};

type Metric = keyof ProfileTotals | 'anyPaid' | 'anyEarned';
type BadgeDefinition = {
  id: string;
  name: string;
  category: 'funding' | 'crowdfunding' | 'hunting' | 'organizing';
  description: string;
  metric: Metric;
  target: number;
  icon: 'coin' | 'flag' | 'gem' | 'crown' | 'target' | 'sword' | 'trophy' | 'bolt' | 'people' | 'magnet' | 'speaker' | 'rain';
  color: string;
};

export const PROFILE_BADGES: readonly BadgeDefinition[] = [
  { id: 'funder', name: 'funder', category: 'funding', description: 'Pay out any amount of ETH or DEGEN.', metric: 'anyPaid', target: 1, icon: 'coin', color: '#dca775' },
  { id: 'creator', name: 'creator', category: 'funding', description: 'Create 1 completed bounty.', metric: 'completedCreatedBounties', target: 1, icon: 'flag', color: '#dca775' },
  { id: 'patron', name: 'patron', category: 'funding', description: 'Pay out 0.01 ETH in bounties.', metric: 'ethPaid', target: 0.01, icon: 'gem', color: '#c5d6ed' },
  { id: 'benefactor', name: 'benefactor', category: 'funding', description: 'Pay out 0.1 ETH in bounties.', metric: 'ethPaid', target: 0.1, icon: 'gem', color: '#f7cd63' },
  { id: 'whale', name: 'whale', category: 'funding', description: 'Pay out 1 ETH in bounties.', metric: 'ethPaid', target: 1, icon: 'gem', color: '#85dce9' },
  { id: 'bounty-machine', name: 'bounty machine', category: 'funding', description: 'Create 10 completed bounties.', metric: 'completedCreatedBounties', target: 10, icon: 'bolt', color: '#c5d6ed' },
  { id: 'backer', name: 'backer', category: 'crowdfunding', description: 'Contribute to 1 completed bounty created by someone else.', metric: 'completedBackedBounties', target: 1, icon: 'people', color: '#dca775' },
  { id: 'crowdfunder', name: 'crowdfunder', category: 'crowdfunding', description: 'Contribute to 5 distinct completed bounties created by other people.', metric: 'completedBackedBounties', target: 5, icon: 'people', color: '#c5d6ed' },
  { id: 'super-backer', name: 'super backer', category: 'crowdfunding', description: 'Contribute to 25 distinct completed bounties created by other people.', metric: 'completedBackedBounties', target: 25, icon: 'people', color: '#f7cd63' },
  { id: 'organizer', name: 'organizer', category: 'organizing', description: 'Raise 0.01 ETH from other wallets across your completed V3 bounties.', metric: 'raisedWei', target: 0.01, icon: 'magnet', color: '#dca775' },
  { id: 'mobilizer', name: 'mobilizer', category: 'organizing', description: 'Raise 0.1 ETH from other wallets across your completed V3 bounties.', metric: 'raisedWei', target: 0.1, icon: 'speaker', color: '#c5d6ed' },
  { id: 'rainmaker', name: 'rainmaker', category: 'organizing', description: 'Raise 1 ETH from other wallets across your completed V3 bounties.', metric: 'raisedWei', target: 1, icon: 'rain', color: '#f7cd63' },
  { id: 'hunter', name: 'bounty hunter', category: 'hunting', description: 'Earn any amount of ETH or DEGEN.', metric: 'anyEarned', target: 1, icon: 'target', color: '#dca775' },
  { id: 'seasoned-hunter', name: 'seasoned hunter', category: 'hunting', description: 'Win 10 bounties.', metric: 'completedClaims', target: 10, icon: 'sword', color: '#c5d6ed' },
  { id: 'legendary-hunter', name: 'legendary hunter', category: 'hunting', description: 'Earn 1 ETH in bounties.', metric: 'ethEarned', target: 1, icon: 'trophy', color: '#f7cd63' },
];

export function getProfileAchievements(totals: ProfileTotals) {
  return PROFILE_BADGES.map((badge) => {
    if (badge.metric === 'raisedWei') {
      // Only the display uses floating point. One wei short stays locked.
      const wei = BigInt(totals.raisedWei);
      const goal = BigInt(Math.round(badge.target * 100)) * 10n ** 16n;
      const unlocked = wei >= goal;
      return { ...badge, current: Number(wei) / 1e18, unlocked,
        progress: unlocked ? 1 : Math.min(0.999999, Number(wei) / Number(goal)) };
    }
    const current = badge.metric === 'anyPaid'
      ? Number(totals.ethPaid > 0 || totals.degenPaid > 0)
      : badge.metric === 'anyEarned'
      ? Number(totals.ethEarned > 0 || totals.degenEarned > 0)
      : totals[badge.metric];
    return { ...badge, current, unlocked: current >= badge.target, progress: Math.max(0, Math.min(1, current / badge.target)) };
  });
}

export type ProfileAchievement = ReturnType<typeof getProfileAchievements>[number];
