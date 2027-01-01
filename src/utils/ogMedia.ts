import { BlockList, isIP } from 'node:net';
import { lookup } from 'node:dns/promises';
import { request as httpsRequest } from 'node:https';
import { checkServerIdentity } from 'node:tls';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ClaimPreviewContributor } from '@/components/og/BountyClaimPreviewCard';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
// The app's own upload gateway may serve full-resolution camera photos.
// Keep the existing lower cap for arbitrary external hosts and avatars.
const MAX_OWN_UPLOAD_BYTES = 12 * 1024 * 1024;
const OWN_UPLOAD_HOST = 'beige-impossible-dragon-883.mypinata.cloud';
const MAX_JSON_BYTES = 512 * 1024;
const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || 'https://poidh.xyz').replace(/\/$/, '');

let fontPromise: Promise<ArrayBuffer> | null = null;

export function loadFont(): Promise<ArrayBuffer> {
  if (!fontPromise) {
    fontPromise = readFile(
      join(process.cwd(), 'public', 'fonts', 'GeistMono-Regular.ttf')
    )
      .then((data) => Uint8Array.from(data).buffer as ArrayBuffer)
      .catch((error) => {
        fontPromise = null;
        throw error;
      });
  }

  return fontPromise;
}

// Claim images may be hosted externally. Reject obvious local/internal URLs,
// credentials, non-HTTPS schemes, IP literals, and redirects before fetching.
function publicHttpsUrl(value: string, base?: string): string | null {
  const trimmed = value.trim();
  const input = trimmed.startsWith('ipfs://')
    ? `https://gateway.pinata.cloud/ipfs/${trimmed.slice(7)}`
    : trimmed;

  try {
    const url = new URL(input, base);
    const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
    if (
      url.protocol !== 'https:' ||
      (url.port && url.port !== '443') ||
      url.username ||
      url.password ||
      !hostname.includes('.') ||
      isIP(hostname.replace(/^\[|\]$/g, '')) !== 0 ||
      hostname === 'localhost' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal')
    ) {
      return null;
    }
    url.hostname = hostname;
    url.hash = '';
    return url.toString();
  } catch {
    return null;
  }
}

// Deny non-public and special-use IPv4 ranges, including carrier-grade NAT,
// link-local/cloud metadata, loopback, documentation and multicast space.
const blockedAddresses = new BlockList();
const blockedV4: Array<[string, number]> = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10],
  ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24],
  ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 3],
];
for (const [address, prefix] of blockedV4) {
  blockedAddresses.addSubnet(address, prefix, 'ipv4');
}

// Only globally routed IPv6 unicast is eligible; exclude special-purpose
// allocations and transition mechanisms inside that range as well.
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
const blockedV6: Array<[string, number]> = [
  ['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20],
];
for (const [address, prefix] of blockedV6) {
  blockedAddresses.addSubnet(address, prefix, 'ipv6');
}

function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !blockedAddresses.check(address, 'ipv4');
  if (family === 6) {
    return globalV6.check(address, 'ipv6') &&
      !blockedAddresses.check(address, 'ipv6');
  }
  return false;
}

type BoundedImageResponse = { bytes: Buffer; contentType: string };

async function fetchBounded(rawUrl: string, maxBytes: number, context: string, signal: AbortSignal): Promise<BoundedImageResponse | null> {
  const safeUrl = publicHttpsUrl(rawUrl);
  if (!safeUrl) {
    console.warn('Claim OG media rejected', { context, reason: 'unsafe URL' });
    return null;
  }
  const url = new URL(safeUrl);
  const warn = (reason: string, details: Record<string, unknown> = {}) =>
    console.warn('Claim OG media rejected', { context, host: url.hostname, reason, ...details });

  // One deadline for DNS, TLS and the entire response body.
  if (signal.aborted) return null;
  return new Promise((resolve) => {
    const finish = (result: BoundedImageResponse | null) => {
      signal.removeEventListener('abort', onAbort);
      resolve(result);
    };
    const onAbort = () => { warn('download deadline exceeded'); finish(null); };
    signal.addEventListener('abort', onAbort, { once: true });

    void (async () => {
      try {
        const addresses = await lookup(url.hostname, { all: true, verbatim: true });
        if (signal.aborted || !addresses.length ||
            addresses.some(({ address }) => !isPublicAddress(address))) {
          if (!signal.aborted) warn('DNS returned no eligible public addresses');
          finish(null);
          return;
        }

        // Connect to the already-validated IP, never resolve the hostname a
        // second time. Keep the original hostname for SNI, Host and TLS checks.
        // Prefer IPv4 when available for hosting environments without IPv6 egress.
        const target = addresses.find(({ family }) => family === 4) ?? addresses[0];
        const req = httpsRequest({
          hostname: target.address,
          family: target.family,
          port: 443,
          path: url.pathname + url.search,
          method: 'GET',
          agent: false,
          servername: url.hostname,
          rejectUnauthorized: true,
          checkServerIdentity: (_hostname, cert) => checkServerIdentity(url.hostname, cert),
          signal,
          headers: {
            Host: url.host,
            Accept: 'image/png,image/jpeg,image/webp,image/gif,application/json',
            'Accept-Encoding': 'identity',
          },
        }, (response) => {
          response.on('error', () => finish(null));
          response.on('aborted', () => finish(null));
          response.on('close', () => {
            if (!response.complete) finish(null);
          });

          // Native HTTPS does not follow redirects. Only accept a 2xx body.
          const status = response.statusCode ?? 0;
          const announcedLength = Number(response.headers['content-length']);
          const encoding = response.headers['content-encoding'];
          if (status < 200 || status >= 300 || announcedLength > maxBytes ||
              (encoding && encoding.toLowerCase() !== 'identity')) {
            warn('HTTP status, download size or content encoding rejected', { status, announcedLength, maxBytes, encoding });
            finish(null);
            response.destroy();
            return;
          }

          const contentType = (response.headers['content-type'] ?? '').toLowerCase();
          const limit = contentType.includes('json') ? Math.min(maxBytes, MAX_JSON_BYTES) : maxBytes;
          if (announcedLength > limit) {
            warn('announced body exceeds limit', { announcedLength, limit });
            finish(null);
            response.destroy();
            return;
          }
          const chunks: Buffer[] = [];
          let length = 0;
          response.on('data', (chunk: Buffer) => {
            length += chunk.length;
            if (length > limit) {
              warn('body exceeds limit', { limit });
              finish(null);
              response.destroy();
              return;
            }
            chunks.push(chunk);
          });
          response.on('end', () => {
            if (!response.complete || length > limit || signal.aborted) {
              finish(null);
              return;
            }
            finish({ bytes: Buffer.concat(chunks, length), contentType });
          });
        });
        req.on('error', (error: NodeJS.ErrnoException) => {
          if (!signal.aborted) warn('HTTPS request failed', { code: error.code ?? 'unknown' });
          finish(null);
        });
        req.end();
      } catch (error) {
        if (!signal.aborted) warn('DNS or connection failed', { code: (error as NodeJS.ErrnoException)?.code ?? 'unknown' });
        finish(null);
      }
    })();
  });
}

function supportedMime(bytes: Buffer): string | null {
  if (
    bytes.length >= 8 &&
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  ) return 'image/png';
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 12 &&
    bytes.toString('ascii', 0, 4) === 'RIFF' &&
    bytes.toString('ascii', 8, 12) === 'WEBP'
  ) return 'image/webp';
  if (bytes.length >= 6 && ['GIF87a', 'GIF89a'].includes(bytes.toString('ascii', 0, 6))) {
    return 'image/gif';
  }
  return null;
}

// Arweave's sandbox label is the unpadded base32 transaction ID.
// Build the fixed destination locally so arbitrary redirects stay disabled.
function arweaveSandbox(url: URL): string | null {
  if (url.origin !== 'https://arweave.net' || url.search ||
      !/^\/[A-Za-z0-9_-]{43}$/.test(url.pathname)) return null;
  const id = url.pathname.slice(1);
  const bytes = Buffer.from(id, 'base64url');
  if (bytes.toString('base64url') !== id) return null;

  const alphabet = 'abcdefghijklmnopqrstuvwxyz234567';
  let label = '';
  let bits = 0;
  let value = 0;
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      label += alphabet[(value >>> bits) & 31];
    }
  }
  if (bits) label += alphabet[(value << (5 - bits)) & 31];
  return 'https://' + label + '.arweave.net/' + id;
}

// Public IPFS gateways sometimes serve a browser interstitial or redirect.
// Retry only known public IPFS paths. Keep the original byte and time budgets.
async function fetchClaimAsset(
  target: string,
  maxBytes: number,
  context: string,
  signal: AbortSignal,
  allowMetadata: boolean
): Promise<BoundedImageResponse | null> {
  const url = new URL(target);
  const sandbox = arweaveSandbox(url);
  if (sandbox) {
    const result = await fetchBounded(sandbox, maxBytes, context, signal);
    if (result || signal.aborted) return result;
    return fetchBounded(target, maxBytes, context, signal);
  }
  const match = url.pathname.match(
    /^\/ipfs\/(?:Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{20,})(?:\/.*)?$/
  );
  if (!match || !['ipfs.io', 'www.ipfs.io', 'gateway.pinata.cloud'].includes(url.hostname)) {
    return fetchBounded(target, maxBytes, context, signal);
  }

  // No query strings, credentials, or request headers go to another gateway.
  const candidates = Array.from(new Set([
    'https://' + OWN_UPLOAD_HOST + url.pathname,
    'https://gateway.pinata.cloud' + url.pathname,
    target,
  ]));
  // Share the caller's deadline across metadata and media. Reserve time
  // for another provider when the dedicated gateway is unresponsive.
  for (const candidate of candidates) {
    if (signal.aborted) return null;
    const attempt = candidate === target
      ? signal
      : AbortSignal.any([signal, AbortSignal.timeout(850)]);
    const result = await fetchBounded(candidate, maxBytes, context, attempt);
    if (!result) continue;
    if (supportedMime(result.bytes)) return result;
    if (allowMetadata && result.bytes.length <= MAX_JSON_BYTES) {
      try {
        const data = JSON.parse(result.bytes.toString('utf8'));
        if (typeof data?.image === 'string' && data.image.trim()) return result;
      } catch {
        // HTML responses can have a successful HTTP status.
      }
    }
  }
  return null;
}

export async function resolveImage(rawUri: string, context: string, isClaimArtwork = false, signal = AbortSignal.timeout(2500)): Promise<{ src: string; mime: string; bytes: Buffer } | null> {
  const url = publicHttpsUrl(rawUri);
  if (!url) {
    console.warn('Claim OG media rejected', { context, reason: 'unsafe or invalid media URL' });
    return null;
  }
  const byteLimit = (target: string) => isClaimArtwork && new URL(target).hostname === OWN_UPLOAD_HOST
    ? MAX_OWN_UPLOAD_BYTES : MAX_IMAGE_BYTES;
  const warn = (reason: string, details: Record<string, unknown> = {}) =>
    console.warn('Claim OG media rejected', { context, reason, ...details });

  try {
    let response = isClaimArtwork
      ? await fetchClaimAsset(url, byteLimit(url), context, signal, true)
      : await fetchBounded(url, byteLimit(url), context, signal);
    if (!response) return null;

    let mime = supportedMime(response.bytes);
    if (!mime && response.bytes.length <= MAX_JSON_BYTES) {
      try {
        const json = JSON.parse(response.bytes.toString('utf8')) as { image?: unknown };
        if (typeof json.image !== 'string' || !json.image.trim()) {
          warn('metadata has no image', { contentType: response.contentType });
          return null;
        }
        const nestedUrl = publicHttpsUrl(json.image, url);
        if (!nestedUrl) { warn('unsafe metadata image URL'); return null; }
        response = isClaimArtwork
          ? await fetchClaimAsset(nestedUrl, byteLimit(nestedUrl), context + ':metadata-image', signal, false)
          : await fetchBounded(nestedUrl, byteLimit(nestedUrl), context + ':metadata-image', signal);
        if (!response) return null;
        mime = supportedMime(response.bytes);
      } catch {
        warn('unsupported image or invalid JSON', { contentType: response?.contentType, bytes: response?.bytes.length });
        return null;
      }
    }

    if (!mime) { warn('unsupported image format', { contentType: response.contentType, bytes: response.bytes.length }); return null; }
    return {
      src: `data:${mime};base64,${response.bytes.toString('base64')}`,
      mime,
      bytes: response.bytes,
    };
  } catch {
    return null;
  }
}

let logo: Promise<string> | undefined;
export function loadLogo() {
  return logo ??= readFile(join(process.cwd(), 'public', 'Logo_poidh.svg'))
    .then(bytes => 'data:image/svg+xml;base64,' + bytes.toString('base64'))
    .catch(error => { logo = undefined; throw error; });
}

export async function staticCard() {
  const bytes = await readFile(join(process.cwd(), 'public', 'images', 'poidh-preview-hero-v2.png'));
  return new Response(Uint8Array.from(bytes).buffer, {
    headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' },
  });
}

// A single budget covers Neynar, optional names and avatar downloads.
// Preserve each result as it arrives and let the renderer use local defaults.
export async function loadProfiles(addresses: string[], context: string) {
  const unique = [...new Set(addresses.map(address => address.toLowerCase()))];
  const profiles = new Map<string, ClaimPreviewContributor>();
  if (!unique.length) return profiles;
  const signal = AbortSignal.timeout(1800);
  const lookup = async (method: string, input: object) => {
    const params = encodeURIComponent(JSON.stringify({ json: input }));
    const response = await fetch(APP_URL + '/api/trpc/' + method + '?input=' + params,
      { next: { revalidate: 300 }, signal });
    return response.ok ? (await response.json())?.result?.data?.json : null;
  };
  const work = async () => {
    const users: unknown = await lookup('neynar.usersData', { addresses: unique }).catch(() => null);
    if (signal.aborted) return;
    await Promise.allSettled(unique.map(async address => {
      const user = Array.isArray(users) ? users.find(u =>
        typeof u?.address === 'string' && u.address.toLowerCase() === address) : null;
      const tag = typeof user?.farcasterTag === 'string' ? user.farcasterTag.trim() : '';
      const profile: ClaimPreviewContributor = { address, label: tag || address.slice(0, 6), pfpUrl: null };
      profiles.set(address, profile);
      const name = async () => {
        if (tag || !Array.isArray(users)) return;
        const value = await lookup('web3.fetchHumanReadableName', { address });
        if (!signal.aborted && typeof value === 'string' && value.trim()) profile.label = value.trim();
      };
      const photo = async () => {
        if (!tag || typeof user.pfpUrl !== 'string' || !user.pfpUrl) return;
        const avatar = await resolveImage(user.pfpUrl, context + ':avatar', false, signal);
        if (!avatar || signal.aborted) return;
        const { default: sharp } = await import('sharp');
        if (signal.aborted) return;
        const png = await sharp(avatar.bytes, { animated: false, limitInputPixels: 25_000_000 })
          .timeout({ seconds: 1 }).rotate().resize(108, 108, { fit: 'cover' }).png().toBuffer();
        if (!signal.aborted) profile.pfpUrl = 'data:image/png;base64,' + png.toString('base64');
      };
      await Promise.allSettled([name(), photo()]);
    }));
  };
  await Promise.race([work().catch(() => undefined), new Promise<void>(resolve =>
    signal.addEventListener('abort', () => resolve(), { once: true }))]);
  return profiles;
}

// Read the lazy renderer before sending 200, including the final PNG chunk.
export async function readPng(image: Response) {
  const png = await image.arrayBuffer();
  const view = new DataView(png);
  if (png.byteLength < 45 || view.getUint32(0) !== 0x89504e47 ||
      view.getUint32(4) !== 0x0d0a1a0a || view.getUint32(png.byteLength - 8) !== 0x49454e44) {
    throw new Error('Incomplete OG image');
  }
  return png;
}
