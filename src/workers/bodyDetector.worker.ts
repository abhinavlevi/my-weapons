import type { PoseLandmarker } from '@mediapipe/tasks-vision';
import { AR_CONFIG } from '@/config/arConfig';
import { type BodyDetection, toBody } from '@/lib/bodyPose';

export type ToBodyWorker =
  | { type: 'init'; origin: string }
  | { type: 'frame'; frame: VideoFrame | ImageBitmap; timestamp: number };

export type FromBodyWorker =
  | { type: 'ready'; delegate: string }
  | { type: 'failed'; message: string }
  | { type: 'result'; body: BodyDetection | null; detectMs: number };

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<ToBodyWorker>) => void) | null;
  postMessage(message: FromBodyWorker): void;
};

let landmarker: PoseLandmarker | null = null;

async function load(origin: string): Promise<string> {
  const vision = await import('@mediapipe/tasks-vision');
  const fileset = await vision.FilesetResolver.forVisionTasks(`${origin}/mediapipe/wasm`);
  const make = (delegate: 'GPU' | 'CPU') =>
    vision.PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: AR_CONFIG.body.model, delegate },
      canvas: new OffscreenCanvas(1, 1),
      runningMode: 'VIDEO',
      numPoses: 1,
      outputSegmentationMasks: false,
    });
  try {
    landmarker = await make('GPU');
    return 'GPU';
  } catch {
    landmarker = await make('CPU');
    return 'CPU';
  }
}

scope.onmessage = async ({ data }) => {
  if (data.type === 'init') {
    try {
      scope.postMessage({ type: 'ready', delegate: await load(data.origin) });
    } catch (err) {
      scope.postMessage({ type: 'failed', message: err instanceof Error ? err.message : String(err) });
    }
    return;
  }
  const start = performance.now();
  let body: BodyDetection | null = null;
  try {
    const r = landmarker?.detectForVideo(data.frame, data.timestamp);
    if (r?.landmarks[0] && r.worldLandmarks[0]) body = toBody(r.landmarks[0], r.worldLandmarks[0]);
  } finally {
    data.frame.close();
    scope.postMessage({ type: 'result', body, detectMs: performance.now() - start });
  }
};
