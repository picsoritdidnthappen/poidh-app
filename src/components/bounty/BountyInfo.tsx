import Dialog from '@mui/material/Dialog';
import { InfoIcon, CloseIcon } from '@/components/global/Icons';
import { toast } from 'react-toastify';
import { useEffect, useId, useRef, useState } from 'react';
import { useConnectModal } from '@rainbow-me/rainbowkit';
import { toastError } from '@/utils/errors';
import { useChainInfo } from '@/hooks/useChainInfo';
import useMediaQuery from '@mui/material/useMediaQuery';
import { CreatorBadges } from '@/components/account/ProfileOverview';
import BountyDiscovery from './BountyDiscovery';
import BountyMultiplayer from '@/components/bounty/BountyMultiplayer';
import { trpc, trpcClient } from '@/trpc/client';
import { useAccount, useSignMessage, useWriteContract } from 'wagmi';
import { usePoidhWallet } from '@/hooks/usePoidhWallet';
import { useMutation } from '@tanstack/react-query';
import { formatEther } from 'viem';
import abi from '@/constant/abi/abi';
import { isV3Bounty } from '@/utils/utils';
import { cn } from '@/utils/utils';
import { formatAmount, getBanMessage } from '@/utils/utils';
import DisplayAddress from '@/components/global/DisplayAddress';
import CopyAddressButton from '@/components/global/CopyAddressButton';
import BountyHistory from './BountyHistory';
import Withdraw from './Withdraw';
import ClaimRefund from './ClaimRefund';
import JoinBounty from './JoinBounty';
import { useSetAtom } from 'jotai';
import { setLoadingAtom } from '@/store/loading';
import MarkdownContent from '@/components/global/MarkdownContent';
import SocialMediaLinks from '@/components/global/SocialMediaLinks';
import ShareBountyModal from '@/components/bounty/ShareBountyModal';
import BountyShareActions from '@/components/bounty/BountyShareActions';
import Link from 'next/link';
import HowItWorksModal from '@/components/bounty/HowItWorksModal';
import DynamicChainIcon from '@/components/global/DynamicChainIcon';
import FormBounty, { type BountyDraftFields } from './FormBounty';

function CompletedStatus() {
  return (
    <span className='inline-flex shrink-0 items-center gap-1.5 text-xs'>
      <span
        aria-hidden='true'
        className='h-2 w-2 rounded-full bg-yellow-300 dark:bg-amber-300 [html.cyber_&]:!bg-cyan-300 [html.christmas_&]:!bg-yellow-300'
      />
      bounty completed
    </span>
  );
}

type RelaunchTarget = { id: number; chain: BountyDraftFields['chain'] };

function BountyInfoHeaderSkeleton() {
  return (
    <div className='pt-6 lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(340px,3fr)] lg:gap-8 xl:gap-12'>
      <div className='flex flex-col min-w-0'>
        <div className='h-10 lg:h-12 w-[80%] max-w-[420px] rounded-lg bg-white/10' />

        <div className='mt-5 space-y-3'>
          <div className='h-4 w-full rounded bg-white/10' />
          <div className='h-4 w-[92%] rounded bg-white/10' />
          <div className='h-4 w-[75%] rounded bg-white/10' />
          <div className='h-4 w-[85%] rounded bg-white/10' />
        </div>

        <div className='flex items-center mt-5 mb-4 gap-2'>
          <div className='h-4 w-24 rounded bg-white/10' />

          <div className='h-5 w-5 rounded-full bg-white/15' />

          <div className='h-4 w-28 rounded bg-white/10' />
        </div>

        <div className='flex items-center gap-3 mt-1 mb-5'>
          <div className='h-7 w-28 rounded bg-white/10' />
          <div className='h-5 w-20 rounded bg-white/10' />
        </div>
      </div>
      <div className='hidden lg:block h-80 rounded-xl border border-white/20 bg-white/5' />
    </div>
  );
}

function BountyInfoSkeleton() {
  return (
    <div className='animate-pulse lg:col-span-2'>
      <BountyInfoHeaderSkeleton />

      <div className='max-w-3xl h-[46px] md:h-[50px] border border-white/20 rounded-lg bg-[#D1ECFF]/10 mt-5' />

      <div className='flex items-center gap-4 my-8 h-6'>
        <div className='h-4 w-28 rounded bg-white/10' />
        <div className='h-4 w-28 rounded bg-white/10' />
      </div>
    </div>
  );
}

function CreatorCard({ address }: { address: string }) {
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
        <h2 className='font-family-geist mb-2 text-sm font-semibold'>created by</h2>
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
      <Link prefetch={false} href={`/account/${address}`}
        className='flex items-center justify-between border-t border-white/20 px-4 py-3 text-sm hover:bg-white/10 focus-visible:underline'>
        view full profile <span aria-hidden='true'>→</span>
      </Link>
    </section>
  );
}

export default function BountyInfo({
  bountyId,
  isShareModalOpen,
  isHowItWorksModalOpen,
  onShareModalStateChange,
  onHowItWorksModalStateChange,
}: {
  bountyId: number;
  isShareModalOpen: boolean;
  isHowItWorksModalOpen: boolean;
  onShareModalStateChange?: (modalOpen: boolean) => void;
  onHowItWorksModalStateChange?: (modalOpen: boolean) => void;
}) {
  const desktop = useMediaQuery('(min-width: 1024px)');
  const chain = useChainInfo();
  const [infoOpen, setInfoOpen] = useState(false);
  const jumpToDetails = useRef(false);
  useEffect(() => {
    setInfoOpen(false);
    jumpToDetails.current = false;
  }, [desktop, chain.id, bountyId]);
  const account = useAccount();
  const { connectModalOpen, openConnectModal } = useConnectModal();
  const [pendingRelaunch, setPendingRelaunch] = useState<RelaunchTarget | null>(
    null
  );
  const writeContract = useWriteContract({});
  const { prepareWallet } = usePoidhWallet();
  const { signMessageAsync } = useSignMessage();
  const setLoading = useSetAtom(setLoadingAtom);
  const utils = trpc.useUtils();

  const validBountyId = !isNaN(bountyId);

  const isAdmin = trpc.admin.isAdmin.useQuery(
    {
      address: account.address,
    },
    {
      enabled: !!account.address,
      staleTime: 5 * 60_000,
      refetchOnWindowFocus: false,
    }
  );

  const banBountyMutation = trpc.admin.banBounty.useMutation({});
  const { mutateAsync: getNonce } = trpc.auth.nonce.useMutation();

  const priceQuery = trpc.web3.fetchPrice.useQuery(
    {
      currency: chain.currency,
    },
    {
      enabled: Boolean(chain.currency),
      staleTime: 60_000,
      refetchOnWindowFocus: false,
    }
  );

  const quote = priceQuery.data;
  const price = typeof quote === 'number' && Number.isFinite(quote) && quote > 0 ? quote : 0;

  const bounty = trpc.bounties.fetch.useQuery(
    {
      id: bountyId,
      chainId: chain.id,
    },
    {
      enabled: validBountyId,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    }
  );

  const participants = trpc.bounties.participations.useQuery(
    {
      bountyId,
      chainId: chain.id,
    },
    {
      enabled: validBountyId,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    }
  );

  const transactions = trpc.bounties.fetchTransactions.useQuery(
    {
      bountyId,
      chainId: chain.id,
    },
    {
      enabled: validBountyId,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    }
  );

  const relaunch = useMutation({
    mutationFn: (input: RelaunchTarget) =>
      utils.bounties.relaunchDraft.fetch(input),
    onError: (error) => toastError('Could not load the original bounty', error),
  });
  const { mutate: loadRelaunchDraft } = relaunch;
  const relaunchChain =
    bounty.data &&
    !bounty.data.inProgress &&
    !bounty.data.isCanceled &&
    !bounty.data.ban.length &&
    chain.slug !== 'degen'
      ? chain.slug
      : null;

  useEffect(() => {
    if (!pendingRelaunch) return;

    if (
      pendingRelaunch.id !== bountyId ||
      pendingRelaunch.chain !== relaunchChain
    ) {
      setPendingRelaunch(null);
    } else if (account.isConnected && !connectModalOpen) {
      setPendingRelaunch(null);
      loadRelaunchDraft(pendingRelaunch);
    } else if (!connectModalOpen && !account.isConnecting) {
      setPendingRelaunch(null);
    }
  }, [
    account.isConnected,
    account.isConnecting,
    bountyId,
    connectModalOpen,
    loadRelaunchDraft,
    pendingRelaunch,
    relaunchChain,
  ]);

  const handleRelaunch = (target: RelaunchTarget) => {
    if (account.isConnected) {
      loadRelaunchDraft(target);
    } else if (openConnectModal) {
      setPendingRelaunch(target);
      openConnectModal();
    }
  };

  const signMutation = useMutation({
    mutationFn: async () => {
      if (!bounty.data) {
        throw new Error('Bounty data not found!');
      }

      // arbitrum has a problem with message signing,
      // so all confirmations are on base
      if (!account.address) {
        throw new Error('Wallet not connected');
      }

      await prepareWallet(8453, { showLoading: false });

      const nonce = await getNonce();

      if (account.address) {
        const signature = await signMessageAsync({
          message: getBanMessage({
            type: 'bounty',
            id: Number(bounty.data.id),
            chainId: bounty.data.chainId,
            nonce,
          }),
        }).catch(() => null);

        if (!signature) {
          throw new Error('Failed to sign message');
        }

        await banBountyMutation.mutateAsync({
          id: Number(bounty.data.id),
          chainId: bounty.data.chainId,
          address: account.address,
          chainName: chain.slug,
          signature,
          nonce,
        });
      }
    },

    onSuccess: () => {
      toast.success('Bounty banned');
    },

    onError: (error) => {
      toastError('Failed to ban bounty', error);
    },

    onSettled: () => {
      bounty.refetch();
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async () => {
      if (!bounty.data) {
        throw new Error('Bounty data not found!');
      }

      if (!account.address) {
        throw new Error('Wallet not connected');
      }

      await prepareWallet(chain.id);

      if (!bounty.data) {
        throw new Error('Bounty data not found');
      }

      setLoading({
        isLoading: true,
        status: 'Waiting for approval',
      });

      await writeContract.writeContractAsync({
        abi,
        address: chain.contracts.mainContract as `0x${string}`,
        functionName: bounty.data.isMultiplayer
          ? 'cancelOpenBounty'
          : 'cancelSoloBounty',
        args: [BigInt(bounty.data.onChainId)],
        chainId: chain.id,
      });

      for (let i = 0; i < 60; i++) {
        setLoading({
          isLoading: true,
          status: `Indexing ${i}s...`,
        });

        const canceled = await trpcClient.bounties.isCanceled.query({
          id: Number(bounty.data.id),
          chainId: chain.id,
        });

        if (canceled) {
          return;
        }

        await new Promise((resolve) => setTimeout(resolve, 1_000));
      }

      throw new Error('Failed to cancel bounty');
    },

    onSuccess: () => {
      setLoading({
        isLoading: false,
      });

      toast.success('Bounty canceled');
    },

    onError: (error) => {
      setLoading({ isLoading: false });
      toastError('Failed to cancel bounty', error);
    },

    onSettled: () => {
      bounty.refetch();
    },
  });

  const isCurrentUserAParticipant = participants.data?.some(
    (participant) =>
      participant.userAddress.toLocaleLowerCase() ===
      account.address?.toLocaleLowerCase()
  );

  const canWithdraw =
    account.address?.toLocaleLowerCase() !==
      bounty.data?.issuer.toLocaleLowerCase() &&
    !bounty.data?.isVoting &&
    isCurrentUserAParticipant;

  const hasClaimedRefund = trpc.accounts.hasClaimedRefund.useQuery(
    {
      bountyId,
      chainId: chain.id,
      address: account.address as `0x${string}`,
    },
    {
      enabled:
        validBountyId && !!account.address && !!isCurrentUserAParticipant,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    }
  );

  const canClaimRefund =
    bounty.data?.isCanceled &&
    bounty.data?.isMultiplayer &&
    isCurrentUserAParticipant &&
    !hasClaimedRefund.data &&
    isV3Bounty(chain.id, bounty.data?.id) &&
    account.address?.toLowerCase() !== bounty.data?.issuer.toLowerCase();

  const sidebarRef = useRef<HTMLElement>(null);
  const showSidebar = desktop && !!bounty.data && !bounty.isError;

  useEffect(() => {
    const sidebar = sidebarRef.current;
    if (!showSidebar || !sidebar || typeof ResizeObserver === 'undefined') return;

    // Let tall sidebars travel with the page until the last card clears the footer.
    // Short sidebars stick near the top. Recalculate as async cards or details grow.
    const updateHeight = () => {
      sidebar.style.setProperty('--sidebar-height', `${sidebar.offsetHeight}px`);
    };
    updateHeight();
    const observer = new ResizeObserver(updateHeight);
    observer.observe(sidebar);
    return () => {
      observer.disconnect();
      sidebar.style.removeProperty('--sidebar-height');
    };
  }, [showSidebar]);

  if (bounty.isError) {
    return <div className='pt-6 text-white/60'>Error loading bounty.</div>;
  }

  if (!bounty.data) {
    return <BountyInfoSkeleton />;
  }

  const rawAmount = formatEther(BigInt(bounty.data.amount));

  const [whole, decimals] = rawAmount.split('.');

  const displayAmount = decimals
    ? `${whole}.${decimals.slice(0, 5)}`.replace(/\.?0+$/, '')
    : whole;

  const amountStr = formatAmount({
    // Round ETH only for display, after calculating USD from the full reward.
    amount: chain.currency === 'eth' ? rawAmount : displayAmount,
    precision: chain.currency === 'eth' ? 5 : undefined,
    currency: chain.currency,
    price: price.toString(),
  });

  const splitIdx = amountStr.indexOf(' (');

  const cryptoAmount = (
    splitIdx > -1 ? amountStr.slice(0, splitIdx) : amountStr
  ).toUpperCase();

  const usdAmount =
    splitIdx > -1 && price > 0
      ? `($${amountStr.slice(splitIdx + 2, -1).toUpperCase()})`
      : null;

  const displayDescription =
    bounty.data.id === 1267
      ? bounty.data.description.replaceAll('Kistmet.art', 'Kismet.art')
      : bounty.data.id === 1307
      ? bounty.data.description.replace(
          'Be sure to share your claim in either the /poetry or the /postcards channels!',
          'Be sure to share your claim in either the /poetry or the /postcards channels! Deadline to submit a claim is 17 August 2026.'
        )
      : bounty.data.id === 1326
      ? bounty.data.description.replace(
          'Bounty open until September 30th',
          'Submissions open until September 4th @ 11:59 PM PST.'
        )
      : bounty.data.id === 21
      ? bounty.data.description.replace(
          /Overall community enjoyment\r?\nReward/,
          'Overall community enjoyment\n\nReward'
        )
      : bounty.data.id === 1464
      ? bounty.data.description
          .replace(
            /\*\*How to enter:\*\*[\s\S]*?(?=\n\n\*\*Winner\*\*)/,
            `### How to Enter

1. Go to [giftedstock.com](https://giftedstock.com/) and buy at least one premium box.
2. Gift it to a friend: press Gift box in your profile and send it sealed.
3. Screenshot the send. The confirmation popup works, and if you close it too fast, the history tab in your profile shows the transfer.
4. Post that screenshot on X or Farcaster and tag [@alitiknazoglu](https://t.me/alitiknazoglu)
5. Submit a screenshot of your post as your poidh claim, with the post URL in the claim description.`
          )
          .replace('**Winner**', '### Winner')
          .replace('**Deadline**', '### Deadline')
      : bounty.data.id === 1190
      ? `### August Update

This bounty was updated in August to open submissions to politicians anywhere in the world. Please reference the comment section below for the bounty creator's original scope update.

We want direct, on-camera conversations with real politicians about crypto, decentralization, internet governance, and the future of our open networks.

Your mission is simple: interview a currently active politician from any country and discuss the 10 topics below on video.

The politician can serve at the national, regional, state/provincial, or local level. You must be able to prove that your interview subject is a real, currently active politician.

First legit claim wins.

You must cover all 10 topics in the interview, but feel free to tailor the wording to your country, region, and political context as you see fit.

1. Do you see crypto as speech, property, or financial plumbing — and how does that shape your approach to regulation?
2. How should crypto regulation protect small builders without entrenching large incumbents?
3. Should self-custody be an explicit legal right in your country or region?
4. Where's the line between consumer protection and killing permissionless innovation?
5. Do decentralized social protocols like Farcaster reduce platform monopoly risk — or just reshape it?
6. Should protocol-layer speech be regulated differently than corporate platforms?
7. How would you prevent regulatory capture by large crypto firms?
8. Do you support prediction markets (like Policast) as legitimate civic tools or view them as gambling?
9. Should governments be able to censor at the app layer if the protocol itself is neutral?
10. What would make you publicly post from a decentralized social network yourself?

### Rules

- Video format required
- Original interviews only
- Audio must be understandable
- Minor editing is allowed
- Short-form clips and full interviews are both acceptable
- AI-generated interviews or voice cloning are prohibited
- You may ask follow-up questions in addition to the required list
- Be prepared to provide clear proof that the interview subject is a real, currently active politician

First legit video, posted on the Farcaster /politics channel, wins 🏆`
      : /^DESIGN SEER['’]S SIX INTERFACES$/i.test(bounty.data.title.trim())
      ? bounty.data.description.replace(
          /Design all six:\s*([\s\S]*?)(?=Submit one Poidh claim covering all six\.)/i,
          (_match, interfaces: string) => {
            const formattedInterfaces = interfaces.replace(
              /(?:^|\s)(Seer homepage|Seer app|Deep|Futarchy|Opportunity Markets|Risk Pricing)\s*[-–—]\s*/g,
              '\n\n- **$1** — '
            );

            return `\n\n**Design all six:**\n\n${formattedInterfaces.trim()}\n\n`;
          }
        )
      : chain.id === 1 && bounty.data.id === 42
      ? `${bounty.data.description.trimEnd()}\n\n[https://www.glazecorp.io/docs](https://www.glazecorp.io/docs)`
      : chain.id === 8453 && bounty.data.id === 1507
      ? `### The challenge
      
      Create a remix of the “Lock ’Em Up” video with Balajiss replacing the original older man as the grandpa.
      
      Use the videos below as inspiration for the setup, pacing, and style, while giving the remix its own creative twist.
      
      ### What we're looking for
      
      - **Balajiss as Grandpa:** Make him the clear replacement for the older man in the scene.
      - **A recognizable remix:** Keep enough of the original setup and comedic rhythm that viewers can recognize the reference.
      - **A polished edit:** Aim for clean cuts, well-timed reactions, and clear audio. Any added dialogue or captions should feel like part of the scene.
      
      ### Bonus points
      
      Make the script funny. Go beyond a simple character swap with original dialogue, a strong punchline, or an unexpected twist.
      
      The humor should work with the scene rather than feel pasted on top of it.
      
      ### Deliverable
      
      One finished, shareable video remix featuring Balajiss as the grandpa.
      
      Use the reference videos as a guide for the short-form format and overall feel.
      
      ### Reference videos
      
      The original brief includes a reference video and another remix for inspiration:
      
      - **Original video:** [Watch on YouTube](https://youtube.com/shorts/ROLt24iizbM?is=PKhJ5-a66DigmBsA)
      - **Example remix (video 2):** [Watch on YouTube](https://youtube.com/shorts/j9eIEGiPqCE?is=ve0ePRgmQrMMyamq)`.replace(
          /^ {6}/gm,
          ''
        )
      : chain.id === 8453 && bounty.data.id === 1617
      ? bounty.data.description
          .replace(/\r?\nBounty #002 — Give Your Agent a Computational Research Laboratory[\s\S]*$/, '')
          .replace(
            'https://github.com/ivxxbeats/DartLab-Genome/discussions/8',
            'https://github.com/ivxxbeats/DartLab-Genome/discussions/12'
          )
      : chain.id === 8453 && bounty.data.id === 1618
      ? bounty.data.description
          .replace(
            /^(Official rules and submission thread:\r?\n)#12[ \t]*$/m,
            '$1https://github.com/ivxxbeats/DartLab-Genome/discussions/8'
          )
          .replace(
            /^(Companion research bounty:\r?\n)#8[ \t]*$/m,
            '$1https://github.com/ivxxbeats/DartLab-Genome/discussions/12'
          )
      : chain.id === 8453 && bounty.data.id === 1520
      ? bounty.data.description.replace(
          /^fully offline AI models as far as I could,/,
          'I spent October pushing small, fully offline AI models as far as I could,'
        )
      : chain.id === 8453 && bounty.data.id === 1561
      ? bounty.data.description
          .replace(
            ', focusing on Goldfinger’s legendary swing (as shown in the original clip below).',
            '.'
          )
          .replace(/^- “Goldfinger’s swing is fucking unreal” post:.*\n/m, '')
          .replace(
            '- Capture the energy and vibe of Goldfinger’s swing from the original film\n',
            ''
          )
          .replace(/^- Oddjob should be visible in the scene[^\n]*\n/m, '')
          .replace('on X (or another major platform)', 'on X')
      : chain.id === 8453 && bounty.data.id === 1574
      ? `${bounty.data.description.trimEnd()}\n\n**You must mine at least 10 GOOSE to be eligible.**`
      : chain.id === 1 && bounty.data.id === 51
      ? `${bounty.data.description.trimEnd()}\n\n**📅 Deadline to submit a claim: December 31, 2026 at 11:59 PM PST.**`
      : chain.id === 8453 && bounty.data.id === 1599
      ? bounty.data.description
          .replace(
            /\bpoidh-game\.vercel\.app\b/,
            '[poidh-game.vercel.app](https://poidh-game.vercel.app/)'
          )
          .trimEnd() +
        '\n\n![Proof or Rug](https://pbs.twimg.com/media/HZeH-ULawAAx7QE?format=jpg&name=medium)'
      : chain.id === 1 && bounty.data.id === 56
      ? bounty.data.description.replace(/:tangerine:(?=\s*$)/i, '🧃')
      : bounty.data.description;

  const rawAlbum = bounty.data.extra?.album?.trim() ?? '';
  const album = /^[a-z0-9_-]{1,128}$/i.test(rawAlbum) ? rawAlbum : '';

  const createdAt = new Date(bounty.data.createdAt * 1000);

  const createdDate = createdAt.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const rewardStatus = bounty.data.isCanceled ? null : !bounty.data.inProgress ? (
    <CompletedStatus />
  ) : (
    <span className='inline-flex items-center gap-1.5 text-xs'>
      <span
        aria-hidden='true'
        className={cn(
          'h-2 w-2 rounded-full',
          bounty.data.isVoting ? 'bg-amber-300' : 'bg-emerald-300'
        )}
      />
      {bounty.data.isVoting ? 'voting' : 'accepting claims'}
    </span>
  );

  const relaunchDraft =
    account.isConnected &&
    relaunch.variables?.id === bountyId &&
    relaunch.variables.chain === relaunchChain
      ? relaunch.data
      : undefined;

  return (
    <>
      {relaunchDraft && (
        <FormBounty
          open
          initialDraft={relaunchDraft}
          allowWalletConnection
          onClose={relaunch.reset}
        />
      )}
      <div className='pt-6 lg:contents'>
        <article className='min-w-0 lg:col-start-1 lg:row-start-1'>
          <div className='flex min-w-0 items-start gap-1 lg:block'>
            <h1 className='font-family-geist min-w-0 max-w-[30ch] lg:max-w-none text-2xl lg:text-4xl normal-case break-words'>
              {bounty.data.title}
            </h1>
            <button
              type='button'
              aria-label='Bounty information'
              aria-haspopup='dialog'
              aria-expanded={infoOpen}
              onClick={() => setInfoOpen(true)}
              className='-mt-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white/80 hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white lg:hidden'
            >
              <InfoIcon size={23} />
            </button>
          </div>
          {!desktop && (
            <Dialog
              open={infoOpen}
              onClose={() => setInfoOpen(false)}
              aria-labelledby='bounty-info-heading'
              maxWidth='xs'
              fullWidth
              TransitionProps={{
                onExited: () => {
                  if (!jumpToDetails.current) return;
                  jumpToDetails.current = false;
                  sidebarRef.current?.focus({ preventScroll: true });
                  sidebarRef.current?.scrollIntoView({ block: 'start' });
                },
              }}
              PaperProps={{
                sx: {
                  backgroundColor: '#173653',
                  color: 'white',
                  border: '1px solid rgba(255,255,255,0.3)',
                  borderRadius: '16px',
                  margin: '12px',
                  width: 'calc(100% - 24px)',
                  maxHeight: 'calc(100dvh - 48px)',
                  overflow: 'hidden',
                },
              }}
            >
              <div className='flex shrink-0 items-center justify-between border-b border-white/20 pl-4 pr-2 py-1'>
                <h2 id='bounty-info-heading' className='font-family-geist text-base font-semibold'>bounty info</h2>
                <button
                  type='button'
                  aria-label='Close bounty information'
                  className='flex h-11 w-11 items-center justify-center rounded-full hover:bg-white/10'
                  onClick={() => setInfoOpen(false)}
                >
                  <CloseIcon size={20} />
                </button>
              </div>
              <div className='min-h-0 space-y-3 overflow-y-auto overscroll-y-contain p-3 font-family-geist [overflow-wrap:anywhere]'>
                <section className='rounded-xl border border-white/30 bg-whiteblue p-4 text-sm'>
                  <div className='flex flex-wrap items-center justify-between gap-2'>
                    <h3 className='font-primary font-semibold'>bounty reward</h3>
                    {rewardStatus ?? <span className='text-xs'>canceled</span>}
                  </div>
                  <div className='my-2 flex flex-wrap items-center gap-2'>
                    <span className='text-xl font-bold'>{cryptoAmount}</span>
                    <DynamicChainIcon chain={chain.slug} size={20} />
                    {usdAmount && <span className='opacity-75'>{usdAmount}</span>}
                  </div>
                  <div className='normal-case'>created: {createdDate}</div>
                  <div>network: {chain.name}</div>
                  <div className='mt-2 flex flex-wrap gap-x-3 text-xs opacity-80'>
                    {bounty.data.isMultiplayer && participants.data && (
                      <span>{participants.data.length} {participants.data.length === 1 ? 'contributor' : 'contributors'}</span>
                    )}
                    {transactions.data && (
                      <span>{transactions.data.length} {transactions.data.length === 1 ? 'transaction' : 'transactions'}</span>
                    )}
                  </div>
                  <button
                    type='button'
                    className='mt-3 w-full rounded-lg border border-white/30 py-2.5 hover:bg-white/10'
                    onClick={() => {
                      jumpToDetails.current = true;
                      setInfoOpen(false);
                    }}
                  >
                    bounty details &amp; actions ↓
                  </button>
                </section>
                <CreatorCard key={bounty.data.issuer} address={bounty.data.issuer} />
                {album && !bounty.data.ban.length && (
                  <BountyDiscovery
                    album={album}
                    chainId={chain.id}
                    id={bountyId}
                    compact={false}
                    allowTrending={false}
                  />
                )}
              </div>
            </Dialog>
          )}
          <div className='mt-5 normal-case break-words lg:leading-relaxed lg:max-w-[88ch] lg:[&_table]:text-sm'>
            <MarkdownContent>{displayDescription}</MarkdownContent>
          </div>
        </article>
        <aside
          ref={sidebarRef}
          tabIndex={-1}
          aria-label='bounty details'
          className='font-family-geist min-w-0 scroll-mt-4 lg:col-start-2 lg:[grid-row:1/3] lg:self-start lg:w-full lg:sticky lg:top-[min(1rem,calc(100dvh-3.5rem-var(--sidebar-height)))] lg:space-y-3 lg:pr-1'
        >
          <section className='lg:flex lg:flex-col lg:rounded-xl lg:border lg:border-white/30 bg-whiteblue max-lg:!bg-transparent lg:p-4'>
            <div className='hidden lg:flex flex-wrap lg:order-first items-center justify-between gap-2 mb-2 text-sm'>
              <h2 className='font-primary font-semibold'>bounty reward</h2>
              {rewardStatus}
            </div>

            {!desktop && (
              <div className='flex flex-row mt-5 mb-4 normal-case break-all flex-wrap lg:hidden'>
                created by:&nbsp;
                <div className='flex flex-row items-center justify-end overflow-hidden'>
                  <DisplayAddress
                    address={bounty.data.issuer}
                    pfpSize={20}
                    showPfpIfExists
                    showFallbackPfp
                    showLoadingSkeleton
                  />

                  <div className='ml-2 mr-2'>
                    <CopyAddressButton address={bounty.data.issuer} />
                  </div>

                  <SocialMediaLinks address={bounty.data.issuer} />
                </div>
              </div>
            )}

            <div className='mb-4 normal-case lg:text-sm lg:mb-0'>
              created:&nbsp;
              <time
                dateTime={createdAt.toISOString()}
                title={createdAt.toISOString().replace(/\.\d{3}Z$/, 'Z')}
                className='cursor-help'
              >
                {createdDate}
              </time>
            </div>

            <div className='hidden lg:flex text-sm mt-2 gap-2 items-center'>
              network: <DynamicChainIcon chain={chain.slug} size={16} />{' '}
              {chain.name}
            </div>
            {isAdmin.data && (
              <button
                onClick={() => {
                  if (isAdmin.data) {
                    signMutation.mutate();
                  } else {
                    toast.error('You are not an admin');
                  }
                }}
                disabled={bounty.data.ban.length > 0 || false}
                className={cn(
                  'border border-poidhRed w-fit rounded-md py-2 px-5 mt-5',
                  bounty.data.ban.length > 0
                    ? 'bg-red-400 text-white'
                    : 'hover:bg-red-400 hover:text-white'
                )}
              >
                {bounty.data.ban.length > 0 ? 'banned' : 'ban'}
              </button>
            )}

            {album && (
              <p className='text-white mb-3 lg:hidden'>
                📸{' '}
                <Link
                  href={`/a/${album}`}
                  className='underline hover:opacity-80 cursor-pointer'
                >
                  {album}
                </Link>
              </p>
            )}

            <div className='flex flex-col sm:flex-row sm:items-center gap-5 mb-0 mt-1 sm:gap-3 sm:mb-5 lg:order-first lg:items-stretch lg:flex-col lg:mt-0 lg:mb-4 lg:pb-4 lg:border-b lg:border-white/20'>
              <div className='flex items-center gap-x-3 lg:flex-wrap lg:gap-y-1 lg:break-all'>
                <div className='flex items-center gap-2'>
                  <span className='text-xl lg:text-2xl font-bold'>
                    {cryptoAmount}
                  </span>

                  <DynamicChainIcon
                    chain={chain.slug}
                    size={chain.slug === 'base' ? 22 : 28}
                  />
                </div>

                {usdAmount && (
                  <span className='text-base opacity-60'>{usdAmount}</span>
                )}
              </div>

              {bounty.data.isMultiplayer &&
                bounty.data.inProgress &&
                (canWithdraw ? (
                  <Withdraw
                    id={bounty.data.id}
                    onChainId={bounty.data.onChainId}
                  />
                ) : (
                  !bounty.data.isVoting && (
                    <div className='contents lg:block lg:w-full lg:[&>.poidh-funding-gradient]:w-full lg:[&>.poidh-funding-gradient]:justify-center'>
                      <JoinBounty bountyId={bountyId} />
                    </div>
                  )
                ))}
            </div>
            <div className='flex flex-col'>
              {bounty.data.inProgress ? (
                account.address?.toLocaleLowerCase() ===
                  bounty.data.issuer.toLocaleLowerCase() &&
                !bounty.data.isVoting &&
                isV3Bounty(chain.id, bounty.data.id) && (
                  <button
                    onClick={() => cancelMutation.mutate()}
                    disabled={!bounty.data.inProgress}
                    className='border border-poidhRed rounded-md w-fit py-2 px-5 mt-5 hover:bg-red-400 hover:text-white'
                  >
                    cancel
                  </button>
                )
              ) : (
                <div className={cn('mt-5 flex w-full flex-col gap-2', !relaunchChain && !bounty.data.isCanceled && 'lg:hidden')}>
                  {bounty.data.isCanceled ? (
                    <span className='self-start rounded-md border border-poidhRed bg-poidhRed px-5 py-2 text-white'>
                      canceled
                    </span>
                  ) : (
                    <div className='lg:hidden'>
                      <CompletedStatus />
                    </div>
                  )}
                  {relaunchChain && (
                    <button
                      type='button'
                      onClick={() =>
                        handleRelaunch({ id: bountyId, chain: relaunchChain })
                      }
                      disabled={relaunch.isPending}
                      aria-busy={relaunch.isPending}
                      className='poidh-funding-gradient inline-flex w-full items-center justify-center gap-1.5 rounded-md border px-5 py-2 disabled:cursor-wait disabled:opacity-60'
                    >
                      <span aria-hidden='true'>🚀</span>
                      relaunch
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className='lg:[&>div]:mt-3 lg:[&_.divide-y>div>div]:flex-col lg:[&_.divide-y>div>div]:items-start lg:[&_.divide-y>div>div]:gap-2 lg:[&_.divide-y_a]:flex-wrap lg:[&_.divide-y]:break-words'>
              {bounty.data.isMultiplayer && (
                <BountyMultiplayer chain={chain} bountyId={bountyId} />
              )}

              {transactions.isLoading ? (
                <div className='max-w-3xl h-[46px] md:h-[50px] border border-white/20 rounded-lg bg-[#D1ECFF]/10 mt-5' />
              ) : (
                <BountyHistory
                  transactions={(transactions.data ?? []).map((transaction) => {
                    return {
                      ...transaction,
                      timestamp: Number(transaction.timestamp),
                    };
                  })}
                />
              )}
            </div>
            {canClaimRefund && (
              <div className='mt-8'>
                <ClaimRefund
                  id={bounty.data.id}
                  onChainId={bounty.data.onChainId}
                />
              </div>
            )}

            <div className='lg:[&>div]:mb-0 lg:[&>div]:mt-3 lg:[&>div>div]:gap-2 lg:[&>div>div>button]:text-xs lg:[&>div>div>button]:px-1 lg:[&>div>div>button]:gap-1 lg:[&>div>div>button]:min-h-0 lg:[&>div>div>button]:py-2 lg:[&>div>div:last-of-type]:mt-2'>
              <BountyShareActions
                bountyId={bountyId}
                netname={chain.slug}
                title={bounty.data.title}
                description={displayDescription}
                reward={`${rawAmount} ${chain.currency.toUpperCase()}`}
                status={
                  bounty.data.isCanceled
                    ? 'canceled'
                    : !bounty.data.inProgress
                    ? 'completed'
                    : bounty.data.isVoting
                    ? 'voting'
                    : 'active'
                }
                isMultiplayer={bounty.data.isMultiplayer}
                allowAI={bounty.data.ban.length === 0}
                onShare={() => onShareModalStateChange?.(true)}
                onHowItWorks={() => onHowItWorksModalStateChange?.(true)}
              />
            </div>
          </section>
          {desktop && <CreatorCard key={bounty.data.issuer} address={bounty.data.issuer} />}
          {desktop && !bounty.data.ban.length && (
            <BountyDiscovery
              allowTrending
              album={album}
              chainId={chain.id}
              id={bountyId}
              compact={displayDescription.length < 800}
            />
          )}
        </aside>
      </div>
      {isShareModalOpen && (
        <ShareBountyModal
          onClose={() => {
            onShareModalStateChange?.(false);
          }}
          bountyIssuerAddress={bounty.data.issuer}
        />
      )}

      {isHowItWorksModalOpen && (
        <HowItWorksModal
          onClose={() => onHowItWorksModalStateChange?.(false)}
        />
      )}
    </>
  );
}
