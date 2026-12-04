// Kept in the repository since 2026-12-04 (shared/tools/maps/rework/README.md); written in the session of Town's rework, b1105pt, and what follows is as it was written there.
// town_shadow.mjs — A BOX IN ANOTHER'S SHADOW, LEFT OUT (the Town rework, user 2026-12-04: "Rework Town cboxes. PT first.").
// Outside the project: the session's tool. After the joining, a wall still wears what stands a hand's breadth off its face: a
// window's frame, a pilaster, a pipe, a cornice. CQB's wall is the wall alone.
//   THE RULE   a box goes when one other box holds it but for D units on the plan and DY in height — it stands out of that box by
//              no more than D — and that box stops at least what it stopped (a wall for a wall or a thing with a top; a thing with
//              a top for a thing with a top). D under a body's half width (1.15 units) takes nothing a body's middle could stand
//              over. A rail that rounds pass, the world's edge and any box with a mark of its own are never taken; a lid goes with
//              its box.
// usage: node town_shadow.mjs <in data.json> <out data.json>    env D=1.15 DY=1.15
import fs from 'node:fs';
const [inF, outF] = process.argv.slice(2); const J = JSON.parse(fs.readFileSync(inF, 'utf8')); const DD = Number(process.env.D ?? 1.15), DY = Number(process.env.DY ?? DD);
const O = J.obstacles; const plain = (o) => o.maxY < 90 && !o.noProjectile && Object.keys(o).every((k) => ['minX', 'maxX', 'minY', 'maxY', 'minZ', 'maxZ', 'topBuffer'].includes(k));
const vol = (o) => (o.maxX - o.minX) * (o.maxY - o.minY) * (o.maxZ - o.minZ); const order = O.map((o, i) => i).filter((i) => plain(O[i])).sort((a, b) => vol(O[b]) - vol(O[a]));
const HC = 16; const hash = new Map(); const gone = new Set();
const cells = (o, f) => { for (let c = Math.floor((o.minX - DD) / HC); c <= Math.floor((o.maxX + DD) / HC); c += 1) for (let r = Math.floor((o.minZ - DD) / HC); r <= Math.floor((o.maxZ + DD) / HC); r += 1) f(c + '|' + r); };
// (largest first: a box is tried against the larger ones already kept)
for (const i of order) { const b = O[i]; let shadowed = false; const seen = new Set();
  cells(b, (k) => { if (shadowed) return; for (const j of hash.get(k) ?? []) { if (seen.has(j)) continue; seen.add(j); const w = O[j];
      if (b.topBuffer == null && w.topBuffer != null) continue;   // (a wall is not taken for a thing with a top)
      if (b.minX >= w.minX - DD && b.maxX <= w.maxX + DD && b.minZ >= w.minZ - DD && b.maxZ <= w.maxZ + DD && b.minY >= w.minY - DY && b.maxY <= w.maxY + DY) { shadowed = true; return; } } });
  if (shadowed) { gone.add(i); continue; }
  cells(b, (k) => { let a = hash.get(k); if (!a) hash.set(k, a = []); a.push(i); }); }
const lidKey = (x0, x1, z0, z1, top) => [Math.round(x0 * 4), Math.round(x1 * 4), Math.round(z0 * 4), Math.round(z1 * 4), Math.round(top * 4)].join(',');
const goneLids = new Map(); for (const i of gone) { const b = O[i]; const k = lidKey(b.minX, b.maxX, b.minZ, b.maxZ, b.maxY); goneLids.set(k, (goneLids.get(k) ?? 0) + 1); }
let lids = 0; const S2 = J.surfaces.filter((s) => { if (!(s.lid && s.type === 'flat')) return true; const k = lidKey(s.minX + 0.08, s.maxX - 0.08, s.minZ + 0.08, s.maxZ - 0.08, s.top); const n = goneLids.get(k) ?? 0; if (n > 0) { goneLids.set(k, n - 1); lids += 1; return false; } return true; });
fs.writeFileSync(outF, JSON.stringify({ ...J, obstacles: O.filter((o, i) => !gone.has(i)), surfaces: S2 }));
console.log(`in a larger box's shadow (within ${DD} units on the plan, ${DY} in height): ${gone.size} boxes of ${O.length} go, ${lids} lids with them -> ${O.length - gone.size} boxes, ${S2.length} floors`);
