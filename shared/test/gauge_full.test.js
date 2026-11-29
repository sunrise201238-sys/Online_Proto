// THE GAUGE HELD FULL, AND ARIS'S FLIGHT LOCKED (b1105mq; user 2026-11-29: 'Apply the "Hide + Infinite"', "Lock Aris fly ability",
// "PT and 1.0.1"). constants.js PT.infiniteBoost is on: movement.js tickBoost puts every unit's gauge back at its cap each tick, so
// nothing empties it and nothing is ever short of it — a sprint has no end, a dodge and a jump are held by their own cooldowns alone,
// every gauge check of the bots passes; the page hides the gauge with it. Aris plays the standard kit while her flight is locked:
// `flight` off and the standard jump cooldown, in the sim's table and in the page's. The gauge's own code stays and plays as before
// with the switch off (boost_refill.test.js, boost_scale.test.js, travel_sprint.test.js read it so).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createMatchState, tickMatch, tickBot, pickBotTargetId, emptyInput, buildSnapshotFor, UNIT_DATA, PT,
  BOOST_CAP, BOOST_DASH_DRAIN_PER_TICK, BOOST_MOVE_SPEED, STEP_COOLDOWN_MS, STEP_DURATION_MS, JUMP_COOLDOWN_MS, GROUND_BASE_Y,
  TICK_RATE_MS, TICK_DT
} from '../src/sim/index.js';
import '../tools/maps/arena_files.mjs';

const START = 1000;
const capOf = (f) => (f.unit.boostCap ?? BOOST_CAP) * (f.boostScale ?? 1);
// one fighter with its enemy 80 units off in plain sight, standing harmless
function pair(unit, map = 'arena1') {
  const m = createMatchState({ mapKey: map, mode: '1v1', p1UnitKey: unit, p2UnitKey: 'unit1', startTime: START });
  const f = m.fighters.p1, o = m.fighters.p2; f.invulnerableUntil = 0; o.invulnerableUntil = 0; o.hp = 1e9; f.hp = 1e9;
  if (map === 'arena1') { f.pos.x = -100; f.pos.z = -60; o.pos.x = -100; o.pos.z = 20; }
  return { m, f };
}
// `ticks` ticks of `script(t, fighter, now)`; a row a tick, read after the tick
function play(unit, ticks, script, map) {
  const { m, f } = pair(unit, map); let now = START; const rows = [];
  for (let t = 1; t <= ticks; t += 1) {
    now += TICK_RATE_MS; const x0 = f.pos.x, z0 = f.pos.z; m.events.length = 0;
    tickMatch(m, { p1: script(t, f, now), p2: emptyInput() }, now, TICK_DT, []);
    rows.push({ t, now, boost: f.boost, action: f.action, speed: Math.hypot(f.pos.x - x0, f.pos.z - z0) / TICK_DT, h: f.pos.y - GROUND_BASE_Y, air: !!f.airborne, climb: !!f.flightClimb, level: !!f.flightLevel,
      stepUntil: f.stepUntil, stepCd: f.stepCooldownUntil, jumpCd: f.jumpCooldownUntil, jv: f.jumpVelocity, empty: f.emptyRecoverUntil, events: m.events.map((e) => e.type) });
  }
  return { rows, f, m };
}
const off = (fn) => { const was = PT.infiniteBoost; PT.infiniteBoost = false; try { return fn(); } finally { PT.infiniteBoost = was; } };

test('the game holds the gauge full: the switch is on, and a sprint has no end', () => {
  assert.equal(PT.infiniteBoost, true);
  // a full gauge was 228 ticks of sprint (3.65 s); 250 ticks of it here, the key held: every tick a sprint tick at the sprint's speed
  const emptiedAt = Math.ceil(BOOST_CAP / BOOST_DASH_DRAIN_PER_TICK); assert.equal(emptiedAt, 228);
  const { rows, f } = play('unit1', 250, () => { const i = emptyInput(); i.moveX = 1; i.boost = true; return i; });
  for (const r of rows) { assert.equal(r.boost, 250, `tick ${r.t}: the gauge reads ${r.boost}`); assert.equal(r.empty, 0, `tick ${r.t}: an empty gauge's stop`); }
  for (const r of rows.slice(1)) assert.equal(r.action, 'dash', `tick ${r.t}: ${r.action}`);
  const steady = BOOST_MOVE_SPEED * 2.5;   // (the sprint's base and its momentum: 29.4 u/s)
  for (const r of rows.slice(60)) assert.ok(Math.abs(r.speed - steady) < 0.5, `tick ${r.t}: ${r.speed.toFixed(2)} u/s`);
  assert.ok(f.pos.x > -100 + 110, `covered ${(f.pos.x + 100).toFixed(1)} u in 4 s`);
  // and with the switch off, as before: the same key empties the gauge on tick 228 and the unit is stopped
  const was = off(() => play('unit1', 250, () => { const i = emptyInput(); i.moveX = 1; i.boost = true; return i; }));
  assert.equal(was.rows.findIndex((r) => r.boost <= 0) + 1, emptiedAt);
  assert.ok(was.rows[249].speed < 12, `after the gauge: ${was.rows[249].speed.toFixed(2)} u/s`);
  assert.ok(was.f.pos.x < f.pos.x - 5);
});

test('a dodge and a jump are paid and back within the tick, and their own cooldowns still hold them', () => {
  // the dodge: pressed on tick 1, again 512 ms on (inside its 1175 ms), again 1200 ms on
  const at = (ms) => Math.round(ms / TICK_RATE_MS) + 1;
  const d = play('unit1', 100, (t) => { const i = emptyInput(); if (t === 1 || t === at(512) || t === at(1200)) { i.stepTap = true; i.moveX = 1; } return i; });
  for (const r of d.rows) assert.equal(r.boost, 250, `dodge, tick ${r.t}`);
  assert.equal(d.rows[0].stepUntil, d.rows[0].now + STEP_DURATION_MS); assert.equal(d.rows[0].stepCd, d.rows[0].now + STEP_COOLDOWN_MS);
  assert.equal(STEP_COOLDOWN_MS, 1175);
  const second = d.rows[at(512) - 1]; assert.equal(second.stepCd, d.rows[0].stepCd, 'a press inside the cooldown starts nothing'); assert.ok(!(second.stepUntil > second.now));
  const third = d.rows[at(1200) - 1]; assert.equal(third.stepCd, third.now + STEP_COOLDOWN_MS, 'past the cooldown the next dodge starts'); assert.equal(third.stepUntil, third.now + STEP_DURATION_MS);
  // the jump: held the whole time — it takes off again only when its 1500 ms are over
  assert.equal(JUMP_COOLDOWN_MS, 1500);
  const j = play('unit1', Math.round(12000 / TICK_RATE_MS), () => { const i = emptyInput(); i.jump = true; return i; });
  for (const r of j.rows) assert.equal(r.boost, 250, `jump, tick ${r.t}`);
  const takeoffs = j.rows.filter((r, k) => r.air && !(k > 0 && j.rows[k - 1].air));
  assert.equal(takeoffs.length, 8, 'a jump every 1.5 s of the 12: ' + takeoffs.map((r) => r.now - START).join(' '));
  for (let k = 1; k < takeoffs.length; k += 1) assert.ok(takeoffs[k].now - takeoffs[k - 1].now >= JUMP_COOLDOWN_MS, 'two jumps ' + (takeoffs[k].now - takeoffs[k - 1].now) + ' ms apart');
});

test('the sniper\'s early shot is always paid for, and the gauge reads full after it', () => {
  const s = play('unit3', 60, (t) => { const i = emptyInput(); if (t === 1) i.shootTap = true; if (t >= 5) i.boost = true; return i; });
  assert.ok(s.rows.some((r) => r.events.includes('sniper-charge-cancel')), 'the charge was cut short');
  for (const r of s.rows) assert.equal(r.boost, 250, `tick ${r.t}`);
});

test('the cap is the map\'s: 1,250 on Compound, held the same', () => {
  const { rows, f } = play('unit1', 120, (t) => { const i = emptyInput(); i.moveX = 1; i.boost = true; if (t === 40) i.stepTap = true; return i; }, 'compound');
  assert.equal(capOf(f), 1250);
  for (const r of rows) assert.equal(r.boost, 1250, `tick ${r.t}`);
});

test('bots: thirty seconds of a 2v2 — every gauge reads its cap on every tick, nobody is ever stopped by an empty one, and the bots sprint and fire', () => {
  let a = 20261129; const rnd = Math.random;
  Math.random = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try {
    const seats = ['p1', 'p2', 'p3', 'p4'];
    const m = createMatchState({ mapKey: 'arena2', mode: '2v2', p1UnitKey: 'unit1', p2UnitKey: 'unit9', p3UnitKey: 'unit4', p4UnitKey: 'unit2', startTime: START });
    for (const id of seats) { m.fighters[id].invulnerableUntil = 0; m.fighters[id].botControlled = true; }
    let now = START, dash = 0, live = 0, fired = 0;
    for (let t = 0; t < Math.round(30000 / TICK_RATE_MS); t += 1) {
      now += TICK_RATE_MS; m.tick = (m.tick ?? 0) + 1;
      for (const id of seats) { const q = m.fighters[id]; if (q.hp <= 0) continue; q.targetId = pickBotTargetId(m, q) ?? q.targetId; if (q.targetId != null) tickBot(m, id, now); }
      fired += m.events.filter((e) => e.type === 'fired').length;   // (the brains' own notes, before the tick empties the list)
      tickMatch(m, {}, now, TICK_DT, seats);
      for (const id of seats) { const q = m.fighters[id]; q.hp = Math.max(q.hp, 60);   // (kept standing: the whole 30 s are a fight)
        assert.equal(q.boost, capOf(q), `${id}, tick ${t}: the gauge reads ${q.boost}`); assert.equal(q.emptyRecoverUntil, 0, `${id}, tick ${t}`);
        live += 1; if (q.action === 'dash') dash += 1; }
    }
    assert.ok(dash / live > 0.5, `the bots sprint ${(100 * dash / live).toFixed(0)}% of the time`);
    assert.ok(fired > 50, `the bots fired ${fired} times in 30 s`);
    // what a team's page is sent: its own units' gauges full, the enemy's withheld as before
    const snap = buildSnapshotFor(m, 'A');
    assert.equal(snap.fighters.p1.boost, 250); assert.equal(snap.fighters.p3.boost, 250); assert.equal(snap.fighters.p2.boost, null); assert.equal(snap.fighters.p4.boost, null);
  } finally { Math.random = rnd; }
});

test('Aris\'s flight is locked: the standard kit in the table, and no unit flies', () => {
  assert.equal(UNIT_DATA.unit7.flight, false); assert.equal(UNIT_DATA.unit7.jumpCooldownMs, 1500);
  for (const [key, u] of Object.entries(UNIT_DATA)) { assert.ok(!u.flight, key + ' flies'); assert.equal(u.jumpCooldownMs ?? JUMP_COOLDOWN_MS, 1500, key + ' names a jump cooldown of its own'); }
});

test('Aris, the jump held for 12 s: a jump every 1.5 s, never a climb — and a sprint in the air does not hold her up', () => {
  const j = play('unit7', Math.round(12000 / TICK_RATE_MS), () => { const i = emptyInput(); i.jump = true; return i; });
  const peak = Math.max(...j.rows.map((r) => r.h));
  assert.ok(peak > 7.5 && peak < 9, `the jump's own height: ${peak.toFixed(2)}`);   // (her own jump since b1105mr, 1.5 times every unit's 5.4 — aris_jump.test.js; the held climb went 40 u in 3.2 s, then on)
  assert.ok(j.rows.every((r) => !r.climb && !r.level), 'a flight verb was set');
  const takeoffs = j.rows.filter((r, k) => r.air && !(k > 0 && j.rows[k - 1].air));
  assert.equal(takeoffs.length, 8, 'take-offs: ' + takeoffs.map((r) => r.now - START).join(' '));
  assert.ok(j.rows.filter((r) => r.air).length / j.rows.length < 0.8, 'in the air ' + (100 * j.rows.filter((r) => r.air).length / j.rows.length).toFixed(0) + '% of the 12 s');
  // a tap in the air is no second jump, and the sprint key in the air is no level flight: she is down within the jump's own time
  const a = play('unit7', 120, (t) => { const i = emptyInput(); i.moveX = 1; if (t === 1 || t === 20) i.jump = true; if (t >= 3) i.boost = true; return i; });
  const landed = a.rows.findIndex((r, k) => k > 2 && !r.air);
  assert.ok(landed > 0 && landed * TICK_RATE_MS <= 1300, `down ${landed * TICK_RATE_MS} ms after the jump`);
  assert.ok(Math.max(...a.rows.map((r) => r.h)) < 9 && a.rows.every((r) => !r.climb && !r.level));
  assert.ok(a.rows[19].air && a.rows[19].jv < a.rows[18].jv && a.rows[19].jv < 20, 'the tap in the air fired a second jump: ' + a.rows[18].jv + ' -> ' + a.rows[19].jv);   // (a pop put it back to 30)
});

test('the page plays the same: its own gauge step, the hidden gauge, and Aris\'s kit in its own table', (t) => {
  const file = new URL('../../client/src/main.js', import.meta.url), css = new URL('../../client/src/style.css', import.meta.url);
  if (!fs.existsSync(file) || !fs.existsSync(css)) { t.skip('no client beside the sim'); return; }
  const src = fs.readFileSync(file, 'utf8'), style = fs.readFileSync(css, 'utf8');
  // the offline game's own gauge step puts the gauge back by the same switch, and the page hides the gauge by it
  assert.equal([...src.matchAll(/^  if \(PT\.infiniteBoost\) s\.boost = cap;/gm)].length, 1);
  assert.equal([...src.matchAll(/document\.documentElement\.classList\.toggle\('gauge-off', !!PT\.infiniteBoost\);/g)].length, 1);
  assert.ok(/^html\.gauge-off \.boost, html\.gauge-off \.dio-card \.dio-boost \{ display: none; \}$/m.test(style));
  assert.ok(src.includes("(m?.cardNote && !PT.infiniteBoost ? 'More Stamina!' : '')"), 'the maps\' mark is drawn with the gauge held full');
  // the page's own unit table: one `flight` line, off, and no unit with a jump cooldown of its own
  const flights = [...src.matchAll(/^    flight: (true|false),/gm)].map((x) => x[1]); assert.deepEqual(flights, ['false']);
  const cds = [...src.matchAll(/^    jumpCooldownMs: ([0-9]+),/gm)].map((x) => Number(x[1]));
  assert.equal(cds.length, Object.keys(UNIT_DATA).length); for (const c of cds) assert.equal(c, 1500);
  // the Guide says what the game plays
  assert.ok(src.includes('<li>Sprinting has no limit. After a dodge or a jump you wait a moment before the next one.</li>'));
  assert.ok(!/stamina/i.test(src.slice(src.indexOf('<h4>Fighting</h4>'), src.indexOf('<h4>On some maps</h4>'))), 'the Guide\'s Fighting list still speaks of stamina');
});
