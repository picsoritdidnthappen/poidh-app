import { formatAmount } from '@/utils/utils';
import { formatEther } from 'viem';
import { ChainId } from '@/utils/types';
import { getChainById } from '@/utils/config';
import { resolveHumanReadableNames } from '@/utils/web3';
import DynamicChainIcon from '@/components/global/DynamicChainIcon';
import PatternAvatar from '@/components/global/PatternAvatar';
import { selectBountyEmoji } from '@/utils/bountyEmoji';

export type BountyPreviewData = {
  title: string;
  amount: string;
  chainId: ChainId;
  currencyRate: number;
  participants: string[];
};
export type FarcasterUser = { username: string; pfp_url: string };

// Keep the route's identity lookup budget in sync with the rendered rows.
export function visibleContributorLimit(imageFormat: 'og' | 'preview'): number {
  return imageFormat === 'preview' ? 4 : 6;
}

// Wrap before rendering, using a conservative monospace width estimate.
// Never allow a long title to push the reward or logo off the canvas.
function wrapTitle(value: string, maxChars: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of value.trim().split(/\s+/)) {
    const chars = Array.from(word);
    if (chars.length > maxChars) {
      if (line) { lines.push(line); line = ''; }
      for (let i = 0; i < chars.length; i += maxChars) {
        const chunk = chars.slice(i, i + maxChars).join('');
        if (i + maxChars < chars.length) lines.push(chunk);
        else line = chunk;
      }
    } else if (Array.from(line + (line ? ' ' : '') + word).length > maxChars) {
      lines.push(line);
      line = word;
    } else {
      line += (line ? ' ' : '') + word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function fitTitle(value: string, width: number, height: number, preview: boolean) {
  const min = preview ? 23 : 34;
  for (let size = preview ? 39 : 62; size >= min; size -= 1) {
    const chars = Math.max(1, Math.floor(width / (size * 0.68)));
    const lines = wrapTitle(value, chars);
    if (lines.length <= 3 && lines.length * size * 1.14 <= height) {
      return { size, lines };
    }
  }
  const chars = Math.max(1, Math.floor(width / (min * 0.68)));
  const all = wrapTitle(value, chars);
  const count = Math.min(3, Math.max(1, Math.floor(height / (min * 1.14))));
  const lines = all.slice(0, count);
  if (all.length > count) lines[count - 1] = Array.from(lines[count - 1]).slice(0, chars - 1).join('') + '…';
  return { size: min, lines };
}

export default async function BountyPreviewCard({
  bountyData,
  farcasterParticipants,
  imageFormat = 'og',
}: {
  bountyData: BountyPreviewData;
  farcasterParticipants: { [address: string]: FarcasterUser[] };
  imageFormat?: 'og' | 'preview';
}) {
  const preview = imageFormat === 'preview';
  const chain = getChainById({ chainId: bountyData.chainId });
  const emblem = selectBountyEmoji(bountyData.title);
  const width = preview ? 600 : 1200;
  const height = preview ? 400 : 630;
  const pad = preview ? 24 : 42;
  const heroSize = preview ? 128 : 258;
  const heroLeft = width - pad - heroSize;
  const leftWidth = heroLeft - pad - (preview ? 18 : 36);
  const titleHeight = preview ? 102 : 151;
  const title = fitTitle(bountyData.title.slice(0, 200), width - pad * 2, titleHeight, preview);
  const addresses = [...new Set(bountyData.participants.filter(Boolean))];
  // Keep the existing identities and ranking, but cap visible contributors.
  // No extra lookup is necessary for the decorative artwork.
  const shown = addresses.slice(0, visibleContributorLimit(imageFormat));
  const unresolved = shown.filter((address) => !farcasterParticipants[address]?.[0]?.username);
  const resolvedNames = unresolved.length
    ? await resolveHumanReadableNames(unresolved).catch(() => ({} as Record<string, string>))
    : {} as Record<string, string>;
  const display = shown.map((address) => {
    const user = farcasterParticipants[address]?.[0];
    return { address, pfpUrl: user?.pfp_url, label: user?.username || resolvedNames[address] || address.slice(0, 6) };
  });
  const fullAmount = formatAmount({
    amount: formatEther(BigInt(bountyData.amount)),
    price: bountyData.currencyRate.toString(),
    currency: chain.currency,
    precision: 4,
  });
  const amountParts = /^(.*?)\s+\((.*)\)$/.exec(fullAmount);
  const amount = amountParts?.[1] ?? fullAmount;
  const usd = amountParts?.[2] ? `(${amountParts[2]})` : '';
  const amountSize = Math.min(preview ? 43 : 78, Math.floor(leftWidth / (Math.max(1, Array.from(amount).length) * 0.66)));
  const usdSize = Math.min(preview ? 22 : 34, Math.floor(leftWidth / (Math.max(1, Array.from(usd).length) * 0.66)));
  const avatarSize = preview ? 25 : 42;
  const labelSize = preview ? 17 : 27;
  const contributorsTop = pad + titleHeight + (preview ? 9 : 12);
  const rewardTop = preview ? 243 : 356;
  const columns = preview ? 2 : 3;
  const rowGap = preview ? 7 : 9;
  const itemGap = preview ? 12 : 18;
  const avatarGap = preview ? 6 : 9;
  const moreCount = addresses.length - shown.length;
  const moreLabel = `+${moreCount}`;
  const moreSize = preview ? 14 : 20;
  const rows = Array.from({ length: Math.ceil(display.length / columns) }, (_, index) => {
    const people = display.slice(index * columns, (index + 1) * columns);
    const showMore = moreCount > 0 && index === Math.ceil(display.length / columns) - 1;
    // Reserve room for the overflow count on the last row, and size each
    // name to its available share. Explicit rows cannot wrap into a third line.
    const moreWidth = showMore ? Math.ceil(moreLabel.length * moreSize * 0.7) + itemGap : 0;
    const itemWidth = Math.floor((leftWidth - moreWidth - itemGap * (people.length - 1)) / people.length);
    const nameLimit = Math.max(1, Math.min(preview ? 10 : 13, Math.floor((itemWidth - avatarSize - avatarGap) / (labelSize * 0.68))));
    return { showMore, people: people.map((person) => {
      const chars = Array.from(person.label);
      return { ...person, label: chars.length > nameLimit ? chars.slice(0, nameLimit - 1).join('') + '…' : chars.join('') };
    }) };
  });
  return (
    <div style={{ width, height, display: 'flex', position: 'relative', overflow: 'hidden', color: 'white', fontFamily: 'GeistMono', background: 'linear-gradient(to bottom, #2a81d5, #70aae2, #6fa9e1, #2a81d5)' }}>
      {/* Lightweight fixed geometry, no background image or new asset request. */}
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ position: 'absolute', top: 0, left: 0 }}>
        <circle cx={width * 0.91} cy={height * 0.48} r={height * 0.57} fill='none' stroke='#ffffff' strokeOpacity='0.13' strokeWidth='1.5' />
        <circle cx={width * 0.91} cy={height * 0.48} r={height * 0.38} fill='none' stroke='#ffffff' strokeOpacity='0.16' strokeWidth='1.5' />
        <path d={`M${width * 0.72} 0V${height} M${width * 0.91} 0V${height} M${width * 0.64} ${height * 0.28}H${width} M${width * 0.64} ${height * 0.76}H${width}`} stroke='#ffffff' strokeOpacity='0.09' strokeWidth='1.5' />
        <rect x={preview ? 9 : 15} y={preview ? 9 : 15} width={width - (preview ? 18 : 30)} height={height - (preview ? 18 : 30)} rx={preview ? 14 : 23} fill='none' stroke='#ffffff' strokeOpacity='0.30' strokeWidth='1.5' />
      </svg>
      <div style={{ position: 'absolute', left: pad, top: pad, width: width - pad * 2, height: titleHeight, display: 'flex', flexDirection: 'column', justifyContent: 'center', fontSize: title.size, lineHeight: 1.14 }}>
        {title.lines.map((line, index) => <div key={index} style={{ display: 'flex', whiteSpace: 'nowrap' }}>{line}</div>)}
      </div>
      {display.length > 0 && (
        <div style={{ position: 'absolute', left: pad, top: contributorsTop, width: leftWidth, display: 'flex', flexDirection: 'column', gap: preview ? 6 : 9, fontSize: labelSize, color: '#f0f7ff' }}>
          <div style={{ display: 'flex', fontSize: preview ? 16 : 24 }}>contributors:</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: rowGap }}>
            {rows.map((row, index) => (
              <div key={index} style={{ display: 'flex', alignItems: 'center', gap: itemGap, height: avatarSize, flexShrink: 0 }}>
                {row.people.map((person) => (
                  <div key={person.address} style={{ display: 'flex', alignItems: 'center', whiteSpace: 'nowrap', flexShrink: 0 }}>
                    {person.pfpUrl ? <img src={person.pfpUrl} width={avatarSize} height={avatarSize} alt='' style={{ borderRadius: '50%', objectFit: 'cover', flexShrink: 0, marginRight: avatarGap }} /> : <PatternAvatar seed={person.address} size={avatarSize} marginRight={`${avatarGap}px`} />}
                    <span>{person.label}</span>
                  </div>
                ))}
                {row.showMore && <span style={{ color: '#e3f1ff', fontSize: moreSize, whiteSpace: 'nowrap', flexShrink: 0 }}>{moreLabel}</span>}
              </div>
            ))}
          </div>
        </div>
      )}
      {/* Fixed vertical position: title and contributors never move the hero. */}
      <div style={{ position: 'absolute', left: pad, top: rewardTop, width: leftWidth, display: 'flex', flexDirection: 'column', gap: preview ? 5 : 10 }}>
        <div style={{ display: 'flex', fontSize: amountSize, lineHeight: 1.08, fontWeight: 600, whiteSpace: 'nowrap' }}>{amount}</div>
        {usd && <div style={{ display: 'flex', fontSize: usdSize, color: '#dceeff', lineHeight: 1.15, whiteSpace: 'nowrap' }}>{usd}</div>}
      </div>
      <div style={{ position: 'absolute', left: heroLeft, top: preview ? 163 : 219, width: heroSize, height: heroSize, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ position: 'absolute', width: heroSize, height: heroSize, top: 0, left: 0, borderRadius: preview ? 23 : 44, border: '1px solid rgba(255,255,255,0.30)', background: 'linear-gradient(135deg, rgba(255,255,255,0.22), rgba(255,255,255,0.035))', transform: 'rotate(8deg)', display: 'flex' }} />
        {emblem ? <img src={emblem.image} width={Math.floor(heroSize * 0.82)} height={Math.floor(heroSize * 0.82)} alt={emblem.emoji} /> : <DynamicChainIcon chain={chain.slug} size={Math.floor(heroSize * 0.70)} />}
      </div>
      <div style={{ position: 'absolute', left: pad, right: pad, bottom: preview ? 18 : 32, height: preview ? 38 : 62, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <img src='https://poidh.xyz/Logo_poidh.svg' width={preview ? 96 : 154} height={preview ? 38 : 62} alt='POIDH Logo' style={{ objectFit: 'contain' }} />
        {emblem && <DynamicChainIcon chain={chain.slug} size={preview ? 24 : 38} />}
      </div>
    </div>
  );
}
