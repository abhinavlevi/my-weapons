import * as THREE from 'three';
import type { GestureReadout } from '@/lib/gestureEngine';
import type { PistolMode } from '@/lib/pistolMachine';

export type GestureType = 'none' | 'grip' | 'open-palm' | 'pinch' | 'two-hands';

export interface ARCalibration {
  /** Hand-local shift in meters: [forward, up, toward-palm depth] */
  offset: [number, number, number];
  /** Euler rotation (radians) applied about the palm center */
  rotationOffset: [number, number, number];
  /** Size multiplier (1 = true life size) */
  baseScale: number;
}

export interface HandTransform {
  detected: boolean;
  confidence: number;
  handedness: 'Left' | 'Right';
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  /** 0..1 certainty of the left/right vote */
  handednessConfidence: number;
  /** Prop size multiplier. The scene is in metres, so this is 1 */
  scale: number;
  gesture: GestureType;
  /** 21 joints in camera space, in metres. Each one projects exactly onto its pixel */
  points: THREE.Vector3[];
}

export type TrackingPhase = 'searching' | 'tracked' | 'holding' | 'fading';

export interface TrackingDiagnostics {
  handDetected: boolean;
  confidence: number;
  handsCount: number;
  resolution: string;
  cvMs: number;
  fps: number;
  /** Slowest detection in the last sample window */
  cvMaxMs: number;
  phase: TrackingPhase;
  handedness: 'Left' | 'Right';
  handednessConfidence: number;
  distanceCm: number;
}

export type CameraPermissionState =
  | 'idle'
  | 'requesting'
  | 'granted'
  | 'denied'
  | 'unavailable'
  | 'error';

export interface PistolHud {
  mode: PistolMode;
  /** Rounds in the seated magazine, null when it is out */
  rounds: number | null;
  chambered: boolean;
  slideLocked: boolean;
  /** The other hand is carrying a new magazine */
  holdingMag: boolean;
  safetyOn: boolean;
  /** Two-hand support grip */
  clutched: boolean;
  gunHand: boolean;
}

/** Live values for the debug view; read by polling, never through React state */
export type PistolReadout = GestureReadout & { lastBlocked: string };

/** Keyboard stand-ins for the gestures */
export type PistolCommand =
  | 'triggerDown'
  | 'triggerUp'
  | 'magRelease'
  | 'magInsert'
  | 'rack'
  | 'toggleSupport'
  | 'toggleHolster';
