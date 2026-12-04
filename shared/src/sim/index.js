// Public entry point for the shared sim. Server and (eventually) client
// import everything they need from here.

export * from './constants.js';
export * from './math.js';
export * from './state.js';
export { getArena, getArenaObstacles, getArenaSurfaces, getArenaSpawns, getArenaLadders, getArenaPads, getArenaBounds, getGeneratedObstacles, registerGeneratedData, hasGeneratedData, dropGeneratedData, generatedDataFile, FILE_DATA_MAPS } from './arena.js';
export { onLadder, ladderAt, ladderFootZone, ladderTopZone, ladderMount, ladderRelease, ladderIntentOf, ladderJumpPress, ladderHumanInput, ladderTryMount, ladderBotStep, ladderTick, ladderNormal, ladderRow, ladderGrabPoint, ladderTangent, ladderOffsetAt, ladderColumnAt, ladderExitAt, LADDER_SPAN_END, LADDER_SPAN_LINK_STEP, ladderApproach, ladderPress, LADDER_GRAB_FRONT, LADDER_GRAB_BACK, LADDER_GRAB_SIDE, LADDER_TOP_RADIUS, LADDER_GRAB_MID, LADDER_APPROACH_FRONT, LADDER_PRESS_MS } from './ladder.js';
export { PAD_HOLD_MS, PAD_CLEAR, padCharging, padZone, padAt, padChargeProgress, padArrive, padHumanInput, padBotStep, padRow } from './pads.js';   // the transporters (pads.js; b1105fk)
export {
  segmentHitsObstacle,
  unitOverlapsObstacle,
  walkSegmentBlocked,
  resolveUnitObstacleCollisions,
  groundHeightAt,
  surfaceHeightAtXZ,
  projectileHitsSurface,
  getGroundLevelY,
  obstaclesNearSegment,
  obstaclesNearPoint,
  segmentObstacleImpactT,
  surfaceImpactT
} from './physics.js';
export {
  tickBoost,
  inheritMomentum,
  applyMomentum,
  applyRepulsion,
  integrateFighter,
  integrateHorizontal,
  integrateVertical,
  dampHorizontal,
  faceTowards
} from './movement.js';
export {
  tickAmmo,
  attemptFire,
  tickSniperCharge,
  clearIncomingHoming,
  tryStartStep,
  tickStep,
  sweepStep,   // (THE DODGE'S WAY TRIED PIECE BY PIECE, b1105mb: the offline client's dodge uses the same rule)
  steerStep,   // (THE DODGE GUIDED, b1105ms: the same)
  slideStep,   // (THE PLAYER'S DODGE AT AN OBJECT, b1105mw: the offline client's player's dodge uses the same rule)
  relayStep,
  tryStartJump,
  startDash,
  reloadHolds
} from './actions.js';
export {
  spawnProjectiles, tickProjectiles, applyHitStun,
  // Shotgun volley pattern math — shared by the sim, the offline renderer,
  // and the online snapshot mirror so pellet hitboxes and visuals can never
  // drift apart.
  volleyAxes, volleyPelletOffset, volleySpreadFactor
} from './projectiles.js';
export { tickBot, pickBotTargetId, botHasLineOfSight } from './ai.js';
export { mateSpawnFor } from './spawn.js';
export { bloomMax, effectiveSpread, bloomAfterShot, bloomAfterTime, bloomFraction, sureHitDistance, withinSureHit, botGateDistance, botMayFire, botNoteShot, botClearFireRule } from './bloom.js';
export { buildNavGrid, findPathOnGrid, findFiringPath, findHiddenSpot, smoothPath, attachLadderLinks } from './navgrid.js';
export { tickMatch, applyInput, emptyInput, updateLocks } from './tick.js';
export { SKILL_RULES, SKILL_CLASS_KEYS, skillBaseOf, skillClassOf, skillHalfHp, skillShotsLeft, skillShotsAll, skillBuffedUnit, skillTakenOf, skillOnOf, useSkill, botUseSkill, tickSkills, seedSkill, skillWaitsForCard } from './skill.js';   // THE SKILL (b1105od)
export { trackShields, shieldFrameOf, shieldEntryT, shieldPosesOf, nearestOnLine } from './shield.js';   // THE SHIELD (b1105ly)
export { nearestEnemyId, aimTargetOf } from './aim.js';   // (free pov, user 2026-10-30)
export {
  setMoveOrder, setForceLock, setStance, isHideOrdered, clearCommands, clearMoveOrder, getCommands, ensureCommands,
  commandTargetIdOf, tickCommandDriver, setAllyTactic
} from './command.js';
export { ALLY_TACTIC_KINDS, ALLY_TACTIC_NO_END, tacticOf, tacticSettle, setTactic, tacticEcho } from './tactic.js';   // THE ALLY TACTIC (b1105gq)
export { ALLY_MSG_KINDS, ALLY_MSG_TEXT, ALLY_MSG_SHOW_MS, ALLY_MSG_COOLDOWN_MS, ALLY_MSG_SLACK_MS, allyMsgMate, allyMsgTo } from './allymsg.js';   // THE TEAMMATE'S MESSAGES (b1105js)
