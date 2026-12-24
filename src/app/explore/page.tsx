'use client';

import { useQueryClient } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import { useBountyReturn } from '@/hooks/useExploreScroll';
import AlbumList from '@/components/albums/AlbumList';
import { MagnifyingGlassIcon } from '@/components/global/Icons';
import { trpc } from '@/trpc/client';
import { useState, useRef, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import InfiniteScroll from 'react-infinite-scroller';
import BountyList from '@/components/bounty/BountyList';
import UserList from '@/components/account/UserList';
import Navbar from '@/components/global/Navbar';
import { ChainId } from '@/utils/types';
import Dialog from '@mui/material/Dialog';

type Display = 'bounties' | 'albums' | 'users';
const STATUSES = ['open', 'voting', 'completed', 'all'] as const;
const SORTS = ['newest', 'oldest', 'highest', 'lowest', 'fewest', 'most'] as const;
const CHAINS = ['all', '1', '8453', '42161', '666666666'] as const;
const CLAIMS = ['any', 'zero', 'few', 'many'] as const;
const MODES = ['all', 'solo', 'open'] as const;
type Filters = {
  status: typeof STATUSES[number]; sort: typeof SORTS[number];
  chain: typeof CHAINS[number]; minReward: number; claims: typeof CLAIMS[number];
  album: string; mode: typeof MODES[number];
};
const DEFAULTS: Filters = {
  status: 'open', sort: 'newest', chain: 'all', minReward: 0,
  claims: 'any', album: '', mode: 'all',
};
const statusLabels = { open: 'accepting claims', voting: 'voting', completed: 'completed', all: 'all' };
const sortOptions = [['newest', 'newest first'], ['oldest', 'oldest first'], ['highest', 'highest reward'], ['lowest', 'lowest reward'], ['fewest', 'fewest claims'], ['most', 'most claims']] as const;
const chainOptions = [['all', 'all chains'], ['1', 'ethereum'], ['8453', 'base'], ['42161', 'arbitrum'], ['666666666', 'degen (legacy)']] as const;
const claimOptions = [['any', 'any claim count'], ['zero', 'no claims yet'], ['few', '1–5 claims'], ['many', '6+ claims']] as const;
const modeOptions = [['all', 'all bounty types'], ['solo', 'solo bounty'], ['open', 'open bounty']] as const;
const rewards = [0, 1, 5, 10, 25, 100];
const controlClass = 'h-10 w-full rounded-lg border border-white/40 bg-whiteblue px-3 text-sm text-white focus:border-white focus:outline-none';
const pillClass = 'h-10 rounded-full border border-white/50 px-4 text-sm whitespace-nowrap hover:bg-white/10';

function readChoice<T extends string>(value: string | null, choices: readonly T[], fallback: T): T {
  return choices.includes(value as T) ? value as T : fallback;
}
function readFilters(params: { get(name: string): string | null }): Filters {
  const amount = Number(params.get('minReward') ?? 0);
  return {
    status: readChoice(params.get('status'), STATUSES, DEFAULTS.status),
    sort: readChoice(params.get('sort'), SORTS, DEFAULTS.sort),
    chain: readChoice(params.get('chain'), CHAINS, DEFAULTS.chain),
    minReward: Number.isFinite(amount) && amount >= 0 && amount <= 1_000_000 ? amount : 0,
    claims: readChoice(params.get('claims'), CLAIMS, DEFAULTS.claims),
    album: (params.get('album') || '').trim().slice(0, 120),
    mode: readChoice(params.get('mode'), MODES, DEFAULTS.mode),
  };
}
function FilterSelect<T extends string>({ label, value, options, onChange, compact = false }: {
  label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void; compact?: boolean;
}) {
  return (
    <label className='flex flex-col gap-1 min-w-0 relative'>
      <span className={compact ? 'sr-only' : 'text-xs text-white/70'}>{label}</span>
      <select aria-label={label} className={`${controlClass}${compact ? ' appearance-none !pr-9' : ''}`} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([key, text]) => <option className='bg-[#132b47] text-white' key={key} value={key}>{text}</option>)}
      </select>
      {compact && <svg aria-hidden='true' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.8' strokeLinecap='round' strokeLinejoin='round' className='pointer-events-none absolute right-3 top-1/2 -translate-y-1/2'><path d='m6 9 6 6 6-6' /></svg>}
    </label>
  );
}
function RewardSelect({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const options = rewards.includes(value) ? rewards : [...rewards, value].sort((a, b) => a - b);
  return <FilterSelect label='minimum reward' value={String(value)} options={options.map((n) => [String(n), n ? `$${n}+` : 'any reward'] as const)} onChange={(v) => onChange(Number(v))} />;
}
function FilterFields({ filters, setFilters, advanced = false }: {
  filters: Filters; setFilters: (value: Filters) => void; advanced?: boolean;
}) {
  return (
    <>
      <FilterSelect label='sort by' value={filters.sort} options={sortOptions} onChange={(sort) => setFilters({ ...filters, sort })} />
      <FilterSelect label='chain' value={filters.chain} options={chainOptions} onChange={(chain) => setFilters({ ...filters, chain })} />
      <RewardSelect value={filters.minReward} onChange={(minReward) => setFilters({ ...filters, minReward })} />
      <FilterSelect label='claims' value={filters.claims} options={claimOptions} onChange={(claims) => setFilters({ ...filters, claims })} />
      {advanced && <>
        <FilterSelect label='bounty type' value={filters.mode} options={modeOptions} onChange={(mode) => setFilters({ ...filters, mode })} />
        <label className='flex flex-col gap-1 min-w-0'>
          <span className='text-xs text-white/70'>album (exact name)</span>
          <input className={controlClass} placeholder='e.g. christmas' maxLength={120} value={filters.album} onChange={(e) => setFilters({ ...filters, album: e.target.value })} />
        </label>
        <label className='flex flex-col gap-1 min-w-0'>
          <span className='text-xs text-white/70'>custom minimum reward (usd)</span>
          <input type='number' min={0} max={1000000} step='0.01' className={controlClass} value={filters.minReward || ''} placeholder='any reward' onChange={(e) => {
            const n = Number(e.target.value);
            if (Number.isFinite(n) && n >= 0 && n <= 1000000) setFilters({ ...filters, minReward: n });
          }} />
        </label>
      </>}
    </>
  );
}

export default function Explore() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [display, setDisplay] = useState<Display>(() => readChoice(searchParams.get('tab'), ['albums', 'bounties', 'users'] as const, 'bounties'));
  const [search, setSearch] = useState(() => (searchParams.get('search') || '').slice(0, 120));
  const [keyword, setKeyword] = useState(() => search.trim());
  const [filters, setFilters] = useState<Filters>(() => readFilters(searchParams));
  const [draft, setDraft] = useState<Filters>(filters);
  const [filterOpen, setFilterOpen] = useState(false);
  const [sliderStyle, setSliderStyle] = useState({ left: 0, width: 0 });
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeCount = Object.keys(DEFAULTS).filter((key) => filters[key as keyof Filters] !== DEFAULTS[key as keyof Filters]).length;

  useEffect(() => {
    const timer = window.setTimeout(() => setKeyword(search.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  // Preserve unrelated query parameters, but only navigate when the URL changes.
  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', display);
    if (keyword) params.set('search', keyword); else params.delete('search');
    for (const key of Object.keys(DEFAULTS) as (keyof Filters)[]) {
      if (display === 'bounties' && filters[key] !== DEFAULTS[key]) params.set(key, String(filters[key]));
      else params.delete(key);
    }
    if (params.toString() !== searchParams.toString()) router.replace(`?${params.toString()}`, { scroll: false });
  }, [display, keyword, filters, router, searchParams]);

  const client = useQueryClient();
  const input = { keyword, ...filters, limit: 15 };
  const listKey = JSON.stringify([display, keyword, filters]);
  const bounties = trpc.explore.bounties.useInfiniteQuery(input, {
    enabled: display === 'bounties',
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    staleTime: 30_000, refetchOnWindowFocus: false, retry: 1,
  });
  useBountyReturn(listKey, bounties.data?.pages.length ?? 0, !!bounties.hasNextPage,
    bounties.isFetching, bounties.isError, bounties.fetchNextPage);

  // A pending first request is normally deduplicated. Cancel it before a manual retry.
  const [slow, setSlow] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const waiting = display === 'bounties' && (bounties.isFetching || bounties.isPaused);
  useEffect(() => {
    setSlow(false);
    if (!waiting) return;
    const timer = window.setTimeout(() => setSlow(true), 10_000);
    return () => window.clearTimeout(timer);
  }, [listKey, waiting, attempt, bounties.isFetchingNextPage]);
  const retry = async () => {
    const more = bounties.isFetchingNextPage || bounties.isFetchNextPageError;
    setSlow(false);
    setAttempt(n => n + 1);
    await client.cancelQueries({ queryKey: getQueryKey(trpc.explore.bounties, input, 'infinite'), exact: true });
    if (more) await bounties.fetchNextPage();
    else await bounties.refetch();
  };

  const updateSliderPosition = useCallback(() => {
    const active = tabRefs.current[['albums', 'bounties', 'users'].indexOf(display)];
    if (active?.parentElement) {
      const tabRect = active.getBoundingClientRect();
      setSliderStyle({ left: tabRect.left - active.parentElement.getBoundingClientRect().left, width: tabRect.width });
    }
  }, [display]);
  useEffect(() => {
    updateSliderPosition();
    document.fonts.ready.then(updateSliderPosition);
    window.addEventListener('resize', updateSliderPosition);
    return () => window.removeEventListener('resize', updateSliderPosition);
  }, [updateSliderPosition]);

  const items = bounties.data?.pages.flatMap((page) => page.items.map((bounty) => ({ ...bounty, chainId: bounty.chainId as ChainId }))) ?? [];
  // Mutable rewards/claim counts can move between pages; suppress repeat cards.
  const uniqueItems = [...new Map(items.map((b) => [`${b.chainId}:${b.id}`, b])).values()];
  // Hidden gems is a preset. Leaving it restores the filters it temporarily replaced.
  const beforeGems = useRef<Pick<Filters, 'status' | 'sort' | 'claims' | 'minReward'> | null>(null);
  const open = filters.status === 'open';
  const gems = open && filters.sort === 'oldest' && filters.minReward === 5 && filters.claims === 'zero';
  const highest = open && filters.sort === 'highest';
  const unclaimed = open && filters.claims === 'zero' && !gems;
  const shortcutClass = (pressed: boolean) =>
    `${pillClass} max-md:!h-10 max-md:!px-1 max-md:!text-[11px] md:!h-8 md:!text-xs ${pressed ? '!bg-poidhRed !border-transparent text-white' : ''}`;
  useEffect(() => {
    if (!gems) beforeGems.current = null;
  }, [gems]);
  const toggleShortcut = (key: 'highest' | 'zero' | 'gems') => {
    const { status, sort, claims, minReward } = filters;
    const restored = beforeGems.current ?? {
      status: DEFAULTS.status, sort: DEFAULTS.sort, claims: DEFAULTS.claims, minReward: DEFAULTS.minReward,
    };
    const base = gems ? { ...filters, ...restored } : filters;
    if (key === 'gems') {
      if (!gems) beforeGems.current = { status, sort, claims, minReward };
      setFilters(gems ? base : { ...filters, status: 'open', sort: 'oldest', minReward: 5, claims: 'zero' });
    } else if (key === 'highest') {
      setFilters({ ...base, status: 'open', sort: highest ? DEFAULTS.sort : 'highest' });
    } else {
      setFilters({ ...base, status: 'open', claims: unclaimed ? DEFAULTS.claims : 'zero' });
    }
  };
  const reset = () => { setFilters(DEFAULTS); setSearch(''); setKeyword(''); };
  const openFilters = () => { setDraft({ ...filters }); setFilterOpen(true); };
  const applyFilters = () => { setFilters({ ...draft, album: draft.album.trim() }); setFilterOpen(false); };

  return (
    <div>
      <div className={`flex flex-col gap-2 px-4 sm:px-10 border-b border-white items-center justify-center ${display === 'bounties' ? 'pt-5 pb-4 md:pt-12 md:pb-8' : 'pt-12 pb-8'}`}>
        <h1 className={`h2 text-center font-mono ${display === 'bounties' ? 'mb-2 max-md:!text-lg md:mb-10' : 'mb-10'}`}>explore {display} on poidh <span aria-hidden='true'>🔎</span></h1>
        <form className={`relative w-full md:w-[50%] ${display === 'bounties' ? 'mb-1 md:mb-5' : 'mb-5'}`} onSubmit={(e) => { e.preventDefault(); setKeyword(search.trim()); }}>
          <input type='text' value={search} onChange={(e) => setSearch(e.target.value)} className='w-full h-11 pl-5 pr-12 rounded-full bg-transparent border border-white placeholder:text-slate-200 shadow-sm' placeholder='search by keyword' aria-label='search by keyword' maxLength={120} />
          <button type='submit' className='absolute right-1 top-1/2 -translate-y-1/2 h-8 w-8 bg-poidhRed rounded-full flex items-center justify-center border border-[#E6EEF3] shadow-sm' aria-label='search'><MagnifyingGlassIcon size={16} /></button>
        </form>
        <div className='z-1 flex flex-wrap container mx-auto w-full items-center px-8 justify-center'>
          <div className='w-full md:w-auto flex justify-center'>
            <div id='btn-container' className='relative flex flex-nowrap border border-white rounded-full h-[42px] gap-2 md:gap-4 md:text-base text-xs bg-transparent overflow-hidden'>
              <div className='absolute top-0 h-full bg-poidhRed rounded-full transition-all duration-300 ease-in-out' style={{ left: `${sliderStyle.left}px`, width: `${sliderStyle.width}px` }} />
              {(['albums', 'bounties', 'users'] as const).map((tab, i) => <button key={tab} aria-pressed={display === tab} ref={(el) => { tabRefs.current[i] = el; }} onClick={() => setDisplay(tab)} className='relative z-10 flex-grow sm:flex-grow-0 md:px-5 px-3 h-full flex items-center justify-center'>{tab}</button>)}
            </div>
          </div>
        </div>
        {display === 'bounties' && <div className='w-full max-w-5xl mt-2 md:mt-5 flex flex-col items-center gap-2 md:gap-4 font-mono'>
          <div className='grid grid-cols-[1fr_1fr_1.3fr_.75fr] w-full gap-1.5 md:w-auto md:flex md:flex-wrap md:justify-center md:gap-2' aria-label='bounty status'>
            {STATUSES.map((status) => <button key={status} type='button' aria-label={statusLabels[status]} aria-pressed={filters.status === status} onClick={() => setFilters({ ...filters, status })} className={`${pillClass} max-md:!px-1 max-md:!text-xs ${filters.status === status ? 'bg-poidhRed text-white border-transparent' : ''}`}><span className='md:hidden'>{status === 'open' ? 'open' : statusLabels[status]}</span><span className='hidden md:inline'>{statusLabels[status]}</span></button>)}
          </div>
          <div className='hidden md:grid grid-cols-[repeat(4,minmax(0,1fr))_auto] gap-3 items-end w-full'>
            <FilterFields filters={filters} setFilters={setFilters} />
            <button type='button' onClick={openFilters} className={pillClass}>more filters{activeCount ? ` (${activeCount})` : ''}</button>
          </div>
          <div className='grid md:hidden grid-cols-[minmax(0,1fr)_auto] items-center gap-2 w-full'>
            <FilterSelect compact label='sort by' value={filters.sort} options={sortOptions} onChange={(sort) => setFilters({ ...filters, sort })} />
            <button type='button' onClick={openFilters} className={`${pillClass} flex items-center gap-2 !px-3`}><svg aria-hidden='true' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.8' strokeLinecap='round'><path d='M4 7h16M4 17h16' /><circle cx='9' cy='7' r='2' fill='currentColor' /><circle cx='15' cy='17' r='2' fill='currentColor' /></svg>filters{activeCount ? ` (${activeCount})` : ''}</button>
          </div>
          <div className='grid grid-cols-3 w-full gap-1.5 text-xs md:flex md:w-auto md:flex-wrap md:justify-center md:items-center md:gap-2'>
            <button type='button' aria-label='highest rewards' aria-pressed={highest} className={shortcutClass(highest)} onClick={() => toggleShortcut('highest')}>💰 <span className='md:hidden'>rewards</span><span className='hidden md:inline'>highest rewards</span></button>
            <button type='button' aria-label='no claims yet' aria-pressed={unclaimed} className={shortcutClass(unclaimed)} onClick={() => toggleShortcut('zero')}>👀 <span className='md:hidden'>no claims</span><span className='hidden md:inline'>no claims yet</span></button>
            <button type='button' aria-label='hidden gems' aria-pressed={gems} className={shortcutClass(gems)} onClick={() => toggleShortcut('gems')}>💎 <span className='md:hidden'>gems</span><span className='hidden md:inline'>hidden gems</span></button>
            {(filters.album || filters.mode !== 'all' || activeCount > 0 || search) && <div className='col-span-3 flex flex-wrap items-center justify-center gap-2 min-w-0 md:contents'>
              {filters.album && <button className={`${pillClass} !h-8 !text-xs max-w-full truncate`} onClick={() => setFilters({ ...filters, album: '' })}>album: {filters.album} ×</button>}
              {filters.mode !== 'all' && <button className={`${pillClass} !h-8 !text-xs`} onClick={() => setFilters({ ...filters, mode: 'all' })}>{filters.mode} bounty ×</button>}
              {(activeCount > 0 || search) && <button className='underline underline-offset-4 px-2' onClick={reset}>reset filters</button>}
            </div>}
          </div>
        </div>}
      </div>
      <Dialog open={filterOpen && display === 'bounties'} onClose={() => setFilterOpen(false)} fullWidth maxWidth='xs' aria-labelledby='explore-filter-title' PaperProps={{ className: 'bg-whiteblue dark:!bg-[#132b47] !text-white !rounded-xl' }}>
        <div className='p-5 flex flex-col gap-4 font-mono'>
          <div className='flex justify-between items-center'><h3 id='explore-filter-title' className='text-lg font-bold'>bounty filters</h3><button className='text-xl px-2' aria-label='close filters' onClick={() => setFilterOpen(false)}>×</button></div>
          <div className='grid grid-cols-1 sm:grid-cols-2 gap-3'><FilterFields filters={draft} setFilters={setDraft} advanced /></div>
          <div className='flex gap-3 justify-between mt-2'><button className={pillClass} onClick={() => setDraft(DEFAULTS)}>reset</button><button className='h-10 rounded-full bg-poidhRed text-white px-5' onClick={applyFilters}>apply filters</button></div>
        </div>
      </Dialog>
      <div className={`${display === 'bounties' ? 'pt-1 md:pt-10' : 'pt-10'} pb-16`}>
        {display === 'albums' && <div className='lg:px-20 px-8'><AlbumList keyword={keyword} /></div>}
        {display === 'bounties' && (
          <div data-explore-pages={bounties.data?.pages.length ?? 0}>
            {uniqueItems.length > 0 ? (
              <InfiniteScroll key={listKey}
                loadMore={() => {
                  if (!waiting && bounties.hasNextPage && !bounties.isFetchNextPageError) void bounties.fetchNextPage();
                }}
                hasMore={!!bounties.hasNextPage && !waiting && !bounties.isFetchNextPageError}
                threshold={300} initialLoad={false}>
                <BountyList bounties={uniqueItems} showChainIcon showExploreDetails />
                {bounties.isFetchingNextPage && !slow && <div className='text-center animate-pulse'>loading…</div>}
                {bounties.isFetchNextPageError && !waiting && (
                  <div className='text-center'><button className='underline' onClick={retry}>retry loading more</button></div>
                )}
                {bounties.hasNextPage && !waiting && !bounties.isFetchNextPageError && (
                  <div className='text-center'><button className={pillClass} onClick={() => void bounties.fetchNextPage()}>load more</button></div>
                )}
              </InfiniteScroll>
            ) : waiting ? (
              !slow && <div role='status' className='text-center py-20 text-white/60 animate-pulse'>loading…</div>
            ) : bounties.isError ? (
              <div className='text-center py-16'>
                <p role='alert'>couldn't load bounties</p>
                <button type='button' onClick={retry} className='underline mt-3'>try again</button>
              </div>
            ) : (
              <div className='text-center py-16'>
                <p role='status'>no bounties match your search</p>
                <button type='button' onClick={reset} className={`${pillClass} mt-4`}>reset filters</button>
              </div>
            )}
            {waiting && slow && (
              <div className='text-center py-8'>
                <p role='status'>taking longer than usual…</p>
                <button type='button' onClick={retry} className='underline mt-3'>try again</button>
              </div>
            )}
          </div>
        )}
        {display === 'users' && <div className='lg:px-20 px-8'><UserList keyword={keyword} /></div>}
      </div>
      <Navbar type='bounty' />
    </div>
  );
}
