import { formatWalletAddress, resolveHumanReadableNames } from '@/utils/web3';
import { ImageResponse } from '@vercel/og';

export const runtime = 'edge';

const truncateName = (name: string, maxLength: number) =>
  name.length <= maxLength ? name : `${name.slice(0, maxLength - 2)}..`;

function readNumber(value: string | null): number | null {
  if (value === null || value.trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

const formatCount = (value: number) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value);

function formatUSD(value: number): string {
  if (value > 0 && value < 0.01) return '<$0.01';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: value < 100 ? 2 : 0,
  }).format(value);
}

type Metric = { label: string; value: string };

function getMetrics(params: URLSearchParams): [Metric, Metric] | null {
  const won = readNumber(params.get('bountiesWon'));
  const paid = readNumber(params.get('bountiesPaid'));
  const earnedUSD = readNumber(params.get('usdEarned'));
  const paidUSD = readNumber(params.get('usdPaid'));

  if (
    won !== null && Number.isSafeInteger(won) && won >= 0 &&
    paid !== null && Number.isSafeInteger(paid) && paid >= 0 &&
    earnedUSD !== null && earnedUSD >= 0 &&
    paidUSD !== null && paidUSD >= 0
  ) {
    return [
      won >= paid
        ? { label: '🏆 bounties won', value: formatCount(won) }
        : { label: '🏆 bounties paid', value: formatCount(paid) },
      earnedUSD >= paidUSD
        ? { label: '💰 earned', value: formatUSD(earnedUSD) }
        : { label: '💰 contributed', value: formatUSD(paidUSD) },
    ];
  }

  // Keep previously generated OG image URLs working. Never reinterpret
  // total claims or total bounties as wins or completed payouts.
  if (['bountiesWon', 'bountiesPaid', 'usdEarned', 'usdPaid'].some((key) => params.has(key))) {
    return null;
  }
  const totalBounties = readNumber(params.get('totalBounties'));
  const totalClaims = readNumber(params.get('totalClaims'));
  if (
    totalBounties === null || !Number.isSafeInteger(totalBounties) || totalBounties < 0 ||
    totalClaims === null || !Number.isSafeInteger(totalClaims) || totalClaims < 0
  ) return null;

  return [
    { label: '🏆 total bounties', value: formatCount(totalBounties) },
    { label: 'total claims', value: formatCount(totalClaims) },
  ];
}

function fitValue(value: string, maxSize: number, maxWidth: number) {
  return Math.min(maxSize, Math.floor(maxWidth / Math.max(1, value.length * 0.68)));
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const address = searchParams.get('address')?.toLowerCase();
  const score = readNumber(searchParams.get('poidhScore'));
  const imageFormat = searchParams.get('imageFormat');
  const metrics = getMetrics(searchParams);

  if (
    !address || !/^0x[0-9a-f]{40}$/.test(address) ||
    score === null || !metrics ||
    (imageFormat !== 'og' && imageFormat !== 'preview')
  ) {
    return new Response('Missing or invalid parameters', { status: 400 });
  }

  try {
    const [resolvedNames, fontData, pixeloidFontData, farcasterProfile] =
      await Promise.all([
        resolveHumanReadableNames([address]).catch(() => null),
        fetch(
          new URL('../../../../../public/fonts/GeistMono-Regular.ttf', import.meta.url)
        ).then((res) => res.arrayBuffer()),
        fetch(
          new URL('../../../../../public/fonts/PixeloidSans-Regular.ttf', import.meta.url)
        ).then((res) => res.arrayBuffer()),
        loadFarcasterProfile(address),
      ]);

    const isOg = imageFormat === 'og';
    const name = farcasterProfile?.username || resolvedNames?.[address] || '';
    const shortAddress = formatWalletAddress(address);
    const displayName = name ? truncateName(name, isOg ? 34 : 26) : shortAddress;
    const scoreText = formatCount(score);
    const avatarSize = isOg ? 112 : 76;
    const identityWidth = (isOg ? 1124 : 552) -
      (farcasterProfile?.pfp_url ? avatarSize + (isOg ? 20 : 12) : 0);

    return new ImageResponse(
      (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: isOg ? 38 : 24,
            background: 'linear-gradient(to bottom, #2a81d5, #70aae2, #6fa9e1, #2a81d5)',
            color: '#ffffff',
            fontFamily: 'GeistMono',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: isOg ? 20 : 12, width: '100%' }}>
            {farcasterProfile?.pfp_url && (
              <div style={{ display: 'flex', width: avatarSize, height: avatarSize, flexShrink: 0, borderRadius: '50%', overflow: 'hidden', border: '2px solid rgba(255,255,255,0.75)' }}>
                <img src={farcasterProfile.pfp_url} width={avatarSize} height={avatarSize} alt='Profile picture' style={{ objectFit: 'cover' }} />
              </div>
            )}
            <div style={{ display: 'flex', fontSize: fitValue(displayName, isOg ? 52 : 32, identityWidth - 8), color: '#ffffff' }}>
              {displayName}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: isOg ? 14 : 10, width: '100%' }}>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                height: isOg ? 184 : 114,
                gap: isOg ? 9 : 6,
                border: '1px solid rgba(255,255,255,0.42)',
                borderRadius: isOg ? 24 : 16,
                background: 'rgba(16,57,96,0.30)',
              }}
            >
              <div style={{ display: 'flex', fontSize: isOg ? 28 : 18, color: '#ffffff' }}>poidh score</div>
              <div
                style={{
                  display: 'flex',
                  fontFamily: 'PixeloidSans',
                  fontSize: fitValue(scoreText, isOg ? 90 : 54, isOg ? 1000 : 480),
                  color: '#ff6f6f',
                  lineHeight: 1.1,
                  letterSpacing: isOg ? 2 : 1,
                  textShadow: isOg
                    ? '-2px -2px 0 #ffffff, 2px -2px 0 #ffffff, -2px 2px 0 #ffffff, 2px 2px 0 #ffffff'
                    : '-1px -1px 0 #ffffff, 1px -1px 0 #ffffff, -1px 1px 0 #ffffff, 1px 1px 0 #ffffff',
                }}
              >
                {scoreText}
              </div>
            </div>

            <div style={{ display: 'flex', width: '100%', gap: isOg ? 14 : 10 }}>
              {metrics.map(({ label, value }) => (
                <div
                  key={label}
                  style={{
                    display: 'flex',
                    flex: 1,
                    flexDirection: 'column',
                    justifyContent: 'center',
                    alignItems: 'center',
                    height: isOg ? 126 : 80,
                    gap: isOg ? 9 : 5,
                    borderRadius: isOg ? 20 : 14,
                    background: 'rgba(16,57,96,0.25)',
                    border: '1px solid rgba(255,255,255,0.34)',
                  }}
                >
                  <div style={{ display: 'flex', fontSize: isOg ? 25 : 16, color: 'rgba(255,255,255,0.9)' }}>{label}</div>
                  <div style={{ display: 'flex', fontSize: fitValue(value, isOg ? 52 : 32, isOg ? 490 : 245), color: '#ffffff', lineHeight: 1.1 }}>{value}</div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start', width: '100%', height: isOg ? 60 : 42 }}>
            <picture>
              <source srcSet='https://poidh.xyz/Logo_poidh.svg' type='image/svg+xml' />
              <img src='https://poidh.xyz/Logo_poidh.svg' width={isOg ? 150 : 100} alt='POIDH Logo' />
            </picture>
          </div>
        </div>
      ),
      {
        width: isOg ? 1200 : 600,
        height: isOg ? 630 : 400,
        fonts: [
          { name: 'GeistMono', data: fontData, style: 'normal' },
          { name: 'PixeloidSans', data: pixeloidFontData, style: 'normal' },
        ],
      }
    );
  } catch (error) {
    console.error('Error generating account OG image:', error);
    return new Response('Error generating image', { status: 500 });
  }
}

async function loadFarcasterProfile(address: string) {
  try {
    const response = await fetch(
      `https://api.neynar.com/v2/farcaster/user/bulk-by-address?addresses=${encodeURIComponent(address)}`,
      {
        headers: {
          'x-api-key': process.env.NEYNAR_API_KEY || '',
          'Content-Type': 'application/json',
        },
      }
    );
    if (!response.ok) return null;
    const users = await response.json();
    const profile = users?.[address.toLowerCase()]?.[0] ?? null;
    if (profile) profile.pfp_url = await getProfilePictureUrl(profile.pfp_url);
    return profile;
  } catch {
    return null;
  }
}

async function getProfilePictureUrl(pfpUrl: string | null | undefined): Promise<string> {
  const fallbackUrl = `${process.env.NEXT_PUBLIC_APP_URL || 'https://poidh.xyz'}/images/unknown.png`;
  if (!pfpUrl) return fallbackUrl;
  try {
    const response = await fetch(pfpUrl, { method: 'HEAD' });
    return response.ok ? pfpUrl : fallbackUrl;
  } catch {
    return fallbackUrl;
  }
}
