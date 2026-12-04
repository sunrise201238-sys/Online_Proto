// Kept in the repository since 2026-12-04 (shared/tools/maps/rework/README.md); written in the session of Town's rework, b1105pt, and what follows is as it was written there.
// nav_diff.mjs — two data files' route grids compared node by node on every layer (assess only): the nodes one walks and the
// other does not — a cell and a floor height (within TOL units) — listed in clusters, in the model's metres. walk_diff.mjs asks
// the highest floor alone; a place under a deck is another layer, and this asks them all.
// usage: node nav_diff.mjs <tree root> <a data.json> <b data.json> <cx m> <cz m> <ground m>     env TOL=0.6
import { readFileSync } from 'node:fs';
const [root, fa, fb, cxS, czS, gS] = process.argv.slice(2); const CX = Number(cxS), CZ = Number(czS), GR = Number(gS), TOL = Number(process.env.TOL ?? 0.6);
const SIM = new URL(root.replace(/\/?$/, '/') + 'shared/src/sim/', 'file://').href; const { buildNavGrid } = await import(SIM + 'index.js');
const grid = (f) => { const data = JSON.parse(readFileSync(f, 'utf8')); const surfaces = (data.surfaces ?? []).map((s) => ({ ...s, heightAt: s.type === 'plane' ? (x, z) => s.y0 + s.gx * (x - s.minX) + s.gz * (z - s.minZ) : () => s.top })); return buildNavGrid(data.obstacles, surfaces); };
const A = grid(fa), B = grid(fb);
const nodes = (G) => { const m = new Map(); for (let i = 0; i < G.N; i += 1) { const k = G.nodeCell[i]; let v = m.get(k); if (!v) m.set(k, v = { x: G.posX[i], z: G.posZ[i], f: [] }); v.f.push(G.floor[i]); } return m; };
console.log(`nodes: ${A.N} and ${B.N}; jump links ${A.jumpLinkCount} and ${B.jumpLinkCount}; drop links ${A.dropLinkCount} and ${B.dropLinkCount}; cells ${A.cols} x ${A.rows} and ${B.cols} x ${B.rows}, origin ${A.minX},${A.minZ} and ${B.minX},${B.minZ}`);
const NA = nodes(A), NB = nodes(B); const only = (P, Q) => { const out = []; for (const [k, v] of P) { const q = Q.get(k); for (const f of v.f) if (!q || !q.f.some((g) => Math.abs(g - f) <= TOL)) out.push([v.x, v.z, f]); } return out; };
const show = (label, P) => { const m = new Map(); for (const [x, z, f] of P) { const k = Math.floor(x / 24) + '|' + Math.floor(z / 24); let c = m.get(k); if (!c) m.set(k, c = { n: 0, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, f0: 1e9, f1: -1e9 }); c.n += 1; c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x); c.z0 = Math.min(c.z0, z); c.z1 = Math.max(c.z1, z); c.f0 = Math.min(c.f0, f); c.f1 = Math.max(c.f1, f); }
  const cs = [...m.values()].sort((p, q) => q.n - p.n); console.log(`${label}: ${P.length} nodes in ${cs.length} squares of 6 m`); for (const c of cs.slice(0, 14)) console.log(`  ${c.n} nodes | x ${(c.x0 / 4 + CX).toFixed(1)}..${(c.x1 / 4 + CX).toFixed(1)} z ${(c.z0 / 4 + CZ).toFixed(1)}..${(c.z1 / 4 + CZ).toFixed(1)} | floor ${(c.f0 / 4).toFixed(2)}..${(c.f1 / 4).toFixed(2)} m over the street`); };
show('nodes the first walks and the second does not', only(NA, NB)); show('nodes the second walks and the first does not', only(NB, NA));
