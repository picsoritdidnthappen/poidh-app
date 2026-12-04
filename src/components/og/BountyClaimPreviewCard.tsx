import { formatAmount } from '@/utils/utils';
import { formatEther } from 'viem';
import { getChainById } from '@/utils/config';
import PatternAvatar from '@/components/global/PatternAvatar';
import type { BountyPreviewData } from '@/components/og/BountyPreviewCard';

// Shared by the renderer and the server-side image preprocessing.
export function getClaimImageLayout(imageFormat: 'og' | 'preview') {
  const isPreview = imageFormat === 'preview';
  return {
    imageSize: isPreview ? 270 : 532,
    borderSize: isPreview ? 2 : 4,
    captionHeight: isPreview ? 72 : 112,
  };
}

/**
 * Claim-only social preview. The regular BountyPreviewCard is unchanged.
 * Keep styles compatible with the Next 13 / Satori OG renderer.
 */
export default function BountyClaimPreviewCard({
  bountyData,
  claimImage,
  claimImageHasFrosting = false,
  claimTitle,
  claimId,
  claimantLabel,
  claimantAddress,
  claimantPfpUrl,
  imageFormat = 'og',
}: {
  bountyData: BountyPreviewData;
  claimImage: string;
  claimImageHasFrosting?: boolean;
  claimTitle: string;
  claimId: number;
  claimantAddress: string;
  claimantPfpUrl?: string | null;
  claimantLabel?: string | null;
  imageFormat?: 'og' | 'preview';
}) {
  const chain = getChainById({ chainId: bountyData.chainId });
  const isPreview = imageFormat === 'preview';
  // Align the OG artwork optically with the visible logo, not its SVG box.
  const { imageSize, borderSize, captionHeight } = getClaimImageLayout(imageFormat);
  const innerImageSize = imageSize - borderSize * 2;
  const avatarSize = isPreview ? 34 : 54;
  const outerPadding = isPreview ? 16 : 42;
  const columnGap = isPreview ? 18 : 34;
  const bylineFontSize = isPreview ? 18 : 28;
  const pillPaddingX = isPreview ? 10 : 16;
  const pillPaddingY = isPreview ? 7 : 10;
  const fallbackName = claimantAddress.slice(0, 6);
  const displayName =
    typeof claimantLabel === 'string' && claimantLabel.trim().length > 0
      ? claimantLabel.trim()
      : fallbackName;
  const claimPrefix = `claim #${claimId} by`;

  // Geist Mono has fixed-width glyphs. Budget conservatively for the pill
  // so a full wallet fallback fits on its own line in the smaller preview.
  // Keep short names on one line; stack longer identities instead of clipping.
  const leftWidth = (isPreview ? 600 : 1200) - outerPadding * 2 - imageSize - columnGap;
  const maxPillChars = Math.floor(
    (leftWidth - pillPaddingX * 2 - 2 - 4) / (bylineFontSize * 0.62)
  );
  const nameChars = Array.from(displayName);
  const maxNameLength = Math.max(1, Math.min(isPreview ? 20 : 28, maxPillChars));
  const shortName =
    nameChars.length > maxNameLength
      ? `${nameChars.slice(0, Math.max(0, maxNameLength - 3)).join('')}...`
      : displayName;
  const stackByline =
    claimPrefix.length + 1 + Array.from(shortName).length > maxPillChars;

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        padding: `${outerPadding}px`,
        display: 'flex',
        flexDirection: 'row',
        background:
          'linear-gradient(to bottom, #2a81d5, #70aae2, #6fa9e1, #2a81d5)',
        color: 'white',
        fontFamily: 'GeistMono',
      }}
    >
      {/* Bounty title, claimant byline, reward and logo. */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          minWidth: 0,
          paddingRight: `${columnGap}px`,
          paddingTop: isPreview ? '8px' : '14px',
        }}
      >
        <h3
          style={{
            fontSize: isPreview ? '32px' : '54px',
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

        {/* A compact frosted identity pill outside the title clamp. */}
        <div
          style={{
            display: 'flex',
            flexDirection: stackByline ? 'column' : 'row',
            alignItems: stackByline ? 'flex-start' : 'center',
            alignSelf: 'flex-start',
            flexShrink: 0,
            maxWidth: '100%',
            marginTop: isPreview ? '10px' : '14px',
            padding: `${pillPaddingY}px ${pillPaddingX}px`,
            borderRadius: stackByline ? (isPreview ? '12px' : '16px') : '999px',
            backgroundColor: 'rgba(15, 63, 111, 0.38)',
            border: '1px solid rgba(255,255,255,0.30)',
            fontSize: `${bylineFontSize}px`,
            lineHeight: 1.2,
            overflow: 'hidden',
          }}
        >
          <span
            style={{
              display: 'flex',
              flexShrink: 0,
              whiteSpace: 'nowrap',
              color: '#eaf4ff',
              fontWeight: 500,
              marginRight: stackByline ? '0px' : (isPreview ? '9px' : '15px'),
              marginBottom: stackByline ? (isPreview ? '3px' : '4px') : '0px',
            }}
          >
            {claimPrefix}
          </span>
          <span
            style={{
              display: 'flex',
              minWidth: 0,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              color: '#ffffff',
              fontWeight: 700,
            }}
          >
            {shortName}
          </span>
        </div>

        {/* Preserve the original reward sizing and bottom alignment. */}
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

      {/* Larger OG claim art; preserve preview width for the reward. */}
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
          border: `${borderSize}px solid rgba(255,255,255,0.8)`,
          backgroundColor: '#163a55',
        }}
      >
        <img
          src={claimImage}
          alt='Claim submission'
          width={innerImageSize}
          height={innerImageSize}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'center',
          }}
        />

        {/* Frosting is already baked into the image by Sharp. A gentle
            neutral fade is used only if image processing is unavailable. */}
        {!claimImageHasFrosting && (
          <div
            style={{
              position: 'absolute',
              left: 0,
              bottom: 0,
              width: '100%',
              height: `${Math.round(captionHeight * 1.4)}px`,
              display: 'flex',
              background:
                'linear-gradient(to bottom, rgba(0,0,0,0), rgba(0,0,0,0.12), rgba(0,0,0,0.28))',
            }}
          />
        )}
        <div
          style={{
            position: 'absolute',
            left: 0,
            bottom: 0,
            width: '100%',
            height: `${captionHeight}px`,
            padding: isPreview ? '10px 11px' : '15px 18px',
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: claimImageHasFrosting ? 'transparent' : 'rgba(255,255,255,0.14)',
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
              textShadow: isPreview
                ? '0 1px 3px rgba(0,0,0,0.95)'
                : '0 2px 5px rgba(0,0,0,0.95)',
              color: 'white',
            }}
          >
            {claimTitle}
          </div>

          <div
            style={{
              width: `${avatarSize}px`,
              height: `${avatarSize}px`,
              borderRadius: '50%',
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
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
              // Satori must not receive an undefined marginRight style.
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
