'use client';

import { useEffect, useState } from 'react';
import Dialog from '@mui/material/Dialog';
import { cn } from '@/utils/utils';
import { EarthIcon, YouIcon } from '@/components/global/Icons';
import FeedTimeline from '@/components/feed/FeedTimeline';
import FeedTrendingSidebar from '@/components/feed/FeedTrendingSidebar';
import { trpc } from '@/trpc/client';
import { useAccount } from 'wagmi';
import Navbar from '@/components/global/Navbar';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { FEED_TYPES, FEED_CHAINS, feedTypeLabels, feedChainLabels, type FeedType, type FeedChain } from '@/utils/feed';

const mobilePill = 'flex h-11 items-center justify-center gap-2 rounded-full border border-white/50 text-sm whitespace-nowrap hover:bg-white/10';
const filterSelect = 'mt-1 block h-11 w-full rounded-lg border border-white/40 bg-whiteblue px-3 text-base focus:border-white';
const visibleChains = FEED_CHAINS.filter(id => id !== '666666666');

function getYouFeedStorageKey(address: string) {
  return `poidh:lastSeenYouFeed:${address.toLowerCase()}`;
}
function getActivityKey(activity: { tx: string; index?: number | null } | undefined) {
  return activity ? `${activity.tx}:${activity.index ?? ''}` : null;
}

export default function Feed() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabFromUrl = searchParams.get('tab') === 'you' ? 'you' : 'all';
  const typeFromUrl = FEED_TYPES.find(item => item === searchParams.get('type')) ?? 'all';
  const chainFromUrl = FEED_CHAINS.find(id => id !== '666666666' && id === searchParams.get('chain')) ?? 'all';
  const [display, setDisplay] = useState<'all' | 'you'>(tabFromUrl);
  const [type, setType] = useState<FeedType>(typeFromUrl);
  const [chain, setChain] = useState<FeedChain>(chainFromUrl);
  const [trendingOpen, setTrendingOpen] = useState(false);
  const [draft, setDraft] = useState<{ type: FeedType; chain: FeedChain } | null>(null);
  const activeCount = Number(type !== 'all') + Number(chain !== 'all');
  const account = useAccount();

  useEffect(() => {
    setDisplay(tabFromUrl);
    setType(typeFromUrl);
    setChain(chainFromUrl);
  }, [tabFromUrl, typeFromUrl, chainFromUrl]);
  const isYouFeed = display === 'you';
  const canLoadFeed = !isYouFeed || !!account.address;
  const address = isYouFeed ? account.address : undefined;
  const wantsActivities = type !== 'drafts';
  const activities = trpc.accounts.feedActivities.useInfiniteQuery(
    { address, type, chain },
    { enabled: canLoadFeed && wantsActivities, getNextPageParam: (lastPage) => lastPage.nextCursor, staleTime: 60_000, refetchOnWindowFocus: false }
  );

  // Subscribe to the same public wins query that the Wins filter uses.
  // Never merge public results into a wallet-specific feed.
  const includeWins = !isYouFeed && type === 'all';
  const wins = trpc.accounts.feedActivities.useInfiniteQuery(
    { address: undefined, type: 'wins', chain },
    {
      enabled: includeWins,
      getNextPageParam: (lastPage) => lastPage.nextCursor,
      staleTime: 60_000,
      refetchOnWindowFocus: false,
    }
  );

  const feedItems = wantsActivities ? (activities.data?.pages.flatMap((page) => page.items) ?? []) : [];
  if (includeWins && activities.data && wins.data) {
    // Keep the original cursor. Older wins belong on later pages.
    const pages = activities.data.pages;
    const boundary = pages[pages.length - 1]?.nextCursor?.timestampMs ?? -Infinity;
    const keyOf = (row: (typeof feedItems)[number]) => row.chainId + ':' + row.tx + ':' + row.index;
    const seen = new Set(feedItems.map(keyOf));
    for (const page of wins.data.pages) {
      for (const win of page.items) {
        if (win.action !== 'claim accepted' || win.timestampMs < boundary || seen.has(keyOf(win))) continue;
        seen.add(keyOf(win));
        feedItems.push(win);
      }
    }
    feedItems.sort((a, b) => b.timestampMs - a.timestampMs);
  }

  // Keep the original notification query and wallet-specific seen key.
  const latestNotifiableActivity = trpc.accounts.latestNotification.useQuery(
    { address: account.address },
    { enabled: isYouFeed && !!account.address && type === 'all' && chain === 'all', staleTime: 60_000, refetchOnWindowFocus: true }
  );
  useEffect(() => {
    if (!isYouFeed || !account.address || type !== 'all' || chain !== 'all' || typeof window === 'undefined') return;
    const newestActivityKey = getActivityKey(latestNotifiableActivity.data?.items?.[0]);
    if (!newestActivityKey) return;
    window.localStorage.setItem(getYouFeedStorageKey(account.address), newestActivityKey);
    window.dispatchEvent(new Event('poidh-you-feed-seen'));
  }, [isYouFeed, account.address, type, chain, latestNotifiableActivity.data]);

  const updateFeed = (changes: { tab?: 'all' | 'you'; type?: FeedType; chain?: FeedChain }) => {
    const next = { tab: display, type, chain, ...changes };
    if (display === next.tab && type === next.type && chain === next.chain) return;
    setDisplay(next.tab);
    setType(next.type);
    setChain(next.chain);
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(next)) {
      if (value === 'all') params.delete(key);
      else params.set(key, value);
    }
    const query = params.toString();
    router.push(pathname + (query ? '?' + query : '') + window.location.hash, { scroll: false });
  };
  const selectActivity = (item: FeedType) => {
    if (item === 'all' && type === 'all' && canLoadFeed) {
      if (!activities.isFetching) void activities.refetch();
      if (includeWins && !wins.isFetching) void wins.refetch();
    } else updateFeed({ type: item });
  };
  const handleLoadMore = async () => {
    if (!activities.hasNextPage || activities.isFetching) return;
    await activities.fetchNextPage();
  };
  return (
    <div className='min-h-screen pb-20 lg:pb-0'>
      <div className='mx-auto w-full lg:grid lg:grid-cols-[minmax(0,91fr)_minmax(320px,40fr)] lg:items-start lg:gap-6 lg:px-20'>
        <main className='min-w-0 w-full lg:min-h-screen lg:pb-20 lg:border-x lg:border-white/25'>
          <div className='flex flex-col items-center gap-3 px-4 pt-5 pb-4 sm:px-10 md:pt-10 md:pb-6 border-b border-white/40 font-mono'>
            <h1 className='text-center font-bold text-xl sm:text-3xl'><span aria-hidden='true'>📸</span><span className='sr-only'>poidh activity feed</span></h1>
            <div className='flex w-fit max-w-full flex-col gap-3 lg:contents'>
              <div id='feed-btn-container' className='flex rounded-full border border-white/60 p-0.5' aria-label='feed scope'>
                {(['all', 'you'] as const).map((tab) => (
                  <button key={tab} type='button' onClick={() => updateFeed({ tab })} aria-pressed={display === tab}
                    className={cn('h-9 px-6 rounded-full flex items-center justify-center gap-2 text-sm transition-colors', display === tab ? 'bg-poidhRed text-white' : 'hover:bg-white/10')}>
                    {tab === 'all' ? <EarthIcon size={16} /> : <YouIcon size={16} />}{tab}
                  </button>
                ))}
              </div>
              {/* Size the row from the scope toggle, regardless of active filter count. */}
              <div className='flex w-0 min-w-full gap-2 lg:hidden'>
                <button type='button' aria-haspopup='dialog' aria-expanded={trendingOpen}
                  className={cn(mobilePill, 'flex-1')} onClick={() => setTrendingOpen(true)}>
                  <span aria-hidden='true'>🔥</span> trending
                </button>
                <button type='button' aria-haspopup='dialog' aria-expanded={!!draft}
                  aria-label={activeCount ? `filters (${activeCount} active)` : 'filters'}
                  className={cn(mobilePill, 'relative w-14 shrink-0')} onClick={() => setDraft({ type, chain })}>
                  <svg aria-hidden='true' width='20' height='20' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.8' strokeLinecap='round'><path d='M4 7h16M4 17h16' /><circle cx='9' cy='7' r='2' fill='currentColor' /><circle cx='15' cy='17' r='2' fill='currentColor' /></svg>
                  {activeCount > 0 && (
                    <span aria-hidden='true' className='absolute -top-1 right-0 flex h-4 w-4 items-center justify-center rounded-full bg-poidhRed text-[10px] text-white'>
                      {activeCount}
                    </span>
                  )}
                </button>
              </div>
            </div>
            <div className='w-[calc(100%+1rem)] sm:w-full max-w-[34rem] hidden lg:grid grid-cols-4 gap-1 sm:gap-1.5 sm:grid-cols-8' aria-label='activity type'>
              {FEED_TYPES.map((item) => (
                <button key={item} type='button' aria-pressed={type === item} onClick={() => selectActivity(item)}
                  className={cn('min-w-0 h-9 rounded-full border border-white/50 px-0 sm:col-span-2 sm:px-1 text-[clamp(10px,2.85vw,12px)] tracking-tight sm:tracking-normal sm:text-sm whitespace-nowrap transition-colors hover:bg-white/10', type === item && 'bg-poidhRed !border-transparent text-white')}>
                  {feedTypeLabels[item]}
                </button>
              ))}
            </div>
            <div className='hidden lg:flex items-center justify-center gap-3 w-full max-w-xs'>
              <select value={chain} onChange={(event) => updateFeed({ chain: event.target.value as FeedChain })} aria-label='filter by chain'
                className='w-full h-11 lg:h-9 min-w-0 lg:flex-1 rounded-lg border border-white/40 bg-whiteblue px-3 text-xs sm:text-sm focus:outline-none focus:border-white'>
                {visibleChains.map((id) => <option className='bg-[#132b47] text-white' key={id} value={id}>{feedChainLabels[id]}</option>)}
              </select>
              {(type !== 'all' || chain !== 'all') && <button type='button' className='text-xs underline underline-offset-4 shrink-0' onClick={() => updateFeed({ type: 'all', chain: 'all' })}>reset</button>}
            </div>
          </div>
          <div className='w-full min-w-0'>
            {!canLoadFeed ? (
              <div className='text-white/60 text-center py-8'>Please connect your wallet to see your activities</div>
            ) : wantsActivities && activities.isError && !activities.data ? (
              <div className='text-center py-8'>Error loading activities. <button onClick={() => activities.refetch()} className='underline'>retry</button></div>
            ) : (
              <FeedTimeline
                key={`${display}:${address ?? ''}:${type}:${chain}`}
                activityPending={wantsActivities && !activities.data}
                activities={feedItems}
                address={address} type={type} chain={chain}
                hasNextActivity={wantsActivities && !!activities.hasNextPage}
                nextActivityFailed={wantsActivities && activities.isFetchNextPageError}
                isFetchingNextActivity={wantsActivities && activities.isFetching}
                onLoadMoreActivity={handleLoadMore}
              />
            )}
          </div>
        </main>
        <FeedTrendingSidebar mobileOpen={trendingOpen} setMobileOpen={setTrendingOpen} />
      </div>
      <Dialog open={!!draft} onClose={() => setDraft(null)} fullWidth maxWidth='xs'
        aria-labelledby='feed-filter-title'
        PaperProps={{ className: 'bg-whiteblue dark:!bg-[#132b47] !text-white !rounded-xl' }}>
        {draft && (
          <form className='p-5 flex flex-col gap-4 font-mono' onSubmit={(event) => {
            event.preventDefault();
            updateFeed(draft);
            setDraft(null);
          }}>
            <div className='flex justify-between items-center'>
              <h2 id='feed-filter-title' className='text-lg font-bold'>feed filters</h2>
              <button type='button' className='text-xl px-2' aria-label='close filters' onClick={() => setDraft(null)}>×</button>
            </div>
            <label className='text-sm'>activity
              <select className={filterSelect} value={draft.type}
                onChange={(event) => setDraft({ ...draft, type: event.target.value as FeedType })}>
                {FEED_TYPES.map(item => <option className='bg-[#132b47] text-white' key={item} value={item}>{feedTypeLabels[item]}</option>)}
              </select>
            </label>
            <label className='text-sm'>chain
              <select className={filterSelect} value={draft.chain}
                onChange={(event) => setDraft({ ...draft, chain: event.target.value as FeedChain })}>
                {visibleChains.map(id => <option className='bg-[#132b47] text-white' key={id} value={id}>{feedChainLabels[id]}</option>)}
              </select>
            </label>
            <div className='flex gap-3 justify-between mt-2 text-sm'>
              <button type='button' className='h-11 rounded-full border border-white/50 px-4 hover:bg-white/10'
                onClick={() => setDraft({ type: 'all', chain: 'all' })}>reset</button>
              <button type='submit' className='h-11 rounded-full bg-poidhRed text-white px-4'>apply filters</button>
            </div>
            {canLoadFeed && type === 'all' && draft.type === type && draft.chain === chain && (
              <button type='button' className='text-xs underline underline-offset-4'
                onClick={() => { selectActivity('all'); setDraft(null); }}>↻ refresh feed</button>
            )}
          </form>
        )}
      </Dialog>
      <Navbar type='bounty' />
    </div>
  );
}
