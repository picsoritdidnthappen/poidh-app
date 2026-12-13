'use client';

import { useId } from 'react';

const SNOW = [
  [52, 52],
  [66, 38],
  [96, 42],
  [108, 62],
  [48, 76],
  [84, 30],
  [112, 82],
  [60, 66],
  [98, 70],
];

/** Christmas variation of the create button: a snow globe that shakes on hover. */
export default function SnowGlobeButton({
  hideShadow = false,
  pressable = true,
}: {
  hideShadow?: boolean;
  pressable?: boolean;
}) {
  const id = useId();
  return (
    <svg
      className={pressable ? 'globe shakeable' : 'globe'}
      width='125'
      height='125'
      viewBox='0 0 157 157'
      aria-hidden='true'
    >
      <defs>
        <radialGradient id={`${id}-sky`} cx='0.4' cy='0.35' r='0.7'>
          <stop stopColor='#2c6e8f' />
          <stop offset='1' stopColor='#0b2233' />
        </radialGradient>
        <clipPath id={`${id}-clip`}>
          <circle cx='78.5' cy='68' r='50' />
        </clipPath>
      </defs>
      {!hideShadow && (
        <circle cx='78.5' cy='78.5' r='74' fill='#ffd66b' opacity='0.16' />
      )}
      <g className='globe-body'>
        <circle
          cx='78.5'
          cy='68'
          r='52'
          fill={`url(#${id}-sky)`}
          stroke='#e8f6ff'
          strokeWidth='3'
        />
        <g clipPath={`url(#${id}-clip)`}>
          <path d='M20 102q30-18 60-6t60-4v40H20z' fill='#fff' />
          <path d='M54 98l13-28 13 28zM58 84l9-22 9 22z' fill='#2f9e62' />
          <rect x='82' y='79' width='28' height='22' rx='2' fill='#d62839' />
          <path d='M93 79h6v22h-6z' fill='#ffd66b' />
          <path d='M96 79c-14-2-14-15 0-3 14-12 14 1 0 3z' fill='#ffd66b' />
          <g className='globe-snow' fill='#fff'>
            {SNOW.map(([x, y]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r='2.2' />
            ))}
          </g>
        </g>
        <path
          d='M42 58q5-24 30-31'
          fill='none'
          stroke='#fff'
          strokeWidth='4'
          strokeLinecap='round'
          opacity='0.6'
        />
        <path
          d='M38 111h81l9 28H29z'
          fill='#b81e31'
          stroke='#ffd66b'
          strokeWidth='2.5'
          strokeLinejoin='round'
        />
        <path
          d='M35 123h87'
          stroke='#ffd66b'
          strokeWidth='4'
          strokeDasharray='2 8'
          strokeLinecap='round'
        />
      </g>
    </svg>
  );
}
