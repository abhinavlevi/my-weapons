import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import type { Vector3 } from 'three';
import type { GestureType } from '@/types/ar';

function dist3(a: NormalizedLandmark, b: NormalizedLandmark): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = (a.z ?? 0) - (b.z ?? 0);
  return Math.hypot(dx, dy, dz);
}

export function classifyGesture(
  landmarks: NormalizedLandmark[],
  handsCount: number
): GestureType {
  if (!landmarks || landmarks.length < 21) return 'none';
  if (handsCount >= 2) return 'two-hands';

  const wrist = landmarks[0];
  const palmRef = Math.max(0.05, dist3(wrist, landmarks[9]));

  // Check pinch (thumb tip 4 to index tip 8)
  const pinchDist = dist3(landmarks[4], landmarks[8]) / palmRef;
  if (pinchDist < 0.34) {
    return 'pinch';
  }

  // Check finger extension (tip further from wrist than PIP joint)
  const fingerPairs: [number, number][] = [
    [8, 6],   // index
    [12, 10], // middle
    [16, 14], // ring
    [20, 18], // pinky
  ];

  let extendedCount = 0;
  for (const [tipIdx, pipIdx] of fingerPairs) {
    if (dist3(wrist, landmarks[tipIdx]) > dist3(wrist, landmarks[pipIdx]) * 1.1) {
      extendedCount++;
    }
  }

  if (extendedCount >= 4) {
    return 'open-palm';
  }

  if (extendedCount <= 1) {
    return 'grip';
  }

  return 'none';
}

/** How curled a finger is, from its 3D joint bend: 0 = straight, 1 = fully curled. */
export function fingerCurl(points: Vector3[], knuckle: 5 | 9 | 13 | 17): number {
  if (points.length < 21) return 0;
  const [a, b, c, d] = [0, 1, 2, 3].map((k) => points[knuckle + k]);
  const base = b.clone().sub(a);
  const mid = c.clone().sub(b);
  const tip = d.clone().sub(c);
  const bend = base.angleTo(mid) + mid.angleTo(tip);
  return Math.min(1, Math.max(0, (bend - 0.35) / 2.2));
}
