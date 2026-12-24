'use client';

import React, { useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';

export interface Ejected {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  age: number;
}

const COUNT = 6;

export const ejectedPool = (): Ejected[] =>
  Array.from({ length: COUNT }, () => ({
    active: false,
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    rot: new THREE.Euler(),
    rotVel: new THREE.Vector3(),
    age: 0,
  }));

/** Casings and shells in free fall. */
export function EjectedPool({
  itemsRef,
  render,
}: {
  itemsRef: React.MutableRefObject<Ejected[]>;
  render: (index: number) => React.ReactNode;
}) {
  const groups = useRef<(THREE.Group | null)[]>([]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    itemsRef.current.forEach((c, i) => {
      const m = groups.current[i];
      if (!m) return;
      if (c.active) {
        c.age += dt;
        c.active = c.age <= 1.4;
      }
      m.visible = c.active;
      if (!c.active) return;
      c.vel.y -= 9.8 * dt;
      c.pos.addScaledVector(c.vel, dt);
      c.rot.x += c.rotVel.x * dt;
      c.rot.y += c.rotVel.y * dt;
      c.rot.z += c.rotVel.z * dt;
      m.position.copy(c.pos);
      m.rotation.copy(c.rot);
    });
  });

  return (
    <group>
      {Array.from({ length: COUNT }, (_, i) => (
        <group
          key={i}
          ref={(el) => {
            groups.current[i] = el;
          }}
          visible={false}
        >
          {render(i)}
        </group>
      ))}
    </group>
  );
}
