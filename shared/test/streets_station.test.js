// STREETS' AVENUE DOUBLED AND ITS GROUND ONE WALKING PATH; STATION'S RAILROAD 2.5 TIMES AS WIDE (b1105qe; user 2026-12-05, with a
// picture of Streets marked: "1. make the marked areas in street same part of the gray walking path, the rightest section is not
// marked due to the building block, but apply there symmetrically. 2. double the width of the middle road in street, then add some
// traffic lines on it. 3. 2.5 times the width of the middle railroad in Station including everything on it (train, rails etc.)"; of
// the ways drawn for them, "B 地圖兩側各往外擴 12：大道 48 寬，其他東西尺寸不變、往外移", "B 地圖兩側各往外擴 16.5：鐵道 55 寬，月台
// 深度不變" and "甲：火車與鐵軌一起變寬 2.5 倍"). The page's builders read as text, and the shared sim's collision, bounds and spawns —
// the server's, the bots' and the page's alike — checked against them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getArenaObstacles, getArenaSurfaces, getArenaBounds, getArenaSpawns } from '../src/sim/arena.js';
import { createMatchState, tickMatch, emptyInput } from '../src/sim/index.js';
import * as C from '../src/sim/constants.js';

const ROOT = new URL('../../', import.meta.url);
const main = readFileSync(new URL('client/src/main.js', ROOT), 'utf8');
const bodyOf = (fn) => { const a = main.indexOf(`function ${fn}() {\n`); return main.slice(a, main.indexOf('\n}\n', a)); };
const GROUND = 2.45;   // (GROUND_BASE_Y)

test('Streets: the avenue 48 wide, the map 12 deeper each side, everything beyond the avenue as it was, 12 further out', () => {
  const b = bodyOf('buildStreetsArena');
  assert.match(b, /const AVE = 24;/); assert.match(b, /const ZOUT = 12;/); assert.match(b, /const zo = \(z\) => z \+ Math\.sign\(z\) \* ZOUT;/);
  assert.match(b, /const HALF_Z = 92 \+ ZOUT;/); assert.match(b, /const WALK_Y = 0\.45;/);
  for (const [k, v] of [['BRIDGE_MIN_Z', 'zo\\(-28\\)'], ['BRIDGE_MAX_Z', 'zo\\(28\\)'], ['RAMP_S_MIN_Z', 'zo\\(-56\\)'], ['RAMP_N_MAX_Z', 'zo\\(56\\)']]) assert.match(b, new RegExp(`const ${k} = ${v};`), k);
  assert.deepEqual(getArenaBounds('arena2'), { halfX: 136, halfZ: 104 }, 'the play area 272 by 208, where it was 272 by 184');
  // the avenue clear: nothing of the collision stands in it but the bridge over it and the outer walls along the map's ends
  for (const o of getArenaObstacles('arena2')) {
    if (o.maxZ <= -24 || o.minZ >= 24) continue;
    assert.ok(o.minY >= 8 || Math.abs(o.minX) >= 136 || Math.abs(o.maxX) >= 136, `in the avenue: ${JSON.stringify(o)}`);
  }
  // the bridge spans it, its ramps down to the walking path
  const s = getArenaSurfaces('arena2');
  assert.ok(s.some((f) => f.type === 'flat' && f.minZ === -40 && f.maxZ === 40 && f.maxTop === 8), 'the deck over the avenue, 80 long');
  const ramp = (z0, z1, y0, y1) => s.some((f) => f.type === 'ramp' && f.minZ === z0 && f.maxZ === z1 && f.lowY === y0 && f.highY === y1);
  assert.ok(ramp(-68, -40, 0.45, 8) && ramp(40, 68, 8, 0.45), 'the ramps from the deck down to the walking path, 28 long');
});

test('Streets: every ground but the avenue one walking path at the sidewalks\' height, both sides whole', () => {
  const b = bodyOf('buildStreetsArena');
  assert.match(b, /for \(const side of \[-1, 1\]\) \{\n    addPlatform\(\{ minX: -\(128 \+ OUTBOARD\), maxX: 128 \+ OUTBOARD, minZ: side < 0 \? -HALF_Z : AVE, maxZ: side < 0 \? -AVE : HALF_Z, top: WALK_Y, material: sidewalk \}\);/);
  const s = getArenaSurfaces('arena2');
  assert.deepEqual(s.filter((f) => f.maxTop === 0.45 && f.type === 'flat').map((f) => [f.minX, f.maxX, f.minZ, f.maxZ]), [[-136, 136, -104, -24], [-136, 136, 24, 104]], 'from the avenue\'s edge to the map\'s, end to end');
  // the spawns on it, where the play area's corners moved, the page's own the same
  const sp = getArenaSpawns('arena2');
  assert.deepEqual([sp.p1.x, sp.p1.z, sp.p2.x, sp.p2.z], [-126, -94, 126, 94]); assert.ok(Math.abs(sp.p1.y - (GROUND + 0.45)) < 1e-9);
  assert.match(main, /state\.player\.body\.position\.set\(-126, 2\.9, -94\);\n    state\.enemy\.body\.position\.set\(126, 2\.9, 94\);/);
});

test('Streets: the avenue\'s lines — a double yellow down the middle, a dashed white between the lanes each way, a white along each edge, a zebra at each crossing — paint, left as it is', () => {
  const b = bodyOf('buildStreetsArena');
  assert.match(b, /const laneWhite = new THREE\.MeshStandardMaterial\(\{ color: 0xe8e6df, roughness: 0\.8 \}\);/);
  assert.match(b, /const laneYellow = new THREE\.MeshStandardMaterial\(\{ color: 0xe6b32e, roughness: 0\.8 \}\);/);
  assert.match(b, /for \(const zc of \[-0\.45, 0\.45\]\) yellow\.push\(\[a, b, zc - 0\.17, zc \+ 0\.17\]\);/, 'the double yellow line');
  assert.match(b, /for \(const zc of \[-\(AVE - 1\.4\), AVE - 1\.4\]\) white\.push\(\[a, b, zc - 0\.22, zc \+ 0\.22\]\);/, 'the edge lines');
  assert.match(b, /for \(let x = a; x < b; x \+= 12\) for \(const zc of \[-AVE \/ 2, AVE \/ 2\]\) white\.push\(\[x, Math\.min\(x \+ 6, b\), zc - 0\.2, zc \+ 0\.2\]\);/, 'the lane lines, 6 on and 6 off');
  assert.match(b, /const LINE_X = 140, CROSS = \[\[-38, -28\], \[28, 38\]\];/);
  assert.match(b, /for \(const \[c0, c1\] of CROSS\) for \(let z = -\(AVE - 2\.6\); z <= AVE - 2\.6 \+ 1e-6; z \+= 2\.6\) white\.push\(\[c0 \+ 0\.8, c1 - 0\.8, z - 0\.65, z \+ 0\.65\]\);/, 'the zebra\'s bars across the avenue');
  assert.match(b, /paint\(laneYellow, yellow\); paint\(laneWhite, white\);/, 'one mesh a colour');
  // the red edge on whichever ground is there: on the walking path its top, across the avenue the road (the helper's own lay under it)
  assert.match(b, /addBoundaryIndicator\(128 \+ OUTBOARD, HALF_Z, 28, false\);/, 'the edge\'s walls, no stripe of the helper\'s');
  assert.match(b, /for \(const zEdge of \[HALF_Z - inset, -\(HALF_Z - inset\)\]\) stripe\(0, WALK_Y \+ 0\.05, zEdge, 2 \* HX - 4, 1\.4\);/);
  assert.match(b, /for \(const sg of \[1, -1\]\) stripe\(xEdge, WALK_Y \+ 0\.05, sg \* \(AVE \+ HALF_Z - 2\) \/ 2, 1\.4, HALF_Z - 2 - AVE\);\n      stripe\(xEdge, 0\.05, 0, 1\.4, 2 \* AVE\);/);
  assert.match(b, /\[laneWhite, 'skip'\], \[laneYellow, 'skip'\]/, 'the style leaves the paint as it is');
  assert.ok(!/addBlockingBox\([^)]*lane(White|Yellow)/.test(b) && !/addPlatform\([^)]*lane(White|Yellow)/.test(b), 'no collision');
});

test('Station: the railroad 55 wide and everything on it 2.5 times as wide; the platforms as deep as they were, 16.5 further out; the map with them', () => {
  const b = bodyOf('buildStationArena');
  assert.match(b, /const TS = 2\.5;/); assert.match(b, /const ZOUT = 16\.5;/); assert.match(b, /const zs = \(z\) => z \+ Math\.sign\(z\) \* ZOUT;/);
  assert.match(b, /const HALF_Z = 132 \+ ZOUT;/); assert.match(b, /const TRACK_Z_HALF = 11 \* TS;/);
  assert.match(b, /for \(const z of \[8 \* TS, -8 \* TS\]\) \{\n    const bal = new THREE\.Mesh\(new THREE\.PlaneGeometry\(2 \* HALF_X, 4\.6 \* TS\), ballast\);/, 'the ballast');
  assert.match(b, /const tie = new THREE\.Mesh\(new THREE\.BoxGeometry\(1\.4, 0\.25, 4\.6 \* TS\), railTie\);/, 'the ties');
  assert.match(b, /for \(const dz of \[-1\.5 \* TS, 1\.5 \* TS\]\) \{\n      const rail = new THREE\.Mesh\(new THREE\.BoxGeometry\(2 \* HALF_X, 0\.28, 0\.28 \* TS\), railSteel\);/, 'the rails and their gauge');
  for (const part of ['5 \\* TS', '5\\.4 \\* TS', '5\\.2 \\* TS', '5\\.05 \\* TS']) assert.match(b, new RegExp(`BoxGeometry\\([^)]*${part}\\)`), `a car's part ${part.replace(/\\/g, '')} deep`);
  assert.match(b, /new THREE\.CylinderGeometry\(1\.1, 1\.1, 5\.2 \* TS, 16\), trainAccent\)/, 'the wheel sets as long as the car is wide');
  assert.deepEqual(getArenaBounds('station'), { halfX: 138, halfZ: 154.5 }, 'the play area 33 deeper');
  // the collision: the platforms from the railroad's edge to the map's, the cars 12.5 deep on tracks 20 out, the platforms' faces at 27.5
  const s = getArenaSurfaces('station');
  assert.deepEqual(s.map((f) => [f.minZ, f.maxZ, f.maxTop]), [[27.5, 161.5, 4], [-161.5, -27.5, 4]]);
  const o = getArenaObstacles('station');
  const cars = o.filter((x) => x.maxY === 11 && x.maxZ - x.minZ > 12 && Math.abs((x.minZ + x.maxZ) / 2) === 20);   // (11 tall since b1105qh, 8 until then)
  assert.ok(cars.length >= 6, `${cars.length} cars on the two tracks`); for (const c of cars) assert.equal(c.maxZ - c.minZ, 12.5, 'a car 5 × 2.5 deep');
  assert.ok(o.some((x) => x.minZ === 27.25 && x.maxZ === 27.75 && x.maxY === 4) && o.some((x) => x.minZ === -27.75 && x.maxZ === -27.25 && x.maxY === 4), 'the platforms\' faces at the railroad\'s edges');
  // the strip between the tracks (b1105qg): nine boxes of cover, none beyond |z| 9.2 — the track machine, three stacks of sleepers, the
  // rails, the generator, three pairs of relay cabinets
  const strip = o.filter((x) => x.minZ >= -9.2 && x.maxZ <= 9.2 && x.minY === 0 && Math.abs(x.minX) < 134 && Math.abs(x.maxX) < 134);
  const size = (x) => JSON.stringify([+(x.maxX - x.minX).toFixed(2), +(x.maxZ - x.minZ).toFixed(2), x.maxY]);
  assert.deepEqual(strip.map(size).sort(), ['[12.2,4.4,2.4]', '[12.2,4.4,2.4]', '[12.2,4.4,2.4]', '[24.1,7.1,7.6]', '[26,3.4,1.8]', '[7.1,3.4,4.5]', '[7.4,3.8,6.9]', '[7.4,3.8,6.9]', '[7.4,3.8,6.9]'].sort());
  // the gap beside each car (b1105qh): a box for bodies alone from the car's side to its platform's face, the car's length and height
  const gaps = o.filter((x) => x.noProjectile && x.maxY === 11 && Math.abs(x.maxZ - x.minZ - 1) < 1e-9);
  assert.equal(gaps.length, 6); for (const c of cars) assert.ok(gaps.some((x) => x.minX === c.minX && x.maxX === c.maxX && (c.maxZ > 0 ? x.minZ === c.maxZ && x.maxZ === 27.25 : x.maxZ === c.minZ && x.minZ === -27.25)), `beside the car at x ${c.minX}`);
  // nothing else in the railroad but the cars, those boxes, the gaps' boxes, the faces and the outer walls
  for (const x of o) {
    if (x.maxZ <= -27.5 || x.minZ >= 27.5) continue;
    assert.ok(cars.includes(x) || strip.includes(x) || gaps.includes(x) || Math.abs(Math.abs((x.minZ + x.maxZ) / 2) - 27.5) < 0.3 || Math.abs(x.minX) >= 134 || Math.abs(x.maxX) >= 134 || x.maxZ - x.minZ > 300, `in the railroad: ${JSON.stringify(x)}`);
  }
  const sp = getArenaSpawns('station');
  assert.deepEqual([sp.p1.x, sp.p1.z, sp.p2.x, sp.p2.z], [-128, -128.5, 128, 128.5], 'the spawns 16.5 further out, on the platforms'); assert.ok(Math.abs(sp.p1.y - (GROUND + 4)) < 1e-9);
  assert.match(main, /state\.player\.body\.position\.set\(-128, 6\.45, -128\.5\);\n    state\.enemy\.body\.position\.set\(128, 6\.45, 128\.5\);/);
});

test('Station: the cars\' roofs tread plate edged in hazard stripes; the strip between the tracks a track machine, sleepers, rails, ballast heaps, a generator and relay cabinets, the big ones fading (b1105qg)', () => {
  const b = bodyOf('buildStationArena');
  // the roof: tread plate, a strip 1.2 wide just proud of its top along all four edges, the four one mesh with the car's parts so that it
  // fades with it
  assert.match(b, /\[trainRoof, 'diamond'\]/);
  assert.match(b, /const edges = new THREE\.Mesh\(boxesGeometry\(\[\[RL, 0\.08, 1\.2, 0, 0, -\(RW \/ 2 - 0\.6\)\], \[RL, 0\.08, 1\.2, 0, 0, RW \/ 2 - 0\.6\],\n      \[1\.2, 0\.08, RW - 2\.4, -\(RL \/ 2 - 0\.6\), 0, 0\], \[1\.2, 0\.08, RW - 2\.4, RL \/ 2 - 0\.6, 0, 0\]\]\), cautionStripe\);\n    edges\.position\.set\(cx, CAR_H \+ 0\.74, beltZ\); scene\.add\(edges\); arenaDecor\.push\(edges\); parts\.push\(edges\);/);
  // the strip: each piece's own tile, the cover boxes in the collision (above), the heaps decor (gone since b1105qm), the machine, the generator and the
  // cabinets fading as the cars do
  for (const [m, k] of [['machineYellow', 'painted'], ['machineDark', 'plates'], ['sleeperMat', 'planks'], ['railBundle', 'plates'], ['genMat', 'painted'], ['genGrille', 'plates'], ['cabinetMat', 'painted'], ['cabinetCap', 'painted'], ['plinthMat', 'blocks']]) assert.match(b, new RegExp(`\\[${m}, '${k}'\\]`), m);
  assert.ok(!/gravelMat|SphereGeometry\(r, 18, 10/.test(b), 'the heaps, decor, gone since b1105qm: floor marks where they lay');
  assert.equal((b.match(/fadeCoverGroup\((mParts|gParts|cParts), /g) ?? []).length, 3, 'the machine, the generator, each pair of cabinets');
  assert.equal((b.match(/\bcover\(/g) ?? []).length, 5, 'five calls for nine boxes: the machine, the sleepers\' loop, the rails, the generator, the cabinets\' loop');
  // boxes of one material and one height range one mesh each: the bogies, the stacks, their bands, the timbers, a pair's cabinets, their caps
  assert.equal((b.match(/\bM\(/g) ?? []).length, 6, 'six merged pieces in the strip');
});

test('Station: the cars 11 tall; a body walking or jumping at a car from its platform stays on the platform (b1105qh)', () => {
  // (user 2026-12-05: "Raise the height of the train a bit so the player won't try to jump onto them." and, at x -58.6 z -28.9 with
  //  the feet at 0, "Unit falls below platform around the train.": a car's side stood 1 short of its platform's face, and a body put
  //  out of the car fell into that gap, below the platform's height)
  const b = bodyOf('buildStationArena');
  assert.match(b, /const CAR_H = 11, cars = \[\];/); assert.match(b, /addBlockingBox\(\{ x: cx, y: CAR_H \/ 2, z: beltZ, sx: 35, sy: CAR_H, sz: 5 \* TS, material: bodyMat \}\)/);
  assert.match(b, /roof\.position\.set\(cx, CAR_H \+ 0\.35, beltZ\);/); assert.match(b, /edges\.position\.set\(cx, CAR_H \+ 0\.74, beltZ\);/); assert.match(b, /maxY: CAR_H \+ 0\.8,/);
  const G = C.GROUND_BASE_Y;
  const walkAt = (x, side, jump) => {
    const m = createMatchState({ mapKey: 'station', mode: '1v1', p1UnitKey: 'unit1', p2UnitKey: 'unit1', startTime: 1000 });
    const f = m.fighters.p1; f.hp = 1e9; m.fighters.p2.hp = 1e9; m.fighters.p2.pos.x = -side * 120; m.fighters.p2.pos.z = -side * 120;
    f.pos.x = x; f.pos.z = side * 32; f.pos.y = G + 4; f.grounded = true; f.airborne = false; f.floorY = G + 4; let now = 2000, low = 99;
    for (let i = 0; i < 240; i += 1) { tickMatch(m, { p1: { ...emptyInput(), moveZ: -side, jump: jump && i % 40 === 5 }, p2: emptyInput() }, now, C.TICK_DT); now += C.TICK_RATE_MS; low = Math.min(low, f.pos.y - G); }
    return { z: f.pos.z, feet: f.pos.y - G, low };
  };
  for (const [x, side] of [[-58.6, -1], [-70, -1], [25, -1], [100, -1], [-100, 1], [-25, 1], [60, 1]]) for (const jump of [false, true]) {
    const r = walkAt(x, side, jump);
    assert.ok(r.low >= 3.99 && Math.abs(r.feet - 4) < 1e-6 && Math.abs(side * r.z - (27.25 + C.FIGHTER_RADIUS)) < 1e-6 && side * r.z >= 27.5, `${jump ? 'jumping' : 'walking'} at the car by x ${x}: z ${r.z.toFixed(2)}, the feet ${r.feet.toFixed(2)}, never below ${r.low.toFixed(2)}`);
  }
});

test('Station: the plain panels show pictures, the south side\'s facing the tracks; each picture let go with its material (b1105qh)', () => {
  // (user 2026-12-05, of a departure board and a vending machine: "Give the plain canvas on these kinds of kiosks or smth some texture.")
  const b = bodyOf('buildStationArena');
  assert.ok(!/\b(boardScreen|vendingFront|billboard)\b/.test(b), 'no plain glowing panel left');
  assert.match(b, /const map = new THREE\.CanvasTexture\(c\); map\.colorSpace = THREE\.SRGBColorSpace;\n    return new THREE\.MeshBasicMaterial\(\{ map, color: tint \}\);/);
  for (const [name, w, h] of [['departures', 1024, 608], ['boothWindow', 1024, 232], ['adCoast', 1024, 372], ['adNight', 1024, 372], ['vendingWindow', 448, 384]]) assert.match(b, new RegExp(`const ${name} = picture\\(${w}, ${h}, `), name);
  assert.match(b, /const boothSign = sign\(1024, 90, 'TICKETS'\), kioskSign = sign\(512, 90, 'INFORMATION', true\);/);
  for (const [mat, geo] of [['departures', '22, 13, 0\\.15'], ['boothWindow', '22, 5, 0\\.25'], ['boothSign', '16, 1\\.4, 0\\.4'], ['kioskSign', '8, 1\\.4, 0\\.25'], ['vendingWindow', '7, 6, 0\\.12']]) assert.match(b, new RegExp(`new THREE\\.BoxGeometry\\(${geo}\\), ${mat}\\)`), mat);
  assert.match(b, /new THREE\.BoxGeometry\(22, 8, 0\.12\), dz < 0 \? adCoast : adNight\)/);
  for (const [what, d] of [['glass', '9\\.15'], ['sign', '9\\.2'], ['sign', '5\\.15'], ['panel', '1\\.56']]) assert.match(b, new RegExp(`${what}\\.position\\.set\\(cx, [^;]*, cz - Math\\.sign\\(cz\\) \\* ${d}\\);`), `${what} toward the tracks`);
  assert.equal((b.match(/picMeshes\.push\(/g) ?? []).length, 7, 'every picture\'s mesh listed (the kiosks\' counter windows since b1105ql; the floor marks of b1105qm let their picture go by their own material)');
  assert.match(b, /for \(const m of picMeshes\) m\.material\.addEventListener\('dispose', \(\) => m\.material\.map\?\.dispose\(\)\);/);
  // the timetable within the part of the screen above the platform's floor: the screen from 1.3 to 14.3, the floor at 4
  const rows = 5, y0 = 172, step = 62, half = 21; assert.ok((y0 + (rows - 1) * step + half) / 608 < (14.3 - 4) / 13, 'the last row above the floor');
});

test('Streets: the bridge\'s four hoardings green highway signs, each its own picture, let go with its material (b1105qh)', () => {
  // (user 2026-12-05, of the hoarding at x -16.2, z -40..-28: "change the content of these in Streets to some green highway road signs then.")
  const b = bodyOf('buildStreetsArena');
  assert.ok(!/\bpanelTones\b/.test(b), 'the blank print tones gone');
  assert.match(b, /const roadSign = \(route, exit, places, turn\) => \{/); assert.match(b, /g\.fillStyle = '#0d6a3b'/, 'the green field');
  assert.match(b, /const map = new THREE\.CanvasTexture\(c\); map\.colorSpace = THREE\.SRGBColorSpace;\n    return new THREE\.MeshStandardMaterial\(\{ map, roughness: 0\.55 \}\);/, 'lit as the street is; its picture its own, so the style leaves it');
  const signs = JSON.parse(b.match(/const ROAD_SIGNS = (\[[\s\S]*?\]\]);/)[1].replace(/'/g, '"'));
  assert.equal(signs.length, 4, 'four signs, one a hoarding'); for (const [route, , places, turn] of signs) assert.ok(/^\d+$/.test(route) && places.length === 2 && Math.abs(turn) <= 90);
  assert.match(b, /new THREE\.PlaneGeometry\(z1 - z0 - 0\.8, 6\.4\), roadSign\(\.\.\.ROAD_SIGNS\[panelIdx % 4\]\)\);\n      face\.material\.addEventListener\('dispose', \(\) => face\.material\.map\?\.dispose\(\)\);/);
});

test('Station: the ticket booths 19 tall, their counter windows higher; the info kiosks 15 tall, each with a counter window (b1105ql)', () => {
  // (user 2026-12-05: "make the ticket booth and info deck in Station taller. They're too short to the unit."; of the samples: "the counter
  //  windows for the ticket booth should be placed higher.", "add a counter window at info desks.", then "Both 甲. But remove the Open
  //  text in info desk counter window.")
  const b = bodyOf('buildStationArena');
  // a booth: 19 tall, 15 over the platform's floor (4); its roof and sign up with it; its window's foot 4.5 over the floor (4 + 7 - 2.5)
  assert.match(b, /addBlockingBox\(\{ x: cx, y: 9\.5, z: cz, sx: 28, sy: 19, sz: 18, material: booth \}\)/);
  assert.match(b, /roof\.position\.set\(cx, 19\.4, cz\);/); assert.match(b, /sign\.position\.set\(cx, 17, cz - Math\.sign\(cz\) \* 9\.2\);/);
  assert.match(b, /glass\.position\.set\(cx, PLATFORM_Y \+ 7, cz - Math\.sign\(cz\) \* 9\.15\);/);
  assert.match(b, /minX: cx - 14, maxX: cx \+ 14, minY: 0, maxY: 19\.8,/, 'the booth fades whole');
  // a kiosk: 15 tall, 11 over the floor; a counter window 8 x 4 toward the tracks, its foot as high as the booth's (4 + 6.5 - 2), the
  // sign over it (13.0 to 14.4, the window's top 12.5, the kiosk's 15)
  assert.match(b, /addBlockingBox\(\{ x: cx, y: 7\.5, z: cz, sx: 12, sy: 15, sz: 10, material: kiosk \}\)/);
  assert.match(b, /sign\.position\.set\(cx, 13\.7, cz - Math\.sign\(cz\) \* 5\.15\);/);
  assert.match(b, /const win = new THREE\.Mesh\(new THREE\.BoxGeometry\(8, 4, 0\.2\), kioskWindow\);\n    win\.position\.set\(cx, PLATFORM_Y \+ 6\.5, cz - Math\.sign\(cz\) \* 5\.12\);\n    scene\.add\(win\); arenaDecor\.push\(win\); picMeshes\.push\(win\);/);
  assert.match(b, /fadeCoverGroup\(\[body, sign, win\], \{\n      minX: cx - 6, maxX: cx \+ 6, minY: 0, maxY: 15,/, 'the kiosk fades whole, its window with it');
  assert.ok(4 + 6.5 - 2 === 4 + 7 - 2.5 && 4 + 6.5 + 2 < 13.7 - 0.7 && 13.7 + 0.7 < 15, 'the windows\' feet level, the sign over the window, under the top');
  const a = b.indexOf('const kioskWindow = picture(512, 256, (g, w, h) => {'); assert.ok(a > 0); const kw = b.slice(a, b.indexOf('\n  });', a));
  assert.ok(!/fillText|OPEN|ENQUIRIES/.test(kw), 'the kiosk\'s window bare: no OPEN, and ENQUIRIES taken off in b1105qm (user 2026-12-05: "remove the "enquries" text on info desk counter windows.")');
  // the shared sim: the four booths' boxes 19 tall, the eight kiosks' 15, as many boxes as before
  const obs = getArenaObstacles('station'); assert.equal(obs.length, 95, 'as many boxes as before');
  const one = (x0, x1, z0, z1) => { const f = obs.filter((o) => o.minX === x0 && o.maxX === x1 && o.minZ === z0 && o.maxZ === z1); assert.equal(f.length, 1); return f[0]; };
  for (const [x0, x1] of [[-79, -51], [51, 79]]) for (const [z0, z1] of [[-147.5, -129.5], [129.5, 147.5]]) { const o = one(x0, x1, z0, z1); assert.ok(o.minY === 0 && o.maxY === 19, 'a booth 19 tall'); }
  for (const x of [-105, -35, 35, 105]) for (const [z0, z1] of [[-51.5, -41.5], [41.5, 51.5]]) { const o = one(x - 6, x + 6, z0, z1); assert.ok(o.minY === 0 && o.maxY === 15, 'a kiosk 15 tall'); }
  // a body walking, and one jumping, at a booth and at a kiosk from the platform stays on the platform, stopped at its face
  const G = C.GROUND_BASE_Y;
  const walkAt = (x, z, dir, jump) => {
    const m = createMatchState({ mapKey: 'station', mode: '1v1', p1UnitKey: 'unit1', p2UnitKey: 'unit1', startTime: 1000 });
    const f = m.fighters.p1; f.hp = 1e9; m.fighters.p2.hp = 1e9; m.fighters.p2.pos.x = -x; m.fighters.p2.pos.z = -dir * 100;
    f.pos.x = x; f.pos.z = z; f.pos.y = G + 4; f.grounded = true; f.airborne = false; f.floorY = G + 4; let now = 2000, high = -99;
    for (let i = 0; i < 240; i += 1) { tickMatch(m, { p1: { ...emptyInput(), moveZ: dir, jump: jump && i % 40 === 5 }, p2: emptyInput() }, now, C.TICK_DT); now += C.TICK_RATE_MS; high = Math.max(high, f.pos.y - G); }
    return { z: f.pos.z, feet: f.pos.y - G, high };
  };
  for (const [x, z, dir, face] of [[-70, -122, -1, -129.5], [70, 122, 1, 129.5], [-35, -36, -1, -41.5], [105, 36, 1, 41.5]]) for (const jump of [false, true]) {
    const r = walkAt(x, z, dir, jump);
    assert.ok(Math.abs(r.feet - 4) < 1e-6 && Math.abs(r.z - (face - dir * C.FIGHTER_RADIUS)) < 1e-6 && r.high < 4 + 6, `${jump ? 'jumping' : 'walking'} at x ${x}: z ${r.z.toFixed(2)}, the feet ${r.feet.toFixed(2)}, at the highest ${r.high.toFixed(2)}`);
  }
});

test('Station: the ballast heaps between the tracks gone, a keep-clear box painted on the floor where each lay (b1105qm)', () => {
  // (user 2026-12-05, at x 115.6 z 4.8, the feet at 0: "what is this thing at this position? … Looks gross. Replace it with some industrial
  //  style marks on the floor"; "PT and 1.0.3 (online and offline)"; of the other heap, at x 20: "Change the other one as well")
  const b = bodyOf('buildStationArena');
  assert.ok(!/gravelMat|SphereGeometry\(r, 18, 10/.test(b), 'the heaps and their gravel gone');
  const a = b.indexOf("const c = document.createElement('canvas'); c.width = 1024; c.height = 716;"); assert.ok(a > 0, 'drawn once, 10 by 7 at 102.4 a unit');
  const k = b.slice(a, b.indexOf('\n    }\n', a));
  assert.match(k, /g\.fillText\('KEEP CLEAR', W \/ 2, TY \+ 4\);/); assert.match(k, /g\.clip\('evenodd'\);   \/\/ the border/);
  assert.ok(!/Math\.random/.test(k), 'worn the same each time');
  assert.match(k, /const paint = new THREE\.MeshStandardMaterial\(\{ map, transparent: true, depthWrite: false, roughness: 0\.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 \}\);\n      paint\.addEventListener\('dispose', \(\) => map\.dispose\(\)\);/, 'lit as the floor is, laid on it; the picture let go with its material');
  assert.match(k, /for \(const \[x, z\] of \[\[20, 7\], \[115, 5\]\]\) \{\n        const marks = new THREE\.Mesh\(new THREE\.PlaneGeometry\(10, 7\), paint\);\n        marks\.rotation\.x = -Math\.PI \/ 2; marks\.position\.set\(x, 0\.03, z\);\n        scene\.add\(marks\); arenaDecor\.push\(marks\);\n      \}/, 'flat on the floor where each heap lay, both wearing the one picture, let go with the arena');
  // decor, as the heaps were: nothing of the shared sim's collision stands or lies there, so a body walks across them at the floor
  for (const [x, z] of [[20, 7], [115, 5]]) {
    for (const o of getArenaObstacles('station')) assert.ok(o.maxX <= x - 5 || o.minX >= x + 5 || o.maxZ <= z - 3.5 || o.minZ >= z + 3.5, `a box over the marks at x ${x}: ${JSON.stringify(o)}`);
    for (const f of getArenaSurfaces('station')) assert.ok(f.maxX <= x - 5 || f.minX >= x + 5 || f.maxZ <= z - 3.5 || f.minZ >= z + 3.5 || (f.maxTop ?? f.top ?? 0) <= 0.05, `a floor over the marks at x ${x}: ${JSON.stringify(f)}`);
  }
});
