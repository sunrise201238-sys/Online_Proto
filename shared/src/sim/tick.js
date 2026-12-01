// Per-tick orchestrator. The single function the server calls each tick to
// advance the match. Pure-JS, deterministic given inputs (modulo the few
// Math.random() calls in projectile spread / bot AI / enemy random nudges,
// which is fine because we're server-authoritative — clients just render
// the resulting snapshot).

import {
  BOOST_MOVE_SPEED,
  WALK_SPEED,
  SPRINT_LOCK_RELEASE_GRACE_MS,
  STEP_DISTANCE,
  STEP_DURATION_MS,
  STEP_BOOST_COST,
  JUMP_BOOST_COST,
  JUMP_INITIAL_VELOCITY,
  BOOST_DASH_DRAIN_PER_TICK,
  BOOST_REFILL_PAUSE_MS,
  MOMENTUM_STANDARD,
  MAX_HP,
  LAG_COMP_MAX_MS,
  GROUND_BASE_Y
} from './constants.js';
import { clamp, vec3Length2D, aimDirOf } from './math.js';
import { nearestEnemyId, aimTargetOf } from './aim.js';
import { getArena } from './arena.js';
import { trackShields } from './shield.js';   // THE SHIELD (b1105ly)
import {
  resolveUnitObstacleCollisions,
  voidUnder
} from './physics.js';
import { onLadder, ladderHumanInput, ladderPress, ladderBotStep, ladderTick } from './ladder.js';
import { padHumanInput, padBotStep } from './pads.js';   // the transporters (b1105fk)
import {
  tickBoost,
  applyMomentum,
  applyRepulsion,
  integrateFighter,
  integrateHorizontal,
  integrateVertical,
  dampHorizontal,
  faceTowards,
  faceMovement,
  faceAim
} from './movement.js';
import { tickAmmo, tickBloom, attemptFire, tickSniperCharge, tickStep, steerStep, tryStartStep, tryStartJump, startDash, reloadHolds } from './actions.js';
import { tickProjectiles, tickBeams, tickChargedBeams } from './projectiles.js';
import { recordBodies } from './history.js';
import { useSkill, tickSkills } from './skill.js';   // THE SKILL (b1105od)

// One input frame, sent client→server per tick. Defaults to no-op.
export function emptyInput() {
  return {
    moveX: 0,           // -1..1, world-space
    moveZ: 0,
    boost: false,       // sprint held this frame
    sprintLocked: false,
    jump: false,        // jump button pressed this frame
    stepTap: false,     // dodge tap this frame
    shootTap: false,    // shoot tap this frame
    shootHold: false,   // shoot held continuously
    skillTap: false,    // THE SKILL's press this frame (skill.js; b1105od)
    targetSwitch: false, // 2v2: cycle to next live enemy target this frame
    aimX: 0,            // Kei charged sweep: raw aim-stick X (horizontal sweep)
    aimY: 0,            // Kei charged sweep: raw aim-stick Y (vertical / pitch sweep)
    freeAim: false,     // FREE POV (user 2026-10-30): the player aims by the crosshair — the lock is not fired at or faced
    aimYaw: 0,          // free pov: the shot's direction from the muzzle to the point under the crosshair — yaw (atan2(dx, dz))
    aimPitch: 0,        // free pov: and its pitch (radians, up positive)
    lockNearest: false, // free pov → angled: lock the nearest living enemy this frame (a tap flag; older clients)
    lockTarget: null,   // free pov → angled: lock THIS enemy (its slot id) — the one nearest the crosshair, picked by the client (user 2026-10-30)
    viewAt: null        // the serverTime of the snapshot the client had drawn when this frame was made;
                        // null = the present (a bot, offline, an older client). Lag compensation, history.js.
  };
}

// Cycle a human-controlled fighter's targetId to the next live enemy.
// In 1v1 there's only one enemy — no-op. In 2v2 it flips between the two
// enemies. Called from applyInput when input.targetSwitch is set.
function cycleTargetId(matchState, fighter) {
  const enemies = Object.values(matchState.fighters).filter((f) => f.team !== fighter.team && f.hp > 0);
  if (enemies.length <= 1) return;
  const ids = enemies.map((f) => f.id);
  const idx = ids.indexOf(fighter.targetId);
  fighter.targetId = ids[((idx >= 0 ? idx : -1) + 1) % ids.length];
}

// Drive a fighter from a player input frame. Mirrors updatePlayer's body of
// work, refactored to be input-driven instead of reading the global `input`
// and `keyState` objects.
export function applyInput(matchState, fighter, input, now, obstacles, surfaces) {
  // The shooter's lag (history.js): how far behind the present the world this
  // frame was given against is. Off the fighter, so it never rides a snapshot.
  if (!matchState.lagMs) matchState.lagMs = {};
  matchState.lagMs[fighter.id] = input.viewAt == null ? 0 : clamp(now - input.viewAt, 0, LAG_COMP_MAX_MS);
  // THE SKILL (b1105od, skill.js): the press, before anything else of the frame — mid-charge and mid-sweep too; the page's
  // prediction takes it from the same frame at the same tick
  if (input.skillTap) useSkill(matchState, fighter.id, now);
  // Sniper charge lock — same gating as updatePlayer.
  if (fighter.sniperChargeTargetId) {
    fighter.vel.x = 0;
    fighter.vel.z = 0;
    fighter.momentumVX = 0;
    fighter.momentumVZ = 0;
    fighter.action = 'shoot';
    return;
  }
  // Locked while channeling a charged sweep (the beam steers from the move
  // input in tickChargedBeams instead of moving).
  if (fighter.chargedBeamUntil > now) {
    fighter.vel.x = 0;
    fighter.vel.z = 0;
    fighter.momentumVX = 0;
    fighter.momentumVZ = 0;
    fighter.action = 'shoot';
    return;
  }
  // THE LADDER (ladder.js; user 2026-11-05): a body on one takes no movement from here — the stick says up, down or hold,
  // the jump lets go. (A charge or a beam above holds the body first: a charging unit cannot mount, as a mounting one cannot
  // charge — attemptFire refuses a climber.) The jump button's latch: the press that mounted or let go is spent until the
  // button is let go, so it neither jumps nor remounts the same press. Mirrored in the client's updatePlayer.
  const ladders = getArena(matchState.mapKey).ladders ?? [];
  if (onLadder(fighter)) { ladderHumanInput(fighter, fighter.pos, fighter.vel, input, ladders); return; }
  if (fighter.ladderJumpLatch) { if (input.jump) input = { ...input, jump: false }; else fighter.ladderJumpLatch = undefined; }
  // THE TRANSPORTERS (pads.js; b1105fk): the jump button on a pad — a fresh press there starts the charge, the held button
  // keeps it, PAD_HOLD_MS after the press the body stands on the other pad; meanwhile no move, no jump, no dodge (attemptFire
  // refuses the shot), as on a ladder. A press spent (the latch: after the move, or a charge dropped with the button held) makes
  // no jump. Mirrored in the client's updatePlayer.
  const pads = getArena(matchState.mapKey).pads ?? [];
  if (pads.length) {
    const pr = padHumanInput(fighter, fighter.pos, fighter.vel, input, pads, now, Object.values(matchState.fighters), obstacles);
    if (pr === 'charging' || pr === 'moved') return;
    if (pr === 'spent' && input.jump) input = { ...input, jump: false };
  }

  // Honour a one-tick target switch before resolving opp so the very next
  // shot already lands on the new target.
  if (input.targetSwitch) cycleTargetId(matchState, fighter);
  // FREE POV (user 2026-10-30): the player aims by a crosshair. The frame says so (freeAim) and carries the shot
  // direction (aimYaw/aimPitch: from the muzzle to the point under the crosshair, the client's computation); the lock
  // target is kept but neither fired at nor faced — the shots fly the aim (aim.js aimTargetOf gives them their intent
  // target), the unit turns to the crosshair while it fires and otherwise faces the way it moves (faceAim / faceMovement).
  // lockNearest is the way back: the frame that leaves free pov locks the
  // nearest living enemy (the user's rule), then the lock drives everything again. Mirrored in the client's updatePlayer.
  if (input.lockTarget) { const f = matchState.fighters[input.lockTarget]; if (f && f.team !== fighter.team && f.hp > 0) fighter.targetId = f.id; }   // (the client's pick: the enemy nearest its crosshair, ties to the nearer — a living enemy, or nothing happens)
  else if (input.lockNearest) { const n = nearestEnemyId(matchState, fighter); if (n) fighter.targetId = n; }
  fighter.freeAim = !!input.freeAim;
  // (the aim itself rides the fighter while it free-aims — 3 decimals, nothing when it does not — so a spectator's client
  // can draw this unit's crosshair; user 2026-10-30)
  if (input.freeAim) { fighter.aimYaw = Math.round((input.aimYaw || 0) * 1000) / 1000; fighter.aimPitch = Math.round((input.aimPitch || 0) * 1000) / 1000; }
  else if (fighter.aimYaw !== undefined) { fighter.aimYaw = undefined; fighter.aimPitch = undefined; }
  const aim = input.freeAim ? aimDirOf(input.aimYaw || 0, input.aimPitch || 0) : null;
  let opp = matchState.fighters[fighter.targetId];
  // AUTO-RETARGET on target death (2026-08-12, user): when the locked enemy
  // dies, switch to its living teammate instead of staying on the slot —
  // which in Trio silently transfers the lock to the fresh spawn behind its
  // immunity window, and in 2v2 Duel left shots aiming at the corpse until a
  // manual TARGET press. Only fires when a living enemy exists: in 1v1 and
  // Trio-1v1 the lock keeps the slot and picks up the respawn as before.
  // (Bots never reach this — applyInput is skipped for them and they re-pick
  // per tick via pickBotTargetId.) Mirrored in the client's respawn paths.
  if (!opp || opp.hp <= 0) {
    const live = Object.values(matchState.fighters).find((f) => f.team !== fighter.team && f.hp > 0);
    if (live) { fighter.targetId = live.id; opp = live; }
  }
  const moveMag = Math.sqrt(input.moveX * input.moveX + input.moveZ * input.moveZ);
  const hasDirInput = moveMag > 0.15;
  // The reload hold (user 2026-10-23, Kurumi): a unit flagged reloadHolds neither walks nor sprints while its magazine is
  // being changed; the dodge and the jump stay open. Mirrored in the client's updatePlayer; the bots in ai.js / updateEnemy.
  const reloadHeld = reloadHolds(fighter.unit, fighter, now);
  let sprintLocked = input.sprintLocked;
  // Sprint-lock release grace (2026-08-01, mirrors the client rule): a stick
  // flip crosses the neutral deadzone for a few frames — only a SUSTAINED
  // neutral counts as the let-go-to-stop release. Tracked per fighter on the
  // server clock; server-internal field, never serialized.
  if (hasDirInput) fighter.dirNeutralSince = 0;
  else if (!fighter.dirNeutralSince) fighter.dirNeutralSince = now;
  const dirReleased = !hasDirInput && now - fighter.dirNeutralSince >= SPRINT_LOCK_RELEASE_GRACE_MS;
  // Jump breaks the sprint lock — EXCEPT while a flight unit is airborne:
  // there, held jump is the climb verb and must coexist with locked sprint.
  const jumpBreaksLock = input.jump && !(fighter.unit?.flight && fighter.airborne);
  if (dirReleased || jumpBreaksLock || input.stepTap || fighter.boost <= 0) sprintLocked = false;
  const boostActive = !reloadHeld && (input.boost || sprintLocked);   // (no dash out of a held reload)

  const hasBoost = fighter.boost > 0;
  const emptyPenaltyActive = now < fighter.emptyRecoverUntil;
  const canDash = hasBoost && !emptyPenaltyActive;
  const useSprint = boostActive && canDash;
  // FLIGHT sprint-carry bookkeeping (Aris): remember the sprint's REAL
  // velocity (last tick's total, momentum included — vel isn't overwritten
  // until below) so a jump shortly after the sprint ends can inherit it.
  if (useSprint && fighter.unit?.flight) {
    fighter.lastDashAt = now;
    fighter.lastDashVX = fighter.vel.x;
    fighter.lastDashVZ = fighter.vel.z;
  }
  // Per-unit movement speeds — fall back to the global defaults if a unit
  // omits the override. Keeps the simulation deterministic per fighter
  // and matches the client's offline computation in updatePlayer.
  const sprintSpeed = fighter.unit?.sprintSpeed ?? BOOST_MOVE_SPEED;
  const walkSpeed = fighter.unit?.walkSpeed ?? WALK_SPEED;
  const baseSpeed = useSprint ? sprintSpeed : walkSpeed;   // (a sprint's end walks on at the walk speed, as a bot's does — the 180 ms walk at 4.55 after it went, user 2026-11-04, "make player unit aligned with BOT")
  const speed = (!hasBoost || emptyPenaltyActive) ? Math.min(baseSpeed, 7.5) : baseSpeed;
  const hitStunned = now < fighter.hitStunUntil;
  const hitStunScale = hitStunned ? fighter.hitStunScale : 1;
  const canInputMove = !emptyPenaltyActive;

  const inStep = now <= fighter.stepUntil;
  const lastVX = fighter.vel.x, lastVZ = fighter.vel.z;   // (the velocity the tick began with: a jump banks from it, as a bot's does — actions.js tryStartJump)
  if (!inStep) {
    fighter.vel.x = canInputMove && !reloadHeld ? input.moveX * speed * hitStunScale : 0;
    fighter.vel.z = canInputMove && !reloadHeld ? input.moveZ * speed * hitStunScale : 0;
  }
  // The jump button at a ladder (ladder.js ladderPress; the body on the ground, out of a dodge): at an end it mounts — no jump,
  // nothing else this tick; running at a foot it is kept for the mount ahead — no jump, the run goes on; a kept press mounts the
  // body as it arrives (THE APPROACH, b1105g).
  if (!inStep && fighter.stepUntil <= 0 && canInputMove && fighter.grounded) {
    const lp = ladderPress(fighter, fighter.pos, fighter.vel, ladders, now, !!input.jump);
    if (lp === 'mount') return;
    if (lp === 'kept') input = { ...input, jump: false };
  }

  let action = 'idle';

  if (inStep) {
    // THE DODGE GUIDED (b1105ms, actions.js steerStep): the stick — pushed as far as the push that chooses a dodge's line, below —
    // turns the running dodge its way, and the dodge is then one whose line the stick chose (stepStick: the model faces it while it fires)
    if (moveMag >= 0.2 && steerStep(fighter, fighter.pos.x, fighter.pos.z, input.moveX / moveMag, input.moveZ / moveMag)) fighter.stepStick = true;
    tickStep(fighter, now, obstacles, true);   // (a player's dodge: at an object it slides along and keeps its line — actions.js, b1105mw)
    action = 'step';
  } else if (fighter.stepUntil > 0) {
    // Step ended this frame — let tickStep handle the queued momentum.
    tickStep(fighter, now, obstacles, true);
  } else if (input.jump && canInputMove && tryStartJump(fighter, now, { x: lastVX, z: lastVZ })) {
    fighter.jumpStretch = fighter.unit?.jumpStretch || undefined;   // (b1105mr: a player's jump takes its unit's stretch — Aris's 1.5, nothing for a unit that names none; a bot's jump never comes this way)
    // FLIGHT sprint-carry (Aris): jumping within 400 ms of sprinting seeds
    // the jump's momentum from the remembered sprint velocity instead of
    // the now-walking one — a hop right after a sprint glides farther.
    if (fighter.unit?.flight && now - (fighter.lastDashAt ?? -1e9) < 400) {
      fighter.momentumVX = (fighter.lastDashVX ?? 0) * 0.9;
      fighter.momentumVZ = (fighter.lastDashVZ ?? 0) * 0.9;
    }
    action = 'jump';
  } else if (boostActive && canInputMove) {
    startDash(fighter, now);
    action = 'dash';
  }

  // === FLIGHT (unit.flight — Aris): airborne verbs ==========================
  // Mirrors the offline flight block in client/src/main.js — keep in sync.
  //   fresh JUMP tap in air → another full jump impulse (airJumpBoostCost)
  //   hold JUMP             → sustained climb at sprint speed (drained only
  //                           while the thruster sustains it — the impulse
  //                           phase after a pop rides free)
  //   air-sprint / air-dodge → hold altitude (see integrateFighter)
  // Bots never run applyInput, so they never set these flags.
  {
    const flying = !!fighter.unit?.flight && fighter.airborne;
    const jumpTapped = input.jump && !fighter.prevJumpHeld;
    fighter.prevJumpHeld = input.jump;
    const airPopCost = fighter.unit?.airJumpBoostCost
      ?? fighter.unit?.jumpBoostCost ?? JUMP_BOOST_COST;
    if (flying && jumpTapped && canInputMove
        && fighter.boost >= airPopCost
        && now >= fighter.jumpCooldownUntil) {
      fighter.boost = Math.max(0, fighter.boost - airPopCost);
      fighter.refillPausedUntil = now + BOOST_REFILL_PAUSE_MS;
      fighter.jumpVelocity = fighter.unit?.jumpVelocity ?? JUMP_INITIAL_VELOCITY;
      fighter.jumpCooldownUntil = now + 250;
    }
    fighter.flightClimb = flying && input.jump && canInputMove && fighter.boost > 0;
    fighter.flightLevel = flying && !fighter.flightClimb && fighter.boost > 0
      && (useSprint || now <= (fighter.stepUntil || 0));
    if (fighter.flightClimb) {
      const climbRate = fighter.unit?.sprintSpeed ?? BOOST_MOVE_SPEED;
      if (fighter.jumpVelocity <= climbRate + 0.01) {
        fighter.boost = Math.max(0, fighter.boost - (fighter.unit?.boostDrain ?? BOOST_DASH_DRAIN_PER_TICK));
        fighter.refillPausedUntil = now + BOOST_REFILL_PAUSE_MS;
      }
    }
  }

  if (input.stepTap && !inStep && canInputMove) {
    let dx = input.moveX;
    let dz = input.moveZ;
    const byStick = Math.hypot(dx, dz) >= 0.2;   // (b1105cx: the stick chose the dodge's line)
    if (Math.hypot(dx, dz) < 0.2) {
      dx = fighter.vel.x;
      dz = fighter.vel.z;
    }
    if (Math.hypot(dx, dz) < 0.2 && aim) { dx = -aim.x; dz = -aim.z; }   // (free pov: a bare dodge backs away from the aim)
    if (Math.hypot(dx, dz) < 0.2 && opp) {
      dx = fighter.pos.x - opp.pos.x;
      dz = fighter.pos.z - opp.pos.z;
    }
    if (tryStartStep(matchState, fighter, dx, dz, now, obstacles)) { action = 'step'; if (byStick) fighter.stepStick = true; }   // (b1105cx: dodge + firing + motion input faces the dodge on every client)
  }

  const fireAt = aim ? aimTargetOf(matchState, fighter, aim) : opp;   // (free pov: the enemy nearest the aim — the shot's intent target)
  if (input.shootTap && (fireAt || aim)) {
    attemptFire(matchState, fighter, fireAt, now, aim);
    if (action === 'idle') action = 'shoot';
  }

  // Continuous-fire MG: spreadCount===1 and not sniper.
  if (input.shootHold && (fireAt || aim) && fighter.unit.spreadCount === 1 && !fighter.unit.sniperCharge) {
    const before = fighter.lastFireAt;
    attemptFire(matchState, fighter, fireAt, now, aim);
    if (fighter.lastFireAt !== before && action === 'idle') action = 'shoot';
  }

  applyMomentum(fighter, { suspend: action === 'step' });
  tickBoost(fighter, now, action, surfaces);
  if (aim) {
    // (free pov, user 2026-10-30: the unit turns to the crosshair while it fires or charges, else faces the way it moves, holding its heading when still)
    const firing = !!(input.shootTap || input.shootHold || fighter.sniperChargeTargetId || fighter.chargedBeamUntil > now);
    if (firing) faceAim(fighter, input.aimYaw || 0); else faceMovement(fighter);
  }
  else if (opp) faceTowards(fighter, opp);
}

// Update lock state on each fighter. Called once per tick after movement.
// Each fighter's redLock is evaluated against its own current targetId, so
// 2v2 fighters with different targets get independent lock states.
export function updateLocks(matchState) {
  for (const f of Object.values(matchState.fighters)) {
    const tgt = f.targetId ? matchState.fighters[f.targetId] : null;
    if (!tgt) { f.redLock = false; continue; }
    // Full 3D distance — mirrors offline updateLocksAndReticle
    // (root.distanceTo). The old XZ-only check kept red-lock ON for a
    // high-altitude Aris hovering over her target, which armed the homing
    // flag offline would never set at that separation.
    const dx = f.pos.x - tgt.pos.x;
    const dy = f.pos.y - tgt.pos.y;
    const dz = f.pos.z - tgt.pos.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    f.redLock = !f.freeAim && dist <= f.unit.lockRange;   // (free pov: no lock — no red lock, no homing)
  }
}

// THE function. One server tick.
//
//   matchState — mutable state object created by createMatchState
//   inputs     — { p1: InputFrame, p2: InputFrame, ... } keyed by fighter id.
//                Use emptyInput() (or omit) for absent players.
//   now        — server-authoritative time in ms (Date.now())
//   dt         — delta time in seconds (typically TICK_RATE_MS / 1000)
//   botIds     — optional Set or Array of fighter ids that are bot-controlled.
//                The caller MUST have run tickBot(matchState, id, now) for
//                each before this call. applyInput is then skipped for bots
//                (it would clobber the velocity tickBot just wrote).
//
// Returns the same matchState (mutated) for chaining.
export function tickMatch(matchState, inputs, now, dt, botIds = null) {
  const botSet = botIds instanceof Set ? botIds : new Set(botIds || []);
  matchState.now = now;
  matchState.events = []; // events are per-tick

  const arena = getArena(matchState.mapKey);
  const fighters = Object.values(matchState.fighters);

  // 1. Per-fighter pre-tick (ammo, spread bloom recovery, sniper charge timer).
  for (const f of fighters) {
    tickAmmo(f, now);
    tickBloom(f, now, dt);
    tickSniperCharge(matchState, f, now, inputs[f.id] ?? null, arena.obstacles);
  }

  // 2. Apply human inputs. Bot fighters skip applyInput (tickBot has already
  //    written their velocity/action for this tick), but they STILL need
  //    applyMomentum + tickBoost — the two end-of-applyInput calls that
  //    integrate momentum into velocity and run the boost gauge. Without
  //    these for bots:
  //      - sprint speed (11.76) is slower than walk (16) because the
  //        `inheritMomentum` write inside tickBot is never paid out — bots
  //        look like they're walking even when their state machine wants
  //        them sprinting.
  //      - boost never drains or regenerates, so bots have effectively
  //        infinite stamina, different from the offline updateEnemy path
  //        which runs updateBoost every tick.
  for (const f of fighters) {
    if (botSet.has(f.id)) {
      // (the ladder, ladder.js: a bot's goal mounts it, and on the ladder its body is the ladder's — no momentum, no gauge)
      if (ladderBotStep(f, f.pos, f.vel, arena.ladders ?? [])) continue;
      // (the transporters, pads.js: a bot's goal starts the charge on its pad, and while it runs the body is the pad's — as a climber's)
      if (padBotStep(f, f.pos, f.vel, arena.pads ?? [], now, fighters, arena.obstacles)) continue;
      applyMomentum(f, { suspend: f.action === 'step' });
      tickBoost(f, now, f.action, arena.surfaces);
      continue;
    }
    applyInput(matchState, f, inputs[f.id] ?? emptyInput(), now, arena.obstacles, arena.surfaces);
  }

  // 3. Soft-collide repulsion across every fighter pair.
  for (let i = 0; i < fighters.length; i += 1) {
    for (let j = i + 1; j < fighters.length; j += 1) {
      if (onLadder(fighters[i]) || onLadder(fighters[j])) continue;   // (a climber is neither pushed nor pushes — ladder.js)
      applyRepulsion(fighters[i], fighters[j], now);
    }
  }

  // 4. Integrate horizontal velocity + jump physics. Track prevPos for the
  //    collision-resolve step.
  const prevPositions = fighters.map((f) => ({
    f,
    pos: { x: f.pos.x, y: f.pos.y, z: f.pos.z }
  }));
  for (const f of fighters) integrateHorizontal(f, dt);

  // 5. Resolve obstacle penetrations — before the vertical step, so the floor is read where the body stands once
  //    the walls have pushed it back, not where it tried to go (b1022x; the offline client's order). The wall each body was pushed out of
  //    (its outward normal, or null) is kept in matchState.walls for the bots'
  //    brains (tickBot hands it over as host.wall): per-tick state like
  //    events, off the fighter, never in a snapshot.
  const walls = matchState.walls ?? (matchState.walls = {});
  for (const { f, pos } of prevPositions) {
    walls[f.id] = onLadder(f) ? null : resolveUnitObstacleCollisions(f, pos, arena.obstacles);   // (the ladder carries its climber through the lip's boxes — ladder.js)
  }
  // THE VOID'S EDGE (physics.js voidUnder, 2026-10-29): a grounded body that stepped off a cellar's floor over nothing —
  // deep under the street, no surface beneath — is held at the edge like a wall holds it: the move undone, the
  // velocity dropped. A body already over a void (it jumped there) moves freely, so it can walk back onto a floor.
  for (const { f, pos } of prevPositions) {
    if (f.airborne || onLadder(f)) continue;
    if (!voidUnder(f.pos.x, f.pos.z, arena.surfaces, f.pos.y - GROUND_BASE_Y)) continue;
    if (voidUnder(pos.x, pos.z, arena.surfaces, pos.y - GROUND_BASE_Y)) continue;
    f.pos.x = pos.x; f.pos.z = pos.z; f.vel.x = 0; f.vel.z = 0; f.momentumVX = 0; f.momentumVZ = 0;
  }
  // (a climber's step is the ladder's — ladder.js ladderTick: the legs and the climb, LADDER_CLIMB_SPEED times dt, no gravity)
  for (const f of fighters) { if (onLadder(f)) ladderTick(f, f.pos, f.vel, arena.ladders ?? [], dt); else integrateVertical(f, arena.surfaces, dt, arena.ceil ?? Infinity); }

  // 6. Tiny-velocity damping (replicates the offline build's "stops below
  //    0.14 vel" behavior).
  for (const f of fighters) dampHorizontal(f, dt);

  // 6.5 The bodies' record for the rounds' lag compensation (history.js):
  //     where everyone stands now that everyone has moved. (THE SHIELD, shield.js: a shield bearer's heading, motion and box
  //     first, so the record carries this tick's box.)
  trackShields(matchState, now, dt, arena.ladders ?? []);
  recordBodies(matchState, now);

  // 7. Lock state.
  updateLocks(matchState);

  // 8. Projectiles tick last so they react to the new fighter positions.
  tickProjectiles(matchState, dt, now, arena.obstacles, arena.surfaces);

  // 9. Beams (Kei 照射ビーム) — one-hit damage volumes, same post-movement timing.
  tickBeams(matchState, now);

  // 10. Kei full-charge sweep channels — steer + one-hit damage + projectile
  //     deletion for any fighter mid-channel (lock handled in applyInput/tickBot).
  tickChargedBeams(matchState, inputs, botSet, now, dt, arena.obstacles);

  // 11. THE SKILL (b1105od, skill.js): a skill whose magazine is spent, or whose unit is down, ends this tick.
  tickSkills(matchState);

  matchState.tick += 1;
  return matchState;
}
