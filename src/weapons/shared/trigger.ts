import * as THREE from 'three';
import type { HandTransform } from '@/types/ar';
import { AR_CONFIG } from '@/config/arConfig';
import { noiseLevel } from '@/lib/fingers';

interface LatchParams {
  on: number;
  off: number;
  holdMs: number;
}

/** On/off switch with hysteresis: must stay above `on` for holdMs, stays on until below `off`. */
export class Latch {
  active = false;
  private above = 0;
  private readonly p: LatchParams;

  constructor(p: LatchParams) {
    this.p = p;
  }

  update(value: number, dtMs: number): boolean {
    if (this.active) {
      if (value < this.p.off) this.reset();
    } else if (value >= this.p.on) {
      this.above += dtMs;
      if (this.above >= this.p.holdMs) this.active = true;
    } else {
      this.above = 0;
    }
    return this.active;
  }

  reset() {
    this.active = false;
    this.above = 0;
  }
}

export interface TriggerInput {
  /** Index bend in degrees, from its joint angles */
  bend: number;
  visible: boolean;
  gripCurl: number;
  gripClosed: boolean;
  /** The whole hand is turning or sweeping */
  moving: boolean;
  /** Jitter of the bend (deg); a jittery finger has to bend further */
  noise?: number;
}

/**
 * Index-finger trigger. Learns where the finger rests, then turns extra bend into trigger travel;
 * the shot is the moment travel reaches 1. It arms only with the grip already closed and the
 * finger resting, so closing a fist can never fire.
 */
export class TriggerDetector {
  armed = false;
  pulled = false;
  /** 0 = resting, 1 = break point */
  travel = 0;
  private rest: number | null = null;
  private restedMs = 0;
  private firedBefore = false;
  private unconfirmed = false;
  private waitedMs = 0;
  private hiddenMs = 0;
  private gripAverage: number | null = null;

  update(input: TriggerInput, dtMs: number): 'pull' | 'release' | null {
    const t = AR_CONFIG.gestures.trigger;
    this.gripAverage ??= input.gripCurl;
    this.gripAverage += (input.gripCurl - this.gripAverage) * (1 - Math.exp(-dtMs / t.gripAverageMs));
    const steady = Math.abs(input.gripCurl - this.gripAverage) <= t.maxGripChange;

    if (!input.gripClosed || !steady) {
      this.firedBefore = false;
      this.rest = null;
      this.travel = 0;
      return this.disarm();
    }
    if (!input.visible) {
      // Neither fire nor let go on a guess
      this.hiddenMs += dtMs;
      if (this.armed && this.travel >= t.confirmBelow && this.hiddenMs <= t.hiddenGapMs) return null;
      this.armed = false;
      this.restedMs = 0;
      this.unconfirmed = false;
      this.waitedMs = 0;
      return null;
    }

    this.hiddenMs = 0;
    const before = this.travel;
    this.follow(input, dtMs);

    if (this.pulled) {
      if (this.travel > t.resetAt) return null;
      this.pulled = false;
      this.restedMs = 0;
      return 'release';
    }
    if (this.armed) {
      if (this.travel < 1) {
        this.unconfirmed = false;
        this.waitedMs = 0;
        return null;
      }
      if (input.moving) {
        // Pulling can jerk the hand: wait for it to settle with the finger still bent. If it keeps
        // moving, the pull is void and the finger must come back first.
        this.waitedMs += dtMs;
        if (this.waitedMs > t.settleMs) {
          this.armed = false;
          this.restedMs = 0;
          this.waitedMs = 0;
        }
        return null;
      }
      this.waitedMs = 0;
      if (before < t.confirmBelow && !this.unconfirmed) {
        this.unconfirmed = true;
        return null;
      }
      this.armed = false;
      this.unconfirmed = false;
      this.restedMs = 0;
      this.pulled = true;
      this.firedBefore = true;
      return 'pull';
    }
    const resting = this.rest !== null && this.travel <= t.resetAt;
    this.restedMs = resting ? this.restedMs + dtMs : 0;
    this.armed = this.restedMs >= (this.firedBefore ? t.rearmMs : t.armMs);
    return null;
  }

  private follow({ bend, moving, noise = 0 }: TriggerInput, dtMs: number) {
    const t = AR_CONFIG.gestures.trigger;
    const breakDeg = t.breakDeg + t.noise.extraBreakDeg * noiseLevel(noise);
    if (this.rest === null) {
      this.travel = 0;
      if (bend > t.restMaxDeg) return;
      this.rest = bend;
    }
    this.travel = THREE.MathUtils.clamp((bend - this.rest) / breakDeg, 0, 1);
    if (bend < this.rest) this.rest += (bend - this.rest) * (1 - Math.exp(-dtMs / t.restDownMs));
    else if (!this.pulled && !moving && this.travel < t.restDriftBelow)
      this.rest += (bend - this.rest) * (1 - Math.exp(-dtMs / t.restUpMs));
  }

  /** Hand lost or opened. Reports a release if the trigger was held. */
  disarm(): 'release' | null {
    this.armed = false;
    this.restedMs = 0;
    this.unconfirmed = false;
    this.waitedMs = 0;
    if (!this.pulled) return null;
    this.pulled = false;
    return 'release';
  }

  reset() {
    this.disarm();
    this.firedBefore = false;
    this.rest = null;
    this.travel = 0;
    this.gripAverage = null;
  }
}

/** 1 at `near` or closer, 0 at `far` or beyond */
export const closeness = (v: number, near: number, far: number) =>
  THREE.MathUtils.clamp((far - v) / (far - near), 0, 1);

/** Distance that discounts the unreliable depth direction. */
export function softDistance(a: THREE.Vector3, b: THREE.Vector3): number {
  const d = a.clone().sub(b);
  const ray = b.clone().normalize();
  const depth = d.dot(ray);
  d.addScaledVector(ray, -depth);
  return Math.hypot(d.length(), depth * AR_CONFIG.gestures.depthTrust);
}

export const palmCentre = (h: HandTransform) =>
  [0, 5, 9, 13, 17].reduce((s, i) => s.add(h.points[i]), new THREE.Vector3()).divideScalar(5);

export interface TriggerReadout {
  /** Trigger travel, 1 = the shot breaks */
  trigger: number;
  triggerArmed: boolean;
  /** Why the trigger is dead right now, if it is */
  triggerBlocked: '' | 'finger hidden' | 'hand moving' | 'move closer';
  /** The finger has been too unclear to fire for a while because the hand is far away */
  moveCloser: boolean;
  indexVisible: number;
  /** Jitter of the finger's bend, degrees */
  indexNoise: number;
  /** Index joint angles in degrees: knuckle, middle, end */
  indexJoints: [number, number, number];
  grip: number;
}

export const emptyTriggerReadout = (): TriggerReadout => ({
  trigger: 0,
  triggerArmed: false,
  triggerBlocked: '',
  moveCloser: false,
  indexVisible: 0,
  indexNoise: 0,
  indexJoints: [0, 0, 0],
  grip: 0,
});

/** The hand on the trigger, whatever weapon it holds. */
export class TriggerHand {
  /** Middle, ring and pinky are closed on the grip */
  closed = false;
  private readonly grip = new Latch(AR_CONFIG.gestures.grip);
  private readonly trigger = new TriggerDetector();
  private readonly indexSeen = new Latch(AR_CONFIG.gestures.indexVisible);
  private calmMs = 0;
  private unclearMs = 0;

  get pulled() {
    return this.trigger.pulled;
  }

  /** @param gun null while the hand is not tracked */
  update(gun: HandTransform | null, r: TriggerReadout, dtMs: number): 'pull' | 'release' | null {
    if (!gun) {
      const released = this.trigger.disarm();
      this.grip.reset();
      this.indexSeen.reset();
      this.calmMs = 0;
      this.closed = false;
      r.moveCloser = false;
      r.trigger = 0;
      r.triggerArmed = false;
      return released;
    }
    r.grip = gun.gripCurl;
    this.closed = this.grip.update(r.grip, dtMs);

    const t = AR_CONFIG.gestures.trigger;
    const distance = Math.max(gun.position.length(), 0.1);
    const calm =
      gun.angularVelocity.length() <= t.maxTurn && gun.velocity.length() / distance <= t.maxSweep;
    this.calmMs = calm ? this.calmMs + dtMs : 0;
    const moving = this.calmMs < t.calmMs;
    const steady = noiseLevel(gun.index.noise) < 1;
    const visible = this.indexSeen.update(steady ? gun.index.visibility : 0, dtMs);
    const change = this.trigger.update(
      { bend: gun.index.bend, visible, gripCurl: r.grip, gripClosed: this.closed, moving, noise: gun.index.noise },
      dtMs
    );
    r.trigger = this.trigger.travel;
    r.indexVisible = gun.index.visibility;
    r.indexNoise = gun.index.noise;
    r.indexJoints = [gun.index.knuckle, gun.index.middle, gun.index.end];
    const far = distance > AR_CONFIG.gestures.indexVisible.farFrom;
    r.triggerBlocked = !visible
      ? far || !steady
        ? 'move closer'
        : 'finger hidden'
      : moving
        ? 'hand moving'
        : '';
    // Clarity can flicker, so unclear time adds up and clear time wears it off again
    const { adviseAfterMs } = AR_CONFIG.gestures.indexVisible;
    const unclear = r.triggerBlocked === 'move closer';
    this.unclearMs = THREE.MathUtils.clamp(this.unclearMs + (unclear ? dtMs : -dtMs / 2), 0, adviseAfterMs * 2);
    r.moveCloser = this.unclearMs >= (r.moveCloser ? adviseAfterMs / 2 : adviseAfterMs);
    r.triggerArmed = this.trigger.armed;
    return change;
  }

  reset() {
    [this.grip, this.trigger, this.indexSeen].forEach((d) => d.reset());
    this.unclearMs = 0;
    this.closed = false;
  }
}
