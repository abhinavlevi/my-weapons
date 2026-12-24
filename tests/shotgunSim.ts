import * as THREE from 'three';
import type { HandTransform } from '@/types/ar';
import { AR_CONFIG } from '@/config/arConfig';
import { HandPipeline } from '@/lib/handPipeline';
import { type HandDetection, videoIntrinsics } from '@/lib/handTracking';
import { palmCentre } from '@/weapons/shared/trigger';
import { ShotgunLoop } from '@/weapons/shotgun/loop';
import type { ShotgunEvent } from '@/weapons/shotgun/machine';
import { FIST, randomSource } from './synthetic';

const K = videoIntrinsics(16 / 9);

/** What the two real hands do at one moment. */
export interface HandsAt {
  /** Trigger-hand fist centre and barrel direction, camera space (m) */
  grip: THREE.Vector3;
  barrel: THREE.Vector3;
  /** Pump-hand fist centre, or null when out of view */
  other: THREE.Vector3 | null;
  /** Other hand: 1 = closed fist, 0 = open */
  closed: number;
  /** Index bend, 0 = resting on the trigger, 1 = pulled */
  pull: number;
}

const OPEN: Record<number, [number, number, number]> = {
  10: [128, 0, 0], 11: [152, 0, 2], 12: [172, 0, 4],
  14: [122, -22, 2], 15: [146, -23, 4], 16: [165, -24, 6],
  18: [102, -44, 6], 19: [120, -46, 7], 20: [136, -48, 8],
};

function detection(
  centre: THREE.Vector3,
  q: THREE.Quaternion,
  side: 1 | -1,
  shape: [number, number, number][],
  gauss: () => number,
  px: number
): HandDetection {
  const [ox, oy, oz] = AR_CONFIG.grip.origin;
  const wrist = centre.clone().sub(new THREE.Vector3(ox, oy, -side * oz).applyQuaternion(q));
  const pts = shape.map((p) =>
    new THREE.Vector3(p[0], p[1], -side * p[2]).multiplyScalar(0.001).applyQuaternion(q).add(wrist)
  );
  const mean = -pts[0].z;
  return {
    label: side === 1 ? 'Right' : 'Left',
    score: 0.95,
    landmarks: pts.map((p) => ({
      x: 0.5 + p.x / -p.z / (2 * K.tanX) + (gauss() * px) / 1280,
      y: 0.5 - p.y / -p.z / (2 * K.tanY) + (gauss() * px) / 720,
      z: -(p.z - pts[0].z) / mean / (2 * K.tanX) + (gauss() * px * 2) / 1280,
      visibility: 1,
    })),
    worldLandmarks: pts.map((p) => ({
      x: p.x - wrist.x, y: -(p.y - wrist.y), z: -(p.z - wrist.z) + gauss() * 0.001 * px, visibility: 1,
    })),
  };
}

const lerp3 = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t) as [number, number, number];

const basis = (x: THREE.Vector3, up: THREE.Vector3) => {
  const f = x.clone().normalize();
  const y = up.clone().addScaledVector(f, -up.dot(f)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, y, f.clone().cross(y)));
};

export interface SimStep {
  t: number;
  aim: THREE.Vector3;
  up: THREE.Vector3;
  events: ShotgunEvent[];
  effects: string[];
  pump: number;
  tube: number;
  mode: string;
  held: boolean;
  shell: boolean;
  trigger: HandTransform | null;
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  /** 0 = held by the hands, 1 = in the shoulder */
  seat: number;
  canGrab: boolean;
}

/**
 * Real tracking, aim, gesture and shotgun code, driven by two simulated noisy hands at 30 fps.
 * `script` says what the hands do at each time (ms).
 */
export function simulate(
  script: (t: number) => HandsAt,
  ms: number,
  { noise = 1, seed = 3, setup = (() => {}) as (loop: ShotgunLoop) => void, dropOther = 0,
    pocket = (() => null) as (t: number) => THREE.Vector3 | null } = {}
): SimStep[] {
  const { next, gauss } = randomSource(seed);
  const pipeline = new HandPipeline();
  const effects: string[] = [];
  const loop = new ShotgunLoop((e) => effects.push(e));
  setup(loop);
  const camera = new THREE.PerspectiveCamera(AR_CONFIG.camera.videoFovYDeg, 16 / 9, 0.03, 20);
  camera.updateMatrixWorld();
  const out: SimStep[] = [];
  let other: HandTransform | null = null;
  let otherAt = -Infinity;
  const DT = 1000 / 30;
  for (let t = 0; t < ms; t += DT) {
    const now = t + 10000;
    const h = script(t);
    effects.length = 0;
    // The stock slopes, so the knuckles point lower than the barrel
    const gunQ = basis(h.barrel, new THREE.Vector3(0, 1, 0));
    const palmQ = gunQ.clone().multiply(
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.14, 0.45, 'YZX')).invert()
    );
    const pulled = FIST.map((p, i) =>
      i === 6 ? lerp3(p, [122, 26, 22], h.pull) : i === 7 ? lerp3(p, [122, 27, 44], h.pull)
        : i === 8 ? lerp3(p, [102, 27, 52], h.pull) : p) as [number, number, number][];
    const hands = [detection(h.grip, palmQ, 1, pulled, gauss, noise)];
    if (h.other && next() >= dropOther) {
      // Left fist from below: index side toward the muzzle, palm up
      const along = basis(new THREE.Vector3(0, 1, 0.15), h.barrel);
      const shape = FIST.map((p, i) => (OPEN[i] ? lerp3(OPEN[i], p, h.closed) : p)) as [number, number, number][];
      shape[6] = lerp3([128, 26, 6], [120, 22, 33], h.closed);
      shape[7] = lerp3([150, 27, 8], [98, 22, 45], h.closed);
      shape[8] = lerp3([172, 27, 10], [82, 24, 18], h.closed);
      hands.push(detection(h.other, along, -1, shape, gauss, noise));
    }
    const found = pipeline.process(hands, now, 16 / 9);
    if (found.support) {
      other = found.support;
      otherAt = now;
    }
    const events: ShotgunEvent[] = [];
    if (found.gun) {
      if (loop.state.mode === 'holstered') loop.dispatch({ type: 'DRAW' }, now);
      loop.place(found.gun, found.support, DT / 1000, pocket(t));
      loop.tick(now);
      events.push(
        ...loop.detect(
          {
            gun: found.gun,
            other: found.support,
            otherGone: now - otherAt > AR_CONFIG.tracking.holdMs,
            otherMissingMs: now - otherAt,
            otherScreenDrop: other ? -palmCentre(other).project(camera).y : 0,
            dtMs: DT,
          },
          now
        )
      );
    }
    out.push({
      t, events, effects: [...effects],
      aim: new THREE.Vector3(1, 0, 0).applyQuaternion(loop.aim.quaternion),
      up: new THREE.Vector3(0, 1, 0).applyQuaternion(loop.aim.quaternion),
      pump: loop.gestures.slide.position, tube: loop.state.tube, mode: loop.state.mode,
      held: loop.gestures.pumpHeld, shell: loop.gestures.holdingShell, trigger: found.gun,
      position: loop.aim.position.clone(), quaternion: loop.aim.quaternion.clone(),
      seat: loop.aim.shoulder.amount, canGrab: loop.gestures.readout.canGrab,
    });
  }
  return out;
}

/** Piecewise-linear value over time. */
export const track = (...keys: [t: number, v: number][]) => (t: number) => {
  const i = keys.findIndex(([k]) => k > t);
  if (i === 0) return keys[0][1];
  if (i === -1) return keys.at(-1)![1];
  const [[t0, a], [t1, b]] = [keys[i - 1], keys[i]];
  const u = (t - t0) / (t1 - t0);
  return a + (b - a) * u * u * (3 - 2 * u);
};
