// THE SKILL (b1105od; user 2026-12-01: the skill built and tuned on PT from b1105nc to b1105oc, then "Implement the skills mechanics
// to 1.0.2."): one skill a unit, by its weapon class. Its numbers and its rules are here, the same for the server's matches, the
// page's own offline matches (client main.js and skills.js, on the page's units) and the page's prediction online; its look, its
// button and its sound are the page's (client skills.js).
//   ONE A LIFE: ready from the spawn and from each respawn (a Trio respawn is a new unit with one of its own); nothing brings it back
//     ("Make the skill available at the beginning spawn and respawn." and "make the skill available only one time per unit life.");
//     none in Sudden Death ("No skills in SD mode."; matchState.suddenDeath); none in a match played with NO BURST (b1105ox; user
//     2026-12-02: a "No Burst" option on the main menu, "Also make sure the no burst option is available in online mode.":
//     matchState.noBurst, the lobby's bolt switch offline, the room's rule online, set by its host with the mode).
//   ONE MAGAZINE: the press fills the magazine ("activating the skill should instantly make the magazine full.") and takes the bloom
//     built up away ("when the skill is activated, reset the unit's bloom (if appliable)."); the skill lasts until that magazine is
//     empty ("Change all duration of skills to until the magazine is empty, just like snipers."), or, for a unit that loads round by
//     round as it goes, for a magazine's worth of shots ("For Hoshino/Haruka, and skills ends after the seventh shot. For Aris, the
//     skill ends after eight shots."); a unit down ends it. TWO MAGAZINES for the assault rifles and the SMGs (b1105ow; user
//     2026-12-02: "make the burst duration for AR and SMG units two mags instead of one.", then of the two ways put to them, the
//     first magazine's end refilled at once or reloaded as ever: "Go with option 2."): the first magazine empty, the gun reloads as
//     it always does with the skill on through the reload, and the skill ends when the second is empty (SKILL_RULES mags: the shots
//     left counted over both from the press, the server's shot counter and the page's alike).
//   THE CLASS'S NUMBERS (SKILL_RULES) while it lasts, on a copy of the unit (skillBuffedUnit): damage taken; fire rate; the bloom's
//     cap and its recovery; the dodge's length and time (every class's, b1105oj); the sniper's charge and its release floor; for a bot, the shotgun's engage
//     band 40% nearer and its dodges at the threat ("remove the lock range change for all unit during their skill time. Except
//     shotgun units.").
//   A BOT uses it once its health is down to half ("keep BOTs' activation timing as when their HP drops to 50%"); a commander's own
//     units wait for their card's button ("Wait for command").
// ONLINE (user, of the ways to send it: "online mechanics: as you suggested."): the skill lives OFF the fighter, in matchState.skills
// (beside the shields and the walls), so nothing of it rides a snapshot but two events, its start and its end ({ type: 'skill',
// id, on, life, shot0 }); a fighter's `unit`, which no snapshot carries, is the buffed copy while it lasts. A human's press is a
// tap in its input frame (skillTap: applyInput, so the page's own prediction takes it at the same tick as the server); a
// commander's card is a message (server index.js skill:use); a bot's is the server's (botUseSkill). The page seeds its prediction
// from the events it has seen (seedSkill) and its prediction ends the skill as the server does (tickSkills, every tick).
import { STEP_DISTANCE } from './constants.js';

export const SKILL_CLASS_KEYS = { 'Assault Rifle': 'AR', 'Submachine Gun': 'SMG', 'Shotgun': 'SG', 'Machine Gun': 'MG', 'Rifle': 'RF', 'Sniper Rifle': 'SR' };
// the class's effect on the page (fx) and its numbers: damage taken (taken, a share), fire rate (rate), the bloom's cap above the
// gun's spread (bloomCap, a share of it) and its recovery (bloomRecover), the dodge's length (step) and time (stepMs), a bot's engage
// band's middle (band, a share of its lock range) and its dodges at the threat (dodgeForward), the sniper's full charge (chargeMs)
// and its release floor (floorMs). Damage taken: b1105nv's plan less a tenth (b1105oc; user: "+10% more damage resistance to all
// unit during their skill time. For example, -20% received damage becomes -30%."), the shotgun's half at b1105ny ("make SG's -30%
// received damage -50% instead.") less that tenth too. The dodge 1.5 times as far over 0.4 s, the shotgun's, every class's from
// b1105oj (user: "give all other skills the 1.5distance/0.4sec dodge from SG skill. The BOTs keep the vertical direction dodge."): a
// bot of another class still dodges across the threat's line (no dodgeForward), the shotgun's alone at it.
export const SKILL_RULES = {
  AR: { fx: 'wind', taken: 0.7, rate: 1.1, step: 1.5, stepMs: 400, mags: 2 },   // (mags: how many magazines it lasts, 1 where none is said; b1105ow)
  SMG: { fx: 'wind', taken: 0.7, bloomCap: 0.8, step: 1.5, stepMs: 400, mags: 2 },
  SG: { fx: 'chi', taken: 0.4, step: 1.5, stepMs: 400, band: 0.6, dodgeForward: true },
  MG: { fx: 'bolt', taken: 0.7, rate: 1.1, bloomCap: 0.8, step: 1.5, stepMs: 400 },
  RF: { fx: 'bolt', taken: 0.7, bloomRecover: 1.1, step: 1.5, stepMs: 400 },
  SR: { fx: 'scope', taken: 0.6, chargeMs: 500, floorMs: 0, step: 1.5, stepMs: 400 },
};

// the unit as it stands without the skill (the buffed copy keeps it, out of sight of every loop and every copy)
export const skillBaseOf = (unit) => (unit && unit.__skillBase) || unit;
// the class: the part of the unit's name after the slash
export const skillClassOf = (unit) => SKILL_CLASS_KEYS[((skillBaseOf(unit)?.name || '').split('/')[1] || '').trim()] || 'AR';
// half the unit's total health: a bot's skill waits for its health to be down to it
export const skillHalfHp = (unit) => 0.5 * (skillBaseOf(unit)?.hp ?? 100);
// the shots the skill has left: the magazine's rounds, or, for a unit that loads round by round as it goes, a magazine's worth
// less the shots fired since the press; a class that lasts more than one magazine (the assault rifles and the SMGs, two, b1105ow)
// its magazines' worth less the shots since the press, so the reload between them leaves it on
const skillMagsOf = (base) => SKILL_RULES[skillClassOf(base)]?.mags || 1;
export function skillShotsLeft(base, shots, ammo) {
  const mag = base?.magCapacity || 1, n = skillMagsOf(base);
  return base?.autoReload || n > 1 ? Math.max(0, n * mag - (shots || 0)) : Math.max(0, ammo ?? 0);
}
// every shot the skill gives (the page's button, its ring running down over all of them)
export const skillShotsAll = (base) => skillMagsOf(base) * (base?.magCapacity || 1);
// the unit's copy with the class's numbers on it (the page's units and the sim's alike: the same fields)
export function skillBuffedUnit(base, rule = SKILL_RULES[skillClassOf(base)]) {
  const u = { ...base };
  Object.defineProperty(u, '__skillBase', { value: base });
  if (rule.rate && base.fireCooldownMs) { u.fireCooldownMs = base.fireCooldownMs / rule.rate; if (base.firePerMinute) u.firePerMinute = base.firePerMinute * rule.rate; }
  if (rule.bloomCap && base.bloomCap != null) { const sa = base.spreadAngle ?? 0; u.bloomCap = sa + Math.max(0, base.bloomCap - sa) * rule.bloomCap; }
  if (rule.bloomRecover && base.bloomRecoverPerSec != null) u.bloomRecoverPerSec = base.bloomRecoverPerSec * rule.bloomRecover;
  if (rule.step) u.stepDistance = (base.stepDistance ?? STEP_DISTANCE) * rule.step;
  if (rule.stepMs) u.stepDurationMs = rule.stepMs;
  if (rule.band) u.botBandScale = rule.band;
  if (rule.dodgeForward) u.botDodgeForward = true;
  if (base.sniperCharge && rule.chargeMs != null) u.chargeMs = rule.chargeMs;
  if (base.sniperCharge && rule.floorMs != null) u.sniperFloorMs = rule.floorMs;
  return u;
}

// ---- the shared sim's fighters (the server's matches, the page's prediction)
// The skill of the seat's unit now: { f, the life it belongs to; used; on; base, the unit without it; shot0, the shots fired
// before the press }. A new unit in the seat (a Trio respawn) has a skill of its own: the last one's, if it was on, ends with it.
function stateOf(matchState, id) {
  const f = matchState.fighters[id]; if (!f) return null;
  const all = matchState.skills ?? (matchState.skills = {});
  let s = all[id];
  if (!s || s.f !== f) {
    if (s && s.on) endSkill(matchState, id, s);
    s = all[id] = { f, used: false, on: false, base: null, shot0: 0 };
  }
  return s;
}
function endSkill(matchState, id, s) {
  if (skillBaseOf(s.f.unit) === s.base) s.f.unit = s.base;
  s.on = false;
  matchState.events?.push({ type: 'skill', id, on: false, life: s.f.rosterIdx ?? 0 });
}
// the share of a hit's damage the target takes (1 with no skill on)
export function skillTakenOf(matchState, target) {
  const s = target && matchState.skills?.[target.id];
  return s && s.on && s.f === target ? SKILL_RULES[skillClassOf(s.base)].taken : 1;
}
// whether the seat's unit has its skill on
export function skillOnOf(matchState, id) {
  const s = matchState.skills?.[id];
  return !!(s && s.on && s.f === matchState.fighters[id]);
}
// The press: the unit standing, its skill not yet used this life, not Sudden Death (matchState.suddenDeath) and not a match played
// with NO BURST (matchState.noBurst, b1105ox: a player's press, a commander's card and a bot's own all come here). The class's copy of
// the unit on it, the magazine full (a reload under way dropped), the bloom gone; the start told (an event).
export function useSkill(matchState, id, now) {
  if (matchState.suddenDeath || matchState.noBurst) return false;
  const s = stateOf(matchState, id), f = s?.f;
  if (!f || !(f.hp > 0) || s.used || s.on) return false;
  const base = skillBaseOf(f.unit), rule = SKILL_RULES[skillClassOf(base)];
  s.used = true; s.on = true; s.base = base; s.shot0 = f.shotsFired ?? 0;
  f.unit = skillBuffedUnit(base, rule);
  if (base.magCapacity != null) { f.ammo = base.magCapacity; f.reloadingUntil = 0; f.reloadTickStartAt = 0; }
  if (f.bloom > 0) f.bloom = 0;
  matchState.events?.push({ type: 'skill', id, on: true, life: f.rosterIdx ?? 0, shot0: s.shot0 });
  return true;
}
// OFFLINE, THE PAGE'S OWN WAIT (client skills.js offlineFrame; the server's is index.js skillWaitsForCommander): does a unit's skill wait for
// its card's button? In the command view your own two do, yours and your teammate's ("Wait for command") — unless the match is only
// watched (b1105pk; user 2026-12-04: "When user is in spectator mode, even in commander view, the unit should use their burst on their
// own."): in Spectator mode a bot plays the viewer's unit and none is theirs to command, so each presses at half as every bot does.
// The cards' buttons are not this rule's: a press on one sets its unit's skill off whenever it is ready ("even in spectator command mode
// where BOT uses their burst on their own, player can still activate it earlier manually.").
export function skillWaitsForCard({ commandView, spectating, own }) { return !!commandView && !spectating && !!own; }
// A bot's press (the server's, for the seats it drives and no commander waits on): once its health is down to half.
export function botUseSkill(matchState, id, now) {
  const f = matchState.fighters[id];
  if (!f || !(f.hp > 0) || f.hp > skillHalfHp(f.unit) + 1e-6) return false;
  return useSkill(matchState, id, now);
}
// Every tick (tickMatch, last): a skill whose magazine is spent, or whose unit is down, ends; a seat's new unit gets its own.
export function tickSkills(matchState) {
  if (!matchState.skills) return;
  for (const id in matchState.fighters) {
    const s = stateOf(matchState, id); if (!s || !s.on) continue;
    const f = s.f;
    if (!(f.hp > 0) || !(skillShotsLeft(s.base, (f.shotsFired ?? 0) - s.shot0, f.ammo) > 0)) endSkill(matchState, id, s);
  }
}
// The page's prediction, rebuilt from each snapshot: the seat's skill as the events it has seen say (used this life; on, from
// shot0) — the copy of the unit on the fighter while it is on (one copy a unit, kept: the prediction is rebuilt every tick).
const seedCopies = new WeakMap();
export function seedSkill(matchState, id, used, on, shot0 = 0) {
  const f = matchState.fighters[id]; if (!f || !used) return;
  const all = matchState.skills ?? (matchState.skills = {});
  const base = skillBaseOf(f.unit);
  all[id] = { f, used: true, on: !!on, base, shot0 };
  if (on) { let u = seedCopies.get(base); if (!u) seedCopies.set(base, u = skillBuffedUnit(base)); f.unit = u; }
}
