// THE PLAYER'S DODGE AT AN OBJECT (b1105mw; user 2026-11-30: "Currently the dodge will stop the movement when it hits objects ... i want it
// fully maneuverable during that dodge duration even it hits objects. Without making online games more lag.", then "Option A. Player only.").
// Until b1105mw a dodge whose way met an object stood where it met it for the rest of its 0.3 s, a graze as much as a head-on blow, and
// the stick could not turn it (its line collapsed to one point: b1105mb's guard against passing through walls). A player's dodge now
// slides on along the object — the part of its way along the face goes on, the part into the object stays — and keeps its line, so the
// stick turns it there as anywhere (actions.js slideStep, relayStep; tick.js applyInput passes `slides`). Every move is still tried
// piece by piece, so nothing is passed through; the dodge's time, speed, length, i-frames and cooldown are what they were. A bot's
// dodge keeps the stop (ai.js's host calls tickStep without `slides`; the page's botTickStep): with the slide the Sudden Death brain
// looped on Compound (README, b1105mw). These tests fly real dodges through tickMatch.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createMatchState, tickMatch, emptyInput, tryStartStep, tickStep, getArena, buildSnapshotFor, slideStep, relayStep, sweepStep,
  STEP_DISTANCE, STEP_DURATION_MS, STEP_COOLDOWN_MS, STEP_SWEEP_MAX, TICK_RATE_MS, TICK_DT, FIGHTER_RADIUS, GROUND_BASE_Y
} from '../src/sim/index.js';
import { unitOverlapsObstacle, boxHoldsAt, groundHeightAt } from '../src/sim/physics.js';
import '../tools/maps/arena_files.mjs';

const START = 1000;
const PIECE = STEP_DISTANCE * TICK_RATE_MS / STEP_DURATION_MS;   // a tick's piece of the dodge: 0.736
const FACE = 120 - FIGHTER_RADIUS;                               // Plain Field's east wall stands from x 120 to 124: the body's centre stops at 118.85
function lone(map, x, z, floor = 0) {
  const m = createMatchState({ mapKey: map, mode: '1v1', p1UnitKey: 'unit1', p2UnitKey: 'unit1', startTime: START });
  const f = m.fighters.p1, o = m.fighters.p2;
  f.invulnerableUntil = 0; o.invulnerableUntil = 0; o.hp = 1e9; o.pos.x = x + 4000; o.pos.z = z + 4000;
  f.pos.x = x; f.pos.z = z; f.pos.y = floor + GROUND_BASE_Y; f.floorY = floor + GROUND_BASE_Y; f.airborne = false; f.grounded = true;
  return { m, f };
}
// a player's dodge pressed on tick 0 toward `dir`, the stick held there unless `stick(t)` says otherwise ([x, z] or null); `stallAt`: the
// tick whose clock steps `stallMs`. Returns the body's place, height and dodge after every tick while the dodge runs, and the tick after.
function fly(m, f, dir, { stick = null, stallAt = -1, stallMs = 0, from = START, ticks = 24 } = {}) {
  let now = from; const path = [];
  for (let t = 0; t < ticks; t += 1) {
    const long = t === stallAt; now += long ? stallMs : TICK_RATE_MS;
    const inp = emptyInput(); const s = stick ? stick(t) : dir; if (s) { inp.moveX = s[0]; inp.moveZ = s[1]; } if (t === 0) inp.stepTap = true;
    m.events.length = 0;
    tickMatch(m, { p1: inp, p2: emptyInput() }, now, long ? stallMs / 1000 : TICK_DT, []);
    path.push({ x: f.pos.x, z: f.pos.z, y: f.pos.y, until: f.stepUntil, cd: f.stepCooldownUntil, action: f.action, len: Math.hypot(f.stepToX - f.stepFromX, f.stepToZ - f.stepFromZ) });
    if (!(f.stepUntil > 0)) break;
  }
  return path;
}
const near = (a, b, eps, what) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a} against ${b}`);
const way = (path, x0, z0) => path.reduce((s, p, i) => s + Math.hypot(p.x - (i ? path[i - 1].x : x0), p.z - (i ? path[i - 1].z : z0)), 0);
const C45 = Math.SQRT1_2;

test('a player\'s dodge sent at a wall at 45 degrees slides on along it: a piece along the wall each tick, never into it, for its whole time', () => {
  const { m, f } = lone('arena1', FACE - 6, 0);
  const p = fly(m, f, [C45, C45]);
  const met = p.findIndex((q) => q.x >= FACE - PIECE * C45 - 1e-6);
  assert.ok(met > 3 && met < 12, `it comes to the wall on tick ${met}`);
  for (let t = met + 1; t < p.length - 1; t += 1) {
    assert.ok(p[t].x <= FACE + 1e-6, `tick ${t}: the body stands at ${p[t].x}, beyond the wall's face`);
    near(p[t].x, p[met].x, 1e-9, `tick ${t}: it keeps to the wall`);
    near(p[t].z - p[t - 1].z, PIECE * C45, 1e-6, `tick ${t}: along the wall, the part of its piece along the face`);
    assert.equal(p[t].action, 'step'); near(p[t].len, STEP_DISTANCE, 1e-9, `tick ${t}: the line keeps its length`);
  }
  const last = p[p.length - 2]; assert.equal(last.until, START + TICK_RATE_MS + STEP_DURATION_MS, 'the dodge runs its time out');
  assert.ok(way(p.slice(0, -1), FACE - 6, 0) > 11.5, `it went ${way(p.slice(0, -1), FACE - 6, 0).toFixed(2)}, where the stop left it at the wall`);
});

test('straight at a wall with no stick after the press, it stands at the wall for the rest of its time, as before', () => {
  const { m, f } = lone('arena1', FACE - 3, 0);
  const p = fly(m, f, [1, 0], { stick: (t) => (t === 0 ? [1, 0] : null) });
  const at = p.findIndex((q) => q.x > FACE - STEP_SWEEP_MAX - 1e-6);
  assert.ok(at > 0, 'it came to the wall');
  for (let t = at; t < p.length - 1; t += 1) { near(p[t].x, p[at].x, 1e-9, `tick ${t}: it stands`); assert.equal(p[t].z, 0); assert.ok(p[t].x <= FACE + 1e-6); }
});

test('a graze stops no longer: sent 20 degrees off a wall\'s line it runs on along it, the part of each piece along the face', () => {
  // 2 from the face: about 8 ticks to the wall (where the stop left it, some 6 along), then cos 20 of a piece each tick
  const { m, f } = lone('arena1', FACE - 2, 0);
  const a = 20 * Math.PI / 180, p = fly(m, f, [Math.sin(a), Math.cos(a)]);
  for (const q of p) assert.ok(q.x <= FACE + 1e-6, `the body at ${q.x}`);
  const run = p.slice(0, -1), w = way(run, FACE - 2, 0);
  assert.ok(w > 12.5 && w <= STEP_DISTANCE + 1e-6, `it went ${w.toFixed(2)}`);
  assert.ok(run[run.length - 1].z > 11, `along the wall to z ${run[run.length - 1].z.toFixed(2)}`);
});

test('a bot\'s dodge at a wall still stops: its line is one point there for the rest of its time', () => {
  const { m } = lone('arena1', 0, 0); const bot = m.fighters.p2; bot.botControlled = true;
  bot.pos.x = FACE - 6; bot.pos.z = 0; bot.pos.y = GROUND_BASE_Y; bot.floorY = GROUND_BASE_Y; bot.grounded = true; bot.airborne = false;
  const obstacles = getArena('arena1').obstacles; let now = START + TICK_RATE_MS;
  assert.equal(tryStartStep(m, bot, C45, C45, now, obstacles), true);
  let stoppedAt = null;
  for (let t = 1; t <= 18; t += 1) {
    now += TICK_RATE_MS; tickStep(bot, now, obstacles);   // (the bots' host: ai.js tickBot)
    if (stoppedAt == null && bot.stepToX === bot.stepFromX && bot.stepToZ === bot.stepFromZ) stoppedAt = { x: bot.pos.x, z: bot.pos.z };
    else if (stoppedAt) { assert.equal(bot.pos.x, stoppedAt.x); assert.equal(bot.pos.z, stoppedAt.z); }
  }
  assert.ok(stoppedAt && stoppedAt.x <= FACE + 1e-6, 'it stopped at the wall');
});

test('on the maps a player\'s dodge sent at a thin wall or object at an angle, on a steady clock or a stalled tick, never gets beyond it', () => {
  let trials = 0, slid = 0;
  for (const map of ['factory', 'station', 'hospital', 'warehouse', 'town']) {
    const arena = getArena(map); const obs = arena.obstacles;
    const thin = obs.filter((o) => Math.min(o.maxX - o.minX, o.maxZ - o.minZ) < 2 * FIGHTER_RADIUS && Math.max(o.maxX - o.minX, o.maxZ - o.minZ) >= 3 && boxHoldsAt(o, GROUND_BASE_Y) && o.minY <= 0.5);
    assert.ok(thin.length >= 5, `${map} has ${thin.length} thin things`);
    const stride = Math.max(1, Math.floor(thin.length / 30));
    for (let i = 0; i < thin.length; i += stride) {
      const o = thin[i]; const alongX = (o.maxX - o.minX) < (o.maxZ - o.minZ);   // thin along x: sent along x, at an angle
      const lo = alongX ? o.minX : o.minZ, hi = alongX ? o.maxX : o.maxZ, mid = (lo + hi) / 2;
      const spanLo = alongX ? o.minZ : o.minX, spanHi = alongX ? o.maxZ : o.maxX;
      for (const side of [-1, 1]) for (const gap of [1.5, 4]) for (const deg of [-55, -25, 25, 55]) for (const [at, stall] of [[-1, 0], [2, 200], [5, 260]]) {
        const face = side < 0 ? lo : hi; const c = face + side * (FIGHTER_RADIUS + gap), along = spanLo + (spanHi - spanLo) * 0.5;
        const x = alongX ? c : along, z = alongX ? along : c;
        if (groundHeightAt(x, z, arena.surfaces, 0) !== 0 || unitOverlapsObstacle(x, GROUND_BASE_Y, z, obs)) continue;
        const { m, f } = lone(map, x, z);
        let now = START; for (let t = 0; t < 6; t += 1) { now += TICK_RATE_MS; tickMatch(m, { p1: emptyInput(), p2: emptyInput() }, now, TICK_DT, []); }
        if (f.airborne || Math.abs(f.pos.y - GROUND_BASE_Y) > 0.01 || Math.hypot(f.pos.x - x, f.pos.z - z) > 0.01) continue;   // (not a standing spot)
        const a = deg * Math.PI / 180, into = -side * Math.cos(a), across = Math.sin(a);
        const p = fly(m, f, alongX ? [into, across] : [across, into], { stallAt: at, stallMs: stall, from: now });
        if (p.some((q) => Math.abs(q.y - GROUND_BASE_Y) > 0.5)) continue;   // (it left the street on the way — steps, a kerb, a fall: another case)
        trials += 1;
        for (const [k, q] of p.entries()) {
          if (k === p.length - 1 && !(q.until > 0)) continue;   // (the tick past the dodge is the walk's, on that tick's clock)
          const u = alongX ? q.x : q.z, w = alongX ? q.z : q.x;
          // over the object's span the body never reaches its middle from the side it started on
          if (w > spanLo - FIGHTER_RADIUS && w < spanHi + FIGHTER_RADIUS) assert.ok(side < 0 ? u < mid : u > mid, `${map}: the body got to ${q.x.toFixed(2)}, ${q.z.toFixed(2)}, beyond the thing at ${lo}..${hi} (sent at ${deg} degrees, a stall of ${stall} ms at tick ${at})`);
          assert.equal(unitOverlapsObstacle(q.x, q.y, q.z, obs, FIGHTER_RADIUS - 0.05), false, `${map}: the body stands in something at ${q.x.toFixed(2)}, ${q.z.toFixed(2)}`);
        }
        const end = p[p.length - 2] ?? p[0]; if (Math.abs((alongX ? end.z : end.x) - (alongX ? z : x)) > 2) slid += 1;
      }
    }
  }
  assert.ok(trials >= 600, `${trials} dodges were tried`);
  assert.ok(slid >= trials * 0.5, `${slid} of ${trials} went on along the thing they were sent at`);
});

test('the slide keeps nothing new on the fighter: a dodge that slid and one that never met a wall carry the same fields', () => {
  const free = lone('arena1', 0, 0); fly(free.m, free.f, [1, 0]);
  const slid = lone('arena1', FACE - 4, 0); fly(slid.m, slid.f, [C45, C45], { stallAt: 3, stallMs: 230 });
  assert.deepEqual(Object.keys(slid.f).sort(), Object.keys(free.f).sort());
  const snap = (x) => Object.keys(buildSnapshotFor(x.m, 'A').fighters.p1).sort();
  assert.deepEqual(snap(slid), snap(free));
});

test('the slide is the dodge\'s own: its cooldown and its time are the press\'s, and its way is never longer than a dodge', () => {
  const { m, f } = lone('arena1', FACE - 6, 0); const p = fly(m, f, [C45, C45]);
  assert.equal(p[0].cd, START + TICK_RATE_MS + STEP_COOLDOWN_MS);
  assert.ok(way(p.slice(0, -1), FACE - 6, 0) <= STEP_DISTANCE + 1e-6);
});

test('slideStep and relayStep on their own: the free part goes on, the blocked part stays; the line keeps its length through the body', () => {
  const obs = getArena('arena1').obstacles; const out = { x: 0, z: 0 };
  const ovl = (x, y, z, o) => unitOverlapsObstacle(x, y, z, o);
  // from the wall's foot, a way into the wall and along it: only the part along it goes
  slideStep(FACE - 0.1, 0, FACE + 0.6, 0.5, GROUND_BASE_Y, ovl, obs, out); near(out.x, FACE - 0.1, 1e-9, 'x'); near(out.z, 0.5, 1e-9, 'z');
  // a way along the face alone: all of it
  slideStep(FACE - 0.1, 0, FACE - 0.1, -0.7, GROUND_BASE_Y, ovl, obs, out); near(out.z, -0.7, 1e-9, 'z along');
  // into it alone: none
  slideStep(FACE - 0.1, 0, FACE + 0.7, 0, GROUND_BASE_Y, ovl, obs, out); near(out.x, FACE - 0.1, 1e-9, 'x stays'); near(out.z, 0, 1e-9, 'z stays');
  const st = { stepFromX: 0, stepFromZ: 0, stepToX: 13.8, stepToZ: 0 };
  relayStep(st, 5, 3, 0.25); near(st.stepFromX, 5 - 3.45, 1e-9, 'from'); near(st.stepToX, 5 + 10.35, 1e-9, 'to'); near(st.stepFromZ, 3, 1e-9, 'from z'); near(st.stepToZ, 3, 1e-9, 'to z');
  assert.equal(typeof sweepStep, 'function');
});

test('the code: the sim slides a player\'s dodge alone, and the page plays the same', (t) => {
  const src = (f) => fs.readFileSync(new URL('../src/sim/' + f, import.meta.url), 'utf8');
  assert.equal([...src('tick.js').matchAll(/tickStep\(fighter, now, obstacles, true\)/g)].length, 2, 'the player\'s input: the step and its end');
  assert.ok(src('ai.js').includes('tickStep: () => tickStep(me, now, obstacles),'), 'the bots\' host: no slide');
  for (const f of ['nbrain.js', 'sdbrain.js', 'ai.js', 'command.js']) assert.equal([...src(f).matchAll(/slideStep|relayStep/g)].length, 0, f);
  const file = new URL('../../client/src/main.js', import.meta.url);
  if (!fs.existsSync(file)) { t.skip('no client beside the sim'); return; }
  const page = fs.readFileSync(file, 'utf8');
  assert.ok(page.includes('slideStep(_stepAt.x, _stepAt.z, targetX, targetZ, state.player.body.position.y, unitOverlapsObstacle, undefined, _stepAt);'), 'the page\'s player slides');
  assert.ok(page.includes('relayStep(stepState, state.player.body.position.x, state.player.body.position.z, progress);'), 'and keeps its line');
  const bot = page.slice(page.indexOf('function botTickStep(mech, now) {'), page.indexOf('function botTickStep(mech, now) {') + 2500);
  assert.ok(bot.length > 500 && !bot.includes('slideStep') && bot.includes('st.stepFromX = mech.body.position.x; st.stepToX = mech.body.position.x;'), 'the page\'s bots keep the stop');
});
