import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'GRIPFIRE — Free Webcam AR Gun Game & 3D Hand-Tracking Action Play',
    short_name: 'GRIPFIRE',
    description:
      'Play GRIPFIRE free in your browser — real-time webcam AR gun game and 3D hand-tracking action simulator with 2-hand reload, slide rack, and shotgun pump mechanics.',
    start_url: '/',
    display: 'standalone',
    orientation: 'landscape',
    background_color: '#0b0d10',
    theme_color: '#0b0d10',
    categories: ['games', 'entertainment', 'simulation'],
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
      {
        src: '/apple-icon',
        sizes: '180x180',
        type: 'image/png',
      },
    ],
  };
}
