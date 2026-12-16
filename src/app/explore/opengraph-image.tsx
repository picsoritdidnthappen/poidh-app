import { ImageResponse } from 'next/server';

export const runtime = 'edge';

export const alt = 'explore bounties on poidh';
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = 'image/png';

export default async function Image() {
  const fontData = await loadFont();

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          position: 'relative',
          overflow: 'hidden',
          background:
            'linear-gradient(to bottom, #2a81d5, #70aae2, #6fa9e1, #2a81d5)',
          color: 'white',
          fontFamily: '"GeistMono"',
        }}
      >
        {/* subtle card outline */}
        <div
          style={{
            position: 'absolute',
            inset: 22,
            borderRadius: 28,
            border: '2px solid rgba(255,255,255,0.18)',
          }}
        />

        {/* subtle blueprint-style lines */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            right: 0,
            width: '42%',
            display: 'flex',
          }}
        >
          <div
            style={{
              position: 'absolute',
              top: -40,
              right: 20,
              width: 520,
              height: 520,
              borderRadius: '50%',
              border: '2px solid rgba(255,255,255,0.12)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              top: 70,
              right: 110,
              width: 360,
              height: 360,
              borderRadius: '50%',
              border: '2px solid rgba(255,255,255,0.10)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: 95,
              width: 2,
              background: 'rgba(255,255,255,0.08)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              right: 120,
              width: 2,
              background: 'rgba(255,255,255,0.08)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              left: 10,
              right: 20,
              top: 218,
              height: 2,
              background: 'rgba(255,255,255,0.08)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              left: 10,
              right: 20,
              top: 416,
              height: 2,
              background: 'rgba(255,255,255,0.08)',
            }}
          />
        </div>

        {/* left content */}
        <div
          style={{
            width: '58%',
            height: '100%',
            padding: '60px 54px 48px 54px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            zIndex: 2,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                fontSize: 54,
                lineHeight: 1.08,
                fontWeight: 700,
                letterSpacing: 0.2,
                marginBottom: 18,
              }}
            >
              explore bounties on poidh
              <span
                style={{
                  display: 'flex',
                  marginLeft: 18,
                  fontSize: 48,
                }}
              >
                🔎
              </span>
            </div>

            <div
              style={{
                display: 'flex',
                fontSize: 26,
                lineHeight: 1.35,
                color: 'rgba(255,255,255,0.88)',
                maxWidth: 540,
                marginBottom: 26,
              }}
            >
              discover albums, bounties, and users across the poidh network
            </div>

            {/* search bar */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                width: 560,
                height: 76,
                borderRadius: 999,
                border: '2px solid rgba(255,255,255,0.28)',
                background: 'rgba(12, 53, 92, 0.14)',
                padding: '0 18px 0 28px',
                marginBottom: 26,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flex: 1,
                  fontSize: 28,
                  color: 'rgba(255,255,255,0.94)',
                }}
              >
                search by keyword
              </div>

              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: '50%',
                  background: '#ef5c67',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 28,
                  color: 'white',
                }}
              >
                ⌕
              </div>
            </div>

            {/* tabs */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                marginBottom: 22,
              }}
            >
              <Pill label='albums' />
              <Pill label='bounties' active />
              <Pill label='users' />
            </div>

            {/* mini filter row */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <MiniChip label='accepting claims' active />
              <MiniChip label='highest rewards' />
              <MiniChip label='hidden gems' />
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
            }}
          >
            <img
              src='https://poidh.xyz/Logo_poidh.svg'
              width={168}
              height={86}
              alt='poidh logo'
              style={{ objectFit: 'contain' }}
            />

            <div
              style={{
                display: 'flex',
                fontSize: 22,
                color: 'rgba(255,255,255,0.76)',
              }}
            >
              search • discover • create
            </div>
          </div>
        </div>

        {/* right hero panel */}
        <div
          style={{
            width: '42%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            paddingRight: 48,
            zIndex: 2,
          }}
        >
          <div
            style={{
              width: 320,
              height: 320,
              borderRadius: 44,
              border: '2px solid rgba(255,255,255,0.18)',
              background: 'rgba(255,255,255,0.10)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative',
              transform: 'rotate(8deg)',
              boxShadow: '0 0 0 1px rgba(255,255,255,0.04) inset',
            }}
          >
            <div
              style={{
                fontSize: 150,
                lineHeight: 1,
                display: 'flex',
                transform: 'rotate(-8deg)',
                opacity: 0.94,
              }}
            >
              🔎
            </div>

            <div
              style={{
                position: 'absolute',
                bottom: 20,
                left: 20,
                right: 20,
                display: 'flex',
                gap: 10,
                justifyContent: 'center',
                transform: 'rotate(-8deg)',
              }}
            >
              <Badge label='albums' />
              <Badge label='bounties' active />
              <Badge label='users' />
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        {
          name: 'GeistMono',
          data: fontData,
          style: 'normal',
        },
      ],
    }
  );
}

function Pill({
  label,
  active = false,
}: {
  label: string;
  active?: boolean;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '14px 26px',
        borderRadius: 999,
        fontSize: 24,
        lineHeight: 1,
        border: active
          ? '2px solid rgba(239,92,103,0.95)'
          : '2px solid rgba(255,255,255,0.26)',
        background: active ? '#ef5c67' : 'rgba(255,255,255,0.06)',
        color: 'white',
      }}
    >
      {label}
    </div>
  );
}

function MiniChip({
  label,
  active = false,
}: {
  label: string;
  active?: boolean;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '10px 18px',
        borderRadius: 999,
        fontSize: 20,
        lineHeight: 1,
        border: active
          ? '2px solid rgba(239,92,103,0.95)'
          : '2px solid rgba(255,255,255,0.22)',
        background: active ? 'rgba(239,92,103,0.14)' : 'rgba(255,255,255,0.04)',
        color: 'rgba(255,255,255,0.94)',
      }}
    >
      {label}
    </div>
  );
}

function Badge({
  label,
  active = false,
}: {
  label: string;
  active?: boolean;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '8px 16px',
        borderRadius: 999,
        fontSize: 16,
        lineHeight: 1,
        border: active
          ? '1.5px solid rgba(239,92,103,0.95)'
          : '1.5px solid rgba(255,255,255,0.26)',
        background: active ? '#ef5c67' : 'rgba(255,255,255,0.06)',
        color: 'white',
      }}
    >
      {label}
    </div>
  );
}

async function loadFont(): Promise<ArrayBuffer> {
  const fontUrl = new URL(
    '../../../public/fonts/GeistMono-Bold.ttf',
    import.meta.url
  );

  const response = await fetch(fontUrl);

  if (!response.ok) {
    throw new Error(`Failed to load font: ${response.status}`);
  }

  return response.arrayBuffer();
}
