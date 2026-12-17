'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { formatEther } from 'viem';
import { trpc } from '@/trpc/client';
import { getChainById } from '@/utils/config';
import type { ChainId } from '@/utils/types';

type Props = { album: string; chainId: number; id: number; compact: boolean };
type Overview = {
  stats: { bounties: number; claims: number; totalRewardsPaid: number | null };
};
type Trending = {
  trendingBounties: {
    id: number;
    chainId: number;
    title: string;
    transactions: number;
  }[];
};
const options = { staleTime: 600_000, refetchOnWindowFocus: false, retry: 1 };
const panel = 'rounded-xl border border-white/30 bg-whiteblue overflow-hidden';
const eth = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 4 });
const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

async function read<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error('Discovery unavailable');
  return response.json();
}

function DesktopDiscovery({ album, chainId, id, compact }: Props) {
  const slug = album.toLowerCase();
  const overview = useQuery({
    queryKey: ['album-info', slug],
    queryFn: ({ signal }) =>
      read<Overview>(
        `/api/album-info?${new URLSearchParams({ album: slug })}`,
        signal
      ),
    ...options,
    enabled: !!slug,
  });
  const related = trpc.bounties.fetchByAlbum.useQuery(
    { album: slug, status: 'open', limit: 4 },
    { ...options, enabled: !!slug }
  );
  const trending = useQuery({
    queryKey: ['poidh-feed-trending'],
    queryFn: ({ signal }) => read<Trending>('/api/feed/trending', signal),
    ...options,
    enabled: !slug,
  });
  const stats = overview.data?.stats;
  const rows = (
    slug ? related.data?.items ?? [] : trending.data?.trendingBounties ?? []
  )
    .filter(
      (b) =>
        (b.id !== id || b.chainId !== chainId) &&
        [1, 42161, 8453].includes(b.chainId)
    )
    .slice(0, 3);
  const albumPath = '/a/' + encodeURIComponent(album);
  const list = rows.map((b) => {
    const chain = getChainById({ chainId: b.chainId as ChainId });
    return (
      <Link
        key={`${b.chainId}-${b.id}`}
        prefetch={false}
        href={`/${chain.slug}/bounty/${b.id}`}
        className='block border-t border-white/15 px-4 py-2.5 hover:bg-white/10'
      >
        <span className='line-clamp-2 text-sm font-semibold normal-case break-words'>
          {b.title}
        </span>
        <span className='mt-1 block text-xs opacity-75'>
          {'transactions' in b
            ? `${b.transactions} txs`
            : `${eth.format(
                Number(formatEther(BigInt(b.amount)))
              )} eth · accepting claims`}
        </span>
      </Link>
    );
  });
  const title = slug ? 'more in this album' : '🔥 trending bounties';
  return (
    <>
      {album && (
        <Link
          href={albumPath}
          prefetch={false}
          className={panel + ' block p-4 hover:bg-white/10'}
        >
          <div className='flex items-center justify-between gap-2 font-semibold'>
            <span className='normal-case break-all'>📸 /a/{album}</span>
            <span aria-hidden>→</span>
          </div>
          {stats && (
            <div className='mt-2 text-xs leading-5 opacity-80'>
              {stats.bounties} bounties · {stats.claims} claims
              {stats.totalRewardsPaid != null && (
                <div>{usd.format(stats.totalRewardsPaid)} paid out</div>
              )}
            </div>
          )}
        </Link>
      )}
      {list.length > 0 &&
        (compact ? (
          <details className={panel}>
            <summary className='cursor-pointer p-4 font-semibold'>
              {title}
            </summary>
            {list}
          </details>
        ) : (
          <section className={panel}>
            <h2 className='px-4 py-3 font-semibold'>{title}</h2>
            {list}
          </section>
        ))}
    </>
  );
}

export default function BountyDiscovery(props: Props) {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const update = () => setDesktop(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return desktop ? <DesktopDiscovery {...props} /> : null;
}
