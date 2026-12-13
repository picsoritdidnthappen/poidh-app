'use client';

import { useId } from 'react';
import { useTheme } from '@/context/ThemeContext';

/* Christmas mode replaces the floating joystick with a gift box. */
function ChristmasGameButton({ hideShadow = false }: { hideShadow?: boolean }) {
  const normalId = useId();
  const pressedId = useId();

  const gift = (id: string, pressed: boolean) => (
    <svg
      className={pressed ? 'press' : 'normal'}
      width='125'
      height='125'
      viewBox='0 0 157 157'
      fill='none'
      xmlns='http://www.w3.org/2000/svg'
      aria-hidden='true'
    >
      <defs>
        <linearGradient id={`${id}-body`} x1='79' y1='80' x2='79' y2='124'>
          <stop stopColor='#2a9d5c' />
          <stop offset='1' stopColor='#0d5a30' />
        </linearGradient>
        <linearGradient id={`${id}-lid`} x1='79' y1='62' x2='79' y2='84'>
          <stop stopColor='#e63946' />
          <stop offset='1' stopColor='#a51d28' />
        </linearGradient>
        <filter
          id={`${id}-shadow`}
          x='15'
          y='25'
          width='128'
          height='116'
          filterUnits='userSpaceOnUse'
        >
          <feDropShadow
            dx='0'
            dy='6'
            stdDeviation='6'
            floodColor='#02150c'
            floodOpacity='0.45'
          />
        </filter>
      </defs>
      <ellipse
        cx='79'
        cy={pressed ? 136 : 134}
        rx='44'
        ry='7'
        fill='#02150c'
        fillOpacity='0.35'
      />
      <g
        filter={hideShadow ? undefined : `url(#${id}-shadow)`}
        transform={pressed ? 'translate(0 3)' : undefined}
      >
        {/* box body */}
        <rect
          x='46'
          y='80'
          width='66'
          height='44'
          rx='5'
          fill={`url(#${id}-body)`}
        />
        <rect
          x='46.5'
          y='80.5'
          width='65'
          height='43'
          rx='4.5'
          stroke='#0a4426'
        />
        {/* vertical ribbon on the body */}
        <rect x='72' y='80' width='14' height='44' fill='#e63946' />
        <rect
          x='74.5'
          y='80'
          width='3'
          height='44'
          fill='#ff818a'
          opacity='0.45'
        />
        {/* lid */}
        <rect
          x='39'
          y='62'
          width='80'
          height='22'
          rx='5'
          fill={`url(#${id}-lid)`}
        />
        <rect
          x='39.5'
          y='62.5'
          width='79'
          height='21'
          rx='4.5'
          stroke='#7d1219'
        />
        {/* ribbon on the lid */}
        <rect x='72' y='62' width='14' height='22' fill='#fff7e6' />
        {/* bow */}
        <path
          d='M78 61c-2-7-9-15-16-12-6 3-1 12 9 14l7-2Z'
          fill='#e63946'
          stroke='#8f1d22'
          strokeWidth='1'
        />
        <path
          d='M80 61c2-7 9-15 16-12 6 3 1 12-9 14l-7-2Z'
          fill='#e63946'
          stroke='#8f1d22'
          strokeWidth='1'
        />
        <circle cx='79' cy='62' r='5.2' fill='#fff7e6' stroke='#8f1d22' />
        {/* gold sparkles */}
        <circle cx='50' cy='52' r='1.7' fill='#f4c95d' />
        <circle cx='108' cy='70' r='1.3' fill='#f4c95d' />
        <circle cx='101' cy='45' r='1' fill='#fff7e6' opacity='0.85' />
        <circle cx='58' cy='38' r='1' fill='#fff7e6' opacity='0.7' />
      </g>
    </svg>
  );

  return (
    <div className='flex justify-center items-center'>
      {gift(normalId, false)}
      {gift(pressedId, true)}
    </div>
  );
}

export default function GameButton({
  hideShadow: hideGradient = false,
}: {
  hideShadow?: boolean;
}) {
  const { theme } = useTheme();
  const isCyber = theme === 'cyber';
  const normalId = useId();
  const pressedId = useId();

  if (theme === 'christmas') {
    return <ChristmasGameButton hideShadow={hideGradient} />;
  }

  return (
    <div className='flex justify-center items-center'>
      <svg
        className='normal'
        width='125'
        height='125'
        viewBox='0 0 157 157'
        fill='none'
        xmlns='http://www.w3.org/2000/svg'
      >
        <g filter={hideGradient ? undefined : `url(#${normalId}-filter0_dd)`}>
          {!hideGradient && (
            <>
              <circle
                cx='79'
                cy='79.5'
                r='58'
                fill='var(--cyber-accent-soft, #E2EFFB)'
                filter={`url(#${normalId}-bgShadow)`}
              />
              <rect
                x='16.5'
                y='17'
                width='125'
                height='125'
                rx='62.5'
                fill='var(--cyber-accent-soft, #E2EFFB)'
                fillOpacity='0.5'
              />
              <rect
                x='16.9687'
                y='17.4687'
                width='124.062'
                height='124.062'
                rx='62.0312'
                stroke='var(--cyber-accent, #D1ECFF)'
                strokeWidth='0.9375'
              />
            </>
          )}
          <g filter={`url(#${normalId}-filter1_iii)`}>
            <circle
              cx='79'
              cy='79.5'
              r='54.5'
              fill={`url(#${normalId}-paint0_linear)`}
            />
          </g>
          <circle
            cx='79'
            cy='79.5'
            r='54.6576'
            stroke={`url(#${normalId}-paint1_linear)`}
            strokeOpacity='0.6'
            strokeWidth='0.315131'
          />
          <g filter={`url(#${normalId}-filter2_ddii)`}>
            <circle
              cx='79.0002'
              cy='79.5003'
              r='46.0808'
              fill={`url(#${normalId}-paint2_linear)`}
            />
          </g>
          <g filter={`url(#${normalId}-filter3_i)`}>
            <ellipse
              cx='78.9997'
              cy='79.5'
              rx='39.0515'
              ry='39.0515'
              fill={`url(#${normalId}-paint3_linear)`}
            />
          </g>
        </g>
        <defs>
          <filter id={`${normalId}-bgShadow`}>
            <feGaussianBlur in='SourceGraphic' stdDeviation='5' />
          </filter>
          <filter
            id={`${normalId}-filter0_dd`}
            x='0.25'
            y='0.75'
            width='156.25'
            height='156.25'
            filterUnits='userSpaceOnUse'
            colorInterpolationFilters='sRGB'
          >
            <feFlood floodOpacity='0' result='BackgroundImageFix' />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='4.375' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.258824 0 0 0 0 0.843137 0 0 0 0 0.482353 0 0 0 0.5 0'
                  : '0 0 0 0 0.362061 0 0 0 0 0.598517 0 0 0 0 0.825879 0 0 0 0.5 0'
              }
            />
            <feBlend
              mode='normal'
              in2='BackgroundImageFix'
              result='effect1_dropShadow_615_3757'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='5' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.631373 0 0 0 0 0.956863 0 0 0 0 0.737255 0 0 0 0.5 0'
                  : '0 0 0 0 0.818424 0 0 0 0 0.9251 0 0 0 0 1 0 0 0 0.5 0'
              }
            />
            <feBlend
              mode='normal'
              in2='effect1_dropShadow_615_3757'
              result='effect2_dropShadow_615_3757'
            />
            <feBlend
              mode='normal'
              in='SourceGraphic'
              in2='effect2_dropShadow_615_3757'
              result='shape'
            />
          </filter>
          <filter
            id={`${normalId}-filter1_iii`}
            x='24.1851'
            y='24.6848'
            width='109.63'
            height='110.261'
            filterUnits='userSpaceOnUse'
            colorInterpolationFilters='sRGB'
          >
            <feFlood floodOpacity='0' result='BackgroundImageFix' />
            <feBlend
              mode='normal'
              in='SourceGraphic'
              in2='BackgroundImageFix'
              result='shape'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feMorphology
              radius='0.315131'
              operator='erode'
              in='SourceAlpha'
              result='effect1_innerShadow_615_3757'
            />
            <feGaussianBlur stdDeviation='0.315131' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.12549 0 0 0 0 0.588235 0 0 0 0 0.301961 0 0 0 1 0'
                  : '0 0 0 0 0.608057 0 0 0 0 0.154864 0 0 0 0 0.157715 0 0 0 1 0'
              }
            />
            <feBlend
              mode='normal'
              in2='shape'
              result='effect1_innerShadow_615_3757'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='0.157566' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.12549 0 0 0 0 0.588235 0 0 0 0 0.301961 0 0 0 1 0'
                  : '0 0 0 0 0.972549 0 0 0 0 0.592157 0 0 0 0 0.596078 0 0 0 1 0'
              }
            />
            <feBlend
              mode='normal'
              in2='effect1_innerShadow_615_3757'
              result='effect2_innerShadow_615_3757'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feMorphology
              radius='0.315131'
              operator='erode'
              in='SourceAlpha'
              result='effect3_innerShadow_615_3757'
            />
            <feGaussianBlur stdDeviation='0.315131' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.12549 0 0 0 0 0.588235 0 0 0 0 0.301961 0 0 0 1 0'
                  : '0 0 0 0 0.847059 0 0 0 0 0.223529 0 0 0 0 0.227451 0 0 0 1 0'
              }
            />
            <feBlend
              mode='normal'
              in2='effect2_innerShadow_615_3757'
              result='effect3_innerShadow_615_3757'
            />
          </filter>
          <filter
            id={`${normalId}-filter2_ddii`}
            x='12.751'
            y='22.0748'
            width='132.498'
            height='132.498'
            filterUnits='userSpaceOnUse'
            colorInterpolationFilters='sRGB'
          >
            <feFlood floodOpacity='0' result='BackgroundImageFix' />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='10.0842' />
            <feComposite in2='hardAlpha' operator='out' />
            <feColorMatrix
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.4 0'
            />
            <feBlend
              mode='normal'
              in2='BackgroundImageFix'
              result='effect1_dropShadow_615_3757'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='0.630263' />
            <feComposite in2='hardAlpha' operator='out' />
            <feColorMatrix
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.25 0'
            />
            <feBlend
              mode='normal'
              in2='effect1_dropShadow_615_3757'
              result='effect2_dropShadow_615_3757'
            />
            <feBlend
              mode='normal'
              in='SourceGraphic'
              in2='effect2_dropShadow_615_3757'
              result='shape'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='0.157566' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.631373 0 0 0 0 0.956863 0 0 0 0 0.737255 0 0 0 0.37 0'
                  : '0 0 0 0 0.929167 0 0 0 0 0.937667 0 0 0 0 1 0 0 0 0.37 0'
              }
            />
            <feBlend
              mode='normal'
              in2='shape'
              result='effect3_innerShadow_615_3757'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='0.315131' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.631373 0 0 0 0 0.956863 0 0 0 0 0.737255 0 0 0 0.2 0'
                  : '0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.2 0'
              }
            />
            <feBlend
              mode='normal'
              in2='effect3_innerShadow_615_3757'
              result='effect4_innerShadow_615_3757'
            />
          </filter>
          <filter
            id={`${normalId}-filter3_i`}
            x='39.9482'
            y='40.1334'
            width='78.103'
            height='78.4182'
            filterUnits='userSpaceOnUse'
            colorInterpolationFilters='sRGB'
          >
            <feFlood floodOpacity='0' result='BackgroundImageFix' />
            <feBlend
              mode='normal'
              in='SourceGraphic'
              in2='BackgroundImageFix'
              result='shape'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='0.157566' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.631373 0 0 0 0 0.956863 0 0 0 0 0.737255 0 0 0 0.17 0'
                  : '0 0 0 0 0.929167 0 0 0 0 0.937667 0 0 0 0 1 0 0 0 0.17 0'
              }
            />
            <feBlend
              mode='normal'
              in2='shape'
              result='effect1_innerShadow_615_3757'
            />
          </filter>
          <linearGradient
            id={`${normalId}-paint0_linear`}
            x1='79'
            y1='25'
            x2='79'
            y2='134'
            gradientUnits='userSpaceOnUse'
          >
            <stop stopColor='var(--cyber-accent, #F15E5F)' />
            <stop offset='1' stopColor='var(--cyber-accent-deep, #D8393A)' />
          </linearGradient>
          <linearGradient
            id={`${normalId}-paint1_linear`}
            x1='79'
            y1='25'
            x2='79'
            y2='134'
            gradientUnits='userSpaceOnUse'
          >
            <stop stopColor='var(--cyber-accent-soft, white)' />
            <stop offset='1' stopColor='var(--cyber-accent, #F15E5F)' />
          </linearGradient>
          <linearGradient
            id={`${normalId}-paint2_linear`}
            x1='79.0002'
            y1='33.4196'
            x2='79.0002'
            y2='125.581'
            gradientUnits='userSpaceOnUse'
          >
            <stop stopColor='var(--cyber-accent, #F15E5F)' />
            <stop offset='1' stopColor='var(--cyber-accent-deep, #D8393A)' />
          </linearGradient>
          <linearGradient
            id={`${normalId}-paint3_linear`}
            x1='78.9997'
            y1='40.4485'
            x2='78.9997'
            y2='118.551'
            gradientUnits='userSpaceOnUse'
          >
            <stop stopColor='var(--cyber-accent-deep, #D8393A)' />
            <stop offset='0.226722' stopColor='var(--cyber-accent, #F15E5F)' />
            <stop offset='1' stopColor='var(--cyber-accent-soft, #F89798)' />
          </linearGradient>
        </defs>
      </svg>

      <svg
        className='press'
        width='125'
        height='125'
        viewBox='0 0 157 157'
        fill='none'
        xmlns='http://www.w3.org/2000/svg'
      >
        <g filter={`url(#${pressedId}-filter0_dd)`}>
          <circle
            cx='79'
            cy='79.5'
            r='58'
            fill='var(--cyber-accent-soft, #E2EFFB)'
            filter={`url(#${pressedId}-bgShadow)`}
          />
          <rect
            x='16.5'
            y='17'
            width='125'
            height='125'
            rx='62.5'
            fill='var(--cyber-accent-soft, #E2EFFB)'
            fillOpacity='0.5'
          />
          <rect
            x='16.9687'
            y='17.4687'
            width='124.062'
            height='124.062'
            rx='62.0312'
            stroke='var(--cyber-accent, #D1ECFF)'
            strokeWidth='0.9375'
          />
          <g filter={`url(#${pressedId}-filter1_iii)`}>
            <circle
              cx='79'
              cy='79.5'
              r='54.5'
              fill={`url(#${pressedId}-paint0_linear)`}
            />
          </g>
          <circle
            cx='79'
            cy='79.5'
            r='54.6576'
            stroke={`url(#${pressedId}-paint1_linear)`}
            strokeOpacity='0.6'
            strokeWidth='0.315131'
          />
          <g filter={`url(#${pressedId}-filter2_ddii)`}>
            <circle
              cx='79'
              cy='79.5003'
              r='46.0808'
              fill={`url(#${pressedId}-paint2_linear)`}
            />
          </g>
          <g filter={`url(#${pressedId}-filter3_i)`}>
            <circle
              cx='79'
              cy='79.5'
              r='39.0515'
              fill={`url(#${pressedId}-paint3_linear)`}
            />
          </g>
          <g filter={`url(#${pressedId}-filter4_i)`}>
            <path
              d='M53.4777 70.3474C55.1511 70.3474 56.2288 71.2644 56.2288 72.6731C56.2288 74.0722 55.1511 74.9798 53.4777 74.9798H52.5229V77.0597H50.5564V70.3474H53.4777ZM52.5229 73.4199H53.3264C53.8559 73.4199 54.2246 73.1647 54.2246 72.6731C54.2246 72.172 53.8653 71.9073 53.3264 71.9073H52.5229V73.4199ZM60.2508 77.211C58.1615 77.211 56.8474 75.859 56.8474 73.713C56.8474 71.548 58.1615 70.1961 60.2508 70.1961C62.3401 70.1961 63.6542 71.548 63.6542 73.713C63.6542 75.859 62.3401 77.211 60.2508 77.211ZM58.8516 73.713C58.8516 74.9515 59.3527 75.6511 60.2508 75.6511C61.1489 75.6511 61.65 74.9515 61.65 73.713C61.65 72.4651 61.1489 71.756 60.2508 71.756C59.3527 71.756 58.8516 72.4651 58.8516 73.713ZM64.3773 70.3474H66.3437V77.0597H64.3773V70.3474ZM69.9756 70.3474C72.2351 70.3474 73.502 71.5575 73.502 73.713C73.502 75.859 72.254 77.0597 70.0324 77.0597H67.4609V70.3474H69.9756ZM69.4273 75.4998H69.9756C71.0439 75.4998 71.5261 74.942 71.5261 73.7035C71.5261 72.4651 71.0439 71.9073 69.9756 71.9073H69.4273V75.4998ZM74.2282 77.0597V70.3474H76.1946V72.9094H78.0382V70.3474H80.0046V77.0597H78.0382V74.4599H76.1946V77.0597H74.2282Z'
              fill={`url(#${pressedId}-paint4_linear)`}
            />
          </g>
          <g filter={`url(#${pressedId}-filter5_iii)`}>
            <circle
              cx='79'
              cy='79.5'
              r='54.5'
              fill={`url(#${pressedId}-paint5_linear)`}
            />
          </g>
          <circle
            cx='79'
            cy='79.5'
            r='54.6576'
            stroke={`url(#${pressedId}-paint6_linear)`}
            strokeOpacity='0.6'
            strokeWidth='0.315131'
          />
          <g filter={`url(#${pressedId}-filter6_i)`}>
            <circle
              cx='79'
              cy='79.5'
              r='39.0515'
              fill={`url(#${pressedId}-paint7_linear)`}
            />
          </g>
          <circle
            cx='79'
            cy='79.5001'
            r='46.0808'
            fill={`url(#${pressedId}-paint8_linear)`}
          />
          <g filter={`url(#${pressedId}-filter7_i)`}>
            <ellipse
              cx='79.0001'
              cy='79.4999'
              rx='46.0808'
              ry='46.0808'
              transform='rotate(-180 79.0001 79.4999)'
              fill={`url(#${pressedId}-paint9_linear)`}
            />
          </g>
          <g filter={`url(#${pressedId}-filter8_i)`}>
            <circle
              cx='79'
              cy='79.5001'
              r='39.0515'
              fill={`url(#${pressedId}-paint10_linear)`}
            />
          </g>
        </g>
        <defs>
          <filter id={`${pressedId}-bgShadow`}>
            <feGaussianBlur in='SourceGraphic' stdDeviation='5' />
          </filter>
          <filter
            id={`${pressedId}-filter0_dd`}
            x='0.25'
            y='0.75'
            width='156.25'
            height='156.25'
            filterUnits='userSpaceOnUse'
            colorInterpolationFilters='sRGB'
          >
            <feFlood floodOpacity='0' result='BackgroundImageFix' />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='4.375' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.258824 0 0 0 0 0.843137 0 0 0 0 0.482353 0 0 0 0.5 0'
                  : '0 0 0 0 0.362061 0 0 0 0 0.598517 0 0 0 0 0.825879 0 0 0 0.5 0'
              }
            />
            <feBlend
              mode='normal'
              in2='BackgroundImageFix'
              result='effect1_dropShadow_513_1935'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='5' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.631373 0 0 0 0 0.956863 0 0 0 0 0.737255 0 0 0 0.5 0'
                  : '0 0 0 0 0.818424 0 0 0 0 0.9251 0 0 0 0 1 0 0 0 0.5 0'
              }
            />
            <feBlend
              mode='normal'
              in2='effect1_dropShadow_513_1935'
              result='effect2_dropShadow_513_1935'
            />
            <feBlend
              mode='normal'
              in='SourceGraphic'
              in2='effect2_dropShadow_513_1935'
              result='shape'
            />
          </filter>
          <filter
            id={`${pressedId}-filter1_iii`}
            x='24.1848'
            y='24.6848'
            width='109.63'
            height='110.261'
            filterUnits='userSpaceOnUse'
            colorInterpolationFilters='sRGB'
          >
            <feFlood floodOpacity='0' result='BackgroundImageFix' />
            <feBlend
              mode='normal'
              in='SourceGraphic'
              in2='BackgroundImageFix'
              result='shape'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feMorphology
              radius='0.315131'
              operator='erode'
              in='SourceAlpha'
              result='effect1_innerShadow_513_1935'
            />
            <feGaussianBlur stdDeviation='0.315131' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.12549 0 0 0 0 0.588235 0 0 0 0 0.301961 0 0 0 1 0'
                  : '0 0 0 0 0.608057 0 0 0 0 0.154864 0 0 0 0 0.157715 0 0 0 1 0'
              }
            />
            <feBlend
              mode='normal'
              in2='shape'
              result='effect1_innerShadow_513_1935'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='0.157566' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.12549 0 0 0 0 0.588235 0 0 0 0 0.301961 0 0 0 1 0'
                  : '0 0 0 0 0.972549 0 0 0 0 0.592157 0 0 0 0 0.596078 0 0 0 1 0'
              }
            />
            <feBlend
              mode='normal'
              in2='effect1_innerShadow_513_1935'
              result='effect2_innerShadow_513_1935'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feMorphology
              radius='0.315131'
              operator='erode'
              in='SourceAlpha'
              result='effect3_innerShadow_513_1935'
            />
            <feGaussianBlur stdDeviation='0.315131' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.12549 0 0 0 0 0.588235 0 0 0 0 0.301961 0 0 0 1 0'
                  : '0 0 0 0 0.847059 0 0 0 0 0.223529 0 0 0 0 0.227451 0 0 0 1 0'
              }
            />
            <feBlend
              mode='normal'
              in2='effect2_innerShadow_513_1935'
              result='effect3_innerShadow_513_1935'
            />
          </filter>
          <filter
            id={`${pressedId}-filter2_ddii`}
            x='12.7508'
            y='22.0748'
            width='132.498'
            height='132.498'
            filterUnits='userSpaceOnUse'
            colorInterpolationFilters='sRGB'
          >
            <feFlood floodOpacity='0' result='BackgroundImageFix' />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='10.0842' />
            <feComposite in2='hardAlpha' operator='out' />
            <feColorMatrix
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.4 0'
            />
            <feBlend
              mode='normal'
              in2='BackgroundImageFix'
              result='effect1_dropShadow_513_1935'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='0.630263' />
            <feComposite in2='hardAlpha' operator='out' />
            <feColorMatrix
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.25 0'
            />
            <feBlend
              mode='normal'
              in2='effect1_dropShadow_513_1935'
              result='effect2_dropShadow_513_1935'
            />
            <feBlend
              mode='normal'
              in='SourceGraphic'
              in2='effect2_dropShadow_513_1935'
              result='shape'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='0.157566' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.631373 0 0 0 0 0.956863 0 0 0 0 0.737255 0 0 0 0.37 0'
                  : '0 0 0 0 0.929167 0 0 0 0 0.937667 0 0 0 0 1 0 0 0 0.37 0'
              }
            />
            <feBlend
              mode='normal'
              in2='shape'
              result='effect3_innerShadow_513_1935'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='0.315131' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.631373 0 0 0 0 0.956863 0 0 0 0 0.737255 0 0 0 0.2 0'
                  : '0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.2 0'
              }
            />
            <feBlend
              mode='normal'
              in2='effect3_innerShadow_513_1935'
              result='effect4_innerShadow_513_1935'
            />
          </filter>
          <filter
            id={`${pressedId}-filter3_i`}
            x='39.9485'
            y='40.1334'
            width='78.103'
            height='78.4182'
            filterUnits='userSpaceOnUse'
            colorInterpolationFilters='sRGB'
          >
            <feFlood floodOpacity='0' result='BackgroundImageFix' />
            <feBlend
              mode='normal'
              in='SourceGraphic'
              in2='BackgroundImageFix'
              result='shape'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='0.157566' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.631373 0 0 0 0 0.956863 0 0 0 0 0.737255 0 0 0 0.17 0'
                  : '0 0 0 0 0.929167 0 0 0 0 0.937667 0 0 0 0 1 0 0 0 0.17 0'
              }
            />
            <feBlend
              mode='normal'
              in2='shape'
              result='effect1_innerShadow_513_1935'
            />
          </filter>
          <filter
            id={`${pressedId}-filter4_i`}
            x='50.5564'
            y='69.881'
            width='29.4482'
            height='7.3299'
            filterUnits='userSpaceOnUse'
            colorInterpolationFilters='sRGB'
          >
            <feFlood floodOpacity='0' result='BackgroundImageFix' />
            <feBlend
              mode='normal'
              in='SourceGraphic'
              in2='BackgroundImageFix'
              result='shape'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='0.315131' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.631373 0 0 0 0 0.956863 0 0 0 0 0.737255 0 0 0 0.2 0'
                  : '0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.2 0'
              }
            />
            <feBlend
              mode='normal'
              in2='shape'
              result='effect1_innerShadow_513_1935'
            />
          </filter>
          <filter
            id={`${pressedId}-filter5_iii`}
            x='24.1848'
            y='24.6848'
            width='109.63'
            height='110.261'
            filterUnits='userSpaceOnUse'
            colorInterpolationFilters='sRGB'
          >
            <feFlood floodOpacity='0' result='BackgroundImageFix' />
            <feBlend
              mode='normal'
              in='SourceGraphic'
              in2='BackgroundImageFix'
              result='shape'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feMorphology
              radius='0.315131'
              operator='erode'
              in='SourceAlpha'
              result='effect1_innerShadow_513_1935'
            />
            <feGaussianBlur stdDeviation='0.315131' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.12549 0 0 0 0 0.588235 0 0 0 0 0.301961 0 0 0 1 0'
                  : '0 0 0 0 0.608057 0 0 0 0 0.154864 0 0 0 0 0.157715 0 0 0 1 0'
              }
            />
            <feBlend
              mode='normal'
              in2='shape'
              result='effect1_innerShadow_513_1935'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='0.157566' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.12549 0 0 0 0 0.588235 0 0 0 0 0.301961 0 0 0 1 0'
                  : '0 0 0 0 0.972549 0 0 0 0 0.592157 0 0 0 0 0.596078 0 0 0 1 0'
              }
            />
            <feBlend
              mode='normal'
              in2='effect1_innerShadow_513_1935'
              result='effect2_innerShadow_513_1935'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feMorphology
              radius='0.315131'
              operator='erode'
              in='SourceAlpha'
              result='effect3_innerShadow_513_1935'
            />
            <feGaussianBlur stdDeviation='0.315131' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.12549 0 0 0 0 0.588235 0 0 0 0 0.301961 0 0 0 1 0'
                  : '0 0 0 0 0.847059 0 0 0 0 0.223529 0 0 0 0 0.227451 0 0 0 1 0'
              }
            />
            <feBlend
              mode='normal'
              in2='effect2_innerShadow_513_1935'
              result='effect3_innerShadow_513_1935'
            />
          </filter>
          <filter
            id={`${pressedId}-filter6_i`}
            x='39.9485'
            y='40.1334'
            width='78.103'
            height='78.4182'
            filterUnits='userSpaceOnUse'
            colorInterpolationFilters='sRGB'
          >
            <feFlood floodOpacity='0' result='BackgroundImageFix' />
            <feBlend
              mode='normal'
              in='SourceGraphic'
              in2='BackgroundImageFix'
              result='shape'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='0.157566' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.631373 0 0 0 0 0.956863 0 0 0 0 0.737255 0 0 0 0.17 0'
                  : '0 0 0 0 0.929167 0 0 0 0 0.937667 0 0 0 0 1 0 0 0 0.17 0'
              }
            />
            <feBlend
              mode='normal'
              in2='shape'
              result='effect1_innerShadow_513_1935'
            />
          </filter>
          <filter
            id={`${pressedId}-filter7_i`}
            x='32.9192'
            y='33.4192'
            width='92.1616'
            height='92.1615'
            filterUnits='userSpaceOnUse'
            colorInterpolationFilters='sRGB'
          >
            <feFlood floodOpacity='0' result='BackgroundImageFix' />
            <feBlend
              mode='normal'
              in='SourceGraphic'
              in2='BackgroundImageFix'
              result='shape'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feMorphology
              radius='0.994286'
              operator='erode'
              in='SourceAlpha'
              result='effect1_innerShadow_513_1935'
            />
            <feGaussianBlur stdDeviation='0.315131' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.25 0'
            />
            <feBlend
              mode='normal'
              in2='shape'
              result='effect1_innerShadow_513_1935'
            />
          </filter>
          <filter
            id={`${pressedId}-filter8_i`}
            x='39.9485'
            y='40.1335'
            width='78.103'
            height='78.4182'
            filterUnits='userSpaceOnUse'
            colorInterpolationFilters='sRGB'
          >
            <feFlood floodOpacity='0' result='BackgroundImageFix' />
            <feBlend
              mode='normal'
              in='SourceGraphic'
              in2='BackgroundImageFix'
              result='shape'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='0.157566' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.631373 0 0 0 0 0.956863 0 0 0 0 0.737255 0 0 0 0.17 0'
                  : '0 0 0 0 0.929167 0 0 0 0 0.937667 0 0 0 0 1 0 0 0 0.17 0'
              }
            />
            <feBlend
              mode='normal'
              in2='shape'
              result='effect1_innerShadow_513_1935'
            />
          </filter>
          <linearGradient
            id={`${pressedId}-paint0_linear`}
            x1='79'
            y1='25'
            x2='79'
            y2='134'
            gradientUnits='userSpaceOnUse'
          >
            <stop stopColor='var(--cyber-accent, #F15E5F)' />
            <stop offset='1' stopColor='var(--cyber-accent-deep, #D8393A)' />
          </linearGradient>
          <linearGradient
            id={`${pressedId}-paint1_linear`}
            x1='79'
            y1='25'
            x2='79'
            y2='134'
            gradientUnits='userSpaceOnUse'
          >
            <stop stopColor='var(--cyber-accent-soft, white)' />
            <stop offset='1' stopColor='var(--cyber-accent, #F15E5F)' />
          </linearGradient>
          <linearGradient
            id={`${pressedId}-paint2_linear`}
            x1='79'
            y1='33.4196'
            x2='79'
            y2='125.581'
            gradientUnits='userSpaceOnUse'
          >
            <stop stopColor='var(--cyber-accent, #F15E5F)' />
            <stop offset='1' stopColor='var(--cyber-accent-deep, #D8393A)' />
          </linearGradient>
          <linearGradient
            id={`${pressedId}-paint3_linear`}
            x1='79'
            y1='40.4485'
            x2='79'
            y2='118.551'
            gradientUnits='userSpaceOnUse'
          >
            <stop stopColor='var(--cyber-accent-deep, #D8393A)' />
            <stop offset='0.226722' stopColor='var(--cyber-accent, #F15E5F)' />
            <stop offset='1' stopColor='var(--cyber-accent-soft, #F89798)' />
          </linearGradient>
          <linearGradient
            id={`${pressedId}-paint4_linear`}
            x1='78.2318'
            y1='67.0597'
            x2='78.2318'
            y2='91.9808'
            gradientUnits='userSpaceOnUse'
          >
            <stop stopColor='var(--cyber-accent-soft, white)' />
            <stop offset='1' stopColor='var(--cyber-accent-soft, #FF9495)' />
          </linearGradient>
          <linearGradient
            id={`${pressedId}-paint5_linear`}
            x1='79'
            y1='25'
            x2='79'
            y2='134'
            gradientUnits='userSpaceOnUse'
          >
            <stop stopColor='var(--cyber-accent, #F15E5F)' />
            <stop offset='1' stopColor='var(--cyber-accent-deep, #D8393A)' />
          </linearGradient>
          <linearGradient
            id={`${pressedId}-paint6_linear`}
            x1='79'
            y1='25'
            x2='79'
            y2='134'
            gradientUnits='userSpaceOnUse'
          >
            <stop stopColor='var(--cyber-accent-soft, white)' />
            <stop offset='1' stopColor='var(--cyber-accent, #F15E5F)' />
          </linearGradient>
          <linearGradient
            id={`${pressedId}-paint7_linear`}
            x1='79'
            y1='40.4485'
            x2='79'
            y2='118.551'
            gradientUnits='userSpaceOnUse'
          >
            <stop stopColor='var(--cyber-accent-deep, #D8393A)' />
            <stop offset='0.226722' stopColor='var(--cyber-accent, #F15E5F)' />
            <stop offset='1' stopColor='var(--cyber-accent-soft, #F89798)' />
          </linearGradient>
          <linearGradient
            id={`${pressedId}-paint8_linear`}
            x1='79'
            y1='33.4193'
            x2='79'
            y2='125.581'
            gradientUnits='userSpaceOnUse'
          >
            <stop stopColor='var(--cyber-accent, #F15E5F)' />
            <stop offset='1' stopColor='var(--cyber-accent-deep, #D8393A)' />
          </linearGradient>
          <linearGradient
            id={`${pressedId}-paint9_linear`}
            x1='79.0001'
            y1='33.4191'
            x2='79.0001'
            y2='125.581'
            gradientUnits='userSpaceOnUse'
          >
            <stop stopColor='var(--cyber-accent-deep, #D8393A)' />
            <stop offset='0.9999' stopColor='var(--cyber-accent, #F15E5F)' />
            <stop offset='1' stopColor='var(--cyber-accent-soft, #F89798)' />
          </linearGradient>
          <linearGradient
            id={`${pressedId}-paint10_linear`}
            x1='79'
            y1='40.4486'
            x2='79'
            y2='118.552'
            gradientUnits='userSpaceOnUse'
          >
            <stop stopColor='var(--cyber-accent-deep, #CC2E2F)' />
            <stop offset='0.9999' stopColor='var(--cyber-accent, #F15E5F)' />
            <stop offset='1' stopColor='var(--cyber-accent-soft, #F89798)' />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}

export function PlainGameButton({
  hideShadow: hideGradient = false,
}: {
  hideShadow?: boolean;
}) {
  const { theme } = useTheme();
  const isCyber = theme === 'cyber';
  const normalId = useId();

  if (theme === 'christmas') {
    return <ChristmasGameButton hideShadow={hideGradient} />;
  }

  return (
    <div className='flex justify-center items-center'>
      <svg
        className='normal'
        width='125'
        height='125'
        viewBox='0 0 157 157'
        fill='none'
        xmlns='http://www.w3.org/2000/svg'
      >
        <g filter={hideGradient ? undefined : `url(#${normalId}-filter0_dd)`}>
          {!hideGradient && (
            <>
              <circle
                cx='79'
                cy='79.5'
                r='58'
                fill='var(--cyber-accent-soft, #E2EFFB)'
                filter={`url(#${normalId}-bgShadow)`}
              />
              <rect
                x='16.5'
                y='17'
                width='125'
                height='125'
                rx='62.5'
                fill='var(--cyber-accent-soft, #E2EFFB)'
                fillOpacity='0.5'
              />
              <rect
                x='16.9687'
                y='17.4687'
                width='124.062'
                height='124.062'
                rx='62.0312'
                stroke='var(--cyber-accent, #D1ECFF)'
                strokeWidth='0.9375'
              />
            </>
          )}
          <g filter={`url(#${normalId}-filter1_iii)`}>
            <circle
              cx='79'
              cy='79.5'
              r='54.5'
              fill={`url(#${normalId}-paint0_linear)`}
            />
          </g>
          <circle
            cx='79'
            cy='79.5'
            r='54.6576'
            stroke={`url(#${normalId}-paint1_linear)`}
            strokeOpacity='0.6'
            strokeWidth='0.315131'
          />
          <g filter={`url(#${normalId}-filter2_ddii)`}>
            <circle
              cx='79.0002'
              cy='79.5003'
              r='46.0808'
              fill={`url(#${normalId}-paint2_linear)`}
            />
          </g>
          <g filter={`url(#${normalId}-filter3_i)`}>
            <ellipse
              cx='78.9997'
              cy='79.5'
              rx='39.0515'
              ry='39.0515'
              fill={`url(#${normalId}-paint3_linear)`}
            />
          </g>
        </g>
        <defs>
          <filter id={`${normalId}-bgShadow`}>
            <feGaussianBlur in='SourceGraphic' stdDeviation='5' />
          </filter>
          <filter
            id={`${normalId}-filter0_dd`}
            x='0.25'
            y='0.75'
            width='156.25'
            height='156.25'
            filterUnits='userSpaceOnUse'
            colorInterpolationFilters='sRGB'
          >
            <feFlood floodOpacity='0' result='BackgroundImageFix' />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='4.375' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.258824 0 0 0 0 0.843137 0 0 0 0 0.482353 0 0 0 0.5 0'
                  : '0 0 0 0 0.362061 0 0 0 0 0.598517 0 0 0 0 0.825879 0 0 0 0.5 0'
              }
            />
            <feBlend
              mode='normal'
              in2='BackgroundImageFix'
              result='effect1_dropShadow_615_3757'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='5' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.631373 0 0 0 0 0.956863 0 0 0 0 0.737255 0 0 0 0.5 0'
                  : '0 0 0 0 0.818424 0 0 0 0 0.9251 0 0 0 0 1 0 0 0 0.5 0'
              }
            />
            <feBlend
              mode='normal'
              in2='effect1_dropShadow_615_3757'
              result='effect2_dropShadow_615_3757'
            />
            <feBlend
              mode='normal'
              in='SourceGraphic'
              in2='effect2_dropShadow_615_3757'
              result='shape'
            />
          </filter>
          <filter
            id={`${normalId}-filter1_iii`}
            x='24.1851'
            y='24.6848'
            width='109.63'
            height='110.261'
            filterUnits='userSpaceOnUse'
            colorInterpolationFilters='sRGB'
          >
            <feFlood floodOpacity='0' result='BackgroundImageFix' />
            <feBlend
              mode='normal'
              in='SourceGraphic'
              in2='BackgroundImageFix'
              result='shape'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feMorphology
              radius='0.315131'
              operator='erode'
              in='SourceAlpha'
              result='effect1_innerShadow_615_3757'
            />
            <feGaussianBlur stdDeviation='0.315131' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.12549 0 0 0 0 0.588235 0 0 0 0 0.301961 0 0 0 1 0'
                  : '0 0 0 0 0.608057 0 0 0 0 0.154864 0 0 0 0 0.157715 0 0 0 1 0'
              }
            />
            <feBlend
              mode='normal'
              in2='shape'
              result='effect1_innerShadow_615_3757'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='0.157566' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.12549 0 0 0 0 0.588235 0 0 0 0 0.301961 0 0 0 1 0'
                  : '0 0 0 0 0.972549 0 0 0 0 0.592157 0 0 0 0 0.596078 0 0 0 1 0'
              }
            />
            <feBlend
              mode='normal'
              in2='effect1_innerShadow_615_3757'
              result='effect2_innerShadow_615_3757'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feMorphology
              radius='0.315131'
              operator='erode'
              in='SourceAlpha'
              result='effect3_innerShadow_615_3757'
            />
            <feGaussianBlur stdDeviation='0.315131' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.12549 0 0 0 0 0.588235 0 0 0 0 0.301961 0 0 0 1 0'
                  : '0 0 0 0 0.847059 0 0 0 0 0.223529 0 0 0 0 0.227451 0 0 0 1 0'
              }
            />
            <feBlend
              mode='normal'
              in2='effect2_innerShadow_615_3757'
              result='effect3_innerShadow_615_3757'
            />
          </filter>
          <filter
            id={`${normalId}-filter2_ddii`}
            x='12.751'
            y='22.0748'
            width='132.498'
            height='132.498'
            filterUnits='userSpaceOnUse'
            colorInterpolationFilters='sRGB'
          >
            <feFlood floodOpacity='0' result='BackgroundImageFix' />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='10.0842' />
            <feComposite in2='hardAlpha' operator='out' />
            <feColorMatrix
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.4 0'
            />
            <feBlend
              mode='normal'
              in2='BackgroundImageFix'
              result='effect1_dropShadow_615_3757'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='0.630263' />
            <feComposite in2='hardAlpha' operator='out' />
            <feColorMatrix
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.25 0'
            />
            <feBlend
              mode='normal'
              in2='effect1_dropShadow_615_3757'
              result='effect2_dropShadow_615_3757'
            />
            <feBlend
              mode='normal'
              in='SourceGraphic'
              in2='effect2_dropShadow_615_3757'
              result='shape'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='0.157566' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.631373 0 0 0 0 0.956863 0 0 0 0 0.737255 0 0 0 0.37 0'
                  : '0 0 0 0 0.929167 0 0 0 0 0.937667 0 0 0 0 1 0 0 0 0.37 0'
              }
            />
            <feBlend
              mode='normal'
              in2='shape'
              result='effect3_innerShadow_615_3757'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='0.315131' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.631373 0 0 0 0 0.956863 0 0 0 0 0.737255 0 0 0 0.2 0'
                  : '0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.2 0'
              }
            />
            <feBlend
              mode='normal'
              in2='effect3_innerShadow_615_3757'
              result='effect4_innerShadow_615_3757'
            />
          </filter>
          <filter
            id={`${normalId}-filter3_i`}
            x='39.9482'
            y='40.1334'
            width='78.103'
            height='78.4182'
            filterUnits='userSpaceOnUse'
            colorInterpolationFilters='sRGB'
          >
            <feFlood floodOpacity='0' result='BackgroundImageFix' />
            <feBlend
              mode='normal'
              in='SourceGraphic'
              in2='BackgroundImageFix'
              result='shape'
            />
            <feColorMatrix
              in='SourceAlpha'
              type='matrix'
              values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 127 0'
              result='hardAlpha'
            />
            <feGaussianBlur stdDeviation='0.157566' />
            <feComposite in2='hardAlpha' operator='arithmetic' k2='-1' k3='1' />
            <feColorMatrix
              type='matrix'
              values={
                isCyber
                  ? '0 0 0 0 0.631373 0 0 0 0 0.956863 0 0 0 0 0.737255 0 0 0 0.17 0'
                  : '0 0 0 0 0.929167 0 0 0 0 0.937667 0 0 0 0 1 0 0 0 0.17 0'
              }
            />
            <feBlend
              mode='normal'
              in2='shape'
              result='effect1_innerShadow_615_3757'
            />
          </filter>
          <linearGradient
            id={`${normalId}-paint0_linear`}
            x1='79'
            y1='25'
            x2='79'
            y2='134'
            gradientUnits='userSpaceOnUse'
          >
            <stop stopColor='var(--cyber-accent, #F15E5F)' />
            <stop offset='1' stopColor='var(--cyber-accent-deep, #D8393A)' />
          </linearGradient>
          <linearGradient
            id={`${normalId}-paint1_linear`}
            x1='79'
            y1='25'
            x2='79'
            y2='134'
            gradientUnits='userSpaceOnUse'
          >
            <stop stopColor='var(--cyber-accent-soft, white)' />
            <stop offset='1' stopColor='var(--cyber-accent, #F15E5F)' />
          </linearGradient>
          <linearGradient
            id={`${normalId}-paint2_linear`}
            x1='79.0002'
            y1='33.4196'
            x2='79.0002'
            y2='125.581'
            gradientUnits='userSpaceOnUse'
          >
            <stop stopColor='var(--cyber-accent, #F15E5F)' />
            <stop offset='1' stopColor='var(--cyber-accent-deep, #D8393A)' />
          </linearGradient>
          <linearGradient
            id={`${normalId}-paint3_linear`}
            x1='78.9997'
            y1='40.4485'
            x2='78.9997'
            y2='118.551'
            gradientUnits='userSpaceOnUse'
          >
            <stop stopColor='var(--cyber-accent-deep, #D8393A)' />
            <stop offset='0.226722' stopColor='var(--cyber-accent, #F15E5F)' />
            <stop offset='1' stopColor='var(--cyber-accent-soft, #F89798)' />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}
