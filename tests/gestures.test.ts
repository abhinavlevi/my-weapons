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
import { BendNoise, gripCurlOf, indexAngles } from '@/lib/fingers';
import { randomSource } from './synthetic';
import { emptyTriggerReadout, TriggerHand } from '@/weapons/shared/trigger';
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

/** Feed index bend (degrees) and grip curl through the same grip latch the engine uses. */
function play(
  frames: [bend: number, grip: number][],
  t = new TriggerDetector(),
  grip = new Latch(G.grip),
  over: { visible?: boolean; moving?: boolean } = {}
) {
  const out: string[] = [];
  for (const [bend, g] of frames) {
    const e = t.update({ bend, gripCurl: g, gripClosed: grip.update(g, DT), visible: true, moving: false, ...over }, DT);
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
const BREAK = G.trigger.breakDeg;

test('trigger: works from any resting position, once per pull', () => {
  for (const rest of [15, 35, 60, 80]) {
    const t = new TriggerDetector();
    const grip = new Latch(G.grip);
    const past = rest + BREAK * 1.2;
    assert.deepEqual(play([...hold(rest, 1, 20), ...ramp([rest, 1], [past, 1], 6), ...hold(past, 1, 60)], t, grip), ['pull'], `rest ${rest}`);
    // Wobble above the reset point is neither a release nor a new shot
    assert.deepEqual(play([...hold(rest + BREAK * 0.7, 1, 5), ...hold(past, 1, 5)], t, grip), []);
    assert.deepEqual(play([...hold(rest + 4, 1, 5), ...ramp([rest, 1], [past, 1], 5)], t, grip), ['release', 'pull']);
  }
});

test('trigger: travel follows the finger and the shot comes exactly at the break point', () => {
  const t = new TriggerDetector();
  const grip = new Latch(G.grip);
  play(hold(30, 1, 20), t, grip);
  let last = 0;
  for (let bend = 32; bend < 80; bend += 3) {
    const fired = play([[bend, 1]], t, grip).length > 0;
    assert.ok(t.travel >= last);
    assert.equal(fired, last < 1 && t.travel >= 1, `at ${bend}`);
    last = t.travel;
  }
  assert.equal(last, 1);
});

test('trigger: a one-frame glitch does not fire', () => {
  assert.deepEqual(play([...hold(25, 1, 20), [110, 1], ...hold(25, 1, 10)]), []);
});

test('trigger: a hand that keeps moving, or a hidden finger, never fires, and does not fire afterwards either', () => {
  for (const over of [{ moving: true }, { visible: false }]) {
    const t = new TriggerDetector();
    const grip = new Latch(G.grip);
    play(hold(25, 1, 20), t, grip);
    assert.deepEqual(play([...ramp([25, 1], [90, 1], 8), ...hold(90, 1, 8)], t, grip, over), []);
    assert.deepEqual(play(hold(90, 1, 20), t, grip), []);
    assert.deepEqual(play([...hold(25, 1, 10), ...ramp([25, 1], [90, 1], 8)], t, grip), ['pull']);
  }
});

test('trigger: a brief jerk delays the shot if the finger stays bent, and cancels it if not', () => {
  for (const [after, want] of [[90, ['pull']], [25, []]] as const) {
    const t = new TriggerDetector();
    const grip = new Latch(G.grip);
    play(hold(25, 1, 20), t, grip);
    assert.deepEqual(play(hold(90, 1, 3), t, grip, { moving: true }), []);
    assert.deepEqual(play(hold(after, 1, 10), t, grip), want);
  }
});

test('making a fist never fires, at any speed, even with a lagging index finger', () => {
  for (const frames of [1, 2, 4, 8, 15, 30, 60]) {
    for (const lag of [0, 1, 2, 3, 4]) {
      const close = ramp([0, 0], [0, 1], frames).map(
        (_, k, a) => [20 + 140 * Math.max(0, (k + 1 - lag) / a.length), (k + 1) / a.length] as [number, number]
      );
      assert.deepEqual(play([...hold(20, 0.05, 20), ...close, ...hold(160, 1, 60)]), [], `${frames}f lag ${lag}`);
    }
  }
});

test('squeezing the whole hand shut around a loose grip does not fire', () => {
  assert.deepEqual(play([...hold(25, 0.55, 30), ...ramp([25, 0.55], [160, 1], 5), ...hold(160, 1, 30)]), []);
});

test('curling only the other fingers does not fire', () => {
  assert.deepEqual(play([...hold(25, 0.6, 30), ...ramp([25, 0.6], [32, 1], 20), ...hold(32, 1, 30), ...ramp([32, 1], [25, 0.6], 20)]), []);
});

test('opening the hand while holding the trigger releases it', () => {
  assert.deepEqual(play([...hold(25, 1, 20), ...hold(90, 1, 5), ...hold(90, 0.1, 5)]), ['pull', 'release']);
});

test('index angles do not change when the whole hand moves, turns or comes closer', () => {
  const hand = makeHand(GUN, 'Right', INDEX_STRAIGHT);
  const base = indexAngles(hand.points, 1);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.7, -1.1, 2));
  const moved = hand.points.map((p) => p.clone().multiplyScalar(1.4).applyQuaternion(q).add(new THREE.Vector3(0.2, 0.1, -0.4)));
  const after = indexAngles(moved, 1);
  for (const k of ['knuckle', 'middle', 'end', 'bend'] as const) assert.ok(Math.abs(base[k] - after[k]) < 1e-6, k);
  assert.ok(indexAngles(makeHand(GUN, 'Right').points, 1).bend - base.bend > 60);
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
  const points = FIST.map((p, i) => {
    const [x, y, z] = over[i] ?? p;
    return new THREE.Vector3(x, y, z * s).multiplyScalar(0.001).applyQuaternion(quaternion).add(position);
  });
  return {
    detected: true, confidence: 1, handedness: side, handednessConfidence: 1, foreshortened: false, capturedAt: 0,
    velocity: new THREE.Vector3(), angularVelocity: new THREE.Vector3(), scale: 1, gesture: 'none',
    position, quaternion,
    points,
    index: { ...indexAngles(points, s), visibility: 1, noise: 0 },
    gripCurl: gripCurlOf(points),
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

test('trigger: a finger that hides itself for a moment while folding still fires, once, when seen again', () => {
  const run = (gapFrames: number, from: number) => {
    const t = new TriggerDetector();
    const shots: string[] = [];
    const step = (bend: number, visible = true) => {
      const e = t.update({ bend, visible, gripCurl: 1, gripClosed: true, moving: false }, DT);
      if (e === 'pull') shots.push(visible ? 'seen' : 'hidden');
    };
    for (let i = 0; i < 20; i++) step(20);
    step(20 + from);
    for (let i = 0; i < gapFrames; i++) step(20, false);
    for (let i = 0; i < 6; i++) step(70);
    return shots;
  };
  assert.deepEqual(run(2, 24), ['seen'], 'short gap in a pull under way');
  assert.deepEqual(run(8, 24), [], 'long gap: start again');
  assert.deepEqual(run(2, 5), [], 'hidden before the pull began: no guessing');
});

test('trigger: more jitter needs a longer pull, and a finger too jittery to read never fires', () => {
  const shots = (noise: number, extra: number) => {
    const t = new TriggerDetector();
    let n = 0;
    for (let i = 0; i < 40; i++) {
      const bend = i < 20 ? 20 : 20 + extra * Math.min(1, (i - 20) / 4);
      if (t.update({ bend, visible: true, gripCurl: 1, gripClosed: true, moving: false, noise }, DT) === 'pull') n++;
    }
    return n;
  };
  const { quiet, loud, extraBreakDeg } = AR_CONFIG.gestures.trigger.noise;
  const { breakDeg } = AR_CONFIG.gestures.trigger;
  assert.equal(shots(quiet, breakDeg + 1), 1);
  assert.equal(shots(loud, breakDeg + 1), 0);
  assert.equal(shots(loud, breakDeg + extraBreakDeg + 1), 1);
});

test('bend jitter: measures jitter, not a smooth pull', () => {
  const { gauss } = randomSource(3);
  const measure = (bend: (i: number) => number) => {
    const n = new BendNoise();
    const values = Array.from({ length: 300 }, (_, i) => n.update(bend(i), 33));
    const later = values.slice(60);
    return { average: later.reduce((a, b) => a + b, 0) / later.length, peak: Math.max(...values) };
  };
  const still = measure(() => 20 + 4 * gauss()).average;
  assert.ok(still > 3 && still < 5, `4 degrees measured as ${still.toFixed(1)}`);
  const pull = measure((i) => 20 + 45 * Math.min(1, Math.max(0, (i - 60) / 5))).peak;
  assert.ok(pull < AR_CONFIG.gestures.trigger.noise.quiet, `a clean pull read as ${pull.toFixed(1)}`);
});

test('trigger hand: a far finger that is too unclear never fires and asks to move closer; near, it does not', () => {
  const play = (z: number, noise: number, visibility: number) => {
    const hand = new TriggerHand();
    const readout = emptyTriggerReadout();
    let shots = 0;
    let first = Infinity;
    for (let i = 0; i < 60; i++) {
      const gun = {
        position: new THREE.Vector3(0, 0, -z),
        velocity: new THREE.Vector3(),
        angularVelocity: new THREE.Vector3(),
        gripCurl: 1,
        index: { knuckle: 0, middle: 0, end: 0, bend: i % 30 < 20 ? 20 : 80, visibility, noise },
      } as unknown as HandTransform;
      if (hand.update(gun, readout, DT) === 'pull') shots++;
      if (readout.moveCloser) first = Math.min(first, i * DT);
    }
    return { shots, first, advice: readout.moveCloser };
  };
  const { loud } = G.trigger.noise;
  assert.equal(play(2.5, 0, 1).shots, 2, 'far but clear');
  for (const [noise, visibility] of [[loud, 1], [0, 0.1]]) {
    const far = play(2.5, noise, visibility);
    assert.equal(far.shots, 0);
    assert.ok(far.advice && far.first >= G.indexVisible.adviseAfterMs - DT, `after ${far.first} ms`);
  }
  assert.deepEqual([play(0.5, 0, 0.1).shots, play(0.5, 0, 0.1).advice], [0, false], 'near: simply hidden');
});
