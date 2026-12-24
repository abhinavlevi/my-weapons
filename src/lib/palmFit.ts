import * as THREE from 'three';
import { AR_CONFIG } from '@/config/arConfig';

/**
 * Coordinates used everywhere in the AR scene: the raw (unmirrored) webcam's camera space.
 * Metres, +X right, +Y up, camera at the origin looking down -Z.
 * Mirroring is done once, by CSS, to the video and canvas together.
 *
 * Hand axes (also the pistol's axes): +X wrist -> knuckles (barrel), +Y toward the index
 * finger (up), +Z = X × Y (the shooter's right). The palm faces -Z on a right hand, +Z on a left.
 */

/** [x, y, depth out of the palm] in metres, averaged from MediaPipe world landmarks. */
const PALM_TEMPLATE: { index: number; at: [number, number, number]; weight: number }[] = [
  { index: 0, at: [0, 0, 0], weight: 1 },
  { index: 1, at: [0.028, 0.028, 0.017], weight: 0.4 },
  { index: 5, at: [0.098, 0.025, 0.008], weight: 1 },
  { index: 9, at: [0.094, 0, 0], weight: 1 },
  { index: 13, at: [0.088, -0.022, 0.0025], weight: 1 },
  { index: 17, at: [0.071, -0.042, 0.008], weight: 0.8 },
];

export const PALM_INDICES = PALM_TEMPLATE.map((t) => t.index);

/** +1 for a right hand, -1 for a left hand */
export type HandSide = 1 | -1;

export interface PalmPose {
  quaternion: THREE.Quaternion;
  /** Wrist position */
  translation: THREE.Vector3;
}

/** Weighted on-screen miss of a pose, in millimetres at the hand's distance. */
export function fitError(pose: PalmPose, obs: JointObservation[]): number {
  let sum = 0;
  let total = 0;
  for (const o of obs) {
    const p = o.at.clone().applyQuaternion(pose.quaternion).add(pose.translation);
    const d = Math.max(-p.z, 0.02);
    sum += o.weight * ((p.x - o.ray.x * d) ** 2 + (p.y - o.ray.y * d) ** 2);
    total += o.weight;
  }
  return Math.sqrt(sum / total) * 1000;
}

export function palmTemplate(side: HandSide): THREE.Vector3[] {
  return PALM_TEMPLATE.map(({ at }) => new THREE.Vector3(at[0], at[1], -side * at[2]));
}

/** Solve A x = b in place (Gaussian elimination, partial pivoting). */
function solve(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    if (Math.abs(a[p][c]) < 1e-12) return null;
    [a[c], a[p]] = [a[p], a[c]];
    [b[c], b[p]] = [b[p], b[c]];
    for (let r = c + 1; r < n; r++) {
      const f = a[r][c] / a[c][c];
      for (let k = c; k < n; k++) a[r][k] -= f * a[c][k];
      b[r] -= f * b[c];
    }
  }
  for (let c = n - 1; c >= 0; c--) {
    for (let k = c + 1; k < n; k++) b[c] -= a[c][k] * b[k];
    b[c] /= a[c][c];
  }
  return b;
}

function basisFrom(points: THREE.Vector3[]): THREE.Quaternion {
  // Template order: 0 wrist, 1 thumb base, 2 index, 3 middle, 4 ring, 5 pinky knuckle
  const x = points[3].clone().sub(points[0]).normalize();
  const y = points[2].clone().sub(points[5]);
  y.addScaledVector(x, -y.dot(x)).normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

/** The other tilt that looks almost the same on screen: mirror the axes through the view plane. */
function flippedTilt(q: THREE.Quaternion, view: THREE.Vector3): THREE.Quaternion {
  const reflect = (v: THREE.Vector3) => v.addScaledVector(view, -2 * v.dot(view));
  const x = reflect(new THREE.Vector3(1, 0, 0).applyQuaternion(q));
  const y = reflect(new THREE.Vector3(0, 1, 0).applyQuaternion(q));
  const z = new THREE.Vector3().crossVectors(x, y);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

/** One joint used to locate the hand. */
export interface JointObservation {
  /** Where the joint is on the hand (hand axes, m) */
  at: THREE.Vector3;
  /** Screen position as tan(angle), x right, y up */
  ray: THREE.Vector2;
  /** MediaPipe's relative depth, same tan units, + = toward the camera */
  depth: number;
  weight: number;
}

export interface FitOptions {
  previous: THREE.Quaternion | null;
  temporalWeight: number;
  depthWeight: number;
  outlierMm: number;
  /** Only refine the previous rotation; never consider the mirror-image tilt */
  continueOnly: boolean;
}

export function palmObservations(
  rays: THREE.Vector2[],
  depths: number[],
  side: HandSide,
  hiddenWeight = 1
): JointObservation[] {
  return palmTemplate(side).map((at, i) => ({
    at,
    ray: rays[PALM_TEMPLATE[i].index],
    depth: depths[PALM_TEMPLATE[i].index],
    weight: PALM_TEMPLATE[i].weight * (PALM_TEMPLATE[i].index <= 1 ? hiddenWeight : 1),
  }));
}

/** Fit the rigid hand to its pixels. The first six observations must be the palm joints. */
export function fitPalm(obs: JointObservation[], opts: FitOptions): PalmPose {
  const n = obs.length;
  const template = obs.map((o) => o.at);
  const as3 = obs.map((o) => new THREE.Vector3(o.ray.x, o.ray.y, o.depth));

  // Starting distance from apparent size, allowing for MediaPipe's depth differences
  let real = 0;
  let seen = 0;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const w = obs[i].weight * obs[j].weight;
      real += w * template[i].distanceTo(template[j]);
      seen += w * as3[i].distanceTo(as3[j]);
    }
  const d0 = THREE.MathUtils.clamp(real / Math.max(seen, 1e-4), 0.12, 4);

  const weightSum = obs.reduce((s, o) => s + o.weight, 0);
  const meanDepth = obs.reduce((s, o) => s + o.weight * o.depth, 0) / weightSum;

  const residuals = (q: THREE.Quaternion, t: THREE.Vector3, trust: number[]): number[] => {
    const p = template.map((v) => v.clone().applyQuaternion(q).add(t));
    const meanZ = obs.reduce((s, o, i) => s + o.weight * p[i].z, 0) / weightSum;
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      const w = Math.sqrt(obs[i].weight * trust[i]) * 1000; // millimetres
      const d = Math.max(-p[i].z, 0.02);
      out.push(
        w * (p[i].x / d - obs[i].ray.x) * d0,
        w * (p[i].y / d - obs[i].ray.y) * d0,
        w * opts.depthWeight * (p[i].z - meanZ - (obs[i].depth - meanDepth) * d0)
      );
    }
    return out;
  };
  const cost = (r: number[]) => r.reduce((s, v) => s + v * v, 0);
  /** Joints far from where the rest of the hand puts them count for less */
  const trustFrom = (q: THREE.Quaternion, t: THREE.Vector3) =>
    template.map((v, i) => {
      const p = v.clone().applyQuaternion(q).add(t);
      const d = Math.max(-p.z, 0.02);
      const off = Math.hypot(p.x / d - obs[i].ray.x, p.y / d - obs[i].ray.y) * d0 * 1000;
      return Math.min(1, opts.outlierMm / Math.max(off, 1e-6));
    });

  const refine = (q0: THREE.Quaternion) => {
    let q = q0.clone();
    const centre = new THREE.Vector3();
    const ray = new THREE.Vector2();
    obs.forEach((o) => {
      centre.addScaledVector(o.at, o.weight / weightSum);
      ray.addScaledVector(o.ray, o.weight / weightSum);
    });
    centre.applyQuaternion(q);
    let t = new THREE.Vector3(ray.x * d0, ray.y * d0, -d0).sub(centre);
    let trust = new Array<number>(n).fill(1);
    let r = residuals(q, t, trust);
    let c = cost(r);
    let lambda = 1e-3;

    const moved = (step: number[]) => {
      const w = new THREE.Vector3(step[0], step[1], step[2]);
      const angle = w.length();
      const dq = new THREE.Quaternion();
      if (angle > 1e-12) dq.setFromAxisAngle(w.divideScalar(angle), angle);
      return {
        q: dq.multiply(q).normalize(),
        t: new THREE.Vector3(t.x + step[3], t.y + step[4], t.z + step[5]),
      };
    };

    // Two passes: plain, then with outliers turned down
    for (let pass = 0; pass < 2; pass++) {
      if (pass === 1) {
        trust = trustFrom(q, t);
        r = residuals(q, t, trust);
        c = cost(r);
        lambda = 1e-3;
      }
      for (let it = 0; it < AR_CONFIG.palmFit.iterations; it++) {
        const h = 1e-5;
        const jac = Array.from({ length: 6 }, (_, k) => {
          const m = moved(Array.from({ length: 6 }, (_, i) => (i === k ? h : 0)));
          return residuals(m.q, m.t, trust).map((v, i) => (v - r[i]) / h);
        });
        const a = jac.map((ji) => jac.map((jj) => ji.reduce((s, v, i) => s + v * jj[i], 0)));
        const b = jac.map((ji) => -ji.reduce((s, v, i) => s + v * r[i], 0));
        for (let k = 0; k < 6; k++) a[k][k] *= 1 + lambda;
        const step = solve(a, b);
        if (!step) break;
        const m = moved(step);
        const nextR = residuals(m.q, m.t, trust);
        const nextC = cost(nextR);
        if (nextC < c) {
          const done = c - nextC < 1e-3;
          q = m.q;
          t = m.t;
          r = nextR;
          c = nextC;
          lambda *= 0.3;
          if (done) break;
        } else {
          lambda *= 10;
        }
      }
    }
    const prior = opts.previous ? opts.temporalWeight * q.angleTo(opts.previous) ** 2 : 0;
    return { q, t, c: c + prior };
  };

  const starts: THREE.Quaternion[] = opts.previous ? [opts.previous] : [];
  if (!opts.previous || !opts.continueOnly) {
    const start = basisFrom(as3);
    const view = new THREE.Vector3(obs[3].ray.x, obs[3].ray.y, -1).normalize();
    starts.push(start, flippedTilt(start, view));
  }
  const best = starts.map(refine).reduce((a, b) => (b.c < a.c ? b : a));
  return { quaternion: best.q, translation: best.t };
}

/** Re-seat a pose at a given distance so the palm still lands on its pixels. */
export function translationFor(
  quaternion: THREE.Quaternion,
  obs: JointObservation[],
  distance: number
): THREE.Vector3 {
  const pts = obs.map((o) => o.at.clone().applyQuaternion(quaternion));
  const sum = obs.reduce((s, o) => s + o.weight, 0);
  const tz = -distance - obs.reduce((s, o, i) => s + o.weight * pts[i].z, 0) / sum;
  let tx = 0;
  let ty = 0;
  obs.forEach((o, i) => {
    const d = -(pts[i].z + tz);
    tx += o.weight * (o.ray.x * d - pts[i].x);
    ty += o.weight * (o.ray.y * d - pts[i].y);
  });
  return new THREE.Vector3(tx / sum, ty / sum, tz);
}

/** Weighted mean distance of the observed joints from the camera plane. */
export function palmDistance(pose: PalmPose, obs: JointObservation[]): number {
  const sum = obs.reduce((s, o) => s + o.weight, 0);
  return obs.reduce(
    (d, o) =>
      d - (o.weight / sum) * o.at.clone().applyQuaternion(pose.quaternion).add(pose.translation).z,
    0
  );
}

/** A closed right hand [knuckles, index side, out of palm] (mm): the shape assumed until seen. */
const CLOSED_HAND: [number, number, number][] = [
  [0, 0, 0], [28, 28, 17], [55, 50, 24], [85, 50, 30], [98, 40, 32],
  [98, 25, 8], [128, 26, 10], [150, 27, 12], [172, 27, 14],
  [94, 0, 0], [118, 0, 33], [96, 2, 47], [78, 6, 16],
  [88, -22, 2.5], [105, -22, 33], [90, -21, 45], [76, -20, 17],
  [71, -42, 8], [90, -40, 25], [82, -38, 38], [68, -36, 18],
];

/** Joint positions for a right hand; mirror z for a left. */
export const closedHandShape = () =>
  CLOSED_HAND.map(([x, y, z]) => new THREE.Vector3(x, y, -z).multiplyScalar(0.001));
