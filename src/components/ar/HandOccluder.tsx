'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { HandTransform } from '@/types/ar';
import { AR_CONFIG } from '@/config/arConfig';

/** Finger thickness at each landmark (m) */
const RADII = [
  0.02, 0.018, 0.014, 0.011, 0.0095, 0.012, 0.0095, 0.0085, 0.0078, 0.012, 0.0098, 0.0088, 0.008,
  0.0115, 0.0092, 0.0082, 0.0075, 0.011, 0.0082, 0.0074, 0.0068,
];

const BONES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [0, 9], [9, 10], [10, 11], [11, 12],
  [0, 13], [13, 14], [14, 15], [15, 16],
  [0, 17], [17, 18], [18, 19], [19, 20],
  [5, 9], [9, 13], [13, 17],
];

const PALM: [number, number, number][] = [
  [0, 1, 5], [0, 5, 9], [0, 9, 13], [0, 13, 17],
];

const UP = new THREE.Vector3(0, 1, 0);

/**
 * Invisible hand: writes depth but no colour, and draws before everything else,
 * so any part of the prop behind real fingers is simply never painted.
 */
export function HandOccluder({
  handRef,
  alphaRef,
  wrap,
}: {
  handRef: React.MutableRefObject<HandTransform>;
  alphaRef: React.MutableRefObject<number>;
  /** Moves joints onto the surface of the prop this hand holds, if it holds one */
  wrap: ((hand: HandTransform, radii: number[]) => THREE.Vector3[]) | null;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const jointsRef = useRef<THREE.InstancedMesh>(null);
  const bonesRef = useRef<THREE.InstancedMesh>(null);
  const palmRef = useRef<THREE.Mesh>(null);

  const res = useMemo(() => {
    const palm = new THREE.BufferGeometry();
    palm.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(PALM.length * 2 * 9), 3)
    );
    return {
      material: new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }),
      sphere: new THREE.SphereGeometry(1, 12, 8),
      tube: new THREE.CylinderGeometry(1, 1, 1, 10, 1, true),
      palm,
    };
  }, []);
  useEffect(() => () => Object.values(res).forEach((r) => r.dispose()), [res]);

  const tmp = useMemo(
    () => ({
      m: new THREE.Matrix4(),
      q: new THREE.Quaternion(),
      s: new THREE.Vector3(),
      mid: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      normal: new THREE.Vector3(),
      v: new THREE.Vector3(),
    }),
    []
  );

  useFrame(() => {
    const group = groupRef.current;
    const joints = jointsRef.current;
    const bones = bonesRef.current;
    if (!group || !joints || !bones || !palmRef.current) return;
    const hand = handRef.current;
    group.visible = alphaRef.current > 0 && hand.points.length === 21;
    if (!group.visible) return;

    const pts = wrap ? wrap(hand, RADII) : hand.points;

    tmp.q.identity();
    pts.forEach((p, i) => {
      joints.setMatrixAt(i, tmp.m.compose(p, tmp.q, tmp.s.setScalar(RADII[i])));
    });
    BONES.forEach(([a, b], i) => {
      tmp.dir.subVectors(pts[b], pts[a]);
      const len = Math.max(tmp.dir.length(), 1e-5);
      const r = Math.min(RADII[a], RADII[b]);
      tmp.q.setFromUnitVectors(UP, tmp.dir.divideScalar(len));
      tmp.mid.addVectors(pts[a], pts[b]).multiplyScalar(0.5);
      bones.setMatrixAt(i, tmp.m.compose(tmp.mid, tmp.q, tmp.s.set(r, len, r)));
    });
    joints.instanceMatrix.needsUpdate = true;
    bones.instanceMatrix.needsUpdate = true;

    // Palm: one sheet on each face
    const attr = res.palm.getAttribute('position') as THREE.BufferAttribute;
    tmp.normal.set(0, 0, 1).applyQuaternion(hand.quaternion);
    let k = 0;
    for (const face of [1, -1]) {
      for (const tri of PALM) {
        for (const j of tri) {
          tmp.v
            .copy(pts[j])
            .addScaledVector(tmp.normal, face * AR_CONFIG.occluder.palmHalfThickness);
          attr.setXYZ(k++, tmp.v.x, tmp.v.y, tmp.v.z);
        }
      }
    }
    attr.needsUpdate = true;
  });

  return (
    <group ref={groupRef} visible={false}>
      <instancedMesh
        ref={jointsRef}
        args={[res.sphere, res.material, RADII.length]}
        renderOrder={-10}
        frustumCulled={false}
      />
      <instancedMesh
        ref={bonesRef}
        args={[res.tube, res.material, BONES.length]}
        renderOrder={-10}
        frustumCulled={false}
      />
      <mesh
        ref={palmRef}
        geometry={res.palm}
        material={res.material}
        renderOrder={-10}
        frustumCulled={false}
      />
    </group>
  );
}
