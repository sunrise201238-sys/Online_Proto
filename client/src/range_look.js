// range_look.js — THE SHOOTING RANGE, REBUILT IN TOWN'S MANNER (b1105pz; user 2026-12-04: "Apply the visual texturing to all other
// concept maps. PT and 1.0.3 (online and offline). Including shooting range (an offline only map); you have more freedom than visuals in
// map shooting range, let's see how you can revamp this one.")
//
// The range keeps everything it is used for, where it was: the three lanes and their sign dummies at the target line (z -70; the targets,
// their screens and the RESET cube are setupRangeTargets', main.js), the floor's line every 10 units from the target line with its number
// painted in front of every lane (now on to the 150 line at the back, by the RESET cube; to the 120 until then), the 50 and the 100 lines red and wide (the 100 the player starts on), the two tall dividers between the
// lanes, the play area and its edge. What is new is the place it stands in, every piece of it decor but the props at the back:
//   - an outdoor range's ground: cast slabs to the target line, a sand apron under the targets;
//   - an earth backstop behind the targets, its face sloping up to a timber cap, across the whole width;
//   - walls of blocks on both sides and behind the firing area, beyond the edge, that fade when they stand between the camera and the
//     unit (as Flashpoint's spawn rooms do);
//   - the dividers riveted steel baffles, each on a concrete foot;
//   - each lane's name painted on the floor before its target: STATIC, WALK, SPRINT;
//   - the distance of every 10 line on both side walls, at eye height, besides the floor;
//   - at the back, by the RESET cube: ammunition crates, a bench and two tables, low enough to see and shoot over (props that block a body
//     as any crate does);
//   - floodlights on masts at the corners.
// Then the whole of it is drawn in Town's manner (townstyle.js) by the kinds this returns.
//
// It is handed what it builds with (three.js, the scene, the page's helpers), so the PT site's page, built apart, runs the same module.

export const RANGE_LANES = [{ x: -100, name: 'STATIC' }, { x: -40, name: 'WALK' }, { x: 70, name: 'SPRINT' }];

export function buildRangeLook({ THREE, scene, arenaDecor, addBlockingBox, addBoundaryIndicator, registerWallFade, targetZ }) {
  const add = (mesh) => { scene.add(mesh); arenaDecor.push(mesh); return mesh; };
  const box = (sx, sy, sz, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat); m.position.set(x, y, z); return add(m); };
  const flat = (w, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); return add(m); };
  const std = (color, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness });
  // a word or a number painted flat: a canvas picture on a plane (left as it is by the style: it wears its own picture)
  const painted = (text, w, h, px, colour, font = 'system-ui') => {
    const c = document.createElement('canvas'); c.width = Math.round(px * w / h); c.height = px;
    const g = c.getContext('2d'); g.fillStyle = colour; g.font = `bold ${Math.round(px * 0.78)}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, c.width / 2, px * 0.54);
    return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true }));
  };

  // ---- the materials (their kinds at the end)
  const floorMat = std(0xb9c2cf, 0.9);        // the slabs, as light as the hall's floor was
  const apronMat = std(0xb8a27c, 1.0);        // sand under the targets
  const bermMat = std(0x7d6347, 1.0);         // the earth backstop
  const timberMat = std(0x6b4a2c, 0.9);       // its cap, the bench's legs
  const wallMat = std(0xa9a294, 0.85);        // the walls of blocks
  const capMat = std(0x8a857a, 0.8);          // their copings
  const baffleMat = std(0x7d8794, 0.7);       // the dividers
  const footMat = std(0x9a9a92, 0.9);         // a divider's foot
  const crateMat = std(0x9a7446, 0.85);       // crates, the bench's seat, the tables' tops
  const steelMat = std(0x56606c, 0.7);        // the tables' frames, the masts
  const stripeMat = std(0x6b7686, 0.8);       // the floor's lines, every 10
  const landmarkMat = std(0xd43c30, 0.8);     // the 50 and the 100: red (user 2026-11-29: "make the 100 distance line red")
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff4d0, emissive: 0xfff4d0, emissiveIntensity: 0.9, roughness: 0.4 });

  // ---- the ground: slabs over the shared ground, as the hall's floor lay; sand from the target line back to the backstop
  flat(300, 340, floorMat, 0, 0.005, 0);
  flat(300, 26, apronMat, 0, 0.009, targetZ - 8);
  addBoundaryIndicator(130, 85, 14);

  // ---- the lines and their numbers, as they were: a line every 10 units from the target line, its number on it before every lane
  for (let d = 10; d <= 150; d += 10) {
    const z = targetZ + d;
    if (z > 80) break;
    const landmark = d === 50 || d === 100;
    flat(256, landmark ? 0.9 : 0.5, landmark ? landmarkMat : stripeMat, 0, 0.02, z);
    for (const lane of RANGE_LANES) { const n = painted(String(d), 18, 9, 128, '#4a5568'); n.rotation.x = -Math.PI / 2; n.position.set(lane.x, 0.03, z); add(n); }
    // (the same number on both side walls at eye height, read from anywhere in the hall)
    for (const side of [-1, 1]) {
      const plate = painted(String(d), 7, 3.5, 96, landmark ? '#b8322a' : '#2e3642');
      plate.position.set(side * 131.9, 5.4, z); plate.rotation.y = -side * Math.PI / 2; add(plate);
    }
  }
  // each lane's name, painted before its target
  for (const lane of RANGE_LANES) { const n = painted(lane.name, 26, 5.2, 96, '#3a4452'); n.rotation.x = -Math.PI / 2; n.position.set(lane.x, 0.03, targetZ + 5); add(n); }

  // ---- the backstop: earth from wall to wall behind the targets, its face sloping up to a timber cap
  // (its foot just beyond the play area's edge behind the targets, z -85: the face rises 16 over 10 to the top, the bank behind it)
  const FOOT = -86;
  const slope = new THREE.Mesh(new THREE.BoxGeometry(300, 1, Math.hypot(10, 16)), bermMat);
  slope.rotation.x = Math.atan2(16, 10); slope.position.set(0, 8, FOOT - 5); add(slope);
  box(300, 16, 16, bermMat, 0, 8, FOOT - 18);
  box(300, 1.4, 3, timberMat, 0, 16.7, FOOT - 11.5);

  // ---- the walls of blocks: both sides from the backstop to the back, and across the back behind the firing area; each fades when it
  // stands between the camera and the unit (its own material, as every fading piece has)
  const wall = (sx, sz, x, z) => {
    const m = box(sx, 12, sz, wallMat.clone(), x, 6, z);
    registerWallFade(m, { minX: x - sx / 2, maxX: x + sx / 2, minY: 0, maxY: 12, minZ: z - sz / 2, maxZ: z + sz / 2, occlude: true });
    const cap = box(sx + 0.6, 0.8, sz + 0.6, capMat.clone(), x, 12.4, z);
    registerWallFade(cap, { minX: x - sx / 2 - 0.3, maxX: x + sx / 2 + 0.3, minY: 12, maxY: 12.8, minZ: z - sz / 2 - 0.3, maxZ: z + sz / 2 + 0.3, occlude: true });
  };
  wall(3, 186, -133.5, -2); wall(3, 186, 133.5, -2);
  wall(270, 3, 0, 89.5);

  // ---- the dividers: steel baffles where the two tall dividers stand (the same boxes, the same collision), each on a concrete foot
  for (const dx of [-80, 0]) {
    addBlockingBox({ x: dx, y: 15, z: -55, sx: 0.6, sy: 30, sz: 40, material: baffleMat });
    box(1.2, 0.6, 40.6, footMat, dx, 0.3, -55);   // (slim and low: a body standing against the baffle stands beside it)
  }

  // ---- at the back, by the RESET cube: crates, a bench and two tables, all low (cover clutter: seen and shot over)
  for (const [x, z, s] of [[-118, 80, 2.4], [-114.5, 80.5, 2.4], [-116, 76.8, 2.0], [116, 80, 2.4], [112.5, 79.6, 2.0], [119, 76.5, 2.2]]) {
    addBlockingBox({ x, y: s / 2, z, sx: s, sy: s, sz: s, material: crateMat });
  }
  for (const x of [-70, 70]) {   // the tables: a top on a frame
    addBlockingBox({ x, y: 2.2, z: 80, sx: 14, sy: 0.4, sz: 3.6, material: crateMat });
    for (const fx of [-6, 6]) box(0.5, 2, 3.2, steelMat, x + fx, 1, 80);
  }
  addBlockingBox({ x: 0, y: 1.1, z: 84, sx: 22, sy: 0.4, sz: 2.2, material: crateMat });   // the bench, against the back wall
  for (const fx of [-9, 0, 9]) box(0.5, 0.9, 1.8, timberMat, fx, 0.45, 84);

  // ---- floodlights on masts at the corners, beyond the walls
  for (const [x, z] of [[-140, -60], [140, -60], [-140, 70], [140, 70]]) {
    box(1, 30, 1, steelMat, x, 15, z);
    const head = box(6, 2, 1.2, lampMat, x - Math.sign(x) * 2, 30, z); head.rotation.y = Math.sign(x) * 0.6;
  }

  return {
    kinds: [[floorMat, 'terrain:concrete:4'], [apronMat, 'terrain:sand:2'], [bermMat, 'terrain:earth'], [timberMat, 'wood'], [wallMat, 'brick'], [capMat, 'concrete'],
      [baffleMat, 'steel'], [footMat, 'concrete'], [crateMat, 'wood'], [steelMat, 'steel'], [stripeMat, 'skip'], [landmarkMat, 'skip'], [lampMat, 'skip']]
  };
}
