// THE SKILL (b1105od; user 2026-12-01: the skill built and tuned on PT from b1105nc to b1105oc, then "Implement the skills mechanics
// to 1.0.2."): the page's side of it. Its numbers and its rules are the shared sim's (shared skill.js): one a life, by the weapon
// class; the magazine filled and the bloom gone at the press; over with that magazine; a bot's at half health, a commander's units
// waiting for their cards; none in Sudden Death. Here: its look round the unit in the game's own scene, by class (the low-poly
// look's arcs for the machine guns and the rifles, 破風 for the assault rifles and the SMGs, 氣焰 for the shotguns, 準星 for the
// snipers; each with the bolt from the sky at the press and the body's outline); the SKILL button on the thumb grid (F on a
// keyboard: main.js makes the button and takes its press) and on a commander's cards; your own arcs' screen flash; the press's
// sound (main.js plays it, the game's own: sfx_data.js skill_on); the six skills on the offline unit picker.
// OFFLINE the page runs the skill itself, on its units: mech.unit is the class's copy while it lasts (main.js reads it for its
// numbers, and its four hits ask skillTakenMul). ONLINE the server runs it: its start and its end reach the page as events
// (connection.js keeps each seat's skill and each start), shown here on the seat's unit; the page's own prediction takes the same
// copy of its unit (main.js cloneSnapshotForPrediction, skill.js seedSkill).
// Nothing of it covers the face (b1105nf, b1105ng): the arcs go all round but none before the face at its heights, the outline
// never draws over the face's own parts; the crosshair alone, meant to sit on the eye.
// MADE UNDER THE LOADING SCREEN (b1105of; user 2026-12-01, of the game stalling for a moment as a unit's skill starts or a unit
// falls, to the three fixes put to them: "Yes. I don't mind loading screen takes longer."): every unit of the match, on the field
// and in a Trio's roster still to come, has its looks made before the match shows (skillsPrebuild, from main.js matchWarmDraw,
// just before the warm frame, which draws what the scene holds hidden: their shaders are compiled there and kept), its body
// measured once, in its standing pose (dimsOf, inStandPose); a press only shows them.
import { SKILL_RULES, skillBaseOf, skillClassOf, skillBuffedUnit, skillHalfHp, skillShotsLeft } from '@gvg/shared/src/sim/skill.js';

// THE LOOK'S NUMBERS, as tuned on PT (b1105nd to b1105nx: the user's tuned lever values made each lever's 1, the levers then at 1):
// the arcs' width, white core, reach out from the body, length, how many are lit at once, steps a second and count; the flame's
// thickness, height, tongues, threads and opacity, and its steps; the wind's blades (count, length, width) and how much of it shows
// (lit: the chance an arc lights each turn, 0.456 from b1105ol; user, showing PT's 電弧出現率 at 0.6: "Make this default 1. Then apply
//  to 1.0.2."; 0.76 before)
// (reach: how far out the arcs at the press stand, 1.875 from b1105op, PT's 按下時電弧距離 at the user's 1.5 (user: "Use this for
//  surrounding bolt at activation."; 1.25 before); reachDur: those through the burst, off (LOOK_ON.arcsWhole), at the 1.25 kept)
const ARC = { thick: 0.6, core: 0.35, reach: 1.875, reachDur: 1.25, span: 1.25, lit: 0.456, fps: 12, count: 9 };
const FLAME_K = { thick: 1.2, height: 6, count: 0.4, steam: 0.5, alpha: 0.2, fps: 0.9 };
const WIND_K = { count: 0.3, len: 1.5, thick: 1.05, idle: 4.2 };
// WHAT A BURST SHOWS (b1105om, as PT b1105om; user 2026-12-02: "Style A. Keep the bolt from above, the expanding ground rim. Make all
// bursts use bolt from above and bolt style ground rim and bolt style screen flash. And show the surrounding bolts on the activation as
// well.", the star for all: "YES", the arcs as long as the ring): every class's press the bolt's own (the bolt from the sky, the arcs
// round the body over the shock ring's six steps, the eight-pointed burst and the shock ring, your own unit's screen flash), the
// body's outline through the burst, the sniper's crosshair kept. Kept in the code but off: the arcs through the whole burst
// (arcsWhole), 破風 (wind), 氣焰 (chi), the quieter looks' own spreads at the press (spreads).
const LOOK_ON = { arcsWhole: false, wind: false, chi: false, scope: true, spreads: false };
// the crosshair's size, its cross's length and its lines' width (b1105og; user 2026-12-02, showing PT's 準星大小 1.95, 十字長度 1 and
// 線條粗細 2.15: "the settings for crosshair effect should be default 1 with this configuration, and should be applied to 1.0.2")
const SCOPE_K = { size: 1.95, cross: 1, thick: 2.15 };
// how far out a unit's wind goes, of the others' (b1105nx; user, of the wind further out on Kurumi, her big shield: "apply this
// specifically for Kurumi.")
const WIND_DIST_UNIT = { Kurumi: 1.5 };
// EACH UNIT'S TONE (b1105ni; user 2026-12-01: "give each unit a tone for its own for the buff aura. Can be similar, just make sure
// the tone matches that unit visual"): read off each unit's picker picture (its hair, its halo, its eyes, the hue of most of its
// coloured pixels) and checked by eye beside it; the reds kept apart (Maki red, Marina red-orange, Minori orange from her
// megaphone, Aru coral, Rabu cherry, Iori crimson). A unit not listed: the skill's own blue.
const UNIT_TONES = { Saori: '#3D7BFF', Hoshino: '#FF80BF', Aru: '#FF7085', Atsuko: '#9999FF', Hina: '#CC5CFF', Kei: '#FF61BD', Aris: '#40E0FF', Asuna: '#40BFFF', Fubuki: '#6B8CFF', Haruka: '#A466FF', Koyuki: '#FF73A6', Marina: '#FF6A3D', Subaru: '#D08CFF', Yuuka: '#7166FF', Kurumi: '#FFD24D', Rabu: '#FF3358', Hiyori: '#66FFE0', Iori: '#F03C50', Maki: '#FF4433', Minori: '#FF9640' };
const TONE_OTHER = '#4DB2FF';
function toneOf(mech) {
  const u = mech && skillBaseOf(mech.unit), t = u && UNIT_TONES[u.char];
  return t || TONE_OTHER;
}

let T = null;             // the game's handles (skillsSetup: main.js)
const SK = new WeakMap(); // mech -> its skill: { until, start, used, shots, fireSeen, rule, fx, base, buffed, and its looks }
const live = new Set();   // the looks built, to take down with their match
let _cardFire = null;     // a press on a command-mode card's SKILL button: that card's slot, for the next frame
let _res = null, _flashEl = null, _flashAt = -1e9, _flashO = 0, _lastMatch = null, _btn = null, _btnHud = null, _err = 0;

const rnd = Math.random;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---- the skill on the page's units
const halfHp = (mech) => skillHalfHp(mech?.unit);
const sdOn = () => !!(T && T.state && T.state.suddenDeathActive);
// one a life; on the Shooting Range back one second after it is over, the button's ring filling over that second (b1105og; user
// 2026-12-02: "make skill automatically reloads complete in 1sec in shooting range.")
const RANGE_RELOAD_MS = 1000;
const rangeOn = () => !!(T && T.state && T.state.mapKey === 'range');
const skillReady = (mech, s, now = performance.now()) => !(s && s.used) || (rangeOn() && !(now < s.until + RANGE_RELOAD_MS));
// the shots the skill has left (skill.js): the magazine on the unit's state, or, for a unit that loads round by round as it goes,
// a magazine's worth less the shots since the press (offline counted on the frame; online the server's own count)
const shotsLeft = (m, s) => skillShotsLeft((s && s.base) || skillBaseOf(m.unit) || {}, s && s.shots, m.state && m.state.ammo);
// the share of a hit's damage the unit takes, offline (main.js, its four hits): the class's while the skill is on
export function skillTakenMul(mech) {
  try {
    const s = mech && SK.get(mech);
    return s && s.rule && performance.now() < s.until ? s.rule.taken : 1;
  } catch (e) { fault(e); return 1; }
}
function fault(e) { if (_err < 3) { _err += 1; console.error('skill:', e); } }
const skillOf = (mech) => { let s = SK.get(mech); if (!s) { s = { until: 0, start: -1e9, used: false, shots: 0, fireSeen: null, rule: null, fx: null, base: null, buffed: null, pvfx: null, wvfx: null, cvfx: null, svfx: null }; SK.set(mech, s); } return s; };
// the skill on: the class's copy on the unit, its looks readied (offline at the press; online at the server's start)
function begin(mech, s, now) {
  if (!s.buffed || mech.unit !== s.buffed) s.base = skillBaseOf(mech.unit);
  const rule = SKILL_RULES[skillClassOf(s.base)];
  s.rule = rule; s.fx = rule.fx;
  s.start = now; s.until = Infinity;   // (it ends with its magazine: the frame)
  s.buffed = skillBuffedUnit(s.base, rule); mech.unit = s.buffed;
  const fx = rule.fx;
  if (fx === 'wind' && LOOK_ON.wind) { if (!s.wvfx) s.wvfx = buildWind(mech); s.wvfx.step = -1; }
  else if (fx === 'chi' && LOOK_ON.chi) { if (!s.cvfx) s.cvfx = buildChi(mech); s.cvfx.step = -1; }
  else if (fx === 'scope' && LOOK_ON.scope) { if (!s.svfx) s.svfx = buildScope(mech); s.svfx.step = -1; }
  // the arcs' look, and for the quieter three that look's body outline and its bolt from the sky (b1105nr, b1105nx)
  if (!s.pvfx) s.pvfx = buildPoly(mech);
  s.pvfx.step = -1; s.pvfx.sky.shown = 0; for (const a of s.pvfx.arcs) a.end = -1;
}
// the start told: its sound (main.js: the game's own sound, heard from the unit's place) and, for your own unit's arcs, the flash
function announce(mech, s, now) {
  if (mech === T.state.player) _flashAt = now;   // (every class's from b1105om; the bolt's alone before)
  try { if (T.playSkillSound) T.playSkillSound(mech); } catch (e) { fault(e); }
}
// THE PRESS, offline (the page runs the skill): the unit standing and no range target, its skill unused this life, not Sudden
// Death. The magazine filled (a reload under way dropped) and the shots counted from here; the bloom built up gone (b1105oa).
function activate(mech, now) {
  if (!mech || !mech.root || !mech.state || mech.state.hp <= 0 || mech.state.isRangeTarget || !T || T.state.online || sdOn()) return false;
  const s = skillOf(mech);
  if (now < s.until || !skillReady(mech, s)) return false;
  s.used = true;
  begin(mech, s, now);
  if (s.base.magCapacity != null) { const st = mech.state; st.ammo = s.base.magCapacity; st.reloadingUntil = 0; st.reloadTickStartAt = 0; }
  s.shots = 0; s.fireSeen = mech.state.lastFireAt;
  if (mech.state.bloom > 0) mech.state.bloom = 0;
  announce(mech, s, now);
  return true;
}
function end(mech, s) {
  if (s.buffed && mech.unit === s.buffed) mech.unit = s.base;
  s.buffed = null;
}

// ---- the looks
function measure(mech) {
  const { THREE } = T;
  const d = { y0: -2.3, y1: 4.1, r: 1.35, headY: 0.7, back: 0, front: 0, faceLo: 0, faceHi: 0, hasFace: false };
  const obj = mech.modelHolder;
  if (!obj) return d;
  try {
    mech.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj, true);
    const p = mech.root.getWorldPosition(new THREE.Vector3());
    if (!box.isEmpty()) {
      d.y0 = box.min.y - p.y; d.y1 = box.max.y - p.y;
      const r = Math.max(Math.abs(box.min.x - p.x), Math.abs(box.max.x - p.x), Math.abs(box.min.z - p.z), Math.abs(box.max.z - p.z));
      d.r = clamp(r * 0.62, 0.8, 2.6);
      // THE FACE (b1105nf; user 2026-12-01: "the effect should not interfere with the face, especially eyes"): the models carry
      // the mouth as small parts of their own; the shown one says which way the face looks (from the unit's axis) and how high
      // the head begins (a little below it). Without one, the head is taken as the top 53% and the face's way is unknown.
      const H = d.y1 - d.y0; d.headY = d.y0 + H * 0.47;
      let mouth = null;
      obj.traverse((o) => { if (!mouth && (o.isMesh || o.isSkinnedMesh) && /mouth/i.test(o.name) && !o.userData.skillOverlay) { const b = new THREE.Box3().setFromObject(o, true); if (!b.isEmpty() && b.max.y - b.min.y > H * 0.005) mouth = b; } });
      if (mouth) {
        const c = mech.root.worldToLocal(mouth.getCenter(new THREE.Vector3()));
        if (Math.hypot(c.x, c.z) > 1e-3) { d.back = Math.atan2(-c.z, -c.x); d.front = Math.atan2(c.z, c.x); d.hasFace = true; }
        d.headY = Math.min(d.headY, c.y - H * 0.12);
        d.faceLo = c.y - H * 0.07; d.faceHi = c.y + H * 0.14;   // the chin to the brows
      } else {
        // (b1105on; user, of Iori's arcs kept to a ring at her waist: "Yes, fix it in PT and 1.0.2.": a model with no mouth parts of
        //  its own, Iori's and Atsuko's, kept every arc below 47% of her height. Its face found from its eyes instead: the way it looks
        //  across from the left eye to the right, as the crosshair finds it; its mouth as far below the eyes as the other models'
        //  mouths are, EYE_TO_MOUTH; the head and the face's heights from that mouth as above)
        const f = faceByEyes(mech, obj);
        if (f) {
          d.front = f.front; d.back = f.back; d.hasFace = true;
          const my = f.eyeY - H * EYE_TO_MOUTH;
          d.headY = Math.min(d.headY, my - H * 0.12);
          d.faceLo = my - H * 0.07; d.faceHi = my + H * 0.14;
        }
      }
    }
  } catch (e) { /* the defaults */ }
  return d;
}
// the face from the eyes (b1105on): the rigs' eye nodes (the upper lid's and the lower lid's on each side, as the rigs name them; a
// node of any kind, Atsuko's not in her skin), each eye their middle, in the unit's own frame -> the way the face looks (up across
// the line from the left eye to the right) and the eyes' height; none without both eyes. EYE_TO_MOUTH: the mouth's middle below the
// eyes', of the unit's height, on the eight models with both (0.046 to 0.064)
const EYE_TO_MOUTH = 0.055;
function faceByEyes(mech, obj) {
  const { THREE } = T; const n = {};
  obj.traverse((o) => { const m = /^Bip001_(eye_R|bone_eye_D_R|eye_L|bone_eye_D_L)$/i.exec(o.name || ''); if (m && !n[m[1].toLowerCase()]) n[m[1].toLowerCase()] = o; });
  const at = (o) => mech.root.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
  const mid = (a, c) => (a && c ? at(a).add(at(c)).multiplyScalar(0.5) : a ? at(a) : c ? at(c) : null);
  const R = mid(n.eye_r, n.bone_eye_d_r), L = mid(n.eye_l, n.bone_eye_d_l);
  if (!R || !L) return null;
  const rx = R.x - L.x, rz = R.z - L.z;
  if (Math.hypot(rx, rz) < 1e-4) return null;
  const fx = rz, fz = -rx;   // up crossed with the line from the left eye to the right: the way the face looks
  return { front: Math.atan2(fz, fx), back: Math.atan2(-fz, -fx), eyeY: (R.y + L.y) / 2 };
}
// where an arc may lie (b1105ng; user: "the bold effect now stacks on the same one side instead of surrounding the unit"; in
// b1105nf every arc that reached the head was sent to its back half, and nearly all reach it): all round the unit, at any
// angle; only one that would pass in the 110° before the face at the face's heights (the chin to the brows) goes down below
// the chin instead, or, with no room there, round to the sides. With the face's way unknown, the arcs are kept below the
// head instead (by their callers).
const FACE_S = 0.96;   // half the sector kept clear before the face (55°)
const TAU = Math.PI * 2;
const wrapA = (a) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
const crossesFace = (d, lo, hi) => d.hasFace && hi > d.faceLo && lo < d.faceHi;
function hitsFront(d, a0, span) { const rel = (((a0 - (d.front - FACE_S)) % TAU) + TAU) % TAU; return rel < 2 * FACE_S || rel + span > TAU; }
function placeArc(d, h, span, ext, H) {   // -> [its height, its start angle]
  let a0 = rnd() * TAU;
  if (crossesFace(d, h - ext, h + ext) && hitsFront(d, a0, span)) {
    const low = d.faceLo - ext - H * 0.01;
    if (low > d.y0 + H * 0.1) h = low; else a0 = d.front + FACE_S + rnd() * Math.max(0, TAU - 2 * FACE_S - span);
  }
  return [h, a0];
}
function placeCrawler(d, ya, yb, swing, H) {   // -> [its top, its angle]
  let ang = rnd() * TAU;
  if (crossesFace(d, ya, yb) && Math.abs(wrapA(ang - d.front)) < FACE_S + swing) {
    const top = d.faceLo - H * 0.02;
    if (top - ya > H * 0.18) yb = top; else ang = d.front + FACE_S + swing + rnd() * Math.max(0, TAU - 2 * (FACE_S + swing));
  }
  return [yb, ang];
}
// ---- the low-poly look (b1105nd; user 2026-12-01: "Try to make the overall effect visual more similar to Town's style"):
// the world's own language. Solid flat colours with hard edges and no glow, angular shapes, facets that catch the map's
// light, and motion on twos (a new pose 12 times a second, as hand-drawn cartoons move). The arcs are fat zigzag strips,
// the skill's colour round a white core, always facing the camera, sharp at every bend and pointed at both ends; the body
// wears a solid outline in the skill's colour, white and thick for the first moment (the thin ten-sided ring round the feet
// went in b1105nw, user: "remove ground rim effect for all skills"); the start is a fat bolt from the sky, an eight-pointed burst
// on the ground and an eight-sided shock ring. (Its faceted shards, PT's 火花, were off from b1105nh: not taken over.)
const NP = 5;                                    // points a strip: three sharp turns between its two tips
const TAPER = [0.14, 0.85, 1, 0.85, 0.14];
const SKYTAPER = [0.35, 1, 1, 0.85, 0.45];         // the sky bolt lands blunt on the head
const MAXA = 14;                                 // the arcs at most
const MAXB = MAXA + 1;                           // the arcs and the bolt from the sky
const SKY = [[0, 1], [2, 2], [4, 4]];            // the sky bolt's three strikes, in steps from the press
const BURST = [0.45, 1, 1.3, 1.15, 0.7];         // the ground burst's size, step by step
const SHOCK = [1.3, 2.2, 3, 3.6, 4, 4.2];        // the shock ring's, in the unit's radii
const HULLPX = [3.5, 5, 4, 5.5];                 // the outline's pulse, in CSS px
// (b1105nz; user: "make the color edge around unit during skill time slightly thicker.": the pulse in the skill's colour a quarter
//  thicker, near and far alike, the white first moment as it was; the crosshair's edge, which keeps time with HULLPX, as it was)
const HULL_GROW = 1.25;
// THE OUTLINE BY DISTANCE (b1105nw; user 2026-12-01: "The colored edge on the unit seems a bit too thick from distance."): the
// outline's px in proportion to how tall the unit stands on the screen, against how tall your own unit stands in the chase view
// (OUTLINE_NEAR of the screen's height: 212 of 800 px measured, the camera 15.4 off), never under OUTLINE_MIN of it. Your own
// unit and any as near keep the width tuned; one 100 off, about 35 px tall, a third of it.
const OUTLINE_NEAR = 0.265, OUTLINE_MIN = 0.3;
function outlineScale(mech, v) {
  if (!_res || !_res.y) return 1;
  const THREE = T.THREE, cam = T.camera;
  const p = mech.root.getWorldPosition(v.cam3 || (v.cam3 = new THREE.Vector3())); p.y += (v.dims.y0 + v.dims.y1) / 2;
  const d = Math.max(0.1, p.distanceTo(cam.getWorldPosition(v.cam4 || (v.cam4 = new THREE.Vector3()))));
  const tall = v.H / (2 * d * Math.tan(((cam.fov || 60) * Math.PI) / 360));   // (of the screen's height; fov is the vertical one)
  return clamp(tall / OUTLINE_NEAR, OUTLINE_MIN, 1);
}
function writeStrip(pos, k, pts, hw, taper, cx, cy, cz, lift) {
  for (let i = 0; i < NP; i += 1) {
    const i3 = i * 3, px = pts[i3], py = pts[i3 + 1], pz = pts[i3 + 2];
    let vx = cx - px, vy = cy - py, vz = cz - pz; const vl = Math.hypot(vx, vy, vz) || 1; vx /= vl; vy /= vl; vz /= vl;
    let nx = 0, ny = 0, nz = 0, qx = 0, qy = 0, qz = 0;
    if (i < NP - 1) { const tx = pts[i3 + 3] - px, ty = pts[i3 + 4] - py, tz = pts[i3 + 5] - pz; nx = ty * vz - tz * vy; ny = tz * vx - tx * vz; nz = tx * vy - ty * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; }
    if (i > 0) { const tx = px - pts[i3 - 3], ty = py - pts[i3 - 2], tz = pz - pts[i3 - 1]; qx = ty * vz - tz * vy; qy = tz * vx - tx * vz; qz = tx * vy - ty * vx; const l = Math.hypot(qx, qy, qz) || 1; qx /= l; qy /= l; qz /= l; }
    let mx, my, mz, sc = 1;
    if (i > 0 && i < NP - 1) {
      mx = qx + nx; my = qy + ny; mz = qz + nz; const l = Math.hypot(mx, my, mz);
      if (l < 1e-4) { mx = nx; my = ny; mz = nz; } else { mx /= l; my /= l; mz /= l; sc = Math.min(2.2, 1 / Math.max(0.45, mx * nx + my * ny + mz * nz)); }
    } else if (i === 0) { mx = nx; my = ny; mz = nz; } else { mx = qx; my = qy; mz = qz; }
    const w = hw * taper[i] * sc, ox = px + vx * lift, oy = py + vy * lift, oz = pz + vz * lift, o = (k + i * 2) * 3;
    pos[o] = ox + mx * w; pos[o + 1] = oy + my * w; pos[o + 2] = oz + mz * w;
    pos[o + 3] = ox - mx * w; pos[o + 4] = oy - my * w; pos[o + 5] = oz - mz * w;
  }
  return k + NP * 2;
}
function buildPoly(mech) {
  const { THREE } = T;
  const col = new THREE.Color(toneOf(mech)), white = new THREE.Color('#ffffff');
  const dims = dimsOf(mech), H = Math.max(2, dims.y1 - dims.y0);
  const g = new THREE.Group(); g.name = 'skill-poly'; mech.root.add(g);
  const flat = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: false, toneMapped: false, ...extra });
  // the strips: the outer one in the skill's colour, the white core a hair nearer the camera
  const idx = []; for (let b = 0; b < MAXB; b += 1) { const B = b * NP * 2; for (let i = 0; i < NP - 1; i += 1) { const a = B + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const strip = (mat, ro) => {
    const geo = new THREE.BufferGeometry(), pos = new Float32Array(MAXB * NP * 2 * 3), attr = new THREE.BufferAttribute(pos, 3);
    attr.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('position', attr); geo.setIndex(idx); geo.setDrawRange(0, 0);
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = ro; mesh.visible = false; g.add(mesh);
    return { geo, pos, attr, mat, mesh };
  };
  const outer = strip(flat(col), 30), core = strip(flat(white, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), 31);
  const arcs = []; for (let i = 0; i < MAXA; i += 1) arcs.push({ pts: new Float32Array(NP * 3), end: -1, from: 0, lit: false, vertical: i === 0 });
  const sky = { pts: new Float32Array(NP * 3), shown: 0, at: -1 };
  // the shock ring (eight-sided) and the ground burst (eight points, a white star on a coloured one)
  const sgeo = new THREE.RingGeometry(0.84, 1, 8, 1); sgeo.rotateX(-Math.PI / 2);
  const shock = new THREE.Mesh(sgeo, flat(white)); shock.position.y = dims.y0 + 0.07; shock.renderOrder = 27; shock.visible = false; g.add(shock);
  const starGeo = (rOut, rIn) => { const p = [0, 0, 0], ix = []; for (let i = 0; i < 16; i += 1) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? rIn : rOut; p.push(Math.cos(a) * r, 0, Math.sin(a) * r); } for (let i = 0; i < 16; i += 1) ix.push(0, 1 + ((i + 1) % 16), 1 + i); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); geo.setIndex(ix); return geo; };
  const burst = new THREE.Group(); burst.position.y = dims.y0 + 0.06; burst.visible = false; g.add(burst);
  const bOut = new THREE.Mesh(starGeo(1, 0.42), flat(col)), bIn = new THREE.Mesh(starGeo(0.62, 0.26), flat(white, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
  bOut.renderOrder = 27; bIn.renderOrder = 28; bIn.position.y = 0.015; burst.add(bOut, bIn);
  const pv = { g, dims, H, outer, core, arcs, sky, shock, burst, bOut, step: -1, stepAt: 0, color: '',
    cam: new THREE.Vector3(), hulls: null, hullMat: null, hullU: null };
  // the arcs round the body at the press: every class's but the sniper's (b1105op; user 2026-12-02: "Remove activation surrounding
  // bolt effect for Sniper units."); the eight-pointed burst inside the shock ring too (b1105oq; user: "remove the inner stars inside
  // the ground rim for Sniper units.")
  pv.pressArcs = skillClassOf(mech.unit) !== 'SR'; pv.pressStar = pv.pressArcs;
  // the spread at the press for the quieter three (破風 and 準星 b1105oh, 氣焰 b1105oi)
  pv.sfx = SKILL_RULES[skillClassOf(mech.unit)].fx;
  pv.mkSpread = () => buildSpread(g, pv.sfx, dims.y0, flat, white);   // (made when first wanted: PT's chip may show them mid-match, b1105on)
  if (LOOK_ON.spreads && (pv.sfx === 'wind' || pv.sfx === 'scope' || pv.sfx === 'chi')) pv.spread = pv.mkSpread();
  live.add({ mech, vfx: pv, kind: 'poly' });
  return pv;
}
// the outline: each part of the model again, drawn from its back faces and pushed out along its normals by a few screen px
// the parts that get the outline and the flame: not the see-through ghosts (the copies drawn only where the unit
// is hidden), not the mouth's small parts, not the halo
function bodyPart(o) {
  const THREE = T.THREE, mt = Array.isArray(o.material) ? o.material[0] : o.material;
  if (mt && (mt.depthFunc === THREE.GreaterDepth || mt.depthFunc === THREE.GreaterEqualDepth || mt.colorWrite === false)) return false;
  return !/mouth|halo/i.test(o.name || '');
}
function hullsFor(mech, pv) {
  if (pv.hulls || !mech.modelHolder) return pv.hulls;
  const { THREE } = T;
  // (the push: a little on the body, much more on the head, where only the outer edge is kept: no line over the face at all)
  const U = { uOutline: { value: 4 }, uRes: { value: new THREE.Vector2(1, 1) }, uPush: { value: pv.H * 0.05 }, uPushHead: { value: pv.H * 0.25 }, uHeadY: { value: 1e9 } };
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(toneOf(mech)), side: THREE.BackSide, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 });
  mat.onBeforeCompile = (shd) => {
    shd.uniforms.uOutline = U.uOutline; shd.uniforms.uRes = U.uRes; shd.uniforms.uPush = U.uPush; shd.uniforms.uPushHead = U.uPushHead; shd.uniforms.uHeadY = U.uHeadY;
    shd.vertexShader = 'uniform float uOutline;\nuniform vec2 uRes;\nuniform float uPush;\nuniform float uPushHead;\nuniform float uHeadY;\n' + shd.vertexShader.replace('#include <project_vertex>', [
      '#include <project_vertex>',
      '{',
      '#ifdef USE_SKINNING',
      '  vec3 skN = objectNormal;',
      '#else',
      '  vec3 skN = normal;',
      '#endif',
      '  vec4 skC = projectionMatrix * vec4(normalize(normalMatrix * skN), 0.0);',
      '  float skL = length(skC.xy);',
      '  if (skL > 1e-5) gl_Position.xy += (skC.xy / skL) * uOutline * 2.0 / uRes * gl_Position.w;',
      '  float skPush = (modelMatrix * vec4(transformed, 1.0)).y > uHeadY ? uPushHead : uPush;',
      '  vec4 skQ = projectionMatrix * vec4(mvPosition.xyz + normalize(mvPosition.xyz) * skPush, 1.0);',
      '  gl_Position.z = skQ.z / skQ.w * gl_Position.w;',
      '}'].join('\n'));
  };
  mat.customProgramCacheKey = () => 'skill-hull';
  const list = [], meshes = [];
  mech.modelHolder.traverse((o) => { if ((o.isMesh || o.isSkinnedMesh) && o.geometry && !o.userData.skillOverlay && o.geometry.attributes.normal && bodyPart(o)) meshes.push(o); });
  for (const m of meshes) {
    let h;
    if (m.isSkinnedMesh) { h = new THREE.SkinnedMesh(m.geometry, mat); h.bind(m.skeleton, m.bindMatrix); h.bindMode = m.bindMode; }
    else h = new THREE.Mesh(m.geometry, mat);
    if (m.morphTargetInfluences) { h.morphTargetInfluences = m.morphTargetInfluences; h.morphTargetDictionary = m.morphTargetDictionary; }
    h.userData.skillOverlay = true; h.renderOrder = 14; h.frustumCulled = false; h.visible = false;
    m.add(h); list.push(h);
  }
  pv.hulls = list; pv.hullMat = mat; pv.hullU = U;
  return list;
}
function rollPolyArc(a, d, H, reach) {   // reach: how far out (the press's or the burst's, ARC.reach or ARC.reachDur: b1105op)
  const out = a.pts; let sg = rnd() < 0.5 ? 1 : -1;
  if (a.vertical) {
    const rr = d.r * (1.02 + rnd() * 0.12) * reach, ya = d.y0 + H * (0.08 + rnd() * 0.2);
    let yb = Math.min(d.y1, ya + H * (0.4 + rnd() * 0.25) * ARC.span), ang; if (!d.hasFace) yb = Math.min(yb, d.headY);
    [yb, ang] = placeCrawler(d, ya, yb, 0.36, H);
    for (let i = 0; i < NP; i += 1) { const t = i / (NP - 1), j = i > 0 && i < NP - 1 ? 1 : 0; sg = -sg; const aa = ang + sg * (0.2 + rnd() * 0.16) * j; out[i * 3] = Math.cos(aa) * rr; out[i * 3 + 1] = ya + (yb - ya) * t; out[i * 3 + 2] = Math.sin(aa) * rr; }
  } else {
    const reachUp = H * 0.16;   // how far above its centre the arc's zigzag and tilt can reach
    let h = d.y0 + H * (0.24 + 0.68 * rnd()); if (!d.hasFace) h = Math.min(h, d.headY - reachUp);
    const span = (0.9 + rnd() * 0.8) * ARC.span, rb = d.r * (1.05 + rnd() * 0.22) * reach, tilt = (rnd() - 0.5) * H * 0.12; let a0; [h, a0] = placeArc(d, h, span, reachUp, H);
    for (let i = 0; i < NP; i += 1) { const t = i / (NP - 1), j = i > 0 && i < NP - 1 ? 1 : 0; sg = -sg; const aa = a0 + span * t; out[i * 3] = Math.cos(aa) * rb; out[i * 3 + 1] = h + tilt * (t - 0.5) + sg * H * (0.055 + rnd() * 0.045) * j; out[i * 3 + 2] = Math.sin(aa) * rb; }
  }
}
function rollPolySky(sky, d, H) {
  const out = sky.pts, top = d.y1 + H * 3.2; let sg = rnd() < 0.5 ? 1 : -1;
  for (let i = 0; i < NP; i += 1) { const t = i / (NP - 1), j = i > 0 && i < NP - 1 ? 1 : 0; sg = -sg; const amp = H * 0.24 * (1 - t * 0.55) * j; out[i * 3] = sg * amp * (0.6 + rnd() * 0.4); out[i * 3 + 1] = top + (d.y1 + 0.1 - top) * t; out[i * 3 + 2] = (rnd() - 0.5) * amp; }
}
function tickPoly(mech, s, now, dt, enabled, only) {   // only: the body's outline and the bolt from the sky alone (the quieter three, b1105nr, b1105nx)
  const v = s.pvfx; if (!v) return;
  const { THREE } = T;
  const on = enabled && now < s.until && mech.state.hp > 0 && mech.root.visible;
  const stepMs = 1000 / ARC.fps;
  let fresh = false;
  if (v.step < 0) { v.step = 0; v.stepAt = s.start; fresh = true; }
  if (now - v.stepAt >= stepMs) { const k = Math.floor((now - v.stepAt) / stepMs); v.step += k; v.stepAt += k * stepMs; fresh = true; }
  const step = v.step, left = (s.until - now) / stepMs;
  const shrink = left < 1 ? 0.45 : left < 2 ? 0.75 : 1;   // the last two steps take it away
  const tone = toneOf(mech);
  if (v.color !== tone) { const c = new THREE.Color(tone); v.outer.mat.color.copy(c); v.bOut.material.color.copy(c); v.color = tone; }
  const d = v.dims, H = v.H;
  // the strips: the arcs, struck anew on the steps, and the sky bolt's strikes (the quieter three, `only`, the bolt alone: b1105nx;
  // user: "Give all other skills the same thunderbolt from above activation effect just like the bolt style skill.")
  let nb = 0;
  if (on) {
    v.g.updateWorldMatrix(true, false); T.camera.getWorldPosition(v.cam); v.g.worldToLocal(v.cam);
    const cx = v.cam.x, cy = v.cam.y, cz = v.cam.z, hw = H * 0.028 * shrink * ARC.thick;
    // (the arcs: every class's but the sniper's over the press's six steps (v.pressArcs, b1105op), as long as the shock ring, going thin
    //  over its last two and gone with it (b1105om); through the whole burst only where LOOK_ON.arcsWhole has them, the bolt look's
    //  own, off from b1105om. Each arc as far out as its distance, the press's or the burst's (ARC.reach, ARC.reachDur), as it is
    //  struck: b1105op)
    const arcsWhole = LOOK_ON.arcsWhole && !only, press = step < SHOCK.length, arcsOn = press ? v.pressArcs : arcsWhole;
    const aw = arcsWhole ? 1 : step >= SHOCK.length - 1 ? 0.45 : step >= SHOCK.length - 2 ? 0.75 : 1;
    if (arcsOn) {
      const count = ARC.count;
      for (let i = 0; i < count; i += 1) {
        const a = v.arcs[i];
        if (step > a.end) { a.lit = rnd() < ARC.lit; a.from = step; a.end = step + (a.lit ? 1 + (rnd() < 0.5 ? 1 : 0) : rnd() < 0.5 ? 0 : 1); if (a.lit) rollPolyArc(a, d, H, press ? ARC.reach : ARC.reachDur); }
        if (!a.lit) continue;
        const thin = (step === a.end && a.end > a.from ? 0.6 : 1) * aw;
        writeStrip(v.outer.pos, nb * NP * 2, a.pts, hw * thin, TAPER, cx, cy, cz, 0);
        writeStrip(v.core.pos, nb * NP * 2, a.pts, hw * thin * ARC.core, TAPER, cx, cy, cz, 0.02);
        nb += 1;
      }
    }
    for (let q = 0; q < SKY.length; q += 1) {
      const [s0, s1] = SKY[q], seen = v.sky.shown & (1 << q);
      if (step >= s0 && (step <= s1 || !seen)) {
        if (!seen) { v.sky.shown |= 1 << q; rollPolySky(v.sky, d, H); }
        writeStrip(v.outer.pos, nb * NP * 2, v.sky.pts, H * 0.05, SKYTAPER, cx, cy, cz, 0);
        writeStrip(v.core.pos, nb * NP * 2, v.sky.pts, H * 0.05 * ARC.core, SKYTAPER, cx, cy, cz, 0.03);
        nb += 1; break;
      }
    }
  }
  for (const L of [v.outer, v.core]) { L.mesh.visible = nb > 0; L.geo.setDrawRange(0, nb * (NP - 1) * 6); if (nb) L.attr.needsUpdate = true; }
  // the start: the burst and the shock ring, step by step
  const bOn = on && (!only || !LOOK_ON.spreads) && v.pressStar && step >= 0 && step < BURST.length;   // (none at a sniper's press: b1105oq)
  v.burst.visible = bOn; if (bOn) { v.burst.scale.setScalar(BURST[step] * d.r * 2); if (fresh && step === 0) v.burst.rotation.y = rnd() * Math.PI; }
  // (the burst and the shock ring every class's from b1105om; while the quieter three's own spreads were on, b1105oh to b1105ol, those
  //  three had them in their place, LOOK_ON.spreads)
  const sIdx = on && step >= 0 && step < SHOCK.length ? step : -1, sR = sIdx >= 0 ? SHOCK[sIdx] * d.r : 0;
  const sOn = sIdx >= 0 && (!only || !LOOK_ON.spreads);
  v.shock.visible = sOn; if (sOn) { v.shock.scale.setScalar(sR); v.shock.material.color.set(step < 2 ? '#ffffff' : tone); }
  if (!v.spread && LOOK_ON.spreads && v.mkSpread && (v.sfx === 'wind' || v.sfx === 'scope' || v.sfx === 'chi')) v.spread = v.mkSpread();
  if (v.spread) tickSpread(v.spread, LOOK_ON.spreads ? sIdx : -1, sR, d.r, tone);
  // the body's outline: white and thick at first, then pulsing in the skill's colour
  const hs = on ? hullsFor(mech, v) : v.hulls;
  if (hs) {
    const vis = on; for (const h of hs) h.visible = vis;
    if (vis) { const first = step < 3; v.hullU.uHeadY.value = mech.root.getWorldPosition(v.cam2 || (v.cam2 = new THREE.Vector3())).y + d.headY; v.hullU.uOutline.value = (first ? 7 : HULLPX[((step % 4) + 4) % 4] * HULL_GROW) * shrink * outlineScale(mech, v); v.hullU.uRes.value.copy(_res); v.hullMat.color.set(first ? '#ffffff' : tone); }
  }
}
function disposePoly(v) {
  v.g.parent?.remove(v.g);
  v.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  if (v.hulls) { for (const h of v.hulls) h.parent?.remove(h); v.hullMat.dispose(); }
}
// THE SPREAD AT THE PRESS (b1105oh; user 2026-12-02, of the design canvas's three spreads: "Implement spread B on PT and 1.0.2. But
// keep the flames effect same as bolt's ground rim."): flat on the ground round the feet, in the shock ring's rhythm (its six steps,
// its radii, white for the first two and the tone after), each quieter look its own. 破風: eight wind
// blades in a ring, each a crescent on a lighter core running a little longer (the look's own blades), flying out as the ring turns
// 15 degrees a step, thinning at the end. 準星: a thin ring with four sharp points turned in, turning from 45 degrees to upright as
// it opens (the crosshair's lock-on). 氣焰 (b1105oi; user, of the design canvas's flame spreads: "Implement C2 on PT and 1.0.2.";
// the bolt's shock ring until then): one wide band, two fifths of the unit's radius across, its edge waving a little, wearing the body
// flame's own texture (FLAME_NOISE, two samples of it averaged and cut soft about the middle, as the flame's) opening out from the
// feet a little every step, laid over the ground as light is (screen: never past white on a bright floor), and at its front a faint
// thin line keeping its shape.
const SPB = 8, SPN = 14, SCSEG = 48;                       // the blades, the points along a blade's edge, the scope ring's sides
const CRSEG = 96, CR_W = 0.2, CR_AMP = 0.02, CR_WAVES = 10, CR_FREQ = 2, CR_ALPHA = 0.6, CR_EDGE = 0.35;   // 氣焰's band: its sides, half its width (of the unit's radius), its wave, its texture's scale (a cell a half radius), its opacity and its front line's
const SP_W = [0.34, 0.36, 0.33, 0.28, 0.22, 0.15];          // a blade's width, of the unit's radius, step by step
const SP_SPAN = (34 * Math.PI) / 180, SP_TURN = (15 * Math.PI) / 180;
const SC_TURN = [45, 30, 18, 9, 3, 0].map((a) => (a * Math.PI) / 180);   // the scope ring's turn, step by step
// 氣焰's band's material: the flame's texture in the ground's own plane (the band's own points, the feet at the middle), added over
// the ground as light is; its front line the same without the texture
function ringFlameMat(U, textured, opacity) {
  const { THREE } = T;
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff'), side: THREE.DoubleSide, transparent: true, opacity, depthWrite: false, fog: false, toneMapped: false,
    premultipliedAlpha: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor,
    blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  if (textured) {
    m.onBeforeCompile = (shd) => {
      shd.uniforms.uFreq = U.uFreq; shd.uniforms.uOff = U.uOff;
      shd.vertexShader = 'varying vec2 vSkG;\n' + shd.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSkG = position.xz;');
      shd.fragmentShader = 'uniform float uFreq;\nuniform vec2 uOff;\nvarying vec2 vSkG;\n' + FLAME_NOISE + shd.fragmentShader.replace('#include <color_fragment>', [
        '#include <color_fragment>',
        '{',
        '  vec2 skP = vSkG * uFreq + uOff;',
        '  float skN = 0.5 * skNoise(skP) + 0.5 * skNoise(skP * 1.37 + vec2(7.3, 2.1));',
        '  diffuseColor.a *= smoothstep(0.32, 0.66, skN);',
        '}'].join('\n'));
    };
    m.customProgramCacheKey = () => 'skill-ring-flame';
  }
  return m;
}
function buildSpread(g, kind, y0, flat, white) {
  const { THREE } = T;
  const nV = kind === 'wind' ? SPB * (SPN + 1) * 2 : kind === 'chi' ? (CRSEG + 1) * 2 : (SCSEG + 1) * 2 + 12;
  const idx = [];
  if (kind === 'wind') { for (let b = 0; b < SPB; b += 1) { const B = b * (SPN + 1) * 2; for (let i = 0; i < SPN; i += 1) { const a = B + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } }
  else if (kind === 'chi') { for (let i = 0; i < CRSEG; i += 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  else { for (let i = 0; i < SCSEG; i += 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } const T0 = (SCSEG + 1) * 2; for (let j = 0; j < 4; j += 1) idx.push(T0 + j * 3, T0 + j * 3 + 1, T0 + j * 3 + 2); }
  const mk = (mat, ro, lift) => {
    const geo = new THREE.BufferGeometry(), pos = new Float32Array(nV * 3), attr = new THREE.BufferAttribute(pos, 3);
    attr.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('position', attr); geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = ro; mesh.visible = false; mesh.position.y = y0 + lift; g.add(mesh);
    return { geo, pos, attr, mesh, mat };
  };
  if (kind === 'chi') {
    const U = { uFreq: { value: 1 }, uOff: { value: new THREE.Vector2() } };
    return { kind, U, outer: mk(ringFlameMat(U, true, CR_ALPHA), 27, 0.065), core: mk(ringFlameMat(U, false, CR_EDGE), 28, 0.072), step: -1, white: white.clone(), half: new THREE.Color() };
  }
  return { kind, outer: mk(flat(white.clone()), 27, 0.065), core: mk(flat(white.clone(), { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), 28, 0.078),
    step: -1, white: white.clone(), half: new THREE.Color() };
}
// a band round the feet, its middle at Rm (waving a little round the ring), hw either side of it
function spreadWave(pos, Rm, hw, phase) {
  for (let i = 0; i <= CRSEG; i += 1) {
    const th = (i / CRSEG) * Math.PI * 2, r = Rm * (1 + CR_AMP * Math.sin(CR_WAVES * th + phase)), c = Math.cos(th), n = Math.sin(th), o = i * 6, ri = Math.max(0, r - hw);
    pos[o] = c * (r + hw); pos[o + 1] = 0; pos[o + 2] = n * (r + hw); pos[o + 3] = c * ri; pos[o + 4] = 0; pos[o + 5] = n * ri;
  }
}
// a crescent on the ground from angle phi: its inner edge at R + lo * w * s, its outer at R + hi * w * s (s its bulge, none at the tips)
function spreadBlade(pos, k, R, phi, w, lo, hi, t0, t1) {
  for (let i = 0; i <= SPN; i += 1) {
    const u = i / SPN, th = phi + SP_SPAN * (t0 + (t1 - t0) * u), s = Math.sin(Math.PI * u), c = Math.cos(th), n = Math.sin(th);
    const ro = R + hi * w * s, ri = R + lo * w * s, o = (k + i * 2) * 3;
    pos[o] = c * ro; pos[o + 1] = 0; pos[o + 2] = n * ro; pos[o + 3] = c * ri; pos[o + 4] = 0; pos[o + 5] = n * ri;
  }
}
function spreadRing(pos, R, hw) {
  for (let i = 0; i <= SCSEG; i += 1) {
    const th = (i / SCSEG) * Math.PI * 2, c = Math.cos(th), n = Math.sin(th), o = i * 6;
    pos[o] = c * (R + hw); pos[o + 1] = 0; pos[o + 2] = n * (R + hw); pos[o + 3] = c * (R - hw); pos[o + 4] = 0; pos[o + 5] = n * (R - hw);
  }
}
function spreadTicks(pos, R, rot, len, bw) {   // four sharp points on the ring, their bases on it, pointing in
  const d = bw / (2 * R), k = (SCSEG + 1) * 2;
  for (let j = 0; j < 4; j += 1) {
    const th = rot + (j * Math.PI) / 2, o = (k + j * 3) * 3;
    pos[o] = Math.cos(th - d) * R; pos[o + 1] = 0; pos[o + 2] = Math.sin(th - d) * R;
    pos[o + 3] = Math.cos(th) * (R - len); pos[o + 4] = 0; pos[o + 5] = Math.sin(th) * (R - len);
    pos[o + 6] = Math.cos(th + d) * R; pos[o + 7] = 0; pos[o + 8] = Math.sin(th + d) * R;
  }
}
// each step (k, -1 off): its shapes written once, white for the first two, then the outer in the tone and the core half-way to white
function tickSpread(sp, k, R, r, tone) {
  const show = k >= 0; sp.outer.mesh.visible = show; sp.core.mesh.visible = show;
  if (!show) { sp.step = -1; return; }
  if (sp.step !== k) {
    if (sp.kind === 'wind') {
      const w = r * SP_W[k], rot = SP_TURN * k;
      for (let b = 0; b < SPB; b += 1) {
        const phi = rot + (b * Math.PI * 2) / SPB, at = b * (SPN + 1) * 2;
        spreadBlade(sp.outer.pos, at, R, phi, w, 0, 1, 0, 1); spreadBlade(sp.core.pos, at, R, phi, w, 0.18, 0.5, -0.06, 1.06);
      }
    } else if (sp.kind === 'chi') {
      const hw = r * CR_W, ph = k * 0.7;
      spreadWave(sp.outer.pos, R - hw * 0.4, hw, ph); spreadWave(sp.core.pos, R + hw * 0.6, r * 0.012, ph);
      if (sp.step < 0) sp.U.uOff.value.set(rnd() * 64, rnd() * 64);   // (each press its own patches)
      sp.U.uFreq.value = CR_FREQ / Math.max(0.1, r) / (1 + 0.16 * k);  // (the pattern opening out from the feet step by step)
    } else {
      const rot = SC_TURN[k], len = r * 0.55, bw = r * 0.3;
      spreadRing(sp.outer.pos, R, r * 0.06); spreadTicks(sp.outer.pos, R, rot, len, bw);
      spreadRing(sp.core.pos, R, r * 0.022); spreadTicks(sp.core.pos, R - len * 0.12, rot, len * 0.7, bw * 0.42);
    }
    sp.outer.attr.needsUpdate = true; sp.core.attr.needsUpdate = true; sp.step = k;
  }
  sp.outer.mat.color.set(k < 2 ? '#ffffff' : tone);
  if (sp.kind === 'chi') sp.core.mat.color.copy(sp.outer.mat.color);   // (its front line the band's own colour)
  else if (k < 2) sp.core.mat.color.copy(sp.white); else sp.core.mat.color.copy(sp.half.set(tone).lerp(sp.white, 0.5));
}

// ---- three quieter looks (b1105nj to b1105nx; user 2026-12-01: "Make few more skill visual effect. No need to be as obvious as
// this one."), in the arcs' low-poly language: flat colours with hard edges, the unit's tone round a white core, a new pose on the
// steps (12 a second).
//  破風 (user: "A mild wind breaking effect for movement related skills"): wind blades sweeping round rings tilted every way about
//   the body's middle, together a ball of wind, the near ones over the body and the far ones hidden behind it.
//  氣焰 (user: "A super-saiyan style of steaming chi for defensive style skills"; then, of the design canvas's concepts, "Apply
//   concept 1 to flame", 貼身火焰): the flame rises off the unit's own outline, behind the body; threads of light rise round it.
//  準星 (user: "A big cross hair style effect formed by a circle and a cross at the unit's right eye, for sniper related
//   skills"): a ring and a cross held on the head in front of the unit's own right eye, turning with the head, seen from every
//   side (b1105nq: "Style B"), the head hiding what lies behind it.
// None of the three crosses the face but the crosshair, which is meant to sit on the eye. Each has the arcs' body outline and,
// at the press, their bolt from the sky (b1105nr, b1105nx; user: "Give all other skills the same thunderbolt from above
// activation effect just like the bolt style skill."); none has a ring on the ground (b1105nw: "remove ground rim effect for all
// skills").
const fxMat = (color, opacity, side) => new T.THREE.MeshBasicMaterial({ color, side: side ?? T.THREE.DoubleSide, fog: false, toneMapped: false, transparent: true, opacity, depthWrite: false });
function stripMesh(g, n, max, mat, ro) {
  const { THREE } = T;
  const idx = []; for (let b = 0; b < max; b += 1) { const B = b * n * 2; for (let i = 0; i < n - 1; i += 1) { const a = B + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(max * n * 2 * 3), attr = new THREE.BufferAttribute(pos, 3);
  attr.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('position', attr); geo.setIndex(idx); geo.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = ro; mesh.visible = false; g.add(mesh);
  return { geo, pos, attr, mat, mesh, n, max };
}
function stripsShow(sm, count) { sm.mesh.visible = count > 0; sm.geo.setDrawRange(0, count * (sm.n - 1) * 6); if (count) sm.attr.needsUpdate = true; }
// a strip through n points, facing the camera, its width across the line as seen (writeStrip's kin, for gentle curves)
function writeCurve(pos, k, pts, n, hw, taper, cx, cy, cz) {
  for (let i = 0; i < n; i += 1) {
    const i3 = i * 3, px = pts[i3], py = pts[i3 + 1], pz = pts[i3 + 2];
    let vx = cx - px, vy = cy - py, vz = cz - pz; const vl = Math.hypot(vx, vy, vz) || 1; vx /= vl; vy /= vl; vz /= vl;
    const a = (i > 0 ? i - 1 : i) * 3, b = (i < n - 1 ? i + 1 : i) * 3;
    const tx = pts[b] - pts[a], ty = pts[b + 1] - pts[a + 1], tz = pts[b + 2] - pts[a + 2];
    const mx = ty * vz - tz * vy, my = tz * vx - tx * vz, mz = tx * vy - ty * vx, w = (hw * taper[i]) / (Math.hypot(mx, my, mz) || 1), o = (k + i * 2) * 3;
    pos[o] = px + mx * w; pos[o + 1] = py + my * w; pos[o + 2] = pz + mz * w;
    pos[o + 3] = px - mx * w; pos[o + 4] = py - my * w; pos[o + 5] = pz - mz * w;
  }
}
// the steps since the press, counted as tickPoly counts them (a look built in the middle of a buff starts at its step, not at
// the press) -> how many steps came with this frame
function fxClock(v, s, now, rate) {   // (rate: of the 12 steps a second)
  const ms = 1000 / clamp(12 * rate, 4, 60); let fresh = 0;
  if (v.step < 0) { v.step = 0; v.stepAt = s.start; fresh = 1; }
  if (now - v.stepAt >= ms) { const k = Math.floor((now - v.stepAt) / ms); v.step += k; v.stepAt += k * ms; fresh = Math.max(fresh, k); }
  v.stepMs = ms;
  return fresh;
}
// a point before the face at its heights (the chin to the brows), in the unit's own frame
const inFace = (d, x, y, z, H) => d.hasFace && y > d.faceLo - H * 0.03 && y < d.faceHi + H * 0.03 && Math.abs(wrapA(Math.atan2(z, x) - d.front)) < FACE_S;
function disposeFx(v) {
  v.g.parent?.remove(v.g);
  if (v.extraGeos) for (const geo of v.extraGeos) geo.dispose();   // (shapes made beforehand and not on show)
  if (v.attached) for (const o of v.attached) o.parent?.remove(o);   // (the chi's layers, drawn on the body's own parts)
  if (v.extraMats) for (const m of v.extraMats) m.dispose();
  v.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
}

const DEG = Math.PI / 180;
// 破風 (b1105nk to b1105nx; user 2026-12-01, of the first try: "make it more three-dimensional"; then of the round-two shapes:
// "keep the surrounding wind effect."): wind blades (a crescent, sharp at both ends, on a thin light core running a little
// longer) sweeping round rings tilted every way about the body's middle, together a ball of wind, the near ones over the body
// and the far ones hidden behind it; walking, standing and dodging alike (b1105nr: "remove the wind tunnel effect."; b1105nu:
// "Remove the dodge wind tunnel too."). A blade that would pass before the face at its heights is left out while it does.
const BN = 7, BMAX = 32;
const BTAPER = [0, 0.55, 0.9, 1, 0.9, 0.55, 0], BCORE = [0.3, 0.55, 0.8, 0.9, 0.8, 0.55, 0.3];
// (its colour, b1105nw; user: "change wind color from white to unit color": the unit's tone, the core the tone half-way to white;
//  a mid gray and a near white before)
const WIND_CORE_MIX = 0.5;
const windColors = (v, tone) => { if (v.color === tone) return; v.outer.mat.color.set(tone); v.core.mat.color.set(tone).lerp(new T.THREE.Color('#ffffff'), WIND_CORE_MIX); v.color = tone; };
// the ball's rings: each one's axis turned from the way it goes about the up axis (az) and raised (el), in degrees, and its
// blades' laps a second
const BALL = [[0, 20, 1.05], [35, -25, 0.9], [-40, 10, 1.15], [70, 35, 0.8], [-75, -30, 1.0], [15, 60, 1.25], [-20, -55, 0.75]];
function buildWind(mech) {
  const { THREE } = T;
  const dims = dimsOf(mech), H = Math.max(2, dims.y1 - dims.y0);
  const g = new THREE.Group(); g.name = 'skill-wind'; mech.root.add(g);
  const outer = stripMesh(g, BN, BMAX, fxMat(new THREE.Color('#ffffff'), 0.78), 32), core = stripMesh(g, BN, BMAX, fxMat(new THREE.Color('#ffffff'), 0.9), 33);
  const v = { g, dims, H, outer, core, step: -1, stepAt: 0, stepMs: 83, vx: 0, vz: 0, dx: 0, dz: 1, spin: rnd() * 3, color: '',
    pts: new Float32Array(BN * 3), q: new THREE.Quaternion(), tv: new THREE.Vector3(), cam: new THREE.Vector3() };
  windColors(v, toneOf(mech));
  live.add({ mech, vfx: v, kind: 'wind' });
  return v;
}
const hideWind = (v) => { stripsShow(v.outer, 0); stripsShow(v.core, 0); };
function tickWind(mech, s, now, dt, enabled) {
  const v = s.wvfx; if (!v) return;
  const on = enabled && now < s.until && mech.state.hp > 0 && mech.root.visible;
  if (!on) { hideWind(v); return; }
  windColors(v, toneOf(mech));
  runWind(v, mech, s.start, now, dt, (s.until - now) / v.stepMs);
}
function runWind(v, mech, start, now, dt, leftSteps) {
  const fresh = fxClock(v, { start }, now, 1);
  // the unit's way and speed: its body's, smoothed over a tenth of a second
  const bv = mech.body && mech.body.velocity, k = 1 - Math.exp(-clamp(dt, 0, 0.1) / 0.1);
  v.vx += ((bv ? bv.x : 0) - v.vx) * k; v.vz += ((bv ? bv.z : 0) - v.vz) * k;
  const sp = Math.hypot(v.vx, v.vz);
  if (sp > 0.6) { v.dx = v.vx / sp; v.dz = v.vz / sp; }
  const d = v.dims, H = v.H, pts = v.pts, shrink = leftSteps < 1 ? 0.45 : leftSteps < 2 ? 0.75 : 1;
  if (fresh) v.spin += fresh * (v.stepMs / 1000) * 0.45;              // the blades go round on the steps
  const pres = 0.3 * WIND_K.idle;   // how much of it shows
  // the way, in the unit's own frame (the unit turns to aim; the ball's rings keep to the way it goes)
  mech.root.getWorldQuaternion(v.q).invert(); v.tv.set(v.dx, 0, v.dz).applyQuaternion(v.q);
  const ul = Math.hypot(v.tv.x, v.tv.z) || 1, ux = v.tv.x / ul, uz = v.tv.z / ul;
  v.g.updateWorldMatrix(true, false); T.camera.getWorldPosition(v.cam); v.g.worldToLocal(v.cam);
  const cx = v.cam.x, cy = v.cam.y, cz = v.cam.z, mid = d.y0 + H * 0.45;
  // (how far out: the ball's two radii together, out from the body's middle every way — b1105nw; Kurumi's further, WIND_DIST_UNIT)
  const per = clamp(Math.round(2 * WIND_K.count), 0, 4), span = 0.95 * WIND_K.len, t = v.spin, wd = WIND_DIST_UNIT[(skillBaseOf(mech.unit) || {}).char] ?? 1, Rh = d.r * 1.75 * wd, Rv = H * 0.33 * wd;
  const hw = H * 0.009 * WIND_K.thick * shrink;
  let n = 0;
  for (let r = 0; r < BALL.length && per > 0; r += 1) {
    const [az, el, laps] = BALL[r], ca = Math.cos(az * DEG), sa = Math.sin(az * DEG), ce = Math.cos(el * DEG), se = Math.sin(el * DEG);
    const wx = -uz, wz = ux, nx = ce * ca * ux + ce * sa * wx, nz = ce * ca * uz + ce * sa * wz, ny = se;
    let e1x = -nz, e1z = nx; const e1l = Math.hypot(e1x, e1z) || 1; e1x /= e1l; e1z /= e1l;
    const e2x = ny * e1z, e2y = nz * e1x - nx * e1z, e2z = -ny * e1x;
    for (let b = 0; b < per && n < BMAX; b += 1) {
      const p0 = t * laps * TAU + (b * TAU) / per + r * 0.7;
      // a blade's points on its ring: its head leads (the last point), its tail trails (the first)
      const ring = (sp2) => { for (let i = 0; i < BN; i += 1) { const ph = p0 + sp2 * (i / (BN - 1) - 0.5), c = Math.cos(ph), sn = Math.sin(ph); pts[i * 3] = (e1x * c + e2x * sn) * Rh; pts[i * 3 + 1] = mid + e2y * sn * Rv; pts[i * 3 + 2] = (e1z * c + e2z * sn) * Rh; } };
      ring(span);
      let bad = false; for (let i = 0; i < BN && !bad; i += 1) if (inFace(d, pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2], H)) bad = true;
      if (bad) continue;
      writeCurve(v.outer.pos, n * BN * 2, pts, BN, hw, BTAPER, cx, cy, cz);
      ring(span * 1.15); writeCurve(v.core.pos, n * BN * 2, pts, BN, hw * 0.32, BCORE, cx, cy, cz);   // the light core, a little longer each way
      n += 1;
    }
  }
  stripsShow(v.outer, n); stripsShow(v.core, n);
  v.outer.mat.opacity = Math.min(1, 0.78 * pres); v.core.mat.opacity = Math.min(1, 0.9 * pres);
}

// 氣焰 (b1105nm; user 2026-12-01, of the first tries: "the flame one is so wrong. Start this one all over. Use Design cavas to
// design some early concepts first."; then: "Apply concept 1 to flame to PT, with tuning levers." — the canvas's 貼身火焰): no
// shell; the flame rises off the unit's own outline. The body is drawn again three times, swollen outward from its axis (the
// same way at every point, so no seams open) and drawn upward, behind the body (pushed back in depth, so the body always hides
// it and the face is never under it), as on the canvas: a thick layer in the unit's tone whose edge licks up in flame tongues,
// waving anew on every step; a thinner, lighter one; a pale rim close round the body. Threads of light rise round it. At the
// press it flares up and its rim flashes white; at the end it sinks away.
const FLAME = [   // the three layers: how far out (unit heights), how far up, how much the edge waves, the flame pattern (0 none), blending, opacity
  { out: 0.075, up: 0.06, wave: 0.55, mask: 1, add: true, alpha: 0.55, ro: 9 },
  { out: 0.038, up: 0.025, wave: 0.45, mask: 1, add: true, alpha: 0.6, ro: 10 },
  { out: 0.011, up: 0, wave: 0, mask: 0, add: false, alpha: 0.85, ro: 11 },
];
const FLAME_OPEN = [0.4, 1.4, 1.15];   // the press: the flare, step by step
const NTH = 36, TN = 5, THTAPER = [0.2, 0.8, 1, 0.8, 0.2];
const FLAME_NOISE = 'float skHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat skNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(skHash(i), skHash(i + vec2(1.0, 0.0)), f.x), mix(skHash(i + vec2(0.0, 1.0)), skHash(i + vec2(1.0, 1.0)), f.x), f.y); }\n';
function flameMat(L, U) {
  const { THREE } = T;
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff'), side: THREE.BackSide, transparent: true, opacity: L.alpha, depthWrite: false, fog: false, toneMapped: false, blending: L.add ? THREE.AdditiveBlending : THREE.NormalBlending });
  m.onBeforeCompile = (shd) => {
    for (const k of Object.keys(U)) shd.uniforms[k] = U[k];
    const head = 'uniform float uOut;\nuniform float uUp;\nuniform float uWave;\nuniform float uT;\nuniform vec3 uC;\nuniform vec3 uH;\nuniform float uPush;\nuniform float uFreq;\nuniform float uMask;\nvarying vec3 vSkW;\n';
    shd.vertexShader = head + shd.vertexShader.replace('#include <project_vertex>', [
      '#include <project_vertex>',
      '{',
      // swollen outward from the axis at its own height (kept between the hips and the head's middle), the same way at any point
      '  vec4 skW = modelMatrix * vec4(transformed, 1.0);',
      '  float skY = clamp(skW.y, uC.y + uH.x, uC.y + uH.y);',
      '  vec3 skD = skW.xyz - vec3(uC.x, skY, uC.z);',
      '  float skL = length(skD);',
      '  vec3 skDir = skL > 1e-4 ? skD / skL : vec3(0.0, 1.0, 0.0);',
      '  float skN = sin(skW.x * 2.3 + skW.z * 1.9 + uT * 1.7) * sin(skW.y * 2.1 - uT * 2.6 + skW.z * 1.1);',
      '  float skUp = clamp((skW.y - uC.y) / uH.z, 0.0, 1.2);',
      '  vec3 skOff = skDir * uOut * (1.0 + uWave * skN) + vec3(0.0, uUp * (0.35 + 0.65 * skUp) * (1.0 + uWave * 0.6 * skN), 0.0);',
      '  vec4 skMV = viewMatrix * vec4(skW.xyz + skOff, 1.0);',
      '  gl_Position = projectionMatrix * skMV;',
      // pushed back past the body, so the body always hides it
      '  vec4 skQ = projectionMatrix * vec4(skMV.xyz + normalize(skMV.xyz) * uPush, 1.0);',
      '  gl_Position.z = skQ.z / skQ.w * gl_Position.w;',
      '  vSkW = skW.xyz + skOff;',
      '}'].join('\n'));
    shd.fragmentShader = head + FLAME_NOISE + shd.fragmentShader.replace('#include <color_fragment>', [
      '#include <color_fragment>',
      '{',
      // flame tongues: a pattern streaming upward, longer low down, its tips fading out high up
      '  float skH = clamp((vSkW.y - uC.y) / uH.z, 0.0, 1.4);',
      '  vec2 skA = vec2((vSkW.x - uC.x) * uFreq, skH * 5.0 - uT * 1.9);',
      '  vec2 skB = vec2((vSkW.z - uC.z) * uFreq + 7.3, skH * 5.0 - uT * 1.9 + 2.1);',
      '  float skN = 0.5 * skNoise(skA) + 0.5 * skNoise(skB);',
      '  float skF = mix(1.0, smoothstep(0.32, 0.66, skN + 0.22 * (1.0 - skH)), uMask);',
      '  diffuseColor.a *= skF * (1.0 - smoothstep(1.05, 1.3, skH));',
      '}'].join('\n'));
  };
  m.customProgramCacheKey = () => 'skill-flame';
  return m;
}
function auraMat(color, opacity, U) {   // the threads: pushed back past the body as the layers are
  const m = fxMat(color, opacity); m.blending = T.THREE.AdditiveBlending;
  m.onBeforeCompile = (shd) => {
    shd.uniforms.uPush = U.uPush;
    shd.vertexShader = 'uniform float uPush;\n' + shd.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  { vec4 skQ = projectionMatrix * vec4(mvPosition.xyz + normalize(mvPosition.xyz) * uPush, 1.0); gl_Position.z = skQ.z / skQ.w * gl_Position.w; }');
  };
  m.customProgramCacheKey = () => 'skill-aura-push';
  return m;
}
function buildChi(mech) {
  const { THREE } = T;
  const dims = dimsOf(mech), H = Math.max(2, dims.y1 - dims.y0);
  const g = new THREE.Group(); g.name = 'skill-chi'; mech.root.add(g);
  const layers = FLAME.map((L) => {
    const U = { uOut: { value: 0 }, uUp: { value: 0 }, uWave: { value: L.wave }, uT: { value: 0 }, uC: { value: new THREE.Vector3() }, uH: { value: new THREE.Vector3(H * 0.25, H * 0.72, H) }, uPush: { value: H * (L.mask ? 0.3 : 0.15) }, uFreq: { value: 1 }, uMask: { value: L.mask } };
    return { L, U, mat: flameMat(L, U) };
  });
  // the body's parts, each drawn again in each layer (as the outline is: not the see-through ghosts, the mouth or the halo)
  const attached = [], parts = [];
  mech.modelHolder?.traverse((o) => { if ((o.isMesh || o.isSkinnedMesh) && o.geometry && !o.userData.skillOverlay && bodyPart(o)) parts.push(o); });
  for (const m of parts) {
    for (const ly of layers) {
      let h;
      if (m.isSkinnedMesh) { h = new THREE.SkinnedMesh(m.geometry, ly.mat); h.bind(m.skeleton, m.bindMatrix); h.bindMode = m.bindMode; }
      else h = new THREE.Mesh(m.geometry, ly.mat);
      if (m.morphTargetInfluences) { h.morphTargetInfluences = m.morphTargetInfluences; h.morphTargetDictionary = m.morphTargetDictionary; }
      h.userData.skillOverlay = true; h.renderOrder = ly.L.ro; h.frustumCulled = false; h.visible = false;
      m.add(h); attached.push(h);
    }
  }
  const TU = { uPush: { value: H * 0.3 } };
  const threads = stripMesh(g, TN, NTH, auraMat(new THREE.Color('#ffffff'), 0.7, TU), 12);
  const th = []; for (let i = 0; i < NTH; i += 1) th.push({ a: rnd() * TAU, rr: 0.9 + rnd() * 0.35, y: rnd(), len: 0.05 + rnd() * 0.05, w: 0.6 + rnd() * 0.5, age: Math.floor(rnd() * 12), life: 10 + Math.floor(rnd() * 6) });
  const v = { g, dims, H, layers, attached, threads, th, TU, step: -1, stepAt: 0, stepMs: 83, color: '', pts: new Float32Array(TN * 3), cam: new THREE.Vector3(), wp: new THREE.Vector3(), c1: new THREE.Color(), cw: new THREE.Color('#ffffff'),
    extraMats: layers.map((ly) => ly.mat) };
  live.add({ mech, vfx: v, kind: 'chi' });
  return v;
}
function tickChi(mech, s, now, dt, enabled) {
  const v = s.cvfx; if (!v) return;
  const on = enabled && now < s.until && mech.state.hp > 0 && mech.root.visible;
  const fresh = fxClock(v, s, now, FLAME_K.fps), step = v.step, left = (s.until - now) / v.stepMs;
  for (const h of v.attached) h.visible = on;
  if (!on) { stripsShow(v.threads, 0); return; }
  const d = v.dims, H = v.H, pts = v.pts, shrink = left < 1 ? 0.35 : left < 2 ? 0.7 : 1;
  const tone = toneOf(mech), flash = step < 2, key = tone + (flash ? '+' : '');
  if (v.color !== key) {
    v.layers[0].mat.color.set(tone); v.layers[1].mat.color.copy(v.c1.set(tone).lerp(v.cw, 0.55));
    v.layers[2].mat.color.copy(flash ? v.cw : v.c1.set(tone).lerp(v.cw, 0.85)); v.threads.mat.color.copy(v.c1.set(tone).lerp(v.cw, 0.85)); v.color = key;
  }
  // the layers: their size this step, the flame pattern's time (it moves on the steps), the unit's place
  const open = (step < FLAME_OPEN.length ? FLAME_OPEN[step] : 1) * shrink;
  const rp = mech.root.getWorldPosition(v.wp);
  for (const ly of v.layers) {
    const U = ly.U;
    U.uOut.value = H * ly.L.out * (ly.L.mask ? FLAME_K.thick : 1) * open; U.uUp.value = H * ly.L.up * FLAME_K.height * open;
    U.uT.value = step * 0.55; U.uFreq.value = (2.4 / d.r) * FLAME_K.count; U.uC.value.set(rp.x, rp.y + d.y0, rp.z);
    ly.mat.opacity = Math.min(1, ly.L.alpha * FLAME_K.alpha);
  }
  // the threads of light: rising round the body, shortening as they go
  const nT = clamp(Math.round(12 * FLAME_K.steam), 0, NTH);
  if (fresh) for (const t of v.th) { t.age += fresh; if (t.age >= t.life) { t.age = 0; t.life = 10 + Math.floor(rnd() * 6); t.a = rnd() * TAU; t.rr = 0.9 + rnd() * 0.35; t.y = rnd(); t.len = 0.05 + rnd() * 0.05; t.w = 0.6 + rnd() * 0.5; } }
  v.g.updateWorldMatrix(true, false); T.camera.getWorldPosition(v.cam); v.g.worldToLocal(v.cam);
  const cx = v.cam.x, cy = v.cam.y, cz = v.cam.z;
  let m = 0;
  for (let i = 0; i < nT; i += 1) {
    const t = v.th[i], u = t.age / t.life, x = Math.cos(t.a) * d.r * t.rr, z = Math.sin(t.a) * d.r * t.rr, y = d.y0 + H * (0.25 + t.y * 0.55) + u * H * 0.35, ln = H * t.len * (1 - u * 0.6);
    for (let q = 0; q < TN; q += 1) { pts[q * 3] = x; pts[q * 3 + 1] = y + ln * (q / (TN - 1)); pts[q * 3 + 2] = z; }
    writeCurve(v.threads.pos, m * TN * 2, pts, TN, H * 0.008 * t.w, THTAPER, cx, cy, cz); m += 1;
  }
  stripsShow(v.threads, m);
  v.threads.mat.opacity = Math.min(1, 0.7 * FLAME_K.alpha);
}

// 準星
const SCOPE_IN = [[1.7, 0.5, 0.45], [1.35, 0.26, 0.75], [1.1, 0.08, 1]];   // the lock-on, step by step: size, turn (radians), opacity
// the right eye: the rigs' own eye bones (the upper lid's and the lower lid's, the unit's own right as the rigs name it), the
// head bone that carries them, and the face's frame there (across from the left eye to the right, up, forward); a rig with no
// eye bones gets the eye where the others have it from the head bone, the face the unit's way
function eyeFrame(mech, H) {
  const { THREE } = T;
  let head = null, headAny = null; const b = {};
  mech.modelHolder?.traverse((o) => {
    if (!o.isBone) return; const n = o.name || '';
    if (/^Bip001_Head$/i.test(n)) head = o; else if (!headAny && /head$/i.test(n)) headAny = o;
    const m = /^Bip001_(eye_R|bone_eye_D_R|eye_L|bone_eye_D_L)$/i.exec(n); if (m) b[m[1].toLowerCase()] = o;
  });
  head = head || headAny;
  mech.root.updateMatrixWorld(true);
  const wp = (o) => o.getWorldPosition(new THREE.Vector3());
  const mid = (a, c) => (a && c ? wp(a).add(wp(c)).multiplyScalar(0.5) : a ? wp(a) : c ? wp(c) : null);
  const rq = mech.root.getWorldQuaternion(new THREE.Quaternion());
  let eye = mid(b.eye_r, b.bone_eye_d_r); const eyeL = mid(b.eye_l, b.bone_eye_d_l);
  let right = eye && eyeL ? eye.clone().sub(eyeL).setY(0) : null;
  if (!right || right.lengthSq() < 1e-6) right = new THREE.Vector3(-1, 0, 0).applyQuaternion(rq);
  right.normalize();
  if (!eye) {
    const base = head ? wp(head) : mech.root.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, H * 0.1, 0));
    eye = base.add(new THREE.Vector3(-0.06 * H, 0.065 * H, 0.045 * H).applyQuaternion(rq));
  }
  const up = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3().crossVectors(up, right).normalize(), left = right.clone().negate();
  return { head, eye, left, up, fwd };
}
function scopeMat(color, U) {
  const m = fxMat(color, 1, T.THREE.DoubleSide);   // seen from every side (b1105nq)
  // drawn a little nearer the camera than it is, so the unit's own hair and hat brim never hide it from the front (a wall
  // still does); how much nearer is set each frame by which way the face is to the camera (tickScope)
  m.onBeforeCompile = (shd) => {
    shd.uniforms.uPull = U.uPull;
    shd.vertexShader = 'uniform float uPull;\n' + shd.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  { vec4 skQ = projectionMatrix * vec4(mvPosition.xyz - normalize(mvPosition.xyz) * uPull, 1.0); gl_Position.z = skQ.z / skQ.w * gl_Position.w; }');
  };
  m.customProgramCacheKey = () => 'skill-scope-pull';
  return m;
}
// (b1105nk; user 2026-12-01: "For the cross hair effect, give it sharp ends and flickering effect"): the cross's four arms
// keep their full width out to the ring and narrow from there to a point; the bars stop at the ring's band, so nothing of one
// colour lies over itself. Its flicker (b1105nl; user, of an on and off one: "i don't mean the full thing turning on and off. I
// mean the constantly changing edge for the crosshair just like the edge for the unit in that thunderbolt effect."): the
// coloured edge round the white core swells and thins on every step as the arcs' body outline does (its 3.5, 5, 4, 5.5 px,
// over again), the whole of it always shown.
const SCOPE_EDGE = HULLPX.map((px) => px / 5);   // the edge's width on each step, of its own width
function buildScope(mech) {
  const { THREE } = T;
  const dims = dimsOf(mech), H = Math.max(2, dims.y1 - dims.y0);
  const f = eyeFrame(mech, H);
  const g = new THREE.Group(); g.name = 'skill-scope'; g.matrixAutoUpdate = false; mech.root.add(g);
  const holder = new THREE.Group(); g.add(holder);
  // the frame in front of the eye, kept on the head bone: its place on the bone, taken once
  const world = new THREE.Matrix4().makeBasis(f.left, f.up, f.fwd).setPosition(f.eye.clone().addScaledVector(f.fwd, H * 0.035));
  const off = f.head ? new THREE.Matrix4().copy(f.head.matrixWorld).invert().multiply(world) : new THREE.Matrix4().copy(mech.root.matrixWorld).invert().multiply(world);
  const U = { uPull: { value: H * 0.35 } };
  const outerMat = scopeMat(new THREE.Color(toneOf(mech)), U), coreMat = scopeMat(new THREE.Color('#ffffff'), U);
  const mk = (mat, ro) => { const o = new THREE.Mesh(new THREE.BufferGeometry(), mat); o.renderOrder = ro; o.frustumCulled = false; holder.add(o); return o; };
  const v = { g, holder, H, bone: f.head, off, m: new THREE.Matrix4(), U, outerMat, coreMat, parts: [mk(outerMat, 40), mk(outerMat, 40), mk(coreMat, 41), mk(coreMat, 41)],
    edges: [], extraGeos: [], step: -1, stepAt: 0, stepMs: 83, color: '', edgeAt: -1,
    gp: new THREE.Vector3(), fw: new THREE.Vector3(), cp: new THREE.Vector3() };
  scopeGeos(v);
  g.visible = false;
  live.add({ mech, vfx: v, kind: 'scope' });
  return v;
}
// the ring round the eye and the cross through it, flat in the frame's plane: the white core once, the coloured edge once for
// each of its widths
function scopeShape(v, w, tipIn) {
  const { THREE } = T, H = v.H;
  const R = H * 0.104 * SCOPE_K.size, lh = H * 0.32 * SCOPE_K.size * SCOPE_K.cross, lv = H * 0.17 * SCOPE_K.size * SCOPE_K.cross;
  const ring = new THREE.RingGeometry(Math.max(1e-3, R - w), R + w, 44, 1);
  const p = [], ix = [];
  const tri = (ax, ay, bx, by, cx, cy) => { const q = p.length / 3; p.push(ax, ay, 0, bx, by, 0, cx, cy, 0); ix.push(q, q + 1, q + 2); };
  const quad = (x0, y0, x1, y1) => { tri(x0, y0, x1, y0, x1, y1); tri(x0, y0, x1, y1, x0, y1); };
  const g0 = Math.max(w * 1.5, R - w), g1 = R + w, th = Math.max(g1 + w, lh - tipIn), tv = Math.max(g1 + w, lv - tipIn);
  quad(-g0, -w, g0, w);                                    // across, inside the ring
  tri(g1, -w, th, 0, g1, w); tri(-g1, w, -th, 0, -g1, -w); // across, each arm from the ring out to its point
  quad(-w, w, w, g0); quad(-w, -g0, w, -w);               // up and down, inside the ring, either side of the across bar
  tri(w, g1, 0, tv, -w, g1); tri(-w, -g1, 0, -tv, w, -g1); // up and down, each arm out to its point
  const cross = new THREE.BufferGeometry(); cross.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); cross.setIndex(ix);
  return [ring, cross];
}
function scopeGeos(v) {
  const hw = v.H * 0.0065 * SCOPE_K.thick;
  for (const geo of v.extraGeos) geo.dispose();
  for (const o of v.parts) o.geometry.dispose();
  v.edges = SCOPE_EDGE.map((k) => scopeShape(v, hw * k, 0));
  const core = scopeShape(v, hw * 0.42, v.H * 0.012);
  v.parts[2].geometry = core[0]; v.parts[3].geometry = core[1];
  v.parts[0].geometry = v.edges[1][0]; v.parts[1].geometry = v.edges[1][1];
  v.extraGeos = v.edges.flat().filter((geo) => geo !== v.parts[0].geometry && geo !== v.parts[1].geometry);
  v.edgeAt = -1;
}
function tickScope(mech, s, now, dt, enabled) {
  const v = s.svfx; if (!v) return;
  const on = enabled && now < s.until && mech.state.hp > 0 && mech.root.visible;
  fxClock(v, s, now, 1);
  v.g.visible = on; if (!on) return;
  const step = v.step, left = (s.until - now) / v.stepMs;
  const tone = toneOf(mech); if (v.color !== tone) { v.outerMat.color.set(tone); v.color = tone; }
  // on the head as it moves: the bone's frame now, times the place taken on it
  if (v.bone) { v.bone.updateWorldMatrix(true, false); v.m.copy(mech.root.matrixWorld).invert().multiply(v.bone.matrixWorld).multiply(v.off); }
  else { mech.root.updateWorldMatrix(true, false); v.m.copy(v.off); }
  v.g.matrix.copy(v.m); v.g.matrixWorldNeedsUpdate = true;
  // nearer the camera by up to a third of the height facing it, by nothing from the side or behind, so from behind the head
  // hides it where it lies behind the head (b1105nq: the user's style B)
  v.g.updateMatrixWorld(true); v.gp.setFromMatrixPosition(v.g.matrixWorld); v.fw.set(0, 0, 1).transformDirection(v.g.matrixWorld);
  T.camera.getWorldPosition(v.cp).sub(v.gp).normalize();
  v.U.uPull.value = v.H * (0.35 * Math.max(0, v.fw.dot(v.cp)) + 0.03);
  // the edge's width for this step (the shapes for every width made beforehand, swapped in)
  const e = ((step % SCOPE_EDGE.length) + SCOPE_EDGE.length) % SCOPE_EDGE.length;
  if (e !== v.edgeAt) {
    const was0 = v.parts[0].geometry, was1 = v.parts[1].geometry;
    v.parts[0].geometry = v.edges[e][0]; v.parts[1].geometry = v.edges[e][1];
    v.extraGeos = v.extraGeos.filter((geo) => geo !== v.parts[0].geometry && geo !== v.parts[1].geometry).concat([was0, was1].filter((geo) => geo !== v.parts[0].geometry && geo !== v.parts[1].geometry));
    v.edgeAt = e;
  }
  const [sz, turn, op] = step < SCOPE_IN.length ? SCOPE_IN[step] : [1, 0, 1], shrink = left < 1 ? 0.6 : left < 2 ? 0.82 : 1;
  v.holder.scale.setScalar(sz * shrink); v.holder.rotation.z = turn;
  v.outerMat.opacity = op; v.coreMat.opacity = op;
}

// ---- THE LOOKS MADE BEFOREHAND (b1105of). Until then a unit's looks were made at its first press, in the middle of play: its
// body measured over every point of its model (8 to 21 ms a time, twice a press), the parts of its looks made (the outline and
// the flame each drawn again on every part of the body) and their shaders compiled in the frame they first showed (five for
// Hoshino's flame), a frame of 270 to 470 ms where the others took 190 (a software renderer, 960 x 540). Now made under the
// loading screen for the match's units, the field's and a Trio's roster units built ahead; the warm frame there draws them once
// (main.js matchWarmDraw) and keeps their shaders. A unit whose model is not in yet has them made at its press, as before.
const DIMS = new WeakMap();   // mech -> its body's measure, taken once its model is in
const rigOf = (mech) => mech && mech.modelHolder && mech.modelHolder.userData && mech.modelHolder.userData.modelRig;
const modelIn = (mech) => { const r = rigOf(mech); return !!(r && r.ready && mech.modelHolder.children.length); };
function dimsOf(mech) {
  let d = DIMS.get(mech);
  if (!d) { d = measure(mech); if (modelIn(mech)) DIMS.set(mech, d); }
  return d;
}
// the unit in its standing pose for the moment of fn (its standing clip's first frame, main.js MODEL_CLIPS_DEFAULT `stand`, through
// a mixer of its own; its pose given back as that mixer lets go of it): a roster unit built ahead has never moved (its model
// stands as its file has it, arms out: measured so, its body came out at the widest the looks allow), and a unit on the field
// may be doing anything
function inStandPose(mech, fn) {
  const r = rigOf(mech), st = r && r.mixer && r.actions && r.actions.stand, clip = st && st.action && st.action.getClip();
  if (!clip) return fn();
  const root = r.mixer.getRoot(), mx = new T.THREE.AnimationMixer(root);
  try { const a = mx.clipAction(clip); a.play(); a.time = 0; mx.update(0); return fn(); }
  finally { mx.stopAllAction(); mx.uncacheRoot(root); mech.root.updateMatrixWorld(true); }
}
// a strip's first quad drawn as nothing (its points all still at the look's middle: two triangles of no size) in the warm frame:
// a draw of nothing at all is passed over by the graphics card's own layer, and the card's set-up for the material with it; the
// strip's first frame on (tickPoly, stripsShow) sets its count again
const warmStrip = (sm) => { if (sm && sm.geo && sm.geo.drawRange.count === 0) sm.geo.setDrawRange(0, 6); };
// main.js matchWarmDraw: the match's units (the four seats' and the roster units built ahead); each one's looks made once, all
// hidden: the arcs' look with its bolt from the sky, the body's outline, and its class's own look
export function skillsPrebuild(mechs) {
  if (!T || sdOn()) return;   // (none in Sudden Death)
  for (const m of mechs) {
    if (!m || !m.root || !m.state || m.state.isRangeTarget || !modelIn(m)) continue;
    try {
      const s = skillOf(m), fx = SKILL_RULES[skillClassOf(m.unit)].fx;
      inStandPose(m, () => {
        dimsOf(m);
        if (!s.pvfx) s.pvfx = buildPoly(m);
        hullsFor(m, s.pvfx);
        if (fx === 'wind' && LOOK_ON.wind && !s.wvfx) s.wvfx = buildWind(m);
        else if (fx === 'chi' && LOOK_ON.chi && !s.cvfx) s.cvfx = buildChi(m);
        else if (fx === 'scope' && LOOK_ON.scope && !s.svfx) s.svfx = buildScope(m);
      });
      for (const sm of [s.pvfx.outer, s.pvfx.core, s.wvfx && s.wvfx.outer, s.wvfx && s.wvfx.core, s.cvfx && s.cvfx.threads]) warmStrip(sm);
    } catch (e) { fault(e); }
  }
}

// ---- the button on the thumb grid (main.js makes it and takes its press, and F's)
// THE BUTTONS' COLOUR (b1105nt; user 2026-12-01: "Oh, and make the skill button's color each unit's according color."): the
// thumb grid's SKILL button and the command cards' wear their unit's tone (toneOf, as the effect itself): the face a light tint
// of it, so the dark icon still reads, lighter again while the skill is on, the cooldown ring a shade darker, the glow the tone
const _btnCol = new Map();
function setBtnTone(b, tone) {
  if (!b || b._tone === tone || !/^#[0-9a-f]{6}$/i.test(tone || '')) return;
  b._tone = tone;
  let c = _btnCol.get(tone);
  if (!c) {
    const n = parseInt(tone.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, bl = n & 255;
    const tint = (k, a) => `rgba(${Math.round(r + (255 - r) * k)}, ${Math.round(g + (255 - g) * k)}, ${Math.round(bl + (255 - bl) * k)}, ${a})`;
    c = { bg: tint(0.42, 1), on: tint(0.7, 1), dim: tint(0.42, 0.5), ring: `rgb(${Math.round(r * 0.82)}, ${Math.round(g * 0.82)}, ${Math.round(bl * 0.82)})`, glow: `rgba(${r}, ${g}, ${bl}, 0.6)` };
    _btnCol.set(tone, c);
  }
  b.style.setProperty('--sk-bg', c.bg); b.style.setProperty('--sk-on', c.on); b.style.setProperty('--sk-dim', c.dim); b.style.setProperty('--sk-ring', c.ring); b.style.setProperty('--sk-glow', c.glow);
}
const ICON = '<svg class="skill-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 2 5 13.2h5.6L9.3 22 19 9.8h-5.7z"/></svg>';
// the thumb grid's button, as main.js made it with the HUD (skillButtonHtml)
function ensureButton() {
  const hud = T.state.hud; if (!hud || !hud.isConnected) return null;
  if (_btn && _btnHud === hud && _btn.isConnected) return _btn;
  const b = hud.querySelector('#buttons .btn-skill'); if (!b) return null;
  _btn = b; _btnHud = hud;
  return b;
}
export function skillButtonHtml() {
  return `<svg class="cd-ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46"/></svg>${ICON}<span class="btn-label">BURST</span>`;   // (its name BURST for the players, b1105ok: "change name to Burst.")
}
// a SKILL button's face (b1105nv; user: "skill buttons has the reload rim effect like reload/dodge/jump buttons", and of the glow and
// the white ring running down while it is on: "Yes"): used, the dodge's and jump's cooling look, its ring empty (b1105ob; the
// gauge filling round the edge before); ready, bright; on, the glow and the shots it has left
function paintSkill(b, m, s, now, C) {
  const active = !!s && now < s.until, full = !active && !!m && skillReady(m, s, now);
  b.classList.toggle('skill-on', active); b.classList.toggle('cooling', !active && !full);
  const ring = b._ring || (b._ring = b.querySelector('.cd-ring circle')); if (!ring) return;
  let f = 0;
  if (active) f = shotsLeft(m, s) / Math.max(1, ((s.base || skillBaseOf(m.unit) || {}).magCapacity) || 1);   // (on: the shots it has left)
  else if (!full && s && s.used && rangeOn()) f = (now - s.until) / RANGE_RELOAD_MS;   // (the Shooting Range's second: the ring filling)
  ring.style.strokeDashoffset = String(C * (1 - clamp(f, 0, 1)));
}
function updateButton(now) {
  const b = ensureButton(); if (!b) return;
  const sd = sdOn(); if (b._sd !== sd) { b._sd = sd; b.style.display = sd ? 'none' : ''; }   // (no skill in Sudden Death)
  if (sd) return;
  // (THE UNIT THE HUD FOLLOWS, b1105nw; user: "The skill button does not shows accordingly in spectate mode after changing
  //  spectating target.": the game's own pick for its HUD, the fire button's count and the dodge's and jump's rings: the watched
  //  unit while spectating, your teammate once you are out, you otherwise)
  const me = (T.focusMech && T.focusMech()) || T.state.player; const s = me && SK.get(me);
  if (me) setBtnTone(b, toneOf(me));
  paintSkill(b, me, s, now, 289.03);
}

// ---- command mode's cards (b1105nt; user 2026-12-01: "Also, make skill activatable in command mode unit card."): the cards of
// your own units, YOU and ALLY (the ones the command view lets you order), each wear the thumb grid's SKILL button in small at
// their right edge; a press there sets off that unit's skill, the button showing it on and then cooling, as the thumb grid's
// does. The view's own taps (select, the shield, the camera) never see a press on it. The cards are known by their slot (main.js
// marks each); online a card the commander may order alone (main.js onlineCommandable), and a press is a message to the server.
const CARD_C = 276.46;   // the ring's length (r 44 of 100)
function cardButton(slot) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'skill-cardbtn'; b.setAttribute('aria-label', 'BURST'); b.dataset.slot = slot;
  b.innerHTML = `<svg class="cd-ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44"/></svg>${ICON}`;
  b._ring = b.querySelector('circle');
  const keep = (e) => { e.stopPropagation(); if (e.cancelable) e.preventDefault(); };
  b.addEventListener('pointerdown', (e) => { keep(e); _cardFire = b.dataset.slot; b.classList.add('is-down'); });
  for (const ev of ['pointerup', 'pointercancel']) b.addEventListener(ev, (e) => { keep(e); b.classList.remove('is-down'); });
  b.addEventListener('pointerleave', () => b.classList.remove('is-down'));
  for (const ev of ['pointermove', 'click', 'dblclick', 'contextmenu']) b.addEventListener(ev, keep);
  return b;
}
function tickCards(now) {
  const layer = document.getElementById('dio-layer'); if (!layer) return;
  for (const card of layer.querySelectorAll('.dio-card[data-slot="player"], .dio-card[data-slot="ally"]')) {
    const slot = card.dataset.slot;
    let b = card.querySelector('.skill-cardbtn');
    if (!T.cardCommandable(slot)) { if (b) b.remove(); continue; }
    if (!b) { b = cardButton(slot); card.appendChild(b); }
    const m = T.state[slot], s = m && SK.get(m), sd = sdOn();
    if (b._sd !== sd) { b._sd = sd; b.style.display = sd ? 'none' : ''; }
    if (m) setBtnTone(b, toneOf(m));
    paintSkill(b, m, s, now, CARD_C);
  }
}

// ---- the screen flash: over the game's own box (#app), not the whole window, and taken away whole when done (b1105oe; user, with an
// iPhone's picture: "a skill activation would cause a constant color block on the left and right sides if the screen." — the flash
// was a layer fixed over the whole window, left in place after each flash at no opacity with its colour on, and an iPhone's Safari
// fills the bars either side of the page with the colour of such a layer, opacity or none: the bars kept the unit's tone)
function tickFlash(now) {
  const t = now - _flashAt;
  let o = 0; if (t >= 0 && t < 260) o = Math.max(0, t < 30 ? 0.32 : t < 70 ? 0.08 : t < 110 ? 0.26 : 0.26 * (1 - (t - 110) / 150));
  if (o === _flashO) return;
  if (!_flashEl) { _flashEl = document.createElement('div'); _flashEl.className = 'skill-flash'; }
  if (o > 0) {
    const host = document.getElementById('app') || document.body;
    if (_flashEl.parentNode !== host) host.appendChild(_flashEl);
    if (_flashO === 0) { _flashEl.style.background = toneOf(T.state.player); _flashEl.style.display = 'block'; }
    _flashEl.style.opacity = String(o);
  } else { _flashEl.style.display = 'none'; _flashEl.style.background = ''; _flashEl.style.opacity = '0'; }
  _flashO = o;
}
// ---- THE SKILLS ON THE UNIT PICKER (b1105nx; user 2026-12-01: "We need to introduce the skill effects somewhere in the game. I'm
// thinking about this area at unit selection menu. And they should be hidden when there's a unit file showing. Use design canvas
// to provide few visual samples.", then of the canvas's three: "Yes, implement sample B on PT"): in the empty space under the
// offline unit picker's PROFILE folder, six stickers, one a class in its colour, and under them a ticket with the skill of the
// sticker tapped (b1105ny; user: "make the skill intro in unit selection menu not playing itself.": it turned every 2.5 s before).
// Each sticker the skill's bolt, and none picked, and no ticket, until one is tapped; a tap anywhere else takes the pick away
// (b1105og; user 2026-12-02: "change all skill icon to the bolt icon in selection menu. Also, don't make it selected unless
// there's been a tap on it, and make the selection disappear once the taps happens somewhere else again."; each class's own
// effect's sign and AR picked from the start before, and the last one tapped when it came back). It sits in the folder itself, below its edge,
// so it goes the moment a unit's file fills the folder and comes back when the folder is empty again; a portrait phone hides the
// empty folder and it with it; a short screen (a phone on its side) takes the stickers in one row (style.css). The online pickers
// have no folder.
// (the effect's word on the ticket, WIND, FLAME, BOLT or SCOPE, gone in b1105oj; user: "remove the wind/flame/bolt title from the
//  skill intro"; DODGE ×1.5 every class's from then on)
const INTRO = [   // class, its colour (the game's own), what it does (the shield: damage taken)
  ['AR', 'var(--cyan)', ['−30%', 'RPM +10%', 'DODGE ×1.5']],
  ['SMG', 'var(--lime)', ['−30%', 'SPREAD −20%', 'DODGE ×1.5']],
  ['SG', 'var(--yellow)', ['−60%', 'DODGE ×1.5']],
  ['MG', 'var(--teal)', ['−30%', 'RPM +10%', 'SPREAD −20%', 'DODGE ×1.5']],
  ['RF', 'var(--lavender)', ['−30%', 'RECOVERY +10%', 'DODGE ×1.5']],
  ['SR', 'var(--slate)', ['−40%', 'QUICK SHOT', 'DODGE ×1.5']],
];
const INTRO_TILT = [-6, 4, -3, 5, -4, 3];
function introSign(kind) {
  const st = 'fill="none" stroke="#1B1B2F" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"', fl = 'fill="#FFFFFF" stroke="#1B1B2F" stroke-width="2.3" stroke-linejoin="round"';
  const body = {
    bolt: `<path d="M13.5 2 5 13.6h6.2L10 22l8.6-11.8h-6.3L13.5 2z" ${fl}></path>`,
    shield: `<path d="M12 2.8 4.8 5.9v5.6c0 4.3 3 7.8 7.2 9.7 4.2-1.9 7.2-5.4 7.2-9.7V5.9L12 2.8z" ${fl}></path><path d="M8.6 12h6.8" ${st}></path>`,
  }[kind];
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}
function introHTML() {
  const stickers = INTRO.map(([c, col], i) => `<button type="button" class="sk-st" data-i="${i}" aria-label="${c} burst"><span class="sk-dot" style="--c:${col};--r:${INTRO_TILT[i]}deg">${introSign('bolt')}</span><span class="sk-cl">${c}</span></button>`).join('');
  const tickets = INTRO.map(([c, col, fx], i) => `<div class="sk-ti" data-i="${i}" hidden><div class="sk-l1"><span class="sk-badge" style="--c:${col}">${c}</span><span class="sk-len">1 MAG</span></div>`
    + `<div class="sk-l2"><span class="sk-sh">${introSign('shield')}${fx[0]}</span>${fx.slice(1).map((x) => `<span>${x}</span>`).join('')}</div></div>`).join('');
  return `<div class="sk-intro" role="group" aria-label="Burst"><div class="sk-head"><span class="sk-tag">BURST</span><span class="sk-sub"><span>ONCE PER LIFE</span> <span>FULL MAG ON USE</span></span></div>`
    + `<div class="sk-grid">${stickers}</div><div class="sk-tick" aria-live="polite" hidden>${tickets}</div></div>`;
}
let _intro = null, _introAway = false;   // the stickers shown now ({ el, sel: the sticker picked, -1 none }); the tap elsewhere watched
function introPick(i) {
  const it = _intro; if (!it) return;
  it.sel = i;
  for (const b of it.el.querySelectorAll('.sk-st')) b.classList.toggle('on', Number(b.dataset.i) === i);
  for (const t of it.el.querySelectorAll('.sk-ti')) t.hidden = Number(t.dataset.i) !== i;
  const tick = it.el.querySelector('.sk-tick'); if (tick) tick.hidden = i < 0;
}
// a tap anywhere but on a sticker takes the pick away (watched from the first showing, the page's whole life)
function introWatchAway() {
  if (_introAway) return; _introAway = true;
  document.addEventListener('pointerdown', (e) => {
    if (_intro && _intro.sel >= 0 && !(e.target && e.target.closest && e.target.closest('.sk-intro .sk-st'))) introPick(-1);
  }, true);
}
// every frame of the menus: the stickers put under an empty folder
function tickIntro(now) {
  if (_intro && !_intro.el.isConnected) _intro = null;   // (a unit's file filled the folder, or the picker closed)
  if (!_intro) {
    const side = document.querySelector('.menu.picker .picker-side.picker-folder:not(.has-card)');
    if (!side) return;
    side.insertAdjacentHTML('beforeend', introHTML());
    const el = side.lastElementChild;
    _intro = { el, sel: -1 };
    for (const b of el.querySelectorAll('.sk-st')) b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); introPick(Number(b.dataset.i)); });
    introPick(-1); introWatchAway();
  }
}

// a unit's looks: drawn every frame while its skill lasts (made beforehand, or here if they were not); `shown` false turns every
// part of them off at once (the finale's shot of the fallen unit, b1105nw). Off, they are taken off once and then left alone
// (b1105of: a unit's looks wait made, hidden, from the match's start)
function looksOf(m, s, now, dt, shown) {
  const fx = s.fx || 'bolt', want = shown && now < s.until;
  if (!want && s.lookOff) return;
  s.lookOff = !want;
  if (want) {
    if (!s.pvfx) s.pvfx = buildPoly(m);   // (for the quieter three, its outline and its bolt from the sky)
    if (fx === 'wind' && LOOK_ON.wind && !s.wvfx) s.wvfx = buildWind(m);
    if (fx === 'chi' && LOOK_ON.chi && !s.cvfx) s.cvfx = buildChi(m);
    if (fx === 'scope' && LOOK_ON.scope && !s.svfx) s.svfx = buildScope(m);
  }
  if (s.pvfx) tickPoly(m, s, now, dt, shown, fx !== 'bolt');
  if (s.wvfx) tickWind(m, s, now, dt, shown && fx === 'wind' && LOOK_ON.wind);
  if (s.cvfx) tickChi(m, s, now, dt, shown && fx === 'chi' && LOOK_ON.chi);
  if (s.svfx) tickScope(m, s, now, dt, shown && fx === 'scope' && LOOK_ON.scope);
}
// THE FINALE (b1105nw; user 2026-12-01: "The skill effect visual should not be shown in loser camera, should be kept playing during
// winner camera."): the match over, the looks are still drawn every frame: all off while the camera is on the fallen unit (its
// shot, and the take to the winner until half-way, the game's own switch of the shot's unit), on and moving from there (the
// take's second half, the winner's shot, its hold). A standing unit's skill is held on through it, so it never runs out on the
// winner's shot; a fallen unit's ends with it.
function finaleLooks(now, dt, shown) {
  for (const m of T.getAllFighters()) {
    const s = SK.get(m); if (!s) continue;
    if (now < s.until) { if (m.state && m.state.hp > 0) s.until = Math.max(s.until, now + 2500); else s.until = now; }
    if (s.buffed && now >= s.until) end(m, s);
    looksOf(m, s, now, dt, shown);
  }
}
// ---- the frame (main.js, every frame, right after the 3D characters' animation; the menus' frames too)
export function skillsTick(dt, now) {
  if (!T) return;
  try { frame(dt, now); } catch (e) { fault(e); }
}
function frame(dt, now) {
  const st = T.state, running = T.matchLive();   // (a match being played: offline the loop's own flag, online the room's match live)
  if (!running) tickIntro(now);   // (the unit picker's stickers: no picker while a match runs)
  if (!_res) _res = new T.THREE.Vector2();
  T.renderer.getSize(_res);
  // a new match: the last one's looks taken down (the match's own kept: its units', and a Trio's roster units built ahead, whose
  // looks were made under the loading screen, b1105of)
  const key = running ? st.player : null;
  if (key !== _lastMatch) {
    const fs = T.matchMechs ? T.matchMechs() : T.getAllFighters();
    for (const e of live) if (!fs.includes(e.mech)) { (e.kind === 'poly' ? disposePoly : disposeFx)(e.vfx); live.delete(e); }
    _lastMatch = key;
  }
  if (!running) {
    _cardFire = null; T.takeSkillTap(); T.drainSkillStarts();   // (a press, or a start told, between matches is none)
    const fv = T.finaleView ? T.finaleView() : null;   // (the match's closing shots: 'loser' or 'winner', none after them)
    if (fv) finaleLooks(now, dt, fv === 'winner');
    tickFlash(now); return;
  }
  if (st.online) onlineFrame(dt, now); else offlineFrame(dt, now);
  updateButton(now);
  if (st.hud && st.hud.classList.contains('dio-cmd')) tickCards(now);
  tickFlash(now);
}
// OFFLINE: the page runs the skill. The press (the thumb grid's, F's: main.js; a card's); the skill's magazine, a shot counted at
// each new last-shot time, the skill done with no shot left or its unit down; a bot's own press.
function offlineFrame(dt, now) {
  const st = T.state;
  if (T.takeSkillTap() && !T.playerIsBotDriven()) activate(st.player, now);
  if (_cardFire) { const m = st[_cardFire]; _cardFire = null; if (m) activate(m, now); }   // (a command-mode card's SKILL button)
  // (command mode: the game's own switch, the command view chosen, which holds through the match's opening and closing shots)
  const cmd = !!T.commandOn(), sd = sdOn();
  for (const m of T.getAllFighters()) {
    const s = skillOf(m);
    if (s.rule && now < s.until) {
      if (m.state.lastFireAt !== s.fireSeen) { s.fireSeen = m.state.lastFireAt; s.shots += 1; }
      if (!(shotsLeft(m, s) > 0)) s.until = now;
    }
    if (now < s.until && m.state && m.state.hp <= 0) s.until = now;   // (a unit down: its skill with it, the look fading off the body)
    if (s.buffed && now >= s.until) end(m, s);
    // a bot's: once its health is down to half ("keep BOTs' activation timing as when their HP drops to 50%"); in command mode
    // your own units wait for their card's button ("Wait for command")
    if (!sd && m.state && m.state.hp > 0 && m.state.hp <= halfHp(m) + 1e-6 && !m.state.isRangeTarget && !(now < s.until)
      && skillReady(m, s) && (m !== st.player || T.playerIsBotDriven()) && !(cmd && (m === st.player || m === st.ally)))
      activate(m, now);
    looksOf(m, s, now, dt, true);
  }
}
// ONLINE: the server runs the skill (shared skill.js). Each unit's as the server's events tell it (connection.js): on from its
// start until its end, used for the rest of that unit's life; the class's copy on the unit meanwhile (the HUD's numbers read
// it). A press is the page's frame (the thumb grid's, F's: main.js) or a card's message; each start's sound and flash once its
// unit shows it.
function onlineFrame(dt, now) {
  if (_cardFire) { const slot = _cardFire; _cardFire = null; T.sendSkillUse(slot); }
  for (const m of T.getAllFighters()) {
    const s = skillOf(m);
    onlineSync(m, s, now);
    if (now < s.until && m.state && m.state.hp <= 0) s.until = now;
    if (s.buffed && now >= s.until) end(m, s);
    looksOf(m, s, now, dt, true);
  }
  for (const k of T.drainSkillStarts()) {
    const m = T.onlineMechOf(k.id), s = m && SK.get(m);
    if (s && now < s.until) announce(m, s, now);
  }
}
function onlineSync(m, s, now) {
  const id = T.onlineIdOf(m); if (!id) return;
  const f = T.onlineFighter(id), k = T.onlineSkill(id);
  const mine = !!k && k.life === (f?.rosterIdx ?? 0);   // (the seat's unit now: a Trio respawn's skill is its own)
  s.used = mine;
  const on = mine && k.on && (f?.hp ?? 0) > 0;
  if (on && !(now < s.until)) begin(m, s, now);
  else if (!on && now < s.until) s.until = now;
  if (on) s.shots = Math.max(0, (f?.shotsFired ?? 0) - (k.shot0 ?? 0));
}

// main.js, once, at the module's end: the game's handles — THREE, scene, camera, renderer, state, matchLive, getAllFighters, matchMechs,
// playerIsBotDriven, commandOn, cardCommandable, focusMech, finaleView; takeSkillTap (the press of the thumb grid or F since the last frame,
// offline), playSkillSound; online: onlineIdOf, onlineMechOf, onlineFighter, onlineSkill, drainSkillStarts, sendSkillUse
export function skillsSetup(refs) {
  T = refs;
  // (a dev hook, as the game's own: the headless checks read and drive the skill through it)
  if (typeof window !== 'undefined') window.__skills = { SK, skillOf, activate: (m) => activate(m || T.state.player, performance.now()), rules: SKILL_RULES, classOf: skillClassOf, halfHp, skillReady };
}
