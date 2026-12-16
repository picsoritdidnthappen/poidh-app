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
const chainLabels: Record<PublicBountyDraft['chain'], string> = { mainnet: 'Ethereum', base: 'Base', arbitrum: 'Arbitrum' };
export default function DraftActivity({ draft }: { draft: PublicBountyDraft }) {
  const createdAt = new Date(draft.createdAt);
  return (
    <div className='w-full bg-whiteblue border border-white/40 rounded-xl overflow-hidden font-mono'>
      <div className='px-4 py-3 sm:px-5'>
        <div className='flex items-center justify-between gap-3'>
          <div className='min-w-0 flex-1'><DisplayAddress address={draft.creator} pfpSize={36} showPfpIfExists showFallbackPfp showLoadingSkeleton /></div>
          <time className='text-xs opacity-70 shrink-0' dateTime={draft.createdAt} title={createdAt.toLocaleString()}>{relativeFeedTime(createdAt.getTime())}</time>
        </div>
        <p className='mt-3 text-xs opacity-80'>📝 saved a new bounty draft</p>
      </div>
      <Link href={draft.url} className='block border-t border-white/20 px-4 py-3 sm:px-5 hover:bg-white/5'>
        <div className='font-bold text-base break-words'>{draft.title}</div>
        <div className='mt-2 text-sm'>proposed: {draft.amount} {draft.currency}</div>
        <div className='mt-2 flex items-center justify-between gap-2 text-xs opacity-75'>
          <span>{chainLabels[draft.chain]} · draft · not funded</span><span className='shrink-0'>open →</span>
        </div>
      </Link>
    </div>
  );
}
