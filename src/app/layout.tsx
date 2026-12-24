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

const TITLE = 'FIRELAB AR — Real-Time 3D Hand-Tracking Webcam Simulator';
const DESCRIPTION =
  'Hold, aim, rack, pump, and reload life-size 3D virtual firearms directly in your real hands via your webcam. Powered by MediaPipe hand tracking & Three.js — 100% local in your browser.';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#0e1013',
  colorScheme: 'dark',
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: TITLE,
    template: '%s · FIRELAB AR',
  },
  description: DESCRIPTION,
  applicationName: 'FIRELAB AR',
  authors: [{ name: 'Abhinav Dubey', url: 'https://github.com/abhinavlevi' }],
  creator: 'Abhinav Dubey',
  publisher: 'FIRELAB',
  category: 'technology',
  classification: 'Interactive 3D Augmented Reality Web Application',
  referrer: 'origin-when-cross-origin',
  keywords: [
    'FIRELAB',
    'FIRELAB AR',
    'WebAR hand tracking',
    'webcam AR simulator',
    '3D firearm simulator',
    'MediaPipe hand tracking',
    'Three.js AR',
    'React Three Fiber',
    'Glock 17 Gen 5 3D',
    'Mossberg 590 3D',
    'browser augmented reality',
    'interactive 3D webgl',
    'two-hand AR reload',
  ],
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: SITE_URL,
    siteName: 'FIRELAB AR',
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
    title: 'FIRELAB AR',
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
      '@type': 'WebApplication',
      '@id': `${SITE_URL}/#app`,
      name: 'FIRELAB AR',
      alternateName: 'FIRELAB 3D Hand-Tracking Firearm Simulator',
      url: SITE_URL,
      description: DESCRIPTION,
      applicationCategory: 'MultimediaApplication',
      operatingSystem: 'Any (Modern Web Browser with WebGL & Webcam)',
      browserRequirements: 'Requires WebGL2, WebAssembly, and Webcam access',
      isAccessibleForFree: true,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
      featureList: [
        'Real-time 21-point MediaPipe hand and wrist tracking',
        'Life-size 3D Glock 17 Gen 5 and Mossberg 590 models',
        'Two-hand slide racking, pump cycling, clutching, and magazine reloading',
        'Dual-side finger and palm depth occlusion',
        '100% local in-browser processing with zero video recording or uploads',
      ],
      author: {
        '@type': 'Person',
        name: 'Abhinav Dubey',
        url: 'https://github.com/abhinavlevi',
      },
    },
    {
      '@type': 'FAQPage',
      '@id': `${SITE_URL}/#faq`,
      mainEntity: [
        {
          '@type': 'Question',
          name: 'Does FIRELAB AR record or upload my webcam video?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'No. All webcam processing and MediaPipe hand tracking run 100% locally inside your browser using WebAssembly and WebGL. No video frames are ever recorded, stored, or sent to any server.',
          },
        },
        {
          '@type': 'Question',
          name: 'How do two-handed controls work in FIRELAB AR?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Hold your dominant hand up to attach the 3D model, squeeze your index finger to pull the trigger, and use your support hand to clutch the grip, rack the slide, pump the shotgun fore-end, or pull and seat magazines.',
          },
        },
        {
          '@type': 'Question',
          name: 'What models are included in FIRELAB AR?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'FIRELAB AR features interactive life-size 3D models of the Glock 17 Gen 5 semi-automatic pistol and the Mossberg 590 pump-action shotgun, switchable instantaneously without restarting your camera.',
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
      <body className="h-full overflow-hidden bg-[#0e1013] text-zinc-100">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {children}
      </body>
    </html>
  );
}
