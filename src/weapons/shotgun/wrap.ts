import * as THREE from 'three';
import type { HandTransform } from '@/types/ar';
import { wrapPointsAroundGrip } from '@/lib/handTracking';
import { regrip } from '@/weapons/shared/hold';
import { SHOTGUN_CONFIG } from './config';
import type { ShotgunLoop } from './loop';

/** Trigger hand around the sloping grip of the stock. */
export const wrapTriggerHand = (hand: HandTransform, radii: number[]) =>
  wrapPointsAroundGrip(regrip(hand, SHOTGUN_CONFIG.grip), radii, SHOTGUN_CONFIG.occluder);

/**
 * Which side of the forend each joint of a closed fist is on, looking along it:
 * [toward the knuckles, out of the palm].
 */
const AROUND: Record<number, [number, number]> = {
  2: [-1, -0.2], 3: [-1, 0.2], 4: [-0.8, 0.6],
  5: [0.2, -1], 6: [0.95, 0.3], 7: [0.4, 0.9], 8: [-0.4, 0.9],
  9: [0.2, -1], 10: [0.95, 0.3], 11: [0.4, 0.9], 12: [-0.4, 0.9],
  13: [0.2, -1], 14: [0.95, 0.3], 15: [0.4, 0.9], 16: [-0.4, 0.9],
  17: [0.2, -1], 18: [0.95, 0.3], 19: [0.4, 0.9], 20: [-0.4, 0.9],
};

/**
 * Other hand around the forend. The real fist is empty and closes through it, so slide each joint
 * along its own line of sight (its pixel never moves) until it is outside, on its own side.
 */
export function wrapPumpHand(
  seen: HandTransform,
  radii: number[],
  loop: Pick<ShotgunLoop, 'aim' | 'state' | 'carried'>
): THREE.Vector3[] {
  if (!loop.state.pumpHeld.hand) return seen.points;
  const hand = loop.carried ?? seen;
  const c = SHOTGUN_CONFIG.occluder;
  const side = hand.handedness === 'Right' ? 1 : -1;
  const axis = new THREE.Vector3(1, 0, 0).applyQuaternion(loop.aim.quaternion);
  const centre = new THREE.Vector3(...SHOTGUN_CONFIG.points.forend)
    .applyQuaternion(loop.aim.quaternion)
    .add(loop.aim.position);
  // Webcam depth can put the whole hand in front of or behind the gun: bring it to the barrel first
  const ray = hand.position.clone().normalize();
  const toHand = hand.position.clone().sub(centre);
  const near = centre.clone().addScaledVector(axis, THREE.MathUtils.clamp(toHand.dot(axis), -0.15, 0.15));
  const fit = THREE.MathUtils.clamp(near.dot(ray) / hand.position.length(), 0.6, 1.6);
  return hand.points.map((point, i) => {
    const p = point.clone().multiplyScalar(fit);
    const w = AROUND[i];
    if (!w) return p;
    const out = new THREE.Vector3(w[0], 0, -side * w[1]).applyQuaternion(hand.quaternion);
    out.addScaledVector(axis, -out.dot(axis)).normalize();
    const missing = c.forendRadius + radii[i] - p.clone().sub(centre).dot(out);
    if (missing <= 0) return p;
    const ray = p.clone().normalize();
    const along = ray.dot(out);
    const t = THREE.MathUtils.clamp((missing * along) / (along * along + 0.03), -c.maxPush, c.maxPush);
    return p.clone().addScaledVector(ray, t);
  });
}
