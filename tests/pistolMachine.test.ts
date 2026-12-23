import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initialPistol,
  pistolReducer,
  restingMode,
  type PistolEffect,
  type PistolEvent,
  type PistolMode,
  type PistolState,
} from '@/lib/pistolMachine';

const make = (over: Partial<PistolState>): PistolState => ({ ...initialPistol(), ...over });

const STATES = {
  holstered: make({}),
  ready: make({ mode: 'ready' }),
  firing: make({ mode: 'firing', magazine: 16 }),
  emptyLocked: make({ mode: 'emptyLocked', magazine: 0, chambered: false, slideLocked: true }),
  magOut: make({ mode: 'magOut', magazine: null, chambered: false, slideLocked: true }),
  magInserted: make({ mode: 'magInserted', chambered: false, slideLocked: true }),
  racking: make({ mode: 'racking' }),
} satisfies Record<PistolMode, PistolState>;

const EVENTS = {
  draw: { type: 'DRAW' },
  holster: { type: 'HOLSTER' },
  pull: { type: 'TRIGGER_PULL', source: 'hand' },
  release: { type: 'TRIGGER_RELEASE', source: 'hand' },
  magRelease: { type: 'MAG_RELEASE' },
  magInsert: { type: 'MAG_INSERT', rounds: 17 },
  grab: { type: 'RACK_GRAB' },
  back: { type: 'RACK_BACK' },
  letGo: { type: 'RACK_LET_GO' },
  safety: { type: 'SET_SAFETY', on: true },
  settle: { type: 'SETTLE' },
} satisfies Record<string, PistolEvent>;

type Row = Record<keyof typeof EVENTS, PistolMode | 'blocked'>;
const X = 'blocked';

/** Every state against every event: the state it leads to, or blocked. */
const TABLE: Record<PistolMode, Row> = {
  holstered:   { draw: 'ready', holster: X, pull: X, release: 'holstered', magRelease: X, magInsert: X, grab: X, back: X, letGo: X, safety: 'holstered', settle: X },
  ready:       { draw: X, holster: 'holstered', pull: 'firing', release: 'ready', magRelease: 'magOut', magInsert: X, grab: 'racking', back: X, letGo: X, safety: 'ready', settle: X },
  firing:      { draw: X, holster: 'holstered', pull: X, release: 'firing', magRelease: X, magInsert: X, grab: X, back: X, letGo: X, safety: 'firing', settle: 'ready' },
  emptyLocked: { draw: X, holster: 'holstered', pull: 'emptyLocked', release: 'emptyLocked', magRelease: 'magOut', magInsert: X, grab: 'racking', back: X, letGo: X, safety: 'emptyLocked', settle: X },
  magOut:      { draw: X, holster: 'holstered', pull: 'magOut', release: 'magOut', magRelease: X, magInsert: 'magInserted', grab: 'racking', back: X, letGo: X, safety: 'magOut', settle: X },
  magInserted: { draw: X, holster: 'holstered', pull: 'magInserted', release: 'magInserted', magRelease: 'magOut', magInsert: X, grab: 'racking', back: X, letGo: X, safety: 'magInserted', settle: 'magInserted' },
  racking:     { draw: X, holster: 'holstered', pull: X, release: 'racking', magRelease: X, magInsert: X, grab: X, back: 'racking', letGo: 'ready', safety: 'racking', settle: X },
};

for (const mode of Object.keys(TABLE) as PistolMode[]) {
  for (const name of Object.keys(EVENTS) as (keyof typeof EVENTS)[]) {
    const want = TABLE[mode][name];
    test(`${mode} + ${name} -> ${want}`, () => {
      const before = STATES[mode];
      const { state, effects, blocked } = pistolReducer(before, EVENTS[name]);
      if (want === X) {
        assert.ok(blocked);
        assert.deepEqual(effects, []);
        // Nothing mechanical may change when an action is refused
        assert.deepEqual({ ...state, triggerHeld: null }, { ...before, triggerHeld: null });
      } else {
        assert.equal(blocked, null);
        assert.equal(state.mode, want);
      }
    });
  }
}

function run(start: PistolState, ...events: PistolEvent[]) {
  const effects: PistolEffect[] = [];
  let state = start;
  for (const e of events) {
    const r = pistolReducer(state, e);
    state = r.state;
    effects.push(...r.effects);
  }
  return { state, effects };
}
const { draw, pull, release, settle, grab, back, letGo, magRelease, magInsert } = EVENTS;
const shot = [pull, release, settle];
const rack = [grab, back, letGo];

test('one shot per pull: holding the trigger does not fire again', () => {
  const { state, effects } = run(STATES.ready, pull, settle, pull, pull);
  assert.deepEqual(effects, ['shot']);
  assert.equal(state.magazine, 16);
  assert.equal(run(state, release, pull).effects[0], 'shot');
});

test('a pull refused while cycling must still be released', () => {
  const firing = run(STATES.ready, pull, release).state;
  assert.deepEqual(run(firing, pull, settle, pull).effects, []);
});

test('17+1: eighteen shots, then the slide locks and the trigger only clicks', () => {
  let state = run(initialPistol(), draw).state;
  for (let i = 1; i <= 18; i++) {
    const r = run(state, ...shot);
    assert.ok(r.effects.includes('shot'), `shot ${i}`);
    assert.equal(r.effects.includes('slideLocked'), i === 18);
    state = r.state;
  }
  assert.equal(state.mode, 'emptyLocked');
  assert.deepEqual([state.magazine, state.chambered, state.slideLocked], [0, false, true]);
  assert.deepEqual(run(state, ...shot).effects, ['dryClick']);
});

test('empty reload: out, in, rack, ready with 16+1', () => {
  const { state, effects } = run(STATES.emptyLocked, magRelease, magInsert, settle, ...rack);
  assert.deepEqual(effects, ['magDropped', 'magSeated', 'slideForward']);
  assert.equal(state.mode, 'ready');
  assert.deepEqual([state.magazine, state.chambered, state.slideLocked], [16, true, false]);
});

test('reload with a round chambered needs no rack and keeps the round', () => {
  const { state } = run(STATES.ready, magRelease, magInsert, settle);
  assert.equal(state.mode, 'ready');
  assert.deepEqual([state.magazine, state.chambered], [17, true]);
});

test('no firing during the moment a magazine is seating', () => {
  assert.deepEqual(run(STATES.ready, magRelease, magInsert, pull).effects, ['magDropped', 'magSeated']);
});

test('magazine out: the chambered round fires once, slide does not lock', () => {
  const { state, effects } = run(STATES.ready, magRelease, ...shot);
  assert.deepEqual(effects, ['magDropped', 'shot']);
  assert.equal(state.mode, 'magOut');
  assert.deepEqual([state.chambered, state.slideLocked], [false, false]);
  assert.deepEqual(run(state, pull).effects, ['dryClick']);
});

test('racking a loaded chamber ejects one round and loads the next', () => {
  const { state, effects } = run(STATES.ready, ...rack);
  assert.deepEqual(effects, ['liveRoundEjected', 'slideForward']);
  assert.deepEqual([state.magazine, state.chambered], [16, true]);
});

test('half a rack changes nothing', () => {
  assert.deepEqual(run(STATES.ready, grab, letGo).state, STATES.ready);
  assert.deepEqual(run(STATES.magInserted, grab, letGo).state, STATES.magInserted);
  assert.deepEqual(run(STATES.emptyLocked, grab, letGo).state, STATES.emptyLocked);
});

test('racking on an empty magazine locks the slide again', () => {
  const { state } = run(STATES.emptyLocked, ...rack);
  assert.equal(state.mode, 'emptyLocked');
  assert.equal(state.slideLocked, true);
});

test('racking with no magazine closes the slide on an empty chamber', () => {
  const { state } = run(STATES.magOut, ...rack);
  assert.equal(state.mode, 'magOut');
  assert.deepEqual([state.chambered, state.slideLocked], [false, false]);
});

test('safety blocks the trigger but not reloading or racking', () => {
  const safe = { ...STATES.ready, safetyOn: true };
  assert.equal(pistolReducer(safe, pull).blocked, 'the safety is on');
  assert.equal(run(safe, ...rack).state.magazine, 16);
  assert.equal(run(safe, magRelease).state.mode, 'magOut');
});

test('drawing again resumes exactly where the pistol was left', () => {
  for (const mode of ['ready', 'emptyLocked', 'magOut', 'magInserted'] as const) {
    assert.deepEqual(run(STATES[mode], { type: 'HOLSTER' }, draw).state, STATES[mode]);
  }
});

test('losing the hand mid-rack lets the slide go', () => {
  const { state, effects } = run(STATES.magInserted, grab, back, { type: 'HOLSTER' }, draw);
  assert.deepEqual(effects, ['slideForward']);
  assert.equal(state.mode, 'ready');
});

test('random play never breaks the rules', () => {
  const all = Object.values(EVENTS).filter((e) => e.type !== 'SET_SAFETY');
  let seed = 7;
  let s = initialPistol();
  for (let i = 0; i < 20000; i++) {
    seed = (seed * 16807) % 2147483647;
    const before = s;
    const r = pistolReducer(s, all[seed % all.length]);
    s = r.state;
    assert.ok(s.magazine === null || (s.magazine >= 0 && s.magazine <= 17));
    if (r.effects.includes('shot')) assert.ok(before.chambered);
    if (s.chambered) assert.equal(s.slideLocked, false);
    if (!['holstered', 'firing', 'racking', 'magInserted'].includes(s.mode))
      assert.equal(s.mode, restingMode(s));
  }
});
