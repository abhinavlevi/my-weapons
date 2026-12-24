import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { AR_CONFIG } from '@/config/arConfig';
import { HandPipeline } from '@/lib/handPipeline';
import { videoIntrinsics } from '@/lib/handTracking';
import { endOnTrace } from './synthetic';

const K = videoIntrinsics(16 / 9);
const DEG = 180 / Math.PI;

for (const side of [1, -1] as const) {
  test(`${side === 1 ? 'right' : 'left'} hand aiming at the camera: no flips, no jumps, right hand kept`, () => {
    const errors: number[] = [];
    for (const seed of [11, 22, 33, 44, 55, 66]) {
      const pipeline = new HandPipeline();
      pipeline.preferred = side === 1 ? 'Right' : 'Left';
      let previous: { q: THREE.Quaternion; p: THREE.Vector3 } | null = null;
      let sawEndOn = false;
      for (const f of endOnTrace(K, side, seed)) {
        const gun = pipeline.process(f.hand ? [f.hand] : [], f.t + 1000, 16 / 9).gun;
        if (!gun) continue;
        assert.equal(gun.handedness, side === 1 ? 'Right' : 'Left');
        const want = f.truth.quaternion
          .clone()
          .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, side * AR_CONFIG.grip.yaw, 0)));
        const off = gun.quaternion.angleTo(want) * DEG;
        if (f.endOn) errors.push(off);
        assert.ok(off < 50, `seed ${seed} at ${f.t}: ${off.toFixed(0)}° off`);
        if (previous) {
          assert.ok(gun.quaternion.angleTo(previous.q) * DEG < 25, `seed ${seed} at ${f.t}: jumped`);
          assert.ok(gun.position.distanceTo(previous.p) < 0.06, `seed ${seed} at ${f.t}: moved`);
        }
        previous = { q: gun.quaternion, p: gun.position };
        sawEndOn ||= gun.foreshortened;
      }
      assert.ok(sawEndOn);
      assert.equal(previous && sawEndOn, true);
    }
    errors.sort((a, b) => a - b);
    assert.ok(errors[Math.floor(errors.length * 0.95)] < 22);
  });
}

test('a real, sustained change of pose is still followed', () => {
  const pipeline = new HandPipeline();
  const trace = endOnTrace(K, 1, 7).filter((f) => !f.endOn && f.hand);
  let t = 1000;
  for (const f of trace.slice(0, 20)) pipeline.process([f.hand!], (t += 33), 16 / 9);
  // Same hand, turned 90° in the picture between two frames
  const turned = trace[5].hand!;
  const rotate = (p: { x: number; y: number; z: number }, cx: number, cy: number, a: number) => ({
    ...p, visibility: 1, x: cx - (p.y - cy) / a, y: cy + (p.x - cx) * a,
  });
  const hand = {
    ...turned,
    landmarks: turned.landmarks.map((p) => rotate(p, 0.5, 0.5, 16 / 9)),
    worldLandmarks: turned.worldLandmarks!.map((p) => rotate(p, 0, 0, 1)),
  };
  let gun = null;
  for (let i = 0; i < 40; i++) gun = pipeline.process([hand], (t += 33), 16 / 9).gun;
  const barrel = new THREE.Vector3(1, 0, 0).applyQuaternion(gun!.quaternion);
  assert.ok(Math.abs(barrel.y) > 0.85, `barrel ${barrel.toArray()}`);
});
