// Kept in the repository since 2026-12-04 (shared/tools/maps/rework/README.md); written in the session of Town's rework, b1105pt, and what follows is as it was written there.
// town_reach.mjs — THE BOXES NOTHING CAN TOUCH, LEFT OUT (the Town rework, user 2026-12-04: "Rework Town cboxes. PT first.").
// Outside the project: the session's tool. A reading of the model's triangles keeps a wall's inner face, a window bay seen
// through its glass, a floor inside a shut house: boxes and floors in rooms no body and no round can get to. CQB's and Camp's
// boxes were made from the things as they are seen from outside; this takes Town's there.
//   THE OPEN AIR   the map as cells of CELL units: a cell is shut where a box stands in it (a rail that rounds pass is not shut),
//                  where a floor or a slope lies in it, and under the street where no floor lies lower. The open air is every
//                  cell joined, face to face, to the sky over the map.
//   KEPT           a box with the open air in a cell beside it or in it; a floor or a slope with the open air over it.
// Whatever is shut in on every side — by walls, a roof and the ground — goes. A crack a cell wide lets the air in, so the rule
// errs toward keeping: nothing a body or a round reaches is taken.
// usage: node town_reach.mjs <in data.json> <out data.json>     env CELL=1 (units) TOPY= (the sky's height, default the tallest box + 6)
import fs from 'node:fs';
const [inF, outF] = process.argv.slice(2); const D = JSON.parse(fs.readFileSync(inF, 'utf8')); const CELL = Number(process.env.CELL ?? 1);
const O = D.obstacles, S = D.surfaces; const real = O.filter((o) => o.maxY < 90);
const X0 = Math.min(...real.map((o) => o.minX), ...S.map((s) => s.minX)) - 6, X1 = Math.max(...real.map((o) => o.maxX), ...S.map((s) => s.maxX)) + 6;
const Z0 = Math.min(...real.map((o) => o.minZ), ...S.map((s) => s.minZ)) - 6, Z1 = Math.max(...real.map((o) => o.maxZ), ...S.map((s) => s.maxZ)) + 6;
const hOf = (s, x, z) => (s.type === 'plane' ? s.y0 + s.gx * (x - s.minX) + s.gz * (z - s.minZ) : s.top);
const lowest = Math.min(0, ...S.map((s) => (s.type === 'plane' ? Math.min(hOf(s, s.minX, s.minZ), hOf(s, s.maxX, s.minZ), hOf(s, s.minX, s.maxZ), hOf(s, s.maxX, s.maxZ)) : s.top)), ...real.map((o) => o.minY));
const Y0 = Math.floor(lowest) - 3, Y1 = Number(process.env.TOPY ?? Math.max(...real.map((o) => o.maxY)) + 6);
const nx = Math.ceil((X1 - X0) / CELL), nz = Math.ceil((Z1 - Z0) / CELL), ny = Math.ceil((Y1 - Y0) / CELL); const N = nx * ny * nz;
const shut = new Uint8Array(N); const at = (i, j, k) => (j * nz + k) * nx + i;
const ci = (x) => Math.min(nx - 1, Math.max(0, Math.floor((x - X0) / CELL))), ck = (z) => Math.min(nz - 1, Math.max(0, Math.floor((z - Z0) / CELL))), cj = (y) => Math.min(ny - 1, Math.max(0, Math.floor((y - Y0) / CELL)));
// (the ground: under the street a cell is shut unless a floor lies lower in its column)
const gmin = new Float32Array(nx * nz).fill(0);
for (const s of S) { const i0 = ci(s.minX), i1 = ci(s.maxX - 1e-6), k0 = ck(s.minZ), k1 = ck(s.maxZ - 1e-6);
  for (let k = k0; k <= k1; k += 1) for (let i = i0; i <= i1; i += 1) { const x = Math.min(s.maxX, Math.max(s.minX, X0 + (i + 0.5) * CELL)), z = Math.min(s.maxZ, Math.max(s.minZ, Z0 + (k + 0.5) * CELL)); const h = hOf(s, x, z); if (h < gmin[k * nx + i]) gmin[k * nx + i] = h; } }
for (let k = 0; k < nz; k += 1) for (let i = 0; i < nx; i += 1) { const top = cj(gmin[k * nx + i] - 1e-6); for (let j = 0; j < top; j += 1) shut[at(i, j, k)] = 1; if (gmin[k * nx + i] >= -1e-6) shut[at(i, cj(-1e-6), k)] = 1; }
// (boxes; then floors and slopes as sheets a cell thick, a slope's sheet two cells so that it holds along its rise)
for (const o of real) { if (o.noProjectile) continue; const i0 = ci(o.minX + 1e-6), i1 = ci(o.maxX - 1e-6), j0 = cj(o.minY + 1e-6), j1 = cj(o.maxY - 1e-6), k0 = ck(o.minZ + 1e-6), k1 = ck(o.maxZ - 1e-6);
  for (let j = j0; j <= j1; j += 1) for (let k = k0; k <= k1; k += 1) shut.fill(1, at(i0, j, k), at(i1, j, k) + 1); }
for (const s of S) { const i0 = ci(s.minX), i1 = ci(s.maxX - 1e-6), k0 = ck(s.minZ), k1 = ck(s.maxZ - 1e-6);
  for (let k = k0; k <= k1; k += 1) for (let i = i0; i <= i1; i += 1) { const x = Math.min(s.maxX, Math.max(s.minX, X0 + (i + 0.5) * CELL)), z = Math.min(s.maxZ, Math.max(s.minZ, Z0 + (k + 0.5) * CELL)); const h = hOf(s, x, z); const j = cj(h - 1e-6); shut[at(i, j, k)] = 1; if (s.type === 'plane' && j > 0) shut[at(i, j - 1, k)] = 1; } }
// (the open air, from the sky down)
const air = new Uint8Array(N); const stack = new Int32Array(N); let sp = 0;
const PROBE = process.env.PROBE ? process.env.PROBE.split(';').map((t) => t.split(',').map(Number)) : null; const par = PROBE ? new Int32Array(N).fill(-1) : null;
for (let k = 0; k < nz; k += 1) for (let i = 0; i < nx; i += 1) { const a = at(i, ny - 1, k); if (!shut[a]) { air[a] = 1; stack[sp++] = a; } }
const sx = 1, sz = nx, sy = nx * nz;
while (sp) { const a = stack[--sp]; const i = a % nx, k = Math.floor(a / nx) % nz, j = Math.floor(a / sy);
  if (i > 0 && !shut[a - sx] && !air[a - sx]) { air[a - sx] = 1; stack[sp++] = a - sx; if (par) par[a - sx] = a; } if (i < nx - 1 && !shut[a + sx] && !air[a + sx]) { air[a + sx] = 1; stack[sp++] = a + sx; if (par) par[a + sx] = a; }
  if (k > 0 && !shut[a - sz] && !air[a - sz]) { air[a - sz] = 1; stack[sp++] = a - sz; if (par) par[a - sz] = a; } if (k < nz - 1 && !shut[a + sz] && !air[a + sz]) { air[a + sz] = 1; stack[sp++] = a + sz; if (par) par[a + sz] = a; }
  if (j > 0 && !shut[a - sy] && !air[a - sy]) { air[a - sy] = 1; stack[sp++] = a - sy; if (par) par[a - sy] = a; } if (j < ny - 1 && !shut[a + sy] && !air[a + sy]) { air[a + sy] = 1; stack[sp++] = a + sy; if (par) par[a + sy] = a; } }
if (PROBE) for (const [px, py, pz] of PROBE) { let a = at(ci(px), cj(py), ck(pz)); console.log(`probe ${px},${py},${pz}: ${shut[a] ? 'shut' : air[a] ? 'open air' : 'shut in'}`); if (air[a]) { const path = []; while (a >= 0 && path.length < 100000) { path.push(a); a = par[a]; } const pos = (b) => `${(X0 + (b % nx + 0.5) * CELL).toFixed(0)},${(Y0 + (Math.floor(b / sy) + 0.5) * CELL).toFixed(0)},${(Z0 + (Math.floor(b / nx) % nz + 0.5) * CELL).toFixed(0)}`; const step = Math.max(1, Math.floor(path.length / 24)); console.log('  the way in from the sky (x,y,z):', path.filter((_, q) => q % step === 0 || q === path.length - 1).reverse().map(pos).join(' > ')); } }
let airCells = 0, shutCells = 0; for (let a = 0; a < N; a += 1) { airCells += air[a]; shutCells += shut[a]; }
// (kept: a box with the open air beside it; a floor with the open air over it)
const touches = (x0, x1, y0, y1, z0, z1) => { const i0 = Math.max(0, ci(x0 + 1e-6) - 1), i1 = Math.min(nx - 1, ci(x1 - 1e-6) + 1), j0 = Math.max(0, cj(y0 + 1e-6) - 1), j1 = Math.min(ny - 1, cj(y1 - 1e-6) + 1), k0 = Math.max(0, ck(z0 + 1e-6) - 1), k1 = Math.min(nz - 1, ck(z1 - 1e-6) + 1);
  for (let j = j0; j <= j1; j += 1) for (let k = k0; k <= k1; k += 1) { const b = at(0, j, k); for (let i = i0; i <= i1; i += 1) if (air[b + i]) return true; } return false; };
const keptO = [], goneO = []; for (const o of O) { if (o.maxY >= 90 || o.noProjectile || touches(o.minX, o.maxX, o.minY, o.maxY, o.minZ, o.maxZ)) keptO.push(o); else goneO.push(o); }
const keptS = [], goneS = []; for (const s of S) { const hs = s.type === 'plane' ? [hOf(s, s.minX, s.minZ), hOf(s, s.maxX, s.minZ), hOf(s, s.minX, s.maxZ), hOf(s, s.maxX, s.maxZ)] : [s.top]; const lo = Math.min(...hs), hi = Math.max(...hs);
  if (touches(s.minX, s.maxX, lo, hi + 2 * CELL, s.minZ, s.maxZ)) keptS.push(s); else goneS.push(s); }
// (AUDIT=<another data.json>: that data's boxes laid on THIS data's open air — the cells of open air whose middle a box of the
//  other holds are room the other shuts that this one leaves open: a box standing out into the air. Worst first, model metres.)
if (process.env.AUDIT) { const B = JSON.parse(fs.readFileSync(process.env.AUDIT, 'utf8')); const [acx, acz, agr, asc] = (process.env.AUDIT_AT ?? '0,0,0,1').split(',').map(Number); const rows = []; let total = 0;
  for (const o of B.obstacles) { if (o.maxY >= 90 || o.noProjectile) continue; const i0 = ci(o.minX + CELL * 0.5), i1 = ci(o.maxX - CELL * 0.5), j0 = cj(o.minY + CELL * 0.5), j1 = cj(o.maxY - CELL * 0.5), k0 = ck(o.minZ + CELL * 0.5), k1 = ck(o.maxZ - CELL * 0.5); let n = 0; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let j = j0; j <= j1; j += 1) for (let k = k0; k <= k1; k += 1) for (let i = i0; i <= i1; i += 1) { const x = X0 + (i + 0.5) * CELL, y = Y0 + (j + 0.5) * CELL, z = Z0 + (k + 0.5) * CELL; if (x < o.minX || x > o.maxX || y < o.minY || y > o.maxY || z < o.minZ || z > o.maxZ) continue; if (air[at(i, j, k)]) { n += 1; if (x < lo[0]) lo[0] = x; if (x > hi[0]) hi[0] = x; if (y < lo[1]) lo[1] = y; if (y > hi[1]) hi[1] = y; if (z < lo[2]) lo[2] = z; if (z > hi[2]) hi[2] = z; } }
    if (n) { rows.push({ o, n, lo, hi }); total += n; } }
  rows.sort((a, b) => b.n - a.n); const m = (u, c) => (u / asc + c).toFixed(1); const cell3 = (CELL / asc) ** 3;
  console.log(`audit: ${rows.length} boxes of the other data stand in this data's open air, ${(total * cell3).toFixed(1)} m3 in all (cells of ${(CELL / asc * 100).toFixed(0)} cm); the largest:`);
  for (const r of rows.slice(0, Number(process.env.AUDIT_ROWS ?? 24))) { const o = r.o; console.log(`  ${(r.n * cell3).toFixed(2)} m3 | the box x ${m(o.minX, acx)}..${m(o.maxX, acx)} z ${m(o.minZ, acz)}..${m(o.maxZ, acz)} y ${(o.minY / asc + agr).toFixed(2)}..${(o.maxY / asc + agr).toFixed(2)} | in the air x ${m(r.lo[0], acx)}..${m(r.hi[0], acx)} z ${m(r.lo[2], acz)}..${m(r.hi[2], acz)} y ${(r.lo[1] / asc + agr).toFixed(2)}..${(r.hi[1] / asc + agr).toFixed(2)}`); }
  if (process.env.AUDIT_OUT) fs.writeFileSync(process.env.AUDIT_OUT, JSON.stringify(rows.map((r) => ({ box: r.o, cells: r.n, lo: r.lo, hi: r.hi })))); }
// (FLOORS=<another data.json>: THIS data's floors that have the open air over them, asked point by point of the other data — a
//  floor a body could stand on here that the other data has not within FTOL units of its height. Clustered, model metres.)
if (process.env.FLOORS) { const B = JSON.parse(fs.readFileSync(process.env.FLOORS, 'utf8')); const [acx, acz, agr, asc] = (process.env.AUDIT_AT ?? '0,0,0,1').split(',').map(Number); const FTOL = Number(process.env.FTOL ?? 0.25), STEP = 0.5;
  const HCc = 8; const hb = new Map(); for (const q of B.surfaces) for (let c = Math.floor(q.minX / HCc); c <= Math.floor(q.maxX / HCc); c += 1) for (let r = Math.floor(q.minZ / HCc); r <= Math.floor(q.maxZ / HCc); r += 1) { const k = c + '|' + r; let a = hb.get(k); if (!a) hb.set(k, a = []); a.push(q); }
  const has = (x, z, h) => { for (const q of hb.get(Math.floor(x / HCc) + '|' + Math.floor(z / HCc)) ?? []) if (x >= q.minX && x <= q.maxX && z >= q.minZ && z <= q.maxZ && Math.abs(hOf(q, x, z) - h) <= FTOL) return true; return false; };
  const m = new Map(); let lost = 0, asked = 0;
  for (const q of S) { for (let z = Math.ceil(q.minZ / STEP) * STEP; z <= q.maxZ; z += STEP) for (let x = Math.ceil(q.minX / STEP) * STEP; x <= q.maxX; x += STEP) { const h = hOf(q, x, z); const a1 = at(ci(x), cj(h + 0.6), ck(z)), a2 = at(ci(x), cj(h + 1.6), ck(z)); if (!air[a1] && !air[a2]) continue; asked += 1; if (has(x, z, h)) continue; lost += 1;
      const k = Math.floor(x / 16) + '|' + Math.floor(z / 16); let c = m.get(k); if (!c) m.set(k, c = { n: 0, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, h0: 1e9, h1: -1e9 }); c.n += 1; c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x); c.z0 = Math.min(c.z0, z); c.z1 = Math.max(c.z1, z); c.h0 = Math.min(c.h0, h); c.h1 = Math.max(c.h1, h); } }
  const cs = [...m.values()].sort((p2, q2) => q2.n - p2.n); console.log(`floors under the open air here that the other data has not (within ${FTOL} units): ${lost} of ${asked} points asked (${(lost * STEP * STEP / asc / asc).toFixed(2)} m2) in ${cs.length} squares of 4 m; the largest:`);
  for (const c of cs.slice(0, Number(process.env.AUDIT_ROWS ?? 12))) console.log(`  ${(c.n * STEP * STEP / asc / asc).toFixed(2)} m2 | x ${(c.x0 / asc + acx).toFixed(1)}..${(c.x1 / asc + acx).toFixed(1)} z ${(c.z0 / asc + acz).toFixed(1)}..${(c.z1 / asc + acz).toFixed(1)} | floor at ${(c.h0 / asc + agr).toFixed(2)}..${(c.h1 / asc + agr).toFixed(2)} m`); }
fs.writeFileSync(outF, JSON.stringify({ ...D, obstacles: keptO, surfaces: keptS }));
if (process.env.GONE) fs.writeFileSync(process.env.GONE, JSON.stringify({ obstacles: goneO, surfaces: goneS }));
console.log(`cells ${nx} x ${ny} x ${nz} of ${CELL} units: shut ${shutCells}, open air ${airCells}, shut in ${N - shutCells - airCells} | boxes ${O.length} -> ${keptO.length} (${goneO.length} nothing can touch) | floors ${S.length} -> ${keptS.length} (${goneS.length})`);
