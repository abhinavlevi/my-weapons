import type { HandLandmarker } from '@mediapipe/tasks-vision';
import { AR_CONFIG } from '@/config/arConfig';
import { toDetections } from './detectorCore';
import type { HandDetection } from './handTracking';

/** A place on the picture, 0..1, where the second hand is expected */
export type LookAt = { x: number; y: number } | null;

/** Square part of the camera picture, in pixels */
export interface Region {
  x: number;
  y: number;
  side: number;
}

/** Palm length in pixels, whichever way the hand is turned. */
export function palmPixels(hand: HandDetection, width: number, height: number): number {
  const span = (a: number, b: number) =>
    Math.hypot(
      (hand.landmarks[a].x - hand.landmarks[b].x) * width,
      (hand.landmarks[a].y - hand.landmarks[b].y) * height
    );
  return Math.max(span(0, 9), span(5, 17) * 1.4);
}

const clampTo = (r: Region, width: number, height: number): Region => {
  const side = Math.round(Math.min(r.side, width, height));
  return {
    side,
    x: Math.round(Math.min(Math.max(r.x, 0), width - side)),
    y: Math.round(Math.min(Math.max(r.y, 0), height - side)),
  };
};

/** Landmarks measured inside a region, as fractions of the whole picture. */
export function toFullPicture(
  hands: HandDetection[],
  r: Region,
  width: number,
  height: number
): HandDetection[] {
  return hands.map((h) => ({
    ...h,
    landmarks: h.landmarks.map((p) => ({
      ...p,
      x: (r.x + p.x * r.side) / width,
      y: (r.y + p.y * r.side) / height,
      // Depth is scaled like x
      z: (p.z * r.side) / width,
    })),
  }));
}

const covers = (r: Region, p: { x: number; y: number }, margin: number, width: number, height: number) =>
  (p.x > r.x + margin || r.x <= 0) &&
  (p.x < r.x + r.side - margin || r.x + r.side >= width) &&
  (p.y > r.y + margin || r.y <= 0) &&
  (p.y < r.y + r.side - margin || r.y + r.side >= height);

/**
 * Where to look in the next frame: null = the whole picture.
 * MediaPipe first finds palms in a tiny copy of its input, so a far hand vanishes in it. Cropping
 * keeps the hand large. The crop stays put while the hand is well inside, as moving it makes
 * MediaPipe find the hand again.
 */
export function followRegion(
  hands: HandDetection[],
  current: Region | null,
  width: number,
  height: number,
  lookAt: LookAt = null
): Region | null {
  const c = AR_CONFIG.farHand;
  const palm = Math.max(...hands.map((h) => palmPixels(h, width, height)));
  if (palm / width > (current ? c.offSize : c.onSize)) return null;
  const xs = hands.map((h) => h.landmarks[9].x * width);
  const ys = hands.map((h) => h.landmarks[9].y * height);
  let side = Math.max(palm * c.palmsAcross, c.minSide * height);
  // Only one hand so far: a crop around it would cut off the place where the other one goes
  const spot =
    lookAt && hands.length === 1
      ? { x: Math.min(Math.max(lookAt.x, 0), 1) * width, y: Math.min(Math.max(lookAt.y, 0), 1) * height }
      : null;
  if (spot) side = Math.max(side, Math.max(Math.abs(spot.x - xs[0]), Math.abs(spot.y - ys[0])) + palm * c.reachPalms);
  if (current) {
    const margin = c.margin * current.side;
    // Near the picture's own edge the crop cannot move further, so that does not count
    const inside =
      xs.every((x) => (x > current.x + margin || current.x <= 0) &&
        (x < current.x + current.side - margin || current.x + current.side >= width)) &&
      ys.every((y) => (y > current.y + margin || current.y <= 0) &&
        (y < current.y + current.side - margin || current.y + current.side >= height)) &&
      (!spot || covers(current, spot, c.reachMargin * current.side, width, height));
    const ratio = side / current.side;
    if (inside && ratio < c.resizeAt && ratio > 1 / c.resizeAt) return current;
  }
  if (spot) {
    xs.push(spot.x);
    ys.push(spot.y);
  }
  const mid = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2;
  return clampTo({ x: mid(xs) - side / 2, y: mid(ys) - side / 2, side }, width, height);
}

/** Overlapping parts of the picture to search for a far hand, middle first. */
export function searchRegions(width: number, height: number): Region[] {
  const side = AR_CONFIG.farHand.searchSide * height;
  const columns = Math.max(2, Math.ceil(width / side + 0.35));
  const out: Region[] = [];
  for (const row of [0.5, 0, 1])
    for (let i = 0; i < columns; i++)
      out.push(
        clampTo({ x: ((width - side) * i) / (columns - 1), y: (height - side) * row, side }, width, height)
      );
  const off = (r: Region) => Math.abs(r.x + r.side / 2 - width / 2) + Math.abs(r.y + r.side / 2 - height / 2);
  return out.sort((a, b) => off(a) - off(b));
}

/** MediaPipe on the whole picture up close, and on a full-resolution crop when the hand is far. */
export class RegionDetector {
  region: Region | null = null;
  private lostAt: number | null = null;
  private searching = 0;
  private canvas: OffscreenCanvas | HTMLCanvasElement | null = null;
  private readonly landmarker: HandLandmarker;

  constructor(landmarker: HandLandmarker) {
    this.landmarker = landmarker;
  }

  detect(image: VideoFrame | ImageBitmap, timestamp: number, lookAt: LookAt = null): { hands: HandDetection[]; zoomed: boolean } {
    const width = 'displayWidth' in image ? image.displayWidth : image.width;
    const height = 'displayHeight' in image ? image.displayHeight : image.height;
    const region = this.region;
    let hands = toDetections(
      this.landmarker.detectForVideo(region ? this.crop(image, region) : image, timestamp)
    );
    if (region) hands = toFullPicture(hands, region, width, height);

    if (hands.length) {
      this.lostAt = null;
      this.region = followRegion(hands, region, width, height, lookAt);
    } else {
      this.region = this.nextSearch(region, timestamp, width, height);
    }
    return { hands, zoomed: region !== null };
  }

  private nextSearch(last: Region | null, now: number, width: number, height: number): Region | null {
    const c = AR_CONFIG.farHand;
    if (this.lostAt === null) {
      this.lostAt = now;
      this.searching = 0;
    }
    // Most losses are a frame or two: look again in the same place first
    if (now - this.lostAt < c.retryMs) return last;
    // Then every other frame is the whole picture, so a near hand is still found at once
    const step = this.searching++;
    if (step % 2 === 0) return null;
    const regions = searchRegions(width, height);
    return regions[((step - 1) / 2) % regions.length];
  }

  private crop(image: VideoFrame | ImageBitmap, r: Region) {
    const size = AR_CONFIG.farHand.cropPixels;
    this.canvas ??=
      typeof OffscreenCanvas !== 'undefined'
        ? new OffscreenCanvas(size, size)
        : Object.assign(document.createElement('canvas'), { width: size, height: size });
    const g = this.canvas.getContext('2d', { alpha: false }) as
      | OffscreenCanvasRenderingContext2D
      | CanvasRenderingContext2D;
    g.imageSmoothingQuality = 'high';
    g.drawImage(image, r.x, r.y, r.side, r.side, 0, 0, size, size);
    return this.canvas;
  }
}
