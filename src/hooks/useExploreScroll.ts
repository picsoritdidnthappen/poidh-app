'use client';

import { useEffect, useRef } from 'react';

const isExplore = (path: string) => path === '/explore' || path === '/explore/';
const scrollToStart = () => window.scrollTo({ top: 0, left: 0, behavior: 'instant' });

// Mount once in the persistent client layout. Only a direct navigation link
// opts in. Back/Forward, deep links and filter changes retain normal scrolling.
export default function useExploreScroll(pathname: string | null) {
  const pending = useRef(false);

  useEffect(() => {
    const clear = () => { pending.current = false; };
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
          event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!(link instanceof HTMLAnchorElement) || link.hasAttribute('download') ||
          (link.target && link.target !== '_self')) return;
      clear();
      if (link.origin !== window.location.origin || !isExplore(link.pathname) ||
          link.search || link.hash) return;
      // A second tap on Explore may not change the pathname at all.
      if (isExplore(window.location.pathname)) scrollToStart();
      else pending.current = true;
    }
    document.addEventListener('click', onClick, true);
    window.addEventListener('popstate', clear, true);
    window.addEventListener('pagehide', clear);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('popstate', clear, true);
      window.removeEventListener('pagehide', clear);
    };
  }, []);

  useEffect(() => {
    if (!pathname || !pending.current) return;
    pending.current = false;
    if (isExplore(pathname)) scrollToStart();
  }, [pathname]);
}
