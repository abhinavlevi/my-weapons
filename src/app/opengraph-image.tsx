import { ImageResponse } from 'next/og';

export const alt =
  'GRIPFIRE — Free Webcam AR Gun Game & Real-Time 3D Hand-Tracking Action Play';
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
          padding: '60px 68px',
          background:
            'radial-gradient(circle at 82% 24%, rgba(249,115,22,0.24) 0%, rgba(11,13,16,0) 48%), linear-gradient(135deg, #090b0e 0%, #151921 55%, #0c0e12 100%)',
          color: '#f4f4f5',
          fontFamily: 'sans-serif',
        }}
      >
        {/* Top Row */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            <div
              style={{
                width: 60,
                height: 60,
                borderRadius: 16,
                border: '2px solid rgba(249,115,22,0.55)',
                background: 'rgba(249,115,22,0.14)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg viewBox="0 0 64 64" width="38" height="38">
                <circle cx="32" cy="32" r="18" fill="none" stroke="#f97316" strokeWidth="4" />
                <line x1="32" y1="7" x2="32" y2="19" stroke="#fb923c" strokeWidth="4.2" strokeLinecap="round" />
                <line x1="32" y1="45" x2="32" y2="57" stroke="#fb923c" strokeWidth="4.2" strokeLinecap="round" />
                <line x1="7" y1="32" x2="19" y2="32" stroke="#fb923c" strokeWidth="4.2" strokeLinecap="round" />
                <line x1="45" y1="32" x2="57" y2="32" stroke="#fb923c" strokeWidth="4.2" strokeLinecap="round" />
                <circle cx="32" cy="32" r="4.5" fill="#f97316" />
              </svg>
            </div>
            <div
              style={{
                display: 'flex',
                fontSize: 34,
                fontWeight: 800,
                letterSpacing: '0.18em',
              }}
            >
              GRIP<span style={{ color: '#f97316' }}>FIRE</span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '10px 22px',
              borderRadius: 999,
              border: '1px solid rgba(249,115,22,0.45)',
              background: 'rgba(249,115,22,0.14)',
              fontSize: 18,
              fontWeight: 700,
              color: '#fdba74',
              letterSpacing: '0.06em',
            }}
          >
            PLAY FREE IN BROWSER · WEBCAM AR
          </div>
        </div>

        {/* Center Hero */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 20,
            maxWidth: 960,
          }}
        >
          <div
            style={{
              fontSize: 66,
              fontWeight: 800,
              lineHeight: 1.05,
              letterSpacing: '-0.025em',
            }}
          >
            Real-Time Hand-Tracking 3D Gun &amp; Action Play
          </div>
          <div style={{ fontSize: 26, color: '#a1a1aa', lineHeight: 1.4 }}>
            Hold, aim, clutch, rack, pump, and reload life-size 3D weapons in
            your actual hands via webcam. No download — 100% local in browser.
          </div>
        </div>

        {/* Bottom Feature Badges */}
        <div style={{ display: 'flex', gap: 14 }}>
          {[
            'Glock 17 Gen 5',
            'Mossberg 590 Pump',
            '2-Hand Reload & Clutch',
            '60 FPS Local WebAR',
          ].map((label) => (
            <div
              key={label}
              style={{
                display: 'flex',
                padding: '12px 22px',
                borderRadius: 999,
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(255,255,255,0.14)',
                color: '#e4e4e7',
                fontSize: 19,
                fontWeight: 600,
              }}
            >
              {label}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size }
  );
}
