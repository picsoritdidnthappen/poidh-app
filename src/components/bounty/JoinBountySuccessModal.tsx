'use client';

import { useChainInfo } from '@/hooks/useChainInfo';
import { Currency } from '@/utils/types';
import { useAccount } from 'wagmi';
import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { TwitterXIcon } from '@/components/global/Icons';
import {
  getDisplayUsername,
  shareToFarcaster,
  shareToTwitter,
} from '@/utils/share';
import { trpc } from '@/trpc/client';

export default function JoinBountySuccessModal({
  open,
  onClose,
  joinedAmount,
  bountyId,
}: {
  open: boolean;
  onClose: () => void;
  joinedAmount: string;
  bountyId?: number;
}) {
  const account = useAccount();
  const chain = useChainInfo();
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const shareBtnRef = useRef<HTMLButtonElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const bounty = trpc.bounties.fetch.useQuery(
    {
      id: Number(bountyId),
      chainId: chain.id,
    },
    {
      enabled: !!open && !!bountyId,
    }
  );

  const usersQuery = trpc.neynar.usersData.useQuery(
    {
      addresses: bounty.data?.issuer ? [bounty.data.issuer] : [],
    },
    {
      enabled: !!open && !!bounty.data?.issuer,
    }
  );

  const user = usersQuery.data?.find(
    (user) => bounty.data?.issuer.toLocaleLowerCase() === user.address
  );

  useEffect(() => {
    function handleDocClick(e: MouseEvent) {
      if (
        !e.target ||
        dropdownRef.current === e.target ||
        dropdownRef.current?.contains(e.target as Node)
      ) {
        return;
      }

      setShareOpen(false);
    }

    if (shareOpen) {
      document.addEventListener('mousedown', handleDocClick);
    }

    return () => {
      document.removeEventListener('mousedown', handleDocClick);
    };
  }, [shareOpen]);

  const handleShareTwitter = async () => {
    const bountyIssuerUsername = getDisplayUsername(user, 'twitter');

    const amountText = `${joinedAmount} ${chain.currency.toUpperCase()}`;
    const text = `I just added ${amountText} to ${bountyIssuerUsername}'s @poidhxyz bounty`;

    shareToTwitter(text);
  };

  const handleShareFarcaster = async () => {
    const bountyIssuerUsername = getDisplayUsername(user, 'farcaster');

    const amountText = `${joinedAmount} ${chain.currency.toUpperCase()}`;
    const text = `I just added ${amountText} to ${bountyIssuerUsername}'s /poidh bounty`;

    await shareToFarcaster({ text });
  };

  const handleCopyLink = async () => {
    const cleanUrl = `${window.location.origin}${window.location.pathname}`;

    try {
      await navigator.clipboard.writeText(cleanUrl);
    } catch {
      const textArea = document.createElement('textarea');
      textArea.value = cleanUrl;
      textArea.style.position = 'fixed';
      textArea.style.opacity = '0';

      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();

      document.execCommand('copy');
      document.body.removeChild(textArea);
    }

    setCopied(true);

    window.setTimeout(() => {
      setCopied(false);
    }, 1500);
  };

  if (!open || typeof document === 'undefined') return null;

  // Escape the bounty sidebar's stacking context, including the backdrop.
  return createPortal(
    <div
      className='fixed inset-0 z-[1400] flex items-center justify-center p-4 bg-black/50'
      onClick={onClose}
    >
      <div
        className='relative w-full max-w-xs bg-poidhBlue/95 dark:bg-[#132b47] rounded-xl text-white border border-[#D1ECFF]'
        onClick={(e) => e.stopPropagation()}
      >
        <div className='relative p-6'>
          <button
            onClick={onClose}
            className='absolute top-2 right-2 text-white/70 hover:text-white transition-colors'
            aria-label='Close'
          >
            <svg
              width='20'
              height='20'
              viewBox='0 0 24 24'
              fill='none'
              stroke='currentColor'
              strokeWidth='2'
              strokeLinecap='round'
              strokeLinejoin='round'
            >
              <line x1='18' y1='6' x2='6' y2='18' />
              <line x1='6' y1='6' x2='18' y2='18' />
            </svg>
          </button>

          <div className='flex flex-col items-center gap-4'>
            <p className='font-family-geist text-sm text-white/90 font-bold'>
              funds successfully added! <span className='bounce-emoji'>💰</span>
            </p>

            <div className='flex flex-col gap-2 w-full items-center'>
              <div className='relative w-3/4'>
                <button
                  ref={shareBtnRef}
                  onClick={() => setShareOpen((v) => !v)}
                  className='w-full rounded-lg lowercase bg-poidhRed text-white py-3 font-family-geist hover:bg-red hover:scale-[1.01] transition-transform'
                  aria-expanded={shareOpen}
                  aria-haspopup='menu'
                >
                  share bounty
                </button>

                {shareOpen && (
                  <div
                    ref={dropdownRef}
                    role='menu'
                    aria-label='share menu'
                    className='absolute left-1/2 -translate-x-1/2 top-full mt-2 z-50 p-2 rounded-xl shadow-lg min-w-[200px] ring-1 ring-white/5 bg-poidhBlue/95 dark:bg-[#132b47] backdrop-blur-md border border-[#D1ECFF]'
                  >
                    <div className='flex flex-col font-mono text-sm text-white'>
                      <button
                        onClick={handleShareFarcaster}
                        className='w-full text-left px-4 py-2 rounded-md hover:bg-white/5 flex items-center gap-3 text-white'
                      >
                        <img
                          src='/images/farcaster_arch.svg'
                          alt='farcaster'
                          className='w-5 h-5 filter brightness-200'
                        />
                        <span>farcaster</span>
                      </button>

                      <button
                        onClick={handleShareTwitter}
                        className='w-full text-left px-4 py-2 rounded-md hover:bg-white/5 flex items-center gap-3 text-white'
                      >
                        <TwitterXIcon width={18} height={18} />
                        <span className='lowercase'>x</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <button
                onClick={handleCopyLink}
                className='font-family-geist w-3/4 py-3 rounded-lg lowercase bg-[#7fb7ee] dark:bg-[#2a4a6b] dark:border dark:border-[#4a7ab5] text-white shadow-md hover:scale-[1.01] transition-transform'
              >
                {copied ? 'copied!' : 'copy link'}
              </button>

              <button
                onClick={() => {
                  if (account.address) {
                    window.location.href = `/account/${account.address}`;
                  }
                }}
                className='font-family-geist w-3/4 py-3 rounded-lg lowercase bg-[#7fb7ee] dark:bg-[#2a4a6b] dark:border dark:border-[#4a7ab5] text-white shadow-md hover:scale-[1.01] transition-transform'
              >
                view your profile
              </button>
            </div>

            <div className='text-left w-full px-1'>
              <p className='font-family-geist text-sm text-white/80'>
                once the bounty is finalized, you'll receive this many poidh
                points:
              </p>
            </div>

            <div className='px-6 pb-2'>
              <p className='font-family-pixeloid text-4xl text-poidhRed/95 font-semibold [text-shadow:-0.5px_-0.5px_0_white,0.5px_-0.5px_0_white,-0.5px_0.5px_0_white,0.5px_0.5px_0_white]'>
                {computePoidhPoints(Number(joinedAmount), chain.currency) > 0.01
                  ? computePoidhPoints(
                      Number(joinedAmount),
                      chain.currency
                    ).toFixed(2)
                  : '<0.01'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

function computePoidhPoints(paid: number, currency: Currency) {
  if (currency === 'degen') return paid / 500;
  else return paid * 1000;
}
