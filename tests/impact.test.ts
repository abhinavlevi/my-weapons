import assert from 'node:assert/strict';
import test from 'node:test';
import { SHOTGUN_CONFIG } from '../src/weapons/shotgun/config';
import { PumpSlide } from '../src/weapons/shotgun/gestures';
import { ShotImpact } from '../src/weapons/shotgun/impact';
import { fallTime, pumpVoice } from '../src/weapons/shotgun/sounds';

test('impact: kick, flash, light and shake are all there on the frame that fires, and none before', () => {
  const i = new ShotImpact();
  assert.deepEqual([i.kick(1000), i.flash(1000), i.light(1000), i.shake(1000).level], [0, 0, 0, 0]);
  i.fire(1000, 1, 0.3);
  assert.ok(i.kick(1000) > 0.3, `kick ${i.kick(1000).toFixed(2)}`);
  assert.equal(i.flash(1000), 1);
  assert.equal(i.light(1000), 1);
  assert.equal(i.shake(1000).level, 1);
});

test('impact: recoil peaks within 70 ms and takes several times longer to settle', () => {
  const i = new ShotImpact();
  i.fire(0, 1, 0);
  let peakAt = 0;
  for (let t = 0; t < 1500; t++) if (i.kick(t) > i.kick(peakAt)) peakAt = t;
  const peak = i.kick(peakAt);
  let settled = peakAt;
  while (i.kick(settled) > peak * 0.1) settled++;
  assert.ok(peakAt < 70 && peak > 0.7, `peak ${peak.toFixed(2)} at ${peakAt} ms`);
  assert.ok(settled > 350 && settled < 800, `settled at ${settled} ms`);
  assert.equal(i.shake(400).level, 0);
  assert.equal(i.flash(150), 0);
});

test('impact: firing again mid-recoil never makes the gun drop', () => {
  const i = new ShotImpact();
  i.fire(0, 1, 0);
  const before = i.kick(80);
  i.fire(80, 0.6, 0);
  assert.ok(i.kick(80) >= before - 1e-9);
});

/** Pull the forend fully back in `ms`, sampled at 30 fps. */
function stroke(ms: number) {
  const s = new PumpSlide();
  const { pumpTravel } = SHOTGUN_CONFIG.action;
  for (let t = 0; t < ms + 100; t += 33)
    s.update(0.35 - pumpTravel * Math.min(1, t / ms), 33);
  return s.strokeSpeed;
}

test('pump sound follows the hand: a faster stroke is measured faster, and sounds louder and higher', () => {
  const [slow, fast] = [stroke(600), stroke(150)];
  assert.ok(fast > slow * 2, `slow ${slow.toFixed(1)}, fast ${fast.toFixed(1)} strokes/s`);
  assert.ok(pumpVoice(fast).gain > pumpVoice(slow).gain * 1.3);
  assert.ok(pumpVoice(fast).rate > pumpVoice(slow).rate);
  assert.ok(pumpVoice(-3).gain === pumpVoice(3).gain);
});

test('shell is heard when it lands', () => {
  assert.ok(Math.abs(fallTime(0, 4.9) - 1) < 1e-9);
  assert.ok(fallTime(1.25, 1.1) > 0.5 && fallTime(1.25, 1.1) < 0.75);
});
