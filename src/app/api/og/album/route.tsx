import { ImageResponse } from '@vercel/og';

export const runtime = 'edge';

type AlbumInfoResponse = {
  album?: string;
  totalRewardsPaidUsd?: number | string;
  totalPaidUsd?: number | string;
  memberCount?: number;
  members?: number;
  memberPfps?: string[];
  communityPfps?: string[];
};

const OG_WIDTH = 1200;
const OG_HEIGHT = 630;
const CARD_WIDTH = 600;
const CARD_HEIGHT = 400;

const OG_CONTENT_HEIGHT = 520;
const OG_FOOTER_HEIGHT = 110;

const CARD_CONTENT_HEIGHT = 320;
const CARD_FOOTER_HEIGHT = 80;

const MIN_PFPS_TO_RENDER = 3;
const MIN_TOTAL_PAID_USD = 0.01;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const params = url.searchParams;

  const album = params.get('album');
  const imageFormat = params.get('imageFormat') || 'og';

  if (!album) {
    return new Response('Missing or invalid parameters', { status: 400 });
  }

  const isOg = imageFormat === 'og';
  const width = isOg ? OG_WIDTH : CARD_WIDTH;
  const height = isOg ? OG_HEIGHT : CARD_HEIGHT;
  const contentHeight = isOg ? OG_CONTENT_HEIGHT : CARD_CONTENT_HEIGHT;
  const footerHeight = isOg ? OG_FOOTER_HEIGHT : CARD_FOOTER_HEIGHT;

  const fontData = await loadFont();
  const albumInfo = await fetchAlbumInfo(url, album);

  const totalRewardsPaidUsd = Number(
    albumInfo.totalRewardsPaidUsd ?? albumInfo.totalPaidUsd ?? 0
  );

  const memberPfps = dedupeValidUrls(
    Array.isArray(albumInfo.memberPfps)
      ? albumInfo.memberPfps
      : Array.isArray(albumInfo.communityPfps)
        ? albumInfo.communityPfps
        : []
  );

  const shouldFallback =
    !Number.isFinite(totalRewardsPaidUsd) ||
    totalRewardsPaidUsd < MIN_TOTAL_PAID_USD ||
    memberPfps.length < MIN_PFPS_TO_RENDER;

  if (shouldFallback) {
    return new ImageResponse(renderFallback(album, isOg), {
      width,
      height,
      fonts: [
        {
          name: 'GeistMono',
          data: fontData,
          style: 'normal',
          weight: 700,
        },
      ],
    });
  }

  const gridColumns = 4;
  const gridRows = 3;
  const gridCellCount = gridColumns * gridRows;

  const tiledPfps = Array.from({ length: gridCellCount }, (_, i) => {
    return memberPfps[i % memberPfps.length];
  });

  const titleFontSize = getAlbumTitleSize(album, isOg);

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          background: '#e5e7eb',
          color: 'white',
          fontFamily: '"GeistMono", sans-serif',
        }}
      >
        <div
          style={{
            width: '100%',
            height: contentHeight,
            display: 'flex',
            background:
              'linear-gradient(to bottom, #2a81d5, #70aae2, #6fa9e1, #2a81d5)',
          }}
        >
          <div
            style={{
              width: isOg ? 430 : 225,
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              padding: isOg ? '72px 28px 36px 48px' : '48px 20px 24px 28px',
              boxSizing: 'border-box',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                marginTop: isOg ? 8 : 6,
              }}
            >
              <div
                style={{
                  fontSize: titleFontSize,
                  fontWeight: 700,
                  lineHeight: 1.04,
                  letterSpacing: 0.3,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  maxWidth: '100%',
                }}
              >
                {album.toLowerCase()}
              </div>

              <div
                style={{
                  marginTop: isOg ? 12 : 10,
                  fontSize: isOg ? 22 : 16,
                  opacity: 0.95,
                }}
              >
                a poidh album
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  marginTop: isOg ? 132 : 72,
                }}
              >
                <div
                  style={{
                    fontSize: isOg ? 24 : 16,
                    opacity: 0.96,
                  }}
                >
                  total rewards paid
                </div>

                <div
                  style={{
                    marginTop: isOg ? 8 : 6,
                    fontSize: isOg ? 64 : 40,
                    fontWeight: 700,
                    lineHeight: 1,
                    letterSpacing: 0.3,
                  }}
                >
                  {formatUsd(totalRewardsPaidUsd)}
                </div>
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'flex-end',
              }}
            >
              <img
                src='https://poidh.xyz/Logo_poidh.svg'
                width={isOg ? 186 : 116}
                alt='poidh logo'
              />
            </div>
          </div>

          <div
            style={{
              flex: 1,
              height: '100%',
              display: 'grid',
              gridTemplateColumns: `repeat(${gridColumns}, 1fr)`,
              gridTemplateRows: `repeat(${gridRows}, 1fr)`,
              gap: 0,
              overflow: 'hidden',
              margin: 0,
              padding: 0,
            }}
          >
            {tiledPfps.map((src, i) => (
              <div
                key={`${src}-${i}`}
                style={{
                  width: '100%',
                  height: '100%',
                  display: 'flex',
                  overflow: 'hidden',
                  margin: 0,
                  padding: 0,
                  backgroundColor: '#9ca3af',
                }}
              >
                <img
                  src={src}
                  alt={`community member ${i + 1}`}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    margin: 0,
                    padding: 0,
                  }}
                />
              </div>
            ))}
          </div>
        </div>

        <div
          style={{
            width: '100%',
            height: footerHeight,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            background: '#e5e7eb',
            color: '#111111',
            padding: isOg ? '18px 42px' : '14px 24px',
            boxSizing: 'border-box',
          }}
        >
          <div
            style={{
              fontSize: isOg ? 28 : 18,
              color: '#6b7280',
              lineHeight: 1,
            }}
          >
            {url.host.toUpperCase()}
          </div>

          <div
            style={{
              marginTop: isOg ? 14 : 10,
              fontSize: isOg ? 34 : 24,
              fontWeight: 700,
              lineHeight: 1.05,
              color: '#111111',
            }}
          >
            {album.toLowerCase()} bounties on poidh
          </div>
        </div>
      </div>
    ),
    {
      width,
      height,
      fonts: [
        {
          name: 'GeistMono',
          data: fontData,
          style: 'normal',
          weight: 700,
        },
      ],
    }
  );
}

function renderFallback(album: string, isOg: boolean) {
  return (
    <div
      style={{
        height: '100%',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        position: 'relative',
        background:
          'linear-gradient(to bottom, #2a81d5, #70aae2, #6fa9e1, #2a81d5)',
        padding: isOg ? '42px' : '24px',
        color: 'white',
        fontFamily: '"GeistMono", sans-serif',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 0,
          bottom: 0,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          padding: '0 24px',
        }}
      >
        <h2
          style={{
            fontSize: isOg ? 76 : 48,
            fontWeight: 700,
            letterSpacing: 0.6,
            textAlign: 'center',
            maxWidth: '90%',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {album.toLowerCase()}
        </h2>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: isOg ? 298 : 208,
        }}
      >
        <img
          src='https://poidh.xyz/Logo_poidh.svg'
          width={isOg ? 186 : 116}
          alt='poidh logo'
        />
      </div>
    </div>
  );
}

async function fetchAlbumInfo(
  requestUrl: URL,
  album: string
): Promise<AlbumInfoResponse> {
  try {
    const infoUrl = new URL('/api/og/album-info', requestUrl.origin);
    infoUrl.searchParams.set('album', album);

    const response = await fetch(infoUrl.toString(), {
      cache: 'no-store',
    });

    if (!response.ok) {
      return {};
    }

    return (await response.json()) as AlbumInfoResponse;
  } catch {
    return {};
  }
}

function dedupeValidUrls(urls: string[]) {
  const seen = new Set<string>();

  return urls
    .map((url) => String(url || '').trim())
    .filter((url) => /^https?:\/\//i.test(url))
    .filter((url) => {
      if (seen.has(url)) return false;
      seen.add(url);
      return true;
    });
}

function formatUsd(value: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(value);
}

function getAlbumTitleSize(album: string, isOg: boolean) {
  const length = album.length;

  if (isOg) {
    if (length <= 12) return 62;
    if (length <= 18) return 56;
    if (length <= 24) return 50;
    return 44;
  }

  if (length <= 12) return 38;
  if (length <= 18) return 34;
  if (length <= 24) return 30;
  return 26;
}

async function loadFont(): Promise<ArrayBuffer> {
  const fontUrl = new URL(
    '../../../../../public/fonts/GeistMono-Bold.ttf',
    import.meta.url
  );
  return fetch(fontUrl).then((r) => r.arrayBuffer());
}
