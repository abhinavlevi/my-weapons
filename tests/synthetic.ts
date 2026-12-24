import * as THREE from 'three';
import type { HandDetection, Intrinsics } from '@/lib/handTracking';
import { type Recording, packHand, unpackHand } from '@/lib/recorder';

/** A closed right hand in hand axes [knuckles, index side, out of palm] (mm), from real photos. */
export const FIST: [number, number, number][] = [
  [0, 0, 0], [28, 28, 17], [55, 50, 24], [85, 50, 30], [98, 40, 32],
  [98, 25, 8], [128, 26, 10], [150, 27, 12], [172, 27, 14],
  [94, 0, 0], [118, 0, 33], [96, 2, 47], [78, 6, 16],
  [88, -22, 2.5], [105, -22, 33], [90, -21, 45], [76, -20, 17],
  [71, -42, 8], [90, -40, 25], [82, -38, 38], [68, -36, 18],
];

export function randomSource(seed: number) {
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const gauss = () => Math.sqrt(-2 * Math.log(next())) * Math.cos(2 * Math.PI * next());
  return { next, gauss };
}

export interface EndOnFrame {
  t: number;
  truth: { quaternion: THREE.Quaternion; wrist: THREE.Vector3 };
  /** null when the detector lost the hand */
  hand: HandDetection | null;
  endOn: boolean;
}

/**
 * Swing from side-on to pointing straight at the camera, wobble there, and swing back.
 * End-on, it reproduces how MediaPipe fails when fingers hide each other: the hidden wrist and
 * thumb base drift, depth is noisy and sometimes inverted, the label flips, frames drop out.
 */
export function endOnTrace(k: Intrinsics, side: 1 | -1, seed: number): EndOnFrame[] {
  const { next, gauss } = randomSource(seed);
  // Nobody's hand matches the built-in one: other size, other proportions
  const size = 0.92 + 0.16 * next();
  const own = FIST.map((p) => p.map((v) => v * size + gauss() * 4));
  const drift = Array.from({ length: 21 }, () => [0, 0]);
  const HIDDEN = new Set([0, 1, 2]);
  return Array.from({ length: 270 }, (_, i) => {
    const t = i * 33.3;
    const s = t / 1000;
    const ease = (u: number) => THREE.MathUtils.smoothstep(u, 0, 1);
    const swing = ease((s - 1) / 0.8) * (1 - ease((s - 7.4) / 0.8));
    // Rotating +X (barrel) onto +Z (toward the camera) is -90° about Y
    const yaw = -swing * (Math.PI / 2) + swing * 0.17 * Math.sin(s * 1.9);
    const pitch = swing * 0.15 * Math.sin(s * 1.3 + 1);
    const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, pitch, 'YZX'));
    const knuckles = new THREE.Vector3(0.02 * Math.sin(s), 0.01 * Math.sin(s * 1.7), -0.5);
    const wrist = knuckles.clone().sub(new THREE.Vector3(0.09, 0, 0).applyQuaternion(quaternion));
    const barrel = new THREE.Vector3(1, 0, 0).applyQuaternion(quaternion);
    const endOn = Math.abs(barrel.dot(knuckles.clone().normalize())) > 0.8;

    const pts = own.map((p) =>
      new THREE.Vector3(p[0], p[1], -side * p[2]).multiplyScalar(0.001).applyQuaternion(quaternion).add(wrist)
    );
    const inverted = endOn && next() < 0.1 ? -1 : 1;
    const z0 = pts[0].z;
    const landmarks = pts.map((p, j) => {
      const wander = endOn && HIDDEN.has(j) ? 22 : endOn && j > 5 ? 5 : 1;
      drift[j] = drift[j].map((d) => d * 0.85 + gauss() * wander * 0.53);
      const depthNoise = endOn ? 14 : 3;
      return {
        x: 0.5 + p.x / -p.z / (2 * k.tanX) + drift[j][0] / 1280,
        y: 0.5 - p.y / -p.z / (2 * k.tanY) + drift[j][1] / 720,
        z: (inverted * -(p.z - z0)) / 0.5 / (2 * k.tanX) + (gauss() * depthNoise) / 1280,
        visibility: 1,
      };
    });
    const worldLandmarks = pts.map((p) => ({
      x: p.x - wrist.x,
      y: -(p.y - wrist.y),
      z: inverted * -(p.z - wrist.z) + gauss() * (endOn ? 0.008 : 0.002),
      visibility: 1,
    }));
    const right = side === 1;
    const wrong = endOn && next() < 0.25;
    return {
      t,
      truth: { quaternion, wrist },
      endOn,
      hand: endOn && next() < 0.1 ? null : { label: right !== wrong ? 'Right' : 'Left', score: 0.8, landmarks, worldLandmarks },
    };
  });
}

/**
 * Bend only the index finger of a recorded hand, keeping every other landmark, its motion and its
 * noise as MediaPipe produced them. `amount(t)`: 0 = as recorded, 1 = about 60° more at the
 * middle joint and 25° more at the knuckle, a firm trigger pull.
 */
export function bendIndex(recording: Recording, amount: (t: number) => number): Recording {
  const frames = recording.frames.map((f) => ({
    ...f,
    hands: f.hands.map((packed) => {
      const hand = unpackHand(packed);
      const world = hand.worldLandmarks!;
      const v = (i: number) => new THREE.Vector3(world[i].x, world[i].y, world[i].z);
      const joints = Array.from({ length: 21 }, (_, i) => v(i));
      // Finger hinge: across the palm, so a positive turn closes toward it
      const axis = joints[5].clone().sub(joints[17]).normalize();
      const bone = joints[6].clone().sub(joints[5]);
      // The closed middle finger leaves the palm on the side the index should bend toward
      const out = joints[10].clone().sub(joints[9]);
      const forward = joints[9].clone().sub(joints[0]).normalize();
      out.addScaledVector(forward, -out.dot(forward));
      const sign = Math.sign(axis.clone().cross(bone).dot(out)) || 1;
      const turn = (pivot: number, from: number, degrees: number) => {
        const q = new THREE.Quaternion().setFromAxisAngle(axis, (sign * degrees * Math.PI) / 180);
        for (let i = from; i <= 8; i++) joints[i].sub(joints[pivot]).applyQuaternion(q).add(joints[pivot]);
      };
      const before = joints.map((j) => j.clone());
      const a = amount(f.t);
      turn(5, 6, 25 * a);
      turn(6, 7, 60 * a);
      // Same shift on screen, using this hand's own pixels-per-metre
      const px = Math.hypot((hand.landmarks[5].x - hand.landmarks[0].x) * recording.videoAspect, hand.landmarks[5].y - hand.landmarks[0].y);
      const scale = px / Math.hypot(before[5].x - before[0].x, before[5].y - before[0].y);
      for (let i = 6; i <= 8; i++) {
        const d = joints[i].clone().sub(before[i]);
        world[i] = { ...world[i], x: joints[i].x, y: joints[i].y, z: joints[i].z };
        hand.landmarks[i] = {
          ...hand.landmarks[i],
          x: hand.landmarks[i].x + (d.x * scale) / recording.videoAspect,
          y: hand.landmarks[i].y + d.y * scale,
          z: hand.landmarks[i].z + (d.z * scale) / recording.videoAspect,
        };
      }
      return packHand({ ...hand, worldLandmarks: world });
    }),
  }));
  return { ...recording, frames };
}
