'use client';

/**
 * Pure-CSS/CSS-animation snowfall overlay for the xmas theme.
 * No external assets, scripts or network requests. The overlay never
 * captures pointer events, and the whole layer is hidden under
 * prefers-reduced-motion (see globals.css).
 */

type Flake = {
  // horizontal start position in vw
  left: number;
  // px size of the flake
  size: number;
  // seconds for one full fall
  duration: number;
  // negative delay so flakes are already mid-fall on mount
  delay: number;
  // drift in px while falling
  drift: number;
  opacity: number;
};

// Static layout data keeps the server and client markup identical.
const FLAKES: Flake[] = [
  { left: 4, size: 18, duration: 17, delay: -2, drift: 46, opacity: 0.55 },
  { left: 11, size: 12, duration: 24, delay: -13, drift: -38, opacity: 0.4 },
  { left: 18, size: 22, duration: 14, delay: -6, drift: 62, opacity: 0.6 },
  { left: 26, size: 10, duration: 26, delay: -20, drift: -30, opacity: 0.35 },
  { left: 33, size: 16, duration: 19, delay: -9, drift: 40, opacity: 0.5 },
  { left: 41, size: 24, duration: 13, delay: -3, drift: 70, opacity: 0.55 },
  { left: 49, size: 11, duration: 25, delay: -16, drift: -44, opacity: 0.35 },
  { left: 56, size: 18, duration: 16, delay: -11, drift: 52, opacity: 0.5 },
  { left: 64, size: 13, duration: 22, delay: -18, drift: -34, opacity: 0.4 },
  { left: 71, size: 20, duration: 15, delay: -5, drift: 58, opacity: 0.55 },
  { left: 78, size: 10, duration: 27, delay: -23, drift: -28, opacity: 0.35 },
  { left: 85, size: 16, duration: 18, delay: -8, drift: 42, opacity: 0.5 },
  { left: 92, size: 21, duration: 14, delay: -4, drift: 64, opacity: 0.6 },
  { left: 97, size: 12, duration: 23, delay: -15, drift: -36, opacity: 0.4 },
  { left: 8, size: 9, duration: 30, delay: -26, drift: 24, opacity: 0.3 },
  { left: 60, size: 9, duration: 28, delay: -21, drift: -22, opacity: 0.3 },
];

function Snowflake({ size }: { size: number }) {
  return (
    <svg
      viewBox='0 0 24 24'
      width={size}
      height={size}
      fill='none'
      stroke='white'
      strokeWidth={1.4}
      strokeLinecap='round'
      aria-hidden='true'
    >
      <path d='M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7' />
      <path d='M12 5.5 9.8 3.3M12 5.5l2.2-2.2M12 18.5l-2.2 2.2M12 18.5l2.2 2.2' />
      <path d='M6.2 10.2 3.3 9.4M6.2 10.2l-.8-2.9M17.8 13.8l2.9.8M17.8 13.8l.8 2.9' />
      <path d='M6.2 13.8l-.8 2.9M6.2 13.8l-2.9.8M17.8 10.2l.8-2.9M17.8 10.2l2.9-.8' />
    </svg>
  );
}

export default function Snowfall() {
  return (
    <div className='xmas-snowfall' aria-hidden='true'>
      {FLAKES.map((flake, index) => (
        <span
          key={index}
          className='xmas-snowflake'
          style={{
            left: `${flake.left}vw`,
            width: `${flake.size}px`,
            height: `${flake.size}px`,
            opacity: flake.opacity,
            animationDuration: `${flake.duration}s`,
            animationDelay: `${flake.delay}s`,
            ['--xmas-drift' as string]: `${flake.drift}px`,
          }}
        >
          <Snowflake size={flake.size} />
        </span>
      ))}
    </div>
  );
}
