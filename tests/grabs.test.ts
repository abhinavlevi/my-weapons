import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { SHOTGUN_CONFIG } from '@/weapons/shotgun/config';
import { type GrabRecording, grabResults, replayShotgun } from './replayShotgun';
import { type HandsAt, simulate, type SimStep } from './shotgunSim';

/**
 * Drop recordings of failed grabs (debug panel, Record landmarks) into tests/recordings/shotgun:
 * every visit to the forend in them must end in a grab, at least 9 out of 10. Files named shells-* are about loading instead.
 */
const FOLDER = new URL('./recordings/shotgun/', import.meta.url);
const files = existsSync(FOLDER) ? readdirSync(FOLDER).filter((f) => f.endsWith('.json')) : [];
const load = (f: string): GrabRecording => JSON.parse(readFileSync(new URL(f, FOLDER), 'utf8'));

test('recordings: at least 9 of 10 grabs work the first time', () => {
  const tries = files.filter((f) => !f.startsWith('shells-')).flatMap((f) => grabResults(load(f)).map((r) => ({ f, ...r })));
  const seen = tries.filter((r) => r.seen);
  const missed = seen.filter((r) => !r.grabbed);
  console.log(`grabs: ${seen.length - missed.length} of ${seen.length}; hand never detected in ${tries.length - seen.length} more`);
  assert.ok(seen.length >= 10);
  assert.ok(missed.length <= seen.length / 10, missed.map((m) => `${m.f} at ${m.from} ms`).join(', '));
});

for (const f of files.filter((f) => f.startsWith('grab-')))
  test(`${f}: taking and leaving the forend never counts as a pump`, () => {
    const effects = replayShotgun(load(f)).flatMap((s) => s.effects);
    assert.deepEqual(effects.filter((e) => /pump|eject|chamber/i.test(e)), []);
  });

test('shells: taken low beside the hanging forend and pushed in, the pump stays free', () => {
  const steps = replayShotgun(load('shells-low.json'), 2);
  assert.ok(steps.every((s) => !s.held));
  assert.ok(steps.filter((s) => s.readout.holdingShell).length > 20);
  assert.deepEqual(steps.flatMap((s) => s.effects), ['shellLoaded', 'shellLoaded', 'shellLoaded']);
});

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const GRIP = V(-0.2, 0.05, -0.75);
const AIM = V(1, 0.05, 0.25).normalize();
const FRONT = SHOTGUN_CONFIG.points.forend[0];
const onForend = (off = V(0, 0, 0)) => GRIP.clone().addScaledVector(AIM, FRONT).add(off);
const at = (over: Partial<HandsAt>): HandsAt => ({ grip: GRIP, barrel: AIM, other: null, closed: 1, pull: 0, ...over });
const SEEDS = [1, 2, 3, 4, 5];
const firstHeld = (steps: SimStep[]) => steps.find((s) => s.held)?.t ?? Infinity;

test('grab: off by up to 8 cm on screen and 15 cm in depth, cupped or closed', () => {
  for (const seed of SEEDS)
    for (const off of [V(0, 0.08, 0), V(0, -0.08, 0), V(0.05, 0, 0.12), V(-0.05, 0, -0.15), V(0, 0.05, 0.1)])
      for (const closed of [0.45, 1]) {
        const steps = simulate((t) => at({ other: t < 600 ? null : onForend(off), closed }), 1500, { seed });
        assert.ok(firstHeld(steps) < 1000, `seed ${seed}, off ${off.toArray()}, closed ${closed}: ${firstHeld(steps)}`);
      }
});

test('grab: a flat hand, or one far away, does not take the forend', () => {
  for (const seed of SEEDS) {
    const flat = simulate((t) => at({ other: t < 600 ? null : onForend(), closed: 0 }), 2000, { seed });
    assert.ok(flat.every((s) => !s.held), `flat hand, seed ${seed}`);
    assert.ok(flat.some((s) => s.canGrab), 'but the forend lights up');
    const far = simulate((t) => at({ other: t < 600 ? null : onForend(V(0, 0.32, 0)) }), 2000, { seed });
    assert.ok(far.every((s) => !s.held && !s.canGrab), `far hand, seed ${seed}`);
  }
});

test('hold: survives a second of lost tracking and an opened hand, without a pump', () => {
  for (const seed of SEEDS) {
    const steps = simulate(
      (t) => at({
        other: t > 1500 && t < 2500 ? null : onForend(AIM.clone().multiplyScalar(t < 1500 ? 0 : -0.04)),
        closed: t > 3000 ? 0 : 1,
      }), 4000, { seed });
    assert.ok(steps.filter((s) => s.t > 1000).every((s) => s.held), `seed ${seed}`);
    assert.deepEqual(steps.flatMap((s) => s.effects), []);
  }
});

test('hold: ends soon after the hand clearly leaves, or has been gone for long', () => {
  for (const seed of SEEDS) {
    const down = (t: number) => onForend(V(0, -Math.min(0.3, Math.max(0, t - 1500) * 0.0012), 0));
    const left = simulate((t) => at({ other: down(t) }), 2600, { seed });
    assert.ok(left.find((s) => s.t > 1500 && !s.held)!.t < 2200, `seed ${seed}`);
    assert.deepEqual(left.flatMap((s) => s.effects), []);
    const gone = simulate((t) => at({ other: t < 1500 ? onForend() : null }), 3200, { seed });
    const off = gone.find((s) => s.t > 1500 && !s.held)!.t;
    assert.ok(off > 2400 && off < 3000, `${off}`);
  }
});
