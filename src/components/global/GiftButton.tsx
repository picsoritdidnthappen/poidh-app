'use client';

import { useId } from 'react';

/**
 * Christmas variation of the joystick "create" button: a wrapped gift.
 * Both states are always in the DOM; globals.css shows them only under
 * html.christmas and swaps closed/open on hover, like the joystick does.
 */
export default function GiftButton({
  hideShadow = false,
  pressable = true,
}: {
  hideShadow?: boolean;
  pressable?: boolean;
}) {
  return (
    <>
      <GiftArt hideShadow={hideShadow} />
      {pressable && <GiftArt hideShadow={hideShadow} open />}
    </>
  );
}

function GiftArt({
  hideShadow,
  open = false,
}: {
  hideShadow: boolean;
  open?: boolean;
}) {
  const id = useId();
  const paint = (name: string) => `url(#${id}-${name})`;

  return (
    <svg
      className={open ? 'press gift' : 'normal gift'}
      width='125'
      height='125'
      viewBox='0 0 157 157'
      fill='none'
      aria-hidden='true'
      xmlns='http://www.w3.org/2000/svg'
    >
      <defs>
        <radialGradient id={`${id}-halo`} cx='0.5' cy='0.5' r='0.5'>
          <stop offset='0.55' stopColor='#ffffff' stopOpacity='0.22' />
          <stop offset='1' stopColor='#f6c453' stopOpacity='0.28' />
        </radialGradient>
        <linearGradient id={`${id}-box`} x1='0' y1='0' x2='0' y2='1'>
          <stop stopColor='#e63950' />
          <stop offset='1' stopColor='#9d1224' />
        </linearGradient>
        <linearGradient id={`${id}-lid`} x1='0' y1='0' x2='0' y2='1'>
          <stop stopColor='#f4566a' />
          <stop offset='1' stopColor='#c4182d' />
        </linearGradient>
        <linearGradient id={`${id}-ribbon`} x1='0' y1='0' x2='0' y2='1'>
          <stop stopColor='#3fbf74' />
          <stop offset='1' stopColor='#176b40' />
        </linearGradient>
        <radialGradient id={`${id}-glow`} cx='0.5' cy='1' r='1'>
          <stop stopColor='#ffe9a8' stopOpacity='0.95' />
          <stop offset='1' stopColor='#ffe9a8' stopOpacity='0' />
        </radialGradient>
      </defs>

      {!hideShadow && (
        <circle cx='78.5' cy='78.5' r='68' fill={paint('halo')} />
      )}
      <circle
        cx='78.5'
        cy='78.5'
        r='57'
        fill='#0c3024'
        fillOpacity='0.55'
        stroke='#ffffff'
        strokeOpacity='0.55'
        strokeWidth='1.5'
      />
      <ellipse
        cx='78.5'
        cy='121'
        rx='36'
        ry='5'
        fill='#000000'
        fillOpacity='0.35'
      />

      <g className='gift-box'>
        {open && (
          <path d='M46 76 L32 34 L125 34 L111 76 Z' fill={paint('glow')} />
        )}

        <rect
          x='44'
          y='74'
          width='69'
          height='47'
          rx='6'
          fill={paint('box')}
          stroke='#6d0c19'
          strokeWidth='1.5'
        />
        <rect x='71' y='74' width='15' height='47' fill={paint('ribbon')} />

        <g transform={open ? 'translate(1 -15) rotate(-8 78.5 68)' : undefined}>
          <rect
            x='38'
            y='62'
            width='81'
            height='17'
            rx='5'
            fill={paint('lid')}
            stroke='#6d0c19'
            strokeWidth='1.5'
          />
          <rect x='71' y='62' width='15' height='17' fill={paint('ribbon')} />
          {/* snow resting on the lid */}
          <path
            d='M39 67c0-4 3-6 7-5.5 3-3 9-3 12-.5 4-2 9-1 11 1h19c3-2 8-3 12-1 3-2.500 9-2 12 .5 4-.5 6 2 6 5-2 2-5 2-6 0-1 4-6 4-7 0-3 2-7 2-9-.5-2 1.500-5 1.500-7 0H69c-1 5-7 5-8 0-3 2-8 2-10-.5-1.500 3-6 3-7 0-2 1.500-4 1.500-5 1Z'
            fill='#ffffff'
          />
          <path
            d='M78.5 61C70 45 52 42 52.5 52.5 53 61 68 63 78.5 61Z'
            fill={paint('ribbon')}
            stroke='#0f4d2d'
            strokeWidth='1.5'
          />
          <path
            d='M78.5 61C87 45 105 42 104.5 52.5 104 61 89 63 78.5 61Z'
            fill={paint('ribbon')}
            stroke='#0f4d2d'
            strokeWidth='1.5'
          />
          <path
            d='M75 57c-5-6-13-8-15-5m22 5c5-6 13-8 15-5'
            stroke='#a7efc4'
            strokeWidth='1.5'
            strokeLinecap='round'
          />
          <circle
            cx='78.5'
            cy='59.5'
            r='6.5'
            fill='#2f9e62'
            stroke='#0f4d2d'
            strokeWidth='1.5'
          />
        </g>

        {open && (
          <g fill='#ffd66b' stroke='#ffffff' strokeWidth='0.6'>
            <path d='M38 40l2.500 5.500 5.500 2.500-5.500 2.500-2.500 5.500-2.500-5.500-5.500-2.500 5.500-2.500Z' />
            <path d='M121 46l2 4 4 2-4 2-2 4-2-4-4-2 4-2Z' />
            <path d='M100 23l1.800 3.600 3.600 1.800-3.600 1.800-1.800 3.600-1.800-3.600-3.600-1.800 3.600-1.800Z' />
          </g>
        )}
      </g>
    </svg>
  );
}
