import * as THREE from 'three';
import type { NormalizedLandmark, Landmark } from '@mediapipe/tasks-vision';
import type { HandTransform } from '@/types/ar';
import { AR_CONFIG } from '@/config/arConfig';
import { classifyGesture } from './gestures';
import { OneEuroQuaternion, OneEuroVector } from './oneEuro';
import {
  fitPalm,
  type HandSide,
  palmDistance,
  palmTemplate,
  PALM_INDICES,
  translationFor,
} from './palmFit';

export interface HandDetection {
  landmarks: NormalizedLandmark[];
  worldLandmarks?: Landmark[];
  label: 'Left' | 'Right';
  score: number;
}

export interface Intrinsics {
  tanX: number;
  tanY: number;
}

export function videoIntrinsics(videoAspect: number): Intrinsics {
  const tanY = Math.tan(THREE.MathUtils.degToRad(AR_CONFIG.camera.videoFovYDeg / 2));
  return { tanX: tanY * videoAspect, tanY };
}

/** Vertical FOV for a canvas showing the video with `object-fit: cover`. */
export function coverFovYDeg(videoAspect: number, screenAspect: number): number {
  const { tanY } = videoIntrinsics(videoAspect);
  const visible = Math.min(1, videoAspect / screenAspect);
  return THREE.MathUtils.radToDeg(2 * Math.atan(tanY * visible));
}

const FINGER_ROOT = [0, 1, 1, 1, 1, 5, 5, 5, 5, 9, 9, 9, 9, 13, 13, 13, 13, 17, 17, 17, 17];

/** Smoothly tracks one physical hand across video frames. */
export class HandTracker {
  private rayFilters = Array.from({ length: 21 }, () => new OneEuroVector(AR_CONFIG.filter.ray));
  private depthFilters = Array.from(
    { length: 21 },
    () => new OneEuroVector(AR_CONFIG.filter.fingerDepth)
  );
  private distanceFilter = new OneEuroVector(AR_CONFIG.filter.depth);
  private rotationFilter = new OneEuroQuaternion(AR_CONFIG.filter.rotation);
  private lastFit: THREE.Quaternion | null = null;
  private vote = 0;
  private side: HandSide | 0 = 0;
  private lastTime = 0;

  reset() {
    this.rayFilters.forEach((f) => f.reset());
    this.depthFilters.forEach((f) => f.reset());
    this.distanceFilter.reset();
    this.rotationFilter.reset();
    this.lastFit = null;
    this.vote = 0;
    this.side = 0;
    this.lastTime = 0;
  }

  /** @param timeMs time of this detection. Must be detection time, not render time. */
  update(det: HandDetection, timeMs: number, k: Intrinsics, handsCount: number): HandTransform {
    const dt = this.lastTime ? Math.max((timeMs - this.lastTime) / 1000, 1e-3) : 1 / 30;
    this.lastTime = timeMs;
    const side = this.updateSide(det, dt);

    const rays = det.landmarks.map((lm, i) => {
      const [x, y] = this.rayFilters[i].filter(
        [(lm.x - 0.5) * 2 * k.tanX, -(lm.y - 0.5) * 2 * k.tanY],
        dt
      );
      return new THREE.Vector2(x, y);
    });
    const palmRays = PALM_INDICES.map((i) => rays[i]);
    // MediaPipe's z is scaled like x, and negative means closer
    const palmDepths = PALM_INDICES.map((i) => -(det.landmarks[i].z ?? 0) * 2 * k.tanX);

    const fit = fitPalm(palmRays, palmDepths, side, this.lastFit);
    this.lastFit = fit.quaternion;
    const palmQuat = this.rotationFilter.filter(fit.quaternion, dt);
    const [logD] = this.distanceFilter.filter([Math.log(palmDistance(fit, side))], dt);
    const wrist = translationFor(palmQuat, palmRays, Math.exp(logD), side);

    // Palm joints take their depth from the rigid fit; fingers add MediaPipe's relative depth
    const z = new Array<number>(21).fill(wrist.z);
    palmTemplate(side).forEach((v, i) => {
      z[PALM_INDICES[i]] = v.applyQuaternion(palmQuat).add(wrist).z;
    });
    const world = det.worldLandmarks;
    const points = rays.map((r, i) => {
      if (!PALM_INDICES.includes(i)) {
        const root = FINGER_ROOT[i];
        const rel = world
          ? -(world[i].z - world[root].z)
          : -(det.landmarks[i].z - det.landmarks[root].z) * 2 * k.tanX * Math.exp(logD);
        z[i] = z[root] + this.depthFilters[i].filter([rel], dt)[0];
      }
      const d = Math.max(-z[i], 0.03);
      return new THREE.Vector3(r.x * d, r.y * d, -d);
    });

    const g = AR_CONFIG.grip;
    const position = new THREE.Vector3(g.origin[0], g.origin[1], -side * g.origin[2])
      .applyQuaternion(palmQuat)
      .add(wrist);
    const quaternion = palmQuat
      .clone()
      .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, side * g.yaw, g.pitch, 'YZX')));

    return {
      detected: true,
      confidence: det.score,
      handedness: side === 1 ? 'Right' : 'Left',
      handednessConfidence: Math.abs(this.vote),
      position,
      quaternion,
      scale: 1,
      gesture: classifyGesture(det.landmarks, handsCount),
      points,
    };
  }

  /** A single mislabelled frame must not flip the gun to the other side of the hand. */
  private updateSide(det: HandDetection, dt: number): HandSide {
    const cfg = AR_CONFIG.tracking;
    // Verified against known photos: for unmirrored frames the label is the person's real hand.
    const seen: HandSide = det.label === 'Right' ? 1 : -1;
    if (this.side === 0) {
      this.side = seen;
      this.vote = seen * det.score;
    } else {
      this.vote += (seen * det.score - this.vote) * (1 - Math.exp(-dt / cfg.handednessTau));
      if (this.vote * this.side < -cfg.handednessFlipAt) {
        this.side = seen;
        this.lastFit = null;
        this.rotationFilter.reset();
      }
    }
    return this.side;
  }
}

/** Joints pushed onto the surface of the prop, in pistol axes. z is + on the knuckle side. */
const WRAP: Record<number, { x: number; z: number; part: 'grip' | 'guard' }> = {
  3: { x: 0, z: -1, part: 'grip' },
  4: { x: 0, z: -1, part: 'grip' },
  5: { x: 0, z: 1, part: 'grip' },
  6: { x: 0, z: 1, part: 'grip' },
  7: { x: 0, z: 1, part: 'guard' },
  8: { x: 0, z: 1, part: 'guard' },
  9: { x: 0, z: 1, part: 'grip' },
  10: { x: 0.6, z: 0.8, part: 'grip' },
  11: { x: 0.6, z: -0.8, part: 'grip' },
  12: { x: 0, z: -1, part: 'grip' },
  13: { x: 0, z: 1, part: 'grip' },
  14: { x: 0.6, z: 0.8, part: 'grip' },
  15: { x: 0.6, z: -0.8, part: 'grip' },
  16: { x: 0, z: -1, part: 'grip' },
  17: { x: 0, z: 1, part: 'grip' },
  18: { x: 0.6, z: 0.8, part: 'grip' },
  19: { x: 0.6, z: -0.8, part: 'grip' },
  20: { x: 0, z: -1, part: 'grip' },
};

/**
 * The real hand is empty, so its fingers close through where the grip is drawn.
 * Slide each joint along its own line of sight (its pixel never moves) until it sits outside
 * the prop on the side that finger would really be on.
 */
export function wrapPointsAroundGrip(hand: HandTransform, radii: number[]): THREE.Vector3[] {
  const c = AR_CONFIG.occluder;
  const side = hand.handedness === 'Right' ? 1 : -1;
  return hand.points.map((p, i) => {
    const w = WRAP[i];
    if (!w) return p.clone();
    const out = new THREE.Vector3(w.x, 0, w.z * side).applyQuaternion(hand.quaternion);
    const half = w.part === 'grip' ? c.gripHalfWidth : c.guardHalfWidth;
    const need = w.x * c.frontstrapX + Math.abs(w.z) * half + radii[i];
    const missing = need - p.clone().sub(hand.position).dot(out);
    if (missing <= 0) return p.clone();
    const ray = p.clone().normalize();
    const along = ray.dot(out);
    // Damped so a side seen edge-on is not pushed to infinity
    const t = THREE.MathUtils.clamp((missing * along) / (along * along + 0.03), -c.maxPush, c.maxPush);
    return p.clone().addScaledVector(ray, t);
  });
}
