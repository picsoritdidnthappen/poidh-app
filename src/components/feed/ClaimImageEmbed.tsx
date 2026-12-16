import DisplayAddress from '@/components/global/DisplayAddress';
import { KeyboardEvent, MouseEvent, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getChainById } from '@/utils/config';
import { ChainId, Claim } from '@/utils/types';
import { useClaimMedia } from '@/hooks/useClaimMedia';
import { ClaimMedia } from '@/components/claims/ClaimMediaParts';

// Only these fields are used by the existing proof renderer. Preserve support
// for pre-resolved media and complete Claim objects supplied by other callers.
type ClaimWithMedia = Pick<Claim, 'id' | 'title' | 'url' | 'issuer'> & { mediaUrl?: string | null };
export default function ClaimImageEmbed({ claim, bountyId, chainId, activityAddress }: { claim: ClaimWithMedia; bountyId: number; chainId: ChainId; activityAddress?: string }) {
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
    <div ref={containerRef} className='p-2 sm:p-3'>
      <div role='link' tabIndex={0} aria-label={`Open ${claim.title || 'claim'} bounty`} aria-busy={isNavigating}
        onClick={handleCardClick} onKeyDown={handleCardKeyDown}
        className={`relative rounded-lg cursor-pointer overflow-hidden transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-white/60 ${isNavigating ? 'scale-[0.99]' : 'active:scale-[0.99]'}`}>
        <div className='relative w-full h-[clamp(12rem,50vw,28rem)] rounded-lg overflow-hidden'>
          <ClaimMedia media={media} seed={placeholderSeed} alt={claim.title || 'claim image'} />
        </div>
        <div className='px-2 py-3 sm:px-3'>
          <div className='flex items-center justify-between gap-3'>
            <h3 className='min-w-0 flex-1 text-base sm:text-lg font-bold break-words'>{claim.title || '???'}</h3>
            <span className='text-xs opacity-70 shrink-0 whitespace-nowrap'>open →</span>
          </div>
          {showClaimAuthor && (
            <div className='mt-2 text-sm flex items-center gap-1 min-w-0'><span>claim by:</span><DisplayAddress address={claim.issuer} showPfpIfExists={true} pfpSize={16} /></div>
          )}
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
