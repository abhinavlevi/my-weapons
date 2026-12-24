import * as THREE from 'three';
import type { HandTransform } from '@/types/ar';
import {
  closeness,
  emptyTriggerReadout,
  Latch,
  softDistance,
  TriggerHand,
  type TriggerReadout,
} from '@/weapons/shared/trigger';
import { withinReach } from './aim';
import { SHOTGUN_CONFIG } from './config';
import type { ShotgunEvent, ShotgunMode } from './machine';

const vec = (v: [number, number, number]) => new THREE.Vector3(...v);
export const SHOTGUN_POINTS = {
  forend: vec(SHOTGUN_CONFIG.points.forend),
  loadingPort: vec(SHOTGUN_CONFIG.points.loadingPort),
  ejectionPort: vec(SHOTGUN_CONFIG.points.ejectionPort),
  muzzle: vec(SHOTGUN_CONFIG.points.muzzle),
};

/** Where a carried shell is: between thumb and index fingertips. */
/** Half the length of the forend as drawn */
export const FOREND_HALF_LENGTH = 0.08;

/** Point to line segment as the camera sees it, in metres at the segment's distance. */
export function sightDistance(p: THREE.Vector3, [a, b]: [THREE.Vector3, THREE.Vector3], maxDepthGap: number): number {
  const flat = (v: THREE.Vector3) => new THREE.Vector2(v.x / -v.z, v.y / -v.z);
  const [h, s, e] = [flat(p), flat(a), flat(b)];
  const along = e.clone().sub(s);
  const t = along.lengthSq() > 1e-9 ? THREE.MathUtils.clamp(h.clone().sub(s).dot(along) / along.lengthSq(), 0, 1) : 0;
  const depth = -THREE.MathUtils.lerp(a.z, b.z, t);
  if (Math.abs(-p.z - depth) > maxDepthGap) return Infinity;
  return h.distanceTo(s.addScaledVector(along, t)) * depth;
}

export const shellPoint = (hand: HandTransform) =>
  hand.points[4].clone().add(hand.points[8]).multiplyScalar(0.5);

/**
 * Turns the distance between the hands into forend position, 0 = front, 1 = rear.
 * Only changes in distance count, so hand size and where the forend was grabbed do not matter.
 */
export class PumpSlide {
  position = 0;
  /** Full strokes per second right now, + = to the rear */
  speed = 0;
  /** Fastest this stroke has been: a hand slows down before the forend hits its stop */
  strokeSpeed = 0;
  private zero = 0;
  private smooth: number | null = null;

  grab() {
    this.speed = this.strokeSpeed = 0;
    this.smooth = null;
  }

  update(reach: number, dtMs: number): number {
    const p = SHOTGUN_CONFIG.gestures.pump;
    const travel = SHOTGUN_CONFIG.action.pumpTravel;
    if (this.smooth === null) {
      this.smooth = reach;
      this.zero = reach + this.position * travel;
      return this.position;
    }
    this.smooth += (reach - this.smooth) * (1 - Math.exp(-dtMs / p.smoothMs));
    const raw = (this.zero - this.smooth) / travel;
    const before = this.position;
    this.position = THREE.MathUtils.clamp(raw, 0, 1);
    const speed = ((this.position - before) / Math.max(dtMs, 1)) * 1000;
    if (speed * this.speed < 0) this.strokeSpeed = 0;
    this.speed += (speed - this.speed) * (1 - Math.exp(-dtMs / 25));
    this.strokeSpeed = Math.max(this.strokeSpeed, Math.abs(this.speed));
    this.zero -= (raw - this.position) * travel * (1 - Math.exp(-dtMs / p.overshootMs));
    return this.position;
  }

  /** Forget slow drift while the action is closed. */
  settle(dtMs: number) {
    const keep = Math.exp(-dtMs / SHOTGUN_CONFIG.gestures.pump.driftMs);
    this.zero -= this.position * SHOTGUN_CONFIG.action.pumpTravel * (1 - keep);
    this.position *= keep;
  }
}

export interface ShotgunGestureInput {
  /** Trigger hand, null when not tracked right now */
  gun: HandTransform | null;
  other: HandTransform | null;
  /** The other hand has been gone long enough to count as let go */
  otherGone: boolean;
  /** Time since the other hand was last seen (ms) */
  otherMissingMs: number;
  /** Pose the shotgun is drawn at */
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  /** How far the barrel hangs (rad); the forend can be grabbed there or where it would be level */
  droop: number;
  mode: ShotgunMode;
  tubeFull: boolean;
  /** The action is closed */
  closed: boolean;
  /** Other hand's height on screen: -1 top, 0 middle, 1 bottom */
  otherScreenDrop: number;
  dtMs: number;
}

export type AttachState = 'free' | 'near' | 'attaching' | 'attached' | 'attached, hand unseen' | 'letting go';

export interface ShotgunGestureReadout extends TriggerReadout {
  /** 1 = on the forend, 0 = at the edge of the zone that lights it up */
  pumpGrab: number;
  /** Hand to forend as seen on screen (m) */
  pumpDistance: number;
  attach: AttachState;
  /** Close enough to grab right now */
  canGrab: boolean;
  pumpHeld: boolean;
  /** 0 = front, 1 = rear */
  pump: number;
  pickUp: number;
  holdingShell: boolean;
  load: number;
}

const emptyReadout = (): ShotgunGestureReadout => ({
  ...emptyTriggerReadout(),
  pumpGrab: 0,
  pumpDistance: Infinity,
  attach: 'free',
  canGrab: false,
  pumpHeld: false,
  pump: 0,
  pickUp: 0,
  holdingShell: false,
  load: 0,
});

/** Turns two tracked hands into shotgun events. Owns no ammunition state. */
export class ShotgunGestures {
  pumpHeld = false;
  holdingShell = false;
  readonly slide = new PumpSlide();
  readonly readout = emptyReadout();

  private readonly triggerHand = new TriggerHand();
  /** Forend moved along the barrel to meet the hand (m) */
  shift = 0;
  /** Ends of the forend's centre line where it can be grabbed right now, for the debug view */
  zone: [THREE.Vector3, THREE.Vector3] | null = null;
  private readonly pickUp = new Latch(SHOTGUN_CONFIG.gestures.pickUp);
  private readonly load = new Latch(SHOTGUN_CONFIG.gestures.load);
  /** This hand has been handling shells since it came into view or last left the pump */
  private loadingShells = false;
  private grabbedMs = 0;
  /** Set while the hand is still on its way to its place on the forend */
  private arriving: { from: THREE.Vector3; speed: number; slowMs: number; ms: number } | null = null;
  /** How long the pump hand had been out of sight */
  private unseenMs = 0;
  private curl: number | null = null;
  private lettingGoMs = 0;
  /** Usual direction to the pump hand: seen from the trigger hand, and in camera space */
  private local = new THREE.Vector3();
  private world = new THREE.Vector3();
  /** Hand distance when the action was last at rest at the front */
  private restReach = 0;
  /** Must move clear of the port before taking another shell */
  private mustClear = false;
  /** This approach to the port has already been tried */
  private tried = false;
  /** Rear already reported for this stroke */
  private wasBack = false;

  update(input: ShotgunGestureInput): ShotgunEvent[] {
    const events: ShotgunEvent[] = [];
    this.updateOther(input, events);
    const change = this.triggerHand.update(input.gun, this.readout, input.dtMs);
    if (change === 'pull') events.push({ type: 'TRIGGER_PULL', source: 'hand' });
    if (change === 'release') events.push({ type: 'TRIGGER_RELEASE', source: 'hand' });
    Object.assign(this.readout, {
      pumpHeld: this.pumpHeld,
      pump: this.slide.position,
      holdingShell: this.holdingShell,
    });
    return events;
  }

  reset() {
    [this.triggerHand, this.pickUp, this.load].forEach((d) => d.reset());
    this.curl = null;
    this.zone = null;
    this.pumpHeld = this.holdingShell = this.mustClear = this.tried = false;
    this.grabbedMs = this.lettingGoMs = 0;
    Object.assign(this.readout, emptyReadout(), { pump: this.slide.position });
  }

  private letGo(events: ShotgunEvent[], closed: boolean) {
    if (!this.pumpHeld) return;
    // Left partway through a half pump: the forend goes home and nothing was cycled
    if (!closed && !this.wasBack) {
      this.slide.position = 0;
      events.push({ type: 'PUMP_FORWARD' });
    }
    this.pumpHeld = false;
    this.lettingGoMs = 0;
    events.push({ type: 'PUMP_LET_GO', source: 'hand' });
  }

  private updateOther(input: ShotgunGestureInput, events: ShotgunEvent[]) {
    const g = SHOTGUN_CONFIG.gestures;
    const r = this.readout;
    const { other, position, dtMs } = input;
    if (!other) {
      // Hands overlap, so ride out gaps; a hand on the pump gets longer
      this.unseenMs = input.otherMissingMs;
      // Last seen already clear of the barrel: it left, it is not just hidden
      const leftAlready = this.lettingGoMs > 0 && input.otherMissingMs > g.pumpHold.letGoMs;
      const patience = this.pumpHeld ? !leftAlready && input.otherMissingMs < g.pumpHold.unseenMs : !input.otherGone;
      if (this.pumpHeld && patience) r.attach = 'attached, hand unseen';
      if (patience) return;
      this.letGo(events, input.closed);
      [this.pickUp, this.load].forEach((l) => l.reset());
      this.curl = null;
      this.zone = null;
      r.attach = 'free';
      r.canGrab = false;
      r.pumpDistance = Infinity;
      this.holdingShell = this.loadingShells = this.mustClear = this.tried = false;
      this.grabbedMs = 0;
      r.pumpGrab = r.pickUp = r.load = 0;
      return;
    }

    if (this.pumpHeld) {
      r.pickUp = r.load = 0;
      this.followPump(input, other, events);
      return;
    }

    this.updateShell(input, other, events);

    // Any roughly cupped hand in the zone, where the forend hangs or where both hands would hold it
    const c = g.pumpGrab;
    this.curl = this.curl === null ? other.gripCurl : this.curl + (other.gripCurl - this.curl) * (1 - Math.exp(-dtMs / 60));
    const { distance, drawn } = this.forendDistance(input, other);
    if (this.holdingShell) this.loadingShells = true;
    const low = this.pickUp.active && (!input.tubeFull || this.loadingShells);
    // Down where shells are, only a hand plainly on the forend means the forend
    const near = low ? drawn < c.core : distance < c.radius;
    // Carrying a shell to the port passes close by: the nearer of the two is meant
    const forShell =
      this.loadingShells && drawn > c.core && this.portDistance(input, other) < distance;
    const cupped = this.curl >= c.minCurl;
    r.pumpDistance = distance;
    r.pumpGrab = closeness(distance, c.core / 2, c.hintRadius);
    r.canGrab = distance < c.radius && !forShell;
    // A frame or two of bad tracking only costs a little time, not the whole grab
    this.grabbedMs = near && cupped && !forShell ? this.grabbedMs + dtMs : Math.max(0, this.grabbedMs - 1.5 * dtMs);
    r.attach = this.grabbedMs > 0 ? 'attaching' : r.canGrab ? 'near' : 'free';
    const careful = low || this.loadingShells;
    if (this.grabbedMs < (careful ? c.holdLongMs : c.holdMs)) return;
    this.pumpHeld = true;
    this.holdingShell = this.loadingShells = false;
    this.grabbedMs = this.lettingGoMs = 0;
    this.slide.grab();
    this.restReach = withinReach(other.position, position).distanceTo(position);
    this.meetHand(this.restReach);
    this.arriving = { from: withinReach(other.position, position).sub(position), speed: Infinity, slowMs: 0, ms: 0 };
    r.attach = 'attached';
    r.canGrab = false;
    this.slide.update(this.restReach, dtMs);
    this.world = withinReach(other.position, position).sub(position).normalize();
    this.local = this.world.clone().applyQuaternion(this.frame(input).invert());
    this.load.reset();
    events.push({ type: 'PUMP_GRAB', source: 'hand' });
  }

  /** The trigger hand's own rotation (or the gun's while that hand is lost) */
  private frame = (input: ShotgunGestureInput) =>
    (input.gun?.quaternion ?? input.quaternion).clone();

  /**
   * How far the pump hand is off the barrel's line. Aiming moves both hands together and a wrist
   * twist moves neither, so the hand has only left if it moved by both measures.
   */
  private aside(input: ShotgunGestureInput, hand: THREE.Vector3, reach: number) {
    const from = (dir: THREE.Vector3) =>
      softDistance(hand, dir.clone().multiplyScalar(reach).add(input.position));
    return Math.min(from(this.world), from(this.local.clone().applyQuaternion(this.frame(input))));
  }

  /**
   * Hand to forend as seen on screen, at the forend's distance: webcam depth is too rough to ask
   * for more than being in the same region. `drawn` is to its middle, where it hangs or held level.
   */
  private forendDistance({ position, quaternion, droop }: ShotgunGestureInput, other: HandTransform) {
    const c = SHOTGUN_CONFIG.gestures.pumpGrab;
    const forward = new THREE.Vector3(1, 0, 0).applyQuaternion(quaternion);
    const lift = new THREE.Vector3(0, -1, 0).cross(forward);
    const raise = lift.lengthSq() > 1e-6 ? lift.normalize() : null;
    const front = SHOTGUN_POINTS.forend;
    const x = front.x - this.slide.position * SHOTGUN_CONFIG.action.pumpTravel;
    const half = FOREND_HALF_LENGTH + c.stretch;
    // The fist's centre, or the fingers: a cupped hand holds the forend further out than a fist
    const fingers = [9, 10, 13, 14].reduce((s, i) => s.add(other.points[i]), new THREE.Vector3()).divideScalar(4);
    const spots = [other.position, fingers];
    let best = Infinity;
    let drawn = Infinity;
    // A hanging barrel comes up as the second hand arrives, so anywhere on its way counts
    for (const share of droop > 0.02 ? [0, 0.5, 1] : [0]) {
      const q = quaternion.clone();
      if (raise) q.premultiply(new THREE.Quaternion().setFromAxisAngle(raise, droop * share));
      const at = (along: number) => new THREE.Vector3(along, front.y, 0).applyQuaternion(q).add(position);
      const ends: [THREE.Vector3, THREE.Vector3] = [at(x - half), at(x + half)];
      const d = Math.min(...spots.map((p) => sightDistance(p, ends, c.maxDepthGap)));
      if (share !== 0.5) {
        const middle = FOREND_HALF_LENGTH * c.coreShare;
        drawn = Math.min(drawn, ...spots.map((p) => sightDistance(p, [at(x - middle), at(x + middle)], c.maxDepthGap)));
      }
      if (d <= best) {
        best = d;
        this.zone = ends;
      }
    }
    return { distance: best, drawn };
  }

  private portDistance(input: ShotgunGestureInput, other: HandTransform) {
    const port = SHOTGUN_POINTS.loadingPort.clone().applyQuaternion(input.quaternion).add(input.position);
    return sightDistance(shellPoint(other), [port, port], Infinity);
  }

  private meetHand(reach: number) {
    this.shift = THREE.MathUtils.clamp(
      reach - SHOTGUN_POINTS.forend.length() + this.slide.position * SHOTGUN_CONFIG.action.pumpTravel,
      ...SHOTGUN_CONFIG.gestures.pumpHold.shift
    );
  }

  /** The zone is wide, so the hand is often still moving when it takes hold. That is no pump. */
  private stillArriving(offset: THREE.Vector3, dtMs: number): boolean {
    const a = this.arriving;
    if (!a) return false;
    const c = SHOTGUN_CONFIG.gestures.pumpHold.arrive;
    const speed = (offset.distanceTo(a.from) / Math.max(dtMs, 1)) * 1000;
    a.speed = Number.isFinite(a.speed) ? a.speed + (speed - a.speed) * (1 - Math.exp(-dtMs / 40)) : speed;
    a.from.copy(offset);
    a.ms += dtMs;
    a.slowMs = a.speed < c.speed ? a.slowMs + dtMs : 0;
    if (a.slowMs >= c.forMs || a.ms >= c.maxMs) this.arriving = null;
    return this.arriving !== null;
  }

  private followPump(input: ShotgunGestureInput, other: HandTransform, events: ShotgunEvent[]) {
    const g = SHOTGUN_CONFIG.gestures;
    const hand = withinReach(other.position, input.position);
    const reach = hand.distanceTo(input.position);
    // Too far to be true on screen as well, not just in depth
    const stretched = sightDistance(other.position, [input.position, input.position], Infinity) > g.pumpHold.max;
    const aside = this.aside(input, hand, reach);
    this.readout.pumpGrab = 1;
    const leaving = aside > g.pumpHold.maxAside || reach < g.pumpHold.min || stretched;
    const offset = hand.clone().sub(input.position);
    if (this.unseenMs > g.pumpHold.rejoinMs) this.arriving = { from: offset.clone(), speed: Infinity, slowMs: 0, ms: 0 };
    this.unseenMs = 0;
    this.readout.pumpDistance = aside;
    this.readout.attach = leaving ? 'letting go' : 'attached';
    if (leaving) {
      // Freeze the forend: a leaving hand must not finish a pump
      this.lettingGoMs += input.dtMs;
      if (this.lettingGoMs >= g.pumpHold.letGoMs) this.letGo(events, input.closed);
      return;
    }
    this.lettingGoMs = 0;
    if (input.mode === 'firing' || input.mode === 'loading') return;
    if (this.stillArriving(offset, input.dtMs)) {
      this.slide.grab();
      this.restReach = reach;
      this.meetHand(reach);
      this.world.copy(offset).normalize();
      this.local.copy(this.world).applyQuaternion(this.frame(input).invert());
      return;
    }
    const along = Math.abs(reach - this.restReach);
    if (aside > Math.max(g.aside.from, g.aside.share * along)) return;

    const now = hand.clone().sub(input.position).normalize();
    const adapt = 1 - Math.exp(-input.dtMs / g.aside.adaptMs);
    this.world.lerp(now, adapt).normalize();
    this.local.lerp(now.applyQuaternion(this.frame(input).invert()), adapt).normalize();

    const at = this.slide.update(reach, input.dtMs);
    let closed = input.closed;
    if (closed && at >= g.pump.startAt) {
      events.push({ type: 'PUMP_START' });
      closed = false;
    }
    if (closed) {
      this.wasBack = false;
      this.restReach += (reach - this.restReach) * adapt;
      return this.slide.settle(input.dtMs);
    }
    if (at >= g.pump.backAt && !this.wasBack) {
      this.wasBack = true;
      events.push({ type: 'PUMP_BACK' });
    }
    if (at <= g.pump.forwardAt) {
      this.wasBack = false;
      events.push({ type: 'PUMP_FORWARD' });
    }
  }

  private updateShell(input: ShotgunGestureInput, other: HandTransform, events: ShotgunEvent[]) {
    const g = SHOTGUN_CONFIG.gestures;
    const r = this.readout;
    const port = SHOTGUN_POINTS.loadingPort
      .clone()
      .applyQuaternion(input.quaternion)
      .add(input.position);
    const distance = softDistance(shellPoint(other), port);
    if (distance > g.pickUpClearance) this.mustClear = false;

    r.pickUp = THREE.MathUtils.clamp(input.otherScreenDrop, 0, 1);
    const low = this.pickUp.update(r.pickUp, input.dtMs);
    if (low && !this.mustClear) this.holdingShell = true;

    r.load = this.holdingShell ? closeness(distance, 0, g.load.maxDistance) : 0;
    if (!this.load.update(r.load, input.dtMs)) {
      this.tried = false;
      return;
    }
    if (this.tried || input.mode === 'firing' || input.mode === 'loading') return;
    this.tried = true;
    events.push({ type: 'LOAD_SHELL' });
  }

  /** The state machine took the shell, so the hand is empty again. */
  shellTaken() {
    this.holdingShell = false;
    this.mustClear = true;
    this.load.reset();
  }
}
