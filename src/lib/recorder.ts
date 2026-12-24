import type { BodyDetection } from './bodyPose';
import type { HandDetection } from './handTracking';

/** One analysed camera frame. Joints are flattened [x, y, z, x, y, z, ...]. */
export interface RecordedFrame {
  /** Capture time in ms from the start of the recording */
  t: number;
  detectMs: number;
  hands: { label: 'Left' | 'Right'; score: number; image: number[]; world: number[] }[];
}

export interface Recording {
  version: 1;
  /** What the person was doing, typed into the file name or added by hand */
  note: string;
  videoAspect: number;
  preferred: 'Left' | 'Right';
  /** Which weapon was out; recordings without it are from the pistol */
  weapon?: 'pistol' | 'shotgun';
  frames: RecordedFrame[];
  /** Shoulder tracking, which runs slower than the hands */
  bodies?: { t: number; body: BodyDetection }[];
  /** What the app did live, for comparison with a replay */
  events: { t: number; name: string }[];
  /** Latency figures shown in the debug view during the recording */
  performance: Record<string, string | number>;
}

const round = (v: number, digits: number) => Number(v.toFixed(digits));

export function packHand(h: HandDetection): RecordedFrame['hands'][number] {
  const flat = (pts: { x: number; y: number; z: number }[]) =>
    pts.flatMap((p) => [round(p.x, 5), round(p.y, 5), round(p.z, 5)]);
  return {
    label: h.label,
    score: round(h.score, 3),
    image: flat(h.landmarks),
    world: flat(h.worldLandmarks ?? []),
  };
}

export function unpackHand(h: RecordedFrame['hands'][number]): HandDetection {
  const points = (a: number[]) =>
    Array.from({ length: a.length / 3 }, (_, i) => ({
      x: a[i * 3],
      y: a[i * 3 + 1],
      z: a[i * 3 + 2],
      visibility: 1,
    }));
  return {
    label: h.label,
    score: h.score,
    landmarks: points(h.image),
    worldLandmarks: h.world.length ? points(h.world) : undefined,
  };
}

/** Collects landmarks (never pictures) and saves them as a local file. */
class LandmarkRecorder {
  private current: Recording | null = null;
  private startedAt = 0;

  get recording() {
    return this.current !== null;
  }

  start(info: Pick<Recording, 'videoAspect' | 'preferred' | 'weapon'>) {
    this.startedAt = performance.now();
    this.current = { version: 1, note: '', ...info, frames: [], events: [], performance: {} };
  }

  frame(capturedAt: number, detectMs: number, hands: HandDetection[]) {
    this.current?.frames.push({
      t: round(capturedAt - this.startedAt, 1),
      detectMs: round(detectMs, 1),
      hands: hands.map(packHand),
    });
  }

  body(capturedAt: number, body: BodyDetection) {
    if (!this.current) return;
    const tidy = Object.fromEntries(
      Object.entries(body).map(([k, j]) => [
        k,
        { image: j.image.map((v) => round(v, 4)), world: j.world.map((v) => round(v, 4)), visibility: round(j.visibility, 2) },
      ])
    ) as BodyDetection;
    (this.current.bodies ??= []).push({ t: round(capturedAt - this.startedAt, 1), body: tidy });
  }

  event(name: string) {
    this.current?.events.push({ t: round(performance.now() - this.startedAt, 1), name });
  }

  finish(performanceInfo: Recording['performance']): Recording | null {
    const done = this.current;
    this.current = null;
    if (done) done.performance = performanceInfo;
    return done;
  }
}

export const landmarkRecorder = new LandmarkRecorder();

export function saveRecording(recording: Recording) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(recording)], { type: 'application/json' })
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = `hand-recording-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
