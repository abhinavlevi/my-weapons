import * as THREE from 'three';
import type { HandTransform } from '@/types/ar';
import { SHOTGUN_CONFIG } from './config';
import { ShoulderRest, throughShoulder } from './shoulder';

const DOWN = new THREE.Vector3(0, -1, 0);
const X = new THREE.Vector3(1, 0, 0);
const Z = new THREE.Vector3(0, 0, 1);

/** The barrel sinks toward the floor, by at most `angle` and never past straight down. */
export function drooped(q: THREE.Quaternion, angle: number): THREE.Quaternion {
  const forward = X.clone().applyQuaternion(q);
  const axis = forward.clone().cross(DOWN);
  if (axis.lengthSq() < 1e-6) return q.clone();
  const turn = Math.min(angle, forward.angleTo(DOWN));
  return new THREE.Quaternion().setFromAxisAngle(axis.normalize(), turn).multiply(q);
}

/** Point the line from the grip to the forend along `toPump`, rolled the way the trigger hand is. */
export function alongHands(toPump: THREE.Vector3, triggerHand: THREE.Quaternion): THREE.Quaternion {
  const x = toPump.clone().normalize();
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(triggerHand);
  const y = up.addScaledVector(x, -up.dot(x)).normalize();
  const q = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))
  );
  // The forend is not exactly level with the grip
  const [fx, fy] = SHOTGUN_CONFIG.points.forend;
  return q.multiply(new THREE.Quaternion().setFromAxisAngle(Z, -Math.atan2(fy, fx)));
}

/**
 * The hand where the camera sees it, but no further from the grip than a gun allows. Keeps a bad
 * depth estimate from swinging the barrel; a believable one passes unchanged.
 */
export function withinReach(hand: THREE.Vector3, grip: THREE.Vector3): THREE.Vector3 {
  const ray = hand.clone().normalize();
  const nearest = grip.dot(ray);
  const aside2 = grip.lengthSq() - nearest * nearest;
  const half = Math.sqrt(Math.max(0, SHOTGUN_CONFIG.aim.maxReach ** 2 - aside2));
  return ray.multiplyScalar(THREE.MathUtils.clamp(hand.length(), nearest - half, nearest + half));
}

/** Where the shotgun points. Call every rendered frame. */
export class ShotgunAim {
  readonly position = new THREE.Vector3();
  readonly quaternion = new THREE.Quaternion();
  /** 0 = one hand, 1 = both */
  hold = 0;
  /** How far the barrel hangs right now (rad) */
  droop: number = SHOTGUN_CONFIG.aim.droop;
  readonly shoulder = new ShoulderRest();
  /** Where the trigger hand is, whatever the shoulder does to the gun */
  readonly grip = new THREE.Vector3();
  private started = false;
  /** Pump hand direction as seen from the trigger hand; bridges short tracking gaps */
  private toPump: THREE.Vector3 | null = null;

  /**
   * @param trigger the trigger hand, already re-gripped for the shotgun
   * @param pumpHand where the other fist is, or null when not seen this frame
   * @param held that hand is on the forend ('key' = pretend, for the keyboard)
   */
  update(
    trigger: HandTransform,
    pumpHand: THREE.Vector3 | null,
    held: 'hand' | 'key' | null,
    dt: number,
    /** Shoulder pocket on the trigger side, null when not seen */
    pocket: THREE.Vector3 | null = null
  ) {
    const cfg = SHOTGUN_CONFIG.aim;
    if (held !== 'hand') this.toPump = null;
    else if (pumpHand)
      this.toPump = withinReach(pumpHand, trigger.position)
        .sub(trigger.position)
        .applyQuaternion(trigger.quaternion.clone().invert());

    this.hold += ((held ? 1 : 0) - this.hold) * (1 - Math.exp(-dt / cfg.easeTau));
    if (!this.started) this.hold = held ? 1 : 0;
    const line = this.toPump && this.toPump.clone().applyQuaternion(trigger.quaternion);
    const level = trigger.quaternion.clone();
    if (line) level.slerp(alongHands(line, trigger.quaternion), this.hold);
    this.shoulder.update(pocket, trigger.position, level, dt, drooped(level, cfg.droop * (1 - this.hold)));
    const seat = this.shoulder.amount;
    // A shouldered gun does not hang
    this.droop = cfg.droop * (1 - this.hold) * (1 - seat);

    const target = drooped(trigger.quaternion, this.droop);
    if (line) target.slerp(alongHands(line, trigger.quaternion), this.hold);

    this.grip.copy(trigger.position);
    this.position.copy(trigger.position);
    if (seat > 0 && this.shoulder.pocket) {
      const seated = throughShoulder(this.shoulder.pocket, trigger.position, held === 'hand' ? line : null, target);
      target.slerp(seated.quaternion, seat);
      this.position.lerp(seated.position, seat);
    }
    if (!this.started) this.quaternion.copy(target);
    this.started = true;
    const tau = Math.max(cfg.steadyTau * this.hold, SHOTGUN_CONFIG.shoulder.steadyTau * seat);
    this.quaternion.slerp(target, tau > 1e-3 ? 1 - Math.exp(-dt / tau) : 1);
    const behind = this.quaternion.angleTo(target);
    if (behind > cfg.steadyMaxAngle) this.quaternion.slerp(target, 1 - cfg.steadyMaxAngle / behind);
  }

  reset() {
    this.started = false;
    this.toPump = null;
    this.hold = 0;
    this.shoulder.reset();
  }
}
