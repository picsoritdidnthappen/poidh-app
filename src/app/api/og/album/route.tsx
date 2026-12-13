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
      .timeout({ seconds: 3 }).rotate().resize(160, 160, { fit: 'cover', position: 'centre' })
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
};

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

const count = (n: number) => n.toLocaleString('en-US');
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

function RichCard({ album, isOg, stats, avatars }: { album: string; isOg: boolean; stats: Overview['stats']; avatars: string[] }) {
  const showAvatars = avatars.length >= 3;
  const firstRow = Math.ceil(avatars.length / 2);
  const rows = avatars.length <= 5 ? [avatars] : [avatars.slice(0, firstRow), avatars.slice(firstRow)];
  const size = isOg ? (avatars.length <= 3 ? 132 : avatars.length <= 5 ? 94 : 88) : (avatars.length <= 3 ? 68 : 42);
  const gap = isOg ? 13 : 6;
  const titleSize = Math.min(isOg ? 70 : 39, Math.floor((isOg ? 1100 : 550) / Math.max(1, Array.from(album).length) / 0.65));
  const paid = paidLabel(stats);
  const statsRows = [
    `${count(stats.bounties)} bounties`, `${count(stats.claims)} claims`,
    `${count(stats.transactions)} transactions`, `${count(stats.members)} ${showAvatars ? 'members' : 'community members'}`,
  ];
  return (
    <div style={{ height: '100%', width: '100%', display: 'flex', flexDirection: 'column', background: BRAND_BG, padding: isOg ? '42px' : '24px', color: '#ffffff', fontFamily: 'GeistMono', justifyContent: 'space-between' }}>
      <div style={{ display: 'flex', flexDirection: 'column', flexShrink: 0, alignItems: showAvatars ? 'flex-start' : 'center' }}>
        <div style={{ display: 'flex', maxWidth: '100%', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', fontSize: Math.max(isOg ? 24 : 16, titleSize), lineHeight: 1.1, fontWeight: 700 }}>{album}</div>
        <div style={{ display: 'flex', fontSize: isOg ? 25 : 17, color: '#eaf4ff', marginTop: isOg ? 10 : 6 }}>a poidh album</div>
      </div>
      <div style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: showAvatars ? 'space-between' : 'center', gap: isOg ? 24 : 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: showAvatars ? 'flex-start' : 'center', width: showAvatars ? (isOg ? 530 : 278) : '100%', flexShrink: 0 }}>
          <div style={{ display: 'flex', fontSize: isOg ? 24 : 15, color: '#eaf4ff' }}>{paid.endsWith(' eth') ? 'eth rewards paid' : 'total rewards paid'}</div>
          <div style={{ display: 'flex', fontSize: Math.max(isOg ? 26 : 17, Math.min(isOg ? 54 : 30, Math.floor((showAvatars ? (isOg ? 530 : 278) : (isOg ? 1100 : 550)) / Math.max(1, paid.length) / 0.65))), lineHeight: 1.1, marginTop: isOg ? 7 : 4, marginBottom: isOg ? 24 : 12 }}>{paid}</div>
          {statsRows.map((line) => <div key={line} style={{ display: 'flex', fontSize: isOg ? 26 : 16, lineHeight: 1.2, marginBottom: isOg ? 10 : 5 }}>{line}</div>)}
        </div>
        {showAvatars && <div style={{ display: 'flex', flex: 1, minWidth: 0, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap }}>
          {rows.map((row, i) => <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap }}>
            {row.map((src, j) => <div key={j} style={{ display: 'flex', width: size, height: size, flexShrink: 0, borderRadius: '50%', overflow: 'hidden', border: `${isOg ? 3 : 2}px solid #ffffff` }}>
              <img src={src} alt='' width={size - (isOg ? 6 : 4)} height={size - (isOg ? 6 : 4)} style={{ objectFit: 'cover', borderRadius: '50%' }} />
            </div>)}
          </div>)}
          <div style={{ display: 'flex', marginTop: isOg ? 8 : 4, fontSize: isOg ? 21 : 12, color: '#eaf4ff' }}>most active members</div>
        </div>}
      </div>
      <div style={{ display: 'flex', flexShrink: 0, justifyContent: showAvatars ? 'flex-start' : 'center', alignItems: 'center' }}><img src={LOGO} width={isOg ? 186 : 116} alt='POIDH Logo' /></div>
    </div>
  );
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
    // Sidebar already orders members by qualifying tx count. Only use its top ten.
    const candidates = overview.members.slice(0, 10).filter((m) => typeof m.pfpUrl === 'string' && m.pfpUrl.length > 0);
    const avatars = candidates.length < 3 ? [] : (await Promise.all(candidates.map((m) => loadAvatar(m.pfpUrl!, `${album}:${m.address.slice(0, 6)}`)))).filter((src): src is string => src !== null);
    const usable = avatars.length >= 3 ? avatars : [];
    try {
      return await render(<RichCard album={album} isOg={isOg} stats={stats} avatars={usable} />, avatars.length < candidates.length && candidates.length >= 3 ? RETRY_CACHE : CACHE_CONTROL);
    } catch (error) {
      console.warn('Album OG rich render failed', { album, error });
      if (usable.length) {
        try { return await render(<RichCard album={album} isOg={isOg} stats={stats} avatars={[]} />, RETRY_CACHE); }
        catch (retryError) { console.warn('Album OG stats-only render failed', { album, error: retryError }); }
      }
      return await render(<SimpleCard album={album} isOg={isOg} />, RETRY_CACHE);
    }
  } catch (error) {
    console.error('Album OG generation failed', { album, error });
    return new Response('Failed to generate album OG image', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
