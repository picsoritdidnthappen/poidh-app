'use client';

import { useEffect, useState } from 'react';
import { playChristmasSound, setChristmasMusic } from './ChristmasSound';
import { Snowflake, Volume2, VolumeX } from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';

function SunIcon({ size = 24 }: { size?: number }) {
  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      fill='none'
      width={size}
      height={size}
      viewBox='0 0 24 24'
      strokeWidth={1.5}
      stroke='currentColor'
    >
      <path
        strokeLinecap='round'
        strokeLinejoin='round'
        d='M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z'
      />
    </svg>
  );
}

function MoonIcon({ size = 24 }: { size?: number }) {
  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      fill='none'
      width={size}
      height={size}
      viewBox='0 0 24 24'
      strokeWidth={1.5}
      stroke='currentColor'
    >
      <path
        strokeLinecap='round'
        strokeLinejoin='round'
        d='M21.752 15.002A9.72 9.72 0 0 1 18 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0 0 3 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 0 0 9.002-5.998Z'
      />
    </svg>
  );
}

export default function DarkModeToggle() {
  const { theme, toggleTheme } = useTheme();
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    try {
      setMuted(localStorage.getItem('poidh-christmas-muted') === 'true');
    } catch {}
  }, []);
  useEffect(() => {
    if (theme !== 'christmas' || muted) {
      setChristmasMusic(false);
      return;
    }
    const start = () => setChristmasMusic(true);
    document.addEventListener('pointerdown', start, { once: true });
    document.addEventListener('keydown', start, { once: true });
    return () => {
      document.removeEventListener('pointerdown', start);
      document.removeEventListener('keydown', start);
      setChristmasMusic(false);
    };
  }, [theme, muted]);

  const nextTheme =
    theme === 'light'
      ? 'night'
      : theme === 'dark'
      ? 'cyber'
      : theme === 'cyber'
      ? 'christmas'
      : 'day';
  const label = `switch to ${nextTheme} mode`;

  return (
    <>
      <button
        type='button'
        title={label}
        onClick={() => {
          if (theme === 'cyber' && !muted) {
            playChristmasSound('bells');
            setChristmasMusic(true);
          }
          if (theme === 'christmas') setChristmasMusic(false);
          toggleTheme();
        }}
        className='rounded-lg backdrop-blur-sm bg-white/30 h-10 w-10 flex items-center justify-center mr-2 hover:bg-white/20 transition-colors'
        aria-label={label}
      >
        {theme === 'light' ? (
          <MoonIcon />
        ) : theme === 'dark' ? (
          <span aria-hidden='true' className='font-mono text-lg'>
            &gt;_
          </span>
        ) : theme === 'cyber' ? (
          <Snowflake size={24} strokeWidth={1.5} />
        ) : (
          <SunIcon />
        )}
      </button>
      {theme === 'christmas' && (
        <button
          type='button'
          aria-label={muted ? 'enable Christmas music' : 'mute Christmas music'}
          aria-pressed={!muted}
          className='rounded-lg bg-white/20 h-10 w-10 flex items-center justify-center mr-2'
          onClick={() => {
            const next = !muted;
            setMuted(next);
            try {
              localStorage.setItem('poidh-christmas-muted', String(next));
            } catch {}
            setChristmasMusic(!next);
          }}
        >
          {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
        </button>
      )}
    </>
  );
}
