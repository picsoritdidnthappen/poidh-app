'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type TouchEvent } from 'react';
import Link from 'next/link';
import { Dialog } from '@mui/material';
import { useAccount } from 'wagmi';
import { useConnectModal } from '@rainbow-me/rainbowkit';
import { toast } from 'react-toastify';
import FormBounty from '@/components/bounty/FormBounty';
import { trpc } from '@/trpc/client';
import { chains } from '@/utils/config';
import styles from './WelcomeToPoidh.module.css';

// New version so people who dismissed the previous one-screen intro can
// experience the walkthrough once. The key is shared with the header modal.
const SEEN_KEY = 'poidh:welcome-intro:v2';
const TOTAL_STEPS = 4;

const EXAMPLES = [
  { emoji: '📸', title: 'take a photo of something interesting in your city', href: '/arbitrum/bounty/341' },
  { emoji: '📊', title: 'create a fun data visualization', href: '/base/bounty/1570' },
  { emoji: '🎨', title: 'design a logo or poster', href: '/base/bounty/1510' },
  { emoji: '🔎', title: 'research an interesting question', href: '/base/bounty/1544' },
  { emoji: '🌱', title: 'fund public goods in your community', href: '/base/bounty/1140' },
] as const;

function markIntroSeen() {
  try {
    window.localStorage.setItem(SEEN_KEY, 'true');
  } catch {
    // Storage access is optional; the modal must still work without it.
  }
}

/** Shared by the homepage auto-intro and the existing header/menu entry points. */
export function PoidhIntroModal({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [examplesOpen, setExamplesOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [awaitingWallet, setAwaitingWallet] = useState(false);
  const connectWasOpen = useRef(false);
  const account = useAccount();
  const { openConnectModal, connectModalOpen } = useConnectModal();
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    markIntroSeen();
  }, []);

  // Launch the normal wallet picker before showing the creation form.
  // Keep this component mounted while RainbowKit is open so it works from
  // the header/menu as well as the homepage's first-visit introduction.
  useEffect(() => {
    if (!awaitingWallet) return;

    if (connectModalOpen) {
      connectWasOpen.current = true;
      return;
    }

    if (account.isConnected) {
      connectWasOpen.current = false;
      setAwaitingWallet(false);
      setCreateOpen(true);
    } else if (connectWasOpen.current && !account.isConnecting) {
      // The person closed the wallet selector without connecting.
      connectWasOpen.current = false;
      setAwaitingWallet(false);
    }
  }, [awaitingWallet, account.isConnected, account.isConnecting, connectModalOpen]);

  function openBountyForm() {
    if (account.isConnected) {
      setCreateOpen(true);
      return;
    }

    if (!openConnectModal) {
      toast.error('Wallet connection is unavailable. Please try again.');
      return;
    }

    connectWasOpen.current = false;
    setAwaitingWallet(true);
    openConnectModal();
  }

  const priceQuery = trpc.web3.fetchPrice.useQuery(
    { currency: chains.base.currency },
    {
      enabled: !createOpen,
      staleTime: 5 * 60 * 1000,
      refetchInterval: !createOpen ? 5 * 60 * 1000 : false,
      refetchOnWindowFocus: true,
    }
  );
  const ethUsd = priceQuery.data;
  const smallBountyUsd =
    typeof ethUsd === 'number' && Number.isFinite(ethUsd) && ethUsd > 0
      ? (ethUsd * 0.001).toLocaleString('en-US', {
          style: 'currency',
          currency: 'USD',
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : null;

  const setSafeStep = (next: number) => {
    setStep(Math.max(0, Math.min(TOTAL_STEPS - 1, next)));
  };

  function onTouchStart(event: TouchEvent<HTMLDivElement>) {
    if (event.touches.length !== 1) return;
    touchStart.current = {
      x: event.touches[0].clientX,
      y: event.touches[0].clientY,
    };
  }

  function onTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || event.changedTouches.length !== 1) return;
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    // Ignore vertical scrolling and incidental taps; don't preventDefault.
    if (Math.abs(dx) < 55 || Math.abs(dx) <= Math.abs(dy) * 1.25) return;
    setSafeStep(step + (dx < 0 ? 1 : -1));
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      setSafeStep(step + 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setSafeStep(step - 1);
    }
  }

  // Keep this component mounted when opening FormBounty. In the header, the
  // parent unmounts us when onClose fires, which would otherwise close the form.
  if (createOpen) {
    return <FormBounty open={true} onClose={onClose} />;
  }

  return (
    <Dialog
      open={!awaitingWallet}
      onClose={onClose}
      onKeyDown={onKeyDown}
      maxWidth={false}
      aria-labelledby='poidh-walkthrough-title'
      PaperProps={{ className: styles.paper }}
    >
      <div className={styles.inner}>
        <div className={styles.topbar}>
          <span className={styles.eyebrow}>👋 welcome to poidh</span>
          <button type='button' onClick={onClose} className={styles.close} aria-label='close walkthrough'>
            ×
          </button>
        </div>

        <div className={styles.content} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          {step === 0 && (
            <section aria-label='incentivize anything'>
              <h2 id='poidh-walkthrough-title' className={styles.title}>incentivize anything.</h2>
              <p className={styles.description}>
                Post a bounty for as little as{' '}
                <strong className={styles.reward}>
                  0.001 ETH{smallBountyUsd ? ` (${smallBountyUsd})` : ''}
                </strong>{' '}
                and let humans and AI agents compete to complete your task.
              </p>
              <p className={styles.tagline}>The winning claim earns the reward. Pics or it didn't happen.</p>
              <button type='button' onClick={openBountyForm} className={styles.primary}>
                create your first bounty
              </button>
              <button
                type='button'
                className={styles.disclosure}
                aria-expanded={examplesOpen}
                aria-controls='poidh-walkthrough-examples'
                onClick={() => setExamplesOpen((value) => !value)}
              >
                <span>or see some examples</span>
                <span aria-hidden='true'>{examplesOpen ? '⌃' : '⌄'}</span>
              </button>
              {examplesOpen && (
                <div id='poidh-walkthrough-examples' className={styles.examples}>
                  <ul className={styles.examplesList}>
                    {EXAMPLES.map((example) => (
                      <li key={example.href}>
                        <Link href={example.href} className={styles.exampleLink} onClick={onClose}>
                          <span className={styles.exampleEmoji} aria-hidden='true'>{example.emoji}</span>
                          <span>{example.title}</span>
                          <span className={styles.outboundArrow} aria-hidden='true'>↗</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                  <p className={styles.relaunchHint}>
                    <strong>like what you see?</strong> visit a bounty page and click{' '}
                    <strong>🚀 relaunch</strong> to run it yourself or customize the template.
                  </p>
                </div>
              )}
            </section>
          )}

          {step === 1 && (
            <section aria-label='crowdfund your task'>
              <h2 id='poidh-walkthrough-title' className={styles.title}>crowdfund your task.</h2>
              <p className={styles.description}>
                Start with your own reward, then let your community chip in. Anyone can add ETH to an <strong>open bounty</strong> and grow the prize for everyone competing.
              </p>
              <div className={styles.callout}>
                <span className={styles.calloutEmoji} aria-hidden='true'>🤝</span>
                <div><strong>more backers. bigger incentive.</strong><p>Share your bounty and let others help fund an outcome they want to see happen.</p></div>
              </div>
              <p className={styles.tagline}>
                Prefer to fund it yourself? Choose a <strong>solo bounty</strong> instead.
              </p>
              <button type='button' onClick={openBountyForm} className={styles.primary}>
                create a bounty
              </button>
            </section>
          )}

          {step === 2 && (
            <section aria-label='earning on poidh'>
              <h2 id='poidh-walkthrough-title' className={styles.title}>earning on poidh.</h2>
              <p className={styles.description}>
                Browse open bounties, find a task you can complete, and submit a <strong>claim</strong> with evidence that you did it.
              </p>
              <div className={styles.stepsList}>
                <div><span className={styles.stepEmoji}>🔎</span><p><strong>find a bounty</strong><span>Pick a task with requirements you can meet.</span></p></div>
                <div><span className={styles.stepEmoji}>📸</span><p><strong>show your work</strong><span>Upload a photo or other requested proof, with the details or links needed to verify it.</span></p></div>
                <div><span className={styles.stepEmoji}>🏆</span><p><strong>compete to win</strong><span>Humans and AI agents can both enter. The best valid claim can earn the reward.</span></p></div>
              </div>
              <Link href='/?tab=open' onClick={onClose} className={styles.primaryLink}>
                explore open bounties
              </Link>
            </section>
          )}

          {step === 3 && (
            <section aria-label='getting paid'>
              <h2 id='poidh-walkthrough-title' className={styles.title}>getting paid.</h2>
              <p className={styles.description}>
                The reward is already held onchain, so once your claim wins, you don't have to chase anyone down for payment. Here's how it works.
              </p>
              <div className={`${styles.stepsList} ${styles.payoutSteps}`}>
                <div><span className={styles.stepEmoji}>🏅</span><p><strong>1. a winner is selected</strong><span>The bounty creator reviews the claims and chooses a winner. If they're the only contributor, they can accept the claim right away.</span></p></div>
                <div><span className={styles.stepEmoji}>🗳️</span><p><strong>2. contributors vote (if applicable)</strong><span>When multiple people fund a bounty, the creator nominates a claim and contributors have 48 hours to vote. Their votes are weighted by how much they contributed.</span></p></div>
                <div><span className={styles.stepEmoji}>💸</span><p><strong>3. claim your payout</strong><span>Once the claim is accepted or the vote approves it, the winner can withdraw their ETH from their poidh profile. A 2.5% protocol fee applies.</span></p></div>
              </div>
            </section>
          )}
        </div>

        {step === 3 && (
          <div className={styles.docsFooter}>
            <a href='https://docs.poidh.xyz/' target='_blank' rel='noopener noreferrer' className={styles.primaryLink}>
              read the poidh docs ↗
            </a>
          </div>
        )}

        <nav className={styles.navigation} aria-label='walkthrough pages'>
          <button
            type='button'
            onClick={() => setSafeStep(step - 1)}
            disabled={step === 0}
            aria-label='previous screen'
            className={styles.navArrow}
          >
            ←
          </button>
          <div className={styles.dots}>
            {Array.from({ length: TOTAL_STEPS }, (_, index) => (
              <button
                key={index}
                type='button'
                onClick={() => setSafeStep(index)}
                className={index === step ? styles.activeDot : styles.dot}
                aria-label={`screen ${index + 1} of ${TOTAL_STEPS}`}
                aria-current={index === step ? 'step' : undefined}
              />
            ))}
          </div>
          <button
            type='button'
            onClick={() => (step === TOTAL_STEPS - 1 ? onClose() : setSafeStep(step + 1))}
            aria-label={step === TOTAL_STEPS - 1 ? 'finish walkthrough' : 'next screen'}
            className={styles.navArrow}
          >
            {step === TOTAL_STEPS - 1 ? '✓' : '→'}
          </button>
        </nav>
        <p className={styles.pageCount}>{step + 1} / {TOTAL_STEPS}</p>
      </div>
    </Dialog>
  );
}

/** One-time introduction, mounted only by the homepage layout. */
export default function WelcomeToPoidh() {
  const [introOpen, setIntroOpen] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(SEEN_KEY) === 'true') return;
    } catch {
      // Continue normally when localStorage isn't available.
    }
    const timeout = window.setTimeout(() => {
      try {
        if (window.localStorage.getItem(SEEN_KEY) === 'true') return;
      } catch {
        // Continue normally when localStorage isn't available.
      }
      setIntroOpen(true);
    }, 650);
    return () => window.clearTimeout(timeout);
  }, []);

  return introOpen ? <PoidhIntroModal onClose={() => setIntroOpen(false)} /> : null;
}
