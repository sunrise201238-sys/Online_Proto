// THE DODGE GUIDED (b1105ms; user 2026-11-29: "i want to make the dodge direction can be guided by movement input during the dodge
// (0.3sec i believe) ... I assume this shouldn't cause BOT logic issue"). A dodge is a line its body is put along by the clock; while
// it runs the player's stick turns that line about the body (actions.js steerStep, called from tick.js applyInput): where it heads
// follows the stick on every tick, and its time, its speed, its length, its cooldown and its i-frames are what they were. A stick
// held the way the dodge began changes nothing, a dodge at a wall keeps its line since b1105mw (the stick turns it there too:
// dodge_slide.test.js), the turned way is tried against the walls piece by piece like any other, and a bot's dodge is the line its
// brain chose. These tests fly real dodges through tickMatch.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createMatchState, tickMatch, emptyInput, steerStep, tryStartStep, tickStep, getArena, buildSnapshotFor, UNIT_DATA,
  STEP_DISTANCE, STEP_DURATION_MS, STEP_COOLDOWN_MS, STEP_SWEEP_MAX, TICK_RATE_MS, TICK_DT, FIGHTER_RADIUS, GROUND_BASE_Y
} from '../src/sim/index.js';
import { unitOverlapsObstacle, boxHoldsAt, groundHeightAt } from '../src/sim/physics.js';
import '../tools/maps/arena_files.mjs';

const START = 1000;
const PIECE = STEP_DISTANCE * TICK_RATE_MS / STEP_DURATION_MS;   // a tick's piece of the dodge: 0.736
// The press's own tick walks the body a tick of the walk before the dodge's line takes it (the stick was held: applyInput sets the
// walk first, as it always did) — 0.192 for the test's unit. The line's first piece ends where the clock says, so it is that much
// shorter, and a dodge turned on its first tick has gone that much of its length already.
const WALKED = UNIT_DATA.unit1.walkSpeed * TICK_DT;
function lone(map, x, z, floor = 0) {
  const m = createMatchState({ mapKey: map, mode: '1v1', p1UnitKey: 'unit1', p2UnitKey: 'unit1', startTime: START });
  const f = m.fighters.p1, o = m.fighters.p2;
  f.invulnerableUntil = 0; o.invulnerableUntil = 0; o.hp = 1e9; o.pos.x = x + 4000; o.pos.z = z + 4000;
  f.pos.x = x; f.pos.z = z; f.pos.y = floor + GROUND_BASE_Y; f.floorY = floor + GROUND_BASE_Y; f.airborne = false; f.grounded = true;
  return { m, f };
}
// A dodge pressed on tick 0, then `ticks` ticks; the stick on tick t is stick(t, now): [x, z], or null for a stick let go.
// `stallAt`: the tick whose clock steps `stallMs` in place of a tick's 16. Returns the body's place after every tick.
function fly(m, f, stick, { ticks = 30, stallAt = -1, stallMs = 0, from = START, each = null } = {}) {
  let now = from; const path = [];
  for (let t = 0; t < ticks; t += 1) {
    const long = t === stallAt; now += long ? stallMs : TICK_RATE_MS;
    const inp = emptyInput(); const s = stick(t, now); if (s) { inp.moveX = s[0]; inp.moveZ = s[1]; } if (t === 0) inp.stepTap = true;
    m.events.length = 0;
    tickMatch(m, { p1: inp, p2: emptyInput() }, now, long ? stallMs / 1000 : TICK_DT, []);
    path.push({ x: f.pos.x, z: f.pos.z, fromX: f.stepFromX, fromZ: f.stepFromZ, toX: f.stepToX, toZ: f.stepToZ, until: f.stepUntil, stick: f.stepStick, action: f.action });
    if (each) each(t, now);
  }
  return path;
}
const near = (a, b, eps, what) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a} against ${b}`);
const pieces = (path, x0, z0) => path.map((p, i) => Math.hypot(p.x - (i ? path[i - 1].x : x0), p.z - (i ? path[i - 1].z : z0)));

test('a dodge whose stick is held the way it began is the line it was, to the last bit', () => {
  for (const [dx, dz] of [[1, 0], [0, -1], [0.6, 0.8], [-0.7071, 0.7071], [0.3, -0.1]]) {
    const a = lone('arena1', 10, -20), b = lone('arena1', 10, -20);
    const once = fly(a.m, a.f, (t) => (t === 0 ? [dx, dz] : null));   // the stick at the press alone: the dodge as it always was
    const held = fly(b.m, b.f, () => [dx, dz]);                       // the stick held on
    for (let t = 0; t < once.length; t += 1) {
      if (once[t].until > 0) for (const k of ['x', 'z', 'fromX', 'fromZ', 'toX', 'toZ', 'until']) assert.equal(held[t][k], once[t][k], `stick ${dx}, ${dz}: tick ${t}, ${k}`);
    }
    // (the dodge over, the held stick walks the body on: only the dodge is compared)
    const last = once.findIndex((p) => p.until === 0);
    assert.ok(last > 15 && once[last - 1].action === 'step');
    near(Math.hypot(once[last - 1].x - 10, once[last - 1].z + 20), 18 * PIECE, 1e-9, 'the dodge\'s 18 pieces');
  }
});

test('the stick turned a quarter in the dodge: it turns there, and its time, its speed and its length are what they were', () => {
  const straight = lone('arena1', 0, 0), turned = lone('arena1', 0, 0);
  const s = fly(straight.m, straight.f, (t) => (t === 0 ? [1, 0] : null));
  const g = fly(turned.m, turned.f, (t) => (t <= 6 ? [1, 0] : [0, 1]));   // east, and from the seventh tick south
  // the same ticks are the dodge's, and each moves the same piece
  const sp = pieces(s, 0, 0), gp = pieces(g, 0, 0);
  for (let t = 1; t <= 18; t += 1) { assert.equal(g[t].action, 'step'); near(gp[t], t === 1 ? PIECE - WALKED : PIECE, 1e-9, `tick ${t}'s piece`); near(sp[t], gp[t], 1e-9, `the straight dodge's tick ${t}`); assert.equal(g[t].until, s[t].until); }
  assert.equal(g[19].until, 0, 'over on the tick the straight one is'); assert.equal(s[19].until, 0);
  // six pieces east, then twelve south
  near(g[6].x, 6 * PIECE, 1e-9, 'the first leg'); near(g[6].z, 0, 1e-9, 'the first leg is east alone');
  near(g[18].x, 6 * PIECE, 1e-9, 'no more east after the turn'); near(g[18].z, 12 * PIECE, 1e-9, 'the second leg');
  near(g[18].x + g[18].z, s[18].x, 1e-9, 'the way gone is the straight dodge\'s');
  // the line after the turn: through the body, its whole length the dodge's
  near(Math.hypot(g[7].toX - g[7].fromX, g[7].toZ - g[7].fromZ), STEP_DISTANCE, 1e-9, 'the turned line\'s length'); near(g[7].toX, g[7].fromX, 1e-9, 'it runs south');
  // the cooldown and the i-frames' end are the press's
  assert.equal(turned.f.stepCooldownUntil, straight.f.stepCooldownUntil); assert.equal(turned.f.stepCooldownUntil, START + TICK_RATE_MS + STEP_COOLDOWN_MS);
  assert.equal(g[10].until, START + TICK_RATE_MS + STEP_DURATION_MS);
});

test('turned right round it comes back the way it went; turned again and again it goes where the stick says each tick', () => {
  const { m, f } = lone('arena1', 5, 5);
  const p = fly(m, f, (t) => (t <= 9 ? [1, 0] : [-1, 0]));
  near(p[9].x, 5 + 9 * PIECE, 1e-9, 'nine pieces out'); near(p[18].x, 5, 1e-9, 'and nine back'); near(p[18].z, 5, 1e-9, 'on its own line');
  // a stick that goes round: every tick's piece is the dodge's, along the stick of that tick
  const r = lone('arena1', 0, 0); const dir = (t) => [Math.cos(t * 0.4), Math.sin(t * 0.4)];
  const q = fly(r.m, r.f, dir);
  for (let t = 1; t <= 18; t += 1) { const d = dir(t), piece = t === 1 ? PIECE - WALKED : PIECE; near(q[t].x - q[t - 1].x, d[0] * piece, 1e-9, `tick ${t} x`); near(q[t].z - q[t - 1].z, d[1] * piece, 1e-9, `tick ${t} z`); }
  assert.ok(Math.hypot(q[18].x, q[18].z) < STEP_DISTANCE * 0.5, 'a dodge led round ends nearer its start than a straight one');
});

test('a stick let go, or pushed less than the push that chooses a dodge, leaves the line as it is', () => {
  const a = lone('arena1', 0, 0), b = lone('arena1', 0, 0), c = lone('arena1', 0, 0);
  const once = fly(a.m, a.f, (t) => (t === 0 ? [0, 1] : null));
  const faint = fly(b.m, b.f, (t) => (t === 0 ? [0, 1] : [0.19, 0]));   // under 0.2: no guide (the push walks on once the dodge is over)
  const pushed = fly(c.m, c.f, (t) => (t === 0 ? [0, 1] : [0.2, 0]));   // 0.2: the stick's own
  for (let t = 0; t <= 18; t += 1) { assert.equal(faint[t].x, once[t].x); assert.equal(faint[t].z, once[t].z); }
  near(pushed[18].x, 18 * PIECE - WALKED, 1e-9, 'a push of 0.2 guides at the dodge\'s whole speed'); near(pushed[18].z, WALKED, 1e-9, 'from the first tick: south no further than the press\'s own tick walked');
});

test('a dodge pressed with no stick is guided once the stick is pushed, and is a stick\'s dodge from then: in the snapshot for its time alone', () => {
  const { m, f } = lone('arena1', 0, 0); const seen = [];
  const p = fly(m, f, (t) => (t >= 5 ? [1, 0] : null), { each: (t) => { const j = JSON.stringify(buildSnapshotFor(m, 'A').fighters.p1); seen.push(j.includes('"stepStick":true')); } });
  // with no stick the dodge backs away from the enemy (4000 off to the south-east): north-west
  assert.ok(p[4].x < -2 && p[4].z < -2, `it backed away: ${p[4].x}, ${p[4].z}`);
  for (let t = 0; t <= 4; t += 1) { assert.equal(p[t].stick, undefined, `no stick's dodge at tick ${t}`); assert.equal(seen[t], false); }
  for (let t = 5; t <= 18; t += 1) { assert.equal(p[t].stick, true, `the stick's from tick ${t}`); assert.equal(seen[t], true); near(p[t].x - p[t - 1].x, PIECE, 1e-9, `east at tick ${t}`); near(p[t].z, p[4].z, 1e-9, 'east alone'); }
  assert.equal(p[19].stick, undefined, 'and out of the state again with the dodge'); assert.equal(seen[19], false);
  // a guided dodge carries no field a dodge did not carry
  const plain = lone('arena1', 0, 0); let plainKeys = null, guidedKeys = null;
  fly(plain.m, plain.f, () => [1, 0], { ticks: 8, each: (t) => { if (t === 7) plainKeys = Object.keys(JSON.parse(JSON.stringify(buildSnapshotFor(plain.m, 'A').fighters.p1))).sort(); } });
  const guided = lone('arena1', 0, 0);
  fly(guided.m, guided.f, (t) => (t < 4 ? [1, 0] : [0, 1]), { ticks: 8, each: (t) => { if (t === 7) guidedKeys = Object.keys(JSON.parse(JSON.stringify(buildSnapshotFor(guided.m, 'A').fighters.p1))).sort(); } });
  assert.deepEqual(guidedKeys, plainKeys);
});

test('a dodge at a wall keeps its line: the stick turns it away from the wall, then along it, and it runs its time (b1105mw)', () => {
  // Plain Field's east wall stands from x 120 to 124. Until b1105mw the body stood at the wall for the rest of the dodge whatever the
  // stick said (its line collapsed to one point); now the line is kept, so the stick turns it there as anywhere.
  const { m, f } = lone('arena1', 120 - FIGHTER_RADIUS - 3, 0);
  const p = fly(m, f, (t) => (t <= 9 ? [1, 0] : t <= 13 ? [-1, 0] : [0, 1]));   // into the wall, then away from it, then along it
  const at = p[9].x; assert.ok(at <= 120 - FIGHTER_RADIUS + 1e-6 && at > 120 - FIGHTER_RADIUS - STEP_SWEEP_MAX - 1e-6, `it stands at the wall: ${at}`);
  for (let t = 6; t <= 9; t += 1) { assert.ok(p[t].x <= 120 - FIGHTER_RADIUS + 1e-6); assert.equal(p[t].z, 0); assert.equal(p[t].action, 'step'); near(Math.hypot(p[t].toX - p[t].fromX, p[t].toZ - p[t].fromZ), STEP_DISTANCE, 1e-9, `tick ${t}: the line keeps its length`); }
  for (let t = 10; t <= 13; t += 1) { near(p[t - 1].x - p[t].x, PIECE, 1e-6, `tick ${t}: away from the wall a piece a tick`); assert.equal(p[t].z, 0); }
  for (let t = 14; t <= 18; t += 1) { near(p[t].z - p[t - 1].z, PIECE, 1e-6, `tick ${t}: along the wall a piece a tick`); near(p[t].x, p[13].x, 1e-9, `tick ${t}: the same distance from the wall`); assert.equal(p[t].action, 'step'); }
  assert.equal(p[18].until, START + TICK_RATE_MS + STEP_DURATION_MS, 'the dodge runs its time out, i-frames and all');
  assert.ok(!(p[19].until > 0), 'and ends when it always did');
});

test('a dodge turned at a wall stops at the wall whatever the clock does', () => {
  let runs = 0, reached = 0;
  for (const stall of [0, 110, 170, 230, 280, 600]) {
    for (let gap = 1.5; gap <= 9; gap += 1.5) for (let at = 1; at <= 12; at += 2) {
      const { m, f } = lone('arena1', 120 - FIGHTER_RADIUS - gap, 0);
      // along the wall, then at it — on the stalled tick; the stick let go when the dodge is over (a stall that outlasts the dodge ends it: a walk on a stalled clock is no matter of the dodge's)
      fly(m, f, (t, now) => (f.stepUntil > 0 && now > f.stepUntil ? null : t < at ? [0, 1] : [1, 0]), { ticks: 40, stallAt: stall ? at : -1, stallMs: stall });
      runs += 1;
      assert.ok(f.pos.x <= 120 - FIGHTER_RADIUS + 1e-6, `turned at tick ${at} with a stall of ${stall} ms, ${gap} from the wall: the body is at x ${f.pos.x}`);
      if (f.pos.x > 120 - FIGHTER_RADIUS - STEP_SWEEP_MAX - 1e-6) reached += 1;
    }
  }
  assert.equal(runs, 6 * 6 * 6);
  assert.ok(reached > runs / 3, `${reached} of ${runs} came up to the wall`);
});

test('on the maps a dodge turned at a thin wall or object, on a stalled tick, never sets the body down beyond it', () => {
  let trials = 0, stopped = 0;
  for (const map of ['factory', 'hospital', 'town']) {
    const arena = getArena(map); const obs = arena.obstacles;
    // the thin things a standing body cannot pass, long enough that a short run along them does not reach their end
    const thin = obs.filter((o) => Math.min(o.maxX - o.minX, o.maxZ - o.minZ) < 2 * FIGHTER_RADIUS && Math.max(o.maxX - o.minX, o.maxZ - o.minZ) >= 10 && boxHoldsAt(o, GROUND_BASE_Y) && o.minY <= 0.5);
    assert.ok(thin.length >= 3, `${map} has ${thin.length} long thin things`);
    const stride = Math.max(1, Math.floor(thin.length / 30));
    for (let i = 0; i < thin.length; i += stride) {
      const o = thin[i]; const alongX = (o.maxX - o.minX) < (o.maxZ - o.minZ);   // thin along x: the body is sent at it along x
      const mid = alongX ? (o.minZ + o.maxZ) / 2 : (o.minX + o.maxX) / 2;
      for (const side of [-1, 1]) for (const gap of [1.5, 4]) for (const [at, stall] of [[1, 200], [2, 260], [3, 230]]) {
        const face = alongX ? (side < 0 ? o.minX : o.maxX) : (side < 0 ? o.minZ : o.maxZ);
        const c = face + side * (FIGHTER_RADIUS + gap);
        const x = alongX ? c : mid, z = alongX ? mid : c;
        if (groundHeightAt(x, z, arena.surfaces, 0) !== 0) continue;   // (the street alone)
        if (unitOverlapsObstacle(x, GROUND_BASE_Y, z, obs)) continue;
        const { m, f } = lone(map, x, z);
        let now = START; for (let t = 0; t < 6; t += 1) { now += TICK_RATE_MS; tickMatch(m, { p1: emptyInput(), p2: emptyInput() }, now, TICK_DT, []); }
        if (f.airborne || Math.abs(f.pos.y - GROUND_BASE_Y) > 0.01 || Math.hypot(f.pos.x - x, f.pos.z - z) > 0.01) continue;   // (not a standing spot)
        const y0 = f.pos.y; let strayed = 0;
        // along the thing for `at` ticks (under 2.3 u), then at it — on the stalled tick
        const along = alongX ? [0, 1] : [1, 0], into = alongX ? [-side, 0] : [0, -side];
        fly(m, f, (t, at2) => (f.stepUntil > 0 && at2 > f.stepUntil ? null : t < at ? along : into), { ticks: 40, stallAt: at, stallMs: stall, from: now, each: () => { strayed = Math.max(strayed, Math.abs(f.pos.y - y0)); } });   // (the stick let go when the dodge is over, as above)
        if (strayed > 0.5) continue;   // (it left the street on the way: another case)
        trials += 1;
        const d = alongX ? f.pos.x : f.pos.z;   // the body's place across the thing: it must still stand on the side it began on
        assert.ok(side < 0 ? d <= face - FIGHTER_RADIUS + 0.06 : d >= face + FIGHTER_RADIUS - 0.06, `${map}: sent at the thing's face at ${face.toFixed(2)} from the ${side < 0 ? 'low' : 'high'} side, the body stands at ${d.toFixed(2)} (turned at tick ${at}, a stall of ${stall} ms)`);
        assert.equal(unitOverlapsObstacle(f.pos.x, f.pos.y, f.pos.z, obs, FIGHTER_RADIUS - 0.05), false, `${map}: the body stands in something at ${f.pos.x.toFixed(2)}, ${f.pos.z.toFixed(2)}`);
        if (Math.abs(d - face) < FIGHTER_RADIUS + STEP_SWEEP_MAX + 0.1) stopped += 1;
      }
    }
  }
  assert.ok(trials >= 100, `${trials} dodges were tried`);
  assert.ok(stopped >= trials * 0.5, `${stopped} of ${trials} came up to the thing they were turned at`);
});

test('steerStep on its own: the two parts of the line keep their lengths and lie along the stick through the body', () => {
  const st = { stepFromX: 2, stepFromZ: 3, stepToX: 2 + 13.8, stepToZ: 3 };
  const px = 2 + 5, pz = 3;   // 5 gone, 8.8 to go
  assert.equal(steerStep(st, px, pz, 1, 0), false, 'the stick along the line: nothing'); assert.deepEqual(st, { stepFromX: 2, stepFromZ: 3, stepToX: 15.8, stepToZ: 3 });
  assert.equal(steerStep(st, px, pz, Math.cos(0.004), Math.sin(0.004)), false, 'a quarter of a degree: nothing'); assert.equal(st.stepToZ, 3);
  assert.equal(steerStep(st, px, pz, Math.cos(0.01), Math.sin(0.01)), true, 'over half a degree: turned');
  const d = [Math.cos(0.01), Math.sin(0.01)];
  near(Math.hypot(px - st.stepFromX, pz - st.stepFromZ), 5, 1e-12, 'the part behind'); near(Math.hypot(st.stepToX - px, st.stepToZ - pz), 8.8, 1e-12, 'the part ahead');
  near((st.stepToX - px) / 8.8, d[0], 1e-12, 'ahead lies along the stick'); near((px - st.stepFromX) / 5, d[0], 1e-12, 'and behind');
  // the clock's fraction still names the body's place: 5 of 13.8
  near(st.stepFromX + (st.stepToX - st.stepFromX) * (5 / 13.8), px, 1e-12, 'the lerp at the fraction gone'); near(st.stepFromZ + (st.stepToZ - st.stepFromZ) * (5 / 13.8), pz, 1e-12, 'the lerp at the fraction gone, z');
  assert.equal(steerStep(st, px, pz, 0, -1), true); near(st.stepToZ, pz - 8.8, 1e-12, 'any turn at once: no limit'); near(st.stepFromZ, pz + 5, 1e-12, 'the part behind turned with it');
  // a line that is one point — a dodge the wall stopped, or one at its end — is not turned
  const stopped = { stepFromX: 7, stepFromZ: 7, stepToX: 7, stepToZ: 7 };
  assert.equal(steerStep(stopped, 7, 7, 0, 1), false); assert.deepEqual(stopped, { stepFromX: 7, stepFromZ: 7, stepToX: 7, stepToZ: 7 });
  assert.equal(st.stepStick, undefined, 'the flag is the caller\'s: the page keeps its own');
});

test('a bot\'s dodge is the line its brain chose: the guide is the player\'s input alone', () => {
  // a bot's body is not given to applyInput: whatever frame stands under its id, its dodge runs straight
  const { m } = lone('arena1', 0, 0); const bot = m.fighters.p2; bot.botControlled = true; bot.pos.x = -30; bot.pos.z = 40; bot.pos.y = GROUND_BASE_Y; bot.floorY = GROUND_BASE_Y; bot.grounded = true; bot.airborne = false;
  let now = START + TICK_RATE_MS; const obstacles = getArena('arena1').obstacles;
  assert.equal(tryStartStep(m, bot, 0, 1, now, obstacles), true);
  for (let t = 1; t <= 18; t += 1) { now += TICK_RATE_MS; tickStep(bot, now, obstacles); const frame = { ...emptyInput(), moveX: 1, moveZ: 0 }; tickMatch(m, { p1: emptyInput(), p2: frame }, now, TICK_DT, ['p2']); assert.equal(bot.pos.x, -30, `tick ${t}: the bot's dodge was turned`); near(bot.pos.z, 40 + t * PIECE, 1e-9, `tick ${t}`); assert.equal(bot.stepStick, undefined); }
  // and in the code: one call in the sim, in the player's input; none in the brains, their host or the command driver
  const src = (f) => fs.readFileSync(new URL('../src/sim/' + f, import.meta.url), 'utf8');
  assert.equal([...src('tick.js').matchAll(/steerStep\(/g)].length, 1);
  for (const f of ['nbrain.js', 'sdbrain.js', 'ai.js', 'command.js']) assert.equal([...src(f).matchAll(/steerStep/g)].length, 0, f);
});

test('the page plays the same: its player\'s dodge is guided by the same rule, and no bot\'s is', (t) => {
  const file = new URL('../../client/src/main.js', import.meta.url);
  if (!fs.existsSync(file)) { t.skip('no client beside the sim'); return; }
  const src = fs.readFileSync(file, 'utf8');
  assert.equal([...src.matchAll(/steerStep\(/g)].length, 1, 'one call');
  assert.ok(src.includes('if (steerStep(stepState, state.player.body.position.x, state.player.body.position.z, move.x / ml, move.z / ml)) { stepState.stepFaceAt = stepState.stepStartAt; stepState.stepFaceX = move.x / ml; stepState.stepFaceZ = move.z / ml; }'));
  const bot = src.slice(src.indexOf('function botTickStep(mech, now) {'), src.indexOf('function botTickStep(mech, now) {') + 2500);
  assert.ok(bot.length > 500 && !bot.includes('steerStep'));
});
