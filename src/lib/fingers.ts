import * as THREE from 'three';
import { AR_CONFIG } from '@/config/arConfig';
import { fingerCurl } from './gestures';
import type { IndexFinger } from '@/types/ar';

const DEG = 180 / Math.PI;

/** Bone lengths as a share of palm length (wrist to middle knuckle), from real photos. */
const INDEX_BONES: [from: number, to: number, share: number][] = [
  [5, 6, 0.36],
  [6, 7, 0.25],
  [7, 8, 0.24],
];
/** Joints that can cover the index finger */
const COVERING = [3, 4, 10, 11, 12, 14, 15, 16];

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

/** Middle, ring and pinky. */
export const gripCurlOf = (joints: THREE.Vector3[]) =>
  mean(([9, 13, 17] as const).map((k) => fingerCurl(joints, k)));

/**
 * Index joint angles. `joints` only needs the right shape (any position or rotation), so this uses
 * MediaPipe's own 3D hand rather than anything measured on screen.
 */
export function indexAngles(joints: THREE.Vector3[], side: 1 | -1) {
  const bone = (a: number, b: number) => joints[b].clone().sub(joints[a]);
  const forward = bone(0, 9).normalize();
  const up = bone(17, 5);
  up.addScaledVector(forward, -up.dot(forward)).normalize();
  const palmward = new THREE.Vector3().crossVectors(forward, up).multiplyScalar(-side);
  const first = bone(5, 6);
  const knuckle = Math.atan2(first.dot(palmward), first.dot(forward)) * DEG;
  const middle = first.angleTo(bone(6, 7)) * DEG;
  const end = bone(6, 7).angleTo(bone(7, 8)) * DEG;
  const t = AR_CONFIG.gestures.trigger;
  return {
    knuckle,
    middle,
    end,
    bend: middle + t.knuckleShare * THREE.MathUtils.clamp(knuckle, -10, 90) + t.endJointShare * end,
  };
}

/**
 * MediaPipe reports no per-joint confidence, so judge it from what must be true of a clearly seen
 * finger: it is not pointing down the lens, its bones have sane lengths, nothing is in front of it.
 */
export function indexVisibility(
  /** MediaPipe's 3D hand */
  joints: THREE.Vector3[],
  /** Joints placed in camera space */
  points: THREE.Vector3[],
  score: number
): number {
  const c = AR_CONFIG.gestures.indexVisible;
  if (score < c.minScore) return 0;

  const palm = joints[0].distanceTo(joints[9]);
  const boneError = mean(
    INDEX_BONES.map(([a, b, share]) => Math.abs(joints[a].distanceTo(joints[b]) / palm / share - 1))
  );
  const plausible = THREE.MathUtils.clamp(2 * (1 - boneError / c.maxBoneError), 0, 1);

  const seenShare = (a: number, b: number) => {
    const bone = joints[b].clone().sub(joints[a]);
    const ray = points[a].clone().normalize();
    return Math.sqrt(Math.max(0, 1 - (bone.dot(ray) / Math.max(bone.length(), 1e-6)) ** 2));
  };
  const facing = THREE.MathUtils.clamp(
    (Math.max(seenShare(5, 6), seenShare(6, 8)) - c.minLength) / (c.maxLength - c.minLength),
    0,
    1
  );

  const middle = points[6];
  const covered = COVERING.some((i) => {
    const depth = -middle.z;
    const apart = Math.hypot(
      (points[i].x / -points[i].z - middle.x / depth) * depth,
      (points[i].y / -points[i].z - middle.y / depth) * depth
    );
    return apart < c.hideRadius && points[i].z - middle.z > c.hideDepth;
  });
  return Math.min(plausible, facing, covered ? 0 : 1);
}

export function measureIndex(
  joints: THREE.Vector3[],
  points: THREE.Vector3[],
  side: 1 | -1,
  score: number
): Omit<IndexFinger, 'noise'> {
  return { ...indexAngles(joints, side), visibility: indexVisibility(joints, points, score) };
}

/**
 * Jitter of the bend, from how much each reading departs from the line through its neighbours.
 * A finger that really moves does so smoothly, so it hardly counts; single jumps are capped.
 */
export class BendNoise {
  value = 0;
  private a: number | null = null;
  private b: number | null = null;

  update(bend: number, dtMs: number): number {
    if (this.a !== null && this.b !== null) {
      // Second difference of independent jitter with deviation s has mean size 1.95 s
      const size = Math.abs(bend - 2 * this.b + this.a) / 1.95;
      const capped = Math.min(size, this.value * 3 + 2);
      this.value += (capped - this.value) * (1 - Math.exp(-dtMs / AR_CONFIG.gestures.trigger.noise.tauMs));
    }
    this.a = this.b;
    this.b = bend;
    return this.value;
  }

  reset() {
    this.a = this.b = null;
    this.value = 0;
  }
}

/** 0 for a quiet finger, 1 at the point where it is too jittery to use. */
export const noiseLevel = (noise: number) => {
  const { quiet, loud } = AR_CONFIG.gestures.trigger.noise;
  return THREE.MathUtils.clamp((noise - quiet) / (loud - quiet), 0, 1);
};
