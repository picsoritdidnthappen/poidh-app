'use client';

import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import Image from 'next/image';
import { formatEther } from 'viem';
import PatternAvatar from '@/components/global/PatternAvatar';
import { getChainById } from '@/utils/config';
import type { ChainId } from '@/utils/types';
import { relativeFeedTime } from '@/utils/feed';

type RankedBounty = { id: number; chainId: number; title: string; transactions: number };
type RankedUser = { address: string; label: string; pfpUrl: string | null; transactions: number };
type LatestBounty = { id: number; chainId: number; title: string; amount: string; usd: number | null; createdAt: number };
type Snapshot = { trendingBounties: RankedBounty[]; trendingUsers: RankedUser[]; latestBounties: LatestBounty[] };

const CACHE_MS = 10 * 60 * 1000;
const desktopQuery = '(min-width: 1024px)'; // Tailwind lg
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const eth = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 4 });

function txLabel(count: number) { return `${count.toLocaleString('en-US')} ${count === 1 ? 'tx' : 'txs'}`; }
function bountyHref(bounty: { id: number; chainId: number }) {
  const chain = getChainById({ chainId: bounty.chainId as ChainId });
  return `/${chain.slug}/bounty/${bounty.id}`;
}
function reward(bounty: LatestBounty) {
  if (typeof bounty.usd === 'number' && Number.isFinite(bounty.usd) && bounty.usd > 0) return currency.format(bounty.usd);
  try { return `${eth.format(Number(formatEther(BigInt(bounty.amount))))} eth`; }
  catch { return 'reward unavailable'; }
}

function Avatar({ user }: { user: RankedUser }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return (
    <span className='flex h-8 w-8 shrink-0 overflow-hidden rounded-full'>
      {user.pfpUrl && user.pfpUrl !== failedUrl ? (
        <Image src={user.pfpUrl} alt='' width={32} height={32} unoptimized referrerPolicy='no-referrer'
          className='h-full w-full object-cover' onError={() => setFailedUrl(user.pfpUrl)} />
      ) : <PatternAvatar seed={user.address} size={32} />}
    </span>
  );
}
function Panel({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className='rounded-xl border border-white/30 bg-whiteblue overflow-hidden'>
      <div className='px-4 pt-4 pb-2'>
        <h2 className='font-bold text-base'>{title}</h2>
        {subtitle && <p className='mt-1 text-xs opacity-70'>{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}
function Empty({ children }: { children: ReactNode }) {
  return <p className='px-4 pb-4 text-xs opacity-70'>{children}</p>;
}
async function fetchTrending(signal: AbortSignal): Promise<Snapshot> {
  const response = await fetch('/api/feed/trending', { signal });
  if (!response.ok) throw new Error('Unable to load trending activity');
  return response.json() as Promise<Snapshot>;
}

export default function FeedTrendingSidebar() {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const media = window.matchMedia(desktopQuery);
    const update = () => setDesktop(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const query = useQuery({
    queryKey: ['poidh-feed-trending'], queryFn: ({ signal }) => fetchTrending(signal),
    enabled: desktop, staleTime: CACHE_MS, refetchOnWindowFocus: false, retry: 1,
  });
  // Hidden CSS alone would still fetch on phones; wait for matchMedia instead.
  if (!desktop) return null;
  const data = query.data;
  return (
    <aside aria-label='discover poidh activity' className='hidden lg:block sticky top-4 self-start max-h-[calc(100vh-3.5rem)] overflow-y-auto overscroll-y-contain [overflow-anchor:none] py-4 font-mono min-w-0'
      style={{ maxHeight: 'calc(100dvh - 3.5rem)' }}>
      <div className='space-y-3'>
        {!data ? (
          <Panel title='discover poidh'>
            {query.isError ? <div className='px-4 pb-4 text-xs'>Trending activity is unavailable. <button type='button' onClick={() => query.refetch()} className='underline'>retry</button></div>
              : <div className='px-4 pb-4 text-xs opacity-70 animate-pulse'>loading activity...</div>}
          </Panel>
        ) : <>
          <Panel title='🔥 trending bounties' subtitle='last 7 days · by transactions'>
            {data.trendingBounties.length ? <ol className='divide-y divide-white/15'>
              {data.trendingBounties.map((bounty, index) => (
                <li key={`${bounty.chainId}:${bounty.id}`}>
                  <Link href={bountyHref(bounty)} prefetch={false} className='flex gap-3 items-start px-4 py-2.5 hover:bg-white/10'>
                    <span className='text-xs opacity-60 shrink-0 pt-0.5'>{index + 1}.</span>
                    <div className='min-w-0 flex-1'><p className='text-sm font-semibold leading-snug line-clamp-2 break-words'>{bounty.title}</p><p className='mt-1 text-xs opacity-70'>{txLabel(bounty.transactions)}</p></div>
                  </Link>
                </li>
              ))}
            </ol> : <Empty>No recent bounty activity</Empty>}
          </Panel>
          <Panel title='⚡ trending users' subtitle='last 7 days · by transactions'>
            {data.trendingUsers.length ? <ol className='divide-y divide-white/15'>
              {data.trendingUsers.map((user) => (
                <li key={user.address}>
                  <Link href={`/account/${user.address}`} prefetch={false} title={`${user.label} (${user.address})`} className='flex items-center gap-2 px-4 py-2.5 hover:bg-white/10'>
                    <Avatar user={user} />
                    <span className='min-w-0 flex-1 truncate text-sm'>{user.label}</span>
                    <span className='text-xs opacity-70 shrink-0'>{txLabel(user.transactions)}</span>
                  </Link>
                </li>
              ))}
            </ol> : <Empty>No recent user activity</Empty>}
          </Panel>
          <Panel title='🆕 latest bounties' subtitle='accepting claims'>
            {data.latestBounties.length ? <ol className='divide-y divide-white/15'>
              {data.latestBounties.map((bounty) => (
                <li key={`${bounty.chainId}:${bounty.id}`}>
                  <Link href={bountyHref(bounty)} prefetch={false} className='block px-4 py-2.5 hover:bg-white/10'>
                    <p className='text-sm font-semibold leading-snug line-clamp-2 break-words'>{bounty.title}</p>
                    <p className='mt-1 text-xs opacity-70'>{reward(bounty)} · {relativeFeedTime(bounty.createdAt * 1000)}</p>
                  </Link>
                </li>
              ))}
            </ol> : <Empty>No open bounties</Empty>}
            <Link href='/explore' prefetch={false} className='block border-t border-white/20 px-4 py-3 text-xs hover:underline'>explore all bounties →</Link>
          </Panel>
        </>}
      </div>
    </aside>
  );
}
