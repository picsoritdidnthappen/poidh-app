import prisma from 'prisma/prisma';
import { cache } from 'react';
import { chains } from '@/utils/config';
import { generateDynamicOGUrl } from '@/utils/og';
import { Netname } from '@/utils/types';
import { Metadata } from 'next';
import { formatEther } from 'viem';
import { getQueryClient, trpc } from '@/trpc/server';

const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL || 'https://poidh.xyz'
).replace(/\/$/, '');

const APP_ICON_URL = `${APP_URL}/icon.png`;
const APP_SPLASH_URL = `${APP_URL}/mini-splash-v2.png`;
const APP_SPLASH_BACKGROUND_COLOR = '#6faae1';
const APP_OG_IMAGE_URL = `${APP_URL}/images/poidh-preview-hero-v2.png`;
const APP_NAME = 'poidh';

const DEFAULT_TITLE = "poidh - pics or it didn't happen";

const DEFAULT_DESCRIPTION =
  "poidh - pics or it didn't happen - fully onchain bounties + collectible NFTs - start your collection today on Arbitrum, Base, or Degen Chain";

const OG_WIDTH = 1200;
const OG_HEIGHT = 630;

/**
 * Keep social descriptions reasonably sized.
 *
 * Large bounty descriptions can be thousands of characters long,
 * which is unnecessary for social crawlers and produces extremely
 * large metadata tags.
 */
function getSocialDescription(
  description: string | null | undefined,
  fallback = DEFAULT_DESCRIPTION
): string {
  if (!description) {
    return fallback;
  }

  const cleanDescription = description.replace(/\s+/g, ' ').trim();

  if (cleanDescription.length <= 200) {
    return cleanDescription;
  }

  return `${cleanDescription.slice(0, 197)}...`;
}

/**
 * Ensures URLs used in metadata are absolute.
 */
function getAbsoluteUrl(url: string): string {
  try {
    return new URL(url, APP_URL).toString();
  } catch {
    return url;
  }
}

/**
 * Standard OpenGraph image object.
 *
 * Supplying dimensions, MIME type, and alt text removes ambiguity
 * for crawlers such as X/Twitter, Discord, Slack, etc.
 */
function getOgImage(url: string, alt: string) {
  return {
    url: getAbsoluteUrl(url),
    width: OG_WIDTH,
    height: OG_HEIGHT,
    alt,
    type: 'image/png',
  };
}

// Shared data source for ordinary bounty cards and claim/winner cards.
// The request-scoped query client still shares these queries with the page.
export const getBountyOgContext = cache(async (netname: Netname, id: number) => {
  if (!Object.prototype.hasOwnProperty.call(chains, netname) ||
      !Number.isSafeInteger(id) || id < 0 || id > 2147483647) {
    return null;
  }
  const chain = chains[netname as keyof typeof chains];
  const queryClient = getQueryClient();
  const [price, bounty] = await Promise.all([
    queryClient.query(
      trpc.web3.fetchPrice.queryOptions({ currency: chain.currency })
    ),
    Promise.all([
      queryClient.query(
        trpc.bounties.fetch.queryOptions({ id, chainId: chain.id })
      ),
      queryClient.query(
        trpc.bounties.participations.queryOptions({
          bountyId: id,
          chainId: chain.id,
        })
      ),
    ])
      .then(([bounty, participations]) => ({ ...bounty, participations }))
      .catch(() => null),
  ]);
  if (!bounty) return null;

  return {
    bounty,
    bountyData: {
      title: bounty.title.slice(0, 100),
      amount: bounty.amount,
      chainId: chain.id,
      currencyRate: price,
      participants: getSortedParticipants(bounty.participations),
    },
  };
});

// Only public, accepted claims on completed, non-canceled bounties qualify.
// Keep this cached per request, not across requests or deployments.
export const getConfirmedWinningClaim = cache(async (chainId: number, bountyId: number) => {
  return prisma.claims.findFirst({
    where: {
      bountyId,
      chainId,
      isAccepted: true,
      ban: { none: {} },
      bounty: {
        is: {
          inProgress: false,
          isCanceled: false,
          ban: { none: {} },
        },
      },
    },
    select: { id: true, title: true, url: true, issuer: true },
    orderBy: { id: 'asc' },
  });
});

export const generateMetadataForBounty = async ({
  params,
}: {
  params: {
    id: string;
    netname: Netname;
  };
}): Promise<Metadata> => {
  const canonicalUrl = `${APP_URL}/${params.netname}/bounty/${params.id}`;
  const id = Number(params.id);
  const context = await getBountyOgContext(params.netname, id);
  if (!context) {
    const frame = buildFrame({
      previewImageUrl: APP_OG_IMAGE_URL,
      params,
    });

    return {
      metadataBase: new URL(APP_URL),
      title: DEFAULT_TITLE,
      description: DEFAULT_DESCRIPTION,
      alternates: {
        canonical: canonicalUrl,
        types: {
          'application/json': `${canonicalUrl}/data`,
        },
      },
      openGraph: {
        title: DEFAULT_TITLE,
        description: DEFAULT_DESCRIPTION,
        siteName: APP_NAME,
        url: canonicalUrl,
        images: [
          getOgImage(APP_OG_IMAGE_URL, 'poidh - pics or it did not happen'),
        ],
        type: 'website',
        locale: 'en_US',
      },
      twitter: {
        card: 'summary_large_image',
        title: DEFAULT_TITLE,
        description: DEFAULT_DESCRIPTION,
        images: [APP_OG_IMAGE_URL],
      },
      other: {
        'fc:frame': JSON.stringify(frame),
      },
    } satisfies Metadata;
  }

  const { bounty, bountyData } = context;
  const socialDescription = getSocialDescription(bounty.description);
  const winner = !bounty.inProgress && !bounty.isCanceled && !bounty.ban.length
    ? await getConfirmedWinningClaim(bountyData.chainId, id).catch((error) => {
        console.warn('Unable to select confirmed winner for bounty OG', error);
        return null;
      })
    : null;

  // Different image URLs keep a pre-completion claim image from being reused
  // by the CDN. The version is a cache key only; the renderer independently
  // checks indexed bounty and claim state before drawing the winner treatment.
  const imageUrlFor = (imageFormat: 'og' | 'preview') => {
    if (winner) {
      const url = new URL('/api/bounty-claim-og', APP_URL);
      url.searchParams.set('netname', params.netname);
      url.searchParams.set('bounty', String(id));
      url.searchParams.set('claim', String(winner.id));
      url.searchParams.set('imageFormat', imageFormat);
      url.searchParams.set('v', 'winner-1');
      return url.toString();
    }
    return getAbsoluteUrl(generateDynamicOGUrl({
      type: 'bounty',
      dataObject: bountyData,
      ...(imageFormat === 'preview' ? { imageFormat: 'preview' as const } : {}),
    }));
  };
  const ogImageUrl = imageUrlFor('og');
  const previewImageUrl = imageUrlFor('preview');
  const frame = buildFrame({ previewImageUrl, params });

  return {
    metadataBase: new URL(APP_URL),
    title: bounty.title,
    description: socialDescription,
    alternates: {
      canonical: canonicalUrl,
      types: {
        'application/json': `${canonicalUrl}/data`,
      },
    },
    openGraph: {
      title: bounty.title,
      description: socialDescription,
      siteName: APP_NAME,
      url: canonicalUrl,
      images: [getOgImage(ogImageUrl, winner ? `winning claim: ${winner.title} on poidh` : `${bounty.title} on poidh`)],
      type: 'website',
      locale: 'en_US',
    },
    twitter: {
      card: 'summary_large_image',
      title: bounty.title,
      description: socialDescription,
      images: [ogImageUrl],
    },
    other: {
      'fc:frame': JSON.stringify(frame),
    },
  } satisfies Metadata;
};

export const generateMetadataForAccountPage = async ({
  params,
}: {
  params: {
    address: string;
  };
}): Promise<Metadata> => {
  const address = params.address;

  const canonicalUrl = `${APP_URL}/account/${address}`;

  const fallbackTitle = `Account ${address}`;

  const fallbackDescription = `Account ${address} details`;

  const frame = {
    version: 'next',
    imageUrl: APP_OG_IMAGE_URL,
    button: {
      title: 'view profile',
      action: {
        type: 'launch_frame',
        name: 'view profile',
        url: canonicalUrl,
        splashImageUrl: APP_SPLASH_URL,
        iconUrl: APP_ICON_URL,
        splashBackgroundColor: APP_SPLASH_BACKGROUND_COLOR,
      },
    },
  };

  try {
    // Same input as the page, so the page reuses these results
    const input = { address: address.toLowerCase() };
    const queryClient = getQueryClient();
    const [split, accountActivitiesCount] = await Promise.all([
      queryClient.query(trpc.accounts.stats.queryOptions(input)),
      queryClient.query(trpc.accounts.activitiesCount.queryOptions(input)),
    ]);

    const accountDataObject = {
      address,
      chain: 'base',
      poidhScore: split.poidhScore,
      bountiesWon: accountActivitiesCount.completedClaims,
      bountiesPaid: accountActivitiesCount.completedBounties,
      usdPaid:
        split.eth.totalPaid.amountUSD +
        split.degen.totalPaid.amountUSD,
      usdEarned:
        split.eth.totalEarn.amountUSD +
        split.degen.totalEarn.amountUSD,
    };

    const ogImageUrl = getAbsoluteUrl(
      generateDynamicOGUrl({
        type: 'account',
        dataObject: accountDataObject,
      })
    );

    const previewImageUrl = getAbsoluteUrl(
      generateDynamicOGUrl({
        type: 'account',
        dataObject: accountDataObject,
        imageFormat: 'preview',
      })
    );

    frame.imageUrl = previewImageUrl;

    return {
      metadataBase: new URL(APP_URL),

      title: fallbackTitle,
      description: fallbackDescription,

      alternates: {
        canonical: canonicalUrl,
        types: {
          'application/json': `${canonicalUrl}/data`,
        },
      },

      openGraph: {
        title: fallbackTitle,
        description: fallbackDescription,
        siteName: APP_NAME,
        url: canonicalUrl,
        images: [getOgImage(ogImageUrl, `${fallbackTitle} on poidh`)],
        type: 'website',
        locale: 'en_US',
      },

      twitter: {
        card: 'summary_large_image',
        title: fallbackTitle,
        description: fallbackDescription,
        images: [ogImageUrl],
      },

      other: {
        'fc:frame': JSON.stringify(frame),
      },
    } satisfies Metadata;
  } catch {
    return {
      metadataBase: new URL(APP_URL),

      title: DEFAULT_TITLE,
      description: DEFAULT_DESCRIPTION,

      alternates: {
        canonical: canonicalUrl,
        types: {
          'application/json': `${canonicalUrl}/data`,
        },
      },

      openGraph: {
        title: DEFAULT_TITLE,
        description: DEFAULT_DESCRIPTION,
        siteName: APP_NAME,
        url: canonicalUrl,
        images: [
          getOgImage(APP_OG_IMAGE_URL, 'poidh - pics or it did not happen'),
        ],
        type: 'website',
        locale: 'en_US',
      },

      twitter: {
        card: 'summary_large_image',
        title: DEFAULT_TITLE,
        description: DEFAULT_DESCRIPTION,
        images: [APP_OG_IMAGE_URL],
      },

      other: {
        'fc:frame': JSON.stringify(frame),
      },
    } satisfies Metadata;
  }
};

export const generateMetadataForLeaderboardPage = (): Metadata => {
  const title = "poidh leaderboard - pics or it didn't happen";

  const description =
    "view the top performers on poidh - see who's leading in bounty completions and earnings across all chains";

  const canonicalUrl = `${APP_URL}/leaderboard`;

  return {
    metadataBase: new URL(APP_URL),

    title,
    description,

    alternates: {
      canonical: canonicalUrl,
    },

    openGraph: {
      title,
      description,
      siteName: APP_NAME,
      url: canonicalUrl,
      images: [getOgImage(APP_OG_IMAGE_URL, 'poidh leaderboard')],
      type: 'website',
      locale: 'en_US',
    },

    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [APP_OG_IMAGE_URL],
    },

    other: {
      'fc:frame': JSON.stringify({
        version: 'next',
        imageUrl: APP_OG_IMAGE_URL,
        button: {
          title: 'view leaderboard',
          action: {
            type: 'launch_frame',
            name: APP_NAME,
            url: canonicalUrl,
            splashImageUrl: APP_SPLASH_URL,
            iconUrl: APP_ICON_URL,
            splashBackgroundColor: APP_SPLASH_BACKGROUND_COLOR,
          },
        },
      }),
    },
  } satisfies Metadata;
};

export const generateMetadataForAlbumPage = ({
  params,
}: {
  params: {
    album: string;
  };
}): Metadata => {
  const title = `${params.album} bounties on poidh`;

  const description = `view ${params.album} bounties on poidh - see all current bounties, view all past bounties, or create a new bounty within the ${params.album} album`;

  const canonicalUrl = `${APP_URL}/a/${params.album}`;

  const ogImageUrl = `${APP_URL}/api/og/album?album=${encodeURIComponent(
    params.album
  )}&imageFormat=og&v=2`;
  
  const previewImageUrl = `${APP_URL}/api/og/album?album=${encodeURIComponent(
    params.album
  )}&imageFormat=preview&v=2`;

  return {
    metadataBase: new URL(APP_URL),

    title,
    description,

    alternates: {
      canonical: canonicalUrl,
    },

    openGraph: {
      title,
      description,
      siteName: APP_NAME,
      url: canonicalUrl,
      images: [
        getOgImage(ogImageUrl, `${params.album} bounties on poidh`),
        getOgImage(APP_OG_IMAGE_URL, 'poidh'),
      ],
      type: 'website',
      locale: 'en_US',
    },

    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImageUrl],
    },

    other: {
      'fc:frame': JSON.stringify({
        version: 'next',
        imageUrl: previewImageUrl,
        button: {
          title,
          action: {
            type: 'launch_frame',
            name: 'view album',
            url: canonicalUrl,
            splashImageUrl: APP_SPLASH_URL,
            iconUrl: APP_ICON_URL,
            splashBackgroundColor: APP_SPLASH_BACKGROUND_COLOR,
          },
        },
      }),
    },
  } satisfies Metadata;
};

export const generateMetadaForFeedPage = (): Metadata => {
  const title = 'poidh feed - view activity as it happens';

  const description =
    'view the complete poidh activity feed - see new bounties, new claims, and winner announcements as they happen';

  const canonicalUrl = `${APP_URL}/feed`;

  return {
    metadataBase: new URL(APP_URL),

    title,
    description,

    alternates: {
      canonical: canonicalUrl,
    },

    openGraph: {
      title,
      description,
      siteName: APP_NAME,
      url: canonicalUrl,
      images: [getOgImage(APP_OG_IMAGE_URL, 'poidh activity feed')],
      type: 'website',
      locale: 'en_US',
    },

    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [APP_OG_IMAGE_URL],
    },

    other: {
      'fc:frame': JSON.stringify({
        version: 'next',
        imageUrl: APP_OG_IMAGE_URL,
        button: {
          title: 'view the feed',
          action: {
            type: 'launch_frame',
            name: APP_NAME,
            url: canonicalUrl,
            splashImageUrl: APP_SPLASH_URL,
            iconUrl: APP_ICON_URL,
            splashBackgroundColor: APP_SPLASH_BACKGROUND_COLOR,
          },
        },
      }),
    },
  } satisfies Metadata;
};

export const generateMetadaForExplorePage = (): Metadata => {
  const title = 'explore poidh bounties & albums';

  const description =
    'search poidh bounties and albums by keyword - from silly meme contests to robust public goods funding, poidh has content across a diverse range of topics';

  const canonicalUrl = `${APP_URL}/explore`;

  return {
    metadataBase: new URL(APP_URL),

    title,
    description,

    alternates: {
      canonical: canonicalUrl,
    },

    openGraph: {
      title,
      description,
      siteName: APP_NAME,
      url: canonicalUrl,
      images: [getOgImage(APP_OG_IMAGE_URL, 'explore poidh')],
      type: 'website',
      locale: 'en_US',
    },

    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [APP_OG_IMAGE_URL],
    },

    other: {
      'fc:frame': JSON.stringify({
        version: 'next',
        imageUrl: APP_OG_IMAGE_URL,
        button: {
          title: 'explore poidh',
          action: {
            type: 'launch_frame',
            name: APP_NAME,
            url: canonicalUrl,
            splashImageUrl: APP_SPLASH_URL,
            iconUrl: APP_ICON_URL,
            splashBackgroundColor: APP_SPLASH_BACKGROUND_COLOR,
          },
        },
      }),
    },
  } satisfies Metadata;
};

function getSortedParticipants(
  participations: {
    amount: string;
    userAddress: string;
  }[]
): string[] {
  if (!participations?.length) {
    return [];
  }

  return [...participations]
    .sort(
      (a, b) =>
        Number(formatEther(BigInt(b.amount))) -
        Number(formatEther(BigInt(a.amount)))
    )
    .slice(0, 8)
    .map((p) => p.userAddress);
}

function buildFrame({
  previewImageUrl,
  params,
}: {
  previewImageUrl: string;
  params: {
    id: string;
    netname: Netname;
  };
}) {
  return {
    version: 'next',
    imageUrl: getAbsoluteUrl(previewImageUrl),
    button: {
      title: 'view bounty',
      action: {
        type: 'launch_frame',
        name: APP_NAME,
        url: `${APP_URL}/${params.netname}/bounty/${params.id}`,
        splashImageUrl: APP_SPLASH_URL,
        iconUrl: APP_ICON_URL,
        splashBackgroundColor: APP_SPLASH_BACKGROUND_COLOR,
      },
    },
  };
}
