import type { FromWorker, ToWorker } from '@/workers/handDetector.worker';
import { createLandmarker, type DetectorInfo } from './detectorCore';
import type { HandDetection } from './handTracking';
import { type LookAt, RegionDetector } from './regionDetector';

export interface CameraFrame {
  /** The exact picture that is analysed; also what gets drawn on screen */
  image: VideoFrame | ImageBitmap;
  /** When the camera captured it, on the performance.now() clock */
  capturedAt: number;
  /** False if the browser gave no capture time, so capturedAt is the arrival time */
  captureKnown: boolean;
  receivedAt: number;
}

export interface DetectionResult {
  frame: CameraFrame;
  hands: HandDetection[];
  /** Analysed in a crop around a far hand */
  zoomed: boolean;
  detectMs: number;
}

const NOTHING: { hands: HandDetection[]; zoomed: boolean } = { hands: [], zoomed: false };

/**
 * Runs hand detection off the page's main thread.
 * One frame is analysed at a time and only the newest waits, so delay can never build up.
 */
export class HandDetector {
  info: DetectorInfo | null = null;
  inWorker = false;
  /** Frames replaced by a newer one before they could be analysed */
  skipped = 0;
  /** Where the second hand is expected, for a long gun held with one hand */
  lookAt: LookAt = null;

  private worker: Worker | null = null;
  private local: RegionDetector | null = null;
  private closeLocal = () => {};
  private active: CameraFrame | null = null;
  private waiting: CameraFrame | null = null;
  private lastTimestamp = 0;
  private closed = false;
  private readonly onResult: (r: DetectionResult) => void;

  constructor(onResult: (r: DetectionResult) => void) {
    this.onResult = onResult;
  }

  get ready() {
    return this.info !== null;
  }

  async start(): Promise<void> {
    try {
      this.info = await this.startWorker();
      this.inWorker = true;
    } catch (err) {
      this.worker?.terminate();
      this.worker = null;
      if (this.closed) return;
      console.warn('Hand detection worker unavailable, using the main thread:', err);
      const made = await createLandmarker(location.origin);
      if (this.closed) made.landmarker.close();
      else {
        this.local = new RegionDetector(made.landmarker);
        this.closeLocal = () => made.landmarker.close();
        this.info = made.info;
      }
    }
  }

  private startWorker(): Promise<DetectorInfo> {
    return new Promise((resolve, reject) => {
      if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined')
        return reject(new Error('not supported by this browser'));
      const worker = new Worker(new URL('../workers/handDetector.worker.ts', import.meta.url), {
        type: 'module',
      });
      this.worker = worker;
      worker.onerror = (e) => reject(new Error(e.message || 'worker failed to load'));
      worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
        if (data.type === 'ready') resolve(data.info);
        else if (data.type === 'failed') reject(new Error(data.message));
        else this.finish(data, data.detectMs);
      };
      worker.postMessage({ type: 'init', origin: location.origin } satisfies ToWorker);
    });
  }

  /** Takes ownership of the frame. */
  push(frame: CameraFrame) {
    if (this.closed || !this.ready) {
      frame.image.close();
      return;
    }
    if (this.active) {
      if (this.waiting) {
        this.waiting.image.close();
        this.skipped++;
      }
      this.waiting = frame;
      return;
    }
    this.analyse(frame);
  }

  private analyse(frame: CameraFrame) {
    this.active = frame;
    // MediaPipe requires strictly increasing timestamps
    const timestamp = Math.max(frame.capturedAt, this.lastTimestamp + 1);
    this.lastTimestamp = timestamp;
    if (this.worker) {
      const send = (copy: VideoFrame | ImageBitmap) =>
        this.worker?.postMessage({ type: 'frame', frame: copy, timestamp, lookAt: this.lookAt } satisfies ToWorker, [copy]);
      if ('clone' in frame.image) send(frame.image.clone());
      else void createImageBitmap(frame.image).then(send, () => this.finish(NOTHING, 0));
      return;
    }
    const start = performance.now();
    const found = this.local ? this.local.detect(frame.image, timestamp, this.lookAt) : NOTHING;
    this.finish(found, performance.now() - start);
  }

  private finish({ hands, zoomed }: typeof NOTHING, detectMs: number) {
    const frame = this.active;
    this.active = null;
    if (!frame) return;
    if (this.closed) {
      frame.image.close();
      return;
    }
    // Start on the next frame before drawing this one
    const next = this.waiting;
    this.waiting = null;
    if (next && this.worker) this.analyse(next);
    else if (next) setTimeout(() => (this.closed ? next.image.close() : this.push(next)), 0);
    this.onResult({ frame, hands, zoomed, detectMs });
    frame.image.close();
  }

  close() {
    this.closed = true;
    this.waiting?.image.close();
    this.active?.image.close();
    this.waiting = this.active = null;
    this.worker?.terminate();
    this.closeLocal();
  }
}

/** Copy the video's current picture without reading pixels back to the CPU. */
export async function grabFrame(
  video: HTMLVideoElement,
  meta: VideoFrameCallbackMetadata,
  receivedAt: number
): Promise<CameraFrame> {
  const captureKnown = typeof meta.captureTime === 'number' && meta.captureTime > 0;
  const image =
    typeof VideoFrame !== 'undefined'
      ? new VideoFrame(video, { timestamp: Math.round(receivedAt * 1000) })
      : await createImageBitmap(video);
  return { image, captureKnown, capturedAt: captureKnown ? meta.captureTime! : receivedAt, receivedAt };
}
