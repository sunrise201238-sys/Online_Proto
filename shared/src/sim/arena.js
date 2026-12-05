// Arena (map) data — pure JS. The shared sim only needs the obstacles,
// surfaces, and spawn positions for collision and respawn logic. Mesh
// creation stays client-side.

import { GROUND_BASE_Y } from './constants.js';
import { obstaclesNearPoint } from './physics.js';   // (markFloorTops: the surfaces near a box, 2026-10-25)
import { ladderRow } from './ladder.js';   // (ARENA_LADDERS: the rows in the model's metres)
import { padRow } from './pads.js';   // (ARENA_PADS: the transporters' rows in the model's metres, b1105fk)

// Each obstacle is an axis-aligned bounding box (AABB) used for unit and
// projectile collision. Optional flags:
//   topBuffer    — units above maxY+topBuffer are NOT colliding (for jumping
//                  over short obstacles); default 4.
//   noProjectile — projectiles pass through (for unit-only fences).
//   blocksBotSight — bot LINE OF SIGHT treats this box as opaque even when
//                  noProjectile lets bullets through. For invisible movement
//                  bars (Streets' under-slope walls): a see-through wall the
//                  bot cannot walk through defeats every Maze trigger and
//                  the bot paces against it (2026-08-13).
//
// Surfaces describe walkable ground at non-zero heights (platforms, ramps).
// heightAt(x, z) returns the surface Y for a point inside the surface bbox.

// Per-map play-area half-extents. Wall obstacles are placed at ±halfX
// (along X) and ±halfZ (along Z) — same positions where the offline
// `addBoundaryIndicator` helper draws its red ground stripes inside
// client/src/main.js. Lobby and Station never had an indicator in offline
// either, so they fall back to the original ±138 outer cannon-wall extent.
// Any map id not listed here defaults to ±138 (matching the previous
// global behaviour).
const MAP_BOUNDARY = {
  arena1:     { halfX: 120, halfZ: 120 },  // Plain Field
  arena2:     { halfX: 136, halfZ: 104 },  // Streets (halfX +8: map extended for the doubled bridge, 2026-08-14; halfZ +12 for the doubled avenue, b1105qe)
  factory:    { halfX: 130, halfZ: 105 },
  factory2:   { halfX: 130, halfZ: 105 },
  square:     { halfX: 116, halfZ: 106 },
  lobby:      { halfX: 138, halfZ: 138 },
  station:    { halfX: 138, halfZ: 154.5 },   // (halfZ +16.5 for the railroad 2.5 times as wide, b1105qe)
  flashpoint: { halfX: 110, halfZ:  75 },
  airport:    { halfX: 138, halfZ: 112 },
  town:       { halfX: 270, halfZ: 200 },   // Invasion Map, the town block (135 x 100 m at 4 units per metre)
  cqb:        { halfX: 207.9, halfZ: 151.4 },   // the Military Forest scene's close-quarters yard (104 x 76 m at 4 units per metre; 1.5513 m per model unit, the user's pick with the map scale test, 2026-12-03)
  camp:       { halfX: 262.8, halfZ: 373.9 },   // the same scene's tent camp, out to the outer edges of the roads that ring it (131 x 187 m at 4 units per metre; CQB's 1.5513 m per model unit)
  spacecraft: { halfX: 240, halfZ: 140, ceil: 5.2 },   // The Skeld (Among Us), the whole ship (118 x 69 m at 4 units per metre, 14 m per model unit)
  dust:       { halfX: 227.6, halfZ: 355.6 },   // Dust2-short, the middle of the map — the site, the pit, the yards (114 x 178 m at 4 units per metre, 142.23 m per model unit)
  warehouse:  { halfX: 76, halfZ: 124 },   // Map 79 (Void): the container cluster and its copy turned 180°, set end to end (38 x 62 m at 4 units per metre, 1 m per model unit; the plain beyond the red edge)
  compound:   { halfX: 300.2, halfZ: 348.4, open: ['west', 'north'] },   // cs_compound, the fenced compound and its surroundings (150 x 174 m at 4 units per metre, 1.34 m per model unit, the user's pick with the map scale test); no slab on the west and the north: the model's wall and fences are the edge there (user 2026-10-24)
  hospital:   { halfX: 213.7, halfZ: 191.6 },   // the animal hospital, its lawn and the road east of the fence (107 x 96 m at 4 units per metre; 0.37 m per model unit, the user's pick with the map scale test, 2026-10-28; the served copy scaled to metres); the parking beyond the road's wall stands as background
  district:   { halfX: 393.4, halfZ: 547.4 },   // the Jujutsu Shenanigans city block inside its wall and the station plaza south of it (197 x 274 m at 4 units per metre; 28 m per model unit — the unit is 100 Roblox studs of 0.28 m; the served copy scaled to metres); the dark beside the plaza is walled by the map's VOID data
  neon:       { halfX: 384, halfZ: 192, ceil: 104 },   // Downtown Echo (miniroyale.io), the model's ground grid: the main street, the cross street, the lots (192 x 96 m at 4 units per metre, 1 m per model unit); ceil 104: no body's feet over 26 m above the street, the skybridge's roof the highest place to stand (user 2026-10-31) — the towers over it carry no boxes
  backrooms:  { halfX: 109.6, halfZ: 114.4, ceil: 15.2 },   // Original Backrooms, the whole hall (55 x 57 m at 4 units per metre, 2 m per model unit)
  backrooms_anomaly:{ halfX: 109.6, halfZ: 114.4, ceil: 15.2 },   // Original Backrooms, the whole hall (55 x 57 m at 4 units per metre, 2 m per model unit)
};
const BOUNDARY_WALL_THICKNESS = 2;
const BOUNDARY_WALL_HEIGHT = 16;

function makeBoundaryObstacles(mapKey) {
  const { halfX, halfZ, open = [] } = MAP_BOUNDARY[mapKey] ?? { halfX: 138, halfZ: 138 };
  const T = BOUNDARY_WALL_THICKNESS;
  const H2 = BOUNDARY_WALL_HEIGHT * 2;
  // The slabs start AT the play extent and reach outward (alignment check
  // 2026-10-09): they used to straddle it, so online a 2 u strip inside every
  // map edge was solid that the offline arena (whose own perimeter walls sit
  // at HALF..HALF+2, outside the field, addBoundaryIndicator) leaves open —
  // the bots planned and hid differently along the edges in the two modes.
  // (`open` on a modelled map's row names the sides — east +x, west -x, south +z, north -z, the compass of the F4
  // line — that get no slab: the model's own wall or fence inside the crop is the edge there, read by the generator
  // as every other thing; a slab a metre or two inside it was an invisible wall the visual did not add up to, user
  // 2026-10-24. The client draws no red line on an open side either.)
  return [
    { side: 'east',  minX: halfX,          maxX: halfX + 2 * T,   minZ: -halfZ - 2 * T, maxZ:  halfZ + 2 * T, minY: 0, maxY: H2, topBuffer: H2 },
    { side: 'west',  minX: -halfX - 2 * T, maxX: -halfX,          minZ: -halfZ - 2 * T, maxZ:  halfZ + 2 * T, minY: 0, maxY: H2, topBuffer: H2 },
    { side: 'south', minX: -halfX,         maxX:  halfX,          minZ:  halfZ,         maxZ:  halfZ + 2 * T, minY: 0, maxY: H2, topBuffer: H2 },
    { side: 'north', minX: -halfX,         maxX:  halfX,          minZ: -halfZ - 2 * T, maxZ: -halfZ,         minY: 0, maxY: H2, topBuffer: H2 }
  ].filter((o) => !open.includes(o.side)).map(({ side, ...o }) => o);
}

function buildPlainField() {
  return {
    mapKey: 'arena1',
    obstacles: makeBoundaryObstacles('arena1'),
    surfaces: [],
    spawns: {
      p1: { x: -24, y: GROUND_BASE_Y, z: 0 },
      p2: { x: 24, y: GROUND_BASE_Y, z: 0 }
    }
  };
}

const GENERATED_ARENA_COLLISION_DATA = {
  "backrooms": {
    // 69 boxes and 5 floors from street-seed rule 2026-10-24 by shared/tools/glb_collision.mjs: crop x 0.5999999999999996 z 1.4000000000000004 (metres) at the origin, 4 units per metre, the street at y 0.
    "obstacles": [
      {"minX": -117.6, "maxX": 118.4, "minZ": -122.4, "maxZ": -106.4, "minY": 0, "maxY": 100},
      {"minX": -117.6, "maxX": -103.6, "minZ": -106.4, "maxZ": 122.6, "minY": 0, "maxY": 100},
      {"minX": -103.6, "maxX": -102.6, "minZ": -106.4, "maxZ": -103.4, "minY": 0, "maxY": 2.4, "topBuffer": 0.8},
      {"minX": -102.6, "maxX": 100.4, "minZ": -106.4, "maxZ": -105.4, "minY": 0, "maxY": 22},
      {"minX": 100.4, "maxX": 118.4, "minZ": -106.4, "maxZ": 122.6, "minY": 0, "maxY": 100},
      {"minX": -102.6, "maxX": -100.6, "minZ": -105.4, "maxZ": 94.6, "minY": 0, "maxY": 22},
      {"minX": -100.6, "maxX": 97.4, "minZ": -105.4, "maxZ": -104.4, "minY": 0, "maxY": 2.42, "topBuffer": 0.8},
      {"minX": 97.4, "maxX": 100.4, "minZ": -105.4, "maxZ": -103.4, "minY": 0, "maxY": 22},
      {"minX": -100.6, "maxX": 97.4, "minZ": -104.4, "maxZ": -103.92, "minY": 0, "maxY": 22},
      {"minX": -103.6, "maxX": -102.6, "minZ": -103.4, "maxZ": 91.6, "minY": 0, "maxY": 100},
      {"minX": 97.4, "maxX": 98.4, "minZ": -103.4, "maxZ": 94.6, "minY": 0, "maxY": 22},
      {"minX": 98.4, "maxX": 99.4, "minZ": -103.4, "maxZ": 91.6, "minY": 0, "maxY": 2.42, "topBuffer": 0.8},
      {"minX": 99.4, "maxX": 100.4, "minZ": -103.4, "maxZ": 94.6, "minY": 0, "maxY": 22},
      {"minX": -74.13, "maxX": -73.13, "minZ": -84.1, "maxZ": -8.4, "minY": 0, "maxY": 22},
      {"minX": -50.2, "maxX": -5.16, "minZ": -77.69, "maxZ": -77.4, "minY": 0, "maxY": 22},
      {"minX": -50.2, "maxX": -49.6, "minZ": -77.4, "maxZ": -76.04, "minY": 0, "maxY": 22},
      {"minX": -49.6, "maxX": -31.6, "minZ": -77.4, "maxZ": -76.4, "minY": 0, "maxY": 2.42, "topBuffer": 0.8},
      {"minX": -31.6, "maxX": -29.6, "minZ": -77.4, "maxZ": -32.53, "minY": 0, "maxY": 22},
      {"minX": -29.6, "maxX": -5.6, "minZ": -77.4, "maxZ": -76.4, "minY": 0, "maxY": 2.42, "topBuffer": 0.8},
      {"minX": -5.6, "maxX": -5.16, "minZ": -77.4, "maxZ": -76.04, "minY": 0, "maxY": 22},
      {"minX": -49.6, "maxX": -31.6, "minZ": -76.4, "maxZ": -76.04, "minY": 0, "maxY": 22},
      {"minX": -29.6, "maxX": -5.6, "minZ": -76.4, "maxZ": -76.04, "minY": 0, "maxY": 22},
      {"minX": -15.6, "maxX": 65.63, "minZ": -48.18, "maxZ": -47.4, "minY": 0, "maxY": 24},
      {"minX": -15.6, "maxX": -14.6, "minZ": -47.4, "maxZ": -32.16, "minY": 0, "maxY": 24},
      {"minX": -14.6, "maxX": 65.4, "minZ": -47.4, "maxZ": -34.4, "minY": 0, "maxY": 100},
      {"minX": 65.4, "maxX": 65.63, "minZ": -47.4, "maxZ": -32.16, "minY": 0, "maxY": 24},
      {"minX": -14.6, "maxX": 62.4, "minZ": -34.4, "maxZ": -33.4, "minY": 0, "maxY": 2.4, "topBuffer": 0.8},
      {"minX": 62.4, "maxX": 64.4, "minZ": -34.4, "maxZ": 31.76, "minY": 0, "maxY": 24},
      {"minX": 64.4, "maxX": 65.4, "minZ": -34.4, "maxZ": -32.4, "minY": 0, "maxY": 2.35, "topBuffer": 0.8},
      {"minX": -14.6, "maxX": 10.4, "minZ": -33.4, "maxZ": -32.4, "minY": 0, "maxY": 2.42, "topBuffer": 0.8},
      {"minX": 10.4, "maxX": 12.4, "minZ": -33.4, "maxZ": -32.4, "minY": 0, "maxY": 20},
      {"minX": 12.4, "maxX": 62.4, "minZ": -33.4, "maxZ": -32.4, "minY": 0, "maxY": 2.42, "topBuffer": 0.8},
      {"minX": -14.6, "maxX": 13.4, "minZ": -32.4, "maxZ": -31.4, "minY": 0, "maxY": 24},
      {"minX": 13.4, "maxX": 22.4, "minZ": -32.4, "maxZ": -31.4, "minY": 0, "maxY": 2.4, "topBuffer": 0.8},
      {"minX": 22.4, "maxX": 62.4, "minZ": -32.4, "maxZ": -31.4, "minY": 0, "maxY": 24},
      {"minX": 64.4, "maxX": 65.4, "minZ": -32.4, "maxZ": -32.16, "minY": 0, "maxY": 24},
      {"minX": 10.62, "maxX": 12.4, "minZ": -31.4, "maxZ": -6.61, "minY": 0, "maxY": 20},
      {"minX": 12.4, "maxX": 23.07, "minZ": -31.4, "maxZ": -31.22, "minY": 0, "maxY": 24},
      {"minX": -74.21, "maxX": -72.52, "minZ": 5.01, "maxZ": 81.09, "minY": 0, "maxY": 22},
      {"minX": -57.83, "maxX": -55.6, "minZ": 33.16, "maxZ": 33.6, "minY": 0, "maxY": 18},
      {"minX": -55.6, "maxX": -53.64, "minZ": 33.16, "maxZ": 81.6, "minY": 0, "maxY": 22},
      {"minX": -46.06, "maxX": -45.6, "minZ": 33.16, "maxZ": 81.6, "minY": 0, "maxY": 22},
      {"minX": -45.6, "maxX": -44.6, "minZ": 33.16, "maxZ": 33.6, "minY": 0, "maxY": 18},
      {"minX": -44.6, "maxX": -43.6, "minZ": 33.16, "maxZ": 81.6, "minY": 0, "maxY": 22},
      {"minX": -43.6, "maxX": -16.95, "minZ": 33.16, "maxZ": 33.6, "minY": 0, "maxY": 18},
      {"minX": -58.6, "maxX": -57.6, "minZ": 33.6, "maxZ": 62.6, "minY": 0, "maxY": 18},
      {"minX": -57.6, "maxX": -55.6, "minZ": 33.6, "maxZ": 80.6, "minY": 0, "maxY": 2.42, "topBuffer": 0.8},
      {"minX": -45.6, "maxX": -44.6, "minZ": 33.6, "maxZ": 80.6, "minY": 0, "maxY": 2.42, "topBuffer": 0.8},
      {"minX": -43.6, "maxX": -17.6, "minZ": 33.6, "maxZ": 80.6, "minY": 0, "maxY": 2.42, "topBuffer": 0.8},
      {"minX": -17.6, "maxX": -16.95, "minZ": 33.6, "maxZ": 80.6, "minY": 0, "maxY": 18},
      {"minX": -58.77, "maxX": -58.6, "minZ": 61.67, "maxZ": 71.85, "minY": 0, "maxY": 18},
      {"minX": -58.6, "maxX": -57.6, "minZ": 62.6, "maxZ": 71.6, "minY": 0, "maxY": 2.4, "topBuffer": 0.8},
      {"minX": -58.6, "maxX": -57.6, "minZ": 71.6, "maxZ": 80.6, "minY": 0, "maxY": 18},
      {"minX": -57.83, "maxX": -55.6, "minZ": 80.6, "maxZ": 81.6, "minY": 0, "maxY": 22},
      {"minX": -45.6, "maxX": -44.6, "minZ": 80.6, "maxZ": 81.6, "minY": 0, "maxY": 22},
      {"minX": -43.6, "maxX": -16.95, "minZ": 80.6, "maxZ": 81.6, "minY": 0, "maxY": 22},
      {"minX": -103.6, "maxX": -102.6, "minZ": 91.6, "maxZ": 94.6, "minY": 0, "maxY": 2.4, "topBuffer": 0.8},
      {"minX": -100.6, "maxX": 97.4, "minZ": 92.14, "maxZ": 92.6, "minY": 0, "maxY": 22},
      {"minX": 98.4, "maxX": 99.4, "minZ": 91.6, "maxZ": 92.6, "minY": 0, "maxY": 22},
      {"minX": -100.6, "maxX": 97.4, "minZ": 92.6, "maxZ": 93.6, "minY": 0, "maxY": 2.42, "topBuffer": 0.8},
      {"minX": 98.4, "maxX": 99.4, "minZ": 92.6, "maxZ": 93.6, "minY": 0, "maxY": 2.42, "topBuffer": 0.8},
      {"minX": -100.6, "maxX": 97.4, "minZ": 93.6, "maxZ": 94.6, "minY": 0, "maxY": 22},
      {"minX": 98.4, "maxX": 99.4, "minZ": 93.6, "maxZ": 94.6, "minY": 0, "maxY": 22},
      {"minX": -103.6, "maxX": -102.6, "minZ": 94.6, "maxZ": 122.6, "minY": 0, "maxY": 100},
      {"minX": -102.6, "maxX": -100.6, "minZ": 94.6, "maxZ": 96.6, "minY": 0, "maxY": 2.42, "topBuffer": 0.8},
      {"minX": -100.6, "maxX": 97.4, "minZ": 94.6, "maxZ": 122.6, "minY": 0, "maxY": 100},
      {"minX": 97.4, "maxX": 100.4, "minZ": 94.6, "maxZ": 96.6, "minY": 0, "maxY": 2.42, "topBuffer": 0.8},
      {"minX": -102.6, "maxX": -100.6, "minZ": 96.6, "maxZ": 122.6, "minY": 0, "maxY": 100},
      {"minX": 97.4, "maxX": 100.4, "minZ": 96.6, "maxZ": 122.6, "minY": 0, "maxY": 100}
    ],
    "surfaces": [
      {"minX": -57.6, "maxX": -55.6, "minZ": 33.6, "maxZ": 80.6, "maxTop": 2.42, "type": "flat", "top": 2.42, "lid": 1},
      {"minX": -43.6, "maxX": -17.6, "minZ": 33.6, "maxZ": 80.6, "maxTop": 2.42, "type": "flat", "top": 2.42, "lid": 1},
      {"minX": -102.6, "maxX": -100.6, "minZ": 94.6, "maxZ": 96.6, "maxTop": 2.42, "type": "flat", "top": 2.42, "lid": 1},
      {"minX": 97.4, "maxX": 100.4, "minZ": 94.6, "maxZ": 96.6, "maxTop": 2.42, "type": "flat", "top": 2.42, "lid": 1},
      {"minX": -58.6, "maxX": -57.6, "minZ": 62.6, "maxZ": 71.6, "maxTop": 2.4, "type": "flat", "top": 2.4, "lid": 1}
    ]
  },
  "backrooms_anomaly": {
    // 57 boxes and 9 floors from guards; void walls only a body wide, enclosed gaps join things; things down to the sunken floor beside them; Town slot lidded; Dust basin read to 5.5 m under the street (2026-10-22) by shared/tools/glb_collision.mjs: crop x 0.5999999999999996 z 1.4000000000000004 (metres) at the origin, 4 units per metre, the street at y 0.
    "obstacles": [
      {"minX": -117.6, "maxX": 118.4, "minZ": -122.4, "maxZ": -113.4, "minY": 0, "maxY": 100},
      {"minX": -117.6, "maxX": -105.6, "minZ": -113.4, "maxZ": 122.6, "minY": 0, "maxY": 100},
      {"minX": 100.4, "maxX": 118.4, "minZ": -113.4, "maxZ": 122.6, "minY": 0, "maxY": 100},
      {"minX": -102.4, "maxX": 100.4, "minZ": -106.16, "maxZ": -105.4, "minY": 0, "maxY": 22},
      {"minX": -102.4, "maxX": -100.6, "minZ": -105.4, "maxZ": 94.6, "minY": 0, "maxY": 22},
      {"minX": -100.6, "maxX": 97.4, "minZ": -105.4, "maxZ": -104.4, "minY": 0, "maxY": 2.42, "topBuffer": 0.8},
      {"minX": 97.4, "maxX": 100.4, "minZ": -105.4, "maxZ": -103.4, "minY": 0, "maxY": 22},
      {"minX": -100.6, "maxX": 97.4, "minZ": -104.4, "maxZ": -103.92, "minY": 0, "maxY": 22},
      {"minX": 97.4, "maxX": 98.4, "minZ": -103.4, "maxZ": 94.47, "minY": 0, "maxY": 22},
      {"minX": 98.4, "maxX": 99.4, "minZ": -103.4, "maxZ": 91.6, "minY": 0, "maxY": 2.42, "topBuffer": 0.8},
      {"minX": 99.4, "maxX": 100.4, "minZ": -103.4, "maxZ": 94.47, "minY": 0, "maxY": 22},
      {"minX": -74.13, "maxX": -73.13, "minZ": -84.1, "maxZ": -8.4, "minY": 0, "maxY": 22},
      {"minX": -50.2, "maxX": -5.16, "minZ": -77.69, "maxZ": -77.4, "minY": 0, "maxY": 22},
      {"minX": -50.2, "maxX": -49.6, "minZ": -77.4, "maxZ": -76.04, "minY": 0, "maxY": 22},
      {"minX": -49.6, "maxX": -31.6, "minZ": -77.4, "maxZ": -76.4, "minY": 0, "maxY": 2.42, "topBuffer": 0.8},
      {"minX": -31.6, "maxX": -29.6, "minZ": -77.4, "maxZ": -32.53, "minY": 0, "maxY": 22},
      {"minX": -29.6, "maxX": -5.6, "minZ": -77.4, "maxZ": -76.4, "minY": 0, "maxY": 2.42, "topBuffer": 0.8},
      {"minX": -5.6, "maxX": -5.16, "minZ": -77.4, "maxZ": -76.04, "minY": 0, "maxY": 22},
      {"minX": -49.6, "maxX": -31.6, "minZ": -76.4, "maxZ": -76.04, "minY": 0, "maxY": 22},
      {"minX": -29.6, "maxX": -5.6, "minZ": -76.4, "maxZ": -76.04, "minY": 0, "maxY": 22},
      {"minX": -15.6, "maxX": 65.63, "minZ": -48.18, "maxZ": -47.4, "minY": 0, "maxY": 24},
      {"minX": -15.6, "maxX": -14.6, "minZ": -47.4, "maxZ": -32.16, "minY": 0, "maxY": 24},
      {"minX": 65.4, "maxX": 65.63, "minZ": -47.4, "maxZ": -32.16, "minY": 0, "maxY": 24},
      {"minX": 62.4, "maxX": 64.4, "minZ": -33.78, "maxZ": 31.76, "minY": 0, "maxY": 24},
      {"minX": 64.4, "maxX": 65.4, "minZ": -34.4, "maxZ": -32.4, "minY": 0, "maxY": 2.35, "topBuffer": 0.8},
      {"minX": 10.62, "maxX": 12.27, "minZ": -32.93, "maxZ": -32.4, "minY": 0, "maxY": 20},
      {"minX": -14.6, "maxX": 13.04, "minZ": -32.4, "maxZ": -31.4, "minY": 0, "maxY": 24},
      {"minX": 22.91, "maxX": 62.4, "minZ": -32.32, "maxZ": -31.4, "minY": 0, "maxY": 24},
      {"minX": 64.4, "maxX": 65.4, "minZ": -32.4, "maxZ": -32.16, "minY": 0, "maxY": 24},
      {"minX": 10.62, "maxX": 12.4, "minZ": -31.4, "maxZ": -6.61, "minY": 0, "maxY": 20},
      {"minX": 12.4, "maxX": 23.07, "minZ": -31.4, "maxZ": -31.22, "minY": 0, "maxY": 24},
      {"minX": -74.21, "maxX": -72.52, "minZ": 5.01, "maxZ": 81.09, "minY": 0, "maxY": 22},
      {"minX": -57.83, "maxX": -55.6, "minZ": 33.16, "maxZ": 33.6, "minY": 0, "maxY": 18},
      {"minX": -55.6, "maxX": -53.64, "minZ": 33.16, "maxZ": 81.6, "minY": 0, "maxY": 22},
      {"minX": -46.06, "maxX": -45.6, "minZ": 33.16, "maxZ": 81.6, "minY": 0, "maxY": 22},
      {"minX": -45.6, "maxX": -44.6, "minZ": 33.16, "maxZ": 33.6, "minY": 0, "maxY": 18},
      {"minX": -44.6, "maxX": -43.6, "minZ": 33.16, "maxZ": 81.6, "minY": 0, "maxY": 22},
      {"minX": -43.6, "maxX": -16.95, "minZ": 33.16, "maxZ": 33.6, "minY": 0, "maxY": 18},
      {"minX": -58.6, "maxX": -57.6, "minZ": 33.6, "maxZ": 62.6, "minY": 0, "maxY": 18},
      {"minX": -57.6, "maxX": -55.6, "minZ": 33.6, "maxZ": 80.6, "minY": 0, "maxY": 2.42, "topBuffer": 0.8},
      {"minX": -45.6, "maxX": -44.6, "minZ": 33.6, "maxZ": 80.6, "minY": 0, "maxY": 2.42, "topBuffer": 0.8},
      {"minX": -43.6, "maxX": -17.6, "minZ": 33.6, "maxZ": 80.6, "minY": 0, "maxY": 2.42, "topBuffer": 0.8},
      {"minX": -17.6, "maxX": -16.95, "minZ": 33.6, "maxZ": 80.6, "minY": 0, "maxY": 18},
      {"minX": -58.77, "maxX": -58.6, "minZ": 61.67, "maxZ": 71.85, "minY": 0, "maxY": 18},
      {"minX": -58.6, "maxX": -57.6, "minZ": 62.6, "maxZ": 71.6, "minY": 0, "maxY": 2.4, "topBuffer": 0.8},
      {"minX": -58.6, "maxX": -57.6, "minZ": 71.6, "maxZ": 80.6, "minY": 0, "maxY": 18},
      {"minX": -57.83, "maxX": -55.6, "minZ": 80.6, "maxZ": 81.6, "minY": 0, "maxY": 22},
      {"minX": -45.6, "maxX": -44.6, "minZ": 80.6, "maxZ": 81.6, "minY": 0, "maxY": 22},
      {"minX": -43.6, "maxX": -16.95, "minZ": 80.6, "maxZ": 81.6, "minY": 0, "maxY": 22},
      {"minX": -100.6, "maxX": 97.4, "minZ": 92.14, "maxZ": 92.6, "minY": 0, "maxY": 22},
      {"minX": 98.4, "maxX": 99.4, "minZ": 91.6, "maxZ": 92.6, "minY": 0, "maxY": 22},
      {"minX": -100.6, "maxX": 97.4, "minZ": 92.6, "maxZ": 93.6, "minY": 0, "maxY": 2.42, "topBuffer": 0.8},
      {"minX": 98.4, "maxX": 99.4, "minZ": 92.6, "maxZ": 93.6, "minY": 0, "maxY": 2.42, "topBuffer": 0.8},
      {"minX": -100.6, "maxX": 97.4, "minZ": 93.6, "maxZ": 93.79, "minY": 0, "maxY": 22},
      {"minX": 98.4, "maxX": 99.4, "minZ": 93.6, "maxZ": 94.47, "minY": 2.4, "maxY": 22},
      {"minX": -102.6, "maxX": -100.6, "minZ": 94.6, "maxZ": 96.6, "minY": 0, "maxY": 2.42, "topBuffer": 0.8},
      {"minX": -105.6, "maxX": 100.4, "minZ": 101.6, "maxZ": 122.6, "minY": 0, "maxY": 100}
    ],
    "surfaces": [
      {"minX": -57.6, "maxX": -55.6, "minZ": 33.6, "maxZ": 80.6, "maxTop": 2.42, "type": "flat", "top": 2.42, "lid": 1},
      {"minX": -43.6, "maxX": -17.6, "minZ": 33.6, "maxZ": 80.6, "maxTop": 2.42, "type": "flat", "top": 2.42, "lid": 1},
      {"minX": -102.6, "maxX": -100.6, "minZ": 94.6, "maxZ": 96.6, "maxTop": 2.42, "type": "flat", "top": 2.42, "lid": 1},
      {"minX": 64.4, "maxX": 65.4, "minZ": -34.4, "maxZ": -32.4, "maxTop": 2.35, "type": "flat", "top": 2.35, "lid": 1},
      {"minX": -58.6, "maxX": -57.6, "minZ": 62.6, "maxZ": 71.6, "maxTop": 2.4, "type": "flat", "top": 2.4, "lid": 1},
      {"minX": -13.6, "maxX": -12.6, "minZ": -33.4, "maxZ": -32.4, "maxTop": 2.4, "type": "plane", "y0": 0, "gx": 2.4, "gz": 0},
      {"minX": -12.6, "maxX": 10.4, "minZ": -33.4, "maxZ": -32.4, "maxTop": 2.4, "type": "plane", "y0": 0, "gx": 0, "gz": 2.4},
      {"minX": 12.4, "maxX": 62.4, "minZ": -33.4, "maxZ": -32.4, "maxTop": 2.4, "type": "plane", "y0": 0, "gx": 0, "gz": 2.4},
      {"minX": 98.4, "maxX": 99.4, "minZ": 94.6, "maxZ": 96.6, "maxTop": 2.4, "type": "plane", "y0": 0, "gx": 2.4, "gz": 0}
    ]
  },
  "factory2": {
    "obstacles": [
      {
        "minX": -132,
        "maxX": 132,
        "minZ": 105,
        "maxZ": 107,
        "minY": 0,
        "maxY": 22
      },
      {
        "minX": -132,
        "maxX": 132,
        "minZ": -107,
        "maxZ": -105,
        "minY": 0,
        "maxY": 22
      },
      {
        "minX": -132,
        "maxX": -130,
        "minZ": -107,
        "maxZ": 107,
        "minY": 0,
        "maxY": 22
      },
      {
        "minX": 130,
        "maxX": 132,
        "minZ": -107,
        "maxZ": 107,
        "minY": 0,
        "maxY": 22
      },
      {
        "minX": -130,
        "maxX": 130,
        "minZ": -105.3,
        "maxZ": -104.7,
        "minY": 0,
        "maxY": 0.8
      },
      {
        "minX": -130,
        "maxX": 130,
        "minZ": 104.7,
        "maxZ": 105.3,
        "minY": 0,
        "maxY": 0.8
      },
      {
        "minX": -59.8,
        "maxX": 59.8,
        "minZ": -31.8,
        "maxZ": 31.8,
        "minY": 0,
        "maxY": 3.7,
        "topBuffer": 0
      },
      {
        "minX": -52,
        "maxX": -8,
        "minZ": -32.5,
        "maxZ": -31.5,
        "minY": 4,
        "maxY": 12
      },
      {
        "minX": 8,
        "maxX": 52,
        "minZ": -32.5,
        "maxZ": -31.5,
        "minY": 4,
        "maxY": 12
      },
      {
        "minX": -52,
        "maxX": -8,
        "minZ": 31.5,
        "maxZ": 32.5,
        "minY": 4,
        "maxY": 12
      },
      {
        "minX": 8,
        "maxX": 52,
        "minZ": 31.5,
        "maxZ": 32.5,
        "minY": 4,
        "maxY": 12
      },
      {
        "minX": -60.5,
        "maxX": -59.5,
        "minZ": -32,
        "maxZ": -24,
        "minY": 4,
        "maxY": 12
      },
      {
        "minX": 59.5,
        "maxX": 60.5,
        "minZ": -32,
        "maxZ": -24,
        "minY": 4,
        "maxY": 12
      },
      {
        "minX": -60.5,
        "maxX": -59.5,
        "minZ": -8,
        "maxZ": 8,
        "minY": 4,
        "maxY": 12
      },
      {
        "minX": 59.5,
        "maxX": 60.5,
        "minZ": -8,
        "maxZ": 8,
        "minY": 4,
        "maxY": 12
      },
      {
        "minX": -60.5,
        "maxX": -59.5,
        "minZ": 24,
        "maxZ": 32,
        "minY": 4,
        "maxY": 12
      },
      {
        "minX": 59.5,
        "maxX": 60.5,
        "minZ": 24,
        "maxZ": 32,
        "minY": 4,
        "maxY": 12
      },
      {
        "minX": -82,
        "maxX": -60,
        "minZ": -22.799999999999997,
        "maxZ": -22,
        "minY": 0,
        "maxY": 6,
        "topBuffer": 0
      },
      {
        "minX": -82,
        "maxX": -60,
        "minZ": -10,
        "maxZ": -9.2,
        "minY": 0,
        "maxY": 6,
        "topBuffer": 0
      },
      {
        "minX": -82,
        "maxX": -60,
        "minZ": 9.2,
        "maxZ": 10,
        "minY": 0,
        "maxY": 6,
        "topBuffer": 0
      },
      {
        "minX": -82,
        "maxX": -60,
        "minZ": 22,
        "maxZ": 22.799999999999997,
        "minY": 0,
        "maxY": 6,
        "topBuffer": 0
      },
      {
        "minX": 60,
        "maxX": 82,
        "minZ": -22.799999999999997,
        "maxZ": -22,
        "minY": 0,
        "maxY": 6,
        "topBuffer": 0
      },
      {
        "minX": 60,
        "maxX": 82,
        "minZ": -10,
        "maxZ": -9.2,
        "minY": 0,
        "maxY": 6,
        "topBuffer": 0
      },
      {
        "minX": 60,
        "maxX": 82,
        "minZ": 9.2,
        "maxZ": 10,
        "minY": 0,
        "maxY": 6,
        "topBuffer": 0
      },
      {
        "minX": 60,
        "maxX": 82,
        "minZ": 22,
        "maxZ": 22.799999999999997,
        "minY": 0,
        "maxY": 6,
        "topBuffer": 0
      },
      {
        "minX": -3.5,
        "maxX": 3.5,
        "minZ": -23,
        "maxZ": -17,
        "minY": 4,
        "maxY": 12
      },
      {
        "minX": -3.7,
        "maxX": 3.7,
        "minZ": -23.2,
        "maxZ": -16.8,
        "minY": 12.05,
        "maxY": 12.55
      },
      {
        "minX": -3.5,
        "maxX": 3.5,
        "minZ": 17,
        "maxZ": 23,
        "minY": 4,
        "maxY": 12
      },
      {
        "minX": -3.7,
        "maxX": 3.7,
        "minZ": 16.8,
        "maxZ": 23.2,
        "minY": 12.05,
        "maxY": 12.55
      },
      {
        "minX": -2.6500000000000004,
        "maxX": -1.7500000000000002,
        "minZ": -2.25,
        "maxZ": 2.25,
        "minY": 4,
        "maxY": 13
      },
      {
        "minX": 1.7500000000000002,
        "maxX": 2.6500000000000004,
        "minZ": -2.25,
        "maxZ": 2.25,
        "minY": 4,
        "maxY": 13
      },
      {
        "minX": -2.8,
        "maxX": 2.8,
        "minZ": -2.25,
        "maxZ": 2.25,
        "minY": 12.65,
        "maxY": 14.15
      },
      {
        "minX": -2.7,
        "maxX": 2.7,
        "minZ": -2.1,
        "maxZ": 2.1,
        "minY": 3.9999999999999996,
        "maxY": 6.199999999999999
      },
      {
        "minX": -96,
        "maxX": -92,
        "minZ": -30,
        "maxZ": 30,
        "minY": 0.19999999999999996,
        "maxY": 2.5999999999999996,
        "topBuffer": 2
      },
      {
        "minX": -96.55,
        "maxX": -96.05,
        "minZ": -30,
        "maxZ": 30,
        "minY": 0.10000000000000009,
        "maxY": 2.9,
        "topBuffer": 2
      },
      {
        "minX": -91.95,
        "maxX": -91.45,
        "minZ": -30,
        "maxZ": 30,
        "minY": 0.10000000000000009,
        "maxY": 2.9,
        "topBuffer": 2
      },
      {
        "minX": -95.3,
        "maxX": -92.7,
        "minZ": -25.3,
        "maxZ": -22.7,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": -95.3,
        "maxX": -92.7,
        "minZ": -16.3,
        "maxZ": -13.7,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": -95.3,
        "maxX": -92.7,
        "minZ": -7.3,
        "maxZ": -4.7,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": -95.3,
        "maxX": -92.7,
        "minZ": 1.7,
        "maxZ": 4.3,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": -95.3,
        "maxX": -92.7,
        "minZ": 10.7,
        "maxZ": 13.3,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": -95.3,
        "maxX": -92.7,
        "minZ": 19.7,
        "maxZ": 22.3,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": 92,
        "maxX": 96,
        "minZ": -30,
        "maxZ": 30,
        "minY": 0.19999999999999996,
        "maxY": 2.5999999999999996,
        "topBuffer": 2
      },
      {
        "minX": 91.45,
        "maxX": 91.95,
        "minZ": -30,
        "maxZ": 30,
        "minY": 0.10000000000000009,
        "maxY": 2.9,
        "topBuffer": 2
      },
      {
        "minX": 96.05,
        "maxX": 96.55,
        "minZ": -30,
        "maxZ": 30,
        "minY": 0.10000000000000009,
        "maxY": 2.9,
        "topBuffer": 2
      },
      {
        "minX": 92.7,
        "maxX": 95.3,
        "minZ": -25.3,
        "maxZ": -22.7,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": 92.7,
        "maxX": 95.3,
        "minZ": -16.3,
        "maxZ": -13.7,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": 92.7,
        "maxX": 95.3,
        "minZ": -7.3,
        "maxZ": -4.7,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": 92.7,
        "maxX": 95.3,
        "minZ": 1.7,
        "maxZ": 4.3,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": 92.7,
        "maxX": 95.3,
        "minZ": 10.7,
        "maxZ": 13.3,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": 92.7,
        "maxX": 95.3,
        "minZ": 19.7,
        "maxZ": 22.3,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": -7,
        "maxX": 7,
        "minZ": -66.3,
        "maxZ": -65.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -7.1,
        "maxX": 7.1,
        "minZ": -66.4,
        "maxZ": -65.6,
        "minY": 8,
        "maxY": 8.3
      },
      {
        "minX": -7,
        "maxX": 7,
        "minZ": 65.7,
        "maxZ": 66.3,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -7.1,
        "maxX": 7.1,
        "minZ": 65.6,
        "maxZ": 66.4,
        "minY": 8,
        "maxY": 8.3
      },
      {
        "minX": -42.3,
        "maxX": -41.7,
        "minZ": -86,
        "maxZ": -74,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -42.4,
        "maxX": -41.6,
        "minZ": -86.1,
        "maxZ": -73.9,
        "minY": 8,
        "maxY": 8.3
      },
      {
        "minX": 41.7,
        "maxX": 42.3,
        "minZ": 74,
        "maxZ": 86,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 41.6,
        "maxX": 42.4,
        "minZ": 73.9,
        "maxZ": 86.1,
        "minY": 8,
        "maxY": 8.3
      },
      {
        "minX": -90,
        "maxX": -78,
        "minZ": 61.7,
        "maxZ": 62.3,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -90.1,
        "maxX": -77.9,
        "minZ": 61.6,
        "maxZ": 62.4,
        "minY": 8,
        "maxY": 8.3
      },
      {
        "minX": 78,
        "maxX": 90,
        "minZ": -62.3,
        "maxZ": -61.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 77.9,
        "maxX": 90.1,
        "minZ": -62.4,
        "maxZ": -61.6,
        "minY": 8,
        "maxY": 8.3
      },
      {
        "minX": -72.3,
        "maxX": -71.7,
        "minZ": -51,
        "maxZ": -41,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -72.4,
        "maxX": -71.6,
        "minZ": -51.1,
        "maxZ": -40.9,
        "minY": 8,
        "maxY": 8.3
      },
      {
        "minX": 71.7,
        "maxX": 72.3,
        "minZ": 41,
        "maxZ": 51,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 71.6,
        "maxX": 72.4,
        "minZ": 40.9,
        "maxZ": 51.1,
        "minY": 8,
        "maxY": 8.3
      },
      {
        "minX": -32.5,
        "maxX": -27.5,
        "minZ": -56.5,
        "maxZ": -47.5,
        "minY": 0,
        "maxY": 3.4
      },
      {
        "minX": -32.7,
        "maxX": -27.3,
        "minZ": -56.7,
        "maxZ": -47.3,
        "minY": 3.4,
        "maxY": 3.9
      },
      {
        "minX": -30.8,
        "maxX": -29.2,
        "minZ": -56,
        "maxZ": -53.599999999999994,
        "minY": 3.8499999999999996,
        "maxY": 5.35
      },
      {
        "minX": -27.65,
        "maxX": -27.15,
        "minZ": -56.5,
        "maxZ": -47.5,
        "minY": 3.8,
        "maxY": 8.399999999999999
      },
      {
        "minX": 27.5,
        "maxX": 32.5,
        "minZ": 47.5,
        "maxZ": 56.5,
        "minY": 0,
        "maxY": 3.4
      },
      {
        "minX": 27.3,
        "maxX": 32.7,
        "minZ": 47.3,
        "maxZ": 56.7,
        "minY": 3.4,
        "maxY": 3.9
      },
      {
        "minX": 29.2,
        "maxX": 30.8,
        "minZ": 48,
        "maxZ": 50.400000000000006,
        "minY": 3.8499999999999996,
        "maxY": 5.35
      },
      {
        "minX": 32.35,
        "maxX": 32.85,
        "minZ": 47.5,
        "maxZ": 56.5,
        "minY": 3.8,
        "maxY": 8.399999999999999
      },
      {
        "minX": -80.5,
        "maxX": -75.5,
        "minZ": 77.5,
        "maxZ": 86.5,
        "minY": 0,
        "maxY": 3.4
      },
      {
        "minX": -80.7,
        "maxX": -75.3,
        "minZ": 77.3,
        "maxZ": 86.7,
        "minY": 3.4,
        "maxY": 3.9
      },
      {
        "minX": -78.8,
        "maxX": -77.2,
        "minZ": 78,
        "maxZ": 80.4,
        "minY": 3.8499999999999996,
        "maxY": 5.35
      },
      {
        "minX": -75.65,
        "maxX": -75.15,
        "minZ": 77.5,
        "maxZ": 86.5,
        "minY": 3.8,
        "maxY": 8.399999999999999
      },
      {
        "minX": 75.5,
        "maxX": 80.5,
        "minZ": -86.5,
        "maxZ": -77.5,
        "minY": 0,
        "maxY": 3.4
      },
      {
        "minX": 75.3,
        "maxX": 80.7,
        "minZ": -86.7,
        "maxZ": -77.3,
        "minY": 3.4,
        "maxY": 3.9
      },
      {
        "minX": 77.2,
        "maxX": 78.8,
        "minZ": -86,
        "maxZ": -83.6,
        "minY": 3.8499999999999996,
        "maxY": 5.35
      },
      {
        "minX": 80.35,
        "maxX": 80.85,
        "minZ": -86.5,
        "maxZ": -77.5,
        "minY": 3.8,
        "maxY": 8.399999999999999
      },
      {
        "minX": -110.5,
        "maxX": -105.5,
        "minZ": -74.5,
        "maxZ": -65.5,
        "minY": 0,
        "maxY": 3.4
      },
      {
        "minX": -110.7,
        "maxX": -105.3,
        "minZ": -74.7,
        "maxZ": -65.3,
        "minY": 3.4,
        "maxY": 3.9
      },
      {
        "minX": -108.8,
        "maxX": -107.2,
        "minZ": -74,
        "maxZ": -71.6,
        "minY": 3.8499999999999996,
        "maxY": 5.35
      },
      {
        "minX": -105.65,
        "maxX": -105.15,
        "minZ": -74.5,
        "maxZ": -65.5,
        "minY": 3.8,
        "maxY": 8.399999999999999
      },
      {
        "minX": 105.5,
        "maxX": 110.5,
        "minZ": 65.5,
        "maxZ": 74.5,
        "minY": 0,
        "maxY": 3.4
      },
      {
        "minX": 105.3,
        "maxX": 110.7,
        "minZ": 65.3,
        "maxZ": 74.7,
        "minY": 3.4,
        "maxY": 3.9
      },
      {
        "minX": 107.2,
        "maxX": 108.8,
        "minZ": 66,
        "maxZ": 68.4,
        "minY": 3.8499999999999996,
        "maxY": 5.35
      },
      {
        "minX": 110.35,
        "maxX": 110.85,
        "minZ": 65.5,
        "maxZ": 74.5,
        "minY": 3.8,
        "maxY": 8.399999999999999
      },
      {
        "minX": -34.5,
        "maxX": -29.5,
        "minZ": 9.5,
        "maxZ": 18.5,
        "minY": 4,
        "maxY": 7.4
      },
      {
        "minX": -34.7,
        "maxX": -29.3,
        "minZ": 9.3,
        "maxZ": 18.7,
        "minY": 7.4,
        "maxY": 7.9
      },
      {
        "minX": -32.8,
        "maxX": -31.2,
        "minZ": 10,
        "maxZ": 12.399999999999999,
        "minY": 7.85,
        "maxY": 9.35
      },
      {
        "minX": -29.65,
        "maxX": -29.15,
        "minZ": 9.5,
        "maxZ": 18.5,
        "minY": 7.8,
        "maxY": 12.399999999999999
      },
      {
        "minX": 29.5,
        "maxX": 34.5,
        "minZ": -18.5,
        "maxZ": -9.5,
        "minY": 4,
        "maxY": 7.4
      },
      {
        "minX": 29.3,
        "maxX": 34.7,
        "minZ": -18.7,
        "maxZ": -9.3,
        "minY": 7.4,
        "maxY": 7.9
      },
      {
        "minX": 31.2,
        "maxX": 32.8,
        "minZ": -18,
        "maxZ": -15.600000000000001,
        "minY": 7.85,
        "maxY": 9.35
      },
      {
        "minX": 34.35,
        "maxX": 34.85,
        "minZ": -18.5,
        "maxZ": -9.5,
        "minY": 7.8,
        "maxY": 12.399999999999999
      },
      {
        "minX": 11.5,
        "maxX": 16.5,
        "minZ": -31.5,
        "maxZ": -22.5,
        "minY": 4,
        "maxY": 7.4
      },
      {
        "minX": 11.3,
        "maxX": 16.7,
        "minZ": -31.7,
        "maxZ": -22.3,
        "minY": 7.4,
        "maxY": 7.9
      },
      {
        "minX": 13.2,
        "maxX": 14.8,
        "minZ": -31,
        "maxZ": -28.6,
        "minY": 7.85,
        "maxY": 9.35
      },
      {
        "minX": 16.35,
        "maxX": 16.85,
        "minZ": -31.5,
        "maxZ": -22.5,
        "minY": 7.8,
        "maxY": 12.399999999999999
      },
      {
        "minX": -16.5,
        "maxX": -11.5,
        "minZ": 22.5,
        "maxZ": 31.5,
        "minY": 4,
        "maxY": 7.4
      },
      {
        "minX": -16.7,
        "maxX": -11.3,
        "minZ": 22.3,
        "maxZ": 31.7,
        "minY": 7.4,
        "maxY": 7.9
      },
      {
        "minX": -14.8,
        "maxX": -13.2,
        "minZ": 23,
        "maxZ": 25.4,
        "minY": 7.85,
        "maxY": 9.35
      },
      {
        "minX": -11.65,
        "maxX": -11.15,
        "minZ": 22.5,
        "maxZ": 31.5,
        "minY": 7.8,
        "maxY": 12.399999999999999
      },
      {
        "minX": -80.5,
        "maxX": -71.5,
        "minZ": -37,
        "maxZ": -31,
        "minY": 0,
        "maxY": 8.5
      },
      {
        "minX": -80.7,
        "maxX": -71.3,
        "minZ": -37.2,
        "maxZ": -30.8,
        "minY": 8.5,
        "maxY": 9.100000000000001
      },
      {
        "minX": -75,
        "maxX": -71.80000000000001,
        "minZ": -31.05,
        "maxZ": -30.55,
        "minY": 3.5,
        "maxY": 6.9
      },
      {
        "minX": -81.3,
        "maxX": -70.7,
        "minZ": -37.8,
        "maxZ": -30.2,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": 71.5,
        "maxX": 80.5,
        "minZ": 31,
        "maxZ": 37,
        "minY": 0,
        "maxY": 8.5
      },
      {
        "minX": 71.3,
        "maxX": 80.7,
        "minZ": 30.8,
        "maxZ": 37.2,
        "minY": 8.5,
        "maxY": 9.100000000000001
      },
      {
        "minX": 77,
        "maxX": 80.19999999999999,
        "minZ": 36.95,
        "maxZ": 37.45,
        "minY": 3.5,
        "maxY": 6.9
      },
      {
        "minX": 70.7,
        "maxX": 81.3,
        "minZ": 30.2,
        "maxZ": 37.8,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": -24.5,
        "maxX": -15.5,
        "minZ": -89,
        "maxZ": -83,
        "minY": 0,
        "maxY": 8.5
      },
      {
        "minX": -24.7,
        "maxX": -15.3,
        "minZ": -89.2,
        "maxZ": -82.8,
        "minY": 8.5,
        "maxY": 9.100000000000001
      },
      {
        "minX": -19,
        "maxX": -15.799999999999999,
        "minZ": -83.05,
        "maxZ": -82.55,
        "minY": 3.5,
        "maxY": 6.9
      },
      {
        "minX": -25.3,
        "maxX": -14.7,
        "minZ": -89.8,
        "maxZ": -82.2,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": 15.5,
        "maxX": 24.5,
        "minZ": 83,
        "maxZ": 89,
        "minY": 0,
        "maxY": 8.5
      },
      {
        "minX": 15.3,
        "maxX": 24.7,
        "minZ": 82.8,
        "maxZ": 89.2,
        "minY": 8.5,
        "maxY": 9.100000000000001
      },
      {
        "minX": 21,
        "maxX": 24.200000000000003,
        "minZ": 88.95,
        "maxZ": 89.45,
        "minY": 3.5,
        "maxY": 6.9
      },
      {
        "minX": 14.7,
        "maxX": 25.3,
        "minZ": 82.2,
        "maxZ": 89.8,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": -118.5,
        "maxX": -109.5,
        "minZ": -3,
        "maxZ": 3,
        "minY": 0,
        "maxY": 8.5
      },
      {
        "minX": -118.7,
        "maxX": -109.3,
        "minZ": -3.2,
        "maxZ": 3.2,
        "minY": 8.5,
        "maxY": 9.100000000000001
      },
      {
        "minX": -113,
        "maxX": -109.80000000000001,
        "minZ": 2.95,
        "maxZ": 3.45,
        "minY": 3.5,
        "maxY": 6.9
      },
      {
        "minX": -119.3,
        "maxX": -108.7,
        "minZ": -3.8,
        "maxZ": 3.8,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": 109.5,
        "maxX": 118.5,
        "minZ": -3,
        "maxZ": 3,
        "minY": 0,
        "maxY": 8.5
      },
      {
        "minX": 109.3,
        "maxX": 118.7,
        "minZ": -3.2,
        "maxZ": 3.2,
        "minY": 8.5,
        "maxY": 9.100000000000001
      },
      {
        "minX": 115,
        "maxX": 118.19999999999999,
        "minZ": 2.95,
        "maxZ": 3.45,
        "minY": 3.5,
        "maxY": 6.9
      },
      {
        "minX": 108.7,
        "maxX": 119.3,
        "minZ": -3.8,
        "maxZ": 3.8,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": -52.5,
        "maxX": -43.5,
        "minZ": 41,
        "maxZ": 47,
        "minY": 0,
        "maxY": 8.5
      },
      {
        "minX": -52.7,
        "maxX": -43.3,
        "minZ": 40.8,
        "maxZ": 47.2,
        "minY": 8.5,
        "maxY": 9.100000000000001
      },
      {
        "minX": -47,
        "maxX": -43.8,
        "minZ": 46.95,
        "maxZ": 47.45,
        "minY": 3.5,
        "maxY": 6.9
      },
      {
        "minX": -53.3,
        "maxX": -42.7,
        "minZ": 40.2,
        "maxZ": 47.8,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": 43.5,
        "maxX": 52.5,
        "minZ": -47,
        "maxZ": -41,
        "minY": 0,
        "maxY": 8.5
      },
      {
        "minX": 43.3,
        "maxX": 52.7,
        "minZ": -47.2,
        "maxZ": -40.8,
        "minY": 8.5,
        "maxY": 9.100000000000001
      },
      {
        "minX": 49,
        "maxX": 52.2,
        "minZ": -41.05,
        "maxZ": -40.55,
        "minY": 3.5,
        "maxY": 6.9
      },
      {
        "minX": 42.7,
        "maxX": 53.3,
        "minZ": -47.8,
        "maxZ": -40.2,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": -59,
        "maxX": -49,
        "minZ": -71.6,
        "maxZ": -68.4,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -59.15,
        "maxX": -48.85,
        "minZ": -71.75,
        "maxZ": -68.25,
        "minY": 7.999999999999999,
        "maxY": 8.399999999999999
      },
      {
        "minX": 49,
        "maxX": 59,
        "minZ": 68.4,
        "maxZ": 71.6,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 48.85,
        "maxX": 59.15,
        "minZ": 68.25,
        "maxZ": 71.75,
        "minY": 7.999999999999999,
        "maxY": 8.399999999999999
      },
      {
        "minX": 103,
        "maxX": 113,
        "minZ": -53.6,
        "maxZ": -50.4,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 102.85,
        "maxX": 113.15,
        "minZ": -53.75,
        "maxZ": -50.25,
        "minY": 7.999999999999999,
        "maxY": 8.399999999999999
      },
      {
        "minX": -113,
        "maxX": -103,
        "minZ": 50.4,
        "maxZ": 53.6,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -113.15,
        "maxX": -102.85,
        "minZ": 50.25,
        "maxZ": 53.75,
        "minY": 7.999999999999999,
        "maxY": 8.399999999999999
      },
      {
        "minX": -87.6,
        "maxX": -84.4,
        "minZ": -61,
        "maxZ": -51,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -87.75,
        "maxX": -84.25,
        "minZ": -61.15,
        "maxZ": -50.85,
        "minY": 7.999999999999999,
        "maxY": 8.399999999999999
      },
      {
        "minX": 84.4,
        "maxX": 87.6,
        "minZ": 51,
        "maxZ": 61,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 84.25,
        "maxX": 87.75,
        "minZ": 50.85,
        "maxZ": 61.15,
        "minY": 7.999999999999999,
        "maxY": 8.399999999999999
      },
      {
        "minX": -103.6,
        "maxX": -100.4,
        "minZ": -31,
        "maxZ": -21,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -103.75,
        "maxX": -100.25,
        "minZ": -31.15,
        "maxZ": -20.85,
        "minY": 7.999999999999999,
        "maxY": 8.399999999999999
      },
      {
        "minX": 100.4,
        "maxX": 103.6,
        "minZ": 21,
        "maxZ": 31,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 100.25,
        "maxX": 103.75,
        "minZ": 20.85,
        "maxZ": 31.15,
        "minY": 7.999999999999999,
        "maxY": 8.399999999999999
      },
      {
        "minX": -29,
        "maxX": -19,
        "minZ": 38.4,
        "maxZ": 41.6,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -29.15,
        "maxX": -18.85,
        "minZ": 38.25,
        "maxZ": 41.75,
        "minY": 7.999999999999999,
        "maxY": 8.399999999999999
      },
      {
        "minX": 19,
        "maxX": 29,
        "minZ": -41.6,
        "maxZ": -38.4,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 18.85,
        "maxX": 29.15,
        "minZ": -41.75,
        "maxZ": -38.25,
        "minY": 7.999999999999999,
        "maxY": 8.399999999999999
      },
      {
        "minX": -1.6,
        "maxX": 1.6,
        "minZ": 85,
        "maxZ": 95,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -1.75,
        "maxX": 1.75,
        "minZ": 84.85,
        "maxZ": 95.15,
        "minY": 7.999999999999999,
        "maxY": 8.399999999999999
      },
      {
        "minX": -1.6,
        "maxX": 1.6,
        "minZ": -95,
        "maxZ": -85,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -1.75,
        "maxX": 1.75,
        "minZ": -95.15,
        "maxZ": -84.85,
        "minY": 7.999999999999999,
        "maxY": 8.399999999999999
      },
      {
        "minX": -15.1,
        "maxX": -8.9,
        "minZ": 48.9,
        "maxZ": 55.1,
        "minY": 0,
        "maxY": 0.5
      },
      {
        "minX": -15,
        "maxX": -9,
        "minZ": 49,
        "maxZ": 55,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": -13.44,
        "maxX": -13.26,
        "minZ": 48.97,
        "maxZ": 55.03,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": -12.09,
        "maxX": -11.91,
        "minZ": 48.97,
        "maxZ": 55.03,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": -10.74,
        "maxX": -10.56,
        "minZ": 48.97,
        "maxZ": 55.03,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": -15.075,
        "maxX": -14.625,
        "minZ": 48.975,
        "maxZ": 55.025,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": -9.375,
        "maxX": -8.925,
        "minZ": 48.975,
        "maxZ": 55.025,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": -15.04,
        "maxX": -8.96,
        "minZ": 48.96,
        "maxZ": 55.04,
        "minY": 3.1,
        "maxY": 3.6999999999999997
      },
      {
        "minX": 8.9,
        "maxX": 15.1,
        "minZ": -55.1,
        "maxZ": -48.9,
        "minY": 0,
        "maxY": 0.5
      },
      {
        "minX": 9,
        "maxX": 15,
        "minZ": -55,
        "maxZ": -49,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": 10.56,
        "maxX": 10.74,
        "minZ": -55.03,
        "maxZ": -48.97,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": 11.91,
        "maxX": 12.09,
        "minZ": -55.03,
        "maxZ": -48.97,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": 13.26,
        "maxX": 13.44,
        "minZ": -55.03,
        "maxZ": -48.97,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": 8.925,
        "maxX": 9.375,
        "minZ": -55.025,
        "maxZ": -48.975,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": 14.625,
        "maxX": 15.075,
        "minZ": -55.025,
        "maxZ": -48.975,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": 8.96,
        "maxX": 15.04,
        "minZ": -55.04,
        "maxZ": -48.96,
        "minY": 3.1,
        "maxY": 3.6999999999999997
      },
      {
        "minX": -101.1,
        "maxX": -94.9,
        "minZ": 80.9,
        "maxZ": 87.1,
        "minY": 0,
        "maxY": 0.5
      },
      {
        "minX": -101,
        "maxX": -95,
        "minZ": 81,
        "maxZ": 87,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": -99.44,
        "maxX": -99.25999999999999,
        "minZ": 80.97,
        "maxZ": 87.03,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": -98.09,
        "maxX": -97.91,
        "minZ": 80.97,
        "maxZ": 87.03,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": -96.74000000000001,
        "maxX": -96.56,
        "minZ": 80.97,
        "maxZ": 87.03,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": -101.07499999999999,
        "maxX": -100.625,
        "minZ": 80.975,
        "maxZ": 87.025,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": -95.375,
        "maxX": -94.92500000000001,
        "minZ": 80.975,
        "maxZ": 87.025,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": -101.04,
        "maxX": -94.96,
        "minZ": 80.96,
        "maxZ": 87.04,
        "minY": 3.1,
        "maxY": 3.6999999999999997
      },
      {
        "minX": 94.9,
        "maxX": 101.1,
        "minZ": -87.1,
        "maxZ": -80.9,
        "minY": 0,
        "maxY": 0.5
      },
      {
        "minX": 95,
        "maxX": 101,
        "minZ": -87,
        "maxZ": -81,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": 96.56,
        "maxX": 96.74000000000001,
        "minZ": -87.03,
        "maxZ": -80.97,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": 97.91,
        "maxX": 98.09,
        "minZ": -87.03,
        "maxZ": -80.97,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": 99.25999999999999,
        "maxX": 99.44,
        "minZ": -87.03,
        "maxZ": -80.97,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": 94.92500000000001,
        "maxX": 95.375,
        "minZ": -87.025,
        "maxZ": -80.975,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": 100.625,
        "maxX": 101.07499999999999,
        "minZ": -87.025,
        "maxZ": -80.975,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": 94.96,
        "maxX": 101.04,
        "minZ": -87.04,
        "maxZ": -80.96,
        "minY": 3.1,
        "maxY": 3.6999999999999997
      },
      {
        "minX": -99.1,
        "maxX": -92.9,
        "minZ": -93.1,
        "maxZ": -86.9,
        "minY": 0,
        "maxY": 0.5
      },
      {
        "minX": -99,
        "maxX": -93,
        "minZ": -93,
        "maxZ": -87,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": -97.44,
        "maxX": -97.25999999999999,
        "minZ": -93.03,
        "maxZ": -86.97,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": -96.09,
        "maxX": -95.91,
        "minZ": -93.03,
        "maxZ": -86.97,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": -94.74000000000001,
        "maxX": -94.56,
        "minZ": -93.03,
        "maxZ": -86.97,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": -99.07499999999999,
        "maxX": -98.625,
        "minZ": -93.025,
        "maxZ": -86.975,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": -93.375,
        "maxX": -92.92500000000001,
        "minZ": -93.025,
        "maxZ": -86.975,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": -99.04,
        "maxX": -92.96,
        "minZ": -93.04,
        "maxZ": -86.96,
        "minY": 3.1,
        "maxY": 3.6999999999999997
      },
      {
        "minX": 92.9,
        "maxX": 99.1,
        "minZ": 86.9,
        "maxZ": 93.1,
        "minY": 0,
        "maxY": 0.5
      },
      {
        "minX": 93,
        "maxX": 99,
        "minZ": 87,
        "maxZ": 93,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": 94.56,
        "maxX": 94.74000000000001,
        "minZ": 86.97,
        "maxZ": 93.03,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": 95.91,
        "maxX": 96.09,
        "minZ": 86.97,
        "maxZ": 93.03,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": 97.25999999999999,
        "maxX": 97.44,
        "minZ": 86.97,
        "maxZ": 93.03,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": 92.92500000000001,
        "maxX": 93.375,
        "minZ": 86.975,
        "maxZ": 93.025,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": 98.625,
        "maxX": 99.07499999999999,
        "minZ": 86.975,
        "maxZ": 93.025,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": 92.96,
        "maxX": 99.04,
        "minZ": 86.96,
        "maxZ": 93.04,
        "minY": 3.1,
        "maxY": 3.6999999999999997
      },
      {
        "minX": -125.1,
        "maxX": -118.9,
        "minZ": 54.9,
        "maxZ": 61.1,
        "minY": 0,
        "maxY": 0.5
      },
      {
        "minX": -125,
        "maxX": -119,
        "minZ": 55,
        "maxZ": 61,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": -123.44,
        "maxX": -123.25999999999999,
        "minZ": 54.97,
        "maxZ": 61.03,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": -122.09,
        "maxX": -121.91,
        "minZ": 54.97,
        "maxZ": 61.03,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": -120.74000000000001,
        "maxX": -120.56,
        "minZ": 54.97,
        "maxZ": 61.03,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": -125.07499999999999,
        "maxX": -124.625,
        "minZ": 54.975,
        "maxZ": 61.025,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": -119.375,
        "maxX": -118.92500000000001,
        "minZ": 54.975,
        "maxZ": 61.025,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": -125.04,
        "maxX": -118.96,
        "minZ": 54.96,
        "maxZ": 61.04,
        "minY": 3.1,
        "maxY": 3.6999999999999997
      },
      {
        "minX": 118.9,
        "maxX": 125.1,
        "minZ": -61.1,
        "maxZ": -54.9,
        "minY": 0,
        "maxY": 0.5
      },
      {
        "minX": 119,
        "maxX": 125,
        "minZ": -61,
        "maxZ": -55,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": 120.56,
        "maxX": 120.74000000000001,
        "minZ": -61.03,
        "maxZ": -54.97,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": 121.91,
        "maxX": 122.09,
        "minZ": -61.03,
        "maxZ": -54.97,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": 123.25999999999999,
        "maxX": 123.44,
        "minZ": -61.03,
        "maxZ": -54.97,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": 118.92500000000001,
        "maxX": 119.375,
        "minZ": -61.025,
        "maxZ": -54.975,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": 124.625,
        "maxX": 125.07499999999999,
        "minZ": -61.025,
        "maxZ": -54.975,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": 118.96,
        "maxX": 125.04,
        "minZ": -61.04,
        "maxZ": -54.96,
        "minY": 3.1,
        "maxY": 3.6999999999999997
      },
      {
        "minX": -23.1,
        "maxX": -16.9,
        "minZ": -27.1,
        "maxZ": -20.9,
        "minY": 4,
        "maxY": 4.5
      },
      {
        "minX": -23,
        "maxX": -17,
        "minZ": -27,
        "maxZ": -21,
        "minY": 4.5,
        "maxY": 12
      },
      {
        "minX": -21.44,
        "maxX": -21.26,
        "minZ": -27.03,
        "maxZ": -20.97,
        "minY": 4.6,
        "maxY": 11.799999999999999
      },
      {
        "minX": -20.09,
        "maxX": -19.91,
        "minZ": -27.03,
        "maxZ": -20.97,
        "minY": 4.6,
        "maxY": 11.799999999999999
      },
      {
        "minX": -18.74,
        "maxX": -18.56,
        "minZ": -27.03,
        "maxZ": -20.97,
        "minY": 4.6,
        "maxY": 11.799999999999999
      },
      {
        "minX": -23.075000000000003,
        "maxX": -22.625,
        "minZ": -27.025,
        "maxZ": -20.975,
        "minY": 4.5,
        "maxY": 12
      },
      {
        "minX": -17.375,
        "maxX": -16.924999999999997,
        "minZ": -27.025,
        "maxZ": -20.975,
        "minY": 4.5,
        "maxY": 12
      },
      {
        "minX": -23.04,
        "maxX": -16.96,
        "minZ": -27.04,
        "maxZ": -20.96,
        "minY": 7.1000000000000005,
        "maxY": 7.7
      },
      {
        "minX": 16.9,
        "maxX": 23.1,
        "minZ": 20.9,
        "maxZ": 27.1,
        "minY": 4,
        "maxY": 4.5
      },
      {
        "minX": 17,
        "maxX": 23,
        "minZ": 21,
        "maxZ": 27,
        "minY": 4.5,
        "maxY": 12
      },
      {
        "minX": 18.56,
        "maxX": 18.74,
        "minZ": 20.97,
        "maxZ": 27.03,
        "minY": 4.6,
        "maxY": 11.799999999999999
      },
      {
        "minX": 19.91,
        "maxX": 20.09,
        "minZ": 20.97,
        "maxZ": 27.03,
        "minY": 4.6,
        "maxY": 11.799999999999999
      },
      {
        "minX": 21.26,
        "maxX": 21.44,
        "minZ": 20.97,
        "maxZ": 27.03,
        "minY": 4.6,
        "maxY": 11.799999999999999
      },
      {
        "minX": 16.924999999999997,
        "maxX": 17.375,
        "minZ": 20.975,
        "maxZ": 27.025,
        "minY": 4.5,
        "maxY": 12
      },
      {
        "minX": 22.625,
        "maxX": 23.075000000000003,
        "minZ": 20.975,
        "maxZ": 27.025,
        "minY": 4.5,
        "maxY": 12
      },
      {
        "minX": 16.96,
        "maxX": 23.04,
        "minZ": 20.96,
        "maxZ": 27.04,
        "minY": 7.1000000000000005,
        "maxY": 7.7
      },
      {
        "minX": -47.1,
        "maxX": -40.9,
        "minZ": 16.9,
        "maxZ": 23.1,
        "minY": 4,
        "maxY": 4.5
      },
      {
        "minX": -47,
        "maxX": -41,
        "minZ": 17,
        "maxZ": 23,
        "minY": 4.5,
        "maxY": 12
      },
      {
        "minX": -45.440000000000005,
        "maxX": -45.26,
        "minZ": 16.97,
        "maxZ": 23.03,
        "minY": 4.6,
        "maxY": 11.799999999999999
      },
      {
        "minX": -44.09,
        "maxX": -43.91,
        "minZ": 16.97,
        "maxZ": 23.03,
        "minY": 4.6,
        "maxY": 11.799999999999999
      },
      {
        "minX": -42.74,
        "maxX": -42.559999999999995,
        "minZ": 16.97,
        "maxZ": 23.03,
        "minY": 4.6,
        "maxY": 11.799999999999999
      },
      {
        "minX": -47.075,
        "maxX": -46.625,
        "minZ": 16.975,
        "maxZ": 23.025,
        "minY": 4.5,
        "maxY": 12
      },
      {
        "minX": -41.375,
        "maxX": -40.925,
        "minZ": 16.975,
        "maxZ": 23.025,
        "minY": 4.5,
        "maxY": 12
      },
      {
        "minX": -47.04,
        "maxX": -40.96,
        "minZ": 16.96,
        "maxZ": 23.04,
        "minY": 7.1000000000000005,
        "maxY": 7.7
      },
      {
        "minX": 40.9,
        "maxX": 47.1,
        "minZ": -23.1,
        "maxZ": -16.9,
        "minY": 4,
        "maxY": 4.5
      },
      {
        "minX": 41,
        "maxX": 47,
        "minZ": -23,
        "maxZ": -17,
        "minY": 4.5,
        "maxY": 12
      },
      {
        "minX": 42.559999999999995,
        "maxX": 42.74,
        "minZ": -23.03,
        "maxZ": -16.97,
        "minY": 4.6,
        "maxY": 11.799999999999999
      },
      {
        "minX": 43.91,
        "maxX": 44.09,
        "minZ": -23.03,
        "maxZ": -16.97,
        "minY": 4.6,
        "maxY": 11.799999999999999
      },
      {
        "minX": 45.26,
        "maxX": 45.440000000000005,
        "minZ": -23.03,
        "maxZ": -16.97,
        "minY": 4.6,
        "maxY": 11.799999999999999
      },
      {
        "minX": 40.925,
        "maxX": 41.375,
        "minZ": -23.025,
        "maxZ": -16.975,
        "minY": 4.5,
        "maxY": 12
      },
      {
        "minX": 46.625,
        "maxX": 47.075,
        "minZ": -23.025,
        "maxZ": -16.975,
        "minY": 4.5,
        "maxY": 12
      },
      {
        "minX": 40.96,
        "maxX": 47.04,
        "minZ": -23.04,
        "maxZ": -16.96,
        "minY": 7.1000000000000005,
        "maxY": 7.7
      },
      {
        "minX": -55.1,
        "maxX": -48.9,
        "minZ": 54.9,
        "maxZ": 61.1,
        "minY": 0,
        "maxY": 0.5
      },
      {
        "minX": -55,
        "maxX": -49,
        "minZ": 55,
        "maxZ": 61,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": -53.440000000000005,
        "maxX": -53.26,
        "minZ": 54.97,
        "maxZ": 61.03,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": -52.09,
        "maxX": -51.91,
        "minZ": 54.97,
        "maxZ": 61.03,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": -50.74,
        "maxX": -50.559999999999995,
        "minZ": 54.97,
        "maxZ": 61.03,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": -55.075,
        "maxX": -54.625,
        "minZ": 54.975,
        "maxZ": 61.025,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": -49.375,
        "maxX": -48.925,
        "minZ": 54.975,
        "maxZ": 61.025,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": -55.04,
        "maxX": -48.96,
        "minZ": 54.96,
        "maxZ": 61.04,
        "minY": 3.1,
        "maxY": 3.6999999999999997
      },
      {
        "minX": 48.9,
        "maxX": 55.1,
        "minZ": -61.1,
        "maxZ": -54.9,
        "minY": 0,
        "maxY": 0.5
      },
      {
        "minX": 49,
        "maxX": 55,
        "minZ": -61,
        "maxZ": -55,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": 50.559999999999995,
        "maxX": 50.74,
        "minZ": -61.03,
        "maxZ": -54.97,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": 51.91,
        "maxX": 52.09,
        "minZ": -61.03,
        "maxZ": -54.97,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": 53.26,
        "maxX": 53.440000000000005,
        "minZ": -61.03,
        "maxZ": -54.97,
        "minY": 0.6000000000000001,
        "maxY": 7.800000000000001
      },
      {
        "minX": 48.925,
        "maxX": 49.375,
        "minZ": -61.025,
        "maxZ": -54.975,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": 54.625,
        "maxX": 55.075,
        "minZ": -61.025,
        "maxZ": -54.975,
        "minY": 0.5,
        "maxY": 8
      },
      {
        "minX": 48.96,
        "maxX": 55.04,
        "minZ": -61.04,
        "maxZ": -54.96,
        "minY": 3.1,
        "maxY": 3.6999999999999997
      },
      {
        "minX": -120.2,
        "maxX": -115.8,
        "minZ": -90.2,
        "maxZ": -85.8,
        "minY": 0,
        "maxY": 12
      },
      {
        "minX": -114.2,
        "maxX": -109.8,
        "minZ": -82.2,
        "maxZ": -77.8,
        "minY": 0,
        "maxY": 12
      },
      {
        "minX": 115.8,
        "maxX": 120.2,
        "minZ": 85.8,
        "maxZ": 90.2,
        "minY": 0,
        "maxY": 12
      },
      {
        "minX": 109.8,
        "maxX": 114.2,
        "minZ": 77.8,
        "maxZ": 82.2,
        "minY": 0,
        "maxY": 12
      },
      {
        "minX": 115.8,
        "maxX": 120.2,
        "minZ": -86.2,
        "maxZ": -81.8,
        "minY": 0,
        "maxY": 12
      },
      {
        "minX": -120.2,
        "maxX": -115.8,
        "minZ": 81.8,
        "maxZ": 86.2,
        "minY": 0,
        "maxY": 12
      },
      {
        "minX": -120.75,
        "maxX": -120.25,
        "minZ": 27.75,
        "maxZ": 28.25,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": -115.75,
        "maxX": -115.25,
        "minZ": 27.75,
        "maxZ": 28.25,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": -120.7,
        "maxX": -115.3,
        "minZ": 27.1,
        "maxZ": 28.9,
        "minY": 8.8,
        "maxY": 9.2
      },
      {
        "minX": -120.7,
        "maxX": -115.3,
        "minZ": 27.1,
        "maxZ": 28.9,
        "minY": 2.8,
        "maxY": 3.2
      },
      {
        "minX": -120.2,
        "maxX": -118.8,
        "minZ": 27.3,
        "maxZ": 28.7,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": -117.2,
        "maxX": -115.8,
        "minZ": 27.3,
        "maxZ": 28.7,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": 115.25,
        "maxX": 115.75,
        "minZ": -28.25,
        "maxZ": -27.75,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": 120.25,
        "maxX": 120.75,
        "minZ": -28.25,
        "maxZ": -27.75,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": 115.3,
        "maxX": 120.7,
        "minZ": -28.9,
        "maxZ": -27.1,
        "minY": 8.8,
        "maxY": 9.2
      },
      {
        "minX": 115.3,
        "maxX": 120.7,
        "minZ": -28.9,
        "maxZ": -27.1,
        "minY": 2.8,
        "maxY": 3.2
      },
      {
        "minX": 115.8,
        "maxX": 117.2,
        "minZ": -28.7,
        "maxZ": -27.3,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": 118.8,
        "maxX": 120.2,
        "minZ": -28.7,
        "maxZ": -27.3,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": -66.75,
        "maxX": -66.25,
        "minZ": -94.25,
        "maxZ": -93.75,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": -61.75,
        "maxX": -61.25,
        "minZ": -94.25,
        "maxZ": -93.75,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": -66.7,
        "maxX": -61.3,
        "minZ": -94.9,
        "maxZ": -93.1,
        "minY": 8.8,
        "maxY": 9.2
      },
      {
        "minX": -66.7,
        "maxX": -61.3,
        "minZ": -94.9,
        "maxZ": -93.1,
        "minY": 2.8,
        "maxY": 3.2
      },
      {
        "minX": -66.2,
        "maxX": -64.8,
        "minZ": -94.7,
        "maxZ": -93.3,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": -63.2,
        "maxX": -61.8,
        "minZ": -94.7,
        "maxZ": -93.3,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": 61.25,
        "maxX": 61.75,
        "minZ": 93.75,
        "maxZ": 94.25,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": 66.25,
        "maxX": 66.75,
        "minZ": 93.75,
        "maxZ": 94.25,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": 61.3,
        "maxX": 66.7,
        "minZ": 93.1,
        "maxZ": 94.9,
        "minY": 8.8,
        "maxY": 9.2
      },
      {
        "minX": 61.3,
        "maxX": 66.7,
        "minZ": 93.1,
        "maxZ": 94.9,
        "minY": 2.8,
        "maxY": 3.2
      },
      {
        "minX": 61.8,
        "maxX": 63.2,
        "minZ": 93.3,
        "maxZ": 94.7,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": 64.8,
        "maxX": 66.2,
        "minZ": 93.3,
        "maxZ": 94.7,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": -13.3,
        "maxX": -10.7,
        "minZ": -89.3,
        "maxZ": -86.7,
        "minY": 0,
        "maxY": 2.4,
        "topBuffer": 2
      },
      {
        "minX": 10.7,
        "maxX": 13.3,
        "minZ": 86.7,
        "maxZ": 89.3,
        "minY": 0,
        "maxY": 2.4,
        "topBuffer": 2
      },
      {
        "minX": -59.3,
        "maxX": -56.7,
        "minZ": 44.7,
        "maxZ": 47.3,
        "minY": 0,
        "maxY": 2.4,
        "topBuffer": 2
      },
      {
        "minX": 56.7,
        "maxX": 59.3,
        "minZ": -47.3,
        "maxZ": -44.7,
        "minY": 0,
        "maxY": 2.4,
        "topBuffer": 2
      },
      {
        "minX": -97.3,
        "maxX": -94.7,
        "minZ": -45.3,
        "maxZ": -42.7,
        "minY": 0,
        "maxY": 2.4,
        "topBuffer": 2
      },
      {
        "minX": 94.7,
        "maxX": 97.3,
        "minZ": 42.7,
        "maxZ": 45.3,
        "minY": 0,
        "maxY": 2.4,
        "topBuffer": 2
      },
      {
        "minX": 28.7,
        "maxX": 31.3,
        "minZ": -75.3,
        "maxZ": -72.7,
        "minY": 0,
        "maxY": 2.4,
        "topBuffer": 2
      },
      {
        "minX": -31.3,
        "maxX": -28.7,
        "minZ": 72.7,
        "maxZ": 75.3,
        "minY": 0,
        "maxY": 2.4,
        "topBuffer": 2
      },
      {
        "minX": -45.3,
        "maxX": -42.7,
        "minZ": -7.3,
        "maxZ": -4.7,
        "minY": 4,
        "maxY": 6.4,
        "topBuffer": 2
      },
      {
        "minX": 42.7,
        "maxX": 45.3,
        "minZ": 4.7,
        "maxZ": 7.3,
        "minY": 4,
        "maxY": 6.4,
        "topBuffer": 2
      },
      {
        "minX": 6.7,
        "maxX": 9.3,
        "minZ": 10.7,
        "maxZ": 13.3,
        "minY": 4,
        "maxY": 6.4,
        "topBuffer": 2
      },
      {
        "minX": -9.3,
        "maxX": -6.7,
        "minZ": -13.3,
        "maxZ": -10.7,
        "minY": 4,
        "maxY": 6.4,
        "topBuffer": 2
      },
      {
        "minX": -113.3,
        "maxX": -110.7,
        "minZ": -45.3,
        "maxZ": -42.7,
        "minY": 0,
        "maxY": 2.4,
        "topBuffer": 2
      },
      {
        "minX": 110.7,
        "maxX": 113.3,
        "minZ": 42.7,
        "maxZ": 45.3,
        "minY": 0,
        "maxY": 2.4,
        "topBuffer": 2
      }
    ],
    "surfaces": [
      {
        "minX": -60,
        "maxX": 60,
        "minZ": -32,
        "maxZ": 32,
        "maxTop": 4,
        "type": "flat",
        "top": 4
      },
      {
        "minX": 60,
        "maxX": 82,
        "minZ": -22,
        "maxZ": -10,
        "maxTop": 4,
        "type": "ramp",
        "axis": "x",
        "lowY": 4,
        "highY": 0
      },
      {
        "minX": 60,
        "maxX": 82,
        "minZ": 10,
        "maxZ": 22,
        "maxTop": 4,
        "type": "ramp",
        "axis": "x",
        "lowY": 4,
        "highY": 0
      },
      {
        "minX": -82,
        "maxX": -60,
        "minZ": -22,
        "maxZ": -10,
        "maxTop": 4,
        "type": "ramp",
        "axis": "x",
        "lowY": 0,
        "highY": 4
      },
      {
        "minX": -82,
        "maxX": -60,
        "minZ": 10,
        "maxZ": 22,
        "maxTop": 4,
        "type": "ramp",
        "axis": "x",
        "lowY": 0,
        "highY": 4
      },
      {
        "minX": -96,
        "maxX": -92,
        "minZ": -30,
        "maxZ": 30,
        "maxTop": 2.6,
        "type": "flat",
        "top": 2.6
      },
      {
        "minX": 92,
        "maxX": 96,
        "minZ": -30,
        "maxZ": 30,
        "maxTop": 2.6,
        "type": "flat",
        "top": 2.6
      }
    ]
  },
  "arena2": {
    "obstacles": [
      {
        "minX": -122,
        "maxX": -94,
        "minZ": -72,
        "maxZ": -48,
        "minY": 0,
        "maxY": 14
      },
      {
        "minX": -122,
        "maxX": -94,
        "minZ": -72,
        "maxZ": -48,
        "minY": 14,
        "maxY": 36,
        "topBuffer": 2
      },
      {
        "minX": -87,
        "maxX": -65,
        "minZ": -72,
        "maxZ": -48,
        "minY": 0,
        "maxY": 11
      },
      {
        "minX": -87,
        "maxX": -65,
        "minZ": -72,
        "maxZ": -48,
        "minY": 11,
        "maxY": 33,
        "topBuffer": 2
      },
      {
        "minX": -57,
        "maxX": -43,
        "minZ": -72,
        "maxZ": -48,
        "minY": 0,
        "maxY": 16
      },
      {
        "minX": -57,
        "maxX": -43,
        "minZ": -72,
        "maxZ": -48,
        "minY": 16,
        "maxY": 38,
        "topBuffer": 2
      },
      {
        "minX": 43,
        "maxX": 57,
        "minZ": -72,
        "maxZ": -48,
        "minY": 0,
        "maxY": 16
      },
      {
        "minX": 43,
        "maxX": 57,
        "minZ": -72,
        "maxZ": -48,
        "minY": 16,
        "maxY": 38,
        "topBuffer": 2
      },
      {
        "minX": 65,
        "maxX": 87,
        "minZ": -72,
        "maxZ": -48,
        "minY": 0,
        "maxY": 12
      },
      {
        "minX": 65,
        "maxX": 87,
        "minZ": -72,
        "maxZ": -48,
        "minY": 12,
        "maxY": 34,
        "topBuffer": 2
      },
      {
        "minX": 94,
        "maxX": 122,
        "minZ": -72,
        "maxZ": -48,
        "minY": 0,
        "maxY": 15
      },
      {
        "minX": 94,
        "maxX": 122,
        "minZ": -72,
        "maxZ": -48,
        "minY": 15,
        "maxY": 37,
        "topBuffer": 2
      },
      {
        "minX": -122,
        "maxX": -94,
        "minZ": 48,
        "maxZ": 72,
        "minY": 0,
        "maxY": 13
      },
      {
        "minX": -122,
        "maxX": -94,
        "minZ": 48,
        "maxZ": 72,
        "minY": 13,
        "maxY": 35,
        "topBuffer": 2
      },
      {
        "minX": -87,
        "maxX": -65,
        "minZ": 48,
        "maxZ": 72,
        "minY": 0,
        "maxY": 16
      },
      {
        "minX": -87,
        "maxX": -65,
        "minZ": 48,
        "maxZ": 72,
        "minY": 16,
        "maxY": 38,
        "topBuffer": 2
      },
      {
        "minX": -57,
        "maxX": -43,
        "minZ": 48,
        "maxZ": 72,
        "minY": 0,
        "maxY": 12
      },
      {
        "minX": -57,
        "maxX": -43,
        "minZ": 48,
        "maxZ": 72,
        "minY": 12,
        "maxY": 34,
        "topBuffer": 2
      },
      {
        "minX": 43,
        "maxX": 57,
        "minZ": 48,
        "maxZ": 72,
        "minY": 0,
        "maxY": 14
      },
      {
        "minX": 43,
        "maxX": 57,
        "minZ": 48,
        "maxZ": 72,
        "minY": 14,
        "maxY": 36,
        "topBuffer": 2
      },
      {
        "minX": 65,
        "maxX": 87,
        "minZ": 48,
        "maxZ": 72,
        "minY": 0,
        "maxY": 17
      },
      {
        "minX": 65,
        "maxX": 87,
        "minZ": 48,
        "maxZ": 72,
        "minY": 17,
        "maxY": 39,
        "topBuffer": 2
      },
      {
        "minX": 94,
        "maxX": 122,
        "minZ": 48,
        "maxZ": 72,
        "minY": 0,
        "maxY": 12
      },
      {
        "minX": 94,
        "maxX": 122,
        "minZ": 48,
        "maxZ": 72,
        "minY": 12,
        "maxY": 34,
        "topBuffer": 2
      },
      {
        "minX": -16.4,
        "maxX": -16,
        "minZ": -40,
        "maxZ": 40,
        "minY": 8,
        "maxY": 9.600000000000001
      },
      {
        "minX": 16,
        "maxX": 16.4,
        "minZ": -40,
        "maxZ": 40,
        "minY": 8,
        "maxY": 9.600000000000001
      },
      {
        "minX": -16.45,
        "maxX": -15.95,
        "minZ": -40,
        "maxZ": -28,
        "minY": 8,
        "maxY": 16
      },
      {
        "minX": -16.45,
        "maxX": -15.95,
        "minZ": 28,
        "maxZ": 40,
        "minY": 8,
        "maxY": 16
      },
      {
        "minX": 15.95,
        "maxX": 16.45,
        "minZ": -40,
        "maxZ": -28,
        "minY": 8,
        "maxY": 16
      },
      {
        "minX": 15.95,
        "maxX": 16.45,
        "minZ": 28,
        "maxZ": 40,
        "minY": 8,
        "maxY": 16
      },
      {
        "minX": -16.1,
        "maxX": -14.700000000000001,
        "minZ": -27.7,
        "maxZ": -26.3,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 14.700000000000001,
        "maxX": 16.1,
        "minZ": -27.7,
        "maxZ": -26.3,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -16.1,
        "maxX": -14.700000000000001,
        "minZ": 26.3,
        "maxZ": 27.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 14.700000000000001,
        "maxX": 16.1,
        "minZ": 26.3,
        "maxZ": 27.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": -68,
        "maxZ": -66,
        "minY": 0,
        "maxY": 0.4,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": -66,
        "maxZ": -64,
        "minY": 0,
        "maxY": 0.9392857142857143,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": -64,
        "maxZ": -62,
        "minY": 0,
        "maxY": 1.4785714285714284,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": -62,
        "maxZ": -60,
        "minY": 0,
        "maxY": 2.017857142857143,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": -60,
        "maxZ": -58,
        "minY": 0,
        "maxY": 2.5571428571428574,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": -58,
        "maxZ": -56,
        "minY": 0,
        "maxY": 3.0964285714285715,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": -56,
        "maxZ": -54,
        "minY": 0,
        "maxY": 3.6357142857142857,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": -54,
        "maxZ": -52,
        "minY": 0,
        "maxY": 4.175,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": -52,
        "maxZ": -50,
        "minY": 0,
        "maxY": 4.714285714285714,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": -50,
        "maxZ": -48,
        "minY": 0,
        "maxY": 5.253571428571429,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": -48,
        "maxZ": -46,
        "minY": 0,
        "maxY": 5.792857142857144,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": -46,
        "maxZ": -44,
        "minY": 0,
        "maxY": 6.332142857142857,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": -44,
        "maxZ": -42,
        "minY": 0,
        "maxY": 6.871428571428571,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": -42,
        "maxZ": -40,
        "minY": 0,
        "maxY": 7.4107142857142865,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": 40,
        "maxZ": 42,
        "minY": 0,
        "maxY": 7.4107142857142865,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": 42,
        "maxZ": 44,
        "minY": 0,
        "maxY": 6.871428571428572,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": 44,
        "maxZ": 46,
        "minY": 0,
        "maxY": 6.332142857142857,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": 46,
        "maxZ": 48,
        "minY": 0,
        "maxY": 5.792857142857144,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": 48,
        "maxZ": 50,
        "minY": 0,
        "maxY": 5.253571428571428,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": 50,
        "maxZ": 52,
        "minY": 0,
        "maxY": 4.714285714285714,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": 52,
        "maxZ": 54,
        "minY": 0,
        "maxY": 4.175,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": 54,
        "maxZ": 56,
        "minY": 0,
        "maxY": 3.635714285714286,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": 56,
        "maxZ": 58,
        "minY": 0,
        "maxY": 3.096428571428571,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": 58,
        "maxZ": 60,
        "minY": 0,
        "maxY": 2.5571428571428574,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": 60,
        "maxZ": 62,
        "minY": 0,
        "maxY": 2.0178571428571432,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": 62,
        "maxZ": 64,
        "minY": 0,
        "maxY": 1.4785714285714289,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": 64,
        "maxZ": 66,
        "minY": 0,
        "maxY": 0.9392857142857141,
        "topBuffer": 0
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": 66,
        "maxZ": 68,
        "minY": 0,
        "maxY": 0.4,
        "topBuffer": 0
      },
      {
        "minX": -16.425,
        "maxX": -15.975,
        "minZ": -67,
        "maxZ": -61.800000000000004,
        "minY": 1.2049999999999998,
        "maxY": 2.8049999999999997
      },
      {
        "minX": -16.425,
        "maxX": -15.975,
        "minZ": -67,
        "maxZ": -61.800000000000004,
        "minY": 0,
        "maxY": 1.205,
        "noProjectile": true,
        "blocksBotSight": true
      },
      {
        "minX": -16.425,
        "maxX": -15.975,
        "minZ": -61.8,
        "maxZ": -56.599999999999994,
        "minY": 2.715,
        "maxY": 4.3149999999999995
      },
      {
        "minX": -16.425,
        "maxX": -15.975,
        "minZ": -61.8,
        "maxZ": -56.599999999999994,
        "minY": 0,
        "maxY": 2.715,
        "noProjectile": true,
        "blocksBotSight": true
      },
      {
        "minX": -16.425,
        "maxX": -15.975,
        "minZ": -56.6,
        "maxZ": -51.4,
        "minY": 4.225,
        "maxY": 5.824999999999999
      },
      {
        "minX": -16.425,
        "maxX": -15.975,
        "minZ": -56.6,
        "maxZ": -51.4,
        "minY": 0,
        "maxY": 4.225,
        "noProjectile": true,
        "blocksBotSight": true
      },
      {
        "minX": -16.425,
        "maxX": -15.975,
        "minZ": -51.4,
        "maxZ": -46.199999999999996,
        "minY": 5.734999999999999,
        "maxY": 7.334999999999999
      },
      {
        "minX": -16.425,
        "maxX": -15.975,
        "minZ": -51.4,
        "maxZ": -46.199999999999996,
        "minY": 0,
        "maxY": 5.734999999999999,
        "noProjectile": true,
        "blocksBotSight": true
      },
      {
        "minX": -16.425,
        "maxX": -15.975,
        "minZ": -46.199999999999996,
        "maxZ": -40.99999999999999,
        "minY": 7.245,
        "maxY": 8.845
      },
      {
        "minX": -16.425,
        "maxX": -15.975,
        "minZ": -46.199999999999996,
        "maxZ": -40.99999999999999,
        "minY": 0,
        "maxY": 7.245,
        "noProjectile": true,
        "blocksBotSight": true
      },
      {
        "minX": -16.425,
        "maxX": -15.975,
        "minZ": 61.800000000000004,
        "maxZ": 67,
        "minY": 1.2049999999999998,
        "maxY": 2.8049999999999997
      },
      {
        "minX": -16.425,
        "maxX": -15.975,
        "minZ": 61.800000000000004,
        "maxZ": 67,
        "minY": 0,
        "maxY": 1.205,
        "noProjectile": true,
        "blocksBotSight": true
      },
      {
        "minX": -16.425,
        "maxX": -15.975,
        "minZ": 56.599999999999994,
        "maxZ": 61.8,
        "minY": 2.715,
        "maxY": 4.3149999999999995
      },
      {
        "minX": -16.425,
        "maxX": -15.975,
        "minZ": 56.599999999999994,
        "maxZ": 61.8,
        "minY": 0,
        "maxY": 2.715,
        "noProjectile": true,
        "blocksBotSight": true
      },
      {
        "minX": -16.425,
        "maxX": -15.975,
        "minZ": 51.4,
        "maxZ": 56.6,
        "minY": 4.225,
        "maxY": 5.824999999999999
      },
      {
        "minX": -16.425,
        "maxX": -15.975,
        "minZ": 51.4,
        "maxZ": 56.6,
        "minY": 0,
        "maxY": 4.225,
        "noProjectile": true,
        "blocksBotSight": true
      },
      {
        "minX": -16.425,
        "maxX": -15.975,
        "minZ": 46.199999999999996,
        "maxZ": 51.4,
        "minY": 5.734999999999999,
        "maxY": 7.334999999999999
      },
      {
        "minX": -16.425,
        "maxX": -15.975,
        "minZ": 46.199999999999996,
        "maxZ": 51.4,
        "minY": 0,
        "maxY": 5.734999999999999,
        "noProjectile": true,
        "blocksBotSight": true
      },
      {
        "minX": -16.425,
        "maxX": -15.975,
        "minZ": 40.99999999999999,
        "maxZ": 46.199999999999996,
        "minY": 7.245,
        "maxY": 8.845
      },
      {
        "minX": -16.425,
        "maxX": -15.975,
        "minZ": 40.99999999999999,
        "maxZ": 46.199999999999996,
        "minY": 0,
        "maxY": 7.245,
        "noProjectile": true,
        "blocksBotSight": true
      },
      {
        "minX": 15.975,
        "maxX": 16.425,
        "minZ": -67,
        "maxZ": -61.800000000000004,
        "minY": 1.2049999999999998,
        "maxY": 2.8049999999999997
      },
      {
        "minX": 15.975,
        "maxX": 16.425,
        "minZ": -67,
        "maxZ": -61.800000000000004,
        "minY": 0,
        "maxY": 1.205,
        "noProjectile": true,
        "blocksBotSight": true
      },
      {
        "minX": 15.975,
        "maxX": 16.425,
        "minZ": -61.8,
        "maxZ": -56.599999999999994,
        "minY": 2.715,
        "maxY": 4.3149999999999995
      },
      {
        "minX": 15.975,
        "maxX": 16.425,
        "minZ": -61.8,
        "maxZ": -56.599999999999994,
        "minY": 0,
        "maxY": 2.715,
        "noProjectile": true,
        "blocksBotSight": true
      },
      {
        "minX": 15.975,
        "maxX": 16.425,
        "minZ": -56.6,
        "maxZ": -51.4,
        "minY": 4.225,
        "maxY": 5.824999999999999
      },
      {
        "minX": 15.975,
        "maxX": 16.425,
        "minZ": -56.6,
        "maxZ": -51.4,
        "minY": 0,
        "maxY": 4.225,
        "noProjectile": true,
        "blocksBotSight": true
      },
      {
        "minX": 15.975,
        "maxX": 16.425,
        "minZ": -51.4,
        "maxZ": -46.199999999999996,
        "minY": 5.734999999999999,
        "maxY": 7.334999999999999
      },
      {
        "minX": 15.975,
        "maxX": 16.425,
        "minZ": -51.4,
        "maxZ": -46.199999999999996,
        "minY": 0,
        "maxY": 5.734999999999999,
        "noProjectile": true,
        "blocksBotSight": true
      },
      {
        "minX": 15.975,
        "maxX": 16.425,
        "minZ": -46.199999999999996,
        "maxZ": -40.99999999999999,
        "minY": 7.245,
        "maxY": 8.845
      },
      {
        "minX": 15.975,
        "maxX": 16.425,
        "minZ": -46.199999999999996,
        "maxZ": -40.99999999999999,
        "minY": 0,
        "maxY": 7.245,
        "noProjectile": true,
        "blocksBotSight": true
      },
      {
        "minX": 15.975,
        "maxX": 16.425,
        "minZ": 61.800000000000004,
        "maxZ": 67,
        "minY": 1.2049999999999998,
        "maxY": 2.8049999999999997
      },
      {
        "minX": 15.975,
        "maxX": 16.425,
        "minZ": 61.800000000000004,
        "maxZ": 67,
        "minY": 0,
        "maxY": 1.205,
        "noProjectile": true,
        "blocksBotSight": true
      },
      {
        "minX": 15.975,
        "maxX": 16.425,
        "minZ": 56.599999999999994,
        "maxZ": 61.8,
        "minY": 2.715,
        "maxY": 4.3149999999999995
      },
      {
        "minX": 15.975,
        "maxX": 16.425,
        "minZ": 56.599999999999994,
        "maxZ": 61.8,
        "minY": 0,
        "maxY": 2.715,
        "noProjectile": true,
        "blocksBotSight": true
      },
      {
        "minX": 15.975,
        "maxX": 16.425,
        "minZ": 51.4,
        "maxZ": 56.6,
        "minY": 4.225,
        "maxY": 5.824999999999999
      },
      {
        "minX": 15.975,
        "maxX": 16.425,
        "minZ": 51.4,
        "maxZ": 56.6,
        "minY": 0,
        "maxY": 4.225,
        "noProjectile": true,
        "blocksBotSight": true
      },
      {
        "minX": 15.975,
        "maxX": 16.425,
        "minZ": 46.199999999999996,
        "maxZ": 51.4,
        "minY": 5.734999999999999,
        "maxY": 7.334999999999999
      },
      {
        "minX": 15.975,
        "maxX": 16.425,
        "minZ": 46.199999999999996,
        "maxZ": 51.4,
        "minY": 0,
        "maxY": 5.734999999999999,
        "noProjectile": true,
        "blocksBotSight": true
      },
      {
        "minX": 15.975,
        "maxX": 16.425,
        "minZ": 40.99999999999999,
        "maxZ": 46.199999999999996,
        "minY": 7.245,
        "maxY": 8.845
      },
      {
        "minX": 15.975,
        "maxX": 16.425,
        "minZ": 40.99999999999999,
        "maxZ": 46.199999999999996,
        "minY": 0,
        "maxY": 7.245,
        "noProjectile": true,
        "blocksBotSight": true
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": -40.225,
        "maxZ": -39.775,
        "minY": 0,
        "maxY": 6,
        "noProjectile": true,
        "blocksBotSight": true
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": 39.775,
        "maxZ": 40.225,
        "minY": 0,
        "maxY": 6,
        "noProjectile": true,
        "blocksBotSight": true
      },
      {
        "minX": -4,
        "maxX": 16,
        "minZ": -83.2,
        "maxZ": -78.8,
        "minY": 0.44999999999999973,
        "maxY": 8
      },
      {
        "minX": -16,
        "maxX": 4,
        "minZ": 78.8,
        "maxZ": 83.2,
        "minY": 0.44999999999999973,
        "maxY": 8
      },
      {
        "minX": -120.5,
        "maxX": -115.5,
        "minZ": -108.5,
        "maxZ": -103.5,
        "minY": 0,
        "maxY": 24
      },
      {
        "minX": 115.5,
        "maxX": 120.5,
        "minZ": 103.5,
        "maxZ": 108.5,
        "minY": 0,
        "maxY": 24
      },
      {
        "minX": -120.5,
        "maxX": -115.5,
        "minZ": 103.5,
        "maxZ": 108.5,
        "minY": 0,
        "maxY": 28
      },
      {
        "minX": 115.5,
        "maxX": 120.5,
        "minZ": -108.5,
        "maxZ": -103.5,
        "minY": 0,
        "maxY": 28
      },
      {
        "minX": -118.175,
        "maxX": -117.825,
        "minZ": -27.175,
        "maxZ": -26.825,
        "minY": 0,
        "maxY": 18.2
      },
      {
        "minX": -118.175,
        "maxX": -117.825,
        "minZ": 26.825,
        "maxZ": 27.175,
        "minY": 0,
        "maxY": 18.2
      },
      {
        "minX": -96.175,
        "maxX": -95.825,
        "minZ": -27.175,
        "maxZ": -26.825,
        "minY": 0,
        "maxY": 18.2
      },
      {
        "minX": -96.175,
        "maxX": -95.825,
        "minZ": 26.825,
        "maxZ": 27.175,
        "minY": 0,
        "maxY": 18.2
      },
      {
        "minX": -74.175,
        "maxX": -73.825,
        "minZ": -27.175,
        "maxZ": -26.825,
        "minY": 0,
        "maxY": 18.2
      },
      {
        "minX": -74.175,
        "maxX": -73.825,
        "minZ": 26.825,
        "maxZ": 27.175,
        "minY": 0,
        "maxY": 18.2
      },
      {
        "minX": -52.175,
        "maxX": -51.825,
        "minZ": -27.175,
        "maxZ": -26.825,
        "minY": 0,
        "maxY": 18.2
      },
      {
        "minX": -52.175,
        "maxX": -51.825,
        "minZ": 26.825,
        "maxZ": 27.175,
        "minY": 0,
        "maxY": 18.2
      },
      {
        "minX": 51.825,
        "maxX": 52.175,
        "minZ": -27.175,
        "maxZ": -26.825,
        "minY": 0,
        "maxY": 18.2
      },
      {
        "minX": 51.825,
        "maxX": 52.175,
        "minZ": 26.825,
        "maxZ": 27.175,
        "minY": 0,
        "maxY": 18.2
      },
      {
        "minX": 73.825,
        "maxX": 74.175,
        "minZ": -27.175,
        "maxZ": -26.825,
        "minY": 0,
        "maxY": 18.2
      },
      {
        "minX": 73.825,
        "maxX": 74.175,
        "minZ": 26.825,
        "maxZ": 27.175,
        "minY": 0,
        "maxY": 18.2
      },
      {
        "minX": 95.825,
        "maxX": 96.175,
        "minZ": -27.175,
        "maxZ": -26.825,
        "minY": 0,
        "maxY": 18.2
      },
      {
        "minX": 95.825,
        "maxX": 96.175,
        "minZ": 26.825,
        "maxZ": 27.175,
        "minY": 0,
        "maxY": 18.2
      },
      {
        "minX": 117.825,
        "maxX": 118.175,
        "minZ": -27.175,
        "maxZ": -26.825,
        "minY": 0,
        "maxY": 18.2
      },
      {
        "minX": 117.825,
        "maxX": 118.175,
        "minZ": 26.825,
        "maxZ": 27.175,
        "minY": 0,
        "maxY": 18.2
      },
      {
        "minX": -105.5,
        "maxX": -100.5,
        "minZ": -28.7,
        "maxZ": -25.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -104,
        "maxX": -99,
        "minZ": -28.7,
        "maxZ": -25.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -60.5,
        "maxX": -55.5,
        "minZ": -28.7,
        "maxZ": -25.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -59,
        "maxX": -54,
        "minZ": -28.7,
        "maxZ": -25.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 30.5,
        "maxX": 35.5,
        "minZ": -28.7,
        "maxZ": -25.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 32,
        "maxX": 37,
        "minZ": -28.7,
        "maxZ": -25.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 85.5,
        "maxX": 90.5,
        "minZ": -28.7,
        "maxZ": -25.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 84,
        "maxX": 89,
        "minZ": -28.7,
        "maxZ": -25.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -88.5,
        "maxX": -83.5,
        "minZ": 25.7,
        "maxZ": 28.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -87,
        "maxX": -82,
        "minZ": 25.7,
        "maxZ": 28.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -35.5,
        "maxX": -30.5,
        "minZ": 25.7,
        "maxZ": 28.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -34,
        "maxX": -29,
        "minZ": 25.7,
        "maxZ": 28.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 55.5,
        "maxX": 60.5,
        "minZ": 25.7,
        "maxZ": 28.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 57,
        "maxX": 62,
        "minZ": 25.7,
        "maxZ": 28.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 100.5,
        "maxX": 105.5,
        "minZ": 25.7,
        "maxZ": 28.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 99,
        "maxX": 104,
        "minZ": 25.7,
        "maxZ": 28.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -44,
        "maxX": -32,
        "minZ": -29.25,
        "maxZ": -24.75,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -44.25,
        "maxX": -31.75,
        "minZ": -29.5,
        "maxZ": -24.5,
        "minY": 8.075,
        "maxY": 8.325
      },
      {
        "minX": 32,
        "maxX": 44,
        "minZ": 24.75,
        "maxZ": 29.25,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 31.75,
        "maxX": 44.25,
        "minZ": 24.5,
        "maxZ": 29.5,
        "minY": 8.075,
        "maxY": 8.325
      },
      {
        "minX": -72,
        "maxX": -60,
        "minZ": 24.55,
        "maxZ": 29.05,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -72.25,
        "maxX": -59.75,
        "minZ": 24.3,
        "maxZ": 29.3,
        "minY": 8.075,
        "maxY": 8.325
      },
      {
        "minX": 62,
        "maxX": 74,
        "minZ": -29.05,
        "maxZ": -24.55,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 61.75,
        "maxX": 74.25,
        "minZ": -29.3,
        "maxZ": -24.3,
        "minY": 8.075,
        "maxY": 8.325
      },
      {
        "minX": -34,
        "maxX": -22,
        "minZ": -51.2,
        "maxZ": -48.8,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 22,
        "maxX": 34,
        "minZ": -51.2,
        "maxZ": -48.8,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -34,
        "maxX": -22,
        "minZ": 48.8,
        "maxZ": 51.2,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 22,
        "maxX": 34,
        "minZ": 48.8,
        "maxZ": 51.2,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -38.5,
        "maxX": -33.5,
        "minZ": -65.5,
        "maxZ": -62.5,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -36.5,
        "maxX": -31.5,
        "minZ": -65.5,
        "maxZ": -62.5,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 31.5,
        "maxX": 36.5,
        "minZ": 62.5,
        "maxZ": 65.5,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 33.5,
        "maxX": 38.5,
        "minZ": 62.5,
        "maxZ": 65.5,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -118,
        "maxX": 118,
        "minZ": -106.125,
        "maxZ": -105.875,
        "minY": 15.875,
        "maxY": 16.125
      },
      {
        "minX": -118,
        "maxX": 118,
        "minZ": 105.875,
        "maxZ": 106.125,
        "minY": 15.875,
        "maxY": 16.125
      },
      {
        "minX": -138,
        "maxX": 138,
        "minZ": 104,
        "maxZ": 106,
        "minY": 0,
        "maxY": 28
      },
      {
        "minX": -138,
        "maxX": 138,
        "minZ": -106,
        "maxZ": -104,
        "minY": 0,
        "maxY": 28
      },
      {
        "minX": -138,
        "maxX": -136,
        "minZ": -106,
        "maxZ": 106,
        "minY": 0,
        "maxY": 28
      },
      {
        "minX": 136,
        "maxX": 138,
        "minZ": -106,
        "maxZ": 106,
        "minY": 0,
        "maxY": 28
      }
    ],
    "surfaces": [
      {
        "minX": -136,
        "maxX": 136,
        "minZ": -104,
        "maxZ": -24,
        "maxTop": 0.45,
        "type": "flat",
        "top": 0.45
      },
      {
        "minX": -136,
        "maxX": 136,
        "minZ": 24,
        "maxZ": 104,
        "maxTop": 0.45,
        "type": "flat",
        "top": 0.45
      },
      {
        "minX": -122,
        "maxX": -94,
        "minZ": -72,
        "maxZ": -48,
        "maxTop": 36,
        "type": "flat",
        "top": 36
      },
      {
        "minX": -87,
        "maxX": -65,
        "minZ": -72,
        "maxZ": -48,
        "maxTop": 33,
        "type": "flat",
        "top": 33
      },
      {
        "minX": -57,
        "maxX": -43,
        "minZ": -72,
        "maxZ": -48,
        "maxTop": 38,
        "type": "flat",
        "top": 38
      },
      {
        "minX": 43,
        "maxX": 57,
        "minZ": -72,
        "maxZ": -48,
        "maxTop": 38,
        "type": "flat",
        "top": 38
      },
      {
        "minX": 65,
        "maxX": 87,
        "minZ": -72,
        "maxZ": -48,
        "maxTop": 34,
        "type": "flat",
        "top": 34
      },
      {
        "minX": 94,
        "maxX": 122,
        "minZ": -72,
        "maxZ": -48,
        "maxTop": 37,
        "type": "flat",
        "top": 37
      },
      {
        "minX": -122,
        "maxX": -94,
        "minZ": 48,
        "maxZ": 72,
        "maxTop": 35,
        "type": "flat",
        "top": 35
      },
      {
        "minX": -87,
        "maxX": -65,
        "minZ": 48,
        "maxZ": 72,
        "maxTop": 38,
        "type": "flat",
        "top": 38
      },
      {
        "minX": -57,
        "maxX": -43,
        "minZ": 48,
        "maxZ": 72,
        "maxTop": 34,
        "type": "flat",
        "top": 34
      },
      {
        "minX": 43,
        "maxX": 57,
        "minZ": 48,
        "maxZ": 72,
        "maxTop": 36,
        "type": "flat",
        "top": 36
      },
      {
        "minX": 65,
        "maxX": 87,
        "minZ": 48,
        "maxZ": 72,
        "maxTop": 39,
        "type": "flat",
        "top": 39
      },
      {
        "minX": 94,
        "maxX": 122,
        "minZ": 48,
        "maxZ": 72,
        "maxTop": 34,
        "type": "flat",
        "top": 34
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": -40,
        "maxZ": 40,
        "maxTop": 8,
        "type": "flat",
        "top": 8
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": -68,
        "maxZ": -40,
        "maxTop": 8,
        "type": "ramp",
        "axis": "z",
        "lowY": 0.45,
        "highY": 8
      },
      {
        "minX": -16,
        "maxX": 16,
        "minZ": 40,
        "maxZ": 68,
        "maxTop": 8,
        "type": "ramp",
        "axis": "z",
        "lowY": 8,
        "highY": 0.45
      }
    ]
  },
  "factory": {
    "obstacles": [
      {
        "minX": -132,
        "maxX": 132,
        "minZ": 105,
        "maxZ": 107,
        "minY": 0,
        "maxY": 22
      },
      {
        "minX": -132,
        "maxX": 132,
        "minZ": -107,
        "maxZ": -105,
        "minY": 0,
        "maxY": 22
      },
      {
        "minX": -132,
        "maxX": -130,
        "minZ": -107,
        "maxZ": 107,
        "minY": 0,
        "maxY": 22
      },
      {
        "minX": 130,
        "maxX": 132,
        "minZ": -107,
        "maxZ": 107,
        "minY": 0,
        "maxY": 22
      },
      {
        "minX": -130,
        "maxX": 130,
        "minZ": -105.3,
        "maxZ": -104.7,
        "minY": 0,
        "maxY": 0.8
      },
      {
        "minX": -130,
        "maxX": 130,
        "minZ": 104.7,
        "maxZ": 105.3,
        "minY": 0,
        "maxY": 0.8
      },
      {
        "minX": -27,
        "maxX": -23,
        "minZ": -45,
        "maxZ": 45,
        "minY": 0.19999999999999996,
        "maxY": 2.5999999999999996,
        "topBuffer": 2
      },
      {
        "minX": -27.55,
        "maxX": -27.05,
        "minZ": -45,
        "maxZ": 45,
        "minY": 0.10000000000000009,
        "maxY": 2.9,
        "topBuffer": 2
      },
      {
        "minX": -22.95,
        "maxX": -22.45,
        "minZ": -45,
        "maxZ": 45,
        "minY": 0.10000000000000009,
        "maxY": 2.9,
        "topBuffer": 2
      },
      {
        "minX": -26.3,
        "maxX": -23.7,
        "minZ": -40.3,
        "maxZ": -37.7,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": -26.3,
        "maxX": -23.7,
        "minZ": -31.3,
        "maxZ": -28.7,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": -26.3,
        "maxX": -23.7,
        "minZ": -22.3,
        "maxZ": -19.7,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": -26.3,
        "maxX": -23.7,
        "minZ": -13.3,
        "maxZ": -10.7,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": -26.3,
        "maxX": -23.7,
        "minZ": -4.3,
        "maxZ": -1.7,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": -26.3,
        "maxX": -23.7,
        "minZ": 4.7,
        "maxZ": 7.3,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": -26.3,
        "maxX": -23.7,
        "minZ": 13.7,
        "maxZ": 16.3,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": -26.3,
        "maxX": -23.7,
        "minZ": 22.7,
        "maxZ": 25.3,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": -26.3,
        "maxX": -23.7,
        "minZ": 31.7,
        "maxZ": 34.3,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": 23,
        "maxX": 27,
        "minZ": -45,
        "maxZ": 45,
        "minY": 0.19999999999999996,
        "maxY": 2.5999999999999996,
        "topBuffer": 2
      },
      {
        "minX": 22.45,
        "maxX": 22.95,
        "minZ": -45,
        "maxZ": 45,
        "minY": 0.10000000000000009,
        "maxY": 2.9,
        "topBuffer": 2
      },
      {
        "minX": 27.05,
        "maxX": 27.55,
        "minZ": -45,
        "maxZ": 45,
        "minY": 0.10000000000000009,
        "maxY": 2.9,
        "topBuffer": 2
      },
      {
        "minX": 23.7,
        "maxX": 26.3,
        "minZ": -40.3,
        "maxZ": -37.7,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": 23.7,
        "maxX": 26.3,
        "minZ": -31.3,
        "maxZ": -28.7,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": 23.7,
        "maxX": 26.3,
        "minZ": -22.3,
        "maxZ": -19.7,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": 23.7,
        "maxX": 26.3,
        "minZ": -13.3,
        "maxZ": -10.7,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": 23.7,
        "maxX": 26.3,
        "minZ": -4.3,
        "maxZ": -1.7,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": 23.7,
        "maxX": 26.3,
        "minZ": 4.7,
        "maxZ": 7.3,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": 23.7,
        "maxX": 26.3,
        "minZ": 13.7,
        "maxZ": 16.3,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": 23.7,
        "maxX": 26.3,
        "minZ": 22.7,
        "maxZ": 25.3,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": 23.7,
        "maxX": 26.3,
        "minZ": 31.7,
        "maxZ": 34.3,
        "minY": 2.7,
        "maxY": 5.3,
        "topBuffer": 2
      },
      {
        "minX": -6,
        "maxX": 6,
        "minZ": -30.3,
        "maxZ": -29.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -3.06,
        "maxX": -2.94,
        "minZ": -30.35,
        "maxZ": -29.65,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": -0.06,
        "maxX": 0.06,
        "minZ": -30.35,
        "maxZ": -29.65,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": 2.94,
        "maxX": 3.06,
        "minZ": -30.35,
        "maxZ": -29.65,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": -6.1,
        "maxX": 6.1,
        "minZ": -30.4,
        "maxZ": -29.6,
        "minY": 8,
        "maxY": 8.3
      },
      {
        "minX": -6,
        "maxX": 6,
        "minZ": -30.5,
        "maxZ": -29.5,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": -6,
        "maxX": 6,
        "minZ": 29.7,
        "maxZ": 30.3,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -3.06,
        "maxX": -2.94,
        "minZ": 29.65,
        "maxZ": 30.35,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": -0.06,
        "maxX": 0.06,
        "minZ": 29.65,
        "maxZ": 30.35,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": 2.94,
        "maxX": 3.06,
        "minZ": 29.65,
        "maxZ": 30.35,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": -6.1,
        "maxX": 6.1,
        "minZ": 29.6,
        "maxZ": 30.4,
        "minY": 8,
        "maxY": 8.3
      },
      {
        "minX": -6,
        "maxX": 6,
        "minZ": 29.5,
        "maxZ": 30.5,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": -60.3,
        "maxX": -59.7,
        "minZ": -15,
        "maxZ": -5,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -60.35,
        "maxX": -59.65,
        "minZ": -12.56,
        "maxZ": -12.44,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": -60.35,
        "maxX": -59.65,
        "minZ": -10.06,
        "maxZ": -9.94,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": -60.35,
        "maxX": -59.65,
        "minZ": -7.56,
        "maxZ": -7.44,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": -60.4,
        "maxX": -59.6,
        "minZ": -15.1,
        "maxZ": -4.9,
        "minY": 8,
        "maxY": 8.3
      },
      {
        "minX": -60.5,
        "maxX": -59.5,
        "minZ": -15,
        "maxZ": -5,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": 59.7,
        "maxX": 60.3,
        "minZ": 5,
        "maxZ": 15,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 59.65,
        "maxX": 60.35,
        "minZ": 7.44,
        "maxZ": 7.56,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": 59.65,
        "maxX": 60.35,
        "minZ": 9.94,
        "maxZ": 10.06,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": 59.65,
        "maxX": 60.35,
        "minZ": 12.44,
        "maxZ": 12.56,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": 59.6,
        "maxX": 60.4,
        "minZ": 4.9,
        "maxZ": 15.1,
        "minY": 8,
        "maxY": 8.3
      },
      {
        "minX": 59.5,
        "maxX": 60.5,
        "minZ": 5,
        "maxZ": 15,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": -35,
        "maxX": -25,
        "minZ": -65.3,
        "maxZ": -64.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -32.56,
        "maxX": -32.44,
        "minZ": -65.35,
        "maxZ": -64.65,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": -30.06,
        "maxX": -29.94,
        "minZ": -65.35,
        "maxZ": -64.65,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": -27.56,
        "maxX": -27.44,
        "minZ": -65.35,
        "maxZ": -64.65,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": -35.1,
        "maxX": -24.9,
        "minZ": -65.4,
        "maxZ": -64.6,
        "minY": 8,
        "maxY": 8.3
      },
      {
        "minX": -35,
        "maxX": -25,
        "minZ": -65.5,
        "maxZ": -64.5,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": 25,
        "maxX": 35,
        "minZ": 64.7,
        "maxZ": 65.3,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 27.44,
        "maxX": 27.56,
        "minZ": 64.65,
        "maxZ": 65.35,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": 29.94,
        "maxX": 30.06,
        "minZ": 64.65,
        "maxZ": 65.35,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": 32.44,
        "maxX": 32.56,
        "minZ": 64.65,
        "maxZ": 65.35,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": 24.9,
        "maxX": 35.1,
        "minZ": 64.6,
        "maxZ": 65.4,
        "minY": 8,
        "maxY": 8.3
      },
      {
        "minX": 25,
        "maxX": 35,
        "minZ": 64.5,
        "maxZ": 65.5,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": -97,
        "maxX": -89,
        "minZ": 53.7,
        "maxZ": 54.3,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -95.06,
        "maxX": -94.94,
        "minZ": 53.65,
        "maxZ": 54.35,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": -93.06,
        "maxX": -92.94,
        "minZ": 53.65,
        "maxZ": 54.35,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": -91.06,
        "maxX": -90.94,
        "minZ": 53.65,
        "maxZ": 54.35,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": -97.1,
        "maxX": -88.9,
        "minZ": 53.6,
        "maxZ": 54.4,
        "minY": 8,
        "maxY": 8.3
      },
      {
        "minX": -97,
        "maxX": -89,
        "minZ": 53.5,
        "maxZ": 54.5,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": 89,
        "maxX": 97,
        "minZ": -54.3,
        "maxZ": -53.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 90.94,
        "maxX": 91.06,
        "minZ": -54.35,
        "maxZ": -53.65,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": 92.94,
        "maxX": 93.06,
        "minZ": -54.35,
        "maxZ": -53.65,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": 94.94,
        "maxX": 95.06,
        "minZ": -54.35,
        "maxZ": -53.65,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": 88.9,
        "maxX": 97.1,
        "minZ": -54.4,
        "maxZ": -53.6,
        "minY": 8,
        "maxY": 8.3
      },
      {
        "minX": 89,
        "maxX": 97,
        "minZ": -54.5,
        "maxZ": -53.5,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": -126,
        "maxX": -94,
        "minZ": 44.7,
        "maxZ": 45.3,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -118.06,
        "maxX": -117.94,
        "minZ": 44.65,
        "maxZ": 45.35,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": -110.06,
        "maxX": -109.94,
        "minZ": 44.65,
        "maxZ": 45.35,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": -102.06,
        "maxX": -101.94,
        "minZ": 44.65,
        "maxZ": 45.35,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": -126.1,
        "maxX": -93.9,
        "minZ": 44.6,
        "maxZ": 45.4,
        "minY": 8,
        "maxY": 8.3
      },
      {
        "minX": -126,
        "maxX": -94,
        "minZ": 44.5,
        "maxZ": 45.5,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": 94,
        "maxX": 126,
        "minZ": -45.3,
        "maxZ": -44.7,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 101.94,
        "maxX": 102.06,
        "minZ": -45.35,
        "maxZ": -44.65,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": 109.94,
        "maxX": 110.06,
        "minZ": -45.35,
        "maxZ": -44.65,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": 117.94,
        "maxX": 118.06,
        "minZ": -45.35,
        "maxZ": -44.65,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": 93.9,
        "maxX": 126.1,
        "minZ": -45.4,
        "maxZ": -44.6,
        "minY": 8,
        "maxY": 8.3
      },
      {
        "minX": 94,
        "maxX": 126,
        "minZ": -45.5,
        "maxZ": -44.5,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": -79.3,
        "maxX": -78.7,
        "minZ": 42,
        "maxZ": 90,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -79.35,
        "maxX": -78.65,
        "minZ": 53.94,
        "maxZ": 54.06,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": -79.35,
        "maxX": -78.65,
        "minZ": 65.94,
        "maxZ": 66.06,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": -79.35,
        "maxX": -78.65,
        "minZ": 77.94,
        "maxZ": 78.06,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": -79.4,
        "maxX": -78.6,
        "minZ": 41.9,
        "maxZ": 90.1,
        "minY": 8,
        "maxY": 8.3
      },
      {
        "minX": -79.5,
        "maxX": -78.5,
        "minZ": 42,
        "maxZ": 90,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": 78.7,
        "maxX": 79.3,
        "minZ": -90,
        "maxZ": -42,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 78.65,
        "maxX": 79.35,
        "minZ": -78.06,
        "maxZ": -77.94,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": 78.65,
        "maxX": 79.35,
        "minZ": -66.06,
        "maxZ": -65.94,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": 78.65,
        "maxX": 79.35,
        "minZ": -54.06,
        "maxZ": -53.94,
        "minY": 0.10000000000000009,
        "maxY": 7.9
      },
      {
        "minX": 78.6,
        "maxX": 79.4,
        "minZ": -90.1,
        "maxZ": -41.9,
        "minY": 8,
        "maxY": 8.3
      },
      {
        "minX": 78.5,
        "maxX": 79.5,
        "minZ": -90,
        "maxZ": -42,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": -74,
        "maxX": -66,
        "minZ": -77.25,
        "maxZ": -72.75,
        "minY": 0,
        "maxY": 3.4
      },
      {
        "minX": -74.2,
        "maxX": -65.8,
        "minZ": -77.45,
        "maxZ": -72.55,
        "minY": 3.4,
        "maxY": 3.9
      },
      {
        "minX": -73.8,
        "maxX": -71.39999999999999,
        "minZ": -75.8,
        "maxZ": -74.2,
        "minY": 3.9000000000000004,
        "maxY": 5.4
      },
      {
        "minX": -68.3,
        "maxX": -66.89999999999999,
        "minZ": -74.7,
        "maxZ": -73.3,
        "minY": 3.9000000000000004,
        "maxY": 4.9
      },
      {
        "minX": -74,
        "maxX": -66,
        "minZ": -72.85,
        "maxZ": -72.35,
        "minY": 3.9,
        "maxY": 8.2
      },
      {
        "minX": 66,
        "maxX": 74,
        "minZ": -77.25,
        "maxZ": -72.75,
        "minY": 0,
        "maxY": 3.4
      },
      {
        "minX": 65.8,
        "maxX": 74.2,
        "minZ": -77.45,
        "maxZ": -72.55,
        "minY": 3.4,
        "maxY": 3.9
      },
      {
        "minX": 66.2,
        "maxX": 68.60000000000001,
        "minZ": -75.8,
        "maxZ": -74.2,
        "minY": 3.9000000000000004,
        "maxY": 5.4
      },
      {
        "minX": 71.7,
        "maxX": 73.10000000000001,
        "minZ": -74.7,
        "maxZ": -73.3,
        "minY": 3.9000000000000004,
        "maxY": 4.9
      },
      {
        "minX": 66,
        "maxX": 74,
        "minZ": -72.85,
        "maxZ": -72.35,
        "minY": 3.9,
        "maxY": 8.2
      },
      {
        "minX": -74,
        "maxX": -66,
        "minZ": 72.75,
        "maxZ": 77.25,
        "minY": 0,
        "maxY": 3.4
      },
      {
        "minX": -74.2,
        "maxX": -65.8,
        "minZ": 72.55,
        "maxZ": 77.45,
        "minY": 3.4,
        "maxY": 3.9
      },
      {
        "minX": -73.8,
        "maxX": -71.39999999999999,
        "minZ": 74.2,
        "maxZ": 75.8,
        "minY": 3.9000000000000004,
        "maxY": 5.4
      },
      {
        "minX": -68.3,
        "maxX": -66.89999999999999,
        "minZ": 75.3,
        "maxZ": 76.7,
        "minY": 3.9000000000000004,
        "maxY": 4.9
      },
      {
        "minX": -74,
        "maxX": -66,
        "minZ": 77.15,
        "maxZ": 77.65,
        "minY": 3.9,
        "maxY": 8.2
      },
      {
        "minX": 66,
        "maxX": 74,
        "minZ": 72.75,
        "maxZ": 77.25,
        "minY": 0,
        "maxY": 3.4
      },
      {
        "minX": 65.8,
        "maxX": 74.2,
        "minZ": 72.55,
        "maxZ": 77.45,
        "minY": 3.4,
        "maxY": 3.9
      },
      {
        "minX": 66.2,
        "maxX": 68.60000000000001,
        "minZ": 74.2,
        "maxZ": 75.8,
        "minY": 3.9000000000000004,
        "maxY": 5.4
      },
      {
        "minX": 71.7,
        "maxX": 73.10000000000001,
        "minZ": 75.3,
        "maxZ": 76.7,
        "minY": 3.9000000000000004,
        "maxY": 4.9
      },
      {
        "minX": 66,
        "maxX": 74,
        "minZ": 77.15,
        "maxZ": 77.65,
        "minY": 3.9,
        "maxY": 8.2
      },
      {
        "minX": -74,
        "maxX": -66,
        "minZ": -27.25,
        "maxZ": -22.75,
        "minY": 0,
        "maxY": 3.4
      },
      {
        "minX": -74.2,
        "maxX": -65.8,
        "minZ": -27.45,
        "maxZ": -22.55,
        "minY": 3.4,
        "maxY": 3.9
      },
      {
        "minX": -73.8,
        "maxX": -71.39999999999999,
        "minZ": -25.8,
        "maxZ": -24.2,
        "minY": 3.9000000000000004,
        "maxY": 5.4
      },
      {
        "minX": -68.3,
        "maxX": -66.89999999999999,
        "minZ": -24.7,
        "maxZ": -23.3,
        "minY": 3.9000000000000004,
        "maxY": 4.9
      },
      {
        "minX": -74,
        "maxX": -66,
        "minZ": -22.85,
        "maxZ": -22.35,
        "minY": 3.9,
        "maxY": 8.2
      },
      {
        "minX": 66,
        "maxX": 74,
        "minZ": -27.25,
        "maxZ": -22.75,
        "minY": 0,
        "maxY": 3.4
      },
      {
        "minX": 65.8,
        "maxX": 74.2,
        "minZ": -27.45,
        "maxZ": -22.55,
        "minY": 3.4,
        "maxY": 3.9
      },
      {
        "minX": 66.2,
        "maxX": 68.60000000000001,
        "minZ": -25.8,
        "maxZ": -24.2,
        "minY": 3.9000000000000004,
        "maxY": 5.4
      },
      {
        "minX": 71.7,
        "maxX": 73.10000000000001,
        "minZ": -24.7,
        "maxZ": -23.3,
        "minY": 3.9000000000000004,
        "maxY": 4.9
      },
      {
        "minX": 66,
        "maxX": 74,
        "minZ": -22.85,
        "maxZ": -22.35,
        "minY": 3.9,
        "maxY": 8.2
      },
      {
        "minX": -74,
        "maxX": -66,
        "minZ": 22.75,
        "maxZ": 27.25,
        "minY": 0,
        "maxY": 3.4
      },
      {
        "minX": -74.2,
        "maxX": -65.8,
        "minZ": 22.55,
        "maxZ": 27.45,
        "minY": 3.4,
        "maxY": 3.9
      },
      {
        "minX": -73.8,
        "maxX": -71.39999999999999,
        "minZ": 24.2,
        "maxZ": 25.8,
        "minY": 3.9000000000000004,
        "maxY": 5.4
      },
      {
        "minX": -68.3,
        "maxX": -66.89999999999999,
        "minZ": 25.3,
        "maxZ": 26.7,
        "minY": 3.9000000000000004,
        "maxY": 4.9
      },
      {
        "minX": -74,
        "maxX": -66,
        "minZ": 27.15,
        "maxZ": 27.65,
        "minY": 3.9,
        "maxY": 8.2
      },
      {
        "minX": 66,
        "maxX": 74,
        "minZ": 22.75,
        "maxZ": 27.25,
        "minY": 0,
        "maxY": 3.4
      },
      {
        "minX": 65.8,
        "maxX": 74.2,
        "minZ": 22.55,
        "maxZ": 27.45,
        "minY": 3.4,
        "maxY": 3.9
      },
      {
        "minX": 66.2,
        "maxX": 68.60000000000001,
        "minZ": 24.2,
        "maxZ": 25.8,
        "minY": 3.9000000000000004,
        "maxY": 5.4
      },
      {
        "minX": 71.7,
        "maxX": 73.10000000000001,
        "minZ": 25.3,
        "maxZ": 26.7,
        "minY": 3.9000000000000004,
        "maxY": 4.9
      },
      {
        "minX": 66,
        "maxX": 74,
        "minZ": 27.15,
        "maxZ": 27.65,
        "minY": 3.9,
        "maxY": 8.2
      },
      {
        "minX": -42.5,
        "maxX": -37.5,
        "minZ": -77,
        "maxZ": -73,
        "minY": 0,
        "maxY": 2
      },
      {
        "minX": -42.4,
        "maxX": -41.6,
        "minZ": -77,
        "maxZ": -73,
        "minY": 1,
        "maxY": 9
      },
      {
        "minX": -38.4,
        "maxX": -37.6,
        "minZ": -77,
        "maxZ": -73,
        "minY": 1,
        "maxY": 9
      },
      {
        "minX": -42.5,
        "maxX": -37.5,
        "minZ": -77,
        "maxZ": -73,
        "minY": 7.8,
        "maxY": 9.2
      },
      {
        "minX": -41.6,
        "maxX": -38.4,
        "minZ": -77,
        "maxZ": -73,
        "minY": 2.0000000000000004,
        "maxY": 7.800000000000001
      },
      {
        "minX": -43.3,
        "maxX": -36.7,
        "minZ": -77.8,
        "maxZ": -72.2,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": 37.5,
        "maxX": 42.5,
        "minZ": -77,
        "maxZ": -73,
        "minY": 0,
        "maxY": 2
      },
      {
        "minX": 37.6,
        "maxX": 38.4,
        "minZ": -77,
        "maxZ": -73,
        "minY": 1,
        "maxY": 9
      },
      {
        "minX": 41.6,
        "maxX": 42.4,
        "minZ": -77,
        "maxZ": -73,
        "minY": 1,
        "maxY": 9
      },
      {
        "minX": 37.5,
        "maxX": 42.5,
        "minZ": -77,
        "maxZ": -73,
        "minY": 7.8,
        "maxY": 9.2
      },
      {
        "minX": 38.4,
        "maxX": 41.6,
        "minZ": -77,
        "maxZ": -73,
        "minY": 2.0000000000000004,
        "maxY": 7.800000000000001
      },
      {
        "minX": 36.7,
        "maxX": 43.3,
        "minZ": -77.8,
        "maxZ": -72.2,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": -42.5,
        "maxX": -37.5,
        "minZ": 73,
        "maxZ": 77,
        "minY": 0,
        "maxY": 2
      },
      {
        "minX": -42.4,
        "maxX": -41.6,
        "minZ": 73,
        "maxZ": 77,
        "minY": 1,
        "maxY": 9
      },
      {
        "minX": -38.4,
        "maxX": -37.6,
        "minZ": 73,
        "maxZ": 77,
        "minY": 1,
        "maxY": 9
      },
      {
        "minX": -42.5,
        "maxX": -37.5,
        "minZ": 73,
        "maxZ": 77,
        "minY": 7.8,
        "maxY": 9.2
      },
      {
        "minX": -41.6,
        "maxX": -38.4,
        "minZ": 73,
        "maxZ": 77,
        "minY": 2.0000000000000004,
        "maxY": 7.800000000000001
      },
      {
        "minX": -43.3,
        "maxX": -36.7,
        "minZ": 72.2,
        "maxZ": 77.8,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": 37.5,
        "maxX": 42.5,
        "minZ": 73,
        "maxZ": 77,
        "minY": 0,
        "maxY": 2
      },
      {
        "minX": 37.6,
        "maxX": 38.4,
        "minZ": 73,
        "maxZ": 77,
        "minY": 1,
        "maxY": 9
      },
      {
        "minX": 41.6,
        "maxX": 42.4,
        "minZ": 73,
        "maxZ": 77,
        "minY": 1,
        "maxY": 9
      },
      {
        "minX": 37.5,
        "maxX": 42.5,
        "minZ": 73,
        "maxZ": 77,
        "minY": 7.8,
        "maxY": 9.2
      },
      {
        "minX": 38.4,
        "maxX": 41.6,
        "minZ": 73,
        "maxZ": 77,
        "minY": 2.0000000000000004,
        "maxY": 7.800000000000001
      },
      {
        "minX": 36.7,
        "maxX": 43.3,
        "minZ": 72.2,
        "maxZ": 77.8,
        "minY": 0.020000000000000004,
        "maxY": 0.08
      },
      {
        "minX": -112.2,
        "maxX": -107.8,
        "minZ": -52.2,
        "maxZ": -47.8,
        "minY": 0,
        "maxY": 14
      },
      {
        "minX": -112.2,
        "maxX": -107.8,
        "minZ": -2.2,
        "maxZ": 2.2,
        "minY": 0,
        "maxY": 14
      },
      {
        "minX": -112.2,
        "maxX": -107.8,
        "minZ": 47.8,
        "maxZ": 52.2,
        "minY": 0,
        "maxY": 14
      },
      {
        "minX": 107.8,
        "maxX": 112.2,
        "minZ": -52.2,
        "maxZ": -47.8,
        "minY": 0,
        "maxY": 14
      },
      {
        "minX": 107.8,
        "maxX": 112.2,
        "minZ": -2.2,
        "maxZ": 2.2,
        "minY": 0,
        "maxY": 14
      },
      {
        "minX": 107.8,
        "maxX": 112.2,
        "minZ": 47.8,
        "maxZ": 52.2,
        "minY": 0,
        "maxY": 14
      },
      {
        "minX": -77.75,
        "maxX": -77.25,
        "minZ": -100.25,
        "maxZ": -99.75,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": -72.75,
        "maxX": -72.25,
        "minZ": -100.25,
        "maxZ": -99.75,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": -77.7,
        "maxX": -72.3,
        "minZ": -100.9,
        "maxZ": -99.1,
        "minY": 8.8,
        "maxY": 9.2
      },
      {
        "minX": -77.7,
        "maxX": -72.3,
        "minZ": -100.9,
        "maxZ": -99.1,
        "minY": 5.8,
        "maxY": 6.2
      },
      {
        "minX": -77.7,
        "maxX": -72.3,
        "minZ": -100.9,
        "maxZ": -99.1,
        "minY": 2.8,
        "maxY": 3.2
      },
      {
        "minX": -77.2,
        "maxX": -75.8,
        "minZ": -100.7,
        "maxZ": -99.3,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": -74.2,
        "maxX": -72.8,
        "minZ": -100.7,
        "maxZ": -99.3,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": -75.7,
        "maxX": -74.3,
        "minZ": -100.7,
        "maxZ": -99.3,
        "minY": 6.2,
        "maxY": 7.6000000000000005
      },
      {
        "minX": -77.6,
        "maxX": -72.4,
        "minZ": -100.85,
        "maxZ": -99.15,
        "minY": 3.2,
        "maxY": 5.8
      },
      {
        "minX": -77.6,
        "maxX": -72.4,
        "minZ": -100.85,
        "maxZ": -99.15,
        "minY": 6.2,
        "maxY": 8.8
      },
      {
        "minX": -74.2,
        "maxX": -72.8,
        "minZ": -100.7,
        "maxZ": -99.3,
        "minY": 9.200000000000001,
        "maxY": 10.6
      },
      {
        "minX": -27.75,
        "maxX": -27.25,
        "minZ": -100.25,
        "maxZ": -99.75,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": -22.75,
        "maxX": -22.25,
        "minZ": -100.25,
        "maxZ": -99.75,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": -27.7,
        "maxX": -22.3,
        "minZ": -100.9,
        "maxZ": -99.1,
        "minY": 8.8,
        "maxY": 9.2
      },
      {
        "minX": -27.7,
        "maxX": -22.3,
        "minZ": -100.9,
        "maxZ": -99.1,
        "minY": 5.8,
        "maxY": 6.2
      },
      {
        "minX": -27.7,
        "maxX": -22.3,
        "minZ": -100.9,
        "maxZ": -99.1,
        "minY": 2.8,
        "maxY": 3.2
      },
      {
        "minX": -27.2,
        "maxX": -25.8,
        "minZ": -100.7,
        "maxZ": -99.3,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": -24.2,
        "maxX": -22.8,
        "minZ": -100.7,
        "maxZ": -99.3,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": -25.7,
        "maxX": -24.3,
        "minZ": -100.7,
        "maxZ": -99.3,
        "minY": 6.2,
        "maxY": 7.6000000000000005
      },
      {
        "minX": -27.6,
        "maxX": -22.4,
        "minZ": -100.85,
        "maxZ": -99.15,
        "minY": 3.2,
        "maxY": 5.8
      },
      {
        "minX": -27.6,
        "maxX": -22.4,
        "minZ": -100.85,
        "maxZ": -99.15,
        "minY": 6.2,
        "maxY": 8.8
      },
      {
        "minX": -24.2,
        "maxX": -22.8,
        "minZ": -100.7,
        "maxZ": -99.3,
        "minY": 9.200000000000001,
        "maxY": 10.6
      },
      {
        "minX": 22.25,
        "maxX": 22.75,
        "minZ": -100.25,
        "maxZ": -99.75,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": 27.25,
        "maxX": 27.75,
        "minZ": -100.25,
        "maxZ": -99.75,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": 22.3,
        "maxX": 27.7,
        "minZ": -100.9,
        "maxZ": -99.1,
        "minY": 8.8,
        "maxY": 9.2
      },
      {
        "minX": 22.3,
        "maxX": 27.7,
        "minZ": -100.9,
        "maxZ": -99.1,
        "minY": 5.8,
        "maxY": 6.2
      },
      {
        "minX": 22.3,
        "maxX": 27.7,
        "minZ": -100.9,
        "maxZ": -99.1,
        "minY": 2.8,
        "maxY": 3.2
      },
      {
        "minX": 22.8,
        "maxX": 24.2,
        "minZ": -100.7,
        "maxZ": -99.3,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": 25.8,
        "maxX": 27.2,
        "minZ": -100.7,
        "maxZ": -99.3,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": 24.3,
        "maxX": 25.7,
        "minZ": -100.7,
        "maxZ": -99.3,
        "minY": 6.2,
        "maxY": 7.6000000000000005
      },
      {
        "minX": 22.4,
        "maxX": 27.6,
        "minZ": -100.85,
        "maxZ": -99.15,
        "minY": 3.2,
        "maxY": 5.8
      },
      {
        "minX": 22.4,
        "maxX": 27.6,
        "minZ": -100.85,
        "maxZ": -99.15,
        "minY": 6.2,
        "maxY": 8.8
      },
      {
        "minX": 25.8,
        "maxX": 27.2,
        "minZ": -100.7,
        "maxZ": -99.3,
        "minY": 9.200000000000001,
        "maxY": 10.6
      },
      {
        "minX": 72.25,
        "maxX": 72.75,
        "minZ": -100.25,
        "maxZ": -99.75,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": 77.25,
        "maxX": 77.75,
        "minZ": -100.25,
        "maxZ": -99.75,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": 72.3,
        "maxX": 77.7,
        "minZ": -100.9,
        "maxZ": -99.1,
        "minY": 8.8,
        "maxY": 9.2
      },
      {
        "minX": 72.3,
        "maxX": 77.7,
        "minZ": -100.9,
        "maxZ": -99.1,
        "minY": 5.8,
        "maxY": 6.2
      },
      {
        "minX": 72.3,
        "maxX": 77.7,
        "minZ": -100.9,
        "maxZ": -99.1,
        "minY": 2.8,
        "maxY": 3.2
      },
      {
        "minX": 72.8,
        "maxX": 74.2,
        "minZ": -100.7,
        "maxZ": -99.3,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": 75.8,
        "maxX": 77.2,
        "minZ": -100.7,
        "maxZ": -99.3,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": 74.3,
        "maxX": 75.7,
        "minZ": -100.7,
        "maxZ": -99.3,
        "minY": 6.2,
        "maxY": 7.6000000000000005
      },
      {
        "minX": 72.4,
        "maxX": 77.6,
        "minZ": -100.85,
        "maxZ": -99.15,
        "minY": 3.2,
        "maxY": 5.8
      },
      {
        "minX": 72.4,
        "maxX": 77.6,
        "minZ": -100.85,
        "maxZ": -99.15,
        "minY": 6.2,
        "maxY": 8.8
      },
      {
        "minX": 75.8,
        "maxX": 77.2,
        "minZ": -100.7,
        "maxZ": -99.3,
        "minY": 9.200000000000001,
        "maxY": 10.6
      },
      {
        "minX": -77.75,
        "maxX": -77.25,
        "minZ": 99.75,
        "maxZ": 100.25,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": -72.75,
        "maxX": -72.25,
        "minZ": 99.75,
        "maxZ": 100.25,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": -77.7,
        "maxX": -72.3,
        "minZ": 99.1,
        "maxZ": 100.9,
        "minY": 8.8,
        "maxY": 9.2
      },
      {
        "minX": -77.7,
        "maxX": -72.3,
        "minZ": 99.1,
        "maxZ": 100.9,
        "minY": 5.8,
        "maxY": 6.2
      },
      {
        "minX": -77.7,
        "maxX": -72.3,
        "minZ": 99.1,
        "maxZ": 100.9,
        "minY": 2.8,
        "maxY": 3.2
      },
      {
        "minX": -77.2,
        "maxX": -75.8,
        "minZ": 99.3,
        "maxZ": 100.7,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": -74.2,
        "maxX": -72.8,
        "minZ": 99.3,
        "maxZ": 100.7,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": -75.7,
        "maxX": -74.3,
        "minZ": 99.3,
        "maxZ": 100.7,
        "minY": 6.2,
        "maxY": 7.6000000000000005
      },
      {
        "minX": -77.6,
        "maxX": -72.4,
        "minZ": 99.15,
        "maxZ": 100.85,
        "minY": 3.2,
        "maxY": 5.8
      },
      {
        "minX": -77.6,
        "maxX": -72.4,
        "minZ": 99.15,
        "maxZ": 100.85,
        "minY": 6.2,
        "maxY": 8.8
      },
      {
        "minX": -74.2,
        "maxX": -72.8,
        "minZ": 99.3,
        "maxZ": 100.7,
        "minY": 9.200000000000001,
        "maxY": 10.6
      },
      {
        "minX": -27.75,
        "maxX": -27.25,
        "minZ": 99.75,
        "maxZ": 100.25,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": -22.75,
        "maxX": -22.25,
        "minZ": 99.75,
        "maxZ": 100.25,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": -27.7,
        "maxX": -22.3,
        "minZ": 99.1,
        "maxZ": 100.9,
        "minY": 8.8,
        "maxY": 9.2
      },
      {
        "minX": -27.7,
        "maxX": -22.3,
        "minZ": 99.1,
        "maxZ": 100.9,
        "minY": 5.8,
        "maxY": 6.2
      },
      {
        "minX": -27.7,
        "maxX": -22.3,
        "minZ": 99.1,
        "maxZ": 100.9,
        "minY": 2.8,
        "maxY": 3.2
      },
      {
        "minX": -27.2,
        "maxX": -25.8,
        "minZ": 99.3,
        "maxZ": 100.7,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": -24.2,
        "maxX": -22.8,
        "minZ": 99.3,
        "maxZ": 100.7,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": -25.7,
        "maxX": -24.3,
        "minZ": 99.3,
        "maxZ": 100.7,
        "minY": 6.2,
        "maxY": 7.6000000000000005
      },
      {
        "minX": -27.6,
        "maxX": -22.4,
        "minZ": 99.15,
        "maxZ": 100.85,
        "minY": 3.2,
        "maxY": 5.8
      },
      {
        "minX": -27.6,
        "maxX": -22.4,
        "minZ": 99.15,
        "maxZ": 100.85,
        "minY": 6.2,
        "maxY": 8.8
      },
      {
        "minX": -24.2,
        "maxX": -22.8,
        "minZ": 99.3,
        "maxZ": 100.7,
        "minY": 9.200000000000001,
        "maxY": 10.6
      },
      {
        "minX": 22.25,
        "maxX": 22.75,
        "minZ": 99.75,
        "maxZ": 100.25,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": 27.25,
        "maxX": 27.75,
        "minZ": 99.75,
        "maxZ": 100.25,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": 22.3,
        "maxX": 27.7,
        "minZ": 99.1,
        "maxZ": 100.9,
        "minY": 8.8,
        "maxY": 9.2
      },
      {
        "minX": 22.3,
        "maxX": 27.7,
        "minZ": 99.1,
        "maxZ": 100.9,
        "minY": 5.8,
        "maxY": 6.2
      },
      {
        "minX": 22.3,
        "maxX": 27.7,
        "minZ": 99.1,
        "maxZ": 100.9,
        "minY": 2.8,
        "maxY": 3.2
      },
      {
        "minX": 22.8,
        "maxX": 24.2,
        "minZ": 99.3,
        "maxZ": 100.7,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": 25.8,
        "maxX": 27.2,
        "minZ": 99.3,
        "maxZ": 100.7,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": 24.3,
        "maxX": 25.7,
        "minZ": 99.3,
        "maxZ": 100.7,
        "minY": 6.2,
        "maxY": 7.6000000000000005
      },
      {
        "minX": 22.4,
        "maxX": 27.6,
        "minZ": 99.15,
        "maxZ": 100.85,
        "minY": 3.2,
        "maxY": 5.8
      },
      {
        "minX": 22.4,
        "maxX": 27.6,
        "minZ": 99.15,
        "maxZ": 100.85,
        "minY": 6.2,
        "maxY": 8.8
      },
      {
        "minX": 25.8,
        "maxX": 27.2,
        "minZ": 99.3,
        "maxZ": 100.7,
        "minY": 9.200000000000001,
        "maxY": 10.6
      },
      {
        "minX": 72.25,
        "maxX": 72.75,
        "minZ": 99.75,
        "maxZ": 100.25,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": 77.25,
        "maxX": 77.75,
        "minZ": 99.75,
        "maxZ": 100.25,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": 72.3,
        "maxX": 77.7,
        "minZ": 99.1,
        "maxZ": 100.9,
        "minY": 8.8,
        "maxY": 9.2
      },
      {
        "minX": 72.3,
        "maxX": 77.7,
        "minZ": 99.1,
        "maxZ": 100.9,
        "minY": 5.8,
        "maxY": 6.2
      },
      {
        "minX": 72.3,
        "maxX": 77.7,
        "minZ": 99.1,
        "maxZ": 100.9,
        "minY": 2.8,
        "maxY": 3.2
      },
      {
        "minX": 72.8,
        "maxX": 74.2,
        "minZ": 99.3,
        "maxZ": 100.7,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": 75.8,
        "maxX": 77.2,
        "minZ": 99.3,
        "maxZ": 100.7,
        "minY": 3.2,
        "maxY": 4.6
      },
      {
        "minX": 74.3,
        "maxX": 75.7,
        "minZ": 99.3,
        "maxZ": 100.7,
        "minY": 6.2,
        "maxY": 7.6000000000000005
      },
      {
        "minX": 72.4,
        "maxX": 77.6,
        "minZ": 99.15,
        "maxZ": 100.85,
        "minY": 3.2,
        "maxY": 5.8
      },
      {
        "minX": 72.4,
        "maxX": 77.6,
        "minZ": 99.15,
        "maxZ": 100.85,
        "minY": 6.2,
        "maxY": 8.8
      },
      {
        "minX": 75.8,
        "maxX": 77.2,
        "minZ": 99.3,
        "maxZ": 100.7,
        "minY": 9.200000000000001,
        "maxY": 10.6
      },
      {
        "minX": -51.2,
        "maxX": -48.8,
        "minZ": -56.2,
        "maxZ": -53.8,
        "minY": 0,
        "maxY": 22
      },
      {
        "minX": -51.8,
        "maxX": -48.2,
        "minZ": -56.8,
        "maxZ": -53.2,
        "minY": 0,
        "maxY": 0.8
      },
      {
        "minX": 48.8,
        "maxX": 51.2,
        "minZ": -56.2,
        "maxZ": -53.8,
        "minY": 0,
        "maxY": 22
      },
      {
        "minX": 48.2,
        "maxX": 51.8,
        "minZ": -56.8,
        "maxZ": -53.2,
        "minY": 0,
        "maxY": 0.8
      },
      {
        "minX": -51.2,
        "maxX": -48.8,
        "minZ": 53.8,
        "maxZ": 56.2,
        "minY": 0,
        "maxY": 22
      },
      {
        "minX": -51.8,
        "maxX": -48.2,
        "minZ": 53.2,
        "maxZ": 56.8,
        "minY": 0,
        "maxY": 0.8
      },
      {
        "minX": 48.8,
        "maxX": 51.2,
        "minZ": 53.8,
        "maxZ": 56.2,
        "minY": 0,
        "maxY": 22
      },
      {
        "minX": 48.2,
        "maxX": 51.8,
        "minZ": 53.2,
        "maxZ": 56.8,
        "minY": 0,
        "maxY": 0.8
      },
      {
        "minX": -101.2,
        "maxX": -98.8,
        "minZ": -86.2,
        "maxZ": -83.8,
        "minY": 0,
        "maxY": 22
      },
      {
        "minX": -101.8,
        "maxX": -98.2,
        "minZ": -86.8,
        "maxZ": -83.2,
        "minY": 0,
        "maxY": 0.8
      },
      {
        "minX": 98.8,
        "maxX": 101.2,
        "minZ": -86.2,
        "maxZ": -83.8,
        "minY": 0,
        "maxY": 22
      },
      {
        "minX": 98.2,
        "maxX": 101.8,
        "minZ": -86.8,
        "maxZ": -83.2,
        "minY": 0,
        "maxY": 0.8
      },
      {
        "minX": -101.2,
        "maxX": -98.8,
        "minZ": 83.8,
        "maxZ": 86.2,
        "minY": 0,
        "maxY": 22
      },
      {
        "minX": -101.8,
        "maxX": -98.2,
        "minZ": 83.2,
        "maxZ": 86.8,
        "minY": 0,
        "maxY": 0.8
      },
      {
        "minX": 98.8,
        "maxX": 101.2,
        "minZ": 83.8,
        "maxZ": 86.2,
        "minY": 0,
        "maxY": 22
      },
      {
        "minX": 98.2,
        "maxX": 101.8,
        "minZ": 83.2,
        "maxZ": 86.8,
        "minY": 0,
        "maxY": 0.8
      },
      {
        "minX": -122,
        "maxX": -108,
        "minZ": -92.75,
        "maxZ": -87.25,
        "minY": 0,
        "maxY": 8.2
      },
      {
        "minX": -118.5,
        "maxX": -111.5,
        "minZ": -91.25,
        "maxZ": -88.75,
        "minY": 8.2,
        "maxY": 9.7
      },
      {
        "minX": -116.75,
        "maxX": -113.25,
        "minZ": -90.5,
        "maxZ": -89.5,
        "minY": 9.7,
        "maxY": 10.7
      },
      {
        "minX": -56,
        "maxX": -44,
        "minZ": -92.75,
        "maxZ": -87.25,
        "minY": 0,
        "maxY": 8.2
      },
      {
        "minX": -53,
        "maxX": -47,
        "minZ": -91.25,
        "maxZ": -88.75,
        "minY": 8.2,
        "maxY": 9.7
      },
      {
        "minX": -51.5,
        "maxX": -48.5,
        "minZ": -90.5,
        "maxZ": -89.5,
        "minY": 9.7,
        "maxY": 10.7
      },
      {
        "minX": -8,
        "maxX": 8,
        "minZ": -92.75,
        "maxZ": -87.25,
        "minY": 0,
        "maxY": 8.2
      },
      {
        "minX": -4,
        "maxX": 4,
        "minZ": -91.25,
        "maxZ": -88.75,
        "minY": 8.2,
        "maxY": 9.7
      },
      {
        "minX": -2,
        "maxX": 2,
        "minZ": -90.5,
        "maxZ": -89.5,
        "minY": 9.7,
        "maxY": 10.7
      },
      {
        "minX": 44,
        "maxX": 56,
        "minZ": -92.75,
        "maxZ": -87.25,
        "minY": 0,
        "maxY": 8.2
      },
      {
        "minX": 47,
        "maxX": 53,
        "minZ": -91.25,
        "maxZ": -88.75,
        "minY": 8.2,
        "maxY": 9.7
      },
      {
        "minX": 48.5,
        "maxX": 51.5,
        "minZ": -90.5,
        "maxZ": -89.5,
        "minY": 9.7,
        "maxY": 10.7
      },
      {
        "minX": 108,
        "maxX": 122,
        "minZ": -92.75,
        "maxZ": -87.25,
        "minY": 0,
        "maxY": 8.2
      },
      {
        "minX": 111.5,
        "maxX": 118.5,
        "minZ": -91.25,
        "maxZ": -88.75,
        "minY": 8.2,
        "maxY": 9.7
      },
      {
        "minX": 113.25,
        "maxX": 116.75,
        "minZ": -90.5,
        "maxZ": -89.5,
        "minY": 9.7,
        "maxY": 10.7
      },
      {
        "minX": -122,
        "maxX": -108,
        "minZ": 87.25,
        "maxZ": 92.75,
        "minY": 0,
        "maxY": 8.2
      },
      {
        "minX": -118.5,
        "maxX": -111.5,
        "minZ": 88.75,
        "maxZ": 91.25,
        "minY": 8.2,
        "maxY": 9.7
      },
      {
        "minX": -116.75,
        "maxX": -113.25,
        "minZ": 89.5,
        "maxZ": 90.5,
        "minY": 9.7,
        "maxY": 10.7
      },
      {
        "minX": -56,
        "maxX": -44,
        "minZ": 87.25,
        "maxZ": 92.75,
        "minY": 0,
        "maxY": 8.2
      },
      {
        "minX": -53,
        "maxX": -47,
        "minZ": 88.75,
        "maxZ": 91.25,
        "minY": 8.2,
        "maxY": 9.7
      },
      {
        "minX": -51.5,
        "maxX": -48.5,
        "minZ": 89.5,
        "maxZ": 90.5,
        "minY": 9.7,
        "maxY": 10.7
      },
      {
        "minX": -8,
        "maxX": 8,
        "minZ": 87.25,
        "maxZ": 92.75,
        "minY": 0,
        "maxY": 8.2
      },
      {
        "minX": -4,
        "maxX": 4,
        "minZ": 88.75,
        "maxZ": 91.25,
        "minY": 8.2,
        "maxY": 9.7
      },
      {
        "minX": -2,
        "maxX": 2,
        "minZ": 89.5,
        "maxZ": 90.5,
        "minY": 9.7,
        "maxY": 10.7
      },
      {
        "minX": 44,
        "maxX": 56,
        "minZ": 87.25,
        "maxZ": 92.75,
        "minY": 0,
        "maxY": 8.2
      },
      {
        "minX": 47,
        "maxX": 53,
        "minZ": 88.75,
        "maxZ": 91.25,
        "minY": 8.2,
        "maxY": 9.7
      },
      {
        "minX": 48.5,
        "maxX": 51.5,
        "minZ": 89.5,
        "maxZ": 90.5,
        "minY": 9.7,
        "maxY": 10.7
      },
      {
        "minX": 108,
        "maxX": 122,
        "minZ": 87.25,
        "maxZ": 92.75,
        "minY": 0,
        "maxY": 8.2
      },
      {
        "minX": 111.5,
        "maxX": 118.5,
        "minZ": 88.75,
        "maxZ": 91.25,
        "minY": 8.2,
        "maxY": 9.7
      },
      {
        "minX": 113.25,
        "maxX": 116.75,
        "minZ": 89.5,
        "maxZ": 90.5,
        "minY": 9.7,
        "maxY": 10.7
      },
      {
        "minX": -16.45,
        "maxX": -10.65,
        "minZ": -16.45,
        "maxZ": -10.65,
        "minY": 0,
        "maxY": 0.5
      },
      {
        "minX": -16.35,
        "maxX": -10.75,
        "minZ": -16.35,
        "maxZ": -10.75,
        "minY": 0.5,
        "maxY": 3.2
      },
      {
        "minX": -16.425,
        "maxX": -10.675,
        "minZ": -16.425,
        "maxZ": -10.675,
        "minY": 3.1999999999999997,
        "maxY": 3.4
      },
      {
        "minX": -16.35,
        "maxX": -10.75,
        "minZ": -16.35,
        "maxZ": -10.75,
        "minY": 3.4,
        "maxY": 6.1
      },
      {
        "minX": -16.425,
        "maxX": -10.675,
        "minZ": -16.425,
        "maxZ": -10.675,
        "minY": 6.1000000000000005,
        "maxY": 6.3
      },
      {
        "minX": -16.35,
        "maxX": -10.75,
        "minZ": -16.35,
        "maxZ": -10.75,
        "minY": 6.3,
        "maxY": 8.7
      },
      {
        "minX": -14.125,
        "maxX": -12.975000000000001,
        "minZ": -16.41,
        "maxZ": -10.690000000000001,
        "minY": 0.5,
        "maxY": 8.7
      },
      {
        "minX": 13.549999999999999,
        "maxX": 19.349999999999998,
        "minZ": 13.549999999999999,
        "maxZ": 19.349999999999998,
        "minY": 0,
        "maxY": 0.5
      },
      {
        "minX": 13.649999999999999,
        "maxX": 19.25,
        "minZ": 13.649999999999999,
        "maxZ": 19.25,
        "minY": 0.5,
        "maxY": 3.2
      },
      {
        "minX": 13.575,
        "maxX": 19.325,
        "minZ": 13.575,
        "maxZ": 19.325,
        "minY": 3.1999999999999997,
        "maxY": 3.4
      },
      {
        "minX": 13.649999999999999,
        "maxX": 19.25,
        "minZ": 13.649999999999999,
        "maxZ": 19.25,
        "minY": 3.4,
        "maxY": 6.1
      },
      {
        "minX": 13.575,
        "maxX": 19.325,
        "minZ": 13.575,
        "maxZ": 19.325,
        "minY": 6.1000000000000005,
        "maxY": 6.3
      },
      {
        "minX": 13.649999999999999,
        "maxX": 19.25,
        "minZ": 13.649999999999999,
        "maxZ": 19.25,
        "minY": 6.3,
        "maxY": 8.7
      },
      {
        "minX": 15.875,
        "maxX": 17.025,
        "minZ": 13.59,
        "maxZ": 19.31,
        "minY": 0.5,
        "maxY": 8.7
      },
      {
        "minX": -35.449999999999996,
        "maxX": -29.65,
        "minZ": 33.550000000000004,
        "maxZ": 39.35,
        "minY": 0,
        "maxY": 0.5
      },
      {
        "minX": -35.349999999999994,
        "maxX": -29.749999999999996,
        "minZ": 33.650000000000006,
        "maxZ": 39.25,
        "minY": 0.5,
        "maxY": 3.2
      },
      {
        "minX": -35.425,
        "maxX": -29.674999999999997,
        "minZ": 33.575,
        "maxZ": 39.325,
        "minY": 3.1999999999999997,
        "maxY": 3.4
      },
      {
        "minX": -35.349999999999994,
        "maxX": -29.749999999999996,
        "minZ": 33.650000000000006,
        "maxZ": 39.25,
        "minY": 3.4,
        "maxY": 6.1
      },
      {
        "minX": -35.425,
        "maxX": -29.674999999999997,
        "minZ": 33.575,
        "maxZ": 39.325,
        "minY": 6.1000000000000005,
        "maxY": 6.3
      },
      {
        "minX": -35.349999999999994,
        "maxX": -29.749999999999996,
        "minZ": 33.650000000000006,
        "maxZ": 39.25,
        "minY": 6.3,
        "maxY": 8.7
      },
      {
        "minX": -33.125,
        "maxX": -31.974999999999998,
        "minZ": 33.59,
        "maxZ": 39.31,
        "minY": 0.5,
        "maxY": 8.7
      },
      {
        "minX": 32.550000000000004,
        "maxX": 38.35,
        "minZ": -36.449999999999996,
        "maxZ": -30.65,
        "minY": 0,
        "maxY": 0.5
      },
      {
        "minX": 32.650000000000006,
        "maxX": 38.25,
        "minZ": -36.349999999999994,
        "maxZ": -30.749999999999996,
        "minY": 0.5,
        "maxY": 3.2
      },
      {
        "minX": 32.575,
        "maxX": 38.325,
        "minZ": -36.425,
        "maxZ": -30.674999999999997,
        "minY": 3.1999999999999997,
        "maxY": 3.4
      },
      {
        "minX": 32.650000000000006,
        "maxX": 38.25,
        "minZ": -36.349999999999994,
        "maxZ": -30.749999999999996,
        "minY": 3.4,
        "maxY": 6.1
      },
      {
        "minX": 32.575,
        "maxX": 38.325,
        "minZ": -36.425,
        "maxZ": -30.674999999999997,
        "minY": 6.1000000000000005,
        "maxY": 6.3
      },
      {
        "minX": 32.650000000000006,
        "maxX": 38.25,
        "minZ": -36.349999999999994,
        "maxZ": -30.749999999999996,
        "minY": 6.3,
        "maxY": 8.7
      },
      {
        "minX": 34.875,
        "maxX": 36.025000000000006,
        "minZ": -36.41,
        "maxZ": -30.689999999999998,
        "minY": 0.5,
        "maxY": 8.7
      },
      {
        "minX": -1.45,
        "maxX": 4.35,
        "minZ": -56.449999999999996,
        "maxZ": -50.65,
        "minY": 0,
        "maxY": 0.5
      },
      {
        "minX": -1.3499999999999999,
        "maxX": 4.25,
        "minZ": -56.349999999999994,
        "maxZ": -50.75,
        "minY": 0.5,
        "maxY": 3.2
      },
      {
        "minX": -1.425,
        "maxX": 4.325,
        "minZ": -56.425,
        "maxZ": -50.675,
        "minY": 3.1999999999999997,
        "maxY": 3.4
      },
      {
        "minX": -1.3499999999999999,
        "maxX": 4.25,
        "minZ": -56.349999999999994,
        "maxZ": -50.75,
        "minY": 3.4,
        "maxY": 6.1
      },
      {
        "minX": -1.425,
        "maxX": 4.325,
        "minZ": -56.425,
        "maxZ": -50.675,
        "minY": 6.1000000000000005,
        "maxY": 6.3
      },
      {
        "minX": -1.3499999999999999,
        "maxX": 4.25,
        "minZ": -56.349999999999994,
        "maxZ": -50.75,
        "minY": 6.3,
        "maxY": 8.7
      },
      {
        "minX": 0.875,
        "maxX": 2.025,
        "minZ": -56.41,
        "maxZ": -50.69,
        "minY": 0.5,
        "maxY": 8.7
      },
      {
        "minX": -1.45,
        "maxX": 4.35,
        "minZ": 53.550000000000004,
        "maxZ": 59.35,
        "minY": 0,
        "maxY": 0.5
      },
      {
        "minX": -1.3499999999999999,
        "maxX": 4.25,
        "minZ": 53.650000000000006,
        "maxZ": 59.25,
        "minY": 0.5,
        "maxY": 3.2
      },
      {
        "minX": -1.425,
        "maxX": 4.325,
        "minZ": 53.575,
        "maxZ": 59.325,
        "minY": 3.1999999999999997,
        "maxY": 3.4
      },
      {
        "minX": -1.3499999999999999,
        "maxX": 4.25,
        "minZ": 53.650000000000006,
        "maxZ": 59.25,
        "minY": 3.4,
        "maxY": 6.1
      },
      {
        "minX": -1.425,
        "maxX": 4.325,
        "minZ": 53.575,
        "maxZ": 59.325,
        "minY": 6.1000000000000005,
        "maxY": 6.3
      },
      {
        "minX": -1.3499999999999999,
        "maxX": 4.25,
        "minZ": 53.650000000000006,
        "maxZ": 59.25,
        "minY": 6.3,
        "maxY": 8.7
      },
      {
        "minX": 0.875,
        "maxX": 2.025,
        "minZ": 53.59,
        "maxZ": 59.31,
        "minY": 0.5,
        "maxY": 8.7
      },
      {
        "minX": -86.45,
        "maxX": -80.64999999999999,
        "minZ": -56.449999999999996,
        "maxZ": -50.65,
        "minY": 0,
        "maxY": 0.5
      },
      {
        "minX": -86.35,
        "maxX": -80.75,
        "minZ": -56.349999999999994,
        "maxZ": -50.75,
        "minY": 0.5,
        "maxY": 3.2
      },
      {
        "minX": -86.425,
        "maxX": -80.675,
        "minZ": -56.425,
        "maxZ": -50.675,
        "minY": 3.1999999999999997,
        "maxY": 3.4
      },
      {
        "minX": -86.35,
        "maxX": -80.75,
        "minZ": -56.349999999999994,
        "maxZ": -50.75,
        "minY": 3.4,
        "maxY": 6.1
      },
      {
        "minX": -86.425,
        "maxX": -80.675,
        "minZ": -56.425,
        "maxZ": -50.675,
        "minY": 6.1000000000000005,
        "maxY": 6.3
      },
      {
        "minX": -86.35,
        "maxX": -80.75,
        "minZ": -56.349999999999994,
        "maxZ": -50.75,
        "minY": 6.3,
        "maxY": 8.7
      },
      {
        "minX": -84.125,
        "maxX": -82.975,
        "minZ": -56.41,
        "maxZ": -50.69,
        "minY": 0.5,
        "maxY": 8.7
      },
      {
        "minX": 83.55,
        "maxX": 89.35000000000001,
        "minZ": 53.550000000000004,
        "maxZ": 59.35,
        "minY": 0,
        "maxY": 0.5
      },
      {
        "minX": 83.65,
        "maxX": 89.25,
        "minZ": 53.650000000000006,
        "maxZ": 59.25,
        "minY": 0.5,
        "maxY": 3.2
      },
      {
        "minX": 83.575,
        "maxX": 89.325,
        "minZ": 53.575,
        "maxZ": 59.325,
        "minY": 3.1999999999999997,
        "maxY": 3.4
      },
      {
        "minX": 83.65,
        "maxX": 89.25,
        "minZ": 53.650000000000006,
        "maxZ": 59.25,
        "minY": 3.4,
        "maxY": 6.1
      },
      {
        "minX": 83.575,
        "maxX": 89.325,
        "minZ": 53.575,
        "maxZ": 59.325,
        "minY": 6.1000000000000005,
        "maxY": 6.3
      },
      {
        "minX": 83.65,
        "maxX": 89.25,
        "minZ": 53.650000000000006,
        "maxZ": 59.25,
        "minY": 6.3,
        "maxY": 8.7
      },
      {
        "minX": 85.875,
        "maxX": 87.025,
        "minZ": 53.59,
        "maxZ": 59.31,
        "minY": 0.5,
        "maxY": 8.7
      },
      {
        "minX": -31.45,
        "maxX": -25.650000000000002,
        "minZ": -51.449999999999996,
        "maxZ": -45.65,
        "minY": 0,
        "maxY": 0.5
      },
      {
        "minX": -31.35,
        "maxX": -25.75,
        "minZ": -51.349999999999994,
        "maxZ": -45.75,
        "minY": 0.5,
        "maxY": 3.2
      },
      {
        "minX": -31.425,
        "maxX": -25.675,
        "minZ": -51.425,
        "maxZ": -45.675,
        "minY": 3.1999999999999997,
        "maxY": 3.4
      },
      {
        "minX": -31.35,
        "maxX": -25.75,
        "minZ": -51.349999999999994,
        "maxZ": -45.75,
        "minY": 3.4,
        "maxY": 6.1
      },
      {
        "minX": -31.425,
        "maxX": -25.675,
        "minZ": -51.425,
        "maxZ": -45.675,
        "minY": 6.1000000000000005,
        "maxY": 6.3
      },
      {
        "minX": -31.35,
        "maxX": -25.75,
        "minZ": -51.349999999999994,
        "maxZ": -45.75,
        "minY": 6.3,
        "maxY": 8.7
      },
      {
        "minX": -29.125,
        "maxX": -27.975,
        "minZ": -51.41,
        "maxZ": -45.69,
        "minY": 0.5,
        "maxY": 8.7
      },
      {
        "minX": 28.55,
        "maxX": 34.35,
        "minZ": 48.550000000000004,
        "maxZ": 54.35,
        "minY": 0,
        "maxY": 0.5
      },
      {
        "minX": 28.65,
        "maxX": 34.25,
        "minZ": 48.650000000000006,
        "maxZ": 54.25,
        "minY": 0.5,
        "maxY": 3.2
      },
      {
        "minX": 28.575,
        "maxX": 34.325,
        "minZ": 48.575,
        "maxZ": 54.325,
        "minY": 3.1999999999999997,
        "maxY": 3.4
      },
      {
        "minX": 28.65,
        "maxX": 34.25,
        "minZ": 48.650000000000006,
        "maxZ": 54.25,
        "minY": 3.4,
        "maxY": 6.1
      },
      {
        "minX": 28.575,
        "maxX": 34.325,
        "minZ": 48.575,
        "maxZ": 54.325,
        "minY": 6.1000000000000005,
        "maxY": 6.3
      },
      {
        "minX": 28.65,
        "maxX": 34.25,
        "minZ": 48.650000000000006,
        "maxZ": 54.25,
        "minY": 6.3,
        "maxY": 8.7
      },
      {
        "minX": 30.875,
        "maxX": 32.025,
        "minZ": 48.59,
        "maxZ": 54.31,
        "minY": 0.5,
        "maxY": 8.7
      },
      {
        "minX": -61.2,
        "maxX": -58.8,
        "minZ": -45.7,
        "maxZ": -44.3,
        "minY": 0,
        "maxY": 0.8
      },
      {
        "minX": -61,
        "maxX": -59,
        "minZ": -45.5,
        "maxZ": -44.5,
        "minY": 0.7999999999999999,
        "maxY": 2
      },
      {
        "minX": -60.7,
        "maxX": -59.3,
        "minZ": -45.4,
        "maxZ": -44.6,
        "minY": 1.9999999999999998,
        "maxY": 2.5999999999999996
      },
      {
        "minX": 58.8,
        "maxX": 61.2,
        "minZ": 44.3,
        "maxZ": 45.7,
        "minY": 0,
        "maxY": 0.8
      },
      {
        "minX": 59,
        "maxX": 61,
        "minZ": 44.5,
        "maxZ": 45.5,
        "minY": 0.7999999999999999,
        "maxY": 2
      },
      {
        "minX": 59.3,
        "maxX": 60.7,
        "minZ": 44.6,
        "maxZ": 45.4,
        "minY": 1.9999999999999998,
        "maxY": 2.5999999999999996
      },
      {
        "minX": -91.2,
        "maxX": -88.8,
        "minZ": 34.3,
        "maxZ": 35.7,
        "minY": 0,
        "maxY": 0.8
      },
      {
        "minX": -91,
        "maxX": -89,
        "minZ": 34.5,
        "maxZ": 35.5,
        "minY": 0.7999999999999999,
        "maxY": 2
      },
      {
        "minX": -90.7,
        "maxX": -89.3,
        "minZ": 34.6,
        "maxZ": 35.4,
        "minY": 1.9999999999999998,
        "maxY": 2.5999999999999996
      },
      {
        "minX": 88.8,
        "maxX": 91.2,
        "minZ": -35.7,
        "maxZ": -34.3,
        "minY": 0,
        "maxY": 0.8
      },
      {
        "minX": 89,
        "maxX": 91,
        "minZ": -35.5,
        "maxZ": -34.5,
        "minY": 0.7999999999999999,
        "maxY": 2
      },
      {
        "minX": 89.3,
        "maxX": 90.7,
        "minZ": -35.4,
        "maxZ": -34.6,
        "minY": 1.9999999999999998,
        "maxY": 2.5999999999999996
      },
      {
        "minX": -16.2,
        "maxX": -13.8,
        "minZ": 49.3,
        "maxZ": 50.7,
        "minY": 0,
        "maxY": 0.8
      },
      {
        "minX": -16,
        "maxX": -14,
        "minZ": 49.5,
        "maxZ": 50.5,
        "minY": 0.7999999999999999,
        "maxY": 2
      },
      {
        "minX": -15.7,
        "maxX": -14.3,
        "minZ": 49.6,
        "maxZ": 50.4,
        "minY": 1.9999999999999998,
        "maxY": 2.5999999999999996
      },
      {
        "minX": 13.8,
        "maxX": 16.2,
        "minZ": -50.7,
        "maxZ": -49.3,
        "minY": 0,
        "maxY": 0.8
      },
      {
        "minX": 14,
        "maxX": 16,
        "minZ": -50.5,
        "maxZ": -49.5,
        "minY": 0.7999999999999999,
        "maxY": 2
      },
      {
        "minX": 14.3,
        "maxX": 15.7,
        "minZ": -50.4,
        "maxZ": -49.6,
        "minY": 1.9999999999999998,
        "maxY": 2.5999999999999996
      },
      {
        "minX": -46.2,
        "maxX": -43.8,
        "minZ": -30.7,
        "maxZ": -29.3,
        "minY": 0,
        "maxY": 0.8
      },
      {
        "minX": -46,
        "maxX": -44,
        "minZ": -30.5,
        "maxZ": -29.5,
        "minY": 0.7999999999999999,
        "maxY": 2
      },
      {
        "minX": -45.7,
        "maxX": -44.3,
        "minZ": -30.4,
        "maxZ": -29.6,
        "minY": 1.9999999999999998,
        "maxY": 2.5999999999999996
      },
      {
        "minX": 43.8,
        "maxX": 46.2,
        "minZ": 29.3,
        "maxZ": 30.7,
        "minY": 0,
        "maxY": 0.8
      },
      {
        "minX": 44,
        "maxX": 46,
        "minZ": 29.5,
        "maxZ": 30.5,
        "minY": 0.7999999999999999,
        "maxY": 2
      },
      {
        "minX": 44.3,
        "maxX": 45.7,
        "minZ": 29.6,
        "maxZ": 30.4,
        "minY": 1.9999999999999998,
        "maxY": 2.5999999999999996
      }
    ],
    "surfaces": [
      {
        "minX": -27,
        "maxX": -23,
        "minZ": -45,
        "maxZ": 45,
        "maxTop": 2.6,
        "type": "flat",
        "top": 2.6
      },
      {
        "minX": 23,
        "maxX": 27,
        "minZ": -45,
        "maxZ": 45,
        "maxTop": 2.6,
        "type": "flat",
        "top": 2.6
      }
    ]
  },
  "square": {
    "obstacles": [
      {
        "minX": -13,
        "maxX": 13,
        "minZ": -7,
        "maxZ": 7,
        "minY": 0,
        "maxY": 1.6,
        "topBuffer": 2
      },
      {
        "minX": -7,
        "maxX": 7,
        "minZ": -13,
        "maxZ": 13,
        "minY": 0,
        "maxY": 1.6,
        "topBuffer": 2
      },
      {
        "minX": -3.4,
        "maxX": 3.4,
        "minZ": -3.4,
        "maxZ": 3.4,
        "minY": 1.6,
        "maxY": 11.5
      },
      {
        "minX": 16.45,
        "maxX": 16.650000000000002,
        "minZ": -0.1,
        "maxZ": 0.1,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 16.37940061768282,
        "maxX": 16.579400617682822,
        "minZ": 1.427041349117648,
        "maxZ": 1.627041349117648,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 16.168204799768574,
        "maxX": 16.368204799768577,
        "minZ": 2.941054519864239,
        "maxZ": 3.1410545198642392,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 15.818214394510155,
        "maxX": 16.018214394510156,
        "minZ": 4.429122485692972,
        "maxZ": 4.629122485692971,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 15.332415396642089,
        "maxX": 15.532415396642088,
        "minZ": 5.878549575397382,
        "maxZ": 6.078549575397381,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 14.714952471926283,
        "maxX": 14.914952471926282,
        "minZ": 7.276969788101709,
        "maxZ": 7.476969788101708,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 13.971093596325117,
        "maxX": 14.171093596325116,
        "minZ": 8.612452295620239,
        "maxZ": 8.812452295620238,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 13.107185111487965,
        "maxX": 13.307185111487964,
        "minZ": 9.873603232076693,
        "maxZ": 10.073603232076692,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 12.13059758000191,
        "maxX": 12.330597580001909,
        "minZ": 11.049662902350523,
        "maxZ": 11.249662902350522,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 11.049662902350523,
        "maxX": 11.249662902350522,
        "minZ": 12.13059758000191,
        "maxZ": 12.330597580001909,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 9.873603232076695,
        "maxX": 10.073603232076694,
        "minZ": 13.107185111487965,
        "maxZ": 13.307185111487964,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 8.61245229562024,
        "maxX": 8.81245229562024,
        "minZ": 13.971093596325113,
        "maxZ": 14.171093596325113,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 7.2769697881017095,
        "maxX": 7.476969788101709,
        "minZ": 14.714952471926283,
        "maxZ": 14.914952471926282,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 5.8785495753973835,
        "maxX": 6.078549575397383,
        "minZ": 15.332415396642089,
        "maxZ": 15.532415396642088,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 4.429122485692974,
        "maxX": 4.629122485692974,
        "minZ": 15.818214394510155,
        "maxZ": 16.018214394510156,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 2.9410545198642426,
        "maxX": 3.1410545198642428,
        "minZ": 16.168204799768574,
        "maxZ": 16.368204799768577,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 1.4270413491176484,
        "maxX": 1.6270413491176485,
        "minZ": 16.37940061768282,
        "maxZ": 16.579400617682822,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -0.09999999999999899,
        "maxX": 0.10000000000000102,
        "minZ": 16.45,
        "maxZ": 16.650000000000002,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -1.6270413491176465,
        "maxX": -1.4270413491176464,
        "minZ": 16.379400617682823,
        "maxZ": 16.579400617682825,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -3.14105451986424,
        "maxX": -2.94105451986424,
        "minZ": 16.168204799768574,
        "maxZ": 16.368204799768577,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -4.629122485692972,
        "maxX": -4.4291224856929725,
        "minZ": 15.818214394510155,
        "maxZ": 16.018214394510156,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -6.078549575397381,
        "maxX": -5.878549575397382,
        "minZ": 15.332415396642089,
        "maxZ": 15.532415396642088,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -7.476969788101707,
        "maxX": -7.276969788101708,
        "minZ": 14.714952471926283,
        "maxZ": 14.914952471926282,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -8.812452295620242,
        "maxX": -8.612452295620242,
        "minZ": 13.971093596325113,
        "maxZ": 14.171093596325113,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -10.073603232076692,
        "maxX": -9.873603232076693,
        "minZ": 13.107185111487967,
        "maxZ": 13.307185111487966,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -11.249662902350522,
        "maxX": -11.049662902350523,
        "minZ": 12.13059758000191,
        "maxZ": 12.330597580001909,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -12.330597580001907,
        "maxX": -12.130597580001908,
        "minZ": 11.049662902350526,
        "maxZ": 11.249662902350526,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -13.307185111487964,
        "maxX": -13.107185111487965,
        "minZ": 9.873603232076695,
        "maxZ": 10.073603232076694,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -14.171093596325111,
        "maxX": -13.971093596325112,
        "minZ": 8.612452295620244,
        "maxZ": 8.812452295620243,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -14.91495247192628,
        "maxX": -14.714952471926281,
        "minZ": 7.27696978810171,
        "maxZ": 7.47696978810171,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -15.532415396642087,
        "maxX": -15.332415396642087,
        "minZ": 5.878549575397388,
        "maxZ": 6.078549575397387,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -16.018214394510156,
        "maxX": -15.818214394510155,
        "minZ": 4.429122485692975,
        "maxZ": 4.6291224856929745,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -16.368204799768577,
        "maxX": -16.168204799768574,
        "minZ": 2.9410545198642395,
        "maxZ": 3.1410545198642397,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -16.579400617682822,
        "maxX": -16.37940061768282,
        "minZ": 1.427041349117653,
        "maxZ": 1.6270413491176532,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -16.650000000000002,
        "maxX": -16.45,
        "minZ": -0.09999999999999798,
        "maxZ": 0.10000000000000203,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -16.579400617682825,
        "maxX": -16.379400617682823,
        "minZ": -1.6270413491176419,
        "maxZ": -1.4270413491176417,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -16.368204799768577,
        "maxX": -16.168204799768574,
        "minZ": -3.1410545198642357,
        "maxZ": -2.9410545198642355,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -16.018214394510156,
        "maxX": -15.818214394510157,
        "minZ": -4.629122485692964,
        "maxZ": -4.4291224856929645,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -15.532415396642087,
        "maxX": -15.332415396642087,
        "minZ": -6.078549575397384,
        "maxZ": -5.878549575397384,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -14.914952471926286,
        "maxX": -14.714952471926287,
        "minZ": -7.4769697881017,
        "maxZ": -7.276969788101701,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -14.171093596325113,
        "maxX": -13.971093596325113,
        "minZ": -8.81245229562024,
        "maxZ": -8.61245229562024,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -13.307185111487966,
        "maxX": -13.107185111487967,
        "minZ": -10.07360323207669,
        "maxZ": -9.873603232076691,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -12.330597580001909,
        "maxX": -12.13059758000191,
        "minZ": -11.249662902350522,
        "maxZ": -11.049662902350523,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -11.249662902350526,
        "maxX": -11.049662902350526,
        "minZ": -12.330597580001905,
        "maxZ": -12.130597580001906,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -10.073603232076696,
        "maxX": -9.873603232076697,
        "minZ": -13.307185111487964,
        "maxZ": -13.107185111487965,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -8.812452295620243,
        "maxX": -8.612452295620244,
        "minZ": -14.171093596325111,
        "maxZ": -13.971093596325112,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -7.476969788101704,
        "maxX": -7.276969788101705,
        "minZ": -14.914952471926284,
        "maxZ": -14.714952471926285,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -6.078549575397382,
        "maxX": -5.878549575397383,
        "minZ": -15.532415396642088,
        "maxZ": -15.332415396642089,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -4.629122485692975,
        "maxX": -4.429122485692976,
        "minZ": -16.018214394510156,
        "maxZ": -15.818214394510155,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -3.141054519864248,
        "maxX": -2.941054519864248,
        "minZ": -16.368204799768574,
        "maxZ": -16.16820479976857,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -1.627041349117647,
        "maxX": -1.4270413491176468,
        "minZ": -16.579400617682825,
        "maxZ": -16.379400617682823,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -0.10000000000000304,
        "maxX": 0.09999999999999697,
        "minZ": -16.650000000000002,
        "maxZ": -16.45,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 1.4270413491176406,
        "maxX": 1.6270413491176408,
        "minZ": -16.579400617682825,
        "maxZ": -16.379400617682823,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 2.9410545198642417,
        "maxX": 3.141054519864242,
        "minZ": -16.368204799768577,
        "maxZ": -16.168204799768574,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 4.429122485692971,
        "maxX": 4.62912248569297,
        "minZ": -16.018214394510156,
        "maxZ": -15.818214394510155,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 5.878549575397376,
        "maxX": 6.078549575397376,
        "minZ": -15.53241539664209,
        "maxZ": -15.33241539664209,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 7.2769697881017,
        "maxX": 7.476969788101699,
        "minZ": -14.914952471926286,
        "maxZ": -14.714952471926287,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 8.61245229562024,
        "maxX": 8.81245229562024,
        "minZ": -14.171093596325113,
        "maxZ": -13.971093596325113,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 9.873603232076691,
        "maxX": 10.07360323207669,
        "minZ": -13.307185111487968,
        "maxZ": -13.107185111487968,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 11.049662902350526,
        "maxX": 11.249662902350526,
        "minZ": -12.330597580001905,
        "maxZ": -12.130597580001906,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 12.1305975800019,
        "maxX": 12.3305975800019,
        "minZ": -11.249662902350531,
        "maxZ": -11.049662902350532,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 13.107185111487963,
        "maxX": 13.307185111487962,
        "minZ": -10.073603232076696,
        "maxZ": -9.873603232076697,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 13.97109359632511,
        "maxX": 14.17109359632511,
        "minZ": -8.812452295620245,
        "maxZ": -8.612452295620246,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 14.714952471926285,
        "maxX": 14.914952471926284,
        "minZ": -7.476969788101705,
        "maxZ": -7.276969788101706,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 15.332415396642089,
        "maxX": 15.532415396642088,
        "minZ": -6.078549575397383,
        "maxZ": -5.8785495753973835,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 15.818214394510154,
        "maxX": 16.018214394510153,
        "minZ": -4.629122485692976,
        "maxZ": -4.429122485692977,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 16.16820479976857,
        "maxX": 16.368204799768574,
        "minZ": -3.141054519864249,
        "maxZ": -2.941054519864249,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": 16.37940061768282,
        "maxX": 16.579400617682822,
        "minZ": -1.6270413491176479,
        "maxZ": -1.4270413491176477,
        "minY": 0,
        "maxY": 14,
        "noProjectile": true
      },
      {
        "minX": -30,
        "maxX": 30,
        "minZ": -89,
        "maxZ": -67,
        "minY": 0,
        "maxY": 30
      },
      {
        "minX": -31,
        "maxX": 31,
        "minZ": -90,
        "maxZ": -66,
        "minY": 0,
        "maxY": 2
      },
      {
        "minX": -25.9,
        "maxX": -24.1,
        "minZ": -67.75,
        "maxZ": -65.25,
        "minY": 0,
        "maxY": 26
      },
      {
        "minX": -17.9,
        "maxX": -16.1,
        "minZ": -67.75,
        "maxZ": -65.25,
        "minY": 0,
        "maxY": 26
      },
      {
        "minX": -9.9,
        "maxX": -8.1,
        "minZ": -67.75,
        "maxZ": -65.25,
        "minY": 0,
        "maxY": 26
      },
      {
        "minX": -1.9,
        "maxX": -0.09999999999999998,
        "minZ": -67.75,
        "maxZ": -65.25,
        "minY": 0,
        "maxY": 26
      },
      {
        "minX": 6.1,
        "maxX": 7.9,
        "minZ": -67.75,
        "maxZ": -65.25,
        "minY": 0,
        "maxY": 26
      },
      {
        "minX": 14.1,
        "maxX": 15.9,
        "minZ": -67.75,
        "maxZ": -65.25,
        "minY": 0,
        "maxY": 26
      },
      {
        "minX": 22.1,
        "maxX": 23.9,
        "minZ": -67.75,
        "maxZ": -65.25,
        "minY": 0,
        "maxY": 26
      },
      {
        "minX": -24,
        "maxX": -8,
        "minZ": -79,
        "maxZ": -69,
        "minY": 30,
        "maxY": 52
      },
      {
        "minX": -8,
        "maxX": 8,
        "minZ": -79,
        "maxZ": -69,
        "minY": 30,
        "maxY": 52
      },
      {
        "minX": 8,
        "maxX": 24,
        "minZ": -79,
        "maxZ": -69,
        "minY": 30,
        "maxY": 52
      },
      {
        "minX": 85.5,
        "maxX": 98.5,
        "minZ": 21.5,
        "maxZ": 34.5,
        "minY": 0,
        "maxY": 28
      },
      {
        "minX": 85,
        "maxX": 99,
        "minZ": 21,
        "maxZ": 35,
        "minY": 27.9,
        "maxY": 29.1
      },
      {
        "minX": 86.5,
        "maxX": 97.5,
        "minZ": 22.5,
        "maxZ": 33.5,
        "minY": 29,
        "maxY": 43
      },
      {
        "minX": 86,
        "maxX": 98,
        "minZ": 22,
        "maxZ": 34,
        "minY": 43.5,
        "maxY": 44.5
      },
      {
        "minX": -78,
        "maxX": -42,
        "minZ": 69,
        "maxZ": 87,
        "minY": 0,
        "maxY": 22
      },
      {
        "minX": -78.25,
        "maxX": -41.75,
        "minZ": 68.75,
        "maxZ": 87.25,
        "minY": 0,
        "maxY": 1.4
      },
      {
        "minX": 42,
        "maxX": 78,
        "minZ": 69,
        "maxZ": 87,
        "minY": 0,
        "maxY": 22
      },
      {
        "minX": 41.75,
        "maxX": 78.25,
        "minZ": 68.75,
        "maxZ": 87.25,
        "minY": 0,
        "maxY": 1.4
      },
      {
        "minX": -101,
        "maxX": -83,
        "minZ": -29,
        "maxZ": 9,
        "minY": 0,
        "maxY": 20
      },
      {
        "minX": -101.25,
        "maxX": -82.75,
        "minZ": -29.25,
        "maxZ": 9.25,
        "minY": 0,
        "maxY": 1.4
      },
      {
        "minX": -101,
        "maxX": -83,
        "minZ": 31,
        "maxZ": 53,
        "minY": 0,
        "maxY": 18
      },
      {
        "minX": -101.25,
        "maxX": -82.75,
        "minZ": 30.75,
        "maxZ": 53.25,
        "minY": 0,
        "maxY": 1.4
      },
      {
        "minX": -30.225,
        "maxX": -29.775,
        "minZ": -30.225,
        "maxZ": -29.775,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": 29.775,
        "maxX": 30.225,
        "minZ": -30.225,
        "maxZ": -29.775,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": -30.225,
        "maxX": -29.775,
        "minZ": 29.775,
        "maxZ": 30.225,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": 29.775,
        "maxX": 30.225,
        "minZ": 29.775,
        "maxZ": 30.225,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": -50.225,
        "maxX": -49.775,
        "minZ": -0.225,
        "maxZ": 0.225,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": 49.775,
        "maxX": 50.225,
        "minZ": -0.225,
        "maxZ": 0.225,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": -0.225,
        "maxX": 0.225,
        "minZ": -50.225,
        "maxZ": -49.775,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": -0.225,
        "maxX": 0.225,
        "minZ": 49.775,
        "maxZ": 50.225,
        "minY": 0,
        "maxY": 9
      },
      {
        "minX": -45.6,
        "maxX": -42.4,
        "minZ": -45.6,
        "maxZ": -42.4,
        "minY": 0,
        "maxY": 2
      },
      {
        "minX": 42.4,
        "maxX": 45.6,
        "minZ": -45.6,
        "maxZ": -42.4,
        "minY": 0,
        "maxY": 2
      },
      {
        "minX": -45.6,
        "maxX": -42.4,
        "minZ": 42.4,
        "maxZ": 45.6,
        "minY": 0,
        "maxY": 2
      },
      {
        "minX": 42.4,
        "maxX": 45.6,
        "minZ": 42.4,
        "maxZ": 45.6,
        "minY": 0,
        "maxY": 2
      },
      {
        "minX": -95.8,
        "maxX": -94.2,
        "minZ": -55.8,
        "maxZ": -54.2,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -95.8,
        "maxX": -94.2,
        "minZ": 89.2,
        "maxZ": 90.8,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 94.2,
        "maxX": 95.8,
        "minZ": -55.8,
        "maxZ": -54.2,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 94.2,
        "maxX": 95.8,
        "minZ": 89.2,
        "maxZ": 90.8,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -50.8,
        "maxX": -49.2,
        "minZ": 94.2,
        "maxZ": 95.8,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 49.2,
        "maxX": 50.8,
        "minZ": 94.2,
        "maxZ": 95.8,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -120,
        "maxX": 120,
        "minZ": -112,
        "maxZ": -108,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -120,
        "maxX": 120,
        "minZ": 108,
        "maxZ": 112,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": -122,
        "maxX": -118,
        "minZ": -120,
        "maxZ": 120,
        "minY": 0,
        "maxY": 8
      },
      {
        "minX": 118,
        "maxX": 122,
        "minZ": -120,
        "maxZ": 120,
        "minY": 0,
        "maxY": 8
      },
      { "minX": -118, "maxX": 118, "minZ": 106, "maxZ": 108, "minY": 0, "maxY": 28 },
      { "minX": -118, "maxX": 118, "minZ": -108, "maxZ": -106, "minY": 0, "maxY": 28 },
      { "minX": -118, "maxX": -116, "minZ": -108, "maxZ": 108, "minY": 0, "maxY": 28 },
      { "minX": 116, "maxX": 118, "minZ": -108, "maxZ": 108, "minY": 0, "maxY": 28 }
    ],
    "surfaces": []
  },
  "lobby": {
    "obstacles": [
      {
        "minX": -110,
        "maxX": 110,
        "minZ": -102,
        "maxZ": -98,
        "minY": 0,
        "maxY": 24
      },
      {
        "minX": -110,
        "maxX": 110,
        "minZ": 98,
        "maxZ": 102,
        "minY": 0,
        "maxY": 24
      },
      {
        "minX": -112,
        "maxX": -108,
        "minZ": -100,
        "maxZ": 100,
        "minY": 0,
        "maxY": 24
      },
      {
        "minX": 108,
        "maxX": 112,
        "minZ": -100,
        "maxZ": 100,
        "minY": 0,
        "maxY": 24
      },
      {
        "minX": -91,
        "maxX": 91,
        "minZ": -97.8,
        "maxZ": -97.39999999999999,
        "minY": 22,
        "maxY": 22.799999999999997
      },
      {
        "minX": -91,
        "maxX": 91,
        "minZ": -97.8,
        "maxZ": -97.39999999999999,
        "minY": 5.3999999999999995,
        "maxY": 5.8
      },
      {
        "minX": -107.85,
        "maxX": -107.35,
        "minZ": -30,
        "maxZ": 30,
        "minY": 10,
        "maxY": 18
      },
      {
        "minX": -107.60000000000001,
        "maxX": -107.2,
        "minZ": -32,
        "maxZ": 32,
        "minY": 13.8,
        "maxY": 14.2
      },
      {
        "minX": 107.35,
        "maxX": 107.85,
        "minZ": -30,
        "maxZ": 30,
        "minY": 10,
        "maxY": 18
      },
      {
        "minX": 107.2,
        "maxX": 107.60000000000001,
        "minZ": -32,
        "maxZ": 32,
        "minY": 13.8,
        "maxY": 14.2
      },
      {
        "minX": -67,
        "maxX": -53,
        "minZ": 53.4,
        "maxZ": 56.6,
        "minY": 0,
        "maxY": 3
      },
      {
        "minX": -67.2,
        "maxX": -52.8,
        "minZ": 53.3,
        "maxZ": 56.7,
        "minY": 2.95,
        "maxY": 3.25
      },
      {
        "minX": -67,
        "maxX": -53,
        "minZ": 53.35,
        "maxZ": 53.85,
        "minY": 3.1000000000000005,
        "maxY": 8.2
      },
      {
        "minX": -66,
        "maxX": -54,
        "minZ": 53.300000000000004,
        "maxZ": 53.9,
        "minY": 8,
        "maxY": 8.2
      },
      {
        "minX": 53,
        "maxX": 67,
        "minZ": 53.4,
        "maxZ": 56.6,
        "minY": 0,
        "maxY": 3
      },
      {
        "minX": 52.8,
        "maxX": 67.2,
        "minZ": 53.3,
        "maxZ": 56.7,
        "minY": 2.95,
        "maxY": 3.25
      },
      {
        "minX": 53,
        "maxX": 67,
        "minZ": 53.35,
        "maxZ": 53.85,
        "minY": 3.1000000000000005,
        "maxY": 8.2
      },
      {
        "minX": 54,
        "maxX": 66,
        "minZ": 53.300000000000004,
        "maxZ": 53.9,
        "minY": 8,
        "maxY": 8.2
      },
      {
        "minX": -72,
        "maxX": -68,
        "minZ": 35,
        "maxZ": 53,
        "minY": 0,
        "maxY": 3
      },
      {
        "minX": -72.2,
        "maxX": -67.8,
        "minZ": 34.8,
        "maxZ": 53.2,
        "minY": 2.95,
        "maxY": 3.25
      },
      {
        "minX": -70.3,
        "maxX": -69.7,
        "minZ": 35,
        "maxZ": 53,
        "minY": 3.1,
        "maxY": 9.4
      },
      {
        "minX": -70.35,
        "maxX": -69.65,
        "minZ": 35.5,
        "maxZ": 52.5,
        "minY": 9.200000000000001,
        "maxY": 9.4
      },
      {
        "minX": 68,
        "maxX": 72,
        "minZ": 35,
        "maxZ": 53,
        "minY": 0,
        "maxY": 3
      },
      {
        "minX": 67.8,
        "maxX": 72.2,
        "minZ": 34.8,
        "maxZ": 53.2,
        "minY": 2.95,
        "maxY": 3.25
      },
      {
        "minX": 69.7,
        "maxX": 70.3,
        "minZ": 35,
        "maxZ": 53,
        "minY": 3.1,
        "maxY": 9.4
      },
      {
        "minX": 69.65,
        "maxX": 70.35,
        "minZ": 35.5,
        "maxZ": 52.5,
        "minY": 9.200000000000001,
        "maxY": 9.4
      },
      {
        "minX": -82.5,
        "maxX": -73.5,
        "minZ": 80,
        "maxZ": 84,
        "minY": 0,
        "maxY": 2.8
      },
      {
        "minX": -82.3,
        "maxX": -73.7,
        "minZ": 80.2,
        "maxZ": 83.2,
        "minY": 2.8000000000000003,
        "maxY": 3.4
      },
      {
        "minX": -82.5,
        "maxX": -73.5,
        "minZ": 83,
        "maxZ": 84,
        "minY": 2.8,
        "maxY": 8.2
      },
      {
        "minX": -53,
        "maxX": -47,
        "minZ": 80,
        "maxZ": 84,
        "minY": 0,
        "maxY": 2.8
      },
      {
        "minX": -52.8,
        "maxX": -47.2,
        "minZ": 80.2,
        "maxZ": 83.2,
        "minY": 2.8000000000000003,
        "maxY": 3.4
      },
      {
        "minX": -53,
        "maxX": -47,
        "minZ": 83,
        "maxZ": 84,
        "minY": 2.8,
        "maxY": 8.2
      },
      {
        "minX": 73.5,
        "maxX": 82.5,
        "minZ": 80,
        "maxZ": 84,
        "minY": 0,
        "maxY": 2.8
      },
      {
        "minX": 73.7,
        "maxX": 82.3,
        "minZ": 80.2,
        "maxZ": 83.2,
        "minY": 2.8000000000000003,
        "maxY": 3.4
      },
      {
        "minX": 73.5,
        "maxX": 82.5,
        "minZ": 83,
        "maxZ": 84,
        "minY": 2.8,
        "maxY": 8.2
      },
      {
        "minX": 47,
        "maxX": 53,
        "minZ": 80,
        "maxZ": 84,
        "minY": 0,
        "maxY": 2.8
      },
      {
        "minX": 47.2,
        "maxX": 52.8,
        "minZ": 80.2,
        "maxZ": 83.2,
        "minY": 2.8000000000000003,
        "maxY": 3.4
      },
      {
        "minX": 47,
        "maxX": 53,
        "minZ": 83,
        "maxZ": 84,
        "minY": 2.8,
        "maxY": 8.2
      },
      {
        "minX": -28,
        "maxX": -22,
        "minZ": 84,
        "maxZ": 88,
        "minY": 0,
        "maxY": 2.8
      },
      {
        "minX": -27.8,
        "maxX": -22.2,
        "minZ": 84.2,
        "maxZ": 87.2,
        "minY": 2.8000000000000003,
        "maxY": 3.4
      },
      {
        "minX": -28,
        "maxX": -22,
        "minZ": 87,
        "maxZ": 88,
        "minY": 2.8,
        "maxY": 8.2
      },
      {
        "minX": 22,
        "maxX": 28,
        "minZ": 84,
        "maxZ": 88,
        "minY": 0,
        "maxY": 2.8
      },
      {
        "minX": 22.2,
        "maxX": 27.8,
        "minZ": 84.2,
        "maxZ": 87.2,
        "minY": 2.8000000000000003,
        "maxY": 3.4
      },
      {
        "minX": 22,
        "maxX": 28,
        "minZ": 87,
        "maxZ": 88,
        "minY": 2.8,
        "maxY": 8.2
      },
      {
        "minX": -82.5,
        "maxX": -73.5,
        "minZ": 23,
        "maxZ": 27,
        "minY": 0,
        "maxY": 2.8
      },
      {
        "minX": -82.3,
        "maxX": -73.7,
        "minZ": 23.2,
        "maxZ": 26.2,
        "minY": 2.8000000000000003,
        "maxY": 3.4
      },
      {
        "minX": -82.5,
        "maxX": -73.5,
        "minZ": 26,
        "maxZ": 27,
        "minY": 2.8,
        "maxY": 8.2
      },
      {
        "minX": 73.5,
        "maxX": 82.5,
        "minZ": 23,
        "maxZ": 27,
        "minY": 0,
        "maxY": 2.8
      },
      {
        "minX": 73.7,
        "maxX": 82.3,
        "minZ": 23.2,
        "maxZ": 26.2,
        "minY": 2.8000000000000003,
        "maxY": 3.4
      },
      {
        "minX": 73.5,
        "maxX": 82.5,
        "minZ": 26,
        "maxZ": 27,
        "minY": 2.8,
        "maxY": 8.2
      },
      {
        "minX": -62,
        "maxX": -58,
        "minZ": 68.7,
        "maxZ": 71.3,
        "minY": 0,
        "maxY": 1.4
      },
      {
        "minX": -62.1,
        "maxX": -57.9,
        "minZ": 68.6,
        "maxZ": 71.4,
        "minY": 1.3599999999999999,
        "maxY": 1.54
      },
      {
        "minX": 58,
        "maxX": 62,
        "minZ": 68.7,
        "maxZ": 71.3,
        "minY": 0,
        "maxY": 1.4
      },
      {
        "minX": 57.9,
        "maxX": 62.1,
        "minZ": 68.6,
        "maxZ": 71.4,
        "minY": 1.3599999999999999,
        "maxY": 1.54
      },
      {
        "minX": -2,
        "maxX": 2,
        "minZ": 76.7,
        "maxZ": 79.3,
        "minY": 0,
        "maxY": 1.4
      },
      {
        "minX": -2.1,
        "maxX": 2.1,
        "minZ": 76.6,
        "maxZ": 79.4,
        "minY": 1.3599999999999999,
        "maxY": 1.54
      },
      {
        "minX": -3,
        "maxX": 3,
        "minZ": 39,
        "maxZ": 45,
        "minY": 0,
        "maxY": 2.9
      },
      {
        "minX": -2.65,
        "maxX": 2.65,
        "minZ": 39.35,
        "maxZ": 44.65,
        "minY": 3.3000000000000003,
        "maxY": 9.5
      },
      {
        "minX": -32.6,
        "maxX": -27.4,
        "minZ": 57.4,
        "maxZ": 62.6,
        "minY": 0,
        "maxY": 2.5
      },
      {
        "minX": -32.3,
        "maxX": -27.7,
        "minZ": 57.7,
        "maxZ": 62.3,
        "minY": 2.8999999999999995,
        "maxY": 8.3
      },
      {
        "minX": 27.4,
        "maxX": 32.6,
        "minZ": 57.4,
        "maxZ": 62.6,
        "minY": 0,
        "maxY": 2.5
      },
      {
        "minX": 27.7,
        "maxX": 32.3,
        "minZ": 57.7,
        "maxZ": 62.3,
        "minY": 2.8999999999999995,
        "maxY": 8.3
      },
      {
        "minX": -17.6,
        "maxX": -12.4,
        "minZ": 85.4,
        "maxZ": 90.6,
        "minY": 0,
        "maxY": 2.5
      },
      {
        "minX": -17.3,
        "maxX": -12.7,
        "minZ": 85.7,
        "maxZ": 90.3,
        "minY": 2.8999999999999995,
        "maxY": 8.3
      },
      {
        "minX": 12.4,
        "maxX": 17.6,
        "minZ": 85.4,
        "maxZ": 90.6,
        "minY": 0,
        "maxY": 2.5
      },
      {
        "minX": 12.7,
        "maxX": 17.3,
        "minZ": 85.7,
        "maxZ": 90.3,
        "minY": 2.8999999999999995,
        "maxY": 8.3
      },
      {
        "minX": -52.75,
        "maxX": -47.25,
        "minZ": 85.25,
        "maxZ": 90.75,
        "minY": 0,
        "maxY": 0.8
      },
      {
        "minX": -52.25,
        "maxX": -47.75,
        "minZ": 85.75,
        "maxZ": 90.25,
        "minY": 0.7999999999999998,
        "maxY": 5.2
      },
      {
        "minX": -50.75,
        "maxX": -47.25,
        "minZ": 85.25,
        "maxZ": 88.75,
        "minY": 5,
        "maxY": 8
      },
      {
        "minX": -51.3,
        "maxX": -48.7,
        "minZ": 86.7,
        "maxZ": 89.3,
        "minY": 8.3,
        "maxY": 8.5
      },
      {
        "minX": 47.25,
        "maxX": 52.75,
        "minZ": 85.25,
        "maxZ": 90.75,
        "minY": 0,
        "maxY": 0.8
      },
      {
        "minX": 47.75,
        "maxX": 52.25,
        "minZ": 85.75,
        "maxZ": 90.25,
        "minY": 0.7999999999999998,
        "maxY": 5.2
      },
      {
        "minX": 49.25,
        "maxX": 52.75,
        "minZ": 85.25,
        "maxZ": 88.75,
        "minY": 5,
        "maxY": 8
      },
      {
        "minX": 48.7,
        "maxX": 51.3,
        "minZ": 86.7,
        "maxZ": 89.3,
        "minY": 8.3,
        "maxY": 8.5
      },
      {
        "minX": -92.2,
        "maxX": -87.8,
        "minZ": 62.8,
        "maxZ": 67.2,
        "minY": 0,
        "maxY": 2.8
      },
      {
        "minX": -92.2,
        "maxX": -87.8,
        "minZ": 62.8,
        "maxZ": 67.2,
        "minY": 2.8000000000000003,
        "maxY": 2.9
      },
      {
        "minX": -90.45,
        "maxX": -89.55,
        "minZ": 64.55,
        "maxZ": 65.45,
        "minY": 3,
        "maxY": 8
      },
      {
        "minX": -92.25,
        "maxX": -87.75,
        "minZ": 62.75,
        "maxZ": 67.25,
        "minY": 2.875,
        "maxY": 3.0250000000000004
      },
      {
        "minX": 87.8,
        "maxX": 92.2,
        "minZ": 62.8,
        "maxZ": 67.2,
        "minY": 0,
        "maxY": 2.8
      },
      {
        "minX": 87.8,
        "maxX": 92.2,
        "minZ": 62.8,
        "maxZ": 67.2,
        "minY": 2.8000000000000003,
        "maxY": 2.9
      },
      {
        "minX": 89.55,
        "maxX": 90.45,
        "minZ": 64.55,
        "maxZ": 65.45,
        "minY": 3,
        "maxY": 8
      },
      {
        "minX": 87.75,
        "maxX": 92.25,
        "minZ": 62.75,
        "maxZ": 67.25,
        "minY": 2.875,
        "maxY": 3.0250000000000004
      },
      {
        "minX": -3,
        "maxX": 3,
        "minZ": -33,
        "maxZ": -27,
        "minY": 5,
        "maxY": 7.9
      },
      {
        "minX": -2.65,
        "maxX": 2.65,
        "minZ": -32.65,
        "maxZ": -27.35,
        "minY": 8.3,
        "maxY": 14.5
      },
      {
        "minX": -42.75,
        "maxX": -37.25,
        "minZ": -80.75,
        "maxZ": -75.25,
        "minY": 5,
        "maxY": 5.800000000000001
      },
      {
        "minX": -42.25,
        "maxX": -37.75,
        "minZ": -80.25,
        "maxZ": -75.75,
        "minY": 5.8,
        "maxY": 10.2
      },
      {
        "minX": -40.75,
        "maxX": -37.25,
        "minZ": -80.75,
        "maxZ": -77.25,
        "minY": 10,
        "maxY": 13
      },
      {
        "minX": -41.3,
        "maxX": -38.7,
        "minZ": -79.3,
        "maxZ": -76.7,
        "minY": 13.3,
        "maxY": 13.5
      },
      {
        "minX": 37.25,
        "maxX": 42.75,
        "minZ": -80.75,
        "maxZ": -75.25,
        "minY": 5,
        "maxY": 5.800000000000001
      },
      {
        "minX": 37.75,
        "maxX": 42.25,
        "minZ": -80.25,
        "maxZ": -75.75,
        "minY": 5.8,
        "maxY": 10.2
      },
      {
        "minX": 39.25,
        "maxX": 42.75,
        "minZ": -80.75,
        "maxZ": -77.25,
        "minY": 10,
        "maxY": 13
      },
      {
        "minX": 38.7,
        "maxX": 41.3,
        "minZ": -79.3,
        "maxZ": -76.7,
        "minY": 13.3,
        "maxY": 13.5
      },
      {
        "minX": -92.2,
        "maxX": -87.8,
        "minZ": -47.2,
        "maxZ": -42.8,
        "minY": 5,
        "maxY": 7.800000000000001
      },
      {
        "minX": -92.2,
        "maxX": -87.8,
        "minZ": -47.2,
        "maxZ": -42.8,
        "minY": 7.8,
        "maxY": 7.8999999999999995
      },
      {
        "minX": -90.45,
        "maxX": -89.55,
        "minZ": -45.45,
        "maxZ": -44.55,
        "minY": 8,
        "maxY": 13
      },
      {
        "minX": -92.25,
        "maxX": -87.75,
        "minZ": -47.25,
        "maxZ": -42.75,
        "minY": 7.875,
        "maxY": 8.025
      },
      {
        "minX": 87.8,
        "maxX": 92.2,
        "minZ": -47.2,
        "maxZ": -42.8,
        "minY": 5,
        "maxY": 7.800000000000001
      },
      {
        "minX": 87.8,
        "maxX": 92.2,
        "minZ": -47.2,
        "maxZ": -42.8,
        "minY": 7.8,
        "maxY": 7.8999999999999995
      },
      {
        "minX": 89.55,
        "maxX": 90.45,
        "minZ": -45.45,
        "maxZ": -44.55,
        "minY": 8,
        "maxY": 13
      },
      {
        "minX": 87.75,
        "maxX": 92.25,
        "minZ": -47.25,
        "maxZ": -42.75,
        "minY": 7.875,
        "maxY": 8.025
      },
      {
        "minX": -68.2,
        "maxX": -61.8,
        "minZ": 61.8,
        "maxZ": 68.2,
        "minY": 0,
        "maxY": 24
      },
      {
        "minX": 61.8,
        "maxX": 68.2,
        "minZ": 61.8,
        "maxZ": 68.2,
        "minY": 0,
        "maxY": 24
      },
      {
        "minX": -33.2,
        "maxX": -26.8,
        "minZ": 26.8,
        "maxZ": 33.2,
        "minY": 0,
        "maxY": 24
      },
      {
        "minX": 26.8,
        "maxX": 33.2,
        "minZ": 26.8,
        "maxZ": 33.2,
        "minY": 0,
        "maxY": 24
      },
      {
        "minX": -68.2,
        "maxX": -61.8,
        "minZ": 21.8,
        "maxZ": 28.2,
        "minY": 0,
        "maxY": 24
      },
      {
        "minX": 61.8,
        "maxX": 68.2,
        "minZ": 21.8,
        "maxZ": 28.2,
        "minY": 0,
        "maxY": 24
      },
      {
        "minX": -96.3,
        "maxX": -93.7,
        "minZ": 78.7,
        "maxZ": 81.3,
        "minY": 0,
        "maxY": 2.4
      },
      {
        "minX": -96.3,
        "maxX": -93.7,
        "minZ": 78.7,
        "maxZ": 81.3,
        "minY": 2.4000000000000004,
        "maxY": 2.5
      },
      {
        "minX": -95.3,
        "maxX": -94.7,
        "minZ": 79.7,
        "maxZ": 80.3,
        "minY": 2.5999999999999996,
        "maxY": 6.6
      },
      {
        "minX": 93.7,
        "maxX": 96.3,
        "minZ": 78.7,
        "maxZ": 81.3,
        "minY": 0,
        "maxY": 2.4
      },
      {
        "minX": 93.7,
        "maxX": 96.3,
        "minZ": 78.7,
        "maxZ": 81.3,
        "minY": 2.4000000000000004,
        "maxY": 2.5
      },
      {
        "minX": 94.7,
        "maxX": 95.3,
        "minZ": 79.7,
        "maxZ": 80.3,
        "minY": 2.5999999999999996,
        "maxY": 6.6
      },
      {
        "minX": -96.3,
        "maxX": -93.7,
        "minZ": 53.7,
        "maxZ": 56.3,
        "minY": 0,
        "maxY": 2.4
      },
      {
        "minX": -96.3,
        "maxX": -93.7,
        "minZ": 53.7,
        "maxZ": 56.3,
        "minY": 2.4000000000000004,
        "maxY": 2.5
      },
      {
        "minX": -95.3,
        "maxX": -94.7,
        "minZ": 54.7,
        "maxZ": 55.3,
        "minY": 2.5999999999999996,
        "maxY": 6.6
      },
      {
        "minX": 93.7,
        "maxX": 96.3,
        "minZ": 53.7,
        "maxZ": 56.3,
        "minY": 0,
        "maxY": 2.4
      },
      {
        "minX": 93.7,
        "maxX": 96.3,
        "minZ": 53.7,
        "maxZ": 56.3,
        "minY": 2.4000000000000004,
        "maxY": 2.5
      },
      {
        "minX": 94.7,
        "maxX": 95.3,
        "minZ": 54.7,
        "maxZ": 55.3,
        "minY": 2.5999999999999996,
        "maxY": 6.6
      },
      {
        "minX": -96.3,
        "maxX": -93.7,
        "minZ": 28.7,
        "maxZ": 31.3,
        "minY": 0,
        "maxY": 2.4
      },
      {
        "minX": -96.3,
        "maxX": -93.7,
        "minZ": 28.7,
        "maxZ": 31.3,
        "minY": 2.4000000000000004,
        "maxY": 2.5
      },
      {
        "minX": -95.3,
        "maxX": -94.7,
        "minZ": 29.7,
        "maxZ": 30.3,
        "minY": 2.5999999999999996,
        "maxY": 6.6
      },
      {
        "minX": 93.7,
        "maxX": 96.3,
        "minZ": 28.7,
        "maxZ": 31.3,
        "minY": 0,
        "maxY": 2.4
      },
      {
        "minX": 93.7,
        "maxX": 96.3,
        "minZ": 28.7,
        "maxZ": 31.3,
        "minY": 2.4000000000000004,
        "maxY": 2.5
      },
      {
        "minX": 94.7,
        "maxX": 95.3,
        "minZ": 29.7,
        "maxZ": 30.3,
        "minY": 2.5999999999999996,
        "maxY": 6.6
      },
      {
        "minX": -53,
        "maxX": -47,
        "minZ": -57,
        "maxZ": -53,
        "minY": 5,
        "maxY": 7.800000000000001
      },
      {
        "minX": -52.8,
        "maxX": -47.2,
        "minZ": -56.8,
        "maxZ": -53.8,
        "minY": 7.8,
        "maxY": 8.4
      },
      {
        "minX": -53,
        "maxX": -47,
        "minZ": -54,
        "maxZ": -53,
        "minY": 7.8,
        "maxY": 13.2
      },
      {
        "minX": 47,
        "maxX": 53,
        "minZ": -57,
        "maxZ": -53,
        "minY": 5,
        "maxY": 7.800000000000001
      },
      {
        "minX": 47.2,
        "maxX": 52.8,
        "minZ": -56.8,
        "maxZ": -53.8,
        "minY": 7.8,
        "maxY": 8.4
      },
      {
        "minX": 47,
        "maxX": 53,
        "minZ": -54,
        "maxZ": -53,
        "minY": 7.8,
        "maxY": 13.2
      },
      {
        "minX": -28,
        "maxX": -22,
        "minZ": -82,
        "maxZ": -78,
        "minY": 5,
        "maxY": 7.800000000000001
      },
      {
        "minX": -27.8,
        "maxX": -22.2,
        "minZ": -81.8,
        "maxZ": -78.8,
        "minY": 7.8,
        "maxY": 8.4
      },
      {
        "minX": -28,
        "maxX": -22,
        "minZ": -79,
        "maxZ": -78,
        "minY": 7.8,
        "maxY": 13.2
      },
      {
        "minX": 22,
        "maxX": 28,
        "minZ": -82,
        "maxZ": -78,
        "minY": 5,
        "maxY": 7.800000000000001
      },
      {
        "minX": 22.2,
        "maxX": 27.8,
        "minZ": -81.8,
        "maxZ": -78.8,
        "minY": 7.8,
        "maxY": 8.4
      },
      {
        "minX": 22,
        "maxX": 28,
        "minZ": -79,
        "maxZ": -78,
        "minY": 7.8,
        "maxY": 13.2
      },
      {
        "minX": -96.3,
        "maxX": -93.7,
        "minZ": -61.3,
        "maxZ": -58.7,
        "minY": 5,
        "maxY": 7.4
      },
      {
        "minX": -96.3,
        "maxX": -93.7,
        "minZ": -61.3,
        "maxZ": -58.7,
        "minY": 7.4,
        "maxY": 7.5
      },
      {
        "minX": -95.3,
        "maxX": -94.7,
        "minZ": -60.3,
        "maxZ": -59.7,
        "minY": 7.6,
        "maxY": 11.6
      },
      {
        "minX": 93.7,
        "maxX": 96.3,
        "minZ": -61.3,
        "maxZ": -58.7,
        "minY": 5,
        "maxY": 7.4
      },
      {
        "minX": 93.7,
        "maxX": 96.3,
        "minZ": -61.3,
        "maxZ": -58.7,
        "minY": 7.4,
        "maxY": 7.5
      },
      {
        "minX": 94.7,
        "maxX": 95.3,
        "minZ": -60.3,
        "maxZ": -59.7,
        "minY": 7.6,
        "maxY": 11.6
      },
      {
        "minX": -96.3,
        "maxX": -93.7,
        "minZ": -26.3,
        "maxZ": -23.7,
        "minY": 5,
        "maxY": 7.4
      },
      {
        "minX": -96.3,
        "maxX": -93.7,
        "minZ": -26.3,
        "maxZ": -23.7,
        "minY": 7.4,
        "maxY": 7.5
      },
      {
        "minX": -95.3,
        "maxX": -94.7,
        "minZ": -25.3,
        "maxZ": -24.7,
        "minY": 7.6,
        "maxY": 11.6
      },
      {
        "minX": 93.7,
        "maxX": 96.3,
        "minZ": -26.3,
        "maxZ": -23.7,
        "minY": 5,
        "maxY": 7.4
      },
      {
        "minX": 93.7,
        "maxX": 96.3,
        "minZ": -26.3,
        "maxZ": -23.7,
        "minY": 7.4,
        "maxY": 7.5
      },
      {
        "minX": 94.7,
        "maxX": 95.3,
        "minZ": -25.3,
        "maxZ": -24.7,
        "minY": 7.6,
        "maxY": 11.6
      },
      {
        "minX": -2.5,
        "maxX": 2.5,
        "minZ": -57.5,
        "maxZ": -52.5,
        "minY": 5,
        "maxY": 8.6
      },
      {
        "minX": -2,
        "maxX": 2,
        "minZ": -57,
        "maxZ": -53,
        "minY": 8.55,
        "maxY": 9.05
      },
      {
        "minX": -1.2,
        "maxX": 1.2,
        "minZ": -56.2,
        "maxZ": -53.8,
        "minY": 9,
        "maxY": 9.600000000000001
      }
    ],
    "surfaces": [
      {
        "minX": -108,
        "maxX": 108,
        "minZ": -98,
        "maxZ": -5,
        "maxTop": 5,
        "type": "flat",
        "top": 5
      },
      {
        "minX": -108,
        "maxX": 108,
        "minZ": -5,
        "maxZ": 12,
        "maxTop": 5,
        "type": "ramp",
        "axis": "z",
        "lowY": 5,
        "highY": 0
      }
    ]
  },
  "station": {
    "obstacles": [
      { "minX": -137, "maxX": 137, "minZ": 148.5, "maxZ": 150.5, "minY": 0, "maxY": 28 },
      { "minX": -137, "maxX": 137, "minZ": -150.5, "maxZ": -148.5, "minY": 0, "maxY": 28 },
      { "minX": -137, "maxX": -135, "minZ": -150.5, "maxZ": 150.5, "minY": 0, "maxY": 28 },
      { "minX": 135, "maxX": 137, "minZ": -150.5, "maxZ": 150.5, "minY": 0, "maxY": 28 },
      { "minX": -134, "maxX": 134, "minZ": 27.25, "maxZ": 27.75, "minY": 0, "maxY": 4, "topBuffer": 0, "noProjectile": true },
      { "minX": -134, "maxX": 134, "minZ": -27.75, "maxZ": -27.25, "minY": 0, "maxY": 4, "topBuffer": 0, "noProjectile": true },
      { "minX": -117.5, "maxX": -82.5, "minZ": 13.75, "maxZ": 26.25, "minY": 0, "maxY": 11 },
      { "minX": -42.5, "maxX": -7.5, "minZ": 13.75, "maxZ": 26.25, "minY": 0, "maxY": 11 },
      { "minX": 42.5, "maxX": 77.5, "minZ": 13.75, "maxZ": 26.25, "minY": 0, "maxY": 11 },
      { "minX": 82.5, "maxX": 117.5, "minZ": -26.25, "maxZ": -13.75, "minY": 0, "maxY": 11 },
      { "minX": 7.5, "maxX": 42.5, "minZ": -26.25, "maxZ": -13.75, "minY": 0, "maxY": 11 },
      { "minX": -77.5, "maxX": -42.5, "minZ": -26.25, "maxZ": -13.75, "minY": 0, "maxY": 11 },
      { "minX": -107, "maxX": -103, "minZ": 69.5, "maxZ": 73.5, "minY": 0, "maxY": 28 },
      { "minX": -37, "maxX": -33, "minZ": 69.5, "maxZ": 73.5, "minY": 0, "maxY": 28 },
      { "minX": 33, "maxX": 37, "minZ": 69.5, "maxZ": 73.5, "minY": 0, "maxY": 28 },
      { "minX": 103, "maxX": 107, "minZ": 69.5, "maxZ": 73.5, "minY": 0, "maxY": 28 },
      { "minX": -107, "maxX": -103, "minZ": -73.5, "maxZ": -69.5, "minY": 0, "maxY": 28 },
      { "minX": -37, "maxX": -33, "minZ": -73.5, "maxZ": -69.5, "minY": 0, "maxY": 28 },
      { "minX": 33, "maxX": 37, "minZ": -73.5, "maxZ": -69.5, "minY": 0, "maxY": 28 },
      { "minX": 103, "maxX": 107, "minZ": -73.5, "maxZ": -69.5, "minY": 0, "maxY": 28 },
      { "minX": -107, "maxX": -103, "minZ": 129.5, "maxZ": 133.5, "minY": 0, "maxY": 28 },
      { "minX": -37, "maxX": -33, "minZ": 129.5, "maxZ": 133.5, "minY": 0, "maxY": 28 },
      { "minX": 33, "maxX": 37, "minZ": 129.5, "maxZ": 133.5, "minY": 0, "maxY": 28 },
      { "minX": 103, "maxX": 107, "minZ": 129.5, "maxZ": 133.5, "minY": 0, "maxY": 28 },
      { "minX": -107, "maxX": -103, "minZ": -133.5, "maxZ": -129.5, "minY": 0, "maxY": 28 },
      { "minX": -37, "maxX": -33, "minZ": -133.5, "maxZ": -129.5, "minY": 0, "maxY": 28 },
      { "minX": 33, "maxX": 37, "minZ": -133.5, "maxZ": -129.5, "minY": 0, "maxY": 28 },
      { "minX": 103, "maxX": 107, "minZ": -133.5, "maxZ": -129.5, "minY": 0, "maxY": 28 },
      { "minX": -79, "maxX": -51, "minZ": 129.5, "maxZ": 147.5, "minY": 0, "maxY": 15 },
      { "minX": 51, "maxX": 79, "minZ": 129.5, "maxZ": 147.5, "minY": 0, "maxY": 15 },
      { "minX": -79, "maxX": -51, "minZ": -147.5, "maxZ": -129.5, "minY": 0, "maxY": 15 },
      { "minX": 51, "maxX": 79, "minZ": -147.5, "maxZ": -129.5, "minY": 0, "maxY": 15 },
      { "minX": -77, "maxX": -53, "minZ": 95, "maxZ": 98, "minY": 0, "maxY": 15 },
      { "minX": 53, "maxX": 77, "minZ": 95, "maxZ": 98, "minY": 0, "maxY": 15 },
      { "minX": -77, "maxX": -53, "minZ": -98, "maxZ": -95, "minY": 0, "maxY": 15 },
      { "minX": 53, "maxX": 77, "minZ": -98, "maxZ": -95, "minY": 0, "maxY": 15 },
      // Hall partition walls: the spawn-quadrant pair (54..86 @ z>0 and
      // -86..-54 @ z<0) was removed (user 2026-08-07) — bots looped against
      // it near the corner spawns (engage-orbit bump). Diagonal pair kept.
      { "minX": -86, "maxX": -54, "minZ": 110.25, "maxZ": 112.75, "minY": 0, "maxY": 15 },
      { "minX": 54, "maxX": 86, "minZ": -112.75, "maxZ": -110.25, "minY": 0, "maxY": 15 },
      { "minX": -111, "maxX": -99, "minZ": 41.5, "maxZ": 51.5, "minY": 0, "maxY": 12 },
      { "minX": -41, "maxX": -29, "minZ": 41.5, "maxZ": 51.5, "minY": 0, "maxY": 12 },
      { "minX": 29, "maxX": 41, "minZ": 41.5, "maxZ": 51.5, "minY": 0, "maxY": 12 },
      { "minX": 99, "maxX": 111, "minZ": 41.5, "maxZ": 51.5, "minY": 0, "maxY": 12 },
      { "minX": -111, "maxX": -99, "minZ": -51.5, "maxZ": -41.5, "minY": 0, "maxY": 12 },
      { "minX": -41, "maxX": -29, "minZ": -51.5, "maxZ": -41.5, "minY": 0, "maxY": 12 },
      { "minX": 29, "maxX": 41, "minZ": -51.5, "maxZ": -41.5, "minY": 0, "maxY": 12 },
      { "minX": 99, "maxX": 111, "minZ": -51.5, "maxZ": -41.5, "minY": 0, "maxY": 12 },
      { "minX": -99, "maxX": -91, "minZ": 80, "maxZ": 83, "minY": 0, "maxY": 11 },
      { "minX": -49, "maxX": -41, "minZ": 80, "maxZ": 83, "minY": 0, "maxY": 11 },
      { "minX": -4, "maxX": 4, "minZ": 80, "maxZ": 83, "minY": 0, "maxY": 11 },
      { "minX": 41, "maxX": 49, "minZ": 80, "maxZ": 83, "minY": 0, "maxY": 11 },
      { "minX": 91, "maxX": 99, "minZ": 80, "maxZ": 83, "minY": 0, "maxY": 11 },
      { "minX": -99, "maxX": -91, "minZ": -83, "maxZ": -80, "minY": 0, "maxY": 11 },
      { "minX": -49, "maxX": -41, "minZ": -83, "maxZ": -80, "minY": 0, "maxY": 11 },
      { "minX": -4, "maxX": 4, "minZ": -83, "maxZ": -80, "minY": 0, "maxY": 11 },
      { "minX": 41, "maxX": 49, "minZ": -83, "maxZ": -80, "minY": 0, "maxY": 11 },
      { "minX": 91, "maxX": 99, "minZ": -83, "maxZ": -80, "minY": 0, "maxY": 11 },
      { "minX": -59, "maxX": -41, "minZ": 117.5, "maxZ": 125.5, "minY": 0, "maxY": 10 },
      { "minX": 41, "maxX": 59, "minZ": 117.5, "maxZ": 125.5, "minY": 0, "maxY": 10 },
      { "minX": -59, "maxX": -41, "minZ": -125.5, "maxZ": -117.5, "minY": 0, "maxY": 10 },
      { "minX": 41, "maxX": 59, "minZ": -125.5, "maxZ": -117.5, "minY": 0, "maxY": 10 },
      { "minX": -127.5, "maxX": -122.5, "minZ": 59, "maxZ": 64, "minY": 0, "maxY": 14 },
      { "minX": 122.5, "maxX": 127.5, "minZ": 59, "maxZ": 64, "minY": 0, "maxY": 14 },
      { "minX": -127.5, "maxX": -122.5, "minZ": -64, "maxZ": -59, "minY": 0, "maxY": 14 },
      { "minX": 122.5, "maxX": 127.5, "minZ": -64, "maxZ": -59, "minY": 0, "maxY": 14 },
      { "minX": -127.5, "maxX": -122.5, "minZ": 119, "maxZ": 124, "minY": 0, "maxY": 14 },
      { "minX": 122.5, "maxX": 127.5, "minZ": 119, "maxZ": 124, "minY": 0, "maxY": 14 },
      { "minX": -127.5, "maxX": -122.5, "minZ": -124, "maxZ": -119, "minY": 0, "maxY": 14 },
      { "minX": 122.5, "maxX": 127.5, "minZ": -124, "maxZ": -119, "minY": 0, "maxY": 14 },
      { "minX": -79, "maxX": -71, "minZ": 30.5, "maxZ": 38.5, "minY": 0, "maxY": 11 },
      { "minX": 71, "maxX": 79, "minZ": 30.5, "maxZ": 38.5, "minY": 0, "maxY": 11 },
      { "minX": -79, "maxX": -71, "minZ": -38.5, "maxZ": -30.5, "minY": 0, "maxY": 11 },
      { "minX": 71, "maxX": 79, "minZ": -38.5, "maxZ": -30.5, "minY": 0, "maxY": 11 },
      { "minX": -26.5, "maxX": -23.5, "minZ": 85, "maxZ": 88, "minY": 0, "maxY": 14 },
      { "minX": 23.5, "maxX": 26.5, "minZ": 85, "maxZ": 88, "minY": 0, "maxY": 14 },
      { "minX": -26.5, "maxX": -23.5, "minZ": -88, "maxZ": -85, "minY": 0, "maxY": 14 },
      { "minX": 23.5, "maxX": 26.5, "minZ": -88, "maxZ": -85, "minY": 0, "maxY": 14 },
      // the strip between the two tracks (b1105qg): the track machine, the sleepers, the rails, the generator, the relay cabinets
      { "minX": -47.05, "maxX": -22.95, "minZ": -3.55, "maxZ": 3.55, "minY": 0, "maxY": 7.6 },
      { "minX": -106.1, "maxX": -93.9, "minZ": 3.8, "maxZ": 8.2, "minY": 0, "maxY": 2.4 },
      { "minX": -96.1, "maxX": -83.9, "minZ": -9.2, "maxZ": -4.8, "minY": 0, "maxY": 2.4 },
      { "minX": 48.9, "maxX": 61.1, "minZ": 4.8, "maxZ": 9.2, "minY": 0, "maxY": 2.4 },
      { "minX": 77, "maxX": 103, "minZ": -7.7, "maxZ": -4.3, "minY": 0, "maxY": 1.8 },
      { "minX": -8.5, "maxX": -1.4, "minZ": -8.7, "maxZ": -5.3, "minY": 0, "maxY": 4.5 },
      { "minX": -68.7, "maxX": -61.3, "minZ": 4.1, "maxZ": 7.9, "minY": 0, "maxY": 6.9 },
      { "minX": 26.3, "maxX": 33.7, "minZ": -7.9, "maxZ": -4.1, "minY": 0, "maxY": 6.9 },
      { "minX": 116.3, "maxX": 123.7, "minZ": -7.9, "maxZ": -4.1, "minY": 0, "maxY": 6.9 },
      // the gap beside each car (b1105qh): a box for bodies alone from the car's side to its platform's face, the car's length and height
      { "minX": -117.5, "maxX": -82.5, "minZ": 26.25, "maxZ": 27.25, "minY": 0, "maxY": 11, "noProjectile": true },
      { "minX": -42.5, "maxX": -7.5, "minZ": 26.25, "maxZ": 27.25, "minY": 0, "maxY": 11, "noProjectile": true },
      { "minX": 42.5, "maxX": 77.5, "minZ": 26.25, "maxZ": 27.25, "minY": 0, "maxY": 11, "noProjectile": true },
      { "minX": 82.5, "maxX": 117.5, "minZ": -27.25, "maxZ": -26.25, "minY": 0, "maxY": 11, "noProjectile": true },
      { "minX": 7.5, "maxX": 42.5, "minZ": -27.25, "maxZ": -26.25, "minY": 0, "maxY": 11, "noProjectile": true },
      { "minX": -77.5, "maxX": -42.5, "minZ": -27.25, "maxZ": -26.25, "minY": 0, "maxY": 11, "noProjectile": true }
    ],
    "surfaces": [
      // Station's raised platforms — bounds extended past the ±154.5 boundary
      // wall on the outer edges (X both sides, outer Z) so the wall stops the
      // unit BEFORE its single-point center would walk off the surface.
      // Inner Z edges (±27.5 since b1105qe, ±11 until then) kept tight against the track corridor so the
      // jump-up onto the platform from y=0 still works as before.
      { "minX": -145, "maxX": 145, "minZ": 27.5, "maxZ": 161.5, "maxTop": 4, "type": "flat", "top": 4 },
      { "minX": -145, "maxX": 145, "minZ": -161.5, "maxZ": -27.5, "maxTop": 4, "type": "flat", "top": 4 }
    ]
  },
  "flashpoint": {
    "obstacles": [
      // ----- Play-area boundary (matches addBoundaryIndicator(110, 75, 12)) -----
      { "minX": -112, "maxX": 112, "minZ": 75, "maxZ": 77, "minY": 0, "maxY": 12 },
      { "minX": -112, "maxX": 112, "minZ": -77, "maxZ": -75, "minY": 0, "maxY": 12 },
      { "minX": -112, "maxX": -110, "minZ": -77, "maxZ": 77, "minY": 0, "maxY": 12 },
      { "minX": 110, "maxX": 112, "minZ": -77, "maxZ": 77, "minY": 0, "maxY": 12 },

      // ----- B-2 spawn enclosure (SW) — 28 m central doorway in the N wall
      //       PLUS a 6 m side opening at the south end of the E wall, right
      //       against the south boundary (E wall stops at z=-71 instead of
      //       z=-73, leaving the 6 m gap as the side door). -----
      { "minX": -110, "maxX": -82, "minZ": -32, "maxZ": -29, "minY": 0, "maxY": 12 },
      { "minX": -54,  "maxX": -40, "minZ": -32, "maxZ": -29, "minY": 0, "maxY": 12 },
      { "minX": -43,  "maxX": -40, "minZ": -71, "maxZ": -32, "minY": 0, "maxY": 12 },

      // ----- B-1 spawn enclosure (NE) — mirror of B-2: 28 m central
      //       S-wall doorway PLUS a 6 m side opening at the north end of
      //       the W wall (W wall stops at z=71 instead of z=73, leaving
      //       the 6 m gap as the side door against the north boundary). -----
      { "minX": 82, "maxX": 110, "minZ": 29, "maxZ": 32, "minY": 0, "maxY": 12 },
      { "minX": 40, "maxX": 54,  "minZ": 29, "maxZ": 32, "minY": 0, "maxY": 12 },
      { "minX": 40, "maxX": 43,  "minZ": 32, "maxZ": 71, "minY": 0, "maxY": 12 },

      // ----- Mid divider (8 m — matches Factory-style partition height) -----
      { "minX": -58, "maxX": -40, "minZ": -1.5, "maxZ": 1.5, "minY": 0, "maxY": 8 },
      { "minX": -20, "maxX": 10, "minZ": -1.5, "maxZ": 1.5, "minY": 0, "maxY": 8 },
      { "minX": 30, "maxX": 58, "minZ": -1.5, "maxZ": 1.5, "minY": 0, "maxY": 8 },

      // ----- Container cluster (3 parallel shipping containers — red/blue/rust) -----
      { "minX": -38, "maxX": -22, "minZ": 10, "maxZ": 16, "minY": 0, "maxY": 8 },
      { "minX": -38, "maxX": -22, "minZ": 20, "maxZ": 26, "minY": 0, "maxY": 8 },
      { "minX": -38, "maxX": -22, "minZ": 30, "maxZ": 36, "minY": 0, "maxY": 8 },

      // ----- Reception / blueprint room (mid-east, north half) — walls 8 m
      //       (match Factory-style partition height) -----
      { "minX": 10, "maxX": 35, "minZ": 22, "maxZ": 25, "minY": 0, "maxY": 8 },
      { "minX": 32, "maxX": 35, "minZ": 10, "maxZ": 22, "minY": 0, "maxY": 8 },
      { "minX": 10, "maxX": 22, "minZ": 10, "maxZ": 13, "minY": 0, "maxY": 8 },
      { "minX": 30, "maxX": 35, "minZ": 10, "maxZ": 13, "minY": 0, "maxY": 8 },
      { "minX": 10, "maxX": 13, "minZ": 13, "maxZ": 18, "minY": 0, "maxY": 8 },

      // ----- Research / lab room (mid-east, south half) — L-shape, mirror,
      //       walls 8 m -----
      { "minX": 10, "maxX": 35, "minZ": -13, "maxZ": -10, "minY": 0, "maxY": 8 },
      { "minX": 32, "maxX": 35, "minZ": -22, "maxZ": -13, "minY": 0, "maxY": 8 },
      { "minX": 10, "maxX": 22, "minZ": -25, "maxZ": -22, "minY": 0, "maxY": 8 },
      { "minX": 30, "maxX": 35, "minZ": -25, "maxZ": -22, "minY": 0, "maxY": 8 },
      { "minX": 10, "maxX": 13, "minZ": -18, "maxZ": -13, "minY": 0, "maxY": 8 },

      // ----- Substation block (mid-west, south half) — 8 m tall industrial unit -----
      { "minX": -25, "maxX": -5, "minZ": -30, "maxZ": -15, "minY": 0, "maxY": 8 },

      // ----- NW corner partition (FLIPPED 180°, walls LOWERED to 8 m to
      //       match Factory-style partition height, Wall A pulled 5 m south
      //       and Wall B shortened so the alley between the L and the north
      //       boundary widens to ~12 m — clearly a passable side opening) -----
      { "minX": -95, "maxX": -65, "minZ": 60, "maxZ": 63, "minY": 0, "maxY": 8 },
      { "minX": -68, "maxX": -65, "minZ": 55, "maxZ": 60, "minY": 0, "maxY": 8 },

      // ----- SE corner partition (FLIPPED 180° — mirror, opens toward NE;
      //       lowered to 8 m to match the NW partition's height) -----
      { "minX": 65, "maxX": 95, "minZ": -68, "maxZ": -65, "minY": 0, "maxY": 8 },
      { "minX": 65, "maxX": 68, "minZ": -65, "maxZ": -55, "minY": 0, "maxY": 8 },

      // ----- Factory-style sheet-metal partitions (8 m long × 8 m tall ×
      //       0.6 m thick). The previously-overlapping support pillars have
      //       been removed — the partition itself provides full-body cover.
      //       Two SW-area partitions are rotated 90° from the others; the
      //       NE partition has been moved north (z=50→z=60) to blockade the
      //       door↔viewing-deck path inside the B-1 enclosure. -----
      { "minX": -50.3, "maxX": -49.7, "minZ": -24, "maxZ": -16, "minY": 0, "maxY": 8 },
      { "minX": -54, "maxX": -46, "minZ": 19.7, "maxZ": 20.3, "minY": 0, "maxY": 8 },
      { "minX": 46, "maxX": 54, "minZ": -50.3, "maxZ": -49.7, "minY": 0, "maxY": 8 },
      { "minX": 71, "maxX": 79, "minZ": 47.7, "maxZ": 48.3, "minY": 0, "maxY": 8 },
      { "minX": -0.3, "maxX": 0.3, "minZ": -59, "maxZ": -51, "minY": 0, "maxY": 8 },
      { "minX": -0.3, "maxX": 0.3, "minZ": 51, "maxZ": 59, "minY": 0, "maxY": 8 },
      { "minX": -69, "maxX": -61, "minZ": -50.3, "maxZ": -49.7, "minY": 0, "maxY": 8 },
      { "minX": 64.7, "maxX": 65.3, "minZ": -29, "maxZ": -21, "minY": 0, "maxY": 8 },

      // ----- Wooden crate stacks (WIDER 6 m, still 7 m tall) -----
      { "minX": -83, "maxX": -77, "minZ": -18, "maxZ": -12, "minY": 0, "maxY": 7 },
      { "minX": -68, "maxX": -62, "minZ": 17, "maxZ": 23, "minY": 0, "maxY": 7 },
      { "minX": 77, "maxX": 83, "minZ": 12, "maxZ": 18, "minY": 0, "maxY": 7 },
      { "minX": 62, "maxX": 68, "minZ": -23, "maxZ": -17, "minY": 0, "maxY": 7 },

      // ----- Stacked oil drums (WIDER 4 m square, 6 m tall) -----
      { "minX": -74, "maxX": -70, "minZ": -7, "maxZ": -3, "minY": 0, "maxY": 6 },
      { "minX": 70, "maxX": 74, "minZ": 3, "maxZ": 7, "minY": 0, "maxY": 6 },
      { "minX": -17, "maxX": -13, "minZ": 58, "maxZ": 62, "minY": 0, "maxY": 6 },
      { "minX": 13, "maxX": 17, "minZ": -62, "maxZ": -58, "minY": 0, "maxY": 6 },

      // ----- Viewing platform edge walls (all 4 sides — keeps ground units
      //       out of the deck footprint so they can't clip into it; only
      //       jumping mechs clear the 4 m wall to land on top) -----
      { "minX": 80, "maxX": 108, "minZ": 56.7, "maxZ": 57.3, "minY": 0, "maxY": 4, "topBuffer": 0, "noProjectile": true },
      { "minX": 80, "maxX": 108, "minZ": 72.7, "maxZ": 73.3, "minY": 0, "maxY": 4, "topBuffer": 0, "noProjectile": true },
      { "minX": 79.7, "maxX": 80.3, "minZ": 57, "maxZ": 73, "minY": 0, "maxY": 4, "topBuffer": 0, "noProjectile": true },
      { "minX": 107.7, "maxX": 108.3, "minZ": 57, "maxZ": 73, "minY": 0, "maxY": 4, "topBuffer": 0, "noProjectile": true }
    ],
    "surfaces": [
      // Viewing platform — short raised catwalk inside the B-1 enclosure
      { "minX": 80, "maxX": 108, "minZ": 57, "maxZ": 73, "maxTop": 4, "type": "flat", "top": 4 }
    ]
  },

  // Hand-derived from buildAirportArena() in client/src/main.js (the offline
  // builder is the source of truth — keep in sync, or regenerate via the
  // browser console: __exportArenaCollision('airport')).
  "airport": {
    "obstacles": [
      // ----- Outer terminal shell (solid, 26 tall) -----
      { "minX": -142, "maxX": 142, "minZ": -116, "maxZ": -112, "minY": 0, "maxY": 26 },
      { "minX": -142, "maxX": 142, "minZ": 112, "maxZ": 116, "minY": 0, "maxY": 26 },
      { "minX": -142, "maxX": -138, "minZ": -116, "maxZ": 116, "minY": 0, "maxY": 26 },
      { "minX": 138, "maxX": 142, "minZ": -116, "maxZ": 116, "minY": 0, "maxY": 26 },
      // ----- Security plateau body (walkable top is the flat surface below);
      //       topBuffer 0 so units standing ON the plateau don't collide -----
      { "minX": -136.8, "maxX": 136.8, "minZ": -39.8, "maxZ": 39.8, "minY": 0, "maxY": 3.7, "topBuffer": 0 },
      // ----- Glass rim fences (solid, block bullets; ramp openings excepted) -----
      { "minX": -88, "maxX": 88, "minZ": -40.6, "maxZ": -39.4, "minY": 4, "maxY": 12 },
      { "minX": -137, "maxX": -130, "minZ": -40.6, "maxZ": -39.4, "minY": 4, "maxY": 12 },
      { "minX": 130, "maxX": 137, "minZ": -40.6, "maxZ": -39.4, "minY": 4, "maxY": 12 },
      { "minX": -88, "maxX": 88, "minZ": 39.4, "maxZ": 40.6, "minY": 4, "maxY": 12 },
      { "minX": -137, "maxX": -130, "minZ": 39.4, "maxZ": 40.6, "minY": 4, "maxY": 12 },
      { "minX": 130, "maxX": 137, "minZ": 39.4, "maxZ": 40.6, "minY": 4, "maxY": 12 },
      // ----- Glass ramp balustrades (stop 1.5 short of each ramp foot) -----
      { "minX": 87, "maxX": 88, "minZ": -48.5, "maxZ": -40, "minY": 0, "maxY": 12 },
      { "minX": 130, "maxX": 131, "minZ": -48.5, "maxZ": -40, "minY": 0, "maxY": 12 },
      { "minX": -88, "maxX": -87, "minZ": -48.5, "maxZ": -40, "minY": 0, "maxY": 12 },
      { "minX": -131, "maxX": -130, "minZ": -48.5, "maxZ": -40, "minY": 0, "maxY": 12 },
      { "minX": 87, "maxX": 88, "minZ": 40, "maxZ": 48.5, "minY": 0, "maxY": 12 },
      { "minX": 130, "maxX": 131, "minZ": 40, "maxZ": 48.5, "minY": 0, "maxY": 12 },
      { "minX": -88, "maxX": -87, "minZ": 40, "maxZ": 48.5, "minY": 0, "maxY": 12 },
      { "minX": -131, "maxX": -130, "minZ": 40, "maxZ": 48.5, "minY": 0, "maxY": 12 },
      // ----- Checkpoint: x-ray machines + metal-detector posts + shoulder glass -----
      { "minX": -4.5, "maxX": 4.5, "minZ": 9, "maxZ": 17, "minY": 4, "maxY": 12 },
      { "minX": -4.5, "maxX": 4.5, "minZ": -17, "maxZ": -9, "minY": 4, "maxY": 12 },
      { "minX": -2.5, "maxX": 2.5, "minZ": -35, "maxZ": -30, "minY": 4, "maxY": 14 },
      { "minX": -2.5, "maxX": 2.5, "minZ": -22, "maxZ": -17, "minY": 4, "maxY": 14 },
      { "minX": -2.5, "maxX": 2.5, "minZ": -9, "maxZ": -4, "minY": 4, "maxY": 14 },
      { "minX": -2.5, "maxX": 2.5, "minZ": 4, "maxZ": 9, "minY": 4, "maxY": 14 },
      { "minX": -2.5, "maxX": 2.5, "minZ": 17, "maxZ": 22, "minY": 4, "maxY": 14 },
      { "minX": -2.5, "maxX": 2.5, "minZ": 30, "maxZ": 35, "minY": 4, "maxY": 14 },
      { "minX": -0.6, "maxX": 0.6, "minZ": 35, "maxZ": 40, "minY": 4, "maxY": 12 },
      { "minX": -0.6, "maxX": 0.6, "minZ": -40, "maxZ": -35, "minY": 4, "maxY": 12 },
      // ----- Departure-board walls (h12 from the plateau) -----
      { "minX": 60, "maxX": 90, "minZ": -2, "maxZ": 2, "minY": 4, "maxY": 16 },
      { "minX": -90, "maxX": -60, "minZ": -2, "maxZ": 2, "minY": 4, "maxY": 16 },
      // ----- Check-in islands (on the plateau) -----
      { "minX": -95, "maxX": -55, "minZ": -35, "maxZ": -29, "minY": 4, "maxY": 12 },
      { "minX": -95, "maxX": -55, "minZ": -17, "maxZ": -11, "minY": 4, "maxY": 12 },
      { "minX": 55, "maxX": 95, "minZ": 11, "maxZ": 17, "minY": 4, "maxY": 12 },
      { "minX": 55, "maxX": 95, "minZ": 29, "maxZ": 35, "minY": 4, "maxY": 12 },
      // ----- Gate desks (end pair on plateau, corner pair on ground) -----
      { "minX": 117, "maxX": 123, "minZ": -36, "maxZ": -24, "minY": 4, "maxY": 12 },
      { "minX": -123, "maxX": -117, "minZ": 24, "maxZ": 36, "minY": 4, "maxY": 12 },
      { "minX": -108, "maxX": -102, "minZ": -96, "maxZ": -84, "minY": 0, "maxY": 8 },
      { "minX": 102, "maxX": 108, "minZ": 84, "maxZ": 96, "minY": 0, "maxY": 8 },
      // ----- Info totems -----
      { "minX": -24, "maxX": -16, "minZ": -76, "maxZ": -68, "minY": 0, "maxY": 8 },
      { "minX": 16, "maxX": 24, "minZ": 68, "maxZ": 76, "minY": 0, "maxY": 8 },
      { "minX": 86, "maxX": 94, "minZ": -76, "maxZ": -68, "minY": 0, "maxY": 8 },
      { "minX": -94, "maxX": -86, "minZ": 68, "maxZ": 76, "minY": 0, "maxY": 8 },
      // ----- Vending machine banks -----
      { "minX": 41, "maxX": 49, "minZ": -96, "maxZ": -88, "minY": 0, "maxY": 8 },
      { "minX": -49, "maxX": -41, "minZ": 88, "maxZ": 96, "minY": 0, "maxY": 8 },
      { "minX": -49, "maxX": -41, "minZ": -96, "maxZ": -88, "minY": 0, "maxY": 8 },
      { "minX": 41, "maxX": 49, "minZ": 88, "maxZ": 96, "minY": 0, "maxY": 8 },
      // ----- Seating lounges: h8 ad-panel spine + two low seat aprons each -----
      { "minX": -20, "maxX": 20, "minZ": -62.6, "maxZ": -61.4, "minY": 0, "maxY": 8 },
      { "minX": -20, "maxX": 20, "minZ": -65.2, "maxZ": -62.6, "minY": 0, "maxY": 2 },
      { "minX": -20, "maxX": 20, "minZ": -61.4, "maxZ": -58.8, "minY": 0, "maxY": 2 },
      { "minX": -20, "maxX": 20, "minZ": 61.4, "maxZ": 62.6, "minY": 0, "maxY": 8 },
      { "minX": -20, "maxX": 20, "minZ": 58.8, "maxZ": 61.4, "minY": 0, "maxY": 2 },
      { "minX": -20, "maxX": 20, "minZ": 62.6, "maxZ": 65.2, "minY": 0, "maxY": 2 },
      { "minX": 58, "maxX": 82, "minZ": -57.6, "maxZ": -56.4, "minY": 0, "maxY": 8 },
      { "minX": 58, "maxX": 82, "minZ": -60.2, "maxZ": -57.6, "minY": 0, "maxY": 2 },
      { "minX": 58, "maxX": 82, "minZ": -56.4, "maxZ": -53.8, "minY": 0, "maxY": 2 },
      { "minX": -82, "maxX": -58, "minZ": 56.4, "maxZ": 57.6, "minY": 0, "maxY": 8 },
      { "minX": -82, "maxX": -58, "minZ": 53.8, "maxZ": 56.4, "minY": 0, "maxY": 2 },
      { "minX": -82, "maxX": -58, "minZ": 57.6, "maxZ": 60.2, "minY": 0, "maxY": 2 },
      // ----- Baggage carousels: low belt loops + h8 center feed housings -----
      { "minX": -102, "maxX": -38, "minZ": -83, "maxZ": -77, "minY": 0, "maxY": 2.4 },
      { "minX": -102, "maxX": -38, "minZ": -69, "maxZ": -63, "minY": 0, "maxY": 2.4 },
      { "minX": -102, "maxX": -96, "minZ": -81.6, "maxZ": -64.4, "minY": 0, "maxY": 2.4 },
      { "minX": -44, "maxX": -38, "minZ": -81.6, "maxZ": -64.4, "minY": 0, "maxY": 2.4 },
      { "minX": -90, "maxX": -50, "minZ": -77, "maxZ": -69, "minY": 0, "maxY": 8 },
      { "minX": 38, "maxX": 102, "minZ": 77, "maxZ": 83, "minY": 0, "maxY": 2.4 },
      { "minX": 38, "maxX": 102, "minZ": 63, "maxZ": 69, "minY": 0, "maxY": 2.4 },
      { "minX": 96, "maxX": 102, "minZ": 64.4, "maxZ": 81.6, "minY": 0, "maxY": 2.4 },
      { "minX": 38, "maxX": 44, "minZ": 64.4, "maxZ": 81.6, "minY": 0, "maxY": 2.4 },
      { "minX": 50, "maxX": 90, "minZ": 69, "maxZ": 77, "minY": 0, "maxY": 8 }
    ],
    "surfaces": [
      // Security plateau top + the four end ramps
      { "minX": -137, "maxX": 137, "minZ": -40, "maxZ": 40, "maxTop": 4, "type": "flat", "top": 4 },
      { "minX": 88, "maxX": 130, "minZ": -50, "maxZ": -40, "maxTop": 4, "type": "ramp", "axis": "z", "lowY": 0, "highY": 4 },
      { "minX": -130, "maxX": -88, "minZ": -50, "maxZ": -40, "maxTop": 4, "type": "ramp", "axis": "z", "lowY": 0, "highY": 4 },
      { "minX": 88, "maxX": 130, "minZ": 40, "maxZ": 50, "maxTop": 4, "type": "ramp", "axis": "z", "lowY": 4, "highY": 0 },
      { "minX": -130, "maxX": -88, "minZ": 40, "maxZ": 50, "maxTop": 4, "type": "ramp", "axis": "z", "lowY": 4, "highY": 0 }
    ]
  }
};

// THE LADDERS (ladder.js; user 2026-11-04/05), hand-set rows by map as the spawns are — the collision data is not touched for
// them, the rule carries the body. Each row in the model's metres through ladderRow (the client's GLB_MAPS scale and centre):
// x, z the climb line — a body's width (0.46 m) off the rungs' face, where the body hangs; yaw the facing into the wall; w the
// grab width; y0, y1 the feet at the foot and at the top of the climb (the lip the body is carried over); ex, ez, ey the EXIT,
// where the body stands on the platform the ladder serves (the connecting side — Compound's north catwalk, the one that goes
// on; the south one is an island). Read off the models by shared/tools/maps/scan_ladders (the rungs and rails), the floors by
// the data (ladder.test.js checks every row: the foot and the exit stand on their floors, clear of the boxes).
//   Compound (b1105a): the hall's east wall's ladder, Object_90 — model x -20.49 z -11.67, 16 rungs 0.05..6.61 m, 0.59 m wide —
//   up through the hatch between the two catwalks at 6.89..6.91 m, the exit on the north catwalk.
//   District (b1105a): the two towers' ladders, 0.56 m rung pitch — eight tall ones on the towers' north (z 26.37) and south
//   (z 42.97) faces from the sidewalk (0.01 m) to the parapet's top (45.37 m), at x -53.33 / -36.67 (the west tower) and
//   -23.37 / -6.71 (the east tower); two short ones on the towers' inner faces at z 34.68, from the bridge roof between them
//   (40.75 m) to the parapet's top. The roofs are at 44.67 m behind a 0.70 m parapet, so every exit lies over it on the roof,
//   clear of the corner pilasters (1 x 1.55 m, the tall ladders hang beside them); along each tower's inner wall a 2.1 m
//   wide ramp runs from the roof down to an inner floor at 40.61 m (the data's planes), and the short ladders' exits stand on
//   it, at 42.32 m; three corners (T2 the west tower's north-east, T3 and T7 the east tower's north-west and south-west) have
//   the ramp's low end behind the parapet, and their exits go on past it to the slab. The two ladders under the street
//   (z 23.95, -18.2 to -9.3 m) came in on 2026-11-05 (U1, U2 below; left out that morning), and the five WALLS (W1..W5, below).
const ARENA_LADDERS = (() => {
  const C = (m) => ladderRow(4, 0, 1.34, m);          // Compound: GLB_MAPS scale 4, cx 0, cz 1.34
  const D = (m) => ladderRow(4, -25.75, 35.45, m);    // District: scale 4, cx -25.75, cz 35.45
  const H = Math.PI / 2;
  return {
    compound: [
      C({ name: 'C1 hall east wall', x: -21.0, z: -11.64, yaw: H, w: 1.0, y0: 0, y1: 6.92, ex: -21.0, ez: -13.3, ey: 6.91 }),
    ],
    district: [
      D({ name: 'T1 west tower north', x: -53.33, z: 25.87, yaw: 0, w: 1.2, y0: 0.01, y1: 45.37, ex: -52.3, ez: 28.4, ey: 44.67 }),
      D({ name: 'T2 west tower north-east', x: -36.67, z: 25.87, yaw: 0, w: 1.2, y0: 0.01, y1: 45.37, ex: -39.3, ez: 28.4, ey: 44.67 }),
      D({ name: 'T3 east tower north-west', x: -23.37, z: 25.87, yaw: 0, w: 1.2, y0: 0.01, y1: 45.37, ex: -20.75, ez: 28.4, ey: 44.67 }),
      D({ name: 'T4 east tower north', x: -6.71, z: 25.87, yaw: 0, w: 1.2, y0: 0.01, y1: 45.37, ex: -7.7, ez: 28.4, ey: 44.67 }),
      D({ name: 'T5 west tower south', x: -53.33, z: 43.48, yaw: Math.PI, w: 1.2, y0: 0.01, y1: 45.37, ex: -52.3, ez: 40.9, ey: 44.67 }),
      D({ name: 'T6 west tower south-east', x: -36.67, z: 43.48, yaw: Math.PI, w: 1.2, y0: 0.01, y1: 45.37, ex: -37.3, ez: 40.9, ey: 44.67 }),
      D({ name: 'T7 east tower south-west', x: -23.37, z: 43.48, yaw: Math.PI, w: 1.2, y0: 0.01, y1: 45.37, ex: -20.75, ez: 40.9, ey: 44.67 }),
      D({ name: 'T8 east tower south', x: -6.71, z: 43.48, yaw: Math.PI, w: 1.2, y0: 0.01, y1: 45.37, ex: -7.7, ez: 40.9, ey: 44.67 }),
      D({ name: 'S1 west tower east face', x: -35.63, z: 34.68, yaw: -H, w: 1.2, y0: 40.75, y1: 45.37, ex: -37.3, ez: 34.68, ey: 42.32 }),
      D({ name: 'S2 east tower west face', x: -24.41, z: 34.68, yaw: H, w: 1.2, y0: 40.75, y1: 45.37, ex: -22.75, ez: 34.68, ey: 42.32 }),
      // (the two under the street, user 2026-11-05 "Add these two ladders": the pit's south wall at z 23.95, 15 rungs from -17.55 to
      //  -9.71 m, the rails -18.16..-9.31 — scan_ladders.mjs; the pit floor -18.16, the exit on the -9.30 floor behind the wall)
      D({ name: 'U1 pit ladder west', x: -55.47, z: 23.43, yaw: 0, w: 0.91, y0: -18.16, y1: -9.29, ex: -55.47, ez: 24.63, ey: -9.30 }),
      D({ name: 'U2 pit ladder east', x: -47.91, z: 23.43, yaw: 0, w: 0.91, y0: -18.16, y1: -9.29, ex: -47.91, ez: 24.63, ey: -9.30 }),
      // THE WALLS (ladder.js, b1105j; user 2026-11-05, "It's a wall of the train's passenger home platform ... let unit be able to
      //  climb back, or they'll stuck forever"; "Make these climbable as well"): span records — the whole face, climbed at any point
      //  along it, up only, nothing drawn. W1 the west platform's wall over the track bed: the box 27.39..28.33 (top -9.21), its east
      //  face climbed from the bed (-11.42) onto the platform (-9.30) — the foot and the exit on their floors and clear along all
      //  202 m (span_probe.mjs). The terraces on the long hall's west side, two tiers of two walls with a 7 m gap between (the gap's
      //  own things left alone): tier 1 the face x -63.20 (top -16.11), from the pit floor -18.16 onto the terrace -15.40; tier 2
      //  the face x -77.63 (top -13.00), from -15.40 onto -12.39. The width is the wall's run less 0.3 m at each end; the line a
      //  body's width off the face as every ladder's; the exit 1.1 m behind the face on the floor above.
      D({ name: 'W1 platform wall', span: true, x: 28.79, z: 47.65, yaw: -H, w: 202.0, y0: -11.42, y1: -9.21, ex: 26.79, ez: 47.65, ey: -9.30 }),
      D({ name: 'W2 terrace 1 north', span: true, x: -62.74, z: -52.75, yaw: -H, w: 6.7, y0: -18.16, y1: -15.40, ex: -64.3, ez: -52.75, ey: -15.40 }),
      D({ name: 'W3 terrace 1 south', span: true, x: -62.74, z: -38.54, yaw: -H, w: 6.3, y0: -18.16, y1: -15.40, ex: -64.3, ez: -38.54, ey: -15.40 }),
      D({ name: 'W4 terrace 2 north', span: true, x: -77.17, z: -52.75, yaw: -H, w: 6.7, y0: -15.40, y1: -12.39, ex: -78.5, ez: -52.75, ey: -12.39 }),
      D({ name: 'W5 terrace 2 south', span: true, x: -77.17, z: -38.6, yaw: -H, w: 6.7, y0: -15.40, y1: -12.39, ex: -78.5, ez: -38.6, ey: -12.39 }),
    ],
  };
})();

// THE TRANSPORTERS (pads.js; b1105fk, user 2026-11-10), hand-set rows by map as the ladders are — the collision data is not
// touched for them. Each row in the model's metres through padRow (the client's GLB_MAPS scale and centre): x, z, r the zone (a
// circle on the floor, y the floor's height over the street; the client draws it there, a golden ring that wide), `to` the pad
// it sends to, ax, az the arrival point, spots the arrival spots beside it for a second body (offsets in metres, the point
// first), and `sign` a text on a wall — words only: no zone, no ring (b1105fl, user: "Move the transporting circle and its
// detection on the floor instead of on the wall. The text stays on the wall though, without detection").
//   Neon: A, the tunnel's T junction — the zone and its ring in the middle of the junction's square (the tube's walls at z
//   6.651 north, 9.350 south, the stem's at x -4.650 and -1.950; the ring 0.25 m clear of the north wall), on the tube's floor
//   (0.5425 m), round where the user stood (x -3.05, z 8.29); the sign on the old corridor's wall over the tube's north wall
//   (b1105fj's seal, its face at z 6.4386; the words' middle 3.36 m up, between the tube's ceiling, 2.257 m, and the old
//   ceiling, 4.46 m), where the circle stood in b1105fk. B, the tower top's walled walkway, on its floor (21.2375 m; x
//   -5.44..-1.19), where the user stood (x -3.31, z 19.76), with the fence across the walkway 1.9 m north of it.
//   The silver pair (b1105fo, user: "Add another pair of transport points as well. use silver instead of golden this time"; a
//   pad's `color` is its look alone, pads.js): C on the ground floor south of the bridge, in front of the framed door with the
//   diamond sign (0.5425 m), where the user stood (x 4.24, z 67.45) — the same floor and nothing in the way for 2.65 m round it; D in the covered bridge
//   near its south end, on its floor (20.235 m), where the user stood (x 4.07, z 56.40) — the walls 3.3 and 4.0 m off, the end
//   floor's step 1.95 m south. Both a metre round as B; no sign then.
//   b1105fu (user 2026-11-11: "change the glowing text on the wall "Hold Jump to Transport" to "Hold Jump"", then "Add the
//   "Hold Jump" text on the wall at the ground level silver portal as well, change this one's color from golden to silver",
//   standing at x 4.24, z 69.83, facing south): A's words "Hold Jump"; C's the same, on the wall south of it — the model's face
//   there at z 70.026, in the plain stretch between its two light panels (x 2.5..6.6) from the ledge's top (1.35 m) to the
//   hall's ceiling (2.261 m): the words' middle 1.81 m up over the pad's x, facing north, 13 mm off the face as A's; silver,
//   its pad's own look (the client draws a sign in its pad's colour). D and B still have none.
//   b1105fv (user 2026-11-11, asked whether the circles were all one size — A 1.1 m, the others 1.0 — then "全部改成 1.10 公尺：
//   B、C、D 變大一點。"): B, C and D 1.1 m round as A, the zone and so the circle (pads.js: the circle drawn is the zone); each
//   ring 1.1 m round still lies whole on its floor and clear of the walls (B's fence 1.9 m north, D's step 1.95 m south, C 2.65 m
//   clear), and the arrival spots, 0.8 m off, inside the zones as before (pads.test.js).
const ARENA_PADS = (() => {
  const B = (m) => padRow(4, -12.44, 40.37, m);   // Neon: GLB_MAPS scale 4, cx -12.44, cz 40.37
  return {
    neon: [
      B({ name: 'A tunnel junction', x: -3.30, z: 8.00, r: 1.1, y: 0.5425, to: 1, ax: -3.30, az: 8.00, spots: [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.6], [0, -0.7]],
        sign: { x: -3.29, z: 6.452, y: 3.36, w: 2.0, yaw: 0, text: 'Hold Jump' } }),
      B({ name: 'B tower top', x: -3.31, z: 19.76, r: 1.1, y: 21.2375, to: 0, ax: -3.31, az: 19.76, spots: [[0, 0], [0, 0.8], [0, -0.8], [0.8, 0], [-0.8, 0]] }),
      B({ name: 'C street south', x: 4.24, z: 67.45, r: 1.1, y: 0.5425, to: 3, ax: 4.24, az: 67.45, color: 'silver', spots: [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]],
        sign: { x: 4.24, z: 70.013, y: 1.81, w: 2.0, yaw: Math.PI, text: 'Hold Jump' } }),
      B({ name: 'D bridge south end', x: 4.07, z: 56.40, r: 1.1, y: 20.235, to: 2, ax: 4.07, az: 56.40, color: 'silver', spots: [[0, 0], [0.8, 0], [-0.8, 0], [0, -0.8], [0, 0.8]] }),
    ],
  };
})();

const ARENA_SPAWNS = {
  // Streets: diagonal corner spawns (user 2026-08-06; old values ±108, 0) —
  // 8u clear of the boundary walls (x ±126, z ±90) and the corner towers.
  // Streets: ±126 after the map extension (was ±118) — the corner spawns keep
  // their original 10-unit standoff from the boundary. Mirrors main.js. b1105qe: z ±94 with the map 12 deeper each side (the avenue
  // doubled), on the walking path 0.45 up — every ground but the avenue is the walking path now.
  arena2: { p1: { x: -126, y: GROUND_BASE_Y + 0.45, z: -94 }, p2: { x: 126, y: GROUND_BASE_Y + 0.45, z: 94 } },
  factory: { p1: { x: -120, y: GROUND_BASE_Y, z: 77 }, p2: { x: 120, y: GROUND_BASE_Y, z: -77 } },
  factory2: { p1: { x: -100, y: GROUND_BASE_Y, z: -60 }, p2: { x: 100, y: GROUND_BASE_Y, z: 60 } },
  square: { p1: { x: -95, y: GROUND_BASE_Y, z: -45 }, p2: { x: 95, y: GROUND_BASE_Y, z: 45 } },
  // Lobby: edge spawns beside the side walls (user 2026-08-13; was ±30/50) —
  // each team's spawn-screen counter (x ±70) blocks spawn-to-spawn sight.
  // Mirrors main.js.
  lobby: { p1: { x: -83, y: GROUND_BASE_Y, z: 38 }, p2: { x: 83, y: GROUND_BASE_Y, z: 38 } },
  // Station spawns moved ONTO the decks (2026-08-05 experiment): diagonal,
  // opposite platforms, well inside the deck bodies (deck floor 4 → spawn
  // y = GROUND_BASE_Y + 4). The old track-corridor spawns anchored every
  // fight to the railway axis. Old values: p1 (-128, 0), p2 (128, 0).
  // 2026-08-06 (user): deck spawns in the FAR corners (older values ±100/±70,
  // ±128/±70) — x ±128 leaves 7u to the end wall (±135); z ±112 sits just
  // past the corner storage tank (z 102.5–107.5) and 20u off the outer wall
  // (inner face ±132). 2026-08-07: briefly moved to the back-wall pockets
  // (±25/±125) — engagements started too fast; reverted same day (user). b1105qe: z ±128.5, 16.5 further out with the railroad 2.5
  // times as wide — the same 20 off the outer wall, just past the corner tank (z 119–124).
  station: { p1: { x: -128, y: GROUND_BASE_Y + 4, z: -128.5 }, p2: { x: 128, y: GROUND_BASE_Y + 4, z: 128.5 } },
  // Flashpoint: diagonal corner spawns (user 2026-08-10; was ±24 / z 0, 48u
  // apart across the centre slab — the closest opening of any map). NOT a
  // coordinate mirror: the two corners are built differently (the 8u bar sits
  // Flashpoint: spawns INSIDE the two walled corner rooms (user 2026-08-12,
  // to exercise doorway navigation after the waypoint-advance fix): p1 deep
  // in the NW room, p2 = −p1 in its SE mirror. The rooms' WALLS are point-
  // symmetric but their contents are not — the SE room's deep half holds the
  // fenced deck (X 80..108, Z 57..73), so both pairs sit on the L-shaped
  // open floor west of it. With the inward-X teammate rule (see state.js)
  // all four slots land at exactly 10.0u clearance, p4 = −p3, and neither
  // spawn sees the other. Earlier iterations (open-corner spawns ±95/∓47
  // etc.) are in this line's git history. Mirrored in client main.js.
  flashpoint: { p1: { x: -68, y: GROUND_BASE_Y, z: -62 }, p2: { x: 68, y: GROUND_BASE_Y, z: 62 } },
  // THE SCENE MAPS' ROWS, Town to Backrooms (Anomaly) below, SINCE b1105mj (user 2026-11-28: "make scene maps use fixed spawn spots mechanics,
  // just like concept maps do", "use existing initial spawn spots. Other alternate spawn spots are not deleted; just not being used", "For all
  // scene maps, figure out which existing initial spawn sites is more favorable, make the more favorable spots for team1"). A match starts at
  // the homes and a Trio respawn comes on at its slot's own start, as on a concept map (state.js respawnFighterNext): the `more` places, and
  // Spacecraft's `pick`, stay in these rows and nothing reads them. And p1 — team 1's home — is on each of the ten the home that won the more
  // bot matches played from both homes in turn under that rule (Duel and Trio, 1v1 and 2v2; the README's entry of b1105mj has every map's
  // count): where p2's had, the two homes changed hands — each such row says so — and where p1's had, or the two came out even, they stayed.
  // Town: the spawn places (user 2026-10-18) — the homes on the west and east terraces, and four `more` places;
  // a Trio respawn picked among all six by the rule in spawn.js (unseen, user 2026-10-22) until b1105mj. Set by spawn_pick.mjs on the generator's json, each
  // on two metres of clear floor at the floor it stands on. The offline client reads these (getArenaSpawns), no second copy.
  // (The heights re-read on the pieces reading of 2026-10-29 — the terraces' tops as the model's faces have them, 9.46 and
  //  15.54 for 9.4 and 15.6, the road's 0.2 under the street — the same six places.)
  // The homes swapped (b1105il, user 2026-11-15, "switch the initial spawn position between team1 and team2 in map Town."): team 1 (p1) on the east
  // terrace, team 2 (p2) on the west — a 2v2 mate beside its own home as before (mateSpawnFor asks the home, not the slot); the six places, the Trio
  // respawns' pool, unchanged.
  town: { p1: { x: 168, y: GROUND_BASE_Y + 15.54, z: 22 }, p2: { x: -208, y: GROUND_BASE_Y + 9.49, z: 10 },
    more: [{ x: -124, y: GROUND_BASE_Y + 9.49, z: -74 }, { x: 116, y: GROUND_BASE_Y - 0.19, z: -78 }, { x: -104, y: GROUND_BASE_Y - 0.19, z: 118 }, { x: 236, y: GROUND_BASE_Y + 15.51, z: 122 }] },
  // Spacecraft: the two far corners the generator picked (spawn_pick.mjs), until places are set.
  spacecraft: { p1: { x: 198, y: GROUND_BASE_Y, z: -10 }, p2: { x: -200, y: GROUND_BASE_Y, z: -2 },
    more: [{ x: 85, y: GROUND_BASE_Y, z: -20 }, { x: -75, y: GROUND_BASE_Y, z: -11 }, { x: -121, y: GROUND_BASE_Y, z: -3 }, { x: 82, y: GROUND_BASE_Y, z: 21 }, { x: -72, y: GROUND_BASE_Y + -1, z: 31 }, { x: 117, y: GROUND_BASE_Y, z: 69 }, { x: 51, y: GROUND_BASE_Y, z: 112 }, { x: 5, y: GROUND_BASE_Y, z: 115 }], pick: 'random' },
  // Dust: the homes at the long path's gate (north, on the plateau) and the lower yard's south end (user 2026-10-19), and the user's
  // eight more places (the marked plan, 2026-10-22): the plateau's north-west, the sunken channel, the plateau's edge, the site's
  // middle (a metre off the wall), the west, the east passage, the lower yard, and the slope below the south-east roof (3 m under the street — the plan's roof spot, 9.9 m up, moved 7 m
  // north-west onto the slope on the user's green cross of 2026-10-24, 1 m east of the cross for a 2 m clearance).
  // A Trio respawn picked among all ten by the rule in spawn.js until b1105mj. Set by spawn_set.mjs on the generator's json.
  // The homes swapped (b1105mj, user 2026-11-28, "figure out which existing initial spawn sites is more favorable, make the more favorable spots
  // for team1"): of 1,200 bot matches played from both homes in turn, a respawn at its slot's own start, the side that started in the lower yard, at its south end won 59% —
  // team 1 (p1) in the lower yard, at its south end, team 2 (p2) at the long path's gate on the plateau; a 2v2 mate beside its own home as before (mateSpawnFor asks the home, not the slot).
  dust: { p1: { x: 27, y: GROUND_BASE_Y - 2.13, z: 228 }, p2: { x: 49, y: GROUND_BASE_Y + 14.32, z: -65 },
    more: [{ x: -42, y: GROUND_BASE_Y + 12.12, z: -18 }, { x: -25, y: GROUND_BASE_Y - 9.19, z: 33 }, { x: -52, y: GROUND_BASE_Y + 12.12, z: 42 }, { x: 21, y: GROUND_BASE_Y - 0.68, z: 104 }, { x: -86, y: GROUND_BASE_Y - 0.68, z: 118 }, { x: 104, y: GROUND_BASE_Y + 3.92, z: 187 }, { x: -16, y: GROUND_BASE_Y - 2.28, z: 225 }, { x: 69, y: GROUND_BASE_Y - 11.89, z: 234 }] },
  // Warehouse: the homes at the south-west and north-east corners of the doubled yard, and the user's eight more places (the marked
  // plan, 2026-10-22): the copy's south end, its west and east, the middle's west, the middle's east gap, the original's west,
  // its east gap, and south of the standing container. A Trio respawn picked among all ten by the rule in spawn.js until b1105mj.
  // The homes swapped (b1105mj, user 2026-11-28, "figure out which existing initial spawn sites is more favorable, make the more favorable spots
  // for team1"): of 3,600 bot matches played from both homes in turn, a respawn at its slot's own start, the side that started at the yard's north-east corner won 53% —
  // team 1 (p1) at the yard's north-east corner, team 2 (p2) at the south-west corner; a 2v2 mate beside its own home as before (mateSpawnFor asks the home, not the slot).
  warehouse: { p1: { x: 58, y: GROUND_BASE_Y, z: -102 }, p2: { x: -58, y: GROUND_BASE_Y, z: 102 },
    more: [{ x: 18, y: GROUND_BASE_Y, z: -81 }, { x: -46, y: GROUND_BASE_Y, z: -46 }, { x: 34, y: GROUND_BASE_Y, z: -43 }, { x: -28, y: GROUND_BASE_Y, z: -6 }, { x: 26, y: GROUND_BASE_Y, z: 3 }, { x: -36, y: GROUND_BASE_Y, z: 41 }, { x: 44, y: GROUND_BASE_Y, z: 42 }, { x: -20, y: GROUND_BASE_Y, z: 76 }] },
  // CQB: the homes at the yard's east and west ends, team 1 (p1) at the EAST one, team 2 (p2) at the west (user 2026-12-03, with the map of the two homes and the bots'
  // results from each: "swap the team1 and team2 spawn sites." — of 2,400 duels played from both homes in turn the east home's side won 53.3%, of 2,000 2v2 matches 51.8%: the
  // east home walks 51 m to the yard's middle, the west one 64 m around the walled houses before it); a 2v2 mate beside its own home (mateSpawnFor asks the home, not the slot).
  cqb: { p1: { x: 187.4, y: GROUND_BASE_Y, z: 15.5 }, p2: { x: -191.1, y: GROUND_BASE_Y, z: -12.4 } },
  // Camp: the homes at the camp's north-west and south-east corners, 131 m apart, neither in the other's sight — team 1 (p1) at the SOUTH-EAST one, by the tower on legs,
  // team 2 (p2) at the north-west one, at the foot of the platform's steps (user 2026-12-04, with the map of the two homes and the bots' results from each: "swap the team1
  // and team2 spawn sites" — from the homes as they first were, team 1 at the north-west one, team 1 won 47.1% of 4,800 bot duels and 47.4% of 2,000 2v2 matches; from
  // these, 50.4% and 50.1%); a 2v2 mate beside its own home (mateSpawnFor asks the home, not the slot).
  camp: { p1: { x: 144.9, y: GROUND_BASE_Y, z: 262.2 }, p2: { x: -115.7, y: GROUND_BASE_Y, z: -190.8 } },
  // Compound: the homes in the north shed (p1) and the south yard (p2), and the user's eight more places (the marked plan, 2026-10-24):
  // the north-west yard by the parked cars, the yard north of the big building's tank, the north-east road, the yard road north of the
  // big building, the loading strip at the road's west gate and its south half, the yard east of the big building, the south yard east of
  // the shed. A Trio respawn picked among all ten by the rule in spawn.js (by sight, as Town's and Dust's) until b1105mj. Set by spawn_set.mjs on the generator's json.
  compound: { p1: { x: -80, y: GROUND_BASE_Y, z: -247 }, p2: { x: -107, y: GROUND_BASE_Y, z: 220 },
    more: [{ x: -160, y: GROUND_BASE_Y + 1.43, z: -186 }, { x: -139, y: GROUND_BASE_Y, z: -106 }, { x: 87, y: GROUND_BASE_Y, z: -93 }, { x: -134, y: GROUND_BASE_Y, z: 14 }, { x: -241, y: GROUND_BASE_Y, z: 16 }, { x: 3, y: GROUND_BASE_Y, z: 81 }, { x: -234, y: GROUND_BASE_Y, z: 140 }, { x: -32, y: GROUND_BASE_Y, z: 155 }] },
  // Hospital: Cut from the animal_hospital_map glTF (2026-10-28, README: Maps): a single-storey animal hospital, mostly indoors — the long corridor with wards either side, the lobby and the waiting room, the hydrotherapy room at the south end, the fenced lawn to the east; every door opened, the road beyond the fence background.
  // Hospital: the user's marked plan (2026-10-29): the homes on the road's near stretch and in the ward at the corridor's far
  // end, and eight more places — the hydrotherapy room, three wards, the waiting room, the small room off the corridor, the lawn by
  // the gate (its floor 0.34 m down) and the road's far stretch. The rule in spawn.js, as the Backrooms', until b1105mj. (Before them the
  // generator's own twelve places, 2026-10-28.)
  hospital: { p1: { x: 66, y: GROUND_BASE_Y, z: -133 }, p2: { x: -97, y: GROUND_BASE_Y, z: 166 },
    more: [{ x: -96, y: GROUND_BASE_Y, z: -163 }, { x: -55, y: GROUND_BASE_Y, z: -116 }, { x: 26, y: GROUND_BASE_Y - 1.36, z: -67 }, { x: -131, y: GROUND_BASE_Y, z: -28 }, { x: -57, y: GROUND_BASE_Y, z: 27 }, { x: 71, y: GROUND_BASE_Y - 0.56, z: 72 }, { x: -49, y: GROUND_BASE_Y, z: 73 }, { x: -154, y: GROUND_BASE_Y, z: 86 }] },
  // District: a first set (2026-10-29): the homes at the ring road's NW and SE corners, the other corners and the mid-sides,
  // the inner street west and the station forecourt under its canopy's west end; the user's marks to come. The rule in spawn.js,
  // as the Backrooms', until b1105mj. (The arena's origin moved 39 m south when the plaza came in, and this row kept the old units for a round:
  // p2 stood in the dark beside the plaza — user 2026-10-29, "the enemy bot is spawning outside the map wall". The tenth then
  // stood at 63,398 on the backdrop plate behind the station building, which is walled from the city, the forecourt and the
  // platforms alike: a bot spawned there never came out, no bot came in — moved the second day. Set by spawn_set.mjs on the
  // generator's json. The inner street west, -177,36, was taken out on the user's call the same day, b1026l: nine places.)
  // The homes swapped (user 2026-11-02, "swap the initial spawn spot for Team1 and Team2"): team 1 (p1) at the SE corner, team 2
  // (p2) at the NW — a 2v2 mate beside its own home as before; the nine places, the Trio respawns' pool, unchanged.
  district: { p1: { x: 351, y: GROUND_BASE_Y, z: 202 }, p2: { x: -353, y: GROUND_BASE_Y, z: -510 },
    more: [{ x: 351, y: GROUND_BASE_Y, z: -510 }, { x: -353, y: GROUND_BASE_Y, z: 202 }, { x: -353, y: GROUND_BASE_Y, z: -154 }, { x: 351, y: GROUND_BASE_Y, z: -154 }, { x: -1, y: GROUND_BASE_Y, z: -510 }, { x: -1, y: GROUND_BASE_Y, z: 202 }, { x: -105, y: GROUND_BASE_Y, z: 318 }] },
  // Neon: the user's places (2026-11-01, "use these as spawn spots"): the two teams' homes at model (-33.3, 52.2) and
  // (35.5, 11.5) and three more, all on the street or the lots' paving. Set by spawn_set.mjs x,z,y on the solid reading's json —
  // the third number names the walked floor nearest the user's feet. A sixth, at the junction under the 12.9 m deck (model
  // (-1.1, 36.6)), came out the same day ("remove spot 3"). (The first set of eight, 2026-10-31, is gone.)
  // The homes swapped (b1105kw, user 2026-11-24, "switch the initial spawn spots for team1 and team2 in Neon."): team 1 (p1) at the north-east
  // place, model (35.5, 11.5), team 2 (p2) at the south-west one, model (-33.3, 52.2) — a 2v2 mate beside its own home as before (mateSpawnFor
  // asks the home, not the slot); the five places, the Trio respawns' pool, unchanged.
  neon: { p1: { x: 191.9, y: GROUND_BASE_Y, z: -115.3 }, p2: { x: -83.2, y: GROUND_BASE_Y + 0.61, z: 47.2 },
    more: [{ x: 149.9, y: GROUND_BASE_Y + 0.61, z: 111.3 }, { x: 129, y: GROUND_BASE_Y + 0.61, z: -136.3 }, { x: -84.8, y: GROUND_BASE_Y + 0.61, z: -91.7 }] },
  // Backrooms: the homes at the north-west and south-east corners, and the user's eight more places (the marked plan, 2026-10-22):
  // the north-east corner, both sides of the north T, under the box, the west wall's gap, the two corridors by the vents
  // (each at its corridor's middle), and the south-west corner. The rule in spawn.js, no longer at random (user 2026-10-22), until b1105mj.
  // The homes swapped (b1105mj, user 2026-11-28, "figure out which existing initial spawn sites is more favorable, make the more favorable spots
  // for team1"): of 1,200 bot matches played from both homes in turn, a respawn at its slot's own start, the side that started at the south-east corner won 58% —
  // team 1 (p1) at the south-east corner, team 2 (p2) at the north-west corner; a 2v2 mate beside its own home as before (mateSpawnFor asks the home, not the slot).
  backrooms: { p1: { x: 84, y: GROUND_BASE_Y, z: 68 }, p2: { x: -88, y: GROUND_BASE_Y, z: -92 },
    more: [{ x: 84, y: GROUND_BASE_Y, z: -96 }, { x: -45, y: GROUND_BASE_Y, z: -67 }, { x: -19, y: GROUND_BASE_Y, z: -66 }, { x: 37, y: GROUND_BASE_Y, z: -20 }, { x: -87, y: GROUND_BASE_Y, z: -6 }, { x: -64, y: GROUND_BASE_Y, z: 54 }, { x: -50, y: GROUND_BASE_Y, z: 66 }, { x: -92, y: GROUND_BASE_Y, z: 79 }] },
  // Backrooms (Anomaly): the same hall and places as Backrooms.
  // The homes swapped (b1105mj, user 2026-11-28, "figure out which existing initial spawn sites is more favorable, make the more favorable spots
  // for team1"): of 1,200 bot matches played from both homes in turn, a respawn at its slot's own start, the side that started at the south-east corner won 59% —
  // team 1 (p1) at the south-east corner, team 2 (p2) at the north-west corner; a 2v2 mate beside its own home as before (mateSpawnFor asks the home, not the slot).
  backrooms_anomaly: { p1: { x: 84, y: GROUND_BASE_Y, z: 68 }, p2: { x: -88, y: GROUND_BASE_Y, z: -92 },
    more: [{ x: 84, y: GROUND_BASE_Y, z: -96 }, { x: -45, y: GROUND_BASE_Y, z: -67 }, { x: -19, y: GROUND_BASE_Y, z: -66 }, { x: 37, y: GROUND_BASE_Y, z: -20 }, { x: -87, y: GROUND_BASE_Y, z: -6 }, { x: -64, y: GROUND_BASE_Y, z: 54 }, { x: -50, y: GROUND_BASE_Y, z: 66 }, { x: -92, y: GROUND_BASE_Y, z: 79 }] },
  // Airport: ground level right at the mouth of a corner ramp (ramp x-span
  // 88..130, feet at |z| 50). 2026-08-08 (user): ±118/±72 -> ±130/±56, 6u
  // off the foot, with the 2v2 teammate offset stepping AWAY from centre so
  // the pair lands 6u + 18u out on BOTH sides — mirrored distances are what
  // matter (the original plain +Z offset gave one team 10u and the other
  // 34u, so the near team always won the climb race and the far team spent
  // the match fighting on the ground).
  airport: { p1: { x: -130, y: GROUND_BASE_Y, z: -56 }, p2: { x: 130, y: GROUND_BASE_Y, z: 56 } }
};

function materializeSurface(surface) {
  if (surface.type === 'ramp') {
    const { minX, maxX, minZ, maxZ, maxTop, axis, lowY, highY } = surface;
    const lowEnd = axis === 'x' ? minX : minZ;
    const highEnd = axis === 'x' ? maxX : maxZ;
    const span = (highEnd - lowEnd) || 1;
    const dy = highY - lowY;
    // type/axis/lowY/highY are kept on the materialized surface so bot-side
    // consumers (nav grid, surface-aware LoS) can reason about the slope.
    return { minX, maxX, minZ, maxZ, maxTop, type: 'ramp', axis, lowY, highY, heightAt(x, z) {
      const v = axis === 'x' ? x : z;
      const t = (v - lowEnd) / span;
      const c = Math.max(0, Math.min(1, t));
      return lowY + dy * c;
    } };
  }
  if (surface.type === 'plane') {
    // a sloped floor in any direction: y0 at the rectangle's (minX, minZ) corner, gx and gz the rise per unit
    // along x and z (the glTF maps' slopes; the axis ramp above is the case of one axis)
    // (deck: the slope is part of an elevated deck on an open frame — physics.js sightHitsSurface lets sight pass under it)
    const { minX, maxX, minZ, maxZ, maxTop, y0, gx, gz, deck } = surface;
    return { minX, maxX, minZ, maxZ, maxTop, type: 'plane', y0, gx, gz, ...(deck ? { deck: true } : {}), heightAt(x, z) { return y0 + gx * (x - minX) + gz * (z - minZ); } };
  }
  const { minX, maxX, minZ, maxZ, maxTop, top, type, lid } = surface;
  return { minX, maxX, minZ, maxZ, maxTop, type, lid, heightAt: () => top };   // (lid kept: the generator marks a thing's own top — a crate's — where every other surface, 'flat' or 'plane', is a floor a body walks; the client's fade keeps floors out of its things by this)
}

function buildGeneratedArena(mapKey) {
  const data = GENERATED_ARENA_COLLISION_DATA[mapKey];
  return {
    mapKey,
    obstacles: [...makeBoundaryObstacles(mapKey), ...data.obstacles],
    surfaces: data.surfaces.map(materializeSurface),
    spawns: ARENA_SPAWNS[mapKey],
    ladders: ARENA_LADDERS[mapKey] ?? [],   // the map's ladders (ladder.js), hand-set rows as the spawns are
    pads: ARENA_PADS[mapKey] ?? [],         // the map's transporters (pads.js), hand-set rows as the ladders are
    ceil: MAP_BOUNDARY[mapKey]?.ceil   // the map's ceiling (units over the street) where it has one: the cap on every body's feet (movement.js)
  };
}

const ARENAS = {
  arena1: buildPlainField(),
  arena2: buildGeneratedArena('arena2'),
  factory: buildGeneratedArena('factory'),
  factory2: buildGeneratedArena('factory2'),
  square: buildGeneratedArena('square'),
  lobby: buildGeneratedArena('lobby'),
  station: buildGeneratedArena('station'),
  flashpoint: buildGeneratedArena('flashpoint'),
  airport: buildGeneratedArena('airport'),
  backrooms: buildGeneratedArena('backrooms'),
  backrooms_anomaly: buildGeneratedArena('backrooms_anomaly')
};

// A box whose top is a floor — a surface lies on it (a deck's body, a crate, a car's roof) — is one a body steps
// onto when its feet are within SURFACE_STEP_HEIGHT of that top, so it holds no such body (physics.js boxHoldsAt).
// Marked once, the first time an arena is asked for.
function markFloorTops(arena) {
  // (2026-10-25: each box asks the point index for the surfaces whose footprint can touch its own — the pass over every box
  //  times every floor, 22,666 × 16,878 on Compound, was 0.8 s on a fast core at an arena's first use, on the server's boot
  //  and the client's map load alike; the same surfaces answer, so the same boxes are marked)
  for (const o of arena.obstacles) {
    o.floorTop = false;
    if (o.topBuffer == null) continue;   // (a wall: never stepped onto)
    const near = obstaclesNearPoint(arena.surfaces, (o.minX + o.maxX) / 2, (o.minZ + o.maxZ) / 2, Math.max(o.maxX - o.minX, o.maxZ - o.minZ) / 2 + 0.02);
    for (let k = 0; k < near.length; k += 1) {
      const s = near[k];
      if (Math.abs(s.maxTop - o.maxY) > 0.3) continue;
      if (s.minX > o.maxX + 0.01 || s.maxX < o.minX - 0.01 || s.minZ > o.maxZ + 0.01 || s.maxZ < o.minZ - 0.01) continue;
      o.floorTop = true; break;
    }
  }
  arena.floorTopsMarked = true;
}

// THE MAPS' DATA AS FILES (2026-10-29, the second day; user: "cost down the run in District"): the seven modelled maps'
// collision data — hospital, district, compound, warehouse, dust, town, spacecraft: 7.8 MB of this file's 8.3 MB in the
// client's bundle, parsed at every start for whatever map was played — lives beside each map's model and grid as
// client/public/maps/<mapKey>_data.json (shared/tools/maps/data_install.mjs writes one from a generator's json) and is
// registered here before the arena is asked for: the client fetches it when the map is picked (warmMapData), the
// server's warm-up reads it (warmup.js), the tests and tools import shared/tools/maps/arena_files.mjs. The concept
// maps' data stays in this file. What the seven blocks' own comment lines said (the by-hand edits are in the data):
//   hospital: 1746 boxes and 694 floors from the animal_hospital_map_optimized glTF (0.37 m per model unit, the user's pick with the map scale test, 2026-10-28; the served copy in metres, its doors swung open, 2026-10-29) by shared/tools/glb_collision.mjs: crop x -28.924999999999997 z -1.8999999999999986 (metres) at the origin, 4 units per metre, the street at y 0.
//   district: 9326 boxes and 8701 floors from glb_parts_collision.mjs on the served copy of the Jujutsu Shenanigans model without its pictures (2026-10-29, the second cut: a ramp's plane over its face alone, a face over 56 degrees a box; README: Maps) by shared/tools/glb_collision.mjs: crop x -25.75 z 35.45 (metres) at the origin, 4 units per metre, the street at y 0.
//   compound: 22664 boxes and 16878 floors from cs_compound_served134.glb (1.34 m per model unit), SCALE 4 GROUND -0.094 CELL 0.25 EXCLUDE Object_83 MARGIN 2 LOW_MAX 1.5 WALK_MAX 8 HEADROOM 2 UNDER_STREET 0.45 STREET_BAND 0.3 WINDING 1 FILL -17,-14,15,15.4,6.894, crop -75.04 75.04 -85.76 88.44 (2026-10-24: treads — slim strips between higher things carry a lid) by shared/tools/glb_collision.mjs: crop x 0 z 1.3399999999999963 (metres) at the origin, 4 units per metre, the street at y 0.
//   compound, by hand: by hand, the user 2026-11-03 (b1102p): the yellow car and the blue flatbed truck by the curved wall, model x −44.65..−37.85 z −39.3..−32.95, are seven boxes with lids in place of the reading's 141 boxes, 123 floors and 30 slopes — the car's body to 1.49 m in two boxes and its cabin to 2.09 m, the truck's cab to 2.89 m and its bed to its boards' 2.34 m in three boxes along its turn, the cab and the bed reaching into the wall, and (b1102r, "Leave a walkable path there to match the visual gap there") the gap between the car and the bed open from the west as a path 1.35 m wide (shared/tools/maps/data_boxes.mjs; README: Compound): a one-unit slope behind the car had led the route grid onto its roof where no body climbs, and a bot sent that way stood against the car; a regeneration must put them back
//   compound, by hand: by hand, the user 2026-11-03 (b1102p), "use the same simple cbox logic": the farm trailer behind the curved wall, model x −42.1..−37.45 z −33.01..−28.2, is five boxes with lids in steps along its 45° turn, to its boards' 2.39 m, in place of the reading's 65 boxes, 36 floors and 17 slopes — the reading had left two slots in its bed down to the ground, and a bot that came over the wall from the new truck boxes dropped into one and stayed; a regeneration must put them back
//   compound, by hand: by hand, the user 2026-11-03 (b1102q), "modify the cboxes of these two as well. And fill the gap with cboxes as well so the unit won't fall into that pit": the two farm trailers by the curved wall and the black fence, model x −34.7..−27.55 z −33.05..−26.55, are one staircase of ten boxes with lids, to their boards' 2.47 and 2.31 m, in place of the reading's 129 boxes, 73 floors and 41 slopes — the gap between them and the pocket between them and the wall (2.8 by 4.3 m of ground walled in, a pit no body left) filled, the boxes on that side reaching into the wall; a regeneration must put them back
//   warehouse: 798 boxes and 676 floors from the doubled yard with the six marked containers opened at both ends (glb_open_ends.mjs 9,29,31; user 2026-10-22) by shared/tools/glb_collision.mjs: crop x 5 z 8 (metres) at the origin, 4 units per metre, the street at y 0.
//   dust: 4616 boxes and 3141 floors from restored: the data of 2026-10-24 before the kerb rule by shared/tools/glb_collision.mjs: crop x 49.800000000000004 z -32 (metres) at the origin, 4 units per metre, the street at y 0.
//   dust, by hand: by hand, the user 2026-10-24: a 13 m "invisible pillar" at model x 64.4..64.9 z −35.65..−34.4 removed — the generator read something there; nothing is seen in the game: {"minX": 58.4, "maxX": 60.4, "minZ": -14.6, "maxZ": -9.6, "minY": 0, "maxY": 52}. The slot it left, between the deck's parapet and the 4.2 m thing east of it, is a shelf at the deck's height instead — a body jumping the parapet fell to the street in it and was parked there, the same day
//   dust, by hand: by hand, the user 2026-10-24: an 11.5 m "invisible pillar" at model x 72.9..73.4 z −30.4..−30.15, in the crate row, removed: {"minX": 92.4, "maxX": 94.4, "minZ": 6.4, "maxZ": 7.4, "minY": 0, "maxY": 46}. Its seam between the crates is crate-high and solid instead, and the crate stack has a floor on its top (surfaces) — a body got down the seam to the street and was parked there, the same day
//   dust, by hand: by hand, the user 2026-10-24: the guard along the deck's north edge, x 38.15..41.4 z −16.4 in the model, lowered from 15.12 to the deck's top — a body on the deck walks off the 3.2 m drop here; the generator writes 15.12, so a regeneration must lower it again
//   dust, by hand: by hand, the user 2026-10-24: the thin slot at model x 63.65..64.4 z −1.4..1.85 — a 0.25 m column between a wall and a crate the push-out parked a body in after a jump — filled solid
//   dust, by hand: by hand, the user 2026-10-24: the pocket among the crates at model x 72.4..74.17 z −29.65..−27.9 — a 0.6 m ramp floor walled by 3 m crates, entered over the 1.4 m lip on its south — filled to the crates' 3 m
//   dust, by hand: by hand, the user 2026-10-24: the 1.8 m ledge beside the deck at model x 73.9..74.9 z 18.85..31.85 gets a floor on its top — three 1.8 m things the generator left topless, so a body jumping onto them slid off
//   dust, by hand: by hand, the user 2026-10-24, with the slot above: the 1.3 m crate east of the slot, model x 64.4..65.54 z −1.15..1.6, gets a floor on its top — a body jumping west lands on it instead of being pushed about inside it
//   dust, by hand: by hand, the user 2026-10-24: the floor of the shelf where the 13 m pillar stood, model x 64.4..64.9 z −35.65..−34.4, at the deck's height
//   dust, by hand: by hand, the user 2026-10-24: the crate stack at model x 72.7..74.15 z −32.8..−29.9 — five topless 2.1–2.2 m crates, the second pillar's row — gets a floor on its top, so a body coming down on it stands instead of dropping between the crates
//   town: 7258 boxes and 4609 floors from restored: the data of 2026-10-24 before the kerb rule by shared/tools/glb_collision.mjs: crop x -0.5 z -10 (metres) at the origin, 4 units per metre, the street at y 0.
//   town, by hand: by hand, the user 2026-10-28: a 1.5 m "invisible wall" on the roof's east edge at model x -37..-36.75 z 1.25..2 removed — the generator read something; the model has the parapet top there: {"minX": -146, "maxX": -145, "minZ": 45, "maxZ": 48, "minY": 22, "maxY": 28}
//   town, by hand: by hand, the user 2026-10-28: the small building's roof at model x -42.98..-36.75 z -2.16..5.75 — "smooth and no pit": the slab under the whole roof, 5.5..6.15 m, where the generator left a 25 cm slot along the east edge, a 1.2 m notch at z 1..2.25 and a hole at the north edge x -38.5..-37.75, each a drop into the building or the street
//   town, by hand: the stepped block in the roof's middle, model x -41.44..-38.34 z 0.16..3.16: its eleven column boxes above are cut to the roof and it is read as the generator reads a flight — a plane up each side (6.15 -> 7.54 m over 0.97 m), the top a lidded body, skirts along the two ends where the plane stands more than a step over the roof
//   town, by hand: by hand, the user 2026-10-28, with the slab above: the small building's roof as one floor at 6.15 m — the eleven lids of the stepped block in its middle removed; a plane up each side of the block and its lidded top
//   town, by hand: by hand, the user 2026-11-04 (b1104a): the yellow tanker truck, model x 2.67..12.71 z -27.61..-24.59 — its 110 boxes walls from the street (no topBuffer, the bottoms down to the street, the plans as the reading made them) and the 106 floors and 4 slopes on it gone (shared/tools/maps/data_solid.mjs; README: Town): units stepped onto its slices and walked under its belly, and rounds flew under it; a regeneration must do it again
//   town, by hand: by hand, the user 2026-11-04 (b1104h): the car on the raised deck, model x 52.69..58.54 z 15.79..18.33 — two boxes with lids standing from the deck (3.88 m) as Compound's car, its body to 5.20 m and its cabin (x 54.70..57.40 z 15.95..18.17) to 5.90 m, in place of the reading's 6 boxes, 9 floors and 9 slopes (shared/tools/maps/data_boxes.mjs with a base; README: Town); a regeneration must do it again
//   town, by hand: by hand, the user 2026-11-04 (b1104i): six street cars and vans as the deck car — a body box to the bonnet's height and a cabin box over the roof's span, from the street, in place of their 70 boxes, 66 floors and 16 slopes (shared/tools/maps/data_boxes.mjs, the six commands in its README; README: Town); a regeneration must do it again
//   town, by hand: by hand, the user 2026-11-04 (b1104i): the underground ramp by Building 11 — its two side kerbs down to the street (-0.2) with the six floors on them, its two side walls' tops down to -2.2, so a unit walks off the street onto the slope and one on the slope is still held (tools README: Town's underground ramp); a regeneration must do it again
//   spacecraft: 3329 boxes and 1780 floors from restored: the data of 2026-10-24 before the kerb rule by shared/tools/glb_collision.mjs: crop x 62 z -35 (metres) at the origin, 4 units per metre, the street at y 0.
//   cqb: 1026 boxes and 589 floors (1023 and 590 until b1105qi, 2026-12-05, at the user's word: three boxes for bodies alone, as tall as the fence behind them and with no lid, fill the strip between the tyre row, z -127.26, and the walls behind it, x -66.48..-15.46; and the lid of the 0.62-deep step before the 3.45 thing at x -98.66..-88.12, z -48.32..-40.96 is taken out, a stair the route grid walked and no body could) from the Military Forest scene's own objects (2026-12-03, b1105pd to b1105pg on PT, docs/history/1.0.2.md): one box a wall panel, a thing, a barrel, a layer of a sandbag wall; a lid on every thing and window sill, a pad between a thing and the wall it stands against. Its generator read the pack's Blender file and is outside the repository, as that file is.
//   camp: 847 boxes and 498 floors (848 and 499 until b1105pw, 2026-12-04: the one block that stood alone between two rows of blocks west of the south-east home taken out with its lid, at the user's word) from the same scene's own objects (2026-12-04, b1105pj and b1105pk on PT, docs/history/1.0.2.md): CQB's reading, and a tent its walls with a doorway and its roof from 2.2 m up, a vehicle its parts along its own length, the tower on legs its four posts and its tank. Its generator is outside the repository, as CQB's.
export const FILE_DATA_MAPS = ['hospital', 'district', 'compound', 'warehouse', 'dust', 'town', 'spacecraft', 'neon', 'cqb', 'camp'];
export const generatedDataFile = (mapKey) => `maps/${mapKey}_data.json`;
export function hasGeneratedData(mapKey) { return !!GENERATED_ARENA_COLLISION_DATA[mapKey]; }
export function registerGeneratedData(mapKey, data) {
  if (!data || !Array.isArray(data.obstacles) || !Array.isArray(data.surfaces)) throw new Error(`arena data for ${mapKey}: no obstacles and surfaces`);
  GENERATED_ARENA_COLLISION_DATA[mapKey] = data;
  delete ARENAS[mapKey];
}
// (b1105im, the client's ONE MAP IN HAND — main.js: a map's file data let go again, with the arena built from it. Only a map whose data is a file's can be read
// again, so no other map's is ever dropped; true when something went.)
export function dropGeneratedData(mapKey) {
  if (!FILE_DATA_MAPS.includes(mapKey) || !GENERATED_ARENA_COLLISION_DATA[mapKey]) return false;
  delete GENERATED_ARENA_COLLISION_DATA[mapKey];
  delete ARENAS[mapKey];
  return true;
}
export function getArena(mapKey) {
  let base = ARENAS[mapKey];
  if (!base) {   // (a map whose data came as a file, built the first time it is asked for)
    if (!GENERATED_ARENA_COLLISION_DATA[mapKey]) throw new Error(FILE_DATA_MAPS.includes(mapKey) ? `arena data for ${mapKey} not loaded: read ${generatedDataFile(mapKey)} and registerGeneratedData it first` : `No arena data for map: ${mapKey}`);
    base = ARENAS[mapKey] = buildGeneratedArena(mapKey);
  }
  const arena = base;
  if (!arena.floorTopsMarked) markFloorTops(arena);
  return arena;
}

export function getArenaObstacles(mapKey) { return getArena(mapKey).obstacles; }
export function getArenaSurfaces(mapKey) { return getArena(mapKey).surfaces; }
export function getArenaSpawns(mapKey) { return getArena(mapKey).spawns; }
export function getArenaLadders(mapKey) { return getArena(mapKey).ladders ?? []; }
export function getArenaPads(mapKey) { return getArena(mapKey).pads ?? []; }
// Modelled maps (client buildGlbArena): the play extent, and the collision data's own boxes without
// the runtime perimeter — the offline client raises its own perimeter (addBoundaryIndicator).
export function getArenaBounds(mapKey) { return MAP_BOUNDARY[mapKey] ?? { halfX: 138, halfZ: 138 }; }
export function getGeneratedObstacles(mapKey) { return GENERATED_ARENA_COLLISION_DATA[mapKey]?.obstacles ?? []; }
