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

export function Beretta92FSModel({
  customization,
  mechanical,
  interaction,
}: FirearmModelProps) {
  const slideGroupRef = useRef<THREE.Group>(null);
  const magGroupRef = useRef<THREE.Group>(null);
  const hammerRef = useRef<THREE.Group>(null);
  const triggerRef = useRef<THREE.Group>(null);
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
    const slideRear = createExtrudedProfile(
      (s) => {
        s.moveTo(-0.92, 0.34);
        s.lineTo(-0.36, 0.34);
        s.lineTo(-0.36, 0.58);
        s.lineTo(-0.84, 0.58);
        s.quadraticCurveTo(-0.92, 0.56, -0.94, 0.44);
        s.closePath();
      },
      0.23,
      0.018,
      0.018
    );

    const slideFront = createExtrudedProfile(
      (s) => {
        s.moveTo(0.8, 0.34);
        s.lineTo(1.04, 0.34);
        s.quadraticCurveTo(1.06, 0.48, 1.0, 0.57);
        s.lineTo(0.8, 0.57);
        s.closePath();
      },
      0.22,
      0.016,
      0.016
    );

    const frameUpper = createExtrudedProfile(
      (s) => {
        s.moveTo(-0.9, 0.27);
        s.quadraticCurveTo(-0.78, 0.2, -0.68, 0.18);
        s.lineTo(0.95, 0.18);
        s.quadraticCurveTo(0.98, 0.24, 0.96, 0.33);
        s.lineTo(-0.84, 0.33);
        s.closePath();
      },
      0.21,
      0.014,
      0.014
    );

    const triggerGuard = createHollowExtrudedProfile(
      (s) => {
        s.moveTo(-0.42, 0.2);
        s.lineTo(0.18, 0.2);
        s.quadraticCurveTo(0.16, -0.12, -0.14, -0.12);
        s.quadraticCurveTo(-0.46, -0.11, -0.42, 0.2);
        s.closePath();
      },
      (h) => {
        h.moveTo(-0.36, 0.17);
        h.lineTo(0.11, 0.17);
        h.quadraticCurveTo(0.09, -0.07, -0.14, -0.075);
        h.quadraticCurveTo(-0.38, -0.07, -0.36, 0.17);
        h.closePath();
      },
      0.1,
      0.008,
      0.008
    );

    const gripBody = createExtrudedProfile(
      (s) => {
        s.moveTo(-0.76, 0.21);
        s.quadraticCurveTo(-0.88, -0.22, -0.96, -0.82);
        s.lineTo(-0.56, -0.85);
        s.quadraticCurveTo(-0.46, -0.35, -0.39, 0.18);
        s.closePath();
      },
      0.21,
      0.02,
      0.02
    );

    const magBody = createExtrudedProfile(
      (s) => {
        s.moveTo(-0.73, 0.16);
        s.lineTo(-0.93, -0.85);
        s.lineTo(-0.62, -0.88);
        s.lineTo(-0.44, 0.14);
        s.closePath();
      },
      0.17,
      0.007,
      0.007
    );

    return {
      slideRear,
      slideFront,
      frameUpper,
      triggerGuard,
      gripBody,
      magBody,
    };
  }, []);

  const slideEmissive = useHighlightEmissive('slide', interaction);
  const frameEmissive = useHighlightEmissive('frame', interaction);
  const portEmissive = useHighlightEmissive('ejection-port', interaction);
  const triggerEmissive = useHighlightEmissive('trigger', interaction);
  const gripEmissive = useHighlightEmissive('grip', interaction);
  const magEmissive = useHighlightEmissive('magazine', interaction);
  const sightsEmissive = useHighlightEmissive('sights', interaction);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const lerpFactor = 1 - Math.exp(-16 * dt);

    if (slideGroupRef.current) {
      const targetX = -mechanical.slideOpen * 0.64;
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
    }

    if (hammerRef.current) {
      const targetHammer = mechanical.hammerCocked * 0.65;
      hammerRef.current.rotation.z = THREE.MathUtils.lerp(
        hammerRef.current.rotation.z,
        targetHammer,
        lerpFactor
      );
    }

    if (magGroupRef.current) {
      const ejectDist =
        mechanical.magEjected * 0.92 + (interaction.exploded ? 0.48 : 0);
      const targetX = -Math.sin(0.28) * ejectDist;
      const targetY = -Math.cos(0.28) * ejectDist;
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

  const rearSerrations = [-0.82, -0.76, -0.7, -0.64, -0.58];

  return (
    <group position={[0, 0.12, 0]}>
      {/* OPEN-TOP SLIDE + SIGHTS */}
      <group ref={slideGroupRef}>
        <InteractivePart id="slide" interaction={interaction}>
          <mesh geometry={geometries.slideRear} castShadow receiveShadow>
            <meshStandardMaterial {...metalMat} {...slideEmissive} />
          </mesh>
          <mesh geometry={geometries.slideFront} castShadow receiveShadow>
            <meshStandardMaterial {...metalMat} {...slideEmissive} />
          </mesh>
          <mesh position={[0.22, 0.39, -0.095]} castShadow>
            <boxGeometry args={[1.22, 0.095, 0.048]} />
            <meshStandardMaterial {...metalMat} {...slideEmissive} />
          </mesh>
          <mesh position={[0.22, 0.39, 0.095]} castShadow>
            <boxGeometry args={[1.22, 0.095, 0.048]} />
            <meshStandardMaterial {...metalMat} {...slideEmissive} />
          </mesh>
          <mesh position={[-0.74, 0.5, 0.142]} castShadow>
            <boxGeometry args={[0.14, 0.068, 0.034]} />
            <meshStandardMaterial {...accentMat} {...slideEmissive} />
          </mesh>
          <mesh position={[-0.74, 0.5, -0.142]} castShadow>
            <boxGeometry args={[0.14, 0.068, 0.034]} />
            <meshStandardMaterial {...accentMat} {...slideEmissive} />
          </mesh>
          <mesh position={[-0.72, 0.5, 0.162]}>
            <sphereGeometry args={[0.013, 10, 10]} />
            <meshStandardMaterial color="#ef4444" roughness={0.3} />
          </mesh>
          {rearSerrations.map((x, idx) => (
            <React.Fragment key={`bs-${idx}`}>
              <mesh position={[x, 0.44, 0.132]}>
                <boxGeometry args={[0.015, 0.14, 0.01]} />
                <meshStandardMaterial color="#0b0c0f" roughness={0.6} />
              </mesh>
              <mesh position={[x, 0.44, -0.132]}>
                <boxGeometry args={[0.015, 0.14, 0.01]} />
                <meshStandardMaterial color="#0b0c0f" roughness={0.6} />
              </mesh>
            </React.Fragment>
          ))}
        </InteractivePart>

        <InteractivePart id="sights" interaction={interaction}>
          <mesh position={[-0.78, 0.61, 0]} castShadow>
            <boxGeometry args={[0.1, 0.065, 0.15]} />
            <meshStandardMaterial {...accentMat} {...sightsEmissive} />
          </mesh>
          <mesh position={[-0.832, 0.62, -0.042]}>
            <sphereGeometry args={[0.012, 8, 8]} />
            <meshStandardMaterial color="#f4f4f5" />
          </mesh>
          <mesh position={[-0.832, 0.62, 0.042]}>
            <sphereGeometry args={[0.012, 8, 8]} />
            <meshStandardMaterial color="#f4f4f5" />
          </mesh>
          <mesh position={[0.93, 0.605, 0]} castShadow>
            <boxGeometry args={[0.08, 0.075, 0.034]} />
            <meshStandardMaterial {...accentMat} {...sightsEmissive} />
          </mesh>
          <mesh position={[0.888, 0.62, 0]}>
            <sphereGeometry args={[0.012, 8, 8]} />
            <meshStandardMaterial
              color="#f97316"
              emissive="#f97316"
              emissiveIntensity={0.35}
            />
          </mesh>
        </InteractivePart>
      </group>

      {/* EXPOSED BARREL */}
      <group ref={barrelGroupRef}>
        <InteractivePart id="ejection-port" interaction={interaction}>
          <mesh
            position={[0.42, 0.48, 0]}
            rotation={[0, 0, Math.PI / 2]}
            castShadow
          >
            <cylinderGeometry args={[0.074, 0.082, 1.54, 24]} />
            <meshStandardMaterial
              color={
                customization.finish === 'stainless' ? '#d4d8df' : '#2c3037'
              }
              metalness={0.94}
              roughness={0.2}
              {...portEmissive}
            />
          </mesh>
          <mesh position={[-0.12, 0.44, 0]} castShadow>
            <boxGeometry args={[0.26, 0.135, 0.17]} />
            <meshStandardMaterial
              color="#3a3f48"
              metalness={0.9}
              roughness={0.26}
              {...portEmissive}
            />
          </mesh>
          <mesh position={[1.192, 0.48, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.042, 0.042, 0.012, 18]} />
            <meshStandardMaterial color="#07080a" roughness={0.9} />
          </mesh>
          <mesh position={[0.48, 0.34, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.028, 0.028, 1.1, 14]} />
            <meshStandardMaterial color="#7d848e" metalness={0.88} roughness={0.26} />
          </mesh>
          {mechanical.chambered && (
            <Cartridge3D
              variant="9mm"
              position={[-0.14, 0.49, 0.01]}
              scale={1.15}
            />
          )}
        </InteractivePart>
      </group>

      {/* ALLOY FRAME */}
      <InteractivePart id="frame" interaction={interaction}>
        <mesh geometry={geometries.frameUpper} castShadow receiveShadow>
          <meshStandardMaterial {...frameMat} {...frameEmissive} />
        </mesh>
        <mesh geometry={geometries.triggerGuard} castShadow>
          <meshStandardMaterial {...frameMat} {...frameEmissive} />
        </mesh>
        <mesh position={[0.25, 0.25, -0.12]}>
          <boxGeometry args={[0.12, 0.045, 0.022]} />
          <meshStandardMaterial {...accentMat} {...frameEmissive} />
        </mesh>
      </InteractivePart>

      {/* DA/SA TRIGGER & SKELETONIZED HAMMER */}
      <InteractivePart id="trigger" interaction={interaction}>
        <group ref={triggerRef} position={[-0.16, 0.16, 0]}>
          <mesh position={[0, -0.09, 0]} rotation={[0, 0, -0.28]} castShadow>
            <boxGeometry args={[0.036, 0.16, 0.046]} />
            <meshStandardMaterial {...accentMat} {...triggerEmissive} />
          </mesh>
        </group>
        <group ref={hammerRef} position={[-0.86, 0.34, 0]}>
          <mesh position={[-0.04, 0.09, 0]} rotation={[0, 0, 0.48]} castShadow>
            <boxGeometry args={[0.085, 0.15, 0.052]} />
            <meshStandardMaterial {...accentMat} {...triggerEmissive} />
          </mesh>
          <mesh position={[-0.09, 0.14, 0]}>
            <torusGeometry args={[0.032, 0.012, 10, 18]} />
            <meshStandardMaterial {...accentMat} {...triggerEmissive} />
          </mesh>
        </group>
      </InteractivePart>

      {/* CONTOURED GRIP & PANELS */}
      <InteractivePart id="grip" interaction={interaction}>
        <mesh geometry={geometries.gripBody} castShadow receiveShadow>
          <meshStandardMaterial {...frameMat} {...gripEmissive} />
        </mesh>
        <group position={[-0.68, -0.34, 0]} rotation={[0, 0, 0.28]}>
          <mesh position={[0, 0, 0.12]} castShadow>
            <boxGeometry args={[0.3, 0.84, 0.032]} />
            <meshStandardMaterial {...gripMat} {...gripEmissive} />
          </mesh>
          <mesh position={[0, 0, -0.12]} castShadow>
            <boxGeometry args={[0.3, 0.84, 0.032]} />
            <meshStandardMaterial {...gripMat} {...gripEmissive} />
          </mesh>
        </group>
      </InteractivePart>

      {/* 15-ROUND STEEL MAGAZINE */}
      <group ref={magGroupRef}>
        <InteractivePart id="magazine" interaction={interaction}>
          <mesh geometry={geometries.magBody} castShadow>
            <meshStandardMaterial
              color="#262930"
              metalness={0.88}
              roughness={0.28}
              {...magEmissive}
            />
          </mesh>
          <mesh
            position={[-0.79, -0.88, 0]}
            rotation={[0, 0, 0.08]}
            castShadow
          >
            <boxGeometry args={[0.35, 0.072, 0.21]} />
            <meshStandardMaterial {...accentMat} {...magEmissive} />
          </mesh>
          {mechanical.magRounds > 0 && (
            <Cartridge3D
              variant="9mm"
              position={[-0.55, 0.19, 0.015]}
              rotation={[0, 0, 0.06]}
              scale={1.08}
            />
          )}
        </InteractivePart>
      </group>
    </group>
  );
}
