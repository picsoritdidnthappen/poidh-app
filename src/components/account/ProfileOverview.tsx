'use client';

import { useId, useState } from 'react';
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
  magnet: 'M2 2h4v3H2z M10 2h4v3h-4z M2 6h4v5h4V6h4v6h-2v2H4v-2H2z',
  speaker: 'M1 5h5V4h2V3h2V2h2v11h-2v-1H8v-1H6v-1H5v4H3v-4H1z M13 5h1v1h1v3h-1v1h-1z',
  rain: 'M1 5h2V3h2V2h5v2h3v1h2v4H1z M3 10h2v3H3z M7 11h2v4H7z M11 10h2v3h-2z',
  people: 'M3 2h4v4H3z M9 2h4v4H9z M2 7h6v1h2V7h4v2h1v5H9v-2H7v2H1V9h1z',
};

// Keep the pixel-art silhouette, but give unlocked medals a metallic finish.
const medalPalettes: Record<string, { light: string; mid: string; dark: string; face: string; shade: string }> = {
  '#dca775': { light: '#fff0c9', mid: '#ffab63', dark: '#b85421', face: '#873d25', shade: '#35182a' },
  '#c5d6ed': { light: '#ffffff', mid: '#c4dfff', dark: '#6689cd', face: '#435c92', shade: '#172045' },
  '#f7cd63': { light: '#ffffce', mid: '#ffd445', dark: '#cf7910', face: '#93501a', shade: '#421b21' },
  '#85dce9': { light: '#f2ffff', mid: '#7efaff', dark: '#199acf', face: '#146e98', shade: '#132654' },
};

function BadgeArt({ badge }: { badge: ProfileAchievement }) {
  // A badge may appear several times on the same page. Unique SVG IDs keep
  // its gradients independent in the shelf, collection and details panel.
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const rimId = `medal-rim-${uid}`;
  const faceId = `medal-face-${uid}`;
  const glyphId = `medal-glyph-${uid}`;
  const palette = medalPalettes[badge.color] ?? medalPalettes['#dca775'];
  const outer = 'M13 2h14v3h6v4h4v24h-4v4h-6v4H13v-4H7v-4H3V9h4V5h6z';
  const inner = 'M14 7h12v3h6v22h-6v4H14v-4H8V10h6z';

  return (
    <svg
      aria-hidden='true'
      viewBox='-2 -2 44 48'
      className={`h-12 w-11 shrink-0 overflow-visible sm:h-14 sm:w-[52px] ${badge.unlocked ? 'motion-safe:transition-transform duration-200 motion-safe:group-hover:-translate-y-1 motion-safe:group-hover:scale-105 motion-safe:group-focus-visible:-translate-y-1' : 'opacity-[.38]'}`}
      style={badge.unlocked ? { filter: `drop-shadow(0 2px 1px rgba(0,0,0,.45)) drop-shadow(0 0 6px ${palette.mid}75)` } : undefined}
      shapeRendering='crispEdges'
    >
      {badge.unlocked ? (
        <>
          <defs>
            <linearGradient id={rimId} x1='0%' y1='0%' x2='100%' y2='100%'>
              <stop offset='0%' stopColor={palette.light} />
              <stop offset='26%' stopColor={palette.mid} />
              <stop offset='36%' stopColor={palette.light} />
              <stop offset='49%' stopColor={palette.mid} />
              <stop offset='63%' stopColor={palette.dark} />
              <stop offset='84%' stopColor={palette.light} />
              <stop offset='100%' stopColor={palette.mid} />
            </linearGradient>
            <linearGradient id={faceId} x1='0%' y1='0%' x2='0%' y2='100%'>
              <stop offset='0%' stopColor={palette.face} />
              <stop offset='100%' stopColor={palette.shade} />
            </linearGradient>
            <linearGradient id={glyphId} x1='0%' y1='0%' x2='0%' y2='100%'>
              <stop offset='0%' stopColor={palette.light} />
              <stop offset='100%' stopColor={palette.mid} />
            </linearGradient>
          </defs>
          <path d={outer} fill={palette.shade} stroke={palette.shade} strokeWidth='2' transform='translate(0 1)' />
          <path d={outer} fill={`url(#${rimId})`} stroke={palette.dark} strokeWidth='1' />
          <path d={inner} fill={`url(#${faceId})`} stroke={palette.dark} strokeWidth='1' />
          <path d='M13 3h14v2H13z M8 6h5v2H8z M4 10h2v15H4z' fill={palette.light} opacity='.85' />
          <path d='M34 23h2v9h-4v4h-6v3H14v-2h12v-3h6v-4h2z' fill={palette.shade} opacity='.55' />
          <path d='M11 12h2v2h-2z M27 29h2v2h-2z' fill={palette.light} opacity='.45' />
          <g transform='translate(8 10) scale(1.5)'>
            <path d={glyphs[badge.icon]} transform='translate(0 1)' fill={palette.shade} fillRule='evenodd' />
            <path d={glyphs[badge.icon]} fill={`url(#${glyphId})`} fillRule='evenodd' />
          </g>
          <path d='M16 35h8v1h-8z' fill={palette.light} opacity='.8' />
          <g fill='#fff' className='origin-center [transform-box:fill-box] motion-safe:transition-transform motion-safe:group-hover:scale-125'>
            <path d='M33 0h2v3h3v2h-3v3h-2V5h-3V3h3z' />
          </g>
          <path d='M2 29h1v2h2v1H3v2H2v-2H0v-1h2z' fill={palette.light} />
        </>
      ) : (
        <>
          <path d={outer} fill='currentColor' fillOpacity='.06' stroke='currentColor' strokeWidth='1.5' />
          <path d={inner} fill='none' stroke='currentColor' strokeOpacity='.35' />
          <g transform='translate(8 10) scale(1.5)'>
            <path d={glyphs[badge.icon]} fill='currentColor' fillRule='evenodd' />
          </g>
        </>
      )}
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
        <FinancialCard title='lifetime paid out' eth={ethPaid} degen={degenPaid} count={completedBounties} countLabel='completed bounties funded' accent='bg-poidhRed' />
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
