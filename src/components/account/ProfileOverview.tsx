'use client';

import { useState } from 'react';
import Link from 'next/link';
import { formatAmountShort } from '@/utils/utils';
import { getProfileAchievements, type ProfileAchievement } from './profileAchievements';

type CurrencyStats = {
  totalPaid: { amountCrypto: unknown };
  totalEarn: { amountCrypto: unknown };
  amountInContract: { amountCrypto: unknown };
};

type Props = {
  stats?: { eth: CurrencyStats; degen: CurrencyStats } | null;
  counts?: { completedBounties: number; activeBounties: number; completedClaims: number } | null;
  loading: boolean;
  isOwnPage: boolean;
};

function amount(value: unknown) {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function format(value: number) {
  if (value > 0 && value < 0.00001) return '<0.00001';
  return formatAmountShort({ amount: value, precision: 5 });
}

// Pixel-art glyphs are inline SVG paths: no image requests or icon packages.
const glyphs: Record<ProfileAchievement['icon'], string> = {
  coin: 'M5 3h6v1h2v2h1v5h-1v2h-2v1H5v-1H3v-2H2V6h1V4h2z M7 5v6h2V5z',
  flag: 'M3 2h2v1h9v7H5v4H3z',
  gem: 'M4 3h8v2h2v3l-6 6-6-6V5h2z M5 5L4 7h8l-1-2z',
  crown: 'M2 4h2v2h3V2h2v4h3V4h2v8H2z M3 13h10v1H3z',
  target: 'M5 2h6v2h3v3h-2V5H4v7h8v-2h2v3h-3v1H5v-1H2V4h3z M6 6h4v4H6z M10 3h2v2h-2z',
  sword: 'M12 2h2v4l-6 6-2-2z M3 8l5 5-2 2-2-2-2 2-2-2 2-2-1-1z',
  trophy: 'M4 2h8v2h3v5h-2v2h-4v2h3v2H4v-2h3v-2H3V9H1V4h3z M3 6v2h1V6z M12 6v2h1V6z',
  bolt: 'M8 1h5L9 6h4L5 15l2-6H3z',
};

function BadgeArt({ badge }: { badge: ProfileAchievement }) {
  const color = badge.unlocked ? badge.color : 'currentColor';
  return (
    <svg aria-hidden='true' viewBox='0 0 40 44' className={`w-9 h-10 sm:w-11 sm:h-12 ${badge.unlocked ? '' : 'opacity-30'}`} shapeRendering='crispEdges'>
      <path d='M13 2h14v3h6v4h4v24h-4v4h-6v4H13v-4H7v-4H3V9h4V5h6z' fill={color} fillOpacity='.12' stroke={color} strokeWidth='2' />
      <path d='M13 7h14v3h5v22h-5v4H13v-4H8V10h5z' fill={color} fillOpacity='.1' />
      <g transform='translate(8 10) scale(1.5)'>
        <path d={glyphs[badge.icon]} fill={color} fillRule='evenodd' />
      </g>
      {badge.unlocked && <path d='M16 36h8v2h-8z' fill={color} />}
    </svg>
  );
}

function progressLabel(badge: ProfileAchievement) {
  if (badge.metric === 'anyPaid' || badge.metric === 'anyEarned') {
    return badge.unlocked ? 'unlocked' : 'no qualifying payout yet';
  }
  const unit = badge.metric === 'ethPaid' || badge.metric === 'ethEarned' ? ' eth' : badge.metric === 'completedBounties' ? ' completed bounties' : ' winning claims';
  return `${format(badge.current)} / ${format(badge.target)}${unit}`;
}

function FinancialCard({ title, eth, degen, count, countLabel, accent }: { title: string; eth: number; degen: number; count: number; countLabel: string; accent: string }) {
  return (
    <div className='min-w-0 rounded-xl border border-white/10 bg-white/5 p-3 sm:p-4 backdrop-blur-sm'>
      <div className='flex items-center gap-2 text-xs opacity-75'><span aria-hidden='true' className={`h-2 w-2 shrink-0 ${accent}`} />{title}</div>
      <div className='mt-2 break-words text-lg sm:text-2xl font-bold leading-tight tabular-nums'>{format(eth)} <span className='text-xs font-normal opacity-70'>eth</span></div>
      {degen > 0 && <div className='mt-1 break-words text-xs opacity-75'>+ {format(degen)} degen</div>}
      <div className='mt-3 border-t border-white/10 pt-2 text-xs opacity-80'><span className='font-bold tabular-nums'>{count}</span> {countLabel}</div>
    </div>
  );
}

export default function ProfileOverview({ stats, counts, loading, isOwnPage }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const ethPaid = amount(stats?.eth?.totalPaid?.amountCrypto);
  const ethEarned = amount(stats?.eth?.totalEarn?.amountCrypto);
  const degenPaid = amount(stats?.degen?.totalPaid?.amountCrypto);
  const degenEarned = amount(stats?.degen?.totalEarn?.amountCrypto);
  const ethCommitted = amount(stats?.eth?.amountInContract?.amountCrypto);
  const degenCommitted = amount(stats?.degen?.amountInContract?.amountCrypto);
  const completedBounties = amount(counts?.completedBounties);
  const completedClaims = amount(counts?.completedClaims);
  const activeBounties = amount(counts?.activeBounties);

  if (ethPaid === null || ethEarned === null || degenPaid === null || degenEarned === null || ethCommitted === null || degenCommitted === null || completedBounties === null || completedClaims === null || activeBounties === null) {
    return <div role='status' className={`rounded-xl bg-white/5 p-5 text-center text-sm ${loading ? 'animate-pulse' : ''}`}>{loading ? 'loading profile stats…' : 'profile stats temporarily unavailable'}</div>;
  }

  const badges = getProfileAchievements({ ethPaid, ethEarned, degenPaid, degenEarned, completedBounties, completedClaims });
  const unlocked = badges.filter((badge) => badge.unlocked).length;
  const selected = badges.find((badge) => badge.id === selectedId);

  return (
    <section aria-label='profile overview' className='space-y-3'>
      <div className='grid grid-cols-2 gap-2 lg:grid-cols-3'>
        <FinancialCard title='lifetime paid out' eth={ethPaid} degen={degenPaid} count={completedBounties} countLabel='completed bounties' accent='bg-poidhRed' />
        <FinancialCard title='lifetime earned' eth={ethEarned} degen={degenEarned} count={completedClaims} countLabel='winning claims' accent='bg-poidhBlue' />
        <div className='col-span-2 rounded-xl border border-white/10 bg-white/5 backdrop-blur-sm lg:col-span-1'>
          <div className='min-w-0 p-3 sm:p-4'>
            <div className='text-xs opacity-75'>currently in contracts</div>
            <div className='mt-1 break-words text-base sm:text-lg font-bold tabular-nums'>{format(ethCommitted)} <span className='text-xs font-normal opacity-70'>eth</span></div>
            {degenCommitted > 0 && <div className='break-words text-xs opacity-75'>+ {format(degenCommitted)} degen</div>}
            <div className='mt-1 text-xs opacity-75'>{activeBounties} active bounties</div>
          </div>
        </div>
      </div>

      <div className='rounded-xl border border-white/10 bg-white/5 p-3 sm:p-4 backdrop-blur-sm'>
        <div className='mb-3 flex items-center justify-between gap-2'>
          <h2 className='text-sm font-bold sm:text-base'>achievements</h2>
          <span className='text-xs opacity-75 tabular-nums'>{unlocked} / {badges.length} unlocked</span>
        </div>
        <div className='grid gap-3 lg:grid-cols-[2fr_1fr] lg:gap-5'>
          {(['funding', 'hunting'] as const).map((category) => {
            const group = badges.filter((badge) => badge.category === category);
            return (
              <div key={category} className='min-w-0'>
                <div className='mb-1 flex items-center justify-between gap-2 text-[11px] opacity-75'>
                  <span>{category === 'funding' ? 'bounty funding' : 'bounty hunting'}</span><span>{group.filter((badge) => badge.unlocked).length}/{group.length}</span>
                </div>
                <div className={`grid grid-cols-4 gap-1 ${category === 'funding' ? 'xl:grid-cols-8' : ''}`}>
                  {group.map((badge) => (
                    <button key={badge.id} type='button' aria-expanded={selectedId === badge.id} aria-label={`${badge.name}, ${badge.unlocked ? 'unlocked' : 'locked'}. ${badge.description}`} title={`${badge.name}: ${badge.description}`} onClick={() => setSelectedId((previous) => previous === badge.id ? null : badge.id)} className={`flex min-w-0 flex-col items-center justify-start rounded-lg border px-0.5 py-1.5 text-center transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-current ${selectedId === badge.id ? 'border-white/40 bg-white/10' : 'border-transparent'}`}>
                      <BadgeArt badge={badge} />
                      <span className={`mt-1 w-full break-words text-[10px] leading-tight ${badge.unlocked ? 'font-bold' : 'opacity-60'}`}>{badge.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        {selected && (
          <div className='mt-3 rounded-lg border border-white/20 p-3 text-xs'>
            <div className='flex items-center gap-3'>
              <BadgeArt badge={selected} />
              <div className='min-w-0 flex-1'>
                <div className='flex flex-wrap items-baseline gap-x-2'><span className='text-sm font-bold'>{selected.name}</span><span className='opacity-70'>{selected.unlocked ? 'unlocked' : 'locked'}</span></div>
                <div className='mt-1 opacity-80'>{selected.description}</div>
              </div>
              <button type='button' aria-label='close achievement details' onClick={() => setSelectedId(null)} className='self-start rounded p-1 hover:bg-white/10'>✕</button>
            </div>
            <div className='mt-3 h-1.5 overflow-hidden rounded-full bg-white/10' role='progressbar' aria-label={`${selected.name} progress`} aria-valuenow={Math.floor(selected.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div className='h-full rounded-full' style={{ width: `${selected.progress * 100}%`, backgroundColor: selected.color }} />
            </div>
            <div className='mt-1.5 flex justify-between gap-2 opacity-75'><span>{progressLabel(selected)}</span><span>{Math.floor(selected.progress * 100)}%</span></div>
            {isOwnPage && !selected.unlocked && (
              <div className='mt-3 flex flex-wrap items-center gap-2'>
                <Link href='/explore' className='rounded-full border border-white/30 px-3 py-1.5 hover:bg-white/10'>{selected.category === 'funding' ? 'find bounties to fund' : 'find bounties to claim'}</Link>
                {selected.category === 'funding' && <span className='opacity-70'>or use the create bounty button</span>}
              </div>
            )}
          </div>
        )}
        <p className='mt-2 text-[10px] opacity-60'>ETH and DEGEN totals include available legacy history. Bounty and claim milestones use indexed activity only.</p>
      </div>
    </section>
  );
}
