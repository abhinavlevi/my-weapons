'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { Body } from '@/lib/bodyPose';
import { SHOTGUN_CONFIG } from './config';
import type { ShotgunLoop } from './loop';

const UP = new THREE.Vector3(0, 1, 0);
const COLORS = { free: '#94a3b8', near: '#fbbf24', attached: '#4ade80' };

/** D view: the grab zone around the forend, the shoulder pocket and the end of the stock. */
export function ShotgunDebug({
  loopRef,
  bodyRef,
}: {
  loopRef: React.RefObject<ShotgunLoop>;
  bodyRef: React.RefObject<Body | null>;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const o = useMemo(() => {
    const flat = { depthTest: false, depthWrite: false, transparent: true, toneMapped: false };
    const zoneMaterial = new THREE.MeshBasicMaterial({ ...flat, wireframe: true, opacity: 0.35 });
    const line = new THREE.Line(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)),
      new THREE.LineBasicMaterial({ ...flat, color: '#f472b6' })
    );
    const ball = (color: string, r: number) =>
      new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), new THREE.MeshBasicMaterial({ ...flat, color, opacity: 0.9 }));
    const shoulders = new THREE.LineSegments(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(18), 3)),
      new THREE.LineBasicMaterial({ ...flat, color: '#f472b6', opacity: 0.6 })
    );
    const all = {
      tube: new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16, 1, true), zoneMaterial),
      endA: new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), zoneMaterial),
      endB: new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), zoneMaterial),
      pocket: ball('#f472b6', 0.018),
      butt: ball('#ffffff', 0.011),
      line,
      shoulders,
    };
    Object.values(all).forEach((x) => {
      x.renderOrder = 99;
      x.frustumCulled = false;
    });
    return all;
  }, []);
  useEffect(
    () => () =>
      Object.values(o).forEach((x) => {
        x.geometry.dispose();
        (x.material as THREE.Material).dispose();
      }),
    [o]
  );

  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;
    const loop = loopRef.current;
    group.visible = loop.state.mode !== 'holstered';
    if (!group.visible) return;
    const [tube, endA, endB, pocket, butt, line, shoulders] = group.children as THREE.Mesh[];
    const { aim, gestures } = loop;
    const at = (p: number[]) => new THREE.Vector3(...p).applyQuaternion(aim.quaternion).add(aim.position);

    const [fx, fy] = SHOTGUN_CONFIG.points.forend;
    const [a, b] = (!gestures.pumpHeld && gestures.zone) || [at([fx - 0.12, fy, 0]), at([fx + 0.12, fy, 0])];
    const r = SHOTGUN_CONFIG.gestures.pumpGrab.radius;
    const along = b.clone().sub(a);
    const length = along.length();
    tube.position.copy(a).add(b).multiplyScalar(0.5);
    tube.quaternion.setFromUnitVectors(UP, along.normalize());
    tube.scale.set(r, length, r);
    endA.position.copy(a);
    endB.position.copy(b);
    endA.scale.setScalar(r);
    endB.scale.setScalar(r);
    (tube.material as THREE.MeshBasicMaterial).color.set(
      gestures.pumpHeld ? COLORS.attached : gestures.readout.canGrab ? COLORS.near : COLORS.free
    );

    const rest = aim.shoulder;
    pocket.visible = line.visible = rest.pocket !== null;
    butt.position.copy(at(SHOTGUN_CONFIG.points.butt));
    if (rest.pocket) {
      pocket.position.copy(rest.pocket);
      (pocket.material as THREE.MeshBasicMaterial).color.set(rest.seated ? COLORS.attached : '#f472b6');
      const p = line.geometry.getAttribute('position') as THREE.BufferAttribute;
      p.setXYZ(0, rest.pocket.x, rest.pocket.y, rest.pocket.z);
      p.setXYZ(1, butt.position.x, butt.position.y, butt.position.z);
      p.needsUpdate = true;
    }
    const body = bodyRef.current;
    shoulders.visible = body !== null;
    if (body) {
      const { shoulderL, shoulderR, elbowL, elbowR } = body.points;
      const p = shoulders.geometry.getAttribute('position') as THREE.BufferAttribute;
      [shoulderL, shoulderR, shoulderL, elbowL, shoulderR, elbowR].forEach((v, i) => p.setXYZ(i, v.x, v.y, v.z));
      p.needsUpdate = true;
    }
  });

  return (
    <group ref={groupRef} visible={false}>
      {Object.entries(o).map(([k, x]) => (
        <primitive key={k} object={x} />
      ))}
    </group>
  );
}
