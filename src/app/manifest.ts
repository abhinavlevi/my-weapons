import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'FIRELAB AR — Real-Time 3D Hand-Tracking Firearm Simulator',
    short_name: 'FIRELAB AR',
    description:
      'Interactive browser-based augmented reality simulator using real-time webcam hand tracking and WebGL 3D models.',
    start_url: '/',
    display: 'standalone',
    orientation: 'landscape',
    background_color: '#0e1013',
    theme_color: '#0e1013',
    categories: ['entertainment', 'simulation', 'utilities'],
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
