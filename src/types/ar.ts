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
  /** Barrel pointing nearly along the line of sight, where fingers hide each other */
  foreshortened: boolean;
  /** When the camera captured the frame this pose came from (ms, performance.now clock) */
  capturedAt: number;
  /** m/s and rad/s in camera space */
  velocity: THREE.Vector3;
  angularVelocity: THREE.Vector3;
  /** Prop size multiplier. The scene is in metres, so this is 1 */
  scale: number;
  gesture: GestureType;
  index: IndexFinger;
  /** 0 = open, 1 = middle, ring and pinky fully closed */
  gripCurl: number;
  /** 21 joints in camera space, in metres. Each one projects exactly onto its pixel */
  points: THREE.Vector3[];
}

export interface IndexFinger {
  /** Joint angles in degrees, measured on the hand itself, so moving the hand changes nothing */
  knuckle: number;
  middle: number;
  end: number;
  /** Combined and smoothed; drives the trigger */
  bend: number;
  /** 0..1, how far these angles can be trusted */
  visibility: number;
  /** Frame-to-frame jitter of the unsmoothed bend, in degrees */
  noise: number;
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
  /** Camera capture to that picture (with its gun) being on screen */
  latencyMs: number;
  /** Part of it spent before the browser handed the frame over */
  deliveryMs: number;
  /** How far ahead the gun is being predicted, on average */
  predictedMs: number;
  /** False: the browser hides capture times, so latency starts at frame arrival */
  captureKnown: boolean;
  detector: string;
  /** Shoulder tracking: readings per second and time per reading */
  shoulders: string;
  cameraFps: number;
  skippedPerSec: number;
  foreshortened: boolean;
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
  weapon: 'pistol';
  /** The index finger is too unclear at this distance to fire */
  moveCloser: boolean;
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
