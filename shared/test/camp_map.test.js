// CAMP (b1105pm: the map in the game, online and offline; user 2026-12-04: "Put the map CQB to 1.0.2 (online and offline)", then
// "typo, i mean Camp"; made on PT, b1105pj to b1105pl, docs/history/1.0.2.md). The tent camp of the Military Forest scene, CQB's
// neighbour: its data is CQB's reading of the scene's own objects, and what the user asked of it after playing it on PT — "Make the
// tent enterable.", "The bottom legs of this water tower should be passable.", of a jeep "this vehicle should be gradually
// jump-on-able.", in the lorry on the north road "the unit overlaps with the vehicle." — is held here by the sim's own rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createMatchState, tickMatch, emptyInput, getArena, getArenaBounds, mateSpawnFor, MAP_DATA, FILE_DATA_MAPS, botHasLineOfSight } from '../src/sim/index.js';
import { registerNavGridData } from '../src/sim/ai.js';
import { navDataFile } from '../src/sim/navgrid.js';
import { unitOverlapsObstacle } from '../src/sim/physics.js';
import * as C from '../src/sim/constants.js';

const G = C.GROUND_BASE_Y, MS = C.TICK_RATE_MS, DT = C.TICK_DT;
const U = 4 * 1.5513282159785162;                                     // arena units per metre of the scene (the map is drawn 1.5513 times it, as CQB)
const CX = 137.15, CY = 96.75;                                        // the scene's point at the arena's middle (the scene's y runs north, the arena's z south)
const ux = (x) => (x - CX) * U, uz = (y) => -(y - CY) * U, sx = (x) => x / U + CX, sy = (z) => CY - z / U;
const PUBLIC = fileURLToPath(new URL('../../client/public/', import.meta.url));
const MODEL = PUBLIC + 'maps/camp.glb';                                 // (unlocked from client/locked by the client's build: there only with the ASSET_KEY)
const MAIN = fileURLToPath(new URL('../../client/src/main.js', import.meta.url));

// a body put at a place of the scene (metres) and walked a heading for some ticks, jumping every `jumpEvery` ticks if asked
function walk(unit, x, y, dx, dy, ticks, jumpEvery = 0) {
  const m = createMatchState({ mapKey: 'camp', mode: '1v1', p1UnitKey: unit, p2UnitKey: 'unit1', startTime: 1000 }); const f = m.fighters.p1; f.hp = 1e9; m.fighters.p2.hp = 1e9; m.fighters.p2.pos.x = -250; m.fighters.p2.pos.z = 360;
  f.pos.x = ux(x); f.pos.z = uz(y); f.pos.y = G; f.grounded = true; f.airborne = false; f.floorY = G; let now = 2000; const stood = []; let top = 0;
  for (let i = 0; i < ticks; i += 1) { const inp = { ...emptyInput(), moveX: dx, moveZ: -dy }; if (jumpEvery && f.grounded && i % jumpEvery === 0) inp.jump = true;
    tickMatch(m, { p1: inp, p2: emptyInput() }, now, DT); now += MS; const feet = Math.round((f.pos.y - G) / U * 100) / 100; top = Math.max(top, feet); if (f.grounded && stood[stood.length - 1] !== feet) stood.push(feet); }
  return { x: sx(f.pos.x), y: sy(f.pos.z), top, stood }; }

test('Camp: team 1 starts at the south-east home, a 2v2 mate beside its own home, and neither home sees the other', async () => {
  await import('../tools/maps/arena_files.mjs');
  assert.ok(FILE_DATA_MAPS.includes('camp')); assert.deepEqual(MAP_DATA.camp, { id: 'camp', name: 'Camp' }); assert.deepEqual(getArenaBounds('camp'), { halfX: 262.8, halfZ: 373.9 });
  const a = getArena('camp'); const m = createMatchState({ mapKey: 'camp', mode: '2v2', p1UnitKey: 'unit1', p2UnitKey: 'unit1', p3UnitKey: 'unit1', p4UnitKey: 'unit1', startTime: 1000 });
  const r1 = (v) => Math.round(v * 10) / 10; const at = (id) => [r1(m.fighters[id].pos.x), r1(m.fighters[id].pos.z)];
  assert.deepEqual(at('p1'), [144.9, 262.2], 'team 1 at the south-east home (user 2026-12-04: "swap the team1 and team2 spawn sites")'); assert.deepEqual(at('p2'), [-115.7, -190.8]);
  assert.deepEqual(at('p3'), [144.9, 274.2]); assert.deepEqual(at('p4'), [-115.7, -178.8]);
  const mate = mateSpawnFor('camp', a.spawns.p2); assert.deepEqual([r1(mate.x), mate.y, r1(mate.z)], [-115.7, G, -178.8]);
  const eye = (p) => ({ x: p.x, y: G + C.BOT_LOS_EYE_HEIGHT, z: p.z });
  assert.equal(botHasLineOfSight(eye(a.spawns.p1), eye(a.spawns.p2), a.obstacles, a.surfaces), false);
  for (const id of ['p1', 'p2', 'p3', 'p4']) assert.equal(unitOverlapsObstacle(m.fighters[id].pos.x, G, m.fighters[id].pos.z, a.obstacles), false, `${id} starts clear of every box`);
  assert.equal(a.obstacles.length, 851); assert.equal(a.surfaces.length, 498);   // (847 boxes and the arena's four edges; 848 and 499 floors until b1105pw)
});

test("Camp: the route grid's file is this data's grid", async () => {
  await import('../tools/maps/arena_files.mjs');
  const a = getArena('camp'); assert.equal(registerNavGridData(a, new Uint8Array(readFileSync(PUBLIC + navDataFile('camp')))), true);
});

test('Camp: each of the twelve tents is entered by its door, and its long sides hold from inside and from outside', async () => {
  // (a tent is a shell: its walls are read from its mesh near the ground, with a doorway at the slit of its pointed end, and its roof's
  //  boxes begin 2.2 m up, over the highest jump. [x of its middle, its two ends in y, the end its door is at])
  await import('../tools/maps/arena_files.mjs');
  const TENTS = [[123.525, 48.53, 59.0, 'S'], [123.635, 67.41, 77.88, 'N'], [123.585, 95.23, 105.71, 'S'], [123.635, 113.85, 124.32, 'N'], [139.005, 48.53, 59.0, 'S'], [139.115, 67.41, 77.88, 'N'],
    [139.065, 95.23, 105.71, 'S'], [139.115, 113.85, 124.32, 'N'], [154.485, 48.53, 59.0, 'S'], [154.595, 67.41, 77.88, 'N'], [154.55, 95.23, 105.71, 'S'], [154.595, 113.85, 124.32, 'N']];
  for (const [x, y0, y1, door] of TENTS) { const dir = door === 'S' ? 1 : -1, tip = door === 'S' ? y0 : y1, mid = (y0 + y1) / 2; const name = `the tent at x ${x}, y ${y0}..${y1}`;
    const a = walk('unit1', x + 0.03, tip - dir * 2.5, 0, dir, 420);
    assert.ok(door === 'S' ? a.y > tip + 3 && a.y < y1 : a.y < tip - 3 && a.y > y0, `${name}: walked in by its door (ends at y ${a.y.toFixed(2)})`);
    const w = walk('unit1', x, mid, 1, 0, 260), e = walk('unit1', x, mid, -1, 0, 260);
    assert.ok(Math.abs(w.x - x) < 3.2 && Math.abs(e.x - x) < 3.2, `${name}: its sides hold a body inside (x ${e.x.toFixed(2)}..${w.x.toFixed(2)})`);
    const o = walk('unit1', x - 5.5, mid, 1, 0, 260); assert.ok(o.x < x - 2.6, `${name}: its side holds a body outside (x ${o.x.toFixed(2)})`);
    const j = walk('unit7', x, mid, 0, 0, 300, 30); assert.ok(Math.abs(j.x - x) < 0.5 && Math.abs(j.y - mid) < 0.5, `${name}: the high jumper jumping inside stays inside`); }
});

test('Camp: the tower on legs is walked under, both ways', async () => {
  // (its four legs are posts, its tank a box in the air: nothing stands between the legs)
  await import('../tools/maps/arena_files.mjs');
  const we = walk('unit1', 159.5, 49.4, 1, 0, 420); assert.ok(we.x > 170 && we.top === 0, `west to east: ends at x ${we.x.toFixed(2)}`);
  const sn = walk('unit1', 163.4, 45.5, 0, 1, 420); assert.ok(sn.y > 56 && sn.top === 0, `south to north: ends at y ${sn.y.toFixed(2)}`);
});

test('Camp: a jeep is got onto a part at a time — its bonnet, its roof, its tail', async () => {
  // (a vehicle is its parts along its own length, each a box from the ground with a top to stand on: a body that walks along a jeep from
  //  its bonnet end, jumping whenever it stands, stands on the three in turn. [its middle, its turn about the vertical in degrees])
  await import('../tools/maps/arena_files.mjs');
  for (const [cx, cy, rzDeg] of [[161.12, 122.22, 171.5], [152.48, 93.03, -110.1], [116.46, 56.79, -177.4], [112.48, 56.04, -179.5]]) {
    const rz = rzDeg * Math.PI / 180, ax = -Math.sin(rz), ay = Math.cos(rz);                       // the jeep's own length in the scene
    const r = walk('unit1', cx - ax * 3.6, cy - ay * 3.6, ax, ay, 330, 6); const tops = r.stood.filter((h) => h > 0.3);
    assert.equal(tops.length, 3, `the jeep at ${cx}, ${cy}: stood at ${tops.join(', ')} m`);
    assert.ok(Math.abs(tops[0] - 1.18) < 0.03 && Math.abs(tops[1] - 1.67) < 0.03 && Math.abs(tops[2] - 1.38) < 0.03, `the jeep at ${cx}, ${cy}: bonnet, roof, tail — ${tops.join(', ')} m`); }
});

test('Camp: the lorry on the north road is solid — the place the user stood in it is inside a box', async () => {
  await import('../tools/maps/arena_files.mjs');
  const a = getArena('camp'); assert.equal(unitOverlapsObstacle(ux(141.71), G, uz(151.91), a.obstacles), true);
  const r = walk('unit1', 137.2, 148.2, 0.65, 0.76, 420); assert.ok(r.top === 0 && Math.hypot(r.x - 137.2, r.y - 148.2) < 0.6, `a walk at its side stops there (ends at ${r.x.toFixed(2)}, ${r.y.toFixed(2)})`);
});

test('Camp: the one block that stood between two rows of blocks is gone — a body walks through where it stood, both ways, and the rows beside it hold as before', async () => {
  // (b1105pw, user 2026-12-04, with the collision view's line for box #291 — "model x 15.72..17.73 z 55.33..57.37 top 2.08 m" —
  //  "Remove this one specific sand basket (is it what it's called?) visually and physically in Camp. PT and 1.0.2 (online and offline)."
  //  The block stood alone at the scene's x 147.29..148.58, y 59.77..61.08, between the end of one row and the start of the next.)
  await import('../tools/maps/arena_files.mjs');
  const a = getArena('camp');
  assert.equal(a.obstacles.filter((o) => o.minX === 62.9 && o.maxX === 70.91 && o.minZ === 221.32 && o.maxZ === 229.47).length, 0, 'its box is out of the data');
  assert.equal(a.surfaces.filter((s) => s.minX === 62.82 && s.maxX === 70.99 && s.minZ === 221.24 && s.maxZ === 229.55).length, 0, 'and its lid');
  const e = walk('unit1', 144.5, 60.43, 1, 0, 300); assert.ok(e.x > 152 && e.top === 0, `west to east: ends at x ${e.x.toFixed(2)}`);
  const w = walk('unit1', 151.5, 60.43, -1, 0, 300); assert.ok(w.x < 144 && w.top === 0, `east to west: ends at x ${w.x.toFixed(2)}`);
  for (const y of [62.4, 58.5]) {   // (the row north of it and the row south of it)
    const r = walk('unit1', 144.5, y, 1, 0, 300); assert.ok(r.x < 147.6, `the row at y ${y} holds a body from the west (x ${r.x.toFixed(2)})`);
    const q = walk('unit1', 151.5, y, -1, 0, 300); assert.ok(q.x > 148.9, `and from the east (x ${q.x.toFixed(2)})`);
  }
});

test("Camp: the retextured model is the same objects under the names the page's row uses, and the same triangles", { skip: !existsSync(MODEL) && 'the model is locked here (no ASSET_KEY)' }, () => {
  // (b1105pp: the model wears Town's manner — tones in its corners, a tile picture a kind of thing, a tile for grass and one for earth.
  //  The page's row fades its objects by name and hides `far` in the command view, so the names must be the model's; no triangle was
  //  added or dropped by the retexturing)
  const b = readFileSync(MODEL); assert.equal(b.toString('latin1', 0, 4), 'glTF'); const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
  const names = j.nodes.filter((n) => n.mesh != null).map((n) => n.name); assert.equal(names.length, 52); assert.equal(new Set(names).size, 52);
  const main = readFileSync(MAIN, 'utf8'); const row = main.slice(main.indexOf("  camp: { file: 'maps/camp'")).split('\n')[0];
  const listed = (key) => JSON.parse(row.match(new RegExp(key + ": (\\[[^\\]]*\\])"))[1].replace(/'/g, '"'));
  for (const n of [...listed('neverFade'), ...listed('roof')]) assert.ok(names.includes(n), `the row names ${n}`);
  const mats = j.materials.map((m) => m.name); for (const m of ['ground_grass', 'ground_light', 'ground_earth', 'pat_brick', 'pat_roof', 'pat_canvas', 'pat_steel', 'pat_mesh', 'pat_concrete']) assert.ok(mats.includes(m), m);
  let tris = 0; for (const m of j.meshes) for (const p of m.primitives) { tris += j.accessors[p.indices].count / 3; assert.ok(p.attributes.TEXCOORD_0 != null && p.attributes.NORMAL != null); }
  assert.equal(tris, 164393);   // (164,512 until b1105pw: the one block's 119 triangles, 98 of its basket and 21 of its fill, are out)
  for (const m of j.meshes) for (const p of m.primitives) if (p.attributes.COLOR_0 != null) assert.equal(j.accessors[p.attributes.COLOR_0].normalized, true, 'a corner\'s colour is a fraction (bytes read as whole numbers painted the helicopter white, b1105pk)');
});
