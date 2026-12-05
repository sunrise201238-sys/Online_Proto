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
    // (the same number on both side walls at eye height, read from anywhere in the hall; the 50, the 100 and, since b1105qd,
    //  the 150 in red — user 2026-12-05: "Make the 150 on the wall red though.")
    for (const side of [-1, 1]) {
      const plate = painted(String(d), 7, 3.5, 96, landmark || d === 150 ? '#b8322a' : '#2e3642');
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
  // (the back wall well behind the firing area's back edge, z 85, b1105qc; user 2026-12-05: "move the back wall in shooting range
  //  backward so player's view won't be interfered by it when standing around 150 distance": the camera rides 13 behind its unit and 2
  //  aside, 13.8 at the most with the free view's pitch, so behind a unit at the edge it reaches z 99; the wall's face stands at 110.5,
  //  where it stood at 88 and the camera behind a unit at the 150 line, z 80, was behind it. The side walls run on to meet it.)
  // (b1105qf; user 2026-12-05, of it: "a lil bit more backward.": its face at 120.5, 10 further back — 35.5 behind the edge, 21.5 beyond
  //  the farthest the camera reaches there)
  const BACK = 122, SIDE_FROM = -95, SIDE_TO = BACK + 1.5;
  for (const sx of [-1, 1]) wall(3, SIDE_TO - SIDE_FROM, sx * 133.5, (SIDE_FROM + SIDE_TO) / 2);
  wall(270, 3, 0, BACK);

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
  addBlockingBox({ x: 0, y: 1.1, z: 84, sx: 22, sy: 0.4, sz: 2.2, material: crateMat });   // the bench, at the firing area's back edge
  for (const fx of [-9, 0, 9]) box(0.5, 0.9, 1.8, timberMat, fx, 0.45, 84);

  // ---- floodlights on masts at the corners, beyond the walls (the back two by the back wall's corners since b1105qc)
  for (const [x, z] of [[-140, -60], [140, -60], [-140, BACK - 10], [140, BACK - 10]]) {
    box(1, 30, 1, steelMat, x, 15, z);
    const head = box(6, 2, 1.2, lampMat, x - Math.sign(x) * 2, 30, z); head.rotation.y = Math.sign(x) * 0.6;
  }

  // (b1105qa: each surface the tile that suits it — the floor pavers, the apron sand, the backstop cracked earth, the cap and the
  //  bench's legs planks, the walls concrete blocks, the baffles and the steel riveted plates, the crates their own faces)
  return {
    kinds: [[floorMat, 'terrain:pavers:4'], [apronMat, 'terrain:sand'], [bermMat, 'terrain:dirt'], [timberMat, 'planks'], [wallMat, 'blocks'],
      [baffleMat, 'plates'], [crateMat, 'crate'], [steelMat, 'plates'], [stripeMat, 'skip'], [landmarkMat, 'skip'], [lampMat, 'skip']]
  };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// THE SCORE SCREENS (b1105qa; user 2026-12-05: "make the big damage screens in shooting range screens like."): each lane's screen above
// its target was a white board; now a display on two posts — a dark face in a rim on a back housing, the figures lit. What it shows
// is what it showed (setupRangeTargets fills it, tickRange redraws it): the lane's damage, and where each round crossed the sign's
// plane, a hit amber and a miss red, about the unit's hit capsule; the lane's name now heads it. The face is the record's own canvas.
export const RANGE_SCREEN_PX = [512, 800];   // (the face's canvas: twice the 256 x 400 it was, the same layout)
const SCREEN_Y = 34.5;                        // (the face's middle: its foot clears the sign board's top, as it did)
// (b1105qb; user 2026-12-05: "add a thicker rim edge and stronger stand to shooting range damage screen": the rim 2.6 wide and 2.6 deep,
//  standing 1.2 proud of the face, where a bezel 1.3 wide stood behind it; the posts 2.8 thick, where they were 1.4, each on a base
//  plate with a brace out to the ground, so the stand reads from the firing line)
// (b1105qh; user 2026-12-05, with a picture from the 100 line: "also make the side support legs thicker and placed more to the left and
//  right rears for the screens in shooting range. they look like skinny birdie legs now.": the posts 5 thick, where 2.8, under the
//  face's ends, 13.5 each side where 9.5, behind the housing at its back corners; each brace 3.2 thick, where 1.8, from its post 15 up
//  down to the ground 6 out; the plates under them wider. A post's back and every plate end at the play edge's red line behind them,
//  z -82.7, 9.7 behind the face: the stand stands at the rear, the line clear)
const FACE_W = 30, FACE_H = 46.9, RIM = 2.6, RIM_Z = -0.1;
const POST = 5, POST_X = 13.5, POST_Z = -7.2, BACK = POST_Z - POST / 2;   // (BACK: -9.7, the red line's near edge)
const BRACE_T = 3.2, BRACE_UP = 15, BRACE_OUT = 6;                        // (a brace: from its post BRACE_UP up, to the ground BRACE_OUT out)

export function buildRangeScreen(THREE, rec, x, z) {
  rec.name = (RANGE_LANES.find((l) => l.x === x) ?? {}).name ?? '';
  const g = new THREE.Group(); g.position.set(x, SCREEN_Y, z);
  rec.screen.tex.colorSpace = THREE.SRGBColorSpace;   // (the face's colours as drawn: a near-black glass, the figures lit)
  const face = new THREE.Mesh(new THREE.PlaneGeometry(30, 46.9), new THREE.MeshBasicMaterial({ map: rec.screen.tex }));
  // the rim round the face, the back plate and the housing behind it, the stand down to the ground: one mesh, one draw
  // (w, h, d, x, y, z, and a turn about z)
  const RW = FACE_W + 2 * RIM, foot = -SCREEN_Y;
  const boxes = [
    [RW, RIM, 2.6, 0, FACE_H / 2 + RIM / 2, RIM_Z], [RW, RIM, 2.6, 0, -FACE_H / 2 - RIM / 2, RIM_Z],              // the rim: top and foot
    [RIM, FACE_H, 2.6, -FACE_W / 2 - RIM / 2, 0, RIM_Z], [RIM, FACE_H, 2.6, FACE_W / 2 + RIM / 2, 0, RIM_Z],         // and its sides
    [RW, FACE_H + 2 * RIM, 1, 0, 0, -1.9], [28, 44, 3.2, 0, 0, -4]                                                   // the back plate, the housing
  ];
  for (const sx of [-1, 1]) {
    boxes.push([POST, SCREEN_Y + 6, POST, sx * POST_X, (foot + 6) / 2, POST_Z]);                                      // a post, up behind the housing
    boxes.push([9, 1.2, 7, sx * POST_X, foot + 0.6, BACK + 3.5]);                                                     // its base plate, reaching forward
    const bx = sx * (POST_X + BRACE_OUT);
    boxes.push({ t: BRACE_T, from: [sx * (POST_X + POST / 2 - BRACE_T / 2), foot + BRACE_UP, POST_Z], to: [bx, foot + 0.8, POST_Z] });   // its brace, out and down
    boxes.push([5.5, 0.8, 5, bx, foot + 0.4, BACK + 2.5]);                                                            // the brace's plate
  }
  const frame = boxesAsOne(THREE, boxes, new THREE.MeshStandardMaterial({ color: 0x1c2128, roughness: 0.55 }));
  g.add(face, frame);
  return g;
}

// boxes of one material as one mesh: each box's corners moved to its place, all laid end to end in one geometry (a box is [w, h, d, x,
// y, z] and a turn about z, or a beam { t, from, to }: t square, its ends' middles at from and to, b1105qh)
function boxesAsOne(THREE, boxes, material) {
  const pos = [], nor = [], uv = [], index = []; let base = 0;
  for (const e of boxes) {
    let b;
    if (Array.isArray(e)) { const [w, h, d, x, y, z, rz = 0] = e; b = new THREE.BoxGeometry(w, h, d); if (rz) b.rotateZ(rz); b.translate(x, y, z); }
    else {
      const [ax, ay, az] = e.from, [cx, cy, cz] = e.to, dir = new THREE.Vector3(cx - ax, cy - ay, cz - az);
      b = new THREE.BoxGeometry(e.t, e.t, dir.length()); b.lookAt(dir); b.translate((ax + cx) / 2, (ay + cy) / 2, (az + cz) / 2);
    }
    pos.push(...b.attributes.position.array); nor.push(...b.attributes.normal.array); uv.push(...b.attributes.uv.array);
    for (const i of b.index.array) index.push(base + i);
    base += b.attributes.position.count; b.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(index);
  return new THREE.Mesh(geo, material);
}

// the face drawn: a near-black glass, the header (the lane's name, DMG, the figure lit amber), a faint grid a unit apart about the hit
// capsule's dashed outline, each round's point lit in its halo, and the rows a screen shows. The old face's layout, scaled (k).
export function drawRangeScreenFace(rec) {
  const { ctx: g, tex } = rec.screen; const W = g.canvas.width, H = g.canvas.height, k = W / 256;
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#0e1621'); bg.addColorStop(1, '#070b11');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = '#131e2b'; g.fillRect(0, 0, W, 88 * k);
  g.fillStyle = '#2a3f55'; g.fillRect(0, 88 * k - 2 * k, W, 2 * k);
  g.font = `bold ${17 * k}px system-ui`; g.textBaseline = 'alphabetic';
  g.textAlign = 'left'; g.fillStyle = '#5ad1ff'; g.fillText(rec.name || '', 12 * k, 24 * k);
  g.textAlign = 'right'; g.fillStyle = '#7f98b0'; g.fillText('DMG', W - 12 * k, 24 * k);
  g.textAlign = 'center'; g.font = `bold ${48 * k}px system-ui`; g.fillStyle = '#ffcf4a';
  g.shadowColor = 'rgba(255, 186, 60, 0.8)'; g.shadowBlur = 12 * k;
  g.fillText(String(Math.round(rec.dmg * 10) / 10), W / 2, 78 * k); g.shadowBlur = 0;
  const cx = 128 * k, cy = 244 * k, u = 32 * k;   // (the capsule's middle on the face, and a unit's length on it)
  g.strokeStyle = 'rgba(90, 160, 215, 0.14)'; g.lineWidth = Math.max(1, 0.75 * k); g.beginPath();
  for (let i = -4; i <= 4; i += 1) { g.moveTo(cx + i * u, 92 * k); g.lineTo(cx + i * u, H); }
  for (let j = -4; j <= 4; j += 1) { g.moveTo(0, cy + j * u); g.lineTo(W, cy + j * u); }
  g.stroke();
  g.strokeStyle = '#3fb7e8'; g.setLineDash([6 * k, 5 * k]); g.lineWidth = 2 * k;
  g.beginPath(); g.roundRect(cx - 51 * k, cy - 102 * k, 102 * k, 204 * k, 51 * k); g.stroke(); g.setLineDash([]);
  for (const d of rec.dots) {
    const x = cx + d.x * u, y = cy - d.y * u;
    g.fillStyle = d.hit ? 'rgba(255, 200, 60, 0.28)' : 'rgba(255, 80, 70, 0.28)'; g.beginPath(); g.arc(x, y, 8 * k, 0, 7); g.fill();
    g.fillStyle = d.hit ? '#ffd23f' : '#ff4f45'; g.beginPath(); g.arc(x, y, 4 * k, 0, 7); g.fill();
  }
  g.fillStyle = 'rgba(0, 0, 0, 0.24)'; for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
  tex.needsUpdate = true;
}
