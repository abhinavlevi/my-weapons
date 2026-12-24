import { createLandmarker, type DetectorInfo } from '@/lib/detectorCore';
import type { HandDetection } from '@/lib/handTracking';
import { type LookAt, RegionDetector } from '@/lib/regionDetector';

export type ToWorker =
  | { type: 'init'; origin: string }
  | { type: 'frame'; frame: VideoFrame | ImageBitmap; timestamp: number; lookAt: LookAt };

export type FromWorker =
  | { type: 'ready'; info: DetectorInfo }
  | { type: 'failed'; message: string }
  | { type: 'result'; hands: HandDetection[]; zoomed: boolean; detectMs: number };

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<ToWorker>) => void) | null;
  postMessage(message: FromWorker): void;
};

let detector: RegionDetector | null = null;

scope.onmessage = async ({ data }) => {
  if (data.type === 'init') {
    try {
      const made = await createLandmarker(data.origin);
      detector = new RegionDetector(made.landmarker);
      scope.postMessage({ type: 'ready', info: made.info });
    } catch (err) {
      scope.postMessage({ type: 'failed', message: err instanceof Error ? err.message : String(err) });
    }
    return;
  }
  const start = performance.now();
  let found: { hands: HandDetection[]; zoomed: boolean } = { hands: [], zoomed: false };
  try {
    if (detector) found = detector.detect(data.frame, data.timestamp, data.lookAt);
  } finally {
    data.frame.close();
    scope.postMessage({ type: 'result', ...found, detectMs: performance.now() - start });
  }
};
