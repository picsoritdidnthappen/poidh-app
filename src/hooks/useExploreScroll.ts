'use client';

import { useEffect, useRef } from 'react';

const isExplore = (path: string) => path === '/explore' || path === '/explore/';
const scrollToStart = () => window.scrollTo({ top: 0, left: 0, behavior: 'instant' });

type ReturnPoint = { url: string; pages: number; y: number; card: string; offset: number };

// Layout coordinates ignore the grid's entrance animation.
function cardTop(card: HTMLElement) {
  let top = 0;
  for (let el: HTMLElement | null = card; el; el = el.offsetParent as HTMLElement | null) {
    top += el.offsetTop;
  }
  return top;
}

function readPoint(state: { explorePoint?: ReturnPoint } | null): ReturnPoint | null {
  const point = state?.explorePoint;
  return point && point.url === window.location.href && Number.isSafeInteger(point.pages) &&
    point.pages > 0 && Number.isFinite(point.y) && Number.isFinite(point.offset) ? point : null;
}

// Next rewrites history.state when it commits navigation. Capture Back before that happens.
let returning = typeof window === 'undefined' ? null : readPoint(window.history.state);

export function useBountyReturn(key: string, pages: number, hasMore: boolean,
  fetching: boolean, failed: boolean, loadMore: () => Promise<unknown>) {
  const point = useRef(returning);
  const initialKey = useRef(key);

  useEffect(() => {
    const saved = point.current;
    if (!saved) return;
    returning = null;
    if (key !== initialKey.current || saved.url !== window.location.href) {
      point.current = null;
      return;
    }
    const cancel = () => { point.current = null; };
    window.addEventListener('wheel', cancel, { passive: true });
    window.addEventListener('touchmove', cancel, { passive: true });
    const frame = window.requestAnimationFrame(() => {
      if (!point.current || saved.url !== window.location.href || !pages) return;
      if (pages < saved.pages && (hasMore || fetching)) {
        if (!fetching && !failed) void loadMore();
        return;
      }
      const card = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-explore-pages] a[href]'))
        .find(link => link.pathname === saved.card);
      window.scrollTo({ top: card ? cardTop(card) - saved.offset : saved.y, behavior: 'instant' });
      point.current = null;
    });
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('wheel', cancel);
      window.removeEventListener('touchmove', cancel);
    };
  }, [key, pages, hasMore, fetching, failed, loadMore]);
}

// Keep the existing fresh-navigation behavior in the persistent client layout.
export default function useExploreScroll(pathname: string | null) {
  const pending = useRef(false);

  useEffect(() => {
    const clear = () => { pending.current = false; };
    function onPop(event: PopStateEvent) {
      clear();
      returning = readPoint(event.state);
    }
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
          event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!(link instanceof HTMLAnchorElement) || link.hasAttribute('download') ||
          (link.target && link.target !== '_self')) return;
      clear();
      returning = null;
      const grid = link.closest<HTMLElement>('[data-explore-pages]');
      if (grid && isExplore(window.location.pathname) && link.origin === window.location.origin &&
          /^\/[^/]+\/bounty\/\d+\/?$/.test(link.pathname)) {
        const explorePoint: ReturnPoint = {
          url: window.location.href, pages: Number(grid.dataset.explorePages),
          card: link.pathname, y: window.scrollY, offset: cardTop(link) - window.scrollY,
        };
        window.history.replaceState({ ...window.history.state, explorePoint }, '');
        return;
      }
      if (link.origin !== window.location.origin || !isExplore(link.pathname) ||
          link.search || link.hash) return;
      // A second tap on Explore may not change the pathname at all.
      if (isExplore(window.location.pathname)) scrollToStart();
      else pending.current = true;
    }
    document.addEventListener('click', onClick, true);
    window.addEventListener('popstate', onPop, true);
    window.addEventListener('pagehide', clear);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('popstate', onPop, true);
      window.removeEventListener('pagehide', clear);
    };
  }, []);

  useEffect(() => {
    if (!pathname || !pending.current) return;
    pending.current = false;
    if (isExplore(pathname)) scrollToStart();
  }, [pathname]);
}
