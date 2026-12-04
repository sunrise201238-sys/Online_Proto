// townstyle.js — A MAP BUILT BY CODE, DRAWN IN TOWN'S MANNER (b1105px on the PT site, b1105py in the game; user 2026-12-04:
// "Do the visual texturing to map Flashpoint. PT first.", then of the sample: "Yes, update Flashpoint to 1.0.3 (online and offline).").
//
// Camp's and CQB's models were retextured in Town's manner by a tool over their files (b1105pn to b1105ps, docs/history/1.0.2.md):
// every colour brought toward Town's tones and made a GRADIENT — light at a thing's top, dark at its foot, a face that looks up
// lighter still — written into each corner's colour; a TILE PICTURE of its own for each kind of thing (a wall of blocks, a
// corrugated sheet, riveted plates, painted metal, planks), worn by the kind's large faces and multiplying the corner's colour;
// and the ground under a tile of its own, tinted. A concept map has no file to rework: its boxes are made by code at each build.
// So the same rules are applied here to its meshes, once, as they are built: the same numbers, the same pictures, the same
// material values (no metal, Camp's roughness). The pictures are the tool's own drawings (b1105po: drawn by code, none of them
// the bought scene's), the very ones Camp's model wears, served as files: client/public/maps/tiles/<name>.jpg.
//
// Nothing of the game's rules knows of it: no box, floor or route changes, and the server never sees a picture.
//
// THE PICTURES AND THE LOADING SCREEN: a map's tiles are fetched with the match's other files (townTilesLoad, waited for by
// matchLoadBegin in main.js), so its builder finds them in hand and the match's warm frame under the loading screen compiles
// their shader and sends them to the graphics card: none of it is left to the first seconds of play (A MATCH'S WEIGHT). Built
// without them (a file that failed), its materials show the grey their picture reads at its quiet place, and take the picture
// if it comes later. The arena going (clearArenaDecor) gives back their copies on the graphics card (townTilesRelease, as ONE
// MAP IN HAND lets every other map go); the pictures stay in hand for the session, sent again by the next warm frame that
// draws them.
//
// usage, at the end of a map's builder:
//   townStyle(meshes, { load: (url, done, fail) => textureLoader.load(url, done, undefined, fail), base, kinds: [[material, kind], ...] })
//   kind: 'terrain' (a floor: the tile `floorTile` under the material's own colour, no gradient), a tile's name (its kind's large
//   faces wear it), 'plain' (the gradient alone; every material not named), 'skip' (left as it is: a lamp, a sign).
//   A material cloned from a named one (a piece that fades) is known by its look: the same colour, roughness, metal and glow.

const T_MID = 0.42;                                     // the colour itself stands this far along its strip (0 the light end, 1 the dark)
const SPAN_PER_M = 0.07, SPAN_MIN = 0.10, SPAN_MAX = 0.46;   // a part's foot-to-top reach on its strip: 0.07 a metre of its height, within these
const UP_LIGHTER = 0.10, DOWN_DARKER = 0.12;            // a face that looks up is this much lighter, one that looks down this much darker
const RAMP_L = 0.36, RAMP_C = 0.45, RAMP_H = 14.0;     // a strip: lightness from end to end (OKLab), chroma fuller toward the light end, hue toward yellow
const UNIT = 4;                                         // arena units a metre
const ROUGHNESS = 0.5527864098548889;                   // Camp's and CQB's materials: no metal, this roughness
const RAMP_N = 64;

// the tiles, as Camp's model wears them: the metres one covers across and down, the least face (m²) that wears it, and the place
// in it that reads its middle grey (a face too small for the pattern is laid there: plain) with its value in linear light;
// `mean`: its mean in linear light (a floor's tint is divided by it). One entry for each file in client/public/maps/tiles/.
export const TS_TILES = {
  brick:    { m: [2.4, 2.4], minFace: 6.0, quiet: [0.012695, 0.024414], quietLin: 0.887923, mean: 0.891447 },   // a wall of blocks
  roof:     { m: [2.0, 4.0], minFace: 6.0, quiet: [0.905273, 0.393555], quietLin: 0.838799, mean: 0.844585 },   // a corrugated sheet, its ridges upright
  steel:    { m: [3.6, 3.6], minFace: 4.0, quiet: [0.444336, 0.014648], quietLin: 0.896269, mean: 0.894502 },   // riveted plates
  concrete: { m: [4.0, 4.0], minFace: 5.0, quiet: [0.333008, 0.020508], quietLin: 0.887923, mean: 0.89178 },    // cast slabs
  paint:    { m: [3.0, 3.0], minFace: 3.5, quiet: [0.325195, 0.000977], quietLin: 0.921582, mean: 0.92143 },    // painted metal
  wood:     { m: [1.6, 1.6], minFace: 1.5, quiet: [0.03418, 0.168945],  quietLin: 0.871367, mean: 0.876525 },   // planks
  canvas:   { m: [3.0, 3.0], minFace: 4.0, quiet: [0.268555, 0.000977], quietLin: 0.904661, mean: 0.906465 },   // hanging cloth: soft folds, sewn seams
  sand:     { m: [2.0, 2.0], minFace: 2.0, quiet: [0.870117, 0.000977], quietLin: 0.938686, mean: 0.939987 },   // grains and a few pebbles
  grass:    { m: [12, 12],   minFace: 2.0, quiet: [0.809082, 0.034668], quietLin: 0.799103, mean: 0.80185 },    // a ground of grass: soft facets (1024 px)
  earth:    { m: [12, 12],   minFace: 2.0, quiet: [0.190918, 0.17627],  quietLin: 0.783538, mean: 0.782381 }    // a ground of earth: facets and joints (1024 px)
};

// ---- colour: sRGB and OKLab / OKLCH (Björn Ottosson's), as the tool's
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLin = (c) => { c = Math.max(0, c); return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055; };
function linToLab(r, g, b) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
}
function labToLin(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
}
function toLch(rgb) { const [L, a, b] = linToLab(toLin(rgb[0]), toLin(rgb[1]), toLin(rgb[2])); return [L, Math.hypot(a, b), ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360]; }
function lchLin(L, C, h) { const r = (h * Math.PI) / 180; return labToLin(L, C * Math.cos(r), C * Math.sin(r)); }
const inGamut = (v) => v.every((c) => c >= -1e-4 && c <= 1 + 1e-4);
// the colour with its chroma brought down until sRGB has it (lightness and hue kept), in linear light
function lchToLinGamut(L, C, h) {
  if (inGamut(lchLin(L, C, h))) return lchLin(L, C, h).map((c) => Math.min(1, Math.max(0, c)));
  let lo = 0, hi = C;
  for (let k = 0; k < 24; k += 1) { const mid = (lo + hi) / 2; if (inGamut(lchLin(L, mid, h))) lo = mid; else hi = mid; }
  return lchLin(L, lo, h).map((c) => Math.min(1, Math.max(0, c)));
}
const linToSrgb = (v) => v.map(fromLin);

// THE TONES, brought toward Town's (the tool's retone): greens yellower and duller, pink beiges toward sand, reds toward brick,
// warm hues toward yellow, near whites off-white, everything else a tenth duller. sRGB 0..1 in and out.
export function tsRetone(rgb) {
  let [L, C, h] = toLch(rgb);
  if (C > 0.05 && h >= 105 && h <= 165) { h = Math.max(118, h - 11); C *= 0.72; L -= 0.015; }
  else if (C < 0.11 && h >= 15 && h <= 58 && L > 0.72) { h += 24; C *= 0.72; L -= 0.03; }
  else if (C >= 0.10 && (h <= 38 || h >= 350)) { h = (h + 12) % 360; C *= 0.86; L -= 0.07; }
  else if (C > 0.03 && h >= 25 && h <= 62) { h += 14; C *= 0.88; }
  else if (L > 0.90 && C < 0.03) { L = 0.90 + (L - 0.90) * 0.4; C = Math.max(C, 0.008); if (C <= 0.0081) h = 85; }
  else C *= 0.90;
  return linToSrgb(lchToLinGamut(L, C, h));
}
// A STRIP: the colour at T_MID, lighter, fuller and yellower toward 0, darker, duller and cooler toward 1 — as a table in linear light
export function tsRamp(rgb, n = RAMP_N) {
  const [L, C, h] = toLch(rgb); const dirn = ((95 - h + 540) % 360) - 180 >= 0 ? 1 : -1; const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) {
    const d = T_MID - i / (n - 1);
    const v = lchToLinGamut(Math.min(0.975, Math.max(0.10, L + RAMP_L * d)), Math.max(0, C * (1 + RAMP_C * d)), (h + dirn * RAMP_H * d + 360) % 360);
    out[i * 3] = v[0]; out[i * 3 + 1] = v[1]; out[i * 3 + 2] = v[2];
  }
  return out;
}
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const hexRgb = (hex) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];

// ---- the tiles: each fetched once a session and handed to whatever waits for it — null when its file failed, and then the
// entry goes, so that the next build or the next match asks again
const TILES = {};   // name -> { tex, waiting }
function tile(name, opts, onReady) {
  let t = TILES[name];
  if (!t) {
    t = TILES[name] = { tex: null, waiting: [] };
    const settle = (tex) => { if (tex) t.tex = tex; else delete TILES[name]; const w = t.waiting; t.waiting = []; for (const f of w) f(tex); };
    opts.load((opts.base ?? './maps/tiles/') + name + '.jpg', (tex) => {
      // ('srgb': SRGBColorSpace; 1000: RepeatWrapping; laid as the model's pictures are, top row first; no anisotropic filtering, as
      //  the models' pictures have none: at 4 it cost the test machine 29% of its frames on this map, against 18% without)
      tex.colorSpace = 'srgb'; tex.wrapS = tex.wrapT = 1000; tex.flipY = false; tex.needsUpdate = true;
      settle(tex);
    }, () => settle(null));
  }
  if (t.tex) onReady(t.tex); else t.waiting.push(onReady);
}
// the tiles a map will wear, fetched ahead: a promise settled when each has come or failed (for the loading screen to wait on)
export function townTilesLoad(names, opts) { return Promise.all(names.map((n) => new Promise((res) => tile(n, opts, res)))); }
// … and whether they are all in hand now
export function townTilesReady(names) { return names.every((n) => !!TILES[n]?.tex); }
// the tiles' copies on the graphics card given back; the pictures kept, and sent again by the next frame that draws them
export function townTilesRelease() { for (const t of Object.values(TILES)) t.tex?.dispose(); }

// a face's own plane, for laying a picture on it: the distances across it (level) and down it (plumb, or down its slope), in arena units
function layAcrossDown(x, y, z, nx, ny, nz) {
  if (Math.abs(ny) > 0.96) return [x, z];                                   // (a level face: the map's x and z)
  const l = Math.hypot(nz, nx) || 1, ax = nz / l, az = -nx / l, across = x * ax + z * az;
  if (Math.abs(ny) < 0.05) return [across, -y];                              // (an upright face: courses run level from wall to wall)
  const bx = ny * az, by = nz * ax - nx * az, bz = -ny * ax; return [across, -(x * bx + y * by + z * bz)];   // (a sloped face: down its slope)
}

const lookOf = (mt) => [mt.color?.getHex?.('srgb'), mt.roughness, mt.metalness, mt.emissive?.getHex?.('srgb') ?? 0].join('/');

// THE STYLE, applied to a map's meshes as they were built. Returns a few numbers for a check.
export function townStyle(meshes, opts) {
  const byMat = new Map(), byLook = new Map();
  for (const [mt, kind] of opts.kinds ?? []) { byMat.set(mt, kind); byLook.set(lookOf(mt), kind); }
  // (a material named by nobody is drawn with the gradient alone — unless it is not a lit standard material, wears a picture of its own
  //  (a sign's lettering, a pad's ring), glows, or is seen through (a glass, water): those are left as they are. A piece that fades is
  //  made see-through by the fade itself (registerWallFade), so its own word is asked: `fadeBox.ownTransparent`.)
  const kindOf = (mt, mesh) => {
    const k = byMat.get(mt) ?? byLook.get(lookOf(mt)); if (k) return k;
    const seeThrough = (mesh.userData?.fadeBox ? mesh.userData.fadeBox.ownTransparent : mt.transparent) || mt.opacity < 1;
    const glows = (mt.emissive?.getHex?.() ?? 0) !== 0 && (mt.emissiveIntensity ?? 1) > 0;
    return !mt.isMeshStandardMaterial || mt.map || glows || seeThrough ? 'skip' : 'plain';
  };
  const floorTile = opts.floorTile ?? 'concrete', floorM = opts.floorM ?? TS_TILES[floorTile].m[0];
  // a floor's kind: 'terrain' (the map's floorTile at floorM), 'terrain:<tile>' (that tile at its own size) or 'terrain:<tile>:<metres>'
  const terrainOf = (kind) => {
    if (kind === 'terrain') return { tile: floorTile, m: floorM };
    if (!kind.startsWith('terrain:')) return null;
    const [, tile, m] = kind.split(':'); return { tile, m: m ? Number(m) : TS_TILES[tile].m[0] };
  };
  const ramps = new Map();   // a material's base colour (sRGB hex) -> its toned strip
  const rampOf = (hex) => { let r = ramps.get(hex); if (!r) { r = tsRamp(tsRetone(hexRgb(hex))); ramps.set(hex, r); } return r; };
  const mats = new Map();   // material -> { kind, base }
  const count = { meshes: 0, corners: 0, patterned: 0, plainFaces: 0, terrain: 0 };
  const e = new Float64Array(16);
  for (const mesh of meshes) {
    const mt = mesh.material, geo = mesh.geometry;
    if (!mt || Array.isArray(mt) || !geo?.attributes?.position || !mesh.visible) continue;
    const kind = kindOf(mt, mesh); if (kind === 'skip') continue;
    if (!mats.has(mt)) mats.set(mt, { kind, base: mt.color.getHex('srgb') });
    const base = mats.get(mt).base;
    mesh.updateMatrixWorld(true); e.set(mesh.matrixWorld.elements);
    const pos = geo.attributes.position, nor = geo.attributes.normal, n = pos.count;
    const wp = new Float64Array(n * 3), wn = new Float64Array(n * 3); let minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < n; i += 1) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      wp[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; wp[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; wp[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      if (wp[i * 3 + 1] < minY) minY = wp[i * 3 + 1]; if (wp[i * 3 + 1] > maxY) maxY = wp[i * 3 + 1];
      const a = nor ? nor.getX(i) : 0, b = nor ? nor.getY(i) : 1, c = nor ? nor.getZ(i) : 0;   // (a rotation and no scale: the normals turn with the same matrix)
      let nx = e[0] * a + e[4] * b + e[8] * c, ny = e[1] * a + e[5] * b + e[9] * c, nz = e[2] * a + e[6] * b + e[10] * c; const l = Math.hypot(nx, ny, nz) || 1;
      wn[i * 3] = nx / l; wn[i * 3 + 1] = ny / l; wn[i * 3 + 2] = nz / l;
    }
    count.meshes += 1; count.corners += n;
    const uv = geo.attributes.uv; if (!uv) continue;
    const ground = terrainOf(kind);
    if (ground) {   // a floor: its tile laid level (a box's sides by their own planes), under the material's own tint; no gradient
      for (let i = 0; i < n; i += 1) {
        const [a, d] = layAcrossDown(wp[i * 3], wp[i * 3 + 1], wp[i * 3 + 2], wn[i * 3], wn[i * 3 + 1], wn[i * 3 + 2]);
        uv.setXY(i, a / (ground.m * UNIT), d / (ground.m * UNIT));
      }
      uv.needsUpdate = true; count.terrain += 1; continue;
    }
    const T = TS_TILES[kind] ?? null, quietLin = T ? T.quietLin : 1;
    // the part's height (the mesh: a box, a drum, a panel), and each corner's place on its strip
    const H = maxY - minY, Hm = H / UNIT, span = Math.min(SPAN_MAX, Math.max(SPAN_MIN, SPAN_PER_M * Hm)), ramp = rampOf(base);
    const col = new Float32Array(n * 3);
    // a face's area (m²) by the geometry's own measures: the rule of size — only a large face wears the pattern
    const p = geo.parameters ?? {}, type = geo.type;
    const faceArea = (i) => {
      const a = nor ? Math.abs(nor.getX(i)) : 0, b = nor ? Math.abs(nor.getY(i)) : 1;
      if (type === 'BoxGeometry') return (a > 0.5 ? p.height * p.depth : b > 0.5 ? p.width * p.depth : p.width * p.height) / (UNIT * UNIT);
      if (type === 'PlaneGeometry') return (p.width * p.height) / (UNIT * UNIT);
      if (type === 'CylinderGeometry') { const r = ((p.radiusTop ?? 1) + (p.radiusBottom ?? 1)) / 2; return (b > 0.5 ? Math.PI * r * r : 2 * Math.PI * r * p.height) / (UNIT * UNIT); }
      return 0;
    };
    // (a box's other upright faces ride its largest face's pattern when they are half a square metre or more: a wall's end shows
    //  its blocks, courses level with its sides; a container's end its paint; a thin panel's edge stays plain)
    let most = 0; for (let i = 0; i < n; i += 1) most = Math.max(most, faceArea(i));
    const meshWears = !!T && most >= T.minFace;
    for (let i = 0; i < n; i += 1) {
      const y = wp[i * 3 + 1], nx = wn[i * 3], ny = wn[i * 3 + 1], nz = wn[i * 3 + 2];
      const hrel = Hm > 0.05 ? (y - minY) / H : 0.5;
      const t = Math.min(0.98, Math.max(0.02, T_MID + span * (0.5 - hrel) - UP_LIGHTER * smooth(0.5, 0.9, ny) + DOWN_DARKER * smooth(0.3, 0.8, -ny)));
      const f = t * (RAMP_N - 1), i0 = Math.min(RAMP_N - 2, Math.floor(f)), fr = f - i0;
      let r = (ramp[i0 * 3] * (1 - fr) + ramp[i0 * 3 + 3] * fr) / quietLin, g = (ramp[i0 * 3 + 1] * (1 - fr) + ramp[i0 * 3 + 4] * fr) / quietLin, b = (ramp[i0 * 3 + 2] * (1 - fr) + ramp[i0 * 3 + 5] * fr) / quietLin;
      const over = Math.max(r, g, b); if (over > 1) { r /= over; g /= over; b /= over; }   // (a colour too light for its picture is held at its lightest, its hue kept)
      col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b;
      const area = faceArea(i);
      if (T && (area >= T.minFace || (meshWears && Math.abs(ny) < 0.05 && area >= 0.5))) {   // laid by the face's own plane: level across it, plumb down it
        const [across, down] = layAcrossDown(wp[i * 3], y, wp[i * 3 + 2], nx, ny, nz);
        uv.setXY(i, across / (T.m[0] * UNIT), down / (T.m[1] * UNIT)); count.patterned += 1;
      } else { uv.setXY(i, T ? T.quiet[0] : 0.5, T ? T.quiet[1] : 0.5); count.plainFaces += 1; }
    }
    geo.setAttribute('color', new pos.constructor(col, 3)); uv.needsUpdate = true;
  }
  // the materials: no metal, Camp's roughness, the corner's colour; a pattern's picture once it is in hand (until then the grey it
  // reads at its quiet place, so nothing changes in brightness when it comes)
  for (const [mt, { kind, base }] of mats) {
    mt.metalness = 0; mt.roughness = ROUGHNESS;
    const ground = terrainOf(kind);
    if (ground) {
      const lin = tsRetone(hexRgb(base)).map(toLin); const T = TS_TILES[ground.tile];
      mt.color.setRGB(lin[0], lin[1], lin[2]); mt.needsUpdate = true;
      tile(ground.tile, opts, (tex) => { if (!tex) return; mt.map = tex; mt.color.setRGB(lin[0] / T.mean, lin[1] / T.mean, lin[2] / T.mean); mt.needsUpdate = true; });
      continue;
    }
    mt.vertexColors = true; const T = TS_TILES[kind];
    if (T) { mt.color.setRGB(T.quietLin, T.quietLin, T.quietLin); tile(kind, opts, (tex) => { if (!tex) return; mt.map = tex; mt.color.setRGB(1, 1, 1); mt.needsUpdate = true; }); }
    else mt.color.setRGB(1, 1, 1);
    mt.needsUpdate = true;
  }
  count.materials = mats.size; return count;
}
