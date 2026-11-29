// ARIS'S JUMP IS ONE AND A HALF TIMES AS HIGH AND AS LONG (b1105mr; user 2026-11-29: "I want to make Aris jump's horizontal distance
// 1.5times longer than others'", "also 1.5times Aris's jump height as well", "implement Aris jump height&horizontal-distance 1.5times in
// PT and 1.0.1"). Her unit names `jumpStretch: 1.5`; a PLAYER'S jump takes it at the take-off (tick.js applyInput) and gravity is divided
// by it until the landing (movement.js integrateVertical): the same take-off speed, so the arc is 1.5 times as high and as long in time,
// and at the ground speed she already has that is 1.5 times the ground covered. A bot's jump, and a fall off an edge, keep the
// standard arc.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createMatchState, tickMatch, tryStartJump, emptyInput, buildSnapshotFor, UNIT_DATA,
  GRAVITY_Y, JUMP_INITIAL_VELOCITY, GROUND_BASE_Y, BOOST_MOVE_SPEED, TICK_RATE_MS, TICK_DT
} from '../src/sim/index.js';
import '../tools/maps/arena_files.mjs';

const START = 1000;
function pair(unit) {
  const m = createMatchState({ mapKey: 'arena1', mode: '1v1', p1UnitKey: unit, p2UnitKey: 'unit1', startTime: START });
  const f = m.fighters.p1, o = m.fighters.p2; f.invulnerableUntil = 1e15; o.invulnerableUntil = 1e15;
  f.pos.x = -120; f.pos.z = -60; o.pos.x = 120; o.pos.z = 60;
  return { m, f };
}
// a jump on a player's inputs: `pre` ticks of `before`, the jump, then `after` until she stands; what the jump was
function jump(unit, { before = () => ({}), after = () => ({}), pre = 0 } = {}) {
  const { m, f } = pair(unit); let now = START, took = null, peak = 0, air = 0, top = 0, stretchInAir = new Set(), snapJson = null; const y0 = f.pos.y; const groundJson = JSON.stringify(buildSnapshotFor(m, 'A'));
  for (let t = 0; t < pre + 200; t += 1) {
    now += TICK_RATE_MS; const i = { ...emptyInput(), ...(t < pre ? before(t) : after(t - pre)) }; if (t === pre) { i.jump = true; took = { x: f.pos.x, z: f.pos.z }; }
    const x0 = f.pos.x, z0 = f.pos.z, was = f.airborne;
    tickMatch(m, { p1: i, p2: emptyInput() }, now, TICK_DT, []);
    if (t >= pre && f.airborne) { air += 1; peak = Math.max(peak, f.pos.y - y0); top = Math.max(top, Math.hypot(f.pos.x - x0, f.pos.z - z0) / TICK_DT); stretchInAir.add(f.jumpStretch); if (snapJson == null) snapJson = JSON.stringify(buildSnapshotFor(m, 'A')); }
    if (t > pre && was && !f.airborne) return { carry: Math.hypot(f.pos.x - took.x, f.pos.z - took.z), air, peak, top, stretchInAir: [...stretchInAir], after: f.jumpStretch, snapJson, groundJson, landedJson: JSON.stringify(buildSnapshotFor(m, 'A')), f };
  }
  throw new Error('never landed');
}
const sprint = () => ({ moveX: 1, boost: true });
const within = (x, lo, hi, what) => assert.ok(x >= lo && x <= hi, `${what}: ${x}`);

test('the table: Aris alone names a stretch, 1.5, and every unit takes off at the same speed', () => {
  assert.equal(UNIT_DATA.unit7.jumpStretch, 1.5);
  for (const [key, u] of Object.entries(UNIT_DATA)) { if (key !== 'unit7') assert.equal(u.jumpStretch, undefined, key + ' names a stretch'); assert.equal(u.jumpVelocity ?? JUMP_INITIAL_VELOCITY, 30, key); }
});

test('a player\'s jump as Aris: one and a half times as high and as long in the air as another unit\'s', () => {
  const a = jump('unit7'), o = jump('unit10');   // (Fubuki, the rifle with the standard kit)
  within(o.peak, 5.2, 5.7, 'the standard jump\'s height'); within(o.air * TICK_RATE_MS, 700, 760, 'the standard jump\'s time in the air');
  within(a.peak / o.peak, 1.45, 1.56, 'her height against it'); within(a.air / o.air, 1.45, 1.56, 'her time in the air against it');
  // the arc gravity / 1.5 gives from the same take-off speed
  within(a.peak, 0.94 * JUMP_INITIAL_VELOCITY ** 2 / (2 * Math.abs(GRAVITY_Y) / 1.5), JUMP_INITIAL_VELOCITY ** 2 / (2 * Math.abs(GRAVITY_Y) / 1.5), 'her height');
  assert.deepEqual(a.stretchInAir, [1.5]); assert.equal(a.after, undefined, 'the landing clears it');
  assert.deepEqual(o.stretchInAir, [undefined]);
  // what goes over the wire: the stretch while her jump is in the air, and not a byte of it at any other time or for any other unit
  assert.equal((a.snapJson.match(/"jumpStretch":1\.5/g) ?? []).length, 1);
  for (const j of [a.groundJson, a.landedJson, o.groundJson, o.snapJson, o.landedJson]) assert.ok(!j.includes('jumpStretch'), 'a snapshot off her jump names the stretch');
});

test('the sprint held through the jump: one and a half times the ground covered, at the same ground speed', () => {
  const a = jump('unit7', { pre: 62, before: sprint, after: sprint }), o = jump('unit10', { pre: 62, before: sprint, after: sprint });
  within(o.carry, 20.5, 23, 'the standard sprint jump'); within(a.carry / o.carry, 1.45, 1.56, 'her carry against it');
  assert.ok(Math.abs(a.top - o.top) < 0.01, `no faster in the air: ${a.top} against ${o.top}`); within(a.top, BOOST_MOVE_SPEED * 2.5, BOOST_MOVE_SPEED * 2.5 + 3.5, 'the sprint\'s speed, and the take-off\'s carry on its first ticks');
  // and the walk held: the same one and a half
  const walk = () => ({ moveX: 1 }); const aw = jump('unit7', { pre: 30, before: walk, after: walk }), ow = jump('unit10', { pre: 30, before: walk, after: walk });
  within(aw.carry / ow.carry, 1.42, 1.56, 'her walked jump against the standard one');
});

test('a bot\'s jump as Aris keeps the standard arc', () => {
  const { m, f } = pair('unit7'); f.botControlled = true; let now = START + TICK_RATE_MS; const y0 = f.pos.y;
  assert.equal(tryStartJump(f, now), true);   // (the brains' own call, ai.js startJump)
  let peak = 0, air = 0;
  for (let t = 0; t < 200 && (t === 0 || f.airborne); t += 1) { tickMatch(m, {}, now, TICK_DT, ['p1']); if (f.airborne) { air += 1; peak = Math.max(peak, f.pos.y - y0); assert.equal(f.jumpStretch, undefined); assert.ok(!JSON.stringify(buildSnapshotFor(m, 'A')).includes('jumpStretch')); } now += TICK_RATE_MS; }
  within(peak, 5.2, 5.7, 'its height'); within(air * TICK_RATE_MS, 700, 760, 'its time in the air');
});

test('a fall off an edge takes the standard gravity, Aris\'s too', () => {
  const fall = (unit) => { const { m, f } = pair(unit); let now = START; f.pos.y = GROUND_BASE_Y + 20; f.grounded = true; f.airborne = false;   // (20 u over the field, nothing under her)
    for (let t = 1; t <= 200; t += 1) { now += TICK_RATE_MS; tickMatch(m, { p1: { ...emptyInput() }, p2: emptyInput() }, now, TICK_DT, []); if (t > 1 && !f.airborne) return t; assert.equal(f.jumpStretch, undefined, 'tick ' + t); } return -1; };
  const a = fall('unit7'), o = fall('unit10'); assert.equal(a, o, `Aris ${a} ticks, the standard ${o}`);
  within(a * TICK_RATE_MS, 680, 760, 'a 20 u fall');   // (sqrt(2 x 20 / 80.19) = 0.706 s; 0.865 s under her jump's gravity)
});

test('the page plays the same: its own table, its player\'s take-off and its vertical step', (t) => {
  const file = new URL('../../client/src/main.js', import.meta.url);
  if (!fs.existsSync(file)) { t.skip('no client beside the sim'); return; }
  const src = fs.readFileSync(file, 'utf8');
  assert.deepEqual([...src.matchAll(/^    jumpStretch: ([0-9.]+),/gm)].map((x) => Number(x[1])), [1.5]);
  assert.equal([...src.matchAll(/state\.player\.state\.jumpStretch = state\.player\.unit\.jumpStretch \?\? 0;/g)].length, 1);
  assert.equal([...src.matchAll(/m\.state\.jumpVelocity \+= world\.gravity\.y \/ \(m\.state\.jumpStretch \|\| 1\) \* dt;/g)].length, 1);
  assert.equal([...src.matchAll(/m\.state\.jumpStretch = 0;/g)].length, 1);
  // the bots' own take-offs on the page (the enemy's, the command driver's) name no stretch
  assert.equal([...src.matchAll(/jumpStretch = /g)].length, 2);
});

test('the unit\'s info card: five stats, no Movement, the spread\'s cell marked for its place', (t) => {
  const file = new URL('../../client/src/main.js', import.meta.url), css = new URL('../../client/src/style.css', import.meta.url);
  if (!fs.existsSync(file) || !fs.existsSync(css)) { t.skip('no client beside the sim'); return; }
  const src = fs.readFileSync(file, 'utf8'), style = fs.readFileSync(css, 'utf8');
  const body = src.slice(src.indexOf('function profileStatPairs(unit) {'), src.indexOf('function profileStatGridHTML(unit) {'));
  assert.deepEqual([...body.matchAll(/^    \['([A-Za-z]+)',/gm)].map((x) => x[1]), ['Mag', 'Dmg', 'RPM', 'Reload', 'Spread']);
  assert.ok(!src.includes('movementTier'));
  assert.ok(src.includes("<div class=\"stat-cell${l === 'Spread' ? ' stat-spread' : ''}\">"));
  assert.ok(style.includes('.profile-body .stats-grid .stat-cell.stat-spread { grid-column: 1 / -1; }'));
  assert.ok(style.includes('.menu .picker-card .weapon-panel .stats-grid { grid-template-columns: 1fr 1fr auto; align-items: center; gap: 3px 6px; border-top: 0; padding-top: 0; }'));
  assert.ok(style.includes('.menu .picker-card .weapon-panel .stats-grid .stat-cell.stat-spread { grid-column: 3; grid-row: 1 / span 2; }'));
});
