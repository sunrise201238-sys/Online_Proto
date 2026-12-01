// Projectile system — spawn, homing, sweep, hit detection. Pure-JS port of
// spawnProjectiles + updateProjectileSystem from main.js.

import {
  HOMING_MAX_DEG_PER_FRAME,
  HOMING_CLOSE_RANGE_CUTOFF,
  HOMING_SOFTEN_RANGE,
  HOMING_SOFTEN_DEG_PER_FRAME,
  HIT_RADIUS_NORMAL,
  HIT_HALF_HEIGHT,
  PROJECTILE_MUZZLE_Y_OFFSET,
  PROJECTILE_TTL_S,
  PROJECTILE_HIT_STUN_MS,
  SHOTGUN_CLUSTER_SPREAD_DISTANCE,
  SHOTGUN_PATTERN,
  BEAM_MAX_LENGTH,
  KEI_CHARGED_DURATION_MS,
  KEI_CHARGED_RADIUS_MULT,
  KEI_BEAM_SWEEP_RATE,
  KEI_BEAM_AIM_DEADZONE,
  KEI_BEAM_MAX_PITCH
} from './constants.js';
import {
  clamp,
  degToRad,
  wrapAngle,
  vec3Sub,
  vec3Length,
  vec3Length2D,
  vec3Dot,
  vec3Normalize,
  applyYawPitch,
  closestPointOnSegment
} from './math.js';
import { createProjectile, nextProjectileId } from './state.js';
import { skillTakenOf } from './skill.js';   // THE SKILL (b1105od): the share of a hit its target takes while its skill is on — the hit's event keeps the round's own damage

// Hit-stun on a body (every hit path: bullets, pellets, the beam, the sniper's round; the offline client's mirrors call it
// too): a new stun lands when none is running OR it is strictly heavier (a lower move-scale), taking its own duration even
// if shorter. A unit whose data says `stunImmune` (user 2026-10-23, for Kurumi; no unit names it since b1105ma, when a hit that reaches her began to stun her as
// any unit — her shield stops the rest) is never slowed — the hit's damage and
// its momentum cut stand as before. `unit` is passed apart from the body because the client's state objects carry none.
export function applyHitStun(target, unit, ms, scale, now) {
  target.lastHitAt = now;   // (the hit itself, stun or no stun: the bot brains read it as "I was hit" — user 2026-10-23, Kurumi's Defense never fired)
  if (unit?.stunImmune) return false;
  if (target.ladder != null) return false;   // (a climber takes the damage, never the stun — ladder.js; user 2026-11-05)
  if (now >= target.hitStunUntil || scale < target.hitStunScale) { target.hitStunScale = scale; target.hitStunUntil = now + ms; return true; }
  return false;
}

import { segmentHitsObstacle, segmentObstacleImpactT, projectileHitsSurface, surfaceImpactT, raycastObstacleDistance, obstaclesNearSegment } from './physics.js';
import { effectiveSpread, bloomAfterShot } from './bloom.js';
import { bodyAt, hitCapAt } from './history.js';
import { shieldFrameOf, shieldEntryT, nearestOnLine } from './shield.js';   // THE SHIELD (b1105ly)

// SHARED SPREAD SEED (owner 2026-10-15, "implement seed"): the direction a
// round takes inside its cone is no longer Math.random() but a stream keyed
// by the match's seed (matchState.shotSeed, drawn by the server once per
// match and sent in match:start), the fighter and the shot number. Server
// and client prediction hold the same three numbers, so they sample the SAME
// direction, and the shooter's locally drawn round flies the line the
// server's round flies. The distribution is unchanged: the stream is as flat
// as Math.random() and a fresh seed every match keeps any two matches apart.
// No seed (older server, or offline): Math.random() as before.
function hashId(id) {
  let h = 2166136261;
  for (let i = 0; i < String(id).length; i += 1) h = Math.imul(h ^ String(id).charCodeAt(i), 16777619);
  return h >>> 0;
}
function shotRandom(seed, ownerId, shotNo) {
  let s = (seed ^ Math.imul(hashId(ownerId), 0x9E3779B1) ^ Math.imul(shotNo, 0x85EBCA77)) >>> 0;
  return () => {
    s = (s + 0x9E3779B9) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x21F0AAAD);
    z = Math.imul(z ^ (z >>> 15), 0x735A2D97);
    z = (z ^ (z >>> 15)) >>> 0;
    return z / 4294967296;
  };
}

// Spawn one or more projectiles for an attacker firing at a target. Pushes
// the new projectiles into matchState.projectiles and emits a 'fired' event.
//
// Returns the array of newly-spawned projectiles for callers that want to
// reference the center pellet (sniper / shotgun).
// `aim` (free pov, user 2026-10-30): the shot direction from the muzzle — the rounds fly it, never home, and hit
// whichever enemy they meet (retargetFreeAim); `target` is then only their intent target (aim.js).
export function spawnProjectiles(matchState, owner, target, aim = null) {
  const u = owner.unit;
  const shotNo = (owner.shotsFired ?? 0) + 1;   // this trigger pull's number (see the shot counter below)
  const rnd = matchState.shotSeed == null ? Math.random : shotRandom(matchState.shotSeed, owner.id, shotNo);
  // The target as the shooter saw it (history.js): a human's frame was given
  // against the world of its viewAt; a bot or offline shooter reads the live body.
  const lagMs = matchState.lagMs?.[owner.id] ?? 0;
  const body = target ? bodyAt(matchState, target, lagMs, matchState.now) : null;
  // Distance-tiered damage (Aru): tier locked at FIRE time so it always matches
  // what the shooter's laser sight showed — a target crossing a boundary while
  // the bullet flies doesn't change the number. Units without rangeDamage keep
  // their flat damage.
  let shotDamage = u.damage;
  if (u.rangeDamage) {
    const rdDist = body ? Math.hypot(body.pos.x - owner.pos.x, body.pos.z - owner.pos.z) : Infinity;
    shotDamage = rdDist < u.rangeDamage.nearDist ? u.rangeDamage.near
      : rdDist < u.rangeDamage.midDist ? u.rangeDamage.mid : u.damage;
  }
  const baseDir = aim ? vec3Normalize(aim) : vec3Normalize(vec3Sub(body.pos, owner.pos));
  const isShotgun = u.spreadCount > 1;

  // Spawn at chest height: 2.35 modelYOffset (lifts feet→torso) + 0.8 (offset
  // to muzzle, matches offline main.js:674 which adds 0.8 to root.position).
  const spawnOrigin = { x: owner.pos.x, y: owner.pos.y + PROJECTILE_MUZZLE_Y_OFFSET, z: owner.pos.z };
  const spawned = [];

  if (isShotgun) {
    // VOLLEY STAMP: the whole shotgun blast is ONE flying object carrying the
    // fixed SHOTGUN_PATTERN (randomly rotated per shot). Pellet hitboxes and
    // visuals both derive from center + pattern × rotation × spread growth,
    // so they can never drift apart; pelletMask tracks which pellets are
    // still alive (individual wall/target deaths, exactly like before).
    // Replaces 8 independent projectiles — 8× fewer objects simulated,
    // serialized, transmitted, parsed, cloned, and rendered (the online
    // "one shotgun lags the match" report). Mirrors offline main.js.
    // Round jitter: sample a DISK (independent per-axis uniforms make a square).
    const jR = (effectiveSpread(u, owner.bloom) * 0.08 / 2) * Math.sqrt(rnd());
    const jT = rnd() * Math.PI * 2;
    const yaw = jR * Math.cos(jT);
    const pitch = jR * Math.sin(jT);
    const dir = applyYawPitch(baseDir, yaw, pitch);
    const projectile = createProjectile({
      id: nextProjectileId(),
      ownerId: owner.id,
      targetId: target ? target.id : null,
      pos: spawnOrigin,
      vel: { x: dir.x * u.projectileSpeed, y: dir.y * u.projectileSpeed, z: dir.z * u.projectileSpeed },
      damage: shotDamage,             // per PELLET, as before
      homing: !aim && owner.redLock,  // homing steers the volley as one; the
                                      // rigid pattern makes clumping impossible
      ttl: PROJECTILE_TTL_S,
      hitStunMs: u.stun?.ms ?? PROJECTILE_HIT_STUN_MS,
      hitStunScale: u.stun?.moveScale ?? 0.25
    });
    projectile.pelletMask = (1 << SHOTGUN_PATTERN.length) - 1;
    projectile.volleyRot = rnd() * Math.PI * 2;
    projectile.spawnX = spawnOrigin.x;
    projectile.spawnY = spawnOrigin.y;
    projectile.spawnZ = spawnOrigin.z;
    spawned.push(projectile);
    matchState.projectiles.push(projectile);
  } else {
    // The cone is the base spreadAngle plus the shooter's CURRENT bloom
    // (bloom.js, 2026-09-21 — HA is gone). Sampled BEFORE the shot's own
    // bloom lands (below), so the first shot of a burst is the base cone.
    const saNow = effectiveSpread(u, owner.bloom);
    for (let i = 0; i < u.spreadCount; i += 1) {
      // SA is a truly ROUND cone: sample a disk (angle + sqrt-radius) —
      // independent per-axis uniforms would fill a SQUARE.
      const saR = (saNow / 2) * Math.sqrt(rnd());
      const saT = rnd() * Math.PI * 2;
      const yaw = saR * Math.cos(saT);
      const pitch = saR * Math.sin(saT);
      const dir = applyYawPitch(baseDir, yaw, pitch);
      const projectile = createProjectile({
        id: nextProjectileId(),
        ownerId: owner.id,
        targetId: target ? target.id : null,
        pos: spawnOrigin,
        vel: { x: dir.x * u.projectileSpeed, y: dir.y * u.projectileSpeed, z: dir.z * u.projectileSpeed },
        damage: shotDamage,
        homing: !aim && owner.redLock,
        ttl: PROJECTILE_TTL_S,
        hitStunMs: u.stun?.ms ?? PROJECTILE_HIT_STUN_MS,
        hitStunScale: u.stun?.moveScale ?? 0.25
      });
      if (u.beamBolt) {
        // Aris laser bolt: the hitbox is a thin beamBolt.length-long cylinder
        // that GROWS OUT of the muzzle — clipped to the distance flown from
        // the spawn point, so it never reaches behind the muzzle. The client
        // renders the matching cyan visual from the same unit entry. Mirrors
        // offline main.js.
        projectile.boltLen = u.beamBolt.length;
        projectile.boltRadius = u.beamBolt.radius;
        projectile.spawnX = spawnOrigin.x;
        projectile.spawnY = spawnOrigin.y;
        projectile.spawnZ = spawnOrigin.z;
      }
      spawned.push(projectile);
      matchState.projectiles.push(projectile);
    }
  }

  // This shot's bloom lands AFTER its direction was sampled, whatever the shooter is doing (b1105fx, user 2026-11-11: "Make bloom take effect in any firing condition";
  // a shooter that had stood still for 200 ms added none until then). Mirrors offline.
  owner.bloom = bloomAfterShot(u, owner.bloom);

  // SHOT COUNTER (2026-10-15): one per trigger pull, carried by the round(s)
  // it spawned as `shot`. The client's own-shot visuals use it to tell "the
  // same shot predicted twice" from the next shot, and to claim the server's
  // copy of a local round. Neither the magazine count (autoReload refills
  // between shots) nor a time window (the prediction's clock is re-based on
  // every snapshot) can do that. No gameplay effect; a few bytes per snapshot.
  owner.shotsFired = shotNo;
  for (const p of spawned) { p.shot = shotNo; p.lagMs = lagMs; if (aim) p.freeAim = true; }   // (lagMs: the shooter's lag, read by every hit test of the round; freeAim: hits whom it meets)

  matchState.events.push({
    type: 'fired',
    ownerId: owner.id,
    weapon: u.id,
    redLock: owner.redLock,
    spawnIds: spawned.map((p) => p.id)
  });

  return spawned;
}

// Per-tick projectile update. Pure-JS port of updateProjectileSystem.
// Mutates matchState.projectiles and matchState.fighters[targetId].
export function tickProjectiles(matchState, dt, now, obstacles, surfaces, damageScaler = null) {
  const projectiles = matchState.projectiles;

  for (let i = projectiles.length - 1; i >= 0; i -= 1) {
    const p = projectiles[i];
    p.ttl -= dt;
    if (p.ttl <= 0) {
      _despawn(matchState, projectiles, i, p, 'expire');
      continue;
    }

    // Shotgun VOLLEY: one object, whole pattern — dedicated handler.
    if (p.pelletMask !== undefined) {
      _tickVolley(matchState, projectiles, i, p, dt, now, obstacles, surfaces, damageScaler);
      continue;
    }

    if (p.freeAim) retargetFreeAim(matchState, p, dt, now);   // (free pov: the enemy this tick's flight comes nearest)
    const target = matchState.fighters[p.targetId];
    if (!target) {
      // Target id no longer resolves (snap rebuild, swap, etc.) — give up.
      _despawn(matchState, projectiles, i, p, 'expire');
      continue;
    }
    // Target died mid-flight (or this is a bullet fired the same tick the
    // target died on a different bullet's hit). Don't despawn — keep the
    // bullet flying so the player sees it. Just disable homing; the dead
    // body's hit volume is also gated below so the bullet won't "hit" a
    // corpse.
    if (target.hp <= 0) {
      p.homing = false;
      p.homingLost = true;
    }

    // Chest-height anchor (matches projectile spawn at owner.pos.y + 3.15).
    // All target-distance logic — homing close-range cutoff, homing turn
    // direction, and final hit-sphere — measures from here, not from the
    // feet-level target.pos, so HOMING_CLOSE_RANGE_CUTOFF (2.6 m) and
    // HIT_RADIUS both keep their intended meaning after the spawn lift.
    const vt = now - (p.lagMs || 0);                       // the shooter's time (history.js)
    const body = bodyAt(matchState, target, p.lagMs || 0, now);
    const hitCenter = { x: body.pos.x, y: body.pos.y + 2.35, z: body.pos.z };

    const toTarget = vec3Sub(hitCenter, p.pos);
    if (vec3Length(toTarget) <= HOMING_CLOSE_RANGE_CUTOFF) {
      p.homing = false;
      p.homingLost = true;
    }
    if (!p.homingLost && vec3Dot(p.vel, toTarget) < 0) {
      p.homing = false;
      p.homingLost = true;
    }

    if (p.homing && !p.homingLost && now >= target.evadeHomingUntil) {
      const desiredAngle = Math.atan2(toTarget.z, toTarget.x);
      const currentAngle = Math.atan2(p.vel.z, p.vel.x);
      const distToTarget = vec3Length(toTarget);
      const turnDeg = distToTarget <= HOMING_SOFTEN_RANGE
        ? HOMING_SOFTEN_DEG_PER_FRAME
        : HOMING_MAX_DEG_PER_FRAME;
      const maxTurn = degToRad(turnDeg);
      const wrapped = wrapAngle(desiredAngle - currentAngle);
      const turn = clamp(wrapped, -maxTurn, maxTurn);
      // HORIZONTAL magnitude, not 3D: this block rotates the velocity in the
      // XZ plane only, so pouring the full 3D speed into x/z inflated the
      // horizontal component of pitched shots every tick — a high-altitude
      // shot progressively flattened and sped up (even at turn = 0, where
      // this is supposed to be a no-op). vel.y is untouched either way.
      const speed = Math.hypot(p.vel.x, p.vel.z);
      const nextAngle = currentAngle + turn;
      p.vel.x = Math.cos(nextAngle) * speed;
      p.vel.z = Math.sin(nextAngle) * speed;
    }

    const prevPos = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
    p.pos.x += p.vel.x * dt;
    p.pos.y += p.vel.y * dt;
    p.pos.z += p.vel.z * dt;

    // Hit geometry, computed BEFORE the wall/surface sweep so that sweep can be
    // clipped to the target's hit point. Without the clip, the swept wall test
    // spans the full per-frame step (~34 u at 2000 u/s) and despawns the round
    // on a wall *behind* the target — eating a shot that reaches the target
    // first (the close-range "phantom dodge"). Capsule volume matches the tall
    // billboard: free vertical travel within ±HIT_HALF_HEIGHT of the chest-
    // anchored center, then sphere falloff at hitRadius. Mirrors offline main.js.
    const hitRadius = HIT_RADIUS_NORMAL + (p.boltRadius || 0);
    // Laser bolts hit with their whole trailing body, not just the nose:
    // extend the swept segment backward by the body extended so far (grows
    // out of the muzzle — never reaches behind the spawn point).
    let segStart = prevPos;
    if (p.boltLen) {
      const spd = vec3Length(p.vel) || 1;
      const sdx = prevPos.x - p.spawnX;
      const sdy = prevPos.y - p.spawnY;
      const sdz = prevPos.z - p.spawnZ;
      const prevBody = Math.min(p.boltLen, Math.sqrt(sdx * sdx + sdy * sdy + sdz * sdz));
      segStart = {
        x: prevPos.x - (p.vel.x / spd) * prevBody,
        y: prevPos.y - (p.vel.y / spd) * prevBody,
        z: prevPos.z - (p.vel.z / spd) * prevBody
      };
    }
    const hcap = hitCapAt(body, vt);   // (crouchHit, b1105ct: the crouched capsule, as the client's hitCapsule; the homing keeps hitCenter)
    const capC = { x: hitCenter.x, y: hitCenter.y + hcap[0], z: hitCenter.z };
    const nearest = closestPointOnSegment(segStart, p.pos, capC);
    const dx = nearest.x - capC.x;
    const dy = Math.max(0, Math.abs(nearest.y - capC.y) - hcap[1]);
    const dz = nearest.z - capC.z;
    // Spawn protection / step (dodge) immunity / friendly-fire (2v2) / dead
    // target: the round passes through in each of these cases.
    const owner = matchState.fighters[p.ownerId];
    const sameTeam = owner?.team && target.team && owner.team === target.team;
    const botHit = target.hp > 0 && !sameTeam && vt >= body.invulnerableUntil && vt > body.stepUntil && dx * dx + dy * dy + dz * dz < hitRadius * hitRadius;
    // Clip the wall/surface sweep to the hit point when the target is hit this
    // frame, so obstacles beyond the target don't despawn the round first. When
    // the target isn't hit (or passes through), sweep the full step as before.
    const sweepEnd = botHit ? nearest : p.pos;

    // Swept obstacle hit (skip noProjectile-tagged obstacles). The broadphase
    // only narrows the candidate list; the slab test stays authoritative.
    // Precise death clamp (2026-08-01): take the NEAREST impact fraction and
    // pull p.pos back to the wall face before despawning, so the despawn
    // event's pos (new field) marks the true impact — clients clamp the
    // fading bullet trail there instead of overshooting through cover.
    let deathT = -1;
    let deathReason = null;
    const cand = obstaclesNearSegment(obstacles, prevPos, sweepEnd);
    for (let j = 0; j < cand.length; j += 1) {
      const o = cand[j];
      if (o.noProjectile) continue;
      const t = segmentObstacleImpactT(prevPos, sweepEnd, o);
      if (t >= 0 && (deathT < 0 || t < deathT)) { deathT = t; deathReason = 'obstacle'; }
    }
    if (!deathReason && projectileHitsSurface(prevPos, sweepEnd, obstaclesNearSegment(surfaces, prevPos, sweepEnd))) {   // (floors are boxes to the broadphase too)
      const st = surfaceImpactT(prevPos, sweepEnd, obstaclesNearSegment(surfaces, prevPos, sweepEnd));
      deathT = st >= 0 ? st : 1;
      deathReason = 'surface';
    }
    // THE SHIELD (shield.js, b1105ly): the target's box, as the shooter saw it, met before the wall and before the target — on the round's
    // LINE (to where it comes nearest her when it strikes this tick, not to this tick's step's end). The round is taken off at the box, as at
    // a wall, and nothing lands; a 'block' event says who stopped whose (the clients' block sound). Not where she cannot be hit anyway.
    const shieldFr = target.hp > 0 && !sameTeam && vt >= body.invulnerableUntil && vt > body.stepUntil ? shieldFrameOf(matchState, target, body) : null;
    if (shieldFr) {
      const end = botHit ? nearestOnLine(segStart, p.pos, capC, { x: 0, y: 0, z: 0 }) : sweepEnd;
      const st = shieldEntryT(shieldFr, prevPos.x, prevPos.y, prevPos.z, end.x, end.y, end.z);
      if (st >= 0) {
        // (as a fraction of prevPos -> sweepEnd, the wall's own measure)
        const full = Math.hypot(sweepEnd.x - prevPos.x, sweepEnd.y - prevPos.y, sweepEnd.z - prevPos.z) || 1;
        const k = st * Math.hypot(end.x - prevPos.x, end.y - prevPos.y, end.z - prevPos.z) / full;
        if (!deathReason || k <= deathT) { deathT = k; deathReason = 'shield'; }
      }
    }
    if (deathReason === 'shield') matchState.events.push({ type: 'block', ownerId: p.ownerId, targetId: p.targetId });
    if (deathReason) {
      p.pos.x = prevPos.x + (sweepEnd.x - prevPos.x) * deathT;
      p.pos.y = prevPos.y + (sweepEnd.y - prevPos.y) * deathT;
      p.pos.z = prevPos.z + (sweepEnd.z - prevPos.z) * deathT;
      _despawn(matchState, projectiles, i, p, deathReason, { x: p.pos.x, y: p.pos.y, z: p.pos.z });
      continue;
    }

    // Apply the hit resolved above (botHit): closest-point distance from the
    // target's chest-anchored body to the round's traveled segment, gated for
    // pass-through cases. See the hit-geometry block above. Mirrors offline.
    if (botHit) {
      const damage = damageScaler ? damageScaler(p) : p.damage;
      target.hp = Math.max(0, target.hp - damage * skillTakenOf(matchState, target));
      // Per-weapon stun, lowest-move-scale-wins: apply when the target is free
      // OR the new stun is strictly heavier (lower move-scale), taking its own
      // duration even if shorter. Mirrors offline main.js.
      applyHitStun(target, target.unit, p.hitStunMs, p.hitStunScale, now);
      target.momentumVX = 0;
      target.momentumVZ = 0;
      target.vel.x = 0;
      target.vel.y = 0;
      target.vel.z = 0;
      matchState.events.push({
        type: 'hit',
        ownerId: p.ownerId,
        targetId: p.targetId,
        damage,
        targetHp: target.hp,
        pos: { x: body.pos.x, y: body.pos.y, z: body.pos.z }
      });
      _despawn(matchState, projectiles, i, p, 'hit');
    }
  }
}

// FREE POV (user 2026-10-30): a free-aim round has no lock — it hits whichever enemy it meets. Each tick, before the
// hit test, its targetId becomes the living enemy whose body (as the shooter saw it, history.js) lies nearest the
// segment the round flies this tick; the hit test then runs on that one exactly as on a locked target. Never homes.
// The offline client mirrors this (main.js updateProjectileSystem).
function retargetFreeAim(matchState, p, dt, now) {
  const owner = matchState.fighters[p.ownerId];
  const a = p.pos;
  const b = { x: p.pos.x + p.vel.x * dt, y: p.pos.y + p.vel.y * dt, z: p.pos.z + p.vel.z * dt };
  let best = null, bestD = Infinity;
  for (const f of Object.values(matchState.fighters)) {
    if (f.hp <= 0 || f.id === p.ownerId || (owner?.team && f.team === owner.team)) continue;
    const body = bodyAt(matchState, f, p.lagMs || 0, now);
    const fcap = hitCapAt(body, now - (p.lagMs || 0)); const hc = { x: body.pos.x, y: body.pos.y + 2.35 + fcap[0], z: body.pos.z };   // (crouchHit, b1105ct)
    const n = closestPointOnSegment(a, b, hc);
    const dx = n.x - hc.x, dy = Math.max(0, Math.abs(n.y - hc.y) - fcap[1]), dz = n.z - hc.z;
    const d = dx * dx + dy * dy + dz * dz;
    if (d < bestD) { bestD = d; best = f; }
  }
  if (best) p.targetId = best.id;
  p.homing = false;
  p.homingLost = true;
}

function _despawn(matchState, projectiles, idx, p, reason, pos = null) {
  projectiles.splice(idx, 1);
  const ev = { type: 'despawn', id: p.id, reason };
  // Wall/deck deaths carry the precise impact point (2026-08-01) so clients
  // can clamp the fading bullet trail to the face instead of overshooting.
  if (pos) ev.pos = pos;
  matchState.events.push(ev);
}

// ---------------------------------------------------------------------------
// Shotgun VOLLEY — one flying object per trigger pull carrying the whole
// SHOTGUN_PATTERN. Pellets exist only as pattern slots: pelletMask says which
// are alive; hitboxes AND visuals derive from the same formula below, so they
// can never drift apart. Per-pellet wall/target deaths are preserved exactly.
// ---------------------------------------------------------------------------

// Pattern-plane axes from the volley's CURRENT velocity: `right` is the
// horizontal perpendicular, `up` completes the frame (straight +Y for level
// flight). Under future homing the pattern keeps facing the flight direction,
// so the rigid formation can curve as one — clumping is geometrically
// impossible. Shared by the sim, the offline renderer, and the online mirror.
export function volleyAxes(vel) {
  const pl = Math.hypot(vel.x, vel.z) || 1;
  const rX = -vel.z / pl;
  const rZ = vel.x / pl;
  let uX = -rZ * vel.y;
  let uY = rZ * vel.x - rX * vel.z;
  let uZ = rX * vel.y;
  const ul = Math.hypot(uX, uY, uZ) || 1;
  return { rX, rZ, uX: uX / ul, uY: uY / ul, uZ: uZ / ul };
}

// World-space offset of pattern slot k: pattern point, rotated by the
// volley's per-shot rotation, laid onto the axes, scaled by spread growth.
// stretchX (unit.volleyStretchX, default 1) widens the pattern along the
// HORIZONTAL axis only, applied AFTER the random rotation — the rotated
// cloud is direction-neutral, so the horizontal spread widens by exactly
// that factor while the vertical distribution stays untouched (Hoshino's
// 1.4x fan; Haruka's until the owner swapped the two shotguns' patterns on
// 2026-10-10). Stretching only ever GROWS pellet separations, so the
// pattern's min-spacing guarantee survives.
export function volleyPelletOffset(k, axes, rot, factor, stretchX = 1) {
  const px = SHOTGUN_PATTERN[k][0];
  const py = SHOTGUN_PATTERN[k][1];
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const rx2 = (px * c - py * s) * stretchX;
  const ry2 = px * s + py * c;
  return {
    x: (axes.rX * rx2 + axes.uX * ry2) * factor,
    y: (axes.uY * ry2) * factor,
    z: (axes.rZ * rx2 + axes.uZ * ry2) * factor
  };
}

// Spread growth 0→1 over SHOTGUN_CLUSTER_SPREAD_DISTANCE units from the
// spawn point (straight-line — identical on sim and clients).
export function volleySpreadFactor(p) {
  const dx = p.pos.x - p.spawnX;
  const dy = p.pos.y - p.spawnY;
  const dz = p.pos.z - p.spawnZ;
  return Math.min(1, Math.sqrt(dx * dx + dy * dy + dz * dz) / SHOTGUN_CLUSTER_SPREAD_DISTANCE);
}

function _tickVolley(matchState, projectiles, i, p, dt, now, obstacles, surfaces, damageScaler) {
  if (p.freeAim) retargetFreeAim(matchState, p, dt, now);   // (free pov: the enemy the centre's flight comes nearest)
  const target = matchState.fighters[p.targetId];
  if (!target) {
    _despawn(matchState, projectiles, i, p, 'expire');
    return;
  }
  if (target.hp <= 0) {
    p.homing = false;
    p.homingLost = true;
  }

  // Homing steers the VOLLEY (same rules/cutoffs as single projectiles);
  // the pattern rides along rigidly.
  const vt = now - (p.lagMs || 0);                         // the shooter's time (history.js)
  const body = bodyAt(matchState, target, p.lagMs || 0, now);
  const hitCenter = { x: body.pos.x, y: body.pos.y + 2.35, z: body.pos.z };
  const toTarget = vec3Sub(hitCenter, p.pos);
  if (vec3Length(toTarget) <= HOMING_CLOSE_RANGE_CUTOFF) {
    p.homing = false;
    p.homingLost = true;
  }
  if (!p.homingLost && vec3Dot(p.vel, toTarget) < 0) {
    p.homing = false;
    p.homingLost = true;
  }
  if (p.homing && !p.homingLost && now >= target.evadeHomingUntil) {
    const desiredAngle = Math.atan2(toTarget.z, toTarget.x);
    const currentAngle = Math.atan2(p.vel.z, p.vel.x);
    const distToTarget = vec3Length(toTarget);
    const turnDeg = distToTarget <= HOMING_SOFTEN_RANGE
      ? HOMING_SOFTEN_DEG_PER_FRAME
      : HOMING_MAX_DEG_PER_FRAME;
    const maxTurn = degToRad(turnDeg);
    const wrapped = wrapAngle(desiredAngle - currentAngle);
    const turn = clamp(wrapped, -maxTurn, maxTurn);
    // HORIZONTAL magnitude — see the bullet homing block above.
    const speed = Math.hypot(p.vel.x, p.vel.z);
    const nextAngle = currentAngle + turn;
    p.vel.x = Math.cos(nextAngle) * speed;
    p.vel.z = Math.sin(nextAngle) * speed;
  }

  const prevPos = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
  p.pos.x += p.vel.x * dt;
  p.pos.y += p.vel.y * dt;
  p.pos.z += p.vel.z * dt;

  const factor = volleySpreadFactor(p);
  const axes = volleyAxes(p.vel);
  const owner = matchState.fighters[p.ownerId];
  const stretchX = owner?.unit?.volleyStretchX ?? 1;
  // The blast's reach (unit.pelletRange, user 2026-10-25): once the centre has flown that far from the muzzle the volley is
  // gone, pellets and all — before, only the common TTL (PROJECTILE_TTL_S, 2.2 s: 770 units at 350 u/s) ended it, and a
  // shotgun bot's long shots kept a sky of pellets alive on the big maps. A unit without the field flies as before.
  // The offline client mirrors this in its volley branch (main.js updateProjectileSystem).
  const pelletRange = owner?.unit?.pelletRange;
  if (pelletRange) {
    const fx = p.pos.x - p.spawnX, fy = p.pos.y - p.spawnY, fz = p.pos.z - p.spawnZ;
    if (fx * fx + fy * fy + fz * fz >= pelletRange * pelletRange) { _despawn(matchState, projectiles, i, p, 'range'); return; }
  }
  const sameTeam = owner?.team && target.team && owner.team === target.team;
  const targetable = target.hp > 0 && !sameTeam
    && vt >= body.invulnerableUntil && vt > body.stepUntil;

  // Each alive pellet flies its own swept segment this tick: target-capsule
  // test first (clipping the wall sweep to the hit point, like the single-
  // projectile path), then walls, then surfaces. Deaths clear its mask bit.
  const pcap = hitCapAt(body, vt); const pcapC = { x: hitCenter.x, y: hitCenter.y + pcap[0], z: hitCenter.z };   // (crouchHit, b1105ct)
  const shieldFr = targetable ? shieldFrameOf(matchState, target, body) : null;   // (THE SHIELD, shield.js, b1105ly: each pellet its own, below)
  let pelletsStopped = 0;
  let pelletsHit = 0;
  for (let k = 0; k < SHOTGUN_PATTERN.length; k += 1) {
    if (!(p.pelletMask & (1 << k))) continue;
    const off = volleyPelletOffset(k, axes, p.volleyRot, factor, stretchX);
    const a = { x: prevPos.x + off.x, y: prevPos.y + off.y, z: prevPos.z + off.z };
    const b = { x: p.pos.x + off.x, y: p.pos.y + off.y, z: p.pos.z + off.z };
    let hitThis = false;
    let sweepEnd = b;
    if (targetable) {
      const nearest = closestPointOnSegment(a, b, pcapC);
      const hdx = nearest.x - pcapC.x;
      const hdy = Math.max(0, Math.abs(nearest.y - pcapC.y) - pcap[1]);
      const hdz = nearest.z - pcapC.z;
      if (hdx * hdx + hdy * hdy + hdz * hdz < HIT_RADIUS_NORMAL * HIT_RADIUS_NORMAL) {
        hitThis = true;
        sweepEnd = nearest;
      }
    }
    let dead = false;
    const cand = obstaclesNearSegment(obstacles, a, sweepEnd);
    for (let j = 0; j < cand.length; j += 1) {
      const o = cand[j];
      if (o.noProjectile) continue;
      if (!segmentHitsObstacle(a, sweepEnd, o)) continue;
      dead = true;
      hitThis = false;   // the wall was in front of the hit point
      break;
    }
    if (!dead && projectileHitsSurface(a, sweepEnd, obstaclesNearSegment(surfaces, a, sweepEnd))) {
      dead = true;
      hitThis = false;
    }
    // (THE SHIELD: the pellet's line to where it comes nearest her when it strikes, else its step — as a round's)
    if (!dead && shieldFr) {
      const end = hitThis ? nearestOnLine(a, b, pcapC, { x: 0, y: 0, z: 0 }) : sweepEnd;
      if (shieldEntryT(shieldFr, a.x, a.y, a.z, end.x, end.y, end.z) >= 0) { dead = true; hitThis = false; pelletsStopped += 1; }
    }
    if (hitThis) {
      pelletsHit += 1;
      dead = true;       // pellets despawn on hit, as before
    }
    if (dead) p.pelletMask &= ~(1 << k);
  }

  if (pelletsHit > 0) {
    const per = damageScaler ? damageScaler(p) : p.damage;
    const damage = per * pelletsHit;
    target.hp = Math.max(0, target.hp - damage * skillTakenOf(matchState, target));
    applyHitStun(target, target.unit, p.hitStunMs, p.hitStunScale, now);
    target.momentumVX = 0;
    target.momentumVZ = 0;
    target.vel.x = 0;
    target.vel.y = 0;
    target.vel.z = 0;
    matchState.events.push({
      type: 'hit',
      ownerId: p.ownerId,
      targetId: p.targetId,
      damage,
      targetHp: target.hp,
      pos: { x: body.pos.x, y: body.pos.y, z: body.pos.z }
    });
  }

  if (pelletsStopped > 0) matchState.events.push({ type: 'block', ownerId: p.ownerId, targetId: p.targetId });   // (THE SHIELD: once for the volley's tick)
  if (p.pelletMask === 0) _despawn(matchState, projectiles, i, p, 'obstacle');
}

// ---------------------------------------------------------------------------
// 照射ビーム (Kei). An instant hitscan laser: on fire a wide line appears from
// the muzzle along the aim, clipped to the first wall, and lives for durationMs.
// Each enemy takes the unit's damage ONCE during that window (re-hittable only
// by a new beam) — so a dodge avoids it only if the enemy is out of the line
// (or still i-framed) when the window ends. The beam lives in matchState.beams,
// which is shipped in the snapshot; the client draws it from there (state-driven)
// so a dropped snapshot can't lose the visual. A 'beam-fired' event is still
// emitted for telemetry/tests but the client no longer renders off it.
// ---------------------------------------------------------------------------
let _beamSeq = 0;
export function spawnBeam(matchState, owner, target, now, obstacles, aim = null) {
  if (!matchState.beams) matchState.beams = []; // predicted states clone from a beam-less snapshot
  const u = owner.unit;
  const origin = { x: owner.pos.x, y: owner.pos.y + PROJECTILE_MUZZLE_Y_OFFSET, z: owner.pos.z };
  // Level aim toward the target (feet→feet ⇒ dy = 0), same as the projectile —
  // the target as the shooter saw it (history.js).
  const lagMs = matchState.lagMs?.[owner.id] ?? 0;
  const dir = aim ? vec3Normalize(aim) : vec3Normalize(vec3Sub(bodyAt(matchState, target, lagMs, now).pos, owner.pos));   // (free pov: the crosshair's line)
  const length = raycastObstacleDistance(origin, dir, BEAM_MAX_LENGTH, obstacles || []);
  const radius = u.beam?.radius ?? HIT_RADIUS_NORMAL;
  const durationMs = u.beam?.durationMs ?? 500;
  matchState.beams.push({
    id: (_beamSeq = (_beamSeq + 1) >>> 0),   // monotonic; client draws each beam's mesh once
    ownerId: owner.id,
    team: owner.team,
    ox: origin.x, oy: origin.y, oz: origin.z,
    dx: dir.x, dy: dir.y, dz: dir.z,
    length, radius,
    expiresAt: now + durationMs,
    damage: u.damage,
    hitStunMs: u.stun?.ms ?? PROJECTILE_HIT_STUN_MS,
    hitStunScale: u.stun?.moveScale ?? 0.25,
    hitIds: [],
    lagMs
  });
  matchState.events.push({
    type: 'beam-fired', ownerId: owner.id,
    ox: origin.x, oy: origin.y, oz: origin.z,
    dx: dir.x, dy: dir.y, dz: dir.z,
    length, radius, durationMs
  });
}

// Perpendicular distance (XZ) from a point to the beam's clamped segment. The
// beam is level so Y is ignored (the tall capsule always overlaps it on ground).
function beamPerpDistXZ(b, px, pz) {
  let t = (px - b.ox) * b.dx + (pz - b.oz) * b.dz;
  if (t < 0) t = 0; else if (t > b.length) t = b.length;
  const cx = b.ox + b.dx * t;
  const cz = b.oz + b.dz * t;
  const dx = px - cx;
  const dz = pz - cz;
  return Math.sqrt(dx * dx + dz * dz);
}

// Per-tick beam update: expire, then one-hit damage to any enemy in the line.
export function tickBeams(matchState, now, damageScaler = null) {
  const beams = matchState.beams;
  if (!beams || beams.length === 0) return;
  const fighters = Object.values(matchState.fighters);
  for (let i = beams.length - 1; i >= 0; i -= 1) {
    const b = beams[i];
    if (now >= b.expiresAt) { beams.splice(i, 1); continue; }
    // Real cylinder hit volume: the beam's drawn 3D line vs each enemy's capsule
    // (HIT_HALF_HEIGHT vertical free band + HIT_RADIUS_NORMAL radius — the same
    // body model projectiles use). Replaces the old height-agnostic XZ "wall".
    const rrN = b.radius + HIT_RADIUS_NORMAL;
    // The drawn line ends ON the wall, but the hit test is a capsule around the
    // segment: an end cap that sits on the wall face reaches rrN past it and
    // registered hits on a target standing behind cover (owner report
    // 2026-09-10: up to 3.2 u through a wall). Pull the HIT segment back by
    // rrN so the end cap stops flush with the face — a target pressed against
    // the wall's front (center ≥ 1.6 in front of the face) is still within
    // rrN of the shortened end, so nothing in front is lost. Visual unchanged.
    const hitLen = Math.max(0, b.length - rrN);
    const bA = { x: b.ox, y: b.oy, z: b.oz };
    const bB = { x: b.ox + b.dx * hitLen, y: b.oy + b.dy * hitLen, z: b.oz + b.dz * hitLen };
    for (const f of fighters) {
      if (f.hp <= 0 || f.id === b.ownerId) continue;
      if (b.hitIds.includes(f.id)) continue;
      if (b.team && f.team && b.team === f.team) continue;   // friendly fire off
      const vt = now - (b.lagMs || 0);                       // the shooter's time (history.js)
      const body = bodyAt(matchState, f, b.lagMs || 0, now);
      if (vt < body.invulnerableUntil) continue;             // spawn protection
      if (vt <= body.stepUntil) continue;                    // dodge i-frames
      const bcap = hitCapAt(body, vt); const hc = { x: body.pos.x, y: body.pos.y + 2.35 + bcap[0], z: body.pos.z };   // (crouchHit, b1105ct)
      const near = closestPointOnSegment(bA, bB, hc);
      const vdy = Math.max(0, Math.abs(near.y - hc.y) - bcap[1]);
      const hdx = near.x - hc.x, hdz = near.z - hc.z;
      if (hdx * hdx + vdy * vdy + hdz * hdz >= rrN * rrN) continue;
      // (THE SHIELD, shield.js, b1105ly: the beam's line from its start to where it comes nearest her — stopped once, as it strikes once)
      const bsf = shieldFrameOf(matchState, f, body);
      if (bsf && shieldEntryT(bsf, bA.x, bA.y, bA.z, near.x, near.y, near.z) >= 0) { b.hitIds.push(f.id); matchState.events.push({ type: 'block', ownerId: b.ownerId, targetId: f.id }); continue; }
      const damage = damageScaler ? damageScaler(b) : b.damage;
      f.hp = Math.max(0, f.hp - damage * skillTakenOf(matchState, f));
      applyHitStun(f, f.unit, b.hitStunMs, b.hitStunScale, now);
      f.momentumVX = 0; f.momentumVZ = 0;
      f.vel.x = 0; f.vel.y = 0; f.vel.z = 0;
      b.hitIds.push(f.id);
      matchState.events.push({
        type: 'hit', ownerId: b.ownerId, targetId: f.id, damage, targetHp: f.hp,
        pos: { x: body.pos.x, y: body.pos.y, z: body.pos.z }
      });
    }
    _deleteProjectilesInBeam(matchState, b, b.radius);   // #1: laser deletes projectiles it touches
  }
}

// Despawn any projectile whose position lies within the beam volume (XZ).
function _deleteProjectilesInBeam(matchState, b, radius) {
  for (let i = matchState.projectiles.length - 1; i >= 0; i -= 1) {
    const p = matchState.projectiles[i];
    if (beamPerpDistXZ(b, p.pos.x, p.pos.z) >= radius) continue;
    matchState.projectiles.splice(i, 1);
    matchState.events.push({ type: 'despawn', id: p.id, reason: 'beam' });
  }
}

// ---------------------------------------------------------------------------
// Kei full-charge SWEEP CHANNEL (照射ビーム) — server-authoritative. The owner is
// locked (applyInput/tickBot); the beam steers toward the aim and damages each
// fighter once over KEI_CHARGED_DURATION_MS, deleting projectiles it touches.
// State (chargedBeamUntil/DirX/DirZ) rides the fighter snapshot so the client
// renders it each frame. Mirrors offline updateChargedBeams.
// ---------------------------------------------------------------------------
export function startChargedBeam(matchState, owner, target, now, aim = null) {
  // Ammo (and lastFireAt) are already paid by tickSniperCharge for every sniper
  // fire before this call, so we must NOT decrement ammo again here — doing so
  // double-spent ammo on the charged path online (the quick-beam and regular
  // sniper paths never decrement here either; they rely on tickSniperCharge).
  // Level aim toward the target as the shooter saw it (history.js; degenerate → due +X).
  const body = aim ? null : bodyAt(matchState, target, matchState.lagMs?.[owner.id] ?? 0, now);   // (free pov: the channel opens on the crosshair's line)
  let dx = aim ? aim.x : body.pos.x - owner.pos.x;
  let dz = aim ? aim.z : body.pos.z - owner.pos.z;
  const len = Math.hypot(dx, dz);
  if (len < 1e-4) { dx = 1; dz = 0; } else { dx /= len; dz /= len; }
  owner.chargedBeamUntil = now + KEI_CHARGED_DURATION_MS;
  // Cooldown pauses during the channel and starts at its end: park lastFireAt at
  // the scheduled end so the charge-init gate blocks a re-charge until end +
  // cooldown even on the expiry frame (applyInput runs before tickChargedBeams).
  // endChargedBeamShared overwrites it with the real end on an early cancel.
  owner.lastFireAt = owner.chargedBeamUntil;
  owner.chargedBeamDirX = dx;
  owner.chargedBeamDirZ = dz;
  // Start the vertical aim pointed at the target's height (so the channel opens
  // on-target); the player can then sweep it up/down. Bots re-aim it each tick.
  owner.chargedBeamPitch = clamp(aim ? Math.atan2(aim.y, len) : Math.atan2(body.pos.y - owner.pos.y, len), -KEI_BEAM_MAX_PITCH, KEI_BEAM_MAX_PITCH);
  owner.chargedBeamHitIds = [];
}

function endChargedBeamShared(f, now) {
  f.chargedBeamUntil = 0;
  f.lastFireAt = now;           // cooldown resumes from here
  f.chargedBeamHitIds = [];
}

// Vertical aim (rise per unit of XZ travel) toward the nearest enemy, clamped.
// Mirrors the client's orientChargedBeamVisual so the charged-beam hit cylinder
// tilts the same way the beam is drawn.
function chargedBeamTanY(matchState, owner) {
  let best = null, bestD = Infinity;
  for (const e of Object.values(matchState.fighters)) {
    if (e.id === owner.id || e.hp <= 0) continue;
    if (owner.team && e.team && owner.team === e.team) continue;
    const ex = e.pos.x - owner.pos.x, ez = e.pos.z - owner.pos.z;
    const d = ex * ex + ez * ez;
    if (d < bestD) { bestD = d; best = e; }
  }
  if (!best) return 0;
  const horiz = Math.sqrt(bestD);
  if (horiz < 1e-3) return 0;
  return clamp((best.pos.y - owner.pos.y) / horiz, -2, 2);
}

export function tickChargedBeams(matchState, inputs, botSet, now, dt, obstacles) {
  const fighters = Object.values(matchState.fighters);
  for (const f of fighters) {
    if (!(f.chargedBeamUntil > now)) continue;
    const u = f.unit;
    // --- Steer (capped rate). The bot auto-aims yaw+pitch at its target; the
    // player drives a twin-axis turret: aimX = horizontal sweep, aimY = pitch. ---
    const maxStep = KEI_BEAM_SWEEP_RATE * dt;
    const curAngle = Math.atan2(f.chargedBeamDirZ, f.chargedBeamDirX);
    if (botSet && botSet.has(f.id)) {
      let targetAngle = curAngle;
      const tgt = matchState.fighters[f.targetId];
      if (tgt && tgt.hp > 0) {
        const ax = tgt.pos.x - f.pos.x;
        const az = tgt.pos.z - f.pos.z;
        if (ax * ax + az * az > 1e-4) targetAngle = Math.atan2(az, ax);
      }
      let delta = targetAngle - curAngle;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      const newAngle = curAngle + clamp(delta, -maxStep, maxStep);
      f.chargedBeamDirX = Math.cos(newAngle);
      f.chargedBeamDirZ = Math.sin(newAngle);
      // Vertical: aim at the target's height (the bot's beam tracks elevation).
      f.chargedBeamPitch = clamp(Math.atan(chargedBeamTanY(matchState, f)), -KEI_BEAM_MAX_PITCH, KEI_BEAM_MAX_PITCH);
    } else {
      const input = inputs[f.id];
      if (input && (input.boost || input.sprintLocked)) { endChargedBeamShared(f, now); continue; } // sprint cancels
      if (input && input.freeAim) {
        // FREE POV (user 2026-10-30): the channel follows the crosshair — yaw and pitch — at the sweep rate.
        const yaw = input.aimYaw || 0;
        let delta = Math.atan2(Math.cos(yaw), Math.sin(yaw)) - curAngle;   // (the beam's angle is x-first; yaw is z-first)
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        const newAngle = curAngle + clamp(delta, -maxStep, maxStep);
        f.chargedBeamDirX = Math.cos(newAngle);
        f.chargedBeamDirZ = Math.sin(newAngle);
        const wantPitch = clamp(input.aimPitch || 0, -KEI_BEAM_MAX_PITCH, KEI_BEAM_MAX_PITCH);
        f.chargedBeamPitch += clamp(wantPitch - f.chargedBeamPitch, -maxStep, maxStep);
      } else {
        const aimX = input ? input.aimX : 0;
        const aimY = input ? input.aimY : 0;
        if (Math.abs(aimX) > KEI_BEAM_AIM_DEADZONE) {
          const newAngle = curAngle + aimX * maxStep;   // horizontal sweep
          f.chargedBeamDirX = Math.cos(newAngle);
          f.chargedBeamDirZ = Math.sin(newAngle);
        }
        if (Math.abs(aimY) > KEI_BEAM_AIM_DEADZONE) {     // vertical (pitch) sweep
          f.chargedBeamPitch = clamp(f.chargedBeamPitch - aimY * maxStep, -KEI_BEAM_MAX_PITCH, KEI_BEAM_MAX_PITCH);
        }
      }
    }
    // --- Geometry ---
    const origin = { x: f.pos.x, y: f.pos.y + PROJECTILE_MUZZLE_Y_OFFSET, z: f.pos.z };
    const dir = { x: f.chargedBeamDirX, y: 0, z: f.chargedBeamDirZ };
    const length = raycastObstacleDistance(origin, dir, BEAM_MAX_LENGTH, obstacles || []);
    const radius = (u.beam?.radius ?? HIT_RADIUS_NORMAL) * KEI_CHARGED_RADIUS_MULT;
    const beam = { ox: origin.x, oz: origin.z, dx: f.chargedBeamDirX, dz: f.chargedBeamDirZ, length };
    // Real cylinder: tilt the hit line to the steered pitch (same as the drawn
    // beam) and test each enemy's capsule against it, not an XZ wall.
    const tanY = Math.tan(f.chargedBeamPitch);
    const rrC = radius + HIT_RADIUS_NORMAL;
    // Same end-cap rule as the quick beam (2026-09-10): the hit segment stops
    // rrC short of the wall so the channel cannot register through it.
    const hitLen = Math.max(0, length - rrC);
    const cA = { x: origin.x, y: origin.y, z: origin.z };
    const cB = { x: origin.x + f.chargedBeamDirX * hitLen, y: origin.y + tanY * hitLen, z: origin.z + f.chargedBeamDirZ * hitLen };
    // --- One hit per fighter, each body as the shooter saw it (history.js) ---
    const lagMs = matchState.lagMs?.[f.id] ?? 0;
    const vt = now - lagMs;
    if (!f.chargedBeamHitIds) f.chargedBeamHitIds = [];
    for (const t of fighters) {
      if (t.id === f.id || t.hp <= 0) continue;
      if (f.chargedBeamHitIds.includes(t.id)) continue;
      if (f.team && t.team && f.team === t.team) continue;
      const body = bodyAt(matchState, t, lagMs, now);
      if (vt < body.invulnerableUntil || vt <= body.stepUntil) continue;
      const ccap = hitCapAt(body, vt); const hc = { x: body.pos.x, y: body.pos.y + 2.35 + ccap[0], z: body.pos.z };   // (crouchHit, b1105ct)
      const near = closestPointOnSegment(cA, cB, hc);
      const vdy = Math.max(0, Math.abs(near.y - hc.y) - ccap[1]);
      const hdx = near.x - hc.x, hdz = near.z - hc.z;
      if (hdx * hdx + vdy * vdy + hdz * hdz >= rrC * rrC) continue;
      // (THE SHIELD, shield.js, b1105ly: as the quick beam's)
      const csf = shieldFrameOf(matchState, t, body);
      if (csf && shieldEntryT(csf, cA.x, cA.y, cA.z, near.x, near.y, near.z) >= 0) { f.chargedBeamHitIds.push(t.id); matchState.events.push({ type: 'block', ownerId: f.id, targetId: t.id }); continue; }
      // The charged sweep channel hits softer than the quick beam / normal shot.
      const damage = u.beam?.chargedDamage ?? u.damage;
      t.hp = Math.max(0, t.hp - damage * skillTakenOf(matchState, t));
      applyHitStun(t, t.unit, u.stun?.ms ?? PROJECTILE_HIT_STUN_MS, u.stun?.moveScale ?? 0.25, now);
      t.momentumVX = 0; t.momentumVZ = 0;
      t.vel.x = 0; t.vel.y = 0; t.vel.z = 0;
      f.chargedBeamHitIds.push(t.id);
      matchState.events.push({
        type: 'hit', ownerId: f.id, targetId: t.id, damage, targetHp: t.hp,
        pos: { x: body.pos.x, y: body.pos.y, z: body.pos.z }
      });
    }
    _deleteProjectilesInBeam(matchState, beam, radius);
  }
  // End expired channels (cooldown starts here).
  for (const f of fighters) {
    if (f.chargedBeamUntil > 0 && !(f.chargedBeamUntil > now)) endChargedBeamShared(f, now);
  }
}
