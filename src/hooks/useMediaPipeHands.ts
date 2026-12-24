'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  CameraPermissionState,
  HandTransform,
  TrackingDiagnostics,
  TrackingPhase,
} from '@/types/ar';
import { AR_CONFIG } from '@/config/arConfig';
import { BodyDetector } from '@/lib/bodyDetector';
import { BodyTracker } from '@/lib/bodyPose';
import { type DetectionResult, grabFrame, HandDetector } from '@/lib/handDetector';
import { HandPipeline } from '@/lib/handPipeline';
import { videoIntrinsics } from '@/lib/handTracking';
import type { LookAt } from '@/lib/regionDetector';
import { landmarkRecorder } from '@/lib/recorder';

/** The camera sits at the origin; its FOV is matched to the webcam by the stage. */
export const AR_CAMERA = { fov: AR_CONFIG.camera.videoFovYDeg, z: 0 };

export const EMPTY_HAND = (): HandTransform => ({
  detected: false,
  confidence: 0,
  handedness: 'Right',
  position: new THREE.Vector3(),
  quaternion: new THREE.Quaternion(),
  handednessConfidence: 0,
  foreshortened: false,
  capturedAt: 0,
  velocity: new THREE.Vector3(),
  angularVelocity: new THREE.Vector3(),
  scale: 1,
  gesture: 'none',
  index: { knuckle: 0, middle: 0, end: 0, bend: 0, visibility: 0, noise: 0 },
  gripCurl: 0,
  points: [],
});

/** More pixels for far hands, but only if the camera gives them at the same frame rate and shape. */
async function sharpen(track: MediaStreamTrack | undefined) {
  const now = track?.getSettings();
  const most = track?.getCapabilities?.().width?.max ?? 0;
  if (!AR_CONFIG.farHand.fullHd || !track || !now?.width || !now.height || !now.frameRate || most < 1920 || now.width >= 1920) return;
  const height = Math.round((1920 * now.height) / now.width);
  try {
    await track.applyConstraints({
      ...(now.deviceId ? { deviceId: { exact: now.deviceId } } : {}),
      width: { exact: 1920 },
      height: { exact: height },
      frameRate: { min: now.frameRate - 1, ideal: now.frameRate },
    });
  } catch {
    // Not at this frame rate: speed matters more, so the camera stays as it was
  }
}

/** Camera space to a place on the picture, 0..1 */
function onPicture(p: THREE.Vector3 | null, aspect: number): LookAt {
  if (!p || p.z > -0.05) return null;
  const k = videoIntrinsics(aspect);
  return { x: 0.5 + p.x / -p.z / k.tanX / 2, y: 0.5 - p.y / -p.z / k.tanY / 2 };
}

export interface BodyLink {
  tracker: BodyTracker;
  /** Set while the stock is at or near the shoulder: look more often */
  near: boolean;
  /** Where the free hand would take the forend (camera space) */
  forend: THREE.Vector3 | null;
}

/** @param bodyWanted also track the shoulders, for a weapon with a stock */
export function useMediaPipeHands(active: boolean, bodyWanted = false) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  /** Synced mode only: shows each analysed picture together with the pose found in it */
  const pictureRef = useRef<HTMLCanvasElement | null>(null);
  const detectorRef = useRef<HandDetector | null>(null);
  /** Capture time of the picture on screen right now */
  const pictureTimeRef = useRef(0);
  /** Hold the picture back to match the detection, instead of predicting the gun forward */
  const [syncPicture, setSyncPicture] = useState(false);
  const syncRef = useRef(syncPicture);
  useEffect(() => {
    syncRef.current = syncPicture;
  }, [syncPicture]);
  const resultRef = useRef<((r: DetectionResult) => void) | null>(null);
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
  const [pipeline] = useState(() => new HandPipeline());
  const bodyDetectorRef = useRef<BodyDetector | null>(null);
  const [bodyRef] = useState<{ current: BodyLink }>(() => ({ current: { tracker: new BodyTracker(), near: false, forend: null } }));
  const aspectRef = useRef(16 / 9);
  const bodyWantedRef = useRef(bodyWanted);
  useEffect(() => {
    bodyWantedRef.current = bodyWanted;
    if (!bodyWanted) bodyRef.current.tracker.reset();
    if (!bodyWanted || !active || bodyDetectorRef.current) return;
    bodyDetectorRef.current = new BodyDetector(({ body, capturedAt }) => {
      if (!body || !bodyWantedRef.current) return;
      landmarkRecorder.body(capturedAt, body);
      const gun = gunRef.current;
      bodyRef.current.tracker.add(
        body,
        capturedAt,
        videoIntrinsics(aspectRef.current),
        gun.detected && gun.points.length ? { side: gun.handedness, at: gun.points[0] } : null
      );
    });
  }, [bodyWanted, active, bodyRef]);
  useEffect(
    () => () => {
      bodyDetectorRef.current?.close();
      bodyDetectorRef.current = null;
    },
    [active]
  );
  const seenRef = useRef({ gun: -Infinity, support: -Infinity });
  const prefRef = useRef(gunHandPref);
  const lockedRef = useRef(handLocked);
  useEffect(() => {
    // Choosing the other hand in settings must release the current one
    if (prefRef.current !== gunHandPref) pipeline.reset();
    prefRef.current = gunHandPref;
    lockedRef.current = handLocked;
  }, [gunHandPref, handLocked, pipeline]);

  const [diagnostics, setDiagnostics] = useState<TrackingDiagnostics>({
    handDetected: false,
    confidence: 0,
    handsCount: 0,
    resolution: '—',
    cvMs: 0,
    fps: 0,
    cvMaxMs: 0,
    latencyMs: 0,
    deliveryMs: 0,
    captureKnown: false,
    predictedMs: 0,
    detector: 'loading',
    shoulders: 'off',
    cameraFps: 0,
    skippedPerSec: 0,
    foreshortened: false,
    phase: 'searching',
    handedness: 'Right',
    handednessConfidence: 0,
    distanceCm: 0,
  });

  useEffect(() => {
    if (!active) return;
    const detector = new HandDetector((r) => resultRef.current?.(r));
    detectorRef.current = detector;
    let cancelled = false;
    detector.start().then(
      () => !cancelled && setModelReady(true),
      (err) =>
        !cancelled &&
        setErrorMessage(
          `Hand tracking model failed to load${err instanceof Error ? `: ${err.message}` : ''}. It needs an internet connection the first time.`
        )
    );
    return () => {
      cancelled = true;
      detector.close();
      detectorRef.current = null;
    };
  }, [active]);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    pipeline.reset();
    seenRef.current = { gun: -Infinity, support: -Infinity };
    gunRef.current = EMPTY_HAND();
    supportRef.current = EMPTY_HAND();
    gunAlphaRef.current = 0;
    supportAlphaRef.current = 0;
  }, [pipeline]);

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
        await sharpen(stream.getVideoTracks()[0]);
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
    let stopped = false;
    let rafId = 0;
    let watched: HTMLVideoElement | null = null;
    let frameCallback = 0;
    let lastT = performance.now();
    /** Measured time between screen refreshes */
    let refreshMs = 1000 / 60;
    let lastResultAt = -Infinity;
    /** Capture time of the newest picture, and how many screen refreshes it has been through */
    let presenting: { capturedAt: number; refreshes: number } | null = null;

    const fresh = () => ({
      since: performance.now(),
      cameraFrames: 0,
      results: 0,
      cvSum: 0,
      cvMax: 0,
      latencySum: 0,
      latencyCount: 0,
      ageSum: 0,
      ageCount: 0,
      deliverySum: 0,
      skipped: detectorRef.current?.skipped ?? 0,
    });
    let stats = fresh();

    /** Hold the last pose, then fade. Returns true once fully gone. */
    const updateAlpha = (
      ref: React.MutableRefObject<number>,
      seenAt: number,
      holdMs: number,
      now: number,
      dtMs: number
    ) => {
      const lost = now - seenAt;
      if (lost > holdMs) ref.current = Math.max(0, ref.current - dtMs / cfg.fadeOutMs);
      else if (lost < 100) ref.current = Math.min(1, ref.current + dtMs / cfg.fadeInMs);
      return ref.current === 0 && lost > holdMs;
    };

    // Fires once per real camera frame
    const onVideoFrame: VideoFrameRequestCallback = (_, meta) => {
      if (stopped || !watched) return;
      frameCallback = watched.requestVideoFrameCallback(onVideoFrame);
      stats.cameraFrames++;
      if (!syncRef.current) {
        const known = typeof meta.captureTime === 'number' && meta.captureTime > 0;
        const captured = known ? meta.captureTime! : performance.now();
        pictureTimeRef.current = captured;
        // Drawn during this refresh, visible from the next. (expectedDisplayTime is no use here:
        // some browsers report it hundreds of ms off or already in the past.)
        stats.latencySum += performance.now() + refreshMs - captured;
        stats.latencyCount++;
        const age = captured - gunRef.current.capturedAt;
        if (gunRef.current.detected && age < 200) {
          stats.ageSum += age;
          stats.ageCount++;
        }
      }
      const detector = detectorRef.current;
      if (!detector?.ready) return;
      detector.lookAt = bodyWantedRef.current ? onPicture(bodyRef.current.forend, aspectRef.current) : null;
      grabFrame(watched, meta, performance.now()).then(
        (frame) => (stopped ? frame.image.close() : detector.push(frame)),
        () => {} // the video can be torn down mid-grab
      );
    };

    const drawPicture = (image: VideoFrame | ImageBitmap) => {
      const canvas = pictureRef.current;
      if (!canvas) return;
      const w = 'displayWidth' in image ? image.displayWidth : image.width;
      const h = 'displayHeight' in image ? image.displayHeight : image.height;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      canvas.getContext('2d', { alpha: false })?.drawImage(image, 0, 0, w, h);
    };

    resultRef.current = ({ frame, hands, zoomed, detectMs }) => {
      const video = videoRef.current;
      if (stopped || !video?.videoWidth) return;
      const now = performance.now();
      lastResultAt = now;
      landmarkRecorder.frame(frame.capturedAt, detectMs, hands);

      if (syncRef.current) {
        drawPicture(frame.image);
        pictureTimeRef.current = frame.capturedAt;
        presenting = { capturedAt: frame.capturedAt, refreshes: 0 };
      }
      pipeline.preferred = prefRef.current;
      pipeline.locked = lockedRef.current;
      const gunWasGone = gunAlphaRef.current === 0;
      const found = pipeline.process(hands, frame.capturedAt, video.videoWidth / video.videoHeight);
      if (found.gun) {
        gunRef.current = found.gun;
        seenRef.current.gun = now;
        if (gunWasGone && found.gun.handedness !== prefRef.current) {
          prefRef.current = found.gun.handedness;
          setGunHandPref(found.gun.handedness);
        }
      }
      if (found.support) {
        supportRef.current = found.support;
        seenRef.current.support = now;
      }

      aspectRef.current = video.videoWidth / video.videoHeight;
      // Straight after the hands are done, so the two do not compete for the graphics chip
      if (bodyWantedRef.current && gunAlphaRef.current > 0)
        bodyDetectorRef.current?.offer(
          frame,
          bodyRef.current.near ? AR_CONFIG.body.everyNearMs : AR_CONFIG.body.everyMs
        );

      stats.results++;
      stats.cvSum += detectMs;
      stats.cvMax = Math.max(stats.cvMax, detectMs);
      stats.deliverySum += frame.receivedAt - frame.capturedAt;

      if (now - stats.since < 500) return;
      const detector = detectorRef.current;
      const hand = gunRef.current;
      const lost = now - seenRef.current.gun;
      const phase: TrackingPhase =
        lost < 60
          ? 'tracked'
          : gunAlphaRef.current === 0
            ? 'searching'
            : lost <= holdFor(hand)
              ? 'holding'
              : 'fading';
      const seconds = (now - stats.since) / 1000;
      const settings = streamRef.current?.getVideoTracks()[0]?.getSettings();
      setDiagnostics({
        handDetected: phase === 'tracked',
        confidence: hand.confidence,
        handsCount: found.handsCount,
        resolution: `${video.videoWidth}×${video.videoHeight}${settings?.frameRate ? ` @ ${Math.round(settings.frameRate)}` : ''}`,
        cvMs: Math.round((stats.cvSum / stats.results) * 10) / 10,
        cvMaxMs: Math.round(stats.cvMax * 10) / 10,
        latencyMs: stats.latencyCount ? Math.round(stats.latencySum / stats.latencyCount) : 0,
        deliveryMs: Math.round(stats.deliverySum / stats.results),
        captureKnown: frame.captureKnown,
        predictedMs: stats.ageCount ? Math.round(stats.ageSum / stats.ageCount) : 0,
        detector: detector?.info
          ? `${detector.inWorker ? 'worker' : 'main thread'}, ${detector.info.delegate}${
              /swiftshader|llvmpipe|software/i.test(detector.info.renderer) ? ' (software!)' : ''
            }${zoomed ? ', zoomed in' : ''}`
          : 'loading',
        shoulders: !bodyWantedRef.current
          ? 'off'
          : bodyDetectorRef.current?.state === 'ready'
            ? `${bodyDetectorRef.current.rate.toFixed(0)}/s, ${bodyDetectorRef.current.detectMs.toFixed(0)} ms, worker`
            : (bodyDetectorRef.current?.state ?? 'off'),
        cameraFps: Math.round(stats.cameraFrames / seconds),
        skippedPerSec: Math.round(((detector?.skipped ?? 0) - stats.skipped) / seconds),
        fps: Math.round(stats.results / seconds),
        phase,
        foreshortened: hand.foreshortened,
        handedness: hand.handedness,
        handednessConfidence: Math.round(hand.handednessConfidence * 100) / 100,
        distanceCm: hand.points.length ? Math.round(-hand.position.z * 100) : 0,
      });
      stats = fresh();
    };

    const holdFor = (hand: HandTransform) =>
      hand.foreshortened ? cfg.holdForeshortenedMs : cfg.holdMs;

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      const dtMs = Math.min(now - lastT, 100);
      lastT = now;
      if (dtMs > 0) refreshMs += (dtMs - refreshMs) * 0.05;

      // Drawn during one refresh, visible from the next
      if (presenting && ++presenting.refreshes === 2) {
        stats.latencySum += now - presenting.capturedAt;
        stats.latencyCount++;
      }
      if (updateAlpha(gunAlphaRef, seenRef.current.gun, holdFor(gunRef.current), now, dtMs)) {
        gunRef.current.detected = false;
        pipeline.forget('gun');
      }
      if (updateAlpha(supportAlphaRef, seenRef.current.support, cfg.holdMs, now, dtMs)) {
        supportRef.current.detected = false;
        pipeline.forget('support');
      }
      if (pictureRef.current)
        pictureRef.current.style.visibility =
          syncRef.current && now - lastResultAt < 500 ? 'visible' : 'hidden';

      const video = videoRef.current;
      if (video && watched !== video) {
        watched?.cancelVideoFrameCallback(frameCallback);
        watched = video;
        frameCallback = video.requestVideoFrameCallback(onVideoFrame);
      }
    };
    rafId = requestAnimationFrame(loop);
    return () => {
      stopped = true;
      resultRef.current = null;
      cancelAnimationFrame(rafId);
      watched?.cancelVideoFrameCallback(frameCallback);
    };
  }, [active, permissionState, pipeline, bodyRef]);

  useEffect(
    () => () => {
      stopCamera();
    },
    [stopCamera]
  );

  return {
    videoRef,
    pictureRef,
    pictureTimeRef,
    syncPicture,
    setSyncPicture,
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
    bodyRef,
    diagnostics,
    startCamera,
    stopCamera,
  };
}
