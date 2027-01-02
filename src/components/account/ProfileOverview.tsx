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
  counts?: { raisedWei?: string; completedBounties: number; completedCreatedBounties: number; completedBackedBounties: number; activeBounties: number; completedClaims: number } | null;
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

// Display ETH to at most three decimal places without rounding badge inputs.
function formatEth(value: number) {
  if (value > 0 && value < 0.001) return '<0.001';
  return Number(value.toFixed(3)).toString();
}

// Each achievement has its own 32-unit silhouette. The second path adds
// a colour accent, and the third cuts details back into the enamel.
const badgeMarks: Record<string, readonly [string, string?, string?]> = {
  funder: [
    'M10 3H22V5H26V9H29V23H26V27H22V29H10V27H6V23H3V9H6V5H10Z',
    'M10 6H22V8H25V12H27V20H25V24H22V26H10V24H7V20H5V12H7V8H10Z',
    'M16 7L22 16L16 19L10 16ZM10 18L16 21L22 18L16 25Z',
  ],
  creator: [
    'M5 3H9V27H14V30H2V27H5Z',
    'M10 5H20V7H30L26 13L30 19H19V17H10Z',
  ],
  patron: [
    'M16 1L27 16L16 31L5 16Z',
    'M16 5V18L8 15ZM16 21L24 18L16 28Z',
    'M6 14L16 18L26 14V17L16 21L6 17Z',
  ],
  benefactor: [
    'M7 6H25L31 14L16 30L1 14Z',
    'M10 15H22L16 28Z',
    'M1 12H31V15H1ZM7 13L12 5H15L10 14ZM25 13L20 5H17L22 14ZM7 14H10L17 30H14ZM25 14H22L15 30H18Z',
  ],
  whale: [
    'M1 16H3V13H6V11H17V13H20V17H23V19H26V15H24V13H22V8H25V10H27V8H31V13H29V16H28V22H25V25H21V27H7V25H4V23H1Z',
    'M9 9V6H6V3H10V5H12V9ZM14 8V4H16V2H20V5H17V8ZM4 23H14V21H18V24H15V25H7V24H4Z',
    'M6 15H9V18H6ZM1 20H9V22H1Z',
  ],
  'bounty-machine': [
    'M13 1H19V5H23L26 2L30 6L27 10V13H31V19H27V22L30 26L26 30L22 27H19V31H13V27H10L6 30L2 26L5 22V19H1V13H5V10L2 6L6 2L10 5H13Z',
    'M12 6H20V8H24V12H26V20H24V24H20V26H12V24H8V20H6V12H8V8H12Z',
    'M16 7H21L17 14H23L11 26L14 18H9Z',
  ],
  backer: [
    'M1 19H6V28H1ZM8 19H11V17H17V19H21V22H15V24H22L29 17H31V21L23 29H12V27H8Z',
    'M8 4H10V2H15V4H17V2H22V4H24V8L16 16L8 8Z',
  ],
  crowdfunder: [
    'M16 3a5 5 0 1 1 0 10a5 5 0 1 1 0-10ZM12 15H20V17H23V29H9V17H12ZM5 10a4 4 0 1 1 0 8a4 4 0 1 1 0-8ZM27 10a4 4 0 1 1 0 8a4 4 0 1 1 0-8ZM1 23H3V21H7V28H1ZM25 21H29V23H31V28H25Z',
    'M11 20H12V19H15V21H17V19H20V20H21V23L16 28L11 23Z',
  ],
  'super-backer': [
    'M5 14a4 4 0 1 1 0 8a4 4 0 1 1 0-8ZM27 14a4 4 0 1 1 0 8a4 4 0 1 1 0-8ZM2 30V26H4V25H8L13 20V17H15V22L10 27V30ZM30 30V26H28V25H24L19 20V17H17V22L22 27V30Z',
    'M7 4H9V2H14V4H18V2H23V4H25V8L16 17L7 8Z',
  ],
  organizer: [
    'M3 7H10V20H12V23H20V20H22V7H29V22H27V26H23V29H9V26H5V22H3Z',
    'M3 5H10V12H3ZM22 5H29V12H22ZM16 1L20 2L17 7H21L13 16L15 10H12Z',
    'M3 12H10V14H3ZM22 12H29V14H22Z',
  ],
  mobilizer: [
    'M2 12H11L23 5V25L11 20H2ZM6 21H11L14 29H8Z',
    'M25 7L29 3L31 5L27 9ZM26 13H32V16H26ZM25 22L27 20L31 24L29 26Z',
    'M10 11H12V21H10Z',
  ],
  rainmaker: [
    'M2 12H5V8H9V5H12V3H20V5H23V9H28V12H30V18H2Z',
    'M7 19L10 24V26H4V24ZM16 21L19 27V30H13V27ZM25 19L28 24V26H22V24Z',
  ],
  hunter: [
    'M9 5H20V8H23V11H27V23H24V26H20V29H9V26H5V23H2V11H5V8H9Z',
    'M13 15L23 5V2H27V5H31V9H27L16 20H12V15Z',
    'M9 9H20V12H23V22H20V25H9V22H6V12H9Z',
  ],
  'seasoned-hunter': [
    'M8 20L24 4L30 3L29 10L13 25ZM1 28L8 21L12 25L5 32Z',
    'M3 17L6 14L19 27L16 30ZM14 17L27 5L16 19Z',
  ],
  'legendary-hunter': [
    'M7 4H25V7H31V16H28V19H23L19 22H18V26H24V29H8V26H14V22H13L9 19H4V16H1V7H7Z',
    'M7 4H25V7H7ZM9 27H23V29H9Z',
    'M4 10H7V16H5V14H4ZM25 10H28V14H27V16H25ZM16 8L18 12H22L19 15L20 19L16 17L12 19L13 15L10 12H14Z',
  ],
};

const rimColors: Record<string, readonly [string, string, string]> = {
  '#dca775': ['#ffe1b6', '#f49a59', '#a64a27'],
  '#c5d6ed': ['#f3f9ff', '#b5d2ff', '#6684bc'],
  '#f7cd63': ['#fff4b1', '#ffcf45', '#b87511'],
  '#85dce9': ['#dcffff', '#54e5f7', '#168baa'],
};

function BadgeArt({ badge }: { badge: ProfileAchievement }) {
  const [body, detail, cut] = badgeMarks[badge.id] ?? badgeMarks.funder;
  const [shine, rim, shade] = rimColors[badge.color] ?? rimColors['#dca775'];
  const face = '#0b203a';
  const accent = badge.category === 'crowdfunding' ? '#ff7060' :
    badge.category === 'organizing' || badge.id === 'hunter' ? '#62dfed' : rim;
  const frame = 'M15 2H33V5H39V9H43V14H46V38H43V43H39V47H33V50H15V47H9V43H5V38H2V14H5V9H9V5H15Z';
  const inset = 'M17 7H31V10H36V13H39V17H41V35H39V39H36V42H31V45H17V42H12V39H9V35H7V17H9V13H12V10H17Z';

  return (
    <svg
      aria-hidden='true'
      viewBox='0 0 48 52'
      className={`h-12 w-11 shrink-0 overflow-visible sm:h-14 sm:w-[52px] ${badge.unlocked ? 'motion-safe:transition-transform duration-200 motion-safe:group-hover:-translate-y-1 motion-safe:group-hover:scale-105 motion-safe:group-focus-visible:-translate-y-1' : 'opacity-[.45]'}`}
    >
      {badge.unlocked ? (
        <g shapeRendering='crispEdges'>
          <path d={frame} stroke='#09182d' strokeWidth='2' fill={shade} />
          <path fill={rim} d='M15 2H33V5H39V9H43V14H46V36H41V41H37V45H31V48H15V45H9V41H5V36H2V14H5V9H9V5H15Z' />
          <path fill={shine} d='M15 2H33V5H15V8H9V12H5V9H9V5H15ZM2 14H5V34H2ZM39 9H43V14H39ZM15 45H31V47H15Z' />
          <path d={inset} stroke={shade} strokeWidth='2' fill={face} />
        </g>
      ) : (
        <path d={frame} fill={face} stroke='#b5c9df' strokeWidth='2' />
      )}
      <g transform='translate(9 11) scale(.9375)' fill={badge.unlocked ? '#fff2d5' : '#b5c9df'}>
        <path d={body} />
        {cut && badge.id === 'hunter' && <path d={cut} fill={face} />}
        {detail && <path d={detail} fill={badge.unlocked ? accent : '#b5c9df'} />}
        {cut && badge.id !== 'hunter' && <path d={cut} fill={face} />}
      </g>
    </svg>
  );
}

function progressLabel(badge: ProfileAchievement) {
  if (badge.metric === 'anyPaid' || badge.metric === 'anyEarned') {
    return badge.unlocked ? 'unlocked' : 'no qualifying payout yet';
  }
  if (badge.metric === 'raisedWei') {
    const value = !badge.unlocked && Number(badge.current.toFixed(3)) >= badge.target
      ? `<${badge.target}` : formatEth(badge.current);
    return `${value} / ${badge.target} eth raised`;
  }
  const isEth = badge.metric === 'ethPaid' || badge.metric === 'ethEarned';
  const unit = isEth ? ' eth' : badge.metric === 'completedCreatedBounties' ? ' bounties created' : badge.metric === 'completedBackedBounties' ? ' community bounties backed' : ' winning claims';
  const formatProgress = isEth ? formatEth : format;
  return `${formatProgress(badge.current)} / ${formatProgress(badge.target)}${unit}`;
}


// Badge series power the progressive details panel, but the default trophy
// shelf should show every earned badge so unlocked counts match what people see.
const badgeSeries: readonly (readonly string[])[] = [
  ['funder', 'patron', 'benefactor', 'whale'],
  ['creator', 'bounty-machine'],
  ['backer', 'crowdfunder', 'super-backer'],
  ['organizer', 'mobilizer', 'rainmaker'],
  ['hunter', 'seasoned-hunter', 'legendary-hunter'],
];

function getSeries(badge: ProfileAchievement, badges: ProfileAchievement[]) {
  const ids = badgeSeries.find((series) => series.includes(badge.id)) ?? [badge.id];
  return ids.flatMap((id) => badges.filter((item) => item.id === id));
}

function earnedShelf(badges: ProfileAchievement[]) {
  return badges.filter((badge) => badge.unlocked);
}

function BadgeButton({ badge, selected, onSelect }: { badge: ProfileAchievement; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type='button'
      aria-expanded={selected}
      aria-label={`${badge.name}, ${badge.unlocked ? 'unlocked' : 'locked'}. ${badge.description}`}
      title={`${badge.name}: ${badge.description}`}
      onClick={onSelect}
      className={`group flex w-[102px] shrink-0 flex-col items-center rounded-lg border px-1.5 py-1.5 text-center transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-current sm:w-[100px] ${selected ? 'border-white/40 bg-white/10' : 'border-transparent'}`}
    >
      <BadgeArt badge={badge} />
      <span className={`mt-1 min-h-[2.6rem] w-full whitespace-normal break-normal text-[10px] leading-tight sm:text-[11px] ${badge.unlocked ? 'font-bold' : 'opacity-60'}`}>{badge.name}</span>
    </button>
  );
}

function BadgeDetails({ badge, badges, isOwnPage, onClose }: { badge: ProfileAchievement; badges: ProfileAchievement[]; isOwnPage: boolean; onClose: () => void }) {
  const series = getSeries(badge, badges);
  const next = series.slice(series.findIndex((item) => item.id === badge.id) + 1).find((item) => !item.unlocked);
  const progressBadge = badge.unlocked ? next : badge;
  return (
    <div className='mt-3 rounded-lg border border-white/20 p-3 text-xs sm:p-4'>
      <div className='flex items-center gap-3'>
        <BadgeArt badge={badge} />
        <div className='min-w-0 flex-1'>
          <div className='flex flex-wrap items-baseline gap-x-2'>
            <span className='text-sm font-bold'>{badge.name}</span>
            <span className='opacity-70'>{badge.unlocked ? 'unlocked' : 'locked'}</span>
          </div>
          <div className='mt-1 opacity-80'>{badge.description}</div>
        </div>
        <button type='button' aria-label='close achievement details' onClick={onClose} className='self-start rounded p-2 hover:bg-white/10'>✕</button>
      </div>
      {progressBadge ? (
        <div className='mt-3'>
          {badge.unlocked && <div className='mb-1.5 font-bold'>next badge: {progressBadge.name}</div>}
          {badge.unlocked && <div className='mb-2 opacity-75'>{progressBadge.description}</div>}
          <div className='h-1.5 overflow-hidden rounded-full bg-white/10' role='progressbar' aria-label={`${progressBadge.name} progress`} aria-valuenow={Math.floor(progressBadge.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className='h-full rounded-full' style={{ width: `${progressBadge.progress * 100}%`, backgroundColor: progressBadge.color }} />
          </div>
          <div className='mt-1.5 flex justify-between gap-2 opacity-75'>
            <span>{progressLabel(progressBadge)}</span><span>{Math.floor(progressBadge.progress * 100)}%</span>
          </div>
          {isOwnPage && badge.category === 'organizing' && (
            <p className='mt-3 opacity-80'>Create an open bounty and invite others to fund it. Contributions count once a winner is accepted.</p>
          )}
          {isOwnPage && badge.category !== 'organizing' && (
            <div className='mt-3 flex flex-wrap items-center gap-2'>
              <Link href='/explore' className='rounded-full border border-white/30 px-3 py-1.5 hover:bg-white/10'>{badge.category === 'hunting' ? 'find bounties to claim' : 'find bounties to fund'}</Link>
              {badge.category === 'funding' && <span className='opacity-70'>or use the create bounty button</span>}
            </div>
          )}
        </div>
      ) : <p className='mt-2 opacity-75'>{series.length > 1 ? 'highest tier unlocked' : 'achievement unlocked'}</p>}
      {series.length > 1 && (
        <div className='mt-3 border-t border-white/10 pt-3'>
          <div className='mb-2 opacity-75'>all tiers</div>
          <div className='grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3'>
            {series.map((tier) => (
              <div key={tier.id} className={`flex items-center gap-2 rounded-md px-1 py-1 ${tier.id === badge.id ? 'bg-white/10' : ''}`}>
                <div className='shrink-0'><BadgeArt badge={tier} /></div>
                <div className='min-w-0 flex-1'>
                  <div className='font-bold'>{tier.name} <span className='font-normal opacity-70'>{tier.unlocked ? '✓' : ''}</span></div>
                  <div className='mt-0.5 opacity-70'>{tier.description}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function FinancialCard({ title, eth, degen, count, countLabel, accent }: { title: string; eth: number; degen: number; count: number; countLabel: string; accent: string }) {
  return (
    <div className='min-w-0 rounded-xl border border-white/10 bg-white/5 p-3 sm:p-4 backdrop-blur-sm'>
      <div className='flex items-center gap-2 text-xs opacity-75'><span aria-hidden='true' className={`h-2 w-2 shrink-0 ${accent}`} />{title}</div>
      <div className='mt-2 break-words text-lg sm:text-2xl font-bold leading-tight tabular-nums'>{formatEth(eth)} <span className='text-xs font-normal opacity-70'>eth</span></div>
      {degen > 0 && <div className='mt-1 break-words text-xs opacity-75'>+ {format(degen)} degen</div>}
      <div className='mt-3 border-t border-white/10 pt-2 text-xs opacity-80'><span className='font-bold tabular-nums'>{count}</span> {countLabel}</div>
    </div>
  );
}

export default function ProfileOverview({ stats, counts, loading, isOwnPage }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const ethPaid = amount(stats?.eth?.totalPaid?.amountCrypto);
  const ethEarned = amount(stats?.eth?.totalEarn?.amountCrypto);
  const degenPaid = amount(stats?.degen?.totalPaid?.amountCrypto);
  const degenEarned = amount(stats?.degen?.totalEarn?.amountCrypto);
  const ethCommitted = amount(stats?.eth?.amountInContract?.amountCrypto);
  const degenCommitted = amount(stats?.degen?.amountInContract?.amountCrypto);
  const completedBounties = amount(counts?.completedBounties);
  const completedCreatedBounties = amount(counts?.completedCreatedBounties);
  const completedBackedBounties = amount(counts?.completedBackedBounties);
  const completedClaims = amount(counts?.completedClaims);
  const activeBounties = amount(counts?.activeBounties);

  if (ethPaid === null || ethEarned === null || degenPaid === null || degenEarned === null || ethCommitted === null || degenCommitted === null || completedBounties === null || completedCreatedBounties === null || completedBackedBounties === null || completedClaims === null || activeBounties === null) {
    return <div role='status' className={`rounded-xl bg-white/5 p-5 text-center text-sm ${loading ? 'animate-pulse' : ''}`}>{loading ? 'loading profile stats…' : 'profile stats temporarily unavailable'}</div>;
  }

  const badges = getProfileAchievements({ raisedWei: counts?.raisedWei ?? '0', ethPaid, ethEarned, degenPaid, degenEarned, completedCreatedBounties, completedBackedBounties, completedClaims });
  const unlocked = badges.filter((badge) => badge.unlocked).length;
  const selected = badges.find((badge) => badge.id === selectedId);
  const shelf = earnedShelf(badges);
  const selectBadge = (id: string) => setSelectedId((previous) => previous === id ? null : id);

  return (
    <section aria-label='profile overview' className='space-y-3'>
      <div className='grid grid-cols-2 gap-2 lg:grid-cols-3'>
        <FinancialCard title='lifetime paid' eth={ethPaid} degen={degenPaid} count={completedBounties} countLabel='completed bounties funded' accent='bg-poidhRed' />
        <FinancialCard title='lifetime earned' eth={ethEarned} degen={degenEarned} count={completedClaims} countLabel='winning claims' accent='bg-poidhBlue' />
        <div className='col-span-2 rounded-xl border border-white/10 bg-white/5 backdrop-blur-sm lg:col-span-1'>
          <div className='min-w-0 p-3 sm:p-4'>
            <div className='text-xs opacity-75'>currently in contracts</div>
            <div className='mt-1 break-words text-base sm:text-lg font-bold tabular-nums'>{formatEth(ethCommitted)} <span className='text-xs font-normal opacity-70'>eth</span></div>
            {degenCommitted > 0 && <div className='break-words text-xs opacity-75'>+ {format(degenCommitted)} degen</div>}
            <div className='mt-1 text-xs opacity-75'>{activeBounties} active bounties</div>
          </div>
        </div>
      </div>

      <div className='rounded-xl border border-white/10 bg-white/5 p-3 sm:p-4 backdrop-blur-sm'>
        <div className='flex flex-wrap items-center justify-between gap-x-3 gap-y-1'>
          <h2 className='text-sm font-bold sm:text-base'>achievements <span className='ml-1 text-xs font-normal opacity-65'>{unlocked}/{badges.length}</span></h2>
          <button
            type='button'
            aria-expanded={showAll}
            onClick={() => { setShowAll((previous) => !previous); setSelectedId(null); }}
            className='rounded px-1 py-1 text-xs underline underline-offset-4 opacity-80 hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-current'
          >
            {showAll ? 'show earned only' : 'see all badges'}
          </button>
        </div>
        {showAll ? (
          <div className='mt-3 grid gap-3 md:grid-cols-2 lg:gap-5'>
            {(['funding', 'crowdfunding', 'organizing', 'hunting'] as const).map((category) => {
              const group = badges.filter((badge) => badge.category === category);
              return (
                <div key={category} className='min-w-0'>
                  <div className='mb-1 flex items-center justify-between gap-2 text-[11px] opacity-75'>
                    <span>{category === 'funding' ? 'bounty funding' : category === 'crowdfunding' ? 'crowdfunding' : category === 'organizing' ? 'community fundraising' : 'bounty hunting'}</span><span>{group.filter((badge) => badge.unlocked).length}/{group.length}</span>
                  </div>
                  <div className='flex flex-wrap gap-x-1 gap-y-2'>
                    {group.map((badge) => <BadgeButton key={badge.id} badge={badge} selected={selectedId === badge.id} onSelect={() => selectBadge(badge.id)} />)}
                  </div>
                </div>
              );
            })}
          </div>
        ) : shelf.length > 0 ? (
          <div className='mt-2 flex flex-wrap gap-x-2 gap-y-1'>
            {shelf.map((badge) => <BadgeButton key={badge.id} badge={badge} selected={selectedId === badge.id} onSelect={() => selectBadge(badge.id)} />)}
          </div>
        ) : (
          <div className='mt-2 text-xs opacity-75'>
            {isOwnPage ? 'Pay out or earn your first bounty reward to unlock a badge.' : 'No achievements unlocked yet.'}
          </div>
        )}
        {selected && <BadgeDetails badge={selected} badges={badges} isOwnPage={isOwnPage} onClose={() => setSelectedId(null)} />}
        {showAll && <p className='mt-3 text-[10px] opacity-60'>ETH and DEGEN totals include available legacy history. Bounty and claim milestones use indexed activity only.</p>}
      </div>
    </section>
  );
}

// Keep the profile shelf intact. Only the bounty sidebar limits badges.
export function CreatorBadges({ stats, counts }: Pick<Props, 'stats' | 'counts'>) {
  if (!stats || !counts) return null;
  const totals = {
    ethPaid: amount(stats.eth.totalPaid.amountCrypto),
    ethEarned: amount(stats.eth.totalEarn.amountCrypto),
    degenPaid: amount(stats.degen.totalPaid.amountCrypto),
    degenEarned: amount(stats.degen.totalEarn.amountCrypto),
    completedCreatedBounties: amount(counts.completedCreatedBounties),
    completedBackedBounties: amount(counts.completedBackedBounties),
    completedClaims: amount(counts.completedClaims),
  };
  const { ethPaid, ethEarned, degenPaid, degenEarned, completedCreatedBounties, completedBackedBounties, completedClaims } = totals;
  if (ethPaid === null || ethEarned === null || degenPaid === null || degenEarned === null ||
      completedCreatedBounties === null || completedBackedBounties === null || completedClaims === null) return null;

  const unlocked = earnedShelf(getProfileAchievements({
    raisedWei: counts.raisedWei ?? '0',
    ethPaid, ethEarned, degenPaid, degenEarned, completedCreatedBounties, completedBackedBounties, completedClaims,
  }));
  const tiers = ['#85dce9', '#f7cd63', '#c5d6ed', '#dca775'];
  const series = (badge: ProfileAchievement) => badgeSeries.findIndex(group => group.includes(badge.id));
  const top: ProfileAchievement[] = [];
  for (const color of tiers) {
    const tier = unlocked.filter(badge => badge.color === color);
    const fresh = tier.filter(badge => !top.some(other => series(other) === series(badge)));
    top.push(...fresh, ...tier.filter(badge => !fresh.includes(badge)));
    if (top.length >= 3) break;
  }
  if (!top.length) return null;
  return (
    <ul aria-label='top achievements' className='flex justify-center gap-1 mt-3'>
      {top.slice(0, 3).map(badge => (
        <li key={badge.id} title={badge.description}
          className='group flex min-w-0 flex-1 max-w-[108px] flex-col items-center gap-1 text-center text-[11px] leading-tight font-semibold'>
          <BadgeArt badge={badge} />
          <span>{badge.name}</span>
        </li>
      ))}
    </ul>
  );
}
