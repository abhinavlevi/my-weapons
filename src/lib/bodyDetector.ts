import type { FromBodyWorker, ToBodyWorker } from '@/workers/bodyDetector.worker';
import type { BodyDetection } from './bodyPose';
import type { CameraFrame } from './handDetector';

export interface BodyResult {
  body: BodyDetection | null;
  capturedAt: number;
  detectMs: number;
}

/**
 * Shoulder tracking in a worker of its own, a few times a second. If it cannot run, the gun is
 * simply held by the hands, so it never falls back to the page's main thread.
 */
export class BodyDetector {
  state: 'loading' | 'ready' | 'unavailable' = 'loading';
  detectMs = 0;
  /** Readings per second, smoothed */
  rate = 0;
  private worker: Worker | null = null;
  private busySince: number | null = null;
  private capturedAt = 0;
  private startedAt = -Infinity;
  private lastTimestamp = 0;
  private lastResultAt = 0;
  private readonly onResult: (r: BodyResult) => void;

  constructor(onResult: (r: BodyResult) => void) {
    this.onResult = onResult;
    if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') {
      this.state = 'unavailable';
      return;
    }
    this.worker = new Worker(new URL('../workers/bodyDetector.worker.ts', import.meta.url), { type: 'module' });
    const fail = (why: string) => {
      console.warn('Shoulder tracking unavailable, the shotgun will be held by the hands only:', why);
      this.state = 'unavailable';
      this.worker?.terminate();
      this.worker = null;
    };
    this.worker.onerror = (e) => fail(e.message || 'worker failed to load');
    this.worker.onmessage = ({ data }: MessageEvent<FromBodyWorker>) => {
      if (data.type === 'ready') this.state = 'ready';
      else if (data.type === 'failed') fail(data.message);
      else {
        const now = performance.now();
        this.busySince = null;
        this.detectMs += (data.detectMs - this.detectMs) * (this.detectMs ? 0.2 : 1);
        const gap = now - this.lastResultAt;
        this.rate = gap > 2000 ? 0 : this.rate + (1000 / gap - this.rate) * 0.2;
        this.lastResultAt = now;
        this.onResult({ body: data.body, capturedAt: this.capturedAt, detectMs: data.detectMs });
      }
    };
    this.worker.postMessage({ type: 'init', origin: location.origin } satisfies ToBodyWorker);
  }

  /** Looks at this frame if it is free and `everyMs` has passed. Does not take the frame over. */
  offer(frame: CameraFrame, everyMs: number) {
    const now = performance.now();
    if (this.state !== 'ready' || this.busySince !== null || now - this.startedAt < everyMs) return;
    if (!('clone' in frame.image)) return;
    this.busySince = this.startedAt = now;
    this.capturedAt = frame.capturedAt;
    const timestamp = (this.lastTimestamp = Math.max(frame.capturedAt, this.lastTimestamp + 1));
    const copy = frame.image.clone();
    this.worker?.postMessage({ type: 'frame', frame: copy, timestamp } satisfies ToBodyWorker, [copy]);
  }

  close() {
    this.worker?.terminate();
    this.worker = null;
    this.state = 'unavailable';
  }
}
