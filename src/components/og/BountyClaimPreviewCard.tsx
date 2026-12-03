import { formatAmount } from '@/utils/utils';
import { formatEther } from 'viem';
import { getChainById } from '@/utils/config';
import type { BountyPreviewData } from '@/components/og/BountyPreviewCard';

function hashString(value: string) {
  let hash = 0;

  for (let i = 0; i < value.length; i++) {
    hash = value.charCodeAt(i) + ((hash << 5) - hash);
    hash |= 0;
  }

  return Math.abs(hash);
}

function getFallbackAvatarBackground(seed: string) {
  const colors = ['#F45B5B', '#FFD166', '#118AB2', '#7B61FF', '#06D6A0', '#F4A261'];
  return colors[hashString(seed) % colors.length];
}

/**
 * Claim-specific version of the bounty OG card.
 *
 * Keeps the normal bounty OG card unchanged.
 * This version adds the claim image on the right plus
 * a claim-title snippet and claimant avatar overlay.
 */
export default function BountyClaimPreviewCard({
  bountyData,
  claimImage,
  claimTitle,
  claimantAddress,
  claimantPfpUrl,
  claimantLabel,
  imageFormat = 'og',
}: {
  bountyData: BountyPreviewData;
  claimImage: string;
  claimTitle: string;
  claimantAddress: string;
  claimantPfpUrl?: string | null;
  claimantLabel?: string | null;
  imageFormat?: 'og' | 'preview';
}) {
  const chain = getChainById({ chainId: bountyData.chainId });
  const isPreview = imageFormat === 'preview';

  const imageSize = isPreview ? 270 : 470;
  const avatarSize = isPreview ? 34 : 54;
  const overlayPadding = isPreview ? 12 : 18;
  const rightPaddingForAvatar = avatarSize + (isPreview ? 22 : 28);

  const fallbackInitial =
    (claimantLabel?.trim()?.[0] ?? claimantAddress?.trim()?.[2] ?? '?').toUpperCase();

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        padding: isPreview ? '16px' : '42px',
        display: 'flex',
        flexDirection: 'row',
        background:
          'linear-gradient(to bottom, #2a81d5, #70aae2, #6fa9e1, #2a81d5)',
        color: 'white',
        fontFamily: 'GeistMono',
      }}
    >
      {/* Left column */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          minWidth: 0,
          paddingRight: isPreview ? '18px' : '34px',
          paddingTop: isPreview ? '8px' : '14px', // lowers title slightly
        }}
      >
        <h3
          style={{
            fontSize: isPreview ? '30px' : '50px',
            fontWeight: 700,
            lineHeight: 1.14,
            margin: 0,
            overflow: 'hidden',
            display: '-webkit-box',
            WebkitLineClamp: isPreview ? 4 : 4,
            WebkitBoxOrient: 'vertical',
            wordWrap: 'break-word',
            textOverflow: 'ellipsis',
          }}
        >
          {bountyData.title}
        </h3>

        <div
          style={{
            display: 'flex',
            fontSize: isPreview ? '22px' : '34px', // smaller so it stays on one line
            fontWeight: 600,
            lineHeight: 1.1,
            whiteSpace: 'nowrap',
            marginTop: 'auto',
            marginBottom: isPreview ? '12px' : '18px',
            overflow: 'hidden',
          }}
        >
          {formatAmount({
            amount: formatEther(BigInt(bountyData.amount)),
            price: bountyData.currencyRate.toString(),
            currency: chain.currency,
            precision: 4,
          })}
        </div>

        <div
          style={{
            height: isPreview ? '42px' : '64px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-start',
          }}
        >
          <img
            src='https://poidh.xyz/Logo_poidh.svg'
            width={isPreview ? 84 : 124}
            height={isPreview ? 42 : 64}
            alt='poidh logo'
            style={{ objectFit: 'contain' }}
          />
        </div>
      </div>

      {/* Right image block */}
      <div
        style={{
          position: 'relative',
          display: 'flex',
          width: `${imageSize}px`,
          height: `${imageSize}px`,
          flexShrink: 0,
          alignSelf: 'flex-start',
          overflow: 'hidden',
          borderRadius: isPreview ? '10px' : '18px',
          border: isPreview
            ? '2px solid rgba(255,255,255,0.8)'
            : '4px solid rgba(255,255,255,0.8)',
          backgroundColor: '#163a55',
        }}
      >
        <img
          src={claimImage}
          alt='Claim submission'
          width={imageSize}
          height={imageSize}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'center',
          }}
        />

        {/* Bottom gradient overlay */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            display: 'flex',
            alignItems: 'flex-end',
            padding: `${overlayPadding}px`,
            paddingRight: `${rightPaddingForAvatar}px`,
            background:
              'linear-gradient(to top, rgba(21,39,62,0.92), rgba(21,39,62,0.58), rgba(21,39,62,0.12), rgba(21,39,62,0))',
            minHeight: isPreview ? '72px' : '110px',
          }}
        >
          <div
            style={{
              display: 'flex',
              fontSize: isPreview ? '16px' : '28px',
              lineHeight: 1.08,
              fontWeight: 700,
              textShadow: '0 1px 2px rgba(0,0,0,0.45)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              display: '-webkit-box',
              WebkitLineClamp: isPreview ? 2 : 2,
              WebkitBoxOrient: 'vertical',
            }}
          >
            {claimTitle}
          </div>
        </div>

        {/* Claimant avatar */}
        <div
          style={{
            position: 'absolute',
            right: isPreview ? '10px' : '14px',
            bottom: isPreview ? '10px' : '14px',
            width: `${avatarSize}px`,
            height: `${avatarSize}px`,
            borderRadius: '999px',
            overflow: 'hidden',
            border: isPreview
              ? '2px solid rgba(255,255,255,0.95)'
              : '3px solid rgba(255,255,255,0.95)',
            backgroundColor: getFallbackAvatarBackground(claimantAddress),
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 2px 10px rgba(0,0,0,0.22)',
          }}
        >
          {claimantPfpUrl ? (
            <img
              src={claimantPfpUrl}
              alt='Claimant avatar'
              width={avatarSize}
              height={avatarSize}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
              }}
            />
          ) : (
            <div
              style={{
                display: 'flex',
                fontSize: isPreview ? '18px' : '28px',
                fontWeight: 700,
                color: 'white',
              }}
            >
              {fallbackInitial}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
