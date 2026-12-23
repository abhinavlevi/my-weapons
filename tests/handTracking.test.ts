import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { AR_CONFIG } from '@/config/arConfig';
import {
  coverFovYDeg,
  type HandDetection,
  HandTracker,
  videoIntrinsics,
  wrapPointsAroundGrip,
} from '@/lib/handTracking';
import { assignHands, palmOf, removeDuplicates } from '@/lib/handSlots';

const ASPECT = 16 / 9;
const K = videoIntrinsics(ASPECT);
const DEG = 180 / Math.PI;

/** A closed right hand in hand axes [knuckles, index side, out of palm], from a real photo. */
const FIST: [number, number, number][] = [
  [0, 0, 0], [28, 28, 17], [55, 50, 24], [85, 50, 30], [98, 40, 32],
  [98, 25, 8], [120, 20, 32], [108, 22, 40], [80, 22, 22],
  [94, 0, 0], [118, 0, 33], [96, 2, 47], [78, 6, 16],
  [88, -22, 2.5], [105, -22, 33], [90, -21, 45], [76, -20, 17],
  [71, -42, 8], [90, -40, 25], [82, -38, 38], [68, -36, 18],
];

let seed = 1;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const gauss = () => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());

function detect(
  q: THREE.Quaternion,
  wrist: THREE.Vector3,
  side: 1 | -1,
  noisePx = 0,
  label: 'Left' | 'Right' = side === 1 ? 'Right' : 'Left'
): HandDetection {
  const pts = FIST.map((p) =>
    new THREE.Vector3(p[0], p[1], -side * p[2]).multiplyScalar(0.001).applyQuaternion(q).add(wrist)
  );
  return {
    label,
    score: 0.97,
    landmarks: pts.map((p) => ({
      x: p.x / -p.z / (2 * K.tanX) + 0.5 + (gauss() * noisePx) / 1280,
      y: 0.5 - p.y / -p.z / (2 * K.tanY) + (gauss() * noisePx) / 720,
      z: -(p.z - pts[0].z) / -pts[0].z / (2 * K.tanX) + (gauss() * noisePx * 3) / 1280,
      visibility: 1,
    })),
    worldLandmarks: pts.map((p) => ({ x: p.x, y: -p.y, z: -p.z, visibility: 1 })),
  };
}

const settle = (det: () => HandDetection, frames = 20) => {
  const t = new HandTracker();
  let out = t.update(det(), 1000, K, 1);
  for (let i = 1; i < frames; i++) out = t.update(det(), 1000 + i * 33.3, K, 1);
  return out;
};

const euler = (x: number, y: number, z: number) =>
  new THREE.Quaternion().setFromEuler(new THREE.Euler(x / DEG, y / DEG, z / DEG));

for (const side of [1, -1] as const) {
  const name = side === 1 ? 'right' : 'left';
  test(`${name} hand: rotation, position and distance are recovered`, () => {
    for (const [x, y, z] of [[0, 0, 0], [20, 35, 10], [-25, -40, 60], [10, 150, -20], [30, 60, 0]]) {
      for (const dist of [0.35, 0.8]) {
        const q = euler(x, y, z);
        const wrist = new THREE.Vector3(0.04, -0.03, -dist);
        const hand = settle(() => detect(q, wrist, side));
        const g = AR_CONFIG.grip;
        const expected = new THREE.Vector3(g.origin[0], g.origin[1], -side * g.origin[2])
          .applyQuaternion(q)
          .add(wrist);
        const gunQ = q.clone().multiply(euler(0, side * g.yaw * DEG, 0));
        assert.ok(hand.quaternion.angleTo(gunQ) * DEG < 4, `rotation ${x},${y},${z}@${dist}`);
        assert.ok(hand.position.distanceTo(expected) < 0.03 * dist + 0.004, `position ${x},${y},${z}@${dist}`);
        assert.equal(hand.handedness, side === 1 ? 'Right' : 'Left');
      }
    }
  });
}

test('the grip is on the palm side of the knuckles for both hands', () => {
  for (const side of [1, -1] as const) {
    const hand = settle(() => detect(euler(0, 0, 0), new THREE.Vector3(0, 0, -0.5), side));
    assert.ok((hand.position.z - hand.points[9].z) * -side > 0.015);
  }
});

test('still hand: jitter is strongly reduced', () => {
  const t = new HandTracker();
  const q = euler(10, 30, 5);
  const xs: number[] = [];
  const raw: number[] = [];
  const angles: number[] = [];
  let ref: THREE.Quaternion | null = null;
  for (let i = 0; i < 240; i++) {
    const det = detect(q, new THREE.Vector3(0, 0, -0.5), 1, 1.5);
    const h = t.update(det, 1000 + i * 33.3, K, 1);
    if (i < 60) continue;
    ref ??= h.quaternion.clone();
    xs.push((h.position.x / -h.position.z / (2 * K.tanX)) * 1280);
    raw.push(det.landmarks[9].x * 1280);
    angles.push(h.quaternion.angleTo(ref) * DEG);
  }
  const sd = (v: number[]) => {
    const m = v.reduce((a, b) => a + b) / v.length;
    return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length);
  };
  console.log(`# jitter: landmark ${sd(raw).toFixed(2)}px -> gun ${sd(xs).toFixed(2)}px, rotation max ${Math.max(...angles).toFixed(2)}deg`);
  assert.ok(sd(xs) < sd(raw) * 0.6);
  assert.ok(Math.max(...angles) < 3);
});

test('moving hand: lag stays under 40 ms', () => {
  const t = new HandTracker();
  const speed = 0.8; // m/s, a brisk swing
  let lag = 0;
  for (let i = 0; i < 30; i++) {
    const x = -0.4 + speed * i * 0.0333;
    const h = t.update(detect(euler(0, 0, 0), new THREE.Vector3(x, 0, -0.6), 1), 1000 + i * 33.3, K, 1);
    if (i === 29) lag = (x + AR_CONFIG.grip.origin[0] - h.position.x) / speed;
  }
  console.log(`# lag at ${speed} m/s: ${(lag * 1000).toFixed(0)} ms`);
  assert.ok(lag < 0.04);
});

test('a few mislabelled frames do not flip the gun; a sustained change does', () => {
  const t = new HandTracker();
  const q = euler(0, 20, 0);
  const at = new THREE.Vector3(0, 0, -0.5);
  let time = 1000;
  const step = (label: 'Left' | 'Right') => t.update(detect(q, at, 1, 0, label), (time += 33.3), K, 1);
  for (let i = 0; i < 15; i++) step('Right');
  for (let i = 0; i < 4; i++) assert.equal(step('Left').handedness, 'Right');
  for (let i = 0; i < 15; i++) step('Right');
  let last = step('Left');
  for (let i = 0; i < 40; i++) last = step('Left');
  assert.equal(last.handedness, 'Left');
});

test('fingers wrap outside the grip without moving on screen', () => {
  const radii = new Array(21).fill(0.009);
  for (const side of [1, -1] as const) {
    for (const yaw of [0, 180]) {
      const hand = settle(() => detect(euler(0, yaw, 0), new THREE.Vector3(0, 0, -0.5), side));
      const wrapped = wrapPointsAroundGrip(hand, radii);
      wrapped.forEach((p, i) =>
        assert.ok(p.clone().normalize().angleTo(hand.points[i].clone().normalize()) < 1e-6)
      );
      const local = (i: number) =>
        wrapped[i].clone().sub(hand.position).applyQuaternion(hand.quaternion.clone().invert());
      const half = AR_CONFIG.occluder.gripHalfWidth;
      for (const tip of [4, 12, 16, 20]) assert.ok(local(tip).z * side < -half, `tip ${tip}`);
      for (const knuckle of [9, 13]) assert.ok(local(knuckle).z * side > half - 0.002, `knuckle ${knuckle}`);
    }
  }
});

test('camera FOV matches the object-cover crop', () => {
  const full = AR_CONFIG.camera.videoFovYDeg;
  assert.ok(Math.abs(coverFovYDeg(ASPECT, ASPECT) - full) < 1e-9);
  assert.ok(Math.abs(coverFovYDeg(ASPECT, 1) - full) < 1e-9); // sides cropped
  assert.ok(coverFovYDeg(ASPECT, 2.4) < full); // top and bottom cropped
});

const place = (x: number, label: 'Left' | 'Right') =>
  detect(euler(0, 0, 0), new THREE.Vector3(x, 0, -0.6), label === 'Right' ? 1 : -1);
const mem = (d: HandDetection, seenAt = 1000) => {
  const p = palmOf(d, ASPECT);
  return { x: p.x, y: p.y, label: d.label, seenAt };
};
const opts = { now: 1033, videoAspect: ASPECT, preferred: 'Right' as const, locked: true };

test('one hand reported twice is reduced to one', () => {
  assert.equal(removeDuplicates([place(0, 'Right'), place(0.01, 'Left')], ASPECT).length, 1);
  assert.equal(removeDuplicates([place(-0.15, 'Right'), place(0.12, 'Left')], ASPECT).length, 2);
});

test('gun hand: preferred label at first, then position continuity', () => {
  const right = place(-0.15, 'Right');
  const left = place(0.1, 'Left');
  assert.deepEqual(assignHands([left, right], { gun: null, support: null }, opts), { gun: 1, support: 0 });
  const memory = { gun: mem(right), support: mem(left) };
  assert.deepEqual(assignHands([left, right], memory, opts), { gun: 1, support: 0 });
  // Both labels wrong for a frame
  const swapped = [{ ...left, label: 'Right' as const }, { ...right, label: 'Left' as const }];
  assert.deepEqual(assignHands(swapped, memory, opts), { gun: 1, support: 0 });
});

test('losing the gun hand does not hand the gun to the support hand', () => {
  const memory = { gun: mem(place(-0.05, 'Right')), support: mem(place(0.08, 'Left')) };
  assert.deepEqual(assignHands([place(0.08, 'Left')], memory, opts), { gun: -1, support: 0 });
  // ...until it has been gone long enough
  const later = 1000 + AR_CONFIG.tracking.rebindMs + 50;
  const stale = { gun: memory.gun, support: { ...memory.support, seenAt: later - 33 } };
  assert.deepEqual(assignHands([place(0.08, 'Left')], stale, { ...opts, now: later }), { gun: 0, support: -1 });
});
