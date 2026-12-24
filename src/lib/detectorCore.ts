import type { HandLandmarker, HandLandmarkerResult } from '@mediapipe/tasks-vision';
import type { HandDetection } from './handTracking';

const MODEL_ASSET_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export interface DetectorInfo {
  delegate: 'GPU' | 'CPU';
  /** Graphics chip the detector really runs on; "SwiftShader" would mean software */
  renderer: string;
}

/** Load MediaPipe. Runs unchanged in a worker or, as a fallback, on the page. */
export async function createLandmarker(
  origin: string
): Promise<{ landmarker: HandLandmarker; info: DetectorInfo }> {
  const vision = await import('@mediapipe/tasks-vision');
  const inWorker = typeof document === 'undefined';
  const fileset = await vision.FilesetResolver.forVisionTasks(`${origin}/mediapipe/wasm`);
  const canvas = inWorker ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
  const make = (delegate: 'GPU' | 'CPU') =>
    vision.HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL_ASSET_URL, delegate },
      canvas,
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.5,
      minHandPresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  let landmarker: HandLandmarker;
  let delegate: DetectorInfo['delegate'] = 'GPU';
  try {
    landmarker = await make('GPU');
  } catch {
    delegate = 'CPU';
    landmarker = await make('CPU');
  }
  const gl = canvas.getContext('webgl2') as WebGL2RenderingContext | null;
  const ext = gl?.getExtension('WEBGL_debug_renderer_info');
  const renderer = gl ? String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : '';
  return { landmarker, info: { delegate, renderer } };
}

export function toDetections(result: HandLandmarkerResult): HandDetection[] {
  return (result.landmarks ?? []).map((landmarks, i) => ({
    landmarks,
    worldLandmarks: result.worldLandmarks?.[i],
    label: result.handednesses?.[i]?.[0]?.categoryName === 'Left' ? 'Left' : 'Right',
    score: result.handednesses?.[i]?.[0]?.score ?? 0,
  }));
}
