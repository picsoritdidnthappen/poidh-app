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
      <div className='grid grid-cols-[minmax(0,1fr)_minmax(64px,30%)] gap-x-2 max-lg:has-[.identity-social_a]:grid-cols-[minmax(0,1fr)_minmax(64px,25%)] px-3 py-3 lg:block lg:px-4 lg:py-4'>
        <div className='col-start-1 row-start-1 min-w-0 self-start'>
          <h2 className='font-family-geist mb-2 text-sm font-semibold'>{label}</h2>
          <div className='flex min-w-0 items-center gap-1.5 lg:gap-2'>
            <Link
              prefetch={false}
              href={`/account/${address}`}
              onClick={onProfileClick}
              className='flex min-w-0 max-w-full items-center gap-2 normal-case hover:text-gray-200 [overflow-wrap:anywhere]'
            >
              <DisplayAddress address={address} pfpSize={30} showPfpIfExists showFallbackPfp showLoadingSkeleton linkToProfile={false} />
            </Link>
            <div className='identity-social flex shrink-0 items-center gap-1.5 lg:gap-2 max-lg:[&>div]:gap-1.5 max-lg:[&_svg]:h-4 max-lg:[&_svg]:w-4 max-lg:[&_img]:h-4 max-lg:[&_img]:w-4 max-lg:[&_img]:object-contain'>
              <CopyAddressButton address={address} />
              <SocialMediaLinks address={address} />
            </div>
          </div>
        </div>
        {/* Keep the desktop badge shelf; on mobile the top two sit
            side by side under the identity and social links. */}
        <div className='col-start-1 row-start-2 min-w-0 self-start empty:hidden max-lg:[&>ul]:mt-2 max-lg:[&>ul>li]:max-w-none max-lg:[&>ul>li]:text-[10px] max-lg:[&>ul>li]:break-words max-lg:[&>ul>li>span]:max-w-full max-lg:[&>ul>li:nth-child(n+3)]:hidden max-lg:[&>ul>li>svg]:h-10 max-lg:[&>ul>li>svg]:w-9'>
          <CreatorBadges stats={stats.data} counts={counts.data} />
        </div>
        <div className={`col-start-2 row-start-1 row-span-2 flex w-full min-w-0 flex-col items-center justify-center gap-1 rounded-lg bg-white/5 px-1 py-2 text-center lg:mt-3 lg:px-3 lg:py-2 ${showScoreInfo ? 'lg:rounded-b-none lg:pb-1' : ''}`}>
          <button
            type='button'
            className='-my-1 inline-flex min-h-7 max-w-full items-center gap-0.5 rounded-md px-0.5 text-[10px] leading-tight lg:gap-1 lg:px-2 text-gray-300 hover:text-white focus-visible:ring-2 focus-visible:ring-white lg:text-xs'
            aria-label='About poidh score'
            aria-expanded={showScoreInfo}
            aria-controls={scoreInfoId}
            onClick={() => setShowScoreInfo((open) => !open)}
          >
            <span className='min-w-0'>poidh score</span>
            <span aria-hidden='true' className='shrink-0 max-lg:[&>svg]:h-3 max-lg:[&>svg]:w-3'><InfoIcon size={16} /></span>
          </button>
          <div className="w-full min-w-0 break-all text-base lg:text-3xl font-bold text-poidhRed font-['PixeloidSans'] [text-shadow:-0.5px_-0.5px_0_white,0.5px_-0.5px_0_white,-0.5px_0.5px_0_white,0.5px_0.5px_0_white]">
            {score ?? (stats.isPending ? '…' : '—')}
          </div>
        </div>
        {/* Help text spans both columns so it never squeezes into the score tile. */}
        <div
          id={scoreInfoId}
          hidden={!showScoreInfo}
          className='col-span-2 mt-2 min-w-0 rounded-lg bg-white/5 p-2 lg:mt-0 lg:rounded-t-none lg:px-3 lg:pb-2 lg:pt-0'
        >
          <div className='space-y-2 border-t border-white/20 pt-2 text-left text-xs leading-5 text-white/90'>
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
