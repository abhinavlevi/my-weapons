import * as THREE from 'three';
import { SHOTGUN_CONFIG } from './config';

const BUTT = new THREE.Vector3(...SHOTGUN_CONFIG.points.butt);
const REACH = BUTT.length();
const ease = (v: number) => v * v * (3 - 2 * v);

/** Shortest distance from a point to the line of sight through `target`: depth does not count. */
export function offSight(p: THREE.Vector3, target: THREE.Vector3): number {
  const ray = target.clone().normalize();
  return p.clone().addScaledVector(ray, -p.dot(ray)).length();
}

/**
 * The spot on the pocket's line of sight that the stock can really reach from the grip. Hand and
 * body distances are both estimates, but the length of the stock is known.
 */
export function reachable(pocket: THREE.Vector3, grip: THREE.Vector3): THREE.Vector3 {
  const ray = pocket.clone().normalize();
  const nearest = grip.dot(ray);
  const aside2 = grip.lengthSq() - nearest * nearest;
  const half = Math.sqrt(Math.max(0, REACH * REACH - aside2));
  const depth = pocket.length();
  const d = Math.abs(depth - (nearest + half)) <= Math.abs(depth - (nearest - half)) ? nearest + half : nearest - half;
  return ray.multiplyScalar(d);
}

export type ShoulderState = 'no shoulder' | 'free' | 'coming in' | 'shouldered' | 'leaving';

/** Decides when the stock is in the shoulder, and eases it in and out. */
export class ShoulderRest {
  seated = false;
  /** 0 = held by the hands, 1 = seated */
  amount = 0;
  /** Distance on screen from the end of the stock to the pocket (m) */
  distance = Infinity;
  /** Where the end of the stock goes; stays put through short gaps */
  pocket: THREE.Vector3 | null = null;
  /** The body is really this much further (or nearer) than its own estimate says */
  bodyScale = 1;
  private progress = 0;
  private nearMs = 0;
  private awayMs = 0;
  private unseenMs = 0;

  /**
   * @param pocket shoulder pocket, or null when that shoulder is not seen
   * @param grip where the trigger hand holds the gun
   * @param held the way the hands alone would hold it
   * @param shown the way it is drawn, when it hangs lower than that
   */
  update(pocket: THREE.Vector3 | null, grip: THREE.Vector3, held: THREE.Quaternion, dt: number, shown = held) {
    const c = SHOTGUN_CONFIG.shoulder;
    const ms = dt * 1000;
    if (pocket) {
      this.unseenMs = 0;
      const target = reachable(pocket, grip);
      const scale = THREE.MathUtils.clamp(target.length() / pocket.length(), 0.6, 1.6);
      this.bodyScale += (scale - this.bodyScale) * (1 - Math.exp(-dt / c.pocketTau));
      if (this.pocket) this.pocket.lerp(target, 1 - Math.exp(-dt / c.pocketTau));
      else this.pocket = target;
    } else {
      this.unseenMs += ms;
      if (this.unseenMs > c.unseenMs) this.seated = false;
      if (!this.seated && this.progress === 0) this.pocket = null;
    }

    if (pocket) {
      const off = (q: THREE.Quaternion) => offSight(BUTT.clone().applyQuaternion(q).add(grip), pocket);
      // One-handed the gun hangs, which lifts the stock: the one you see counts as well
      this.distance = Math.min(off(held), off(shown));
      // The hand itself also has to be within the stock's length of the shoulder
      const tooFar = offSight(grip, pocket) - REACH;
      const near = this.distance < c.near && tooFar < c.slack;
      const away = this.distance > c.away || tooFar > c.slackAway;
      this.nearMs = near ? this.nearMs + ms : Math.max(0, this.nearMs - ms);
      this.awayMs = away ? this.awayMs + ms : 0;
      if (!this.seated && this.nearMs >= c.holdMs) this.seated = true;
      if (this.seated && this.awayMs >= c.leaveMs) this.seated = false;
      if (!this.seated && away) this.nearMs = 0;
    } else {
      this.distance = Infinity;
      this.nearMs = this.awayMs = 0;
    }
    const step = ms / c.blendMs;
    this.progress = THREE.MathUtils.clamp(this.progress + (this.seated ? step : -step), 0, 1);
    this.amount = ease(this.progress);
  }

  get state(): ShoulderState {
    if (this.seated) return this.progress < 1 ? 'coming in' : 'shouldered';
    if (this.progress > 0) return 'leaving';
    return this.pocket ? 'free' : 'no shoulder';
  }

  reset() {
    Object.assign(this, { seated: false, amount: 0, distance: Infinity, pocket: null, progress: 0, nearMs: 0, awayMs: 0, unseenMs: 0 });
  }
}

/**
 * The gun through three points that never line up exactly: stock end in the pocket, grip in the
 * trigger hand, forend in the other hand. A weighted straight-line fit, the grip counting most.
 */
export function throughShoulder(
  pocket: THREE.Vector3,
  grip: THREE.Vector3,
  toPump: THREE.Vector3 | null,
  held: THREE.Quaternion
): { position: THREE.Vector3; quaternion: THREE.Quaternion } {
  const w = SHOTGUN_CONFIG.shoulder.weights;
  const [bx, by] = SHOTGUN_CONFIG.points.butt;
  const [fx, fy] = SHOTGUN_CONFIG.points.forend;
  const pins = [
    { along: 0, rise: 0, at: grip, weight: w.grip },
    { along: bx, rise: by, at: pocket, weight: w.pocket },
  ];
  // Only the direction of the other hand is used: its distance along the barrel is the pump's
  if (toPump && toPump.lengthSq() > 1e-6)
    pins.push({ along: fx, rise: fy, at: toPump.clone().normalize().multiplyScalar(Math.hypot(fx, fy)).add(grip), weight: w.pump });

  const roll = new THREE.Vector3(0, 1, 0).applyQuaternion(held);
  const y = roll.clone();
  const x = new THREE.Vector3();
  const position = new THREE.Vector3();
  for (let pass = 0; pass < 4; pass++) {
    let [sw, sa] = [0, 0];
    const sp = new THREE.Vector3();
    const sap = new THREE.Vector3();
    for (const p of pins) {
      const at = p.at.clone().addScaledVector(y, -p.rise);
      sw += p.weight; sa += p.weight * p.along;
      sp.addScaledVector(at, p.weight);
      sap.addScaledVector(at, p.weight * p.along);
    }
    x.copy(sap).multiplyScalar(sw).addScaledVector(sp, -sa).normalize();
    position.copy(sp).addScaledVector(x, -sa).divideScalar(sw);
    y.copy(roll).addScaledVector(x, -roll.dot(x)).normalize();
  }
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))
  );
  return { position, quaternion };
}
