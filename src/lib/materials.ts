import * as THREE from 'three';
import {
  CustomizationState,
  FinishColor,
  GripTexture,
  SurfaceSheen,
} from '@/types/firearm';

export interface FinishPalette {
  id: FinishColor;
  label: string;
  swatch: string;
  metalColor: string;
  frameColor: string;
  metalness: number;
  baseRoughness: number;
}

export const FINISH_PALETTES: Record<FinishColor, FinishPalette> = {
  black: {
    id: 'black',
    label: 'Black Nitride',
    swatch: '#1c1e22',
    metalColor: '#23262b',
    frameColor: '#1a1c20',
    metalness: 0.82,
    baseRoughness: 0.34,
  },
  stainless: {
    id: 'stainless',
    label: 'Stainless Steel',
    swatch: '#b8bec6',
    metalColor: '#c7cdd4',
    frameColor: '#22252a',
    metalness: 0.94,
    baseRoughness: 0.22,
  },
  'matte-grey': {
    id: 'matte-grey',
    label: 'Matte Grey',
    swatch: '#5d646d',
    metalColor: '#666e78',
    frameColor: '#484e56',
    metalness: 0.72,
    baseRoughness: 0.48,
  },
  'desert-tan': {
    id: 'desert-tan',
    label: 'Desert Tan',
    swatch: '#a99272',
    metalColor: '#9c8666',
    frameColor: '#8f795b',
    metalness: 0.55,
    baseRoughness: 0.52,
  },
  olive: {
    id: 'olive',
    label: 'Olive Drab',
    swatch: '#4f5a46',
    metalColor: '#4b5642',
    frameColor: '#3f4938',
    metalness: 0.58,
    baseRoughness: 0.5,
  },
};

export const GRIP_OPTIONS: {
  id: GripTexture;
  label: string;
  color: string;
  roughness: number;
  metalness: number;
}[] = [
  {
    id: 'polymer',
    label: 'Standard Polymer',
    color: '#191b1f',
    roughness: 0.78,
    metalness: 0.08,
  },
  {
    id: 'stippled',
    label: 'Tactical Stipple',
    color: '#15171a',
    roughness: 0.9,
    metalness: 0.05,
  },
  {
    id: 'walnut',
    label: 'Target Walnut',
    color: '#5a3824',
    roughness: 0.54,
    metalness: 0.04,
  },
  {
    id: 'carbon',
    label: 'Carbon Weave',
    color: '#202328',
    roughness: 0.36,
    metalness: 0.28,
  },
  {
    id: 'rubber',
    label: 'Ribbed Rubber',
    color: '#16181b',
    roughness: 0.88,
    metalness: 0.04,
  },
];

export const SHEEN_OPTIONS: { id: SurfaceSheen; label: string; delta: number }[] =
  [
    { id: 'matte', label: 'Matte', delta: 0.14 },
    { id: 'satin', label: 'Satin', delta: 0.0 },
    { id: 'polished', label: 'Polished', delta: -0.16 },
  ];

const bumpCache = new Map<GripTexture, THREE.CanvasTexture>();
let metalBumpCache: THREE.CanvasTexture | null = null;

export function getMetalBumpTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (metalBumpCache) return metalBumpCache;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    const streak = 115 + Math.floor(Math.sin(y * 1.7) * 14 + Math.cos(y * 3.1) * 10);
    ctx.fillStyle = `rgb(${streak},${streak},${streak})`;
    ctx.fillRect(0, y, size, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  metalBumpCache = tex;
  return tex;
}

export function getGripBumpTexture(grip: GripTexture): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cached = bumpCache.get(grip);
  if (cached) return cached;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  if (grip === 'polymer') {
    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        const v = (x + y) % 8 === 0 ? 175 : 105;
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
  } else if (grip === 'stippled') {
    for (let i = 0; i < 1800; i++) {
      const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      const y = (Math.sin(i * 78.233) * 19341.123) % 1;
      const px = Math.abs(x) * size;
      const py = Math.abs(y) * size;
      const v = i % 2 === 0 ? 225 : 40;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(px, py, 2, 2);
    }
  } else if (grip === 'walnut') {
    for (let y = 0; y < size; y++) {
      const wave = Math.sin(y * 0.22) * 28 + Math.cos(y * 0.09) * 16;
      const v = Math.max(40, Math.min(220, 128 + wave));
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, size, 1);
    }
  } else if (grip === 'carbon') {
    const step = 8;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const even = ((x / step) + (y / step)) % 2 === 0;
        ctx.fillStyle = even ? '#c8c8c8' : '#505050';
        ctx.fillRect(x, y, step, step);
      }
    }
  } else if (grip === 'rubber') {
    for (let y = 0; y < size; y += 6) {
      ctx.fillStyle = '#d4d4d4';
      ctx.fillRect(0, y, size, 2);
      ctx.fillStyle = '#484848';
      ctx.fillRect(0, y + 3, size, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  bumpCache.set(grip, tex);
  return tex;
}

export function computeMaterialProps(
  customization: CustomizationState,
  role: 'metal' | 'frame' | 'grip' | 'accent' | 'brass' | 'shell'
) {
  const palette = FINISH_PALETTES[customization.finish];
  const sheen =
    SHEEN_OPTIONS.find((s) => s.id === customization.sheen)?.delta ?? 0;

  if (role === 'brass') {
    return {
      color: '#d4a84f',
      metalness: 0.92,
      roughness: 0.22,
    };
  }
  if (role === 'shell') {
    return {
      color: '#b83227',
      metalness: 0.15,
      roughness: 0.45,
    };
  }
  if (role === 'accent') {
    return {
      color: '#2b2f36',
      metalness: 0.85,
      roughness: Math.max(0.12, Math.min(0.85, 0.32 + sheen)),
    };
  }
  if (role === 'grip') {
    const gripOpt =
      GRIP_OPTIONS.find((g) => g.id === customization.grip) ?? GRIP_OPTIONS[0];
    const isTintedFrame =
      customization.grip === 'polymer' &&
      (customization.finish === 'desert-tan' ||
        customization.finish === 'olive');
    return {
      color: isTintedFrame ? palette.frameColor : gripOpt.color,
      metalness: gripOpt.metalness,
      roughness: gripOpt.roughness,
      bumpMap: getGripBumpTexture(customization.grip),
      bumpScale: customization.grip === 'stippled' ? 0.015 : 0.008,
    };
  }
  if (role === 'frame') {
    return {
      color: palette.frameColor,
      metalness: palette.metalness * 0.45,
      roughness: Math.max(0.18, Math.min(0.9, palette.baseRoughness + 0.18 + sheen)),
    };
  }
  // metal
  return {
    color: palette.metalColor,
    metalness: palette.metalness,
    roughness: Math.max(0.08, Math.min(0.85, palette.baseRoughness + sheen)),
    bumpMap: getMetalBumpTexture(),
    bumpScale: 0.002,
  };
}
