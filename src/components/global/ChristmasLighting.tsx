'use client';
import { useEffect } from 'react';
import { useTheme } from '@/context/ThemeContext';
export default function ChristmasLighting() {
  const { theme } = useTheme();
  useEffect(() => {
    if (
      theme !== 'christmas' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    let frame = 0;
    let previous: HTMLElement | null = null;
    const move = (e: PointerEvent) => {
      const card = (e.target as Element | null)?.closest<HTMLElement>(
        '.borderBox,.feed-comment-body,.bg-blur-white,.bg-whiteblue'
      );
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (previous && previous !== card) {
          previous.style.removeProperty('--light-x');
          previous.style.removeProperty('--light-y');
        }
        previous = card || null;
        if (!card) return;
        const r = card.getBoundingClientRect();
        if (!r.width || !r.height) return;
        card.style.setProperty(
          '--light-x',
          (100 * (e.clientX - r.left)) / r.width + '%'
        );
        card.style.setProperty(
          '--light-y',
          (100 * (e.clientY - r.top)) / r.height + '%'
        );
      });
    };
    document.addEventListener('pointermove', move, { passive: true });
    return () => {
      document.removeEventListener('pointermove', move);
      cancelAnimationFrame(frame);
      previous?.style.removeProperty('--light-x');
      previous?.style.removeProperty('--light-y');
    };
  }, [theme]);
  return null;
}
