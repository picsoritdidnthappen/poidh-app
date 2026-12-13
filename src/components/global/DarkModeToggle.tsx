'use client';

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

function SnowflakeIcon({ size = 24 }: { size?: number }) {
  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      fill='none'
      width={size}
      height={size}
      viewBox='0 0 24 24'
      strokeWidth={1.5}
      stroke='currentColor'
      aria-hidden='true'
    >
      <path
        strokeLinecap='round'
        strokeLinejoin='round'
        d='M12 2.5v19M3.8 7.25l16.4 9.5M3.8 16.75l16.4-9.5M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5M3.5 10.5l3.4-1-.9-3.400M20.5 13.5l-3.4 1 .9 3.400M6 18l.9-3.500-3.4-1M18 6l-.9 3.5 3.4 1'
      />
    </svg>
  );
}

export default function DarkModeToggle() {
  const { theme, toggleTheme } = useTheme();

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
    <button
      type='button'
      title={label}
      onClick={toggleTheme}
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
        <SnowflakeIcon />
      ) : (
        <SunIcon />
      )}
    </button>
  );
}
