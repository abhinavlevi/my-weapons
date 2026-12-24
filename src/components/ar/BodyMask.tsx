'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { AR_CONFIG } from '@/config/arConfig';
import type { Body } from '@/lib/bodyPose';
import type { HandTransform } from '@/types/ar';
import type { ShotgunLoop } from '@/weapons/shotgun/loop';

/** Drawn after the hands and the rest of the gun, before the stock: it can only ever hide the stock */
export const BODY_MASK_ORDER = -3;
const UP = new THREE.Vector3(0, 1, 0);
const BALLS = 9;
const TUBES = 6;

/** Invisible head, chest, shoulders and arms: they write depth and no colour. */
export function BodyMask({
  bodyRef,
  loopRef,
  gunRef,
}: {
  bodyRef: React.RefObject<Body | null>;
  loopRef: React.RefObject<ShotgunLoop>;
  gunRef: React.RefObject<HandTransform>;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const ballsRef = useRef<THREE.InstancedMesh>(null);
  const tubesRef = useRef<THREE.InstancedMesh>(null);
  const chestRef = useRef<THREE.Mesh>(null);
  const res = useMemo(() => {
    const chest = new THREE.BufferGeometry();
    chest.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    chest.setIndex([0, 1, 2, 1, 3, 2]);
    return {
      material: new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }),
      ball: new THREE.SphereGeometry(1, 20, 14),
      tube: new THREE.CylinderGeometry(1, 1, 1, 16, 1, true),
      chest,
    };
  }, []);
  useEffect(() => () => Object.values(res).forEach((r) => r.dispose()), [res]);

  useFrame(() => {
    const [group, balls, tubes, chest] = [groupRef.current, ballsRef.current, tubesRef.current, chestRef.current];
    if (!group || !balls || !tubes || !chest) return;
    const body = bodyRef.current;
    const rest = loopRef.current.aim.shoulder;
    const c = AR_CONFIG.body;
    group.visible = body !== null && rest.pocket !== null && rest.amount > 0;
    if (!body || !group.visible) return;
    // The stock fixes how far the shoulder really is, so the whole body moves there along its pixels.
    // It comes from further back while the stock goes in, so nothing disappears at once.
    group.scale.setScalar(rest.bodyScale * (1 + 0.35 * (1 - rest.amount)));

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    let [b, t] = [0, 0];
    const seen = (...n: (keyof Body['points'])[]) => n.every((k) => body.visibility[k] > c.minVisibility);
    const ball = (at: THREE.Vector3, r: number, tall = 1) =>
      balls.setMatrixAt(b++, m.compose(at, q.identity(), s.set(r, r * tall, r)));
    const tube = (from: THREE.Vector3, to: THREE.Vector3, r: number) => {
      const dir = to.clone().sub(from);
      const length = Math.max(dir.length(), 1e-5);
      q.setFromUnitVectors(UP, dir.divideScalar(length));
      tubes.setMatrixAt(t++, m.compose(from.clone().add(to).multiplyScalar(0.5), q, s.set(r, length, r)));
    };

    const p = body.points;
    const r = c.mask;
    const triggerSide = gunRef.current.handedness === 'Left' ? 'L' : 'R';
    for (const side of ['L', 'R'] as const) {
      const [shoulder, elbow, wrist] = [`shoulder${side}`, `elbow${side}`, `wrist${side}`] as const;
      if (!seen(shoulder)) continue;
      ball(p[shoulder], r.shoulder);
      if (!seen(elbow)) continue;
      tube(p[shoulder], p[elbow], r.upperArm);
      ball(p[elbow], r.forearm * 1.15);
      // Stops short of the hand, which has its own, finer mask
      // The trigger forearm runs along the stock: which is in front is anyone's guess, so leave it out
      if (seen(wrist) && side !== triggerSide) tube(p[elbow], p[elbow].clone().lerp(p[wrist], 0.85), r.forearm);
    }
    if (seen('shoulderL', 'shoulderR')) {
      tube(p.shoulderL, p.shoulderR, r.chest);
      const neck = p.shoulderL.clone().add(p.shoulderR).multiplyScalar(0.5);
      if (seen('nose')) {
        const ears = seen('earL', 'earR')
          ? p.earL.clone().add(p.earR).multiplyScalar(0.5)
          : p.nose.clone().addScaledVector(body.forward, -0.09);
        tube(neck, ears, r.neck);
        ball(ears.addScaledVector(body.up, 0.02), r.head, 1.25);
      }
      const at = chest.geometry.getAttribute('position') as THREE.BufferAttribute;
      const low = (k: 'L' | 'R') =>
        seen(`hip${k}`) ? p[`hip${k}`] : p[`shoulder${k}`].clone().addScaledVector(body.up, -0.45);
      [p.shoulderL, p.shoulderR, low('L'), low('R')].forEach((v, i) =>
        at.setXYZ(i, v.x + body.forward.x * r.chest, v.y + body.forward.y * r.chest, v.z + body.forward.z * r.chest)
      );
      at.needsUpdate = true;
    }
    chest.visible = seen('shoulderL', 'shoulderR');
    balls.count = b;
    tubes.count = t;
    balls.instanceMatrix.needsUpdate = tubes.instanceMatrix.needsUpdate = true;
  });

  return (
    <group ref={groupRef} visible={false}>
      <instancedMesh ref={ballsRef} args={[res.ball, res.material, BALLS]} renderOrder={BODY_MASK_ORDER} frustumCulled={false} />
      <instancedMesh ref={tubesRef} args={[res.tube, res.material, TUBES + 2]} renderOrder={BODY_MASK_ORDER} frustumCulled={false} />
      <mesh ref={chestRef} geometry={res.chest} material={res.material} renderOrder={BODY_MASK_ORDER} frustumCulled={false} />
    </group>
  );
}
