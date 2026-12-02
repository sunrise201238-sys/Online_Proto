import '../tools/maps/arena_files.mjs';   // (the modelled maps' data from their files, before any arena is asked for)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatchState, tickMatch, emptyInput } from '../src/sim/index.js';
import { normalizeFrame } from '../src/sim/inputqueue.js';

// THE SPRINT IS ITS HOLD (b1105oz; user 2026-12-02, of the Guide's line "On PC, double-tap the sprint key to keep sprinting.": "I
// actually want you to remove this mechanics for both desktop and mobile ends without changing the gameplay/other controls/behavior.").
// A frame's `boost`, the key held or the stick's head against its ring, is the only thing that sprints. Until then a frame could
// carry a lock too (`sprintLocked`, set by two quick presses of the sprint key), which kept the sprint on without the hold. The field
// is no longer part of a frame, and a frame that still carries it (a page of an older build) walks and sprints by its `boost` alone.
const MS = 16, DT = 0.016;
const run = (frameAt, ticks = 90) => {
  const m = createMatchState({ mapKey: 'arena1', p1UnitKey: 'unit1', p2UnitKey: 'unit1', startTime: 1000 });
  const f = m.fighters.p1, x0 = f.pos.x, z0 = f.pos.z;
  let now = 1000;
  for (let n = 0; n < ticks; n += 1) { now += MS; tickMatch(m, { p1: { ...emptyInput(), ...frameAt(n) }, p2: emptyInput() }, now, DT); }
  return { x: f.pos.x, z: f.pos.z, went: Math.hypot(f.pos.x - x0, f.pos.z - z0), boost: f.boost };
};
const along = (f) => ({ moveX: 0, moveZ: 1, ...f });   // (along the field's length, clear of the walls for the run's 1.44 s)

test('the hold sprints, and nothing else does: a frame with the old lock set and no hold walks', () => {
  const walk = run(() => along({})), sprint = run(() => along({ boost: true }));
  assert.ok(sprint.went > walk.went * 1.3, `the sprint goes further than the walk (${sprint.went.toFixed(2)} against ${walk.went.toFixed(2)})`);
  const locked = run(() => along({ boost: false, sprintLocked: true }));
  assert.deepEqual({ x: locked.x, z: locked.z }, { x: walk.x, z: walk.z }, 'the lock without the hold is a walk, to the last digit');
  const both = run(() => along({ boost: true, sprintLocked: true }));
  assert.deepEqual({ x: both.x, z: both.z }, { x: sprint.x, z: sprint.z }, 'and with the hold it is the hold\'s sprint, no other');
});

test('the sprint ends with the hold: let go, the unit walks on, lock or no lock in the frames', () => {
  const held = (n) => n < 40;   // the key down for 40 ticks, then up, the direction still held
  const plain = run((n) => along({ boost: held(n) })), flagged = run((n) => along({ boost: held(n), sprintLocked: true }));
  const sprint = run(() => along({ boost: true })), walk = run(() => along({}));
  assert.deepEqual({ x: flagged.x, z: flagged.z }, { x: plain.x, z: plain.z });
  assert.ok(plain.went < sprint.went - 1 && plain.went > walk.went + 1, `between the two (${walk.went.toFixed(2)} < ${plain.went.toFixed(2)} < ${sprint.went.toFixed(2)})`);
});

test('a frame has no lock: the empty frame, and a frame off the wire made safe', () => {
  assert.equal('sprintLocked' in emptyInput(), false);
  const f = normalizeFrame({ seq: 3, moveX: 1, moveZ: 0, boost: true, sprintLocked: true });
  assert.equal('sprintLocked' in f, false); assert.equal(f.boost, true);
});
