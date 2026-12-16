'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/utils/utils';
import { EarthIcon, YouIcon } from '@/components/global/Icons';
import FeedTimeline from '@/components/feed/FeedTimeline';
import FeedTrendingSidebar from '@/components/feed/FeedTrendingSidebar';
import { trpc } from '@/trpc/client';
import { useAccount } from 'wagmi';
import Navbar from '@/components/global/Navbar';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import FeedLoader from '@/components/feed/FeedLoader';
import { FEED_TYPES, FEED_CHAINS, feedTypeLabels, feedChainLabels, type FeedType, type FeedChain } from '@/utils/feed';

function getYouFeedStorageKey(address: string) {
  return `poidh:lastSeenYouFeed:${address.toLowerCase()}`;
}
function getActivityKey(activity: { tx: string; index?: number | null } | undefined) {
  return activity ? `${activity.tx}:${activity.index ?? ''}` : null;
}

function useActivityStream(address: string | undefined, type: FeedType, chain: FeedChain, enabled: boolean) {
  return trpc.accounts.feedActivities.useInfiniteQuery(
    { address, type, chain },
    {
      enabled,
      getNextPageParam: (lastPage) => lastPage.nextCursor,
      staleTime: type === 'all' || type === 'wins' ? 0 : 30_000,
      refetchOnWindowFocus: (query) => query.state.data?.pages.length === 1,
    }
  );
}

// Each chain owns its cursor. Only emit the time range covered by every
// unfinished stream. A quiet chain can keep its older rows cached for later.
function mergeActivityStreams(streams: ReturnType<typeof useActivityStream>[]) {
  const sources = streams.map((query) => {
    const pages = query.data?.pages ?? [];
    const cursor = pages[pages.length - 1]?.nextCursor;
    return { query, pages, boundary: cursor?.timestampMs ?? -Infinity };
  });
  const through = Math.max(...sources.map(s => s.boundary));
  const pending = sources.filter(s => s.query.hasNextPage && s.boundary === through);
  const items = sources.flatMap(s => s.pages.flatMap(page => page.items))
    .filter(item => item.timestampMs >= through)
    .sort((a, b) => b.timestampMs - a.timestampMs || b.chainId - a.chainId);
  return {
    items,
    isLoading: streams.some(q => q.isLoading),
    initialError: streams.some(q => q.isError && !q.data),
    isFetching: streams.some(q => q.isFetching),
    hasNextPage: pending.length > 0,
    isFetchNextPageError: pending.some(s => s.query.isFetchNextPageError),
    refetch: () => Promise.all(streams.map(q => q.refetch())),
    fetchNextPage: () => Promise.all(pending.map(s => s.query.fetchNextPage())),
  };
}

export default function Feed() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabFromUrl = searchParams.get('tab') === 'you' ? 'you' : 'all';
  const [display, setDisplay] = useState<'all' | 'you'>(tabFromUrl);
  const [filter, setFilter] = useState<FeedType>('all');
  const [chain, setChain] = useState<FeedChain>('all');
  const account = useAccount();

  useEffect(() => { setDisplay(tabFromUrl); }, [tabFromUrl]);
  const isYouFeed = display === 'you';
  // Public drafts remain global-only; no historical drafts exist on DEGEN.
  const type = isYouFeed && filter === 'drafts' ? 'all' : filter;
  const canLoadFeed = !isYouFeed || !!account.address;
  const address = isYouFeed ? account.address : undefined;
  const wantsActivities = type !== 'drafts';
  const combineChains = !isYouFeed && type === 'all' && chain === 'all';
  const single = useActivityStream(address, type, chain, canLoadFeed && wantsActivities && !combineChains);
  const base = useActivityStream(undefined, 'all', '8453', combineChains);
  const arbitrum = useActivityStream(undefined, 'all', '42161', combineChains);
  const ethereum = useActivityStream(undefined, 'all', '1', combineChains);
  // Preserve historical Degen entries even though its filter is retired.
  const degen = useActivityStream(undefined, 'all', '666666666', combineChains);
  const activities = mergeActivityStreams(combineChains ? [base, arbitrum, ethereum, degen] : [single]);
  const feedItems = wantsActivities ? activities.items : [];

  // Keep the original notification query and wallet-specific seen key.
  const latestNotifiableActivity = trpc.accounts.activities.useQuery(
    { address: account.address, limit: 1, excludeOwnActivity: true },
    { enabled: isYouFeed && !!account.address && type === 'all' && chain === 'all', staleTime: 30_000, refetchOnWindowFocus: true }
  );
  useEffect(() => {
    if (!isYouFeed || !account.address || type !== 'all' || chain !== 'all' || typeof window === 'undefined') return;
    const newestActivityKey = getActivityKey(latestNotifiableActivity.data?.items?.[0]);
    if (!newestActivityKey) return;
    window.localStorage.setItem(getYouFeedStorageKey(account.address), newestActivityKey);
    window.dispatchEvent(new Event('poidh-you-feed-seen'));
  }, [isYouFeed, account.address, type, chain, latestNotifiableActivity.data]);

  const handleDisplayChange = (nextDisplay: 'all' | 'you') => {
    setDisplay(nextDisplay);
    if (nextDisplay === 'you' && filter === 'drafts') setFilter('all');
    const params = new URLSearchParams(searchParams.toString());
    if (nextDisplay === 'you') params.set('tab', 'you');
    else params.delete('tab');
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };
  const handleLoadMore = async () => {
    if (!activities.hasNextPage || activities.isFetching) return;
    await activities.fetchNextPage();
  };
  return (
    <div className='min-h-screen pb-20 lg:pb-0'>
      <div className='mx-auto w-full lg:grid lg:max-w-[1382px] lg:grid-cols-[minmax(0,91fr)_minmax(320px,40fr)] lg:items-start lg:gap-6 lg:px-6'>
        <main className='min-w-0 w-full lg:min-h-screen lg:pb-20 lg:border-x lg:border-white/25'>
          <div className='flex flex-col items-center gap-3 px-4 pt-5 pb-4 sm:px-10 md:pt-10 md:pb-6 border-b border-white/40 font-mono'>
            <h1 className='text-center font-bold text-xl sm:text-3xl' aria-label='feed'>📸</h1>
            <div id='feed-btn-container' className='flex rounded-full border border-white/60 p-0.5' aria-label='feed scope'>
              {(['all', 'you'] as const).map((tab) => (
                <button key={tab} type='button' onClick={() => handleDisplayChange(tab)} aria-pressed={display === tab}
                  className={cn('h-9 px-6 rounded-full flex items-center justify-center gap-2 text-sm transition-colors', display === tab ? 'bg-poidhRed text-white' : 'hover:bg-white/10')}>
                  {tab === 'all' ? <EarthIcon size={16} /> : <YouIcon size={16} />}{tab}
                </button>
              ))}
            </div>
            <div className='w-[calc(100%+1rem)] sm:w-full max-w-[34rem] grid grid-cols-4 gap-1 sm:gap-1.5 sm:grid-cols-8' aria-label='activity type'>
              {FEED_TYPES.filter((item) => !isYouFeed || item !== 'drafts').map((item, index) => (
                <button key={item} type='button' aria-pressed={type === item} onClick={() => {
                    if (item === 'all' && type === 'all' && canLoadFeed) {
                      if (!activities.isFetching) void activities.refetch();
                    } else setFilter(item);
                  }}
                  className={cn('min-w-0 h-9 rounded-full border border-white/50 px-0 sm:col-span-2 sm:px-1 text-[clamp(10px,2.85vw,12px)] tracking-tight sm:tracking-normal sm:text-sm whitespace-nowrap transition-colors hover:bg-white/10', isYouFeed && index === 4 && 'sm:col-start-2', type === item && 'bg-poidhRed !border-transparent text-white')}>
                  {feedTypeLabels[item]}
                </button>
              ))}
            </div>
            <div className='flex items-center justify-center gap-3 w-full max-w-xs'>
              <select value={chain} onChange={(event) => setChain(event.target.value as FeedChain)} aria-label='filter by chain'
                className='h-9 min-w-0 flex-1 rounded-lg border border-white/40 bg-whiteblue px-3 text-xs sm:text-sm focus:outline-none focus:border-white'>
                {FEED_CHAINS.filter((id) => id !== '666666666').map((id) => <option className='bg-[#132b47] text-white' key={id} value={id}>{feedChainLabels[id]}</option>)}
              </select>
              {(type !== 'all' || chain !== 'all') && <button type='button' className='text-xs underline underline-offset-4 shrink-0' onClick={() => { setFilter('all'); setChain('all'); }}>reset</button>}
            </div>
          </div>
          <div className='w-full min-w-0'>
            {!canLoadFeed ? (
              <div className='text-white/60 text-center py-8'>Please connect your wallet to see your activities</div>
            ) : wantsActivities && activities.isLoading ? (
              <FeedLoader />
            ) : wantsActivities && activities.initialError ? (
              <div className='text-center py-8'>Error loading activities. <button onClick={() => activities.refetch()} className='underline'>retry</button></div>
            ) : (
              <FeedTimeline
                key={`${display}:${address ?? ''}:${type}:${chain}`}
                activities={feedItems}
                isYouFeed={isYouFeed} type={type} chain={chain}
                hasNextActivity={wantsActivities && !!activities.hasNextPage}
                nextActivityFailed={wantsActivities && activities.isFetchNextPageError}
                isFetchingNextActivity={wantsActivities && activities.isFetching}
                onLoadMoreActivity={handleLoadMore}
              />
            )}
          </div>
        </main>
        <FeedTrendingSidebar />
      </div>
      <Navbar type='bounty' />
    </div>
  );
}
