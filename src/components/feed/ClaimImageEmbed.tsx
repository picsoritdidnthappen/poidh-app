import { ArrowIcon } from '@/components/global/Icons';
import DisplayAddress from '@/components/global/DisplayAddress';
import { KeyboardEvent, MouseEvent, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getChainById } from '@/utils/config';
import { ChainId, Claim } from '@/utils/types';
import { useClaimMedia } from '@/hooks/useClaimMedia';
import { ClaimMedia, GenerativePlaceholder, hashString } from '@/components/claims/ClaimMediaParts';

// Only these fields are used by the existing proof renderer. Preserve support
// for pre-resolved media and complete Claim objects supplied by other callers.
type ClaimWithMedia = Pick<Claim, 'id' | 'title' | 'url' | 'issuer'> & { mediaUrl?: string | null };
export default function ClaimImageEmbed({ claim, bountyId, chainId, activityAddress, isWinner = false }: { claim: ClaimWithMedia; bountyId: number; chainId: ChainId; activityAddress?: string; isWinner?: boolean }) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [shouldLoadMedia, setShouldLoadMedia] = useState(false);
  const [isNavigating, setIsNavigating] = useState(false);
  const chain = getChainById({ chainId });
  const mediaSource = claim?.mediaUrl ?? claim?.url;
  const bountyHref = `/${chain.slug}/bounty/${bountyId}`;
  // Preserve lazy resolution and the existing shared ClaimMedia component.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (!('IntersectionObserver' in window)) { setShouldLoadMedia(true); return; }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setShouldLoadMedia(true);
        observer.disconnect();
      }
    }, { rootMargin: '400px' });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const media = useClaimMedia(mediaSource, shouldLoadMedia);
  if (!claim) return null;
  const showClaimAuthor = Boolean(claim.issuer && claim.issuer.toLowerCase() !== activityAddress?.toLowerCase());
  const placeholderSeed = `${chainId}-${claim.id}-${claim.issuer}`;
  const hasMedia = Boolean(media.mediaUrl && !media.mediaError);
  const showFallback = !hasMedia && (media.mediaError || !media.isLoading);
  const hasVideo = hasMedia && media.isVideo;
  const title = claim.title?.trim() || 'untitled claim';

  // GenerativePlaceholder positions a 24% square in the remaining 76%.
  // Preserve its relative position in the cropped frame, even near the edges.
  const blockTop = 8 + ((hashString(placeholderSeed) >> 8) % 58);
  const focusY = (blockTop / 76) * 100;

  function navigateToBounty() {
    if (isNavigating) return;
    setIsNavigating(true);
    router.push(bountyHref);
  }
  function handleCardClick(event: MouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    // Do not hijack video controls, profile links or text selection.
    if (target.closest('a, button, video, input, textarea, select, [data-no-card-nav]')) return;
    const selection = window.getSelection();
    if (selection && selection.toString().trim()) return;
    navigateToBounty();
  }
  function handleCardKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); navigateToBounty(); }
  }
  return (
    <div ref={containerRef} className='w-full min-w-0'>
      {isWinner ? (
        <div className='flex items-center gap-2 min-w-0 px-4 sm:px-5 pb-1.5 text-sm'>
          <span className='inline-flex shrink-0 items-center gap-1 rounded-full bg-[#ffda77] px-2 py-0.5 text-xs font-bold text-[#503817]'>
            <span aria-hidden='true'>🏆</span> winner
          </span>
          {claim.issuer && (
            <div className='min-w-0 flex items-center'>
              <DisplayAddress address={claim.issuer} showPfpIfExists pfpSize={16} />
            </div>
          )}
        </div>
      ) : showClaimAuthor && (
        <div className='flex items-center gap-1 min-w-0 px-4 sm:px-5 pb-1.5 text-sm'>
          <span className='shrink-0'>claim by</span>
          <DisplayAddress address={claim.issuer} showPfpIfExists pfpSize={16} />
        </div>
      )}
      <div role='link' tabIndex={0} aria-label={`Open ${title} bounty`} aria-busy={isNavigating}
        onClick={handleCardClick} onKeyDown={handleCardKeyDown}
        className={`relative cursor-pointer overflow-hidden transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-white/60 ${isNavigating ? 'scale-[0.99]' : 'active:scale-[0.99]'}`}>
        <div className='relative w-full h-[clamp(12rem,62vw,28rem)] overflow-hidden'>
          {showFallback ? (
            <div
              className='absolute left-0 w-full aspect-square'
              style={{ top: `${focusY}%`, transform: `translateY(-${focusY}%)` }}
            >
              <GenerativePlaceholder seed={placeholderSeed} />
            </div>
          ) : (
            <ClaimMedia media={media} seed={placeholderSeed} alt={claim.title || 'claim image'} />
          )}
        </div>
        {/* Keep the native video controls clear of the caption. */}
        <div
          className={`z-10 flex w-full items-center gap-3 px-4 py-2.5 text-white sm:px-5 sm:py-3 ${
            hasVideo ? 'relative' : 'absolute inset-x-0 bottom-0'
          }`}
        >
          {/* Match LatestClaimImages: fade behind the frosted layer, then draw sharp text. */}
          <div aria-hidden='true' className='pointer-events-none absolute inset-x-0 bottom-0 h-[150%] sm:h-[140%] bg-gradient-to-t from-black/20 via-white/[0.08] to-transparent' />
          <div aria-hidden='true' className='pointer-events-none absolute inset-0 backdrop-blur-[7px] bg-white/[0.14]' />
          <h3
            title={title}
            className='relative font-family-geist min-w-0 flex-1 line-clamp-2 text-sm font-semibold leading-snug drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)] [overflow-wrap:anywhere] sm:text-base'
          >
            {title}
          </h3>
          <span aria-hidden='true' className='relative flex shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)] [&>svg]:stroke-current'>
            <ArrowIcon />
          </span>
        </div>
        {isNavigating && (
          <div className='absolute inset-0 z-30 flex items-center justify-center bg-black/40 backdrop-blur-[1px] pointer-events-none'>
            <div className='flex items-center gap-2 rounded-md bg-black/35 px-4 py-2 text-white shadow-lg'>
              <div className='h-4 w-4 animate-spin rounded-full border-2 border-white/35 border-t-white' />
              <span className='font-mono text-sm font-medium !text-white'>opening...</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
