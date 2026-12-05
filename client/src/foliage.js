// THE TREES' CROWNS IN TOWN'S MANNER (b1105qe; user 2026-12-05: "rework the visual of the tree leaves in Square and plant leaves in
// Lobby. Use the tree in Town as reference.", and "Note that there are mild circle patterns on the Town's tree leaves. I want that
// too."). Town's planter trees (its model's node Object_101, measured) wear a crown like a rounded block on a slim trunk, 1.4 times as
// tall as it is wide: square in plan with its corners well rounded (a rounded square of power 3.4), a flat foot with a tight edge,
// sides nearly upright that draw in a little toward the top, and over its top quarter a wide bevel in to a flat top 0.6 of its width
// across — light at the top and dark below. On its four sides lie thirteen flat octagons, each a little proud of the leaves (1.4 to
// 4.4% of the crown's width) and a little lighter than the leaves under it, from about a seventh to a third of the crown's width
// across, between a sixth and five sixths of its height (here below the bevel, 1.4 to 3% proud: a fin out of the outline otherwise),
// where the side is still nearly flat; their flat faces catch the light apart
// from the rounded leaves round them, so they read as soft circles (no picture draws them: Town's leaves wear a plain strip of colour,
// light at the top).
// townCrown makes that solid as one geometry low in faces: rings of a rounded square at the heights of Town's crown, each as wide as
// Town's is there, joined into a closed body with smooth normals; and the octagons laid on it, each with its own flat normal. The
// colour's light and dark are the style's gradient (townstyle.js), as on everything it draws: the crown's own reach on its strip as
// Town's crowns have it (`userData.tsSpan`), each octagon a step lighter (`tsTone`). THREE is handed in (the PT site runs this module
// on its own copy).

// a small generator of numbers, the same for the same seed: every crown of a size wears the same octagons, here and on the PT site
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const CROWN_DISCS = 13;          // octagons a crown wears (Town's: thirteen)
export const CROWN_DISC_TONE = -0.1;    // each a step lighter on its strip than the leaves at its height (Town's: 5 to 12% lighter)
export const CROWN_SPAN = 0.46;         // the crown's foot-to-top reach on its strip (Town's crowns: their top 1.7 times their foot's light)
// Town's crown from its foot (-1) to its top (1): the heights of its rings and each ring's half-width over the crown's (its rows,
// measured; the foot's and the top's middles closed by a point each)
export const CROWN_PROFILE = [[-1, 0], [-0.985, 0.72], [-0.9, 0.93], [-0.7, 0.99], [-0.4, 1], [0.04, 0.981], [0.48, 0.916], [0.7, 0.86], [0.84, 0.782], [0.95, 0.64], [1, 0]];

// w, h, d: the crown's size (its widest); round: the power of the rounded square in plan; around: corners a ring; discs: how many
// octagons (0: none).
export function townCrown(THREE, w, h, d = w, { round = 3.4, around = 24, discs = CROWN_DISCS } = {}) {
  const p = round, R = CROWN_PROFILE, M = around;
  // a ring's corner j: the rounded square's place at its angle
  const plan = [];
  for (let j = 0; j < M; j += 1) {
    const th = (j / M) * 2 * Math.PI, cx = Math.cos(th), sz = Math.sin(th), r = (Math.abs(cx) ** p + Math.abs(sz) ** p) ** (-1 / p);
    plan.push([cx * r, sz * r]);
  }
  const pos = [], uv = [], index = [];
  const ringStart = [];
  for (let i = 0; i < R.length; i += 1) {
    const [yy, ww] = R[i];
    ringStart.push(pos.length / 3);
    if (ww === 0) { pos.push(0, yy * h / 2, 0); uv.push(0.5, (yy + 1) / 2); continue; }   // (the foot's or the top's middle)
    for (let j = 0; j < M; j += 1) { pos.push(plan[j][0] * ww * w / 2, yy * h / 2, plan[j][1] * ww * d / 2); uv.push(j / M, (yy + 1) / 2); }
  }
  // the body: each ring to the next (a fan at the foot and at the top), faces outward
  for (let i = 0; i + 1 < R.length; i += 1) {
    const a = ringStart[i], b = ringStart[i + 1], pointA = R[i][1] === 0, pointB = R[i + 1][1] === 0;
    for (let j = 0; j < M; j += 1) {
      const j1 = (j + 1) % M;
      if (pointA) index.push(a, b + j, b + j1);
      else if (pointB) index.push(a + j, b, a + j1);
      else index.push(a + j, b + j1, a + j1, a + j, b + j, b + j1);
    }
  }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); body.setIndex(index); body.computeVertexNormals();
  const bn = body.attributes.normal, nor = [];
  for (let i = 0; i < bn.count; i += 1) nor.push(bn.getX(i), bn.getY(i), bn.getZ(i));
  body.dispose();
  const tone = new Array(pos.length / 3).fill(0);
  // the octagons: three or four on each side, none on the top, apart from each other, each on a place of the body (its four nearest
  // corners' places and normals blended) where its side is still nearly flat — its normal no more than 0.2 aside, between 0.12 down
  // and 0.2 up — whole on its side, and below the bevel to the top and above the foot's edge, so that none stands out of the crown's
  // outline as a fin
  const rnd = rng(Math.round(w * 1000) * 31 + Math.round(h * 1000) * 17 + Math.round(d * 1000));
  const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]], placed = [];
  const corner = (i, j) => ringStart[i] + (j % M);
  const P = (k) => [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]], N = (k) => [nor[k * 3], nor[k * 3 + 1], nor[k * 3 + 2]];
  const blend = (v00, v10, v01, v11, s, t) => v00.map((_, e) => (v00[e] * (1 - s) + v10[e] * s) * (1 - t) + (v01[e] * (1 - s) + v11[e] * s) * t);
  const rings = R.map((r, i) => i).filter((i) => i + 1 < R.length && R[i][1] > 0 && R[i + 1][1] > 0);
  let wanted = 0;
  for (let n = 0; n < discs; n += 1) {
    const [sx, sz] = sides[n % 4], half = sx ? d / 2 : w / 2, mid = Math.round(((Math.atan2(sz, sx) + 2 * Math.PI) % (2 * Math.PI)) / (2 * Math.PI) * M);
    const across0 = Math.min(w, d) * (0.14 + 0.22 * rnd());                  // (a seventh to a third of the crown)
    wanted += 1;
    for (let tries = 0; tries < 200; tries += 1) {
      const across = across0 * (1 - 0.1 * Math.floor(tries / 50));            // (a little smaller after each fifty places tried)
      const i = rings[Math.floor(rnd() * rings.length)], j = mid - Math.floor(M / 8) + Math.floor(rnd() * Math.floor(M / 4));
      const s = rnd(), t = rnd();
      const q = blend(P(corner(i, j + M)), P(corner(i, j + M + 1)), P(corner(i + 1, j + M)), P(corner(i + 1, j + M + 1)), s, t);
      const nn = blend(N(corner(i, j + M)), N(corner(i, j + M + 1)), N(corner(i + 1, j + M)), N(corner(i + 1, j + M + 1)), s, t);
      const nl = Math.hypot(...nn) || 1; const [nx, ny, nz] = nn.map((v) => v / nl);
      const f = (q[1] / (h / 2) + 1) / 2;                                    // (its height on the crown, 0 at the foot)
      const along = sx ? q[2] : q[0], aside = Math.abs(sx ? nz : nx), facing = sx ? nx * sx : nz * sz;
      const reach = across / 2 / h;                                          // (its half-height over the crown's height)
      if (f - reach < 0.08 || f + reach > 0.8 || facing <= 0 || aside > 0.2 || ny > 0.2 || ny < -0.12) continue;
      if (Math.abs(along) + across / 2 > half * 0.86) continue;
      if (placed.some((o) => o.sx === sx && o.sz === sz && Math.hypot(o.along - along, o.y - q[1]) < (o.across + across) * 0.55)) continue;
      placed.push({ sx, sz, along, y: q[1], across });
      const lift = Math.min(w, d) * (0.014 + 0.016 * rnd());                 // (a little proud of the leaves: 1.4 to 3% of the width, Town's 1.4 to 4.4)
      const cx = q[0] + nx * lift, cy = q[1] + ny * lift, cz = q[2] + nz * lift;
      // two directions in the octagon's plane (t1 x t2 = its normal, so its corners run round it counter-clockwise seen from outside)
      let ax = -nz, az = nx; const al = Math.hypot(ax, az) || 1; ax /= al; az /= al;   // (level)
      const t1 = [ax, 0, az], t2 = [ny * az, nz * ax - nx * az, -ny * ax];             // (n x t1)
      const base = pos.length / 3, a0 = rnd() * Math.PI / 4;
      for (let e = 0; e < 8; e += 1) {
        const ang = a0 + e * Math.PI / 4, ca = Math.cos(ang) * across / 2, sa = Math.sin(ang) * across / 2;
        pos.push(cx + t1[0] * ca + t2[0] * sa, cy + t1[1] * ca + t2[1] * sa, cz + t1[2] * ca + t2[2] * sa);
        nor.push(nx, ny, nz); uv.push(0.5 + 0.5 * Math.cos(ang), 0.5 + 0.5 * Math.sin(ang)); tone.push(CROWN_DISC_TONE);
      }
      for (let e = 1; e < 7; e += 1) index.push(base, base + e, base + e + 1);   // (six triangles, as Town's)
      break;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('tsTone', new THREE.Float32BufferAttribute(tone, 1));
  g.setIndex(index);
  g.computeBoundingBox(); g.computeBoundingSphere();
  g.type = 'TownCrownGeometry';   // (no box, drum or ball: the style reads no faces' sizes off it)
  g.parameters = { width: w, height: h, depth: d, discs: placed.length, wanted };
  g.userData.tsSpan = CROWN_SPAN;
  return g;
}
