import { ImageResponse } from '@vercel/og';
import prisma from 'prisma/prisma';

export const runtime = 'nodejs';

type AlbumSummaryRow = {
  totalRewardsPaidEth: string;
};

type CommunityRow = {
  address: string;
  pfpUrl: string | null;
  txCount: number;
  memberCount: number;
};

const BRAND_BG =
  'linear-gradient(to bottom, #2a81d5, #70aae2, #6fa9e1, #2a81d5)';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const params = url.searchParams;

  const albumParam = params.get('album');
  const imageFormat = params.get('imageFormat') || 'og';

  if (!albumParam) {
    return new Response('Missing or invalid parameters', { status: 400 });
  }

  const album = albumParam.toLowerCase().trim();
  const isOg = imageFormat === 'og';
  const width = isOg ? 1200 : 600;
  const height = isOg ? 630 : 400;

  const fontData = await loadFont();

  const [summary] = await prisma.$queryRaw<AlbumSummaryRow[]>`
    SELECT
      COALESCE(
        SUM(b.amount::numeric / 1000000000000000000::numeric),
        0::numeric
      )::text AS "totalRewardsPaidEth"
    FROM "Bounties" b
    JOIN "BountiesExtra" be
      ON be.bounty_id = b.id
     AND be.chain_id = b.chain_id
    WHERE LOWER(be.album) = LOWER(${album})
      AND b.in_progress = false
      AND b.is_canceled = false
      AND EXISTS (
        SELECT 1
        FROM "Claims" c
        WHERE c.bounty_id = b.id
          AND c.chain_id = b.chain_id
          AND c.is_accepted = true
      )
  `;

  const communityRows = await prisma.$queryRaw<CommunityRow[]>`
    WITH ranked AS (
      SELECT
        t.address,
        ue.pfp_url AS "pfpUrl",
        COUNT(DISTINCT (t.chain_id::text || ':' || LOWER(t.tx)))::integer AS "txCount"
      FROM "Transactions" t
      JOIN "BountiesExtra" be
        ON be.bounty_id = t.bounty_id
       AND be.chain_id = t.chain_id
      LEFT JOIN "UsersExtra" ue
        ON ue.address = t.address
      WHERE LOWER(be.album) = LOWER(${album})
      GROUP BY t.address, ue.pfp_url
      HAVING COUNT(DISTINCT (t.chain_id::text || ':' || LOWER(t.tx))) >= 3
    )
    SELECT
      address,
      "pfpUrl",
      "txCount",
      COUNT(*) OVER()::integer AS "memberCount"
    FROM ranked
    ORDER BY "txCount" DESC, address ASC
    LIMIT 10
  `;

  const totalRewardsPaidEth = Number(summary?.totalRewardsPaidEth ?? '0');
  const communityMemberCount = communityRows[0]?.memberCount ?? 0;

  const usablePfps = communityRows
    .map((row) => row.pfpUrl)
    .filter((pfp): pfp is string => !!pfp && /^https?:\/\//.test(pfp))
    .slice(0, 10);

  const shouldUseSimpleCard =
    communityMemberCount < 3 || totalRewardsPaidEth < 0.01;

  if (shouldUseSimpleCard) {
    return new ImageResponse(buildSimpleCard(album, isOg), {
      width,
      height,
      fonts: [
        {
          name: 'GeistMono',
          data: fontData,
          style: 'normal',
        },
      ],
    });
  }

  return new ImageResponse(
    buildRichCard({
      album,
      isOg,
      totalRewardsPaidEth,
      communityMemberCount,
      usablePfps,
    }),
    {
      width,
      height,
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

function buildSimpleCard(album: string, isOg: boolean) {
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
        background: BRAND_BG,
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
            margin: 0,
          }}
        >
          {album}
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

function buildRichCard({
  album,
  isOg,
  totalRewardsPaidEth,
  communityMemberCount,
  usablePfps,
}: {
  album: string;
  isOg: boolean;
  totalRewardsPaidEth: number;
  communityMemberCount: number;
  usablePfps: string[];
}) {
  const showPfps = usablePfps.length >= 3;
  const pfpSize = isOg ? 72 : 48;
  const maxPerRow = isOg ? 5 : 4;
  const row1 = usablePfps.slice(0, maxPerRow);
  const row2 = usablePfps.slice(maxPerRow, maxPerRow * 2);

  return (
    <div
      style={{
        height: '100%',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        position: 'relative',
        background: BRAND_BG,
        padding: isOg ? '42px' : '24px',
        color: 'white',
        fontFamily: '"GeistMono", sans-serif',
      }}
    >
      <div
        style={{
          display: 'flex',
          width: '100%',
          flexDirection: 'column',
          alignItems: 'center',
          marginTop: isOg ? 12 : 4,
        }}
      >
        <div
          style={{
            display: 'flex',
            fontSize: isOg ? 68 : 38,
            fontWeight: 700,
            lineHeight: 1.05,
            textAlign: 'center',
            maxWidth: '88%',
            justifyContent: 'center',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {album}
        </div>

        <div
          style={{
            display: 'flex',
            marginTop: isOg ? 12 : 8,
            fontSize: isOg ? 28 : 18,
            opacity: 0.92,
          }}
        >
          a poidh album
        </div>

        <div
          style={{
            display: 'flex',
            gap: isOg ? 16 : 10,
            marginTop: isOg ? 26 : 18,
            flexWrap: 'wrap',
            justifyContent: 'center',
          }}
        >
          <StatPill value={`${communityMemberCount}`} label='members' isOg={isOg} />
          <StatPill
            value={`${formatEth(totalRewardsPaidEth)} eth`}
            label='paid out'
            isOg={isOg}
          />
        </div>

        {showPfps ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              marginTop: isOg ? 34 : 20,
            }}
          >
            <div
              style={{
                display: 'flex',
                fontSize: isOg ? 20 : 14,
                opacity: 0.9,
                marginBottom: isOg ? 14 : 10,
              }}
            >
              community
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: isOg ? 12 : 8,
              }}
            >
              <AvatarRow urls={row1} size={pfpSize} />
              {row2.length > 0 ? <AvatarRow urls={row2} size={pfpSize} /> : null}
            </div>
          </div>
        ) : null}
      </div>

      <div
        style={{
          width: '100%',
          display: 'flex',
          justifyContent: 'center',
          marginBottom: isOg ? 10 : 4,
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

function StatPill({
  value,
  label,
  isOg,
}: {
  value: string;
  label: string;
  isOg: boolean;
}) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        minWidth: isOg ? 210 : 140,
        padding: isOg ? '16px 20px' : '12px 14px',
        borderRadius: 999,
        background: 'rgba(255,255,255,0.15)',
        border: '1px solid rgba(255,255,255,0.30)',
        alignItems: 'center',
      }}
    >
      <div
        style={{
          display: 'flex',
          fontSize: isOg ? 28 : 18,
          fontWeight: 700,
          lineHeight: 1,
        }}
      >
        {value}
      </div>
      <div
        style={{
          display: 'flex',
          marginTop: 6,
          fontSize: isOg ? 16 : 12,
          opacity: 0.85,
          lineHeight: 1,
        }}
      >
        {label}
      </div>
    </div>
  );
}

function AvatarRow({ urls, size }: { urls: string[]; size: number }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: Math.max(8, Math.floor(size * 0.16)),
      }}
    >
      {urls.map((url, i) => (
        <div
          key={`${url}-${i}`}
          style={{
            display: 'flex',
            width: size,
            height: size,
            borderRadius: 999,
            overflow: 'hidden',
            border: '3px solid rgba(255,255,255,0.9)',
            background: 'rgba(255,255,255,0.12)',
          }}
        >
          <img
            src={url}
            alt=''
            width={size}
            height={size}
            style={{
              objectFit: 'cover',
            }}
          />
        </div>
      ))}
    </div>
  );
}

function formatEth(value: number) {
  if (!Number.isFinite(value)) return '0';
  if (value >= 100) return value.toFixed(0);
  if (value >= 10) return value.toFixed(1);
  if (value >= 1) return value.toFixed(2);
  if (value >= 0.1) return value.toFixed(3);
  return value.toFixed(4);
}

async function loadFont(): Promise<ArrayBuffer> {
  const fontUrl = new URL(
    '../../../../../public/fonts/GeistMono-Bold.ttf',
    import.meta.url
  );

  return fetch(fontUrl).then((r) => r.arrayBuffer());
}
