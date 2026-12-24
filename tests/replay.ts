import { readdirSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import type { HandTransform } from '@/types/ar';
import { AR_CONFIG } from '@/config/arConfig';
import { GestureEngine, type GestureReadout, palmCentre } from '@/lib/gestureEngine';
import { HandPipeline } from '@/lib/handPipeline';
import { coverFovYDeg } from '@/lib/handTracking';
import { initialPistol, pistolReducer, type PistolEvent } from '@/lib/pistolMachine';
import { unpackHand, type Recording } from '@/lib/recorder';

export const RECORDINGS = new URL('./recordings/', import.meta.url);

export const listRecordings = () => readdirSync(RECORDINGS).filter((f) => f.endsWith('.json'));

export const loadRecording = (name: string): Recording =>
  JSON.parse(readFileSync(new URL(name, RECORDINGS), 'utf8'));

export interface ReplayStep {
  t: number;
  gun: HandTransform | null;
  events: PistolEvent['type'][];
  effects: string[];
  triggerCurl: number;
  readout: GestureReadout;
}

/** Runs a recording through the live tracking, gesture and pistol code. */
export function replay(recording: Recording): ReplayStep[] {
  const pipeline = new HandPipeline();
  pipeline.preferred = recording.preferred;
  const gestures = new GestureEngine();
  let pistol = initialPistol();
  const effects: string[] = [];
  const send = (e: PistolEvent) => {
    const r = pistolReducer(pistol, e);
    pistol = r.state;
    effects.push(...r.effects);
  };
  let lastGun: HandTransform | null = null;
  let gunAt = -Infinity;
  let support: HandTransform | null = null;
  let supportAt = -Infinity;
  let settleAt = Infinity;
  let previous: number | null = null;
  const camera = new THREE.PerspectiveCamera(
    coverFovYDeg(recording.videoAspect, recording.videoAspect), recording.videoAspect, 0.03, 20);
  camera.updateMatrixWorld();

  return recording.frames.map((frame) => {
    // +10 s: live times are never near zero, and the filters treat 0 as "no time yet"
    const t = frame.t + 10000;
    effects.length = 0;
    const found = pipeline.process(frame.hands.map(unpackHand), t, recording.videoAspect);
    if (found.gun) {
      lastGun = found.gun;
      gunAt = t;
    }
    if (found.support) {
      support = found.support;
      supportAt = t;
    }
    const events: PistolEvent[] = [];
    if (lastGun && t - gunAt < AR_CONFIG.tracking.holdMs) {
      if (pistol.mode === 'holstered') send({ type: 'DRAW' });
      if (t >= settleAt) {
        settleAt = Infinity;
        send({ type: 'SETTLE' });
      }
      events.push(
        ...gestures.update({
          gun: found.gun,
          support: found.support,
          supportGone: t - supportAt > AR_CONFIG.tracking.holdMs,
          pistolPosition: lastGun.position,
          pistolQuaternion: lastGun.quaternion,
          mode: pistol.mode,
          slideLocked: pistol.slideLocked,
          hasMagazine: pistol.magazine !== null,
          supportScreenDrop: support ? -palmCentre(support).project(camera).y : 0,
          dtMs: previous === null ? 0 : Math.min(t - previous, 100),
        })
      );
      events.forEach(send);
      if (effects.includes('shot')) settleAt = t + AR_CONFIG.pistol.firingMs;
    } else if (pistol.mode !== 'holstered') {
      send({ type: 'HOLSTER' });
      gestures.reset();
    }
    previous = t;
    return {
      t: frame.t,
      gun: found.gun,
      events: events.map((e) => e.type),
      effects: [...effects],
      triggerCurl: gestures.readout.trigger,
      readout: { ...gestures.readout },
    };
  });
}
