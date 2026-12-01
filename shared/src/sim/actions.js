// Per-fighter action logic: ammo/reload tick, sniper charge, fire gating,
// step (dodge), jump, dash defense, evasion. Pure-JS port of tickAmmo,
// attemptFire, tickSniperCharge, clearIncomingHoming, triggerEnemyEvasion,
// and the step/jump bookkeeping from updatePlayer in main.js.

import {
  STEP_DISTANCE,
  STEP_SWEEP_MAX,
  STEP_DURATION_MS,
  STEP_COOLDOWN_MS,
  STEP_BOOST_COST,
  STEP_HOMING_CUT_MS,
  JUMP_BOOST_COST,
  JUMP_INITIAL_VELOCITY,
  JUMP_HOVER_MS,
  JUMP_COOLDOWN_MS,
  ANTI_MELEE_WINDOW_MS,
  MOMENTUM_STANDARD,
  GROUND_BASE_Y,
  SNIPER_CANCEL_BOOST_COST,
  SNIPER_CANCEL_MIN_CHARGE_MS,
  BOOST_REFILL_PAUSE_MS
} from './constants.js';
import { spawnProjectiles, spawnBeam, startChargedBeam } from './projectiles.js';
import { unitOverlapsObstacle } from './physics.js';
import { inheritMomentum } from './movement.js';
import { bloomAfterTime } from './bloom.js';
import { aimDirOf } from './math.js';
import { aimTargetOf } from './aim.js';

// The reload hold (user 2026-10-23, Kurumi's UMP45): a unit whose data says `reloadHolds` stands while its magazine is being
// changed — the walk and the sprint are refused, the dodge and the jump are not. A rule from data, one call for the player's
// input (tick.js applyInput, the client's updatePlayer) and for the bots (ai.js, the client's updateEnemy). `unit` is passed
// apart from the fighter because the client's own state objects carry no unit.
export function reloadHolds(unit, fighter, now) { return !!unit?.reloadHolds && (fighter.reloadingUntil ?? 0) > now; }

// Reload ticking. Mirrors tickAmmo.
export function tickAmmo(fighter, now) {
  const u = fighter.unit;
  if (u.magCapacity == null) return;
  if (fighter.ammo >= u.magCapacity) {
    fighter.reloadingUntil = 0;
    fighter.reloadTickStartAt = 0;
    return;
  }
  if (u.autoReload) {
    if (!fighter.reloadTickStartAt) fighter.reloadTickStartAt = now;
    while (now - fighter.reloadTickStartAt >= u.reloadMs && fighter.ammo < u.magCapacity) {
      fighter.ammo += 1;
      fighter.reloadTickStartAt += u.reloadMs;
    }
    if (fighter.ammo >= u.magCapacity) fighter.reloadTickStartAt = 0;
  } else if (fighter.ammo === 0) {
    if (!fighter.reloadingUntil) fighter.reloadingUntil = now + u.reloadMs;
    if (now >= fighter.reloadingUntil) {
      fighter.ammo = u.magCapacity;
      fighter.reloadingUntil = 0;
    }
  }
}

// Spread bloom recovery — runs every tick before inputs (bloom.js). Mirrors
// the offline client's tickBloomOffline.
export function tickBloom(fighter, now, dt) {
  if (!(fighter.bloom > 0)) return;
  // The recovery delay counts from the last shot, standing or moving (b1105fx, user 2026-11-11: "Make bloom take effect in any firing condition";
  // a fighter standing still recovered with no delay, even while firing, until then).
  fighter.bloom = bloomAfterTime(fighter.unit, fighter.bloom, now - fighter.lastFireAt, dt);
}

// Mirrors attemptFire. Returns true if a shot was fired or charge initiated.
// `aim` (free pov, user 2026-10-30): the shot direction from the muzzle; the rounds fly it instead of the line to the
// target, which is then only the shot's intent target (aim.js) — the sniper's charge is marked with it, the rounds carry
// it. Null = the classic aimed shot.
export function attemptFire(matchState, owner, target, now, aim = null) {
  if (owner.ladder != null) return false;   // (no shot from a ladder — ladder.js; the client hides the button, user 2026-11-05)
  if (owner.padCharge != null) return false;   // (no shot while a transporter's charge runs — pads.js, b1105fk)
  // Defensive re-target — if our caller handed us a dead target, swap it
  // for any live enemy on the opposite team. applyInput's auto-fallback
  // already does this for the human path, but a bot path or a continuous-
  // fire tick that gets in before the next applyInput would otherwise spawn
  // a bullet aimed at the corpse. Also update owner.targetId so subsequent
  // ticks (and the client's snapshot mirror) pick up the swap.
  if (target && target.hp <= 0) {
    const live = Object.values(matchState.fighters).find((f) => f.team !== owner.team && f.hp > 0);
    if (!live) return false;
    target = live;
    owner.targetId = live.id;
  }
  if (!target) return false;   // (a free-aim shot with no living enemy: nothing to mark, nothing to fight)
  const u = owner.unit;
  if (u.sniperCharge) {
    if (owner.airborne) return false;
    if (owner.sniperChargeTargetId) return false;
    if (u.magCapacity != null && owner.ammo <= 0) return false;
    if (now - owner.lastFireAt < u.fireCooldownMs) return false;
    const chargeMs = u.chargeMs ?? 1000;
    owner.sniperChargeUntil = now + chargeMs;
    owner.sniperChargeStartAt = now;
    // Default glint confirmation = charge start (offline renders the glint the
    // same frame; bot defenders "see" server-side instantly). The server
    // overrides this for HUMAN online defenders (pessimistic cap, improved by
    // the client's glint ack).
    owner.sniperGlintAt = now;
    owner.sniperChargeTargetId = target.id;
    owner.vel.x = 0;
    owner.vel.z = 0;
    owner.momentumVX = 0;
    owner.momentumVZ = 0;
    matchState.events.push({ type: 'sniper-charge-start', ownerId: owner.id });
    return true;
  }
  return _spawnNonCharge(matchState, owner, target, now, aim);
}

function _spawnNonCharge(matchState, owner, target, now, aim = null) {
  const u = owner.unit;
  if (u.magCapacity != null && owner.ammo <= 0) return false;
  if (now - owner.lastFireAt < u.fireCooldownMs) return false;
  owner.lastFireAt = now;
  if (u.magCapacity != null) owner.ammo -= 1;
  spawnProjectiles(matchState, owner, target, aim);
  return true;
}

// Mirrors tickSniperCharge. Resolves the snap shot once the charge timer
// elapses; emits a 'sniper-fired' event if the target became invalid mid-charge.
// `input` is the sniper's input frame this tick — when its boost is held with
// enough boost gauge, the forced-standing charge cancels and the projectile
// fires immediately at the cost of SNIPER_CANCEL_BOOST_COST. The cancel only
// registers once the charge is SNIPER_CANCEL_MIN_CHARGE_MS old, so a pre-held
// sprint releases the shot at the floor instead of the next tick — the target
// always gets a fixed glint-to-bullet window. Gating registration (rather than
// deferring the fire) also means the boost cost is paid exactly once, on the
// tick the shot actually releases.
export function tickSniperCharge(matchState, fighter, now, input = null, obstacles = null) {
  if (!fighter.sniperChargeTargetId) return;

  const sprintHeld = !!(input && (input.boost || input.sprintLocked));
  const chargeStartAt = fighter.sniperChargeUntil - (fighter.unit.chargeMs ?? 1000);
  // Floating unlock: the fastest release counts from the DEFENDER's confirmed
  // glint (sniperGlintAt), not the attacker's press. Offline/bot defenders
  // confirm at charge start, so the fallback keeps behavior identical there.
  const unlockAt = (fighter.sniperGlintAt || chargeStartAt) + (fighter.unit.sniperFloorMs ?? SNIPER_CANCEL_MIN_CHARGE_MS);   // (THE SKILL, b1105od: 0 while a sniper's is on — skill.js)
  const cancelled = sprintHeld
    && now >= unlockAt
    && now < fighter.sniperChargeUntil
    && fighter.boost >= SNIPER_CANCEL_BOOST_COST;
  if (cancelled) {
    fighter.boost = Math.max(0, fighter.boost - SNIPER_CANCEL_BOOST_COST);
    fighter.refillPausedUntil = now + BOOST_REFILL_PAUSE_MS;
    fighter.sniperChargeUntil = now;
    matchState.events.push({ type: 'sniper-charge-cancel', ownerId: fighter.id });
  }
  // A SCHEDULED release (bot floor-snaps / random-window releases) landing
  // before the unlock slides to it. Full natural charges are never affected:
  // chargeMs (1000) always exceeds the worst-case unlock (cap 200 + 500).
  if (!cancelled && now >= fighter.sniperChargeUntil && now < unlockAt) {
    fighter.sniperChargeUntil = unlockAt;
  }

  if (now < fighter.sniperChargeUntil) {
    fighter.vel.x = 0;
    fighter.vel.z = 0;
    fighter.momentumVX = 0;
    fighter.momentumVZ = 0;
    return;
  }
  const targetId = fighter.sniperChargeTargetId;
  fighter.sniperChargeTargetId = null;
  fighter.sniperChargeUntil = 0;
  if (fighter.hp <= 0) return;
  let target = matchState.fighters[targetId];
  // FREE POV (user 2026-10-30): the charge was aimed by the crosshair and so is the shot — the aim of THIS frame (the
  // player kept aiming through the charge); the marked target is only the round's bookkeeping, re-picked if it died.
  const aim = fighter.freeAim && input ? aimDirOf(input.aimYaw || 0, input.aimPitch || 0) : null;
  if (aim && (!target || target.hp <= 0)) target = aimTargetOf(matchState, fighter, aim);
  if (!target || target.hp <= 0) return;
  // Sniper fires using the same ammo/cooldown gates as a regular shot.
  fighter.lastFireAt = now;
  if (fighter.unit.magCapacity != null) fighter.ammo -= 1;
  if (fighter.unit.beam) {
    const chargeMs = fighter.unit.chargeMs ?? 1000;
    // Sprint-cancel always → quick beam (a late cancel would otherwise start a
    // channel that the still-held sprint kills on frame 1); full natural charge
    // → the sweep channel.
    if (!cancelled && now - fighter.sniperChargeStartAt >= chargeMs - 50) startChargedBeam(matchState, fighter, target, now, aim);
    else spawnBeam(matchState, fighter, target, now, obstacles, aim);
  } else {
    spawnProjectiles(matchState, fighter, target, aim);
  }
  matchState.events.push({ type: 'sniper-charge-fire', ownerId: fighter.id });
}

// On step, cut homing on incoming projectiles and refresh the evade window.
export function clearIncomingHoming(matchState, fighter, now) {
  fighter.evadeHomingUntil = now + STEP_HOMING_CUT_MS;
  for (let i = 0; i < matchState.projectiles.length; i += 1) {
    const p = matchState.projectiles[i];
    if (p.targetId !== fighter.id) continue;
    p.homing = false;
    p.homingLost = true;
  }
}

// Try to start a step (dodge). Returns true if step started.
// Every step stat is per-unit tunable (unit.stepBoostCost / stepDurationMs /
// stepCooldownMs / stepDistance), falling back to the STEP_* globals — same
// pattern as the jump family. stepDurationMs doubles as the i-frame window
// (hit tests read stepUntil), so tuning it is a balance lever, not just feel.
export function tryStartStep(matchState, fighter, dirX, dirZ, now, obstacles) {
  const u = fighter.unit;
  if (fighter.ladder != null) return false;   // (no dodge from a ladder — ladder.js)
  if (fighter.padCharge != null) return false;   // (nor while a transporter's charge runs — pads.js)
  if (now < fighter.stepCooldownUntil) return false;
  if (fighter.boost < (u?.stepBoostCost ?? STEP_BOOST_COST)) return false;

  let dx = dirX;
  let dz = dirZ;
  let len = Math.sqrt(dx * dx + dz * dz);
  if (len < 0.03) {
    // Fall back to current velocity, then arbitrary forward.
    dx = fighter.vel.x;
    dz = fighter.vel.z;
    len = Math.sqrt(dx * dx + dz * dz);
  }
  if (len < 0.03) {
    dx = 1; dz = 0; len = 1;
  }
  dx /= len; dz /= len;

  fighter.stepStartAt = now;
  fighter.stepUntil = now + (u?.stepDurationMs ?? STEP_DURATION_MS);
  fighter.stepStick = undefined;   // (b1105cx: a bot's dodge, or one with no stick; applyInput marks the player's stick dodge)
  fighter.stepCooldownUntil = now + (u?.stepCooldownMs ?? STEP_COOLDOWN_MS);
  fighter.stepFromX = fighter.pos.x;
  fighter.stepFromZ = fighter.pos.z;
  const stepDist = u?.stepDistance ?? STEP_DISTANCE;
  fighter.stepToX = fighter.stepFromX + dx * stepDist;
  fighter.stepToZ = fighter.stepFromZ + dz * stepDist;
  fighter.queuedMomentumVX = fighter.momentumVX * 0.65 + fighter.vel.x * 0.35;
  fighter.queuedMomentumVZ = fighter.momentumVZ * 0.65 + fighter.vel.z * 0.35;
  fighter.momentumVX = 0;
  fighter.momentumVZ = 0;
  fighter.boost = Math.max(0, fighter.boost - (u?.stepBoostCost ?? STEP_BOOST_COST));
  fighter.refillPausedUntil = now + BOOST_REFILL_PAUSE_MS;
  clearIncomingHoming(matchState, fighter, now);
  return true;
}

// THE DODGE'S WAY TRIED PIECE BY PIECE (b1105mb; user 2026-11-28: "Implement 1.5 times dodge distance without causing go through walls/objects
// issue"). A dodge puts its body along a line by the clock: where it should be now. Until b1105mb that one point alone was tried against the
// walls, so a step of the clock longer than a tick — the offline page's stalled frame, the server's late tick — could set the body down on
// the far side of a wall it never touched: Plain Field's 4 u of wall after a stall of 230 ms at the old 9.2, and after 140 ms at 13.8, a
// fifth of the dodges straight at it at 200 ms (measured before the build). Now the WAY from where the body stands to that point is tried
// every STEP_SWEEP_MAX at the most, and the body stops at the last free point before the first that lies in an obstacle. A body is 2.3 wide
// and a piece 0.75 at the most, so no wall and no object, however thin, lies between two tries. Where the clock is steady a tick's piece is
// 0.736 — ONE try a tick, on the very point the old rule tried: the same answers and the same cost as before.
// `overlaps(x, y, z, arg)` is the caller's own test of a body against the obstacles — the sim's unitOverlapsObstacle with its obstacle list as
// `arg`; the offline client's own, which takes none. Returns true when the whole way is free; `out` holds the farthest free point either way
// (the start when the first piece is already blocked).
const SWEEP_PIECES_MAX = 64;   // (a way longer than 48 u is no dodge: its pieces are let grow sooner than its tests)
export function sweepStep(x0, z0, x1, z1, y, overlaps, arg, out) {
  const dx = x1 - x0, dz = z1 - z0, dist = Math.sqrt(dx * dx + dz * dz);
  const n = dist > STEP_SWEEP_MAX ? Math.min(SWEEP_PIECES_MAX, Math.ceil(dist / STEP_SWEEP_MAX)) : 1;
  out.x = x0; out.z = z0;
  for (let k = 1; k <= n; k += 1) {
    const x = k === n ? x1 : x0 + (dx * k) / n, z = k === n ? z1 : z0 + (dz * k) / n;
    if (overlaps(x, y, z, arg)) return false;
    out.x = x; out.z = z;
  }
  return true;
}
const _stepAt = { x: 0, z: 0 };

// THE PLAYER'S DODGE AT AN OBJECT (b1105mw; user 2026-11-30: "Currently the dodge will stop the movement when it hits objects ... i want it
// fully maneuverable during that dodge duration even it hits objects. Without making online games more lag.", then of the two ways
// assessed, "Option A. Player only."). Until b1105mw a dodge whose way met an object (sweepStep false) was laid down at the last free
// point and its line collapsed there: the body stood the rest of the 0.3 s, a graze as much as a head-on blow, and the stick had nothing
// left to turn (steerStep, below). That stop was b1105mb's guard against passing through walls, and the guard is kept: every move below
// is still tried piece by piece. What changed, for a PLAYER's dodge (tickStep's `slides`, which applyInput alone passes):
//   slideStep  from the last free point, the rest of this tick's way along each axis alone, the larger part first (the boxes are upright
//              and square to the axes): the part along the object's face goes on, the part into it stays — a dodge sent at a wall at an
//              angle runs along the wall; one sent straight at it stands at the wall, as before
//   relayStep  the line laid again through the body's place at this tick's fraction, its direction and its length kept, so the next
//              tick's point is on from where the body is, the stick can still turn the way ahead (steerStep), and the dodge runs its
//              whole time: its 0.3 s, its speed, its 13.8 at the most, its i-frames and its cooldown are what they were
// A bot's dodge keeps the stop: the bots' host (ai.js tickBot) calls tickStep without `slides`, and so does the offline page's
// botTickStep. Why (measured before the build, bot pools on the random map list): in Duel the bots were neither stronger nor weaker with
// the slide (1v1, team A sliding against team B stopping, 900 matches: 49.9% ±3.3), but in Sudden Death the Sudden Death brain, tuned on
// the stop, fell into a loop on Compound — a bot dodging off the same raised spot every 2 s for the whole match, nobody hit — so matches
// that ran to the 120 s cap went from 6 to 12 of 300 (1v1) and from 1 to 4 of 120 (2v2), a storey lost after a dodge grew on Compound and
// Dust, and a Sudden Death 1v1 tick cost 805 to 1,061 us on average. Giving the bots the slide means mending that loop first (README,
// b1105mw).
// (x0, z0): the last free point; (x1, z1): the point this tick's way was for; y, overlaps, arg: as sweepStep's. `out`: where the body
// ends (x0, z0 when both parts are blocked).
const _slideA = { x: 0, z: 0 };
export function slideStep(x0, z0, x1, z1, y, overlaps, arg, out) {
  const rx = x1 - x0, rz = z1 - z0;
  _slideA.x = x0; _slideA.z = z0;
  if (Math.abs(rx) >= Math.abs(rz)) {
    if (rx !== 0) sweepStep(x0, z0, x0 + rx, z0, y, overlaps, arg, _slideA);
    out.x = _slideA.x; out.z = _slideA.z;
    if (rz !== 0) sweepStep(_slideA.x, _slideA.z, _slideA.x, _slideA.z + rz, y, overlaps, arg, out);
  } else {
    if (rz !== 0) sweepStep(x0, z0, x0, z0 + rz, y, overlaps, arg, _slideA);
    out.x = _slideA.x; out.z = _slideA.z;
    if (rx !== 0) sweepStep(_slideA.x, _slideA.z, _slideA.x + rx, _slideA.z, y, overlaps, arg, out);
  }
  return out;
}
// The dodge's line through the body's place (px, pz) at the fraction t of its time: the part behind and the part ahead, as long as the
// line's own length says, along its own direction. A line with no length (none is made: every dodge starts its 13.8) is left as it is.
export function relayStep(st, px, pz, t) {
  const lx = st.stepToX - st.stepFromX, lz = st.stepToZ - st.stepFromZ, len = Math.sqrt(lx * lx + lz * lz);
  if (len < 1e-6) return;
  const ux = lx / len, uz = lz / len;
  st.stepFromX = px - ux * len * t; st.stepFromZ = pz - uz * len * t;
  st.stepToX = px + ux * len * (1 - t); st.stepToZ = pz + uz * len * (1 - t);
}

// THE DODGE GUIDED (b1105ms; user 2026-11-29: "i want to make the dodge direction can be guided by movement input during the dodge").
// A dodge is a line the body is put along by the clock (tickStep, below): its `from`, its `to`, and the fraction of the dodge's time
// gone by. While it runs the stick turns that line about the body: the part behind the body (from the line's start to where the
// body stands) and the part ahead keep their lengths and are laid along the stick's direction through the body's place. So the
// clock's fraction still names the place the body stands at, the way ahead is as long as it was, and the dodge's time, speed and
// length, its cooldown and its i-frames are what they were — only where it heads changes, on every tick the stick says so, with
// no limit on the turn. The stick along the line already (within a quarter of a degree) changes nothing: a dodge held one way is
// the line it was, to the last bit. A player's dodge that meets an object keeps its line since b1105mw (THE PLAYER'S DODGE AT AN
// OBJECT, above), so the stick turns it there too; the turned way is tried against the walls piece by piece like any other (tickStep,
// sweepStep). (A bot's dodge an object stopped has a line of one point, and no bot's dodge is guided.)
// (px, pz): where the body stands; (dx, dz): the stick's direction, a unit vector. Returns true when the line turned. A player's
// input alone comes here (tick.js applyInput, and the offline page's updatePlayer): a bot's dodge is the line its brain chose.
const STEP_STEER_SAME = 0.99999;   // (the cosine of a quarter of a degree)
export function steerStep(st, px, pz, dx, dz) {
  const bx = st.stepToX - px, bz = st.stepToZ - pz;
  const ahead = Math.sqrt(bx * bx + bz * bz);
  if (ahead < 1e-6) return false;
  if (bx * dx + bz * dz >= ahead * STEP_STEER_SAME) return false;
  const ax = px - st.stepFromX, az = pz - st.stepFromZ;
  const behind = Math.sqrt(ax * ax + az * az);
  st.stepFromX = px - dx * behind; st.stepFromZ = pz - dz * behind;
  st.stepToX = px + dx * ahead; st.stepToZ = pz + dz * ahead;
  return true;
}

// Each tick while a step is active, lerp the fighter along the step path.
// Returns true if step is still running, false if it ended this call.
// `slides`: a player's dodge (tick.js applyInput) — at an object it slides along and keeps its line (THE PLAYER'S DODGE AT AN OBJECT,
// above); a bot's (ai.js tickBot's host) stops there, as every dodge did until b1105mw.
export function tickStep(fighter, now, obstacles, slides = false) {
  if (fighter.stepUntil <= 0 || now > fighter.stepUntil) {
    if (fighter.stepUntil > 0) {
      // Step just ended — apply queued momentum.
      fighter.stepUntil = 0;
      fighter.stepStick = undefined;   // (b1105cx: out of the snapshot again)
      fighter.momentumVX += fighter.queuedMomentumVX;
      fighter.momentumVZ += fighter.queuedMomentumVZ;
      fighter.queuedMomentumVX = 0;
      fighter.queuedMomentumVZ = 0;
      // (b1105mv, the data the server sends: the dodge's line and its start are read only while the dodge runs — this tick's lerp,
      //  the shield's and the model's heading — so once it is over they go back to 0, and every snapshot after carries "0" for them
      //  where it carried their last values, some 80 bytes a fighter that has dodged; the bots' defense dodge would have made that
      //  every bot. The cooldown stays: the press's gate and the HUD's ring read it.)
      fighter.stepFromX = 0; fighter.stepFromZ = 0; fighter.stepToX = 0; fighter.stepToZ = 0; fighter.stepStartAt = 0;
    }
    return false;
  }
  const span = Math.max(1, fighter.stepUntil - fighter.stepStartAt);
  const t = Math.max(0, Math.min(1, (now - fighter.stepStartAt) / span));
  const targetX = fighter.stepFromX + (fighter.stepToX - fighter.stepFromX) * t;
  const targetZ = fighter.stepFromZ + (fighter.stepToZ - fighter.stepFromZ) * t;
  // Bonk: a point of the way to the next lerp point lands inside an obstacle (sweepStep, above: the way is tried piece by piece since
  // b1105mb — on a steady clock the one piece is that point itself). A player's dodge slides on along the object from the last free spot
  // and keeps its line (slideStep, relayStep: b1105mw). A bot's halts there for the rest of the step — the lerp path collapsed to that
  // spot, so a later point on the FAR side of a thin wall can't tunnel the unit through. Either way the step is NOT ended early, so the
  // animation + i-frames run the full duration.
  if (sweepStep(fighter.pos.x, fighter.pos.z, targetX, targetZ, fighter.pos.y, unitOverlapsObstacle, obstacles, _stepAt)) {
    fighter.pos.x = targetX;
    fighter.pos.z = targetZ;
  } else if (slides) {
    slideStep(_stepAt.x, _stepAt.z, targetX, targetZ, fighter.pos.y, unitOverlapsObstacle, obstacles, _stepAt);
    fighter.pos.x = _stepAt.x; fighter.pos.z = _stepAt.z;
    relayStep(fighter, fighter.pos.x, fighter.pos.z, t);
  } else {
    fighter.pos.x = _stepAt.x; fighter.pos.z = _stepAt.z;
    fighter.stepFromX = fighter.pos.x; fighter.stepToX = fighter.pos.x;
    fighter.stepFromZ = fighter.pos.z; fighter.stepToZ = fighter.pos.z;
  }
  fighter.vel.x = 0;
  fighter.vel.z = 0;
  fighter.action = 'step';
  return true;
}

// Try to start a jump. Returns true if jump started.
//
// Per-unit jump tunables — fall back to globals if a unit doesn't override.
// v0 sets peak height (≈ v² / (2·|gravity|)); hover holds the apex;
// cooldown gates the next jump; boostCost gates entry.
// `carry`: the velocity the jump banks 0.7 of — the velocity the body had as the tick began (user 2026-11-04, "make player unit aligned with BOT"): the bot's brain jumps before its dispatch sets the tick's velocity, so it carried its last tick's speed, sprint momentum and all; a player's input had set this tick's velocity first, so a player's jump carried the bare input speed. Default the body's velocity as it stands
// (the bot's case); applyInput passes the one it had before this tick's input.
export function tryStartJump(fighter, now, carry = fighter.vel) {
  const jumpBoostCost = fighter.unit?.jumpBoostCost ?? JUMP_BOOST_COST;
  const jumpVelocity = fighter.unit?.jumpVelocity ?? JUMP_INITIAL_VELOCITY;
  const jumpHoverMs = fighter.unit?.jumpHoverMs ?? JUMP_HOVER_MS;
  const jumpCooldownMs = fighter.unit?.jumpCooldownMs ?? JUMP_COOLDOWN_MS;
  if (fighter.ladder != null) return false;   // (on a ladder the jump button lets go — ladder.js, applyInput; never a jump)
  if (fighter.padCharge != null) return false;   // (on a transporter the jump button holds the charge — pads.js; never a jump)
  if (now < fighter.jumpCooldownUntil) return false;
  if (fighter.boost < jumpBoostCost) return false;
  if (!fighter.grounded && fighter.pos.y > GROUND_BASE_Y + 0.15) return false;
  fighter.boost = Math.max(0, fighter.boost - jumpBoostCost);
  fighter.refillPausedUntil = now + BOOST_REFILL_PAUSE_MS;
  fighter.jumpVelocity = jumpVelocity;
  fighter.airborne = true;
  fighter.hoverUntil = now + jumpHoverMs;
  // Zero-cooldown units (Aris): floor the effective cooldown — 250 ms for
  // players (stops the same press re-triggering next tick) and 1.5 s for
  // bot-controlled fighters (the perch reflex would bunny-hop otherwise;
  // bots have no flight AI and play her grounded). Units with real
  // cooldowns are unaffected (their own value wins the max).
  fighter.jumpCooldownUntil = now + Math.max(jumpCooldownMs, fighter.botControlled ? 1500 : 250);
  inheritMomentum(fighter, 70, carry);
  return true;
}

export function startDash(fighter, now) {
  fighter.antiMeleeUntil = now + ANTI_MELEE_WINDOW_MS;
  inheritMomentum(fighter, MOMENTUM_STANDARD * 1.5);
}
