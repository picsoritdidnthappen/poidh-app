'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Dialog } from '@mui/material';

import FormBounty from '@/components/bounty/FormBounty';
import { trpc } from '@/trpc/client';
import { chains } from '@/utils/config';
import styles from './WelcomeToPoidh.module.css';

const SEEN_KEY = 'poidh:welcome-intro:v1';

const EXAMPLES = [
  {
    emoji: '📸',
    title: 'take a photo of something interesting in your city',
    href: '/arbitrum/bounty/341',
  },
  {
    emoji: '📊',
    title: 'create a fun data visualization',
    href: '/base/bounty/1570',
  },
  {
    emoji: '🎨',
    title: 'design a logo or poster',
    href: '/base/bounty/1510',
  },
  {
    emoji: '🔎',
    title: 'research an interesting question',
    href: '/base/bounty/1544',
  },
  {
    emoji: '🌱',
    title: 'fund public goods in your community',
    href: '/base/bounty/1140',
  },
] as const;

export default function WelcomeToPoidh() {
  const [introOpen, setIntroOpen] = useState(false);
  const [examplesOpen, setExamplesOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  // Reuse the same ETH/USD query as the existing bounty creation form.
  const priceQuery = trpc.web3.fetchPrice.useQuery(
    { currency: chains.base.currency },
    {
      enabled: introOpen,
      staleTime: 5 * 60 * 1000,
      refetchInterval: introOpen ? 5 * 60 * 1000 : false,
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

  useEffect(() => {
    let hasSeenIntro = false;
    try {
      hasSeenIntro = window.localStorage.getItem(SEEN_KEY) === 'true';
    } catch {
      // Some browsers disallow localStorage. The intro still works.
    }

    if (hasSeenIntro) return;

    const timeout = window.setTimeout(() => setIntroOpen(true), 650);
    return () => window.clearTimeout(timeout);
  }, []);

  function markSeen() {
    try {
      window.localStorage.setItem(SEEN_KEY, 'true');
    } catch {
      // A storage error should never prevent someone from using poidh.
    }
  }

  function closeIntro() {
    setIntroOpen(false);
    markSeen();
  }

  function openIntro() {
    setExamplesOpen(false);
    setIntroOpen(true);
  }

  function openBountyForm() {
    closeIntro();
    // This opens the existing form. No wallet or transaction action occurs here.
    setCreateOpen(true);
  }

  return (
    <>
      {/* Small, permanent way for returning visitors to see the intro again. */}
      <div className={styles.revisitRow}>
        <button type='button' onClick={openIntro} className={styles.revisit}>
          ✨ intro to poidh
        </button>
      </div>

      <Dialog
        open={introOpen}
        onClose={closeIntro}
        maxWidth={false}
        aria-labelledby='poidh-intro-title'
        PaperProps={{ className: styles.paper }}
      >
        <div className={styles.inner}>
          <div className={styles.topbar}>
            <span className={styles.eyebrow}>👋 welcome to poidh</span>
            <button
              type='button'
              onClick={closeIntro}
              className={styles.close}
              aria-label='close intro to poidh'
            >
              ×
            </button>
          </div>

          <h2 id='poidh-intro-title' className={styles.title}>
            competition for anything.
          </h2>

          <p className={styles.description}>
            Post a bounty for as little as{' '}
            <strong className={styles.reward}>
              0.001 ETH
              {smallBountyUsd ? ` (${smallBountyUsd})` : ''}
            </strong>{' '}
            and let humans and AI agents compete to complete your task.
          </p>

          <p className={styles.tagline}>
            The winning claim earns the reward. Pics or it didn't happen.
          </p>

          <button
            type='button'
            onClick={openBountyForm}
            className={styles.primary}
          >
            create your first bounty
          </button>

          <button
            type='button'
            className={styles.disclosure}
            aria-expanded={examplesOpen}
            aria-controls='poidh-intro-examples'
            onClick={() => setExamplesOpen((value) => !value)}
          >
            <span>or see some examples</span>
            <span aria-hidden='true'>{examplesOpen ? '⌃' : '⌄'}</span>
          </button>

          {examplesOpen && (
            <div id='poidh-intro-examples' className={styles.examples}>
              <p className={styles.examplesCaption}>
                here are five things you can create a bounty for:
              </p>
              <ul className={styles.examplesList}>
                {EXAMPLES.map((example) => (
                  <li key={example.href}>
                    <Link
                      href={example.href}
                      className={styles.exampleLink}
                      onClick={closeIntro}
                    >
                      <span className={styles.exampleEmoji} aria-hidden='true'>
                        {example.emoji}
                      </span>
                      <span>{example.title}</span>
                      <span className={styles.arrow} aria-hidden='true'>↗</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <p className={styles.relaunchHint}>
                <strong>like what you see?</strong> visit a bounty page and
                click <strong>🚀 relaunch</strong> to run it yourself or
                customize the template.
              </p>
            </div>
          )}
        </div>
      </Dialog>

      {createOpen && (
        <FormBounty open={createOpen} onClose={() => setCreateOpen(false)} />
      )}
    </>
  );
}
