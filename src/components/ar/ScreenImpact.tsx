'use client';

import type React from 'react';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { SHOTGUN_CONFIG } from '@/weapons/shotgun/config';
import type { ShotImpact } from '@/weapons/shotgun/impact';

/**
 * Lights up the camera picture around the muzzle and shakes the whole view. Runs in the render
 * loop, after the rig, so both land on the same frame as the flash.
 */
export function ScreenImpact({
  impactRef,
  shakeRef,
  lightRef,
}: {
  impactRef: React.RefObject<ShotImpact>;
  shakeRef: React.RefObject<HTMLElement | null>;
  lightRef: React.RefObject<HTMLElement | null>;
}) {
  const calm = useRef(false);
  const shaking = useRef(false);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const read = () => {
      calm.current = query.matches;
    };
    read();
    query.addEventListener('change', read);
    return () => query.removeEventListener('change', read);
  }, []);

  useFrame(({ camera }) => {
    const impact = impactRef.current;
    const c = SHOTGUN_CONFIG.impact;
    const now = performance.now();

    const light = lightRef.current;
    if (light) {
      const level = impact.light(now) * (calm.current ? 0.35 : 1);
      light.style.opacity = level.toFixed(3);
      if (level > 0) {
        const at = new THREE.Vector3().copy(impact.muzzle).project(camera);
        light.style.setProperty('--x', `${((at.x + 1) * 50).toFixed(2)}%`);
        light.style.setProperty('--y', `${((1 - at.y) * 50).toFixed(2)}%`);
      }
    }

    const box = shakeRef.current;
    if (!box) return;
    const s = calm.current ? { x: 0, y: 0, level: 0 } : impact.shake(now);
    if (s.level > 0) {
      const px = c.shake.share * box.clientHeight;
      // Slightly enlarged while shaking, so no edge shows
      const grow = 1 + 2.2 * c.shake.share * s.level;
      box.style.transform = `translate(${(s.x * px).toFixed(2)}px, ${(s.y * px).toFixed(2)}px) scale(${grow.toFixed(4)})`;
      shaking.current = true;
    } else if (shaking.current) {
      box.style.transform = '';
      shaking.current = false;
    }
  });
  return null;
}
