// THE DEFENSE DODGE (nbrain.js BOT_DEFENSE_SPRINT_MS; b1105mv, user 2026-11-29: "when hit, instead of defense sprint, change it to
// defense dodge", "dodge vertically to enemy for 1 time, then sprint vertically for 0.5sec", "If the dodge is still in cool down at the
// moment, just skip it and go for the 0.5sec vertical sprint", "Both shooter mode/command mode ... no mode differentiate", and of the
// anti-glint dodge's follow-through, "Yes, 0.5sec"). A fresh hit sends one command: the dodge across the locked target's line where the
// dodge is ready, then the run across the line 0.5 s past the dodge's end; with the dodge cooling, the run alone, 0.5 s from the hit.
// Every fresh hit sends it again. A hit under the locked sniper's charge is a hit like any other, the anti-glint dodge's follow-through
// runs 0.5 s past its step, and a unit under a move order does all of it the same way (until b1105mv: the hit's 350 ms window, every tick
// re-arming 1 s, about 1.35 s on open ground; the follow-through 1 s; an ordered unit's three 0.3 s). And every run stays across the
// line (user 2026-11-01, "all staying vertical"): the bot circles the enemy at the distance it had, every step within a few degrees of
// the perpendicular. Plain Field, the bot 120 u from a still enemy.
import '../tools/maps/arena_files.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/sim/constants.js';
import { createMatchState, tickMatch, tickBot, emptyInput, setMoveOrder, buildSnapshotFor, TICK_RATE_MS, TICK_DT, STEP_DURATION_MS, STEP_COOLDOWN_MS } from '../src/sim/index.js';
import { botDefenseHitsWaiting } from '../src/sim/nbrain.js';
import { pickBotTargetId } from '../src/sim/ai.js';
import { reloadHolds } from '../src/sim/actions.js';

const withDrain = (fn) => { const sw = C.PT; const was = sw?.infiniteBoost; if (sw) sw.infiniteBoost = false; try { return fn(); } finally { if (sw) sw.infiniteBoost = was; } };   // (the PT site's switch, where the tree has one)
const RUN = 500;
// THE DEFENSE, A BEAT LATE (nbrain.js BOT_DEFENSE_DELAY_MS; b1105pb, user 2026-12-03, of the dodge that starts "at the instance the BOT get
// hit": "I want to put a 0.2sec delay before the whole defense maneuver starts, all other behavior and logics stays the same. Anti-glint
// is not affected.", then "Apply this 0.2sec delay logic"; 0.25 s since b1105pc, the same day: "Apply the 0.25sec defense delay."):
// the Defense reads a hit 0.25 s after it landed, on the first tick at or past that — 256 ms on the 16 ms clock. Until then nothing of
// the Defense shows. Every hit is told once, each its own 0.25 s late; the anti-glint dodge keeps its own time, and the wait is kept
// off the body, so nothing of it rides a snapshot.
const DELAY = 250;
const TOLD = Math.ceil(DELAY / TICK_RATE_MS) * TICK_RATE_MS;   // 256
// The ticks from the one after a hit's own to the one that tells the Defense of it; on the way nothing of the Defense shows (`quiet`,
// left out where an earlier hit's Defense is still running). Returns the time the hit is told.
function waitTold(p1, tick, hitAt, quiet = true) {
  for (let now = hitAt; now < hitAt + TOLD - TICK_RATE_MS;) {
    if (quiet) { assert.notEqual(p1.botState, 'defense', `no Defense ${now - hitAt} ms after the hit`); assert.ok(!(p1.stepUntil > hitAt), `no dodge ${now - hitAt} ms after the hit`); assert.ok(!((p1.botHitEvadeUntil ?? 0) > hitAt), 'no evade window yet'); }
    now = tick();
  }
  const told = tick();
  assert.equal(told, hitAt + TOLD);
  return told;
}

function duel({ ordered = false } = {}) {
  const m = createMatchState({ mapKey: 'arena1', p1UnitKey: 'unit1', p2UnitKey: 'unit1', startTime: 1000, mode: '1v1' });
  const p1 = m.fighters.p1, p2 = m.fighters.p2;
  p1.pos.x = -60; p1.pos.z = 0; p2.pos.x = 60; p2.pos.z = 0; p1.hp = 1e9; p2.hp = 1e9; p1.botControlled = true; p1.targetId = 'p2';
  let now = 1000;
  const tick = (before) => { now += TICK_RATE_MS; before?.(now); tickBot(m, 'p1', now); tickMatch(m, { p2: emptyInput() }, now, TICK_DT, ['p1']); m.events.length = 0; return now; };
  for (let i = 0; i < 40; i += 1) tick();   // (settled into its pursuit)
  if (ordered) assert.ok(setMoveOrder(m, 'p1', -60, -100, 0), 'a move order stands');   // (Command mode's travel: the order changes nothing here)
  return { m, p1, p2, tick, now: () => now };
}
// the dodge's line against the locked target's: |cos| of the angle between them (0 = straight across)
const acrossLine = (p1, p2) => { const dx = p1.stepToX - p1.stepFromX, dz = p1.stepToZ - p1.stepFromZ, lx = p1.stepFromX - p2.pos.x, lz = p1.stepFromZ - p2.pos.z; return Math.abs(dx * lx + dz * lz) / (Math.hypot(dx, dz) * Math.hypot(lx, lz)); };
// ticks until Defense ends; the time it ended
const runOut = (p1, tick) => { for (let i = 0; i < 400; i += 1) { const now = tick(); if (p1.botState !== 'defense') return now; } return null; };

for (const ordered of [false, true]) {
  const who = ordered ? 'a unit under a move order' : 'a bot';
  test(`the defense dodge: ${who} hit with its dodge ready waits 0.25 s, then dodges across the locked target's line and runs 0.5 s past the dodge`, () => withDrain(() => {
    const { p1, p2, tick } = duel({ ordered });
    let hitAt = null;
    tick((now) => { hitAt = now; p1.lastHitAt = now; });
    const told = waitTold(p1, tick, hitAt);
    assert.equal(p1.botState, 'defense', 'the hit, told, starts Defense');
    assert.equal(p1.stepStartAt, told, 'the dodge on the tick the hit is told, 0.25 s after it landed');
    assert.equal(p1.stepUntil - told, STEP_DURATION_MS);
    assert.ok(acrossLine(p1, p2) < 0.01, `across the line (|cos| ${acrossLine(p1, p2).toFixed(3)})`);
    assert.equal(p1.botDefenseUntil - p1.stepUntil, RUN, 'the run, 0.5 s past the dodge');
    const end = runOut(p1, tick);
    assert.ok(end != null && Math.abs(end - (told + STEP_DURATION_MS + RUN)) <= 2 * TICK_RATE_MS, `Defense ran ${end - told} ms from the telling: the dodge and the run`);
  }));
  test(`the defense dodge: ${who} hit with its dodge cooling waits 0.25 s, then runs 0.5 s, no dodge; a hit told inside the run restarts it`, () => withDrain(() => {
    const { p1, tick } = duel({ ordered });
    let hitAt = null;
    tick((now) => { hitAt = now; p1.stepCooldownUntil = now + 5000; p1.lastHitAt = now; });
    const told = waitTold(p1, tick, hitAt);
    assert.equal(p1.botState, 'defense', 'the hit, told, starts Defense');
    assert.ok(!(p1.stepUntil > hitAt), 'no dodge');
    assert.equal(p1.botDefenseUntil - told, RUN, 'the run alone, 0.5 s from the telling');
    let second = null;
    for (let i = 0; i < 4; i += 1) tick();   // (some 0.06 s on: the second hit's telling falls inside the first one's run)
    tick((now) => { second = now; p1.lastHitAt = now; });
    assert.equal(p1.botDefenseUntil - told, RUN, 'the second hit, not yet told, changes nothing');
    const told2 = waitTold(p1, tick, second, false);
    assert.ok(told2 < told + RUN, 'told inside the first run');
    assert.equal(p1.botDefenseUntil - told2, RUN, 'the second hit, told, restarts the run');
    const end = runOut(p1, tick);
    assert.ok(end != null && Math.abs(end - (told2 + RUN)) <= 2 * TICK_RATE_MS, `Defense ran on to ${end - told2} ms past the second telling`);
  }));
  test(`the defense dodge: ${who} — the anti-glint dodge's follow-through runs 0.5 s past the step's end`, () => withDrain(() => {
    const { p1, p2, tick } = duel({ ordered });
    let stepped = false;
    for (let i = 0; i < 200 && !stepped; i += 1) {
      const su = p1.stepUntil ?? 0;
      const now = tick(() => { p2.sniperChargeTargetId = 'p1'; p2.sniperChargeUntil = 1000 + 3000 + 40 * TICK_RATE_MS; });
      if ((p1.stepUntil ?? 0) > su && p1.stepUntil > now) stepped = true;
    }
    assert.ok(stepped, 'the bot dodged the glint');
    assert.equal(p1.botState, 'defense', 'the dodge hands over to Defense');
    assert.equal(p1.botDefenseUntil - p1.stepUntil, RUN, 'the follow-through past the step');
  }));
}

test('the defense dodge: a hit while the locked enemy\'s sniper charges at the bot is a hit like any other', () => withDrain(() => {
  const { p1, p2, tick } = duel();
  let hitAt = null;
  tick((now) => { hitAt = now; p2.sniperChargeTargetId = 'p1'; p2.sniperChargeUntil = now + 3000; p1.lastHitAt = now; });
  const told = waitTold(p1, tick, hitAt);
  assert.equal(p1.botState, 'defense', 'the hit, told, starts Defense');
  assert.equal(p1.stepStartAt, told, 'the dodge, 0.25 s after the hit as after any other');
  assert.equal(p1.botDefenseUntil - p1.stepUntil, RUN, 'the run past it');
}));

test('the defense dodge: the dodge\'s line is in the data while it runs and back to 0 once it is over; its cooldown stays', () => withDrain(() => {
  const { m, p1, tick } = duel();
  let hitAt = null;
  tick((now) => { hitAt = now; p1.lastHitAt = now; });
  const told = waitTold(p1, tick, hitAt);
  assert.ok(p1.stepFromX !== 0 && p1.stepToX !== 0 && p1.stepStartAt === told, 'the line while the dodge runs');
  for (let i = 0; i < 25; i += 1) tick();   // (past the dodge's 300 ms)
  assert.equal(p1.stepUntil, 0);
  for (const k of ['stepFromX', 'stepFromZ', 'stepToX', 'stepToZ', 'stepStartAt']) assert.equal(p1[k], 0, k);
  assert.equal(p1.stepCooldownUntil, told + STEP_COOLDOWN_MS, 'the cooldown stays: the gate and the HUD\'s ring read it');
  // (a player's dodge the same: applyInput's, ticked by tickStep)
  const f = m.fighters.p2; let now = 20000;
  const press = { ...emptyInput(), stepTap: true, moveX: 1 };
  tickMatch(m, { p2: press }, now, TICK_DT, ['p1']);
  assert.ok(f.stepUntil > now && f.stepFromX !== 0);
  for (let i = 0; i < 25; i += 1) { now += TICK_RATE_MS; tickMatch(m, { p2: emptyInput() }, now, TICK_DT, ['p1']); }
  for (const k of ['stepFromX', 'stepFromZ', 'stepToX', 'stepToZ', 'stepStartAt', 'stepUntil']) assert.equal(f[k], 0, `the player's ${k}`);
}));

test('the defense, a beat late: every hit is told once, each its own 0.25 s after it landed, in the order they landed', () => withDrain(() => {
  const { p1, tick } = duel();
  let a = null, b = null;
  tick((now) => { a = now; p1.stepCooldownUntil = now + 5000; p1.lastHitAt = now; });   // (the dodge cooling: each telling is a run's restart, read off botDefenseUntil)
  assert.equal(botDefenseHitsWaiting(p1), 1, 'the first hit waits');
  for (let i = 0; i < 4; i += 1) tick();
  tick((now) => { b = now; p1.lastHitAt = now; });
  assert.equal(botDefenseHitsWaiting(p1), 2, 'two hits wait');
  let toldA = null, toldB = null, last = p1.botDefenseUntil ?? 0;
  for (let i = 0; i < 40; i += 1) { const now = tick(); if ((p1.botDefenseUntil ?? 0) !== last) { last = p1.botDefenseUntil; assert.equal(last, now + RUN, 'a telling restarts the run from its own tick'); if (toldA == null) toldA = now; else if (toldB == null) toldB = now; } }
  assert.equal(toldA, a + TOLD, 'the first hit, 0.25 s after it landed');
  assert.equal(toldB, b + TOLD, 'the second, 0.25 s after its own landing');
  assert.equal(botDefenseHitsWaiting(p1), 0, 'none waits any more');
}));

test('the defense, a beat late: under a stream the dodge still goes the moment it is ready', () => withDrain(() => {
  // a hit every 96 ms (an assault rifle's beat) for 4 s: the first dodge 0.25 s after the first hit, every later one on the first tick its
  // cooldown is over and a hit is told — a stream tells one every 96 ms, so within 96 ms of the cooldown's end, as with no wait
  const { p1, tick } = duel();
  const dodges = []; let first = null, lastStart = 0;
  for (let i = 0; i < 250; i += 1) {
    const now = tick((t) => { if (i % 6 === 0 && !(t <= (p1.stepUntil ?? 0))) { p1.lastHitAt = t; if (first == null) first = t; } });   // (no hit lands inside a dodge)
    if ((p1.stepStartAt ?? 0) > lastStart) { lastStart = p1.stepStartAt; dodges.push(now); }
  }
  assert.ok(dodges.length >= 3, `${dodges.length} dodges in 4 s`);
  assert.equal(dodges[0], first + TOLD, 'the first dodge, 0.25 s after the first hit');
  for (let k = 1; k < dodges.length; k += 1) { const gap = dodges[k] - dodges[k - 1]; assert.ok(gap >= STEP_COOLDOWN_MS && gap <= STEP_COOLDOWN_MS + 96 + TICK_RATE_MS, `dodge ${k + 1} came ${gap} ms after the one before`); }
}));

test('the defense, a beat late: the wait is kept off the body — a hit that waits adds no field to the fighter and none to a snapshot', () => withDrain(() => {
  const { m, p1, tick } = duel();
  const keys = () => Object.keys(p1).sort(), snap = (team) => Object.keys(buildSnapshotFor(m, team).fighters.p1).sort();
  // (a first hit, told and run out, its dodge's cooldown over: the fields a hit and its Defense write are on the fighter, as they
  //  were before the rule — the reading is of what a WAITING hit adds)
  let first = null;
  tick((now) => { first = now; p1.lastHitAt = now; });
  waitTold(p1, tick, first); runOut(p1, tick); for (let i = 0; i < 80; i += 1) tick();
  const before = keys(), ownBefore = snap('A'), foeBefore = snap('B');
  let hitAt = null;
  tick((now) => { hitAt = now; p1.lastHitAt = now; });
  assert.equal(botDefenseHitsWaiting(p1), 1, 'the hit waits');
  assert.deepEqual(keys(), before, 'the fighter has the fields it had');
  assert.deepEqual(snap('A'), ownBefore, 'its own team\'s snapshot too');
  assert.deepEqual(snap('B'), foeBefore, 'and the other team\'s');
  assert.ok(!JSON.stringify(buildSnapshotFor(m, 'A').fighters.p1).includes(String(hitAt + DELAY)), 'the time it is due is nowhere in the snapshot');
}));

test('the defense, a beat late: the anti-glint dodge keeps its own time, and still drops at the hit itself', () => withDrain(() => {
  // the glint's dodge on the tick its own schedule names, no 0.25 s on top
  { const { p1, p2, tick } = duel();
    let due = null, stepAt = null;
    for (let i = 0; i < 200 && stepAt == null; i += 1) {
      const su = p1.stepUntil ?? 0;
      const now = tick(() => { p2.sniperChargeTargetId = 'p1'; p2.sniperChargeUntil = 1000 + 3000 + 40 * TICK_RATE_MS; });
      if (due == null && p1.botGlintStepAt != null) due = p1.botGlintStepAt;
      if ((p1.stepUntil ?? 0) > su && p1.stepUntil > now) stepAt = now;
    }
    assert.ok(due != null && stepAt != null, 'the bot dodged the glint');
    assert.ok(stepAt >= due && stepAt - due < TICK_RATE_MS, `the dodge on its schedule's own tick (${stepAt - due} ms past it)`); }
  // a hit while the glint's dodge waits: the schedule is dropped on the hit's own tick, not 0.25 s later
  { const { p1, p2, tick } = duel();
    tick(() => { p2.sniperChargeTargetId = 'p1'; p2.sniperChargeUntil = 1000 + 3000 + 40 * TICK_RATE_MS; });
    assert.ok(p1.botGlintStepAt != null, 'the glint\'s dodge is scheduled');
    tick((now) => { p1.lastHitAt = now; });
    assert.equal(p1.botGlintStepAt, null, 'dropped at the hit');
    assert.notEqual(p1.botState, 'defense', 'while the Defense has not yet been told'); }
}));

// The run's geometry: from its start (the dodge's end) to its end, every step's angle off the perpendicular of the line from the enemy
// (after the first two ticks, while the legs turn), and the distance to the enemy at the start and the end.
function runGeometry(kind) {
  const { p1, p2, tick } = duel();
  let from = null, stepEnd = null, d0 = null, d1 = null, worst = 0, n = 0, ended = false, hit = false;
  for (let i = 0; i < 400 && !ended; i += 1) {
    const before = { x: p1.pos.x, z: p1.pos.z };
    const now = tick((t) => {
      const charging = kind !== 'hit' && (kind !== 'dodge' || stepEnd == null || t < stepEnd + 50);
      if (charging) { p2.sniperChargeTargetId = 'p1'; p2.sniperChargeUntil = 1000 + 3000 + 40 * TICK_RATE_MS; } else p2.sniperChargeTargetId = null;
      if (kind !== 'dodge' && !hit) { hit = true; p1.lastHitAt = t; }
    });
    if (stepEnd == null && (p1.stepUntil ?? 0) > now) { stepEnd = p1.stepUntil; from = stepEnd; }
    if (from == null || now <= from) continue;
    if (p1.botState !== 'defense') { if (d0 != null) { d1 = Math.hypot(p1.pos.x - p2.pos.x, p1.pos.z - p2.pos.z); ended = true; } continue; }
    if (d0 == null) d0 = Math.hypot(before.x - p2.pos.x, before.z - p2.pos.z);
    n += 1;
    const mvx = p1.pos.x - before.x, mvz = p1.pos.z - before.z, ml = Math.hypot(mvx, mvz);
    const lx = before.x - p2.pos.x, lz = before.z - p2.pos.z, ll = Math.hypot(lx, lz);
    if (n > 2 && ml > 0.05) worst = Math.max(worst, Math.asin(Math.min(1, Math.abs((mvx * lx + mvz * lz) / (ml * ll)))) * 180 / Math.PI);
  }
  return { ended, worst, d0, d1, n, dodged: stepEnd != null };
}

for (const [kind, label] of [['hit', 'one hit'], ['sniper', 'a hit under the locked sniper\'s charge'], ['dodge', 'the anti-glint dodge\'s follow-through']]) {
  test(`Defense stays across the line: ${label} — the dodge, then every step of the run within 5 degrees of the perpendicular, the distance kept within 4 u`, () => withDrain(() => {
    const g = runGeometry(kind);
    assert.ok(g.dodged, 'the dodge went first');
    assert.ok(g.ended && g.n >= RUN / TICK_RATE_MS - 2, `a whole run (${g.n} ticks)`);
    assert.ok(g.worst <= 5, `off the perpendicular at most ${g.worst.toFixed(1)} degrees`);
    assert.ok(Math.abs(g.d1 - g.d0) <= 4, `distance ${g.d0.toFixed(1)} -> ${g.d1.toFixed(1)} u`);
  }));
}

// Off the wall: after a wall slide the circling turns back across the line the way round that leaves the wall. Before that check,
// the run turned straight back into the wall the slide had left, and under fire (every hit re-arming the Defense the bail had
// ended) the bot stayed pinned there: in this seeded Airport duel, 3.4 s steering into the wall. The longest streak of Defense ticks
// steering into the wall the body was pushed off that tick (on the ground, past any step, out of cover, not held by a reload) stays
// under a second. Both bots, the server host's order: pick the target, tickBot, then tickMatch.
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function longestIntoWall({ mapKey, units, seed, seconds }) {
  const real = Math.random; Math.random = mulberry32(seed);
  try {
    const m = createMatchState({ mapKey, p1UnitKey: units[0], p2UnitKey: units[1], startTime: 1000, mode: '1v1' });
    const ids = Object.keys(m.fighters);
    for (const id of ids) { m.fighters[id].hp = 1e9; m.fighters[id].botControlled = true; }
    const streak = {}, best = {};
    let now = 1000;
    for (let i = 0; i < seconds * 1000 / TICK_RATE_MS; i += 1) {
      now += TICK_RATE_MS;
      const was = Object.fromEntries(ids.map((id) => [id, m.fighters[id].botState]));
      for (const id of ids) { const me = m.fighters[id]; me.targetId = pickBotTargetId(m, me) ?? me.targetId; tickBot(m, id, now); }
      tickMatch(m, Object.fromEntries(ids.map((id) => [id, emptyInput()])), now, TICK_DT, ids);
      for (const id of ids) {
        const f = m.fighters[id], wn = m.walls?.[id];
        const into = f.botState === 'defense' && was[id] === 'defense' && !f.botDefenseInCover && f.grounded && !f.airborne
          && now > (f.stepUntil ?? 0) && !!wn && f.botDefenseDirX != null && wn.x * f.botDefenseDirX + wn.z * f.botDefenseDirZ < -0.4
          && !reloadHolds(f.unit, f, now);
        streak[id] = into ? (streak[id] ?? 0) + 1 : 0;
        best[id] = Math.max(best[id] ?? 0, streak[id]);
      }
    }
    return Math.max(...ids.map((id) => best[id] ?? 0)) * TICK_RATE_MS;
  } finally { Math.random = real; }
}

test('Defense off the wall: after a wall slide no Defense run steers into the wall for a second (Airport, seeded duel)', () => withDrain(() => {
  const ms = longestIntoWall({ mapKey: 'airport', units: ['unit5', 'unit7'], seed: 1, seconds: 60 });
  assert.ok(ms < 1000, `the longest Defense streak steering into a wall: ${ms} ms`);
}));

// One life: the run circles its reference enemy only while that enemy lives the life it had when the reference was set. A respawn
// (a new spawn stamp) hands the run to the locked target — on the server, whose slot id outlives the death, as on the offline host,
// whose mech id need not. 2v2 on Plain Field: p1's Defense circles p4, not its locked target p2; then p4 respawns.
test('Defense reference is one life: a respawned reference enemy gives way to the locked target', () => withDrain(() => {
  const m = createMatchState({ mapKey: 'arena1', p1UnitKey: 'unit1', p2UnitKey: 'unit1', p3UnitKey: 'unit1', p4UnitKey: 'unit1', startTime: 1000, mode: '2v2' });
  const { p1, p2, p3, p4 } = m.fighters;
  assert.ok(p1.team === p3.team && p2.team === p4.team && p1.team !== p2.team, 'p1 and p3 against p2 and p4');
  for (const f of [p1, p2, p3, p4]) { f.hp = 1e9; f.invulnerableUntil = 0; }
  p1.pos.x = 0; p1.pos.z = 0; p2.pos.x = 60; p2.pos.z = 0; p3.pos.x = -80; p3.pos.z = -80; p4.pos.x = 0; p4.pos.z = 60;
  p1.botControlled = true; p1.targetId = 'p2';
  let now = 1000;
  const tick = () => { now += TICK_RATE_MS; tickBot(m, 'p1', now); tickMatch(m, { p2: emptyInput(), p3: emptyInput(), p4: emptyInput() }, now, TICK_DT, ['p1']); };
  for (let i = 0; i < 5; i += 1) tick();
  const circleP4 = () => Object.assign(p1, { botState: 'defense', botStateEnteredAt: now, botDefenseUntil: now + 1500, botDefenseRefId: 'p4', botDefenseRefLife: p4.invulnerableUntil,
    botDefenseDirX: 1, botDefenseDirZ: 0, botDefenseDirAt: now, botDefenseFlips: 0, botDefenseInCover: false, botDefenseStuckMode: false });
  const across = (f) => { const lx = p1.pos.x - f.pos.x, lz = p1.pos.z - f.pos.z; return Math.abs(p1.botDefenseDirX * lx + p1.botDefenseDirZ * lz) / Math.hypot(lx, lz); };   // (|cos| to that enemy's line; 0 = straight across it)
  circleP4(); tick();
  assert.equal(p1.botState, 'defense');
  assert.ok(across(p4) < 0.1, `the same life: across p4's line (|cos| ${across(p4).toFixed(2)})`);
  circleP4(); p4.invulnerableUntil = now + 2000; tick();   // (p4 respawned: a new spawn stamp)
  assert.equal(p1.botState, 'defense');
  assert.ok(across(p2) < 0.1, `p4 respawned: across the locked target's line (|cos| ${across(p2).toFixed(2)})`);
}));
