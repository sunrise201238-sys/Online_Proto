// THE COOLDOWN RINGS (b1105mu; user 2026-11-29: "Give Dodge and Jump the button edge cooldown visual like reload has. PT and 1.0.1.",
// and of the looks drawn on a design canvas, "B 半透明加本色圈"). While DODGE's or JUMP's cooldown runs the button wears the FIRE
// button's empty-magazine look (its face, edge and shadow at 55%, its words at 40%) and the FIRE button's ring at the edge, in the
// button's own colour: from the press it fills round the button and it goes the moment the button works again. The page draws it (main.js updateHud: cooldownRing) from the unit's
// stepCooldownUntil and jumpCooldownUntil and the lengths a press sets; these tests hold the sim to those lengths, the snapshot to
// carrying the two fields (the online HUD reads them, with no byte more on the wire), and the page's source to its parts.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createMatchState, tickMatch, emptyInput, buildSnapshotFor, UNIT_DATA, STEP_COOLDOWN_MS, JUMP_COOLDOWN_MS, TICK_RATE_MS, TICK_DT
} from '../src/sim/index.js';
import '../tools/maps/arena_files.mjs';

const START = 1000;
function lone(unit) {
  const m = createMatchState({ mapKey: 'arena1', mode: '1v1', p1UnitKey: unit, p2UnitKey: 'unit1', startTime: START });
  const f = m.fighters.p1, o = m.fighters.p2; f.invulnerableUntil = 1e15; o.invulnerableUntil = 1e15; o.pos.x = 120; o.pos.z = 60; f.pos.x = -120; f.pos.z = -60;
  return { m, f };
}
// a press on a player's inputs, after a second standing; the cooldown it set, from the press's tick
function press(unit, key) {
  const { m, f } = lone(unit); let now = START;
  for (let t = 0; t < 60; t += 1) { now += TICK_RATE_MS; tickMatch(m, { p1: emptyInput(), p2: emptyInput() }, now, TICK_DT, []); }
  now += TICK_RATE_MS; const i = emptyInput(); i[key] = true; if (key === 'stepTap') i.moveX = 1;
  tickMatch(m, { p1: i, p2: emptyInput() }, now, TICK_DT, []);
  return { m, f, now, left: (key === 'stepTap' ? f.stepCooldownUntil : f.jumpCooldownUntil) - now };
}

test('the lengths the rings are drawn by are the ones a player\'s press sets, for every unit', () => {
  assert.equal(STEP_COOLDOWN_MS, 1175); assert.equal(JUMP_COOLDOWN_MS, 1500);
  for (const [key, u] of Object.entries(UNIT_DATA)) {
    const d = press(key, 'stepTap'); assert.equal(d.left, u.stepCooldownMs ?? STEP_COOLDOWN_MS, `${key}: the dodge's cooldown`);
    const j = press(key, 'jump'); assert.equal(j.f.airborne, true, `${key} jumped`); assert.equal(j.left, Math.max(u.jumpCooldownMs ?? JUMP_COOLDOWN_MS, 250), `${key}: the jump's cooldown`);
  }
});

test('and a press the ring says is ready works: a dodge again the tick its cooldown is over, and not a tick before', () => {
  const { m, f, now: t0 } = press('unit1', 'stepTap'); let now = t0; const until = f.stepCooldownUntil; let firstAgain = null;
  for (let t = 0; t < 120 && firstAgain == null; t += 1) { now += TICK_RATE_MS; const i = emptyInput(); i.stepTap = true; i.moveX = -1; tickMatch(m, { p1: i, p2: emptyInput() }, now, TICK_DT, []); if (f.stepCooldownUntil > until) firstAgain = now; }
  assert.ok(firstAgain != null && firstAgain >= until && firstAgain - until < TICK_RATE_MS, `the next dodge at ${firstAgain}, the cooldown over at ${until}`);
});

test('what the online HUD reads comes with every snapshot, the own team\'s and the other\'s: no field is added for it', () => {
  const { m, f } = press('unit1', 'stepTap'); f.jumpCooldownUntil = 4321;
  for (const team of ['A', 'B']) {
    const s = buildSnapshotFor(m, team).fighters.p1;
    assert.equal(s.stepCooldownUntil, f.stepCooldownUntil, `team ${team} sees the dodge's`); assert.equal(s.jumpCooldownUntil, 4321, `team ${team} sees the jump's`);
  }
});

test('the page: DODGE and JUMP carry the FIRE button\'s ring, the HUD fills it from the two cooldowns, the online mirror brings them', (t) => {
  const file = new URL('../../client/src/main.js', import.meta.url), css = new URL('../../client/src/style.css', import.meta.url);
  if (!fs.existsSync(file) || !fs.existsSync(css)) { t.skip('no client beside the sim'); return; }
  const src = fs.readFileSync(file, 'utf8'), style = fs.readFileSync(css, 'utf8');
  // the ring's own markup, the FIRE button's circle (r 46 in the 100 box), on the two buttons the loop builds
  assert.equal(src.split('<svg class="cd-ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46"/></svg>').length - 1, 1);
  assert.ok(src.includes('<svg class="reload-ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46"/></svg>'), 'the FIRE button\'s, as it was');
  // the page's lengths are the sim's
  assert.ok(src.includes(`const STEP_COOLDOWN_MS = ${STEP_COOLDOWN_MS};`)); assert.ok(src.includes(`const JUMP_COOLDOWN_MS = ${JUMP_COOLDOWN_MS};`));
  assert.ok(src.includes('cooldownRing(hudRefs.stepBtn, hudRefs.stepRing, s.stepCooldownUntil, u.stepCooldownMs ?? STEP_COOLDOWN_MS, now);'));
  assert.ok(src.includes('cooldownRing(hudRefs.jumpBtn, hudRefs.jumpRing, s.jumpCooldownUntil, Math.max(u.jumpCooldownMs ?? JUMP_COOLDOWN_MS, 250), now);'));
  assert.ok(src.includes('const CD_RING_LEN = 2 * Math.PI * 46;'));
  // online: the mech's state takes the two from the fighter it mirrors (the prediction's own, or a snapshot's)
  const mirror = src.slice(src.indexOf('function mirrorFighterToMech(fighter, mech) {'), src.indexOf('function mirrorFighterToMech(fighter, mech) {') + 4000);
  assert.ok(mirror.includes('s.stepCooldownUntil = fighter.stepCooldownUntil ?? 0;') && mirror.includes('s.jumpCooldownUntil = fighter.jumpCooldownUntil ?? 0;'));
  // the style sheet: the FIRE button's place, width, start and turn; shown while .cooling
  for (const rule of ['.buttons .cooling .cd-ring { opacity: 1; }', 'stroke: var(--cd-ring);', '.buttons .btn-step { --cd-ring: var(--cyan); }', '.buttons .btn-jump { --cd-ring: var(--lime); }']) assert.ok(style.includes(rule), rule);
  // (the look the user picked, "B 半透明加本色圈": the FIRE button's empty look on a cooling button — its face, its edge, its shadow, its words)
  assert.ok(style.includes('.buttons .btn-shoot.empty { background: rgba(255, 255, 255, 0.55); border-color: rgba(27, 27, 47, 0.55); box-shadow: 4px 4px 0 rgba(27, 27, 47, 0.55); }'), 'the FIRE button\'s, as it was');
  for (const rule of ['.buttons .btn-step.cooling { background: rgba(62, 224, 255, 0.55); }', '.buttons .btn-jump.cooling { background: rgba(198, 242, 74, 0.55); }',
    '.buttons .btn-step.cooling, .buttons .btn-jump.cooling { border-color: rgba(27, 27, 47, 0.55); box-shadow: 4px 4px 0 rgba(27, 27, 47, 0.55); color: rgba(27, 27, 47, 0.4); }']) assert.ok(style.includes(rule), rule);
  assert.ok(style.includes('--cyan: #3EE0FF;') && style.includes('--lime: #C6F24A;'), 'the 55% faces are the two colours\' own');
  const ring = style.slice(style.indexOf('.buttons .cd-ring {'), style.indexOf('.buttons .cooling .cd-ring'));
  for (const k of ['top: -4px;', 'left: -4px;', 'width: calc(100% + 8px);', 'height: calc(100% + 8px);', 'pointer-events: none;', 'transform: rotate(-90deg);']) assert.ok(ring.includes(k), k);
});
