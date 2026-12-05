// EVERY CONCEPT MAP IN TOWN'S MANNER, AND THE SHOOTING RANGE REBUILT (b1105pz; user 2026-12-04: "Apply the visual texturing to all other
// concept maps. PT and 1.0.3 (online and offline). Including shooting range (an offline only map); you have more freedom than visuals in
// map shooting range, let's see how you can revamp this one."). The page's code read as text — every built map's builder hands its
// meshes to the module and names its materials' kinds, and asks the loading screen for exactly the tiles those kinds wear; the module's
// rules for what nobody named and for floors of their own tile, run on three.js's meshes; and the range's module, run on fakes of the
// page's helpers: what the range is used for kept where it was, the place around it decor.
// (b1105qa; user 2026-12-05: "1. i want you to make new textures and use them according to what they suit in concept maps instead of
// looping the existing ones unconditionally. current issue is that sometimes the texture is so mild i can't even notice. ... 3. make the
// big damage screens in shooting range screens like.": 24 tiles drawn for it, each surface the one that suits it; a crate's picture
// fitted to each face, a drum's side wrapped round it; the range's score boards displays.)
// (b1105qe; user 2026-12-05: "some objects are not fully textured yet. workbench in Factory/Scrapyard, some stuffs in Station etc.":
// every face of 0.2 m² and up wears its tile, a crate's and the hazard stripes' of 0.05 m² and up; a ball and a cone wrapped by their
// own u and v; a fading piece's parts that share its material asked by its word; the parts no kind named given the tile that suits
// them. And "rework the visual of the tree leaves in Square and plant leaves in Lobby. Use the tree in Town as reference." with "Note
// that there are mild circle patterns on the Town's tree leaves. I want that too.": Town's crowns, with their octagons, foliage.js.)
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
// a JPEG's size in pixels, off its frame header
function jpegSize(b) {
  for (let i = 2; i < b.length;) { const m = b[i + 1]; if (m === 0xc0 || m === 0xc1 || m === 0xc2) return [(b[i + 7] << 8) | b[i + 8], (b[i + 5] << 8) | b[i + 6]]; i += 2 + ((b[i + 2] << 8) | b[i + 3]); }
  return null;
}

test('the tiles served: one file for each tile the module knows, each a 512 px picture, byte for byte the drawings of the project\'s own maker', async () => {
  const { TS_TILES } = await fresh('files');
  const files = readdirSync(new URL('client/public/maps/tiles/', ROOT)).sort();
  assert.deepEqual(files, Object.keys(TS_TILES).map((k) => k + '.jpg').sort(), 'a file for every tile, no tile without its file');
  const TILES = {   // (b1105qa's drawings: shared/tools/maps/tiles/make_concept_tiles.py, none of them the bought scene's)
    'asphalt.jpg': [63133, 'a840abaccfe08651737a2002fb6d8607acbf5b75a5ded4d35d3e2fbd2a675a81'], 'blocks.jpg': [44162, 'c4b0460d82939d0132328e47f7dbf239750bdec039cde1a5c86dd7baf5272d3b'],
    'bricks.jpg': [56184, 'bfce8d9502f85a7e935f9004c353311f57489f18d47d19cc3016ae8d99d0494c'], 'container.jpg': [18361, '1485f1b2669727f6d4f24931032df62e5d156ae21842c43eac08ea15af9d7e5d'],
    'corrugated.jpg': [20339, '79d636ccfe9b13e646566e1ee1741817b7972e5a89b4c071337e217586d59c68'], 'crate.jpg': [70555, '46257a561d9902de422ac25c6333fff6825c190680caeb8c31722e46dfa2cfb2'],
    'diamond.jpg': [56236, '36c2b6a6522b2d87847ab1619f9277a3fff42d868339bc52ca205ced576556d3'], 'dirt.jpg': [50211, 'd5b868b829dbe799ef717c14c0c8e3987af24b88dc7546ef4c4355162c345c79'],
    'fabric.jpg': [38694, 'bf9db037183eaaf7c05a482fa2caa499812c28231b208ef0056fc9f55f570a00'], 'factory_floor.jpg': [27512, '9b24d1cf052be5ed28b691796532c9eaf9dafeae339d4bc20b3b9a007f1d66ff'],
    'flagstone.jpg': [30972, 'c1d365a31bbef26f3b6c1eed1122fac540ff6cf9b82fabd945ad8bb48ae8b019'], 'floor_tiles.jpg': [14830, 'c98096df62f34c8aea9ceb5c1d2d66f7f08e01c57252778386263e37f78f2eb9'],
    'grass.jpg': [82336, 'f674a929ba3a6567ac5a2458d669eb568334f70dbfeca4445fc59179b959216e'], 'gravel.jpg': [69870, '1aa12a2d2ac1b03cc3f31eeec51ea892f31c21cca58a3a9844aa4c2d4ed9e9ef'],
    'hazard.jpg': [23238, '289c1f940b1c1bbcb53674cf0b05f4a737bfa34410eba5685ce1e059f3764d66'], 'marble.jpg': [20459, '93ac1bd7e41dab0746fddc087d69eb9e70bb41ef01d7f573b8ce43baed955fcf'],
    'painted.jpg': [12591, '1bf54013235a1ded8c96093972c4991365bf90c8533176825a23c9e369fe06f2'], 'pavers.jpg': [26390, '1c9c790765a03197a00d016f397566a718bfc0bf64531cd7fdcd4a10a6e7738e'],
    'planks.jpg': [75098, 'efe210606921af292c9add48b91e5fe79df602c3cce72d873cbd94ea8174b33a'], 'plates.jpg': [23598, 'dc5f9a1d36ce41789361c4cbaf000dc6bf14300a9fae9379fe45635115bf38c0'],
    'roof_tiles.jpg': [31286, 'e44ae230a4169d66be63eaf2933ac32684e637b572841b285da5ec207df4ea4c'], 'sand.jpg': [50198, '96d1e56b9a912e639b654401a582efc5a1b4d48221077dacb88986c00d48a396'],
    'setts.jpg': [38832, '45ad75c45ccf2359cb7ad8c4e592978560781d2db9cf3597df759b8beec92c9b'], 'stone.jpg': [40049, '1d8d2395d856bfa63ed703571a1ad5308ddf73602d86fa8577aed1fa0a4621c8']
  };
  assert.deepEqual(Object.keys(TILES).sort(), files);
  let total = 0;
  for (const [f, [n, sha]] of Object.entries(TILES)) {
    const b = readFileSync(new URL('client/public/maps/tiles/' + f, ROOT)); total += b.length;
    assert.equal(b.length, n, f); assert.equal(createHash('sha256').update(b).digest('hex'), sha, f); assert.deepEqual(jpegSize(b), [512, 512], `${f} is 512 × 512`);
  }
  assert.equal(total, 985134, 'the 24 tiles, 985 KB; a map fetches its own few');
  const maker = read('shared/tools/maps/tiles/make_concept_tiles.py');
  for (const k of Object.keys(TS_TILES)) assert.match(maker, new RegExp(`if want\\('${k}'\\):`), `${k}: drawn by the maker`);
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

test('Plain Field\'s field: a floor of decor over the shared ground, its size, in pavers', () => {
  const b = bodyOf('buildPlainFieldArena');
  assert.match(b, /const field = new THREE\.Mesh\(new THREE\.PlaneGeometry\(280, 280\), fieldMat\);\n  field\.rotation\.x = -Math\.PI \/ 2; field\.position\.y = 0\.005;/);
  assert.ok(!/addBlockingBox|addPlatform|arenaObstacles|arenaSurfaces/.test(b), 'nothing of the collision: the boundary alone, as before');
  assert.match(b, /\[fieldMat, 'terrain:pavers:4'\]/);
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
  townStyle([plane, block], { ...L, kinds: [[earthMat, 'terrain:dirt'], [sandMat, 'terrain:sand:3']] });
  const u = plane.geometry.attributes.uv, p = new THREE.Vector3();
  for (let i = 0; i < 4; i += 1) { p.fromBufferAttribute(plane.geometry.attributes.position, i).applyMatrix4(plane.matrixWorld); assert.ok(Math.abs(u.getX(i) - p.x / 16) < 1e-6 && Math.abs(u.getY(i) - p.z / 16) < 1e-6, 'cracked earth at its own 4 m: 16 units'); }
  const bu = block.geometry.attributes.uv, bp = block.geometry.attributes.position;
  for (const i of [8, 9, 10, 11]) assert.ok(Math.abs(bu.getX(i) - (bp.getX(i) + 2) / 12) < 1e-6 && Math.abs(bu.getY(i) - (bp.getZ(i) + 3) / 12) < 1e-6, 'its top: x and z, 3 m (12 units) a tile');
  for (const i of [16, 17, 18, 19]) assert.ok(Math.abs(bu.getX(i) - (bp.getX(i) + 2) / 12) < 1e-6 && Math.abs(bu.getY(i) - -(bp.getY(i) + 2) / 12) < 1e-6, 'its +z side: across and plumb down');
  assert.equal(block.geometry.attributes.color, undefined, 'a floor has no gradient');
  assert.deepEqual(L.reqs.map((r) => r.url).sort(), ['tiles/dirt.jpg', 'tiles/sand.jpg']);
  const tex = new THREE.Texture(); L.reqs.find((r) => r.url === 'tiles/dirt.jpg').done(tex);
  assert.equal(earthMat.map, tex); assert.equal(sandMat.map, null, 'each its own picture');
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), want = tsRetone([0x6b / 255, 0x58 / 255, 0x44 / 255]).map(lin);
  for (const [k, i] of [['r', 0], ['g', 1], ['b', 2]]) assert.ok(Math.abs(earthMat.color[k] - want[i] / TS_TILES.dirt.mean) < 1e-9, `its toned tint over the earth's own mean (${k})`);
});

test('a crate wears its whole picture on each face, its own 0..1 kept; a drum\'s side is wrapped round it by its girth and height, its lid plain', async () => {
  const { townStyle, TS_TILES } = await fresh('fit');
  const L = fakeLoader();
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x9a7446, roughness: 0.85 }), drumMat = new THREE.MeshStandardMaterial({ color: 0x3c6da0, roughness: 0.6 });
  const crate = new THREE.Mesh(new THREE.BoxGeometry(6, 6, 6), crateMat); crate.position.set(10, 3, 4);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 6, 12), drumMat); drum.position.set(-8, 3, 2);
  const cu0 = Array.from(crate.geometry.attributes.uv.array), du0 = Array.from(drum.geometry.attributes.uv.array), p = new THREE.Vector3();
  const c = townStyle([crate, drum], { ...L, kinds: [[crateMat, 'crate'], [drumMat, 'painted']] });
  assert.equal(TS_TILES.crate.fit, true);
  assert.deepEqual(Array.from(crate.geometry.attributes.uv.array), cu0, 'the crate: each face its whole picture');
  assert.ok(crate.geometry.attributes.color, 'the gradient under it'); assert.equal(crateMat.vertexColors, true);
  const nor = drum.geometry.attributes.normal, uv = drum.geometry.attributes.uv, T = TS_TILES.painted; let side = 0, lid = 0;
  for (let i = 0; i < uv.count; i += 1) {
    if (Math.abs(nor.getY(i)) < 0.7) {   // (its side: round it by its own u, 2π·2 units; down it by its own v, 6 units; the painted tile 3 m, 12 units)
      side += 1; assert.ok(Math.abs(uv.getX(i) - du0[i * 2] * 2 * Math.PI * 2 / (T.m[0] * 4)) < 1e-6 && Math.abs(uv.getY(i) - (1 - du0[i * 2 + 1]) * 6 / (T.m[1] * 4)) < 1e-6, `side corner ${i}`);
    } else {   // (a lid of 0.8 m²: laid level, by the map's x and z, since b1105qe — plain at the picture's quiet place until then)
      lid += 1; p.fromBufferAttribute(drum.geometry.attributes.position, i).applyMatrix4(drum.matrixWorld);
      assert.ok(Math.abs(uv.getX(i) - p.x / (T.m[0] * 4)) < 1e-6 && Math.abs(uv.getY(i) - p.z / (T.m[1] * 4)) < 1e-6, `lid corner ${i}`);
    }
  }
  assert.ok(side > 0 && lid > 0); assert.equal(c.patterned, 24 + side + lid); assert.equal(c.plainFaces, 0);
  assert.deepEqual(L.reqs.map((r) => r.url).sort(), ['tiles/crate.jpg', 'tiles/painted.jpg']);
});

test('the range rebuilt: what it is used for kept where it was, the place around it decor, its walls fading, its props low and at the back', async () => {
  const { buildRangeLook, RANGE_LANES } = await import(new URL('client/src/range_look.js', ROOT).href);
  globalThis.document = { createElement: () => { const c = { width: 0, height: 0, fill: null }; c.getContext = () => ({ fillText() {}, set fillStyle(v) { c.fill = v; }, set font(v) {}, set textAlign(v) {}, set textBaseline(v) {} }); return c; } };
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
  // the distance on both side walls at eye height: the 50, the 100 and the 150 red (b1105qd), the rest dark
  const plates = scene.added.filter((m) => m.material.isMeshBasicMaterial && m.geometry.parameters.width === 7 && m.geometry.parameters.height === 3.5);
  assert.equal(plates.length, 15 * 2, 'every line\'s distance on both walls');
  for (const m of plates) { const d = m.position.z + 70; assert.equal(m.material.map.image.fill, [50, 100, 150].includes(d) ? '#b8322a' : '#2e3642', `the ${d} on the wall`); }
  const numbers = scene.added.filter((m) => m.material.isMeshBasicMaterial && m.geometry.parameters.width === 18);
  assert.equal(numbers.length, 15 * 3, 'a number on every line before every lane'); assert.ok(numbers.every((m) => RANGE_LANES.some((l) => l.x === m.position.x)));
  // the walls: each fades between the camera and the unit, each with its own material
  assert.ok(fades.length >= 6, `${fades.length} fading pieces`);
  for (const [m, box] of fades) { assert.equal(box.occlude, true); assert.ok(Math.abs(m.position.x) > 130 || Math.abs(m.position.z) > 85, 'beyond the play area\'s edge'); }
  assert.equal(new Set(fades.map(([m]) => m.material)).size, fades.length, 'a material each');
  // the back wall out of the camera's way (b1105qc): the camera rides 13 behind its unit and 2 aside, 13.8 at the most with the free
  // view's pitch, so behind a unit at the back edge (z 85) it reaches 99; the side walls meet the back wall
  const back = fades.filter(([, f]) => f.minZ > 85 && f.maxX - f.minX > 200);
  assert.equal(back.length, 2, 'the back wall and its coping'); for (const [, f] of back) assert.ok(f.minZ >= 85 + 14, `its face at z ${f.minZ}`);
  assert.equal(Math.max(...back.map(([, f]) => f.minZ)), 120.5, 'its face at 120.5 since b1105qf ("a lil bit more backward."), 10 further back than b1105qc put it');
  const sides = fades.filter(([, f]) => f.maxZ - f.minZ > 180);
  assert.equal(sides.length, 4, 'two side walls and their copings'); for (const [, f] of sides) assert.ok(f.maxZ >= back[0][1].maxZ - 0.3, 'each runs on to the back wall');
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

test('the range\'s score screens: a display on two posts above each lane, its face the record\'s own canvas, drawn dark with its figures lit', async () => {
  const { buildRangeScreen, drawRangeScreenFace, RANGE_SCREEN_PX } = await import(new URL('client/src/range_look.js', ROOT).href);
  assert.deepEqual(RANGE_SCREEN_PX, [512, 800], 'twice the 256 × 400 it was');
  // a 2D context that keeps what is drawn on it
  const texts = [], dots = []; let fill = '', arc = null, capsule = null;
  const g = { canvas: { width: 512, height: 800 }, strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '', shadowColor: '', shadowBlur: 0,
    set fillStyle(v) { fill = v; }, get fillStyle() { return fill; }, createLinearGradient: () => ({ addColorStop() {} }), fillRect() {},
    fillText(t, x, y) { texts.push({ t, x, y, fill, font: this.font }); }, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, setLineDash() {},
    roundRect(...a) { capsule = a; }, arc(x, y, r) { arc = [x, y, r]; }, fill() { if (arc) dots.push([...arc, fill]); arc = null; } };
  const tex = { needsUpdate: false }, rec = { dots: [{ x: 0, y: 0, hit: true }, { x: 2.5, y: -1, hit: false }], dmg: 646.25, screen: { ctx: g, tex } };
  const scr = buildRangeScreen(THREE, rec, -40, -73);
  assert.equal(rec.name, 'WALK', 'the lane\'s name, by its x');
  assert.deepEqual(scr.position.toArray(), [-40, 34.5, -73], 'where the board was: above the lane\'s home, 3 behind the target line');
  assert.equal(scr.children.length, 2, 'the face and its frame: two draws a screen');
  const [face, frame] = scr.children;
  assert.equal(face.geometry.type, 'PlaneGeometry'); assert.deepEqual([face.geometry.parameters.width, face.geometry.parameters.height], [30, 46.9], 'the face the size the board was');
  assert.ok(face.material.isMeshBasicMaterial && face.material.map === tex, 'lit by nothing: its own canvas'); assert.equal(tex.colorSpace, THREE.SRGBColorSpace, 'its colours as drawn');
  assert.ok(34.5 - 46.9 / 2 > 2.45 + 0.35 + 5, 'its foot clears the sign board\'s top');
  // the frame (b1105qb): the rim, the back plate, the housing and the posts as one mesh — the rim 2.6 wide standing 1.2 proud of the
  // face; the posts 5 thick under the face's ends, 13.5 each side, behind the housing, each on its base plate, the stand's back at the
  // play edge's red line, 9.7 behind the face (z -82.7) as since b1105qh; the braces gone since b1105qk (user 2026-12-05: "i mean remove
  // the supporting legs. keep the main legs.", after b1105qj took the whole stand away); since b1105ql each post's outer side in line
  // with the rim's (user 2026-12-05: "Make the leg's outer edge aligned with the screen's edge."), 15.1 each side, its plate under it
  assert.equal(frame.geometry.attributes.position.count, 10 * 24, 'ten boxes: the rim\'s four, the back plate, the housing, two posts and their plates');
  assert.ok(frame.material.isMeshStandardMaterial && !frame.material.map);
  frame.geometry.computeBoundingBox(); const bb = frame.geometry.boundingBox;
  assert.ok(Math.abs(bb.max.z - 1.2) < 1e-6, 'the rim stands proud of the face'); assert.ok(Math.abs(bb.max.y - (46.9 / 2 + 2.6)) < 1e-6, 'the rim 2.6 wide over the face');
  const p = frame.geometry.attributes.position; let rimX = 0;
  for (let i = 0; i < p.count; i += 1) if (p.getY(i) > 6) rimX = Math.max(rimX, Math.abs(p.getX(i)));
  assert.ok(Math.abs(rimX - (15 + 2.6)) < 1e-6, 'and 2.6 wide at its sides');
  assert.ok(Math.abs(34.5 + bb.min.y) < 1e-6, 'the posts on the ground');
  assert.ok(Math.abs(bb.max.x - 19.6) < 1e-6 && Math.abs(bb.min.x + 19.6) < 1e-6, 'nothing beyond the posts\' plates, 19.6 each side: no braces');
  assert.ok(Math.abs(bb.min.z + 9.7) < 1e-6 && Math.abs(-73 + bb.min.z - -(85 - 1.6 - 0.7)) < 1e-6, 'nothing behind the red line\'s near edge');
  const tops = new Set();   // (the posts' tops, 6 over the face's middle inside the housing: the corners of two posts 5 square at 15.1 each side, at z -7.2)
  for (let i = 0; i < p.count; i += 1) if (Math.abs(p.getY(i) - 6) < 1e-6) tops.add(`${p.getX(i).toFixed(2)},${p.getZ(i).toFixed(2)}`);
  assert.deepEqual([...tops].sort(), ['-12.60,-4.70', '-12.60,-9.70', '-17.60,-4.70', '-17.60,-9.70', '12.60,-4.70', '12.60,-9.70', '17.60,-4.70', '17.60,-9.70'], 'a post\'s outer side at the rim\'s, 17.6');
  // every box square to the axes (a brace was a beam on the slant): each box's corners take two values on each axis
  for (let k = 0; k < 10; k += 1) for (const get of ['getX', 'getY', 'getZ']) {
    const v = new Set(); for (let i = k * 24; i < k * 24 + 24; i += 1) v.add(p[get](i).toFixed(4));
    assert.equal(v.size, 2, `box ${k} square to the axes`);
  }
  // the plates (the eighth box and the tenth): 9 wide, 7 deep, 1.2 thick on the ground under their posts, reaching forward from the red line
  for (const [k, sx] of [[7, -1], [9, 1]]) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = k * 24; i < k * 24 + 24; i += 1) { x0 = Math.min(x0, p.getX(i)); x1 = Math.max(x1, p.getX(i)); y0 = Math.min(y0, p.getY(i)); y1 = Math.max(y1, p.getY(i)); z0 = Math.min(z0, p.getZ(i)); z1 = Math.max(z1, p.getZ(i)); }
    assert.deepEqual([x0, x1, y0, y1, z0, z1].map((n) => +n.toFixed(4)), [sx * 15.1 - 4.5, sx * 15.1 + 4.5].map((n) => +n.toFixed(4)).concat([-34.5, -33.3, -9.7, -2.7]), 'a post\'s plate, under it');
  }
  drawRangeScreenFace(rec);
  const k = 2, said = Object.fromEntries(texts.map((t) => [t.t, t]));
  assert.equal(said.WALK.fill, '#5ad1ff'); assert.ok(said.DMG); assert.equal(said['646.3'].fill, '#ffcf4a', 'the damage, a tenth kept, lit amber');
  assert.deepEqual(capsule, [128 * k - 51 * k, 244 * k - 102 * k, 102 * k, 204 * k, 51 * k], 'the hit capsule where it was, scaled');
  const cores = dots.filter((d) => d[2] === 4 * k);
  assert.deepEqual(cores, [[256, 488, 8, '#ffd23f'], [256 + 2.5 * 64, 488 + 64, 8, '#ff4f45']], 'each round where it crossed, 32 px a unit as before, a hit amber, a miss red');
  assert.equal(tex.needsUpdate, true);
  // the page: the record's canvas that size, the display where the board was, each screen redrawn only when its record changed, all given back
  const setup = main.slice(main.indexOf('function setupRangeTargets() {'), main.indexOf('function tickRange('));
  assert.match(setup, /screen: makeRangeCanvas\(RANGE_SCREEN_PX\[0\], RANGE_SCREEN_PX\[1\]\)/); assert.match(setup, /const scr = buildRangeScreen\(THREE, rec, d\.x, RANGE_TARGET_Z - 3\);\n\s*scene\.add\(scr\);/);
  assert.match(main, /function drawRangeScreen\(rec\) \{\n  drawRangeScreenFace\(rec\);\n\}/);
  assert.match(main, /for \(const rec of R\.recs\) if \(rec\.dirty\) \{ rec\.dirty = false; drawRangeScreen\(rec\); \}/);
  assert.match(main, /s\.traverse\(\(o\) => \{ o\.material\?\.map\?\.dispose\?\.\(\); o\.material\?\.dispose\?\.\(\); o\.geometry\?\.dispose\?\.\(\); \}\);/);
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

test('every face of 0.2 m² and up wears its tile, a crate\'s and the hazard stripes\' of 0.05 m² up; the maker says the same (b1105qe)', async () => {
  const { townStyle, TS_TILES } = await fresh('least');
  for (const [k, t] of Object.entries(TS_TILES)) assert.equal(t.minFace, k === 'crate' || k === 'hazard' ? 0.05 : 0.2, k);
  const maker = read('shared/tools/maps/tiles/make_concept_tiles.py');
  for (const [, k, v] of maker.matchAll(/finish\(v, '(\w+)', \{[^}]*'minFace': ([0-9.]+)/g)) assert.equal(Number(v), TS_TILES[k].minFace, `${k}: the maker's number`);
  const L = fakeLoader();
  // a workbench's top as Factory's builder makes it (8.4 × 0.5 × 4.9): its top 2.6 m² and its long sides 0.26 m² patterned, its ends
  // 0.15 m² plain; a small crate (0.25 m² faces) fitted whole on each face; a crate of 0.04 m² faces plain
  const benchMat = new THREE.MeshStandardMaterial({ color: 0xa8aebd, roughness: 0.6 }), crateMat = new THREE.MeshStandardMaterial({ color: 0x9a7446, roughness: 0.85 });
  const bench = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.5, 4.9), benchMat); bench.position.set(20, 3.65, -10);
  const small = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), crateMat), tiny = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), crateMat.clone());
  const c = townStyle([bench, small, tiny], { ...L, kinds: [[benchMat, 'plates'], [crateMat, 'crate']] });
  const T = TS_TILES.plates, bu = bench.geometry.attributes.uv, isQuiet = (u, i, t) => Math.abs(u.getX(i) - t.quiet[0]) < 1e-6 && Math.abs(u.getY(i) - t.quiet[1]) < 1e-6;
  // (BoxGeometry's faces in order: +x, -x, +y, -y, +z, -z, four corners each)
  for (let i = 0; i < 8; i += 1) assert.ok(isQuiet(bu, i, T), `an end's corner ${i}: plain`);
  for (let i = 8; i < 24; i += 1) assert.ok(!isQuiet(bu, i, T), `the top's, the foot's and the long sides' corner ${i}: patterned`);
  assert.equal(c.plainFaces, 8 + 24, 'the bench\'s two ends and the tiny crate\'s six faces');
  assert.equal(c.patterned, 16 + 24, 'the bench\'s other four faces and the small crate\'s six');
});

test('Station\'s boxes made one geometry (b1105qg): each face wears its tile and its colours as on the box alone', async () => {
  const { townStyle } = await fresh('merged');
  const boxesGeometry = new Function('THREE', `return ${main.match(/const boxesGeometry = (\(boxes\) => \{[\s\S]*?\n  \});/)[1]};`)(THREE);
  const L = fakeLoader();
  // a pair of relay cabinets and a car's four hazard edges, as Station's builder places them: alone, then merged
  for (const [kind, boxes] of [['painted', [[3.2, 6, 2.6, -66.7, 3.6, 6], [3.2, 6, 2.6, -63.3, 3.6, 6]]],
    ['hazard', [[35.6, 0.08, 1.2, -100, 8.74, 13.85], [35.6, 0.08, 1.2, -100, 8.74, 26.15], [1.2, 0.08, 11.1, -117.2, 8.74, 20], [1.2, 0.08, 11.1, -82.8, 8.74, 20]]]]) {
    const matA = new THREE.MeshStandardMaterial({ color: 0x6f7f72, roughness: 0.8 }), matB = matA.clone();
    const alone = boxes.map(([sx, sy, sz, x, y, z]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), matA); m.position.set(x, y, z); return m; });
    const merged = new THREE.Mesh(boxesGeometry(boxes), matB);
    const ca = townStyle(alone, { ...L, kinds: [[matA, kind]] }), cb = townStyle([merged], { ...L, kinds: [[matB, kind]] });
    assert.deepEqual([cb.patterned, cb.plainFaces], [ca.patterned, ca.plainFaces], `${kind}: as many corners patterned and plain`);
    const mu = merged.geometry.attributes.uv, mc = merged.geometry.attributes.color;
    alone.forEach((m, k) => {
      const u = m.geometry.attributes.uv, col = m.geometry.attributes.color;
      for (let i = 0; i < u.count; i += 1) {
        const j = k * u.count + i;
        assert.ok(Math.abs(mu.getX(j) - u.getX(i)) < 1e-4 && Math.abs(mu.getY(j) - u.getY(i)) < 1e-4, `${kind}: box ${k}'s corner ${i}, its place in the tile`);
        for (const c of [0, 1, 2]) assert.ok(Math.abs(mc.array[j * 3 + c] - col.array[i * 3 + c]) < 1e-4, `${kind}: box ${k}'s corner ${i}, its colour`);
      }
    });
  }
});

test('a ball and a cone: wrapped by their own u round them and v down them, a cone\'s foot laid level (b1105qe)', async () => {
  const { townStyle, TS_TILES } = await fresh('ball');
  const L = fakeLoader(), T = TS_TILES.painted, U = 4;
  const ballMat = new THREE.MeshStandardMaterial({ color: 0x8a9099 }), coneMat = new THREE.MeshStandardMaterial({ color: 0x7a6a50 });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(2, 12, 8), ballMat), cone = new THREE.Mesh(new THREE.ConeGeometry(2, 6, 12), coneMat);
  ball.position.set(5, 2, 5); cone.position.set(-5, 3, 5);
  const b0 = Array.from(ball.geometry.attributes.uv.array), k0 = Array.from(cone.geometry.attributes.uv.array);
  townStyle([ball, cone], { ...L, kinds: [[ballMat, 'painted'], [coneMat, 'painted']] });
  const bu = ball.geometry.attributes.uv;
  for (let i = 0; i < bu.count; i += 1) assert.ok(Math.abs(bu.getX(i) - b0[i * 2] * 2 * Math.PI * 2 / (T.m[0] * U)) < 1e-5 && Math.abs(bu.getY(i) - (1 - b0[i * 2 + 1]) * Math.PI * 2 / (T.m[1] * U)) < 1e-5, `ball corner ${i}`);
  const cu = cone.geometry.attributes.uv, cn = cone.geometry.attributes.normal, p = new THREE.Vector3(); let side = 0, foot = 0;
  for (let i = 0; i < cu.count; i += 1) {
    if (cn.getY(i) > -0.99) { side += 1; assert.ok(Math.abs(cu.getX(i) - k0[i * 2] * 2 * Math.PI * 1 / (T.m[0] * U)) < 1e-5 && Math.abs(cu.getY(i) - (1 - k0[i * 2 + 1]) * 6 / (T.m[1] * U)) < 1e-5, `cone side corner ${i}`); }
    else { foot += 1; p.fromBufferAttribute(cone.geometry.attributes.position, i).applyMatrix4(cone.matrixWorld); assert.ok(Math.abs(cu.getX(i) - p.x / (T.m[0] * U)) < 1e-5 && Math.abs(cu.getY(i) - p.z / (T.m[1] * U)) < 1e-5, `cone foot corner ${i}`); }
  }
  assert.ok(side > 0 && foot > 0);
});

test('a fading piece\'s parts that wear its material — a car\'s skirt and wheel sets with its body — are asked by its word too (b1105qe)', async () => {
  const { townStyle } = await fresh('fadeword');
  const L = fakeLoader();
  const body = new THREE.MeshStandardMaterial({ color: 0x2f6fb0 }), glass = new THREE.MeshStandardMaterial({ color: 0x88aacc });
  const car = new THREE.Mesh(new THREE.BoxGeometry(35, 6, 12.5), body), skirt = new THREE.Mesh(new THREE.BoxGeometry(35, 1, 13), body);
  const pane = new THREE.Mesh(new THREE.BoxGeometry(4, 2, 0.2), glass), frame = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.3, 0.3), glass);
  // (the fade made each see-through and registered only the first part of each)
  body.transparent = true; glass.transparent = true; car.userData.fadeBox = { ownTransparent: false }; pane.userData.fadeBox = { ownTransparent: true };
  townStyle([car, skirt, pane, frame], { ...L, kinds: [] });
  assert.ok(car.geometry.attributes.color && skirt.geometry.attributes.color, 'the body and its skirt: the gradient');
  assert.equal(pane.geometry.attributes.color, undefined); assert.equal(frame.geometry.attributes.color, undefined, 'a glass and what shares it: left as they are');
});

test('Town\'s crowns: rings of a rounded square at Town\'s heights and widths, closed, faces outward; thirteen flat octagons on its sides, proud of it and lighter (b1105qe)', async () => {
  const { townCrown, CROWN_PROFILE, CROWN_DISCS, CROWN_DISC_TONE, CROWN_SPAN } = await import(new URL('client/src/foliage.js', ROOT).href);
  assert.equal(CROWN_DISCS, 13); assert.equal(CROWN_SPAN, 0.46); assert.equal(CROWN_DISC_TONE, -0.1);
  const w = 8.6, h = 12, g = townCrown(THREE, w, h, w);
  assert.equal(g.type, 'TownCrownGeometry'); assert.equal(g.userData.tsSpan, CROWN_SPAN);
  assert.equal(g.parameters.discs, 13, 'all thirteen found a place');
  const pos = g.attributes.position, nor = g.attributes.normal, tone = g.attributes.tsTone, idx = g.index;
  const discCorners = [...Array(pos.count).keys()].filter((i) => tone.getX(i) !== 0), bodyCorners = [...Array(pos.count).keys()].filter((i) => tone.getX(i) === 0);
  assert.equal(discCorners.length, 13 * 8); assert.ok(discCorners.every((i) => Math.abs(tone.getX(i) - CROWN_DISC_TONE) < 1e-6), 'a step lighter, each corner (stored in 32 bits)');
  // the body: each ring at its height as wide as Town's crown is there (the rounded square's widest, on its axes)
  for (const [yy, ww] of CROWN_PROFILE) {
    const at = bodyCorners.filter((i) => Math.abs(pos.getY(i) - yy * h / 2) < 1e-4);
    assert.ok(at.length > 0, `a ring at ${yy}`);
    assert.ok(Math.abs(Math.max(...at.map((i) => Math.abs(pos.getX(i)))) - ww * w / 2) < 1e-4, `its half-width at ${yy}: ${ww}`);
  }
  // every face outward: its middle away from the crown's axis along its normal
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  for (let t = 0; t < idx.count; t += 3) {
    A.fromBufferAttribute(pos, idx.getX(t)); B.fromBufferAttribute(pos, idx.getX(t + 1)); C.fromBufferAttribute(pos, idx.getX(t + 2));
    const n = B.clone().sub(A).cross(C.clone().sub(A)), m = A.clone().add(B).add(C).divideScalar(3);
    assert.ok(n.dot(m) > 0, `face ${t / 3} faces outward`);
  }
  // the octagons: eight corners each in one plane, one normal, from a seventh-ish to a third of the crown across; on a side, nearly
  // upright there; below the bevel to the top and above the foot's edge; proud of the leaves
  const body = new THREE.BufferGeometry(); body.setAttribute('position', pos);
  for (let k = 0; k < 13; k += 1) {
    const cs = discCorners.slice(k * 8, k * 8 + 8), n = new THREE.Vector3(nor.getX(cs[0]), nor.getY(cs[0]), nor.getZ(cs[0]));
    const ctr = cs.reduce((v, i) => v.add(new THREE.Vector3().fromBufferAttribute(pos, i)), new THREE.Vector3()).divideScalar(8);
    for (const i of cs) {
      assert.ok(new THREE.Vector3(nor.getX(i), nor.getY(i), nor.getZ(i)).distanceTo(n) < 1e-6, 'one normal: flat');
      assert.ok(Math.abs(new THREE.Vector3().fromBufferAttribute(pos, i).sub(ctr).dot(n)) < 1e-4, 'in one plane');
    }
    const across = 2 * new THREE.Vector3().fromBufferAttribute(pos, cs[0]).distanceTo(ctr);
    assert.ok(across >= 0.14 * w * 0.6 - 1e-6 && across <= 0.36 * w + 1e-6, `octagon ${k}: ${across.toFixed(2)} across`);
    assert.ok(Math.max(Math.abs(n.x), Math.abs(n.z)) > 0.97 && n.y <= 0.2 && n.y >= -0.12, `octagon ${k} on a side, nearly upright`);
    const f = (ctr.y / (h / 2) + 1) / 2; assert.ok(f - across / 2 / h >= 0.08 - 1e-6 && f + across / 2 / h <= 0.8 + 1e-6, `octagon ${k} between the foot's edge and the bevel`);
    // proud: no corner of the body's ring rows at its height lies outside its plane on its side
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, ctr);
    const near = bodyCorners.filter((i) => new THREE.Vector3().fromBufferAttribute(pos, i).distanceTo(ctr) < across / 2);
    for (const i of near) assert.ok(plane.distanceToPoint(new THREE.Vector3().fromBufferAttribute(pos, i)) < 0, `octagon ${k}: over the leaves`);
  }
  // the same for the same size, here and on the PT site
  const g2 = townCrown(THREE, w, h, w); assert.deepEqual(Array.from(g2.attributes.position.array), Array.from(pos.array));
  // drawn by the style: the gradient across the crown's own reach, each octagon lighter than the leaves round it, no tile
  const { townStyle } = await fresh('crown');
  const L = fakeLoader(), leaf = new THREE.MeshStandardMaterial({ color: 0x81a53b, roughness: 0.95 }), crown = new THREE.Mesh(g, leaf);
  const c = townStyle([crown], { ...L, kinds: [] });
  assert.equal(c.patterned, 0); assert.equal(L.reqs.length, 0, 'no picture: the gradient alone, as Town\'s leaves');
  const col = g.attributes.color, lum = (i) => 0.2126 * col.getX(i) + 0.7152 * col.getY(i) + 0.0722 * col.getZ(i);
  const top = bodyCorners.filter((i) => pos.getY(i) > h / 2 - 1e-4)[0], foot = bodyCorners.filter((i) => pos.getY(i) < -h / 2 + 1e-4)[0];
  assert.ok(lum(top) > 2 * lum(foot), 'light at its top, dark at its foot');
  for (let k = 0; k < 13; k += 1) {
    const i = discCorners[k * 8], y = pos.getY(i);
    const level = bodyCorners.filter((j) => Math.abs(pos.getY(j) - y) < 0.6 && Math.abs(nor.getY(j)) < 0.3);
    if (level.length) assert.ok(lum(i) > Math.max(...level.map(lum)) * 0.98, `octagon ${k} lighter than the leaves at its height`);
  }
});

test('Square\'s trees and shrubs and the Lobby\'s plants wear Town\'s crowns, in the olive Town\'s leaves show; no ball or cone of leaves left (b1105qe)', () => {
  assert.match(main, /^import \{ townCrown \} from '\.\/foliage\.js';/m);
  const sq = bodyOf('buildSquareArena'), lb = bodyOf('buildLobbyArena');
  assert.match(sq, /const leaves = new THREE\.Mesh\(townCrown\(THREE, 4\.2, 3\.6, 4\.2, \{ round: 2\.8 \}\), treeFoliage\);\n    leaves\.position\.set\(x, 3\.85, z\);/);
  assert.match(sq, /const crown = new THREE\.Mesh\(townCrown\(THREE, 8\.6, 12, 8\.6\), treeFoliage\);\n    crown\.position\.set\(x, 12, z\);/, 'the crown\'s foot where it was, 6 up, 1.4 times as tall as wide');
  assert.match(lb, /townCrown\(THREE, 5\.2, 7\.2\)/); assert.match(lb, /townCrown\(THREE, 4\.4, 6\.1\)/);
  for (const b of [sq, lb]) {
    assert.match(b, /const treeFoliage = new THREE\.MeshStandardMaterial\(\{ color: 0x81a53b, roughness: 0\.95 \}\);/);
    assert.ok(!/new THREE\.(SphereGeometry|ConeGeometry|IcosahedronGeometry|DodecahedronGeometry)\([^)]*\), treeFoliage\)/.test(b), 'no ball or cone of leaves');
    assert.ok(!/\[treeFoliage, '/.test(b), 'the leaves named by no kind: the gradient alone');
  }
});
