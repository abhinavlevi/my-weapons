import type { Quaternion, Vector3 } from 'three';
import type { HandTransform } from '@/types/ar';
import { regrip } from '@/weapons/shared/hold';
import { ShotgunAim } from './aim';
import { SHOTGUN_CONFIG } from './config';
import { ShotgunGestures } from './gestures';
import {
  initialShotgun,
  shotgunReducer,
  type ShotgunEffect,
  type ShotgunEvent,
  type ShotgunState,
} from './machine';

/**
 * The whole shotgun without its graphics: hands and keys in, pose, state and effects out.
 * The app and the tests run this same code.
 */
export class ShotgunLoop {
  state: ShotgunState = initialShotgun();
  lastBlocked = '';
  readonly aim = new ShotgunAim();
  readonly gestures = new ShotgunGestures();
  private settleAt = Infinity;
  private keyPumpAt: number | null = null;
  /** Sounds, flashes and the like; set by whoever draws the gun */
  onEffect: (effect: ShotgunEffect) => void;

  /** The other hand took or left the forend; for recordings */
  onHold: (on: boolean) => void = () => {};

  constructor(onEffect: (effect: ShotgunEffect) => void = () => {}) {
    this.onEffect = onEffect;
  }

  get bothHands() {
    return this.state.pumpHeld.hand || this.state.pumpHeld.key;
  }

  get keyPumping() {
    return this.keyPumpAt !== null;
  }

  dispatch(event: ShotgunEvent, now: number) {
    const a = SHOTGUN_CONFIG.action;
    const { state, effects, blocked } = shotgunReducer(this.state, event);
    this.state = state;
    effects.forEach((e) => this.onEffect(e));
    if (event.type === 'PUMP_GRAB' || event.type === 'PUMP_LET_GO') this.onHold(event.type === 'PUMP_GRAB');
    if (effects.includes('shot')) this.settleAt = now + a.firingMs;
    if (effects.includes('shellLoaded')) {
      this.settleAt = now + a.loadingMs;
      this.gestures.shellTaken();
    }
    if (blocked && event.type !== 'SETTLE')
      this.lastBlocked = `${event.type.toLowerCase().replace(/_/g, ' ')}: ${blocked}`;
  }

  /** The pump hand as last seen, moving with the gun while tracking misses it */
  carried: HandTransform | null = null;
  private lastPump: { hand: HandTransform; toGun: Quaternion; at: Vector3 } | null = null;

  private carry(other: HandTransform | null) {
    this.carried = null;
    if (!this.state.pumpHeld.hand) {
      this.lastPump = null;
      return;
    }
    const { position, quaternion } = this.aim;
    if (other) {
      this.lastPump = { hand: other, toGun: quaternion.clone().invert(), at: position.clone() };
    } else if (this.lastPump) {
      const { hand, toGun, at } = this.lastPump;
      const turn = quaternion.clone().multiply(toGun);
      const move = (p: Vector3) => p.clone().sub(at).applyQuaternion(turn).add(position);
      this.carried = {
        ...hand,
        position: move(hand.position),
        quaternion: turn.clone().multiply(hand.quaternion),
        points: hand.points.map(move),
      };
    }
  }

  /** Every rendered frame: where the gun is drawn. `other` is null when that hand is not seen. */
  place(trigger: HandTransform, other: HandTransform | null, dt: number, pocket: Vector3 | null = null) {
    const held = this.state.pumpHeld;
    this.aim.update(
      regrip(trigger, SHOTGUN_CONFIG.grip),
      other?.position ?? null,
      held.hand ? 'hand' : held.key ? 'key' : null,
      dt,
      pocket
    );
    this.carry(other);
  }

  /** Timers: call every rendered frame. */
  tick(now: number) {
    if (now >= this.settleAt) {
      this.settleAt = Infinity;
      this.dispatch({ type: 'SETTLE' }, now);
    }
    if (this.keyPumpAt === null) return;
    const t = now - this.keyPumpAt;
    const a = SHOTGUN_CONFIG.action;
    if (this.state.mode !== 'pumping') this.keyPumpAt = null;
    else if (t >= a.keyPumpForwardMs) {
      this.keyPumpAt = null;
      this.dispatch({ type: 'PUMP_FORWARD' }, now);
    } else if (t >= a.keyPumpBackMs && this.state.action === 'moving') {
      this.dispatch({ type: 'PUMP_BACK' }, now);
    }
  }

  /** Every new detection. */
  detect(
    input: {
      gun: HandTransform | null;
      other: HandTransform | null;
      otherGone: boolean;
      otherMissingMs: number;
      otherScreenDrop: number;
      dtMs: number;
    },
    now: number
  ) {
    const events = this.gestures.update({
      ...input,
      gun: input.gun && regrip(input.gun, SHOTGUN_CONFIG.grip),
      position: this.aim.grip,
      quaternion: this.aim.quaternion,
      droop: this.aim.droop,
      mode: this.state.mode,
      tubeFull: this.state.tube >= SHOTGUN_CONFIG.action.tubeCapacity,
      closed: this.state.action === 'closed',
    });
    for (const e of events) this.dispatch(e, now);
    return events;
  }

  /** One full pump from the keyboard; finishes a half-done one. */
  keyPump(now: number) {
    if (this.keyPumping) return;
    if (this.state.action === 'closed') this.dispatch({ type: 'PUMP_START' }, now);
    if (this.state.mode === 'pumping' && this.bothHands)
      this.keyPumpAt =
        this.state.action === 'back' ? now - SHOTGUN_CONFIG.action.keyPumpBackMs : now;
  }

  putAway(now: number) {
    if (this.state.mode === 'holstered') return;
    this.dispatch({ type: 'HOLSTER' }, now);
    this.dispatch({ type: 'TRIGGER_RELEASE', source: 'hand' }, now);
    this.gestures.reset();
    this.aim.reset();
    this.settleAt = Infinity;
    this.keyPumpAt = null;
  }
}

