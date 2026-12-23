import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { HandTransform } from '@/types/ar';
import { AR_CONFIG } from '@/config/arConfig';
import {
  GestureEngine,
  Latch,
  PISTOL_POINTS,
  ThumbPressDetector,
  TriggerDetector,
  type GestureInput,
} from '@/lib/gestureEngine';
import type { PistolEvent } from '@/lib/pistolMachine';

const G = AR_CONFIG.gestures;
const DT = 33;

test('latch: hold time to switch on, hysteresis to switch off', () => {
  const l = new Latch({ on: 0.6, off: 0.3, holdMs: 100 });
  assert.equal(l.update(0.7, 60), false);
  assert.equal(l.update(0.5, 60), false); // dipped: start over
  assert.equal(l.update(0.7, 60), false);
  assert.equal(l.update(0.7, 60), true);
  assert.equal(l.update(0.35, 60), true); // between off and on: stays
  assert.equal(l.update(0.29, 60), false);
});

/** Feed curls through the same grip latch the engine uses; returns pulls seen. */
function play(frames: [index: number, grip: number][], t = new TriggerDetector(), grip = new Latch(G.grip)) {
  const out: string[] = [];
  for (const [i, g] of frames) {
    const e = t.update(i, g, grip.update(g, DT), DT);
    if (e) out.push(e);
  }
  return out;
}
const hold = (i: number, g: number, n: number) => Array.from({ length: n }, () => [i, g] as [number, number]);
const ramp = (a: [number, number], b: [number, number], n: number) =>
  Array.from({ length: n }, (_, k) => {
    const t = (k + 1) / n;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] as [number, number];
  });

test('trigger: grip with straight index, then curl, fires once until released', () => {
  const t = new TriggerDetector();
  const grip = new Latch(G.grip);
  assert.deepEqual(play([...hold(0.15, 1, 20), ...ramp([0.15, 1], [0.8, 1], 5), ...hold(0.8, 1, 60)], t, grip), ['pull']);
  // Wobble between the thresholds is neither a release nor a new shot
  assert.deepEqual(play([...hold(0.45, 1, 5), ...hold(0.7, 1, 5), ...hold(0.45, 1, 5)], t, grip), []);
  assert.deepEqual(play([...hold(0.2, 1, 5), ...hold(0.7, 1, 5)], t, grip), ['release', 'pull']);
});

test('making a fist never fires, at any speed, even with a lagging index finger', () => {
  for (const frames of [1, 2, 4, 8, 15, 30, 60]) {
    for (const lag of [0, 1, 2, 3, 4]) {
      const close = ramp([0, 0], [0, 1], frames).map(
        (_, k, a) => [Math.max(0, (k + 1 - lag) / a.length), (k + 1) / a.length] as [number, number]
      );
      assert.deepEqual(play([...hold(0.05, 0.05, 20), ...close, ...hold(1, 1, 60)]), [], `${frames}f lag ${lag}`);
    }
  }
});

test('squeezing the whole hand shut around a loose grip does not fire', () => {
  assert.deepEqual(play([...hold(0.1, 0.55, 30), ...ramp([0.1, 0.55], [1, 1], 5), ...hold(1, 1, 30)]), []);
});

test('opening the hand while holding the trigger releases it', () => {
  assert.deepEqual(play([...hold(0.1, 1, 20), ...hold(0.8, 1, 5), ...hold(0.8, 0.1, 5)]), ['pull', 'release']);
});

test('magazine release: only raise, hold, press', () => {
  const run = (heights: number[], allowed = true) => {
    const d = new ThumbPressDetector();
    return heights.filter((h) => d.update(h, allowed, DT)).length;
  };
  const n = (h: number, k: number) => new Array<number>(k).fill(h);
  assert.equal(run([...n(0.07, 10), 0.05, 0.04, 0.02, ...n(0, 30)]), 1);
  assert.equal(run([...n(0.03, 40), ...n(0.045, 40), ...n(0, 40)]), 0); // normal thumb shifting
  assert.equal(run([...n(0.07, 3), ...n(0, 30)]), 0); // too brief
  assert.equal(run([...n(0.07, 10), ...n(0.04, 40), ...n(0, 10)]), 0); // lowered too slowly
  assert.equal(run([...n(0.07, 10), ...n(0, 10)], false), 0); // grip not closed, or two-hand hold
});

/** A closed hand in its own pistol axes (m), from real photos. */
const FIST: [number, number, number][] = [
  [-94, 0, 24], [-66, 28, 7], [-39, 50, 0], [-9, 40, -6], [4, 10, -8],
  [4, 25, 16], [26, 20, -8], [14, 22, -16], [-14, 22, 2],
  [0, 0, 24], [24, 0, -9], [2, 2, -23], [-16, 6, 8],
  [-6, -22, 21], [11, -22, -9], [-4, -21, -21], [-18, -20, 7],
  [-23, -42, 16], [-4, -40, -1], [-12, -38, -14], [-26, -36, 6],
];
const INDEX_STRAIGHT: Record<number, [number, number, number]> = {
  6: [40, 26, 14], 7: [62, 27, 12], 8: [80, 27, 10],
};

const Q = new THREE.Quaternion();
const GUN = new THREE.Vector3(0, 0, -0.6);

function makeHand(
  position: THREE.Vector3,
  side: 'Right' | 'Left',
  over: Record<number, [number, number, number]> = {},
  quaternion = Q
): HandTransform {
  const s = side === 'Right' ? 1 : -1;
  return {
    detected: true, confidence: 1, handedness: side, handednessConfidence: 1, scale: 1, gesture: 'none',
    position, quaternion,
    points: FIST.map((p, i) => {
      const [x, y, z] = over[i] ?? p;
      return new THREE.Vector3(x, y, z * s).multiplyScalar(0.001).applyQuaternion(quaternion).add(position);
    }),
  };
}

const gunHand = makeHand(GUN, 'Right', INDEX_STRAIGHT);
const input = (over: Partial<GestureInput>): GestureInput => ({
  gun: gunHand, support: null, supportGone: true, pistolPosition: GUN, pistolQuaternion: Q,
  mode: 'ready', slideLocked: false, hasMagazine: true, supportScreenDrop: 0, dtMs: DT, ...over,
});
const drive = (e: GestureEngine, over: Partial<GestureInput>, n = 1) => {
  const out: PistolEvent['type'][] = [];
  let mode = over.mode;
  for (let i = 0; i < n; i++) {
    const events = e.update(input({ supportGone: !over.support, ...over, ...(mode && { mode }) }));
    // The pistol follows a grab straight away
    if (events.some((x) => x.type === 'RACK_GRAB')) mode = 'racking';
    out.push(...events.map((x) => x.type));
  }
  return out;
};

test('engine: gripping with a straight index is quiet, then curling it fires', () => {
  const e = new GestureEngine();
  assert.deepEqual(drive(e, {}, 40), []);
  assert.deepEqual(drive(e, { gun: makeHand(GUN, 'Right') }, 10), ['TRIGGER_PULL']);
});

test('engine: a fist that appears out of nowhere does nothing', () => {
  assert.deepEqual(drive(new GestureEngine(), { gun: makeHand(GUN, 'Right') }, 60), []);
});

test('engine: losing the hand lets the trigger go and does not fire on return', () => {
  const e = new GestureEngine();
  drive(e, {}, 20);
  drive(e, { gun: makeHand(GUN, 'Right') }, 5);
  assert.deepEqual(drive(e, { gun: null }, 5), ['TRIGGER_RELEASE']);
  assert.deepEqual(drive(e, { gun: makeHand(GUN, 'Right') }, 30), []);
});

/** Where the other hand must be for its magazine to meet the well */
const seated = PISTOL_POINTS.wellMouth.clone().sub(PISTOL_POINTS.magazineTop).sub(PISTOL_POINTS.heldMagazine).add(GUN);
const magOut = { mode: 'magOut', hasMagazine: false } as const;

test('reload: pick up low, raise, and it seats only when aligned', () => {
  const e = new GestureEngine();
  const low = makeHand(new THREE.Vector3(0, -0.24, -0.6), 'Left');
  assert.deepEqual(drive(e, { ...magOut, support: low, supportScreenDrop: 0.8 }, 5), []);
  assert.equal(e.holdingMagazine, true);
  // Beside the grip
  const beside = makeHand(seated.clone().add(new THREE.Vector3(0.1, 0, 0)), 'Left');
  assert.deepEqual(drive(e, { ...magOut, support: beside }, 20), []);
  // Right place, but lying on its side
  const sideways = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 1.4);
  const tilted = makeHand(
    PISTOL_POINTS.wellMouth.clone().add(GUN).sub(
      PISTOL_POINTS.magazineTop.clone().add(PISTOL_POINTS.heldMagazine).applyQuaternion(sideways)
    ), 'Left', {}, sideways);
  assert.deepEqual(drive(e, { ...magOut, support: tilted }, 20), []);
  // Aligned, with 6 cm of webcam depth error
  const good = makeHand(seated.clone().add(new THREE.Vector3(0.01, -0.01, 0.06)), 'Left');
  assert.deepEqual(drive(e, { ...magOut, support: good }, 4), ['MAG_INSERT']);
});

test('reload: no magazine without reaching low, and none while one is already in', () => {
  const e = new GestureEngine();
  assert.deepEqual(drive(e, { ...magOut, support: makeHand(seated, 'Left') }, 30), []);
  drive(e, { support: makeHand(seated, 'Left'), supportScreenDrop: 0.9 }, 30);
  assert.equal(e.holdingMagazine, false);
});

test('a supporting hand steadies, and never touches the magazine or slide', () => {
  const e = new GestureEngine();
  drive(e, {}, 20);
  const seen: string[] = [];
  // Wrap, squeeze and shuffle all around the grip and the magazine base
  for (let y = 0.02; y >= -0.14; y -= 0.01)
    for (const x of [-0.05, 0, 0.04])
      seen.push(...drive(e, { support: makeHand(GUN.clone().add(new THREE.Vector3(x, y, 0.03)), 'Left') }, 4));
  assert.deepEqual(seen, []);
  drive(e, { support: makeHand(GUN.clone().add(new THREE.Vector3(0, 0, 0.03)), 'Left') }, 10);
  assert.equal(e.readout.supporting, true);
});

/** Other hand with thumb and index tips meeting at a pistol-space point */
function pinchHand(at: THREE.Vector3, gap = 0.012) {
  const tip = new THREE.Vector3(80, 30, 0);
  const pos = at.clone().add(GUN).sub(tip.clone().multiplyScalar(0.001));
  const h = (gap * 1000) / 2;
  return makeHand(pos, 'Left', { ...INDEX_STRAIGHT, 4: [80, 30 - h, 0], 8: [80, 30 + h, 0] });
}
const REAR = new THREE.Vector3(-0.02, 0.07, 0);
const back = (m: number) => REAR.clone().add(new THREE.Vector3(-m, 0, 0));

test('rack: pinch the slide, pull back, let go', () => {
  const e = new GestureEngine();
  drive(e, { support: pinchHand(REAR, 0.08) }, 3);
  assert.deepEqual(drive(e, { support: pinchHand(REAR) }, 3), ['RACK_GRAB']);
  assert.deepEqual(drive(e, { mode: 'racking', support: pinchHand(back(0.025)) }, 3), []);
  assert.ok(Math.abs(e.slidePull - 0.025 / AR_CONFIG.pistol.slideTravel) < 0.02);
  assert.deepEqual(drive(e, { mode: 'racking', support: pinchHand(back(0.05)) }, 5), ['RACK_BACK']);
  assert.deepEqual(drive(e, { mode: 'racking', support: pinchHand(back(0.05), 0.08) }, 3), ['RACK_LET_GO']);
});

test('rack: a locked slide needs only a short extra pull', () => {
  const e = new GestureEngine();
  const locked = { slideLocked: true, support: pinchHand(REAR) };
  assert.deepEqual(drive(e, locked, 3), ['RACK_GRAB']);
  assert.deepEqual(drive(e, { ...locked, mode: 'racking' }, 5), []);
  assert.deepEqual(drive(e, { ...locked, mode: 'racking', support: pinchHand(back(0.015)) }, 2), ['RACK_BACK']);
});

test('rack: a pinch made elsewhere and dragged onto the slide does not grab', () => {
  const e = new GestureEngine();
  drive(e, { support: pinchHand(new THREE.Vector3(0.05, 0.25, 0)) }, 5);
  assert.deepEqual(drive(e, { support: pinchHand(REAR) }, 20), []);
});

test('rack: a short tracking gap keeps hold, a long one lets go', () => {
  const e = new GestureEngine();
  drive(e, { support: pinchHand(REAR) }, 3);
  assert.deepEqual(drive(e, { mode: 'racking', support: null, supportGone: false }, 5), []);
  assert.deepEqual(drive(e, { mode: 'racking', support: null, supportGone: true }, 5), ['RACK_LET_GO']);
});
