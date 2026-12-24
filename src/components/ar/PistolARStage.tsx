'use client';

import React, { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import type { HandTransform } from '@/types/ar';
import type { WeaponCalibrations, WeaponCommand, WeaponHud, WeaponId, WeaponReadouts } from '@/weapons';
import { PistolRig } from '@/weapons/pistol/PistolRig';
import { SHOTGUN_CONFIG } from '@/weapons/shotgun/config';
import { SHOTGUN_POINTS } from '@/weapons/shotgun/gestures';
import { ShotgunRig } from '@/weapons/shotgun/ShotgunRig';
import { ShotImpact } from '@/weapons/shotgun/impact';
import { ShotgunLoop } from '@/weapons/shotgun/loop';
import { wrapPumpHand, wrapTriggerHand } from '@/weapons/shotgun/wrap';
import { AR_CAMERA, type BodyLink, EMPTY_HAND } from '@/hooks/useMediaPipeHands';
import { AR_CONFIG } from '@/config/arConfig';
import type { Body } from '@/lib/bodyPose';
import { coverFovYDeg, predictHand, wrapPointsAroundGrip } from '@/lib/handTracking';
import { ShotgunDebug } from '@/weapons/shotgun/ShotgunDebug';
import { BodyMask } from './BodyMask';
import { DebugOverlay3D } from './DebugOverlay3D';
import { HandOccluder } from './HandOccluder';
import { ScreenImpact } from './ScreenImpact';

/** Match the 3D camera to the webcam's lens and to the `object-cover` crop. */
function WebcamCamera({ videoRef }: { videoRef: React.RefObject<HTMLVideoElement | null> }) {
  const applied = useRef(0);
  useFrame(({ camera, size }) => {
    const video = videoRef.current;
    if (!video?.videoWidth || !(camera instanceof THREE.PerspectiveCamera)) return;
    const fov = coverFovYDeg(video.videoWidth / video.videoHeight, size.width / size.height);
    if (Math.abs(fov - applied.current) < 1e-3) return;
    applied.current = fov;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  });
  return null;
}

/** Runs before everything else each frame: moves both hands to where the picture shows them. */
function PredictHands({
  sources,
  views,
  pictureTimeRef,
}: {
  sources: React.MutableRefObject<HandTransform>[];
  views: React.MutableRefObject<HandTransform>[];
  pictureTimeRef: React.MutableRefObject<number>;
}) {
  const last = useRef<{ hand: HandTransform | null; time: number }[]>([]);
  useFrame(() => {
    sources.forEach((source, i) => {
      const hand = source.current;
      const time = pictureTimeRef.current;
      if (last.current[i]?.hand === hand && last.current[i].time === time) return;
      last.current[i] = { hand, time };
      views[i].current = predictHand(hand, time - hand.capturedAt);
    });
  }, -1);
  return null;
}

/** Where the body is in the picture on screen, once per frame, before the gun is placed. */
function FollowBody({
  linkRef,
  viewRef,
  loopRef,
  pictureTimeRef,
}: {
  linkRef: React.RefObject<BodyLink>;
  viewRef: React.MutableRefObject<Body | null>;
  loopRef: React.RefObject<ShotgunLoop>;
  pictureTimeRef: React.MutableRefObject<number>;
}) {
  useFrame((_, delta) => {
    const { aim, state } = loopRef.current;
    const rest = aim.shoulder;
    linkRef.current.forend =
      state.mode === 'holstered'
        ? null
        : SHOTGUN_POINTS.forend.clone().applyQuaternion(aim.quaternion).add(aim.position);
    viewRef.current = linkRef.current.tracker.at(pictureTimeRef.current, Math.min(delta, 0.05));
    linkRef.current.near = rest.seated || rest.distance < SHOTGUN_CONFIG.shoulder.away * 1.5;
  }, -1);
  return null;
}

/** Fades the whole canvas (so the prop never turns see-through inside) and counts real FPS. */
function CanvasFade({
  layerRef,
  gunAlphaRef,
  renderFpsRef,
}: {
  layerRef: React.RefObject<HTMLDivElement | null>;
  gunAlphaRef: React.MutableRefObject<number>;
  renderFpsRef: React.MutableRefObject<number>;
}) {
  const count = useRef({ frames: 0, since: 0 });
  useFrame(({ clock }) => {
    if (layerRef.current) layerRef.current.style.opacity = gunAlphaRef.current.toFixed(3);
    const c = count.current;
    c.frames++;
    const t = clock.elapsedTime;
    if (t - c.since >= 0.5) {
      renderFpsRef.current = Math.round(c.frames / (t - c.since));
      c.frames = 0;
      c.since = t;
    }
  });
  return null;
}

interface PistolARStageProps {
  weapon: WeaponId;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  pictureRef: React.RefObject<HTMLCanvasElement | null>;
  pictureTimeRef: React.MutableRefObject<number>;
  mirror: boolean;
  calibrations: WeaponCalibrations;
  occlusion: boolean;
  debug: boolean;
  renderFpsRef: React.MutableRefObject<number>;
  safetyOn: boolean;
  commandsRef: React.MutableRefObject<WeaponCommand[]>;
  readoutRefs: WeaponReadouts;
  gunRef: React.MutableRefObject<HandTransform>;
  supportRef: React.MutableRefObject<HandTransform>;
  gunAlphaRef: React.MutableRefObject<number>;
  supportAlphaRef: React.MutableRefObject<number>;
  bodyLinkRef: React.RefObject<BodyLink>;
  onHudChange: (hud: WeaponHud) => void;
}

/** Camera picture, lights and hands, shared by every weapon. Only `weapon` is drawn. */
export function PistolARStage({
  weapon,
  videoRef,
  pictureRef,
  pictureTimeRef,
  mirror,
  calibrations,
  occlusion,
  debug,
  renderFpsRef,
  safetyOn,
  commandsRef,
  readoutRefs,
  gunRef: gunSourceRef,
  supportRef: supportSourceRef,
  gunAlphaRef,
  supportAlphaRef,
  bodyLinkRef,
  onHudChange,
}: PistolARStageProps) {
  const gunRef = useRef<HandTransform>(EMPTY_HAND());
  const supportRef = useRef<HandTransform>(EMPTY_HAND());
  const sources = useMemo(() => [gunSourceRef, supportSourceRef], [gunSourceRef, supportSourceRef]);
  const views = useMemo(() => [gunRef, supportRef], []);
  const layerRef = useRef<HTMLDivElement>(null);
  const [shotgunRef] = useState(() => ({ current: new ShotgunLoop() }));
  const [impactRef] = useState(() => ({ current: new ShotImpact() }));
  const bodyViewRef = useRef<Body | null>(null);
  // A hand holding the forend keeps its fingers in front while tracking misses it for a moment
  const [pumpAlphaRef] = useState(() => ({
    get current() {
      return shotgunRef.current.gestures.pumpHeld ? 1 : supportAlphaRef.current;
    },
  }));
  const shakeRef = useRef<HTMLDivElement>(null);
  const flashLightRef = useRef<HTMLDivElement>(null);
  // One mirror for video and 3D together, so left/right can never disagree between them
  const mirrorStyle = { transform: mirror ? 'scaleX(-1)' : undefined };
  return (
    <div className="absolute inset-0 overflow-hidden bg-black">
     <div ref={shakeRef} className="absolute inset-0 will-change-transform">
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className="absolute inset-0 h-full w-full object-cover"
        style={mirrorStyle}
      />

      {/* The analysed camera picture, drawn in step with the gun; the video above is the fallback */}
      <canvas
        ref={pictureRef}
        data-camera
        className="absolute inset-0 h-full w-full object-cover"
        style={mirrorStyle}
      />

      {/* Muzzle light on the real hands and face: brightens the picture itself, most near the muzzle */}
      <div
        ref={flashLightRef}
        className="pointer-events-none absolute inset-0 opacity-0"
        style={{
          ...mirrorStyle,
          mixBlendMode: 'color-dodge',
          willChange: 'opacity',
          background:
            'radial-gradient(circle at var(--x, 50%) var(--y, 50%), rgb(205 165 105) 0, rgb(150 104 56) 18vmax, rgb(84 54 28) 42vmax, rgb(34 20 10) 75vmax, rgb(14 8 4) 110vmax)',
        }}
      />

      <div ref={layerRef} className="pointer-events-none absolute inset-0" style={mirrorStyle}>
        <Canvas
          dpr={[1, 1.5]}
          camera={{
            position: [0, 0, AR_CAMERA.z],
            fov: AR_CAMERA.fov,
            near: AR_CONFIG.camera.near,
            far: AR_CONFIG.camera.far,
          }}
          gl={{
            alpha: true,
            antialias: true,
            powerPreference: 'high-performance',
            // Matches what the blending writes; otherwise soft edges get a dark rim
            premultipliedAlpha: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.08,
          }}
          onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
        >
          <WebcamCamera videoRef={videoRef} />
          <PredictHands sources={sources} views={views} pictureTimeRef={pictureTimeRef} />
          <FollowBody linkRef={bodyLinkRef} viewRef={bodyViewRef} loopRef={shotgunRef} pictureTimeRef={pictureTimeRef} />
          <CanvasFade layerRef={layerRef} gunAlphaRef={gunAlphaRef} renderFpsRef={renderFpsRef} />
          <ambientLight intensity={0.7} color="#f5f7fa" />
          <hemisphereLight args={['#ffffff', '#6b7280', 1.0]} />
          <directionalLight position={[2.5, 4, 6]} intensity={2.2} color="#fffaf2" />
          <directionalLight position={[-3.5, 2, 4]} intensity={1.4} color="#e2ecff" />
          <Environment resolution={64}>
            {/* Full bright softbox surround so dark gunmetal bevels catch crisp reflections */}
            <Lightformer
              form="ring"
              intensity={1.6}
              color="#f8fafc"
              scale={[14, 14, 1]}
              position={[0, 0, 6]}
            />
            <Lightformer
              form="rect"
              intensity={3.0}
              color="#ffffff"
              scale={[12, 5, 1]}
              position={[0, 6, 1]}
              rotation={[Math.PI / 2.4, 0, 0]}
            />
            <Lightformer
              form="rect"
              intensity={2.0}
              color="#fff1e0"
              scale={[8, 4, 1]}
              position={[6, 2, 3]}
              rotation={[0, -Math.PI / 2.8, 0]}
            />
            <Lightformer
              form="rect"
              intensity={1.8}
              color="#e0ecff"
              scale={[8, 4, 1]}
              position={[-6, 2, 3]}
              rotation={[0, Math.PI / 2.8, 0]}
            />
            <Lightformer
              form="rect"
              intensity={1.1}
              color="#9ca3af"
              scale={[12, 12, 1]}
              position={[0, -6, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
            />
          </Environment>

          {/* Both stay mounted so each keeps its ammunition and switching never stutters */}
          <PistolRig
            active={weapon === 'pistol'}
            gunRef={gunRef}
            supportRef={supportRef}
            gunAlphaRef={gunAlphaRef}
            supportAlphaRef={supportAlphaRef}
            calibration={calibrations.pistol}
            safetyOn={safetyOn}
            commandsRef={commandsRef}
            readoutRef={readoutRefs.pistol}
            onHudChange={onHudChange}
          />
          <ShotgunRig
            active={weapon === 'shotgun'}
            loopRef={shotgunRef}
            impactRef={impactRef}
            bodyRef={bodyViewRef}
            gunRef={gunRef}
            supportRef={supportRef}
            gunAlphaRef={gunAlphaRef}
            supportAlphaRef={supportAlphaRef}
            calibration={calibrations.shotgun}
            safetyOn={safetyOn}
            commandsRef={commandsRef}
            readoutRef={readoutRefs.shotgun}
            onHudChange={onHudChange}
          />

          <ScreenImpact impactRef={impactRef} shakeRef={shakeRef} lightRef={flashLightRef} />

          {/* After the rigs, so fingers wrap the gun where it is drawn this frame */}
          {occlusion && (
            <>
              <HandOccluder
                handRef={gunRef}
                alphaRef={gunAlphaRef}
                wrap={weapon === 'pistol' ? wrapPointsAroundGrip : wrapTriggerHand}
              />
              <HandOccluder
                handRef={supportRef}
                alphaRef={pumpAlphaRef}
                wrap={
                  weapon === 'shotgun' ? (hand, radii) => wrapPumpHand(hand, radii, shotgunRef.current) : null
                }
              />
            </>
          )}
          {occlusion && weapon === 'shotgun' && <BodyMask bodyRef={bodyViewRef} loopRef={shotgunRef} gunRef={gunRef} />}
          {debug && (
            <>
              {weapon === 'shotgun' && <ShotgunDebug loopRef={shotgunRef} bodyRef={bodyViewRef} />}
              <DebugOverlay3D
                handRef={gunRef}
                alphaRef={gunAlphaRef}
                color="#22d3ee"
                showAxes
                axesAt={weapon === 'shotgun' ? shotgunRef : undefined}
              />
              <DebugOverlay3D
                handRef={supportRef}
                alphaRef={supportAlphaRef}
                color="#e879f9"
                showAxes={false}
              />
            </>
          )}
        </Canvas>
      </div>
     </div>
    </div>
  );
}
