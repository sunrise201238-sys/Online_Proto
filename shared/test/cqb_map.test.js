// CQB (b1105pi: the map in the game, online and offline; made on PT, b1105pd to b1105ph, docs/history/1.0.2.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createMatchState, tickMatch, emptyInput, getArena, getArenaBounds, mateSpawnFor, MAP_DATA, FILE_DATA_MAPS, hasGeneratedData, botHasLineOfSight } from '../src/sim/index.js';
import { registerNavGridData, hasNavGrid, navGridFor } from '../src/sim/ai.js';
import { navDataFile } from '../src/sim/navgrid.js';
import * as C from '../src/sim/constants.js';

const G = C.GROUND_BASE_Y, MS = C.TICK_RATE_MS, DT = C.TICK_DT;
const U = 4 * 1.5513282159785162;                                     // arena units per metre of the scene (the map is drawn 1.5513 times it)
const PUBLIC = fileURLToPath(new URL('../../client/public/', import.meta.url));
const SERVER = fileURLToPath(new URL('../../server/src/index.js', import.meta.url));
const MODEL = PUBLIC + 'maps/cqb.glb';                                  // (unlocked from client/locked by the client's build: there only with the ASSET_KEY)
const MAIN = fileURLToPath(new URL('../../client/src/main.js', import.meta.url));

test("the server reads a modelled map's data before it makes the match", async () => {
  // (a modelled map's collision data is a file: until it is registered the arena cannot be asked for — and startMatchFor asked first, so
  //  a match started on such a map before the boot pass reached it took the server down; found with CQB, the same on Neon before it)
  assert.ok(FILE_DATA_MAPS.includes('cqb')); assert.equal(hasGeneratedData('cqb'), false, 'nothing has read the file yet in this process');
  assert.throws(() => createMatchState({ mapKey: 'cqb', mode: '1v1', p1UnitKey: 'unit1', p2UnitKey: 'unit1', startTime: 1000 }), /not loaded/);
  const src = readFileSync(SERVER, 'utf8'); const a = src.indexOf('function startMatchFor'); assert.ok(a > 0);
  const body = src.slice(a, src.indexOf('\nfunction ', a + 10)); const warm = body.indexOf('warmMap(mapKey)'), make = body.indexOf('createMatchState(');
  assert.ok(warm > 0 && make > 0 && warm < make, 'warmMap(mapKey) stands before createMatchState( in startMatchFor');
  const { warmMap } = await import('../../server/src/warmup.js');
  assert.equal(warmMap('cqb'), true); assert.equal(hasGeneratedData('cqb'), true);
  const m = createMatchState({ mapKey: 'cqb', mode: '1v1', p1UnitKey: 'unit1', p2UnitKey: 'unit1', startTime: 1000 });
  assert.equal(m.mapKey, 'cqb'); assert.ok(hasNavGrid(getArena('cqb')), 'the grid came with the warm-up');
});

test('CQB: team 1 starts at the east home, a 2v2 mate beside its own home, and neither home sees the other', async () => {
  await import('../tools/maps/arena_files.mjs');
  assert.deepEqual(MAP_DATA.cqb, { id: 'cqb', name: 'CQB' }); assert.deepEqual(getArenaBounds('cqb'), { halfX: 207.9, halfZ: 151.4 });
  const a = getArena('cqb'); const m = createMatchState({ mapKey: 'cqb', mode: '2v2', p1UnitKey: 'unit1', p2UnitKey: 'unit1', p3UnitKey: 'unit1', p4UnitKey: 'unit1', startTime: 1000 });
  const r1 = (v) => Math.round(v * 10) / 10; const at = (id) => [r1(m.fighters[id].pos.x), r1(m.fighters[id].pos.z)];
  assert.deepEqual(at('p1'), [187.4, 15.5], 'team 1 at the east home (user 2026-12-03: "swap the team1 and team2 spawn sites.")'); assert.deepEqual(at('p2'), [-191.1, -12.4]);
  assert.deepEqual(at('p3'), [187.4, 27.5]); assert.deepEqual(at('p4'), [-191.1, -0.4]);
  const mate = mateSpawnFor('cqb', a.spawns.p2); assert.deepEqual([r1(mate.x), mate.y, r1(mate.z)], [-191.1, G, -0.4]);
  const eye = (p) => ({ x: p.x, y: G + C.BOT_LOS_EYE_HEIGHT, z: p.z });
  assert.equal(botHasLineOfSight(eye(a.spawns.p1), eye(a.spawns.p2), a.obstacles, a.surfaces), false);
  assert.equal(a.obstacles.length, 1030); assert.equal(a.surfaces.length, 589);   // (1027 and 590 until b1105qi: the tyre row's strip, the step's lid)
});

// a body set down on CQB at (x, z), its feet `feet` over the street, walking (dx, dz) for `ticks` ticks — or jumping at tick `jumpAt`
function walkCqb(x, z, feet, dx, dz, ticks, jumpAt = -1) {
  const m = createMatchState({ mapKey: 'cqb', mode: '1v1', p1UnitKey: 'unit1', p2UnitKey: 'unit1', startTime: 1000 }); const f = m.fighters.p1; f.hp = 1e9; m.fighters.p2.hp = 1e9;
  f.pos.x = x; f.pos.z = z; f.pos.y = G + feet; f.grounded = true; f.airborne = false; f.floorY = G + feet; let now = 2000;
  for (let i = 0; i < ticks; i += 1) { tickMatch(m, { p1: { ...emptyInput(), moveX: dx, moveZ: dz, jump: i === jumpAt }, p2: emptyInput() }, now, DT); now += MS; }
  return { x: f.pos.x, z: f.pos.z, feet: f.pos.y - G };
}

test('CQB: the strip between the tyre row and the walls behind it closed for bodies, as tall as the fence there; a body walking in from the row\'s ends, or back off the tyres\' tops, stops at the row (b1105qi)', async () => {
  // (user 2026-12-05, by the row's east end: "Seal the gaps between the tires and the walls."; of the two shapes drawn, the one as tall
  //  as the fence behind the strip and with no lid: a body on the tyres' tops stops at their back edge, and none stands over the gap.
  //  The row of tyre stacks at z -127.26 to -121.88, x -66.48 to -15.46, stood 2.8 to 4.5 short of the walls behind it)
  await import('../tools/maps/arena_files.mjs');
  const a = getArena('cqb'), o = a.obstacles;
  const seals = o.filter((b) => b.maxZ === -127.26 && b.minY === 0 && b.maxY === 16.75 && b.noProjectile && b.topBuffer == null);
  assert.deepEqual(seals.map((b) => [b.minX, b.maxX, b.minZ]), [[-66.48, -46.57, -130.08], [-46.57, -28.82, -131.75], [-28.82, -15.46, -130.04]], 'from the row\'s back to the walls, end to end');
  // (no floor over the strip: the tyres' lids, 0.08 wider than the tyres as every lid is, reach no further in)
  for (const b of seals) assert.ok(!a.surfaces.some((f) => f.minX < b.maxX - 0.1 && f.maxX > b.minX + 0.1 && f.minZ < b.maxZ - 0.1 && f.maxZ > b.minZ + 0.1 && f.maxTop > 1 && f.maxTop < 16), 'no floor over the strip');
  const east = walkCqb(-11, -128.6, 0, -1, 0, 200), west = walkCqb(-70, -128.6, 0, 1, 0, 200);
  assert.ok(east.x >= -15.46 + C.FIGHTER_RADIUS - 0.05 && east.feet < 0.01, `in from the east end: stopped at x ${east.x.toFixed(2)}`);
  assert.ok(west.x <= -66.48 - C.FIGHTER_RADIUS + 0.05 && west.feet < 0.01, `in from the west end: stopped at x ${west.x.toFixed(2)}`);
  for (const x of [-37.71, -24.68]) {
    const r = walkCqb(x, -124.57, 6.42, 0, -1, 125);
    assert.ok(Math.abs(r.z - (-127.26 + C.FIGHTER_RADIUS)) < 0.05 && Math.abs(r.feet - 6.42) < 0.01, `back off the tyres' top at x ${x}: at their back edge, z ${r.z.toFixed(2)}, the feet ${r.feet.toFixed(2)}`);
  }
});

test('CQB: the shallow step before the thing at x -99 to -88, z -48 to -41 is no stair — the route grid walks no body up it; a jump still lands on the thing (b1105qi)', async () => {
  // (the step 2.21 high and 0.62 deep before the thing, 3.45 high: a body of radius 1.15 is held by the thing before its middle is over
  //  the step, so the step's lid made a stair the route grid walked and no body could — a unit commanded up it stood before it, 54 ticks,
  //  until its hold was planned anew. The lid taken out; the step's box stands)
  await import('../tools/maps/arena_files.mjs');
  const a = getArena('cqb');
  assert.ok(!a.surfaces.some((f) => Math.abs(f.maxTop - 2.21) < 1e-9 && f.minX < -88 && f.maxX > -94.4 && f.minZ < -42.74 && f.maxZ > -43.52), 'the step\'s lid gone');
  assert.ok(a.obstacles.some((b) => b.minX === -94.32 && b.maxX === -88.12 && b.minZ === -43.44 && b.maxZ === -42.82 && b.maxY === 2.21), 'the step itself stands');
  if (!hasNavGrid(a)) assert.equal(registerNavGridData(a, new Uint8Array(readFileSync(PUBLIC + navDataFile('cqb')))), true);
  const g = navGridFor(a); let near = 0;
  for (let n = 0; n < g.N; n += 1) {
    if (g.posX[n] < -100 || g.posX[n] > -86 || g.posZ[n] < -48 || g.posZ[n] > -38 || g.floor[n] > 0.5) continue; near += 1;
    for (let k = g.walkStart[n]; k < g.walkStart[n + 1]; k += 1) assert.ok(g.floor[g.walkAdj[k]] < 2, `no walk from the street at ${g.posX[n].toFixed(1)}, ${g.posZ[n].toFixed(1)} up to ${g.floor[g.walkAdj[k]].toFixed(2)}`);
  }
  assert.ok(near > 0, 'places on the street there');
  const walked = walkCqb(-91, -39, 0, 0, -1, 190), jumped = walkCqb(-91, -38, 0, 0, -1, 150, 5);
  assert.ok(Math.abs(walked.z - (-42.82 + C.FIGHTER_RADIUS)) < 0.05 && walked.feet < 0.01, `walked at it: stopped before the step, z ${walked.z.toFixed(2)} (before the thing behind it, with the lid)`);
  assert.ok(Math.abs(jumped.feet - 3.45) < 0.01, `jumped at it: on the thing, the feet ${jumped.feet.toFixed(2)}`);
});

test("CQB: the route grid's file is this data's grid", async () => {
  await import('../tools/maps/arena_files.mjs');
  const a = getArena('cqb'); assert.equal(registerNavGridData(a, new Uint8Array(readFileSync(PUBLIC + navDataFile('cqb')))), true);
});

test('CQB: the sandbag wall of layers is walked up from its end, a layer at a time, and stops a walk from its side', async () => {
  // (b1105pg, user: "this specific one's cboxes should be a bit more accurate." — the wall at scene x 3.52..4.00, z -10.80..-4.93: its
  //  ends step down a layer of bags at a time, 0.30, 0.57, 0.83 m and the top 1.08 m)
  await import('../tools/maps/arena_files.mjs');
  const walk = (x, z, dx, dz, ticks) => { const m = createMatchState({ mapKey: 'cqb', mode: '1v1', p1UnitKey: 'unit1', p2UnitKey: 'unit1', startTime: 1000 }); const f = m.fighters.p1; f.hp = 1e9; m.fighters.p2.hp = 1e9;
    f.pos.x = x * U; f.pos.z = z * U; f.pos.y = G; f.grounded = true; f.airborne = false; f.floorY = G; let now = 2000; const stood = new Set(); let top = 0;
    for (let i = 0; i < ticks; i += 1) { tickMatch(m, { p1: { ...emptyInput(), moveX: dx, moveZ: dz }, p2: emptyInput() }, now, DT); now += MS; const feet = (f.pos.y - G) / U; top = Math.max(top, feet); if (f.grounded) stood.add(Math.round(feet * 100) / 100); }
    return { f, top, stood: [...stood].sort((p, q) => p - q) }; };
  const up = walk(3.74, -12.3, 0, 1, 520);
  for (const h of [0.30, 0.57, 0.83, 1.08]) assert.ok(up.stood.some((s) => Math.abs(s - h) <= 0.011), `stood ${h} m up (stood at ${up.stood.join(', ')})`);
  assert.ok(Math.abs(up.top - 1.08) < 0.02, `the top of the wall, no higher: ${up.top.toFixed(2)} m`); assert.ok(up.f.pos.z / U > -5.2, 'and came down its other end');
  const side = walk(1.4, -8.0, 1, 0, 200);
  assert.equal(side.top, 0, 'no step up its side'); assert.ok(side.f.pos.x / U < 3.52 - 0.15, `stopped before its west face: x ${(side.f.pos.x / U).toFixed(2)}`);
});

test("CQB: the retextured model is the same objects under the names the page's row uses, and the same triangles", { skip: !existsSync(MODEL) && 'the model is locked here (no ASSET_KEY)' }, () => {
  // (b1105ps: the model wears Town's manner as Camp's does — tones in its corners, a tile picture a kind of thing, a tile for grass
  //  and one for earth; user 2026-12-04, of its sample on PT: "looking good." and "Update map CQB to PT and 1.0.2 (online and
  //  offline)." The page's row fades its objects by name, so the names must be the model's; no triangle was added or dropped by
  //  the retexturing)
  const b = readFileSync(MODEL); assert.equal(b.toString('latin1', 0, 4), 'glTF'); const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
  const names = j.nodes.filter((n) => n.mesh != null).map((n) => n.name); assert.equal(names.length, 40); assert.equal(new Set(names).size, 40);
  const main = readFileSync(MAIN, 'utf8'); const row = main.slice(main.indexOf("  cqb: { file: 'maps/cqb'")).split('\n')[0];
  const listed = (key) => JSON.parse(row.match(new RegExp(key + ": (\\[[^\\]]*\\])"))[1].replace(/'/g, '"'));
  for (const n of listed('neverFade')) assert.ok(names.includes(n), `the row names ${n}`);
  const mats = j.materials.map((m) => m.name); for (const m of ['ground_grass', 'ground_light', 'ground_earth', 'pat_brick', 'pat_concrete', 'pat_mesh', 'pat_sand', 'pat_paint', 'pat_wood']) assert.ok(mats.includes(m), m);
  let tris = 0; for (const m of j.meshes) for (const p of m.primitives) { tris += j.accessors[p.indices].count / 3; assert.ok(p.attributes.TEXCOORD_0 != null && p.attributes.NORMAL != null); }
  assert.equal(tris, 69876);
  for (const m of j.meshes) for (const p of m.primitives) if (p.attributes.COLOR_0 != null) assert.equal(j.accessors[p.attributes.COLOR_0].normalized, true, "a corner's colour is a fraction");
});
