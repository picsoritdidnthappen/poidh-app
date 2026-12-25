'use client';

import Link from 'next/link';
import DisplayAddress from '@/components/global/DisplayAddress';
import CollapsibleText from '@/components/global/CollapsibleText';
import { relativeFeedTime } from '@/utils/feed';
import { useEffect, useRef, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import InfiniteScroll from 'react-infinite-scroller';
import Activity, { type ActivityTx } from '@/components/feed/Activity';
import DraftActivity, { type PublicBountyDraft } from '@/components/feed/DraftActivity';
import FeedLoader from '@/components/feed/FeedLoader';
import { draftChainFor, type FeedType, type FeedChain } from '@/utils/feed';

type DraftComment = {
  id: number; cid: string; author: string; body: string; reply: boolean; title?: string;
};
type DraftEvent = { createdAt: string } & ({ draft: PublicBountyDraft } | { comment: DraftComment });
type DraftPage = { events: DraftEvent[]; nextOffset: number | null };

function DiscussionItem({ comment, time }: { comment: DraftComment; time: number }) {
  const href = `/d/${comment.cid}#idea-comment-${comment.id}`;
  return (
    <div className='w-full min-w-0 bg-whiteblue border-b border-white/30 font-mono px-4 py-3 sm:px-5'>
      <div className='flex items-center justify-between gap-3'>
        <div className='min-w-0 flex-1'>
          <DisplayAddress address={comment.author} pfpSize={36} showPfpIfExists showFallbackPfp showLoadingSkeleton />
        </div>
        <time className='text-xs opacity-70 shrink-0' dateTime={new Date(time).toISOString()}>{relativeFeedTime(time)}</time>
      </div>
      <Link href={href} className='block mt-3 text-sm sm:text-base break-words hover:underline'>
        {comment.reply ? 'replied to your comment on ' : 'commented on your draft '}
        <strong>{comment.title || 'a bounty draft'}</strong> 💬
      </Link>
      <CollapsibleText text={comment.body} className='mt-3 border-l-2 border-white/35 pl-3 text-sm' />
    </div>
  );
}

type RecentDraftsPage = { drafts: PublicBountyDraft[]; nextOffset: number | null };
type TimelineItem =
  | { kind: 'onchain'; key: string; timestampMs: number; activity: ActivityTx }
  | { kind: 'discussion'; key: string; timestampMs: number; comment: DraftComment }
  | { kind: 'draft'; key: string; timestampMs: number; draft: PublicBountyDraft };

async function fetchDrafts(offset: number, chain: FeedChain, wallet: string | undefined, signal: AbortSignal): Promise<DraftPage> {
  const params = new URLSearchParams({ offset: String(offset) });
  const draftChain = draftChainFor(chain);
  if (draftChain) params.set('chain', draftChain);
  if (wallet) {
    params.set('address', wallet);
    const result = await fetch(`/api/bounty-drafts/activity?${params}`, { signal });
    if (!result.ok) throw new Error('Could not load your draft activity');
    const page: DraftPage = await result.json();
    if (!Array.isArray(page.events)) throw new Error('Invalid draft activity response');
    return page;
  }
  const response = await fetch(`/api/bounty-drafts/recent?${params}`, { signal });
  if (!response.ok) throw new Error('Could not load public draft activity');
  const data: RecentDraftsPage = await response.json();
  if (!Array.isArray(data.drafts)) throw new Error('Invalid public draft activity response');
  return { events: data.drafts.map(draft => ({ draft, createdAt: draft.createdAt })), nextOffset: data.nextOffset };
}
// A stalled drafts endpoint must not hold the whole feed indefinitely.
async function loadDraftPage(offset: number, chain: FeedChain, wallet?: string) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 10_000);
  try {
    return await fetchDrafts(offset, chain, wallet, controller.signal);
  } finally {
    window.clearTimeout(timer);
  }
}

function InitialActivityLoader() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 15_000);
    return () => window.clearTimeout(timer);
  }, []);
  if (!slow) return <FeedLoader />;
  return (
    <div role='status' className='py-8 text-center text-sm'>
      Activity is taking longer than expected.{' '}
      <button type='button' className='underline' onClick={() => window.location.reload()}>reload feed</button>
    </div>
  );
}

export default function FeedTimeline({ activityPending = false, activities, address, type = 'all', chain = 'all', hasNextActivity, nextActivityFailed, isFetchingNextActivity, onLoadMoreActivity }: {
  activityPending?: boolean;
  activities: ActivityTx[];
  address?: string;
  type?: FeedType;
  chain?: FeedChain;
  hasNextActivity: boolean;
  nextActivityFailed?: boolean;
  isFetchingNextActivity: boolean;
  onLoadMoreActivity: () => Promise<void>;
}) {
  const wallet = address?.toLowerCase();
  const includeDrafts = (type === 'all' || type === 'drafts') && chain !== '666666666';
  const draftQuery = useInfiniteQuery({
    queryKey: ['poidh-feed-draft-events', chain, wallet ?? 'public'],
    queryFn: ({ pageParam }) => loadDraftPage(pageParam, chain, wallet),
    retry: false,
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.nextOffset ?? undefined,
    enabled: includeDrafts,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });
  // Retain loaded drafts and the chronological boundary if a later page fails.
  const draftsUnavailable = includeDrafts && draftQuery.isError && !draftQuery.data;
  const events = includeDrafts ? (draftQuery.data?.pages.flatMap(page => page.events) ?? []) : [];
  const seen = new Set<string>();
  const draftItems: TimelineItem[] = [];
  for (const event of events) {
    const timestampMs = Date.parse(event.createdAt);
    const key = 'comment' in event ? `discussion:${event.comment.id}` : `draft:${event.draft.cid}`;
    if (seen.has(key) || !Number.isFinite(timestampMs)) continue;
    seen.add(key);
    draftItems.push('comment' in event
      ? { kind: 'discussion', key, timestampMs, comment: event.comment }
      : { kind: 'draft', key, timestampMs, draft: event.draft });
  }
  const hasNextDraft = includeDrafts && !!draftQuery.hasNextPage;
  const seenActivities = new Set<string>();
  const onchainItems: TimelineItem[] = activities.flatMap((activity) => {
    const key = `tx:${activity.chainId}:${activity.tx}:${activity.index ?? ''}`;
    if (seenActivities.has(key)) return [];
    seenActivities.add(key);
    return [{ kind: 'onchain' as const, key, timestampMs: activity.timestampMs ?? Number(activity.timestamp) * 1000, activity }];
  });
  const oldestActivity = onchainItems.length ? Math.min(...onchainItems.map((item) => item.timestampMs)) : Infinity;
  const oldestDraft = draftItems.length ? Math.min(...draftItems.map((item) => item.timestampMs)) : Infinity;
  // Preserve the chronological merge boundary when both sources participate.
  // Single-source filtered views can display their entire fetched page.
  const mergeSources = includeDrafts && type === 'all' && !draftsUnavailable;
  const completeThrough = mergeSources
    ? Math.max(hasNextActivity ? oldestActivity : -Infinity, hasNextDraft ? oldestDraft : -Infinity)
    : -Infinity;
  const visible = [...onchainItems, ...draftItems]
    // Activity sorts before drafts on ties. Items already returned at the
    // cursor timestamp can render now, even if more logs share that second.
    .filter((item) => Number.isFinite(item.timestampMs) && (
      item.timestampMs > completeThrough ||
      (item.kind === 'onchain' && item.timestampMs === completeThrough)
    ))
    .sort((a, b) => b.timestampMs - a.timestampMs || Number(b.kind === 'onchain') - Number(a.kind === 'onchain'));
  const hasMore = hasNextActivity || hasNextDraft;
  const waitingForDrafts = includeDrafts && draftQuery.isPending;
  const loadingNext = isFetchingNextActivity || (includeDrafts && draftQuery.isFetchingNextPage);
  // The scroller checks the threshold again on every update. Pause until a
  // deliberate retry so a failed page cannot trigger a fresh retry cycle.
  const nextFailed = (hasNextActivity && nextActivityFailed) ||
    (hasNextDraft && draftQuery.isFetchNextPageError);
  const loadInFlight = useRef(false);
  const loadMore = async () => {
    if (loadInFlight.current || loadingNext || (includeDrafts && draftQuery.isLoading)) return;
    loadInFlight.current = true;
    try {
      if (hasNextDraft && (!hasNextActivity || oldestDraft >= oldestActivity)) await draftQuery.fetchNextPage();
      else if (hasNextActivity) await onLoadMoreActivity();
      else if (hasNextDraft) await draftQuery.fetchNextPage();
    } finally {
      loadInFlight.current = false;
    }
  };
  // Mount alongside the activity request so both sources start in parallel.
  if (activityPending || (includeDrafts && draftQuery.isPending && !activities.length)) {
    return <InitialActivityLoader />;
  }
  return (
    <div className='w-full'>
      {draftsUnavailable && <div className='text-center text-sm text-white/60 py-3'>Draft activity is temporarily unavailable{type === 'all' ? '; showing onchain activity' : ''}. <button className='underline' onClick={() => draftQuery.refetch()}>retry</button></div>}
      {visible.length === 0 && !hasMore && !(type === 'drafts' && draftQuery.isError) && <div className='text-white/60 text-center py-8'>No matching recent activity</div>}
      <InfiniteScroll loadMore={loadMore} hasMore={hasMore && !waitingForDrafts && !loadingNext && !nextFailed} loader={<div key='loader' className='animate-pulse text-center py-4 text-white/60'>Loading more...</div>} threshold={500}>
        <div className='w-full flex flex-col items-stretch gap-0'>
          {visible.map((item) => item.kind === 'discussion' ? (
            <DiscussionItem key={item.key} comment={item.comment} time={item.timestampMs} />
          ) : item.kind === 'draft' ? <DraftActivity key={item.key} draft={item.draft} /> : <Activity key={item.key} activity={item.activity} />)}
        </div>
      </InfiniteScroll>
      {loadingNext && <div className='animate-pulse text-center py-4 text-white/60'>Loading more...</div>}
      {hasMore && !waitingForDrafts && !loadingNext && <div className='flex justify-center pt-4'><button type='button' className='rounded-full border border-white/40 px-4 py-2 text-xs hover:bg-white/10' onClick={loadMore}>{nextFailed ? 'couldn’t load more · retry' : 'load more'}</button></div>}
    </div>
  );
}
