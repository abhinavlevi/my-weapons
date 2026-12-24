import * as THREE from 'three';
import type { HandTransform } from '@/types/ar';
import { AR_CONFIG } from '@/config/arConfig';
import { HandPipeline } from '@/lib/handPipeline';
import { coverFovYDeg } from '@/lib/handTracking';
import { type Recording, unpackHand } from '@/lib/recorder';
import { palmCentre } from '@/weapons/shared/trigger';
import { SHOTGUN_CONFIG } from '@/weapons/shotgun/config';
import type { ShotgunGestureReadout } from '@/weapons/shotgun/gestures';
import { ShotgunLoop } from '@/weapons/shotgun/loop';

/** `tries`: when the person was trying to take the forend, [from, to] in ms, added by hand */
export type GrabRecording = Recording & { tries?: [number, number][] };

export interface ShotgunReplayStep {
  t: number;
  hands: number;
  held: boolean;
  effects: string[];
  readout: ShotgunGestureReadout;
  other: HandTransform | null;
}

/** Runs a recording through the live tracking, gesture and shotgun code. */
export function replayShotgun(recording: GrabRecording, tube?: number): ShotgunReplayStep[] {
  const pipeline = new HandPipeline();
  pipeline.preferred = recording.preferred;
  const effects: string[] = [];
  const loop = new ShotgunLoop((e) => effects.push(e));
  if (tube !== undefined) loop.state = { ...loop.state, tube };
  const aspect = recording.videoAspect;
  const camera = new THREE.PerspectiveCamera(coverFovYDeg(aspect, aspect), aspect, 0.03, 20);
  camera.updateMatrixWorld();
  let gun: HandTransform | null = null;
  let gunAt = -Infinity;
  let other: HandTransform | null = null;
  let otherAt = -Infinity;
  let previous: number | null = null;
  return recording.frames.map((frame) => {
    const t = frame.t + 10000;
    effects.length = 0;
    const found = pipeline.process(frame.hands.map(unpackHand), t, aspect);
    if (found.gun) [gun, gunAt] = [found.gun, t];
    if (found.support) [other, otherAt] = [found.support, t];
    const dtMs = previous === null ? 33 : Math.min(t - previous, 100);
    previous = t;
    if (gun && t - gunAt < AR_CONFIG.tracking.holdMs) {
      if (loop.state.mode === 'holstered') loop.dispatch({ type: 'DRAW' }, t);
      loop.place(gun, found.support, dtMs / 1000);
      loop.tick(t);
      loop.detect(
        {
          gun: found.gun,
          other: found.support,
          otherGone: t - otherAt > AR_CONFIG.tracking.holdMs,
          otherMissingMs: t - otherAt,
          otherScreenDrop: other ? -palmCentre(other).project(camera).y : 0,
          dtMs,
        },
        t
      );
    } else loop.putAway(t);
    return {
      t: frame.t, hands: frame.hands.length, held: loop.gestures.pumpHeld,
      effects: [...effects], readout: { ...loop.gestures.readout }, other: found.support,
    };
  });
}

const SEEN = 5;

/** For recordings without marked tries: every time the free hand came near the forend and left again. */
export function findTries(steps: ShotgunReplayStep[]): [number, number][] {
  const tries: [number, number][] = [];
  let from: number | null = null;
  let awayAt = 0;
  for (const s of steps) {
    const near = s.held || s.readout.pumpDistance < SHOTGUN_CONFIG.gestures.pumpGrab.hintRadius;
    if (near) {
      from ??= s.t;
      awayAt = s.t;
    } else if (from !== null && s.t - awayAt > 400) {
      // Shorter than this is a hand passing by
      if (awayAt - from > 300) tries.push([from, awayAt]);
      from = null;
    }
  }
  if (from !== null && awayAt - from > 300) tries.push([from, awayAt]);
  return tries;
}

/** For each try, replayed on its own so a hold left over from the last one cannot count: did the
 * hand take the forend, and how long after coming into view (ms)? */
export function grabResults(recording: GrabRecording) {
  const tries = recording.tries ?? findTries(replayShotgun(recording));
  return tries.map(([from, to]) => {
    const frames = recording.frames.filter((f) => f.t >= from - 150 && f.t <= to);
    const during = replayShotgun({ ...recording, frames });
    const seen = during.filter((s) => s.other);
    const grab = during.find((s) => s.held);
    return {
      from,
      grabbed: grab !== undefined,
      afterMs: grab ? Math.round(grab.t - (seen[0]?.t ?? from)) : null,
      /** False when the camera model never found that hand: no grab logic can help */
      seen: seen.length >= SEEN,
    };
  });
}
