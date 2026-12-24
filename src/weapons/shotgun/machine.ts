import { SHOTGUN_CONFIG } from './config';

export type ShotgunMode =
  | 'holstered'
  /** Live shell chambered, action closed */
  | 'ready'
  | 'firing'
  /** Fired shell still in the chamber: must be pumped */
  | 'spent'
  /** Nothing in the chamber, action closed */
  | 'empty'
  /** The forend has left the front */
  | 'pumping'
  /** A shell is sliding into the tube */
  | 'loading';

export type Source = 'hand' | 'key';

export type ShotgunEvent =
  | { type: 'DRAW' }
  | { type: 'HOLSTER' }
  | { type: 'TRIGGER_PULL'; source: Source }
  | { type: 'TRIGGER_RELEASE'; source: Source }
  /** Second hand on or off the forend */
  | { type: 'PUMP_GRAB'; source: Source }
  | { type: 'PUMP_LET_GO'; source: Source }
  /** The forend leaves the front, reaches the rear, returns to the front */
  | { type: 'PUMP_START' }
  | { type: 'PUMP_BACK' }
  | { type: 'PUMP_FORWARD' }
  | { type: 'LOAD_SHELL' }
  | { type: 'SET_SAFETY'; on: boolean }
  /** The timed part of firing or loading finished */
  | { type: 'SETTLE' };

export type ShotgunEffect =
  | 'shot'
  | 'dryClick'
  | 'pumpBack'
  | 'pumpForward'
  | 'spentEjected'
  | 'liveEjected'
  | 'shellChambered'
  | 'shellLoaded'
  | 'tubeFull';

export interface ShotgunState {
  mode: ShotgunMode;
  /** Shells in the tube, not counting the chamber */
  tube: number;
  chamber: 'live' | 'spent' | 'empty';
  /** 'back' = has been fully back since it was last closed */
  action: 'closed' | 'moving' | 'back';
  pumpHeld: Record<Source, boolean>;
  safetyOn: boolean;
  triggerHeld: Record<Source, boolean>;
}

export interface ShotgunResult {
  state: ShotgunState;
  effects: ShotgunEffect[];
  /** Why the event was refused, if it was */
  blocked: string | null;
}

export function initialShotgun(): ShotgunState {
  return {
    mode: 'holstered',
    tube: SHOTGUN_CONFIG.action.tubeCapacity,
    chamber: 'live',
    action: 'closed',
    pumpHeld: { hand: false, key: false },
    safetyOn: false,
    triggerHeld: { hand: false, key: false },
  };
}

export const bothHands = (s: ShotgunState) => s.pumpHeld.hand || s.pumpHeld.key;

/** The mode the mechanism rests in, derived from its parts so the two can never disagree. */
export function restingMode(s: ShotgunState): ShotgunMode {
  if (s.action !== 'closed') return 'pumping';
  if (s.chamber === 'live') return 'ready';
  return s.chamber;
}

const MODE_NAME: Record<ShotgunMode, string> = {
  holstered: 'holstered',
  ready: 'ready',
  firing: 'still recoiling',
  spent: 'pump it first',
  empty: 'nothing chambered',
  pumping: 'the pump is not fully forward',
  loading: 'a shell is going in',
};

export function shotgunReducer(s: ShotgunState, event: ShotgunEvent): ShotgunResult {
  const ok = (state: ShotgunState, effects: ShotgunEffect[] = []): ShotgunResult => ({
    state,
    effects,
    blocked: null,
  });
  const block = (
    reason = MODE_NAME[s.mode],
    state = s,
    effects: ShotgunEffect[] = []
  ): ShotgunResult => ({ state, effects, blocked: reason });
  const rest = (state: ShotgunState): ShotgunState => ({ ...state, mode: restingMode(state) });
  const busy = s.mode === 'holstered' || s.mode === 'firing' || s.mode === 'loading';

  switch (event.type) {
    case 'DRAW':
      return s.mode === 'holstered' ? ok(rest(s)) : block('already drawn');

    case 'HOLSTER':
      // The mechanism stays exactly as it was, half pumped or not
      if (s.mode === 'holstered') return block();
      return ok({ ...s, mode: 'holstered', pumpHeld: { hand: false, key: false } });

    case 'SET_SAFETY':
      return ok({ ...s, safetyOn: event.on });

    case 'TRIGGER_RELEASE':
      return ok({ ...s, triggerHeld: { ...s.triggerHeld, [event.source]: false } });

    case 'TRIGGER_PULL': {
      if (s.triggerHeld[event.source]) return block('release the trigger first');
      // Even a refused pull must be released before the next one
      const held = { ...s, triggerHeld: { ...s.triggerHeld, [event.source]: true } };
      if (busy || s.mode === 'pumping') return block(undefined, held);
      if (s.safetyOn) return block('the safety is on', held);
      if (s.chamber === 'spent') return block(undefined, held);
      if (s.chamber === 'empty') return ok(held, ['dryClick']);
      return ok({ ...held, mode: 'firing', chamber: 'spent' }, ['shot']);
    }

    case 'SETTLE':
      return s.mode === 'firing' || s.mode === 'loading' ? ok(rest(s)) : block('nothing to settle');

    case 'PUMP_GRAB':
      if (s.mode === 'holstered') return block();
      return ok({ ...s, pumpHeld: { ...s.pumpHeld, [event.source]: true } });

    case 'PUMP_LET_GO':
      // The forend stays where it was left
      return ok({ ...s, pumpHeld: { ...s.pumpHeld, [event.source]: false } });

    case 'PUMP_START':
      if (busy) return block();
      if (!bothHands(s)) return block('needs a hand on the pump');
      if (s.action !== 'closed') return block('already pumping');
      return ok({ ...s, mode: 'pumping', action: 'moving' });

    case 'PUMP_BACK':
      if (s.mode !== 'pumping') return block('the pump has not moved');
      if (!bothHands(s)) return block('needs a hand on the pump');
      if (s.action === 'back') return block('already fully back');
      return ok(
        { ...s, action: 'back', chamber: 'empty' },
        s.chamber === 'live'
          ? ['pumpBack', 'liveEjected']
          : s.chamber === 'spent'
            ? ['pumpBack', 'spentEjected']
            : ['pumpBack']
      );

    case 'PUMP_FORWARD': {
      if (s.mode !== 'pumping') return block('the pump has not moved');
      if (!bothHands(s)) return block('needs a hand on the pump');
      // A half pump changes nothing
      if (s.action !== 'back') return ok(rest({ ...s, action: 'closed' }));
      if (s.tube === 0) return ok(rest({ ...s, action: 'closed' }), ['pumpForward']);
      return ok(rest({ ...s, action: 'closed', tube: s.tube - 1, chamber: 'live' }), [
        'pumpForward',
        'shellChambered',
      ]);
    }

    case 'LOAD_SHELL':
      if (busy) return block();
      if (bothHands(s)) return block('take your hand off the pump first');
      if (s.tube >= SHOTGUN_CONFIG.action.tubeCapacity)
        return block('the tube is full', s, ['tubeFull']);
      return ok({ ...s, mode: 'loading', tube: s.tube + 1 }, ['shellLoaded']);
  }
}
