import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(135deg, #1a1d24 0%, #090a0d 100%)',
          borderRadius: 40,
          border: '4px solid rgba(249,115,22,0.5)',
        }}
      >
        <svg viewBox="0 0 64 64" width="132" height="132">
          <circle cx="32" cy="32" r="18" fill="none" stroke="#f97316" strokeWidth="3.8" />
          <circle cx="32" cy="32" r="10.5" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1.6" />
          <line x1="32" y1="7" x2="32" y2="19" stroke="#fb923c" strokeWidth="4.2" strokeLinecap="round" />
          <line x1="32" y1="45" x2="32" y2="57" stroke="#fb923c" strokeWidth="4.2" strokeLinecap="round" />
          <line x1="7" y1="32" x2="19" y2="32" stroke="#fb923c" strokeWidth="4.2" strokeLinecap="round" />
          <line x1="45" y1="32" x2="57" y2="32" stroke="#fb923c" strokeWidth="4.2" strokeLinecap="round" />
          <circle cx="32" cy="32" r="4.6" fill="#f97316" />
          <circle cx="32" cy="32" r="2" fill="#fff7ed" />
        </svg>
      </div>
    ),
    { ...size }
  );
}
