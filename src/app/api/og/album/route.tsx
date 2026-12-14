import { ImageResponse } from 'next/server';
import { BlockList, isIP } from 'node:net';
import { lookup } from 'node:dns/promises';
import { request as httpsRequest } from 'node:https';
import { checkServerIdentity } from 'node:tls';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BRAND_BG = 'linear-gradient(to bottom, #2a81d5, #70aae2, #6fa9e1, #2a81d5)';
const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || 'https://poidh.xyz').replace(/\/$/, '');
const LOGO = 'https://poidh.xyz/Logo_poidh.svg';
const MIN_PAID_WEI = BigInt('10000000000000000'); // 0.01 ETH, not DEGEN
const FETCH_TIMEOUT_MS = 5000;
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const MAX_AVATARS = 12;
const MIN_AVATARS = 3;
const MAX_AVATAR_CANDIDATES = 25;
const AVATAR_BATCH_SIZE = 10;
const CACHE_CONTROL = 'public, max-age=0, s-maxage=600, stale-while-revalidate=600';
const RETRY_CACHE = 'public, max-age=0, s-maxage=60';
let fontPromise: Promise<ArrayBuffer> | null = null;

function loadFont(): Promise<ArrayBuffer> {
  if (!fontPromise) {
    fontPromise = readFile(join(process.cwd(), 'public', 'fonts', 'GeistMono-Bold.ttf'))
      .then((data) => Uint8Array.from(data).buffer as ArrayBuffer)
      .catch((error) => { fontPromise = null; throw error; });
  }
  return fontPromise;
}

// Claim images may be hosted externally. Reject obvious local/internal URLs,
// credentials, non-HTTPS schemes, IP literals, and redirects before fetching.
function publicHttpsUrl(value: string): string | null {
  const trimmed = value.trim();
  const input = trimmed;

  try {
    const url = new URL(input);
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

async function fetchBounded(rawUrl: string, maxBytes: number, context: string): Promise<BoundedImageResponse | null> {
  const safeUrl = publicHttpsUrl(rawUrl);
  if (!safeUrl) {
    console.warn('Album OG avatar rejected', { context, reason: 'unsafe URL' });
    return null;
  }
  const url = new URL(safeUrl);
  const warn = (reason: string, details: Record<string, unknown> = {}) =>
    console.warn('Album OG avatar rejected', { context, host: url.hostname, reason, ...details });

  // One deadline for DNS, TLS and the entire response body.
  const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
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
            Accept: 'image/png,image/jpeg,image/webp,image/gif',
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
          const limit = maxBytes;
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


async function loadAvatar(url: string, context: string): Promise<string | null> {
  try {
    const response = await fetchBounded(url, MAX_AVATAR_BYTES, context);
    if (!response || !supportedMime(response.bytes)) return null;
    const { default: sharp } = await import('sharp');
    const png = await sharp(response.bytes, { animated: false, limitInputPixels: 4_000_000 })
      .timeout({ seconds: 3 }).rotate().resize(384, 384, { fit: 'cover', position: 'centre' })
      .png().toBuffer();
    return `data:image/png;base64,${png.toString('base64')}`;
  } catch (error) {
    console.warn('Album OG avatar preprocessing failed', { context, error });
    return null;
  }
}

type Overview = {
  stats: { totalRewardsPaid: number | null; totalRewardsPaidWei: string; bounties: number; completed: number; claims: number; transactions: number; members: number };
  members: { address: string; pfpUrl: string | null; transactions: number }[];
  ogMembers?: { address: string; pfpUrl: string | null }[];
  ogFallbackMembers?: string[];
};

type MosaicAvatar = { kind: 'pfp'; image: string } | { kind: 'pattern'; address: string };

// Same wallet-seeded Bauhaus artwork as components/global/PatternAvatar.tsx.
// Use a local, opaque square SVG instead of the sidebar's circular wrapper.
// Only fixed colors and computed numbers enter the SVG; no external assets.
function patternSvg(address: string): Buffer {
  const palette = ['#0d0202', '#ffffff', '#ffd447', '#f15e5f', '#2a81d5'];
  const size = 80;
  const center = size / 2;
  let hash = 0;
  for (let i = 0; i < address.length; i++) {
    hash = (hash << 5) - hash + address.charCodeAt(i);
    hash = hash & hash;
  }
  hash = Math.abs(hash);
  const digitAt = (value: number, position: number) => Math.floor(value / Math.pow(10, position)) % 10;
  const signedOffset = (value: number, range: number, digitPosition?: number) => {
    const magnitude = value % range;
    return digitPosition !== undefined && digitAt(value, digitPosition) % 2 === 0 ? -magnitude : magnitude;
  };
  const isSquare = digitAt(hash, 2) % 2 === 0;
  const pieces = Array.from({ length: 4 }, (_, t) => ({
    color: palette[(hash + t) % palette.length],
    translateX: signedOffset(hash * (t + 1), size / 2 - (t + 17), 1),
    translateY: signedOffset(hash * (t + 1), size / 2 - (t + 17), 2),
    rotate: signedOffset(hash * (t + 1), 360),
  }));
  const [, rect, circle, line] = pieces;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="384" height="384" viewBox="0 0 80 80">
    <rect width="80" height="80" fill="${pieces[0].color}"/>
    <rect x="10" y="30" width="80" height="${isSquare ? 80 : 10}" fill="${rect.color}" transform="translate(${rect.translateX} ${rect.translateY}) rotate(${rect.rotate} ${center} ${center})"/>
    <circle cx="40" cy="40" r="16" fill="${circle.color}" transform="translate(${circle.translateX} ${circle.translateY})"/>
    <line x1="0" y1="40" x2="80" y2="40" stroke-width="2" stroke="${line.color}" transform="translate(${line.translateX} ${line.translateY}) rotate(${line.rotate} ${center} ${center})"/>
  </svg>`);
}


async function getOverview(album: string): Promise<Overview> {
  // Use the existing canonical cached endpoint, not independent DB queries.
  // Never derive the internal service origin from request headers.
  const url = new URL('/api/album-info', APP_URL);
  url.searchParams.set('album', album);
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(8000), next: { revalidate: 600 } });
  if (!response.ok) throw new Error(`Album info returned ${response.status}`);
  const data = await response.json() as Overview;
  if (!data?.stats || !Array.isArray(data.members) ||
      typeof data.stats.totalRewardsPaidWei !== 'string' || !/^\d+$/.test(data.stats.totalRewardsPaidWei) ||
      !['bounties', 'completed', 'claims', 'transactions', 'members'].every((key) => {
        const n = data.stats[key as 'bounties' | 'completed' | 'claims' | 'transactions' | 'members'];
        return Number.isSafeInteger(n) && n >= 0;
      })) throw new Error('Invalid or outdated album info');
  return data;
}

function paidLabel(stats: Overview['stats']): string {
  if (typeof stats.totalRewardsPaid === 'number' && Number.isFinite(stats.totalRewardsPaid) && stats.totalRewardsPaid >= 0) {
    return stats.totalRewardsPaid.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  }
  // Price data can be absent. Explicitly label the ETH-only fallback.
  const wei = BigInt(stats.totalRewardsPaidWei);
  const weiPerEth = BigInt('1000000000000000000');
  const whole = wei / weiPerEth;
  const fraction = (wei % weiPerEth).toString().padStart(18, '0').slice(0, 4).replace(/0+$/, '');
  return `${whole}${fraction ? '.' + fraction : ''} eth`;
}

function SimpleCard({ album, isOg }: { album: string; isOg: boolean }) {
  return (
    <div style={{ height: '100%', width: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', position: 'relative', background: BRAND_BG, padding: isOg ? '42px' : '24px', color: 'white', fontFamily: 'GeistMono' }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '0 24px' }}>
        <h2 style={{ fontSize: isOg ? 76 : 48, fontWeight: 700, letterSpacing: 0.6, textAlign: 'center', maxWidth: '90%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{album}</h2>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: isOg ? 298 : 208 }}>
        <img src={LOGO} width={isOg ? 186 : 116} alt='POIDH Logo' />
      </div>
    </div>
  );
}

// At 1200 x 630, a 4 x 3 grid occupies exactly 840 x 630:
// twelve 210px squares. The preview has a different aspect ratio.
function getMosaicDimensions(isOg: boolean) {
  return isOg
    ? { width: 840, height: 630, leftWidth: 360 }
    : { width: 396, height: 400, leftWidth: 204 };
}

// Use only real, distinct ranked member images. Prefer complete rows over
// repeating members or leaving holes. For smaller groups and the narrower
// preview format, equal rectangular crops fill the entire panel.
function getMosaicTiles(count: number, isOg: boolean) {
  const { width, height } = getMosaicDimensions(isOg);
  const [columns, rows] = count >= 12 ? [4, 3]
    : count >= 9 ? [3, 3]
    : count >= 8 ? [4, 2]
    : count >= 6 ? [3, 2]
    : count >= 4 ? [2, 2]
    : count === 3 ? [3, 1]
    : [0, 0];
  if (!columns || count > MAX_AVATARS) throw new Error('Invalid album mosaic avatar count');
  return Array.from({ length: columns * rows }, (_, i) => {
    const col = i % columns;
    const row = Math.floor(i / columns);
    const left = Math.floor(col * width / columns);
    const right = Math.floor((col + 1) * width / columns);
    const top = Math.floor(row * height / rows);
    const bottom = Math.floor((row + 1) * height / rows);
    return { left, top, width: right - left, height: bottom - top };
  });
}

// Pre-crop using Sharp rather than depending on the OG renderer to support
// object-fit. Inputs are sanitized PFP PNGs or locally generated pattern SVGs.
async function buildMosaic(avatars: MosaicAvatar[], isOg: boolean): Promise<string> {
  const { default: sharp } = await import('sharp');
  const { width, height } = getMosaicDimensions(isOg);
  const tiles = getMosaicTiles(avatars.length, isOg);
  const layers = await Promise.all(tiles.map(async (tile, i) => {
    const avatar = avatars[i];
    const bytes = avatar.kind === 'pattern'
      ? patternSvg(avatar.address)
      : Buffer.from(avatar.image.slice(avatar.image.indexOf(',') + 1), 'base64');
    const input = await sharp(bytes, { limitInputPixels: 4_000_000 })
      .timeout({ seconds: 3 })
      .resize(tile.width, tile.height, { fit: 'cover', position: 'centre' })
      .flatten({ background: '#163a55' })
      .png().toBuffer();
    return { input, left: tile.left, top: tile.top };
  }));
  const png = await sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .timeout({ seconds: 3 }).composite(layers).png().toBuffer();
  return `data:image/png;base64,${png.toString('base64')}`;
}

function RichCard({ album, isOg, stats, mosaic }: { album: string; isOg: boolean; stats: Overview['stats']; mosaic: string }) {
  const { width: mosaicWidth, height, leftWidth } = getMosaicDimensions(isOg);
  const paddingLeft = isOg ? 42 : 20;
  const paddingRight = isOg ? 24 : 14;
  const contentWidth = leftWidth - paddingLeft - paddingRight;
  const paid = paidLabel(stats);
  const fitFont = (value: string, max: number) =>
    Math.min(max, Math.floor(contentWidth / Math.max(1, Array.from(value).length) / 0.66));
  const nameMin = isOg ? 25 : 16;
  const maxNameChars = Math.max(1, Math.floor(contentWidth / (nameMin * 0.66)));
  const chars = Array.from(album);
  const name = chars.length > maxNameChars ? chars.slice(0, maxNameChars - 1).join('') + '…' : album;
  const rewardLabel = paid.endsWith(' eth') ? 'eth rewards paid' : 'total rewards paid';
  // Anchor the text groups to the first two thirds of the card. With a
  // three-row mosaic these are the exact row boundaries; smaller mosaics
  // retain the same left-side composition.
  const firstRowEnd = Math.floor(height / 3);
  const secondRowEnd = Math.floor(height * 2 / 3);
  return (
    <div style={{ height: '100%', width: '100%', display: 'flex', alignItems: 'stretch', background: BRAND_BG, color: '#ffffff', fontFamily: 'GeistMono' }}>
      <div style={{ display: 'flex', position: 'relative', width: leftWidth, height, flexShrink: 0, flexDirection: 'column' }}>
        <div style={{ display: 'flex', position: 'absolute', top: 0, left: paddingLeft, width: contentWidth, height: firstRowEnd, flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', maxWidth: '100%', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', fontSize: Math.max(nameMin, fitFont(name, isOg ? 76 : 48)), lineHeight: 1.1, fontWeight: 700 }}>{name}</div>
          <div style={{ display: 'flex', fontSize: fitFont('a poidh album', isOg ? 25 : 17), lineHeight: 1.1, color: '#eaf4ff', marginTop: isOg ? 10 : 6, whiteSpace: 'nowrap' }}>a poidh album</div>
        </div>
        <div style={{ display: 'flex', position: 'absolute', top: firstRowEnd, left: paddingLeft, width: contentWidth, height: secondRowEnd - firstRowEnd, flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'flex-start' }}>
          <div style={{ display: 'flex', fontSize: fitFont(paid, isOg ? 64 : 36), lineHeight: 1.1, whiteSpace: 'nowrap' }}>{paid}</div>
          <div style={{ display: 'flex', fontSize: fitFont(rewardLabel, isOg ? 25 : 16), lineHeight: 1.1, color: '#eaf4ff', marginTop: isOg ? 10 : 6, whiteSpace: 'nowrap' }}>{rewardLabel}</div>
        </div>
        <div style={{ display: 'flex', position: 'absolute', left: paddingLeft, bottom: isOg ? 42 : 24, flexShrink: 0, justifyContent: 'flex-start', alignItems: 'center' }}><img src={LOGO} width={isOg ? 186 : 116} alt='POIDH Logo' /></div>
      </div>
      <img src={mosaic} alt='' width={mosaicWidth} height={height} style={{ flexShrink: 0 }} />
    </div>
  );
}

// Prioritize cached PFPs, preserving activity rank and the existing download
// cap. Fill remaining slots with distinct, real members' local patterns.
function validMemberAddress(value: unknown): string | null {
  if (typeof value !== 'string' || !/^0x[0-9a-f]{40}$/i.test(value)) return null;
  const address = value.toLowerCase();
  return address === '0x0000000000000000000000000000000000000000' ? null : address;
}

async function loadAlbumAvatars(overview: Overview, album: string): Promise<{ avatars: MosaicAvatar[]; hadFailures: boolean; loadedPfps: number }> {
  const pool = Array.isArray(overview.ogMembers) ? overview.ogMembers : overview.members;
  const candidates: { address: string; pfpUrl: string }[] = [];
  const seenCandidates = new Set<string>();
  for (const member of pool) {
    if (candidates.length >= MAX_AVATAR_CANDIDATES) break;
    const address = validMemberAddress(member?.address);
    if (!address || seenCandidates.has(address) || typeof member.pfpUrl !== 'string' || !member.pfpUrl) continue;
    seenCandidates.add(address);
    candidates.push({ address, pfpUrl: member.pfpUrl });
  }
  const target = Math.min(MAX_AVATARS, overview.stats.members);
  const avatars: MosaicAvatar[] = [];
  const represented = new Set<string>();
  let hadFailures = false;
  for (let start = 0; start < candidates.length && avatars.length < target; start += AVATAR_BATCH_SIZE) {
    const batch = candidates.slice(start, start + AVATAR_BATCH_SIZE);
    const loaded = await Promise.all(batch.map((m) => loadAvatar(m.pfpUrl, `${album}:${m.address.slice(0, 6)}`)));
    for (let i = 0; i < loaded.length; i++) {
      const image = loaded[i];
      if (image === null) hadFailures = true;
      else if (avatars.length < target) {
        avatars.push({ kind: 'pfp', image });
        represented.add(batch[i].address);
      }
    }
  }
  const loadedPfps = avatars.length;
  // Old cached API responses still have the sidebar's ranked member list.
  // Use it as a compatible fallback while the updated API propagates.
  const fallback = Array.isArray(overview.ogFallbackMembers)
    ? overview.ogFallbackMembers
    : overview.members.map((m) => m?.address);
  for (const value of [...fallback, ...candidates.map((m) => m.address)]) {
    if (avatars.length >= target) break;
    const address = validMemberAddress(value);
    if (!address || represented.has(address)) continue;
    represented.add(address);
    avatars.push({ kind: 'pattern', address });
  }
  return { avatars, hadFailures, loadedPfps };
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const album = (params.get('album') ?? '').toLowerCase();
  const format = params.get('imageFormat') ?? 'og';
  if (!album || album.length > 128 || /[\x00-\x1f\x7f]/.test(album) || !['og', 'preview'].includes(format) ||
      ['album', 'imageFormat'].some((key) => params.getAll(key).length > 1)) {
    return new Response('Missing or invalid parameters', { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  const isOg = format === 'og';
  try {
    const fontData = await loadFont();
    const render = async (card: JSX.Element, cacheControl: string) => {
      const image = new ImageResponse(card, { width: isOg ? 1200 : 600, height: isOg ? 630 : 400,
        fonts: [{ name: 'GeistMono', data: fontData, style: 'normal', weight: 700 }] });
      return new Response(await image.arrayBuffer(), { headers: { 'Content-Type': 'image/png', 'Cache-Control': cacheControl } });
    };
    let overview: Overview;
    try { overview = await getOverview(album); }
    catch (error) {
      console.warn('Album OG stats unavailable; rendering simple card', { album, error });
      return await render(<SimpleCard album={album} isOg={isOg} />, RETRY_CACHE);
    }
    const { stats } = overview;
    if (stats.members < 3 || BigInt(stats.totalRewardsPaidWei) < MIN_PAID_WEI) {
      return await render(<SimpleCard album={album} isOg={isOg} />, CACHE_CONTROL);
    }
    const { avatars, hadFailures, loadedPfps } = await loadAlbumAvatars(overview, album);
    // Missing PFPs are normal. Retry sooner only for a failed download that
    // could have filled a pattern slot, or an older cached overview response.
    const retry = !Array.isArray(overview.ogMembers) || !Array.isArray(overview.ogFallbackMembers) ||
      (hadFailures && loadedPfps < Math.min(MAX_AVATARS, stats.members));
    if (avatars.length < MIN_AVATARS) {
      return await render(<SimpleCard album={album} isOg={isOg} />, retry ? RETRY_CACHE : CACHE_CONTROL);
    }
    try {
      const mosaic = await buildMosaic(avatars, isOg);
      return await render(<RichCard album={album} isOg={isOg} stats={stats} mosaic={mosaic} />, retry ? RETRY_CACHE : CACHE_CONTROL);
    } catch (error) {
      console.warn('Album OG mosaic render failed; rendering simple card', { album, error });
      return await render(<SimpleCard album={album} isOg={isOg} />, RETRY_CACHE);
    }
  } catch (error) {
    console.error('Album OG generation failed', { album, error });
    return new Response('Failed to generate album OG image', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
