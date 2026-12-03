import { formatAmount } from '@/utils/utils';
import { formatEther } from 'viem';
import { getChainById } from '@/utils/config';
import PatternAvatar from '@/components/global/PatternAvatar';
import type { BountyPreviewData } from '@/components/og/BountyPreviewCard';

/**
 * Claim-only social preview. The regular BountyPreviewCard is unchanged.
 * The bottom image caption mirrors the homepage claim thumbnails:
 * a translucent tinted strip, white title and claimant avatar.
 */
export default function BountyClaimPreviewCard({
  bountyData,
  claimImage,
  claimTitle,
  claimId,
  claimantLabel,
  claimantAddress,
  claimantPfpUrl,
  imageFormat = 'og',
}: {
  bountyData: BountyPreviewData;
  claimImage: string;
  claimTitle: string;
  claimId: number;
  claimantAddress: string;
  claimantPfpUrl?: string | null;
  claimantLabel?: string | null;
  imageFormat?: 'og' | 'preview';
}) {
  const chain = getChainById({ chainId: bountyData.chainId });
  const isPreview = imageFormat === 'preview';
  const imageSize = isPreview ? 270 : 470;
  const avatarSize = isPreview ? 34 : 54;
  const fallbackName = `${claimantAddress.slice(0, 6)}...${claimantAddress.slice(-4)}`;
  const displayName =
    typeof claimantLabel === 'string' && claimantLabel.length > 0
      ? claimantLabel
      : fallbackName;
  const maxNameLength = isPreview ? 16 : 28;
  const shortName =
    displayName.length > maxNameLength
      ? `${displayName.slice(0, maxNameLength - 3)}...`
      : displayName;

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
      {/* Bounty title, reward and logo stay on the left. */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          minWidth: 0,
          paddingRight: isPreview ? '18px' : '34px',
          paddingTop: isPreview ? '8px' : '14px',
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
            WebkitLineClamp: 4,
            WebkitBoxOrient: 'vertical',
            wordWrap: 'break-word',
            textOverflow: 'ellipsis',
          }}
        >
          {bountyData.title}
        </h3>

        {/* Match the text treatment used by BountyPreviewCard contributors.
            Keep the byline OUTSIDE the bounty title's four-line clamp. */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'row',
            marginTop: isPreview ? '8px' : '14px',
            overflow: 'hidden',
          }}
        >
          <span
            style={{
              display: 'flex',
              alignItems: 'center',
              lineHeight: 1.25,
              whiteSpace: 'nowrap',
              fontSize: isPreview ? '14px' : '22px',
              fontWeight: 400,
              color: '#eaf4ff',
            }}
          >
            {`claim #${claimId} by ${shortName}`}
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            fontSize: isPreview ? '22px' : '34px',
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

      {/* Square-cropped claim art on the right. */}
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

        {/* Solid translucent frosting gives consistent contrast even with
            very bright claims. The Next 13 image renderer does not reliably
            support backdrop-filter blur, so avoid that render-time risk. */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            bottom: 0,
            width: '100%',
            height: isPreview ? '72px' : '112px',
            padding: isPreview ? '10px 11px' : '15px 18px',
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            background:
              'linear-gradient(to bottom, rgba(84,151,181,0.80), rgba(46,107,146,0.91))',
            borderTop: '1px solid rgba(255,255,255,0.25)',
          }}
        >
          <div
            style={{
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              flex: 1,
              minWidth: 0,
              marginRight: isPreview ? '8px' : '12px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              fontSize: isPreview ? '16px' : '26px',
              fontWeight: 700,
              lineHeight: 1.15,
              textShadow: '0 1px 3px rgba(0,0,0,0.5)',
              color: 'white',
            }}
          >
            {claimTitle}
          </div>

          {/* Use exactly the site's existing Bauhaus SVG fallback. */}
          <div
            style={{
              width: `${avatarSize + 4}px`,
              height: `${avatarSize + 4}px`,
              borderRadius: '50%',
              border: '2px solid white',
              backgroundColor: 'white',
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              boxShadow: '0 2px 8px rgba(0,0,0,0.26)',
            }}
          >
            {claimantPfpUrl ? (
              <img
                src={claimantPfpUrl}
                alt='Claimant avatar'
                width={avatarSize}
                height={avatarSize}
                style={{
                  width: `${avatarSize}px`,
                  height: `${avatarSize}px`,
                  objectFit: 'cover',
                  borderRadius: '50%',
                }}
              />
            ) : (
              <PatternAvatar
                seed={claimantAddress}
                size={avatarSize}
                marginRight='0px'
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
