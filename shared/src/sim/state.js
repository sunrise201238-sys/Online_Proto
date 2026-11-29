// Pure-JS state factories. The shapes here are the canonical "snapshot"
// types that travel over the wire and that the client renders from.

import {
  UNIT_DATA,
  MAP_DATA,
  MAX_HP,
  BOOST_CAP,
  boostScaleOf,
  DEFAULT_BOOST_SCALE,
  GROUND_BASE_Y,
  SPAWN_IMMUNITY_MS
} from './constants.js';
import { getArena } from './arena.js';
import { mateSpawnFor } from './spawn.js';

// One fighter's full sim state. Mirrors the fields populated by createMech
// in client/src/main.js, minus the Three.js / cannon refs (root, body,
// thrusters, plumeLight, trail, torso, arms, glintMesh, etc.) which live
// purely on the client.
export function createFighter(id, unitKey, spawn, boostScale = DEFAULT_BOOST_SCALE) {
  const unit = UNIT_DATA[unitKey];
  if (!unit) throw new Error(`Unknown unit: ${unitKey}`);
  return {
    id,
    unitKey,
    pos: { x: spawn.x, y: spawn.y ?? GROUND_BASE_Y, z: spawn.z },
    vel: { x: 0, y: 0, z: 0 },
    facing: 1,
    grounded: true,

    // Lifecycle.
    hp: unit.hp ?? MAX_HP,
    action: 'idle',

    // Boost.
    boost: (unit.boostCap ?? BOOST_CAP) * boostScale,
    boostScale,   // (the map's, constants.js boostScaleOf: the gauge's volume and refill and the bots' thresholds, times this — District 5)
    overheatedUntil: 0,
    refillPausedUntil: 0,
    emptyRecoverUntil: 0,

    // Lock & stun.
    redLock: false,
    freeAim: false,        // FREE POV (user 2026-10-30): aiming by the crosshair this tick — no lock for firing or facing (applyInput, from the frame)
    hitStunUntil: 0,
    lastHitAt: 0,          // the last landed hit (projectiles.js applyHitStun), stunned or not
    hitStunScale: 0.25,
    staggerUntil: 0,
    // Spawn protection — set per round in createMatchState; no damage while
    // now < invulnerableUntil.
    invulnerableUntil: 0,

    // Step (dodge).
    stepStartAt: 0,
    stepUntil: 0,
    // (b1105cx, user 2026-11-08: dodge + firing + motion input faces the dodge, online too): true while a dodge whose line the
    // player's stick chose runs (tick.js applyInput sets it, tryStartStep and tickStep clear it); undefined otherwise, so the
    // snapshot leaves it out but for those 0.3 s. The clients turn the model to the dodge's line (main.js updateUnitModelState).
    // (b1105ms: and from the tick the stick turns a running dodge — actions.js steerStep — whatever chose its first line.)
    stepStick: undefined,
    stepCooldownUntil: 0,
    stepFromX: 0,
    stepFromZ: 0,
    stepToX: 0,
    stepToZ: 0,
    queuedMomentumVX: 0,
    queuedMomentumVZ: 0,

    // Momentum carry-over (used by step/jump/dash).
    momentumVX: 0,
    momentumVZ: 0,
    momentumDecay: 0.84,

    // Jump.
    jumpCooldownUntil: 0,
    airborne: false,
    jumpVelocity: 0,
    hoverUntil: 0,
    // (b1105mr) the stretch of the jump the body is in — the unit's `jumpStretch` on a player's jump, from the take-off to the
    // landing; undefined at any other time (a bot's jump, a fall, the ground). Gravity is divided by it (movement.js
    // integrateVertical). Undefined, not 0, so a snapshot's JSON carries nothing of it but while such a jump is in the air
    // (user 2026-11-29: "Make sure these won't make online games more lag" — a 0 here was 16 bytes a fighter in every snapshot).
    jumpStretch: undefined,
    // The floor the body last stood on (units, feet): the void's edge (movement.js), a ladder's and a transporter's standing
    // and the bots' way to a transporter read it. (The landing plant measured its landings against it until b1105jh.)
    floorY: 0,
    // The ladder (ladder.js): the arena record's index while on one, the way (+1 up from the foot, -1 down from the exit),
    // the leg ('enter' onto the line, 'climb', 'exit' onto the platform), this tick's intent, and the jump button's latch;
    // a bot's goal (+1 / -1) while its brain has it take one. Undefined off a ladder: nothing rides the snapshot then.
    ladder: undefined,
    ladderDir: undefined,
    ladderLeg: undefined,
    ladderS: undefined,          // (THE WALLS, ladder.js: where along a wall the body climbs — its lateral offset; 0 on a ladder)
    ladderIntent: undefined,
    ladderJumpLatch: undefined,
    ladderArmUntil: undefined,   // (a jump press kept for the ladder ahead — ladder.js THE APPROACH)
    botLadderGoal: undefined,
    // The transporters (pads.js; b1105fk): the pad's index while the jump button's charge runs and when it began (ms), the
    // press spent (the latch: nothing until the button is let go), the button's held state last tick (a fresh press starts a
    // charge), the moves made (the online client snaps its view on a new one), and a bot's goal (the pad it means to use).
    padCharge: undefined,
    padChargeAt: undefined,
    padLatch: undefined,
    padPrevDown: undefined,
    padMoves: undefined,
    botPadGoal: undefined,

    // Dash.
    antiMeleeUntil: 0,

    // Lock-cut from step (homing-evade).
    evadeHomingUntil: 0,
    evadeCooldownUntil: 0,

    // Repulsion / stack timer.
    stackUntil: 0,

    // Firing.
    lastFireAt: 0,
    bloom: 0,                 // spread bloom carried above spreadAngle (bloom.js)
    botSuppressRemaining: 0,  // bot: rounds left in a committed out-of-sure-hit suppress burst
    botHoldDist: 0,           // bot (autos): sure-hit line frozen when a recovery hold began, 0 = no hold
    nextFireAt: 0,
    machineBurstRemaining: 0,
    strafeSign: 1,

    // Ammo / reload.
    ammo: unit.magCapacity ?? Infinity,
    shotsFired: 0,          // trigger pulls so far (spawnProjectiles); the rounds carry it as `shot` — see the note there
    reloadingUntil: 0,
    reloadTickStartAt: 0,

    // Sniper charge.
    sniperChargeUntil: 0,
    sniperChargeStartAt: 0,
    sniperChargeTargetId: null,
    // Floating unlock: when the DEFENDER is confirmed to have seen the glint.
    // attemptFire presets it to the charge start (correct for offline/bot
    // defenders); the server bumps it to the pessimistic cap for human
    // targets and lets their client's ack improve it. The cancel floor
    // counts from here.
    sniperGlintAt: 0,
    // Kei full-charge sweep channel (chargedBeamUntil>now = active; owner locked,
    // beam steers toward chargedBeamDir; one hit per fighter via chargedBeamHitIds).
    chargedBeamUntil: 0,
    chargedBeamDirX: 0,
    chargedBeamDirZ: 0,
    chargedBeamPitch: 0,   // steered vertical aim (radians); player drives it, bot tracks target height
    chargedBeamHitIds: [],

    // Cached unit reference is convenient at call sites; clients can
    // re-read it from UNIT_DATA[unitKey] if they want.
    unit
  };
}

let _projectileSeq = 0;
export function nextProjectileId() {
  _projectileSeq = (_projectileSeq + 1) >>> 0;
  return _projectileSeq;
}

export function createProjectile({
  id,
  ownerId,
  targetId,
  pos,
  vel,
  damage,
  homing,
  isCenterPellet = false,
  centerPelletId = null,
  clusterOffset = null,
  ttl,
  hitStunMs,
  hitStunScale = 0.25
}) {
  return {
    id: id ?? nextProjectileId(),
    ownerId,
    targetId,
    pos: { x: pos.x, y: pos.y, z: pos.z },
    vel: { x: vel.x, y: vel.y, z: vel.z },
    damage,
    homing,
    homingLost: false,
    isCenterPellet,
    centerPelletId,
    clusterOffset: clusterOffset ? { x: clusterOffset.x, y: clusterOffset.y, z: clusterOffset.z } : null,
    ttl,
    hitStunMs,
    hitStunScale
  };
}

// Match state — the thing that travels in snapshots.
//
// Mode is '1v1' (p1 vs p2, team A vs team B) or '2v2' (p1+p3 team A,
// p2+p4 team B). p3UnitKey / p4UnitKey are ignored in 1v1 and the fighters
// object only contains p1 and p2 in that case. Every fighter carries
// `team` ('A' | 'B') and `targetId` (id of the enemy it's currently locked
// onto). For human-controlled fighters the targetId is mutated via the
// targetSwitch input flag; for bot-controlled fighters the server driver
// picks it before each tick.
// Trio: `rosters` maps slot id → ordered array of 3 unit keys (repeats
// allowed). When present each fighter starts as roster[0] and carries
// `roster` + `rosterIdx` in its snapshot state; on death the server calls
// respawnFighterNext to swap in the next unit at the slot's recorded spawn
// point (its own start, on every map since b1105mj).
// Omitted (null) = classic Duel, no roster fields at all.
export function createMatchState({
  mapKey = 'arena1',
  mode = '1v1',
  p1UnitKey = 'unit1',
  p2UnitKey = 'unit2',
  p3UnitKey = 'unit1',
  p4UnitKey = 'unit2',
  rosters = null,
  startTime = 0
} = {}) {
  if (!MAP_DATA[mapKey]) throw new Error(`Unknown map: ${mapKey}`);
  const arena = getArena(mapKey);
  const kBoost = boostScaleOf(mapKey);
  if (rosters) {
    p1UnitKey = rosters.p1?.[0] ?? p1UnitKey;
    p2UnitKey = rosters.p2?.[0] ?? p2UnitKey;
    p3UnitKey = rosters.p3?.[0] ?? p3UnitKey;
    p4UnitKey = rosters.p4?.[0] ?? p4UnitKey;
  }
  const fighters = {
    p1: createFighter('p1', p1UnitKey, arena.spawns.p1, kBoost),
    p2: createFighter('p2', p2UnitKey, arena.spawns.p2, kBoost)
  };
  fighters.p1.team = 'A';
  fighters.p2.team = 'B';
  fighters.p1.targetId = 'p2';
  fighters.p2.targetId = 'p1';

  // Per-slot spawn points, kept on the match state so Trio respawns land
  // exactly where the slot's first unit spawned.
  const spawnPoints = {
    p1: { x: arena.spawns.p1.x, y: arena.spawns.p1.y ?? GROUND_BASE_Y, z: arena.spawns.p1.z },
    p2: { x: arena.spawns.p2.x, y: arena.spawns.p2.y ?? GROUND_BASE_Y, z: arena.spawns.p2.z }
  };

  if (mode === '2v2') {
    // 2v2 teammates spawn next to their counterpart, offset Z+12 (mirrors the
    // offline client's 4-corner placement). Station's deck spawns sit near the
    // END walls — offset along the deck toward centre (X) instead. Streets'
    // corner spawns sit 8u off the south/north walls, so +Z would bury the
    // teammate in the wall — offset along Z TOWARD CENTRE there.
    // (the one rule, spawn.js mateSpawnFor: the map's own offset — along z, or along x toward the centre on the decks, or
    // along z toward the centre off the end walls — and, where that lands in a thing, the first clear side; 2026-10-29)
    const p3Spawn = mateSpawnFor(mapKey, arena.spawns.p1);
    const p4Spawn = mateSpawnFor(mapKey, arena.spawns.p2);
    fighters.p3 = createFighter('p3', p3UnitKey, p3Spawn, kBoost);
    fighters.p4 = createFighter('p4', p4UnitKey, p4Spawn, kBoost);
    fighters.p3.team = 'A';
    fighters.p4.team = 'B';
    // Default targets: each pairs off with the opposite-team counterpart.
    // Bot drivers / human target-switch can override later.
    fighters.p3.targetId = 'p4';
    fighters.p4.targetId = 'p3';
    spawnPoints.p3 = { x: p3Spawn.x, y: p3Spawn.y ?? GROUND_BASE_Y, z: p3Spawn.z };
    spawnPoints.p4 = { x: p4Spawn.x, y: p4Spawn.y ?? GROUND_BASE_Y, z: p4Spawn.z };
  }

  // No spawn protection at the match's start (b1105gz; all fighters were immune for the first SPAWN_IMMUNITY_MS until
  // then): the match is held through the game-start intro and the first units begin it plain — invulnerableUntil stays 0,
  // which is also what marks a unit's first life for the bots' reference (nbrain.js botDefenseRefLife: a roster unit that
  // comes on later is stamped by respawnFighterNext, below, and keeps its protection).

  // Trio: each fighter carries its ordered roster + current index. These
  // travel in every snapshot, so clients read remaining-unit counts and
  // detect mid-match unit swaps straight off the fighter.
  if (rosters) {
    for (const f of Object.values(fighters)) {
      const r = rosters[f.id];
      f.roster = Array.isArray(r) && r.length ? r.slice() : [f.unitKey];
      f.rosterIdx = 0;
    }
  }

  return {
    tick: 0,
    startTime,
    now: startTime,
    mode,
    mapKey,
    trio: !!rosters,
    spawnPoints,
    fighters,
    projectiles: [],
    // Active 照射ビーム beams (Kei). Server-authoritative one-hit damage volumes
    // that live for durationMs. Shipped in the snapshot so the client draws them
    // state-driven (each beam's mesh spawned once, by id) — robust to the
    // snapshot drops that used to eat the one-shot 'beam-fired' event.
    beams: [],
    // The wall each body was pushed out of this tick (its outward normal, or
    // null), by fighter id: physics' note for the bots' brains (tick.js
    // stage 5). Per-tick state like events, and never part of a snapshot.
    walls: {},
    // Per-tick events the client uses to spawn one-shot VFX (hits, fires,
    // expirations). Cleared at the top of every tick.
    events: []
  };
}

// Helpers for team-aware iteration. Used by tickMatch and any caller that
// needs to enumerate teams without hardcoding p1/p2/p3/p4 ids.
export function getFightersOnTeam(matchState, team) {
  return Object.values(matchState.fighters).filter((f) => f.team === team);
}
export function getEnemiesOf(matchState, fighter) {
  return Object.values(matchState.fighters).filter((f) => f.team !== fighter.team);
}
export function pickClosestEnemyId(matchState, fighter) {
  const enemies = getEnemiesOf(matchState, fighter).filter((f) => f.hp > 0);
  if (enemies.length === 0) return null;
  let bestId = enemies[0].id;
  let bestDist = Infinity;
  for (const e of enemies) {
    const dx = e.pos.x - fighter.pos.x;
    const dz = e.pos.z - fighter.pos.z;
    const d = dx * dx + dz * dz;
    if (d < bestDist) { bestDist = d; bestId = e.id; }
  }
  return bestId;
}

// Trio respawn: replace a dead fighter with its next roster unit at the slot's recorded spawn point — its own start, on
// every map (b1105mj; a scene map's respawn took a place its caller had picked from the map's spawn places until then,
// spawn.js) — with fresh spawn immunity. The killer keeps
// all its state (no reward) — we only ever touch the dead slot. Returns the
// fresh fighter, or null when the roster is spent (slot stays dead) or the
// match isn't Trio.
export function respawnFighterNext(matchState, id) {
  const old = matchState.fighters[id];
  if (!old || !old.roster) return null;
  const nextIdx = old.rosterIdx + 1;
  if (nextIdx >= old.roster.length) return null;
  const fresh = createFighter(id, old.roster[nextIdx], matchState.spawnPoints[id], old.boostScale ?? boostScaleOf(matchState.mapKey));
  fresh.team = old.team;
  fresh.roster = old.roster;
  fresh.rosterIdx = nextIdx;
  fresh.invulnerableUntil = matchState.now + SPAWN_IMMUNITY_MS;
  // THE FRESH UNIT'S LOCK (b1105lh; user 2026-11-26, "when player unit respawns, make their unit locks at nearer enemy", done for the offline player as
  // b1105lg — main.js respawnSlotMech — and then: "online also"): the living enemy nearest the place it comes on at. Until then it kept the fallen
  // unit's lock while that enemy lived, which with two enemies could be the far one. With no enemy alive the old lock stays, as it did. (A bot's lock
  // is picked anew by the server's driver before every tick, so this is a human's; the client mirrors it from the next snapshot — main.js, the sync of
  // the player's target to the server's targetId.)
  fresh.targetId = pickClosestEnemyId(matchState, fresh) ?? old.targetId;
  matchState.fighters[id] = fresh;
  // THE LOCK MOVES TO THE LIVING ENEMY (user 2026-10-25, "not the respawned same one"): an opponent locked on this slot moves
  // its lock to another living enemy when there is one. applyInput's auto-retarget (2026-08-12) meant to do this on the
  // death, but the server refills the slot in the very tick the unit dies, so by the human's next frame the slot held a
  // living unit again and the lock went, silently, to the fresh spawn behind its immunity. With no other living enemy
  // (Trio-1v1, a dead teammate) the lock keeps the slot, as before. Bots re-pick their target every tick regardless.
  for (const e of Object.values(matchState.fighters)) {
    if (e.team === fresh.team || e.targetId !== id) continue;
    const other = Object.values(matchState.fighters).find((f) => f.team === fresh.team && f.id !== id && f.hp > 0);
    if (other) e.targetId = other.id;
  }
  return fresh;
}

// Snapshot extraction — what the server sends to clients each tick. By
// convention we send the whole match state for now (small enough at 1v1).
// Phase 5 polish: delta-encode against last acked snapshot.
export function buildSnapshot(state) {
  return {
    tick: state.tick,
    serverTime: state.now,
    mapKey: state.mapKey,
    fighters: state.fighters,
    projectiles: state.projectiles,
    // Active Kei 照射ビーム beams. Shipped so the client can draw them
    // state-driven (each beam persists ~0.5 s across many snapshots), instead of
    // off the one-shot 'beam-fired' event which is lost when two snapshots land
    // in one render frame.
    beams: state.beams,
    events: state.events
  };
}

// Per-team snapshot (command-mode online, phase 3 R1). Same envelope as
// buildSnapshot, but fighters on the OTHER team ship as REDACTED copies:
//   - `boost` is nulled — owner rule: opponents must not read your gauge.
//     null (not undefined / not deleted) on purpose: the client's
//     prediction replay runs sim math over these fighters, and null
//     coerces to 0 while undefined poisons positions with NaN.
//   - every `botXxx` intent field tickBot writes onto the fighter
//     (state machine, defense dirs, cover paths, glint schedules — ~40
//     keys) is stripped as hygiene; the prefix rule keeps future bot
//     fields covered automatically.
// Own-team fighters pass through BY REFERENCE, complete — the local
// player's prediction replay needs the full sim state, and teammates are
// allowed to see each other's gauges (owner decision 2). Inference tells
// (overheatedUntil, refill/empty timers, thruster action) deliberately
// stay visible (owner decision 7). Command-layer fields (phase 3 R2)
// will live OFF the fighter in a side-table precisely so this filter
// never has to chase them.
export function buildSnapshotFor(state, viewerTeam) {
  const fighters = {};
  for (const id in state.fighters) {
    const f = state.fighters[id];
    if (!viewerTeam || f.team === viewerTeam) {
      // Own team keeps its bot-intent fields (the command UI reads them) —
      // but not the Sudden Death brain's scratch (botSD*: ~50 fields with
      // route and avoid-mark arrays, no reader on the client; owner
      // 2026-10-07 "online SD is very lag": they added 1.8 KB to every
      // snapshot of a team with a bot, 110 KB/s per client at 62.5 Hz).
      // (and no `unit` for anyone, 2026-10-25, the 5 GB month: the fighter's unit table — 580 bytes, a quarter of a
      // snapshot — travelled with every fighter in every snapshot; each carries unitKey, and the client re-attaches the
      // table from its own copy on arrival (connection.js; the prediction's clone always did))
      const own = {};
      const sd = !!f.botSD;
      for (const k in f) { if (k === 'unit' || (sd && k.startsWith('botSD'))) continue; own[k] = f[k]; }
      fighters[id] = own;
      continue;
    }
    const r = {};
    for (const k in f) { if (k === 'unit' || k.startsWith('bot')) continue; r[k] = f[k]; }
    r.boost = null;
    fighters[id] = r;
  }
  return {
    tick: state.tick,
    serverTime: state.now,
    mapKey: state.mapKey,
    fighters,
    projectiles: state.projectiles,
    beams: state.beams,
    events: state.events
  };
}
