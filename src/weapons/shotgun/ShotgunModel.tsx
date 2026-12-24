'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { createExtrudedProfile, createHollowExtrudedProfile } from '@/lib/geometry';
import { getMetalBumpTexture } from '@/lib/materials';
import { SHOTGUN_CONFIG } from './config';
import type { ShotImpact } from './impact';
import { MuzzleFlash } from './MuzzleBlast';

export interface ShotgunVisualState {
  /** Forend, 0 = front, 1 = rear */
  pump: number;
  triggerPull: number;
  /** Forend moved to meet the hand (m), and lit up because it can be grabbed (0..1) */
  shift: number;
  glow: number;
  safetyOn: boolean;
}

/** Side-view points measured off the reference photo (px), turned into gun axes (m). */
const S = 0.00085;
const x = (px: number) => (px - 345) * S;
const y = (py: number) => (530 - py) * S;
const trace = (s: THREE.Path, pts: [number, number][]) => {
  pts.forEach(([a, b], i) => (i ? s.lineTo(x(a), y(b)) : s.moveTo(x(a), y(b))));
  s.closePath();
};
const ALONG_X: [number, number, number] = [0, 0, -Math.PI / 2];

/** A round part lying along the barrel, from one photo x to another. */
function Rod({
  from,
  to,
  at,
  r,
  children,
}: {
  from: number;
  to: number;
  at: number;
  r: number;
  children: React.ReactNode;
}) {
  return (
    <mesh position={[x((from + to) / 2), y(at), 0]} rotation={ALONG_X}>
      <cylinderGeometry args={[r, r, (to - from) * S, 28]} />
      {children}
    </mesh>
  );
}

export function ShotgunShell({ spent = false }: { spent?: boolean }) {
  return (
    <group rotation={ALONG_X}>
      <mesh position={[0, 0.006, 0]}>
        <cylinderGeometry args={[0.01, 0.01, 0.048, 18]} />
        <meshStandardMaterial color="#b32d24" metalness={0.1} roughness={0.45} />
      </mesh>
      <mesh position={[0, -0.0235, 0]}>
        <cylinderGeometry args={[0.0103, 0.0103, 0.013, 18]} />
        <meshStandardMaterial color="#d4a84f" metalness={0.9} roughness={0.25} />
      </mesh>
      <mesh position={[0, -0.0305, 0]}>
        <cylinderGeometry args={[0.0113, 0.0113, 0.002, 18]} />
        <meshStandardMaterial color="#c89a3e" metalness={0.9} roughness={0.25} />
      </mesh>
      {/* Folded crimp when loaded, open dark mouth when fired */}
      <mesh position={[0, 0.0305, 0]}>
        <cylinderGeometry args={[spent ? 0.0086 : 0.0075, spent ? 0.0086 : 0.0098, 0.0016, 18]} />
        <meshStandardMaterial color={spent ? '#141110' : '#8f221b'} roughness={0.7} />
      </mesh>
    </group>
  );
}

export function ShotgunModel({
  visualRef,
  impactRef,
}: {
  visualRef: React.MutableRefObject<ShotgunVisualState>;
  impactRef: React.RefObject<ShotImpact>;
}) {
  const forendRef = useRef<THREE.Group>(null);
  const boltRef = useRef<THREE.Group>(null);
  const triggerRef = useRef<THREE.Group>(null);
  const safetyRef = useRef<THREE.Mesh>(null);
  const rootRef = useRef<THREE.Group>(null);
  const forendMeshRef = useRef<THREE.Mesh>(null);
  // Everything but the stock is drawn before the body mask, so the mask can only hide the stock
  useEffect(() => {
    rootRef.current?.traverse((o) => {
      const material = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (material && !material.transparent && o.name !== 'stock') o.renderOrder = -6;
    });
  }, []);

  const mat = useMemo(() => {
    const metalBump = getMetalBumpTexture();
    const make = (color: string, metalness: number, roughness: number, bump = false) =>
      new THREE.MeshStandardMaterial({
        color, metalness, roughness, ...(bump ? { bumpMap: metalBump, bumpScale: 0.0003 } : {}),
      });
    return {
      polymer: make('#2b2e33', 0.08, 0.72),
      forend: Object.assign(make('#2b2e33', 0.08, 0.72), { emissive: new THREE.Color('#ff8a1f'), emissiveIntensity: 0 }),
      rubber: make('#191b1e', 0, 0.92),
      receiver: make('#3a3f47', 0.62, 0.42, true),
      steel: make('#3d434c', 0.78, 0.3, true),
      bright: make('#a7afba', 0.9, 0.25),
      dark: make('#0b0c0e', 0.1, 0.95),
    };
  }, []);

  const geo = useMemo(() => {
    const stock = createExtrudedProfile(
      (s) => {
        s.moveTo(x(66), y(531));
        s.lineTo(x(252), y(518));
        s.quadraticCurveTo(x(268), y(516), x(284), y(528));
        s.quadraticCurveTo(x(322), y(518), x(362), y(496));
        s.lineTo(x(396), y(482));
        s.lineTo(x(388), y(532));
        s.quadraticCurveTo(x(352), y(546), x(334), y(568));
        s.quadraticCurveTo(x(322), y(584), x(319), y(594));
        s.quadraticCurveTo(x(292), y(592), x(262), y(580));
        s.lineTo(x(240), y(584));
        s.lineTo(x(80), y(646));
        s.closePath();
      },
      0.017,
      0.006,
      0.0095
    );
    const buttPad = createExtrudedProfile(
      (s) => trace(s, [[40, 540], [60, 533], [74, 648], [53, 656]]),
      0.019,
      0.005,
      0.0085
    );
    const receiver = createExtrudedProfile(
      (s) => trace(s, [[384, 536], [382, 516], [404, 480], [414, 477], [591, 478], [591, 537]]),
      0.026,
      0.0025,
      0.003
    );
    const guard = createHollowExtrudedProfile(
      (s) => {
        s.moveTo(x(386), y(538));
        s.lineTo(x(484), y(538));
        s.lineTo(x(466), y(548));
        s.lineTo(x(450), y(551));
        s.quadraticCurveTo(x(446), y(570), x(430), y(570));
        s.lineTo(x(402), y(565));
        s.quadraticCurveTo(x(390), y(560), x(386), y(538));
      },
      (h) => {
        h.moveTo(x(394), y(543));
        h.lineTo(x(442), y(543));
        h.quadraticCurveTo(x(440), y(564), x(428), y(564));
        h.lineTo(x(404), y(560));
        h.quadraticCurveTo(x(396), y(556), x(394), y(543));
      },
      0.009,
      0.0012,
      0.0012
    );
    const trigger = createExtrudedProfile(
      (s) => {
        s.moveTo(-0.0025, 0.002);
        s.quadraticCurveTo(0.005, -0.008, 0.002, -0.018);
        s.lineTo(-0.0025, -0.018);
        s.quadraticCurveTo(0, -0.008, -0.0065, 0.002);
        s.closePath();
      },
      0.006,
      0.0007,
      0.0007
    );
    // Ribbed forend: a turned profile, then flattened slightly at the sides
    const r = 0.0205;
    const length = (890 - 702) * S;
    const profile = [new THREE.Vector2(0.0125, -length / 2), new THREE.Vector2(r - 0.002, -length / 2)];
    const ribs = 13;
    const ribbed = length - 0.02;
    for (let i = 0; i <= ribs * 6; i++) {
      const u = i / (ribs * 6);
      profile.push(
        new THREE.Vector2(r - 0.0011 + 0.0011 * Math.cos(u * ribs * 2 * Math.PI), -length / 2 + 0.003 + u * ribbed)
      );
    }
    profile.push(
      new THREE.Vector2(r, length / 2 - 0.012),
      new THREE.Vector2(r - 0.003, length / 2),
      new THREE.Vector2(0.0125, length / 2)
    );
    const forend = new THREE.LatheGeometry(profile, 36);
    forend.rotateZ(-Math.PI / 2);
    forend.scale(1, 1, 0.92);
    return { stock, buttPad, receiver, guard, trigger, forend };
  }, []);
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo]);
  useEffect(() => () => Object.values(mat).forEach((m) => m.dispose()), [mat]);

  useFrame(() => {
    const v = visualRef.current;
    if (forendRef.current)
      forendRef.current.position.x = v.shift - v.pump * SHOTGUN_CONFIG.action.pumpTravel;
    if (forendMeshRef.current)
      (forendMeshRef.current.material as THREE.MeshStandardMaterial).emissiveIntensity = v.glow * 0.85;
    // The bolt runs back with the pump and uncovers the ejection port
    if (boltRef.current) boltRef.current.scale.x = Math.max(1 - v.pump, 0.02);
    if (triggerRef.current) triggerRef.current.rotation.z = v.safetyOn ? 0 : v.triggerPull * 0.34;
    if (safetyRef.current) safetyRef.current.position.z = v.safetyOn ? -0.0025 : 0.0025;
  });

  const [mx, my] = SHOTGUN_CONFIG.points.muzzle;
  const barrelY = 488;
  const tubeY = 522;
  return (
    <group ref={rootRef}>
      <mesh name="stock" geometry={geo.stock} material={mat.polymer} />
      <mesh name="stock" geometry={geo.buttPad} material={mat.rubber} />
      <mesh geometry={geo.receiver} material={mat.receiver} />
      <mesh geometry={geo.guard} material={mat.polymer} />
      <group ref={triggerRef} position={[x(408), y(541), 0]}>
        <mesh geometry={geo.trigger} material={mat.bright} />
      </group>
      {/* Cross-bolt safety, behind the trigger */}
      <mesh ref={safetyRef} position={[x(392), y(530), 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.0032, 0.0032, 0.034, 14]} />
        <primitive object={mat.bright} attach="material" />
      </mesh>
      {[[452, 531], [476, 524]].map(([px, py]) => (
        <mesh key={px} position={[x(px), y(py), 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.0018, 0.0018, 0.0326, 10]} />
          <primitive object={mat.steel} attach="material" />
        </mesh>
      ))}

      {/* Ejection port on the shooter's right, with the bolt inside it */}
      <mesh position={[x(541), y(494), 0.0155]}>
        <boxGeometry args={[78 * S, 20 * S, 0.0016]} />
        <primitive object={mat.dark} attach="material" />
      </mesh>
      <group ref={boltRef} position={[x(504), y(494), 0.0162]}>
        <mesh position={[37 * S, 0, 0]}>
          <boxGeometry args={[74 * S, 15 * S, 0.0014]} />
          <primitive object={mat.steel} attach="material" />
        </mesh>
      </group>
      {/* Loading port underneath */}
      <mesh position={[SHOTGUN_CONFIG.points.loadingPort[0], y(540.5), 0]}>
        <boxGeometry args={[92 * S, 0.0016, 0.02]} />
        <primitive object={mat.dark} attach="material" />
      </mesh>

      {/* Barrel, ventilated rib and bead */}
      <Rod from={588} to={1058} at={barrelY} r={0.0102}>
        <primitive object={mat.steel} attach="material" />
      </Rod>
      <Rod from={588} to={606} at={barrelY} r={0.0118}>
        <primitive object={mat.steel} attach="material" />
      </Rod>
      <mesh position={[mx - 0.0062, my, 0]} rotation={ALONG_X}>
        <cylinderGeometry args={[0.0088, 0.0088, 0.0015, 24]} />
        <primitive object={mat.dark} attach="material" />
      </mesh>
      <mesh position={[x(823), y(472.5), 0]}>
        <boxGeometry args={[454 * S, 0.0018, 0.0068]} />
        <primitive object={mat.steel} attach="material" />
      </mesh>
      {[612, 672, 732, 792, 852, 912, 972, 1036].map((px) => (
        <mesh key={px} position={[x(px), y(475), 0]}>
          <boxGeometry args={[26 * S, 0.0042, 0.0045]} />
          <primitive object={mat.steel} attach="material" />
        </mesh>
      ))}
      <mesh position={[x(1046), y(468.5), 0]}>
        <sphereGeometry args={[0.0021, 12, 10]} />
        <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={0.5} />
      </mesh>

      {/* Magazine tube, end cap and barrel clamp */}
      <Rod from={588} to={1022} at={tubeY} r={0.0098}>
        <primitive object={mat.steel} attach="material" />
      </Rod>
      <Rod from={1026} to={1052} at={tubeY} r={0.0126}>
        <primitive object={mat.steel} attach="material" />
      </Rod>
      <Rod from={1006} to={1026} at={tubeY} r={0.0135}>
        <primitive object={mat.receiver} attach="material" />
      </Rod>
      <mesh position={[x(1016), y(505), 0]}>
        <boxGeometry args={[20 * S, 24 * S, 0.012]} />
        <primitive object={mat.receiver} attach="material" />
      </mesh>

      {/* Forend and its two action bars */}
      <group ref={forendRef}>
        <mesh ref={forendMeshRef} name="forend" geometry={geo.forend} material={mat.forend} position={[x(796), y(523), 0]} />
        {[1, -1].map((side) => (
          <mesh key={side} position={[x(640), y(tubeY), side * 0.0112]}>
            <boxGeometry args={[150 * S, 0.0085, 0.0022]} />
            <primitive object={mat.steel} attach="material" />
          </mesh>
        ))}
      </group>

      <MuzzleFlash impactRef={impactRef} />
    </group>
  );
}
