// Kept in the repository since 2026-12-04 (shared/tools/maps/rework/README.md); written in the session of Town's rework, b1105pt, and what follows is as it was written there.
// town_simplify.mjs — TOWN'S COLLISION BOXES JOINED THING BY THING (user 2026-12-04: "Rework Town cboxes. PT first.", after the
// assessment of doing Town's boxes by the principle CQB's and Camp's were made by: a thing one box or a few, a straight run one
// box, the size of what is seen, no need to be exact). Outside the project: the session's tool.
//
// Town's data is a reading of the model's triangles: a wall is a row of thin slices a quarter metre long, each to its own height.
// Here every box is given to the THING of the model it belongs to (town_things.py's list: a building, a car, a lamp, a terrace)
// and, within a thing, boxes of one kind (a wall, a thing with a top to stand on, a rail rounds pass) are joined into the box
// around them wherever that box holds nothing but them and the small gaps between them:
//   THE RULE   (RULE=faces, the user's word on the first trial's picture, where a wall under the skylight's slope had become two
//              steps standing over the slope: "the rightest one is not good. This kind of accuracy is still needed.")
//              two groups of boxes become the one box around both only when that box stands out of them NOWHERE: each of its six
//              faces is made of faces of the boxes themselves (within EXZ on the plan, EY in height: 5 cm), but for gaps no wider
//              than 2 x GAP between them. So a facade's slices of one height in one plane become one wall, a block and the block
//              on it one block; a wall under a slope stays the row of slices that follows the slope; a doorway stays open.
//              (RULE=near, the first trial: every point of the box within TXZ and TY of a box of the two — it let a box stand
//              out by that much, which is what the user refused.)
// A joined box with tops to stand on has ONE top, the highest of its boxes', and one lid on it. Floors that are no thing's lid
// (the ground's own faces) are joined the same way on the plan, each height by itself; slopes are joined where two of one plane
// tile a rectangle. The world's edge and whatever has no thing are left as they are.
// usage: node town_simplify.mjs <data.json> <things.json> <out.json> <cx m> <cz m> <ground m> <scale>
//   env: TXZ=1 TY=1 (units, 4 a metre) TXZ_PROP= TY_PROP= (a street prop's own tolerances) V=0.5 (the cell the rule is checked on)
//        FTXZ=0.5 (floors) REPORT=<file> (each joined box with the boxes it replaces)
import fs from 'node:fs';
const [dataF, thingsF, outF, cxS, czS, gS, scS] = process.argv.slice(2);
const D = JSON.parse(fs.readFileSync(dataF, 'utf8')); const TH = JSON.parse(fs.readFileSync(thingsF, 'utf8'));
const CX = Number(cxS), CZ = Number(czS), GR = Number(gS), SC = Number(scS);
const E = process.env; const TXZ = Number(E.TXZ ?? 1), TY = Number(E.TY ?? 1), TXZP = Number(E.TXZ_PROP ?? TXZ), TYP = Number(E.TY_PROP ?? TY), V0 = Number(E.V ?? 0.5), FTXZ = Number(E.FTXZ ?? 0.5);
const VY = Number(E.VY ?? 0.125);   // (the height's own cell: the rule's reach in height is counted in these, so TY=0.25 is 6 cm and no more)
const TTHIN = Number(E.TTHIN ?? TXZ), SLAB = Number(E.SLAB ?? 3);   // (a box no thicker than SLAB units one way on the plan is a slab — a wall: across its thin side the rule reaches TTHIN, so a window's recess and the posts on a wall's face are the wall)
const kindOf = (g) => g.startsWith('Building') || g.startsWith('Police_Station_Main') || g.startsWith('Background') ? 'building' : g.startsWith('Cars') ? 'vehicle' : g.startsWith('Decor') ? 'prop' : g.startsWith('tree') ? 'tree' : g.startsWith('Billboards') ? 'billboard' : 'ground';
const things = TH.filter((t) => t.group !== 'ground' && !t.group.startsWith('Minimap') && !t.group.startsWith('grass')).map((t, i) => ({ ...t, id: i, kind: kindOf(t.group), vol: (t.hi[0] - t.lo[0]) * (t.hi[1] - t.lo[1]) * (t.hi[2] - t.lo[2]) }));
const TOLM = 0.3;
const thingAt = (x, y, z) => { let best = null; for (const t of things) { if (x < t.lo[0] - TOLM || x > t.hi[0] + TOLM || y < t.lo[1] - TOLM || y > t.hi[1] + TOLM || z < t.lo[2] - TOLM || z > t.hi[2] + TOLM) continue; if (!best || t.vol < best.vol) best = t; } return best; };
const r2 = (v) => Math.round(v * 100) / 100;

// ---- the boxes, each with its thing and its kind of box
const O = D.obstacles; const keep = []; const items = [];
O.forEach((o, i) => {
  if (o.maxY >= 90) { keep.push(o); return; }
  const t = thingAt((o.minX + o.maxX) / 2 / SC + CX, (o.minY + o.maxY) / 2 / SC + GR, (o.minZ + o.maxZ) / 2 / SC + CZ);
  if (!t) { keep.push(o); return; }
  const extra = Object.keys(o).filter((k) => !['minX', 'maxX', 'minY', 'maxY', 'minZ', 'maxZ', 'topBuffer', 'noProjectile'].includes(k));
  if (extra.length) { keep.push(o); return; }   // (a box with a mark this tool does not know stays as it is)
  items.push({ i, o, thing: t.id, kind: t.kind, cls: (o.topBuffer == null ? 'W' : 'L' + o.topBuffer) + (o.noProjectile ? 'N' : '') });
});

// ---- THE RULE: is every cell of the box around these boxes within (tx, ty, tz) cells of one of them?
let occ = new Uint8Array(1 << 16), tmp = new Uint8Array(1 << 16);
function covered(C, boxes, TX, TYY, TXa = TX, TZa = TX) {
  let v = V0, vy = VY; const ext = [C[1] - C[0], C[3] - C[2], C[5] - C[4]];
  for (;;) { const n = Math.max(1, Math.ceil(ext[0] / v - 1e-6)) * Math.max(1, Math.ceil(ext[1] / vy - 1e-6)) * Math.max(1, Math.ceil(ext[2] / v - 1e-6)); if (n <= 6e6) break; if (v <= vy * 2) v *= 2; else vy *= 2; if (v > 16) return false; }
  const nx = Math.max(1, Math.ceil(ext[0] / v - 1e-6)), ny = Math.max(1, Math.ceil(ext[1] / vy - 1e-6)), nz = Math.max(1, Math.ceil(ext[2] / v - 1e-6)); const n = nx * ny * nz;
  if (occ.length < n) { occ = new Uint8Array(n * 2); tmp = new Uint8Array(n * 2); } occ.fill(0, 0, n);
  const lo = (a, c0, m, w = v) => Math.min(m - 1, Math.max(0, Math.floor((a - c0) / w + 0.04))), hi = (b, c0, m, w = v) => Math.min(m - 1, Math.max(0, Math.ceil((b - c0) / w - 0.04) - 1));
  for (const b of boxes) { const i0 = lo(b.minX, C[0], nx), i1 = Math.max(i0, hi(b.maxX, C[0], nx)), j0 = lo(b.minY, C[2], ny, vy), j1 = Math.max(j0, hi(b.maxY, C[2], ny, vy)), k0 = lo(b.minZ, C[4], nz), k1 = Math.max(k0, hi(b.maxZ, C[4], nz));
    for (let j = j0; j <= j1; j += 1) for (let k = k0; k <= k1; k += 1) { const base = (j * nz + k) * nx; occ.fill(1, base + i0, base + i1 + 1); } }
  const tx = Math.max(0, Math.round(TXa / v)), tz = Math.max(0, Math.round(TZa / v)), ty = Math.max(0, Math.floor(TYY / vy + 1e-6));
  // (grown along x, then z, then y: a cell is reached if a marked cell lies within the reach along that line)
  const grow = (src, dst, len, stride, lines, lineStart, reach) => { for (let L = 0; L < lines; L += 1) { const s0 = lineStart(L); let last = -1e9;
      for (let a = 0; a < len; a += 1) { const p = s0 + a * stride; if (src[p]) last = a; dst[p] = a - last <= reach ? 1 : 0; }
      last = 1e9; for (let a = len - 1; a >= 0; a -= 1) { const p = s0 + a * stride; if (src[p]) last = a; if (last - a <= reach) dst[p] = 1; } } };
  grow(occ, tmp, nx, 1, ny * nz, (L) => L * nx, tx);
  grow(tmp, occ, nz, nx, ny * nx, (L) => Math.floor(L / nx) * nz * nx + (L % nx), tz);
  grow(occ, tmp, ny, nz * nx, nz * nx, (L) => L, ty);
  for (let p = 0; p < n; p += 1) if (!tmp[p]) return false;
  return true;
}

// ---- THE RULE, by faces: every face of the box C is made of the boxes' own faces there, but for gaps no wider than 2 x GAP
const RULE = E.RULE ?? 'faces', GAP = Number(E.GAP ?? 1), EXZ = Number(E.EXZ ?? 0.2), EY = Number(E.EY ?? 0.2);
let f2 = new Uint8Array(1 << 16), g2 = new Uint8Array(1 << 16);
function faceMade(u0, u1, w0, w1, rects, gapU, gapW) {
  // (a rectangle u0..u1 by w0..w1 and the rectangles on it: covered, once gaps up to 2 x gap are closed? cells a quarter of the gap)
  let cu = Math.max(0.05, gapU / 4), cw = Math.max(0.05, gapW / 4); let nu = Math.max(1, Math.ceil((u1 - u0) / cu - 1e-6)), nw = Math.max(1, Math.ceil((w1 - w0) / cw - 1e-6));
  while (nu * nw > 4e6) { cu *= 2; cw *= 2; nu = Math.max(1, Math.ceil((u1 - u0) / cu - 1e-6)); nw = Math.max(1, Math.ceil((w1 - w0) / cw - 1e-6)); }
  const pu = Math.max(1, Math.round(gapU / cu)), pw = Math.max(1, Math.round(gapW / cw)); const NU = nu + 2 * pu, NW = nw + 2 * pw, n = NU * NW;
  if (f2.length < n) { f2 = new Uint8Array(n * 2); g2 = new Uint8Array(n * 2); } f2.fill(0, 0, n);
  for (const [a0, a1, b0, b1] of rects) { const i0 = Math.max(0, Math.round((a0 - u0) / cu)), i1 = Math.min(nu, Math.round((a1 - u0) / cu)), j0 = Math.max(0, Math.round((b0 - w0) / cw)), j1 = Math.min(nw, Math.round((b1 - w0) / cw)); if (i1 <= i0 && a1 - a0 > 0) continue;
    for (let j = j0; j < j1; j += 1) f2.fill(1, (j + pw) * NU + pu + i0, (j + pw) * NU + pu + i1); }
  // (closed: grown by the gap each way, then shrunk by it — on the padded grid, so a gap at the rectangle's edge is not closed from outside)
  const pass = (src, dst, len, stride, lines, start, reach, grow) => { for (let L = 0; L < lines; L += 1) { const s0 = start(L);
      if (grow) { let last = -1e9; for (let a = 0; a < len; a += 1) { const q = s0 + a * stride; if (src[q]) last = a; dst[q] = a - last <= reach ? 1 : 0; } last = 1e9; for (let a = len - 1; a >= 0; a -= 1) { const q = s0 + a * stride; if (src[q]) last = a; if (last - a <= reach) dst[q] = 1; } }
      else { let last = -1e9; for (let a = 0; a < len; a += 1) { const q = s0 + a * stride; if (!src[q]) last = a; dst[q] = a - last <= reach ? 0 : 1; } last = 1e9; for (let a = len - 1; a >= 0; a -= 1) { const q = s0 + a * stride; if (!src[q]) last = a; if (last - a <= reach) dst[q] = 0; } } } };
  pass(f2, g2, NU, 1, NW, (L) => L * NU, pu, true); pass(g2, f2, NW, NU, NU, (L) => L, pw, true);
  pass(f2, g2, NU, 1, NW, (L) => L * NU, pu, false); pass(g2, f2, NW, NU, NU, (L) => L, pw, false);
  for (let j = 0; j < nw; j += 1) { const b = (j + pw) * NU + pu; for (let i = 0; i < nu; i += 1) if (!f2[b + i]) return false; }
  return true;
}
function facesMade(C, boxes) {
  const ax = [['minX', 'maxX', EXZ], ['minY', 'maxY', EY], ['minZ', 'maxZ', EXZ]];
  for (let a = 0; a < 3; a += 1) { const u = (a + 1) % 3, w = (a + 2) % 3; const [lo, hi, e] = ax[a]; const [ulo, uhi, eu] = ax[u], [wlo, whi, ew] = ax[w];
    for (const side of [0, 1]) { const plane = C[a * 2 + side]; const rects = [];
      for (const b of boxes) { if (side === 0 ? b[lo] > plane + e : b[hi] < plane - e) continue; rects.push([b[ulo] - eu, b[uhi] + eu, b[wlo] - ew, b[whi] + ew]); }
      if (!faceMade(C[u * 2], C[u * 2 + 1], C[w * 2], C[w * 2 + 1], rects, GAP, GAP)) return false; } }
  return true;
}
// ---- joined: groups of one thing and one kind of box, each tried with the neighbour that adds the least empty room
const tolOf = (kind) => (RULE === 'faces' ? [2 * GAP, 2 * GAP] : kind === 'prop' ? [TXZP, TYP] : [TXZ, TY]);
let groups = items.map((it) => ({ thing: it.thing, kind: it.kind, cls: it.cls, mem: [it.o], C: [it.o.minX, it.o.maxX, it.o.minY, it.o.maxY, it.o.minZ, it.o.maxZ], alive: true }));
const vol = (C) => Math.max(0.05, C[1] - C[0]) * Math.max(0.05, C[3] - C[2]) * Math.max(0.05, C[5] - C[4]);
const uni = (A, B) => [Math.min(A[0], B[0]), Math.max(A[1], B[1]), Math.min(A[2], B[2]), Math.max(A[3], B[3]), Math.min(A[4], B[4]), Math.max(A[5], B[5])];
const HC = 8; let tried = 0, joined = 0;
for (let pass = 0; pass < 60; pass += 1) {
  const hash = new Map(); const live = groups.filter((g) => g.alive);
  for (const g of live) { const [tx] = tolOf(g.kind); const c0 = Math.floor((g.C[0] - tx) / HC), c1 = Math.floor((g.C[1] + tx) / HC), r0 = Math.floor((g.C[4] - tx) / HC), r1 = Math.floor((g.C[5] + tx) / HC);
    for (let c = c0; c <= c1; c += 1) for (let r = r0; r <= r1; r += 1) { const k = g.thing + '|' + g.cls + '|' + c + '|' + r; let a = hash.get(k); if (!a) hash.set(k, a = []); a.push(g); } }
  let merges = 0; live.sort((a, b) => vol(a.C) - vol(b.C));
  for (const A of live) { if (!A.alive) continue; const [tx, ty] = tolOf(A.kind); const seen = new Set(); const cands = [];
    const c0 = Math.floor((A.C[0] - tx) / HC), c1 = Math.floor((A.C[1] + tx) / HC), r0 = Math.floor((A.C[4] - tx) / HC), r1 = Math.floor((A.C[5] + tx) / HC);
    for (let c = c0; c <= c1; c += 1) for (let r = r0; r <= r1; r += 1) for (const B of hash.get(A.thing + '|' + A.cls + '|' + c + '|' + r) ?? []) { if (B === A || !B.alive || seen.has(B)) continue; seen.add(B);
      if (B.C[0] > A.C[1] + tx || B.C[1] < A.C[0] - tx || B.C[4] > A.C[5] + tx || B.C[5] < A.C[4] - tx || B.C[2] > A.C[3] + ty || B.C[3] < A.C[2] - ty) continue;
      const C = uni(A.C, B.C); cands.push([vol(C) - vol(A.C) - vol(B.C), B, C]); }
    cands.sort((p, q) => p[0] - q[0]);
    for (const [, B, C] of cands.slice(0, 8)) { tried += 1; const wx = C[1] - C[0], wz = C[5] - C[4]; const txa = wx <= SLAB && wx < wz ? Math.max(tx, TTHIN) : tx, tza = wz <= SLAB && wz <= wx ? Math.max(tx, TTHIN) : tx;
      if (RULE === 'faces' ? !facesMade(C, [...A.mem, ...B.mem]) : !covered(C, [...A.mem, ...B.mem], tx, ty, txa, tza)) continue;
      A.mem.push(...B.mem); A.C = C; B.alive = false; merges += 1; joined += 1; break; } }
  if (!merges) break;
}
groups = groups.filter((g) => g.alive);

// ---- written: a joined box and, where its boxes had tops of their own to stand on, one lid on it
const lidKey = (x0, x1, z0, z1, top) => [Math.round(x0 * 4), Math.round(x1 * 4), Math.round(z0 * 4), Math.round(z1 * 4), Math.round(top * 4)].join(',');
const lidOf = new Map(); D.surfaces.forEach((s, i) => { if (s.lid && s.type === 'flat') { const k = lidKey(s.minX + 0.08, s.maxX - 0.08, s.minZ + 0.08, s.maxZ - 0.08, s.top); if (!lidOf.has(k)) lidOf.set(k, []); lidOf.get(k).push(i); } });
const dropLid = new Set(); const outBoxes = [...keep]; const newLids = []; const report = [];
for (const g of groups) {
  if (g.mem.length === 1) { outBoxes.push(g.mem[0]); continue; }
  // (ONE TOP: the height most of the boxes' tops lie at, by their area on the plan — a terrace's block joined with the kerbs on it
  //  keeps the terrace's height and the kerbs go flush; TOP=max keeps the highest)
  // (TOP=face, the rule by faces' own: of the boxes that MAKE the top face — their tops within EY of the highest — the height most of
  //  that face lies at: a terrace's block joined with a kerb stone 2 cm taller keeps the terrace's height, under its floor. A box
  //  that stands under another of the group is not asked: the first trial's 'most' asked every box and cut a truck to its chassis.)
  let topY = g.C[3]; const topRule = E.TOP ?? 'most';
  if (topRule === 'most' || topRule === 'face') { const ts = g.mem.filter((m) => topRule === 'most' || m.maxY >= g.C[3] - EY - 1e-6).map((m) => [m.maxY, Math.max(0.01, (m.maxX - m.minX) * (m.maxZ - m.minZ))]).sort((a, c) => a[0] - c[0]); const half = ts.reduce((q, t) => q + t[1], 0) / 2; let acc = 0; for (const [y, a] of ts) { acc += a; if (acc >= half) { topY = y; break; } } }
  const b = { minX: r2(g.C[0]), maxX: r2(g.C[1]), minZ: r2(g.C[4]), maxZ: r2(g.C[5]), minY: r2(g.C[2]), maxY: r2(topY) }; const m0 = g.mem[0];
  if (m0.topBuffer != null) b.topBuffer = m0.topBuffer; if (m0.noProjectile) b.noProjectile = true;
  outBoxes.push(b); let lidArea = 0, area = 0;
  for (const m of g.mem) { const a = (m.maxX - m.minX) * (m.maxZ - m.minZ); area += a; const ids = lidOf.get(lidKey(m.minX, m.maxX, m.minZ, m.maxZ, m.maxY)); if (ids && ids.length) { lidArea += a; dropLid.add(ids.shift()); } }
  if (lidArea >= 0.5 * area) newLids.push({ minX: r2(b.minX - 0.08), maxX: r2(b.maxX + 0.08), minZ: r2(b.minZ - 0.08), maxZ: r2(b.maxZ + 0.08), maxTop: b.maxY, type: 'flat', top: b.maxY, lid: 1 });
  report.push({ box: b, kind: g.kind, thing: g.thing, of: g.mem.length });
}

// ---- the floors that are no thing's lid: each height by itself, joined on the plan by the same rule
const flats = [], planes = [], lidsKept = [], other = [];
D.surfaces.forEach((s, i) => { if (dropLid.has(i)) return; if (s.type === 'flat' && s.lid) lidsKept.push(s); else if (s.type === 'flat' && Object.keys(s).every((k) => ['minX', 'maxX', 'minZ', 'maxZ', 'maxTop', 'type', 'top'].includes(k))) flats.push(s); else if (s.type === 'plane' && Object.keys(s).every((k) => ['minX', 'maxX', 'minZ', 'maxZ', 'maxTop', 'type', 'y0', 'gx', 'gz'].includes(k))) planes.push(s); else other.push(s); });
// (LIDS=join: the lids are floors as the ground's own are — a row of slices of one height, each with its lid, is one floor over
//  the row — so they are joined with them, each height by itself; a floor made of lids alone keeps the lid's mark)
const joinLids = (E.LIDS ?? 'join') === 'join'; const floorIn = joinLids ? [...flats, ...lidsKept, ...newLids] : flats;
let fg = floorIn.map((s) => ({ top: s.top, mem: [s], C: [s.minX, s.maxX, s.top, s.top + VY, s.minZ, s.maxZ], alive: true }));
for (let pass = 0; pass < 60; pass += 1) { const live = fg.filter((g) => g.alive); const hash = new Map();
  for (const g of live) { const c0 = Math.floor((g.C[0] - FTXZ) / HC), c1 = Math.floor((g.C[1] + FTXZ) / HC), r0 = Math.floor((g.C[4] - FTXZ) / HC), r1 = Math.floor((g.C[5] + FTXZ) / HC); for (let c = c0; c <= c1; c += 1) for (let r = r0; r <= r1; r += 1) { const k = Math.round(g.top * 20) + '|' + c + '|' + r; let a = hash.get(k); if (!a) hash.set(k, a = []); a.push(g); } }
  let merges = 0; live.sort((a, b) => vol(a.C) - vol(b.C));
  for (const A of live) { if (!A.alive) continue; const seen = new Set(); const cands = []; const c0 = Math.floor((A.C[0] - FTXZ) / HC), c1 = Math.floor((A.C[1] + FTXZ) / HC), r0 = Math.floor((A.C[4] - FTXZ) / HC), r1 = Math.floor((A.C[5] + FTXZ) / HC);
    for (let c = c0; c <= c1; c += 1) for (let r = r0; r <= r1; r += 1) for (const B of hash.get(Math.round(A.top * 20) + '|' + c + '|' + r) ?? []) { if (B === A || !B.alive || seen.has(B)) continue; seen.add(B);
      if (B.C[0] > A.C[1] + FTXZ || B.C[1] < A.C[0] - FTXZ || B.C[4] > A.C[5] + FTXZ || B.C[5] < A.C[4] - FTXZ) continue; const C = uni(A.C, B.C); cands.push([vol(C) - vol(A.C) - vol(B.C), B, C]); }
    cands.sort((p, q) => p[0] - q[0]);
    for (const [, B, C] of cands.slice(0, 8)) { const mem2 = [...A.mem, ...B.mem]; const ok = RULE === 'faces' ? faceMade(C[0], C[1], C[4], C[5], mem2.map((s) => [s.minX - 0.1, s.maxX + 0.1, s.minZ - 0.1, s.maxZ + 0.1]), FTXZ, FTXZ) : covered(C, mem2.map((s) => ({ minX: s.minX, maxX: s.maxX, minY: C[2], maxY: C[3], minZ: s.minZ, maxZ: s.maxZ })), FTXZ, 0); if (!ok) continue; A.mem.push(...B.mem); A.C = C; B.alive = false; merges += 1; break; } }
  if (!merges) break; }
const outFlats = fg.filter((g) => g.alive).map((g) => (g.mem.length === 1 ? g.mem[0] : { minX: r2(g.C[0]), maxX: r2(g.C[1]), minZ: r2(g.C[4]), maxZ: r2(g.C[5]), maxTop: g.top, type: 'flat', top: g.top, ...(g.mem.every((m) => m.lid) ? { lid: 1 } : {}) }));

// ---- slopes: two of one plane that tile a rectangle are one
const hAt = (s, x, z) => s.y0 + s.gx * (x - s.minX) + s.gz * (z - s.minZ); let pl = planes.map((s) => ({ ...s })); let pm = 0;
for (let again = true; again;) { again = false;
  outer: for (let a = 0; a < pl.length; a += 1) for (let b = a + 1; b < pl.length; b += 1) { const A = pl[a], B = pl[b]; if (Math.abs(A.gx - B.gx) > 0.004 || Math.abs(A.gz - B.gz) > 0.004) continue;
    const sameX = Math.abs(A.minX - B.minX) < 0.06 && Math.abs(A.maxX - B.maxX) < 0.06 && (Math.abs(A.maxZ - B.minZ) < 0.06 || Math.abs(B.maxZ - A.minZ) < 0.06);
    const sameZ = Math.abs(A.minZ - B.minZ) < 0.06 && Math.abs(A.maxZ - B.maxZ) < 0.06 && (Math.abs(A.maxX - B.minX) < 0.06 || Math.abs(B.maxX - A.minX) < 0.06);
    if (!sameX && !sameZ) continue; const mx = (Math.max(A.minX, B.minX) + Math.min(A.maxX, B.maxX)) / 2, mz = (Math.max(A.minZ, B.minZ) + Math.min(A.maxZ, B.maxZ)) / 2; if (Math.abs(hAt(A, mx, mz) - hAt(B, mx, mz)) > 0.06) continue;
    const x0 = Math.min(A.minX, B.minX), x1 = Math.max(A.maxX, B.maxX), z0 = Math.min(A.minZ, B.minZ), z1 = Math.max(A.maxZ, B.maxZ); const y0 = hAt(A, x0, z0);
    const J = { minX: x0, maxX: x1, minZ: z0, maxZ: z1, maxTop: Math.max(A.maxTop, B.maxTop), type: 'plane', y0: Math.round(y0 * 1000) / 1000, gx: A.gx, gz: A.gz }; pl.splice(b, 1); pl[a] = J; pm += 1; again = true; break outer; } }

const out = { ...D, obstacles: outBoxes, surfaces: joinLids ? [...outFlats, ...pl, ...other] : [...outFlats, ...lidsKept, ...newLids, ...pl, ...other] };
fs.writeFileSync(outF, JSON.stringify(out)); if (E.REPORT) fs.writeFileSync(E.REPORT, JSON.stringify(report));
const byKind = {}; for (const it of items) { const k = (byKind[it.kind] ??= [0, 0]); k[0] += 1; } for (const g of groups) byKind[g.kind][1] += 1;
console.log(`boxes ${O.length} -> ${outBoxes.length} (left as they are: ${keep.length}; tried ${tried}, joined ${joined}) | by kind: ${Object.entries(byKind).map(([k, v]) => `${k} ${v[0]} -> ${v[1]}`).join(', ')}`);
console.log(`floors ${D.surfaces.length} -> ${out.surfaces.length}: flat ${flats.length} of the ground's own and ${lidsKept.length + newLids.length} lids (${D.surfaces.filter((s) => s.lid).length} before the boxes were joined) -> ${joinLids ? outFlats.length : outFlats.length + lidsKept.length + newLids.length}, slopes ${planes.length} -> ${pl.length}, others ${other.length} | ${(fs.statSync(outF).size / 1024).toFixed(0)} KB (was ${(fs.statSync(dataF).size / 1024).toFixed(0)})`);
