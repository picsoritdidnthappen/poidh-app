'use client';

import { useRef } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import InfiniteScroll from 'react-infinite-scroller';
import Activity, { type ActivityTx } from '@/components/feed/Activity';
import DraftActivity, { type PublicBountyDraft } from '@/components/feed/DraftActivity';
import FeedLoader from '@/components/feed/FeedLoader';
import { draftChainFor, type FeedType, type FeedChain } from '@/utils/feed';

type RecentDraftsPage = { drafts: PublicBountyDraft[]; nextOffset: number | null };
type TimelineItem =
  | { kind: 'onchain'; key: string; timestampMs: number; activity: ActivityTx }
  | { kind: 'draft'; key: string; timestampMs: number; draft: PublicBountyDraft };

async function fetchDrafts(offset: number, chain: FeedChain): Promise<RecentDraftsPage> {
  const params = new URLSearchParams({ offset: String(offset) });
  const draftChain = draftChainFor(chain);
  if (draftChain) params.set('chain', draftChain);
  const response = await fetch(`/api/bounty-drafts/recent?${params}`);
  if (!response.ok) throw new Error('Could not load public draft activity');
  const data: RecentDraftsPage = await response.json();
  if (!Array.isArray(data.drafts)) throw new Error('Invalid public draft activity response');
  return data;
}
export default function FeedTimeline({ activities, isYouFeed, type = 'all', chain = 'all', hasNextActivity, nextActivityFailed, isFetchingNextActivity, onLoadMoreActivity }: {
  activities: ActivityTx[];
  isYouFeed: boolean;
  type?: FeedType;
  chain?: FeedChain;
  hasNextActivity: boolean;
  nextActivityFailed?: boolean;
  isFetchingNextActivity: boolean;
  onLoadMoreActivity: () => Promise<void>;
}) {
  const includeDrafts = !isYouFeed && (type === 'all' || type === 'drafts') && chain !== '666666666';
  const publicDrafts = useInfiniteQuery({
    queryKey: ['poidh-public-feed-drafts', chain],
    queryFn: ({ pageParam }) => fetchDrafts(pageParam, chain),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.nextOffset ?? undefined,
    enabled: includeDrafts,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });
  // Retain loaded drafts and the chronological boundary if a later page fails.
  const draftsUnavailable = includeDrafts && publicDrafts.isError && !publicDrafts.data;
  const rawDraftItems = includeDrafts ? (publicDrafts.data?.pages.flatMap((page) => page.drafts) ?? []) : [];
  const seenCids = new Set<string>();
  const draftItems = rawDraftItems.filter((draft) => {
    if (seenCids.has(draft.cid)) return false;
    seenCids.add(draft.cid);
    return true;
  });
  const hasNextDraft = includeDrafts && !!publicDrafts.hasNextPage;
  const seenActivities = new Set<string>();
  const onchainItems: TimelineItem[] = activities.flatMap((activity) => {
    const key = `tx:${activity.chainId}:${activity.tx}:${activity.index ?? ''}`;
    if (seenActivities.has(key)) return [];
    seenActivities.add(key);
    return [{ kind: 'onchain' as const, key, timestampMs: activity.timestampMs ?? Number(activity.timestamp) * 1000, activity }];
  });
  const ipfsItems: TimelineItem[] = draftItems.map((draft) => ({ kind: 'draft', key: `draft:${draft.cid}`, timestampMs: Date.parse(draft.createdAt), draft }));
  const oldestActivity = onchainItems.length ? Math.min(...onchainItems.map((item) => item.timestampMs)) : Infinity;
  const oldestDraft = ipfsItems.length ? Math.min(...ipfsItems.map((item) => item.timestampMs)) : Infinity;
  // Preserve the chronological merge boundary when both sources participate.
  // Single-source filtered views can display their entire fetched page.
  const mergeSources = includeDrafts && type === 'all' && !draftsUnavailable;
  const completeThrough = mergeSources
    ? Math.max(hasNextActivity ? oldestActivity : -Infinity, hasNextDraft ? oldestDraft : -Infinity)
    : -Infinity;
  const visible = [...onchainItems, ...ipfsItems]
    // Activity sorts before drafts on ties. Items already returned at the
    // cursor timestamp can render now, even if more logs share that second.
    .filter((item) => Number.isFinite(item.timestampMs) && (
      item.timestampMs > completeThrough ||
      (item.kind === 'onchain' && item.timestampMs === completeThrough)
    ))
    .sort((a, b) => b.timestampMs - a.timestampMs || (a.kind === b.kind ? 0 : a.kind === 'onchain' ? -1 : 1));
  const hasMore = hasNextActivity || hasNextDraft;
  const loadingNext = isFetchingNextActivity || (includeDrafts && publicDrafts.isFetchingNextPage);
  // The scroller checks the threshold again on every update. Pause until a
  // deliberate retry so a failed page cannot trigger a fresh retry cycle.
  const nextFailed = (hasNextActivity && nextActivityFailed) ||
    (hasNextDraft && publicDrafts.isFetchNextPageError);
  const loadInFlight = useRef(false);
  const loadMore = async () => {
    if (loadInFlight.current || loadingNext || (includeDrafts && publicDrafts.isLoading)) return;
    loadInFlight.current = true;
    try {
      if (hasNextDraft && (!hasNextActivity || oldestDraft >= oldestActivity)) await publicDrafts.fetchNextPage();
      else if (hasNextActivity) await onLoadMoreActivity();
      else if (hasNextDraft) await publicDrafts.fetchNextPage();
    } finally {
      loadInFlight.current = false;
    }
  };
  if (includeDrafts && publicDrafts.isLoading) return <FeedLoader />;
  return (
    <div className='w-full'>
      {draftsUnavailable && <div className='text-center text-sm text-white/60 py-3'>Draft activity is temporarily unavailable{type === 'all' ? '; showing onchain activity' : ''}. <button className='underline' onClick={() => publicDrafts.refetch()}>retry</button></div>}
      {visible.length === 0 && !hasMore && !(type === 'drafts' && publicDrafts.isError) && <div className='text-white/60 text-center py-8'>No matching recent activity</div>}
      <InfiniteScroll loadMore={loadMore} hasMore={hasMore && !loadingNext && !nextFailed} loader={<div key='loader' className='animate-pulse text-center py-4 text-white/60'>Loading more...</div>} threshold={500}>
        <div className='w-full flex flex-col items-stretch gap-0'>
          {visible.map((item) => item.kind === 'draft' ? <DraftActivity key={item.key} draft={item.draft} /> : <Activity key={item.key} activity={item.activity} />)}
        </div>
      </InfiniteScroll>
      {loadingNext && <div className='animate-pulse text-center py-4 text-white/60'>Loading more...</div>}
      {hasMore && !loadingNext && <div className='flex justify-center pt-4'><button type='button' className='rounded-full border border-white/40 px-4 py-2 text-xs hover:bg-white/10' onClick={loadMore}>{nextFailed ? 'couldn’t load more · retry' : 'load more'}</button></div>}
    </div>
  );
}
