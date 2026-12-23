import React from 'react';
import { FirearmId } from '@/types/firearm';

interface FirearmThumbnailProps {
  id: FirearmId;
  active: boolean;
}

export function FirearmThumbnail({ id, active }: FirearmThumbnailProps) {
  const stroke = active ? '#fb923c' : '#a1a1aa';
  const fill = active ? '#f97316' : '#52525b';

  return (
    <svg
      viewBox="0 0 96 48"
      className="h-9 w-16 shrink-0"
      fill="none"
      aria-hidden="true"
    >
      {id === 'glock-17' && (
        <g>
          <rect x="14" y="10" width="66" height="11" rx="1.5" fill={fill} fillOpacity="0.35" stroke={stroke} strokeWidth="1.5" />
          <path d="M18 21H76V26H39L32 42H18L22 25H18V21Z" fill={fill} fillOpacity="0.2" stroke={stroke} strokeWidth="1.4" />
          <rect x="37" y="24" width="12" height="8" rx="1" stroke={stroke} strokeWidth="1.2" />
        </g>
      )}
      {id === 'glock-19' && (
        <g>
          <rect x="18" y="11" width="58" height="10.5" rx="1.5" fill={fill} fillOpacity="0.35" stroke={stroke} strokeWidth="1.5" />
          <path d="M22 21.5H72V26H41L35 39H21L25 25H22V21.5Z" fill={fill} fillOpacity="0.2" stroke={stroke} strokeWidth="1.4" />
          <rect x="39" y="24" width="11" height="7.5" rx="1" stroke={stroke} strokeWidth="1.2" />
        </g>
      )}
      {id === 'colt-python' && (
        <g>
          <rect x="44" y="11" width="40" height="7.5" rx="1" fill={fill} fillOpacity="0.35" stroke={stroke} strokeWidth="1.4" />
          <rect x="44" y="18.5" width="38" height="5" rx="1" fill={fill} fillOpacity="0.2" stroke={stroke} strokeWidth="1.2" />
          <rect x="28" y="12" width="16" height="13" rx="2" fill={fill} fillOpacity="0.3" stroke={stroke} strokeWidth="1.5" />
          <path d="M28 16L18 20L12 39H24L30 25" fill={fill} fillOpacity="0.2" stroke={stroke} strokeWidth="1.4" />
          <circle cx="34" cy="28" r="4.5" stroke={stroke} strokeWidth="1.2" />
        </g>
      )}
      {id === 'mossberg-590' && (
        <g>
          <rect x="34" y="15" width="56" height="4.5" rx="1" fill={fill} fillOpacity="0.35" stroke={stroke} strokeWidth="1.3" />
          <rect x="36" y="20" width="51" height="3.5" rx="1" stroke={stroke} strokeWidth="1.1" />
          <rect x="48" y="19" width="22" height="6" rx="1.5" fill={fill} fillOpacity="0.4" stroke={stroke} strokeWidth="1.3" />
          <path d="M26 15H40V25H26L8 31V22L26 15Z" fill={fill} fillOpacity="0.25" stroke={stroke} strokeWidth="1.4" />
        </g>
      )}
      {id === 'beretta-92fs' && (
        <g>
          <path d="M16 11H38V14H72V11H80V20H16V11Z" fill={fill} fillOpacity="0.35" stroke={stroke} strokeWidth="1.5" />
          <line x1="38" y1="12.5" x2="74" y2="12.5" stroke={stroke} strokeWidth="1.8" />
          <path d="M19 20H75V25H40L33 41H19L23 25H19V20Z" fill={fill} fillOpacity="0.2" stroke={stroke} strokeWidth="1.4" />
          <circle cx="43" cy="28" r="4" stroke={stroke} strokeWidth="1.2" />
        </g>
      )}
    </svg>
  );
}
