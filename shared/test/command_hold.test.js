// THE HOLD WALKS WHERE IT CAN (b1105pv, user 2026-12-04: "also, i notice units flickering heavily without fluent movement when their
// assigned area is cropped by objects. i thought this used to be solved. assess"; "assess the third option for assigned area
// issue, including whether it would make online games more lag."; of its first form, where a unit with no arc worth walking
// stood: "i don't want standing still."; "implement in PT and 1.0.2 (online and offline)."). hold.js plans a move order's hold on
// the route grid and walks it by the plan; these run it — by itself on small grids made here, and through the shared driver
// as the server steps a commanded unit (command.test.js's recipe) on the maps where the old hold shook.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createMatchState, tickMatch, tickBot, tickCommandDriver, commandTargetIdOf, pickBotTargetId, setMoveOrder, getCommands, getArena, emptyInput } from '../src/sim/index.js';
import { registerNavGridData, hasNavGrid, navGridFor } from '../src/sim/ai.js';
import { navDataFile } from '../src/sim/navgrid.js';
import { planHold, holdLegs, HOLD } from '../src/sim/hold.js';
import * as C from '../src/sim/constants.js';

const PUBLIC = fileURLToPath(new URL('../../client/public/', import.meta.url));
const read = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');

// a grid of its own: the cells named are places a body can stand, each walked to from its four neighbours that are places too
function gridOf(cols, rows, cells) {
  const cell = 4, minX = 0, minZ = 0, idx = new Map(), list = [];
  const key = (c, r) => r * cols + c;
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) if (cells.some(([cc, rr]) => cc === c && rr === r)) { idx.set(key(c, r), list.length); list.push([c, r]); }
  const N = list.length, cellStart = new Int32Array(cols * rows + 1);
  let n = 0; for (let i = 0; i < cols * rows; i += 1) { cellStart[i] = n; if (idx.has(i)) n += 1; } cellStart[cols * rows] = n;
  const posX = new Float32Array(N), posZ = new Float32Array(N), floor = new Float32Array(N), walkStart = new Int32Array(N + 1), adj = [];
  list.forEach(([c, r], i) => { posX[i] = minX + (c + 0.5) * cell; posZ[i] = minZ + (r + 0.5) * cell; walkStart[i] = adj.length;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = key(c + dc, r + dr); if (c + dc >= 0 && c + dc < cols && r + dr >= 0 && r + dr < rows && idx.has(k)) adj.push(idx.get(k)); } });
  walkStart[N] = adj.length;
  return { cols, rows, cell, minX, minZ, N, cellStart, floor, posX, posZ, walkStart, walkAdj: Int32Array.from(adj), linkStart: new Int32Array(N + 1), linkAdj: new Int32Array(0) };
}
// a body walked by the plan on open ground (nothing in its way but the plan's own ends — or what `shut` keeps it out of: a
// thing the grid has no word of, given as the place the body ends a tick at): what it did in `secs`, the clock begun at `at`
function walkPlan(grid, h, order, x, z, secs, step = 12 * 0.85, shut = null, at = 0) {
  let now = at, way = 0, still = 0, stillRun = 0, stillMax = 0, turns = 0, sign = order.orbitSign, slowest = 1; const far = [];
  for (let t = 0; t < secs * 1000 / C.TICK_RATE_MS; t += 1) {
    now += C.TICK_RATE_MS;
    const legs = holdLegs(grid, h, order, x, z, now, step, () => 0);
    const v = step * legs.slow; let nx = x + legs.x * v * C.TICK_DT, nz = z + legs.z * v * C.TICK_DT;
    assert.ok(Math.abs(Math.hypot(legs.x, legs.z) - 1) < 1e-6, 'the legs are a direction');
    if (shut) [nx, nz] = shut(nx, nz);
    const m = Math.hypot(nx - x, nz - z);
    x = nx; z = nz; way += m; if (legs.slow < slowest) slowest = legs.slow;
    if (m < 0.02) { still += 1; stillRun += 1; if (stillRun > stillMax) stillMax = stillRun; } else stillRun = 0;
    if (order.orbitSign !== sign) { turns += 1; sign = order.orbitSign; }
    far.push(Math.hypot(x - order.x, z - order.z));
  }
  return { way, still, stillMax, turns, slowest, x, z, now, farthest: Math.max(...far) };
}

test('the plan: open ground all round — the ring whole, walked as it always was, with no end to turn at', () => {
  const cells = []; for (let r = 0; r < 12; r += 1) for (let c = 0; c < 12; c += 1) cells.push([c, r]);
  const grid = gridOf(12, 12, cells), order = { x: 24, z: 24, y: 0, orbitSign: 1 };
  const h = planHold(grid, 22, 24, 0, order);
  assert.equal(h.kind, 'whole'); assert.equal(h.st, 'arc'); assert.equal(h.whole, true); assert.equal(h.r, C.CMD_RADIUS);
  const w = walkPlan(grid, h, order, 22, 24, 15);
  assert.equal(w.turns, 0, 'never turned round');
  assert.ok(w.way > 150 && w.still === 0, `walked ${w.way.toFixed(0)} u in 15 s without a still tick`);
  assert.ok(Math.abs(Math.hypot(w.x - order.x, w.z - order.z) - C.CMD_RADIUS) < 0.5, 'and is on the ring');
});

test('the plan: a ring half shut — the arc of it that is reached, walked to by the flood\'s steps and turned round at its two ends', () => {
  // (every place of the left half of the board is gone: the ring's right half is all there is)
  const cells = []; for (let r = 0; r < 12; r += 1) for (let c = 6; c < 12; c += 1) cells.push([c, r]);
  const grid = gridOf(12, 12, cells), order = { x: 26, z: 26, y: 0, orbitSign: 1 };
  const h = planHold(grid, 27, 26, 0, order);
  assert.equal(h.kind, 'arc'); assert.equal(h.whole, false); assert.equal(h.r, C.CMD_RADIUS);
  assert.ok((h.hi - h.lo) * h.r >= HOLD.minArc && h.hi - h.lo < 2 * Math.PI - HOLD.wholeGap, `an arc ${((h.hi - h.lo) * h.r).toFixed(0)} u long`);
  const w = walkPlan(grid, h, order, 27, 26, 20);
  assert.ok(w.turns >= 2 && w.turns <= 12, `turned round at the arc's ends, ${w.turns} times in 20 s`);
  assert.ok(w.way > 190 && w.still === 0, `at the hold's step all the while: ${w.way.toFixed(0)} u, no still tick`);
});

test('the plan: no arc worth walking — the longest walk the area holds, there and back; a short one at a slower pace, and nothing stands', () => {
  // a passage one place wide, six places long, the order in its middle: no ring place is joined to another
  const lane = gridOf(8, 3, [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1]]), order = { x: 16, z: 6, y: 0, orbitSign: 1 };
  const h = planHold(lane, 16, 6, 0, order);
  assert.ok(h.kind === 'walk' || h.kind === 'walk-wide', `the longest walk (${h.kind})`);
  assert.equal(h.len, 20, 'from one end of the passage to the other');
  const w = walkPlan(lane, h, order, 16, 6, 20);
  assert.ok(w.turns >= 5 && w.still === 0 && w.slowest === 1, `paced at the hold's step: ${w.turns} turn-rounds in 20 s, no still tick`);
  assert.ok(w.way > 190, `${w.way.toFixed(0)} u walked`);
  // a pocket of two places: a walk of one cell — walked slower, a leg a second at the least, and never stood on
  const pocket = gridOf(4, 3, [[1, 1], [2, 1]]), o2 = { x: 8, z: 6, y: 0, orbitSign: 1 };
  const h2 = planHold(pocket, 8, 6, 0, o2);
  assert.equal(h2.len, 4);
  const w2 = walkPlan(pocket, h2, o2, 8, 6, 20);
  assert.ok(w2.slowest < 0.5, `at ${(w2.slowest * 100).toFixed(0)}% of the hold's step`);
  assert.ok(w2.turns >= 12 && w2.turns <= 26, `a pace, not a shake: ${w2.turns} turn-rounds in 20 s`);
  assert.ok(w2.stillMax <= 2 && w2.way > 55, `it never stands: ${w2.way.toFixed(0)} u walked, at the most ${w2.stillMax} still ticks running`);
  // no grid: no plan — the hold is then walked by the driver's own lines, as it always was
  assert.equal(planHold(null, 0, 0, 0, { x: 0, z: 0, y: 0, orbitSign: 1 }), null);
});

test('the longest walk: the stretch the ordered point stands on is walked before another — a unit whose route ended on a roof over the point drops to it', () => {
  // (the Neon order of the build's run: the route's last step was a drop from a roof; the hold was planned on the roof, and the
  //  walk taken was a ledge's beside the ordered floor, whose last place stood on the ledge's very edge)
  // two stretches on the order's floor with no walk between them — A along z = 6, B along z = 14 with the ordered point on it —
  // and one place of a roof over them, with a drop onto the first place of each
  const make = (aPlaces) => {
    const cells = [[0, 2]]; for (let c = 1; c <= aPlaces; c += 1) cells.push([c, 1]); for (let c = 1; c <= 4; c += 1) cells.push([c, 3]);
    const g = gridOf(8, 5, cells), at = (x, z) => { for (let i = 0; i < g.N; i += 1) if (g.posX[i] === x && g.posZ[i] === z) return i; return -1; };
    const roof = at(2, 10); g.floor.fill(10); g.floor[roof] = 20;
    g.linkStart = new Int32Array(g.N + 1); for (let i = roof + 1; i <= g.N; i += 1) g.linkStart[i] = 2; g.linkAdj = Int32Array.from([at(6, 6), at(6, 14)]);
    return g;
  };
  const order = { x: 14, z: 14, y: 10, orbitSign: 1 };
  // A no longer than B: B, the ordered point's own
  const g1 = make(4), h1 = planHold(g1, 2, 10, 20, { ...order });
  assert.ok(h1.kind === 'walk' || h1.kind === 'walk-wide'); assert.equal(h1.st, 'enter');
  assert.ok(h1.path.every((w) => w.z === 14) && h1.len === 12, 'the walk is the ordered point\'s own stretch');
  assert.deepEqual([h1.way[0].x, h1.way[0].z], [6, 14], 'gone to by the drop onto it');
  const o1 = { ...order }, w1 = walkPlan(g1, h1, o1, 2, 10, 12);
  assert.ok(w1.still === 0 && w1.turns >= 6 && w1.way > 120, `walked: ${w1.way.toFixed(0)} u, ${w1.turns} turn-rounds in 12 s, no still tick`);
  // A a good deal longer (20 u against 12): A
  const g2 = make(6), h2 = planHold(g2, 2, 10, 20, { ...order });
  assert.ok(h2.path.every((w) => w.z === 6) && h2.len === 20, 'a walk a good deal longer is taken before it');
});

test('the watch: a thing in a walk\'s way that the grid has no word of — the place behind it is this hold\'s no more, and the walk is planned anew without it', () => {
  const lane = gridOf(8, 3, [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1]]), order = { x: 16, z: 6, y: 0, orbitSign: 1 };
  // (the passage's places stand at x = 6, 10, ... 26; a wall across it at x = 20: those at 22 and 26 are not to be reached)
  const wall = (x, z) => [Math.min(x, 20), z];
  for (const from of [15, 17]) {   // (from either side of the middle: the walk is begun at its nearer end, so both its ends are tried)
    const h = planHold(lane, from, 6, 0, order), o = { ...order };
    assert.equal(h.len, 20);
    const a = walkPlan(lane, h, o, from, 6, 10, undefined, wall);
    assert.equal(h.len, 12, 'the walk is the four places this side of the thing');
    assert.deepEqual(h.shut, [lane.posX.indexOf(22)], 'the place it could not reach is learnt');
    assert.ok(a.still >= 20 && a.still <= 63, `it pressed on the thing once, for a half second to a second — the watch reads every half second (${a.still} still ticks)`);
    const b = walkPlan(lane, h, o, a.x, a.z, 12, undefined, wall, a.now);
    assert.equal(b.still, 0, 'and never again');
    assert.ok(b.way > 120 && b.turns >= 8 && b.farthest <= 10.7, `paced this side of it at the hold's step: ${b.way.toFixed(0)} u, ${b.turns} turn-rounds in 12 s`);
    assert.ok(!h.lost, 'by a plan of its own still');
  }
});

test('the watch: a unit that makes way and none by turns is on no walk — three plans with no full second of walking between, and the last ring', () => {
  // (the Neon order of the build's run: a body come off the floor its walk was on, with 0.87 u to move in — enough way in every
  //  other half second to pass for walking)
  const lane = gridOf(8, 3, [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1]]), order = { x: 16, z: 6, y: 0, orbitSign: 1 };
  const pocket = (x, z) => [Math.max(15.7, Math.min(16.57, x)), Math.max(7.6, Math.min(7.9, z))];
  const h = planHold(lane, 16, 7.8, 0, order);
  assert.ok(h.kind === 'walk' || h.kind === 'walk-wide');
  const a = walkPlan(lane, h, order, 16, 7.8, 6, undefined, pocket);
  assert.equal(h.lost, true, 'the plan is given back'); assert.equal(h.kind, 'lost');
  assert.ok(h.shut.length >= 1 && h.shut.length <= HOLD.fails, `after ${h.shut.length} places learnt`);
  // the last ring: shut in on both sides it turns round every half second at the most — the old hold turned thirty times a second
  const b = walkPlan(lane, h, order, a.x, a.z, 4, undefined, pocket, a.now);
  assert.ok(b.turns >= 2 && b.turns <= 9, `${b.turns} turn-rounds in 4 s`);
});

test('the last ring: a unit on a place with no walk from it holds as it always did — and never answers one turn-round with another inside half a second', () => {
  const one = gridOf(3, 3, [[1, 1]]), order = { x: 6, z: 6, y: 0, orbitSign: 1 };
  const h = planHold(one, 6, 6, 0, order);
  assert.equal(h.kind, 'ring'); assert.equal(h.lost, true); assert.equal(h.whole, true); assert.equal(h.r, C.CMD_RADIUS);
  // on open ground it is the ring as it always was: walked out to and round, never turned
  const w = walkPlan(one, h, { ...order }, 6, 6, 10);
  assert.equal(w.turns, 0); assert.ok(w.way > 100 && Math.abs(w.farthest - C.CMD_RADIUS) < 0.6, `${w.way.toFixed(0)} u walked, out to the ring`);
  // a body that cannot move at all (the old hold: a turn-round every two ticks, 31 a second)
  const h2 = planHold(one, 6, 6, 0, order), o2 = { ...order };
  const s = walkPlan(one, h2, o2, 6, 6, 4, undefined, () => [6, 6]);
  assert.ok(s.turns >= 6 && s.turns <= 8, `${s.turns} turn-rounds in 4 s`);
});

test('the plan: what the grid did not know is learnt — a press on the ring moves that end of the arc there', () => {
  const cells = []; for (let r = 0; r < 12; r += 1) for (let c = 0; c < 12; c += 1) cells.push([c, r]);
  const grid = gridOf(12, 12, cells), order = { x: 24, z: 24, y: 0, orbitSign: 1 };
  const h = planHold(grid, 36, 24, 0, order);
  assert.equal(h.kind, 'whole');
  // a body on the ring that does not move for two ticks (a thing the grid has no word of): the ring gets its two ends, one each side of it
  let now = 0; for (let t = 0; t < 3; t += 1) { now += C.TICK_RATE_MS; holdLegs(grid, h, order, 36, 24, now, 10.2, () => 0); }
  assert.equal(h.whole, false, 'no longer whole'); assert.equal(order.orbitSign, -1, 'and turned round');
  assert.ok(Math.abs((h.hi - h.lo) - (2 * Math.PI - 2 * HOLD.learn)) < 1e-9, 'all of the ring but the place of the press');
  const w = walkPlan(grid, h, order, 36, 24, 20);
  assert.ok(w.turns >= 2 && w.still === 0, `walked the rest of the ring and back: ${w.turns} turn-rounds, no still tick`);
});

// --- through the shared driver, as the server steps a commanded unit -----------------------------------------------------------
async function arenaWithGrid(mapKey) {
  await import('../tools/maps/arena_files.mjs');
  const arena = getArena(mapKey);
  const file = PUBLIC + navDataFile(mapKey);   // (a modelled map's grid comes from its file, as the server's does; the others' is built)
  if (!hasNavGrid(arena) && existsSync(file)) assert.equal(registerNavGridData(arena, new Uint8Array(readFileSync(file))), true);
  return { arena, grid: navGridFor(arena) };
}
const placeNear = (grid, x, z, y = 0) => { let best = -1, bd = 1e9; for (let i = 0; i < grid.N; i += 1) { if (Math.abs(grid.floor[i] - y) > 2) continue; const d = Math.hypot(grid.posX[i] - x, grid.posZ[i] - z); if (d < bd) { bd = d; best = i; } } return best; };
// the unit set down at grid place `a`, ordered to place `b`; once it has arrived, its hold is read for `secs`
function holdRun(mapKey, grid, a, b, secs) {
  const m = createMatchState({ mapKey, mode: '1v1', p1UnitKey: 'unit1', p2UnitKey: 'unit1', startTime: 1000 });
  const me = m.fighters.p1, foe = m.fighters.p2;
  me.pos.x = grid.posX[a]; me.pos.z = grid.posZ[a]; me.pos.y = grid.floor[a] + C.GROUND_BASE_Y; me.invulnerableUntil = 0;
  foe.hp = 1e9; foe.invulnerableUntil = 1e15;
  if (!setMoveOrder(m, 'p1', grid.posX[b], grid.posZ[b], grid.floor[b])) return null;
  const inputs = { p1: emptyInput(), p2: emptyInput() }; let now = 1000;
  const step = () => { now += C.TICK_RATE_MS; me.targetId = commandTargetIdOf(m, 'p1') ?? pickBotTargetId(m, me) ?? me.targetId; tickBot(m, 'p1', now); tickCommandDriver(m, 'p1', now); tickMatch(m, inputs, now, C.TICK_DT, ['p1']); };
  let arrived = false;
  for (let t = 0; t < 45000 / C.TICK_RATE_MS && !arrived; t += 1) { step(); const mv = getCommands(m, 'p1')?.move; if (!mv) return null; arrived = mv.phase === 'anchor'; }
  if (!arrived) return null;
  let way = 0, still = 0, stillRun = 0, stillMax = 0, turns = 0, sign = getCommands(m, 'p1').move.orbitSign, px = me.pos.x, pz = me.pos.z, kind = null, ticks = 0;
  for (let t = 0; t < secs * 1000 / C.TICK_RATE_MS; t += 1) {
    step(); const mv = getCommands(m, 'p1')?.move; if (!mv) break; ticks += 1;
    if (kind == null && mv.hold) kind = mv.hold.kind;
    const d = Math.hypot(me.pos.x - px, me.pos.z - pz); px = me.pos.x; pz = me.pos.z; way += d;
    if (d < 0.02) { still += 1; stillRun += 1; if (stillRun > stillMax) stillMax = stillRun; } else stillRun = 0;
    if (mv.orbitSign !== sign) { turns += 1; sign = mv.orbitSign; }
  }
  return { way, still, stillMax, turns, kind, secs: ticks * C.TICK_RATE_MS / 1000, hold: getCommands(m, 'p1')?.move?.hold ?? null };
}

test('through the driver, CQB: an order whose ring an inside corner shuts — the unit shook there (455 turn-rounds and 5 m in 15 s); it walks now', async () => {
  const { grid } = await arenaWithGrid('cqb');
  const r = holdRun('cqb', grid, placeNear(grid, -149.9, 66.6), placeNear(grid, -193.9, 62.6), 15);
  assert.ok(r, 'the order is taken and the unit arrives');
  assert.ok(r.kind === 'arc' || r.kind === 'arc-in', `planned on an arc it can walk (${r.kind})`);
  assert.ok(r.turns <= 12, `${r.turns} turn-rounds in 15 s`);
  assert.ok(r.way > 140, `${(r.way / 4).toFixed(0)} m walked`);
  assert.ok(r.stillMax <= 3, `never still for more than ${r.stillMax} ticks running`);
});

test('through the driver, CQB: an order whose ring a row of things cuts — the unit turns round at the arc\'s ends, before the things', async () => {
  const { grid } = await arenaWithGrid('cqb');
  const r = holdRun('cqb', grid, placeNear(grid, -69.9, 50.6), placeNear(grid, -49.9, 94.6), 15);
  assert.ok(r, 'the order is taken and the unit arrives');
  assert.equal(r.kind, 'arc');
  assert.ok(r.turns >= 1 && r.turns <= 8, `${r.turns} turn-rounds in 15 s`);
  assert.ok(r.still <= 2, `pressed on nothing: ${r.still} still ticks (the old hold spent two at every turn)`);
  assert.ok(r.way > 145, `${(r.way / 4).toFixed(0)} m walked`);
});

test('through the driver, Plain Field: open ground — the ring whole, as it always was', async () => {
  const { grid } = await arenaWithGrid('arena1');
  const r = holdRun('arena1', grid, placeNear(grid, -62, -10), placeNear(grid, -30, -10), 12);
  assert.ok(r); assert.equal(r.kind, 'whole'); assert.equal(r.turns, 0);
  assert.ok(r.way > 115 && r.still === 0, `${(r.way / 4).toFixed(0)} m walked, no still tick`);
});

test('through the driver: nothing stands, and nothing shakes — forty orders drawn on CQB and Town walk their holds', async () => {
  const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (const mapKey of ['cqb', 'town']) {
    const { grid } = await arenaWithGrid(mapKey); const rnd = mulberry32(mapKey.length * 7919 + 11); let done = 0, tried = 0; const kinds = {};
    while (done < 20 && tried < 4000) { tried += 1;
      const a = Math.floor(rnd() * grid.N), b = Math.floor(rnd() * grid.N), d = Math.hypot(grid.posX[a] - grid.posX[b], grid.posZ[a] - grid.posZ[b]);
      if (d < 16 || d > 60) continue;
      const r = holdRun(mapKey, grid, a, b, 10); if (!r || r.secs < 9.9) continue;
      done += 1; kinds[r.kind ?? 'no plan'] = (kinds[r.kind ?? 'no plan'] ?? 0) + 1;
      const where = `${mapKey}, the order at ${grid.posX[b].toFixed(1)}, ${grid.posZ[b].toFixed(1)} (${r.kind})`;
      assert.ok(r.way >= 25, `${where}: ${r.way.toFixed(0)} u walked in 10 s — the slowest pace is 3 u a second`);
      assert.ok(r.stillMax <= 45, `${where}: still for ${r.stillMax} ticks running at the most (the watch's half second)`);
      assert.ok(r.turns <= 30, `${where}: ${r.turns} turn-rounds in 10 s (the old hold's shake was 250 and more)`);
    }
    assert.equal(done, 20, `${mapKey}: twenty orders run (${JSON.stringify(kinds)})`);
  }
});

test('the cost: a plan is a flood of some tens of places — a small part of the route search the order already ran', async () => {
  const { grid } = await arenaWithGrid('town'); const times = [];
  for (let i = 0; i < 300; i += 1) { const n = (i * 53) % grid.N, order = { x: grid.posX[n], z: grid.posZ[n], y: grid.floor[n], orbitSign: 1 };
    const t0 = process.hrtime.bigint(); planHold(grid, order.x + 1, order.z, order.y, order); times.push(Number(process.hrtime.bigint() - t0) / 1e6); }
  times.sort((a, b) => a - b);
  assert.ok(times[150] < 1, `the middle plan of 300 on Town took ${times[150].toFixed(3)} ms`);
});

test('the plan is the server\'s own and the page\'s own: it is not sent, and the offline game walks its hold by the same two functions', () => {
  const server = read('../../server/src/index.js');
  assert.match(server, /move: cmd\.move \? \{\s*x: cmd\.move\.x, z: cmd\.move\.z, y: cmd\.move\.y,\s*phase: cmd\.move\.phase, anchorUntil: cmd\.move\.anchorUntil,\s*path: cmd\.move\.path\s*\}/, 'the team\'s echo of a move order names its fields: the plan is not among them');
  const main = read('../../client/src/main.js');
  assert.match(main, /import \{ planHold, holdLegs \} from '@gvg\/shared\/src\/sim\/hold\.js';/);
  const fn = main.match(/\nfunction applyMoveOrder\(m, now\) \{[\s\S]*?\n\}\n/); assert.ok(fn, 'applyMoveOrder is in main.js');
  assert.match(fn[0], /if \(mv\.hold === undefined\) mv\.hold = ensureOfflineNavGrid\(\) \? planHold\(offlineNavGrid, pos\.x, pos\.z, groundHeightAt\(pos\.x, pos\.z, pos\.y - GROUND_BASE_Y\), mv\) : null;/, 'planned when the hold begins');
  assert.match(fn[0], /const legs = holdLegs\(offlineNavGrid, mv\.hold, mv, pos\.x, pos\.z, now, step, /, 'and walked by the plan');
  assert.equal((fn[0].match(/mv\.hold = undefined;/g) ?? []).length, 4, 'planned anew at the arrival, at a leash return and after a reflex, inside the leash or beyond it');
  const driver = read('../src/sim/command.js');
  assert.equal((driver.match(/mv\.hold = undefined;/g) ?? []).length, 4, 'the shared driver the same');
  assert.match(driver, /const legs = holdLegs\(navGridFor\(arena\), mv\.hold, mv, f\.pos\.x, f\.pos\.z, now, step, /);
});
