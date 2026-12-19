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
  const labelId = useId();

  return (
    <section
      aria-labelledby={labelId}
      className='min-w-0 rounded-xl border border-white/30 bg-whiteblue font-family-geist text-white [container-type:inline-size]'
    >
      {/* The avatar shares the height of the byline and name. Only the name
          shrinks when the copy button and social links need more space. */}
      <div className='relative mx-3 my-3 min-w-0 pl-12 lg:mx-4'>
        <h2 id={labelId} className='font-family-geist text-xs font-normal leading-4 text-white/80'>
          {label}
        </h2>
        <div className='flex min-w-0 items-center gap-2'>
          <Link
            prefetch={false}
            href={`/account/${address}`}
            onClick={onProfileClick}
            className='flex min-w-0 items-center rounded text-[15px] font-semibold normal-case leading-6 hover:underline focus-visible:ring-2 focus-visible:ring-white lg:text-base
              [&>span>:first-child]:absolute [&>span>:first-child]:left-0 [&>span>:first-child]:top-1/2 [&>span>:first-child]:-translate-y-1/2'
          >
            <DisplayAddress
              address={address}
              pfpSize={38}
              showPfpIfExists
              showFallbackPfp
              showLoadingSkeleton
              linkToProfile={false}
            />
          </Link>
          <div className='flex shrink-0 items-center gap-2 text-white/90 [&>div:empty]:hidden
            [&_a]:inline-flex [&_a]:min-h-6 [&_a]:items-center [&_a]:justify-center'>
            <CopyAddressButton address={address} size={18} />
            <SocialMediaLinks address={address} />
          </div>
        </div>
      </div>

      <div className='rounded-b-xl border-t border-white/15 bg-black/10'>
        <div className='flex min-w-0 items-center'>
          {/* Keep the profile's badge order. With no badges the score
              collapses to a single line across the panel. */}
          <div className='peer min-w-0 flex-1 px-1.5 py-2 empty:hidden
            [&>ul]:mt-0 [&>ul]:items-start [&>ul>li]:gap-0.5
            [&>ul>li>span]:max-w-full [&>ul>li>span]:[overflow-wrap:anywhere]
            [&>ul>li>svg]:h-9 [&>ul>li>svg]:w-8
            max-lg:[&>ul>li:nth-child(n+3)]:hidden
            [@container(max-width:347px)]:[&>ul>li:nth-child(n+3)]:hidden
            [@container(max-width:285px)]:px-0.5 [@container(max-width:285px)]:[&>ul>li]:text-[10px]'>
            <CreatorBadges stats={stats.data} counts={counts.data} />
          </div>
          <button
            type='button'
            aria-expanded={showScoreInfo}
            aria-controls={scoreInfoId}
            onClick={() => setShowScoreInfo((open) => !open)}
            className='my-2 flex min-h-11 w-[32%] min-w-[98px] shrink-0 flex-col items-center justify-center gap-1 border-l border-white/20 px-1.5 text-center hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white
              peer-empty:my-0 peer-empty:min-h-10 peer-empty:w-full peer-empty:flex-row peer-empty:gap-3 peer-empty:border-l-0 lg:w-[28%] lg:min-w-[106px]'
          >
            <span className='inline-flex items-center gap-1 whitespace-nowrap text-[10px] leading-4 text-white/90 lg:text-[11px]'>
              poidh score
              <span aria-hidden='true'><InfoIcon size={14} /></span>
            </span>
            <span className={`max-w-full break-all font-['PixeloidSans'] font-bold leading-6 text-poidhRed [text-shadow:-0.5px_-0.5px_0_white,0.5px_-0.5px_0_white,-0.5px_0.5px_0_white,0.5px_0.5px_0_white] ${String(score ?? '').length > 5 ? 'text-base' : 'text-xl'}`}>
              {score ?? (stats.isPending ? '…' : '—')}
            </span>
          </button>
        </div>
        <div
          id={scoreInfoId}
          hidden={!showScoreInfo}
          className='space-y-1 border-t border-white/15 px-3 py-2 text-left text-xs leading-5 text-white/90 lg:px-4'
        >
          <p>poidh score reflects a user’s history on the protocol.</p>
          {String(score) === '0' && (
            <p>A score of 0 means this user hasn’t paid out or earned a bounty yet.</p>
          )}
        </div>
      </div>
    </section>
  );
}
