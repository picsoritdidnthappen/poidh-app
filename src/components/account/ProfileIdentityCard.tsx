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
      <div className='px-4 py-4'>
        <h2 className='font-family-geist mb-2 text-sm font-semibold'>{label}</h2>
        <div className='flex min-w-0 items-center gap-2'>
          <div className='flex min-w-0 items-center gap-2 normal-case [overflow-wrap:anywhere]'>
            <DisplayAddress address={address} pfpSize={30} showPfpIfExists showFallbackPfp showLoadingSkeleton />
          </div>
          <div className='flex shrink-0 items-center gap-2'>
            <CopyAddressButton address={address} />
            <SocialMediaLinks address={address} />
          </div>
        </div>
        <CreatorBadges stats={stats.data} counts={counts.data} />
        <div className='mt-3 flex w-full min-w-0 flex-col items-center gap-1 rounded-lg bg-white/5 px-3 py-2 text-center'>
          <button
            type='button'
            className='-my-1 inline-flex min-h-7 items-center gap-1 rounded-md px-2 text-xs text-gray-300 hover:text-white focus-visible:ring-2 focus-visible:ring-white'
            aria-label='About poidh score'
            aria-expanded={showScoreInfo}
            aria-controls={scoreInfoId}
            onClick={() => setShowScoreInfo((open) => !open)}
          >
            poidh score
            <span aria-hidden='true'><InfoIcon size={16} /></span>
          </button>
          <div className="w-full min-w-0 break-all text-3xl font-bold text-poidhRed font-['PixeloidSans'] [text-shadow:-0.5px_-0.5px_0_white,0.5px_-0.5px_0_white,-0.5px_0.5px_0_white,0.5px_0.5px_0_white]">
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
      <Link prefetch={false} href={`/account/${address}`} onClick={onProfileClick}
        className='flex items-center justify-between border-t border-white/20 px-4 py-3 text-sm hover:bg-white/10 focus-visible:underline'>
        view full profile <span aria-hidden='true'>→</span>
      </Link>
    </section>
  );
}
