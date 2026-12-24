import * as THREE from 'three';
import type { NormalizedLandmark, Landmark } from '@mediapipe/tasks-vision';
import type { HandTransform } from '@/types/ar';
import { AR_CONFIG } from '@/config/arConfig';
import { BendNoise, gripCurlOf, measureIndex, noiseLevel } from './fingers';
import { classifyGesture } from './gestures';
import { OneEuroQuaternion, OneEuroVector } from './oneEuro';
import {
  closedHandShape,
  fitError,
  fitPalm,
  type HandSide,
  type JointObservation,
  palmDistance,
  palmObservations,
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

const DEG = 180 / Math.PI;
const FINGER_ROOT = [0, 1, 1, 1, 1, 5, 5, 5, 5, 9, 9, 9, 9, 13, 13, 13, 13, 17, 17, 17, 17];

/** Finger joints that face the camera when a closed hand points at it */
const FACING_JOINTS = [10, 11, 14, 15, 18, 19];
const INDEX_JOINTS = [5, 6, 7, 8];

/** Smoothly tracks one physical hand across video frames. */
export class HandTracker {
  private rayFilters = Array.from({ length: 21 }, () => new OneEuroVector(AR_CONFIG.filter.ray));
  private depthFilters = Array.from(
    { length: 21 },
    () => new OneEuroVector(AR_CONFIG.filter.fingerDepth)
  );
  private readonly bendNoise = new BendNoise();
  private bendFilter = new OneEuroVector(AR_CONFIG.filter.bend);
  private distanceFilter = new OneEuroVector(AR_CONFIG.filter.depth);
  private rotationFilter = new OneEuroQuaternion(AR_CONFIG.filter.rotation);
  private lastFit: THREE.Quaternion | null = null;
  private vote = 0;
  private side: HandSide | 0 = 0;
  private lastTime = 0;
  /** Pointing nearly along the line of sight, as of the last frame */
  private endOn = false;
  private facingMs = 0;
  private escape: { q: THREE.Quaternion; ms: number } | null = null;
  private lastLogD: number | null = null;
  private rejected: { q: THREE.Quaternion; ms: number } | null = null;
  private slewing = false;
  /** This hand's joints in hand axes (right-hand form), learned while clearly visible */
  private readonly shape = closedHandShape();
  private lastPosition: THREE.Vector3 | null = null;
  private lastRotation: THREE.Quaternion | null = null;
  private readonly velocity = new THREE.Vector3();
  private readonly angularVelocity = new THREE.Vector3();

  reset() {
    this.rayFilters.forEach((f) => f.reset());
    this.depthFilters.forEach((f) => f.reset());
    this.distanceFilter.reset();
    this.bendFilter.reset();
    this.bendNoise.reset();
    this.rotationFilter.reset();
    this.lastFit = null;
    this.vote = 0;
    this.side = 0;
    this.lastTime = 0;
    this.lastPosition = null;
    this.lastRotation = null;
    this.endOn = false;
    this.facingMs = 0;
    this.escape = null;
    this.lastLogD = null;
    this.rejected = null;
    this.slewing = false;
  }

  /** @param timeMs time of this detection. Must be detection time, not render time. */
  update(det: HandDetection, timeMs: number, k: Intrinsics, handsCount: number): HandTransform {
    const dt = this.lastTime ? Math.max((timeMs - this.lastTime) / 1000, 1e-3) : 1 / 30;
    this.lastTime = timeMs;
    const cfg = AR_CONFIG.endOn;
    const endOn = this.endOn;
    const side = this.updateSide(det, dt, endOn);

    const rays = det.landmarks.map((lm, i) => {
      const [x, y] = this.rayFilters[i].filter(
        [(lm.x - 0.5) * 2 * k.tanX, -(lm.y - 0.5) * 2 * k.tanY],
        dt
      );
      return new THREE.Vector2(x, y);
    });
    // MediaPipe's z is scaled like x, and negative means closer
    const depths = det.landmarks.map((lm) => -(lm.z ?? 0) * 2 * k.tanX);

    // End-on, the wrist is hidden behind the fist: lean on the knuckles and the finger joints
    // facing the camera, placed on the hand as they were when last clearly seen
    const palm = palmObservations(rays, depths, side, endOn ? cfg.hiddenWeight : 1);
    const observed: JointObservation[] = [...palm];
    if (endOn) {
      for (const i of FACING_JOINTS) {
        observed.push({
          at: this.shapeAt(i, side),
          ray: rays[i],
          depth: depths[i],
          weight: cfg.fingerWeight,
        });
      }
    }
    const fitCfg = AR_CONFIG.palmFit;
    const fit = fitPalm(observed, {
      previous: this.lastFit,
      temporalWeight: endOn ? cfg.temporalWeight : fitCfg.temporalWeight,
      depthWeight: endOn ? cfg.depthWeight : fitCfg.depthWeight,
      outlierMm: endOn ? cfg.outlierMm : fitCfg.outlierMm,
      continueOnly: endOn,
    });
    if (endOn) this.checkEscape(palmObservations(rays, depths, side), dt);
    const believed = this.believableRotation(fit.quaternion, dt, endOn);
    this.lastFit = believed;
    const palmQuat = this.rotationFilter.filter(
      believed,
      dt,
      endOn ? cfg.rotationMinCutoff : undefined
    );

    let logD = Math.log(palmDistance({ ...fit, quaternion: believed }, observed));
    if (this.lastLogD !== null) {
      const most = (endOn ? cfg : fitCfg).maxDistanceRate * Math.min(dt, 0.1);
      logD = THREE.MathUtils.clamp(logD, this.lastLogD - most, this.lastLogD + most);
    }
    this.lastLogD = logD;
    [logD] = this.distanceFilter.filter([logD], dt);
    const wrist = translationFor(palmQuat, observed, Math.exp(logD));

    const points = this.placeJoints(det, rays, depths, palmQuat, wrist, side, dt, endOn);
    const joints =
      det.worldLandmarks?.map((p) => new THREE.Vector3(p.x, -p.y, -p.z)) ?? points;
    const finger = measureIndex(joints, points, side, det.score);
    const noise = this.bendNoise.update(finger.bend, dt * 1000);
    // The noisier the finger looks, the more its slow movements are smoothed
    const cutoff = THREE.MathUtils.lerp(
      AR_CONFIG.filter.bend.minCutoff,
      AR_CONFIG.gestures.trigger.noise.slowestCutoff,
      noiseLevel(noise)
    );
    const index = {
      ...finger,
      noise,
      bend: this.bendFilter.filter([finger.bend / DEG], dt, cutoff)[0] * DEG,
    };
    if (!endOn) this.rememberShape(points, palmQuat, wrist, side, dt);

    const g = AR_CONFIG.grip;
    const position = new THREE.Vector3(g.origin[0], g.origin[1], -side * g.origin[2])
      .applyQuaternion(palmQuat)
      .add(wrist);
    this.updateVelocity(position, palmQuat, dt);
    const quaternion = palmQuat
      .clone()
      .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, side * g.yaw, g.pitch, 'YZX')));

    const facing = Math.abs(
      new THREE.Vector3(1, 0, 0).applyQuaternion(palmQuat).dot(position.clone().normalize())
    );
    if (this.endOn) {
      this.endOn = facing > cfg.off;
    } else {
      this.facingMs = facing > cfg.on ? this.facingMs + Math.min(dt, 0.035) * 1000 : 0;
      this.endOn = this.facingMs >= cfg.enterMs;
    }

    return {
      detected: true,
      confidence: det.score,
      handedness: side === 1 ? 'Right' : 'Left',
      handednessConfidence: Math.abs(this.vote),
      position,
      quaternion,
      foreshortened: this.endOn,
      capturedAt: timeMs,
      velocity: this.velocity.clone(),
      angularVelocity: this.angularVelocity.clone(),
      scale: 1,
      gesture: classifyGesture(det.landmarks, handsCount),
      index,
      gripCurl: gripCurlOf(joints),
      points,
    };
  }

  private shapeAt(joint: number, side: HandSide): THREE.Vector3 {
    const p = this.shape[joint];
    return new THREE.Vector3(p.x, p.y, p.z * side);
  }

  /**
   * One bad reading can look end-on and then be held by the end-on rules. If all palm joints,
   * wrist included, keep agreeing on another pose, the hand was never end-on.
   */
  private checkEscape(palm: JointObservation[], dt: number) {
    const cfg = AR_CONFIG.endOn;
    const fitCfg = AR_CONFIG.palmFit;
    const open = fitPalm(palm, {
      previous: null,
      temporalWeight: 0,
      depthWeight: fitCfg.depthWeight,
      outlierMm: fitCfg.outlierMm,
      continueOnly: false,
    });
    const facing = Math.abs(
      new THREE.Vector3(1, 0, 0).applyQuaternion(open.quaternion).dot(open.translation.clone().normalize())
    );
    const clear = facing < cfg.off && fitError(open, palm) < cfg.escapeFitMm;
    const agrees = this.escape && this.escape.q.angleTo(open.quaternion) < cfg.escapeAgree;
    this.escape = clear ? { q: open.quaternion, ms: agrees ? this.escape!.ms + dt * 1000 : 0 } : null;
    if (this.escape && this.escape.ms >= cfg.escapeMs) {
      this.escape = null;
      this.endOn = false;
      this.facingMs = 0;
      this.slewing = true;
      this.lastLogD = null;
    }
  }

  /** Hold a rotation no hand could have made, unless it proves to be steady and real. */
  private believableRotation(q: THREE.Quaternion, dt: number, endOn: boolean): THREE.Quaternion {
    const limits = endOn ? AR_CONFIG.endOn : AR_CONFIG.palmFit;
    if (!this.lastFit) return q;
    const turn = this.lastFit.angleTo(q);
    if (this.slewing) {
      const step = limits.slewRate * dt;
      if (turn <= step) this.slewing = false;
      return this.lastFit.clone().rotateTowards(q, step);
    }
    if (turn <= limits.maxTurnRate * Math.min(dt, 0.035) + limits.turnSlack) {
      this.rejected = null;
      return q;
    }
    const steady = this.rejected && this.rejected.q.angleTo(q) < 0.4;
    this.rejected = { q, ms: steady ? this.rejected!.ms + dt * 1000 : 0 };
    if (this.rejected.ms >= limits.acceptAfterMs) {
      this.rejected = null;
      this.slewing = true;
    }
    return this.lastFit;
  }

  /** 3D joints: palm from the rigid fit, fingers from their measured (or remembered) shape. */
  private placeJoints(
    det: HandDetection,
    rays: THREE.Vector2[],
    depths: number[],
    q: THREE.Quaternion,
    wrist: THREE.Vector3,
    side: HandSide,
    dt: number,
    endOn: boolean
  ): THREE.Vector3[] {
    const z = new Array<number>(21).fill(wrist.z);
    palmTemplate(side).forEach((v, i) => {
      z[PALM_INDICES[i]] = v.applyQuaternion(q).add(wrist).z;
    });
    const world = det.worldLandmarks;
    return rays.map((r, i) => {
      const remembered =
        endOn && !INDEX_JOINTS.includes(i)
          ? this.shapeAt(i, side).applyQuaternion(q).add(wrist)
          : null;
      if (!PALM_INDICES.includes(i)) {
        const root = FINGER_ROOT[i];
        const rel = world
          ? -(world[i].z - world[root].z)
          : (depths[i] - depths[root]) * -wrist.z;
        const measured = z[root] + this.depthFilters[i].filter([rel], dt)[0];
        z[i] = remembered ? remembered.z : measured;
      }
      const d = Math.max(-z[i], 0.03);
      const p = new THREE.Vector3(r.x * d, r.y * d, -d);
      return remembered && p.distanceTo(remembered) > AR_CONFIG.endOn.shapeTolerance ? remembered : p;
    });
  }

  private rememberShape(
    points: THREE.Vector3[],
    q: THREE.Quaternion,
    wrist: THREE.Vector3,
    side: HandSide,
    dt: number
  ) {
    const inverse = q.clone().invert();
    const blend = 1 - Math.exp(-dt / AR_CONFIG.endOn.shapeTau);
    points.forEach((p, i) => {
      const local = p.clone().sub(wrist).applyQuaternion(inverse);
      local.z *= side;
      this.shape[i].lerp(local, blend);
    });
  }

  private updateVelocity(position: THREE.Vector3, rotation: THREE.Quaternion, dt: number) {
    if (this.lastPosition && this.lastRotation && dt < 0.12) {
      const blend = 1 - Math.exp((-dt * 1000) / AR_CONFIG.prediction.velocityTauMs);
      this.velocity.lerp(position.clone().sub(this.lastPosition).divideScalar(dt), blend);
      this.angularVelocity.lerp(rotationBetween(this.lastRotation, rotation).divideScalar(dt), blend);
    } else {
      this.velocity.set(0, 0, 0);
      this.angularVelocity.set(0, 0, 0);
    }
    this.lastPosition = position.clone();
    this.lastRotation = rotation.clone();
  }

  /** A single mislabelled frame must not flip the gun to the other side of the hand. */
  private updateSide(det: HandDetection, dt: number, endOn: boolean): HandSide {
    const cfg = AR_CONFIG.tracking;
    // Verified against known photos: for unmirrored frames the label is the person's real hand.
    const seen: HandSide = det.label === 'Right' ? 1 : -1;
    if (this.side === 0) {
      this.side = seen;
      this.vote = seen * det.score;
    } else if (!endOn) {
      // End-on, the label is a guess, so the vote waits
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

/** Rotation vector (axis × angle) taking a to b. */
export function rotationBetween(a: THREE.Quaternion, b: THREE.Quaternion): THREE.Vector3 {
  const d = b.clone().multiply(a.clone().invert());
  if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
  const s = Math.hypot(d.x, d.y, d.z);
  const angle = 2 * Math.atan2(s, d.w);
  return new THREE.Vector3(d.x, d.y, d.z).multiplyScalar(s > 1e-9 ? angle / s : 2);
}

/** Where a tracked hand will be a few milliseconds later. Moves as one rigid piece. */
export function predictHand(hand: HandTransform, aheadMs: number): HandTransform {
  const t = THREE.MathUtils.clamp(aheadMs, 0, AR_CONFIG.prediction.maxMs) / 1000;
  if (t === 0 || hand.points.length === 0) return hand;
  const shift = hand.velocity.clone().multiplyScalar(t);
  const angle = hand.angularVelocity.length() * t;
  const turn = new THREE.Quaternion();
  if (angle > 1e-6)
    turn.setFromAxisAngle(hand.angularVelocity.clone().normalize(), angle);
  return {
    ...hand,
    position: hand.position.clone().add(shift),
    quaternion: turn.clone().multiply(hand.quaternion),
    points: hand.points.map((p) =>
      p.clone().sub(hand.position).applyQuaternion(turn).add(hand.position).add(shift)
    ),
  };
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
export function wrapPointsAroundGrip(
  hand: HandTransform,
  radii: number[],
  c: Omit<typeof AR_CONFIG.occluder, 'palmHalfThickness'> = AR_CONFIG.occluder
): THREE.Vector3[] {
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
