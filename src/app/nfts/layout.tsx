import type { Metadata } from 'next';

const origin = (process.env.NEXT_PUBLIC_APP_URL || 'https://poidh.xyz').replace(/\/$/, '');
const url = origin + '/nfts';
const title = 'poidh NFT marketplace';
const description = 'Collect winning poidh claims. Buy and sell v3 NFTs on Ethereum, Base, and Arbitrum.';
const image = {
  url: origin + '/images/nfts-og.png',
  width: 1200,
  height: 630,
  type: 'image/png',
  alt: 'poidh NFT marketplace — collect winning claims on Ethereum, Base, and Arbitrum',
};
const embed = JSON.stringify({
  version: '1',
  imageUrl: origin + '/images/nfts-farcaster.png',
  button: {
    title: 'browse NFTs',
    action: {
      type: 'launch_frame',
      name: 'poidh',
      url,
      splashImageUrl: origin + '/mini-splash-v2.png',
      splashBackgroundColor: '#6faae1',
    },
  },
});

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: url },
  openGraph: {
    type: 'website',
    siteName: 'POIDH',
    locale: 'en_US',
    url,
    title,
    description,
    images: [image],
  },
  twitter: { card: 'summary_large_image', title, description, images: [image] },
  other: { 'fc:miniapp': embed, 'fc:frame': embed },
};

export default function NftsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
