'use client';

import React, { Suspense, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  ContactShadows,
  Environment,
  Html,
  Lightformer,
  OrbitControls,
} from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  CustomizationState,
  FirearmSpec,
  MechanicalState,
  QualityPreset,
} from '@/types/firearm';
import { ModelInteractionProps } from './InteractivePart';

const Glock17Model = React.lazy(() =>
  import('./models/Glock17Model').then((m) => ({ default: m.Glock17Model }))
);
const Glock19Model = React.lazy(() =>
  import('./models/Glock19Model').then((m) => ({ default: m.Glock19Model }))
);
const ColtPythonModel = React.lazy(() =>
  import('./models/ColtPythonModel').then((m) => ({
    default: m.ColtPythonModel,
  }))
);
const Mossberg590Model = React.lazy(() =>
  import('./models/Mossberg590Model').then((m) => ({
    default: m.Mossberg590Model,
  }))
);
const Beretta92FSModel = React.lazy(() =>
  import('./models/Beretta92FSModel').then((m) => ({
    default: m.Beretta92FSModel,
  }))
);

interface CameraGoal {
  position: [number, number, number];
  target: [number, number, number];
  id: number;
}

interface CameraRigProps {
  goal: CameraGoal;
  turntable: boolean;
  inHandMode: boolean;
  aimDownSights: boolean;
  isShotgun: boolean;
}

function CameraRig({
  goal,
  turntable,
  inHandMode,
  aimDownSights,
  isShotgun,
}: CameraRigProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const isTransitioning = useRef(false);
  const goalPos = useRef(new THREE.Vector3(...goal.position));
  const goalTarget = useRef(new THREE.Vector3(...goal.target));

  useEffect(() => {
    if (inHandMode) {
      if (aimDownSights) {
        goalPos.current.set(
          isShotgun ? -2.65 : -2.15,
          isShotgun ? 0.56 : 0.78,
          0
        );
        goalTarget.current.set(isShotgun ? 2.2 : 1.3, isShotgun ? 0.42 : 0.7, 0);
      } else {
        goalPos.current.set(
          isShotgun ? -2.85 : -2.25,
          isShotgun ? 0.72 : 0.88,
          isShotgun ? 0.48 : 0.44
        );
        goalTarget.current.set(isShotgun ? 0.8 : 0.35, isShotgun ? 0.18 : 0.35, 0);
      }
    } else {
      goalPos.current.set(...goal.position);
      goalTarget.current.set(...goal.target);
    }
    isTransitioning.current = true;
  }, [goal, inHandMode, aimDownSights, isShotgun]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = 1 - Math.exp(-8 * dt);

    if (inHandMode) {
      if (isTransitioning.current) {
        camera.position.lerp(goalPos.current, t);
        camera.lookAt(goalTarget.current);
        if (camera.position.distanceTo(goalPos.current) < 0.015) {
          isTransitioning.current = false;
        }
      } else {
        camera.lookAt(goalTarget.current);
      }
      return;
    }

    if (!controlsRef.current) return;
    if (isTransitioning.current) {
      camera.position.lerp(goalPos.current, t);
      controlsRef.current.target.lerp(goalTarget.current, t);
      controlsRef.current.update();

      if (
        camera.position.distanceTo(goalPos.current) < 0.02 &&
        controlsRef.current.target.distanceTo(goalTarget.current) < 0.02
      ) {
        isTransitioning.current = false;
      }
    } else if (turntable) {
      controlsRef.current.update();
    }
  });

  if (inHandMode) return null;

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={1.1}
      maxDistance={8.5}
      maxPolarAngle={Math.PI * 0.88}
      autoRotate={turntable}
      autoRotateSpeed={1.2}
      onStart={() => {
        isTransitioning.current = false;
      }}
    />
  );
}

function WireframeGroup({
  wireframe,
  children,
}: {
  wireframe: boolean;
  children: React.ReactNode;
}) {
  const groupRef = useRef<THREE.Group>(null);

  useEffect(() => {
    if (!groupRef.current) return;
    groupRef.current.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => {
            if ('wireframe' in m) {
              (m as THREE.MeshStandardMaterial).wireframe = wireframe;
            }
          });
        } else if (mat && 'wireframe' in mat) {
          (mat as THREE.MeshStandardMaterial).wireframe = wireframe;
        }
      }
    });
  }, [wireframe, children]);

  return <group ref={groupRef}>{children}</group>;
}

interface InHandWristGroupProps {
  inHandMode: boolean;
  aimDownSights: boolean;
  impulseCount: number;
  handRotRef: React.MutableRefObject<{ yaw: number; pitch: number; roll: number }>;
  children: React.ReactNode;
}

function InHandWristGroup({
  inHandMode,
  aimDownSights,
  impulseCount,
  handRotRef,
  children,
}: InHandWristGroupProps) {
  const wristRef = useRef<THREE.Group>(null);
  const recoilVel = useRef(0);
  const recoilPos = useRef(0);
  const lastImpulse = useRef(impulseCount);

  useEffect(() => {
    if (impulseCount !== lastImpulse.current) {
      lastImpulse.current = impulseCount;
      recoilVel.current = 1.65;
    }
  }, [impulseCount]);

  useFrame((state, delta) => {
    if (!wristRef.current) return;
    const dt = Math.min(delta, 0.05);
    const lerpFactor = 1 - Math.exp(-10 * dt);

    // Spring-damper mechanical recoil impulse
    const springK = 140;
    const damping = 18;
    const accel = -springK * recoilPos.current - damping * recoilVel.current;
    recoilVel.current += accel * dt;
    recoilPos.current += recoilVel.current * dt;

    const swayX = inHandMode
      ? Math.sin(state.clock.elapsedTime * 1.4) * (aimDownSights ? 0.004 : 0.012)
      : 0;
    const swayY = inHandMode
      ? Math.cos(state.clock.elapsedTime * 1.1) * (aimDownSights ? 0.004 : 0.01)
      : 0;

    const targetYaw = inHandMode ? (aimDownSights ? 0 : handRotRef.current.yaw) : 0;
    const targetPitch = inHandMode
      ? (aimDownSights ? 0 : handRotRef.current.pitch) + recoilPos.current * 0.065
      : recoilPos.current * 0.025;
    const targetRoll = inHandMode
      ? (aimDownSights ? 0 : handRotRef.current.roll) + swayX
      : 0;

    wristRef.current.rotation.y = THREE.MathUtils.lerp(
      wristRef.current.rotation.y,
      targetYaw,
      lerpFactor
    );
    wristRef.current.rotation.z = THREE.MathUtils.lerp(
      wristRef.current.rotation.z,
      targetPitch,
      lerpFactor
    );
    wristRef.current.rotation.x = THREE.MathUtils.lerp(
      wristRef.current.rotation.x,
      targetRoll,
      lerpFactor
    );
    wristRef.current.position.x = THREE.MathUtils.lerp(
      wristRef.current.position.x,
      -recoilPos.current * 0.035,
      lerpFactor
    );
    wristRef.current.position.y = THREE.MathUtils.lerp(
      wristRef.current.position.y,
      swayY,
      lerpFactor
    );
  });

  return <group ref={wristRef}>{children}</group>;
}

function StageLoadingFallback() {
  return (
    <Html center>
      <div className="flex items-center gap-2.5 rounded-full border border-zinc-700/70 bg-zinc-900/90 px-4 py-2 text-xs font-medium tracking-wide text-zinc-200 shadow-xl backdrop-blur-md">
        <span className="h-2 w-2 animate-ping rounded-full bg-orange-500" />
        <span>Loading 3D Assembly…</span>
      </div>
    </Html>
  );
}

interface FirearmStageProps {
  spec: FirearmSpec;
  customization: CustomizationState;
  mechanical: MechanicalState;
  interaction: ModelInteractionProps;
  quality: QualityPreset;
  showHotspots: boolean;
  wireframe: boolean;
  turntable: boolean;
  inHandMode: boolean;
  aimDownSights: boolean;
  impulseCount: number;
  cameraGoal: CameraGoal;
  onDoubleClickReset: () => void;
}

export function FirearmStage({
  spec,
  customization,
  mechanical,
  interaction,
  quality,
  showHotspots,
  wireframe,
  turntable,
  inHandMode,
  aimDownSights,
  impulseCount,
  cameraGoal,
  onDoubleClickReset,
}: FirearmStageProps) {
  const dpr: [number, number] =
    quality === 'low' ? [1, 1] : quality === 'medium' ? [1, 1.5] : [1, 2];
  const shadowMapSize = quality === 'high' ? 2048 : 1024;

  // Hand rotation state (used in In-Hand mode)
  const handRotRef = useRef({ yaw: 0.22, pitch: 0.04, roll: -0.08 });
  const draggingRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    handRotRef.current = { yaw: 0.22, pitch: 0.04, roll: -0.08 };
  }, [spec.id, inHandMode]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!inHandMode) return;
    draggingRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!inHandMode || !draggingRef.current) return;
    const dx = e.clientX - draggingRef.current.x;
    const dy = e.clientY - draggingRef.current.y;
    draggingRef.current = { x: e.clientX, y: e.clientY };

    handRotRef.current.yaw = THREE.MathUtils.clamp(
      handRotRef.current.yaw + dx * 0.008,
      -1.8,
      1.8
    );
    handRotRef.current.pitch = THREE.MathUtils.clamp(
      handRotRef.current.pitch - dy * 0.006,
      -0.85,
      0.85
    );
    if (e.shiftKey) {
      handRotRef.current.roll = THREE.MathUtils.clamp(
        handRotRef.current.roll + dx * 0.006,
        -0.9,
        0.9
      );
    }
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
  };

  const renderActiveModel = () => {
    switch (spec.id) {
      case 'glock-17':
        return (
          <Glock17Model
            customization={customization}
            mechanical={mechanical}
            interaction={interaction}
          />
        );
      case 'glock-19':
        return (
          <Glock19Model
            customization={customization}
            mechanical={mechanical}
            interaction={interaction}
          />
        );
      case 'colt-python':
        return (
          <ColtPythonModel
            customization={customization}
            mechanical={mechanical}
            interaction={interaction}
          />
        );
      case 'mossberg-590':
        return (
          <Mossberg590Model
            customization={customization}
            mechanical={mechanical}
            interaction={interaction}
          />
        );
      case 'beretta-92fs':
        return (
          <Beretta92FSModel
            customization={customization}
            mechanical={mechanical}
            interaction={interaction}
          />
        );
    }
  };

  return (
    <div
      className={`relative h-full w-full select-none ${
        inHandMode ? 'cursor-grab active:cursor-grabbing' : ''
      }`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onDoubleClick={() => {
        if (inHandMode) {
          handRotRef.current = { yaw: 0.22, pitch: 0.04, roll: -0.08 };
        } else {
          onDoubleClickReset();
        }
      }}
    >
      <Canvas
        shadows={quality !== 'low'}
        dpr={dpr}
        camera={{ position: spec.cameraPresets.default.position, fov: 36 }}
        gl={{
          antialias: quality !== 'low',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.18,
        }}
        onPointerMissed={() => {
          if (interaction.selectedComponentId) {
            interaction.onSelectComponent('');
          }
        }}
      >
        <color attach="background" args={['#141619']} />
        <fog attach="fog" args={['#141619', 10, 22]} />

        {/* Studio Lighting */}
        <ambientLight intensity={quality === 'low' ? 0.65 : 0.38} />
        <directionalLight
          position={[4.5, 6, 4.5]}
          intensity={2.0}
          castShadow={quality !== 'low'}
          shadow-mapSize={[shadowMapSize, shadowMapSize]}
          shadow-bias={-0.0004}
        />
        <directionalLight
          position={[-4, 3, -3.5]}
          intensity={0.95}
          color="#cbd5e1"
        />
        <spotLight
          position={[0.5, 4.5, -4]}
          intensity={1.3}
          angle={0.55}
          penumbra={0.8}
          color="#fff7ed"
        />

        {quality !== 'low' && (
          <Environment resolution={quality === 'high' ? 256 : 128}>
            <group rotation={[-Math.PI / 3, 0, 0]}>
              <Lightformer
                form="rect"
                intensity={2.6}
                color="#ffffff"
                scale={[8, 3, 1]}
                position={[0, 4, -2]}
              />
              <Lightformer
                form="rect"
                intensity={1.4}
                color="#e2e8f0"
                scale={[6, 2, 1]}
                position={[-4, 2, 3]}
                rotation={[0, Math.PI / 3, 0]}
              />
              <Lightformer
                form="rect"
                intensity={1.6}
                color="#ffedd5"
                scale={[5, 1.5, 1]}
                position={[4, 1.5, 2]}
                rotation={[0, -Math.PI / 3, 0]}
              />
            </group>
          </Environment>
        )}

        <CameraRig
          goal={cameraGoal}
          turntable={turntable}
          inHandMode={inHandMode}
          aimDownSights={aimDownSights}
          isShotgun={spec.mechanism === 'shotgun'}
        />

        <Suspense fallback={<StageLoadingFallback />}>
          <InHandWristGroup
            inHandMode={inHandMode}
            aimDownSights={aimDownSights}
            impulseCount={impulseCount}
            handRotRef={handRotRef}
          >
            <WireframeGroup wireframe={wireframe}>
              {renderActiveModel()}
            </WireframeGroup>

            {showHotspots &&
              !inHandMode &&
              !interaction.isolatedComponentId &&
              spec.components.map((comp) => {
                const isSelected = interaction.selectedComponentId === comp.id;
                const isHovered = interaction.hoveredComponentId === comp.id;
                return (
                  <Html
                    key={comp.id}
                    position={comp.hotspotPos}
                    center
                    distanceFactor={6}
                    zIndexRange={[20, 0]}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        interaction.onSelectComponent(comp.id);
                      }}
                      onMouseEnter={() => interaction.onHoverComponent(comp.id)}
                      onMouseLeave={() => interaction.onHoverComponent(null)}
                      className={`group flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium tracking-tight transition-all duration-150 ${
                        isSelected
                          ? 'border-orange-400 bg-orange-500 text-zinc-950 shadow-lg shadow-orange-500/30'
                          : isHovered
                            ? 'border-orange-400/80 bg-zinc-900/95 text-orange-300 shadow-md'
                            : 'border-zinc-600/70 bg-zinc-900/80 text-zinc-200 backdrop-blur-sm hover:border-orange-400/70'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isSelected
                            ? 'bg-zinc-950'
                            : 'bg-orange-400 group-hover:bg-orange-300'
                        }`}
                      />
                      <span className="whitespace-nowrap">{comp.shortLabel}</span>
                    </button>
                  </Html>
                );
              })}
          </InHandWristGroup>
        </Suspense>

        {quality !== 'low' && !inHandMode && (
          <ContactShadows
            position={[0, -1.15, 0]}
            opacity={0.5}
            scale={9}
            blur={2.4}
            far={3.5}
            color="#000000"
          />
        )}

        {!inHandMode && (
          <mesh
            position={[0, -1.16, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            receiveShadow
          >
            <ringGeometry args={[1.65, 1.67, 64]} />
            <meshBasicMaterial color="#2a2e35" transparent opacity={0.45} />
          </mesh>
        )}
      </Canvas>
    </div>
  );
}
