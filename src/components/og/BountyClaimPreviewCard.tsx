import { formatAmount } from '@/utils/utils';
import { formatEther } from 'viem';
import { getChainById } from '@/utils/config';
import PatternAvatar from '@/components/global/PatternAvatar';
import type { BountyPreviewData } from '@/components/og/BountyPreviewCard';

export type ClaimPreviewContributor = {
  address: string;
  label: string;
  pfpUrl: string | null;
};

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
  isWinner = false,
  contributors = [],
  contributorCount = 0,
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
  isWinner?: boolean;
  contributors?: ClaimPreviewContributor[];
  contributorCount?: number;
}) {
  const chain = getChainById({ chainId: bountyData.chainId });
  const isPreview = imageFormat === 'preview';
  // Align the OG artwork optically with the visible logo, not its SVG box.
  const { imageSize, borderSize, captionHeight } = getClaimImageLayout(imageFormat);
  const innerImageSize = imageSize - borderSize * 2;
  const avatarSize = isPreview ? 34 : 54;
  const outerPadding = isPreview ? 16 : 42;
  const columnGap = isPreview ? 18 : 34;
  const bylineFontSize = isWinner ? (isPreview ? 16 : 23) : (isPreview ? 18 : 28);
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
  const shownContributors = contributors.slice(0, 4);
  const remainingContributors = Math.max(0, contributorCount - shownContributors.length);
  const contributorAvatarSize = isPreview ? 21 : 35;
  const contributorFontSize = isPreview ? 13 : 21;
  const contributorAvatarGap = isPreview ? 5 : 8;
  const contributorColumnGap = isPreview ? 13 : 24;
  const contributorRowGap = isPreview ? 7 : 12;
  const contributorCellWidth = Math.floor((leftWidth - contributorColumnGap) / 2);
  const contributorGlyphWidth = contributorFontSize * 0.65;
  const maxContributorChars = Math.max(4, Math.floor(
    (contributorCellWidth - contributorAvatarSize - contributorAvatarGap - 2) / contributorGlyphWidth
  ));
  const truncateContributor = (label: string) => {
    const chars = Array.from(label);
    return chars.length > maxContributorChars
      ? `${chars.slice(0, maxContributorChars - 1).join('')}…`
      : label;
  };
  // Use a compact two-column grid, sized to the visible names rather than
  // spreading the contributors across the entire left panel.
  const contributorLabels = shownContributors.map((participant) => truncateContributor(participant.label));
  const contributorColumnWidths = [0, 1].map((column) => Math.min(
    contributorCellWidth,
    contributorAvatarSize + contributorAvatarGap + 2 + Math.ceil(
      Math.max(0, ...contributorLabels.filter((_, index) => index % 2 === column)
        .map((label) => Array.from(label).length)) * contributorGlyphWidth
    )
  ));
  const contributorRows = Array.from(
    { length: Math.ceil(shownContributors.length / 2) },
    (_, index) => shownContributors.slice(index * 2, index * 2 + 2)
  );
  const gold = '#ffda77';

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
            fontSize: isWinner ? (isPreview ? '26px' : '42px') : (isPreview ? '32px' : '54px'),
            fontWeight: 700,
            lineHeight: isWinner ? 1.16 : 1.14,
            margin: 0,
            overflow: 'hidden',
            display: '-webkit-box',
            WebkitLineClamp: isWinner ? 3 : 4,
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
            marginTop: isWinner
              ? (isPreview ? '13px' : stackByline ? '16px' : '22px')
              : (isPreview ? '10px' : '14px'),
            padding: `${pillPaddingY}px ${pillPaddingX}px`,
            borderRadius: stackByline ? (isPreview ? '12px' : '16px') : '999px',
            backgroundColor: 'rgba(15, 63, 111, 0.38)',
            border: isWinner ? '1px solid rgba(255,218,119,0.65)' : '1px solid rgba(255,255,255,0.30)',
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
              color: isWinner ? gold : '#eaf4ff',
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
              color: isWinner ? gold : '#ffffff',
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
            fontSize: isWinner ? (isPreview ? '20px' : '31px') : (isPreview ? '22px' : '34px'),
            ...(isWinner ? { color: '#ffffff' } : {}),
            fontWeight: 600,
            lineHeight: 1.1,
            whiteSpace: 'nowrap',
            marginTop: isWinner ? (isPreview ? '12px' : stackByline ? '14px' : '20px') : 'auto',
            marginBottom: isWinner ? (isPreview ? '17px' : stackByline ? '20px' : '27px') : (isPreview ? '12px' : '18px'),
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

        {isWinner && shownContributors.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', flexShrink: 0, rowGap: contributorRowGap }}>
            <div style={{ display: 'flex', color: '#ffffff', fontSize: isPreview ? 14 : 22, fontWeight: 700, lineHeight: 1.1, marginBottom: isPreview ? 3 : 5 }}>
              contributors:
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', rowGap: contributorRowGap }}>
              {contributorRows.map((row, rowIndex) => (
                <div key={rowIndex} style={{ display: 'flex', alignItems: 'center', columnGap: contributorColumnGap }}>
                  {row.map((participant, column) => (
                    <div key={participant.address} style={{ display: 'flex', alignItems: 'center', width: contributorColumnWidths[column], flexShrink: 0, columnGap: contributorAvatarGap, overflow: 'hidden' }}>
                      <div style={{ display: 'flex', width: contributorAvatarSize, height: contributorAvatarSize, flexShrink: 0, borderRadius: '50%', overflow: 'hidden' }}>
                        {participant.pfpUrl ? (
                          <img src={participant.pfpUrl} alt='' width={contributorAvatarSize} height={contributorAvatarSize} style={{ objectFit: 'cover', borderRadius: '50%' }} />
                        ) : (
                          <PatternAvatar seed={participant.address} size={contributorAvatarSize} marginRight='0px' />
                        )}
                      </div>
                      <div style={{ display: 'flex', minWidth: 0, fontSize: contributorFontSize, fontWeight: 600, lineHeight: 1.1, whiteSpace: 'nowrap', overflow: 'hidden' }}>
                        {contributorLabels[rowIndex * 2 + column]}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
            {remainingContributors > 0 && (
              <div style={{ display: 'flex', color: '#eaf4ff', fontSize: isPreview ? 13 : 19, lineHeight: 1.1 }}>
                {`+ ${remainingContributors} more`}
              </div>
            )}
          </div>
        )}
        <div
          style={{
            ...(isWinner ? { marginTop: 'auto', flexShrink: 0 } : {}),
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
          border: `${borderSize}px solid ${isWinner ? gold : 'rgba(255,255,255,0.8)'}`,
          ...(isWinner ? { boxShadow: '0 0 18px rgba(255,218,119,0.48)' } : {}),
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

        {isWinner && (
          <div style={{ position: 'absolute', top: isPreview ? 9 : 18, left: isPreview ? 9 : 18, display: 'flex', alignItems: 'center', borderRadius: 999, padding: isPreview ? '6px 10px' : '10px 18px', backgroundColor: gold, color: '#503817', fontSize: isPreview ? 16 : 28, fontWeight: 700 }}>
            🏆 winner
          </div>
        )}
        {isWinner && (
          <div style={{ position: 'absolute', top: isPreview ? 12 : 22, right: isPreview ? 12 : 22, display: 'flex', color: gold, fontSize: isPreview ? 20 : 36 }}>
            ✦
          </div>
        )}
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
              ...(isWinner ? { border: `${isPreview ? 2 : 3}px solid ${gold}` } : {}),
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
