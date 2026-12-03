import { formatAmount } from '@/utils/utils';
import { formatEther } from 'viem';
import { getChainById } from '@/utils/config';
import type { BountyPreviewData } from '@/components/og/BountyPreviewCard';

/**
 * Claim-specific version of the bounty OG card.
 *
 * Keep BountyPreviewCard unchanged for ordinary bounty links. This layout
 * deliberately removes the contributor row and chain icon, making room for
 * a square, center-cropped claim image on the right.
 */
export default function BountyClaimPreviewCard({
  bountyData,
  claimImage,
  imageFormat = 'og',
}: {
  bountyData: BountyPreviewData;
  claimImage: string;
  imageFormat?: 'og' | 'preview';
}) {
  const chain = getChainById({ chainId: bountyData.chainId });
  const isPreview = imageFormat === 'preview';
  const imageSize = isPreview ? 270 : 480;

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
      {/* Left: the same bounty title, reward, and poidh branding. */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          minWidth: 0,
          paddingRight: isPreview ? '18px' : '36px',
        }}
      >
        <h3
          style={{
            fontSize: isPreview ? '29px' : '50px',
            fontWeight: 700,
            lineHeight: 1.2,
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
            fontSize: isPreview ? '30px' : '51px',
            fontWeight: 600,
            lineHeight: 1.12,
            marginTop: 'auto',
            marginBottom: isPreview ? '10px' : '14px',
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

      {/* Right: fixed square ensures all source aspect ratios are safe. */}
      <div
        style={{
          display: 'flex',
          width: `${imageSize}px`,
          height: `${imageSize}px`,
          flexShrink: 0,
          alignSelf: 'center',
          overflow: 'hidden',
          borderRadius: isPreview ? '10px' : '18px',
          border: isPreview ? '2px solid rgba(255,255,255,0.8)' : '4px solid rgba(255,255,255,0.8)',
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
      </div>
    </div>
  );
}
