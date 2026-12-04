// Kept in the repository since 2026-12-04 (shared/tools/maps/rework/README.md); written in the session of Town's rework, b1105pt, and what follows is as it was written there.
// floor_diff.mjs — two data files' floors compared point by point (assess only, outside the project): on a lattice of STEP units,
// every floor height each data has over a point (flat tops and slopes), and the points where the two sets differ by more than TOL
// — a floor one has and the other has not. Clustered, in the model's metres.
// usage: node floor_diff.mjs <old data.json> <new data.json> <cx m> <cz m> <ground m> <scale>     env STEP=0.5 TOL=0.08
import fs from 'node:fs';
const [aF, bF, cxS, czS, gS, scS] = process.argv.slice(2); const A = JSON.parse(fs.readFileSync(aF, 'utf8')), B = JSON.parse(fs.readFileSync(bF, 'utf8'));
const CX = Number(cxS), CZ = Number(czS), GR = Number(gS), SC = Number(scS), STEP = Number(process.env.STEP ?? 0.5), TOL = Number(process.env.TOL ?? 0.08);
const HC = 8; const index = (S) => { const h = new Map(); for (const s of S) for (let c = Math.floor(s.minX / HC); c <= Math.floor(s.maxX / HC); c += 1) for (let r = Math.floor(s.minZ / HC); r <= Math.floor(s.maxZ / HC); r += 1) { const k = c + '|' + r; let a = h.get(k); if (!a) h.set(k, a = []); a.push(s); } return h; };
const hOf = (s, x, z) => (s.type === 'plane' ? s.y0 + s.gx * (x - s.minX) + s.gz * (z - s.minZ) : s.top);
const hs = (h, x, z) => { const out = []; for (const s of h.get(Math.floor(x / HC) + '|' + Math.floor(z / HC)) ?? []) if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) out.push(hOf(s, x, z)); return out; };
const ia = index(A.surfaces), ib = index(B.surfaces); const all = [...A.surfaces, ...B.surfaces]; const x0 = Math.min(...all.map((s) => s.minX)), x1 = Math.max(...all.map((s) => s.maxX)), z0 = Math.min(...all.map((s) => s.minZ)), z1 = Math.max(...all.map((s) => s.maxZ));
const lost = [], gained = []; let pts = 0;
for (let z = z0 + STEP / 2; z < z1; z += STEP) for (let x = x0 + STEP / 2; x < x1; x += STEP) { pts += 1; const a = hs(ia, x, z), b = hs(ib, x, z);
  for (const h of a) if (!b.some((q) => Math.abs(q - h) <= TOL)) lost.push([x, z, h]); for (const h of b) if (!a.some((q) => Math.abs(q - h) <= TOL)) gained.push([x, z, h]); }
const cluster = (P) => { const m = new Map(); for (const [x, z, h] of P) { const k = Math.floor(x / 16) + '|' + Math.floor(z / 16); let c = m.get(k); if (!c) m.set(k, c = { n: 0, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, h0: 1e9, h1: -1e9 }); c.n += 1; c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x); c.z0 = Math.min(c.z0, z); c.z1 = Math.max(c.z1, z); c.h0 = Math.min(c.h0, h); c.h1 = Math.max(c.h1, h); } return [...m.values()].sort((p, q) => q.n - p.n); };
const show = (label, P) => { const cs = cluster(P); console.log(`${label}: ${P.length} of ${pts} points (${(P.length * STEP * STEP / SC / SC).toFixed(1)} m2) in ${cs.length} squares of 4 m; the largest:`); for (const c of cs.slice(0, 10)) console.log(`  ${(c.n * STEP * STEP / SC / SC).toFixed(2)} m2 | x ${(c.x0 / SC + CX).toFixed(1)}..${(c.x1 / SC + CX).toFixed(1)} z ${(c.z0 / SC + CZ).toFixed(1)}..${(c.z1 / SC + CZ).toFixed(1)} | floor at ${(c.h0 / SC + GR).toFixed(2)}..${(c.h1 / SC + GR).toFixed(2)} m`); };
show('floors the old data has and the new has not', lost); show('floors the new data has and the old has not', gained);
