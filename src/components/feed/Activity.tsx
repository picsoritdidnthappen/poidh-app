import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { toast } from 'react-toastify';
import { useAccount } from 'wagmi';
import { useConnectModal } from '@rainbow-me/rainbowkit';
import DisplayAddress from '@/components/global/DisplayAddress';
import ClaimImageEmbed from '@/components/feed/ClaimImageEmbed';
import CollapsibleText from '@/components/global/CollapsibleText';
import { getChainById } from '@/utils/config';
import { trpc } from '@/trpc/client';
import { formatAmount } from '@/utils/utils';
import { useSession } from '@/components/auth/SessionProvider';
import { SignInCancelledError } from '@/utils/sessionClient';
import { getErrorMessage } from '@/utils/errors';
import { formatEther } from 'viem';
import { ChainId, Claim } from '@/utils/types';
import { relativeFeedTime } from '@/utils/feed';

export type ActivityTx = {
  tx: string;
  index?: number | null;
  bounty?: { id: number; chainId: number; title: string; issuer: string; amount: string } | null;
  claim?: (Pick<Claim, 'id' | 'title' | 'url' | 'issuer'> & { mediaUrl?: string | null }) | null;
  comment?: {
    id: number; body: string; parentId: number | null; replyToAddress: string | null;
    parent?: { id: number; body: string; address: string } | null;
  } | null;
  bountyId: number;
  claimId?: number | null;
  chainId: number;
  address: string;
  action: string;
  timestamp: number | string;
  timestampMs?: number;
};

export default function Activity({ activity }: { activity: ActivityTx }) {
  const router = useRouter();
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyDraft, setReplyDraft] = useState('');
  const account = useAccount();
  const { openConnectModal } = useConnectModal();
  const { withSession } = useSession();
  const utils = trpc.useUtils();
  const bountyId = activity.bounty?.id ?? activity.bountyId;
  const chainId = activity.bounty?.chainId ?? activity.chainId;
  const chain = getChainById({ chainId: chainId as ChainId });
  const action = activity.action || '';
  const isCommentActivity = action === 'comment created' || action === 'reply created';
  const isReplyActivity = action === 'reply created';
  const isWinner = action === 'claim accepted';
  const bountyHref = chain && bountyId != null ? `/${chain.slug}/bounty/${bountyId}${isCommentActivity && activity.comment?.id ? `#comment-${activity.comment.id}` : ''}` : '#';
  const commentMutation = trpc.comments.comment.useMutation({
    onSuccess: async () => {
      setReplyDraft('');
      setReplyOpen(false);
      toast.success('Reply posted');
      await Promise.all([
        utils.accounts.activities.invalidate(),
        utils.accounts.feedActivities.invalidate(),
        utils.comments.fetch.invalidate({ bountyId, chainId: chainId as ChainId }),
      ]);
    },
  });
  const priceData = trpc.web3.fetchPrice.useQuery({ currency: chain?.currency ?? 'eth' }, {
    enabled: Boolean(chain?.currency), staleTime: 60_000, refetchOnWindowFocus: false,
  });
  const bountyPrice = activity.bounty?.amount && priceData.data && chain
    ? formatAmount({ amount: formatEther(BigInt(activity.bounty.amount)), price: priceData.data.toString(), currency: chain.currency, precision: 4 })
    : '...';
  const timestampMs = activity.timestampMs ?? Number(activity.timestamp) * 1000;
  const date = new Date(timestampMs);
  const hasDate = Number.isFinite(date.getTime());
  const time = hasDate ? <time dateTime={date.toISOString()} title={date.toLocaleString()} className='text-xs opacity-70 shrink-0'>{relativeFeedTime(timestampMs)}</time> : null;

  async function handleReplySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (commentMutation.isPending || !activity.comment?.id) return;
    const body = replyDraft.trim();
    if (!body) { toast.error('Reply cannot be empty'); return; }
    if (!account.address) { openConnectModal?.(); return; }
    const parrentId = activity.comment.id;
    try {
      await withSession(() => commentMutation.mutateAsync({ bountyId, chainId: chainId as ChainId, text: body, parrentId }));
    } catch (error) {
      if (!(error instanceof SignInCancelledError)) toast.error(`Failed to post reply: ${getErrorMessage(error)}`);
    }
  }
  function handleCommentCardClick(event: React.MouseEvent<HTMLDivElement>) {
    if (bountyHref === '#') return;
    const target = event.target as HTMLElement;
    if (target.closest('a, button, textarea, input, select, option, [data-no-card-nav]')) return;
    const selection = window.getSelection();
    if (selection && selection.toString().trim().length > 0) return;
    router.push(bountyHref);
  }

  // Preserve all existing rendered action types, including withdrawals and
  // vote nominations. The claim media embed below is independent of action.
  function renderText() {
    if (action === 'bounty created') return <div>a new bounty has been created 💰</div>;
    if (action === 'claim created') return <div>new claim on {activity.bounty?.title ? <span><strong>{activity.bounty.title}</strong> valued at {bountyPrice} </span> : <span>bounty </span>}📸</div>;
    if (isWinner) return <div>a claim has been accepted for {activity.bounty?.title ? <strong>{activity.bounty.title} 🏆</strong> : 'this bounty 🏆'}</div>;
    if (action.startsWith('+') || action.startsWith('-')) {
      const isAdd = action.startsWith('+');
      const amountRaw = action.slice(1).trim();
      const contribution = priceData.data && chain ? formatAmount({ amount: amountRaw, currency: chain.currency, price: String(priceData.data) }) : `${amountRaw} ${chain?.currency ?? ''}`;
      return <div>{isAdd ? 'added' : 'removed'} {contribution} {isAdd ? 'to' : 'from'} {activity.bounty?.title ? <strong>{activity.bounty.title}</strong> : 'this bounty'}</div>;
    }
    if (action.includes('submitted for vote')) return <div>a claim has been nominated for vote, contributors have 48 hours to confirm</div>;
    if (action === 'voted') return <div><DisplayAddress address={activity.address ?? ''} showPfpIfExists={false} showLoadingSkeleton /> has voted on a claim for {activity.bounty?.title ? <strong>{activity.bounty.title}</strong> : 'this bounty'}</div>;
    return null;
  }
  const text = renderText();
  if (!text && !isCommentActivity) return null;
  const activityLabel = isWinner ? '🏆 winner selected' : action === 'bounty created' ? '💰 new bounty' : action === 'claim created' ? '📸 new claim' : action.startsWith('+') ? '💸 funding added' : action.startsWith('-') ? '💸 funds removed' : action === 'voted' ? '🗳️ vote cast' : action.includes('submitted for vote') ? '🗳️ nominated for vote' : isReplyActivity ? '💬 new reply' : '💬 new comment';
  return (
    <div className={`w-full bg-whiteblue rounded-xl overflow-hidden border font-mono ${isWinner ? 'border-amber-400/70' : 'border-white/40'}`}>
      {isCommentActivity ? (
        <div onClick={handleCommentCardClick} className='px-4 py-3 sm:px-5 sm:py-4 cursor-pointer'>
          <div className='flex items-center justify-between gap-2 mb-2'>
            <span className='text-xs opacity-80'>{activityLabel}</span>{time}
          </div>
          <div className='text-sm sm:text-base leading-relaxed min-w-0 break-words'>
            new comment on {activity.bounty?.title ? <Link href={bountyHref} className='hover:underline underline-offset-2'><strong>{activity.bounty.title}</strong></Link> : <span>a bounty</span>}
            {activity.bounty?.amount && priceData.data && chain && <> valued at {bountyPrice}</>} 📸
            {chain && <span className='ml-2 text-xs opacity-70'>{chain.name}</span>}
          </div>
          <div className='mt-4'>
            {isReplyActivity && activity.comment?.parent && (
              <div className='relative pb-4'>
                <div className='absolute left-[17px] top-9 -bottom-4 w-px bg-white/25 pointer-events-none' />
                <div className='relative z-10'><DisplayAddress address={activity.comment.parent.address} pfpSize={36} showPfpIfExists showFallbackPfp showLoadingSkeleton /></div>
                <CollapsibleText text={activity.comment.parent.body.trimEnd()} className='feed-comment-body ml-8 sm:ml-12 mt-2 rounded-md border px-3 py-2 text-sm sm:text-base text-white/80' />
              </div>
            )}
            <div className={`relative ${isReplyActivity && activity.comment?.parent ? 'mt-4' : ''}`}>
              {isReplyActivity && activity.comment?.parent && <div className='absolute left-[17px] -top-4 h-[34px] w-px bg-white/25 pointer-events-none' />}
              <div className='relative z-10'><DisplayAddress address={activity.address ?? ''} pfpSize={36} showPfpIfExists showFallbackPfp showLoadingSkeleton /></div>
              {activity.comment?.body && <CollapsibleText text={activity.comment.body.trimEnd()} className='feed-comment-body mt-2 rounded-md border px-3 py-2 text-sm sm:text-base text-white/90' />}
              <div className='mt-2'>
                {!replyOpen ? (
                  <button type='button' onClick={() => setReplyOpen(true)} className='text-xs sm:text-sm font-mono opacity-80 hover:opacity-100 transition-colors'>reply</button>
                ) : (
                  <form onSubmit={handleReplySubmit} className='space-y-2'>
                    <textarea value={replyDraft} onChange={(event) => setReplyDraft(event.target.value)} placeholder='write a reply...' disabled={commentMutation.isPending} autoFocus className='w-full min-h-[80px] resize-y rounded-md border border-white/20 bg-black/20 px-3 py-2 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-white/40 disabled:opacity-60' />
                    <div className='flex items-center gap-3'>
                      <button type='submit' disabled={commentMutation.isPending || !replyDraft.trim()} className='bg-poidhRed disabled:opacity-60 text-white font-semibold text-xs sm:text-sm px-4 py-2 rounded-full transition'>{commentMutation.isPending ? 'posting...' : 'reply'}</button>
                      <button type='button' disabled={commentMutation.isPending} onClick={() => { setReplyOpen(false); setReplyDraft(''); }} className='text-xs sm:text-sm opacity-70 hover:opacity-100 disabled:opacity-60 transition-colors'>cancel</button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className='px-4 py-3 sm:px-5 sm:py-4'>
          <div className='flex items-center justify-between gap-3'>
            <div className='min-w-0 flex-1'><DisplayAddress address={isWinner ? activity.bounty?.issuer ?? activity.address ?? '' : activity.address ?? ''} pfpSize={36} showPfpIfExists showFallbackPfp showLoadingSkeleton /></div>{time}
          </div>
          <div className='mt-3 flex flex-wrap items-center justify-between gap-2 text-xs opacity-80'><span>{activityLabel}</span>{chain && <span>{chain.name}</span>}</div>
          <div className='mt-2 text-sm sm:text-base leading-relaxed break-words'>{text}</div>
          {isWinner && activity.bounty?.amount && priceData.data && chain && activity.claim && <div className='mt-2 text-sm font-bold'>bounty value: {bountyPrice}</div>}
        </div>
      )}
      {/* Keep all existing proof cards, regardless of the activity type. */}
      {activity.claim ? (
        <div className='border-t border-white/20'>
          <ClaimImageEmbed claim={activity.claim} bountyId={bountyId} chainId={chainId as ChainId} />
        </div>
      ) : !isCommentActivity && bountyId != null && chain ? (
        <Link href={bountyHref} className='block border-t border-white/20 px-4 py-3 sm:px-5 hover:bg-white/5'>
          <div className='flex items-center justify-between gap-3'>
            <div className='min-w-0 flex-1'>
              <div className='font-bold text-base break-words'>{activity.bounty?.title ?? '???'}</div>
              {activity.bounty?.amount && priceData.data && <div className='text-sm mt-2'>{bountyPrice}</div>}
            </div>
            <span className='text-xs opacity-70 shrink-0'>open →</span>
          </div>
        </Link>
      ) : null}
    </div>
  );
}
