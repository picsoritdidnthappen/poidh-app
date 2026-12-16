import type { Metadata } from 'next';
import { generateMetadaForFeedPage } from '@/utils/generateMetadata';

export function generateMetadata(): Metadata {
  const base = generateMetadaForFeedPage();
  const origin = (process.env.NEXT_PUBLIC_APP_URL || 'https://poidh.xyz').replace(/\/$/, '');
  const title = 'poidh activity feed';
  const description = 'follow new bounties, see the proof people submit, and find out who gets paid on poidh.';
  const image = {
    url: origin + '/images/feed-og.png',
    width: 1200,
    height: 630,
    type: 'image/png',
    alt: 'poidh activity feed — bounty posted, claim submitted, winner paid',
  };
  const embed = JSON.stringify({
    version: '1',
    imageUrl: origin + '/images/feed-farcaster.png',
    button: {
      title: 'view the feed',
      action: {
        type: 'launch_frame',
        name: 'poidh',
        url: origin + '/feed',
        splashImageUrl: origin + '/mini-splash-v2.png',
        splashBackgroundColor: '#6faae1',
      },
    },
  });

  return {
    ...base,
    title,
    description,
    openGraph: { ...base.openGraph, title, description, images: [image] },
    twitter: { ...base.twitter, card: 'summary_large_image', title, description, images: [image] },
    other: { 'fc:miniapp': embed, 'fc:frame': embed },
  };
}

export default function FeedLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
