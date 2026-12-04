// CQB (b1105pi: the map in the game, online and offline; made on PT, b1105pd to b1105ph, docs/history/1.0.2.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createMatchState, tickMatch, emptyInput, getArena, getArenaBounds, mateSpawnFor, MAP_DATA, FILE_DATA_MAPS, hasGeneratedData, botHasLineOfSight } from '../src/sim/index.js';
import { registerNavGridData, hasNavGrid } from '../src/sim/ai.js';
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
  assert.equal(a.obstacles.length, 1027); assert.equal(a.surfaces.length, 590);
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
