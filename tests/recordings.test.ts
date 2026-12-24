import test from 'node:test';
import assert from 'node:assert/strict';
import { bendIndex } from './synthetic';
import { listRecordings, loadRecording, replay } from './replay';

const DEG = 180 / Math.PI;

/**
 * Shots each recording must produce. Drop a new file into tests/recordings and add it here;
 * the smoothness checks below run on every file automatically.
 */
const SHOTS: Record<string, number> = {
  'photo-still.json': 0,
  'photo-move-index-straight.json': 0,
  'photo-fists.json': 0,
  'photo-flicks.json': 0,
  // The finger curls five times, but the fifth starts 68 ms before the recording ends, while the
  // jerk from swapping photos is still settling
  'photo-curls.json': 4,
};

for (const name of listRecordings()) {
  const steps = replay(loadRecording(name));

  test(`${name}: gun never flips`, () => {
    let previous: (typeof steps)[number] | null = null;
    for (const s of steps) {
      if (!s.gun) continue;
      if (previous?.gun && s.t - previous.t < 150)
        assert.ok(s.gun.quaternion.angleTo(previous.gun.quaternion) * DEG < 45, `at ${s.t} ms`);
      previous = s;
    }
  });

  if (name in SHOTS) {
    test(`${name}: ${SHOTS[name]} shots`, () => {
      const shots = steps.filter((s) => s.effects.includes('shot')).map((s) => s.t);
      assert.equal(shots.length, SHOTS[name], `fired at ${shots.join(', ')}`);
    });
  }
}

/** Pulls lasting 300 ms, one a second, reaching full bend in `rise` ms. */
const pulls = (rise: number) => (t: number) => {
  const u = (t % 1000) - 500;
  return t < 1000 ? 0 : Math.max(0, Math.min(1, u / rise, (300 + rise - u) / 100));
};

for (const rise of [60, 150, 250]) {
  test(`real landmarks, index bent on its own over ${rise} ms: one shot per pull`, () => {
    const recording = loadRecording('photo-still.json');
    const end = recording.frames.at(-1)!.t;
    const steps = replay(bendIndex(recording, pulls(rise)));
    const shots = steps.filter((s) => s.effects.includes('shot')).map((s) => s.t);
    const expected = Array.from({ length: 20 }, (_, i) => (i + 1) * 1000 + 500).filter((t) => t + 400 < end);
    assert.equal(shots.length, expected.length, `fired at ${shots.join(', ')}`);
    // Tied to the finger: during the pull, not after it
    const delays = shots.map((t, i) => t - expected[i]);
    assert.ok(Math.max(...delays) < rise + 150, `delays ${delays.join(', ')}`);
    console.log(`# pull over ${rise} ms: shot ${Math.round(delays.reduce((a, b) => a + b) / delays.length)} ms after the finger starts`);
  });
}

test('photo-curls.json: each shot follows its own curl promptly', () => {
  const steps = replay(loadRecording('photo-curls.json'));
  const curls = steps.filter(
    (s, i) => i > 0 && s.readout.indexJoints[1] > 60 && steps[i - 1].readout.indexJoints[1] <= 60
  );
  const shots = steps.filter((s) => s.effects.includes('shot')).map((s) => s.t);
  assert.equal(curls.length, 5);
  shots.forEach((t, i) => assert.ok(t >= curls[i].t && t - curls[i].t < 200, `shot at ${t}`));
});

// Recorded through the real hand detector with a simulated camera: one photo, only the index finger
// folding, 8 pulls. See the note inside each file.
for (const name of ['distance-pull-0.5m', 'distance-pull-1.5m-noisy', 'distance-pull-2.5m']) {
  test(`${name}: every pull fires exactly once`, () => {
    const shots = replay(loadRecording(`${name}.json`))
      .filter((s) => s.effects.includes('shot'))
      .map((s) => s.t);
    const hits = Array.from({ length: 8 }, (_, i) => 1200 + i * 1050).map(
      (start) => shots.filter((t) => t > start && t < start + 800).length
    );
    assert.deepEqual(hits, [1, 1, 1, 1, 1, 1, 1, 1]);
    assert.equal(shots.length, 8);
  });
}

test('distance-move-2.5m-noisy: a far hand moving about with a straight finger never fires', () => {
  const steps = replay(loadRecording('distance-move-2.5m-noisy.json'));
  assert.ok(steps.filter((s) => s.gun).length > 200);
  assert.equal(steps.filter((s) => s.effects.includes('shot')).length, 0);
});
