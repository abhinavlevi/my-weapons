import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initialShotgun,
  restingMode,
  shotgunReducer,
  type ShotgunEffect,
  type ShotgunEvent,
  type ShotgunMode,
  type ShotgunState,
} from '@/weapons/shotgun/machine';

const HELD = { hand: true, key: false };
const make = (over: Partial<ShotgunState>): ShotgunState => ({ ...initialShotgun(), ...over });

/** Each state with the second hand on the pump... */
const STATES = {
  holstered: make({}),
  ready: make({ mode: 'ready', pumpHeld: HELD }),
  firing: make({ mode: 'firing', chamber: 'spent', pumpHeld: HELD }),
  spent: make({ mode: 'spent', chamber: 'spent', pumpHeld: HELD }),
  empty: make({ mode: 'empty', chamber: 'empty', pumpHeld: HELD }),
  pumping: make({ mode: 'pumping', action: 'moving', pumpHeld: HELD }),
  loading: make({ mode: 'loading', tube: 3, pumpHeld: HELD }),
} satisfies Record<ShotgunMode, ShotgunState>;

const EVENTS = {
  draw: { type: 'DRAW' },
  holster: { type: 'HOLSTER' },
  pull: { type: 'TRIGGER_PULL', source: 'hand' },
  release: { type: 'TRIGGER_RELEASE', source: 'hand' },
  grab: { type: 'PUMP_GRAB', source: 'hand' },
  letGo: { type: 'PUMP_LET_GO', source: 'hand' },
  start: { type: 'PUMP_START' },
  back: { type: 'PUMP_BACK' },
  forward: { type: 'PUMP_FORWARD' },
  load: { type: 'LOAD_SHELL' },
  safety: { type: 'SET_SAFETY', on: true },
  settle: { type: 'SETTLE' },
} satisfies Record<string, ShotgunEvent>;

type Row = Record<keyof typeof EVENTS, ShotgunMode | 'blocked'>;
const X = 'blocked';

/** Every state against every event, both hands on. */
const TABLE: Record<ShotgunMode, Row> = {
  holstered: { draw: 'ready', holster: X, pull: X, release: 'holstered', grab: X, letGo: 'holstered', start: X, back: X, forward: X, load: X, safety: 'holstered', settle: X },
  ready:     { draw: X, holster: 'holstered', pull: 'firing', release: 'ready', grab: 'ready', letGo: 'ready', start: 'pumping', back: X, forward: X, load: X, safety: 'ready', settle: X },
  firing:    { draw: X, holster: 'holstered', pull: X, release: 'firing', grab: 'firing', letGo: 'firing', start: X, back: X, forward: X, load: X, safety: 'firing', settle: 'spent' },
  spent:     { draw: X, holster: 'holstered', pull: X, release: 'spent', grab: 'spent', letGo: 'spent', start: 'pumping', back: X, forward: X, load: X, safety: 'spent', settle: X },
  empty:     { draw: X, holster: 'holstered', pull: 'empty', release: 'empty', grab: 'empty', letGo: 'empty', start: 'pumping', back: X, forward: X, load: X, safety: 'empty', settle: X },
  pumping:   { draw: X, holster: 'holstered', pull: X, release: 'pumping', grab: 'pumping', letGo: 'pumping', start: X, back: 'pumping', forward: 'ready', load: X, safety: 'pumping', settle: X },
  loading:   { draw: X, holster: 'holstered', pull: X, release: 'loading', grab: 'loading', letGo: 'loading', start: X, back: X, forward: X, load: X, safety: 'loading', settle: 'ready' },
};

for (const mode of Object.keys(TABLE) as ShotgunMode[]) {
  test(`${mode}: every event leads where it should`, () => {
    for (const name of Object.keys(EVENTS) as (keyof typeof EVENTS)[]) {
      const before = STATES[mode];
      const r = shotgunReducer(before, EVENTS[name]);
      const want = TABLE[mode][name];
      assert.equal(r.blocked === null ? r.state.mode : X, want, `${mode} + ${name}`);
      if (want === X) {
        assert.equal(r.state.tube, before.tube);
        assert.equal(r.state.chamber, before.chamber);
        assert.equal(r.state.mode, mode);
      }
    }
  });
}

const OFF: ShotgunEvent = { type: 'PUMP_LET_GO', source: 'hand' };
const pull: ShotgunEvent[] = [EVENTS.pull, EVENTS.release];
const fire: ShotgunEvent[] = [...pull, EVENTS.settle];
const pump: ShotgunEvent[] = [EVENTS.start, EVENTS.back, EVENTS.forward];
const load: ShotgunEvent[] = [EVENTS.load, EVENTS.settle];

function run(state: ShotgunState, ...events: ShotgunEvent[]) {
  const effects: ShotgunEffect[] = [];
  for (const e of events) {
    const r = shotgunReducer(state, e);
    state = r.state;
    effects.push(...r.effects);
  }
  return { state, effects };
}
const count = (effects: ShotgunEffect[], e: ShotgunEffect) => effects.filter((x) => x === e).length;

test('starts with 5 in the tube plus 1 chambered', () => {
  const s = initialShotgun();
  assert.deepEqual([s.tube, s.chamber], [5, 'live']);
});

test('fires once, then not again until pumped fully back and fully forward', () => {
  const one = run(STATES.ready, ...fire, ...pull, ...pull);
  assert.equal(count(one.effects, 'shot'), 1);
  assert.deepEqual([one.state.tube, one.state.chamber], [5, 'spent']);
  const half = run(one.state, EVENTS.start, EVENTS.forward, ...pull);
  assert.equal(count(half.effects, 'shot'), 0);
  assert.equal(half.state.mode, 'spent');
  const back = run(one.state, EVENTS.start, EVENTS.back, ...pull);
  assert.equal(count(back.effects, 'shot'), 0);
  const full = run(one.state, ...pump, ...pull);
  assert.deepEqual(full.effects, ['pumpBack', 'spentEjected', 'pumpForward', 'shellChambered', 'shot']);
  assert.equal(full.state.tube, 4);
});

test('six shots in all, then a dry click', () => {
  let s = STATES.ready;
  let shots = 0;
  for (let i = 0; i < 9; i++) {
    const r = run(s, ...fire, ...pump);
    s = r.state;
    shots += count(r.effects, 'shot');
  }
  assert.equal(shots, 6);
  assert.deepEqual([s.mode, s.tube, s.chamber], ['empty', 0, 'empty']);
  assert.deepEqual(run(s, ...pull).effects, ['dryClick']);
});

test('pumping a live shell ejects it, and a half pump ejects nothing', () => {
  const full = run(STATES.ready, ...pump);
  assert.deepEqual(full.effects, ['pumpBack', 'liveEjected', 'pumpForward', 'shellChambered']);
  assert.deepEqual([full.state.tube, full.state.chamber], [4, 'live']);
  const half = run(STATES.ready, EVENTS.start, EVENTS.forward);
  assert.deepEqual(half.effects, []);
  assert.deepEqual(half.state, STATES.ready);
});

test('one hand cannot pump', () => {
  const s = make({ mode: 'spent', chamber: 'spent' });
  for (const e of pump) assert.ok(shotgunReducer(s, e).blocked);
  // Let go with the pump back: it stays back, does not fire, and finishes once held again
  const open = run(STATES.spent, EVENTS.start, EVENTS.back, OFF).state;
  assert.ok(shotgunReducer(open, EVENTS.forward).blocked);
  assert.ok(shotgunReducer(open, EVENTS.pull).blocked);
  assert.equal(run(open, EVENTS.grab, EVENTS.forward).state.mode, 'ready');
});

test('a trigger held through a pump does not fire', () => {
  const r = run(STATES.spent, EVENTS.pull, ...pump);
  assert.equal(count(r.effects, 'shot'), 0);
  assert.equal(count(run(r.state, EVENTS.release, EVENTS.pull).effects, 'shot'), 1);
});

test('loading: one at a time, chamber untouched, full tube refuses', () => {
  let s = make({ mode: 'empty', chamber: 'empty', tube: 0 });
  assert.ok(shotgunReducer(run(s, EVENTS.load).state, EVENTS.load).blocked, 'still sliding in');
  for (let i = 1; i <= 5; i++) {
    s = run(s, ...load).state;
    assert.deepEqual([s.tube, s.chamber], [i, 'empty']);
  }
  const over = shotgunReducer(s, EVENTS.load);
  assert.equal(over.state.tube, 5);
  assert.deepEqual(over.effects, ['tubeFull']);
});

test('loading can stop partway, then pump and fire what is loaded', () => {
  const s = make({ mode: 'empty', chamber: 'empty', tube: 0 });
  const r = run(s, ...load, ...load, EVENTS.grab, ...pump, ...fire, ...pump, ...fire, ...pump, ...pull);
  assert.equal(count(r.effects, 'shot'), 2);
  assert.equal(r.effects.at(-1), 'dryClick');
});

test('loading is refused while the hand is on the pump, and works with the action open', () => {
  assert.ok(shotgunReducer({ ...STATES.empty, tube: 0 }, EVENTS.load).blocked);
  const open = run(STATES.spent, EVENTS.start, EVENTS.back, OFF).state;
  const r = run({ ...open, tube: 2 }, ...load);
  assert.deepEqual([r.state.mode, r.state.tube, r.state.action], ['pumping', 3, 'back']);
});

test('safety blocks firing only', () => {
  const s = run(STATES.ready, EVENTS.safety).state;
  assert.equal(shotgunReducer(s, EVENTS.pull).blocked, 'the safety is on');
  assert.equal(run(s, ...pump).state.tube, 4);
});

test('putting it away keeps shells, chamber and a half-done pump', () => {
  for (const s of [STATES.ready, STATES.spent, run(STATES.spent, EVENTS.start, EVENTS.back).state]) {
    const back = run(s, EVENTS.holster, EVENTS.draw).state;
    assert.deepEqual([back.mode, back.tube, back.chamber, back.action], [s.mode, s.tube, s.chamber, s.action]);
    assert.deepEqual(back.pumpHeld, { hand: false, key: false });
  }
});

test('10,000 random events: counts stay valid and shells are never invented', () => {
  let seed = 5;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const all = Object.values(EVENTS).concat(OFF as never) as ShotgunEvent[];
  let s = initialShotgun();
  const live = (x: ShotgunState) => x.tube + (x.chamber === 'live' ? 1 : 0);
  for (let i = 0; i < 10000; i++) {
    let e = all[Math.floor(next() * all.length)];
    if (e.type === 'SET_SAFETY') e = { type: 'SET_SAFETY', on: false };
    const r = shotgunReducer(s, e);
    const used = count(r.effects, 'shot') + count(r.effects, 'liveEjected') - count(r.effects, 'shellLoaded');
    assert.equal(live(r.state), live(s) - used);
    assert.ok(r.state.tube >= 0 && r.state.tube <= 5);
    if (!['holstered', 'firing', 'loading'].includes(r.state.mode))
      assert.equal(r.state.mode, restingMode(r.state));
    s = r.state;
  }
});
