'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { trpc } from '@/trpc/client';
import BountyList from '@/components/bounty/BountyList';
import { BountyDisplayType, ChainId } from '@/utils/types';
import PastBountyCard, {
  PAST_BOUNTY_GRID_CLASS,
} from '@/components/bounty/PastBountyCard';
import Navbar from '@/components/global/Navbar';
import InfiniteScroll from 'react-infinite-scroller';
import { Info } from 'lucide-react';
import AlbumSidebar from '@/components/album/AlbumSidebar';

export default function Album({ params }: { params: { album: string } }) {
  const album = params.album ?? 'album';
  const [display, setDisplay] = useState<BountyDisplayType>('open');
  const [sliderStyle, setSliderStyle] = useState({ left: 0, width: 0 });
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [infoOpen, setInfoOpen] = useState(false);

  const bounties = trpc.bounties.fetchByAlbum.useInfiniteQuery(
    {
      album: album.toLowerCase(),
      status: display,
    },
    {
      getNextPageParam: (lastPage) => lastPage.nextCursor,
    }
  );

  const albumCounts = trpc.bounties.fetchAlbumCounts.useQuery({
    album: album.toLowerCase(),
  });

  const counts = {
    open: albumCounts.data?.open ?? 0,
    progress: albumCounts.data?.progress ?? 0,
    past: albumCounts.data?.past ?? 0,
  };

  const allItems = bounties.data?.pages.flatMap((page) => page.items) ?? [];

  const updateSliderPosition = useCallback(() => {
    const activeIndex = ['open', 'progress', 'past'].indexOf(display);
    const activeTab = tabRefs.current[activeIndex];

    if (activeTab) {
      const container = activeTab.parentElement;
      if (container) {
        const containerRect = container.getBoundingClientRect();
        const tabRect = activeTab.getBoundingClientRect();
        const left = tabRect.left - containerRect.left;
        const width = tabRect.width;
        setSliderStyle({ left, width });
      }
    }
  }, [display]);

  useEffect(() => {
    updateSliderPosition();

    document.fonts.ready.then(() => {
      updateSliderPosition();
    });

    window.addEventListener('resize', updateSliderPosition);
    return () => window.removeEventListener('resize', updateSliderPosition);
  }, [display, updateSliderPosition]);

  return (
    <div className='pb-14'>
      <div>
        <div className='container mx-auto px-4 text-center my-6 mt-8'>
          <h1 className='max-w-full font-mono text-[clamp(1.25rem,6vw,2.25rem)] sm:text-4xl leading-tight tracking-tight [overflow-wrap:anywhere]'>
            {album}
          </h1>
          <button type='button' aria-haspopup='dialog' onClick={() => setInfoOpen(true)}
            className='mx-auto mt-3 flex items-center gap-1 text-sm underline hover:no-underline xl:hidden'>
            view info <Info size={16} className='text-poidhRed' />
          </button>
        </div>
        <div className='z-1 flex flex-wrap container mx-auto border-b border-white hover:border-white py-6 md:pb-12 sm:pb-8 pt-4  w-full items-center justify-center px-8'>
          <div
            id='btn-container'
            className='relative flex flex-nowrap border border-white rounded-full h-[58px] md:h-[42px] gap-2 md:gap-4 md:text-base sm:text-sm text-xs bg-transparent overflow-hidden'
          >
            <div
              className='absolute top-0 h-full bg-poidhRed rounded-full transition-all duration-300 ease-in-out'
              style={{
                left: `${sliderStyle.left}px`,
                width: `${sliderStyle.width}px`,
              }}
            />
            <button
              aria-pressed={display === 'open'}
              ref={(el) => {
                tabRefs.current[0] = el;
              }}
              onClick={() => setDisplay('open')}
              className='relative z-10 flex-grow sm:flex-grow-0 md:px-5 px-3 h-full flex items-center justify-center text-center'
            >
              <span>
                new bounties{' '}
                <span className='block md:inline'>
                  {albumCounts.isLoading ? (
                    <span className='inline-block animate-pulse'>(···)</span>
                  ) : (
                    `(${counts.open})`
                  )}
                </span>
              </span>
            </button>
            <button
              aria-pressed={display === 'progress'}
              ref={(el) => {
                tabRefs.current[1] = el;
              }}
              onClick={() => setDisplay('progress')}
              className='relative z-10 flex-grow sm:flex-grow-0 md:px-5 px-3 h-full flex items-center justify-center text-center'
            >
              <span>
                voting in progress{' '}
                <span className='block md:inline'>
                  {albumCounts.isLoading ? (
                    <span className='inline-block animate-pulse'>(···)</span>
                  ) : (
                    `(${counts.progress})`
                  )}
                </span>
              </span>
            </button>
            <button
              aria-pressed={display === 'past'}
              ref={(el) => {
                tabRefs.current[2] = el;
              }}
              onClick={() => setDisplay('past')}
              className='relative z-10 flex-grow sm:flex-grow-0 md:px-5 px-3 h-full flex items-center justify-center text-center'
            >
              <span>
                past bounties{' '}
                <span className='block md:inline'>
                  {albumCounts.isLoading ? (
                    <span className='inline-block animate-pulse'>(···)</span>
                  ) : (
                    `(${counts.past})`
                  )}
                </span>
              </span>
            </button>
          </div>
        </div>

        <div className='pb-20 z-1 mt-7 xl:container xl:mx-auto xl:grid xl:grid-cols-[minmax(0,1fr)_320px] xl:items-start xl:gap-8 xl:px-4'>
          <div className='min-w-0 xl:[&_.bountyItem]:col-span-6 2xl:[&_.bountyItem]:col-span-4 xl:[&_.list]:gap-8'>
          {bounties.isLoading ? (
            <div className='container mx-auto p-4 flex items-center justify-center mt-24'>
              <div className='flex items-center gap-3 text-white/60'>
                <div className='h-5 w-5 border-2 border-white/30 border-t-white rounded-full animate-spin' />
                <span>Loading bounties...</span>
              </div>
            </div>
          ) : allItems.length > 0 ? (
            display !== 'past' ? (
              <InfiniteScroll
                loadMore={() => bounties.fetchNextPage()}
                hasMore={bounties.hasNextPage ?? false}
                loader={
                  <div
                    key='loader'
                    className='animate-pulse text-center py-4 text-white/60'
                  >
                    Loading more...
                  </div>
                }
                threshold={500}
              >
                <BountyList
                  bounties={allItems.map((bounty) => ({
                    ...bounty,
                    chainId: bounty.chainId as ChainId,
                  }))}
                  showChainIcon={true}
                />
              </InfiniteScroll>
            ) : (
              <InfiniteScroll
                loadMore={() => bounties.fetchNextPage()}
                hasMore={bounties.hasNextPage ?? false}
                loader={
                  <div
                    key='loader'
                    className='animate-pulse text-center py-4 text-white/60'
                  >
                    Loading more...
                  </div>
                }
                threshold={500}
              >
                <div className={`${PAST_BOUNTY_GRID_CLASS} xl:gap-8 xl:[&>*]:col-span-6 2xl:[&>*]:col-span-4`}>
                  {allItems.map(({ acceptedClaim, ...bounty }) =>
                    acceptedClaim &&
                    !bounty.inProgress &&
                    !bounty.isCanceled ? (
                      <PastBountyCard
                        key={`bounty-list-album-past-${bounty.id}`}
                        bounty={{
                          ...bounty,
                          chainId: bounty.chainId as ChainId,
                        }}
                        claim={{
                          ...acceptedClaim,
                          chainId: acceptedClaim.chainId as ChainId,
                        }}
                      />
                    ) : null
                  )}
                </div>
              </InfiniteScroll>
            )
          ) : (
            <div className='container mx-auto p-4 flex items-center justify-center mt-24'>
              <div className='text-white/60 text-center'>
                No{' '}
                {display === 'open'
                  ? 'active'
                  : display === 'past'
                  ? 'past'
                  : ''}{' '}
                bounties {display === 'progress' ? 'in voting' : ''} found in
                this album
              </div>
            </div>
          )}
          </div>
          <AlbumSidebar key={album.toLowerCase()} album={album} infoOpen={infoOpen} onInfoClose={() => setInfoOpen(false)} />
        </div>
      </div>
      <Navbar type='bounty' />
    </div>
  );
}
