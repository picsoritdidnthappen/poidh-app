'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { trpc } from '@/trpc/client';
import { InfoIcon } from '@/components/global/Icons';
import DisplayAddress from '@/components/global/DisplayAddress';
import CopyAddressButton from '@/components/global/CopyAddressButton';
import SocialMediaLinks from '@/components/global/SocialMediaLinks';
import { CreatorBadges } from '@/components/account/ProfileOverview';

export default function ProfileIdentityCard({
  address,
  label = 'created by',
  onProfileClick,
}: {
  address: string;
  label?: 'created by' | 'submitted by';
  onProfileClick?: () => void;
}) {
  const input = { address: address.toLowerCase() };
  const options = { staleTime: 300_000, refetchOnWindowFocus: false, retry: 1 };
  const stats = trpc.accounts.stats.useQuery(input, options);
  const counts = trpc.accounts.activitiesCount.useQuery(input, options);
  const score = stats.data?.poidhScore;
  const [showScoreInfo, setShowScoreInfo] = useState(false);
  const scoreInfoId = useId();

  return (
    <section className='overflow-hidden rounded-xl border border-white/30 bg-whiteblue'>
      <div className='grid grid-cols-[minmax(0,1fr)_auto] grid-rows-[auto_1fr] max-lg:has-[ul]:grid-cols-[minmax(0,55fr)_minmax(0,45fr)] max-lg:has-[ul]:gap-x-3 px-3 py-3 lg:block lg:px-4 lg:py-4'>
        <div className='col-start-1 row-start-1 min-w-0 self-start'>
          <h2 className='font-family-geist mb-2 text-sm font-semibold'>{label}</h2>
          <div className='flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 lg:flex-nowrap'>
            <Link
              prefetch={false}
              href={`/account/${address}`}
              onClick={onProfileClick}
              className='flex min-w-0 max-w-full items-center gap-2 normal-case hover:text-gray-200 [overflow-wrap:anywhere]'
            >
              <DisplayAddress address={address} pfpSize={30} showPfpIfExists showFallbackPfp showLoadingSkeleton linkToProfile={false} />
            </Link>
            <div className='flex max-w-full shrink-0 flex-wrap items-center gap-2'>
              <CopyAddressButton address={address} />
              <SocialMediaLinks address={address} />
            </div>
          </div>
        </div>
        {/* Keep the existing badge ranking and artwork. On mobile the third
            badge is hidden and the first two fill the right-hand column. */}
        <div className='col-start-2 row-start-1 row-span-2 min-w-0 self-start empty:hidden max-lg:[&>ul]:mt-0 max-lg:[&>ul]:flex-col max-lg:[&>ul]:items-center max-lg:[&>ul]:gap-2.5 max-lg:[&>ul>li]:w-full max-lg:[&>ul>li]:max-w-none max-lg:[&>ul>li]:flex-none max-lg:[&>ul>li]:gap-0.5 max-lg:[&>ul>li]:text-[11px] max-lg:[&>ul>li]:break-words max-lg:[&>ul>li>span]:max-w-full max-lg:[&>ul>li:nth-child(n+3)]:hidden max-lg:[&>ul>li>svg]:h-11 max-lg:[&>ul>li>svg]:w-10'>
          <CreatorBadges stats={stats.data} counts={counts.data} />
        </div>
        <div className='col-start-1 row-start-2 mt-2 flex w-full min-w-0 self-start flex-col items-center gap-0.5 rounded-lg bg-white/5 px-2 py-1.5 text-center lg:mt-3 lg:gap-1 lg:px-3 lg:py-2'>
          <button
            type='button'
            className='-my-1 inline-flex min-h-7 items-center gap-1 rounded-md px-2 text-[10px] text-gray-300 hover:text-white focus-visible:ring-2 focus-visible:ring-white lg:text-xs'
            aria-label='About poidh score'
            aria-expanded={showScoreInfo}
            aria-controls={scoreInfoId}
            onClick={() => setShowScoreInfo((open) => !open)}
          >
            poidh score
            <span aria-hidden='true' className='max-lg:[&>svg]:h-3 max-lg:[&>svg]:w-3'><InfoIcon size={16} /></span>
          </button>
          <div className="w-full min-w-0 break-all text-base lg:text-3xl font-bold text-poidhRed font-['PixeloidSans'] [text-shadow:-0.5px_-0.5px_0_white,0.5px_-0.5px_0_white,-0.5px_0.5px_0_white,0.5px_0.5px_0_white]">
            {score ?? (stats.isPending ? '…' : '—')}
          </div>
          <div
            id={scoreInfoId}
            hidden={!showScoreInfo}
            className='mt-1 w-full space-y-2 border-t border-white/20 pt-2 text-left text-xs leading-5 text-white/90'
          >
            <p>poidh score reflects a user’s history on the protocol.</p>
            {String(score) === '0' && (
              <p>
                A score of 0 means this user hasn’t paid out or earned
                a bounty yet.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
