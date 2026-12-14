import '@/styles/globals.css';
import 'react-toastify/dist/ReactToastify.css';
import { cookies, headers } from 'next/headers';
import { TRPCProvider } from '@/trpc/client';
import '@rainbow-me/rainbowkit/styles.css';
import { WalletProvider } from '@/components/global/WalletProvider';
import { ToastContainer } from 'react-toastify';
import { LoadingLayout } from '@/components/global/LoadingLayout';
import ClientLayout from '@/app/layout.client';
import { Metadata } from 'next';
import CryptoWalletMobilePopup from '@/components/global/CryptoWalletMobilePopup';
import Footer from '@/components/global/Footer';
import KonamiCamera from '@/components/global/KonamiCamera';
import { Analytics } from '@vercel/analytics/next';
import { ThemeProvider } from '@/context/ThemeContext';
import { WALLET_COOKIE_NAME } from '@/utils/walletCookieName';
import ExternalLinkGate from '@/components/global/ExternalLinkGate';

const APP_URL = process.env.NEXT_PUBLIC_URL || 'https://poidh.xyz';
const APP_NAME = 'poidh';
const APP_DESCRIPTION =
  "pics or it didn't happen - social bounties + collectible NFTs on Arbitrum, Base, and Ethereum Mainnet - we don't have a token, Google is lying to you";
const APP_OG_IMAGE_URL =
  `${process.env.NEXT_PUBLIC_URL}/images/poidh-preview-hero-v2.png` ||
  `https://poidh.xyz/images/poidh-preview-hero-v2.png`;
const APP_ICON_URL =
  `${process.env.NEXT_PUBLIC_URL}/icon.png` || 'https://poidh.xyz/icon.png';
const APP_SPLASH_URL = `${APP_URL}/mini-splash-v2.png`;
const APP_SPLASH_BACKGROUND_COLOR = '#6faae1';
const APP_BUTTON_TEXT = 'launch poidh';

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const frame = {
    version: 'next',
    imageUrl: APP_OG_IMAGE_URL,
    button: {
      title: APP_BUTTON_TEXT,
      action: {
        type: 'launch_frame',
        name: APP_NAME,
        url: APP_URL,
        splashImageUrl: APP_SPLASH_URL,
        iconUrl: APP_ICON_URL,
        splashBackgroundColor: APP_SPLASH_BACKGROUND_COLOR,
      },
    },
  };

  return {
    metadataBase: new URL(APP_URL),
    title: "poidh - pics or it didn't happen - social bounties",
    description: APP_DESCRIPTION,
    viewport: {
      width: 'device-width',
      initialScale: 1,
      maximumScale: 1,
      userScalable: false,
      viewportFit: 'cover',
    },
    openGraph: {
      type: 'website',
      url: APP_URL,
      title: "poidh - pics or it didn't happen - social bounties",
      description: APP_DESCRIPTION,
      siteName: 'POIDH',
      images: [
        {
          url: APP_OG_IMAGE_URL,
          width: 600,
          height: 400,
          alt: "poidh - pics or it didn't happen - social bounties",
        },
      ],
      locale: 'en_US',
    },
    twitter: {
      card: 'summary_large_image',
      title: "poidh - pics or it didn't happen - social bounties",
      description: APP_DESCRIPTION,
      images: [APP_OG_IMAGE_URL],
    },
    other: {
      'fc:frame': JSON.stringify(frame),
    },
  };
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const headersList = headers();
  const referer = headersList.get('referer');
  const url = referer ? String(referer) : '';
  const walletCookie = cookies().get(WALLET_COOKIE_NAME)?.value;

  return (
    <html lang='en' suppressHydrationWarning>
      <head>
        <link rel='canonical' href={url} />
        <link rel='help' type='text/markdown' href={`${APP_URL}/skill.md`} />
        {/* Chrome WebMCP origin trial token for this origin (see WebMcpTools) */}
        {process.env.NEXT_PUBLIC_WEBMCP_ORIGIN_TRIAL_TOKEN && (
          <meta
            httpEquiv='origin-trial'
            content={process.env.NEXT_PUBLIC_WEBMCP_ORIGIN_TRIAL_TOKEN}
          />
        )}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){
              var t;
              try {
                t = localStorage.getItem('theme');
              } catch(e) {}
              /*
               * Allow deep-linking a theme, e.g. ?theme=xmas, so a shared
               * preview URL opens directly in that theme.
               */
              var q = null;
              try {
                q = new URLSearchParams(window.location.search).get('theme');
              } catch(e) {}
              if(q === 'light' || q === 'dark' || q === 'cyber' || q === 'xmas') {
                t = q;
                try { localStorage.setItem('theme', q); } catch(e) {}
              }
              if(t !== 'light' && t !== 'dark' && t !== 'cyber' && t !== 'xmas') {
                t = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
              }
              document.documentElement.classList.toggle('dark', t === 'dark' || t === 'cyber' || t === 'xmas');
              document.documentElement.classList.toggle('cyber', t === 'cyber');
              document.documentElement.classList.toggle('xmas', t === 'xmas');
            })();`,
          }}
        />
      </head>
      <body className='bg-blue-300 text-white'>
        <ThemeProvider>
          <TRPCProvider>
            <WalletProvider walletCookie={walletCookie}>
              <LoadingLayout>
                <ClientLayout>{children}</ClientLayout>
                <Footer />
                <ToastContainer />
                <CryptoWalletMobilePopup />
              </LoadingLayout>
            </WalletProvider>
          </TRPCProvider>
        </ThemeProvider>
        <Analytics />
        <ExternalLinkGate />
        <KonamiCamera />
      </body>
    </html>
  );
}
