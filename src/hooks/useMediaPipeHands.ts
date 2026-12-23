'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { HandLandmarker } from '@mediapipe/tasks-vision';
import {
  CameraPermissionState,
  HandTransform,
  TrackingDiagnostics,
  TrackingPhase,
} from '@/types/ar';
import { AR_CONFIG } from '@/config/arConfig';
import { HandDetection, HandTracker, videoIntrinsics } from '@/lib/handTracking';
import { assignHands, palmOf, removeDuplicates, SlotMemory } from '@/lib/handSlots';

const MODEL_ASSET_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

/** The camera sits at the origin; its FOV is matched to the webcam by the stage. */
export const AR_CAMERA = { fov: AR_CONFIG.camera.videoFovYDeg, z: 0 };

const EMPTY_HAND = (): HandTransform => ({
  detected: false,
  confidence: 0,
  handedness: 'Right',
  position: new THREE.Vector3(),
  quaternion: new THREE.Quaternion(),
  handednessConfidence: 0,
  scale: 1,
  gesture: 'none',
  points: [],
});

export function useMediaPipeHands(active: boolean) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const startingRef = useRef(false);

  const [permissionState, setPermissionState] = useState<CameraPermissionState>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [mirror, setMirror] = useState(true);
  const [gunHandPref, setGunHandPref] = useState<'Right' | 'Left'>('Right');
  const [handLocked, setHandLocked] = useState(true);
  const [modelReady, setModelReady] = useState(false);

  const gunRef = useRef<HandTransform>(EMPTY_HAND());
  const supportRef = useRef<HandTransform>(EMPTY_HAND());
  const gunAlphaRef = useRef(0);
  const supportAlphaRef = useRef(0);
  const [gunTracker] = useState(() => new HandTracker());
  const [supportTracker] = useState(() => new HandTracker());
  const gunMemory = useRef<SlotMemory | null>(null);
  const supportMemory = useRef<SlotMemory | null>(null);
  const prefRef = useRef(gunHandPref);
  const lockedRef = useRef(handLocked);
  useEffect(() => {
    // Choosing the other hand in settings must release the current one
    if (prefRef.current !== gunHandPref) {
      gunMemory.current = null;
      supportMemory.current = null;
      gunTracker.reset();
      supportTracker.reset();
    }
    prefRef.current = gunHandPref;
    lockedRef.current = handLocked;
  }, [gunHandPref, handLocked, gunTracker, supportTracker]);

  const [diagnostics, setDiagnostics] = useState<TrackingDiagnostics>({
    handDetected: false,
    confidence: 0,
    handsCount: 0,
    resolution: '—',
    cvMs: 0,
    fps: 0,
    cvMaxMs: 0,
    phase: 'searching',
    handedness: 'Right',
    handednessConfidence: 0,
    distanceCm: 0,
  });

  useEffect(() => {
    if (!active || landmarkerRef.current) return;
    let cancelled = false;
    (async () => {
      try {
        const vision = await import('@mediapipe/tasks-vision');
        const fileset = await vision.FilesetResolver.forVisionTasks('/mediapipe/wasm');
        const make = (delegate: 'GPU' | 'CPU') =>
          vision.HandLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: MODEL_ASSET_URL, delegate },
            runningMode: 'VIDEO',
            numHands: 2,
            minHandDetectionConfidence: 0.5,
            minHandPresenceConfidence: 0.5,
            minTrackingConfidence: 0.5,
          });
        let lm: HandLandmarker;
        try {
          lm = await make('GPU');
        } catch {
          lm = await make('CPU');
        }
        if (cancelled) lm.close();
        else {
          landmarkerRef.current = lm;
          setModelReady(true);
        }
      } catch (err) {
        if (!cancelled)
          setErrorMessage(
            `Hand tracking model failed to load${err instanceof Error ? `: ${err.message}` : ''}. It needs an internet connection the first time.`
          );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [active]);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    gunTracker.reset();
    supportTracker.reset();
    gunMemory.current = null;
    supportMemory.current = null;
    gunRef.current = EMPTY_HAND();
    supportRef.current = EMPTY_HAND();
    gunAlphaRef.current = 0;
    supportAlphaRef.current = 0;
  }, [gunTracker, supportTracker]);

  const startCamera = useCallback(
    async (deviceId?: string) => {
      if (startingRef.current) return;
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setPermissionState('unavailable');
        setErrorMessage('Webcam access needs a modern browser on https:// or localhost.');
        return;
      }
      startingRef.current = true;
      setPermissionState('requesting');
      setErrorMessage(null);
      try {
        stopCamera();
        const video: MediaTrackConstraints = {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 60 },
          ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'user' }),
        };
        const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video });
        streamRef.current = stream;
        const v = videoRef.current;
        if (v) {
          v.srcObject = stream;
          v.play().catch(() => {});
        }
        setPermissionState('granted');
        const all = await navigator.mediaDevices.enumerateDevices();
        setDevices(all.filter((d) => d.kind === 'videoinput'));
        const id = stream.getVideoTracks()[0]?.getSettings().deviceId;
        if (id) setSelectedDeviceId(id);
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setPermissionState('denied');
          setErrorMessage(
            'Camera permission was blocked. Click the camera icon in your browser address bar, allow access, then retry.'
          );
        } else if (name === 'NotFoundError') {
          setPermissionState('unavailable');
          setErrorMessage('No webcam was found on this device.');
        } else if (name === 'NotReadableError') {
          setPermissionState('error');
          setErrorMessage('Your webcam is being used by another app. Close it and retry.');
        } else {
          setPermissionState('error');
          setErrorMessage(err instanceof Error ? err.message : 'Unable to access webcam.');
        }
      } finally {
        startingRef.current = false;
      }
    },
    [stopCamera]
  );

  // Bind stream to <video> whenever the element mounts
  useEffect(() => {
    if (permissionState !== 'granted') return;
    const id = requestAnimationFrame(() => {
      const v = videoRef.current;
      const s = streamRef.current;
      if (v && s && v.srcObject !== s) {
        v.srcObject = s;
        v.play().catch(() => {});
      }
    });
    return () => cancelAnimationFrame(id);
  });

  useEffect(() => {
    if (!active || permissionState !== 'granted') return;
    const cfg = AR_CONFIG.tracking;
    let rafId = 0;
    let newFrame = false;
    let watched: HTMLVideoElement | null = null;
    let frameCallback = 0;
    let lastT = performance.now();
    let windowStart = lastT;
    let frames = 0;
    let cvSum = 0;
    let cvMax = 0;

    /** Hold the last pose, then fade. Returns true once fully gone. */
    const updateAlpha = (
      ref: React.MutableRefObject<number>,
      seenAt: number | undefined,
      now: number,
      dtMs: number
    ) => {
      const lost = seenAt === undefined ? Infinity : now - seenAt;
      if (lost > cfg.holdMs) ref.current = Math.max(0, ref.current - dtMs / cfg.fadeOutMs);
      else if (lost < 100) ref.current = Math.min(1, ref.current + dtMs / cfg.fadeInMs);
      return ref.current === 0 && lost > cfg.holdMs;
    };

    // Fires once per real camera frame. (currentTime advances on every screen refresh for a live
    // stream, which made the detector analyse each frame twice.)
    const onVideoFrame = () => {
      newFrame = true;
      if (watched) frameCallback = watched.requestVideoFrameCallback(onVideoFrame);
    };

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      const video = videoRef.current;
      const lm = landmarkerRef.current;
      const dtMs = Math.min(now - lastT, 100);
      lastT = now;

      if (updateAlpha(gunAlphaRef, gunMemory.current?.seenAt, now, dtMs)) {
        gunRef.current.detected = false;
        gunTracker.reset();
      }
      if (updateAlpha(supportAlphaRef, supportMemory.current?.seenAt, now, dtMs)) {
        supportRef.current.detected = false;
        supportTracker.reset();
      }

      if (!video || video.readyState < 2 || !video.videoWidth) return;
      if (watched !== video) {
        watched?.cancelVideoFrameCallback(frameCallback);
        watched = video;
        frameCallback = video.requestVideoFrameCallback(onVideoFrame);
      }
      if (!lm || !newFrame) return;
      newFrame = false;

      const t0 = performance.now();
      const result = lm.detectForVideo(video, now);
      const cvMs = performance.now() - t0;
      frames++;
      cvSum += cvMs;
      cvMax = Math.max(cvMax, cvMs);

      const videoAspect = video.videoWidth / video.videoHeight;
      const intrinsics = videoIntrinsics(videoAspect);
      const all: HandDetection[] = (result.landmarks ?? []).map((landmarks, i) => ({
        landmarks,
        worldLandmarks: result.worldLandmarks?.[i],
        label: result.handednesses?.[i]?.[0]?.categoryName === 'Left' ? 'Left' : 'Right',
        score: result.handednesses?.[i]?.[0]?.score ?? 0,
      }));
      const hands = removeDuplicates(
        all.filter((h) => h.score >= cfg.minConfidence),
        videoAspect
      );
      const { gun, support } = assignHands(
        hands,
        { gun: gunMemory.current, support: supportMemory.current },
        { now, videoAspect, preferred: prefRef.current, locked: lockedRef.current }
      );

      const track = (
        index: number,
        tracker: HandTracker,
        ref: React.MutableRefObject<HandTransform>,
        memory: React.MutableRefObject<SlotMemory | null>
      ) => {
        if (index === -1) return;
        const pose = tracker.update(hands[index], now, intrinsics, hands.length);
        ref.current = pose;
        const palm = palmOf(hands[index], videoAspect);
        memory.current = { x: palm.x, y: palm.y, label: pose.handedness, seenAt: now };
      };
      // A hand that changes role must not inherit the other hand's filter history
      const gunWasGone = gunAlphaRef.current === 0;
      if (gun !== -1 && gunWasGone) gunTracker.reset();
      track(gun, gunTracker, gunRef, gunMemory);
      track(support, supportTracker, supportRef, supportMemory);

      if (gun !== -1 && gunWasGone && gunRef.current.handedness !== prefRef.current) {
        prefRef.current = gunRef.current.handedness;
        setGunHandPref(gunRef.current.handedness);
      }

      if (now - windowStart > 250) {
        const hand = gunRef.current;
        const lost = gunMemory.current ? now - gunMemory.current.seenAt : Infinity;
        const phase: TrackingPhase =
          lost < 60
            ? 'tracked'
            : gunAlphaRef.current === 0
              ? 'searching'
              : lost <= cfg.holdMs
                ? 'holding'
                : 'fading';
        const r2 = (v: number) => Math.round(v * 100) / 100;
        setDiagnostics({
          handDetected: phase === 'tracked',
          confidence: hand.confidence,
          handsCount: hands.length,
          resolution: `${video.videoWidth}×${video.videoHeight}`,
          cvMs: Math.round((cvSum / frames) * 10) / 10,
          cvMaxMs: Math.round(cvMax * 10) / 10,
          fps: Math.round((frames * 1000) / (now - windowStart)),
          phase,
          handedness: hand.handedness,
          handednessConfidence: r2(hand.handednessConfidence),
          distanceCm: hand.points.length ? Math.round(-hand.position.z * 100) : 0,
        });
        frames = 0;
        cvSum = 0;
        cvMax = 0;
        windowStart = now;
      }
    };
    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      watched?.cancelVideoFrameCallback(frameCallback);
    };
  }, [active, permissionState, gunTracker, supportTracker]);

  useEffect(
    () => () => {
      stopCamera();
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
    },
    [stopCamera]
  );

  return {
    videoRef,
    permissionState,
    errorMessage,
    devices,
    selectedDeviceId,
    mirror,
    setMirror,
    gunHandPref,
    setGunHandPref,
    handLocked,
    setHandLocked,
    modelReady,
    gunRef,
    supportRef,
    gunAlphaRef,
    supportAlphaRef,
    diagnostics,
    startCamera,
    stopCamera,
  };
}
