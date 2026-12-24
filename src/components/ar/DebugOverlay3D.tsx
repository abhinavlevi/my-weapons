'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { HandTransform } from '@/types/ar';

const LINKS = [
  0, 1, 1, 2, 2, 3, 3, 4, 0, 5, 5, 6, 6, 7, 7, 8, 5, 9, 9, 10, 10, 11, 11, 12, 9, 13, 13, 14, 14,
  15, 15, 16, 13, 17, 17, 18, 18, 19, 19, 20, 0, 17,
];

/** Landmarks and gun axes: red = barrel, green = up, blue = shooter's right. */
export function DebugOverlay3D({
  handRef,
  alphaRef,
  color,
  showAxes,
  axesAt,
}: {
  handRef: React.MutableRefObject<HandTransform>;
  alphaRef: React.MutableRefObject<number>;
  color: string;
  showAxes: boolean;
  /** Draw the axes here instead of at the hand's own grip */
  axesAt?: React.RefObject<{ aim: { position: THREE.Vector3; quaternion: THREE.Quaternion } }>;
}) {
  const groupRef = useRef<THREE.Group>(null);

  const objects = useMemo(() => {
    const flat = { depthTest: false, depthWrite: false, transparent: true, toneMapped: false };
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(63), 3));
    const lineGeometry = new THREE.BufferGeometry();
    lineGeometry.setAttribute('position', geometry.getAttribute('position'));
    lineGeometry.setIndex(LINKS);
    const dots = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ ...flat, color, size: 7, sizeAttenuation: false })
    );
    const lines = new THREE.LineSegments(
      lineGeometry,
      new THREE.LineBasicMaterial({ ...flat, color, opacity: 0.6 })
    );
    const axes = new THREE.AxesHelper(0.1);
    Object.assign(axes.material as THREE.Material, flat);
    for (const o of [dots, lines, axes]) {
      o.renderOrder = 100;
      o.frustumCulled = false;
    }
    return { dots, lines, axes };
  }, [color]);

  useEffect(
    () => () => {
      objects.dots.geometry.dispose();
      objects.dots.material.dispose();
      objects.lines.geometry.dispose();
      objects.lines.material.dispose();
      objects.axes.dispose();
    },
    [objects]
  );

  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;
    const hand = handRef.current;
    group.visible = alphaRef.current > 0 && hand.points.length === 21;
    if (!group.visible) return;
    const [dots, , axes] = group.children as [THREE.Points, THREE.LineSegments, THREE.AxesHelper?];
    const attr = dots.geometry.getAttribute('position') as THREE.BufferAttribute;
    hand.points.forEach((p, i) => attr.setXYZ(i, p.x, p.y, p.z));
    attr.needsUpdate = true;
    if (axes) {
      const at = axesAt?.current.aim ?? hand;
      axes.position.copy(at.position);
      axes.quaternion.copy(at.quaternion);
    }
  });

  return (
    <group ref={groupRef} visible={false}>
      <primitive object={objects.dots} />
      <primitive object={objects.lines} />
      {showAxes && <primitive object={objects.axes} />}
    </group>
  );
}
