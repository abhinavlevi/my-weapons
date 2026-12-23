'use client';

import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { createExtrudedProfile, createHollowExtrudedProfile } from '@/lib/geometry';
import { getGripBumpTexture, getMetalBumpTexture } from '@/lib/materials';
import { Cartridge3D } from '@/components/three/Cartridge3D';

export interface PistolVisualState {
  slideOpen: number;
  triggerPull: number;
  hasMag: boolean;
  magDrop: number;
  rounds: number;
  chambered: boolean;
  safetyOn: boolean;
  muzzleFlash: number;
}

export function PistolMagazine({
  rounds,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
}: {
  rounds: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
}) {
  const geom = useMemo(() => {
    const body = createExtrudedProfile(
      (s) => {
        s.moveTo(-0.015, 0.056);
        s.lineTo(-0.044, -0.058);
        s.lineTo(-0.014, -0.062);
        s.lineTo(0.014, 0.054);
        s.closePath();
      },
      0.021,
      0.0015,
      0.0015
    );
    const baseplate = createExtrudedProfile(
      (s) => {
        s.moveTo(-0.049, -0.058);
        s.lineTo(-0.05, -0.068);
        s.lineTo(-0.005, -0.072);
        s.lineTo(-0.004, -0.061);
        s.closePath();
      },
      0.026,
      0.0016,
      0.0016
    );
    return { body, baseplate };
  }, []);

  return (
    <group position={position} rotation={rotation}>
      <mesh geometry={geom.body} renderOrder={2}>
        <meshStandardMaterial color="#2b3038" metalness={0.35} roughness={0.55} />
      </mesh>
      <mesh geometry={geom.baseplate} renderOrder={2}>
        <meshStandardMaterial color="#1f2329" metalness={0.2} roughness={0.68} />
      </mesh>
      {/* Gen 5 orange follower */}
      <mesh position={[0, 0.056, 0]} rotation={[0, 0, 0.25]} renderOrder={2}>
        <boxGeometry args={[0.024, 0.005, 0.016]} />
        <meshStandardMaterial color="#f97316" roughness={0.38} />
      </mesh>
      {/* Brass witness dots on back */}
      {rounds > 4 && (
        <mesh position={[-0.032, -0.015, 0]} rotation={[0, 0, Math.PI / 2]} renderOrder={2}>
          <cylinderGeometry args={[0.0018, 0.0018, 0.022, 8]} />
          <meshStandardMaterial color="#d4a84f" metalness={0.9} roughness={0.25} />
        </mesh>
      )}
      {rounds > 10 && (
        <mesh position={[-0.026, 0.012, 0]} rotation={[0, 0, Math.PI / 2]} renderOrder={2}>
          <cylinderGeometry args={[0.0018, 0.0018, 0.022, 8]} />
          <meshStandardMaterial color="#d4a84f" metalness={0.9} roughness={0.25} />
        </mesh>
      )}
      {/* Top 9mm cartridges */}
      {rounds > 0 && (
        <Cartridge3D
          variant="9mm"
          position={[0.002, 0.06, 0.002]}
          rotation={[0, 0, 0.05]}
          scale={0.14}
        />
      )}
      {rounds > 1 && (
        <Cartridge3D
          variant="9mm"
          position={[0.0, 0.053, -0.003]}
          rotation={[0, 0, 0.05]}
          scale={0.14}
        />
      )}
    </group>
  );
}

export function RealisticPistol({
  visualRef,
}: {
  visualRef: React.MutableRefObject<PistolVisualState>;
}) {
  const slideRef = useRef<THREE.Group>(null);
  const barrelRef = useRef<THREE.Group>(null);
  const triggerRef = useRef<THREE.Group>(null);
  const safetyRef = useRef<THREE.Group>(null);
  const magRef = useRef<THREE.Group>(null);
  const flashRef = useRef<THREE.Group>(null);
  const flashLightRef = useRef<THREE.PointLight>(null);
  const chamberRoundRef = useRef<THREE.Group>(null);

  const metalBump = useMemo(() => getMetalBumpTexture(), []);
  const gripBump = useMemo(() => getGripBumpTexture('stippled'), []);

  const geoms = useMemo(() => {
    // Slide rear (behind ejection port)
    const slideRear = createExtrudedProfile(
      (s) => {
        s.moveTo(-0.044, 0.053);
        s.lineTo(0.052, 0.053);
        s.lineTo(0.052, 0.081);
        s.lineTo(-0.037, 0.081);
        s.quadraticCurveTo(-0.045, 0.08, -0.046, 0.066);
        s.closePath();
      },
      0.025,
      0.0024,
      0.0024
    );

    // Slide front with Gen 5 beveled nose (true 204mm total length: -0.044 to +0.160)
    const slideFront = createExtrudedProfile(
      (s) => {
        s.moveTo(0.084, 0.053);
        s.lineTo(0.16, 0.053);
        s.lineTo(0.16, 0.073);
        s.quadraticCurveTo(0.158, 0.079, 0.149, 0.079);
        s.lineTo(0.084, 0.079);
        s.closePath();
      },
      0.024,
      0.0022,
      0.0022
    );

    // Polymer Frame upper rail & dust cover
    const frameUpper = createExtrudedProfile(
      (s) => {
        s.moveTo(-0.048, 0.046);
        s.quadraticCurveTo(-0.032, 0.039, -0.018, 0.036);
        s.lineTo(0.155, 0.035);
        s.quadraticCurveTo(0.159, 0.036, 0.159, 0.044);
        s.lineTo(0.158, 0.052);
        s.lineTo(-0.04, 0.052);
        s.quadraticCurveTo(-0.052, 0.051, -0.048, 0.046);
        s.closePath();
      },
      0.023,
      0.0018,
      0.0018
    );

    // Squared Gen 5 undercut trigger guard
    const triggerGuard = createHollowExtrudedProfile(
      (s) => {
        s.moveTo(0.008, 0.038);
        s.lineTo(0.072, 0.038);
        s.lineTo(0.074, 0.006);
        s.quadraticCurveTo(0.071, 0.001, 0.062, 0.001);
        s.lineTo(0.011, 0.001);
        s.quadraticCurveTo(0.004, 0.004, 0.008, 0.038);
        s.closePath();
      },
      (h) => {
        h.moveTo(0.015, 0.034);
        h.lineTo(0.065, 0.034);
        h.lineTo(0.066, 0.007);
        h.lineTo(0.015, 0.007);
        h.closePath();
      },
      0.012,
      0.0012,
      0.0012
    );

    // Ergonomic Gen 5 grip centered at [0, 0, 0]
    const grip = createExtrudedProfile(
      (s) => {
        s.moveTo(-0.026, 0.042);
        s.quadraticCurveTo(-0.041, -0.008, -0.053, -0.062);
        s.lineTo(-0.008, -0.066);
        s.quadraticCurveTo(0.007, -0.016, 0.014, 0.036);
        s.closePath();
      },
      0.026,
      0.0028,
      0.0028
    );

    // Textured grip side panel
    const gripPanel = createExtrudedProfile(
      (s) => {
        s.moveTo(-0.023, 0.028);
        s.lineTo(-0.045, -0.052);
        s.lineTo(-0.013, -0.055);
        s.lineTo(0.008, 0.024);
        s.closePath();
      },
      0.029,
      0.0008,
      0.0008
    );

    // Curved safe-action trigger shoe
    const trigger = createExtrudedProfile(
      (s) => {
        s.moveTo(-0.002, 0.002);
        s.quadraticCurveTo(0.006, -0.01, 0.001, -0.023);
        s.lineTo(-0.004, -0.023);
        s.quadraticCurveTo(-0.001, -0.01, -0.006, 0.002);
        s.closePath();
      },
      0.0065,
      0.0008,
      0.0008
    );

    return { slideRear, slideFront, frameUpper, triggerGuard, grip, gripPanel, trigger };
  }, []);

  useFrame(() => {
    const v = visualRef.current;
    if (slideRef.current) {
      slideRef.current.position.x = -v.slideOpen * 0.052;
    }
    if (barrelRef.current) {
      barrelRef.current.rotation.z = v.slideOpen * 0.045;
      barrelRef.current.position.y = v.slideOpen * 0.002;
    }
    if (triggerRef.current) {
      triggerRef.current.rotation.z = v.safetyOn ? 0 : v.triggerPull * 0.36;
    }
    if (safetyRef.current) {
      // UP = SAFE (covers red dot), DOWN = FIRE (exposes red dot)
      const targetAngle = v.safetyOn ? 0.32 : -0.22;
      safetyRef.current.rotation.z = THREE.MathUtils.lerp(
        safetyRef.current.rotation.z,
        targetAngle,
        0.28
      );
    }
    if (magRef.current) {
      magRef.current.visible = v.hasMag;
      const drop = v.magDrop * 0.11;
      magRef.current.position.set(
        -0.005 - Math.sin(0.28) * drop,
        -0.006 - Math.cos(0.28) * drop,
        0
      );
    }
    if (chamberRoundRef.current) {
      chamberRoundRef.current.visible = v.chambered;
    }
    if (flashLightRef.current) flashLightRef.current.intensity = v.muzzleFlash * 0.04;
    if (flashRef.current) {
      flashRef.current.visible = v.muzzleFlash > 0.05;
      flashRef.current.scale.setScalar(0.6 + v.muzzleFlash * 0.8);
    }
  });

  const rearSerr = [-0.038, -0.032, -0.026, -0.02, -0.014, -0.008, -0.002];
  const frontSerr = [0.102, 0.108, 0.114, 0.12, 0.126];

  return (
    <group>
      {/* MACHINED GUNMETAL STEEL SLIDE */}
      <group ref={slideRef}>
        <mesh geometry={geoms.slideRear}>
          <meshStandardMaterial
            color="#4b5461"
            metalness={0.78}
            roughness={0.28}
            bumpMap={metalBump}
            bumpScale={0.0004}
          />
        </mesh>
        <mesh geometry={geoms.slideFront}>
          <meshStandardMaterial
            color="#4b5461"
            metalness={0.78}
            roughness={0.28}
            bumpMap={metalBump}
            bumpScale={0.0004}
          />
        </mesh>
        {/* Top chamfered ridge highlight */}
        <mesh position={[0.058, 0.081, 0]}>
          <boxGeometry args={[0.194, 0.0022, 0.019]} />
          <meshStandardMaterial color="#626d7d" metalness={0.85} roughness={0.22} />
        </mesh>
        {/* Left bridge & lower right rail spanning ejection port */}
        <mesh position={[0.068, 0.067, -0.0108]}>
          <boxGeometry args={[0.036, 0.027, 0.006]} />
          <meshStandardMaterial color="#4b5461" metalness={0.78} roughness={0.28} />
        </mesh>
        <mesh position={[0.068, 0.056, 0.0112]}>
          <boxGeometry args={[0.036, 0.006, 0.0045]} />
          <meshStandardMaterial color="#4b5461" metalness={0.78} roughness={0.28} />
        </mesh>
        {/* Machined external extractor */}
        <mesh position={[0.046, 0.069, 0.0148]}>
          <boxGeometry args={[0.019, 0.0052, 0.002]} />
          <meshStandardMaterial color="#687280" metalness={0.88} roughness={0.24} />
        </mesh>
        {/* Backplate */}
        <mesh position={[-0.047, 0.066, 0]}>
          <boxGeometry args={[0.0025, 0.023, 0.022]} />
          <meshStandardMaterial color="#2f353e" metalness={0.7} roughness={0.4} />
        </mesh>
        {/* Rear & Front machined serrations */}
        {rearSerr.map((x, i) => (
          <React.Fragment key={`r-${i}`}>
            <mesh position={[x, 0.067, 0.0148]}>
              <boxGeometry args={[0.0022, 0.02, 0.0014]} />
              <meshStandardMaterial color="#181b20" roughness={0.65} />
            </mesh>
            <mesh position={[x, 0.067, -0.0148]}>
              <boxGeometry args={[0.0022, 0.02, 0.0014]} />
              <meshStandardMaterial color="#181b20" roughness={0.65} />
            </mesh>
          </React.Fragment>
        ))}
        {frontSerr.map((x, i) => (
          <React.Fragment key={`f-${i}`}>
            <mesh position={[x, 0.067, 0.0148]}>
              <boxGeometry args={[0.0022, 0.02, 0.0014]} />
              <meshStandardMaterial color="#181b20" roughness={0.65} />
            </mesh>
            <mesh position={[x, 0.067, -0.0148]}>
              <boxGeometry args={[0.0022, 0.02, 0.0014]} />
              <meshStandardMaterial color="#181b20" roughness={0.65} />
            </mesh>
          </React.Fragment>
        ))}
        {/* Dovetailed rear U-notch sight */}
        <mesh position={[-0.032, 0.0855, 0]} castShadow>
          <boxGeometry args={[0.011, 0.005, 0.019]} />
          <meshStandardMaterial color="#2a2f38" metalness={0.75} roughness={0.32} />
        </mesh>
        <mesh position={[-0.032, 0.0895, -0.006]}>
          <boxGeometry args={[0.009, 0.0055, 0.0055]} />
          <meshStandardMaterial color="#2a2f38" metalness={0.75} roughness={0.32} />
        </mesh>
        <mesh position={[-0.032, 0.0895, 0.006]}>
          <boxGeometry args={[0.009, 0.0055, 0.0055]} />
          <meshStandardMaterial color="#2a2f38" metalness={0.75} roughness={0.32} />
        </mesh>
        {/* High-vis tritium rear dots */}
        <mesh position={[-0.0368, 0.0895, -0.006]}>
          <boxGeometry args={[0.001, 0.0026, 0.0024]} />
          <meshStandardMaterial color="#f8fafc" emissive="#ffffff" emissiveIntensity={0.25} />
        </mesh>
        <mesh position={[-0.0368, 0.0895, 0.006]}>
          <boxGeometry args={[0.001, 0.0026, 0.0024]} />
          <meshStandardMaterial color="#f8fafc" emissive="#ffffff" emissiveIntensity={0.25} />
        </mesh>
        {/* Front sight post + luminous orange dot */}
        <mesh position={[0.146, 0.0855, 0]}>
          <boxGeometry args={[0.01, 0.008, 0.0044]} />
          <meshStandardMaterial color="#2a2f38" metalness={0.75} roughness={0.32} />
        </mesh>
        <mesh position={[0.1408, 0.087, 0]}>
          <boxGeometry args={[0.001, 0.0028, 0.0026]} />
          <meshStandardMaterial color="#f97316" emissive="#f97316" emissiveIntensity={0.7} />
        </mesh>
      </group>

      {/* STAINLESS / TITANIUM BARREL & CHAMBER HOOD */}
      <group ref={barrelRef}>
        <mesh position={[0.068, 0.0685, 0]}>
          <boxGeometry args={[0.034, 0.017, 0.019]} />
          <meshStandardMaterial color="#b4bcc8" metalness={0.92} roughness={0.2} />
        </mesh>
        <mesh position={[0.112, 0.067, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.0074, 0.0074, 0.104, 20]} />
          <meshStandardMaterial color="#a4adb9" metalness={0.92} roughness={0.22} />
        </mesh>
        {/* Crowned muzzle bore */}
        <mesh position={[0.1645, 0.067, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.0046, 0.0046, 0.002, 16]} />
          <meshStandardMaterial color="#090a0c" roughness={0.95} />
        </mesh>
        {/* Stainless recoil guide rod */}
        <mesh position={[0.11, 0.055, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.0034, 0.0034, 0.094, 14]} />
          <meshStandardMaterial color="#cbd2dc" metalness={0.92} roughness={0.22} />
        </mesh>
        {/* Visible 9mm brass round in chamber */}
        <group ref={chamberRoundRef}>
          <Cartridge3D variant="9mm" position={[0.065, 0.0705, 0.001]} scale={0.14} />
        </group>
      </group>

      {/* MUZZLE FLASH */}
      {/* Always present: adding a light mid-shot would recompile every material and stutter */}
      <pointLight
        ref={flashLightRef}
        position={[0.168, 0.068, 0]}
        color="#ffb347"
        intensity={0}
        distance={0.6}
      />
      <group ref={flashRef} position={[0.168, 0.068, 0]} visible={false}>
        <mesh rotation={[0, 0, -Math.PI / 2]}>
          <coneGeometry args={[0.024, 0.075, 8]} />
          <meshBasicMaterial color="#ffe099" transparent opacity={0.9} />
        </mesh>
      </group>

      {/* GEN 5 CHARCOAL POLYMER FRAME & STIPPLED GRIP */}
      <mesh geometry={geoms.frameUpper} renderOrder={0}>
        <meshStandardMaterial color="#2c3038" metalness={0.1} roughness={0.68} />
      </mesh>
      <mesh geometry={geoms.triggerGuard} renderOrder={0}>
        <meshStandardMaterial color="#2c3038" metalness={0.1} roughness={0.68} />
      </mesh>
      {/* Grip & magwell render at renderOrder={2} so the depth-only hand wrap (renderOrder={1}) cleanly wraps around them! */}
      <mesh geometry={geoms.grip} renderOrder={2}>
        <meshStandardMaterial color="#2a2e36" metalness={0.08} roughness={0.78} />
      </mesh>
      {/* Textured RTF stipple grip panels */}
      <mesh geometry={geoms.gripPanel} renderOrder={2}>
        <meshStandardMaterial
          color="#23272e"
          metalness={0.06}
          roughness={0.9}
          bumpMap={gripBump}
          bumpScale={0.0022}
        />
      </mesh>
      {/* Flared magwell lip */}
      <mesh position={[-0.03, -0.065, 0]} rotation={[0, 0, 0.08]} renderOrder={2}>
        <boxGeometry args={[0.05, 0.0065, 0.033]} />
        <meshStandardMaterial color="#252931" metalness={0.1} roughness={0.72} />
      </mesh>
      {/* Picatinny accessory rail slots */}
      {[0.118, 0.132].map((rx, i) => (
        <mesh key={`rail-${i}`} position={[rx, 0.035, 0]}>
          <boxGeometry args={[0.0045, 0.003, 0.027]} />
          <meshStandardMaterial color="#121418" roughness={0.85} />
        </mesh>
      ))}
      {/* Ambi slide stop lever, takedown lock, mag catch & stainless frame pins */}
      <mesh position={[0.024, 0.05, -0.0148]}>
        <boxGeometry args={[0.024, 0.005, 0.0028]} />
        <meshStandardMaterial color="#5c6472" metalness={0.86} roughness={0.28} />
      </mesh>
      <mesh position={[0.024, 0.05, 0.0148]}>
        <boxGeometry args={[0.024, 0.005, 0.0028]} />
        <meshStandardMaterial color="#5c6472" metalness={0.86} roughness={0.28} />
      </mesh>
      <mesh position={[0.072, 0.045, 0]}>
        <boxGeometry args={[0.007, 0.0045, 0.029]} />
        <meshStandardMaterial color="#5c6472" metalness={0.85} roughness={0.3} />
      </mesh>
      {/* Reversible magazine release */}
      <mesh position={[0.005, 0.022, -0.0145]} renderOrder={2}>
        <boxGeometry args={[0.009, 0.008, 0.003]} />
        <meshStandardMaterial color="#454c57" metalness={0.5} roughness={0.5} />
      </mesh>
      {/* Steel trigger & locking pins */}
      {[
        [0.03, 0.044, 0],
        [0.033, 0.038, 0],
        [-0.024, 0.032, 2],
      ].map(([px, py, order], i) => (
        <mesh key={`pin-${i}`} position={[px, py, 0]} rotation={[Math.PI / 2, 0, 0]} renderOrder={order}>
          <cylinderGeometry args={[0.0018, 0.0018, 0.0285, 10]} />
          <meshStandardMaterial color="#9aa3b0" metalness={0.9} roughness={0.24} />
        </mesh>
      ))}

      {/* AMBIDEXTROUS TANG / FRAME THUMB SAFETY + RED FIRE DOT */}
      <mesh position={[-0.028, 0.047, 0.0138]}>
        <sphereGeometry args={[0.0022, 8, 8]} />
        <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={0.45} />
      </mesh>
      <mesh position={[-0.028, 0.047, -0.0138]}>
        <sphereGeometry args={[0.0022, 8, 8]} />
        <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={0.45} />
      </mesh>
      <group ref={safetyRef} position={[-0.035, 0.044, 0]}>
        {/* Left & Right thumb paddles */}
        <mesh position={[0.009, 0.002, 0.0155]}>
          <boxGeometry args={[0.018, 0.0055, 0.0038]} />
          <meshStandardMaterial color="#67707e" metalness={0.86} roughness={0.28} />
        </mesh>
        <mesh position={[0.009, 0.002, -0.0155]}>
          <boxGeometry args={[0.018, 0.0055, 0.0038]} />
          <meshStandardMaterial color="#67707e" metalness={0.86} roughness={0.28} />
        </mesh>
        {/* Cross pin */}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.0026, 0.0026, 0.031, 10]} />
          <meshStandardMaterial color="#4e5663" metalness={0.88} roughness={0.26} />
        </mesh>
      </group>

      {/* SAFE-ACTION TRIGGER */}
      <group ref={triggerRef} position={[0.035, 0.034, 0]}>
        <mesh geometry={geoms.trigger} castShadow>
          <meshStandardMaterial color="#3c424d" metalness={0.35} roughness={0.48} />
        </mesh>
        <mesh position={[0.0015, -0.012, 0]} rotation={[0, 0, -0.18]}>
          <boxGeometry args={[0.0022, 0.0125, 0.0024]} />
          <meshStandardMaterial color="#f97316" roughness={0.35} />
        </mesh>
      </group>

      {/* SEATED MAGAZINE */}
      <group ref={magRef}>
        <PistolMagazine rounds={visualRef.current.rounds} />
      </group>
    </group>
  );
}
