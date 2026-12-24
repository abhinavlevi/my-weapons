import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { AR_CONFIG } from '@/config/arConfig';
import { BODY_JOINTS, type BodyDetection, type BodyJoint, BodyTracker, shoulderPocket } from '@/lib/bodyPose';
import { videoIntrinsics } from '@/lib/handTracking';
import { SHOTGUN_CONFIG } from '@/weapons/shotgun/config';
import { offSight, reachable, throughShoulder } from '@/weapons/shotgun/shoulder';
import { type HandsAt, simulate } from './shotgunSim';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const K = videoIntrinsics(16 / 9);
const BUTT = V(...SHOTGUN_CONFIG.points.butt);
const deg = (r: number) => (r * 180) / Math.PI;

/** Someone facing the camera; their right side is on the left of the raw picture. */
const PERSON: Record<BodyJoint, THREE.Vector3> = {
  nose: V(0, 0.24, 0.1), earL: V(0.07, 0.25, 0), earR: V(-0.07, 0.25, 0),
  shoulderL: V(0.18, 0, 0), shoulderR: V(-0.18, 0, 0), elbowL: V(0.25, -0.26, 0.05), elbowR: V(-0.25, -0.26, 0.05),
  wristL: V(0.1, -0.2, 0.25), wristR: V(-0.1, -0.2, 0.25), hipL: V(0.12, -0.5, 0), hipR: V(-0.12, -0.5, 0),
};
/** @param size how much bigger they really are than MediaPipe thinks */
function pose(at: THREE.Vector3, size = 1, hidden: BodyJoint[] = []): BodyDetection {
  return Object.fromEntries((Object.keys(BODY_JOINTS) as BodyJoint[]).map((n) => {
    const p = PERSON[n].clone().multiplyScalar(size).add(at);
    const w = PERSON[n].clone().sub(V(0, -0.5, 0));
    return [n, {
      image: [0.5 + p.x / -p.z / (2 * K.tanX), 0.5 - p.y / -p.z / (2 * K.tanY)], world: [w.x, -w.y, -w.z],
      visibility: hidden.includes(n) ? 0.1 : 0.95,
    }];
  })) as BodyDetection;
}

test('body: placed where it really is, from pixels and proportions', () => {
  const at = V(0.1, 0.05, -1.2);
  const t = new BodyTracker();
  t.add(pose(at), 1000, K);
  const body = t.at(1000, 0.016)!;
  for (const n of ['shoulderL', 'shoulderR', 'nose', 'wristR'] as const)
    assert.ok(body.points[n].distanceTo(PERSON[n].clone().add(at)) < 0.01, n);
  assert.ok(body.forward.z > 0.99, 'chest faces the camera');
  const right = shoulderPocket(body, 'Right')!;
  assert.ok(right.x < at.x && right.x > at.x - 0.18, 'on the right side, a little toward the neck');
  assert.ok(right.z > at.z, 'in front of the joint');
});

test('body: the tracked wrist corrects the distance of a small or tall person', () => {
  for (const size of [0.8, 1.2]) {
    const at = V(0, 0, -1.1);
    const t = new BodyTracker();
    for (let i = 0; i < 30; i++)
      t.add(pose(at, size), 1000 + i * 100, K, { side: 'Right', at: PERSON.wristR.clone().multiplyScalar(size).add(at) });
    const p = t.at(3900, 0.016)!.points.shoulderR;
    assert.ok(Math.abs(p.z + 1.1) < 0.05, `size ${size}: ${p.z}`);
  }
});

test('body: hidden shoulder gives no pocket, old readings expire', () => {
  const t = new BodyTracker();
  t.add(pose(V(0, 0, -1), 1, ['shoulderR']), 1000, K);
  assert.equal(shoulderPocket(t.at(1000, 0.016)!, 'Right'), null);
  assert.ok(shoulderPocket(t.at(1000, 0.016)!, 'Left'));
  assert.equal(t.at(1000 + AR_CONFIG.body.forgetMs + 1, 0.016), null);
});

test('seat: stock end in the pocket, grip in the hand, barrel through the other hand', () => {
  const grip = V(-0.1, 0, -0.8);
  const held = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), 0.3);
  const pump = V(...SHOTGUN_CONFIG.points.forend).applyQuaternion(held);
  const pocket = BUTT.clone().applyQuaternion(held).add(grip);
  const { position, quaternion } = throughShoulder(pocket, grip, pump, held);
  assert.ok(position.distanceTo(grip) < 0.002);
  assert.ok(deg(quaternion.angleTo(held)) < 0.5, 'nothing to correct');
  // Pocket 6 cm higher: everything gives a little, the grip least
  const high = pocket.clone().add(V(0, 0.06, 0));
  const fit = throughShoulder(high, grip, pump, held);
  const at = (p: THREE.Vector3) => p.clone().applyQuaternion(fit.quaternion).add(fit.position);
  assert.ok(fit.position.distanceTo(grip) < 0.02);
  assert.ok(at(BUTT).distanceTo(high) < 0.025);
  assert.ok(V(1, 0, 0).applyQuaternion(fit.quaternion).y < 0, 'barrel tips down');
});

test('seat: a wrong body distance does not matter, the length of the stock decides', () => {
  const grip = V(-0.1, 0, -0.8);
  const real = grip.clone().add(V(-0.12, -0.02, -0.226));
  const length = BUTT.length();
  real.sub(grip).setLength(length).add(grip);
  for (const wrong of [0.85, 1, 1.2])
    assert.ok(reachable(real.clone().multiplyScalar(wrong), grip).distanceTo(real) < 0.01, `x${wrong}`);
  assert.ok(offSight(real, real.clone().multiplyScalar(1.3)) < 1e-9);
});

const GRIP = V(-0.1, 0.02, -0.8);
const AIM = V(1, 0, 0.2).normalize();
const hands = (over: Partial<HandsAt> = {}): HandsAt => ({
  grip: GRIP, barrel: AIM, other: GRIP.clone().addScaledVector(AIM, 0.383), closed: 1, pull: 0, ...over,
});
const POCKET = GRIP.clone().addScaledVector(AIM, -0.251).add(V(0, -0.03, 0));

test('shouldering: moves in and out smoothly, no pump or shot, and ignores a far shoulder', () => {
  for (const seed of [1, 2, 3]) {
    const offset = (t: number) => (t < 1000 ? 0.4 : t < 1600 ? 0.4 * (1 - (t - 1000) / 600) : t < 3000 ? 0 : Math.min(0.4, (t - 3000) / 1500));
    const steps = simulate(() => hands(), 4200, { seed, pocket: (t) => POCKET.clone().add(V(-offset(t), 0, 0)) });
    assert.equal(steps.find((s) => s.t > 900)!.seat, 0);
    assert.equal(steps.find((s) => s.t > 2400)!.seat, 1);
    assert.equal(steps.at(-1)!.seat, 0);
    const seated = steps.filter((s) => s.t > 2400 && s.t < 2900);
    for (const s of seated) {
      assert.ok(BUTT.clone().applyQuaternion(s.quaternion).add(s.position).distanceTo(POCKET) < 0.04);
      assert.ok(s.position.distanceTo(GRIP) < 0.03, 'the hand keeps the grip');
    }
    for (let i = 20; i < steps.length; i++)
      assert.ok(deg(steps[i].quaternion.angleTo(steps[i - 1].quaternion)) < 6, `jump at ${steps[i].t}`);
    assert.deepEqual(steps.flatMap((s) => s.effects), []);
    assert.ok(steps.filter((s) => s.t > 700).every((s) => s.held));
  }
});

test('shouldering: steadier aim, works with one hand, falls back when the shoulder is lost', () => {
  const wobble = (pocket: () => THREE.Vector3 | null) => {
    const s = simulate(() => hands(), 4000, { noise: 2, pocket }).filter((x) => x.t > 1500);
    const mean = s.reduce((m, x) => m.add(x.aim), V(0, 0, 0)).normalize();
    return Math.sqrt(s.reduce((m, x) => m + deg(x.aim.angleTo(mean)) ** 2, 0) / s.length);
  };
  const [free, seated] = [wobble(() => null), wobble(() => POCKET)];
  console.log(`sway: ${free.toFixed(2)}° held by hands, ${seated.toFixed(2)}° shouldered`);
  assert.ok(seated < free * 0.8);

  const one = simulate(() => hands({ other: null }), 2000, { pocket: () => POCKET });
  assert.equal(one.at(-1)!.seat, 1);
  const lost = simulate(() => hands(), 4000, { pocket: (t) => (t < 2000 ? POCKET : null) });
  assert.equal(lost.find((s) => s.t > 2500)!.seat, 1, 'short loss');
  assert.equal(lost.at(-1)!.seat, 0, 'long loss');
});

test('shouldering: pumping and firing still work', () => {
  const steps = simulate((t) => {
    const back = t > 2000 && t < 2400 ? (0.075 * (t - 2000)) / 400 : t >= 2400 && t < 2600 ? 0.075 : t >= 2600 && t < 3000 ? 0.075 * (1 - (t - 2600) / 400) : 0;
    return hands({ other: GRIP.clone().addScaledVector(AIM, 0.383 - back) });
  }, 3800, { pocket: () => POCKET });
  const effects = steps.flatMap((s) => s.effects);
  assert.equal(effects.filter((e) => e === 'pumpBack').length, 1);
  assert.equal(effects.filter((e) => e === 'pumpForward').length, 1);
});
