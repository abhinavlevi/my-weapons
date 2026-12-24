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
          background: '#0d0f12',
          borderRadius: 38,
        }}
      >
        <svg viewBox="0 0 64 64" width="128" height="128">
          <circle cx="32" cy="32" r="17" fill="none" stroke="#f97316" strokeWidth="3.5" />
          <line x1="32" y1="8" x2="32" y2="19" stroke="#f97316" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="32" y1="45" x2="32" y2="56" stroke="#f97316" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="8" y1="32" x2="19" y2="32" stroke="#f97316" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="45" y1="32" x2="56" y2="32" stroke="#f97316" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="32" cy="32" r="4.5" fill="#fb923c" />
        </svg>
      </div>
    ),
    { ...size }
  );
}
