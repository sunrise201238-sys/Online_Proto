// EVERY CONCEPT MAP IN TOWN'S MANNER, AND THE SHOOTING RANGE REBUILT (b1105pz; user 2026-12-04: "Apply the visual texturing to all other
// concept maps. PT and 1.0.3 (online and offline). Including shooting range (an offline only map); you have more freedom than visuals in
// map shooting range, let's see how you can revamp this one."). The page's code read as text — every built map's builder hands its
// meshes to the module and names its materials' kinds, and asks the loading screen for exactly the tiles those kinds wear; the module's
// rules for what nobody named and for floors of their own tile, run on three.js's meshes; and the range's module, run on fakes of the
// page's helpers: what the range is used for kept where it was, the place around it decor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as THREE from 'three';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT)).toString('utf8');
const fresh = (tag) => import(new URL(`client/src/townstyle.js?${tag}`, ROOT).href);
const fakeLoader = () => { const reqs = []; return { reqs, load: (url, done, fail) => { reqs.push({ url, done, fail }); }, base: 'tiles/' }; };
const main = read('client/src/main.js');

// each built map's key and its builder, as the arena's dispatch names them
const BUILDERS = Object.fromEntries([...main.matchAll(/mapKey === '(\w+)'\) (build\w+Arena)\(\);/g)].map((m) => [m[1], m[2]]));
const bodyOf = (fn) => { const a = main.indexOf(`function ${fn}() {\n`); return main.slice(a, main.indexOf('\n}\n', a)); };
const MAP_TILES = Object.fromEntries([...main.match(/const MAP_TILES = \{\n([\s\S]*?)\n\};/)[1].matchAll(/^  (\w+): (\[[^\]]*\]),?$/gm)].map((m) => [m[1], JSON.parse(m[2].replace(/'/g, '"'))]));
const kindsIn = (text) => [...text.matchAll(/\[(\w+(?:\[\d\])?), '([\w:.]+)'\]/g)].map((m) => [m[1], m[2]]);

test('the tiles served: one file for each tile the module knows, the four new ones byte for byte Camp\'s model\'s drawings', async () => {
  const { TS_TILES } = await fresh('files');
  const files = readdirSync(new URL('client/public/maps/tiles/', ROOT)).sort();
  assert.deepEqual(files, Object.keys(TS_TILES).map((k) => k + '.jpg').sort(), 'a file for every tile, no tile without its file');
  const NEW = { 'canvas.jpg': [14433, '926367d4d36b9884d93c599c515148dceebf4c7e9d491f77c6f203b51419e9b3'], 'sand.jpg': [19061, '4b1f4383b8c43ae2e670d987ff378477cbcd895b6af5c4d6582ba805911116b1'],
    'grass.jpg': [45836, 'c777d9c2edf3f9ecb541ec23b4b67bd252404a9b3603a3df02454c8a76ad601a'], 'earth.jpg': [61045, 'ef53b431535e7df8ccf00838f12ab03dd0fec7a2c86c521e0b4a0bd824e39b42'] };
  for (const [f, [n, sha]] of Object.entries(NEW)) { const b = readFileSync(new URL('client/public/maps/tiles/' + f, ROOT)); assert.equal(b.length, n, f); assert.equal(createHash('sha256').update(b).digest('hex'), sha, f); }
  let total = 0; for (const f of files) total += readFileSync(new URL('client/public/maps/tiles/' + f, ROOT)).length;
  assert.equal(total, 249024, 'the ten tiles, 249 KB; a map fetches its own few');
});

test('every built map: its builder hands over every mesh it adds, its kinds wear exactly the tiles the loading screen fetches for it', async () => {
  const { TS_TILES } = await fresh('maps');
  assert.deepEqual(Object.keys(BUILDERS).sort(), ['airport', 'arena1', 'arena2', 'factory', 'factory2', 'flashpoint', 'lobby', 'range', 'square', 'station']);
  assert.deepEqual(Object.keys(MAP_TILES).sort(), Object.keys(BUILDERS).sort(), 'every built map has its tiles, and only they');
  const rangeKinds = kindsIn(read('client/src/range_look.js').match(/return \{\n\s*kinds: \[([\s\S]*?)\]\n\s*\};/)[1]);
  for (const [key, fn] of Object.entries(BUILDERS)) {
    const b = bodyOf(fn);
    const from = b.indexOf('const decorFrom = arenaDecor.length;'), call = b.lastIndexOf('drawArenaInTownsManner(decorFrom, ');
    assert.ok(from > 0 && call > from, `${key}: where its meshes begin, and the style after them`);
    assert.ok(b.lastIndexOf('arenaDecor.push(') < call && b.lastIndexOf('addBlockingBox(') < call && b.lastIndexOf('addPlatform(') < call, `${key}: the style after every mesh it adds`);
    const kinds = key === 'range' ? rangeKinds : kindsIn(b.slice(call));
    assert.ok(kinds.length >= 1, `${key}: kinds named`);
    const floorTile = (b.slice(call).match(/floorTile: '(\w+)'/) ?? [])[1];
    const worn = new Set();
    for (const [name, kind] of kinds) {
      if (kind === 'skip' || kind === 'plain') continue;
      const tile = kind === 'terrain' ? floorTile : kind.startsWith('terrain:') ? kind.split(':')[1] : kind;
      assert.ok(TS_TILES[tile], `${key}: ${name} wears ${tile}, a tile the module knows`); worn.add(tile);
      if (key !== 'range') assert.match(b, new RegExp(`const ${name.replace(/\[\d\]$/, '')} = (new THREE\\.MeshStandardMaterial\\(|\\[)`), `${key}: ${name} is the builder's own`);
    }
    assert.deepEqual([...worn].sort(), [...MAP_TILES[key]].sort(), `${key}: the tiles its kinds wear are the tiles it fetches`);
  }
});

test('Plain Field\'s field: a floor of decor over the shared ground, its size, in cast slabs', () => {
  const b = bodyOf('buildPlainFieldArena');
  assert.match(b, /const field = new THREE\.Mesh\(new THREE\.PlaneGeometry\(280, 280\), fieldMat\);\n  field\.rotation\.x = -Math\.PI \/ 2; field\.position\.y = 0\.005;/);
  assert.ok(!/addBlockingBox|addPlatform|arenaObstacles|arenaSurfaces/.test(b), 'nothing of the collision: the boundary alone, as before');
  assert.match(b, /\[fieldMat, 'terrain:concrete:6'\]/);
});

test('what nobody named: the gradient alone, unless it glows, is seen through or wears its own picture; a fading piece asked by its own word', async () => {
  const { townStyle } = await fresh('unnamed');
  const L = fakeLoader();
  const mk = (mat) => new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4), mat);
  const plain = mk(new THREE.MeshStandardMaterial({ color: 0x777777, metalness: 0.5 }));
  const glow = mk(new THREE.MeshStandardMaterial({ color: 0xffeeaa, emissive: 0xffeeaa, emissiveIntensity: 1 }));
  const glass = mk(new THREE.MeshStandardMaterial({ color: 0x88aacc, transparent: true, opacity: 0.4 }));
  const sign = mk(new THREE.MeshStandardMaterial({ color: 0xffffff, map: new THREE.Texture() }));
  const basic = mk(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const fadingWall = mk(new THREE.MeshStandardMaterial({ color: 0x9aa3b0 })); fadingWall.material.transparent = true; fadingWall.userData.fadeBox = { ownTransparent: false };
  const fadingGlass = mk(new THREE.MeshStandardMaterial({ color: 0x88aacc })); fadingGlass.material.transparent = true; fadingGlass.userData.fadeBox = { ownTransparent: true };
  const c = townStyle([plain, glow, glass, sign, basic, fadingWall, fadingGlass], { ...L, kinds: [] });
  assert.equal(c.materials, 2, 'the plain one and the fading wall');
  for (const m of [plain, fadingWall]) { assert.ok(m.geometry.attributes.color, 'its corners coloured'); assert.equal(m.material.vertexColors, true); assert.equal(m.material.metalness, 0); }
  for (const m of [glow, glass, sign, basic, fadingGlass]) { assert.equal(m.geometry.attributes.color, undefined, 'left as it is'); assert.equal(m.material.vertexColors, false); }
  assert.equal(glass.material.opacity, 0.4); assert.equal(L.reqs.length, 0, 'no picture asked for: the gradient alone');
});

test('a floor of its own tile: "terrain:<tile>:<metres>" lays that tile at that size, a box\'s top by the map\'s x and z and its sides by their planes', async () => {
  const { townStyle, TS_TILES, tsRetone } = await fresh('terrain');
  const L = fakeLoader();
  const earthMat = new THREE.MeshStandardMaterial({ color: 0x6b5844, roughness: 1 }), sandMat = new THREE.MeshStandardMaterial({ color: 0x8a7452, roughness: 1 });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), earthMat); plane.rotation.x = -Math.PI / 2; plane.position.set(10, 0.005, -20);
  const block = new THREE.Mesh(new THREE.BoxGeometry(8, 4, 6), sandMat); block.position.set(2, 2, 3);
  townStyle([plane, block], { ...L, kinds: [[earthMat, 'terrain:earth'], [sandMat, 'terrain:sand:3']] });
  const u = plane.geometry.attributes.uv, p = new THREE.Vector3();
  for (let i = 0; i < 4; i += 1) { p.fromBufferAttribute(plane.geometry.attributes.position, i).applyMatrix4(plane.matrixWorld); assert.ok(Math.abs(u.getX(i) - p.x / 48) < 1e-6 && Math.abs(u.getY(i) - p.z / 48) < 1e-6, 'earth at its own 12 m: 48 units'); }
  const bu = block.geometry.attributes.uv, bp = block.geometry.attributes.position;
  for (const i of [8, 9, 10, 11]) assert.ok(Math.abs(bu.getX(i) - (bp.getX(i) + 2) / 12) < 1e-6 && Math.abs(bu.getY(i) - (bp.getZ(i) + 3) / 12) < 1e-6, 'its top: x and z, 3 m (12 units) a tile');
  for (const i of [16, 17, 18, 19]) assert.ok(Math.abs(bu.getX(i) - (bp.getX(i) + 2) / 12) < 1e-6 && Math.abs(bu.getY(i) - -(bp.getY(i) + 2) / 12) < 1e-6, 'its +z side: across and plumb down');
  assert.equal(block.geometry.attributes.color, undefined, 'a floor has no gradient');
  assert.deepEqual(L.reqs.map((r) => r.url).sort(), ['tiles/earth.jpg', 'tiles/sand.jpg']);
  const tex = new THREE.Texture(); L.reqs.find((r) => r.url === 'tiles/earth.jpg').done(tex);
  assert.equal(earthMat.map, tex); assert.equal(sandMat.map, null, 'each its own picture');
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), want = tsRetone([0x6b / 255, 0x58 / 255, 0x44 / 255]).map(lin);
  for (const [k, i] of [['r', 0], ['g', 1], ['b', 2]]) assert.ok(Math.abs(earthMat.color[k] - want[i] / TS_TILES.earth.mean) < 1e-9, `its toned tint over the earth's own mean (${k})`);
});

test('the range rebuilt: what it is used for kept where it was, the place around it decor, its walls fading, its props low and at the back', async () => {
  const { buildRangeLook, RANGE_LANES } = await import(new URL('client/src/range_look.js', ROOT).href);
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ fillText() {}, set fillStyle(v) {}, set font(v) {}, set textAlign(v) {}, set textBaseline(v) {} }) }) };
  const scene = { added: [], add(m) { this.added.push(m); } }, arenaDecor = [], blocks = [], fades = [], edges = [];
  const addBlockingBox = (o) => { blocks.push(o); const m = new THREE.Mesh(new THREE.BoxGeometry(o.sx, o.sy, o.sz), o.material); m.position.set(o.x, o.y, o.z); scene.add(m); arenaDecor.push(m); return m; };
  const look = buildRangeLook({ THREE, scene, arenaDecor, addBlockingBox, addBoundaryIndicator: (...a) => edges.push(a), registerWallFade: (m, box) => fades.push([m, box]), targetZ: -70 });
  delete globalThis.document;
  assert.deepEqual(edges, [[130, 85, 14]], 'the play area and its edge as before');
  // the lanes: the very ones setupRangeTargets puts its dummies in
  const defs = [...main.slice(main.indexOf('function setupRangeTargets() {')).match(/const defs = \[([\s\S]*?)\];/)[1].matchAll(/\{ x: (-?\d+), (?!z:)/g)].map((m) => Number(m[1]));
  assert.deepEqual(RANGE_LANES.map((l) => l.x), defs); assert.deepEqual(RANGE_LANES.map((l) => l.name), ['STATIC', 'WALK', 'SPRINT']);
  // the two tall dividers: the same boxes as before
  const dividers = blocks.filter((o) => o.sy === 30);
  assert.deepEqual(dividers.map((o) => [o.x, o.y, o.z, o.sx, o.sy, o.sz]), [[-80, 15, -55, 0.6, 30, 40], [0, 15, -55, 0.6, 30, 40]]);
  // the props: low enough to see and shoot over, and at the back, behind the 140 line
  for (const o of blocks.filter((b) => b.sy !== 30)) { assert.ok(o.y + o.sy / 2 <= 2.5, `a prop's top ${o.y + o.sy / 2}`); assert.ok(o.z >= 74 && o.z <= 85, `at the back: z ${o.z}`); }
  // the lines every 10 from the target line to z 80, the 50 and the 100 red and wide; each line's number before every lane
  const lines = scene.added.filter((m) => m.geometry.type === 'PlaneGeometry' && m.geometry.parameters.width === 256);
  assert.deepEqual(lines.map((m) => m.position.z), [-60, -50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50, 60, 70, 80]);
  for (const m of lines) {
    const d = m.position.z + 70, red = d === 50 || d === 100;
    assert.equal(m.material.color.getHex(), red ? 0xd43c30 : 0x6b7686, `the ${d} line`); assert.equal(m.geometry.parameters.height, red ? 0.9 : 0.5);
  }
  const numbers = scene.added.filter((m) => m.material.isMeshBasicMaterial && m.geometry.parameters.width === 18);
  assert.equal(numbers.length, 15 * 3, 'a number on every line before every lane'); assert.ok(numbers.every((m) => RANGE_LANES.some((l) => l.x === m.position.x)));
  // the walls: each fades between the camera and the unit, each with its own material
  assert.ok(fades.length >= 6, `${fades.length} fading pieces`);
  for (const [m, box] of fades) { assert.equal(box.occlude, true); assert.ok(Math.abs(m.position.x) > 130 || Math.abs(m.position.z) > 85, 'beyond the play area\'s edge'); }
  assert.equal(new Set(fades.map(([m]) => m.material)).size, fades.length, 'a material each');
  // nothing tall inside the play area but the dividers: the rest of the place stands beyond the edge
  for (const m of scene.added) {
    if (m.geometry.type !== 'BoxGeometry' || dividers.some((o) => o.x === m.position.x && o.sy === 30 && m.geometry.parameters.height === 30)) continue;
    const top = m.position.y + m.geometry.parameters.height / 2;
    if (top > 2.6) assert.ok(Math.abs(m.position.x) > 130 || m.position.z < -85 || m.position.z > 85, `a tall piece inside the play area at ${m.position.x}, ${m.position.z}`);
  }
  // the red lines stay red: the style leaves them as they are
  const kinds = Object.fromEntries(look.kinds.map(([mt, k]) => [mt.color.getHexString(), k]));
  assert.equal(kinds.d43c30, 'skip'); assert.equal(kinds['6b7686'], 'skip');
  assert.ok(arenaDecor.length === scene.added.length, 'every piece in the arena\'s list: it goes with the arena');
});

test('the shared ground hidden under a floor of the map\'s own that covers it whole: each such map\'s floor is that big, at the ground\'s middle', () => {
  const own = JSON.parse(main.match(/const MAP_OWN_FLOOR = new Set\((\[[^\]]*\])\);/)[1].replace(/'/g, '"'));
  assert.deepEqual(own.sort(), ['arena1', 'arena2', 'factory', 'factory2', 'lobby', 'range', 'square']);
  for (const key of own) {
    const text = key === 'range' ? read('client/src/range_look.js') : bodyOf(BUILDERS[key]);
    const m = key === 'range' ? text.match(/flat\((\d+), (\d+), floorMat, 0, 0\.005, 0\);/) : text.match(/const (\w+) = new THREE\.Mesh\(new THREE\.PlaneGeometry\((\d+), (\d+)\), \w+\);\n  \1\.rotation\.x = -Math\.PI \/ 2;( \1\.position\.y = 0\.005;|\s*\1\.position\.y = 0\.005;)/);
    assert.ok(m, `${key}: a floor plane at the middle, 5 mm over the ground`);
    const [w, d] = key === 'range' ? [Number(m[1]), Number(m[2])] : [Number(m[2]), Number(m[3])];
    assert.ok(w >= 280 && d >= 280, `${key}: ${w} × ${d} covers the 280 × 280 ground`);
  }
  assert.match(main, /const sharedGroundShown = \(mapKey\) => !GLB_MAPS\[mapKey\] && !MAP_OWN_FLOOR\.has\(mapKey\);/);
  assert.equal((main.match(/ground\.visible = gridHelper\.visible = sharedGroundShown\(/g) ?? []).length, 2, 'at the build and leaving the command view');
  assert.match(main, /for \(const o of \[ground, gridHelper\]\) vis\(o, sharedGroundShown\(state\.mapKey\)\);/, 'and in the round map\'s picture');
  assert.ok(!/ground\.visible = gridHelper\.visible = !GLB_MAPS/.test(main), 'no place left that shows it by the old rule');
});
