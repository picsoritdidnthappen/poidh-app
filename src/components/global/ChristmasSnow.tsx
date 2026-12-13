import type { CSSProperties } from 'react';

// Fixed pseudo-random spread, so server and browser render the same flakes.
const FLAKES = Array.from({ length: 28 }, (_, i) => {
  const spread = (seed: number, range: number) => ((i + 1) * seed) % range;
  const size = 8 + spread(7, 10);
  const duration = 11 + spread(13, 12);
  return {
    left: spread(37, 100),
    size,
    duration,
    delay: -spread(29, duration * 2) / 2,
    drift: spread(17, 90) - 45,
    rest: spread(53, 96),
    opacity: 0.45 + spread(11, 45) / 100,
  };
});

/** Decorative snowfall. Only visible under html.christmas (see globals.css). */
export default function ChristmasSnow() {
  return (
    <div className='christmas-snow' aria-hidden='true'>
      {FLAKES.map((flake, i) => (
        <span
          key={i}
          style={
            {
              left: `${flake.left}%`,
              width: flake.size,
              height: flake.size,
              opacity: flake.opacity,
              animationDuration: `${flake.duration}s`,
              animationDelay: `${flake.delay}s`,
              '--snow-drift': `${flake.drift}px`,
              '--snow-rest': `${flake.rest}vh`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
