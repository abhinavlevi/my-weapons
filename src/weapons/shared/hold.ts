import * as THREE from 'three';
import type { HandTransform } from '@/types/ar';
import { AR_CONFIG } from '@/config/arConfig';

/** How a weapon sits in the hand that holds it. */
export interface GripPoint {
  /** [toward knuckles, toward index-finger side, out of the palm], from the wrist */
  origin: [number, number, number];
  yaw: number;
  pitch: number;
}

const turnOf = (g: GripPoint, side: 1 | -1) =>
  new THREE.Quaternion().setFromEuler(new THREE.Euler(0, side * g.yaw, g.pitch, 'YZX'));
const originOf = (g: GripPoint, side: 1 | -1) =>
  new THREE.Vector3(g.origin[0], g.origin[1], -side * g.origin[2]);

/**
 * The same hand holding a different weapon. Tracking poses every hand with the base (pistol) grip;
 * the hand itself is untouched, only where the prop sits in it.
 */
export function regrip(hand: HandTransform, to: GripPoint, from: GripPoint = AR_CONFIG.grip): HandTransform {
  const side = hand.handedness === 'Right' ? 1 : -1;
  const palm = hand.quaternion.clone().multiply(turnOf(from, side).invert());
  const wrist = hand.position.clone().sub(originOf(from, side).applyQuaternion(palm));
  return {
    ...hand,
    position: originOf(to, side).applyQuaternion(palm).add(wrist),
    quaternion: palm.clone().multiply(turnOf(to, side)),
  };
}
