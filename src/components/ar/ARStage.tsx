'use client';

import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { CustomizationState, FirearmId, MechanicalState } from '@/types/firearm';
import { ARCalibration, HandTransform } from '@/types/ar';
import { ModelInteractionProps } from '@/components/three/InteractivePart';
import { AR_CAMERA } from '@/hooks/useMediaPipeHands';

const Glock17Model = React.lazy(() =>
  import('@/components/three/models/Glock17Model').then((m) => ({ default: m.Glock17Model }))
);
const Glock19Model = React.lazy(() =>
  import('@/components/three/models/Glock19Model').then((m) => ({ default: m.Glock19Model }))
);
const ColtPythonModel = React.lazy(() =>
  import('@/components/three/models/ColtPythonModel').then((m) => ({ default: m.ColtPythonModel }))
);
const Mossberg590Model = React.lazy(() =>
  import('@/components/three/models/Mossberg590Model').then((m) => ({ default: m.Mossberg590Model }))
);
const Beretta92FSModel = React.lazy(() =>
  import('@/components/three/models/Beretta92FSModel').then((m) => ({ default: m.Beretta92FSModel }))
);

function Model({
  id,
  ...props
}: {
  id: FirearmId;
  customization: CustomizationState;
  mechanical: MechanicalState;
  interaction: ModelInteractionProps;
}) {
  switch (id) {
    case 'glock-17':
      return <Glock17Model {...props} />;
    case 'glock-19':
      return <Glock19Model {...props} />;
    case 'colt-python':
      return <ColtPythonModel {...props} />;
    case 'mossberg-590':
      return <Mossberg590Model {...props} />;
    case 'beretta-92fs':
      return <Beretta92FSModel {...props} />;
  }
}

/** Pose-follows-hand rig: hand pose → grip-angle rotation → grip-centering offset → model */
function HandAttachedRig({
  handRef,
  visibilityAlphaRef,
  calibration,
  impulseCount,
  inspectionMode,
  children,
}: {
  handRef: React.MutableRefObject<HandTransform>;
  visibilityAlphaRef: React.MutableRefObject<number>;
  calibration: ARCalibration;
  impulseCount: number;
  inspectionMode: boolean;
  children: React.ReactNode;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const rotRef = useRef<THREE.Group>(null);
  const offRef = useRef<THREE.Group>(null);
  const recoil = useRef({ p: 0, v: 0 });
  const lastImpulse = useRef(impulseCount);
  const inspect = useRef(0);

  useEffect(() => {
    if (impulseCount !== lastImpulse.current) {
      lastImpulse.current = impulseCount;
      recoil.current.v = 1.4;
    }
  }, [impulseCount]);

  useFrame((state, delta) => {
    const root = rootRef.current;
    const rot = rotRef.current;
    const off = offRef.current;
    if (!root || !rot || !off) return;
    const dt = Math.min(delta, 0.05);
    const hand = handRef.current;
    const alpha = visibilityAlphaRef.current;

    root.visible = alpha > 0.02 && hand.points.length > 0;
    if (!root.visible) return;

    root.position.copy(hand.position);
    root.quaternion.copy(hand.quaternion);
    root.scale.setScalar(hand.scale * calibration.baseScale * (0.85 + 0.15 * alpha));

    const r = recoil.current;
    r.v += (-160 * r.p - 20 * r.v) * dt;
    r.p += r.v * dt;

    inspect.current = THREE.MathUtils.lerp(inspect.current, inspectionMode ? 1 : 0, 1 - Math.exp(-5 * dt));
    const t = state.clock.elapsedTime;

    rot.rotation.set(
      calibration.rotationOffset[0] + inspect.current * Math.sin(t * 0.9) * 0.5,
      calibration.rotationOffset[1] + inspect.current * Math.sin(t * 0.6) * 0.35,
      calibration.rotationOffset[2] + r.p * 0.12
    );
    off.position.set(
      calibration.offset[0] - r.p * 0.05,
      calibration.offset[1],
      calibration.offset[2]
    );
  });

  return (
    <group ref={rootRef} visible={false}>
      <group ref={rotRef}>
        <group ref={offRef}>
          <group position={[0, 0, 0]}>{children}</group>
        </group>
      </group>
    </group>
  );
}

// Finger bones used as depth-only occluders (fingers wrapping the grip appear in front)
const FINGER_BONES: [number, number][] = [
  [1, 2], [2, 3], [3, 4],
  [5, 6], [6, 7], [7, 8],
  [9, 10], [10, 11], [11, 12],
  [13, 14], [14, 15], [15, 16],
  [17, 18], [18, 19], [19, 20],
  [5, 9], [9, 13], [13, 17],
];

function HandOccluder({
  handRef,
  visibilityAlphaRef,
}: {
  handRef: React.MutableRefObject<HandTransform>;
  visibilityAlphaRef: React.MutableRefObject<number>;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const meshes = useRef<THREE.Mesh[]>([]);
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true }),
    []
  );
  const geometry = useMemo(() => new THREE.CapsuleGeometry(1, 1, 4, 10), []);
  const tmp = useMemo(
    () => ({ dir: new THREE.Vector3(), mid: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) }),
    []
  );

  useFrame(() => {
    const hand = handRef.current;
    const g = groupRef.current;
    if (!g) return;
    g.visible = visibilityAlphaRef.current > 0.02 && hand.points.length === 21;
    if (!g.visible) return;
    const radius = 0.0095 * hand.scale; // ≈ 9.5mm finger radius in scene units
    FINGER_BONES.forEach(([a, b], i) => {
      const m = meshes.current[i];
      if (!m) return;
      const pa = hand.points[a];
      const pb = hand.points[b];
      tmp.dir.subVectors(pb, pa);
      const len = tmp.dir.length();
      tmp.mid.addVectors(pa, pb).multiplyScalar(0.5);
      m.position.copy(tmp.mid);
      m.quaternion.setFromUnitVectors(tmp.up, tmp.dir.normalize());
      m.scale.set(radius, Math.max(len - radius, 0.0001) * 0.5 + 0.0001, radius);
    });
  });

  return (
    <group ref={groupRef}>
      {FINGER_BONES.map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            if (el) meshes.current[i] = el;
          }}
          geometry={geometry}
          material={material}
          renderOrder={-1}
        />
      ))}
    </group>
  );
}

interface ARStageProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  mirror: boolean;
  modelId: FirearmId;
  calibration: ARCalibration;
  customization: CustomizationState;
  mechanical: MechanicalState;
  inspectionMode: boolean;
  occlusion: boolean;
  impulseCount: number;
  primaryHandRef: React.MutableRefObject<HandTransform>;
  visibilityAlphaRef: React.MutableRefObject<number>;
}

export function ARStage({
  videoRef,
  mirror,
  modelId,
  calibration,
  customization,
  mechanical,
  inspectionMode,
  occlusion,
  impulseCount,
  primaryHandRef,
  visibilityAlphaRef,
}: ARStageProps) {
  const interaction: ModelInteractionProps = useMemo(
    () => ({
      selectedComponentId: null,
      hoveredComponentId: null,
      isolatedComponentId: null,
      exploded: false,
      onSelectComponent: () => {},
      onHoverComponent: () => {},
    }),
    []
  );

  return (
    <div className="absolute inset-0 overflow-hidden bg-black">
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className="absolute inset-0 h-full w-full object-cover"
        style={{ transform: mirror ? 'scaleX(-1)' : undefined }}
      />

      <div className="pointer-events-none absolute inset-0">
        <Canvas
          dpr={[1, 2]}
          camera={{ position: [0, 0, AR_CAMERA.z], fov: AR_CAMERA.fov, near: 0.05, far: 50 }}
          gl={{
            alpha: true,
            antialias: true,
            premultipliedAlpha: false,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.0,
          }}
          onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
        >
          {/* Soft, room-like lighting to blend with webcam footage */}
          <hemisphereLight args={['#f2efe9', '#3a3530', 0.55]} />
          <directionalLight position={[2, 4, 5]} intensity={1.6} color="#fff6ec" />
          <directionalLight position={[-3, 1, 2]} intensity={0.5} color="#dbe4ff" />
          <Environment resolution={256}>
            <Lightformer form="rect" intensity={2} scale={[10, 4, 1]} position={[0, 5, -3]} rotation={[Math.PI / 3, 0, 0]} />
            <Lightformer form="rect" intensity={1.2} color="#ffe9d6" scale={[6, 3, 1]} position={[5, 1, 2]} rotation={[0, -Math.PI / 2.5, 0]} />
            <Lightformer form="rect" intensity={0.8} color="#dfe8ff" scale={[6, 3, 1]} position={[-5, 1, 2]} rotation={[0, Math.PI / 2.5, 0]} />
            <Lightformer form="rect" intensity={0.4} color="#555" scale={[10, 10, 1]} position={[0, -5, 0]} rotation={[-Math.PI / 2, 0, 0]} />
          </Environment>

          {occlusion && (
            <HandOccluder handRef={primaryHandRef} visibilityAlphaRef={visibilityAlphaRef} />
          )}

          <Suspense fallback={null}>
            <HandAttachedRig
              handRef={primaryHandRef}
              visibilityAlphaRef={visibilityAlphaRef}
              calibration={calibration}
              impulseCount={impulseCount}
              inspectionMode={inspectionMode}
            >
              <Model
                id={modelId}
                customization={customization}
                mechanical={mechanical}
                interaction={interaction}
              />
            </HandAttachedRig>
          </Suspense>
        </Canvas>
      </div>
    </div>
  );
}
