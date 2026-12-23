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

/**
 * Fit the rigid palm to its pixels.
 * @param rays   screen position of each template joint as tan(angle) (x right, y up)
 * @param depths MediaPipe's relative depth per joint, same tan units, + = toward the camera
 */
export function fitPalm(
  rays: THREE.Vector2[],
  depths: number[],
  side: HandSide,
  previous: THREE.Quaternion | null
): PalmPose {
  const cfg = AR_CONFIG.palmFit;
  const template = palmTemplate(side);
  const n = template.length;

  // Starting distance from apparent size, allowing for MediaPipe's depth differences
  const as3 = rays.map((r, i) => new THREE.Vector3(r.x, r.y, depths[i]));
  let real = 0;
  let seen = 0;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      real += template[i].distanceTo(template[j]);
      seen += as3[i].distanceTo(as3[j]);
    }
  const d0 = THREE.MathUtils.clamp(real / Math.max(seen, 1e-4), 0.12, 4);

  const weightSum = PALM_TEMPLATE.reduce((s, t) => s + t.weight, 0);
  const meanDepth = PALM_TEMPLATE.reduce((s, t, i) => s + t.weight * depths[i], 0) / weightSum;

  const residuals = (q: THREE.Quaternion, t: THREE.Vector3): number[] => {
    const p = template.map((v) => v.clone().applyQuaternion(q).add(t));
    const meanZ = PALM_TEMPLATE.reduce((s, k, i) => s + k.weight * p[i].z, 0) / weightSum;
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      const w = Math.sqrt(PALM_TEMPLATE[i].weight) * 1000; // millimetres
      const d = Math.max(-p[i].z, 0.02);
      out.push(
        w * (p[i].x / d - rays[i].x) * d0,
        w * (p[i].y / d - rays[i].y) * d0,
        w * cfg.depthWeight * (p[i].z - meanZ - (depths[i] - meanDepth) * d0)
      );
    }
    return out;
  };
  const cost = (r: number[]) => r.reduce((s, v) => s + v * v, 0);

  const refine = (q0: THREE.Quaternion) => {
    let q = q0.clone();
    const centre = template
      .reduce((s, v) => s.add(v), new THREE.Vector3())
      .divideScalar(n)
      .applyQuaternion(q);
    const ray = rays.reduce((s, r) => s.add(r), new THREE.Vector2()).divideScalar(n);
    let t = new THREE.Vector3(ray.x * d0, ray.y * d0, -d0).sub(centre);
    let r = residuals(q, t);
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

    for (let it = 0; it < cfg.iterations; it++) {
      const h = 1e-5;
      const jac = Array.from({ length: 6 }, (_, k) => {
        const m = moved(Array.from({ length: 6 }, (_, i) => (i === k ? h : 0)));
        return residuals(m.q, m.t).map((v, i) => (v - r[i]) / h);
      });
      const a = jac.map((ji) => jac.map((jj) => ji.reduce((s, v, i) => s + v * jj[i], 0)));
      const b = jac.map((ji) => -ji.reduce((s, v, i) => s + v * r[i], 0));
      for (let k = 0; k < 6; k++) a[k][k] *= 1 + lambda;
      const step = solve(a, b);
      if (!step) break;
      const m = moved(step);
      const nextR = residuals(m.q, m.t);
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
    return { q, t, c: c + (previous ? cfg.temporalWeight * q.angleTo(previous) ** 2 : 0) };
  };

  const start = basisFrom(as3);
  const view = new THREE.Vector3(rays[3].x, rays[3].y, -1).normalize();
  const candidates = [refine(start), refine(flippedTilt(start, view))];
  if (previous) candidates.push(refine(previous));
  const best = candidates.reduce((a, b) => (b.c < a.c ? b : a));
  return { quaternion: best.q, translation: best.t };
}

/** Re-seat a pose at a given distance so the palm still lands on its pixels. */
export function translationFor(
  quaternion: THREE.Quaternion,
  rays: THREE.Vector2[],
  distance: number,
  side: HandSide
): THREE.Vector3 {
  const pts = palmTemplate(side).map((v) => v.applyQuaternion(quaternion));
  let sum = 0;
  let mz = 0;
  PALM_TEMPLATE.forEach((k, i) => {
    sum += k.weight;
    mz += k.weight * pts[i].z;
  });
  const tz = -distance - mz / sum;
  let tx = 0;
  let ty = 0;
  PALM_TEMPLATE.forEach((k, i) => {
    const d = -(pts[i].z + tz);
    tx += k.weight * (rays[i].x * d - pts[i].x);
    ty += k.weight * (rays[i].y * d - pts[i].y);
  });
  return new THREE.Vector3(tx / sum, ty / sum, tz);
}

/** Weighted mean distance of the palm from the camera plane. */
export function palmDistance(pose: PalmPose, side: HandSide): number {
  let sum = 0;
  let d = 0;
  palmTemplate(side).forEach((v, i) => {
    const w = PALM_TEMPLATE[i].weight;
    sum += w;
    d -= w * v.applyQuaternion(pose.quaternion).add(pose.translation).z;
  });
  return d / sum;
}
