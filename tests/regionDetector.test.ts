import assert from 'node:assert/strict';
import test from 'node:test';
import type { HandLandmarker } from '@mediapipe/tasks-vision';
import { AR_CONFIG } from '../src/config/arConfig';
import type { HandDetection } from '../src/lib/handTracking';
import { followRegion, palmPixels, RegionDetector, searchRegions, toFullPicture } from '../src/lib/regionDetector';

const W = 1280;
const H = 720;

/** A hand whose palm is `size` of the picture width, centred at x, y (fractions). */
function handAt(x: number, y: number, size: number): HandDetection {
  const landmarks = Array.from({ length: 21 }, () => ({ x, y, z: 0, visibility: 1 }));
  landmarks[0] = { x, y: y + (size * W) / H, z: 0.01, visibility: 1 };
  return { landmarks, worldLandmarks: undefined, label: 'Right', score: 0.9 };
}

test('crop: landmarks come back to the same place, size and depth in the whole picture', () => {
  const r = { x: 300, y: 200, side: 320 };
  const [h] = toFullPicture(
    [{ ...handAt(0, 0, 0.1), landmarks: [{ x: 0.5, y: 0.25, z: 0.1, visibility: 1 }] }], r, W, H
  );
  assert.ok(Math.abs(h.landmarks[0].x * W - 460) < 1e-6);
  assert.ok(Math.abs(h.landmarks[0].y * H - 280) < 1e-6);
  assert.ok(Math.abs(h.landmarks[0].z * W - 32) < 1e-6);
});

test('crop: near hands use the whole picture, far hands a crop, with hysteresis between', () => {
  const { onSize, offSize } = AR_CONFIG.farHand;
  assert.equal(followRegion([handAt(0.5, 0.5, offSize * 1.05)], null, W, H), null);
  const between = [handAt(0.5, 0.5, (onSize + offSize) / 2)];
  assert.equal(followRegion(between, null, W, H), null);
  const crop = followRegion([handAt(0.5, 0.5, onSize * 0.9)], null, W, H);
  assert.ok(crop);
  assert.ok(followRegion(between, crop, W, H), 'stays zoomed in');
  assert.equal(followRegion([handAt(0.5, 0.5, offSize * 1.05)], crop, W, H), null);
});

test('crop: holds still for a hand moving inside it, follows one near its edge, stays in the picture', () => {
  const crop = followRegion([handAt(0.5, 0.5, 0.03)], null, W, H)!;
  assert.equal(followRegion([handAt(0.51, 0.5, 0.03)], crop, W, H), crop);
  const moved = followRegion([handAt(0.5 + (0.45 * crop.side) / W, 0.5, 0.03)], crop, W, H)!;
  assert.ok(moved.x > crop.x);
  const corner = followRegion([handAt(0.99, 0.98, 0.03)], null, W, H)!;
  assert.ok(corner.x + corner.side <= W && corner.y + corner.side <= H);
  assert.equal(followRegion([handAt(0.99, 0.95, 0.03)], corner, W, H), corner, 'no jumping about at the edge');
});

test('crop: two far hands fit in one crop', () => {
  const hands = [handAt(0.45, 0.5, 0.035), handAt(0.55, 0.45, 0.035)];
  const r = followRegion(hands, null, W, H)!;
  for (const h of hands) {
    const p = h.landmarks[9];
    assert.ok(p.x * W > r.x && p.x * W < r.x + r.side && p.y * H > r.y && p.y * H < r.y + r.side);
  }
});

test('crop: with one far hand on a long gun, the place for the other hand is inside too', () => {
  const inside = (r: { x: number; y: number; side: number }, x: number, y: number) =>
    x * W > r.x + 20 && x * W < r.x + r.side - 20 && y * H > r.y && y * H < r.y + r.side;
  for (const palm of [0.03, 0.045, 0.06]) {
    // The forend is about 4.2 palms from the grip
    const hand = handAt(0.5, 0.5, palm);
    const forend = { x: 0.5 - 4.2 * palm, y: 0.55 };
    const r = followRegion([hand], null, W, H, forend)!;
    assert.ok(inside(r, forend.x - 1.2 * palm, forend.y), `room around the forend at ${palm}`);
    assert.ok(inside(r, 0.5 + 1.2 * palm, 0.5), `room around the hand at ${palm}`);
    assert.equal(followRegion([hand], r, W, H, { x: forend.x + 0.005, y: 0.56 }), r, 'holds still');
    assert.deepEqual(followRegion([hand], null, W, H, null), followRegion([hand], null, W, H), 'pistol unchanged');
  }
});

test('search: covers the picture, and every other look is the whole picture', () => {
  const regions = searchRegions(W, H);
  for (let x = 8; x < W; x += 16)
    for (let y = 8; y < H; y += 16)
      assert.ok(regions.some((r) => x >= r.x && x <= r.x + r.side && y >= r.y && y <= r.y + r.side), `${x},${y}`);

  const sizes: number[] = [];
  const canvas = { getContext: () => ({ drawImage: (...a: number[]) => sizes.push(a[3]) }) };
  Object.assign(globalThis, { OffscreenCanvas: function () { return canvas; } });
  const whole: boolean[] = [];
  const fake = {
    detectForVideo: (image: unknown) => {
      whole.push(image !== canvas);
      return { landmarks: [], worldLandmarks: [], handednesses: [] };
    },
  } as unknown as HandLandmarker;
  const d = new RegionDetector(fake);
  const frame = { width: W, height: H } as ImageBitmap;
  for (let t = 0; t < 2000; t += 33) d.detect(frame, t);
  const late = whole.slice(15);
  assert.ok(late.every((w, i) => i === 0 || w !== late[i - 1]), 'alternates');
  assert.ok(palmPixels(handAt(0.5, 0.5, 0.05), W, H) > 63);
});
