import { useCallback, useEffect, useState } from 'react';

const VIDEO_EXTENSIONS = /\.(mp4|mov|webm|ogg)(\?.*)?$/i;

const IPFS_URL_PATTERN = /https?:\/\/[^\s"]+\/ipfs\/[a-zA-Z0-9]+[^\s"]*/g;

type ResolvedClaimMedia = {
  mediaUrl: string;
  isVideo: boolean;
  fallbackUrl?: string;
} | null;

/*
 * Resolutions are shared by URL, so the same claim rendered more than once
 * (e.g. in a home rail and a bounty card) only sniffs its media once. Failures
 * are evicted so a later mount can retry.
 */
const resolvedMedia = new Map<string, Promise<ResolvedClaimMedia>>();
const settledMedia = new Map<string, ResolvedClaimMedia>();

const PINATA = 'https://beige-impossible-dragon-883.mypinata.cloud/ipfs/';
const BACKUP = 'https://dweb.link/ipfs/';

// Only translate public IPFS paths. Never forward gateway tokens or queries.
function gatewayUrls(url: string): string[] {
  const match = url.match(
    /^(?:ipfs:\/\/(?:ipfs\/)?|https?:\/\/(?:www\.)?ipfs\.io\/ipfs\/)(Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{20,})(\/[^?#]*)?(?:[?#].*)?$/i
  );
  if (!match) return [url];

  const path = match[1] + (match[2] ?? '');
  try {
    const parts = path.split('/').map((part) => decodeURIComponent(part));
    if (parts.some((part) => part === '.' || part === '..' || /[\/\\]/.test(part))) {
      return [];
    }
    const safePath = parts.map((part) => encodeURIComponent(part)).join('/');
    return [PINATA + safePath, BACKUP + safePath];
  } catch {
    return [];
  }
}

async function loadClaimMedia(url: string): Promise<ResolvedClaimMedia> {
  const candidates = gatewayUrls(url);
  for (const candidate of candidates) {
    try {
      const result = await sniffClaimMedia(candidate, candidates.length > 1);
      if (!result) continue;

      // A direct image/video may already be on the second gateway.
      const sources = result.mediaUrl === candidate
        ? candidates.slice(candidates.indexOf(candidate))
        : gatewayUrls(result.mediaUrl);
      if (sources.length) {
        return { ...result, mediaUrl: sources[0], fallbackUrl: sources[1] };
      }
    } catch {
      // A gateway may fail CORS, time out, or return unreadable metadata.
    }
  }
  return null;
}

async function sniffClaimMedia(
  url: string,
  useTimeout: boolean
): Promise<ResolvedClaimMedia> {
  // Direct image URLs do not need a fetch to determine their media type.
  // This also avoids CORS failures from external image hosts.
  if (/\.(png|jpe?g|webp|gif|avif)(?:[?#]|$)/i.test(url)) {
    return { mediaUrl: url, isVideo: false };
  }

  const response = await fetch(
    url,
    useTimeout && typeof AbortSignal.timeout === 'function'
      ? { signal: AbortSignal.timeout(10000) }
      : undefined
  );

  if (!response.ok) {
    throw new Error(`Failed to load claim media: ${response.status}`);
  }

  const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
  if (useTimeout && contentType.includes('text/html')) return null;

  if (contentType.startsWith('video/') || VIDEO_EXTENSIONS.test(url)) {
    return { mediaUrl: url, isVideo: true };
  }

  if (contentType.startsWith('image/')) {
    return { mediaUrl: url, isVideo: false };
  }

  const text = await response.text();

  try {
    const data = JSON.parse(text);

    if (typeof data.image === 'string' && data.image.trim()) {
      const resolvedImage = data.image.trim();

      return {
        mediaUrl: resolvedImage,
        isVideo: VIDEO_EXTENSIONS.test(resolvedImage),
      };
    }
  } catch {
    // Not JSON — continue checking
    // the response for embedded IPFS URLs.
  }

  const matches = text.match(IPFS_URL_PATTERN);

  if (matches && matches.length > 0) {
    const videoMatch = matches.find((match) => VIDEO_EXTENSIONS.test(match));

    return {
      mediaUrl: videoMatch ?? matches[0],
      isVideo: !!videoMatch,
    };
  }

  return null;
}

function resolveClaimMedia(url: string) {
  let pending = resolvedMedia.get(url);

  if (!pending) {
    pending = loadClaimMedia(url).then(
      (media) => {
        resolvedMedia.delete(url);
        if (media) settledMedia.set(url, media);
        return media;
      },
      () => {
        resolvedMedia.delete(url);
        return null;
      }
    );
    resolvedMedia.set(url, pending);
  }

  return pending;
}

export function useClaimMedia(url: string | null | undefined, enabled = true) {
  // Start from an already-resolved result, if any, to skip the loading frame.
  const [settled] = useState(() =>
    typeof url === 'string' ? settledMedia.get(url.trim()) : undefined
  );

  const [mediaUrl, setMediaUrl] = useState<string | null>(
    settled?.mediaUrl ?? null
  );

  const [fallbackUrl, setFallbackUrl] = useState(settled?.fallbackUrl);
  const [isVideo, setIsVideo] = useState(settled?.isVideo ?? false);

  const [isLoading, setIsLoading] = useState(settled === undefined);

  const [mediaError, setFailed] = useState(settled === null);

  const setMediaError = useCallback((failed: boolean) => {
    if (failed && fallbackUrl && mediaUrl !== fallbackUrl) {
      setMediaUrl(fallbackUrl);
      return;
    }
    setFailed(failed);
  }, [fallbackUrl, mediaUrl]);

  useEffect(() => {
    const normalizedUrl = typeof url === 'string' ? url.trim() : '';

    const apply = (media: ResolvedClaimMedia) => {
      setMediaUrl(media?.mediaUrl ?? null);
      setFallbackUrl(media?.fallbackUrl);
      setIsVideo(media?.isVideo ?? false);
      setIsLoading(false);
      setFailed(!media);
    };

    /*
     * An empty URI is not something we need to resolve.
     *
     * Treat it exactly like failed/invalid media so every
     * consumer can immediately render its geometric fallback
     * instead of getting stuck in a loading state forever.
     */
    if (!normalizedUrl) {
      apply(null);
      return;
    }

    // Already resolved elsewhere: show it without a loading flash.
    if (settledMedia.has(normalizedUrl)) {
      apply(settledMedia.get(normalizedUrl) ?? null);
      return;
    }

    setMediaUrl(null);
    setIsVideo(false);
    setIsLoading(true);
    setFallbackUrl(undefined);
    setFailed(false);

    /*
     * Allows callers to defer
     * media resolution until the thumbnail is near/in view.
     */
    if (!enabled) {
      return;
    }

    let cancelled = false;

    resolveClaimMedia(normalizedUrl).then((media) => {
      if (!cancelled) {
        apply(media);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [url, enabled]);

  return {
    mediaUrl,
    isVideo,
    isLoading,
    mediaError,
    setMediaError,
  };
}
