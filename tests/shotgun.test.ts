import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { AR_CONFIG } from '@/config/arConfig';
import { SHOTGUN_CONFIG } from '@/weapons/shotgun/config';
import { alongHands, drooped } from '@/weapons/shotgun/aim';
import { PumpSlide } from '@/weapons/shotgun/gestures';
import { regrip } from '@/weapons/shared/hold';
import type { ShotgunLoop } from '@/weapons/shotgun/loop';
import { type HandsAt, simulate, type SimStep, track } from './shotgunSim';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const GRIP = V(-0.2, 0, -0.75);
/** Across the picture and a little toward the camera */
const AIM = V(1, 0.05, 0.25).normalize();
const PORT = SHOTGUN_CONFIG.points.loadingPort;
const FRONT = 0.383;

const at = (over: Partial<HandsAt>): HandsAt => ({
  grip: GRIP, barrel: AIM, other: GRIP.clone().addScaledVector(AIM, FRONT), closed: 1, pull: 0, ...over,
});
const onPump = (back: number, over: Partial<HandsAt> = {}) =>
  at({ other: GRIP.clone().addScaledVector(AIM, FRONT - back), ...over });
const all = (steps: SimStep[]) => steps.flatMap((s) => s.effects);
const count = (steps: SimStep[], e: string) => all(steps).filter((x) => x === e).length;
const SEEDS = [1, 2, 3, 4, 5, 6];

test('regrip: same grip changes nothing, other grips move only the prop', () => {
  const hand = simulate(() => at({}), 300)[5].trigger!;
  const same = regrip(hand, AR_CONFIG.grip);
  assert.ok(same.position.distanceTo(hand.position) < 1e-9);
  assert.ok(same.quaternion.angleTo(hand.quaternion) < 1e-6);
  const other = regrip(hand, SHOTGUN_CONFIG.grip);
  assert.equal(other.points, hand.points);
  assert.ok(Math.abs(other.quaternion.angleTo(hand.quaternion) - 0.45) < 0.02);
});

test('aim: line between the hands goes through grip and forend, roll comes from the trigger hand', () => {
  const [fx, fy] = SHOTGUN_CONFIG.points.forend;
  for (const roll of [0, 0.5, -0.8]) {
    const hand = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), roll);
    const line = V(0.3, 0.12, 0.1);
    const q = alongHands(line, hand);
    assert.ok(V(fx, fy, 0).applyQuaternion(q).angleTo(line) < 1e-6);
    const up = V(0, 1, 0).applyQuaternion(q);
    assert.ok(up.angleTo(V(0, 1, 0).applyQuaternion(hand)) < 0.5);
  }
});

test('droop: sinks toward the floor, never past straight down', () => {
  const y = (q: THREE.Quaternion) => V(1, 0, 0).applyQuaternion(q).y;
  assert.ok(Math.abs(y(drooped(new THREE.Quaternion(), 0.4)) + Math.sin(0.4)) < 1e-6);
  const down = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -1.5);
  assert.ok(y(drooped(down, 0.4)) > -1.0001);
});

test('pump slide: follows the hand, stops at both ends, ignores slow drift', () => {
  const s = new PumpSlide();
  const go = (reach: number, n = 12) => { for (let i = 0; i < n; i++) s.update(reach, 33); return s.position; };
  go(0.4);
  assert.ok(Math.abs(go(0.365) - 0.5) < 0.02);
  assert.equal(go(0.2), 1);
  assert.equal(go(0.5), 0);
  for (let i = 0; i < 60; i++) { s.update(0.5 - i * 0.0005, 33); s.settle(33); }
  assert.ok(s.position < 0.25, `drifted to ${s.position}`);
});

test('two noisy hands: grabs the pump, aims along the hands, steady roll', () => {
  for (const seed of SEEDS) {
    const steps = simulate(() => at({}), 3000, { seed });
    assert.ok(steps.find((s) => s.held)!.t < 900, `seed ${seed}`);
    const late = steps.filter((s) => s.t > 1500);
    const off = late.map((s) => s.aim.angleTo(AIM) * 57.3).sort((a, b) => a - b);
    assert.ok(off[Math.floor(off.length * 0.95)] < 6, `seed ${seed}: ${off.at(-1)}°`);
    for (let i = 1; i < late.length; i++)
      assert.ok(late[i].up.angleTo(late[i - 1].up) * 57.3 < 3, `seed ${seed}: roll jumped`);
    assert.deepEqual(all(steps), [], 'nothing happens on its own');
    assert.ok(late.every((s) => s.mode === 'ready'));
  }
});

test('one hand: barrel hangs, and pumping motions do nothing', () => {
  const steps = simulate(() => at({ other: null }), 1500);
  const drop = Math.asin(AIM.y) - Math.asin(steps.at(-1)!.aim.y);
  assert.ok(drop > 0.3, `dropped ${drop}`);
  // An open hand going back and forth along the barrel is not holding the pump
  const reach = track([500, 0], [800, 0.1], [1100, 0]);
  const waving = simulate((t) => onPump(reach(t), { closed: 0 }), 2000);
  assert.ok(waving.every((s) => !s.held && s.effects.length === 0));
});

for (const dropOther of [0, 0.15]) {
  test(`fire, pump, fire (${dropOther * 100}% of pump-hand frames lost)`, () => {
    for (const seed of SEEDS) {
      const pull = track([1500, 0], [1600, 1], [1800, 1], [1900, 0], [3500, 0], [3600, 1], [3800, 1], [3900, 0]);
      const back = track([2200, 0], [2450, 0.09], [2550, 0.09], [2850, 0]);
      const steps = simulate((t) => onPump(back(t), { pull: pull(t) }), 4500, { seed, dropOther });
      assert.deepEqual(
        all(steps),
        ['shot', 'pumpBack', 'spentEjected', 'pumpForward', 'shellChambered', 'shot'],
        `seed ${seed}`
      );
      const peak = Math.max(...steps.map((s) => s.pump));
      assert.ok(peak <= 1 && peak >= 0.88);
    }
  });
}

test('trigger does nothing after a shot until pumped; a half pump is not enough', () => {
  for (const seed of SEEDS) {
    const pull = track([1500, 0], [1600, 1], [1800, 1], [1900, 0], [2300, 0], [2400, 1], [2600, 1], [2700, 0], [4000, 0], [4100, 1], [4300, 1], [4400, 0]);
    const back = track([3000, 0], [3200, 0.036], [3300, 0.036], [3550, 0]);
    const steps = simulate((t) => onPump(back(t), { pull: pull(t) }), 5000, { seed });
    assert.deepEqual(all(steps), ['shot'], `seed ${seed}`);
    assert.equal(steps.at(-1)!.mode, 'spent');
  }
});

test('moving and turning the whole gun with both hands neither pumps nor fires', () => {
  for (const seed of SEEDS) {
    const steps = simulate((t) => {
      const s = t / 1000;
      const barrel = V(1, 0.05 + 0.3 * Math.sin(s * 2.1), 0.25 + 0.25 * Math.sin(s * 1.6)).normalize();
      const grip = GRIP.clone().add(V(0.05 * Math.sin(s * 2.7), 0.04 * Math.sin(s * 3.1), 0.06 * Math.sin(s * 1.3)));
      return { grip, barrel, other: grip.clone().addScaledVector(barrel, FRONT), closed: 1, pull: 0 };
    }, 7000, { seed });
    assert.deepEqual(all(steps), [], `seed ${seed}`);
    assert.ok(steps.filter((s) => s.t > 1500).every((s) => s.held), `seed ${seed}: let go`);
  }
});

/** Hand: forend, down to the bottom of the frame, up to the port, `shells` times, back to the forend. */
function loadScript(shells: number) {
  const low = V(-0.03, -0.24, -0.72);
  const cycle = 1500;
  return (t: number): HandsAt => {
    const q = new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0), drop(AIM));
    // Fingertips meet about 2 cm in front of the fist centre; aim those at the port
    const port = V(...PORT).applyQuaternion(q).add(GRIP).add(V(0, -0.02, 0));
    const pump = GRIP.clone().addScaledVector(AIM, FRONT);
    const k = Math.floor((t - 1200) / cycle);
    if (t < 1200) return at({ other: pump });
    const u = (t - 1200) % cycle;
    if (k >= shells) return at({ other: port.lerp(pump, Math.min(1, (t - 1200 - shells * cycle) / 500)) });
    const from = k === 0 ? pump : port.clone();
    const down = track([0, 0], [450, 1], [650, 1])(u);
    const up = track([650, 0], [1100, 1])(u);
    return at({ other: from.clone().lerp(low, down).lerp(port, up), closed: 1 });
  };
}
const drop = (aim: THREE.Vector3) =>
  V(1, 0, 0).applyQuaternion(
    drooped(new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0), aim), SHOTGUN_CONFIG.aim.droop)
  );
const holding = (tube: number, chamber: 'live' | 'empty') => (loop: ShotgunLoop) => {
  loop.state = { ...loop.state, tube, chamber };
};

test('reload by hand: one shell per trip, then back on the pump and fire', () => {
  for (const seed of SEEDS) {
    const script = loadScript(2);
    const steps = simulate((t) => {
      const h = script(t);
      if (t < 5200) return h;
      const back = track([5400, 0], [5650, 0.09], [5750, 0.09], [6050, 0])(t);
      const pull = track([6700, 0], [6800, 1], [7000, 1], [7100, 0])(t);
      return onPump(back, { pull });
    }, 7600, { seed, setup: holding(0, 'empty') });
    assert.deepEqual(
      all(steps),
      ['shellLoaded', 'shellLoaded', 'pumpBack', 'pumpForward', 'shellChambered', 'shot'],
      `seed ${seed}`
    );
    assert.equal(steps.at(-1)!.tube, 1);
  }
});

test('low in the frame: a hand on the hanging forend grabs it, a hand well beside it takes a shell', () => {
  for (const seed of SEEDS) {
    const grip = V(-0.2, -0.06, -0.75);
    const hanging = grip.clone().addScaledVector(drop(AIM), FRONT);
    assert.ok(-hanging.y / (-hanging.z * Math.tan((21 * Math.PI) / 180)) > 0.55, 'scene is set up low enough');
    const on = simulate((t) => at({ grip, other: t < 600 ? null : hanging }), 2200, { seed, setup: holding(2, 'live') });
    assert.ok(on.find((s) => s.held)!.t < 1200, `seed ${seed}: did not grab`);
    const below = hanging.clone().add(V(-0.12, -0.08, 0));
    const beside = simulate((t) => at({ grip, other: t < 600 ? null : below }), 2200, { seed, setup: holding(2, 'live') });
    assert.ok(beside.every((s) => !s.held), `seed ${seed}: grabbed the pump`);
    assert.ok(beside.at(-1)!.shell, `seed ${seed}: no shell`);
    assert.deepEqual(all(beside), []);
  }
});

test('a gun held level, low in the frame, can still be gripped with both hands', () => {
  for (const seed of SEEDS) {
    const grip = V(-0.2, -0.2, -0.75);
    const steps = simulate(() => at({ grip, other: grip.clone().addScaledVector(AIM, FRONT) }), 2500, { seed });
    assert.ok(steps.at(-1)!.held, `seed ${seed}`);
    assert.deepEqual(all(steps), []);
  }
});

test('a full tube refuses a shell, once per try', () => {
  for (const seed of SEEDS) {
    const steps = simulate(loadScript(1), 2700, { seed, setup: holding(5, 'live') });
    assert.equal(count(steps, 'tubeFull'), 1, `seed ${seed}`);
    assert.equal(count(steps, 'shellLoaded'), 0);
    assert.equal(steps.at(-1)!.tube, 5);
  }
});
