import { ArrowIcon } from '@/components/global/Icons';
import Link from 'next/link';
import DisplayAddress from '@/components/global/DisplayAddress';
import { relativeFeedTime } from '@/utils/feed';

export type PublicBountyDraft = {
  cid: string;
  url: string;
  creator: string;
  title: string;
  amount: string;
  chain: 'mainnet' | 'base' | 'arbitrum';
  currency: 'ETH';
  createdAt: string;
  status: 'draft';
};
export default function DraftActivity({ draft }: { draft: PublicBountyDraft }) {
  const createdAt = new Date(draft.createdAt);
  return (
    <div className='w-full min-w-0 bg-whiteblue border-b border-white/30 overflow-hidden font-mono'>
      <div className='px-4 py-3 sm:px-5'>
        <div className='flex items-center justify-between gap-3'>
          <div className='min-w-0 flex-1'><DisplayAddress address={draft.creator} pfpSize={36} showPfpIfExists showFallbackPfp showLoadingSkeleton /></div>
          <time className='text-xs opacity-70 shrink-0' dateTime={draft.createdAt} title={createdAt.toLocaleString()}>{relativeFeedTime(createdAt.getTime())}</time>
        </div>
        <p className='mt-3 text-sm sm:text-base leading-relaxed'>saved a new bounty draft 📝</p>
      </div>
      <Link href={draft.url} className='block mx-4 sm:mx-5 mb-4 border-l-2 border-white/35 pl-3 pr-2 py-1 hover:border-white/80 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 transition-colors'>
        <div className='flex items-center justify-between gap-3'>
          <div className='min-w-0 flex-1'>
            <div className='font-bold text-base break-words'>{draft.title}</div>
            <div className='mt-1 text-sm opacity-80'>proposed: {draft.amount} {draft.currency}</div>
            <div className='mt-2 text-xs opacity-75'>not funded</div>
          </div>
          <span aria-hidden='true' className='flex shrink-0 self-end translate-y-[6px] opacity-70 [&>svg]:stroke-current'><ArrowIcon /></span>
        </div>
      </Link>
    </div>
  );
}
