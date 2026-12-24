import { ImageResponse } from 'next/og';

export const alt = 'FIRELAB AR — Real-Time 3D Hand-Tracking Webcam Simulator';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          background: 'linear-gradient(135deg, #0b0d10 0%, #15181e 55%, #0e1014 100%)',
          color: '#f4f4f5',
          fontFamily: 'sans-serif',
          position: 'relative',
        }}
      >
        {/* Top Row: Brand & Pill */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: 14,
                border: '2px solid rgba(249,115,22,0.5)',
                background: 'rgba(249,115,22,0.12)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg viewBox="0 0 64 64" width="36" height="36">
                <circle cx="32" cy="32" r="17" fill="none" stroke="#f97316" strokeWidth="4" />
                <line x1="32" y1="8" x2="32" y2="19" stroke="#f97316" strokeWidth="4" strokeLinecap="round" />
                <line x1="32" y1="45" x2="32" y2="56" stroke="#f97316" strokeWidth="4" strokeLinecap="round" />
                <line x1="8" y1="32" x2="19" y2="32" stroke="#f97316" strokeWidth="4" strokeLinecap="round" />
                <line x1="45" y1="32" x2="56" y2="32" stroke="#f97316" strokeWidth="4" strokeLinecap="round" />
                <circle cx="32" cy="32" r="4.5" fill="#fb923c" />
              </svg>
            </div>
            <div style={{ display: 'flex', fontSize: 30, fontWeight: 700, letterSpacing: '0.2em' }}>
              FIRELAB <span style={{ color: '#f97316', marginLeft: 10 }}>AR</span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '10px 20px',
              borderRadius: 999,
              border: '1px solid rgba(255,255,255,0.12)',
              background: 'rgba(255,255,255,0.04)',
              fontSize: 18,
              color: '#a1a1aa',
            }}
          >
            100% Local Browser AR · WebGL + MediaPipe
          </div>
        </div>

        {/* Center Headline */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 940 }}>
          <div style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.08, letterSpacing: '-0.02em' }}>
            Real-Time Hand-Tracking 3D Firearm Simulator
          </div>
          <div style={{ fontSize: 26, color: '#a1a1aa', lineHeight: 1.4 }}>
            Hold, aim, rack, pump, and reload life-size 3D models directly in your hands via your webcam — zero downloads, zero video uploads.
          </div>
        </div>

        {/* Bottom Feature Chips */}
        <div style={{ display: 'flex', gap: 16 }}>
          {['Glock 17 Gen 5', 'Mossberg 590', '2-Hand Reload & Clutch', 'Real-Time Finger Occlusion'].map(
            (label) => (
              <div
                key={label}
                style={{
                  display: 'flex',
                  padding: '12px 22px',
                  borderRadius: 999,
                  background: 'rgba(249,115,22,0.12)',
                  border: '1px solid rgba(249,115,22,0.35)',
                  color: '#fdba74',
                  fontSize: 20,
                  fontWeight: 600,
                }}
              >
                {label}
              </div>
            )
          )}
        </div>
      </div>
    ),
    { ...size }
  );
}
