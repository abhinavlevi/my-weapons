import { AR_CONFIG } from '@/config/arConfig';

export type PistolMode =
  | 'holstered'
  | 'ready'
  | 'firing'
  | 'emptyLocked'
  | 'magOut'
  | 'magInserted'
  | 'racking';

export type TriggerSource = 'hand' | 'key';

export type PistolEvent =
  | { type: 'DRAW' }
  | { type: 'HOLSTER' }
  | { type: 'TRIGGER_PULL'; source: TriggerSource }
  | { type: 'TRIGGER_RELEASE'; source: TriggerSource }
  | { type: 'MAG_RELEASE' }
  | { type: 'MAG_INSERT'; rounds: number }
  | { type: 'RACK_GRAB' }
  /** The slide reached the rear while held */
  | { type: 'RACK_BACK' }
  | { type: 'RACK_LET_GO' }
  | { type: 'SET_SAFETY'; on: boolean }
  /** The timed part of firing or seating a magazine finished */
  | { type: 'SETTLE' };

export type PistolEffect =
  | 'shot'
  | 'dryClick'
  | 'magDropped'
  | 'magSeated'
  | 'liveRoundEjected'
  | 'slideForward'
  | 'slideLocked';

export interface PistolState {
  mode: PistolMode;
  /** Rounds in the seated magazine, or null when there is none */
  magazine: number | null;
  /** Separate from the magazine: a round can stay chambered with the magazine out */
  chambered: boolean;
  slideLocked: boolean;
  /** Only meaningful while racking */
  rackedBack: boolean;
  safetyOn: boolean;
  triggerHeld: Record<TriggerSource, boolean>;
}

export interface PistolResult {
  state: PistolState;
  effects: PistolEffect[];
  /** Why the event was refused, if it was */
  blocked: string | null;
}

export function initialPistol(): PistolState {
  return {
    mode: 'holstered',
    magazine: AR_CONFIG.pistol.magazineCapacity,
    chambered: true,
    slideLocked: false,
    rackedBack: false,
    safetyOn: false,
    triggerHeld: { hand: false, key: false },
  };
}

/** The mode the mechanism rests in, derived from its parts so the two can never disagree. */
export function restingMode(s: PistolState): PistolMode {
  if (s.magazine === null) return 'magOut';
  if (s.chambered) return 'ready';
  if (s.slideLocked && s.magazine === 0) return 'emptyLocked';
  return 'magInserted'; // seated, but the slide must be racked to chamber a round
}

/** Letting the slide go: strip a round from the magazine, or lock on an empty one. */
function letSlideGo(s: PistolState): { state: PistolState; effects: PistolEffect[] } {
  const next = { ...s, rackedBack: false };
  if (!s.rackedBack) return { state: next, effects: [] };
  if (s.magazine === 0) return { state: { ...next, slideLocked: true }, effects: ['slideLocked'] };
  if (s.magazine !== null) {
    next.magazine = s.magazine - 1;
    next.chambered = true;
  }
  return { state: { ...next, slideLocked: false }, effects: ['slideForward'] };
}

const MODE_NAME: Record<PistolMode, string> = {
  holstered: 'holstered',
  ready: 'ready',
  firing: 'the slide is cycling',
  emptyLocked: 'the slide is locked back',
  magOut: 'the magazine is out',
  magInserted: 'a magazine is in',
  racking: 'the slide is held',
};

export function pistolReducer(s: PistolState, event: PistolEvent): PistolResult {
  const ok = (state: PistolState, effects: PistolEffect[] = []): PistolResult => ({
    state,
    effects,
    blocked: null,
  });
  const block = (reason = MODE_NAME[s.mode], state = s): PistolResult => ({
    state,
    effects: [],
    blocked: reason,
  });
  const rest = (state: PistolState): PistolState => ({ ...state, mode: restingMode(state) });

  switch (event.type) {
    case 'DRAW':
      return s.mode === 'holstered' ? ok(rest(s)) : block('already drawn');

    case 'HOLSTER': {
      if (s.mode === 'holstered') return block();
      const released = s.mode === 'racking' ? letSlideGo(s) : { state: s, effects: [] };
      return ok({ ...released.state, mode: 'holstered' }, released.effects);
    }

    case 'SET_SAFETY':
      return ok({ ...s, safetyOn: event.on });

    case 'TRIGGER_RELEASE':
      return ok({ ...s, triggerHeld: { ...s.triggerHeld, [event.source]: false } });

    case 'TRIGGER_PULL': {
      if (s.triggerHeld[event.source]) return block('release the trigger first');
      // Even a refused pull must be released before the next one
      const held = { ...s, triggerHeld: { ...s.triggerHeld, [event.source]: true } };
      if (s.mode === 'holstered' || s.mode === 'firing' || s.mode === 'racking')
        return block(undefined, held);
      if (s.safetyOn) return block('the safety is on', held);
      if (!s.chambered) return ok(held, ['dryClick']);
      if (s.mode === 'magInserted') return block('the magazine is still seating', held);
      const loaded = s.magazine !== null && s.magazine > 0;
      return ok(
        {
          ...held,
          mode: 'firing',
          chambered: loaded,
          magazine: loaded ? s.magazine! - 1 : s.magazine,
          // Only an empty magazine holds the slide back; with none in, it closes on nothing
          slideLocked: s.magazine === 0,
        },
        s.magazine === 0 ? ['shot', 'slideLocked'] : ['shot']
      );
    }

    case 'SETTLE':
      return s.mode === 'firing' || s.mode === 'magInserted' ? ok(rest(s)) : block('nothing to settle');

    case 'MAG_RELEASE':
      if (s.mode === 'holstered' || s.mode === 'firing' || s.mode === 'racking') return block();
      if (s.magazine === null) return block();
      return ok({ ...s, magazine: null, mode: 'magOut' }, ['magDropped']);

    case 'MAG_INSERT':
      if (s.mode !== 'magOut') return block();
      return ok(
        {
          ...s,
          magazine: Math.min(Math.max(Math.floor(event.rounds), 0), AR_CONFIG.pistol.magazineCapacity),
          mode: 'magInserted',
        },
        ['magSeated']
      );

    case 'RACK_GRAB':
      if (s.mode === 'holstered' || s.mode === 'firing' || s.mode === 'racking') return block();
      return ok({ ...s, mode: 'racking', rackedBack: false });

    case 'RACK_BACK':
      if (s.mode !== 'racking') return block('the slide is not held');
      if (s.rackedBack) return block('the slide is already back');
      return ok(
        { ...s, rackedBack: true, chambered: false },
        s.chambered ? ['liveRoundEjected'] : []
      );

    case 'RACK_LET_GO': {
      if (s.mode !== 'racking') return block('the slide is not held');
      const { state, effects } = letSlideGo(s);
      return ok(rest(state), effects);
    }
  }
}
