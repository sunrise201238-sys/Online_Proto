// Pure-data tunables and unit/map definitions. No imports.
// Mirrors the constants currently inlined at the top of client/src/main.js.

// Pilot stats per unit fall back to the global defaults further down
// (MAX_HP, BOOST_CAP, WALK_SPEED, BOOST_MOVE_SPEED, BOOST_DASH_DRAIN_PER_TICK,
// BOOST_REGEN_PER_TICK, JUMP_INITIAL_VELOCITY, JUMP_HOVER_MS,
// JUMP_COOLDOWN_MS, JUMP_BOOST_COST; the dodge family is likewise per-unit
// tunable via optional stepBoostCost / stepDurationMs (ALSO the i-frame
// window) / stepCooldownMs / stepDistance falling back to the STEP_*
// globals). Units declare core fields explicitly so the schema is visible —
// mirrors client/src/main.js.
//
// Fire rate is authored as `firePerMinute` (RPM, real-gun-spec style). The
// engine consumes `fireCooldownMs` (per-shot minimum delay in ms) which is
// auto-derived from RPM by the normalization loop right after this block.
// Setting fireCooldownMs directly still works as an escape hatch — the
// normalizer only fills it in when it's absent.
export const UNIT_DATA = {
  unit1: {
    id: 'unit1',
    name: 'Unit 1 / Assault Rifle',

    // Pilot stats
    hp: 100,
    boostCap: 250,
    walkSpeed: 12,            // owner 2026-09-24 (was 16)
    sprintSpeed: 11.76,
    boostDrain: 1.1,
    boostRegen: 6.885,
    jumpVelocity: 30,
    jumpHoverMs: 300,
    jumpCooldownMs: 1500,
    jumpBoostCost: 48,

    // Weapon spec
    lockRange: 110,   // (PT and 9.6 b1105et, user 2026-11-10, the lock-range table: 110; 112 until then)
    // (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "remove all 2V2 lock range settings" — no unit carries lockRange2v2 now; 2v2 bots take lockRange, as 1v1 does)
    projectileSpeed: 2500,   // (PT b1105lj, 1.0.0 b1105lo, user 2026-11-27: "Implement 2500 speed", the automatic weapons' rounds; 1100 until then) (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "Change all AR/SMG/MG/Rifle bullet speed to 1100"; 600 until then)
    firePerMinute: 700,        // ≈ 85.71 ms cooldown — 96 ms tick slot (10.4/s); AR/SMG cadence ladder: M4 700 < FAMAS 900 < EVO3 1100
    spreadCount: 1,
    spreadAngle: 0,   // (b1105fw, user 2026-11-11: "Change every units accuracy from 0.02 to 0. Except Aris" and "Even for those who are not 0.02, change theirs to 0 as well"; 0.02 until then) base SA (rad, full cone) — Saori M4 — same as 0.8.3 M4: sure-hit 160 at base, 53 at cap (bloom port 2026-09-22)
    sdReach: 80,               // SD engage reach (owner 2026-10-11): the band's far edge and the cap on every enemy's floor — 80, not the cone's sure-hit 160
    bloomPerShot: 0.003,   // (PT b1105ln, 1.0.0 b1105lo, user 2026-11-27: "1.5 times the bloom per shot universally"; 0.002 until then) SA added per shot
    bloomCap: 0.06,            // SA ceiling while spraying
    bloomRecoverPerSec: 0.035,  // SA recovered per second
    bloomRecoverDelayMs: 200,  // recovery starts this long after the last shot (0 = between the shots of a burst too)
    damage: 4,                // owner 2026-09-24 (was 4.5): 25 rounds to a full-HP kill instead of 23
    magCapacity: 30,
    botFireCap: 30,         // bot: shots per trigger pull (fire cap, 2026-08-01)
    reloadMs: 1500,
    autoReload: false,
    stun: { ms: 50, moveScale: 0.625 }   // (PT b1105ll and b1105lm, 1.0.0 b1105lo, user 2026-11-27: "make the stun effect (the walk speed de-buff only, not the time) 50% less universally", then "half time the duration also" — the slow-down halved, the speed left 0.25 -> 0.625, and the time, 100 ms -> 50; 100 ms at 0.25 until then)
  },
  unit2: {
    id: 'unit2',
    name: 'Unit 2 / Shotgun',

    // Pilot stats
    hp: 100,
    boostCap: 250,
    walkSpeed: 16,
    sprintSpeed: 11.76,
    boostDrain: 1.1,
    boostRegen: 6.885,
    jumpVelocity: 30,
    jumpHoverMs: 300,
    jumpCooldownMs: 1500,
    jumpBoostCost: 48,

    // Weapon spec — the WIDE shotgun (owner 2026-10-10: the two shotguns'
    // patterns swapped; the 1.4x fan was Haruka's since 2026-07-14). Her
    // volley is stretched 1.4x horizontally (volleyStretchX below; vertical
    // unchanged) — a dodge-catching fan vs Haruka's concentrated slug.
    // Pellet-cluster fighting distance; the bot band rule (sweet spot =
    // lockRange, edges ±BOT_BAND_HALF_WIDTH) gives the shotgun its band.
    lockRange: 80,   // (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "multiply all existing LR settings by 2 times"; 40 until then)
    projectileSpeed: 600,   // (PT and 1.0.0 b1105ls, user 2026-11-27: "change SG pellet speed to 600"; 1000 from b1105lq) (PT and 1.0.0 b1105lq, user 2026-11-27: "Increase SG pellet speed to 1000"; 600 until then) (PT b1105lj, 1.0.0 b1105lo, user 2026-11-27: "SG 600"; 500 until then) (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "Change Shotgun bullet speed to 500"; 350 until then) // 300 -> 350 (owner 2026-09-22, as on the demo line): shorter flight, less target drift before impact; the pattern opens by distance, so its shape is unchanged
    firePerMinute: 250,         // ≈ 697.67 ms cooldown
    spreadCount: 8,
    pelletRange: 150,        // (PT and 9.6 b1105et, user 2026-11-10: "change shotgun pellet effective range from 100 to 150"; 100 until then) the blast's reach in units (25 m; user 2026-10-25, PT first): the volley dies once its centre has flown this far
                             // (projectiles.js _tickVolley, and the offline mirror), and a bot does not fire it at a target farther than this (nbrain.js)
    // 16 degrees in radians, computed once.
    spreadAngle: 0,   // (b1105fw, user 2026-11-11: "Change every units accuracy from 0.02 to 0. Except Aris" and "Even for those who are not 0.02, change theirs to 0 as well"; (16 * Math.PI) / 180 until then)
    damage: 4,               // per pellet (volley max 8 x 4 = 32 point-blank; owner 2026-09-27, was 3 / 24 since 2026-09-24, 5 / 40 before)
    magCapacity: 7,
    botFireCap: 4,         // bot: shots per trigger pull (fire cap: 4 blasts per trigger pull, 2026-08-01)
    reloadMs: 1200,
    autoReload: true,
    stun: { ms: 50, moveScale: 0.625 },   // (PT b1105ll and b1105lm, 1.0.0 b1105lo, user 2026-11-27: "make the stun effect (the walk speed de-buff only, not the time) 50% less universally", then "half time the duration also" — the slow-down halved, the speed left 0.25 -> 0.625, and the time, 100 ms -> 50; 100 ms at 0.25 until then)
    // Horizontal-only pattern widening (see volleyPelletOffset): applied
    // after the per-shot random rotation, so blasts stay randomized while
    // the cloud is 1.4x wider and exactly as tall as Haruka's.
    volleyStretchX: 1.4
  },
  unit3: {
    id: 'unit3',
    name: 'Unit 3 / Sniper Rifle',
    crouchHit: ['Normal_Attack_Ing', 'Normal_Reload'],   // (b1105ct: her crouched hit capsule online too — history.js hitCapOf)

    // Pilot stats
    hp: 100,
    boostCap: 250,
    walkSpeed: 12,            // owner 2026-09-24 (was 16)
    sprintSpeed: 11.76,
    boostDrain: 1.1,
    boostRegen: 6.885,
    jumpVelocity: 30,
    jumpHoverMs: 300,
    jumpCooldownMs: 1500,
    jumpBoostCost: 48,

    // Weapon spec
    lockRange: 200,   // (PT and 9.6 b1105et, user 2026-11-10, the lock-range table: 200; 240 until then)
    projectileSpeed: 4500,     // (PT b1105fd, 9.6 b1105fd, user 2026-11-10: "Change Aru/Hiyori bullet speed from 4000 to 4500"; 4000 until then) user 2026-10-22 (was 2500): 16 u a tick at 4000, the 120 u lock crossed in 2 ticks
    firePerMinute: 60,         // = 1000 ms cooldown (exact)
    spreadCount: 1,
    spreadAngle: 0,   // (b1105fw, user 2026-11-11: "Change every units accuracy from 0.02 to 0. Except Aris" and "Even for those who are not 0.02, change theirs to 0 as well"; 0.02 until then)
    damage: 50,
    // Distance-tiered damage (locked at fire time): closer than nearDist →
    // near, between nearDist and midDist → mid, beyond midDist → full damage.
    // Also drives the laser-sight tiers (client visual).
    rangeDamage: { nearDist: 15, midDist: 50, near: 20, mid: 35 },
    magCapacity: 5,
    reloadMs: 2500,
    autoReload: false,
    sniperCharge: true,
    chargeMs: 1000,
    stun: { ms: 50, moveScale: 0.625 }   // (PT b1105ll and b1105lm, 1.0.0 b1105lo, user 2026-11-27: "make the stun effect (the walk speed de-buff only, not the time) 50% less universally", then "half time the duration also" — the slow-down halved, the speed left 0.25 -> 0.625, and the time, 100 ms -> 50; 100 ms at 0.25 until then)
  },
  unit4: {
    id: 'unit4',
    name: 'Unit 4 / Submachine Gun',

    // Pilot stats
    hp: 100,
    boostCap: 250,
    walkSpeed: 16,
    sprintSpeed: 11.76,
    boostDrain: 1.1,
    boostRegen: 6.885,
    jumpVelocity: 30,
    jumpHoverMs: 300,
    jumpCooldownMs: 1500,
    jumpBoostCost: 48,

    // Weapon spec
    lockRange: 100,   // (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "multiply all existing LR settings by 2 times"; 50 until then)
    projectileSpeed: 2500,   // (PT b1105lj, 1.0.0 b1105lo, user 2026-11-27: "Implement 2500 speed", the automatic weapons' rounds; 1100 until then) (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "Change all AR/SMG/MG/Rifle bullet speed to 1100"; 600 until then)
    firePerMinute: 1100,       // ≈ 54.55 ms cooldown
    spreadCount: 1,
    spreadAngle: 0,   // (b1105fw, user 2026-11-11: "Change every units accuracy from 0.02 to 0. Except Aris" and "Even for those who are not 0.02, change theirs to 0 as well"; 0.03 until then) base SA (rad, full cone) — Atsuko evo3 — same as 0.8.3 evo3 (base 0.06 -> 0.03): sure-hit 107 at base, 40 at cap (bloom port 2026-09-22)
    bloomPerShot: 0.0045,   // (PT b1105ln, 1.0.0 b1105lo, user 2026-11-27: "1.5 times the bloom per shot universally"; 0.003 until then) SA added per shot
    bloomCap: 0.08,            // SA ceiling while spraying
    bloomRecoverPerSec: 0.05,  // SA recovered per second
    bloomRecoverDelayMs: 200,  // recovery starts this long after the last shot (0 = between the shots of a burst too)
    botSuppressBurst: 10,       // bot: rounds fired as one committed suppress burst outside its gate line
    damage: 3.5,               // 9mm — lightest bullet in the block; the 64ms cadence is her payload

    magCapacity: 30,
    botFireCap: 30,         // bot: shots per trigger pull (fire cap, 2026-08-01)
    reloadMs: 1500,
    autoReload: false,
    // Per-weapon hit-stun. Every unit declares its own stun; the ??-fallbacks
    // in projectiles.js (PROJECTILE_HIT_STUN_MS, 0.25) are just a safety net.
    // SMG = short + light.
    stun: { ms: 25, moveScale: 0.75 }   // (PT b1105ll and b1105lm, 1.0.0 b1105lo, user 2026-11-27: "make the stun effect (the walk speed de-buff only, not the time) 50% less universally", then "half time the duration also" — the slow-down halved, the speed left 0.50 -> 0.75, and the time, 50 ms -> 25; 50 ms at 0.50 until then)
  },
  unit5: {
    id: 'unit5',
    name: 'Unit 5 / Machine Gun',

    // Pilot stats
    hp: 100,
    boostCap: 250,
    walkSpeed: 8,
    sprintSpeed: 11.76,
    boostDrain: 1.1,
    boostRegen: 6.885,
    jumpVelocity: 30,
    jumpHoverMs: 300,
    jumpCooldownMs: 1500,
    jumpBoostCost: 48,

    // Weapon spec
    lockRange: 120,   // (PT and 9.6 b1105et, user 2026-11-10, the lock-range table: 120; 126 until then)
    // (b1105fe, user 2026-11-10: "Give Hina the same 33% hit rate gating other auto-weapons have" — no botGateWidth: the autos' 33%-hit line, BOT_GATE_WIDTH_AUTO 8.84 / cone, as the ARs and SMGs; botGateWidth 0, no gate line, from owner 2026-09-25 until then)
    botGateWidth: 11.42,       // bot fire gate (b1105ga, user 2026-11-11: "change hina hit rate gating from 33% to 20%"): she fires while her CURRENT cone still lands one round in five on a standing target — the 3.2 x 6.4 capsule a fifth of the cone's disc at radius 5.71 — so the line is 11.42 / cone, 1.29x the autos' 33% line (BOT_GATE_WIDTH_AUTO 8.84) she rode from b1105fe; at her 120 lock she holds once the cone passes 0.095
    projectileSpeed: 2500,   // (PT b1105lj, 1.0.0 b1105lo, user 2026-11-27: "Implement 2500 speed", the automatic weapons' rounds; 1100 until then) (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "Change all AR/SMG/MG/Rifle bullet speed to 1100"; 600 until then)
    firePerMinute: 1250,       // = 48 ms cooldown — 48 ms tick slot (20.8/s), one real tier above the 64 ms guns
    spreadCount: 1,
    spreadAngle: 0,   // (b1105fw, user 2026-11-11: "Change every units accuracy from 0.02 to 0. Except Aris" and "Even for those who are not 0.02, change theirs to 0 as well"; 0.04 until then) base SA (rad, full cone) — Hina MG42 — owner: keep the 0.04 base, cap 0.14 (NEGEV's bloom): sure-hit 80 at base, 23 at cap (bloom port 2026-09-22)
    bloomPerShot: 0.008,   // (PT b1105me, 1.0.0 b1105mi, user 2026-11-28, after four settings tried on PT: "Hina / Bloom per shot 0.008 / Cap 0.25 / recover 0.05 / PT and 1.0.0 (online and offline)."; 0.005 from b1105lt) (PT and 1.0.0 b1105lt, user 2026-11-27: "change Hina bloom per shot to 0.005"; 0.0045 from b1105lo) (PT b1105ln, 1.0.0 b1105lo, user 2026-11-27: "1.5 times the bloom per shot universally"; 0.003 until then) SA added per shot
    bloomCap: 0.1,             // SA ceiling while spraying (PT and 1.0.1 b1105nb, user 2026-11-30: "Change hina bloom cap to 0.1", "PT and 1.0.1 (online and offline)."; 0.13 from b1105na, the same day: "Change hina bloom cap to 0.13. PT and 1.0.1 (online and offline)."; 0.15 from b1105mz, PT b1105my, after two settings tried on PT: "Change hina bloom cap to 0.15, recovery to 0.06. PT first.", then "Apply Hina bloom to 1.0.1 (online and offline)."; 0.2 in PT b1105mx, "Change hina bloom cap to 0.2, recovery to 0.055. PT first."; 0.25 from b1105lt, user 2026-11-27: "change Hina bloom cap to 0.25"; 0.16 from b1105fz, user 2026-11-11: "change hina bloom to 0.16 CAP, recovery 0.06/s, 200 ms"; 0.17 in PT b1105fy, 0.20 from b1105eq, 0.30 from b1105el, 0.14 until then): the sure-hit at the cap 32, and the bot's 20% line there 114.2, so inside 114.2 she never holds; the first round from the cap is the 14th, 0.62 s into the spray, on b1105mi's 0.008 a round (at 0.13: 24.6 and 87.8, the 18th round after 0.82 s; at 0.15: 21.3 and 76.1, the 20th round after 0.91 s; at 0.25: 12.8 and 45.7, the 33rd round after 1.54 s; at 0.16: 20 and 71.4, the 37th round on b1105lo's 0.0045, after 1.7 s)
    bloomRecoverPerSec: 0.08,  // SA recovered per second (PT and 1.0.2 b1105ov, user 2026-12-02: "Change Hina bloom recovery from 0.06 to 0.08.", "PT and 1.0.2 (online and offline)."; 0.06 from PT b1105my, 1.0.1 b1105mz, the request at bloomCap: "recovery to 0.06"; 0.055 in PT b1105mx, the request there; 0.05 from PT b1105mf and b1105mh, 1.0.0 b1105mi, "recover 0.05"; 0.06 from b1105fz, the 0.16 cap's request; 0.05 in PT b1105fy, 0.03 from b1105eq, 0.06 in b1105eo/ep, 0.05 in b1105en, 0.03 until then): the cap back to 0 in 1.25 s after the 200 ms, 1.45 s after the last round, b1105nb's 0.1 at b1105ov's 0.08 a second (1.87 s at 0.06 until then; 2.37 s from b1105na's 0.13; 2.7 s from b1105mz's 0.15; 5.2 s from the 0.25 cap at 0.05 a second, until b1105mz)
    bloomRecoverDelayMs: 200,  // recovery starts this long after the last shot (0 = between the shots of a burst too) (PT b1105eq: 200, as b1105ep; 0 in b1105eo; b1105fy and b1105fz keep it, "200 ms")
    damage: 3.5,               // (PT and 1.0.2 b1105pb, user 2026-12-03: "change hina damage to 3.5", "PT and 1.0.2 (online and offline)."; 4 in b1105pa the same day, "change Hina damage to 4"; 3.5 from b1105jg, user 2026-11-17: "Change Hina damage to 3.5"; 4 until then) — 29 rounds to a full-HP kill, 1.34 s of her 48 ms beat with every round landing (25 rounds and 1.15 s at 4); a full drum carries 525 (600)
    magCapacity: 150,          // user 2026-11-11: "change hina mag size from 100 to 150" (b1105ga; 100 from 2026-11-06, 250 until then)
    botFireCap: 150,         // bot: shots per trigger pull = full mag (fire cap, 2026-08-01; 100 with the magazine, 2026-11-06; 150 with it, b1105ga)
    reloadMs: 5000,            // user 2026-11-06: 5 s (7 s until then)
    autoReload: false,
    stun: { ms: 25, moveScale: 0.925 }   // (PT b1105ll and b1105lm, 1.0.0 b1105lo, user 2026-11-27: "make the stun effect (the walk speed de-buff only, not the time) 50% less universally", then "half time the duration also" — the slow-down halved, the speed left 0.85 -> 0.925, and the time, 50 ms -> 25; 50 ms at 0.85 until then) light stun, same as the SMG
  },
  unit6: {
    id: 'unit6',
    name: 'Unit 6 / Sniper Rifle',

    // Pilot stats
    hp: 100,
    boostCap: 250,
    walkSpeed: 12,            // owner 2026-09-24 (was 16)
    sprintSpeed: 11.76,
    boostDrain: 1.1,
    boostRegen: 6.885,
    jumpVelocity: 30,
    jumpHoverMs: 300,
    jumpCooldownMs: 1500,
    jumpBoostCost: 48,

    // Weapon spec — cloned from Unit 3 / Sniper Rifle (to be tuned later).
    lockRange: 250,   // (PT and 9.6 b1105et, user 2026-11-10, the lock-range table: 250; 240 until then)
    projectileSpeed: 2000,
    firePerMinute: 60,         // = 1000 ms cooldown (exact)
    spreadCount: 1,
    spreadAngle: 0,   // (b1105fw, user 2026-11-11: "Change every units accuracy from 0.02 to 0. Except Aris" and "Even for those who are not 0.02, change theirs to 0 as well"; 0.02 until then)
    damage: 30,
    magCapacity: 5,
    reloadMs: 2500,
    autoReload: false,
    sniperCharge: true,
    chargeMs: 1000,
    stun: { ms: 50, moveScale: 0.625 },   // (PT b1105ll and b1105lm, 1.0.0 b1105lo, user 2026-11-27: "make the stun effect (the walk speed de-buff only, not the time) 50% less universally", then "half time the duration also" — the slow-down halved, the speed left 0.25 -> 0.625, and the time, 100 ms -> 50; 100 ms at 0.25 until then)
    // Kei fires a 照射ビーム (sustained hitscan laser) instead of a bullet: on
    // release an instant wide line appears (blocked by walls), damaging each
    // enemy once during durationMs, then fading. radius = visual half-width.
    beam: { durationMs: 500, radius: 1.6, chargedDamage: 20 }
  },
  unit7: {
    id: 'unit7',
    name: 'Unit 7 / Rifle',

    // Pilot stats
    hp: 100,
    boostCap: 250,
    walkSpeed: 12,            // owner 2026-09-24 (was 16)
    sprintSpeed: 11.76,
    boostDrain: 1.1,
    boostRegen: 6.885,
    jumpVelocity: 30,
    jumpHoverMs: 300,
    // (THE FLIGHT LOCKED, b1105mq — see `flight` below: the standard jump cooldown while it is; 0 until then and when the
    // lock is lifted: "No jump cooldown — airborne again the moment she lands. tryStartJump floors the effective cooldown
    // (250 ms players / 1.5 s bots) so same-press re-triggers and bot perch bunny-hopping can't happen.")
    jumpCooldownMs: 1500,
    jumpBoostCost: 48,
    // HER JUMP IS ONE AND A HALF TIMES AS HIGH AND AS LONG (b1105mr, PT and 1.0.1, user 2026-11-29: "I want to make Aris jump's
    // horizontal distance 1.5times longer than others'", "also 1.5times Aris's jump height as well", then "implement Aris jump
    // height&horizontal-distance 1.5times in PT and 1.0.1"): `jumpStretch` — gravity on a player's jump is divided by it
    // (movement.js integrateVertical), the take-off speed left as it is, so the arc is 1.5 times as high (feet to 8.2 u where
    // every unit's go to 5.4) and 1.5 times as long in time (1.10 s for 0.72), and at the ground speed she already has that is
    // 1.5 times the ground covered (33 u on a sprint for 21.7). One number; nothing is faster, so a round finds her as it did
    // (trials: the damage a second she takes sprinting and jumping, 0.99 of the standard jump's). The 2.6 u step over 8.2 u
    // reaches floors up to 10.8 u where 8.0 was the reach. A PLAYER'S jump alone (tick.js applyInput sets it on the fighter at
    // the take-off, the landing clears it): a bot's jump, a commanded unit's and a fall off an edge keep the standard arc — the
    // bots' grid lays its vault links by the standard apex (navgrid.js JUMP_APEX), and a higher arc lands a follower on the
    // storey above its waypoint (b1105li's fault).
    jumpStretch: 1.5,
    // Mid-air re-jump pops cost less than the ground jump (tap-flying is her
    // identity); only the air-pop path in applyInput reads this.
    airJumpBoostCost: 12,

    // Weapon spec
    lockRange: 135,   // (PT and 9.6 b1105et, user 2026-11-10, the lock-range table: 135; 160 until then)
    projectileSpeed: 2500,   // (PT b1105lk, 1.0.0 b1105lo, user 2026-11-27: "rifle 2500 also"; 1500 until then) (PT b1105fh, 9.6 b1105fh, user 2026-11-10: "reduce Iori/Aris/Fubuki bullet speed from 2000 to 1500"; 2000 from b1105fd, 1100 until then) (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "Change all AR/SMG/MG/Rifle bullet speed to 1100"; 600 until then)
    firePerMinute: 180,        // ≈ 333.33 ms cooldown — 336 ms tick slot (2.98/s), one rung below the 240 ms shotguns (owner 2026-09-19, was 250)
    spreadCount: 1,
    spreadAngle: 0.02,         // base SA (rad, full cone) — Aris Laser rifle — same as 0.8.3 M14: sure-hit 160 at base, 16 at cap; no delay (bloom port 2026-09-22)
    bloomPerShot: 0.15,   // (PT b1105ln, 1.0.0 b1105lo, user 2026-11-27: "1.5 times the bloom per shot universally"; 0.10 until then) SA added per shot
    bloomCap: 0.20,            // SA ceiling while spraying
    bloomRecoverPerSec: 0.17,   // (PT and 1.0.0 b1105ls, user 2026-11-27: "revert the bloom recovery nerf for Rifles"; 0.1139 from b1105lo) (PT b1105ln, 1.0.0 b1105lo, user 2026-11-27: "Make the bloom recovery 33% slower for rifles", 0.17 x 0.67; 0.17 until then) SA recovered per second
    bloomRecoverDelayMs: 0,  // recovery starts this long after the last shot (0 = between the shots of a burst too)
    botSuppressBurst: 1,       // bot: rounds fired as one committed suppress burst outside its gate line
    botGateWidth: 3.2,         // bot fire gate on the sure-hit line (= SURE_HIT_WIDTH); the autos gate on BOT_GATE_WIDTH_AUTO, the 33%-hit line
    damage: 12,                  // (PT and 1.0.0 b1105lt, user 2026-11-27: "change Aris damage from 9 to 12"; 9 from b1105jo, user 2026-11-17: "Change Aris damage from 12 to 9."; 12 from the user's tune of 2026-08-06, ported from the demo line, 15 until then) — 9 bolts to a full-HP kill, 2.69 s after the first with every bolt landing: the nine are of the ten that leave in a row, 336 ms apart (the magazine's 8 and the 2 that come back meanwhile; from the 11th on each bolt waits for its round) (12 bolts and 4.82 s at 9); a full magazine carries 96 (72)
    magCapacity: 8,
    reloadMs: 1200,
    autoReload: true,
    stun: { ms: 50, moveScale: 0.625 },   // (PT b1105ll and b1105lm, 1.0.0 b1105lo, user 2026-11-27: "make the stun effect (the walk speed de-buff only, not the time) 50% less universally", then "half time the duration also" — the slow-down halved, the speed left 0.25 -> 0.625, and the time, 100 ms -> 50; 100 ms at 0.25 until then)
    // FLIGHT (players only — bots play her grounded, no flight AI): a JUMP
    // tap in air re-fires the full jump impulse (airJumpBoostCost per pop);
    // holding JUMP sustains the climb at sprint speed, drained only while
    // the thruster actually sustains it; air-sprint flies level; the
    // air-dodge holds altitude. No boost regen while airborne.
    // THE FLIGHT LOCKED (b1105mq, PT and 1.0.1, user 2026-11-29: "I'll need to lock Aris flying ability temporarily or human players
    // will never land", then "Lock Aris fly ability"): with the gauge held full (PT.infiniteBoost below) nothing brought a flyer down — a
    // held jump climbed 355 units in 30 s and went on, a held sprint flew level without end. While the lock stands she plays the
    // standard kit: `flight` off (no pop in the air, no climb, no level flight — tick.js, movement.js and the page's mirror read
    // this one flag) and the standard jump cooldown above (at 0 a held jump took off again the moment she landed: 17 take-offs in
    // 12 s, in the air 96% of them). To lift the lock: `flight: true` and `jumpCooldownMs: 0`, here and in the page's own table
    // (client/src/main.js UNIT_DATA unit7). The flight's own code stays.
    flight: false,
    // Laser bolt: the projectile's hitbox is a thin beamBolt-sized cylinder
    // that grows out of the muzzle; the client draws the transparent cyan
    // visual from this same entry, so hitbox and visual can't drift apart.
    // (b1105lp and b1105lq drew the bolt twice as long and half as thick again as this, its hit body; b1105lr, user 2026-11-27: "revert the Aris
    // cylinder visual (before 1.5 times radius width and 2 times length)" — it is drawn as its hit body again.)
    bulletTrail: true,         // (b1105lr, PT and 1.0.0, user 2026-11-27: "Add a bullet trace effect for Aris, the visual is the same cylinder visual style. The length and fade out mechanics are same as Iori and Fubuki." — the rifles' trail, drawn as her bolt is: bulletTrailStyleFor in client/src/main.js. Client visual only; in both unit-data copies because the online renderer reads the sim's.)
    beamBolt: { length: 64, radius: 0.4 }
  },
  unit8: {
    id: 'unit8',
    name: 'Unit 8 / Submachine Gun',
    // Mika — hidden from all pickers/random pools since 0.5.9 (client
    // `hidden` flag; Marina/unit13 took her slot). Sim stats stay so the
    // server still validates and simulates her if an old roster carries her.

    // Pilot stats
    hp: 100,
    boostCap: 250,
    walkSpeed: 16,
    sprintSpeed: 11.76,
    boostDrain: 1.1,
    boostRegen: 6.885,
    jumpVelocity: 30,
    jumpHoverMs: 300,
    jumpCooldownMs: 1500,
    jumpBoostCost: 48,

    // Weapon spec
    lockRange: 100,   // (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "multiply all existing LR settings by 2 times"; 50 until then)
    projectileSpeed: 2500,   // (PT b1105lj, 1.0.0 b1105lo, user 2026-11-27: "Implement 2500 speed", the automatic weapons' rounds; 1100 until then) (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "Change all AR/SMG/MG/Rifle bullet speed to 1100"; 600 until then)
    firePerMinute: 600,        // = 100 ms cooldown
    spreadCount: 1,
    spreadAngle: 0,   // (b1105fw, user 2026-11-11: "Change every units accuracy from 0.02 to 0. Except Aris" and "Even for those who are not 0.02, change theirs to 0 as well"; 0.04 until then) base SA (rad, full cone) — Mika Lanchester (hidden) — SMG bloom on the 0.04 base, cap 0.09: sure-hit 80 at base, 36 at cap (bloom port 2026-09-22)
    bloomPerShot: 0.0045,   // (PT b1105ln, 1.0.0 b1105lo, user 2026-11-27: "1.5 times the bloom per shot universally"; 0.003 until then) SA added per shot
    bloomCap: 0.09,            // SA ceiling while spraying
    bloomRecoverPerSec: 0.05,  // SA recovered per second
    bloomRecoverDelayMs: 200,  // recovery starts this long after the last shot (0 = between the shots of a burst too)
    botSuppressBurst: 10,       // bot: rounds fired as one committed suppress burst outside its gate line
    damage: 4,
    magCapacity: 50,
    botFireCap: 50,         // bot: shots per trigger pull (fire cap, 2026-08-01)
    reloadMs: 1500,
    autoReload: false,
    stun: { ms: 25, moveScale: 0.75 }   // (PT b1105ll and b1105lm, 1.0.0 b1105lo, user 2026-11-27: "make the stun effect (the walk speed de-buff only, not the time) 50% less universally", then "half time the duration also" — the slow-down halved, the speed left 0.50 -> 0.75, and the time, 50 ms -> 25; 50 ms at 0.50 until then)
  },
  unit9: {
    id: 'unit9',
    name: 'Unit 9 / Assault Rifle',
    crouchHit: ['Normal_Attack_Ing', 'Normal_Reload'],   // (b1105ct: her crouched hit capsule online too — history.js hitCapOf)

    // Pilot stats
    hp: 100,
    boostCap: 250,
    walkSpeed: 12,            // owner 2026-09-24 (was 16)
    sprintSpeed: 11.76,
    boostDrain: 1.1,
    boostRegen: 6.885,
    jumpVelocity: 30,
    jumpHoverMs: 300,
    jumpCooldownMs: 1500,
    jumpBoostCost: 48,

    // Weapon spec — Saori-derived, tuned 2026-07-14: faster cadence, lighter
    // per-shot damage, smaller mag.
    lockRange: 110,   // (PT and 9.6 b1105et, user 2026-11-10, the lock-range table: 110; 112 until then)
    projectileSpeed: 2500,   // (PT b1105lj, 1.0.0 b1105lo, user 2026-11-27: "Implement 2500 speed", the automatic weapons' rounds; 1100 until then) (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "Change all AR/SMG/MG/Rifle bullet speed to 1100"; 600 until then)
    firePerMinute: 900,        // ≈ 66.67 ms cooldown — 80 ms tick slot (12.5/s), middle rung of the M4 700 < FAMAS 900 < EVO3 1100 ladder
    spreadCount: 1,
    spreadAngle: 0,   // (b1105fw, user 2026-11-11: "Change every units accuracy from 0.02 to 0. Except Aris" and "Even for those who are not 0.02, change theirs to 0 as well"; 0.02 until then) base SA (rad, full cone) — Asuna FAMAS — same as 0.8.3 FAMAS: sure-hit 160 at base, 53 at cap (bloom port 2026-09-22)
    sdReach: 80,               // SD engage reach (owner 2026-10-11): the band's far edge and the cap on every enemy's floor — 80, not the cone's sure-hit 160
    bloomPerShot: 0.0045,   // (PT b1105ln, 1.0.0 b1105lo, user 2026-11-27: "1.5 times the bloom per shot universally"; 0.003 until then) SA added per shot
    bloomCap: 0.06,            // SA ceiling while spraying
    bloomRecoverPerSec: 0.035,  // SA recovered per second
    bloomRecoverDelayMs: 200,  // recovery starts this long after the last shot (0 = between the shots of a burst too)
    damage: 4,
    magCapacity: 25,
    botFireCap: 25,         // bot: shots per trigger pull (fire cap, 2026-08-01)
    reloadMs: 1500,
    autoReload: false,
    stun: { ms: 50, moveScale: 0.625 }   // (PT b1105ll and b1105lm, 1.0.0 b1105lo, user 2026-11-27: "make the stun effect (the walk speed de-buff only, not the time) 50% less universally", then "half time the duration also" — the slow-down halved, the speed left 0.25 -> 0.625, and the time, 100 ms -> 50; 100 ms at 0.25 until then)
  },
  unit10: {
    id: 'unit10',
    name: 'Unit 10 / Rifle',

    // Pilot stats — NORMAL maneuver kit by design: unlike Aris she gets the
    // standard jump cooldown/cost and NO flight/air-pop fields.
    hp: 100,
    boostCap: 250,
    walkSpeed: 12,            // owner 2026-09-24 (was 16)
    sprintSpeed: 11.76,
    boostDrain: 1.1,
    boostRegen: 6.885,
    jumpVelocity: 30,
    jumpHoverMs: 300,
    jumpCooldownMs: 1500,
    jumpBoostCost: 48,

    // Weapon spec — Aris-derived, tuned 2026-07-14: ordinary bullet (no
    // laser bolt), heavier per-shot chunk on a 30-round mag with a slow
    // manual reload.
    lockRange: 135,   // (PT and 9.6 b1105et, user 2026-11-10, the lock-range table: 135; 160 until then)
    projectileSpeed: 2500,   // (PT b1105lk, 1.0.0 b1105lo, user 2026-11-27: "rifle 2500 also"; 1500 until then) (PT b1105fh, 9.6 b1105fh, user 2026-11-10: "reduce Iori/Aris/Fubuki bullet speed from 2000 to 1500"; 2000 from b1105fd, 1100 until then) (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "Change all AR/SMG/MG/Rifle bullet speed to 1100"; 600 until then)
    firePerMinute: 180,        // ≈ 333.33 ms cooldown — 336 ms tick slot (2.98/s), one rung below the 240 ms shotguns (owner 2026-09-19, was 250)
    spreadCount: 1,
    spreadAngle: 0,   // (b1105fw, user 2026-11-11: "Change every units accuracy from 0.02 to 0. Except Aris" and "Even for those who are not 0.02, change theirs to 0 as well"; 0.02 until then) base SA (rad, full cone) — Fubuki Mini-14 — 0.8.3 M14 with the cap raised to 0.30 (owner): sure-hit 160 at base, 11 at cap; no delay, so the second quick shot leaves at 0.063 (bloom port 2026-09-22)
    bloomPerShot: 0.15,   // (PT b1105ln, 1.0.0 b1105lo, user 2026-11-27: "1.5 times the bloom per shot universally"; 0.10 until then) SA added per shot
    bloomCap: 0.30,            // SA ceiling while spraying
    bloomRecoverPerSec: 0.17,   // (PT and 1.0.0 b1105ls, user 2026-11-27: "revert the bloom recovery nerf for Rifles"; 0.1139 from b1105lo) (PT b1105ln, 1.0.0 b1105lo, user 2026-11-27: "Make the bloom recovery 33% slower for rifles", 0.17 x 0.67; 0.17 until then) SA recovered per second
    bloomRecoverDelayMs: 0,  // recovery starts this long after the last shot (0 = between the shots of a burst too)
    botSuppressBurst: 1,       // bot: rounds fired as one committed suppress burst outside its gate line
    botGateWidth: 3.2,         // bot fire gate on the sure-hit line (= SURE_HIT_WIDTH); the autos gate on BOT_GATE_WIDTH_AUTO, the 33%-hit line
    bulletTrail: true,         // client visual only: keeps the smoky bullet trail (the autos have none since 2026-10-14). Here because the online renderer reads this copy of the unit data; the sim ignores it
    damage: 12,               // (PT and 1.0.0 b1105lt, user 2026-11-27: "change Fubuki damage from 10 to 12"; 10 from PT b1105dd, user 2026-11-08: "change Fubuki's damage from 13 to 10"; 13 since 2026-09-22): 9 rounds to a full-HP kill, 2.69 s after the first with every round landing (10 rounds and 3.02 s at 10)
    magCapacity: 30,
    botFireCap: 30,         // bot: shots per trigger pull = full mag (fire cap, 2026-08-01)
    reloadMs: 2000,
    autoReload: false,
    stun: { ms: 50, moveScale: 0.625 }   // (PT b1105ll and b1105lm, 1.0.0 b1105lo, user 2026-11-27: "make the stun effect (the walk speed de-buff only, not the time) 50% less universally", then "half time the duration also" — the slow-down halved, the speed left 0.25 -> 0.625, and the time, 100 ms -> 50; 100 ms at 0.25 until then)
  },
  unit11: {
    id: 'unit11',
    name: 'Unit 11 / Shotgun',

    // Pilot stats
    hp: 100,
    boostCap: 250,
    walkSpeed: 16,
    sprintSpeed: 11.76,
    boostDrain: 1.1,
    boostRegen: 6.885,
    jumpVelocity: 30,
    jumpHoverMs: 300,
    jumpCooldownMs: 1500,
    jumpBoostCost: 48,

    // Weapon spec — Hoshino-derived: the CONCENTRATED shotgun (owner
    // 2026-10-10: the two shotguns' patterns swapped — the 1.4x horizontal
    // fan she carried since 2026-07-14 is Hoshino's now; her cloud is the
    // unstretched pattern, a tight slug vs Hoshino's dodge-catching fan).
    lockRange: 80,   // (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "multiply all existing LR settings by 2 times"; 40 until then)
    projectileSpeed: 600,   // (PT and 1.0.0 b1105ls, user 2026-11-27: "change SG pellet speed to 600"; 1000 from b1105lq) (PT and 1.0.0 b1105lq, user 2026-11-27: "Increase SG pellet speed to 1000"; 600 until then) (PT b1105lj, 1.0.0 b1105lo, user 2026-11-27: "SG 600"; 500 until then) (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "Change Shotgun bullet speed to 500"; 350 until then) // 300 -> 350 (owner 2026-09-22, as on the demo line): shorter flight, less target drift before impact; the pattern opens by distance, so its shape is unchanged
    firePerMinute: 250,         // ≈ 697.67 ms cooldown
    spreadCount: 8,
    pelletRange: 150,        // (PT and 9.6 b1105et, user 2026-11-10: "change shotgun pellet effective range from 100 to 150"; 100 until then) the blast's reach in units (25 m; user 2026-10-25, PT first): the volley dies once its centre has flown this far
                             // (projectiles.js _tickVolley, and the offline mirror), and a bot does not fire it at a target farther than this (nbrain.js)
    // 16 degrees in radians, computed once.
    spreadAngle: 0,   // (b1105fw, user 2026-11-11: "Change every units accuracy from 0.02 to 0. Except Aris" and "Even for those who are not 0.02, change theirs to 0 as well"; (16 * Math.PI) / 180 until then)
    damage: 4,               // per pellet (volley max 8 x 4 = 32 point-blank; owner 2026-09-27, was 3 / 24 since 2026-09-24, 5 / 40 before)
    magCapacity: 7,
    botFireCap: 4,         // bot: shots per trigger pull (fire cap: 4 blasts per trigger pull, 2026-08-01)
    reloadMs: 1200,
    autoReload: true,
    stun: { ms: 50, moveScale: 0.625 }   // (PT b1105ll and b1105lm, 1.0.0 b1105lo, user 2026-11-27: "make the stun effect (the walk speed de-buff only, not the time) 50% less universally", then "half time the duration also" — the slow-down halved, the speed left 0.25 -> 0.625, and the time, 100 ms -> 50; 100 ms at 0.25 until then)
  },
  unit12: {
    id: 'unit12',
    name: 'Unit 12 / Machine Gun',

    // Pilot stats — lighter mobility tax than Hina (walk 12 vs her 8).
    hp: 100,
    boostCap: 250,
    walkSpeed: 10,            // owner 2026-09-24 (was 12)
    sprintSpeed: 11.76,
    boostDrain: 1.1,
    boostRegen: 6.885,
    jumpVelocity: 30,
    jumpHoverMs: 300,
    jumpCooldownMs: 1500,
    jumpBoostCost: 48,

    // Weapon spec — Hina-derived, tuned 2026-07-14/15: slower cadence with
    // HA anti-dodge scatter, smaller mag, quicker reload, and AR-grade heavy
    // stun — at ~10 hits/s her chain-slow is the identity Hina can't match.
    lockRange: 120,   // (PT and 9.6 b1105et, user 2026-11-10, the lock-range table: 120; 126 until then)
    botGateWidth: 0,          // no bloom gate line in either mode (0% hit-rate threshold; owner 2026-09-25, 1v1 first then 2v2 the same day) — sprays the full magazine on the burst / rest rhythm
    projectileSpeed: 2500,   // (PT b1105lj, 1.0.0 b1105lo, user 2026-11-27: "Implement 2500 speed", the automatic weapons' rounds; 1100 until then) (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "Change all AR/SMG/MG/Rifle bullet speed to 1100"; 600 until then)
    firePerMinute: 600,        // = 100 ms cooldown — 112 ms tick slot (8.9/s), below Saori's 96 ms rung
    spreadCount: 1,
    spreadAngle: 0,   // (b1105fw, user 2026-11-11: "Change every units accuracy from 0.02 to 0. Except Aris" and "Even for those who are not 0.02, change theirs to 0 as well"; 0.02 until then) base SA (rad, full cone) — Koyuki M60 — same as 0.8.3 RPK (base 0.04 -> 0.02): sure-hit 160 at base, 27 at cap (bloom port 2026-09-22)
    sdReach: 80,               // SD engage reach (owner 2026-10-11): the band's far edge and the cap on every enemy's floor — 80, not the cone's sure-hit 160
    bloomPerShot: 0.006,   // (PT b1105ln, 1.0.0 b1105lo, user 2026-11-27: "1.5 times the bloom per shot universally"; 0.004 until then) SA added per shot
    bloomCap: 0.06,            // SA ceiling while spraying (PT and 1.0.2 b1105ou, user 2026-12-02: "change koyuki bloom cap from 0.12 to 0.06. PT and 1.0.2 (online and offline)."; 0.12 until then): the sure-hit at the cap 53.3 (26.7 at 0.12); the first round from the cap is the 11th, 1.12 s into the spray on her 112 ms beat (the 21st and 2.24 s); her bot has no gate line (botGateWidth 0), so the cap moves where her rounds go, never when she fires
    bloomRecoverPerSec: 0.03,  // SA recovered per second: the cap back to 0 in 2 s after the 200 ms, 2.2 s after the last round, from b1105ou's 0.06 (4.2 s from the 0.12 cap until then)
    bloomRecoverDelayMs: 200,  // recovery starts this long after the last shot (0 = between the shots of a burst too)
    damage: 4.5,               // 7.62 chunk — outhits Mika's 9mm (4) per shot; same 600 RPM rhythm
    magCapacity: 100,
    botFireCap: 100,         // bot: shots per trigger pull = full mag (fire cap, 2026-08-01)
    reloadMs: 5000,
    autoReload: false,
    stun: { ms: 50, moveScale: 0.625 }   // (PT b1105ll and b1105lm, 1.0.0 b1105lo, user 2026-11-27: "make the stun effect (the walk speed de-buff only, not the time) 50% less universally", then "half time the duration also" — the slow-down halved, the speed left 0.25 -> 0.625, and the time, 100 ms -> 50; 100 ms at 0.25 until then)
  },
  unit13: {
    id: 'unit13',
    name: 'Unit 13 / Submachine Gun',

    // Pilot stats — Atsuko template (0.5.9): same mobility block.
    hp: 100,
    boostCap: 250,
    walkSpeed: 16,
    sprintSpeed: 11.76,
    boostDrain: 1.1,
    boostRegen: 6.885,
    jumpVelocity: 30,
    jumpHoverMs: 300,
    jumpCooldownMs: 1500,
    jumpBoostCost: 48,

    // Weapon spec — Atsuko's envelope pushed to the 48 ms tick slot (Hina's
    // cadence) with the PPSh drum: lightest bullet in the game, 71-round mag
    // on a 2 s reload (tuned 2026-07-31: damage 3.5 -> 3 -> 2.5, reload
    // 1.5 s -> 2 s; HA 0 -> 0.04 taken from Atsuko — the WWII hose sprays
    // wide, sure-hit drops to ~32).
    lockRange: 100,   // (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "multiply all existing LR settings by 2 times"; 50 until then)
    botGateWidth: 11.42,       // bot fire gate (b1105je, user 2026-11-17: "change marina's firing gating from 33% to 20%. That should make her gating same with Hina"): the 20%-hit line, Hina's own (b1105ga) — she fires while her CURRENT cone still lands one round in five on a standing target, the line 11.42 / cone where the autos' 33% line is 8.84 / cone (BOT_GATE_WIDTH_AUTO), which she rode until then. Her cone stops at 0.11, so the line never comes nearer than 103.8, past her 100 lock: inside it she fires her whole drum in one pull and holds for the cone only beyond it (the 33% line stood at 80.4 at her cap and passed her at 100 once the cone reached 0.088, after thirty rounds)
    projectileSpeed: 2500,   // (PT b1105lj, 1.0.0 b1105lo, user 2026-11-27: "Implement 2500 speed", the automatic weapons' rounds; 1100 until then) (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "Change all AR/SMG/MG/Rifle bullet speed to 1100"; 600 until then)
    firePerMinute: 1250,       // = 48 ms cooldown — 48 ms tick slot (20.8/s), one real tier above the 64 ms guns
    spreadCount: 1,
    spreadAngle: 0,   // (b1105fw, user 2026-11-11: "Change every units accuracy from 0.02 to 0. Except Aris" and "Even for those who are not 0.02, change theirs to 0 as well"; 0.06 until then) base SA (rad, full cone) — Marina PPSh-41 — owner: keep the 0.06 base, cap 0.11 (0.05 of bloom room like the P90): sure-hit 53 at base, 29 at cap (bloom port 2026-09-22)
    bloomPerShot: 0.0045,   // (PT b1105ln, 1.0.0 b1105lo, user 2026-11-27: "1.5 times the bloom per shot universally"; 0.003 until then) SA added per shot
    bloomCap: 0.11,            // SA ceiling while spraying
    bloomRecoverPerSec: 0.05,  // SA recovered per second
    bloomRecoverDelayMs: 200,  // recovery starts this long after the last shot (0 = between the shots of a burst too)
    botSuppressBurst: 10,       // bot: rounds fired as one committed suppress burst outside its gate line
    damage: 3,                 // (PT and 1.0.2 b1105pb, user 2026-12-03: "change marina damage to 3", "PT and 1.0.2 (online and offline)."; 3.5 in b1105pa the same day, "change marina damage to 3.5."; 2.5 until then, the roster's lightest round — "suppression-first: the 48 ms stun cadence is the payload, not the bullet") — 34 rounds to a full-HP kill, 1.58 s of her 48 ms beat with every round landing (29 rounds and 1.34 s at 3.5, 40 and 1.87 s at 2.5); a full drum carries 213 (248.5, 177.5)

    magCapacity: 71,
    botFireCap: 71,         // bot: shots per trigger pull = full mag (fire cap, 2026-08-01)
    reloadMs: 2000,
    autoReload: false,
    // Per-weapon hit-stun. SMG = short + light, same as Atsuko/Mika.
    stun: { ms: 25, moveScale: 0.75 }   // (PT b1105ll and b1105lm, 1.0.0 b1105lo, user 2026-11-27: "make the stun effect (the walk speed de-buff only, not the time) 50% less universally", then "half time the duration also" — the slow-down halved, the speed left 0.50 -> 0.75, and the time, 50 ms -> 25; 50 ms at 0.50 until then)
  },
  // Subaru / HK33 (user 2026-10-22): Saori's M4 numbers, bar the bloom per shot — 0.005, the cap at the 9th round where
  // the M4 reaches it at the 21st. Mirrored in the client.
  unit14: {
    id: 'unit14',
    name: 'Unit 14 / Assault Rifle',

    // Pilot stats — Saori's block.
    hp: 100,
    boostCap: 250,
    walkSpeed: 12,
    sprintSpeed: 11.76,
    boostDrain: 1.1,
    boostRegen: 6.885,
    jumpVelocity: 30,
    jumpHoverMs: 300,
    jumpCooldownMs: 1500,
    jumpBoostCost: 48,

    // Weapon spec — Saori's M4, the bloom per shot her own.
    lockRange: 110,   // (PT and 9.6 b1105et, user 2026-11-10, the lock-range table: 110; 112 until then)
    projectileSpeed: 2500,   // (PT b1105lj, 1.0.0 b1105lo, user 2026-11-27: "Implement 2500 speed", the automatic weapons' rounds; 1100 until then) (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "Change all AR/SMG/MG/Rifle bullet speed to 1100"; 600 until then)
    firePerMinute: 700,
    spreadCount: 1,
    spreadAngle: 0,   // (b1105fw, user 2026-11-11: "Change every units accuracy from 0.02 to 0. Except Aris" and "Even for those who are not 0.02, change theirs to 0 as well"; 0.02 until then)
    sdReach: 80,
    bloomPerShot: 0.0075,   // (PT b1105ln, 1.0.0 b1105lo, user 2026-11-27: "1.5 times the bloom per shot universally"; 0.005 until then) user 2026-10-22 (the M4: 0.002)
    bloomCap: 0.06,
    bloomRecoverPerSec: 0.17,   // user 2026-10-24 (the M4's 0.035 until then) — the rifles' pace, 200 ms behind the last round (both tables: shared/src/sim/constants.js and the client's UNIT_DATA)
    bloomRecoverDelayMs: 200,   // (kept at 200 on 2026-10-24)
    damage: 4,
    magCapacity: 30,
    botFireCap: 30,
    reloadMs: 1500,
    autoReload: false,
    stun: { ms: 50, moveScale: 0.625 }   // (PT b1105ll and b1105lm, 1.0.0 b1105lo, user 2026-11-27: "make the stun effect (the walk speed de-buff only, not the time) 50% less universally", then "half time the duration also" — the slow-down halved, the speed left 0.25 -> 0.625, and the time, 100 ms -> 50; 100 ms at 0.25 until then)
  },
  // Yuuka / MPX (user 2026-10-22): Atsuko's evo3 numbers with her own cadence and bloom — 850 rpm (a 70.6 ms cooldown
  // lands on the 80 ms tick slot, Asuna's: 64 and 80 ms are the only slots near) and 0.01 per shot (the cap at the 6th
  // round, the evo3's at the 17th). Mirrored in the client.
  unit15: {
    id: 'unit15',
    name: 'Unit 15 / Submachine Gun',

    // Pilot stats — Atsuko's block.
    hp: 100,
    boostCap: 250,
    walkSpeed: 16,
    sprintSpeed: 11.76,
    boostDrain: 1.1,
    boostRegen: 6.885,
    jumpVelocity: 30,
    jumpHoverMs: 300,
    jumpCooldownMs: 1500,
    jumpBoostCost: 48,

    // Weapon spec — Atsuko's evo3, the cadence and the bloom per shot her own.
    lockRange: 100,   // (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "multiply all existing LR settings by 2 times"; 50 until then)
    projectileSpeed: 2500,   // (PT b1105lj, 1.0.0 b1105lo, user 2026-11-27: "Implement 2500 speed", the automatic weapons' rounds; 1100 until then) (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "Change all AR/SMG/MG/Rifle bullet speed to 1100"; 600 until then)
    firePerMinute: 850,        // user 2026-10-22 (the evo3: 1100) — fires on the 80 ms tick slot, 750 real
    spreadCount: 1,
    spreadAngle: 0,   // (b1105fw, user 2026-11-11: "Change every units accuracy from 0.02 to 0. Except Aris" and "Even for those who are not 0.02, change theirs to 0 as well"; 0.03 until then)
    bloomPerShot: 0.015,   // (PT b1105ln, 1.0.0 b1105lo, user 2026-11-27: "1.5 times the bloom per shot universally"; 0.01 until then) user 2026-10-22 (the evo3: 0.003)
    bloomCap: 0.08,
    bloomRecoverPerSec: 0.17,   // user 2026-10-24 (0.05 until then) — the rifles' pace, 200 ms behind the last round (both tables: shared/src/sim/constants.js and the client's UNIT_DATA)
    bloomRecoverDelayMs: 200,   // (kept at 200 on 2026-10-24)
    botSuppressBurst: 10,
    damage: 3.5,
    magCapacity: 30,
    botFireCap: 30,
    reloadMs: 1500,
    autoReload: false,
    stun: { ms: 25, moveScale: 0.75 }   // (PT b1105ll and b1105lm, 1.0.0 b1105lo, user 2026-11-27: "make the stun effect (the walk speed de-buff only, not the time) 50% less universally", then "half time the duration also" — the slow-down halved, the speed left 0.50 -> 0.75, and the time, 50 ms -> 25; 50 ms at 0.50 until then)
  },
  // Kurumi / UMP45 (user 2026-10-23, her own numbers the same day): the shield bearer — 120 HP until b1105ly, never stunned (stunImmune) until b1105ma; for it a
  // slow walk (10), a short reach (40 / 50), a slow 600 RPM, a 25-round magazine on a 2 s reload and a cone that opens to
  // Marina's 0.11 and Atsuko's 3.5 bullet. The reload hold (reloadHolds) came and went twice the same day; the field stays for
  // any unit. Sudden Death puts her at 1 HP like everyone. Mirrored in the client.
  // THE SHIELD (PT b1105lu to b1105lx, here b1105ly; user 2026-11-28: "Add a simple geometry cbox for kurumi's shield. Which would block bullets for her.",
  // then "Apply Kurumi's shield to 1.0.0 (online and offline)" and "Oh and Kurumi's health as well" — 100, as PT has had it since b1105lv): `shield` is
  // a box in the frame of the bone of her model that carries the shield — the bone's name, the box's centre and half sizes there in the model's own
  // units (the shield's own bounds: 2.27 x 3.51 x 0.51 as she is drawn, 0.954 of that while she stands, whose motion sizes the bone). What is shot AT her and meets the box before it meets her is stopped: no
  // damage, no stun. Offline the client tries the box where the motion in play has put the bone (main.js THE SHIELD); the server plays no motions and
  // takes the box's place for the motion her state says she is in from shield_poses.js (shield.js). She is drawn with it up in front of her while she
  // fires or moves, down at her left while she stands, down while she reloads — so is the box.
  unit17: {
    id: 'unit17',
    name: 'Unit 17 / Submachine Gun',

    // Pilot stats — Atsuko's block, the HP and the walk her own.
    hp: 100,   // (PT b1105lv, 1.0.0 b1105ly, user 2026-11-28: "Change Kurumi's health from 120 to 100" — with her shield stopping what is shot at it; 120 until then) user 2026-10-23 (150 → 100 → 150 → 125 the same day), 120 on 2026-10-24
    boostCap: 250,
    walkSpeed: 10,   // user 2026-10-23 (the MPX: 16) — the Slow tier, Koyuki's
    sprintSpeed: 11.76,
    boostDrain: 1.1,
    boostRegen: 6.885,
    jumpVelocity: 30,
    jumpHoverMs: 300,
    jumpCooldownMs: 1500,
    jumpBoostCost: 48,

    // Weapon spec — the MPX's shape with her own numbers (user 2026-10-23).
    lockRange: 80,   // (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "multiply all existing LR settings by 2 times"; 40 until then)   // user 2026-10-23 (the MPX: 50) — the shotguns' reach
    projectileSpeed: 2500,   // (PT b1105lj, 1.0.0 b1105lo, user 2026-11-27: "Implement 2500 speed", the automatic weapons' rounds; 1100 until then) (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "Change all AR/SMG/MG/Rifle bullet speed to 1100"; 600 until then)
    firePerMinute: 600,   // user 2026-10-23 (the MPX: 850) — the 112 ms tick slot, Koyuki's, 535 real
    spreadCount: 1,
    spreadAngle: 0,   // (b1105fw, user 2026-11-11: "Change every units accuracy from 0.02 to 0. Except Aris" and "Even for those who are not 0.02, change theirs to 0 as well"; 0.03 until then)
    bloomPerShot: 0.0225,   // (PT b1105ln, 1.0.0 b1105lo, user 2026-11-27: "1.5 times the bloom per shot universally"; 0.015 until then) user 2026-10-23 (the MPX: 0.01) — the cap at the 7th round
    bloomCap: 0.11,   // user 2026-10-23 (the MPX: 0.08) — Marina's cap
    bloomRecoverPerSec: 0.17,   // user 2026-10-24 (0.035 then 0.05 on 2026-10-23; 0.17, 0.3 and 0.17 again the same day) — the rifles' pace; behind the 200 ms delay the cone is frozen while she sprays (112 ms a round) and comes back at this pace after. The client's UNIT_DATA in client/src/main.js mirrors this line
    bloomRecoverDelayMs: 200,   // user 2026-10-24 (200, then 0 for an hour, then 200 again the same day): frozen while she sprays, recovering from 200 ms after the last round
    botSuppressBurst: 10,
    damage: 3.5,               // user 2026-10-23 (3.5 → 2.5 → 3 → 2.5 → 3.5 the same day) — Atsuko's bullet
    magCapacity: 25,   // user 2026-10-23 (the MPX: 30)
    botFireCap: 25,
    reloadMs: 2000,   // user 2026-10-23 (the MPX: 1500)
    autoReload: false,
    // (no stunImmune since b1105ma, user 2026-11-28: "Make kurumi immune to stun when the bullets hit the shield, but receive normal stun as others when directly hit." — a round her shield stops lands nothing, so no stun; one that reaches her stuns her as it stuns anyone. She was never stunned from 2026-10-23 until then. The field is still read for any unit that names it: projectiles.js applyHitStun)
    shield: { bone: 'bone_Shield_00', c: [0.0001, 0.0237, -0.0163], h: [0.2075, 0.3206, 0.0464] },   // (THE SHIELD, above)
    stun: { ms: 50, moveScale: 0.625 },   // (PT b1105ll and b1105lm, 1.0.0 b1105lo, user 2026-11-27: "make the stun effect (the walk speed de-buff only, not the time) 50% less universally", then "half time the duration also" — the slow-down halved, the speed left 0.25 -> 0.625, and the time, 100 ms -> 50; 100 ms at 0.25 until then) user 2026-10-23 (the MPX: 50 ms at 0.50) — the rifles' stun
  },
  // Rabu / M590 (user 2026-10-23): Haruka's SDASS — the concentrated pattern — on a 10-shell box magazine that reloads as
  // one in 2 s (the other shotguns load shell by shell); the rest hers until her own are set. Mirrored in the client.
  unit18: {
    id: 'unit18',
    name: 'Unit 18 / Shotgun',

    // Pilot stats — Haruka's block.
    hp: 100,
    boostCap: 250,
    walkSpeed: 16,
    sprintSpeed: 11.76,
    boostDrain: 1.1,
    boostRegen: 6.885,
    jumpVelocity: 30,
    jumpHoverMs: 300,
    jumpCooldownMs: 1500,
    jumpBoostCost: 48,

    // Weapon spec — the SDASS's pattern and cadence; the magazine her own.
    lockRange: 80,   // (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "multiply all existing LR settings by 2 times"; 40 until then)
    projectileSpeed: 600,   // (PT and 1.0.0 b1105ls, user 2026-11-27: "change SG pellet speed to 600"; 1000 from b1105lq) (PT and 1.0.0 b1105lq, user 2026-11-27: "Increase SG pellet speed to 1000"; 600 until then) (PT b1105lj, 1.0.0 b1105lo, user 2026-11-27: "SG 600"; 500 until then) (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "Change Shotgun bullet speed to 500"; 350 until then)
    firePerMinute: 250,
    spreadCount: 8,
    pelletRange: 150,        // (PT and 9.6 b1105et, user 2026-11-10: "change shotgun pellet effective range from 100 to 150"; 100 until then) the blast's reach in units (25 m; user 2026-10-25, PT first): the volley dies once its centre has flown this far
                             // (projectiles.js _tickVolley, and the offline mirror), and a bot does not fire it at a target farther than this (nbrain.js)
    spreadAngle: 0,   // (b1105fw, user 2026-11-11: "Change every units accuracy from 0.02 to 0. Except Aris" and "Even for those who are not 0.02, change theirs to 0 as well"; (16 * Math.PI) / 180 until then)
    damage: 4,               // per pellet, 8 x 4 = 32 point-blank
    magCapacity: 10,           // user 2026-10-23 (the SDASS: 7 shells)
    botFireCap: 10,            // user 2026-10-23: the bot empties the magazine in one pull, as Marina does (the shell-loaders: 4)
    reloadMs: 2000,            // user 2026-10-23 (the SDASS: 1.2 s a shell)
    autoReload: false,         // user 2026-10-23: a box magazine, reloaded as one when empty — the only shotgun on the magazine rule
    stun: { ms: 50, moveScale: 0.625 }   // (PT b1105ll and b1105lm, 1.0.0 b1105lo, user 2026-11-27: "make the stun effect (the walk speed de-buff only, not the time) 50% less universally", then "half time the duration also" — the slow-down halved, the speed left 0.25 -> 0.625, and the time, 100 ms -> 50; 100 ms at 0.25 until then)
  },
  unit19: {
    id: 'unit19',
    name: 'Unit 19 / Sniper Rifle',   // (Hiyori, PT b1105cy: Aru's stats, NTW-20, a magazine of 3, 60/40/20 since b1105da)

    // Pilot stats
    hp: 100,
    boostCap: 250,
    walkSpeed: 10,   // (b1105db, user 2026-11-08: "Change Hiyori walking speed from 12 to 10"; the card reads Slow)
    sprintSpeed: 11.76,
    boostDrain: 1.1,
    boostRegen: 6.885,
    jumpVelocity: 30,
    jumpHoverMs: 300,
    jumpCooldownMs: 1500,
    jumpBoostCost: 48,

    // Weapon spec
    lockRange: 200,   // (PT and 9.6 b1105et, user 2026-11-10, the lock-range table: 200; 240 until then)
    projectileSpeed: 4500,     // (PT b1105fd, 9.6 b1105fd, user 2026-11-10: "Change Aru/Hiyori bullet speed from 4000 to 4500"; 4000 until then) user 2026-10-22 (was 2500): 16 u a tick at 4000, the 120 u lock crossed in 2 ticks
    firePerMinute: 60,         // = 1000 ms cooldown (exact)
    spreadCount: 1,
    spreadAngle: 0,   // (b1105fw, user 2026-11-11: "Change every units accuracy from 0.02 to 0. Except Aris" and "Even for those who are not 0.02, change theirs to 0 as well"; 0.02 until then)
    damage: 60,
    // Distance-tiered damage (locked at fire time): closer than nearDist →
    // near, between nearDist and midDist → mid, beyond midDist → full damage.
    // Also drives the laser-sight tiers (client visual).
    rangeDamage: { nearDist: 15, midDist: 50, near: 20, mid: 40 },   // (b1105da, user 2026-11-08: "Change Hiyori damage scale from 60/40/25 to 60/40/20")
    magCapacity: 3,
    reloadMs: 2500,
    autoReload: false,
    sniperCharge: true,
    chargeMs: 1000,
    stun: { ms: 50, moveScale: 0.625 }   // (PT b1105ll and b1105lm, 1.0.0 b1105lo, user 2026-11-27: "make the stun effect (the walk speed de-buff only, not the time) 50% less universally", then "half time the duration also" — the slow-down halved, the speed left 0.25 -> 0.625, and the time, 100 ms -> 50; 100 ms at 0.25 until then)
  },
  unit20: {
    id: 'unit20',
    name: 'Unit 20 / Rifle',   // (PT b1105dd, user 2026-11-08: "Name: Iori / Weapon Name: KAR98K / Category: Rifle / mag size: 5 / Reload speed: 2sec / damage: 13 / walk speed: 12. Give her a forced cool down per shot like sniper class, 0.5sec ... Give her same accuracy and bloom effect as Fubuki"; "same bullet spindle and trace effect as Fubuki"; everything else is Fubuki's)

    // Pilot stats (Fubuki's)
    hp: 100,
    boostCap: 250,
    walkSpeed: 12,
    sprintSpeed: 11.76,
    boostDrain: 1.1,
    boostRegen: 6.885,
    jumpVelocity: 30,
    jumpHoverMs: 300,
    jumpCooldownMs: 1500,
    jumpBoostCost: 48,

    // Weapon spec: Fubuki's rifle with a bolt-action's beat: a 0.75 s forced cooldown after every shot (the cooldown clip spans it; 1 s in b1105lo to b1105ls),
    // a magazine of 5; Fubuki's accuracy and bloom, her bullet (the one spindle every single round flies) and her trail
    lockRange: 135,   // (PT and 9.6 b1105et, user 2026-11-10, the lock-range table: 135; 160 until then)
    projectileSpeed: 2500,   // (PT b1105lk, 1.0.0 b1105lo, user 2026-11-27: "rifle 2500 also"; 1500 until then) (PT b1105fh, 9.6 b1105fh, user 2026-11-10: "reduce Iori/Aris/Fubuki bullet speed from 2000 to 1500"; 2000 from b1105fd, 1100 until then) (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "Change all AR/SMG/MG/Rifle bullet speed to 1100"; 600 until then)
    firePerMinute: 80,         // = 750 ms cooldown per shot (PT and 1.0.0 b1105lt, user 2026-11-27: "change iori cool down after shot from 1sec back to 0.75sec"; 60, 1000 ms, in PT b1105ln to b1105ls and 1.0.0 b1105lo to b1105ls, user 2026-11-27: "Make Iori's cool down after shot from 0.75sec to 1sec"; 80, 750 ms, until then) (user: "a forced cool down per shot like sniper class, 0.5sec"; PT b1105de: "change
                               // the cooldown time from 0.5sec to 0.75sec")
    forcedCooldown: true,      // the snipers' between-shot ring on the fire button (PT b1105de, user: "show the cooldown edge at the fire button like snipers")
    spreadCount: 1,
    spreadAngle: 0,   // (b1105fw, user 2026-11-11: "Change every units accuracy from 0.02 to 0. Except Aris" and "Even for those who are not 0.02, change theirs to 0 as well"; 0.02 until then) Fubuki's accuracy
    bloomPerShot: 0.15,   // (PT b1105ln, 1.0.0 b1105lo, user 2026-11-27: "1.5 times the bloom per shot universally"; 0.10 until then) Fubuki's bloom
    bloomCap: 0.30,
    bloomRecoverPerSec: 0.17,   // (PT and 1.0.0 b1105ls, user 2026-11-27: "revert the bloom recovery nerf for Rifles"; 0.1139 from b1105lo) (PT b1105ln, 1.0.0 b1105lo, user 2026-11-27: "Make the bloom recovery 33% slower for rifles", 0.17 x 0.67; 0.17 until then)
    bloomRecoverDelayMs: 0,
    botSuppressBurst: 1,
    botGateWidth: 3.2,
    bulletTrail: true,         // Fubuki's smoky trail (both unit-data copies, as hers; its width: BULLET_TRAIL_THICK_BY_NAME in main.js)
    damage: 13,
    magCapacity: 5,
    botFireCap: 5,             // bot: shots per trigger pull = full mag
    reloadMs: 2000,
    autoReload: false,
    stun: { ms: 50, moveScale: 0.625 }   // (PT b1105ll and b1105lm, 1.0.0 b1105lo, user 2026-11-27: "make the stun effect (the walk speed de-buff only, not the time) 50% less universally", then "half time the duration also" — the slow-down halved, the speed left 0.25 -> 0.625, and the time, 100 ms -> 50; 100 ms at 0.25 until then)
  },
  unit21: {
    id: 'unit21',
    name: 'Unit 21 / Machine Gun',   // (PT b1105dj, user 2026-11-08: "Add another character in PT. Name: Maki / Category: MG / Weapon Name: RM338 / Damage: 5 / Mag: 100 / RPM: 500 / Reload: 5sec / spreadAngle: 0.02 / bloomPerShot: 0.003 / bloomCap: 0.06 / bloomRecoverPerSec: 0.045/s / bloomRecoverDelayMs: 200"; everything else is Koyuki's, the machine gun nearest her)

    // Pilot stats (Koyuki's)
    hp: 100,
    boostCap: 250,
    walkSpeed: 10,
    sprintSpeed: 11.76,
    boostDrain: 1.1,
    boostRegen: 6.885,
    jumpVelocity: 30,
    jumpHoverMs: 300,
    jumpCooldownMs: 1500,
    jumpBoostCost: 48,

    // Weapon spec: the user's numbers; the reach, the bullet and the bots' rules are Koyuki's
    lockRange: 120,   // (PT and 9.6 b1105et, user 2026-11-10, the lock-range table: 120; 126 until then)
    botGateWidth: 0,          // no bloom gate line, as the other machine guns
    projectileSpeed: 2500,   // (PT b1105lj, 1.0.0 b1105lo, user 2026-11-27: "Implement 2500 speed", the automatic weapons' rounds; 1100 until then) (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "Change all AR/SMG/MG/Rifle bullet speed to 1100"; 600 until then)
    firePerMinute: 500,        // = 120 ms cooldown — 128 ms tick slot
    spreadCount: 1,
    spreadAngle: 0,   // (b1105fw, user 2026-11-11: "Change every units accuracy from 0.02 to 0. Except Aris" and "Even for those who are not 0.02, change theirs to 0 as well"; 0.02 until then)
    sdReach: 80,
    bloomPerShot: 0.0045,   // (PT b1105ln, 1.0.0 b1105lo, user 2026-11-27: "1.5 times the bloom per shot universally"; 0.003 until then)
    bloomCap: 0.06,
    bloomRecoverPerSec: 0.045,
    bloomRecoverDelayMs: 200,
    damage: 5,                // (PT and 1.0.2 b1105ov, user 2026-12-02: "Change Maki damage from 4 to 5.", "PT and 1.0.2 (online and offline)."; 4 from b1105jg, user 2026-11-17: "Change Maki damage to 4"; 4.5 from b1105dt, user 2026-11-08: "change maki and minori damage to 4.5"; 5 from b1105dj) — 20 rounds to a full-HP kill, 2.43 s of her 128 ms beat with every round landing (25 rounds and 3.07 s at 4; 23 rounds and 2.82 s at 4.5, Koyuki's bullet); a full magazine carries 500 (400)
    magCapacity: 100,
    botFireCap: 100,         // bot: shots per trigger pull = full mag
    reloadMs: 5000,
    autoReload: false,
    crouchHit: ['Normal_Attack_ReadyStart', 'Normal_Attack_Ing', 'Normal_Reload'],   // (9.5 b1105dj: her crouched hit capsule online too — history.js hitCapOf reads her firing, the opening and the loop alike, and her reload)
    stun: { ms: 50, moveScale: 0.625 }   // (PT b1105ll and b1105lm, 1.0.0 b1105lo, user 2026-11-27: "make the stun effect (the walk speed de-buff only, not the time) 50% less universally", then "half time the duration also" — the slow-down halved, the speed left 0.25 -> 0.625, and the time, 100 ms -> 50; 100 ms at 0.25 until then)
  },
  unit22: {
    id: 'unit22',
    name: 'Unit 22 / Assault Rifle',   // (b1105dn, PT then 9.5, user 2026-11-08: "Next up. Add another unit. Character name: Minori / Category: Assault Rifle / Weapon Name: AKM ... Apply Saori's stats to Minori.")

    // Pilot stats (Saori's)
    hp: 100,
    boostCap: 250,
    walkSpeed: 12,
    sprintSpeed: 11.76,
    boostDrain: 1.1,
    boostRegen: 6.885,
    jumpVelocity: 30,
    jumpHoverMs: 300,
    jumpCooldownMs: 1500,
    jumpBoostCost: 48,

    // Weapon spec: the user's AKM numbers for the damage, the rate and the bloom (b1105ds, PT then 9.5, user 2026-11-08: "Apply these AKM
    // stats differences to Minori. The unmentioned stays the same with Saori M4, including the 33% hit rate gating."); the rest
    // Saori's, the bots' rules with it (no botGateWidth: the autos' 33%-hit line, BOT_GATE_WIDTH_AUTO)
    lockRange: 110,   // (PT and 9.6 b1105et, user 2026-11-10, the lock-range table: 110; 112 until then)
    projectileSpeed: 2500,   // (PT b1105lj, 1.0.0 b1105lo, user 2026-11-27: "Implement 2500 speed", the automatic weapons' rounds; 1100 until then) (PT b1105ed, 9.6 b1105eg, user 2026-11-09: "Change all AR/SMG/MG/Rifle bullet speed to 1100"; 600 until then)
    firePerMinute: 600,        // = 100 ms cooldown — 112 ms tick slot (8.9/s, 535 real), Koyuki's rung (Saori's M4: 700, the 96 ms slot)
    spreadCount: 1,
    spreadAngle: 0,   // (b1105fw, user 2026-11-11: "Change every units accuracy from 0.02 to 0. Except Aris" and "Even for those who are not 0.02, change theirs to 0 as well"; 0.02 until then)
    sdReach: 80,
    bloomPerShot: 0.0225,   // (PT b1105ln, 1.0.0 b1105lo, user 2026-11-27: "1.5 times the bloom per shot universally"; 0.015 until then) the cap from the 7th shot (Saori: 0.002)
    bloomCap: 0.11,            // sure-hit 29 at the cap, the 33%-hit gate line 80 (Saori: 0.06 — 53 and 147)
    bloomRecoverPerSec: 0.17,   // the cap back to the base cone in 0.53 s (Saori: 0.035)
    bloomRecoverDelayMs: 200,
    damage: 5,   // (b1105eg, PT and 9.6, user 2026-11-09: "change minori damage from 4.5 to 5")              // (b1105dt, user 2026-11-08: "change maki and minori damage to 4.5"; 5 from b1105ds, Saori 4) — 23 rounds to a full-HP kill
    magCapacity: 30,
    botFireCap: 30,          // bot: shots per trigger pull = full mag
    reloadMs: 1500,
    autoReload: false,
    stun: { ms: 50, moveScale: 0.625 }   // (PT b1105ll and b1105lm, 1.0.0 b1105lo, user 2026-11-27: "make the stun effect (the walk speed de-buff only, not the time) 50% less universally", then "half time the duration also" — the slow-down halved, the speed left 0.25 -> 0.625, and the time, 100 ms -> 50; 100 ms at 0.25 until then)
  }
};

// Derive fireCooldownMs from firePerMinute. Engine code reads
// u.fireCooldownMs everywhere; designers only ever write u.firePerMinute.
// If both are present, fireCooldownMs wins (explicit override).
for (const unit of Object.values(UNIT_DATA)) {
  if (unit.firePerMinute != null && unit.fireCooldownMs == null) {
    unit.fireCooldownMs = 60000 / unit.firePerMinute;
  }
  // Bloom defaults (ported 2026-09-22): a unit without bloom fields fires a fixed
  // cone forever — bloomCap == spreadAngle means "no bloom".
  unit.bloomPerShot = unit.bloomPerShot ?? 0;
  unit.bloomCap = unit.bloomCap ?? unit.spreadAngle;
  unit.bloomRecoverPerSec = unit.bloomRecoverPerSec ?? 0;
  unit.bloomRecoverDelayMs = unit.bloomRecoverDelayMs ?? 0;
}

export const MAP_DATA = {
  arena1: { id: 'arena1', name: 'Plain Field' },
  arena2: { id: 'arena2', name: 'Streets' },
  factory: { id: 'factory', name: 'Factory' },
  factory2: { id: 'factory2', name: 'Factory 2' },
  square: { id: 'square', name: 'Square' },
  lobby: { id: 'lobby', name: 'Lobby' },
  station: { id: 'station', name: 'Station' },
  flashpoint: { id: 'flashpoint', name: 'Flashpoint' },
  airport: { id: 'airport', name: 'Airport' },
  // Cut from the Invasion Map glTF (2026-10-18, README: Maps): the town block.
  town: { id: 'town', name: 'Town' },
  // Built from the Military Forest scene (ithappy, 2026-12-03, README: Maps): its close-quarters training yard — house shells of bare wall panels with open doors and windows, sandbags, barrels, crates and pallets on flat ground, 104 by 76 m.
  cqb: { id: 'cqb', name: 'CQB' },
  // Built from the same scene (2026-12-04, README: Maps): its tent camp — twelve tents between rows of earth-filled blocks, the barracks and the helicopter's platform, jeeps, lorries and a tank on the roads that ring it, 131 by 187 m.
  camp: { id: 'camp', name: 'Camp' },
  // Cut from the Downtown Echo glTF (miniroyale.io, 2026-10-31, README: Maps): a neon city block — a main street and a cross street in a T, the back lots behind the shops, towers over every block.
  neon: { id: 'neon', name: 'Neon' },   // (no boost scale, the default 1: it had District's and Compound's 5 from 2026-11-01 until 2026-11-03, user: "remove the 5 times boost feature in Blockade")
  // Cut from the cs_compound glTF (2026-10-24, README: Maps): a fenced compound in a field — the yard with its buildings, the road through it, the loading strip to the west; the sheds and grass beyond the fences stand as background.
  compound: { id: 'compound', name: 'Compound', boostScale: 5 },   // (five times the gauge and its refill, as District — user 2026-10-30)
  // Cut from the Dust2-short glTF (2026-10-19, README: Maps): the middle of the map — the site, the pit, the roofed hall, the yards.
  dust: { id: 'dust', name: 'Dust' },
  // Cut from the Map 79 (Void) glTF (2026-10-22, README: Maps): the container cluster at the middle of its empty plain and a copy of it turned 180°, set end to end, 38 by 62 m.
  warehouse: { id: 'warehouse', name: 'Warehouse' },
  // Cut from the animal_hospital_map glTF (2026-10-28, README: Maps): a single-storey animal hospital, mostly indoors — the long corridor with wards either side, the lobby and the waiting room, the hydrotherapy room at the south end, the fenced lawn to the east; every door opened, the road beyond the fence background.
  hospital: { id: 'hospital', name: 'Hospital' },
  // Cut from the Among Us Skeld glTF (2026-10-19, README: Maps): the whole ship.
  spacecraft: { id: 'spacecraft', name: 'Spacecraft' },
  // Cut from the Jujutsu Shenanigans map glTF (2026-10-29, README: Maps): a walled city block — streets on a grid, the square at the middle, buildings of two to fifteen storeys, a plaza of dead trees; the posters and the doll the model carried left out.
  district: { id: 'district', name: 'District', boostScale: 5 },   // (boostScale: every unit's gauge volume and refill, and every boost threshold the bots and the command mode hold, times this on the map — the costs stay (boostScaleOf below); user 2026-10-29, "for District only, 5 times every unit's boost gauge amount and 5 times the refill speed, adjust the bots' cost gates accordingly": a 197 x 274 m block)
  // Cut from the Original Backrooms glTF (2026-10-19, README: Maps): the whole hall, indoors; the usual HUD and rules.
  backrooms: { id: 'backrooms', name: 'Backrooms' },
  // Cut from the Original Backrooms glTF (2026-10-19, README: Maps): the whole hall, indoors, under the anomaly rules.
  backrooms_anomaly: { id: 'backrooms_anomaly', name: 'Backrooms (Anomaly)' }
};

// Match-wide tunables.
export const MAX_HP = 100;   // 150 -> 100 (2026-08-08 demo-line user tune, all units)
export const BOOST_CAP = 250;
// THE GAUGE HELD FULL (b1105mq, user 2026-11-29: 'Apply the "Hide + Infinite"' — the gauge hidden and never short, as the playtest
// site has played since its own switch went on; the name and the field are that switch's, PT.infiniteBoost, which the tests here
// already turn off around their gauge scenarios — withGauge, withDrain). While it is on, every unit's boost gauge stands at its cap:
// movement.js tickBoost puts it back there each tick (the page's own updateBoost the same, offline), so nothing empties it and
// nothing is ever short of it — a sprint has no end, a dodge and a jump are held by their own cooldowns alone (STEP_COOLDOWN_MS,
// JUMP_COOLDOWN_MS), the sniper's early shot is always paid for, no body is ever slowed by an empty gauge, and every gauge check of
// the bots (nbrain.js, sdbrain.js, command.js) passes. The page hides the gauge with it: the BOOST sticker, the command cards'
// bars, the maps' "More Stamina!" mark (client/src/main.js, style.css html.gauge-off). The gauge's own code stays whole — the
// costs, the refill, the map's scale, the bots' thresholds — and plays as before with this off. An object, not a constant, so
// a test can turn it off.
export const PT = { infiniteBoost: true };
// THE MAP'S BOOST SCALE (2026-10-29): MAP_DATA[mapKey].boostScale, DEFAULT_BOOST_SCALE where a map names none. state.js createFighter
// carries it on the fighter, movement.js tickBoost scales the cap and the regen by it, the brains (nbrain.js, sdbrain.js) and
// command.js their thresholds, the client its own gauge and the HUD's bar; the costs — a dash tick, a jump, a dodge, the sniper's
// cancel — stay. District and Compound name 5 (Neon too from 2026-11-01 until 2026-11-03); every other map, and the Shooting Range, which has no row here, plays at the
// default, 1. (The default was 5 for part of 2026-11-01 — user: "make all maps (scene and concept) grant units 5 times boost" — and
// went back to 1 the same day, user: "revert the boost amount and the BOT boost management gates to 1 time in other maps".)
export const DEFAULT_BOOST_SCALE = 1;
export const boostScaleOf = (mapKey) => MAP_DATA[mapKey]?.boostScale ?? DEFAULT_BOOST_SCALE;
export const GROUND_BASE_Y = 2.45;
// The step: a body walks onto a floor no more than this higher than the one it stands on — no jump. 2.6 units
// is 0.65 m, the modelled maps' tallest kerb (was 1.6: pavements then needed ramps of their own). The nav grid
// and the bots' ledge reading derive theirs from it.
export const SURFACE_STEP_HEIGHT = 2.6;
// A rise above this needs a jump: the step walks anything lower. The nav grid's walkable step and its jump links,
// the path smoother and the bots' ledge tests all read this one number.
export const JUMP_RISE_MIN = SURFACE_STEP_HEIGHT + 0.1;

// Movement / boost. BOOST_MOVE_SPEED is the sprint default; WALK_SPEED is
// the non-sprint default. Both are fall-throughs for units that omit
// `sprintSpeed` / `walkSpeed` in their UNIT_DATA entry.
export const BOOST_MOVE_SPEED = 11.76;   // unit.sprintSpeed default
export const WALK_SPEED = 16;            // unit.walkSpeed default
export const MOMENTUM_STANDARD = 100;
// The ladders' climb (ladder.js), units per second: the sprint's steady speed — its base plus the 1.5 times of it the dash
// banks as momentum every tick (29.4; user 2026-11-05, "29.4 for climbing speed"), the same for every unit, every leg.
export const LADDER_CLIMB_SPEED = BOOST_MOVE_SPEED * 2.5;

// Step (dodge) tunables.
// THE DODGE'S LENGTH (b1105mb, user 2026-11-28: "Implement 1.5 times dodge distance without causing go through walls/objects issue. PT and
// 1.0.0. Make sure online games are not getting more lag."): 13.8, one and a half times the 9.2 it was. Nothing else of the dodge moved — its
// 300 ms, which is also the time it cannot be hit, its cooldown, its cost — so it runs at 46 u/s where it ran at 30.7 (the sprint's steady
// 29.4). The Sudden Death brain reads the length (sdbrain.js stepD); the Health Point brain reads none. Mirrored in the client's own constant.
export const STEP_DISTANCE = 13.8;
// THE DODGE'S WAY, TRIED PIECE BY PIECE (b1105mb, actions.js sweepStep): the longest piece of a dodge's way that is put behind the body
// without a test against the walls. A body is 2.3 wide, so nothing, however thin, lies between two tests; and a tick's own piece of a dodge
// is 0.736 (13.8 u over 300 ms, 16 ms a tick), under this — one test a tick, as there always was. More tests are made only when the clock
// has stepped further than a tick: the server's late tick, the offline page's stalled frame.
export const STEP_SWEEP_MAX = 0.75;
export const STEP_DURATION_MS = 300;
export const STEP_COOLDOWN_MS = 1175;
export const STEP_BOOST_COST = 48;
export const STEP_HOMING_CUT_MS = 260;

// Jump tunables.
export const JUMP_BOOST_COST = STEP_BOOST_COST;
export const JUMP_INITIAL_VELOCITY = 30;
// (THE LANDING PLANT is gone, b1105jh; user 2026-11-17, shown what the rule did: "Remove this feature." From 2026-10-22, "make
// the containers standable", a body that landed on a thing's lid — a crate's, a container's, a roof — at another level than the
// floor it left was held there: its momentum dropped and the stick it still held ignored until the stick was let go or 600 ms
// passed (LAND_PLANT_MS, LAND_PLANT_LEVEL). A landing is a landing now whatever the body lands on: the momentum it came with
// carries on and the stick is read at once. With the rule went its two flags on the fighter and the surface lookup it asked;
// the `lid` mark stays on the maps' surfaces — the client's fade reads it.)
export const JUMP_HOVER_MS = 300;
export const JUMP_COOLDOWN_MS = 1500;

// Homing tunables.
export const HOMING_MAX_DEG_PER_FRAME = 0;     // homing disabled — projectiles fly straight
export const HOMING_CLOSE_RANGE_CUTOFF = 2.6;
export const HOMING_SOFTEN_RANGE = 20;
export const HOMING_SOFTEN_DEG_PER_FRAME = 0;  // homing disabled — projectiles fly straight

// Hit reactions. The hit volume is a vertical capsule matching the character
// billboard: HIT_RADIUS_NORMAL is its horizontal radius, HIT_HALF_HEIGHT the
// vertical half-extent of the straight section. Together they span the full
// 6.4-tall sprite (body center ± (1.6 + 1.6) = ±3.2).
export const HIT_RADIUS_NORMAL = 1.6;
export const HIT_HALF_HEIGHT = 1.6;
// Standing-target sure-hit numerator (bloom.js): sure-hit distance = SURE_HIT_WIDTH / spread.
export const SURE_HIT_WIDTH = HIT_RADIUS_NORMAL * 2;
// Bot fire-gate line (owner 2026-09-22: "33% for the auto weapons, 100% for
// the semi rifles"; the old burst / rest rhythm stays underneath). An auto
// weapon's bot keeps firing while the target sits inside the distance where
// its CURRENT cone still lands one round in three on a STANDING target: the
// 3.2 x 6.4 capsule is a third of the cone's disc at radius 4.42, so the line
// is BOT_GATE_WIDTH_AUTO / cone = 2.76x the sure-hit line (Saori at her 0.06 cap:
// 147; Atsuko at 0.08: 110; Koyuki at 0.12: 74). The marksman rifles gate
// on the sure-hit line itself (per-unit `botGateWidth: 3.2`). Ported from the demo line 0.8.3 on 2026-09-22 (owner
// questionnaire); the demo-line duel batches behind the numbers are in that
// branch's README.
export const BOT_GATE_WIDTH_AUTO = 8.84;
// Bot suppressing fire (owner 2026-09-21): an auto weapon whose target sits
// OUTSIDE its current gate line waits for the cone to fully recover, then
// fires this many rounds as one committed burst; a unit can override the
// size with `botSuppressBurst` (the marksman rifles fire 1, the SMGs 10).
export const BOT_SUPPRESS_BURST = 5;
// (BLOOM_STILL_SPEED 1 and BLOOM_STILL_DWELL_MS 200, the standing-still accuracy rule's numbers, went with the rule,
// b1105fx: every shot blooms, standing or moving; bloom.js.)
export const HIT_STUN_MS = 100;

// Spawn protection — a roster unit that comes on mid-match (Trio) takes no damage for this long. Not at the match's
// start since b1105gz (user 2026-11-12, of the game-start intro: "Remove the invincibility for all unit during their first
// spawn in the game, so there should be no white light surrounding them during the beginning cameras"): the match stands
// held through the intro (INTRO_MS below), nobody can be hit before it is released, and the first units start it plain.
export const SPAWN_IMMUNITY_MS = 3000;
// THE GAME-START INTRO (b1105gz; user 2026-11-12: "When the game starts, the camera zooms in to the slightly high angle,
// three-quarter view of team1, sticks for a very very short period of time, then does the same to team2, then the player
// sees the normal playing pov", GET READY over the team shots, START over the player's own view, "Beginning cameras will
// be unskipable, online and offline"; of the lengths: "每隊拉近 0.5 秒再停 0.5 秒，START 0.8 秒，共 2.8 秒" — "We'll start
// from here. But you need to make fast response when we start tuning the timing duration later."). ITS LENGTHS, THE ONE
// PLACE TO TUNE THEM: each team's shot is the camera's push in and then its stand; START stays its own time over the
// viewer's own view, its swipe out included; the match is held — nobody moves, fires, thinks or can be hit — for the sum,
// and begins the moment START is gone (in Sudden Death the banner's SD_START_HOLD_MS follows, then the match). Offline the
// client times it by these; online the server holds every match for INTRO_MS (index.js startMatchFor: `introUntil`) and
// each client lays the same sequence back from that moment, so every screen reaches START's end together.
export const INTRO_PUSH_MS = 1000;   // a team's shot: the camera's push in (1 s since b1105ha, user 2026-11-12: "The zoom in is too fast, make zoon in 1sec."; 0.5 s as first set — each team's shot is now 1.5 s and the whole intro 3.8 s)
export const INTRO_STAND_MS = 500;   // a team's shot: the camera standing, after the push
export const INTRO_START_MS = 800;   // START over the viewer's own view (its swipe out is the last of it)
export const INTRO_MS = 2 * (INTRO_PUSH_MS + INTRO_STAND_MS) + INTRO_START_MS;
// THE LOADING WAIT (b1105hh, loadwait.js; user 2026-11-13: the online server waits for every player's files before it
// starts its clock, "up to 30 sec (player would standby in loading screen, correct?)"): online, the hold above begins
// when every player's page has said its match's things are in hand, and at the latest this long after the match was
// started; until then every page stays on its loading screen. THE ONE PLACE TO TUNE IT.
export const LOAD_WAIT_MAX_MS = 30000;
// SUDDEN DEATH start hold (owner 2026-10-07, "character already starts
// moving when banner is still there"): nobody moves, fires or thinks while
// the banner shows — the offline match already froze for its 2.3 s; the
// server holds its SD matches the same length (inputs ignored, bots
// skipped). Since b1105gz the banner comes after the game-start intro (user 2026-11-12: "in sudden death mode, the SD
// banner shows up after the \"START\" disappear"): the hold is the intro's length and then this; and no spawn immunity
// follows it (SPAWN_IMMUNITY_MS above).
export const SD_START_HOLD_MS = 2300;
// Lag compensation (2026-10-17, shared/src/sim/history.js): a human's shot is
// judged against the world their screen showed, at most this far behind the
// server's present. Above it the shooter is compensated this much and no more.
export const LAG_COMP_MAX_MS = 100;

// Repulsion (soft-collide) between fighters.
export const REPULSION_RANGE = 3;
export const REPULSION_FORCE = 16;
export const REPULSION_DECAY_MS = 220;

// Boost behavior.
export const BOOST_DASH_DRAIN_PER_TICK = 1.1;
// (b1105mc, user 2026-11-28: the gauge comes back 1.5 times as fast — 4.59 a tick until then, every unit's boostRegen with it —
//  and the wait before it starts is halved, 500 ms until then. The wait is ONE number: every spending sets
//  refillPausedUntil = now + BOOST_REFILL_PAUSE_MS — a sprint tick, a dodge, a jump, the sniper's cancel, a flyer's pop and climb.)
export const BOOST_REGEN_PER_TICK = 6.885;
export const BOOST_REFILL_PAUSE_MS = 250;
export const BOOST_EMPTY_RECOVER_MS = 100;

// Server tick rate (ms per tick) — drives both server broadcast and the
// "per-tick" semantics of the values above. Changing this changes feel.
//
// 16 ms = 62.5 Hz. Bumped from 25 ms (40 Hz) for online smoothness:
//   - Snapshots arrive ~36% sooner; remote-fighter interpolation lag drops
//     from ~12 ms average to ~8 ms.
//   - Client prediction ticks at the same higher rate; local input
//     responsiveness stays as good as a 60 fps render loop allows.
//   - 1.5× more snapshots per second. For a 1v1 with ~10 projectiles in
//     flight, the per-tick simulation work is microseconds — well within
//     Render's free-tier 0.1 CPU envelope. Bandwidth at ~2 KB/snapshot
//     × 60/sec × 2 clients ≈ 240 KB/s per match, comfortably under the
//     100 GB/month free-tier ceiling for any reasonable usage.
//
// If the server ever struggles to hold cadence on free tier (visible as
// the simulation running slow), drop to 20 ms (50 Hz) or 25 ms (40 Hz).
export const TICK_RATE_MS = 16;
export const TICK_DT = TICK_RATE_MS / 1000;

// Gravity used by the explicit jump integration. Pulled from cannon-es's
// world.gravity.y in the offline build (-80.19) — kept identical.
export const GRAVITY_Y = -80.19;

// Fighter collision radius (X/Z, used for unit-vs-obstacle checks and the
// repulsion soft-collide).
export const FIGHTER_RADIUS = 1.15;

// Beam (照射ビーム) max length before it's clipped to the first wall. Spans the
// largest arena, so on open ground the beam reaches the far edge.
export const BEAM_MAX_LENGTH = 400;
// Kei full-charge sweep channel (照射ビーム). Mirrors the offline constants.
export const KEI_CHARGED_DURATION_MS = 1000;  // channel length at full charge
export const KEI_CHARGED_RADIUS_MULT = 1.5;   // charged beam is 1.5× the quick beam's width
export const KEI_BEAM_SWEEP_RATE = 0.175;     // rad/s the beam rotates toward the aim (≈10°/s)
export const KEI_BEAM_AIM_DEADZONE = 0.3;     // move-input magnitude below this = hold direction
export const KEI_BEAM_MAX_PITCH = Math.atan(2); // vertical aim clamp (~63°; tan = 2, matches old tanY cap)

// Muzzle height above fighter.pos: 2.35 modelYOffset (feet→torso) + 0.8 to the
// muzzle. Every projectile spawns here, so the BOT's fire gate has to test THIS
// line and not its eye line (see botShotCanLand in ai.js). Offline main.js works
// in root space, where the same point is root.y + 0.8.
export const PROJECTILE_MUZZLE_Y_OFFSET = 3.15;

// Projectile lifetime (seconds).
export const PROJECTILE_TTL_S = 2.2;
export const PROJECTILE_HIT_STUN_MS = 100;

// Shotgun cluster spread. Pellets spawn clustered at the muzzle and grow to
// the full pattern over this many world units of travel distance. At 70
// (1.75x the SG's lockRange 40) the pattern stays tight across the locked-
// fire envelope — ~57% open (radius ~1.8) at lock range — trading graze
// coverage against dodgers for concentrated on-target damage.
export const SHOTGUN_CLUSTER_SPREAD_DISTANCE = 70;
// Hand-designed irregular 8-point shotgun pattern (pattern-plane [x, y]
// coordinates; max radius ≤ 3.8, no two points closer than ~1.6). One
// VOLLEY object flies per trigger pull; these points — rotated by the
// volley's random per-shot rotation and scaled by the 0→1 spread growth —
// are both the pellet HITBOXES and the pellet VISUALS, so they can never
// drift apart. Pellets die individually via the volley's pelletMask.
export const SHOTGUN_PATTERN = [
  [0.000, 0.315], [1.890, 1.710], [-1.530, 2.340], [-2.790, -0.360], [-1.350, -2.160], [0.810, -2.970], [2.970, -1.080], [1.260, -0.810]
];

// Sniper-specific.
export const SNIPER_GLINT_VISIBLE = true;
// Sprint-cancel: holding sprint during the forced-standing charge ends the
// charge and fires the projectile, costing half a step's worth of boost.
export const SNIPER_CANCEL_BOOST_COST = STEP_BOOST_COST / 2;
// The cancel can't release the shot before the charge is at least this old.
// Guarantees the target a fixed glint-to-bullet telegraph even when sprint is
// pre-held (which previously fired the very next tick — unreactable at close
// range once netcode delay eats into the window). Holding sprint through the
// floor releases the shot exactly at the floor; pressing sprint after the
// floor still fires immediately.
export const SNIPER_CANCEL_MIN_CHARGE_MS = 500;
// Floating unlock: online, the cancel floor counts from the moment the
// DEFENDER's client confirms the glint rendered (fighter.sniperGlintAt),
// not from the attacker's button press — restoring the "500 ms of SEEN
// warning" contract under network delay. This cap bounds how long the
// server waits for that confirmation (availability, not anti-cheat): if
// the ack hasn't arrived within it, the charge proceeds pessimistically.
// Offline and bot defenders confirm instantly, so nothing changes there.
// SET TO 500 (2026-07-25, final user verdict after touring 200/500/1000/
// uncapped): normal connections ack in ~30-100 ms so nothing changes;
// against a non-confirming defender (backgrounded tab, stalled client,
// zombie connection) the earliest cancel becomes commit + 500 + 500 =
// commit + 1000 — which lands EXACTLY on the full-charge auto-release, so
// the attacker's worst case is simply "this shot becomes a normal full
// charge". No release can ever exceed chargeMs; the tickSniperCharge
// early-release slide is a no-op at this value. (Note: this tidy
// coincidence assumes chargeMs stays 1000 — revisit if that changes.)
export const GLINT_CONFIRM_CAP_MS = 500;
// Minimum on-screen glint duration so an instant sprint-cancel still flashes
// a hint at the target instead of vanishing within a single frame.
export const SNIPER_GLINT_MIN_FLASH_MS = 100;

// Anti-melee window granted on dash start (ms).
export const ANTI_MELEE_WINDOW_MS = 260;

// --- COMMAND MODE (phase 3): one source for the client preview AND the
// server authority — the offline diorama reads these too. Owner-tuned:
// dash segments are latched (arm at 125, spend down to the 50 reserve
// floor, walk until re-armed), 20 s Engage-style anchor on a radius-12
// ring, orders rejected when the pathfinder's goal snap lands more than
// 6 u from the tapped spot.
export const CMD_TRAVEL_BOOST_FLOOR = 50;
// --- THE ALLY TACTIC (tactic.js; PT b1105gq, user 2026-11-12) — one source for the server, the offline client and the HUD.
// A call has no length (b1105jn; user 2026-11-17: "Change the in-game BOT command effective duration (Forward/Back Off) to no time limit"): it stands until it is taken back, and
// ALLY_TACTIC_MS, the number that was its length — 10 s ("hide 10 sec", "lockrange -30 for 10sec"), 20 s from b1105io, 40 s from
// b1105jm — is gone with the clock that read it (tactic.js).
export const ALLY_TACTIC_PUSH = 30;              // FORWARD: the range band this much nearer the target
export const ALLY_TACTIC_MIN_INTERVAL_MS = 500;  // two calls to one unit stand at least this far apart (the orders' own limit — server index.js ORDER_MIN_INTERVAL_MS); a take-back is never held up
export const CMD_TRAVEL_DASH_ARM = 125;
export const CMD_ANCHOR_MS = 40000;   // 20 s -> 40 s (owner 2026-09-26)
export const CMD_RADIUS = 12;
export const CMD_ORDER_SNAP_TOLERANCE = 6;
export const CMD_ARRIVE_DIST = 4;
// Pathfinder-guided travel (owner 2026-08-22): the frozen order path is
// refreshed from the unit's current position on this cadence AND at every
// reflex exit, so reflex displacement / corner catches never strand the
// unit shoving a wall toward a stale waypoint. A failed refresh keeps the
// old path and retries next period.
export const CMD_REPLAN_MS = 1500;
// MANDATED jump funding tier (owner 2026-08-22): jumps somebody ordered —
// the Defense survival hop/vault AND commanded-travel route jumps (the
// player's order) — fire from 60 boost. Discretionary bot jumps (Pursue
// perch/climb/descend, Maze jump-links) keep the 250 reserve gate. 60 sits
// under the travel dash latch's 50<->125 gauge cycle, so route jumps are
// always reachable mid-travel; the cost itself stays the raw 48.
export const MANDATED_JUMP_MIN_BOOST = 60;
// Travel dash floor while a route jump lies ahead on the remaining path:
// the mandated gate + a pad over one predictive drain check, so a dash
// segment can never deliver the unit to the ledge unable to afford the hop.
export const CMD_TRAVEL_JUMP_BANK = 70;
// Anchored units displaced beyond this distance from the order point
// (Defense escapes and the like) RETURN VIA TRAVEL — a fresh pathfinder
// -guided leg back to the centre — instead of the orbit spring shoving
// them into whatever wall lies between (owner 2026-08-22). The remaining
// anchor window is preserved across the trip.
export const CMD_ANCHOR_LEASH = 20;
// Bot sight eye height above pos.y (owner 2026-09-26: lifted out of ai.js so
// the Fight/Hide stance order's hidden-spot search in navgrid.js and the bot's
// own line-of-sight tests share ONE eye rule; the client's updateEnemy
// mirrors the value). findFiringPath's inline 1.6 is this same height.
export const BOT_LOS_EYE_HEIGHT = 1.6;

// THE PLAIN BOTS' BAND, ITS HALF-WIDTH (b1105jc; user 2026-11-17: "change the lockrange band in normal brain from +-7 to +-15. SD
// brain should be uneffected if i'm not misunderstood"). The plain brain (nbrain.js, the band) keeps its target between the
// band's middle less this and the middle plus this — inside it the bot fights (Engage), nearer it backs off and farther it
// closes in (Pursue), and a route's firing spot is looked for inside it (Maze: the route cut, the firing-position search and
// that search's reach, below). The middle is the unit's lock range, moved by the shotgun rule and by the ally tactic's push.
// 7 until b1105jb, 15 since b1105jc.
// TO CHANGE IT (b1105jd; the user, of a wider band still: "i might want to change the normal brain lock range band to +-25 in
// the future. make sure it won't take long when i ask to implement that"): this number, its pin in
// shared/test/band_width.test.js, the build tag (main.js CLIENT_BUILD_TAG) and the README's list of bands (Preferred engage
// distance). Nothing else carries the number: the test lays its distances off it, the comments name it, and the bots' frozen
// references (shared/test/*_ref.js) read it here as the live brain does, so a new width asks for no re-freeze.
// The trial before the build, 80 matches of four plain bots (2v2 Health Point, eight maps, ten seeds a map, the same seeds either
// way), at 7 and then at 15: a bot's time in Engage 6.3% and 11.3%, in the band with sight of its target 7.8% and 12.5%; backing
// off 4.9% of its time and 3.5%; out of Engage for the range's sake 4.7 times a bot-minute and 3.6; pressed to a wall while in
// Pursue 12.2 ticks a bot-minute and 9.7; damage dealt a bot-minute 232 and 225, the bots' time alive in all 4.5% more — the
// fights are no shorter, a little longer. The searches' nodes a bot-minute 67,000 and 60,100. Under the server's budget (2 ms a
// tick for the searches; 24 matches, each run twice): the brains' time a tick as it was (median 0.1 ms, the 99th percentile 2.3 to
// 2.4 ms either way), the ticks over 2 ms 1.9 to 2.0% and 2.3%.
// The Sudden Death brain reads no band — its own reach is all it has (sdbrain.js sdOwnReach), and under it the plain brain's
// states stand parked (nbrain.js sdParks) — so its matches play tick for tick the same at any width: at b1105jc they parted from
// the references of the width before in one value alone, the plain brain's clock for its Maze trigger (botApproachBlockedSince:
// written on the fighter off the band's upper edge, never read under the Sudden Death brain), and 64 Sudden Death matches of
// four bots on eight maps came out the same to the last record at 7 and at 15.
// THE WIDTH 25, TRIED AHEAD (b1105jd): on scratch copies of both trees with this number and its pin changed and nothing else, the
// 224 tests pass and 64 Sudden Death matches of four bots came out the same to the last record. On the 80 matches of the trial
// above, at 15 and then at 25: a bot's time in Engage 11.3% and 14.2%, in the band with sight of its target 12.5% and 17.3%;
// backing off 3.5% and 3.0%; out of Engage for the range's sake 3.6 times a bot-minute and 2.8; damage dealt a bot-minute 225 and
// 228, the bots' time alive in all 1.6% less. Pressed to a wall as much in all (54.6 ticks a bot-minute and 57.7): less of it in
// Pursue (9.7 and 9.2), more of it in Maze (9.8 and 17.8, on five of the eight maps). The searches' nodes a bot-minute 60,100 and
// 56,800; under the server's budget the brains' time a tick the same within the runs' spread at 7, 15 and 25 (median 0.1 ms, the
// 99th percentile 2.2 to 2.4 ms, the ticks over 4 ms 0.3 to 0.45%).
export const BOT_BAND_HALF_WIDTH = 15;

// THE FIRING-POSITION SEARCH'S REACH (user 2026-10-25, "the near guns walk first"): a bot farther from its target than this
// many times its band's upper edge (lockRange + BOT_BAND_HALF_WIDTH, above) walks toward the target first (A*, cut at the
// first spot that fires) and runs the firing-position search only once inside the reach. At the rule's making: shotgun 47 →
// 117 u, SMG 57 → 142 u; a sniper's 127 → 317 u, so it keeps crossing the map to its lane as before. At b1105jc (the lock
// ranges of b1105et, the band 15 either side): the shotguns 95 → 237 u, the SMGs 115 → 287 u, Aru's and Hiyori's 215 → 537 u. The
// search is the brains' largest single cost on the big maps.
export const BOT_FIRING_SEARCH_REACH = 2.5;

// THE ROUTE GRID AS DATA (user 2026-10-25): a modelled map's nav grid is built by shared/tools/maps/navgrid_build.mjs and
// served beside the map model as maps/<mapKey>_nav<NAV_FILE_EXT> (navgrid.js navDataFile); the server's warm-up and the
// client read it instead of building the grid — Compound's build is 3.4 s on a fast core, a minute on the free instance.
// '.nav' on the release lines; '.wasm' on the PT site, whose host serves no other type (pt_deltas.py).
export const NAV_FILE_EXT = '.nav';
