// Kept in the repository since 2026-12-04 (shared/tools/maps/rework/README.md); written in the session of Town's rework, b1105pt, and what follows is as it was written there.
// overshoot.mjs — where a reworked data's boxes hold room the game's data left open (assess only, outside the project): each new
// box is cut into cells of CELL units and every cell's middle asked of the old boxes of its kind (a wall, a thing with a top) —
// the cells no old box holds are the box's overshoot. Listed worst first, in the model's metres, with the deepest reach of the
// overshoot on the plan and in height. And the other way: the old boxes' cells no new box holds (what was given up).
// usage: node overshoot.mjs <old data.json> <new data.json> <cx m> <cz m> <ground m> <scale> [rows=30]    env CELL=0.25
import fs from 'node:fs';
const [oF, nF, cxS, czS, gS, scS, rowsS] = process.argv.slice(2); const A = JSON.parse(fs.readFileSync(oF, 'utf8')), B = JSON.parse(fs.readFileSync(nF, 'utf8'));
const CX = Number(cxS), CZ = Number(czS), GR = Number(gS), SC = Number(scS), ROWS = Number(rowsS ?? 30), CELL = Number(process.env.CELL ?? 0.25);
const HC = 8; const index = (list) => { const h = new Map(); list.forEach((o, i) => { for (let c = Math.floor(o.minX / HC); c <= Math.floor(o.maxX / HC); c += 1) for (let r = Math.floor(o.minZ / HC); r <= Math.floor(o.maxZ / HC); r += 1) { const k = c + '|' + r; let a = h.get(k); if (!a) h.set(k, a = []); a.push(o); } }); return h; };
const real = (o) => o.maxY < 90; const inside = (h, x, y, z, eps) => { for (const o of h.get(Math.floor(x / HC) + '|' + Math.floor(z / HC)) ?? []) if (x >= o.minX - eps && x <= o.maxX + eps && z >= o.minZ - eps && z <= o.maxZ + eps && y >= o.minY - eps && y <= o.maxY + eps) return true; return false; };
function diff(from, into, label) { const h = index(into.filter(real)); const rows = []; let tot = 0, totAll = 0;
  for (const o of from.filter(real)) { const nx = Math.max(1, Math.round((o.maxX - o.minX) / CELL)), ny = Math.max(1, Math.round((o.maxY - o.minY) / CELL)), nz = Math.max(1, Math.round((o.maxZ - o.minZ) / CELL)); const dx = (o.maxX - o.minX) / nx, dy = (o.maxY - o.minY) / ny, dz = (o.maxZ - o.minZ) / nz; const cv = dx * dy * dz; let miss = 0; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    if (nx * ny * nz > 4e6) continue;
    for (let i = 0; i < nx; i += 1) for (let k = 0; k < nz; k += 1) for (let j = 0; j < ny; j += 1) { const x = o.minX + (i + 0.5) * dx, y = o.minY + (j + 0.5) * dy, z = o.minZ + (k + 0.5) * dz; if (!inside(h, x, y, z, 0.13)) { miss += 1; if (x < lo[0]) lo[0] = x; if (x > hi[0]) hi[0] = x; if (y < lo[1]) lo[1] = y; if (y > hi[1]) hi[1] = y; if (z < lo[2]) lo[2] = z; if (z > hi[2]) hi[2] = z; } }
    totAll += nx * ny * nz * cv; if (miss) { tot += miss * cv; rows.push({ o, vol: miss * cv, share: miss / (nx * ny * nz), lo, hi }); } }
  rows.sort((a, b) => b.vol - a.vol); const m3 = (u) => (u / SC / SC / SC);
  console.log(`${label}: ${m3(tot).toFixed(1)} m3 of ${m3(totAll).toFixed(0)} m3 in ${rows.length} boxes; the largest:`);
  for (const r of rows.slice(0, ROWS)) { const o = r.o; console.log(`  ${m3(r.vol).toFixed(2)} m3 (${(100 * r.share).toFixed(0)}% of the box) | the box x ${(o.minX / SC + CX).toFixed(1)}..${(o.maxX / SC + CX).toFixed(1)} z ${(o.minZ / SC + CZ).toFixed(1)}..${(o.maxZ / SC + CZ).toFixed(1)} y ${(o.minY / SC + GR).toFixed(2)}..${(o.maxY / SC + GR).toFixed(2)} m | the room x ${(r.lo[0] / SC + CX).toFixed(1)}..${(r.hi[0] / SC + CX).toFixed(1)} z ${(r.lo[2] / SC + CZ).toFixed(1)}..${(r.hi[2] / SC + CZ).toFixed(1)} y ${(r.lo[1] / SC + GR).toFixed(2)}..${(r.hi[1] / SC + GR).toFixed(2)}`); }
  return rows; }
diff(B.obstacles, A.obstacles, 'room the new boxes hold that no old box held');
diff(A.obstacles, B.obstacles, 'room the old boxes held that no new box holds');
