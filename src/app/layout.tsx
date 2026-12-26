import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') ||
  'https://my-weapons.vercel.app';

const TITLE = 'GRIPFIRE — Free Webcam AR Gun Game & 3D Hand-Tracking Action Play';
const DESCRIPTION =
  'Play GRIPFIRE free in your browser — the real-time webcam AR gun game and 3D hand-tracking action simulator. Hold, aim, clutch, rack, pump, and reload a Glock 17 & Mossberg 590 in your real hands. No download, 100% local.';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#0b0d10',
  colorScheme: 'dark',
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: TITLE,
    template: '%s · GRIPFIRE',
  },
  description: DESCRIPTION,
  applicationName: 'GRIPFIRE',
  authors: [{ name: 'Abhinav Dubey', url: 'https://github.com/abhinavlevi' }],
  creator: 'Abhinav Dubey',
  publisher: 'GRIPFIRE',
  category: 'games',
  classification: 'Browser Augmented Reality Action Game & 3D Simulator',
  referrer: 'origin-when-cross-origin',
  keywords: [
    'GRIPFIRE',
    'webcam AR game',
    'free AR gun game',
    'hand tracking game',
    'webcam gun game online',
    'browser AR action game',
    '3D gun simulator online',
    'camera gun play',
    'play gun games with webcam',
    'Glock 17 AR simulator',
    'Mossberg 590 shotgun simulator',
    'two hand reload AR game',
    'MediaPipe hand tracking game',
    'WebAR games no download',
    'Three.js AR game',
    'interactive 3D action play',
  ],
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: SITE_URL,
    siteName: 'GRIPFIRE',
    title: TITLE,
    description: DESCRIPTION,
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    creator: '@abhinavlevi',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'GRIPFIRE',
  },
  formatDetection: {
    telephone: false,
    email: false,
    address: false,
  },
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: SITE_URL,
      name: 'GRIPFIRE',
      description: DESCRIPTION,
      inLanguage: 'en-US',
    },
    {
      '@type': ['VideoGame', 'WebApplication'],
      '@id': `${SITE_URL}/#game`,
      name: 'GRIPFIRE',
      alternateName: [
        'GRIPFIRE AR',
        'GRIPFIRE Webcam AR Gun Game',
        'GRIPFIRE 3D Hand-Tracking Action Simulator',
      ],
      url: SITE_URL,
      image: `${SITE_URL}/opengraph-image`,
      description: DESCRIPTION,
      genre: ['Action', 'Augmented Reality', 'Simulation', 'Webcam Game'],
      playMode: 'SinglePlayer',
      gamePlatform: ['Web Browser', 'Desktop Webcam', 'Mobile Browser'],
      applicationCategory: 'GameApplication',
      operatingSystem: 'Any (Chrome, Safari, Edge, Firefox)',
      browserRequirements: 'Requires WebGL2, WebAssembly, and Webcam access',
      isAccessibleForFree: true,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
        availability: 'https://schema.org/InStock',
      },
      featureList: [
        'Real-time 60 FPS 21-point webcam hand & wrist tracking',
        'Life-size 3D Glock 17 Gen 5 pistol & Mossberg 590 pump shotgun',
        'Index-finger trigger squeeze with recoil kick, muzzle flash, and brass casing ejection',
        'Two-handed grip clutching, 1:1 slide racking, shotgun pumping, and magazine reloading',
        'Natural finger, hand, and body depth occlusion',
        '100% local in-browser processing with zero downloads and zero video uploads',
      ],
      author: {
        '@type': 'Person',
        name: 'Abhinav Dubey',
        url: 'https://github.com/abhinavlevi',
      },
    },
    {
      '@type': 'HowTo',
      '@id': `${SITE_URL}/#howto`,
      name: 'How to Play GRIPFIRE Webcam AR Gun Game',
      description:
        'Start playing real-time hand-tracking 3D AR gun action in your browser in under 10 seconds with no downloads.',
      step: [
        {
          '@type': 'HowToStep',
          position: 1,
          name: 'Allow Local Webcam Access',
          text: 'Open GRIPFIRE in any modern browser and click Allow when prompted for your camera. All tracking runs 100% locally.',
        },
        {
          '@type': 'HowToStep',
          position: 2,
          name: 'Raise Your Hand to Grip the 3D Weapon',
          text: 'Hold your dominant hand in front of the camera. The life-size 3D Glock 17 Gen 5 or Mossberg 590 locks onto your palm and scales automatically.',
        },
        {
          '@type': 'HowToStep',
          position: 3,
          name: 'Squeeze Your Index Finger to Fire',
          text: 'Curl your index finger to pull the trigger with realistic sound, recoil kick, muzzle flash, and brass casing ejection.',
        },
        {
          '@type': 'HowToStep',
          position: 4,
          name: 'Use Your Second Hand for Real Actions',
          text: 'Bring your support hand into frame to clutch the grip for lower recoil, rack the slide, pump the shotgun fore-end, or pull and seat a fresh magazine.',
        },
      ],
    },
    {
      '@type': 'FAQPage',
      '@id': `${SITE_URL}/#faq`,
      mainEntity: [
        {
          '@type': 'Question',
          name: 'What is GRIPFIRE?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'GRIPFIRE is a free, instant-play browser augmented reality (WebAR) gun game and 3D hand-tracking action simulator that attaches life-size 3D weapons directly to your real hands via your webcam.',
          },
        },
        {
          '@type': 'Question',
          name: 'Can I play webcam AR gun games for free without downloading anything?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Yes. GRIPFIRE runs directly inside Chrome, Safari, Edge, and Firefox with zero downloads, zero plugins, and no VR headset required.',
          },
        },
        {
          '@type': 'Question',
          name: 'Does GRIPFIRE record or upload my camera footage?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'No. All MediaPipe hand tracking and Three.js WebGL rendering run 100% locally on your device. No camera footage is ever recorded, stored, or sent to a server.',
          },
        },
        {
          '@type': 'Question',
          name: 'How do two-handed reload, slide rack, and shotgun pump work?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Bring your second hand near the pistol slide to rack it 1:1, pinch the bottom of the grip to pull out and seat a fresh 17-round magazine, wrap your support hand around the grip to clutch and cut recoil, or grab the Mossberg 590 fore-end to pump shells.',
          },
        },
        {
          '@type': 'Question',
          name: 'Which weapons are playable in GRIPFIRE?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'GRIPFIRE currently includes life-size interactive 3D models of the Glock 17 Gen 5 (9×19mm semi-automatic pistol) and the Mossberg 590 (12-gauge pump-action shotgun), switchable instantaneously without restarting your webcam.',
          },
        },
      ],
    },
  ],
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="h-full overflow-hidden bg-[#0b0d10] text-zinc-100">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {children}
      </body>
    </html>
  );
}
