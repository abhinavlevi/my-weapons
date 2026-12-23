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

export function ColtPythonModel({
  customization,
  mechanical,
  interaction,
}: FirearmModelProps) {
  const cranePivotRef = useRef<THREE.Group>(null);
  const cylinderSpinRef = useRef<THREE.Group>(null);
  const hammerRef = useRef<THREE.Group>(null);
  const triggerRef = useRef<THREE.Group>(null);
  const barrelGroupRef = useRef<THREE.Group>(null);

  const metalMat = useMemo(
    () => computeMaterialProps(customization, 'metal'),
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
    // Classic Colt Python I-frame with sweeping backstrap & cylinder window
    const frameBody = createHollowExtrudedProfile(
      (s) => {
        s.moveTo(-0.56, 0.52);
        s.lineTo(-0.46, 0.62);
        s.lineTo(0.36, 0.62);
        s.lineTo(0.38, 0.04);
        s.lineTo(-0.48, -0.02);
        s.quadraticCurveTo(-0.62, 0.14, -0.64, 0.36);
        s.closePath();
      },
      (h) => {
        h.moveTo(-0.29, 0.54);
        h.lineTo(0.21, 0.54);
        h.lineTo(0.21, 0.1);
        h.lineTo(-0.29, 0.1);
        h.closePath();
      },
      0.16,
      0.015,
      0.015
    );

    // Rounded Revolver Trigger Guard
    const triggerGuard = createHollowExtrudedProfile(
      (s) => {
        s.moveTo(-0.34, 0.04);
        s.lineTo(0.08, 0.04);
        s.quadraticCurveTo(0.12, -0.18, -0.13, -0.2);
        s.quadraticCurveTo(-0.38, -0.18, -0.34, 0.04);
        s.closePath();
      },
      (h) => {
        h.moveTo(-0.28, 0.0);
        h.lineTo(0.03, 0.0);
        h.quadraticCurveTo(0.06, -0.14, -0.13, -0.15);
        h.quadraticCurveTo(-0.32, -0.14, -0.28, 0.0);
        h.closePath();
      },
      0.085,
      0.008,
      0.008
    );

    // Target Walnut Grip with ergonomic palm swell & flared butt
    const targetGrip = createExtrudedProfile(
      (s) => {
        s.moveTo(-0.56, 0.25);
        s.quadraticCurveTo(-0.78, 0.06, -1.04, -0.68);
        s.quadraticCurveTo(-0.84, -0.78, -0.62, -0.68);
        s.quadraticCurveTo(-0.48, -0.25, -0.4, 0.06);
        s.closePath();
      },
      0.22,
      0.028,
      0.028
    );

    // Spurred Target Hammer
    const hammer = createExtrudedProfile(
      (s) => {
        s.moveTo(-0.04, -0.02);
        s.lineTo(0.06, 0.02);
        s.lineTo(0.05, 0.19);
        s.lineTo(-0.14, 0.28);
        s.lineTo(-0.16, 0.24);
        s.lineTo(-0.04, 0.14);
        s.closePath();
      },
      0.055,
      0.006,
      0.006
    );

    // Full-underlug barrel shroud with ventilated rib cutouts
    const underlug = createExtrudedProfile(
      (s) => {
        s.moveTo(0.36, 0.19);
        s.lineTo(1.72, 0.21);
        s.quadraticCurveTo(1.75, 0.34, 1.72, 0.48);
        s.lineTo(0.36, 0.48);
        s.closePath();
      },
      0.12,
      0.014,
      0.014
    );

    return { frameBody, triggerGuard, targetGrip, hammer, underlug };
  }, []);

  const cylinderEmissive = useHighlightEmissive('cylinder', interaction);
  const chambersEmissive = useHighlightEmissive('chambers', interaction);
  const barrelEmissive = useHighlightEmissive('barrel', interaction);
  const frameEmissive = useHighlightEmissive('frame', interaction);
  const hammerEmissive = useHighlightEmissive('hammer', interaction);
  const gripEmissive = useHighlightEmissive('grip', interaction);

  const currentAngle = useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const lerpFactor = 1 - Math.exp(-15 * dt);

    if (cranePivotRef.current) {
      const targetAngle = mechanical.cylinderOpen * -1.08;
      const explodeZ = interaction.exploded ? -0.35 : 0;
      cranePivotRef.current.rotation.x = THREE.MathUtils.lerp(
        cranePivotRef.current.rotation.x,
        targetAngle,
        lerpFactor
      );
      cranePivotRef.current.position.z = THREE.MathUtils.lerp(
        cranePivotRef.current.position.z,
        explodeZ,
        lerpFactor
      );
    }

    if (cylinderSpinRef.current) {
      const targetSpin = -(mechanical.cylinderIndex * (Math.PI / 3));
      currentAngle.current = THREE.MathUtils.lerp(
        currentAngle.current,
        targetSpin,
        lerpFactor
      );
      cylinderSpinRef.current.rotation.x = currentAngle.current;
    }

    if (hammerRef.current) {
      const targetHammer = mechanical.hammerCocked * 0.58;
      hammerRef.current.rotation.z = THREE.MathUtils.lerp(
        hammerRef.current.rotation.z,
        targetHammer,
        lerpFactor
      );
    }

    if (triggerRef.current) {
      const targetTrig = mechanical.triggerPull * 0.25;
      triggerRef.current.rotation.z = THREE.MathUtils.lerp(
        triggerRef.current.rotation.z,
        targetTrig,
        lerpFactor
      );
    }

    if (barrelGroupRef.current) {
      const targetX = interaction.exploded ? 0.35 : 0;
      barrelGroupRef.current.position.x = THREE.MathUtils.lerp(
        barrelGroupRef.current.position.x,
        targetX,
        lerpFactor
      );
    }
  });

  const chamberAngles = [0, 1, 2, 3, 4, 5].map((i) => (i * Math.PI) / 3);
  const chamberRadius = 0.132;

  return (
    <group position={[0, 0.08, 0]}>
      {/* HEAVY I-FRAME */}
      <InteractivePart id="frame" interaction={interaction}>
        <mesh geometry={geometries.frameBody} castShadow receiveShadow>
          <meshStandardMaterial {...metalMat} {...frameEmissive} />
        </mesh>
        <mesh geometry={geometries.triggerGuard} castShadow>
          <meshStandardMaterial {...metalMat} {...frameEmissive} />
        </mesh>
        {/* Trigger */}
        <group ref={triggerRef} position={[-0.12, 0.02, 0]}>
          <mesh position={[0, -0.08, 0]} rotation={[0, 0, -0.22]} castShadow>
            <boxGeometry args={[0.032, 0.14, 0.042]} />
            <meshStandardMaterial {...accentMat} />
          </mesh>
        </group>
        {/* Cylinder release latch */}
        <mesh position={[-0.45, 0.36, -0.105]}>
          <boxGeometry args={[0.12, 0.065, 0.028]} />
          <meshStandardMaterial {...accentMat} {...frameEmissive} />
        </mesh>
        {/* Adjustable target rear sight */}
        <mesh position={[-0.36, 0.65, 0]} castShadow>
          <boxGeometry args={[0.2, 0.05, 0.13]} />
          <meshStandardMaterial {...accentMat} {...frameEmissive} />
        </mesh>
      </InteractivePart>

      {/* SPURRED HAMMER */}
      <InteractivePart id="hammer" interaction={interaction}>
        <group ref={hammerRef} position={[-0.5, 0.38, 0]}>
          <mesh geometry={geometries.hammer} castShadow>
            <meshStandardMaterial {...metalMat} {...hammerEmissive} />
          </mesh>
        </group>
      </InteractivePart>

      {/* SWING-OUT CRANE & 6-SHOT FLUTED CYLINDER */}
      <group ref={cranePivotRef} position={[-0.04, 0.11, -0.11]}>
        <group ref={cylinderSpinRef} position={[0, 0.21, 0.11]}>
          <InteractivePart id="cylinder" interaction={interaction}>
            <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
              <cylinderGeometry args={[0.215, 0.215, 0.45, 32]} />
              <meshStandardMaterial {...metalMat} {...cylinderEmissive} />
            </mesh>
            {chamberAngles.map((ang, idx) => {
              const fluteAng = ang + Math.PI / 6;
              return (
                <mesh
                  key={`flute-${idx}`}
                  position={[
                    0.03,
                    Math.cos(fluteAng) * 0.205,
                    Math.sin(fluteAng) * 0.205,
                  ]}
                  rotation={[fluteAng, 0, Math.PI / 2]}
                >
                  <cylinderGeometry args={[0.04, 0.04, 0.33, 12]} />
                  <meshStandardMaterial
                    color="#17191d"
                    metalness={0.78}
                    roughness={0.4}
                  />
                </mesh>
              );
            })}
            <mesh position={[0.38, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.032, 0.032, 0.46, 14]} />
              <meshStandardMaterial {...accentMat} {...cylinderEmissive} />
            </mesh>
          </InteractivePart>

          <InteractivePart id="chambers" interaction={interaction}>
            {chamberAngles.map((ang, idx) => {
              const cy = Math.cos(ang) * chamberRadius;
              const cz = Math.sin(ang) * chamberRadius;
              const hasRound = mechanical.cylinderChambers[idx] ?? false;
              return (
                <group key={`chamber-${idx}`} position={[0, cy, cz]}>
                  <mesh rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.034, 0.034, 0.458, 14]} />
                    <meshStandardMaterial
                      color="#0b0c0e"
                      roughness={0.85}
                      {...chambersEmissive}
                    />
                  </mesh>
                  {hasRound && (
                    <Cartridge3D
                      variant="357"
                      position={[-0.135, 0, 0]}
                      scale={1.14}
                    />
                  )}
                </group>
              );
            })}
          </InteractivePart>
        </group>
      </group>

      {/* VENTILATED-RIB BARREL */}
      <group ref={barrelGroupRef}>
        <InteractivePart id="barrel" interaction={interaction}>
          <mesh
            position={[1.05, 0.42, 0]}
            rotation={[0, 0, Math.PI / 2]}
            castShadow
          >
            <cylinderGeometry args={[0.086, 0.092, 1.38, 24]} />
            <meshStandardMaterial {...metalMat} {...barrelEmissive} />
          </mesh>
          <mesh geometry={geometries.underlug} castShadow receiveShadow>
            <meshStandardMaterial {...metalMat} {...barrelEmissive} />
          </mesh>
          <mesh position={[1.04, 0.585, 0]} castShadow>
            <boxGeometry args={[1.34, 0.045, 0.12]} />
            <meshStandardMaterial {...metalMat} {...barrelEmissive} />
          </mesh>
          {[0.66, 1.16].map((vx, idx) => (
            <mesh key={`vent-${idx}`} position={[vx, 0.535, 0]}>
              <boxGeometry args={[0.25, 0.055, 0.13]} />
              <meshStandardMaterial color="#0e1013" roughness={0.85} />
            </mesh>
          ))}
          <mesh position={[1.6, 0.64, 0]} castShadow>
            <boxGeometry args={[0.14, 0.075, 0.036]} />
            <meshStandardMaterial {...accentMat} {...barrelEmissive} />
          </mesh>
          <mesh position={[1.56, 0.65, 0]}>
            <boxGeometry args={[0.04, 0.04, 0.04]} />
            <meshStandardMaterial
              color="#f97316"
              emissive="#f97316"
              emissiveIntensity={0.35}
            />
          </mesh>
          <mesh position={[1.742, 0.42, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.045, 0.045, 0.012, 18]} />
            <meshStandardMaterial color="#07080a" roughness={0.9} />
          </mesh>
        </InteractivePart>
      </group>

      {/* TARGET GRIP */}
      <InteractivePart id="grip" interaction={interaction}>
        <mesh geometry={geometries.targetGrip} castShadow receiveShadow>
          <meshStandardMaterial {...gripMat} {...gripEmissive} />
        </mesh>
        <mesh position={[-0.74, -0.15, 0.135]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.052, 0.052, 0.012, 18]} />
          <meshStandardMaterial color="#d4a84f" metalness={0.92} roughness={0.22} />
        </mesh>
        <mesh position={[-0.74, -0.15, -0.135]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.052, 0.052, 0.012, 18]} />
          <meshStandardMaterial color="#d4a84f" metalness={0.92} roughness={0.22} />
        </mesh>
      </InteractivePart>
    </group>
  );
}
