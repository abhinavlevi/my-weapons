import * as THREE from 'three';
import type { Landmark, NormalizedLandmark } from '@mediapipe/tasks-vision';
import { AR_CONFIG } from '@/config/arConfig';
import type { Intrinsics } from './handTracking';

/** Upper-body joints kept from MediaPipe's 33. Left and right are the person's own. */
export const BODY_JOINTS = {
  nose: 0, earL: 7, earR: 8,
  shoulderL: 11, shoulderR: 12, elbowL: 13, elbowR: 14, wristL: 15, wristR: 16, hipL: 23, hipR: 24,
} as const;
export type BodyJoint = keyof typeof BODY_JOINTS;
const NAMES = Object.keys(BODY_JOINTS) as BodyJoint[];

type Side = 'Left' | 'Right';
export const sideJoint = (joint: 'ear' | 'shoulder' | 'elbow' | 'wrist' | 'hip', side: Side) =>
  `${joint}${side === 'Left' ? 'L' : 'R'}` as BodyJoint;

/** One pose reading: [x, y] on the picture 0..1, [X, Y, Z] in metres around the hips, visibility. */
export type BodyDetection = Record<BodyJoint, { image: [number, number]; world: [number, number, number]; visibility: number }>;

export function toBody(image: NormalizedLandmark[], world: Landmark[]): BodyDetection {
  return Object.fromEntries(
    NAMES.map((n) => {
      const i = BODY_JOINTS[n];
      const [p, w] = [image[i], world[i]];
      const inside = p.x > -0.02 && p.x < 1.02 && p.y > -0.02 && p.y < 1.02;
      return [
        n,
        {
          image: [p.x, p.y],
          world: [w.x, w.y, w.z],
          // Joints outside the picture are guesses
          visibility: inside ? (p.visibility ?? 0) : 0,
        },
      ];
    })
  ) as BodyDetection;
}

export interface Body {
  /** Camera space, metres; each one projects onto its pixel */
  points: Record<BodyJoint, THREE.Vector3>;
  visibility: Record<BodyJoint, number>;
  /** The way the chest faces */
  forward: THREE.Vector3;
  up: THREE.Vector3;
  /** Capture time of the newest reading (ms) */
  capturedAt: number;
}

/**
 * Places the pose in the same space as the hands. MediaPipe gives a 3D body around the hips and
 * the pixels it lands on; the camera position that lines the two up best gives the distance.
 */
export function placeBody(det: BodyDetection, k: Intrinsics): Record<BodyJoint, THREE.Vector3> | null {
  // Least squares for (Tx, Ty, Tz):  Tx + u Tz = -X - u Z,  Ty + v Tz = -Y - v Z
  let [w, su, sv, suv, a, b, c] = [0, 0, 0, 0, 0, 0, 0];
  const joints = NAMES.map((n) => {
    const { image, world, visibility } = det[n];
    const u = (image[0] - 0.5) * 2 * k.tanX;
    const v = -(image[1] - 0.5) * 2 * k.tanY;
    const [X, Y, Z] = [world[0], -world[1], -world[2]];
    const g = visibility > AR_CONFIG.body.minVisibility ? visibility : 0;
    const [p, q] = [-X - u * Z, -Y - v * Z];
    w += g; su += g * u; sv += g * v; suv += g * (u * u + v * v);
    a += g * p; b += g * q; c += g * (u * p + v * q);
    return { n, u, v, Z };
  });
  if (w < 1.5) return null;
  const spread = suv - (su * su + sv * sv) / w;
  if (spread < 1e-4) return null;
  const Tz = (c - (su * a + sv * b) / w) / spread;
  return Object.fromEntries(
    joints.map(({ n, u, v, Z }) => {
      const depth = THREE.MathUtils.clamp(-(Z + Tz), 0.2, 6);
      return [n, new THREE.Vector3(u * depth, v * depth, -depth)];
    })
  ) as Record<BodyJoint, THREE.Vector3>;
}

/** Follows the body between the slower pose readings. */
export class BodyTracker {
  private body: Body | null = null;
  private shown: Body | null = null;
  private velocity = {} as Record<BodyJoint, THREE.Vector3>;
  /** Hand distance / body distance: corrects for a person bigger or smaller than average */
  private scale = 1;

  /** @param wrist where hand tracking puts the trigger wrist right now, to agree on distance */
  add(det: BodyDetection | null, capturedAt: number, k: Intrinsics, wrist?: { side: Side; at: THREE.Vector3 } | null) {
    const c = AR_CONFIG.body;
    const points = det && placeBody(det, k);
    if (!det || !points) return;
    const last = this.body;
    const dt = last ? (capturedAt - last.capturedAt) / 1000 : 0;
    const fresh = !last || dt <= 0 || dt > c.forgetMs / 1000;

    if (wrist) {
      const joint = sideJoint('wrist', wrist.side);
      if (det[joint].visibility > c.minVisibility) {
        const wanted = THREE.MathUtils.clamp(wrist.at.z / points[joint].z, c.scaleMin, c.scaleMax);
        this.scale += (wanted - this.scale) * (fresh ? 1 : 1 - Math.exp(-dt / c.scaleTau));
      }
    }
    for (const n of NAMES) {
      points[n].multiplyScalar(this.scale);
      if (fresh || !last) {
        this.velocity[n] = new THREE.Vector3();
        continue;
      }
      // Distance is the noisy part: smooth it hard, the position on screen lightly
      const before = last.points[n];
      const depth = THREE.MathUtils.lerp(-before.z, -points[n].z, 1 - Math.exp(-dt / c.depthTau));
      points[n].multiplyScalar(depth / -points[n].z);
      const step = points[n].clone().sub(before).divideScalar(dt);
      this.velocity[n].lerp(step, 1 - Math.exp(-dt / c.velocityTau)).clampLength(0, c.maxSpeed);
    }

    const across = points.shoulderL.clone().sub(points.shoulderR).normalize();
    const hips = det.hipL.visibility > c.minVisibility && det.hipR.visibility > c.minVisibility;
    const up = hips
      ? points.shoulderL.clone().add(points.shoulderR).sub(points.hipL).sub(points.hipR)
      : new THREE.Vector3(0, 1, 0);
    up.addScaledVector(across, -up.dot(across)).normalize();
    this.body = {
      points,
      visibility: Object.fromEntries(NAMES.map((n) => [n, det[n].visibility])) as Body['visibility'],
      forward: across.clone().cross(up).normalize(),
      up,
      capturedAt,
    };
  }

  /** The body as it should look in the picture taken at `time`; null once lost. Every frame. */
  at(time: number, dt: number): Body | null {
    const c = AR_CONFIG.body;
    const body = this.body;
    if (!body || time - body.capturedAt > c.forgetMs) {
      this.shown = null;
      return null;
    }
    const ahead = THREE.MathUtils.clamp(time - body.capturedAt, 0, c.predictMs) / 1000;
    const shown = this.shown;
    const blend = shown ? 1 - Math.exp(-dt / c.smoothTau) : 1;
    const points = Object.fromEntries(
      NAMES.map((n) => {
        const target = body.points[n].clone().addScaledVector(this.velocity[n], ahead);
        return [n, shown ? shown.points[n].clone().lerp(target, blend) : target];
      })
    ) as Body['points'];
    this.shown = {
      ...body,
      points,
      forward: shown ? shown.forward.clone().lerp(body.forward, blend).normalize() : body.forward,
      up: shown ? shown.up.clone().lerp(body.up, blend).normalize() : body.up,
    };
    return this.shown;
  }

  reset() {
    this.body = this.shown = null;
    this.scale = 1;
  }
}

/** The hollow between chest and shoulder joint where a stock sits; null if that shoulder is unseen. */
export function shoulderPocket(body: Body, side: Side): THREE.Vector3 | null {
  const c = AR_CONFIG.body;
  const joint = sideJoint('shoulder', side);
  if (body.visibility[joint] < c.minVisibility) return null;
  const other = body.points[sideJoint('shoulder', side === 'Left' ? 'Right' : 'Left')];
  const inward = other.clone().sub(body.points[joint]).normalize();
  const [toNeck, down, front] = c.pocket;
  return body.points[joint]
    .clone()
    .addScaledVector(inward, toNeck)
    .addScaledVector(body.up, -down)
    .addScaledVector(body.forward, front);
}
