'use client';

import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { computeMaterialProps } from '@/lib/materials';
import {
  createExtrudedProfile,
  createHollowExtrudedProfile,
} from '@/lib/geometry';
import {
  InteractivePart,
  useHighlightEmissive,
} from '../InteractivePart';
import { Cartridge3D } from '../Cartridge3D';
import { FirearmModelProps } from './Glock17Model';

export function Mossberg590Model({
  customization,
  mechanical,
  interaction,
}: FirearmModelProps) {
  const forendGroupRef = useRef<THREE.Group>(null);
  const boltRef = useRef<THREE.Mesh>(null);
  const stockGroupRef = useRef<THREE.Group>(null);
  const barrelGroupRef = useRef<THREE.Group>(null);

  const metalMat = useMemo(
    () => computeMaterialProps(customization, 'metal'),
    [customization]
  );
  const frameMat = useMemo(
    () => computeMaterialProps(customization, 'frame'),
    [customization]
  );
  const gripMat = useMemo(
    () => computeMaterialProps(customization, 'grip'),
    [customization]
  );
  const accentMat = useMemo(
    () => computeMaterialProps(customization, 'accent'),
    [customization]
  );

  const geometries = useMemo(() => {
    // Contoured Shotgun Receiver
    const receiverBody = createExtrudedProfile(
      (s) => {
        s.moveTo(-0.56, 0.06);
        s.quadraticCurveTo(-0.52, 0.02, -0.4, 0.02);
        s.lineTo(0.56, 0.02);
        s.lineTo(0.56, 0.34);
        s.lineTo(-0.34, 0.36);
        s.quadraticCurveTo(-0.52, 0.34, -0.56, 0.22);
        s.closePath();
      },
      0.2,
      0.018,
      0.018
    );

    // Curved Trigger Guard
    const triggerGuard = createHollowExtrudedProfile(
      (s) => {
        s.moveTo(-0.36, 0.03);
        s.lineTo(-0.02, 0.03);
        s.quadraticCurveTo(0.02, -0.11, -0.19, -0.12);
        s.quadraticCurveTo(-0.4, -0.11, -0.36, 0.03);
        s.closePath();
      },
      (h) => {
        h.moveTo(-0.31, 0.0);
        h.lineTo(-0.06, 0.0);
        h.quadraticCurveTo(-0.03, -0.08, -0.19, -0.085);
        h.quadraticCurveTo(-0.35, -0.08, -0.31, 0.0);
        h.closePath();
      },
      0.08,
      0.006,
      0.006
    );

    // Ergonomic Buttstock with sweeping wrist & comb
    const buttstock = createExtrudedProfile(
      (s) => {
        s.moveTo(-0.52, 0.2);
        s.quadraticCurveTo(-0.78, 0.14, -1.04, 0.06);
        s.lineTo(-2.12, 0.0);
        s.lineTo(-2.14, -0.38);
        s.lineTo(-1.12, -0.22);
        s.quadraticCurveTo(-0.78, -0.12, -0.52, 0.04);
        s.closePath();
      },
      0.16,
      0.024,
      0.024
    );

    const recoilPad = createExtrudedProfile(
      (s) => {
        s.moveTo(-2.12, 0.02);
        s.lineTo(-2.22, 0.02);
        s.quadraticCurveTo(-2.25, -0.19, -2.23, -0.4);
        s.lineTo(-2.14, -0.39);
        s.closePath();
      },
      0.17,
      0.015,
      0.015
    );

    return { receiverBody, triggerGuard, buttstock, recoilPad };
  }, []);

  const barrelEmissive = useHighlightEmissive('barrel', interaction);
  const forendEmissive = useHighlightEmissive('forend', interaction);
  const receiverEmissive = useHighlightEmissive('receiver', interaction);
  const tubeEmissive = useHighlightEmissive('mag-tube', interaction);
  const stockEmissive = useHighlightEmissive('stock', interaction);
  const sightsEmissive = useHighlightEmissive('sights', interaction);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const lerpFactor = 1 - Math.exp(-16 * dt);

    if (forendGroupRef.current) {
      const targetX = -mechanical.pumpBack * 0.56;
      const targetY = interaction.exploded ? -0.24 : 0;
      forendGroupRef.current.position.x = THREE.MathUtils.lerp(
        forendGroupRef.current.position.x,
        targetX,
        lerpFactor
      );
      forendGroupRef.current.position.y = THREE.MathUtils.lerp(
        forendGroupRef.current.position.y,
        targetY,
        lerpFactor
      );
    }

    if (boltRef.current) {
      const targetBoltX = 0.05 - mechanical.pumpBack * 0.36;
      boltRef.current.position.x = THREE.MathUtils.lerp(
        boltRef.current.position.x,
        targetBoltX,
        lerpFactor
      );
    }

    if (stockGroupRef.current) {
      const targetX = interaction.exploded ? -0.35 : 0;
      stockGroupRef.current.position.x = THREE.MathUtils.lerp(
        stockGroupRef.current.position.x,
        targetX,
        lerpFactor
      );
    }

    if (barrelGroupRef.current) {
      const targetY = interaction.exploded ? 0.24 : 0;
      barrelGroupRef.current.position.y = THREE.MathUtils.lerp(
        barrelGroupRef.current.position.y,
        targetY,
        lerpFactor
      );
    }
  });

  const ribOffsets = [-0.26, -0.18, -0.1, -0.02, 0.06, 0.14, 0.22, 0.3];
  const shellSlots = Array.from({ length: Math.min(8, mechanical.magRounds) });

  return (
    <group position={[-0.1, 0.02, 0]}>
      {/* RECEIVER */}
      <InteractivePart id="receiver" interaction={interaction}>
        <mesh geometry={geometries.receiverBody} castShadow receiveShadow>
          <meshStandardMaterial {...frameMat} {...receiverEmissive} />
        </mesh>
        <mesh geometry={geometries.triggerGuard} castShadow>
          <meshStandardMaterial {...accentMat} {...receiverEmissive} />
        </mesh>
        {/* Ejection port recess */}
        <mesh position={[0.08, 0.22, 0.106]}>
          <boxGeometry args={[0.42, 0.135, 0.025]} />
          <meshStandardMaterial color="#0b0c0e" roughness={0.85} />
        </mesh>
        {/* Reciprocating polished steel bolt */}
        <mesh ref={boltRef} position={[0.05, 0.22, 0.088]} castShadow>
          <boxGeometry args={[0.38, 0.115, 0.035]} />
          <meshStandardMaterial
            color="#a3aab4"
            metalness={0.94}
            roughness={0.2}
          />
        </mesh>
        {mechanical.chambered && (
          <Cartridge3D
            variant="12ga"
            position={[0.14, 0.22, 0.02]}
            scale={1.15}
          />
        )}
        <mesh position={[-0.44, 0.365, 0]}>
          <boxGeometry args={[0.12, 0.028, 0.065]} />
          <meshStandardMaterial {...accentMat} {...receiverEmissive} />
        </mesh>
        <mesh position={[-0.19, -0.01, 0]} rotation={[0, 0, -0.25]}>
          <boxGeometry args={[0.03, 0.1, 0.038]} />
          <meshStandardMaterial {...accentMat} />
        </mesh>
      </InteractivePart>

      {/* HEAVY-WALLED BARREL + HEAT SHIELD */}
      <group ref={barrelGroupRef}>
        <InteractivePart id="barrel" interaction={interaction}>
          <mesh
            position={[1.76, 0.27, 0]}
            rotation={[0, 0, Math.PI / 2]}
            castShadow
          >
            <cylinderGeometry args={[0.068, 0.074, 2.45, 24]} />
            <meshStandardMaterial {...metalMat} {...barrelEmissive} />
          </mesh>
          <mesh
            position={[1.45, 0.29, 0]}
            rotation={[0, 0, Math.PI / 2]}
            castShadow
          >
            <cylinderGeometry
              args={[0.082, 0.082, 1.55, 20, 1, true, -0.8, Math.PI + 1.6]}
            />
            <meshStandardMaterial
              {...accentMat}
              {...barrelEmissive}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh
            position={[2.988, 0.27, 0]}
            rotation={[0, 0, Math.PI / 2]}
          >
            <cylinderGeometry args={[0.048, 0.048, 0.012, 18]} />
            <meshStandardMaterial color="#07080a" roughness={0.9} />
          </mesh>
          <mesh position={[2.68, 0.16, 0]} castShadow>
            <boxGeometry args={[0.1, 0.24, 0.13]} />
            <meshStandardMaterial {...metalMat} {...barrelEmissive} />
          </mesh>
        </InteractivePart>

        {/* GHOST-RING SIGHTS */}
        <InteractivePart id="sights" interaction={interaction}>
          <mesh position={[-0.28, 0.39, 0]} castShadow>
            <boxGeometry args={[0.12, 0.085, 0.12]} />
            <meshStandardMaterial {...accentMat} {...sightsEmissive} />
          </mesh>
          <mesh position={[-0.28, 0.44, 0]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.036, 0.012, 12, 24]} />
            <meshStandardMaterial {...accentMat} {...sightsEmissive} />
          </mesh>
          <mesh position={[2.86, 0.38, 0]} castShadow>
            <boxGeometry args={[0.1, 0.085, 0.085]} />
            <meshStandardMaterial {...accentMat} {...sightsEmissive} />
          </mesh>
          <mesh position={[2.86, 0.41, 0]}>
            <boxGeometry args={[0.04, 0.042, 0.022]} />
            <meshStandardMaterial
              color="#f97316"
              emissive="#f97316"
              emissiveIntensity={0.35}
            />
          </mesh>
        </InteractivePart>
      </group>

      {/* 8-ROUND MAGAZINE TUBE */}
      <InteractivePart id="mag-tube" interaction={interaction}>
        <mesh
          position={[1.7, 0.09, 0]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
        >
          <cylinderGeometry args={[0.056, 0.056, 2.3, 22]} />
          <meshStandardMaterial {...metalMat} {...tubeEmissive} />
        </mesh>
        <mesh
          position={[2.88, 0.09, 0]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
        >
          <cylinderGeometry args={[0.066, 0.066, 0.12, 20]} />
          <meshStandardMaterial {...accentMat} {...tubeEmissive} />
        </mesh>
        {(interaction.exploded ||
          interaction.selectedComponentId === 'mag-tube') &&
          shellSlots.map((_, idx) => (
            <Cartridge3D
              key={`tube-shell-${idx}`}
              variant="12ga"
              position={[0.72 + idx * 0.24, 0.09, 0.075]}
              scale={0.9}
            />
          ))}
      </InteractivePart>

      {/* RIBBED PUMP FORE-END */}
      <group ref={forendGroupRef}>
        <InteractivePart id="forend" interaction={interaction}>
          <mesh
            position={[1.22, 0.08, 0]}
            rotation={[0, 0, Math.PI / 2]}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.102, 0.102, 0.72, 24]} />
            <meshStandardMaterial {...gripMat} {...forendEmissive} />
          </mesh>
          {ribOffsets.map((rx, idx) => (
            <mesh
              key={`rib-${idx}`}
              position={[1.22 + rx, 0.08, 0]}
              rotation={[0, 0, Math.PI / 2]}
            >
              <cylinderGeometry args={[0.112, 0.112, 0.03, 22]} />
              <meshStandardMaterial {...accentMat} {...forendEmissive} />
            </mesh>
          ))}
          <mesh position={[0.65, 0.11, 0.095]}>
            <boxGeometry args={[0.85, 0.022, 0.015]} />
            <meshStandardMaterial
              color="#7a828c"
              metalness={0.9}
              roughness={0.28}
            />
          </mesh>
          <mesh position={[0.65, 0.11, -0.095]}>
            <boxGeometry args={[0.85, 0.022, 0.015]} />
            <meshStandardMaterial
              color="#7a828c"
              metalness={0.9}
              roughness={0.28}
            />
          </mesh>
        </InteractivePart>
      </group>

      {/* TACTICAL BUTTSTOCK */}
      <group ref={stockGroupRef}>
        <InteractivePart id="stock" interaction={interaction}>
          <mesh geometry={geometries.buttstock} castShadow receiveShadow>
            <meshStandardMaterial {...gripMat} {...stockEmissive} />
          </mesh>
          <mesh geometry={geometries.recoilPad} castShadow>
            <meshStandardMaterial color="#141619" roughness={0.92} />
          </mesh>
        </InteractivePart>
      </group>
    </group>
  );
}
