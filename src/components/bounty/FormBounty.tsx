import {
  Box,
  Dialog,
  DialogContent,
  Switch,
  Button,
  Menu,
  MenuItem,
} from '@mui/material';
import { useEffect, useState, useRef, forwardRef, useImperativeHandle } from 'react';
import { toast } from 'react-toastify';
import { toastError } from '@/utils/errors';
import { useChainInfo } from '@/hooks/useChainInfo';
import { usePoidhWallet } from '@/hooks/usePoidhWallet';
import { useAccount, useBalance, useWriteContract } from 'wagmi';
import { useConnectModal } from '@rainbow-me/rainbowkit';
import { useMutation } from '@tanstack/react-query';
import { useRouter, usePathname } from 'next/navigation';
import { decodeEventLog, formatEther, parseEther } from 'viem';
import abi from '@/constant/abi/abi';
import { cn } from '@/utils/utils';
import GameButton from '@/components/global/GameButton';
import { ExpandMoreIcon, InfoIcon, CloseIcon } from '@/components/global/Icons';
import { useSetAtom } from 'jotai';
import { pollingChainIdAtom, setLoadingAtom } from '@/store/loading';
import { trpc, trpcClient } from '@/trpc/client';
import { Chain, Netname } from '@/utils/types';
import { chains } from '@/utils/config';
import DynamicChainIcon from '@/components/global/DynamicChainIcon';
import { useScreenSize } from '@/hooks/useScreenSize';
import { ETH_MIN_AMOUNT } from '@/utils/constants';
import MarkdownContent from '@/components/global/MarkdownContent';
import { useSession } from '@/components/auth/SessionProvider';
import { SignInCancelledError } from '@/utils/sessionClient';
import BountyFunding from './BountyFunding';
import { getSenderKind } from '@/mcp/transactions';

const SMART_WALLET_ERROR =
  'smart wallets cannot be used to create bounties - please use a standard EOA wallet';
const ALBUM_PATTERN = /^[a-z]+(?:-[a-z]+)*$/;
const ALBUM_TYPING_PATTERN = /^[a-z]+(?:-[a-z]+)*-?$/;
const BOUNTY_GUIDE_TEMPLATE = `## Why

Explain why you're creating this bounty and what outcome you're looking for.

## Requirements

- Requirement 1
- Requirement 2
- Requirement 3

## Proof

Explain what evidence a claimant must submit.

## Selecting a winner

poidh is designed so one winner takes the bounty prize.

Explain how the winner will be selected. For example:

- First legitimate claim
- Best submission based on specific criteria
- Random winner among valid submissions
- Highest score, fastest time, most votes, etc.

## Deadline

Submissions close on [date/time].

## Additional notes

Add anything else claimants should know.`;

export type BountyDraftFields = {
  title: string;
  description: string;
  amount: string;
  chain: 'mainnet' | 'base' | 'arbitrum';
  isOpenBounty: boolean;
  album: string;
};

export type FormBountyHandle = {
  createBounty: () => void;
};

type FormBountyProps = {
  open: boolean;
  onClose: () => void;
  initialDraft?: BountyDraftFields;
  draftOnly?: boolean;
  allowWalletConnection?: boolean;
};

const FormBounty = forwardRef<FormBountyHandle, FormBountyProps>(
  function FormBounty({
    open,
    onClose,
    initialDraft,
    draftOnly = false,
    allowWalletConnection = false,
  }, ref) {
  const pathname = usePathname();
  const prefilledAlbum = pathname?.match(/^\/a\/([^/]+)/)?.[1] ?? '';

  const [name, setName] = useState(initialDraft?.title ?? '');
  const [description, setDescription] = useState(initialDraft?.description ?? '');
  const [amount, setAmount] = useState(initialDraft?.amount ?? '');
  const [album, setAlbum] = useState(initialDraft?.album ?? prefilledAlbum);
  const [isOpenBounty, setIsOpenBounty] = useState(initialDraft?.isOpenBounty ?? true);
  const [descriptionPreview, setDescriptionPreview] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [draftDialogOpen, setDraftDialogOpen] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [savedDraftUrl, setSavedDraftUrl] = useState('');
  const { withSession, requestSignIn } = useSession();
  const [descriptionHeight, setDescriptionHeight] = useState<number | null>(
    null
  );
  const [showAlbumDropdown, setShowAlbumDropdown] = useState(false);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const menuOpen = Boolean(anchorEl);
  const chain = useChainInfo();
  const [currentChain, setCurrentChain] = useState<Chain>(
    initialDraft ? chains[initialDraft.chain] : chain.slug === 'degen' ? chains.base : chain
  );
  const { data: quote } = trpc.web3.fetchPrice.useQuery(
    { currency: currentChain.currency },
    { enabled: open, staleTime: 60_000, refetchOnWindowFocus: false }
  );
  // Derive the estimate from the current input and cached quote, so a quote
  // update never leaves a stale USD estimate in the form.
  const hasPrice = typeof quote === 'number' && Number.isFinite(quote) && quote > 0;
  const price = typeof quote === 'number' && hasPrice ? quote : 0;
  const enteredAmount = Number(amount);
  const usdPerToken = Number.isFinite(enteredAmount) && enteredAmount > 0 &&
    hasPrice && Number.isFinite(enteredAmount * price)
    ? enteredAmount * price
    : null;
  const inputRef = useRef<HTMLInputElement | null>(null);
  const usdRef = useRef<HTMLSpanElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const resizeStartRef = useRef<{
    startY: number;
    startHeight: number;
  } | null>(null);
  const isMobile = useScreenSize();

  const { data: albums } = trpc.albums.fetch.useQuery(
    { contains: album },
    {
      enabled: !!album,
      staleTime: 30_000,
    }
  );

  useEffect(() => {
    if (prefilledAlbum && !initialDraft) {
      setAlbum(prefilledAlbum);
    }
  }, [prefilledAlbum, initialDraft]);

  // A saved CID represents one immutable snapshot of these fields.
  useEffect(() => {
    setSavedDraftUrl('');
  }, [name, description, amount, album, currentChain, isOpenBounty]);

  const writeContract = useWriteContract({});
  const account = useAccount();
  const isPoidhSmartWallet = account.connector?.id === 'zerodev-wallet';
  const { connectModalOpen, openConnectModal } = useConnectModal();
  const canConnect = allowWalletConnection && !!openConnectModal;
  const createButtonDisabled =
    isPoidhSmartWallet || (account.isDisconnected && !canConnect);
  const {
    data: balance,
    refetch: refreshBalance,
    isError,
    isFetching,
  } = useBalance({
    address: account.address,
    chainId: currentChain.id,
  });
  const { prepareWallet, validatePoidhTx } = usePoidhWallet();
  const router = useRouter();
  const setLoading = useSetAtom(setLoadingAtom);
  const setPollingChainId = useSetAtom(pollingChainIdAtom);
  const saveBountyAlbum = trpc.bounties.addToAlbum.useMutation();
  const createSubmissionRef = useRef(false);

  const createBountyMutations = useMutation({
    mutationFn: async (formData: {
      name: string;
      description: string;
      amount: string;
      album: string;
    }) => {
      if (draftOnly) {
        throw new Error('Bounty creation is disabled in draft-only mode');
      }
      await prepareWallet(currentChain.id);
      const { address, contractAddress } = await validatePoidhTx(currentChain);
      if (
        currentChain.slug !== 'degen' &&
        (await getSenderKind(currentChain.slug, address)) === 'contract'
      ) {
        throw new Error(SMART_WALLET_ERROR);
      }

      setLoading({
        isLoading: true,
        status: 'Waiting for approval',
      });

      const tx = await writeContract.writeContractAsync({
        account: address,
        abi,
        address: contractAddress,
        functionName: isOpenBounty ? 'createOpenBounty' : 'createSoloBounty',
        value: BigInt(parseEther(formData.amount)),
        args: [formData.name, formData.description],
        chainId: currentChain.id,
      });

      setPollingChainId(currentChain.id);

      setLoading({
        isLoading: true,
        status: 'Waiting for receipt',
      });

      const receipt = await currentChain.provider.waitForTransactionReceipt({
        hash: tx,
      });

      const log = receipt.logs[0];

      if (!log) {
        throw new Error('No logs found');
      }

      const data = decodeEventLog({
        abi,
        data: log.data,
        topics: log.topics,
      });

      if (data.eventName !== 'BountyCreated') {
        throw new Error('Invalid event: ' + data.eventName);
      }

      for (let i = 0; i < 60; i++) {
        setLoading({
          isLoading: true,
          status: `Indexing ${i}s...`,
        });

        const bounty = await trpcClient.bounties.isNewlyCreated.query({
          id: Number(data.args.id),
          chainId: currentChain.id,
        });

        if (bounty) {
          return {
            bountyId: bounty.id,
            album: formData.album.trim(),
            chainId: bounty.chainId,
          };
        }

        await new Promise((resolve) => setTimeout(resolve, 1_000));
      }

      throw new Error('Failed to index bounty');
    },

    onSuccess: async ({ bountyId, album, chainId }) => {
      if (album) {
        try {
          await saveBountyAlbum.mutateAsync({
            bountyId,
            chainId,
            album,
          });
        } catch (error) {
          toastError(
            'Bounty created, but adding it to the album failed',
            error
          );
        }
      }

      onClose();
      setName('');
      setDescription('');
      setDescriptionHeight(null);
      setAmount('');
      setAlbum(prefilledAlbum);

      setLoading({
        isLoading: true,
        status: 'Redirecting...',
      });

      router.push(
        `/${currentChain.slug}/bounty/${bountyId}?indexing=true&showSuccessCreationModal=true`
      );

      toast.success('Bounty created successfully');
    },

    onError: (error) => {
      toastError('Failed to create bounty', error);
    },

    onSettled: () => {
      createSubmissionRef.current = false;
      setLoading({
        isLoading: false,
        status: '',
      });
    },
  });

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const handleUseGuide = () => {
    if (description.trim()) {
      setDescription(`${description.trim()}\n\n${BOUNTY_GUIDE_TEMPLATE}`);
    } else {
      setDescription(BOUNTY_GUIDE_TEMPLATE);
    }

    setDescriptionPreview(false);
    setGuideOpen(false);
  };

  const handleOpenDraftDialog = () => {
    if (isSavingDraft) return;

    // If this exact version was already saved, show its link again.
    if (savedDraftUrl) {
      setDraftDialogOpen(true);
      return;
    }

    if (!account.address) {
      toast.error('Connect your wallet to save a draft');
      return;
    }

    if (!name.trim() || !description.trim() || !amount.trim()) {
      toast.error('Fill in the title, description, and reward first');
      return;
    }

    const reward = amount.trim().replace(/^\./, '0.');
    if (
      !/^\d+(?:\.\d{1,18})?$/.test(reward) ||
      reward.length > 50 ||
      !Number.isFinite(Number(reward)) ||
      Number(reward) < ETH_MIN_AMOUNT
    ) {
      toast.error(`Enter a valid reward of at least ${ETH_MIN_AMOUNT} ETH`);
      return;
    }

    if (name.trim().length > 200 || description.trim().length > 20000) {
      toast.error('Draft title or description is too long');
      return;
    }

    if (
      album.trim() &&
      (album.trim().length > 30 || !ALBUM_PATTERN.test(album.trim()))
    ) {
      toast.error('Enter a valid album name');
      return;
    }

    if (!['mainnet', 'base', 'arbitrum'].includes(currentChain.slug)) {
      toast.error('Select a supported chain');
      return;
    }

    setDraftDialogOpen(true);
  };

  const handleConfirmSaveDraft = async () => {
    if (isSavingDraft) return;

    // Close this dialog before triggering any wallet sign-in UI.
    setDraftDialogOpen(false);
    setIsSavingDraft(true);

    const payload = JSON.stringify({
      title: name.trim(),
      description: description.trim(),
      amount: amount.trim().replace(/^\./, '0.'),
      chain: currentChain.slug,
      isOpenBounty,
      album: album.trim(),
    });

    const uploadDraft = async (): Promise<string | null> => {
      const response = await fetch('/api/bounty-drafts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      });

      // Native fetch errors are not tRPC errors, so withSession cannot
      // automatically recognize and retry an expired session.
      if (response.status === 401) return null;

      const result = (await response.json()) as {
        url?: string;
        error?: string;
      };

      if (!response.ok || !result.url) {
        throw new Error(result.error || 'Unable to save draft');
      }

      return result.url;
    };

    try {
      const path = await withSession(async () => {
        let result = await uploadDraft();

        if (result === null) {
          await requestSignIn();
          result = await uploadDraft();
        }

        if (result === null) {
          throw new Error('Wallet sign-in failed. Please try again.');
        }

        return result;
      });

      setSavedDraftUrl(new URL(path, window.location.origin).toString());
      setDraftDialogOpen(true);
      toast.success('Bounty draft saved to IPFS!');
    } catch (error) {
      if (!(error instanceof SignInCancelledError)) {
        toastError('Failed to save bounty draft', error);
      }
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleCreateBounty = () => {
    if (draftOnly) return;
    if (createSubmissionRef.current || createBountyMutations.isPending) return;

    if (!account.address) {
      toast.error('Connect your wallet to create a bounty');
      return;
    }

    if (isPoidhSmartWallet) {
      toast.error(SMART_WALLET_ERROR);
      return;
    }

    if (!name || !description || !amount) {
      toast.error('Please fill in all required fields and check wallet connection.');
      return;
    }

    const minValue = ETH_MIN_AMOUNT;
    if (!Number.isFinite(Number(amount)) || Number(amount) < minValue) {
      toast.error(`Minimum amount is ${minValue} ${currentChain.currency.toUpperCase()}`);
      return;
    }

    let rewardWei: bigint;
    try {
      rewardWei = parseEther(amount);
    } catch {
      toast.error('Enter a valid ETH reward');
      return;
    }

    if (balance && rewardWei > balance.value) {
      toast.error('You do not have enough funds for this bounty');
      return;
    }

    if (album && (album.length > 30 || !ALBUM_PATTERN.test(album))) {
      toast.error('Album names must contain only letters and single hyphens between words.');
      return;
    }

    createSubmissionRef.current = true;
    createBountyMutations.mutate({ name, description, amount, album });
  };

  // The draft page's primary Create action uses this exact form transaction,
  // without maintaining a second copy of the create-bounty logic.
  useImperativeHandle(ref, () => ({ createBounty: handleCreateBounty }));

  const handleDescriptionResizeStart = (
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (!isMobile) return;

    const textarea = textareaRef.current;

    if (!textarea) return;

    e.preventDefault();

    e.currentTarget.setPointerCapture(e.pointerId);

    resizeStartRef.current = {
      startY: e.clientY,
      startHeight: textarea.getBoundingClientRect().height,
    };
  };

  const handleDescriptionResizeMove = (
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (!resizeStartRef.current) return;

    const nextHeight = Math.max(
      150,
      resizeStartRef.current.startHeight +
        e.clientY -
        resizeStartRef.current.startY
    );

    setDescriptionHeight(nextHeight);
  };

  const handleDescriptionResizeEnd = (
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    resizeStartRef.current = null;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <>
      <Dialog
        open={open}
        disableEscapeKeyDown={canConnect && connectModalOpen}
        disableEnforceFocus={canConnect && connectModalOpen}
        onClose={() => {
          onClose();
        }}
        maxWidth={false}
        fullWidth
        fullScreen={isMobile}
        PaperProps={{
          className: 'bg-poidhBlue/90 dark:!bg-[#132b47]',
          sx: {
            borderRadius: isMobile ? '0px' : '30px',
            color: 'white',
            border: isMobile ? 'none' : '1px solid #D1ECFF',

            ...(isMobile
              ? {
                  m: 0,
                  height: '100vh',
                  maxHeight: '100vh',

                  '@supports (height: 100dvh)': {
                    height: '100dvh',
                    maxHeight: '100dvh',
                  },
                }
              : {
                  width: '92vw',
                  maxWidth: '1400px',
                  height: '90vh',
                  maxHeight: '900px',
                  m: 2,
                }),
          },
        }}
        sx={{
          ...(isMobile
            ? {
                '& .MuiDialog-paper': {
                  transform: open ? 'translateY(0)' : 'translateY(100%)',
                  transition: 'transform 0.3s cubic-bezier(0.4, 0.0, 0.2, 1)',
                },
              }
            : {}),
          // Let the existing sign-in prompt (z-50) appear above this MUI dialog
          // when saving needs a fresh wallet signature.
          ...(isSavingDraft ? { zIndex: 40 } : {}),
        }}
      >
        <DialogContent
          sx={{
            position: 'relative',
            p: isMobile ? 2 : 3,
            height: '100%',
            maxHeight: '100%',
            display: 'flex',
            flexDirection: 'column',
            overflowY: 'auto',
          }}
        >
          {isMobile ? (
            <div className='flex items-center justify-between w-full sticky shrink-0'>
              <div style={{ width: '40px' }} />{' '}
              <button
                onClick={onClose}
                style={{
                  color: 'white',
                  padding: '4px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'background-color 0.2s ease',
                }}
              >
                <CloseIcon size={14} />
              </button>
            </div>
          ) : (
            <>
              <div className='mb-5 shrink-0 pr-8'>
                <h2 className='font-mono text-2xl'>
                  {draftOnly ? 'post an idea' : 'create bounty'}
                </h2>
                
                <p className='text-sm text-white/60 mt-1'>
                  {draftOnly
                    ? 'share a bounty idea without funding it'
                    : 'define your outcome'}
                </p>
              </div>

              <button
                onClick={onClose}
                style={{
                  position: 'absolute',
                  right: 10,
                  top: 8,
                  color: 'white',
                  cursor: 'pointer',
                  padding: '8px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: '6px',
                  transition: 'background-color 0.2s ease',
                  zIndex: 10,
                }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLButtonElement).style.backgroundColor =
                    'rgba(255, 255, 255, 0.15)';
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLButtonElement).style.backgroundColor =
                    'transparent';
                }}
              >
                <CloseIcon size={12} />
              </button>
            </>
          )}

          <Box
            width='100%'
            sx={{
              flex: isMobile ? '0 0 auto' : 1,
              // Allow the whole dialog to scroll on very short windows.
              minHeight: isMobile ? 'auto' : '320px',
              gridTemplateRows: isMobile ? undefined : 'minmax(0, 1fr)',
              display: isMobile ? 'flex' : 'grid',
              flexDirection: isMobile ? 'column' : undefined,
              gridTemplateColumns: isMobile
                ? undefined
                : 'minmax(0, 7fr) minmax(300px, 3fr)',
              gap: isMobile ? 0 : 4,
            }}
          >
            <div
              className={
                isMobile ? 'flex flex-col shrink-0' : 'flex flex-col min-h-0'
              }
            >
              <span className={isMobile ? 'mb-2 text-base' : ''}>title</span>

              <input
                type='text'
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder='name your bounty'
                className={`border py-2 px-2 rounded-md bg-transparent border-[#D1ECFF] disabled:cursor-not-allowed disabled:animate-pulse placeholder:text-slate-400 ${
                  isMobile ? 'text-base py-3 mb-5' : 'py-3 mb-4'
                }`}
              />

              <div className='flex items-center justify-between gap-2 mb-1'>
                <span className={isMobile ? 'text-base' : ''}>description</span>

                <div className='flex items-center gap-2 shrink-0'>
                  <button
                    type='button'
                    onClick={() => setGuideOpen(true)}
                    className='px-3 py-1 text-xs border border-[#D1ECFF] rounded-md transition-colors hover:bg-[#D1ECFF]/10'
                  >
                    guide me
                  </button>

                  <div className='flex text-xs border border-[#D1ECFF] rounded-md overflow-hidden'>
                    <button
                      type='button'
                      onClick={() => setDescriptionPreview(false)}
                      className={`px-3 py-1 transition-colors ${
                        !descriptionPreview
                          ? 'bg-[#D1ECFF]/20'
                          : 'hover:bg-[#D1ECFF]/10'
                      }`}
                    >
                      write
                    </button>

                    <button
                      type='button'
                      onClick={() => setDescriptionPreview(true)}
                      className={`px-3 py-1 border-l border-[#D1ECFF] transition-colors ${
                        descriptionPreview
                          ? 'bg-[#D1ECFF]/20'
                          : 'hover:bg-[#D1ECFF]/10'
                      }`}
                    >
                      preview
                    </button>
                  </div>
                </div>
              </div>

              {descriptionPreview ? (
                <div
                  className={`border rounded-md px-3 py-3 border-[#D1ECFF] overflow-y-auto ${
                    isMobile ? 'mb-5' : 'mb-4'
                  } ${isMobile ? 'min-h-[150px]' : 'flex-1 min-h-[150px]'}`}
                  style={{
                    height:
                      isMobile && descriptionHeight
                        ? `${descriptionHeight}px`
                        : undefined,
                  }}
                >
                  {description ? (
                    <MarkdownContent>{description}</MarkdownContent>
                  ) : (
                    <span className='text-slate-400 text-sm'>
                      nothing to preview
                    </span>
                  )}
                </div>
              ) : (
                <div
                  className={
                    isMobile
                      ? 'relative mb-5'
                      : 'relative mb-4 flex-1 min-h-[150px]'
                  }
                >
                  <textarea
                    ref={textareaRef}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className={`border py-3 px-3 rounded-md bg-transparent border-[#D1ECFF] disabled:cursor-not-allowed disabled:animate-pulse placeholder:text-slate-400 touch-manipulation w-full ${
                      isMobile
                        ? 'min-h-[150px] text-base pr-9 pb-8'
                        : 'h-full min-h-[150px] resize-none'
                    } overflow-y-auto`}
                    placeholder='pro tip: be detailed and add a deadline — markdown supported'
                    style={{
                      resize: 'none',
                      height:
                        isMobile && descriptionHeight
                          ? `${descriptionHeight}px`
                          : undefined,
                    }}
                  ></textarea>

                  {isMobile && (
                    <div
                      role='separator'
                      aria-label='resize description box'
                      onPointerDown={handleDescriptionResizeStart}
                      onPointerMove={handleDescriptionResizeMove}
                      onPointerUp={handleDescriptionResizeEnd}
                      onPointerCancel={handleDescriptionResizeEnd}
                      className='absolute bottom-[10px] right-1 w-8 h-8 cursor-ns-resize touch-none z-10 select-none flex items-end justify-end'
                    >
                      <svg
                        width='18'
                        height='18'
                        viewBox='0 0 18 18'
                        fill='none'
                        xmlns='http://www.w3.org/2000/svg'
                        className='text-[#D1ECFF]/70 pointer-events-none'
                      >
                        <path
                          d='M16 6L6 16'
                          stroke='currentColor'
                          strokeWidth='1.5'
                          strokeLinecap='round'
                        />
                        <path
                          d='M16 10L10 16'
                          stroke='currentColor'
                          strokeWidth='1.5'
                          strokeLinecap='round'
                        />
                        <path
                          d='M16 14L14 16'
                          stroke='currentColor'
                          strokeWidth='1.5'
                          strokeLinecap='round'
                        />
                      </svg>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div
              className={
                isMobile
                  ? 'flex flex-col shrink-0'
                  : 'flex flex-col min-h-0 min-w-0 border-l border-white/15 pl-8'
              }
            >
              {/* Only the settings scroll on desktop. Keep both actions in view. */}
              <Box
                sx={isMobile ? { display: 'contents' } : {
                  flex: '1 1 auto',
                  minHeight: '120px',
                  overflowY: 'auto',
                  pr: 1,
                  pb: 1,
                }}
              >
                {!isMobile && (
                  <div className='mb-5'>
                    <div className='font-semibold text-sm'>bounty settings</div>

                    <div className='text-xs text-white/50 mt-1'>
                      choose the reward, chain, and bounty type
                    </div>
                  </div>
                )}

                <div>
                  <span className={isMobile ? 'text-base mb-2' : 'font-semibold'}>
                    reward
                  </span>

                  <div className='relative w-full mt-2'>
                    <input
                      ref={inputRef}
                      type='number'
                      step='any'
                      placeholder={`amount in ${currentChain.currency}`}
                      value={amount}
                      maxLength={15}
                      onChange={(e) => {
                        const raw = e.target.value;

                        if (raw.split(/[.,]/)[0].length > 20) return;

                        setAmount(raw);
                      }}
                      className={`border bg-transparent border-[#D1ECFF] py-2 px-2 rounded-md w-full overflow-hidden whitespace-nowrap text-ellipsis transition-colors duration-150 placeholder:text-slate-400 ${
                        amount ? 'pr-40' : 'pr-28'
                      } ${isMobile ? ' text-base py-3' : ''}`}
                    />

                    <Button
                      id='basic-button'
                      aria-controls={menuOpen ? 'basic-menu' : undefined}
                      aria-haspopup='true'
                      aria-expanded={menuOpen ? 'true' : undefined}
                      onClick={handleClick}
                      className='absolute right-2 top-1/2 -translate-y-1/2 border-[#D1ECFF] border rounded-lg backdrop-blur-sm bg-white/10 p-1 h-9 w-9 flex items-center justify-center hover:bg-white/20'
                    >
                      <DynamicChainIcon
                        chain={currentChain.slug}
                        size={currentChain.slug === 'base' ? 15 : 20}
                      />

                      <span className='ml-1 text-white'>
                        <ExpandMoreIcon size={12} />
                      </span>
                    </Button>

                    <Menu
                      id='basic-menu'
                      anchorEl={anchorEl}
                      open={menuOpen}
                      onClose={handleClose}
                      anchorOrigin={{
                        vertical: 'bottom',
                        horizontal: 'right',
                      }}
                      transformOrigin={{
                        vertical: 'top',
                        horizontal: 'right',
                      }}
                      MenuListProps={{
                        'aria-labelledby': 'basic-button',
                      }}
                      sx={{
                        '& .MuiPaper-root': {
                          backdropFilter: 'blur(8px)',
                          background:
                            'linear-gradient(to top, rgba(209, 236, 255, 0.2) 10%, rgba(209, 236, 255, 0.1) 30%, rgba(209, 236, 255, 0.05) 50%)',
                          color: '#FFF',
                          marginTop: '0.25rem',
                          fontFamily: 'GeistMono-Regular',
                          fontSize: '0.875rem',
                          transform: 'translateX(-12px)',
                        },

                        '& .MuiMenuItem-root': {
                          fontFamily: 'GeistMono-Regular',
                          fontSize: '0.875rem',
                        },

                        '& .MuiList-root': {
                          gap: '1.25rem',
                        },
                      }}
                    >
                      {Object.entries(chains)
                        .filter(([netname]) => netname !== 'degen')
                        .map(([netname, ch]) => (
                          <MenuItem
                            key={netname}
                            className={cn('mx-1')}
                            onClick={() => {
                              setCurrentChain(ch);
                              handleClose();
                            }}
                          >
                            <div className='flex items-center justify-center w-5 h-5'>
                              <DynamicChainIcon
                                chain={netname as Netname}
                                size={netname === 'base' ? 14 : 18}
                              />
                            </div>

                            <p className='ml-4'>{netname}</p>
                          </MenuItem>
                        ))}
                    </Menu>

                    {usdPerToken !== null && (
                      <span
                        ref={usdRef}
                        className='absolute top-1/2 -translate-y-1/2 text-gray-300 pointer-events-none max-w-[120px] truncate text-right px-2 rounded-md right-16'
                      >
                        (${usdPerToken.toFixed(2)})
                      </span>
                    )}
                  </div>

                  <div className='min-h-[1px]'>
                    {account.address && balance && (
                      <p className='text-xs text-white/50 font-mono mb-1 mt-2'>
                        balance:{' '}
                        {Number(
                          parseFloat(formatEther(balance.value)).toFixed(
                            currentChain.slug === 'degen' ? 0 : 4
                          )
                        )}{' '}
                        {balance.symbol.toLowerCase()}
                      </p>
                    )}
                  </div>
                  {!draftOnly &&
                    !createButtonDisabled &&
                    !createBountyMutations.isPending &&
                    account.isConnected &&
                    account.address &&
                    account.chainId === currentChain.id &&
                    currentChain.slug !== 'degen' &&
                    balance?.symbol === 'ETH' &&
                    !isError &&
                    !isFetching && (
                      <BountyFunding
                        key={[account.address, currentChain.id, amount, balance.value].join('-')}
                        network={currentChain.slug}
                        address={account.address}
                        amount={amount}
                        balance={balance.value}
                        onRefresh={() => void refreshBalance()}
                      />
                    )}

                  <div
                    className={`flex w-full items-center gap-2 text-xs mt-2 ${
                      isMobile ? 'mb-5' : 'mb-6'
                    }`}
                  >
                    <span className='shrink-0'>
                      <InfoIcon size={18} />
                    </span>
                    <span className='min-w-0 flex-1'>
                      {draftOnly
                        ? 'no ETH is required to save this idea'
                        : 'a 2.5% fee is deducted from completed bounties'}
                    </span>
                  </div>
                </div>

                <div>
                  <span className={isMobile ? 'text-base mb-2' : 'font-semibold'}>
                    album
                  </span>

                  <div className='relative mt-2'>
                    <input
                      type='text'
                      value={album}
                      onChange={(e) => {
                        if (!showAlbumDropdown) {
                          setShowAlbumDropdown(true);
                        }

                        const next = e.target.value.toLowerCase();

                        if (next === '' || ALBUM_TYPING_PATTERN.test(next)) {
                          setAlbum(next);
                        }
                      }}
                      onFocus={() => setShowAlbumDropdown(true)}
                      onBlur={() => setShowAlbumDropdown(false)}
                      className={`border py-2 px-2 rounded-md bg-transparent border-[#D1ECFF] disabled:cursor-not-allowed disabled:animate-pulse placeholder:text-slate-400 w-full ${
                        isMobile ? 'text-base py-3' : ''
                      }`}
                      placeholder='optional'
                      maxLength={30}
                    />

                    {showAlbumDropdown &&
                      album &&
                      albums &&
                      albums.some(
                        (c) => c.album.length <= 30 && ALBUM_PATTERN.test(c.album)
                      ) && (
                        <ul className='absolute left-0 top-full mt-1 w-full z-20 bg-poidhBlue/95 dark:bg-[#132b47] border border-[#D1ECFF] rounded-md max-h-20 overflow-y-auto'>
                          {albums
                            .filter(
                              (c) =>
                                c.album.length <= 30 &&
                                ALBUM_PATTERN.test(c.album)
                            )
                            .map((c) => (
                              <li
                                key={c.album}
                                className='px-3 py-1 hover:bg-[#D1ECFF]/20 cursor-pointer whitespace-nowrap'
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  setAlbum(c.album);
                                  setShowAlbumDropdown(false);
                                }}
                              >
                                {c.album.length > 20
                                  ? `${c.album.slice(0, 20)}…`
                                  : c.album}{' '}
                                ({c.count.album})
                              </li>
                            ))}
                        </ul>
                      )}
                  </div>

                  <div
                    className={`flex w-full items-center gap-2 text-xs text-white mt-2 ${
                      isMobile ? 'mb-5' : 'mb-6'
                    }`}
                  >
                    <span className='shrink-0'>
                      <InfoIcon size={18} />
                    </span>
                    <span className='min-w-0 flex-1'>
                      albums are categories - choose an existing album or create a
                      new one
                    </span>
                  </div>
                </div>

                {isMobile ? (
                  <>
                    <div className='flex items-center justify-start gap-2'>
                      <span>{isOpenBounty ? 'Open Bounty' : 'Solo Bounty'}</span>

                      <Switch
                        checked={isOpenBounty}
                        onClick={() => setIsOpenBounty(!isOpenBounty)}
                        inputProps={{
                          'aria-label': 'controlled',
                        }}
                        sx={{
                          '& .MuiSwitch-thumb': {
                            color: isOpenBounty
                              ? 'var(--cyber-accent, #F15E5F)'
                              : 'default',
                          },

                          '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track':
                            {
                              backgroundColor: '#fff',
                            },
                        }}
                      />
                    </div>

                    <div className='text-xs'>
                      <span className='flex gap-2 items-center max-w-md '>
                        <InfoIcon size={18} />

                        {isOpenBounty
                          ? 'users can add additional funds to your bounty'
                          : 'you are the sole bounty contributor'}
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className='border border-white/15 rounded-lg p-4'>
                      <div className='flex items-center justify-between gap-3'>
                        <div>
                          <div className='font-semibold text-sm'>
                            {isOpenBounty ? 'open bounty' : 'solo bounty'}
                          </div>

                          <div className='text-xs text-white/60 mt-1'>
                            {isOpenBounty
                              ? 'anyone can contribute funds to your bounty'
                              : 'you are the sole bounty contributor'}
                          </div>
                        </div>

                        <Switch
                          checked={isOpenBounty}
                          onClick={() => setIsOpenBounty(!isOpenBounty)}
                          inputProps={{
                            'aria-label': 'controlled',
                          }}
                          sx={{
                            '& .MuiSwitch-thumb': {
                              color: isOpenBounty
                                ? 'var(--cyber-accent, #F15E5F)'
                                : 'default',
                            },

                            '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track':
                              {
                                backgroundColor: '#fff',
                              },
                          }}
                        />
                      </div>
                    </div>

                    <p className='text-xs text-white/50 mt-3'>
                      questions?{' '}
                      <a
                        href='https://docs.poidh.xyz/using-poidh/creating-a-bounty.html'
                        target='_blank'
                        rel='noopener noreferrer'
                        className='underline hover:text-white'
                      >
                        check out our bounty creation docs
                      </a>
                    </p>
                  </>
                )}
              </Box>
              <Box
                className='flex w-full shrink-0 flex-col items-center'
                sx={isMobile ? { mt: 3 } : {
                  pt: 1,
                  '@media (max-height: 850px)': {
                    '& .button svg': { width: '88px', height: '88px' },
                  },
                }}
              >
                {draftOnly ? (
                  <>
                    <button
                      type='button'
                      className={cn(
                        'flex flex-row items-center justify-center',
                        isSavingDraft && 'opacity-50 cursor-not-allowed'
                      )}
                      onClick={handleOpenDraftDialog}
                      disabled={isSavingDraft}
                    >
                      <div className='button'>
                        <GameButton />
                        <p className='text-center mt-1'>
                          {isSavingDraft ? 'saving draft...' : 'save draft'}
                        </p>
                      </div>
                    </button>
              
                    <p className='mt-3 max-w-xs text-center text-xs text-white/65'>
                      free to publish. no funds required.
                    </p>
                  </>
                ) : (
                  <>
                    {isPoidhSmartWallet && (
                      <p
                        role='alert'
                        className='mb-3 text-center text-sm normal-case'
                      >
                        {SMART_WALLET_ERROR}
                      </p>
                    )}
                    <button
                      type='button'
                      className={cn(
                        'flex flex-row items-center justify-center',
                        createButtonDisabled &&
                          'opacity-50 cursor-not-allowed'
                      )}
                      onClick={
                        account.isDisconnected && canConnect
                          ? openConnectModal
                          : handleCreateBounty
                      }
                      disabled={createButtonDisabled}
                    >
                      <div className='button'>
                        <GameButton />
                        <p className='text-center mt-1'>
                          {account.isDisconnected && canConnect
                            ? 'connect wallet'
                            : 'create bounty'}
                        </p>
                      </div>
                    </button>
              
                    <button
                      type='button'
                      onClick={handleOpenDraftDialog}
                      disabled={isSavingDraft}
                      className='mt-3 text-sm text-white/75 underline underline-offset-4 transition-colors hover:text-white disabled:opacity-50'
                    >
                      {isSavingDraft ? 'saving draft...' : 'or save as draft'}
                    </button>
                  </>
                )}
              </Box>
            </div>
          </Box>
        </DialogContent>
      </Dialog>

      <Dialog
        open={draftDialogOpen}
        onClose={() => {
          if (!isSavingDraft) setDraftDialogOpen(false);
        }}
        maxWidth='sm'
        fullWidth
        PaperProps={{
          className: 'bg-poidhBlue/95 dark:!bg-[#132b47]',
          sx: {
            borderRadius: isMobile ? '16px' : '20px',
            color: 'white',
            border: '1px solid #D1ECFF',
            m: 2,
            maxHeight: isMobile ? 'calc(100dvh - 32px)' : undefined,
          },
        }}
      >
        <DialogContent sx={{ position: 'relative', p: isMobile ? 2.5 : 3 }}>
          <button
            type='button'
            aria-label='Close draft dialog'
            onClick={() => setDraftDialogOpen(false)}
            className='absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-md text-white transition-colors hover:bg-white/15'
          >
            <CloseIcon size={12} />
          </button>

          {savedDraftUrl ? (
            <>
              <h2 className='font-semibold text-lg pr-8'>draft saved!</h2>
              <p className='text-sm text-white/80 mt-3'>
                your draft is public and ready to share.
              </p>

              <a
                href={savedDraftUrl}
                target='_blank'
                rel='noopener noreferrer'
                className='block mt-4 rounded-md border border-white/25 bg-white/10 p-3 text-sm text-white underline break-all'
              >
                {savedDraftUrl}
              </a>

              <div className='mt-5 flex justify-end gap-3'>
                <button
                  type='button'
                  onClick={() => setDraftDialogOpen(false)}
                  className='rounded-md border border-white/30 px-4 py-2 text-sm text-white transition-colors hover:bg-white/10'
                >
                  done
                </button>
                <button
                  type='button'
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(savedDraftUrl);
                      toast.success('Draft link copied!');
                    } catch {
                      toast.error('Could not copy link');
                    }
                  }}
                  className='rounded-md bg-poidhRed px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90'
                >
                  copy link
                </button>
              </div>
            </>
          ) : (
            <>
              <h2 className='font-semibold text-lg pr-8'>save bounty draft?</h2>
              <p className='mt-4 text-sm text-white/85 leading-relaxed'>
                saving this draft will create a publicly visible and shareable
                URL. only confirm if you are comfortable with your draft being
                public.
              </p>
              <p className='mt-3 text-xs text-white/65'>
                your connected wallet address will also be publicly associated
                with this draft. no funds will be transferred.
              </p>
              <div className='mt-6 flex justify-end gap-3'>
                <button
                  type='button'
                  onClick={() => setDraftDialogOpen(false)}
                  className='rounded-md border border-white/30 px-4 py-2 text-sm text-white transition-colors hover:bg-white/10'
                >
                  cancel
                </button>
                <button
                  type='button'
                  onClick={handleConfirmSaveDraft}
                  disabled={isSavingDraft}
                  className='rounded-md bg-poidhRed px-4 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50'
                >
                  confirm
                </button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        maxWidth='sm'
        fullWidth
        PaperProps={{
          className: 'bg-poidhBlue/95 dark:!bg-[#132b47]',
          sx: {
            borderRadius: isMobile ? '16px' : '20px',
            color: 'white',
            border: '1px solid #D1ECFF',
            m: 2,
            maxHeight: isMobile ? 'calc(100dvh - 32px)' : undefined,
          },
        }}
      >
        <DialogContent
          sx={{
            position: 'relative',
            p: isMobile ? 2.5 : 3,
          }}
        >
          <button
            onClick={() => setGuideOpen(false)}
            style={{
              position: 'absolute',
              right: 10,
              top: 8,
              color: 'white',
              cursor: 'pointer',
              padding: '8px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: '6px',
            }}
          >
            <CloseIcon size={12} />
          </button>

          <h2 className='font-semibold text-lg pr-8'>bounty guide</h2>

          <p className='text-sm text-white/60 mt-1 mb-5'>
            a strong bounty usually includes:
          </p>

          <div className='space-y-5 text-sm'>
            <div>
              <div className='font-semibold'>title</div>

              <p className='text-white/60 mt-1'>
                A clear statement of the outcome you want someone to achieve.
              </p>
            </div>

            <div>
              <div className='font-semibold'>why</div>

              <p className='text-white/60 mt-1'>
                Briefly explain why you are creating the bounty and what you
                hope it accomplishes.
              </p>
            </div>

            <div>
              <div className='font-semibold'>requirements</div>

              <p className='text-white/60 mt-1'>
                Spell out the conditions a valid claim must meet. Bullet points
                or numbered lists are usually easiest to follow.
              </p>
            </div>

            <div>
              <div className='font-semibold'>proof</div>

              <p className='text-white/60 mt-1'>
                Explain exactly what evidence claimants need to submit to prove
                they completed the bounty.
              </p>
            </div>

            <div>
              <div className='font-semibold'>selecting a winner</div>

              <p className='text-white/60 mt-1'>
                poidh is designed so one winner takes the bounty prize. Make it
                clear how that winner will be chosen.
              </p>

              <ul className='list-disc pl-5 mt-2 space-y-1 text-white/60'>
                <li>first legitimate claim</li>
                <li>best submission based on specific criteria</li>
                <li>random winner among valid submissions</li>
                <li>highest score, fastest time, most votes, etc.</li>
              </ul>
            </div>

            <div>
              <div className='font-semibold'>deadline</div>

              <p className='text-white/60 mt-1'>
                Say when submissions close, especially if you are comparing
                multiple entries before selecting a winner.
              </p>
            </div>

            <div>
              <div className='font-semibold'>anything else</div>

              <p className='text-white/60 mt-1'>
                Add any extra context, restrictions, links, judging details, or
                other information claimants should know.
              </p>
            </div>
          </div>

          <div className='mt-6 flex justify-end'>
            <button
              type='button'
              onClick={handleUseGuide}
              className='border border-[#D1ECFF] rounded-md px-4 py-2 text-sm hover:bg-[#D1ECFF]/10 transition-colors'
            >
              {description.trim() ? 'append structure' : 'use this structure'}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
  }
);

export default FormBounty;
