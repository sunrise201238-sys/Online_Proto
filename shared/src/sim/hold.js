// THE HOLD WALKS WHERE IT CAN (b1105pv, user 2026-12-04: "also, i notice units flickering heavily without fluent movement when their
// assigned area is cropped by objects. i thought this used to be solved. assess"; of the three ways then put to them, "assess the
// third option for assigned area issue, including whether it would make online games more lag."; of its first form, where a unit
// with no arc worth walking stood: "i don't want standing still."; then "implement in PT and 1.0.2 (online and offline).").
//
// A commanded unit that has arrived HOLDS its order for CMD_ANCHOR_MS: it walks round the ring CMD_RADIUS from the ordered point
// (command.js tickCommandDriver; the offline game's applyMoveOrder). That walk knew nothing of the map: a tangent and a spring
// onto the ring, and — the fix of 2026-08-22 — a turn-round when two ticks running moved the body next to nothing (THE WALL
// FLIP). Where a thing stood in the ring the unit walked into it and turned, which is fluent enough; where an inside corner
// stood between the unit and the ring, both ways round were shut, each flip was answered by the next two ticks, and the unit
// shook where it stood, 25 to 30 turn-rounds a second, until the hold ran out (that fix's own note: "Cornered ... it jitters in
// place until the window expires"). On the maps of that summer it did not happen; on the modelled ones, 1 to 3 in a hundred of
// the orders whose ring a thing cuts.
//
// Now the hold is PLANNED on the route grid (navgrid.js: the places a body can stand, a cell apart, each with the places walked to
// from it) when it begins — at the arrival, after a reflex, after a leash return — and walked by the plan:
//   THE FLOOD: from the unit's own place, the places walked to without going farther than the ring and a rim from the ordered
//   point (and DOWN a drop, never up: a unit a reflex left on a small top finds the ground again).
//   AN ARC: on the order's ring, and on the two rings nearer in (a cell and two cells in), the places the flood reached, of the
//   order's own floor, are joined side by side and corner to corner into arcs; the longest is taken (the order's own ring first
//   unless a nearer one's is a good deal longer) if it is long enough to walk. The unit goes to it by the flood's own steps and
//   walks it as it walked the ring — the same tangent and spring — and TURNS ROUND AT ITS ENDS, before the thing that ends it.
//   A ring whose places go all the way round is walked as it always was, with no ends.
//   THE LONGEST WALK: with no arc long enough, the unit paces the longest walk the flood holds, there and back, by the grid's
//   walk links — on the order's own floor, and on the stretch of it the ordered point itself stands on before another (a unit
//   whose route ended on a roof over the point drops to it); where that walk is short the flood is made once more a little
//   wider (inside the leash) and the walk taken from that. A short walk is walked slower, so a leg of it
//   takes a second at the least: it is a pace, not a shake.
//   NOTHING STANDS. What the grid did not know is learnt as it is met: the wall flip stays under the plan, and where it fires on
//   an arc that end of the arc is moved to there (a whole ring gets its two ends); an arc that has grown too short, or one that
//   turns round too often, is given up for the longest walk. A WATCH reads the way made every half second: where a walk made
//   next to none, the place it was walking to is one this hold cannot reach — a thing the grid has no word of, or the unit
//   has come off the floor its walk was on — and the walk is planned anew from where the unit stands, on the floor it stands
//   on, without that place. Three such plans with no full second of walking between, and the ring is walked as it always
//   was — THE LAST RING, which is also the hold of a unit on no place of the grid or on a place with no walk from it. The
//   last ring keeps the wall flip but never answers one turn-round with another inside half a second: a unit shut in on
//   both sides rocks where it is, it does not shake. A map with no grid at all is held as it always was, by the driver's
//   own lines.
// One plan is a flood of some forty places, made when a hold begins — a twentieth to a tenth of a millisecond on a desk machine,
// beside the order's own route search (a half to five milliseconds, run when the order is given and every 1.5 s of its travel);
// a tick of the hold costs half a microsecond more than it did. The plan lives on the order (`move.hold`) and is never sent.
import { CMD_RADIUS } from './constants.js';

export const HOLD = {
  band: 2.5,        // a grid place this near a ring's radius is on that ring (the grid's cell is 4)
  rim: 3,           // the flood goes this far outside the order's ring...
  rimWide: 6,       // ...and this far when the walk it holds is short (the leash, CMD_ANCHOR_LEASH, is 20 from the ordered point)
  minArc: 10,       // an arc shorter than this (units along it) is not walked: the longest walk is
  joinTurn: 2,      // two ring places are joined only where the bearing turns less than this between them (radians): on the nearest ring two
                    // neighbours can stand either side of the ordered point
  ringBias: 1.25,   // the order's own ring is taken before a ring nearer in unless the nearer one's arc is this much longer
  homeBias: 1.25,   // the walk of the group the ordered point stands in is taken before another group's unless that one is this much longer
  wholeGap: 0.7,    // a ring whose reached places leave less than this (radians) unjoined goes all the way round
  shortWalk: 10,    // a longest walk under this: the flood once more, wider
  legS: 1,          // a walk shorter than a second of the hold's step is walked slower: a leg of it takes this long...
  slowest: 3,       // ...and never slower than this (units a second)
  enterReach: 2,    // a step of the way to the arc is reached this near
  stepReach: 1.5,   // a place along the walk is reached this near...
  endReach: 0.6,    // ...and the walk's two ends this near (they are walked to, not turned at from a step off)
  press: 0.07,      // THE WALL FLIP's own measure: a tick that moved the body less than this...
  pressTicks: 2,    // ...this many running is pressed on a thing
  learn: 0.15,      // an arc's end learnt at a press stands this far (radians) short of it
  outShort: 3,      // a press this far inside the plan's ring is on the way out to it, not on it
  watchMs: 500,     // the watch: a walk that made less than `watchWay`...
  watchWay: 0.75,   // ...in this long made no way (the slowest walk makes 1.5): planned anew, or given back, by the count
  goodRuns: 2,      // the count is cleared by this many watches running that made way (a walk that makes way and none by turns is no walk)
  fails: 3,         // a hold is planned anew this many times, the count not cleared between, before the last ring is walked
  lastGap: 500,     // THE LAST RING: a turn-round is not answered by another inside this long (ms)
  fastTurns: 4,     // an arc turned round this many times...
  fastMs: 2000      // ...in this long is given up for the longest walk (an arc of `minArc` is turned at every 0.7 s by the fastest walker)
};

// the grid place under (x, z) on the floor `floorY`: the nearest within a step and a half — one the grid walks on from, where
// there is one (a place with no walk link is a small top reached by a jump) — and none of `shut` (the places a hold has learnt
// it cannot reach)
function holdNodeAt(grid, x, z, floorY, shut = null) {
  const { cols, rows, cell, minX, minZ, cellStart, floor, posX, posZ, walkStart } = grid;
  const c0 = Math.floor((x - minX) / cell), r0 = Math.floor((z - minZ) / cell);
  let best = -1, bestD = 6, lone = -1, loneD = 6;
  for (let r = r0 - 2; r <= r0 + 2; r += 1) {
    for (let c = c0 - 2; c <= c0 + 2; c += 1) {
      if (r < 0 || c < 0 || r >= rows || c >= cols) continue;
      const i = r * cols + c;
      for (let node = cellStart[i], e = cellStart[i + 1]; node < e; node += 1) {
        if (Math.abs(floor[node] - floorY) > 2 || (shut && shut.includes(node))) continue;
        const d = Math.hypot(posX[node] - x, posZ[node] - z);
        if (walkStart[node + 1] > walkStart[node]) { if (d < bestD) { bestD = d; best = node; } } else if (d < loneD) { loneD = d; lone = node; }
      }
    }
  }
  return best >= 0 ? best : lone;
}

// THE FLOOD: the places walked to from `start` — within `lim` of the ordered point and (with `drops`) down a drop too, or (with
// `within`) inside another flood by the walk links alone; never onto a place of `shut` — in the flood's own order, fewest steps
// first, each with the place it was reached from
function holdFlood(grid, order, start, lim, within = null, drops = true, shut = null) {
  const { posX, posZ, floor, walkStart, walkAdj, linkStart, linkAdj } = grid, lim2 = lim * lim;
  const from = new Map([[start, -1]]), places = [start];
  const take = (nb, n) => {
    if (from.has(nb) || (shut && shut.includes(nb))) return;
    if (within) { if (!within.has(nb)) return; } else { const dx = posX[nb] - order.x, dz = posZ[nb] - order.z; if (dx * dx + dz * dz > lim2) return; }
    from.set(nb, n); places.push(nb);
  };
  for (let q = 0; q < places.length; q += 1) {
    const n = places[q];
    for (let k = walkStart[n], e = walkStart[n + 1]; k < e; k += 1) take(walkAdj[k], n);
    if (drops && !within && linkStart) for (let k = linkStart[n], e = linkStart[n + 1]; k < e; k += 1) { const nb = linkAdj[k]; if (floor[nb] < floor[n] - 1) take(nb, n); }   // (a drop: down, never up)
  }
  return { from, places };
}

// THE LONGEST WALK a flood holds. Its places fall into GROUPS, each walked through by the walk links alone (a drop joins two
// groups one way only: a roof and the floor under it). A group's longest walk is from its place farthest from any one of its
// places to the place farthest from that one; the longest of the groups that have a place of the order's own floor (of all,
// where none has) is taken — the group the ordered point itself stands in before another, unless the other's is a good deal longer.
function holdLongestWalk(grid, order, F) {
  const { posX, posZ, floor } = grid;
  const onFloor = (n) => Math.abs(floor[n] - order.y) <= 2, some = F.places.some(onFloor), seen = new Set();
  let best = null;
  for (const p of F.places) {
    if (seen.has(p) || (some && !onFloor(p))) continue;
    const G0 = holdFlood(grid, order, p, 0, F.from); let home = false;
    for (const n of G0.places) { seen.add(n); if (!home && onFloor(n) && Math.hypot(posX[n] - order.x, posZ[n] - order.z) <= grid.cell) home = true; }
    const G = holdFlood(grid, order, G0.places[G0.places.length - 1], 0, F.from), b = G.places[G.places.length - 1];
    const nodes = []; for (let n = b; n >= 0; n = G.from.get(n)) nodes.push(n);
    const way = nodes.map((n) => ({ x: posX[n], z: posZ[n], n }));
    let len = 0; for (let i = 1; i < way.length; i += 1) len += Math.hypot(way[i].x - way[i - 1].x, way[i].z - way[i - 1].z);
    const score = len * (home ? HOLD.homeBias : 1);
    if (!best || score > best.score) best = { way, len, nodes, score };
  }
  return best;
}

// the flood's own steps from its start to `node`, as points
function holdWayTo(grid, F, start, node) {
  const way = []; for (let n = node; n !== start && n >= 0; n = F.from.get(n)) way.push({ x: grid.posX[n], z: grid.posZ[n], n });
  return way.reverse();
}

// the longest walk from where the unit stands, with the way to it: the plan's fields for it, or null where the flood holds no walk
function holdWalkFrom(grid, order, x, z, start, F, drops = true, shut = null) {
  const out = Math.hypot(x - order.x, z - order.z) + 2;
  let W = holdLongestWalk(grid, order, F), FF = F, wide = false;
  if (W.len < HOLD.shortWalk) {
    const F2 = holdFlood(grid, order, start, Math.max(CMD_RADIUS + HOLD.rimWide, out), null, drops, shut);
    if (F2.places.length > F.places.length) { const W2 = holdLongestWalk(grid, order, F2); if (W2.len > W.len) { W = W2; FF = F2; wide = true; } }
  }
  if (W.way.length < 2) return null;
  // the walk begins at its end nearer the unit, and is walked to by the flood's own steps
  const last = W.way.length - 1;
  if (Math.hypot(W.way[last].x - x, W.way[last].z - z) < Math.hypot(W.way[0].x - x, W.way[0].z - z)) { W.way.reverse(); W.nodes.reverse(); }
  const inWay = holdWayTo(grid, FF, start, W.nodes[0]);
  return { st: inWay.length ? 'enter' : 'path', then: 'path', kind: wide ? 'walk-wide' : 'walk', way: inWay.length ? inWay : W.way, wi: 0, path: W.way, dir: 1, len: W.len };
}

// THE LAST RING: the order's ring walked as it always was — the tangent, the spring and the wall flip, nothing planned and
// nothing learnt
const holdLastRing = () => ({ st: 'arc', then: 'arc', kind: 'ring', whole: true, r: CMD_RADIUS, a0: 0, lo: -Math.PI, hi: Math.PI, way: [], wi: 0, lost: true });

// THE PLAN of a hold that begins with the unit at (x, z) on the floor `floorY`, for `order` ({ x, z, y }): null where there is
// no grid (the hold is then walked by the driver's own lines, as it always was). `kind`: 'whole' (the ring goes all the way
// round), 'arc' (an arc of the order's ring), 'arc-in' (of a ring nearer in), 'walk' / 'walk-wide' (the longest walk), 'ring'
// (the last ring: no place of the grid under the unit, or no walk from the one there is; 'lost' once a plan was given back for it).
export function planHold(grid, x, z, floorY, order) {
  if (!grid || !grid.walkStart || !grid.cellStart) return null;
  const start = holdNodeAt(grid, x, z, floorY);
  if (start < 0) return holdLastRing();
  const { posX, posZ, floor } = grid;
  // (a unit a reflex left outside the area, inside the leash: the flood reaches out to it, so the way back in is the flood's own)
  const F = holdFlood(grid, order, start, Math.max(CMD_RADIUS + HOLD.rim, Math.hypot(x - order.x, z - order.z) + 2));
  const ang = (n) => Math.atan2(posZ[n] - order.z, posX[n] - order.x), side = grid.cell + 0.5;
  const anyFloor = !F.places.some((n) => Math.abs(floor[n] - order.y) <= 2);
  let best = null;
  for (const r of [CMD_RADIUS, CMD_RADIUS - 4, CMD_RADIUS - 8]) {
    const band = F.places.filter((n) => Math.abs(Math.hypot(posX[n] - order.x, posZ[n] - order.z) - r) <= HOLD.band && (anyFloor || Math.abs(floor[n] - order.y) <= 2));
    const off = new Map();
    for (const entry of band) {   // (in the flood's order: an arc's entry is its place fewest steps from the unit)
      if (off.has(entry)) continue;
      off.set(entry, 0); const arc = [entry]; let lo = 0, hi = 0;
      for (let q = 0; q < arc.length; q += 1) {
        const n = arc[q], an = ang(n), on = off.get(n);
        for (const nb of band) {
          if (off.has(nb) || Math.abs(posX[nb] - posX[n]) > side || Math.abs(posZ[nb] - posZ[n]) > side) continue;
          let d = ang(nb) - an; d = Math.atan2(Math.sin(d), Math.cos(d));
          if (Math.abs(d) > HOLD.joinTurn) continue;   // (two places side by side ACROSS the ordered point are not along a ring)
          const o = on + d; off.set(nb, o); arc.push(nb); if (o < lo) lo = o; if (o > hi) hi = o;
        }
      }
      const whole = r === CMD_RADIUS && hi - lo >= 2 * Math.PI - HOLD.wholeGap, len = Math.min(hi - lo, 2 * Math.PI) * r;
      const score = len * (r === CMD_RADIUS ? HOLD.ringBias : 1);
      if (whole || !best || score > best.score) { best = { r, a0: ang(entry), lo, hi, whole, len, entry, score }; if (whole) break; }
    }
    if (best && best.whole) break;
  }
  if (best && (best.whole || best.len >= HOLD.minArc)) {
    const way = holdWayTo(grid, F, start, best.entry);
    // (a whole ring is walked out to as it always was — the spiral; the flood's way is kept for a press on that way out)
    if (best.whole) return { st: 'arc', then: 'arc', kind: 'whole', whole: true, r: best.r, a0: best.a0, lo: -Math.PI, hi: Math.PI, way, wi: 0 };
    return { st: way.length ? 'enter' : 'arc', then: 'arc', kind: best.r === CMD_RADIUS ? 'arc' : 'arc-in', whole: false, r: best.r, a0: best.a0, lo: best.lo, hi: best.hi, way, wi: 0 };
  }
  return holdWalkFrom(grid, order, x, z, start, F) ?? holdLastRing();
}

// a plan given up for the longest walk from where the unit stands — on the floor it stands on: no drop is taken (a plan that
// made no way may have counted on one a rail shuts), and no place the hold has learnt it cannot reach (`h.shut`); with no walk
// to be had, the last ring
function holdGiveUp(grid, h, order, x, z, floorY) {
  const start = grid ? holdNodeAt(grid, x, z, floorY, h.shut) : -1;
  const W = start >= 0 ? holdWalkFrom(grid, order, x, z, start, holdFlood(grid, order, start, Math.max(CMD_RADIUS + HOLD.rimWide, Math.hypot(x - order.x, z - order.z) + 2), null, false, h.shut), false, h.shut) : null;
  h.turns = null; h.watchAt = null;
  if (W) { Object.assign(h, W); h.gaveUp = true; h.entered = false; return; }
  holdLose(h);
}
// the plan given back for the last ring (`kind` 'lost')
function holdLose(h) {
  Object.assign(h, holdLastRing(), { kind: 'lost', turns: null, watchAt: null });
}

// THE HOLD'S STEP by its plan `h` (planHold's, kept on the order): the way to walk this tick from (x, z) — { x, z } a unit
// direction, `slow` the share of the hold's step to walk it at. `order` is the move order itself ({ x, z, y, orbitSign, lastAX,
// lastAZ, wallTicks }: the walk's sign and the wall flip's own fields are kept where they always were); `speed` the hold's step
// in units a second; `now` a clock in ms; `floorYOf()` the floor under the unit, asked only when a walk is planned anew.
export function holdLegs(grid, h, order, x, z, now, speed, floorYOf) {
  // THE WATCH: the way made, read every `watchMs`
  if (h.watchAt == null) { h.watchAt = now; h.watchWay = 0; } else h.watchWay += Math.hypot(x - h.wx, z - h.wz);
  h.wx = x; h.wz = z;
  if (now - h.watchAt >= HOLD.watchMs) {
    if (h.watchWay >= HOLD.watchWay) { h.good = (h.good ?? 0) + 1; if (h.good >= HOLD.goodRuns) h.fails = 0; }
    else if (!h.lost) {
      h.good = 0; h.fails = (h.fails ?? 0) + 1;
      if (h.fails > HOLD.fails) holdLose(h);
      else {
        // (the place it was walking to and could not reach — a thing the grid has no word of, or the unit has come off the
        //  floor its walk was on — is no place of this hold's from now on: the walk is planned anew from where the unit stands)
        const w = h.st === 'enter' || h.st === 'path' ? h.way[h.wi] : null;
        if (w && w.n != null) (h.shut ??= []).push(w.n);
        holdGiveUp(grid, h, order, x, z, floorYOf());
      }
    }
    h.watchAt = now; h.watchWay = 0;
  }
  if (h.st === 'enter') {
    let w = h.way[h.wi];
    while (w && Math.hypot(w.x - x, w.z - z) < HOLD.enterReach) { h.wi += 1; w = h.way[h.wi]; }
    if (w) { const l = Math.hypot(w.x - x, w.z - z) || 1; return { x: (w.x - x) / l, z: (w.z - z) / l, slow: 1 }; }
    h.st = h.then; h.entered = true;
    if (h.st === 'path') { h.way = h.path; h.wi = 0; h.dir = 1; }
    order.lastAX = null; order.wallTicks = 0;
  }
  if (h.st === 'path') {   // there and back along the walk's places
    if (h.wi < 0 || h.wi >= h.way.length) h.wi = Math.max(0, Math.min(h.way.length - 1, h.wi));
    let w = h.way[h.wi];
    const end = h.wi === 0 || h.wi === h.way.length - 1;
    if (Math.hypot(w.x - x, w.z - z) < (end ? HOLD.endReach : HOLD.stepReach)) {
      if (h.wi + h.dir < 0 || h.wi + h.dir >= h.way.length) { h.dir = -h.dir; order.orbitSign = -order.orbitSign; }
      h.wi += h.dir; w = h.way[h.wi];
    }
    const l = Math.hypot(w.x - x, w.z - z) || 1;
    // (a short walk at a slower pace: the way between its two turn-rounds — the walk less the reach at each end — takes `legS`)
    return { x: (w.x - x) / l, z: (w.z - z) / l, slow: Math.min(1, Math.max(HOLD.slowest, (h.len - 2 * HOLD.endReach) / HOLD.legS) / speed) };
  }
  // 'arc': the walk round at the plan's radius — the tangent and the spring the ring was always walked by — turned round at the arc's ends
  let rx = x - order.x, rz = z - order.z;
  const d = Math.hypot(rx, rz);
  if (d < 0.1) { rx = 1; rz = 0; } else { rx /= d; rz /= d; }
  const mid = (h.lo + h.hi) / 2;
  let o = Math.atan2(rz, rx) - h.a0 - mid; o = Math.atan2(Math.sin(o), Math.cos(o)) + mid;
  const turned = () => {   // (an arc turned round too often is no walk: the longest walk instead)
    const t = (h.turns ??= []); t.push(now); while (t.length && now - t[0] > HOLD.fastMs) t.shift();
    return t.length >= HOLD.fastTurns;
  };
  let fast = false;
  if (!h.whole) {
    if (order.orbitSign > 0 && o >= h.hi) { order.orbitSign = -1; fast = turned(); }
    else if (order.orbitSign < 0 && o <= h.lo) { order.orbitSign = 1; fast = turned(); }
  }
  // THE WALL FLIP stays under the plan, and what it meets is learnt: on the way out to the ring, the flood's way is taken; on
  // the arc, that end of it is moved to here (a whole ring gets its two ends, one each side of the thing)
  if (order.lastAX != null) {
    if (Math.hypot(x - order.lastAX, z - order.lastAZ) < HOLD.press) {
      order.wallTicks = (order.wallTicks ?? 0) + 1;
      if (order.wallTicks >= HOLD.pressTicks) {
        order.wallTicks = 0;
        if (d < h.r - HOLD.outShort && h.way && h.wi < h.way.length && !h.entered) { h.st = 'enter'; order.lastAX = null; const w = h.way[h.wi], l = Math.hypot(w.x - x, w.z - z) || 1; return { x: (w.x - x) / l, z: (w.z - z) / l, slow: 1 }; }
        if (h.lost) {
          // (the last ring: turned round with nothing learnt, as the ring always was — but never twice inside `lastGap`: shut in
          //  on both sides, the unit rocks where it is and does not shake)
          if (now - (h.flipAt ?? -1e9) >= HOLD.lastGap) { h.flipAt = now; order.orbitSign = -order.orbitSign; }
        } else {
          if (h.whole) { h.whole = false; if (order.orbitSign > 0) { h.hi = o - HOLD.learn; h.lo = o + HOLD.learn - 2 * Math.PI; } else { h.lo = o + HOLD.learn; h.hi = o - HOLD.learn + 2 * Math.PI; } }
          else if (order.orbitSign > 0) h.hi = Math.min(h.hi, o - HOLD.learn);
          else h.lo = Math.max(h.lo, o + HOLD.learn);
          order.orbitSign = -order.orbitSign;
          fast = turned() || (h.hi - h.lo) * h.r < HOLD.minArc;
        }
      }
    } else order.wallTicks = 0;
  }
  order.lastAX = x; order.lastAZ = z;
  if (fast && !h.lost) {
    holdGiveUp(grid, h, order, x, z, floorYOf());
    if (h.st !== 'arc') return holdLegs(grid, h, order, x, z, now, speed, floorYOf);
  }
  const pull = Math.max(-1, Math.min(1, (h.r - d) * 0.25));
  const tx = -rz * order.orbitSign + rx * pull, tz = rx * order.orbitSign + rz * pull, l = Math.hypot(tx, tz) || 1;
  return { x: tx / l, z: tz / l, slow: 1 };
}
