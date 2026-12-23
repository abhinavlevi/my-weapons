import * as THREE from 'three';
import type { HandTransform } from '@/types/ar';
import { AR_CONFIG } from '@/config/arConfig';
import { fingerCurl } from './gestures';
import type { PistolEvent, PistolMode } from './pistolMachine';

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

/**
 * Index-finger trigger. It only arms after the grip is already closed with the index straight,
 * so closing a fist (all fingers together) can never fire.
 */
export class TriggerDetector {
  armed = false;
  pulled = false;
  private straightMs = 0;
  private firedBefore = false;
  private gripAverage: number | null = null;

  update(indexCurl: number, gripCurl: number, gripClosed: boolean, dtMs: number): 'pull' | 'release' | null {
    const t = AR_CONFIG.gestures.trigger;
    this.gripAverage ??= gripCurl;
    this.gripAverage += (gripCurl - this.gripAverage) * (1 - Math.exp(-dtMs / t.gripAverageMs));
    const steady = Math.abs(gripCurl - this.gripAverage) <= t.maxGripChange;

    if (!gripClosed || !steady) {
      this.firedBefore = false;
      return this.disarm();
    }
    if (this.pulled) {
      if (indexCurl > t.release) return null;
      this.pulled = false;
      return 'release';
    }
    if (this.armed) {
      if (indexCurl < t.pull) return null;
      this.armed = false;
      this.straightMs = 0;
      this.pulled = true;
      this.firedBefore = true;
      return 'pull';
    }
    this.straightMs = indexCurl <= t.release ? this.straightMs + dtMs : 0;
    this.armed = this.straightMs >= (this.firedBefore ? t.rearmMs : t.armMs);
    return null;
  }

  /** Hand lost or opened. Reports a release if the trigger was held. */
  disarm(): 'release' | null {
    this.armed = false;
    this.straightMs = 0;
    if (!this.pulled) return null;
    this.pulled = false;
    return 'release';
  }

  reset() {
    this.disarm();
    this.firedBefore = false;
    this.gripAverage = null;
  }
}

/** Thumb raised high, held, then pressed down. A resting thumb never gets high enough. */
export class ThumbPressDetector {
  private raisedMs = 0;
  private sinceRaised = Infinity;

  get primed() {
    return this.sinceRaised <= AR_CONFIG.gestures.magRelease.pressWithinMs;
  }

  update(height: number, allowed: boolean, dtMs: number): boolean {
    const m = AR_CONFIG.gestures.magRelease;
    if (!allowed) {
      this.reset();
      return false;
    }
    if (height >= m.raised) {
      this.raisedMs += dtMs;
      if (this.raisedMs >= m.raisedMs) this.sinceRaised = 0;
      return false;
    }
    this.raisedMs = 0;
    this.sinceRaised += dtMs;
    if (height <= m.pressed && this.primed) {
      this.reset();
      return true;
    }
    return false;
  }

  reset() {
    this.raisedMs = 0;
    this.sinceRaised = Infinity;
  }
}

/** Pistol points of interest, in pistol axes (m) */
export const PISTOL_POINTS = {
  slideRear: new THREE.Vector3(-0.04, 0.067, 0),
  slideFront: new THREE.Vector3(0.16, 0.067, 0),
  wellMouth: new THREE.Vector3(-0.03, -0.066, 0),
  /** Direction a magazine leaves the grip */
  wellDown: new THREE.Vector3(-Math.sin(0.28), -Math.cos(0.28), 0),
  magazineTop: new THREE.Vector3(0, 0.056, 0),
  /** The free magazine sits higher in the fist, so its top sticks out */
  heldMagazine: new THREE.Vector3(Math.sin(0.28), Math.cos(0.28), 0).multiplyScalar(0.035),
};

/** 1 at `near` or closer, 0 at `far` or beyond */
const closeness = (v: number, near: number, far: number) =>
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

export const gripCurl = (h: HandTransform) =>
  (fingerCurl(h.points, 9) + fingerCurl(h.points, 13) + fingerCurl(h.points, 17)) / 3;

export interface GestureInput {
  /** null when not tracked right now */
  gun: HandTransform | null;
  support: HandTransform | null;
  /** The other hand has been gone long enough to count as let go */
  supportGone: boolean;
  /** Pose the pistol is drawn at (last known one while tracking is briefly lost) */
  pistolPosition: THREE.Vector3;
  pistolQuaternion: THREE.Quaternion;
  mode: PistolMode;
  slideLocked: boolean;
  hasMagazine: boolean;
  /** Other palm's height on screen: -1 top, 0 middle, 1 bottom */
  supportScreenDrop: number;
  dtMs: number;
}

export interface GestureReadout {
  trigger: number;
  triggerArmed: boolean;
  grip: number;
  magRelease: number;
  magReleasePrimed: boolean;
  pickUp: number;
  align: number;
  slidePinch: number;
  support: number;
  supporting: boolean;
  holdingMagazine: boolean;
}

/** Turns two tracked hands into pistol events. Owns no pistol state. */
export class GestureEngine {
  holdingMagazine = false;
  /** 0 = closed, 1 = fully back, while the other hand holds the slide */
  slidePull = 0;
  readonly readout: GestureReadout = {
    trigger: 0,
    triggerArmed: false,
    grip: 0,
    magRelease: 0,
    magReleasePrimed: false,
    pickUp: 0,
    align: 0,
    slidePinch: 0,
    support: 0,
    supporting: false,
    holdingMagazine: false,
  };

  private readonly grip = new Latch(AR_CONFIG.gestures.grip);
  private readonly trigger = new TriggerDetector();
  private readonly thumb = new ThumbPressDetector();
  private readonly pickUp = new Latch(AR_CONFIG.gestures.pickUp);
  private readonly align = new Latch(AR_CONFIG.gestures.align);
  private readonly pinch = new Latch(AR_CONFIG.gestures.pinch);
  private readonly supportLatch = new Latch(AR_CONFIG.gestures.support);
  private rack: { start: number; base: number; back: boolean } | null = null;
  /** A pinch that began away from the slide must open before it can grab */
  private pinchSpent = false;

  get racking() {
    return this.rack !== null;
  }

  reset() {
    [this.grip, this.trigger, this.thumb, this.pickUp, this.align, this.pinch, this.supportLatch].forEach(
      (d) => d.reset()
    );
    this.rack = null;
    this.slidePull = 0;
    this.holdingMagazine = false;
    this.pinchSpent = false;
    Object.assign(this.readout, {
      trigger: 0, triggerArmed: false, grip: 0, magRelease: 0, magReleasePrimed: false, pickUp: 0,
      align: 0, slidePinch: 0, support: 0, supporting: false, holdingMagazine: false,
    });
  }

  update(input: GestureInput): PistolEvent[] {
    const events: PistolEvent[] = [];
    this.updateOtherHand(input, events);
    this.updateGunHand(input, events);
    this.readout.supporting = this.supportLatch.active;
    this.readout.holdingMagazine = this.holdingMagazine;
    return events;
  }

  private updateGunHand({ gun, pistolQuaternion, dtMs }: GestureInput, events: PistolEvent[]) {
    const m = AR_CONFIG.gestures.magRelease;
    const r = this.readout;
    if (!gun) {
      if (this.trigger.disarm()) events.push({ type: 'TRIGGER_RELEASE', source: 'hand' });
      this.grip.reset();
      this.thumb.reset();
      r.triggerArmed = false;
      r.magReleasePrimed = false;
      return;
    }
    r.grip = gripCurl(gun);
    r.trigger = fingerCurl(gun.points, 5);
    const closed = this.grip.update(r.grip, dtMs);

    const change = this.trigger.update(r.trigger, r.grip, closed, dtMs);
    if (change === 'pull') events.push({ type: 'TRIGGER_PULL', source: 'hand' });
    if (change === 'release') events.push({ type: 'TRIGGER_RELEASE', source: 'hand' });
    r.triggerArmed = this.trigger.armed;

    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(pistolQuaternion);
    const height = gun.points[4].clone().sub(gun.points[5]).dot(up);
    r.magRelease = THREE.MathUtils.clamp(height / m.raised, 0, 1);
    // Thumbs shift about in a two-hand hold or while firing, so ignore them then
    const allowed = closed && !this.trigger.pulled && !this.supportLatch.active && !this.rack;
    if (this.thumb.update(height, allowed, dtMs)) events.push({ type: 'MAG_RELEASE' });
    r.magReleasePrimed = this.thumb.primed;
  }

  private updateOtherHand(input: GestureInput, events: PistolEvent[]) {
    const g = AR_CONFIG.gestures;
    const r = this.readout;
    const { support: hand, pistolPosition, pistolQuaternion, dtMs } = input;

    if (!hand) {
      // Hands overlap a lot here, so ride out short tracking gaps
      if (!input.supportGone) return;
      if (this.rack) this.letGo(events);
      [this.pickUp, this.align, this.pinch, this.supportLatch].forEach((l) => l.reset());
      this.holdingMagazine = false;
      this.pinchSpent = false;
      r.pickUp = r.align = r.slidePinch = r.support = 0;
      return;
    }

    const toWorld = (v: THREE.Vector3) =>
      v.clone().applyQuaternion(pistolQuaternion).add(pistolPosition);
    const forward = new THREE.Vector3(1, 0, 0).applyQuaternion(pistolQuaternion);

    // Magazine: picked up low in the frame, only while the well is empty
    r.pickUp = THREE.MathUtils.clamp(input.supportScreenDrop, 0, 1);
    const low = this.pickUp.update(r.pickUp, dtMs);
    if (input.mode !== 'magOut' || input.hasMagazine) {
      this.holdingMagazine = false;
    } else if (low) {
      this.holdingMagazine = true;
    }
    r.align = 0;
    if (this.holdingMagazine) {
      const top = PISTOL_POINTS.magazineTop
        .clone()
        .add(PISTOL_POINTS.heldMagazine)
        .applyQuaternion(hand.quaternion)
        .add(hand.position);
      const distance = softDistance(top, toWorld(PISTOL_POINTS.wellMouth));
      const angle = PISTOL_POINTS.wellDown
        .clone()
        .applyQuaternion(hand.quaternion)
        .angleTo(PISTOL_POINTS.wellDown.clone().applyQuaternion(pistolQuaternion));
      r.align = closeness(distance, 0, g.align.maxDistance) * closeness(angle, 0, g.align.maxAngle);
      if (this.align.update(r.align, dtMs)) {
        events.push({ type: 'MAG_INSERT', rounds: AR_CONFIG.pistol.magazineCapacity });
        this.holdingMagazine = false;
        this.align.reset();
      }
    } else {
      this.align.reset();
    }

    // Two-hand hold: palm against the gun hand with fingers wrapped
    const grip = pistolPosition;
    const palm = palmCentre(hand);
    const wrapped = gripCurl(hand) >= g.support.minCurl;
    r.support =
      wrapped && !this.rack && !this.holdingMagazine
        ? closeness(softDistance(palm, grip), g.support.near, g.support.far)
        : 0;
    const supporting = this.supportLatch.update(r.support, dtMs);

    // Slide: pinch it, pull back, let go
    const pinchAt = hand.points[4].clone().add(hand.points[8]).multiplyScalar(0.5);
    r.slidePinch = closeness(hand.points[4].distanceTo(hand.points[8]), g.pinch.closed, g.pinch.open);
    const pinching = this.pinch.update(r.slidePinch, dtMs);
    if (!pinching) this.pinchSpent = false;
    const slide = new THREE.Line3(
      toWorld(PISTOL_POINTS.slideRear),
      toWorld(PISTOL_POINTS.slideFront)
    );
    const nearest = slide.closestPointToPoint(pinchAt, !this.rack, new THREE.Vector3());
    const reach = softDistance(pinchAt, nearest);
    const along = pinchAt.clone().sub(pistolPosition).dot(forward);

    if (this.rack) {
      if (!pinching || reach > g.slide.loseReach || input.mode !== 'racking') {
        this.letGo(events);
        return;
      }
      const pulled = this.rack.start - along;
      this.slidePull = THREE.MathUtils.clamp(
        this.rack.base + pulled / AR_CONFIG.pistol.slideTravel,
        0,
        1
      );
      const isBack = this.rack.base
        ? pulled >= g.slide.lockedPull
        : this.slidePull >= g.slide.rackedAt;
      if (isBack && !this.rack.back) {
        this.rack.back = true;
        events.push({ type: 'RACK_BACK' });
      }
      return;
    }
    if (pinching && !this.pinchSpent) {
      this.pinchSpent = true;
      const canRack = input.mode !== 'holstered' && input.mode !== 'firing' && input.mode !== 'racking';
      // A fist looks like a pinch, so a palm already on the grip means support, not racking
      const onGrip = supporting || r.support >= g.support.on;
      if (canRack && !onGrip && !this.holdingMagazine && reach <= g.slide.grabReach) {
        this.rack = { start: along, base: input.slideLocked ? 1 : 0, back: false };
        this.slidePull = this.rack.base;
        events.push({ type: 'RACK_GRAB' });
      }
    }
  }

  private letGo(events: PistolEvent[]) {
    this.rack = null;
    this.slidePull = 0;
    events.push({ type: 'RACK_LET_GO' });
  }
}
