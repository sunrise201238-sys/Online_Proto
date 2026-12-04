// FLASHPOINT IN TOWN'S MANNER (b1105py; user 2026-12-04: "Do the visual texturing to map Flashpoint. PT first.", then of the sample on
// PT, b1105px: "Yes, update Flashpoint to 1.0.3 (online and offline)."). The page's module, client/src/townstyle.js, is run here on
// three.js's own meshes as Flashpoint's builder makes them; the six tile pictures it is served are checked; and the page's code that
// calls it (client/src/main.js) is read as text: the builder that hands it its meshes, the loading screen that fetches the tiles
// with the match's files, the arena going that gives their graphics card's copies back. Nothing of it is the server's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as THREE from 'three';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT));
// (a module of its own for each test: the tiles it holds in hand are the module's, once a session)
const fresh = (tag) => import(new URL(`client/src/townstyle.js?${tag}`, ROOT).href);
// a loader as the page's (TextureLoader.load: the address, then told when the picture has come or failed), delivering when told
const fakeLoader = () => { const reqs = []; return { reqs, load: (url, done, fail) => { reqs.push({ url, done, fail }); }, base: 'tiles/' }; };
const lum = (a, i) => 0.2126 * a.getX(i) + 0.7152 * a.getY(i) + 0.0722 * a.getZ(i);
const QUIET_BRICK = 0.887923, ROUGH = 0.5527864098548889;

const TILE_FILES = {   // the six pictures served, byte for byte the ones Camp's model wears (b1105po's drawings)
  'brick.jpg': [19129, 'c120c7d299121f9353586ec06aa63479d6cb261a5e64e81ec601fe03585a3f02'],
  'concrete.jpg': [22149, 'a9e774321d4fc2e6d1aa810bd587b5fe454ccbdc1c8ceb9bf2d9d77423d7c6ab'],
  'paint.jpg': [13225, 'ce739778beb7b714dbe1c347f29f168ec535ae432ae40c7c88c4c8d71b883f48'],
  'roof.jpg': [16182, '3a0ddefc2fb981e2177e1e05019d13c86d85b645f6eeea09f98bb9eadc8ed74c'],
  'steel.jpg': [15652, '582ba11fa8a53fa306dbeedf96c66a46f55a35d2ee10a167702ca131852f208c'],
  'wood.jpg': [22312, '4e13b882db5d4d6d4ae76c21b84be33804e9864d48956772edf8bdc11442de02']
};
// a JPEG's size in pixels, off its frame header
function jpegSize(b) {
  assert.equal(b[0], 0xff); assert.equal(b[1], 0xd8, 'a JPEG');
  for (let i = 2; i < b.length;) {
    assert.equal(b[i], 0xff, 'a marker'); const m = b[i + 1];
    if (m === 0xc0 || m === 0xc1 || m === 0xc2) return [(b[i + 7] << 8) | b[i + 8], (b[i + 5] << 8) | b[i + 6]];
    i += 2 + ((b[i + 2] << 8) | b[i + 3]);
  }
  return null;
}

test('the six tiles Flashpoint asks for, each a 512 px picture, byte for byte', async () => {
  const { TS_TILES } = await fresh('files');
  const dir = 'client/public/maps/tiles/', files = readdirSync(new URL(dir, ROOT));
  for (const f of Object.keys(TILE_FILES)) { assert.ok(files.includes(f), `${f} is served`); assert.ok(TS_TILES[f.replace('.jpg', '')], `${f} is a tile the module knows`); }
  const main = read('client/src/main.js').toString('utf8');
  const asked = JSON.parse(main.match(/\n  flashpoint: (\[[^\]]*\])\n/)[1].replace(/'/g, '"'));
  assert.deepEqual(asked.map((k) => k + '.jpg').sort(), Object.keys(TILE_FILES).sort(), 'Flashpoint asks for these six');
  let total = 0;
  for (const [f, [n, sha]] of Object.entries(TILE_FILES)) {
    const b = read(dir + f); total += b.length;
    assert.equal(b.length, n, f); assert.equal(createHash('sha256').update(b).digest('hex'), sha, f);
    assert.deepEqual(jpegSize(b), [512, 512], `${f} is 512 × 512`);
  }
  assert.equal(total, 108649, 'about 108 KB fetched once a session');
});

test('the tones: the map\'s colours brought toward Town\'s, the red container toward brick', async () => {
  const { tsRetone, tsRamp } = await fresh('tones');
  const hr = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
  const hx = (rgb) => rgb.map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0')).join('');
  const want = { '9aa3b0': '9ba3af', 'a68a55': 'a48b5c', 'c8463c': 'a53f16', '356da6': '3c6da0', 'b38545': 'b0864e', '6a737e': '6b737d', '4a525e': '4b525d' };
  for (const [from, to] of Object.entries(want)) assert.equal(hx(tsRetone(hr(parseInt(from, 16)))), to, `#${from}`);
  // (a strip: 64 colours in linear light, light to dark)
  const r = tsRamp(tsRetone(hr(0x9aa3b0))); assert.equal(r.length, 64 * 3);
  for (let i = 1; i < 64; i += 1) assert.ok(0.2126 * r[i * 3] + 0.7152 * r[i * 3 + 1] + 0.0722 * r[i * 3 + 2] < 0.2126 * r[i * 3 - 3] + 0.7152 * r[i * 3 - 2] + 0.0722 * r[i * 3 - 1], `step ${i} darker`);
});

test('a wall of blocks: the gradient in its corners, the pattern on its sides and ends, its top plain; no metal; the picture when it comes', async () => {
  const { townStyle } = await fresh('wall');
  const L = fakeLoader();
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x9aa3b0, roughness: 0.85 });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(18, 8, 3), wallMat); wall.position.set(-49, 4, 0);   // (the mid divider's west piece)
  const c = townStyle([wall], { ...L, kinds: [[wallMat, 'brick']] });
  assert.equal(c.meshes, 1); assert.equal(c.patterned, 16, 'the two sides and the two ends'); assert.equal(c.plainFaces, 8, 'the top and the foot: too small for the pattern');
  const col = wall.geometry.attributes.color, uv = wall.geometry.attributes.uv, pos = wall.geometry.attributes.position;
  assert.ok(col, 'a colour in every corner');
  // (BoxGeometry's faces in order: +x, -x, +y, -y, +z, -z, four corners each)
  const pz = [16, 17, 18, 19], top = pz.filter((i) => pos.getY(i) > 0), foot = pz.filter((i) => pos.getY(i) < 0);
  for (const a of top) for (const b of foot) assert.ok(lum(col, a) > lum(col, b), 'light at its top, dark at its foot');
  assert.ok(lum(col, 8) > lum(col, top[0]), 'the face that looks up lighter still');
  assert.ok(lum(col, 12) < lum(col, foot[0]), 'the face that looks down darker');
  for (const i of pz) {   // (the +z side: level across it, plumb down it, a tile 2.4 m across and down, in arena units of 4 a metre)
    assert.ok(Math.abs(uv.getX(i) - (pos.getX(i) - 49) / 9.6) < 1e-6 && Math.abs(uv.getY(i) - -(pos.getY(i) + 4) / 9.6) < 1e-6, `corner ${i}`);
  }
  assert.ok(Math.abs(uv.getX(8) - 0.012695) < 1e-6 && Math.abs(uv.getY(8) - 0.024414) < 1e-6, 'the top laid at the picture\'s quiet place');
  assert.equal(wallMat.metalness, 0); assert.equal(wallMat.roughness, ROUGH); assert.equal(wallMat.vertexColors, true);
  assert.equal(L.reqs.length, 1); assert.equal(L.reqs[0].url, 'tiles/brick.jpg');
  assert.equal(wallMat.map, null, 'no picture before it has come'); assert.ok(Math.abs(wallMat.color.r - QUIET_BRICK) < 1e-6 && wallMat.color.g === wallMat.color.r, 'the grey it reads at its quiet place meanwhile');
  const tex = new THREE.Texture(); L.reqs[0].done(tex);
  assert.equal(wallMat.map, tex); assert.deepEqual([wallMat.color.r, wallMat.color.g, wallMat.color.b], [1, 1, 1]);
  assert.equal(tex.colorSpace, THREE.SRGBColorSpace); assert.equal(tex.wrapS, THREE.RepeatWrapping); assert.equal(tex.wrapT, THREE.RepeatWrapping); assert.equal(tex.flipY, false);
  assert.equal(tex.anisotropy, 1, 'no anisotropic filtering');
});

test('the tiles fetched ahead with the match\'s files: the build finds them in hand; the arena going gives the graphics card\'s copies back and keeps them', async () => {
  const { townStyle, townTilesLoad, townTilesReady, townTilesRelease } = await fresh('ahead');
  const L = fakeLoader();
  const p = townTilesLoad(['brick', 'roof'], L);
  assert.deepEqual(L.reqs.map((r) => r.url), ['tiles/brick.jpg', 'tiles/roof.jpg']); assert.equal(townTilesReady(['brick', 'roof']), false);
  const brick = new THREE.Texture(), roof = new THREE.Texture(); L.reqs[0].done(brick); L.reqs[1].done(roof); await p;
  assert.equal(townTilesReady(['brick', 'roof']), true);
  const build = () => {   // (a wall of blocks and a spawn room's corrugated wall, as the builder makes them)
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x9aa3b0, roughness: 0.85 }), sheet = new THREE.MeshStandardMaterial({ color: 0xa68a55, roughness: 0.7, metalness: 0.4 });
    const a = new THREE.Mesh(new THREE.BoxGeometry(30, 8, 3), wallMat), b = new THREE.Mesh(new THREE.BoxGeometry(28, 12, 3), sheet);
    townStyle([a, b], { ...L, kinds: [[wallMat, 'brick'], [sheet, 'roof']] }); return [wallMat, sheet];
  };
  let [w, s] = build();
  assert.equal(w.map, brick, 'the picture at once: the warm frame under the loading screen draws the wall as play will');
  assert.equal(s.map, roof); assert.equal(s.metalness, 0); assert.equal(L.reqs.length, 2, 'nothing asked again');
  let gone = 0; brick.addEventListener('dispose', () => { gone += 1; }); roof.addEventListener('dispose', () => { gone += 1; });
  townTilesRelease();
  assert.equal(gone, 2, 'both copies on the graphics card given back'); assert.equal(townTilesReady(['brick', 'roof']), true, 'the pictures kept');
  [w, s] = build();
  assert.equal(w.map, brick); assert.equal(s.map, roof); assert.equal(L.reqs.length, 2, 'the next build wears them again, asking for nothing');
});

test('a file that fails: the loading screen goes on, the walls keep their grey, and the next build asks again', async () => {
  const { townStyle, townTilesLoad, townTilesReady } = await fresh('fail');
  const L = fakeLoader();
  const p = townTilesLoad(['brick'], L); L.reqs[0].fail(new Error('404')); await p;
  assert.equal(townTilesReady(['brick']), false);
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x9aa3b0, roughness: 0.85 });
  townStyle([new THREE.Mesh(new THREE.BoxGeometry(18, 8, 3), wallMat)], { ...L, kinds: [[wallMat, 'brick']] });
  assert.equal(wallMat.map, null); assert.ok(Math.abs(wallMat.color.r - QUIET_BRICK) < 1e-6, 'the grey of the picture\'s quiet place: nothing goes black');
  assert.equal(L.reqs.length, 2, 'asked again'); const tex = new THREE.Texture(); L.reqs[1].done(tex);
  assert.equal(wallMat.map, tex, 'and worn when it comes');
});

test('the floor in cast slabs a tile every 6 m, under its own tint; a piece that fades known by its look; the signs and lamps left; the rest the gradient alone', async () => {
  const { townStyle, tsRetone, TS_TILES } = await fresh('kinds');
  const L = fakeLoader();
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x4a525e, roughness: 0.95 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(220, 150), floorMat); floor.rotation.x = -Math.PI / 2;
  const sheet = new THREE.MeshStandardMaterial({ color: 0xa68a55, roughness: 0.7, metalness: 0.4 });
  const fading = new THREE.Mesh(new THREE.BoxGeometry(28, 12, 3), sheet.clone());   // (the fade's own clone, made before the style)
  const sign = new THREE.MeshStandardMaterial({ color: 0x6fdfff, emissive: 0x6fdfff, emissiveIntensity: 1.2, roughness: 0.4 });
  const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.4), sign);
  const duct = new THREE.MeshStandardMaterial({ color: 0x4a5260, roughness: 0.7, metalness: 0.3 });
  const ductMesh = new THREE.Mesh(new THREE.BoxGeometry(200, 1, 1.6), duct);
  const c = townStyle([floor, fading, signMesh, ductMesh], { ...L, floorTile: 'concrete', floorM: 6, kinds: [[floorMat, 'terrain'], [sheet, 'roof'], [sign, 'skip']] });
  assert.equal(c.terrain, 1); assert.equal(c.materials, 3, 'the floor, the fading clone, the duct');
  // the floor: laid level, 6 m (24 units) a tile, no gradient
  const fu = floor.geometry.attributes.uv, fp = new THREE.Vector3();
  for (let i = 0; i < 4; i += 1) { fp.fromBufferAttribute(floor.geometry.attributes.position, i).applyMatrix4(floor.matrixWorld); assert.ok(Math.abs(fu.getX(i) - fp.x / 24) < 1e-6 && Math.abs(fu.getY(i) - fp.z / 24) < 1e-6, `floor corner ${i}`); }
  assert.equal(floor.geometry.attributes.color, undefined); assert.equal(floorMat.vertexColors, false);
  const lin = tsRetone([0x4a / 255, 0x52 / 255, 0x5e / 255]).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  assert.ok(Math.abs(floorMat.color.r - lin[0]) < 1e-6 && Math.abs(floorMat.color.b - lin[2]) < 1e-6, 'its own tint, toned');
  const slab = L.reqs.find((r) => r.url === 'tiles/concrete.jpg'); slab.done(new THREE.Texture());
  assert.ok(Math.abs(floorMat.color.g - lin[1] / TS_TILES.concrete.mean) < 1e-6, 'divided by the picture\'s mean once it has come');
  // the fading clone: a corrugated sheet by its look
  assert.ok(fading.geometry.attributes.color); assert.ok(L.reqs.some((r) => r.url === 'tiles/roof.jpg')); assert.equal(fading.material.metalness, 0);
  // the sign: as it was
  assert.equal(signMesh.geometry.attributes.color, undefined); assert.equal(sign.vertexColors, false); assert.equal(sign.roughness, 0.4); assert.equal(sign.emissive.getHex(), 0x6fdfff);
  // the duct: the gradient alone, white under its corners, no picture asked for
  assert.ok(ductMesh.geometry.attributes.color); assert.equal(duct.vertexColors, true); assert.equal(duct.metalness, 0);
  assert.deepEqual([duct.color.r, duct.color.g, duct.color.b], [1, 1, 1]); assert.equal(duct.map, null);
  assert.equal(L.reqs.length, 2, 'the slabs and the sheet, no more');
});

test('the page: Flashpoint\'s builder hands its meshes over, the loading screen fetches the tiles, the arena going gives them back; the server knows none of it', () => {
  const main = read('client/src/main.js').toString('utf8');
  assert.match(main, /^import \{ townStyle, townTilesLoad, townTilesReady, townTilesRelease \} from '\.\/townstyle\.js';/m);
  const at = main.indexOf('function buildFlashpointArena() {'), end = main.indexOf('\n}\n', at), b = main.slice(at, end);
  assert.ok(at > 0 && end > at);
  assert.match(b, /^function buildFlashpointArena\(\) \{\n  const decorFrom = arenaDecor\.length;/, 'where its meshes begin, first of all');
  const call = b.indexOf('drawArenaInTownsManner(decorFrom, {'), edge = b.indexOf('addBoundaryIndicator(110, 75, 12);');
  assert.ok(call > 0 && edge > call, 'the style at its end, before the edge\'s invisible wall');
  assert.ok(b.lastIndexOf('arenaDecor.push(') < call, 'after every mesh it adds');
  const kinds = [...b.slice(call).matchAll(/\[(\w+), '(\w+)'\]/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(Object.fromEntries(kinds), { concreteFloor: 'terrain', concreteFloorAlt: 'terrain', concreteWall: 'brick', corrugated: 'roof', corrugatedRust: 'roof',
    subStationMat: 'steel', platformDeck: 'steel', platformEdge: 'steel', containerRedMat: 'paint', containerBlueMat: 'paint', containerRustMat: 'paint',
    crateMat: 'wood', woodPanel: 'wood', exitSign: 'skip', lampGlow: 'skip' });
  for (const [name] of kinds) assert.match(b, new RegExp(`const ${name} = new THREE\\.MeshStandardMaterial\\(`), `${name} is the builder's own material`);
  const load = main.slice(main.indexOf('function matchLoadBegin(spec) {'), main.indexOf('rec.all = Promise.all(waits);'));
  assert.match(load, /const tiles = MAP_TILES\[spec\.mapKey\];\n  if \(tiles\) add\(W\.tiles, townTilesLoad\(tiles, TOWN_TILE_LOAD\), \(\) => townTilesReady\(tiles\)\);/, 'the match waits for them, online and offline alike');
  assert.match(main, /weights: \{[^}]*tiles: 0\.6 \}/);
  const clear = main.slice(main.indexOf('function clearArenaDecor() {'), main.indexOf('function addBlockingBox('));
  assert.ok(clear.indexOf('townTilesRelease();') > clear.indexOf('while (arenaDecor.length)'), 'given back with the arena, after its materials');
  assert.match(main, /function drawArenaInTownsManner\(from, opts\) \{ return townStyle\(arenaDecor\.slice\(from\), \{ \.\.\.TOWN_TILE_LOAD, \.\.\.opts \}\); \}/, 'the helper hands the builder\'s meshes to the module with the tiles\' loader');
  assert.match(main, /const TOWN_TILE_LOAD = \{ load: \(url, done, fail\) => _unitTexLoader\.load\(url, done, undefined, fail\), base: `\$\{import\.meta\.env\.BASE_URL\}maps\/tiles\/` \};/);
  // the server and the shared sim: no word of the module or the pictures
  const files = []; const walk = (d) => { for (const f of readdirSync(new URL(d, ROOT))) { const p = d + f; if (statSync(new URL(p, ROOT)).isDirectory()) walk(p + '/'); else if (/\.(js|mjs|json)$/.test(f)) files.push(p); } };
  walk('server/src/'); walk('shared/src/');
  assert.ok(files.length > 10);
  for (const p of files) { const s = read(p).toString('utf8'); assert.ok(!s.includes('townstyle') && !s.includes('range_look') && !s.includes('maps/tiles'), `${p}`); }
});
