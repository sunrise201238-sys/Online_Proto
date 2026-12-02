import '../tools/maps/arena_files.mjs';   // (the modelled maps' data from their files, before any arena is asked for)
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMatchState, tickMatch, emptyInput, respawnFighterNext, UNIT_DATA, STEP_DISTANCE, TICK_RATE_MS, TICK_DT, skillShotsAll,
  SKILL_RULES, skillClassOf, skillBaseOf, skillBuffedUnit, skillTakenOf, skillOnOf, useSkill, botUseSkill, tickSkills, seedSkill
} from '../src/sim/index.js';
import { normalizeFrame, enqueueFrame, consumeFrames, INPUT_QUEUE_CATCHUP } from '../src/sim/inputqueue.js';

// THE SKILL (b1105od, skill.js): one a life, by the weapon class; the magazine filled and the bloom gone at the press; over when
// that magazine is spent (a magazine's worth of shots for a unit that loads round by round; two magazines for the assault rifles and
// the SMGs from b1105ow, the reload between them under the skill), or the unit is down; the class's
// numbers on a copy of the unit; nothing on the fighter for a snapshot but the unit (never sent) — two events, its start and end.
const skillEvents = (m) => m.events.filter((e) => e.type === 'skill');
const match = (p1 = 'unit1', p2 = 'unit9', extra = {}) => createMatchState({ mapKey: 'arena1', p1UnitKey: p1, p2UnitKey: p2, startTime: 1000, ...extra });

test('the classes and their numbers, as PT b1105oj has them', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(SKILL_RULES).map(([k, r]) => [k, r.taken])), { AR: 0.7, SMG: 0.7, SG: 0.4, MG: 0.7, RF: 0.7, SR: 0.6 });
  assert.deepEqual(Object.fromEntries(Object.entries(SKILL_RULES).map(([k, r]) => [k, r.mags || 1])), { AR: 2, SMG: 2, SG: 1, MG: 1, RF: 1, SR: 1 });   // (b1105ow)
  assert.equal(skillClassOf(UNIT_DATA.unit2), 'SG');
  assert.equal(skillClassOf(UNIT_DATA.unit19), 'SR');
  assert.equal(skillClassOf(UNIT_DATA.unit5), 'MG');
  const sg = skillBuffedUnit(UNIT_DATA.unit2);
  assert.equal(sg.stepDistance, STEP_DISTANCE * 1.5); assert.equal(sg.stepDurationMs, 400);
  assert.equal(sg.botBandScale, 0.6); assert.equal(sg.botDodgeForward, true);
  assert.equal(skillBaseOf(sg), UNIT_DATA.unit2);
  const ar = skillBuffedUnit(UNIT_DATA.unit1);
  assert.equal(ar.fireCooldownMs, UNIT_DATA.unit1.fireCooldownMs / 1.1);
  assert.equal(ar.botBandScale, undefined, 'no lock range change but the shotgun\'s');
  // (b1105oj: the shotgun's dodge every class's; a bot of another class still dodges across, the shotgun's alone at the threat)
  for (const key of ['unit1', 'unit3', 'unit5', 'unit19']) {
    const u = skillBuffedUnit(UNIT_DATA[key]);
    assert.equal(u.stepDistance, (UNIT_DATA[key].stepDistance ?? STEP_DISTANCE) * 1.5, `${key}'s dodge 1.5 times as far`);
    assert.equal(u.stepDurationMs, 400, `${key}'s dodge over 0.4 s`);
    assert.equal(u.botDodgeForward, undefined, `${key}'s bot still dodges across`);
  }
  const sr = skillBuffedUnit(UNIT_DATA.unit3);
  assert.equal(sr.chargeMs, 500); assert.equal(sr.sniperFloorMs, 0);
  assert.ok(!Object.keys(sg).includes('__skillBase'), 'the base is out of sight of loops and copies');
});

test('the press: the copy on the unit, the magazine full, the bloom gone, the start told; once a life', () => {
  const m = match(); const f = m.fighters.p1;
  f.ammo = 3; f.reloadingUntil = 5000; f.bloom = 0.2; m.events = [];
  assert.equal(useSkill(m, 'p1', 2000), true);
  assert.equal(skillBaseOf(f.unit), UNIT_DATA.unit1); assert.notEqual(f.unit, UNIT_DATA.unit1);
  assert.equal(f.ammo, UNIT_DATA.unit1.magCapacity); assert.equal(f.reloadingUntil, 0); assert.equal(f.bloom, 0);
  assert.deepEqual(skillEvents(m), [{ type: 'skill', id: 'p1', on: true, life: 0, shot0: 0 }]);
  assert.equal(skillOnOf(m, 'p1'), true);
  assert.equal(useSkill(m, 'p1', 2100), false, 'not twice at once');
  // (b1105ow: an assault rifle's lasts two magazines: the first spent, it stays on through the reload; the second spent, it is over)
  const mag = UNIT_DATA.unit1.magCapacity;
  f.shotsFired = mag; f.ammo = 0; m.events = []; tickSkills(m);
  assert.deepEqual(skillEvents(m), [], 'on with the first magazine spent');
  assert.equal(skillOnOf(m, 'p1'), true);
  f.shotsFired = 2 * mag; f.ammo = 0; m.events = []; tickSkills(m);
  assert.deepEqual(skillEvents(m), [{ type: 'skill', id: 'p1', on: false, life: 0 }]);
  assert.equal(f.unit, UNIT_DATA.unit1, 'the unit as it was');
  assert.equal(useSkill(m, 'p1', 3000), false, 'one a life');
});

test('the damage taken while it is on is the class\'s share', () => {
  const m = match('unit2', 'unit3'); const sg = m.fighters.p1, sr = m.fighters.p2;
  assert.equal(skillTakenOf(m, sg), 1);
  useSkill(m, 'p1', 2000); useSkill(m, 'p2', 2000);
  assert.equal(skillTakenOf(m, sg), 0.4); assert.equal(skillTakenOf(m, sr), 0.6);
});

test('a unit that loads round by round as it goes: over after a magazine\'s worth of shots', () => {
  const m = match('unit2'); const f = m.fighters.p1;   // (Hoshino: 7 a magazine, loading as she goes)
  f.shotsFired = 10; useSkill(m, 'p1', 2000);
  for (let k = 1; k <= 6; k += 1) { f.shotsFired = 10 + k; tickSkills(m); assert.equal(skillOnOf(m, 'p1'), true, `shot ${k}`); }
  f.shotsFired = 17; tickSkills(m); assert.equal(skillOnOf(m, 'p1'), false, 'the seventh');
});

// TWO MAGAZINES (b1105ow; user 2026-12-02: "make the burst duration for AR and SMG units two mags instead of one.", then "Go with option 2."):
// a held trigger from the press on a target standing 48 u away. Saori (an assault rifle, 30 a magazine) and Marina (an SMG, 71): the
// first magazine spent, the gun reloads as ever, its own time, with the skill on through it (the class's damage share on the unit), then
// the second magazine, and the skill is over with its last round. Koyuki (a machine gun, 100): over with her one magazine, no reload in it.
test('the assault rifles and the SMGs: two magazines, the reload between them the gun\'s own with the skill on through it (b1105ow)', () => {
  for (const [key, mags] of [['unit1', 2], ['unit13', 2], ['unit12', 1]]) {
    const m = match(key); const f = m.fighters.p1, foe = m.fighters.p2;
    f.hp = 1e9; foe.hp = 1e9; f.invulnerableUntil = 0; foe.invulnerableUntil = 0; f.targetId = 'p2';
    const base = UNIT_DATA[key], mag = base.magCapacity; let now = 2000;
    assert.equal(skillShotsAll(base), mags * mag, `${key}: every shot it gives`);
    assert.equal(useSkill(m, 'p1', now), true);
    const shot0 = f.shotsFired ?? 0; let reloads = 0, reloadAt = null, reloadMs = null, onInReload = true, takenInReload = null, over = null;
    for (let i = 0; i < 60000 / TICK_RATE_MS && over === null; i += 1) {
      now += TICK_RATE_MS;
      tickMatch(m, { p1: { ...emptyInput(), shootHold: true }, p2: emptyInput() }, now, TICK_DT);
      const reloading = (f.reloadingUntil || 0) > now;
      if (reloading && reloadAt === null) { reloads += 1; reloadAt = now; }
      if (!reloading && reloadAt !== null && reloadMs === null) reloadMs = now - reloadAt;   // (the round after it may leave the same tick)
      if (reloading) { onInReload = onInReload && skillOnOf(m, 'p1'); takenInReload = skillTakenOf(m, f); }
      if (!skillOnOf(m, 'p1')) over = (f.shotsFired ?? 0) - shot0;
    }
    assert.equal(over, mags * mag, `${key}: over after ${over} shots`);
    assert.equal(reloads, mags - 1, `${key}: ${reloads} reloads inside it`);
    if (mags > 1) {
      assert.ok(onInReload, `${key}: on through the reload`);
      assert.equal(takenInReload, SKILL_RULES[skillClassOf(base)].taken, `${key}: the class's share of a hit through the reload`);
      assert.ok(Math.abs(reloadMs - base.reloadMs) <= 2 * TICK_RATE_MS, `${key}: the reload its own ${base.reloadMs} ms (${reloadMs})`);
    }
    assert.equal(f.unit, base, `${key}: the unit as it was after`);
  }
});

test('a unit down ends it; a Trio respawn is a new unit with one of its own', () => {
  const m = createMatchState({ mapKey: 'arena1', rosters: { p1: ['unit1', 'unit4', 'unit5'], p2: ['unit9', 'unit9', 'unit9'] }, startTime: 1000 });
  useSkill(m, 'p1', 2000);
  m.fighters.p1.hp = 0; m.events = []; tickSkills(m);
  assert.deepEqual(skillEvents(m), [{ type: 'skill', id: 'p1', on: false, life: 0 }]);
  m.now = 3000; respawnFighterNext(m, 'p1');
  assert.equal(useSkill(m, 'p1', 3100), true, 'the next unit\'s own');
  assert.equal(skillEvents(m).at(-1).life, 1);
});

test('a bot\'s: once its health is down to half', () => {
  const m = match(); const f = m.fighters.p2;
  f.hp = 51; assert.equal(botUseSkill(m, 'p2', 2000), false);
  f.hp = 50; assert.equal(botUseSkill(m, 'p2', 2000), true);
});

test('none in Sudden Death', () => {
  const m = match(); m.suddenDeath = true;
  assert.equal(useSkill(m, 'p1', 2000), false);
});

// NO BURST (b1105ox; user 2026-12-02: a "No Burst" option, offline and online): the match's rule (matchState.noBurst: the lobby's bolt
// switch offline, the room's online) stops every way a skill starts, the press, a bot's own at half health and the tap in a frame
// (so the page's prediction the same way); nothing is told, no event; with the rule off the same match takes the press.
test('none in a match played with NO BURST: the press, a bot\'s own and the tap in the frame alike', () => {
  const m = match(); m.noBurst = true;
  assert.equal(useSkill(m, 'p1', 2000), false);
  m.fighters.p2.hp = 50; assert.equal(botUseSkill(m, 'p2', 2000), false);
  tickMatch(m, { p1: { ...emptyInput(), skillTap: true }, p2: emptyInput() }, 1016, 0.016);
  assert.equal(skillOnOf(m, 'p1'), false); assert.equal(skillOnOf(m, 'p2'), false);
  assert.equal(skillEvents(m).length, 0);
  assert.equal(m.fighters.p1.unit, UNIT_DATA.unit1, 'the unit its own, no copy on it');
  m.noBurst = false;
  assert.equal(useSkill(m, 'p1', 2000), true); assert.equal(skillOnOf(m, 'p1'), true);
});

test('the press as a tap in the frame, taken by the tick (and by the page\'s prediction the same way)', () => {
  const m = match(); const inputs = { p1: { ...emptyInput(), skillTap: true }, p2: emptyInput() };
  tickMatch(m, inputs, 1016, 0.016);
  assert.equal(skillOnOf(m, 'p1'), true);
  assert.equal(skillEvents(m).length, 1);
});

test('the prediction seeded from the events seen: used, on, the copy on the unit', () => {
  const m = match('unit2'); seedSkill(m, 'p1', true, true, 4);
  assert.equal(skillOnOf(m, 'p1'), true); assert.equal(m.fighters.p1.unit.stepDurationMs, 400);
  assert.equal(useSkill(m, 'p1', 2000), false, 'used');
  const n = match(); seedSkill(n, 'p1', true, false);
  assert.equal(skillOnOf(n, 'p1'), false); assert.equal(useSkill(n, 'p1', 2000), false, 'used and over');
});

test('the input queue keeps the press through a catch-up merge', () => {
  assert.equal(normalizeFrame({ seq: 1, skillTap: true }).skillTap, true);
  const q = []; for (let s = 0; s <= INPUT_QUEUE_CATCHUP; s += 1) enqueueFrame(q, normalizeFrame({ seq: s, skillTap: s === 0 }));
  const r = consumeFrames(q, normalizeFrame({ seq: -1 }));
  assert.equal(r.taken, 2); assert.equal(r.input.skillTap, true);
});
