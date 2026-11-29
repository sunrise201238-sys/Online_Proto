// Boost gauge, momentum, jump physics, integration. Pure-JS port of the
// pieces of updateBoost / updatePlayer / updateTransforms in main.js that
// don't involve input or rendering.

import {
  BOOST_CAP,
  BOOST_MOVE_SPEED,
  BOOST_DASH_DRAIN_PER_TICK,
  BOOST_REGEN_PER_TICK,
  BOOST_REFILL_PAUSE_MS,
  BOOST_EMPTY_RECOVER_MS,
  GRAVITY_Y,
  MOMENTUM_STANDARD,
  REPULSION_RANGE,
  REPULSION_FORCE,
  REPULSION_DECAY_MS,
  GROUND_BASE_Y,
  DEFAULT_BOOST_SCALE,
  PT
} from './constants.js';
import { getGroundLevelY, voidUnder } from './physics.js';
import { vec3Length2D } from './math.js';

// Boost regen / drain. Mirrors updateBoost. The action string drives whether
// boost is consumed (dash) or regenerated.
export function tickBoost(fighter, now, action, surfaces = []) {
  const groundY = getGroundLevelY(fighter, surfaces) + 0.1;
  const grounded = fighter.grounded || fighter.pos.y <= groundY;

  if (now < fighter.overheatedUntil) {
    fighter.action = 'hard-landing';
    fighter.vel.x = 0;
    fighter.vel.z = 0;
    return;
  }

  fighter.action = action;
  const consume = action === 'dash';
  // Per-unit drain / regen / cap with global-default fallbacks. Lets a
  // character spec independently tune its boost economy.
  const drain = fighter.unit?.boostDrain ?? BOOST_DASH_DRAIN_PER_TICK;
  const kBoost = fighter.boostScale ?? DEFAULT_BOOST_SCALE;   // (the map's boost scale, constants.js boostScaleOf via state.js createFighter: District and Compound 5)
  const regen = (fighter.unit?.boostRegen ?? BOOST_REGEN_PER_TICK) * kBoost;
  const cap = (fighter.unit?.boostCap ?? BOOST_CAP) * kBoost;
  if (PT.infiniteBoost) {
    fighter.boost = cap;   // (THE GAUGE HELD FULL, constants.js PT.infiniteBoost: whatever this tick spent — a sprint tick, a dodge, a jump, the sniper's early shot — is back before anything reads the gauge again)
  } else if (consume) {
    fighter.boost = Math.max(0, fighter.boost - drain);
    fighter.refillPausedUntil = now + BOOST_REFILL_PAUSE_MS;
  } else if (grounded && now >= fighter.refillPausedUntil) {
    fighter.boost = Math.min(cap, fighter.boost + regen);
  }

  if (fighter.boost <= 0) {
    if (fighter.emptyRecoverUntil <= now) fighter.emptyRecoverUntil = now + BOOST_EMPTY_RECOVER_MS;
    fighter.overheatedUntil = now;
    fighter.action = 'idle';
  }
}

// Snapshot the velocity magnitude as future momentum (e.g. when initiating
// a dash, the dash's residual momentum is based on current velocity).
// `from`: the velocity to bank from, the body's own by default (a jump passes the one the tick began with, actions.js tryStartJump).
export function inheritMomentum(fighter, momentumValue = MOMENTUM_STANDARD, from = fighter.vel) {
  const factor = momentumValue / MOMENTUM_STANDARD;
  fighter.momentumVX = from.x * factor;
  fighter.momentumVZ = from.z * factor;
}

// The hit-stun's move-scale on a body at `now` (the stun projectiles.js applyHitStun lands) — the running stun's, else 1: what
// its walk and sprint run at. A bot reads it twice a tick where a player's applyInput reads it once: the brain banks a
// sprint's momentum at it (nbrain.js) and botBodyRules (ai.js) slows the velocity by it, so a stunned bot walks and sprints at
// the scale as a stunned player does (user 2026-11-04). Here, a leaf of the sim, so the brain imports it without a cycle.
export function hitStunMoveScale(body, now) { return now < body.hitStunUntil ? body.hitStunScale : 1; }

// Add residual momentum on top of velocity, decay it. Mirrors applyMomentum.
export function applyMomentum(fighter, { suspend = false } = {}) {
  if (suspend) return;
  fighter.vel.x += fighter.momentumVX;
  fighter.vel.z += fighter.momentumVZ;
  fighter.momentumVX *= fighter.momentumDecay;
  fighter.momentumVZ *= fighter.momentumDecay;
  if (Math.abs(fighter.momentumVX) < 0.02) fighter.momentumVX = 0;
  if (Math.abs(fighter.momentumVZ) < 0.02) fighter.momentumVZ = 0;
}

// Soft push between two fighters when they're stacking. Mirrors applyRepulsion.
export function applyRepulsion(p1, p2, now) {
  const dx = p1.pos.x - p2.pos.x;
  const dz = p1.pos.z - p2.pos.z;
  const dist = Math.sqrt(dx * dx + dz * dz);
  if (dist >= REPULSION_RANGE) return;
  const nx = dist > 1e-6 ? dx / dist : 1;
  const nz = dist > 1e-6 ? dz / dist : 0;
  const force = (REPULSION_RANGE - dist) * REPULSION_FORCE;
  p1.vel.x += nx * force * 0.04;
  p1.vel.z += nz * force * 0.04;
  p2.vel.x -= nx * force * 0.04;
  p2.vel.z -= nz * force * 0.04;
  p1.stackUntil = now + REPULSION_DECAY_MS;
  p2.stackUntil = now + REPULSION_DECAY_MS;
}

// Integrate horizontal velocity (vx, vz) and explicit vertical jump physics.
// Replaces world.step from cannon-es. Pure: only modifies fighter.pos and
// the airborne / jumpVelocity / grounded flags.
export function integrateFighter(fighter, surfaces, dt, ceil = Infinity) {
  integrateHorizontal(fighter, dt);
  integrateVertical(fighter, surfaces, dt, ceil);
}
// The two halves, for the tick to run the walls' push-out between them: the floor is read where the body stands once
// the walls have pushed it back, not where it tried to go (a body walking into the wall at a roof's edge found no
// floor under that spot, fell a hair each tick while the wall held it at the edge, and sank through the roof; the
// offline client has always read it in this order, b1022x).
export function integrateHorizontal(fighter, dt) {
  // Horizontal — straight Euler integration.
  fighter.pos.x += fighter.vel.x * dt;
  fighter.pos.z += fighter.vel.z * dt;
}
export function integrateVertical(fighter, surfaces, dt, ceil = Infinity) {
  // Vertical — explicit jump arc. Cannon was being used purely as a y
  // integrator with -80.19 gravity in the offline build; we replicate that
  // behavior here without it.
  // (THE VOID'S EDGE, physics.js voidUnder: over a void — deep under the street with no surface beneath — the ground is
  //  the floor the body left, not the street 26 m up; a body in the air there lands back on its own level)
  const groundY = (fighter.floorY != null && voidUnder(fighter.pos.x, fighter.pos.z, surfaces, fighter.pos.y - GROUND_BASE_Y)) ? fighter.floorY : getGroundLevelY(fighter, surfaces);

  if (fighter.airborne) {
    if (fighter.flightClimb) {
      // FLIGHT (Aris): pop-then-climb — gravity erodes the jump impulse
      // down to the sprint-speed sustained climb and the thruster holds it
      // there, never below. Mirrors offline updateTransforms.
      fighter.jumpVelocity = Math.max(
        fighter.unit?.sprintSpeed ?? BOOST_MOVE_SPEED,
        fighter.jumpVelocity + GRAVITY_Y * dt
      );
    } else if (fighter.flightLevel) {
      // FLIGHT (Aris): level flight — air-sprint / air-dodge hold altitude.
      fighter.jumpVelocity = 0;
    } else {
      // (b1105mr: a stretched jump — Aris's, on a player's inputs — falls under gravity divided by its stretch: the same take-off
      //  speed, so the arc is that many times as high and as long in time; state.js jumpStretch, unset for every other body in the air)
      fighter.jumpVelocity += GRAVITY_Y / (fighter.jumpStretch || 1) * dt;
    }
    fighter.pos.y += fighter.jumpVelocity * dt;
    // The map's ceiling (a modelled map's `ceil`, units over the street): a body's feet never rise above it — the jump
    // stops there, Aris's climb holds there — so nothing lands on or crosses a wall taller than the ceiling (b1022b).
    if (fighter.pos.y > GROUND_BASE_Y + ceil) { fighter.pos.y = GROUND_BASE_Y + ceil; if (fighter.jumpVelocity > 0) fighter.jumpVelocity = 0; }
    if (fighter.pos.y <= groundY && fighter.jumpVelocity <= 0) {
      fighter.pos.y = groundY;
      fighter.vel.y = 0;
      fighter.airborne = false;
      fighter.jumpStretch = undefined;   // (the jump is over, and its stretch with it — state.js: undefined, so no snapshot carries it)
      fighter.jumpVelocity = 0;   // (a landing, on whatever it is: the momentum carries on, the input is read at once — the landing plant is gone, b1105jh)
    }
  } else if (fighter.pos.y > groundY + 0.6) {
    fighter.airborne = true;
    fighter.jumpVelocity = 0;
  } else {
    fighter.pos.y = groundY;
    fighter.vel.y = 0;
  }
  if (!fighter.airborne) fighter.floorY = groundY;   // (the floor it stands on: the void's edge above reads it, and the transporters' bots)
  fighter.grounded = !fighter.airborne;
}

// Decay tiny velocity remnants so fighters come to rest after input release.
// (cannon-es had linearDamping = 0.24 doing this; we approximate.)
export function dampHorizontal(fighter, dt) {
  // Drag factor per second; (1 - 0.24)^60 ≈ 1.5e-7 over 1s, but we want
  // something perceptible. Match the offline feel of "stops right away
  // when velocity is below 0.14" — used by the stuck-detector.
  if (Math.abs(fighter.vel.x) < 0.14) fighter.vel.x = 0;
  if (Math.abs(fighter.vel.z) < 0.14) fighter.vel.z = 0;
}

// Re-orient fighter facing toward another fighter (used for visual rotation
// in the offline build; we keep it on the sim side because some logic
// reads facing).
export function faceTowards(fighter, other) {
  const dx = other.pos.x - fighter.pos.x;
  const dz = other.pos.z - fighter.pos.z;
  if (Math.abs(dx) + Math.abs(dz) < 1e-6) return;
  fighter.facing = dx >= 0 ? 1 : -1;
  fighter.yaw = Math.atan2(dx, dz);
}

// FREE POV (user 2026-10-30): the unit faces the way it moves and holds its heading when still — the same convention as
// faceTowards (yaw = atan2(dx, dz), the sprite's facing the sign of dx). The crosshair never turns the unit.
export function faceMovement(fighter) {
  const vx = fighter.vel.x, vz = fighter.vel.z;
  if (vx * vx + vz * vz < 0.25) return;
  fighter.yaw = Math.atan2(vx, vz);
  fighter.facing = vx >= 0 ? 1 : -1;
}

// FREE POV (user 2026-10-30, "when the unit fires, it should turn and face the crosshair direction"): the crosshair's yaw,
// the same convention — taken while the trigger is pressed or held or a charge runs.
export function faceAim(fighter, yaw) {
  fighter.yaw = yaw;
  fighter.facing = Math.sin(yaw) >= 0 ? 1 : -1;
}
