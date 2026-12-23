'use client';

import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { CustomizationState, MechanicalState } from '@/types/firearm';
import { computeMaterialProps } from '@/lib/materials';
import {
  createExtrudedProfile,
  createHollowExtrudedProfile,
} from '@/lib/geometry';
import {
  InteractivePart,
  ModelInteractionProps,
  useHighlightEmissive,
} from '../InteractivePart';
import { Cartridge3D } from '../Cartridge3D';

export interface FirearmModelProps {
  customization: CustomizationState;
  mechanical: MechanicalState;
  interaction: ModelInteractionProps;
  compact?: boolean;
}

export function Glock17Model({
  customization,
  mechanical,
  interaction,
  compact = false,
}: FirearmModelProps) {
  const slideGroupRef = useRef<THREE.Group>(null);
  const magGroupRef = useRef<THREE.Group>(null);
  const triggerRef = useRef<THREE.Group>(null);
  const barrelGroupRef = useRef<THREE.Group>(null);

  const lengthScale = compact ? 0.89 : 1.0;
  const gripScale = compact ? 0.88 : 1.0;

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
    const L = lengthScale;
    const G = gripScale;

    // 1. Beveled Gen 5 Slide rear & front sections
    const slideRear = createExtrudedProfile(
      (s) => {
        s.moveTo(-0.9 * L, 0.34);
        s.lineTo(0.02 * L, 0.34);
        s.lineTo(0.02 * L, 0.585);
        s.lineTo(-0.84 * L, 0.585);
        s.quadraticCurveTo(-0.9 * L, 0.585, -0.92 * L, 0.48);
        s.closePath();
      },
      0.24,
      0.018,
      0.018
    );

    const slideFront = createExtrudedProfile(
      (s) => {
        s.moveTo(0.28 * L, 0.34);
        s.lineTo(1.06 * L, 0.34);
        s.lineTo(1.06 * L, 0.54);
        s.quadraticCurveTo(1.05 * L, 0.585, 0.98 * L, 0.585);
        s.lineTo(0.28 * L, 0.585);
        s.closePath();
      },
      0.24,
      0.018,
      0.018
    );

    // 2. Sculpted Polymer Frame + Trigger Guard (hollow)
    const frameUpper = createExtrudedProfile(
      (s) => {
        s.moveTo(-0.92 * L, 0.27);
        s.quadraticCurveTo(-0.78 * L, 0.22, -0.68 * L, 0.19);
        s.lineTo(1.01 * L, 0.17);
        s.quadraticCurveTo(1.05 * L, 0.18, 1.05 * L, 0.24);
        s.lineTo(1.04 * L, 0.33);
        s.lineTo(-0.86 * L, 0.33);
        s.quadraticCurveTo(-0.95 * L, 0.32, -0.92 * L, 0.27);
        s.closePath();
      },
      0.22,
      0.014,
      0.014
    );

    const triggerGuard = createHollowExtrudedProfile(
      (s) => {
        s.moveTo(-0.44 * L, 0.2);
        s.lineTo(0.16 * L, 0.2);
        s.lineTo(0.18 * L, -0.09);
        s.quadraticCurveTo(0.16 * L, -0.13, 0.08 * L, -0.13);
        s.lineTo(-0.42 * L, -0.13);
        s.quadraticCurveTo(-0.48 * L, -0.11, -0.44 * L, 0.2);
        s.closePath();
      },
      (h) => {
        h.moveTo(-0.37 * L, 0.17);
        h.lineTo(0.09 * L, 0.17);
        h.lineTo(0.1 * L, -0.075);
        h.lineTo(-0.38 * L, -0.075);
        h.closePath();
      },
      0.11,
      0.008,
      0.008
    );

    // 3. Ergonomic 18-deg Contoured Grip
    const gripBody = createExtrudedProfile(
      (s) => {
        s.moveTo(-0.76 * L, 0.22);
        s.quadraticCurveTo(-0.88 * L, -0.22 * G, -0.98 * L, -0.82 * G);
        s.lineTo(-0.56 * L, -0.86 * G);
        s.quadraticCurveTo(-0.44 * L, -0.35 * G, -0.38 * L, 0.19);
        s.closePath();
      },
      0.23,
      0.022,
      0.022
    );

    // 4. Curved Safe-Action Trigger
    const triggerShape = createExtrudedProfile(
      (s) => {
        s.moveTo(-0.02, 0.02);
        s.quadraticCurveTo(0.04, -0.08, 0.01, -0.18);
        s.lineTo(-0.03, -0.18);
        s.quadraticCurveTo(-0.01, -0.08, -0.05, 0.02);
        s.closePath();
      },
      0.045,
      0.005,
      0.005
    );

    // 5. Contoured Magazine
    const magBody = createExtrudedProfile(
      (s) => {
        s.moveTo(-0.73 * L, 0.16);
        s.lineTo(-0.95 * L, -0.86 * G);
        s.lineTo(-0.62 * L, -0.89 * G);
        s.lineTo(-0.43 * L, 0.14);
        s.closePath();
      },
      0.18,
      0.008,
      0.008
    );

    return {
      slideRear,
      slideFront,
      frameUpper,
      triggerGuard,
      gripBody,
      triggerShape,
      magBody,
    };
  }, [lengthScale, gripScale]);

  const slideEmissive = useHighlightEmissive('slide', interaction);
  const frameEmissive = useHighlightEmissive('frame', interaction);
  const portEmissive = useHighlightEmissive('ejection-port', interaction);
  const triggerEmissive = useHighlightEmissive('trigger', interaction);
  const gripEmissive = useHighlightEmissive('grip', interaction);
  const magEmissive = useHighlightEmissive('magazine', interaction);
  const sightsEmissive = useHighlightEmissive('sights', interaction);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const lerpFactor = 1 - Math.exp(-18 * dt);

    if (slideGroupRef.current) {
      const targetX = -mechanical.slideOpen * 0.62 * lengthScale;
      const targetY = interaction.exploded ? 0.32 : 0;
      slideGroupRef.current.position.x = THREE.MathUtils.lerp(
        slideGroupRef.current.position.x,
        targetX,
        lerpFactor
      );
      slideGroupRef.current.position.y = THREE.MathUtils.lerp(
        slideGroupRef.current.position.y,
        targetY,
        lerpFactor
      );
    }

    if (barrelGroupRef.current) {
      const targetY = interaction.exploded ? 0.16 : 0;
      const targetX = interaction.exploded ? 0.25 : 0;
      barrelGroupRef.current.position.y = THREE.MathUtils.lerp(
        barrelGroupRef.current.position.y,
        targetY,
        lerpFactor
      );
      barrelGroupRef.current.position.x = THREE.MathUtils.lerp(
        barrelGroupRef.current.position.x,
        targetX,
        lerpFactor
      );
      const tilt = mechanical.slideOpen * 0.048;
      barrelGroupRef.current.rotation.z = THREE.MathUtils.lerp(
        barrelGroupRef.current.rotation.z,
        tilt,
        lerpFactor
      );
    }

    if (magGroupRef.current) {
      const ejectDist =
        mechanical.magEjected * 0.94 + (interaction.exploded ? 0.48 : 0);
      const targetX = -Math.sin(0.31) * ejectDist;
      const targetY = -Math.cos(0.31) * ejectDist;
      magGroupRef.current.position.x = THREE.MathUtils.lerp(
        magGroupRef.current.position.x,
        targetX,
        lerpFactor
      );
      magGroupRef.current.position.y = THREE.MathUtils.lerp(
        magGroupRef.current.position.y,
        targetY,
        lerpFactor
      );
    }

    if (triggerRef.current) {
      const targetRot = mechanical.triggerPull * 0.28;
      triggerRef.current.rotation.z = THREE.MathUtils.lerp(
        triggerRef.current.rotation.z,
        targetRot,
        lerpFactor
      );
    }
  });

  const rearSerrations = [-0.84, -0.78, -0.72, -0.66, -0.6, -0.54];
  const frontSerrations = [0.64, 0.7, 0.76, 0.82];

  return (
    <group position={[0, 0.12, 0]}>
      {/* SLIDE + SIGHTS */}
      <group ref={slideGroupRef}>
        <InteractivePart id="slide" interaction={interaction}>
          <mesh geometry={geometries.slideRear} castShadow receiveShadow>
            <meshStandardMaterial {...metalMat} {...slideEmissive} />
          </mesh>
          <mesh geometry={geometries.slideFront} castShadow receiveShadow>
            <meshStandardMaterial {...metalMat} {...slideEmissive} />
          </mesh>
          {/* Left bridge & lower right rail spanning ejection port */}
          <mesh position={[0.15 * lengthScale, 0.46, -0.1]} castShadow>
            <boxGeometry args={[0.28 * lengthScale, 0.24, 0.055]} />
            <meshStandardMaterial {...metalMat} {...slideEmissive} />
          </mesh>
          <mesh position={[0.15 * lengthScale, 0.365, 0.105]} castShadow>
            <boxGeometry args={[0.28 * lengthScale, 0.055, 0.04]} />
            <meshStandardMaterial {...metalMat} {...slideEmissive} />
          </mesh>
          {/* Extractor */}
          <mesh position={[0.01 * lengthScale, 0.48, 0.132]}>
            <boxGeometry args={[0.15, 0.042, 0.014]} />
            <meshStandardMaterial {...accentMat} {...slideEmissive} />
          </mesh>
          {/* Serration grooves */}
          {rearSerrations.map((x, idx) => (
            <React.Fragment key={`rs-${idx}`}>
              <mesh position={[x * lengthScale, 0.46, 0.134]}>
                <boxGeometry args={[0.016, 0.16, 0.01]} />
                <meshStandardMaterial color="#0b0c0f" roughness={0.6} />
              </mesh>
              <mesh position={[x * lengthScale, 0.46, -0.134]}>
                <boxGeometry args={[0.016, 0.16, 0.01]} />
                <meshStandardMaterial color="#0b0c0f" roughness={0.6} />
              </mesh>
            </React.Fragment>
          ))}
          {frontSerrations.map((x, idx) => (
            <React.Fragment key={`fs-${idx}`}>
              <mesh position={[x * lengthScale, 0.46, 0.134]}>
                <boxGeometry args={[0.016, 0.16, 0.01]} />
                <meshStandardMaterial color="#0b0c0f" roughness={0.6} />
              </mesh>
              <mesh position={[x * lengthScale, 0.46, -0.134]}>
                <boxGeometry args={[0.016, 0.16, 0.01]} />
                <meshStandardMaterial color="#0b0c0f" roughness={0.6} />
              </mesh>
            </React.Fragment>
          ))}
        </InteractivePart>

        {/* SIGHTS */}
        <InteractivePart id="sights" interaction={interaction}>
          <mesh position={[-0.78 * lengthScale, 0.625, 0]} castShadow>
            <boxGeometry args={[0.1, 0.055, 0.17]} />
            <meshStandardMaterial {...accentMat} {...sightsEmissive} />
          </mesh>
          <mesh position={[-0.78 * lengthScale, 0.662, -0.052]} castShadow>
            <boxGeometry args={[0.085, 0.05, 0.05]} />
            <meshStandardMaterial {...accentMat} {...sightsEmissive} />
          </mesh>
          <mesh position={[-0.78 * lengthScale, 0.662, 0.052]} castShadow>
            <boxGeometry args={[0.085, 0.05, 0.05]} />
            <meshStandardMaterial {...accentMat} {...sightsEmissive} />
          </mesh>
          <mesh position={[-0.824 * lengthScale, 0.662, -0.052]}>
            <boxGeometry args={[0.006, 0.026, 0.02]} />
            <meshStandardMaterial color="#f4f4f5" roughness={0.25} />
          </mesh>
          <mesh position={[-0.824 * lengthScale, 0.662, 0.052]}>
            <boxGeometry args={[0.006, 0.026, 0.02]} />
            <meshStandardMaterial color="#f4f4f5" roughness={0.25} />
          </mesh>
          <mesh position={[0.93 * lengthScale, 0.64, 0]} castShadow>
            <boxGeometry args={[0.085, 0.075, 0.038]} />
            <meshStandardMaterial {...accentMat} {...sightsEmissive} />
          </mesh>
          <mesh position={[0.886 * lengthScale, 0.655, 0]}>
            <boxGeometry args={[0.008, 0.024, 0.022]} />
            <meshStandardMaterial
              color="#f97316"
              emissive="#f97316"
              emissiveIntensity={0.35}
            />
          </mesh>
        </InteractivePart>
      </group>

      {/* BARREL & EJECTION PORT */}
      <group ref={barrelGroupRef}>
        <InteractivePart id="ejection-port" interaction={interaction}>
          <mesh position={[0.15 * lengthScale, 0.48, 0]} castShadow>
            <boxGeometry args={[0.29 * lengthScale, 0.15, 0.17]} />
            <meshStandardMaterial
              color="#2c3037"
              metalness={0.92}
              roughness={0.24}
              {...portEmissive}
            />
          </mesh>
          <mesh
            position={[0.6 * lengthScale, 0.47, 0]}
            rotation={[0, 0, Math.PI / 2]}
            castShadow
          >
            <cylinderGeometry args={[0.068, 0.068, 0.98 * lengthScale, 24]} />
            <meshStandardMaterial
              color="#2a2e35"
              metalness={0.94}
              roughness={0.22}
              {...portEmissive}
            />
          </mesh>
          <mesh
            position={[1.092 * lengthScale, 0.47, 0]}
            rotation={[0, 0, Math.PI / 2]}
          >
            <cylinderGeometry args={[0.042, 0.042, 0.012, 18]} />
            <meshStandardMaterial color="#07080a" roughness={0.9} />
          </mesh>
          <mesh
            position={[0.62 * lengthScale, 0.34, 0]}
            rotation={[0, 0, Math.PI / 2]}
          >
            <cylinderGeometry args={[0.032, 0.032, 0.9 * lengthScale, 14]} />
            <meshStandardMaterial color="#7b818b" metalness={0.88} roughness={0.28} />
          </mesh>
          {mechanical.chambered && (
            <Cartridge3D
              variant="9mm"
              position={[0.13 * lengthScale, 0.49, 0.01]}
              scale={1.15}
            />
          )}
        </InteractivePart>
      </group>

      {/* POLYMER FRAME */}
      <InteractivePart id="frame" interaction={interaction}>
        <mesh geometry={geometries.frameUpper} castShadow receiveShadow>
          <meshStandardMaterial {...frameMat} {...frameEmissive} />
        </mesh>
        <mesh geometry={geometries.triggerGuard} castShadow>
          <meshStandardMaterial {...frameMat} {...frameEmissive} />
        </mesh>
        {/* Picatinny rail slot */}
        <mesh position={[0.84 * lengthScale, 0.165, 0]}>
          <boxGeometry args={[0.045, 0.025, 0.23]} />
          <meshStandardMaterial color="#0e1013" roughness={0.75} />
        </mesh>
        {/* Ambi slide stop */}
        <mesh position={[-0.24 * lengthScale, 0.29, -0.125]}>
          <boxGeometry args={[0.2, 0.04, 0.022]} />
          <meshStandardMaterial {...accentMat} {...frameEmissive} />
        </mesh>
        <mesh position={[-0.24 * lengthScale, 0.29, 0.125]}>
          <boxGeometry args={[0.2, 0.04, 0.022]} />
          <meshStandardMaterial {...accentMat} {...frameEmissive} />
        </mesh>
        {/* Takedown lock */}
        <mesh position={[0.22 * lengthScale, 0.25, 0]}>
          <boxGeometry args={[0.07, 0.04, 0.255]} />
          <meshStandardMaterial {...accentMat} {...frameEmissive} />
        </mesh>
      </InteractivePart>

      {/* TRIGGER */}
      <InteractivePart id="trigger" interaction={interaction}>
        <group ref={triggerRef} position={[-0.17 * lengthScale, 0.16, 0]}>
          <mesh geometry={geometries.triggerShape} castShadow>
            <meshStandardMaterial {...accentMat} {...triggerEmissive} />
          </mesh>
          <mesh position={[0.014, -0.1, 0]} rotation={[0, 0, -0.18]}>
            <boxGeometry args={[0.018, 0.1, 0.018]} />
            <meshStandardMaterial color="#f97316" roughness={0.38} />
          </mesh>
        </group>
      </InteractivePart>

      {/* CONTOURED GRIP */}
      <InteractivePart id="grip" interaction={interaction}>
        <mesh geometry={geometries.gripBody} castShadow receiveShadow>
          <meshStandardMaterial {...gripMat} {...gripEmissive} />
        </mesh>
        {/* Flared Gen 5 magwell */}
        <mesh
          position={[-0.77 * lengthScale, -0.84 * gripScale, 0]}
          rotation={[0, 0, 0.08]}
          castShadow
        >
          <boxGeometry args={[0.46, 0.055, 0.29]} />
          <meshStandardMaterial {...frameMat} {...gripEmissive} />
        </mesh>
      </InteractivePart>

      {/* MAGAZINE */}
      <group ref={magGroupRef}>
        <InteractivePart id="magazine" interaction={interaction}>
          <mesh geometry={geometries.magBody} castShadow>
            <meshStandardMaterial {...accentMat} {...magEmissive} />
          </mesh>
          <mesh
            position={[-0.79 * lengthScale, -0.89 * gripScale, 0]}
            rotation={[0, 0, 0.08]}
            castShadow
          >
            <boxGeometry args={[0.38, 0.075, 0.23]} />
            <meshStandardMaterial {...frameMat} {...magEmissive} />
          </mesh>
          <mesh
            position={[-0.56 * lengthScale, 0.16, 0]}
            rotation={[0, 0, 0.31]}
          >
            <boxGeometry args={[0.2, 0.038, 0.14]} />
            <meshStandardMaterial color="#f97316" roughness={0.4} />
          </mesh>
          {mechanical.magRounds > 0 && (
            <Cartridge3D
              variant="9mm"
              position={[-0.55 * lengthScale, 0.19, 0.015]}
              rotation={[0, 0, 0.06]}
              scale={1.1}
            />
          )}
        </InteractivePart>
      </group>
    </group>
  );
}
