import express from 'express';
import http from 'node:http';
import cors from 'cors';
import { Server } from 'socket.io';
import {
  createMatchState,
  respawnFighterNext,
  buildSnapshotFor,
  tickMatch,
  tickBot,
  pickBotTargetId,
  commandTargetIdOf,
  tickCommandDriver,
  clearCommands,
  clearMoveOrder,
  getCommands,
  setMoveOrder,
  setForceLock,
  setStance,
  isHideOrdered,
  ensureCommands,
  setAllyTactic,
  tacticEcho,
  ALLY_TACTIC_KINDS,
  ALLY_TACTIC_MIN_INTERVAL_MS,
  allyMsgTo,
  emptyInput,
  TICK_RATE_MS,
  TICK_DT,
  UNIT_DATA,
  MAP_DATA,
  GLINT_CONFIRM_CAP_MS,
  useSkill,      // THE SKILL (shared skill.js; b1105od): a commander's card
  botUseSkill    // and a bot's own, once its health is down to half
} from '@gvg/shared/src/sim/index.js';
import { SD_START_HOLD_MS, INTRO_MS } from '@gvg/shared/src/sim/constants.js';
import { beginLoadWait, loadWaitDone, loadWaitOver } from '@gvg/shared/src/sim/loadwait.js';   // THE LOADING WAIT (b1105hh)
import { END_CHOICES, endVerdict, endHoldLeft, leftSeats } from '@gvg/shared/src/sim/rematch.js';   // THE END OF A MATCH (b1105is)
import { warmSimulation, warmMap } from './warmup.js';
import { normalizeFrame, enqueueFrame, consumeFrames, drainQueue } from '@gvg/shared/src/sim/inputqueue.js';

// Slot ids match the shared-sim fighter ids one-to-one. In 1v1 only p1/p2
// are active; in 2v2 p3/p4 join. p1+p3 = team A, p2+p4 = team B (matches
// createMatchState's team assignment).
const SLOT_IDS = ['p1', 'p2', 'p3', 'p4'];
// Command orders share a per-slot rate limiter (≤2/s; latest wins) — every
// move order runs a server-side pathfind, so spam is a CPU vector.
const ORDER_MIN_INTERVAL_MS = 500;
// Bot route searches (findHiddenSpot) of one tick share this CPU budget
// (owner 2026-10-07, "online SD is very lag"): the Sudden Death brain runs a
// Dijkstra every 150-250 ms per bot, 9-18 ms each and up to 70 ms on a fast
// core — on the free instance that stalled the 16 ms tick. A Sudden Death
// search past the deadline PARKS and continues next tick on the same stage
// (resumable, 2026-10-08 — before, a cut search counted as "nothing found",
// and on a slow host every far stage failed); the plain brain's hide search
// still ends like one out of pops and retries at its cadence.
// 2 ms since 2026-10-25 (6 before; user: "smoothness over the bots' route"): with the route searches resumable the slice is
// spent nearly every tick while any bot's search is pending, and on the free instance's tenth of a core 6 ms of wall clock
// was a third of the tick for a tenth of the progress a fast core makes — the tick ran late every time and the players'
// prediction snapped back. A route now lands in more ticks (a cross-map route on Compound: ~90 ms of work on that core,
// ~45 ticks at 2 ms) and the bots walk toward the target meanwhile.
const SEARCH_BUDGET_MS = 2;
// A tick that starts this much after the previous one is a late tick: the loop is behind, and it grants no search at all
// (matchState.searchClosed) rather than add to the delay.
const LATE_TICK_GAP_MS = TICK_RATE_MS * 1.5;
// The empty frames every slot reads during a Sudden Death start hold.
const HOLD_INPUTS = { p1: emptyInput(), p2: emptyInput(), p3: emptyInput(), p4: emptyInput() };
function activeSlots(mode) {
  return mode === '2v2' ? SLOT_IDS : SLOT_IDS.slice(0, 2);
}
function teamOf(slot) {
  return (slot === 'p1' || slot === 'p3') ? 'A' : 'B';
}
// THE SKILL (b1105od): a seat whose skill waits for a commander's card — a command-mode human's own unit, and a unit that was a bot
// at the start on a side with a commander (the orders' own rule: orderGate)
function skillWaitsForCommander(lobby, id) {
  if (lobby.commandSlots.has(id)) return true;
  if (!lobby.startBotSlots.has(id)) return false;
  for (const c of lobby.commandSlots) if (teamOf(c) === teamOf(id)) return true;
  return false;
}

const app = express();
app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ ok: true, uptime: process.uptime(), lobbies: lobbies.size });
});

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// Multi-lobby. Each lobby is one independent match (or waiting room). A new
// player joins the first available 'waiting' lobby with an empty active
// slot; if none exists, a fresh lobby is created and they become p1 (host).
// socket.io rooms (socket.join(lobby.id)) isolate broadcasts per-lobby so
// events from one match never leak into another.
const lobbies = new Map();           // id -> Lobby
const socketToLobby = new Map();     // socket.id -> lobby.id
let _nextLobbyId = 1;

function createLobby() {
  const id = `L${_nextLobbyId++}`;
  const lobby = {
    id,
    players: new Map(),               // socket.id -> 'p1'..'p4' | 'spectator'
    match: null,
    state: 'waiting',                 // 'waiting' | 'active' | 'ended'
    mode: '1v1',                      // '1v1' | '2v2' — host pushes via match:set-mode
    mainMode: 'sd',                   // 'sd' ("Duel") | 'trio' — host pushes via match:set-mode
    noBurst: false,                   // NO BURST (b1105ox; user 2026-12-02: "Also make sure the no burst option is available in online mode."): no unit's BURST in this room's matches (shared skill.js useSkill) — host pushes via match:set-mode { noBurst }, as the rules below
    suddenDeath: false,               // SUDDEN DEATH rules (owner 2026-10-07, "make it available online"): everyone at 1 HP, bots on the SD brain, no sniper rifles — host pushes via match:set-mode { suddenDeath }. (Not mainMode 'sd', which is Duel.)
    botSlots: new Set(),              // slots filled with bots while state==='active'
    startBotSlots: new Set(),         // botSlots FROZEN at match start — the commandable set (owner 2026-08-22): a mid-match disconnect's leftover bot is never adopted
    commandSlots: new Set(),          // HUMAN slots playing command mode (bot-driven + orders); populated in phase 3 R3
    botUnits: {},                     // slot -> host-chosen bot unit (Duel: key; Trio: [k,k,k])
    glintCharges: new Map(),          // slot -> "slot:chargeStartAt" of the last seen charge (floating-unlock bookkeeping)
    inputs: {
      p1: emptyInput(), p2: emptyInput(), p3: emptyInput(), p4: emptyInput()
    },
    lastAcked: { p1: -1, p2: -1, p3: -1, p4: -1 },
    inputQueue: { p1: [], p2: [], p3: [], p4: [] },   // the humans' frames waiting their tick (shared/src/sim/inputqueue.js, 2026-10-25)
    config: {
      p1: { unitKey: null, unitKeys: null, mapKey: null, viewMode: 'classic' },
      p2: { unitKey: null, unitKeys: null, mapKey: null, viewMode: 'classic' },
      p3: { unitKey: null, unitKeys: null, mapKey: null, viewMode: 'classic' },
      p4: { unitKey: null, unitKeys: null, mapKey: null, viewMode: 'classic' }
    },
    lastOrderAt: { p1: 0, p2: 0, p3: 0, p4: 0 },   // command-order rate limiter
    skillOrders: new Set(),           // THE SKILL (b1105od): the slots a commander's card set off, taken at the next tick (tickLobby 2.5)
    lastTacticAt: { p1: 0, p2: 0, p3: 0, p4: 0 },  // the ally tactic's, per unit called (ally:tactic)
    lastMsgAt: { p1: 0, p2: 0, p3: 0, p4: 0 },     // the teammate's messages', per sender (ally:msg)
    rematchRequested: { p1: false, p2: false, p3: false, p4: false },
    endChoice: { p1: null, p2: null, p3: null, p4: null },   // THE END OF A MATCH (b1105is): each seat's 'rematch' | 'reselect', null until chosen
    modeLocked: false,                // the mode — Duel | Trio, 1v1 | 2v2, the rules — stands once the room has played a match
    mapKey: null,                     // the last match's map: the room's own, whoever hosts (a rematch with the host gone)
    reselects: 0,                     // how often the room has gone back to its waiting room to pick again
    endLeftAt: 0,                     // when a player last left the END PAGE of the match just over (0: nobody has) — the room holds a moment after it
    endHoldTimer: null,               // the look at the room that is due when that hold is over
    startedAt: 0,
    endedAt: 0,
    winnerId: null
  };
  lobbies.set(id, lobby);
  console.log(`[lobbies] created ${id} (total ${lobbies.size})`);
  return lobby;
}

function destroyLobby(lobby) {
  clearTimeout(lobby.endHoldTimer);
  lobbies.delete(lobby.id);
  console.log(`[lobbies] destroyed ${lobby.id} (total ${lobbies.size})`);
}

// Pick the lobby a new connection should land in. Strategy:
//   1. Reuse any 'waiting' lobby that has an empty active slot (humans
//      who arrive while a match is queueing get pooled together).
//   2. Otherwise spawn a fresh lobby — the new player becomes p1 (host).
// We deliberately do NOT match on lobby.mode at connect-time because the
// client can't communicate its preferred mode until after assignment. The
// "preferred mode" comes through as the host's match:set-mode message.
function pickLobbyForJoin() {
  for (const lobby of lobbies.values()) {
    if (lobby.state !== 'waiting') continue;
    const active = activeSlots(lobby.mode);
    const occ = occupiedSlotsOf(lobby);
    if (occ.size < active.length) return lobby;
  }
  return createLobby();
}

function lobbyForSocket(socket) {
  const id = socketToLobby.get(socket.id);
  return id ? lobbies.get(id) : null;
}

function occupiedSlotsOf(lobby) {
  const slots = new Set();
  for (const v of lobby.players.values()) {
    if (SLOT_IDS.includes(v)) slots.add(v);
  }
  return slots;
}

// The unit a bot in slot `s` should use: the host's per-slot pick if set, else
// the per-mode default (1v1 → Saori/unit1; 2v2 → cycle unit1..unit6 by slot).
// The stored pick may be a Trio roster array — its lead unit stands in for
// Duel semantics.
function botUnitKeyFor(lobby, s) {
  const stored = lobby.botUnits[s];
  if (stored) return Array.isArray(stored) ? stored[0] : stored;
  if (lobby.mode === '1v1') return 'unit1';
  const idx = activeSlots(lobby.mode).indexOf(s);
  return sdUnitKey(lobby, ['unit1', 'unit2', 'unit3', 'unit4', 'unit5', 'unit6'][(idx >= 0 ? idx : 0) % 6]);
}

// SUDDEN DEATH and the sniper rifles (owner 2026-10-10, "if the human chooses
// it manually, it should appear"): only the picks nobody made skip them — the
// per-slot DEFAULT a bot gets when the host picked nothing (and the Random /
// All Random cards, client side). A pick made by hand — a player's own unit
// or roster, the host's unit for a bot — stands as picked, sniper or not.
function isSniperKey(k) {
  return !!UNIT_DATA[k]?.sniperCharge;
}
function sdUnitKey(lobby, k) {
  return lobby.suddenDeath && isSniperKey(k) ? 'unit1' : k;
}

// Trio roster for a bot slot: the host's 3-pick if stored, else 3 copies of
// the slot's Duel unit (a stored single key also expands ×3).
function botRosterFor(lobby, s) {
  const stored = lobby.botUnits[s];
  if (Array.isArray(stored) && stored.length === 3) return stored;
  const k = botUnitKeyFor(lobby, s);
  return [k, k, k];
}

// Trio roster for any active slot (human or bot). Humans without a full
// 3-pick fall back to 3 copies of their Duel unit (or unit1).
function rosterForSlot(lobby, s, occupied) {
  if (occupied.has(s)) {
    const cfg = lobby.config[s];
    if (Array.isArray(cfg.unitKeys) && cfg.unitKeys.length === 3) return cfg.unitKeys.slice();
    const k = cfg.unitKey || 'unit1';
    return [k, k, k];
  }
  return botRosterFor(lobby, s);
}

function isValidRoster(v) {
  return Array.isArray(v) && v.length === 3 && v.every((k) => typeof k === 'string' && UNIT_DATA[k]);
}

function startMatchFor(lobby) {
  const startTime = Date.now();
  // (b1105is: the room's own map where the host's seat names none — a rematch with the host gone and nobody in that seat)
  const mapKey = lobby.config.p1.mapKey ?? lobby.mapKey ?? 'arena1';
  lobby.mapKey = mapKey;
  lobby.modeLocked = true;   // (THE END OF A MATCH: a room that has played keeps its mode)
  clearTimeout(lobby.endHoldTimer);
  lobby.endLeftAt = 0;
  const slots = activeSlots(lobby.mode);
  const occupied = occupiedSlotsOf(lobby);

  lobby.botSlots.clear();
  for (const s of slots) {
    if (!occupied.has(s)) lobby.botSlots.add(s);
  }
  // Freeze the match-start bot set: these are the slots a same-team
  // commander may drive (owner 2026-08-22). Deliberately NOT live
  // lobby.botSlots — a disconnected human's unit becomes a bot mid-match
  // but is never adopted as commandable.
  lobby.startBotSlots = new Set(lobby.botSlots);
  // Command-mode humans: bot-driven + order-driven for the whole match
  // (owner: the queue-room choice is final; V-toggle stays offline-only).
  lobby.commandSlots.clear();
  for (const s of slots) {
    if (occupied.has(s) && lobby.config[s].viewMode === 'command') {
      lobby.commandSlots.add(s);
    }
  }

  // Resolve unit keys for every active slot (human or bot).
  const unitFor = (s) => {
    const human = occupied.has(s);
    const cfg = lobby.config[s].unitKey;
    if (human && cfg) return cfg;
    // Bot: host-chosen per-slot unit if set, else the per-mode default.
    return botUnitKeyFor(lobby, s);
  };

  // Trio: every active slot gets an ordered 3-unit roster (humans from
  // their 3-pick, bots from the host's picks / ×3 defaults).
  let rosters = null;
  if (lobby.mainMode === 'trio') {
    rosters = {};
    for (const s of slots) rosters[s] = rosterForSlot(lobby, s, occupied);
  }

  // The map's data and grid are read BEFORE the match is made (b1105pi): a modelled map's collision data is a file since 2026-10-29, and
  // createMatchState asks for the arena — a match started on such a map before the boot pass had reached it threw there and took the
  // server down (found with CQB, the eleventh map of the pass; the same on Neon in the build before). A no-op after the boot warm-up.
  warmMap(mapKey);
  lobby.match = createMatchState({
    mapKey,
    mode: lobby.mode,
    p1UnitKey: unitFor('p1'),
    p2UnitKey: unitFor('p2'),
    p3UnitKey: unitFor('p3'),
    p4UnitKey: unitFor('p4'),
    rosters,
    startTime
  });
  // Spread seed (2026-10-15): one random number per match, sent once in
  // match:start; server and client sample every round's direction from it
  // (see the shared spawnProjectiles). Never in a snapshot.
  lobby.match.shotSeed = (Math.random() * 4294967296) >>> 0;
  // (the map's nav grid is built by the warmMap above — not at the first bot search: in Sudden Death that was the hold's release)
  // SUDDEN DEATH (owner 2026-10-07): every fighter starts at 1 HP (the HP
  // bars hide client-side; the shared sim's damage path is unchanged — the
  // first landed round ends the unit), and the bot-filled slots run the SD
  // brain (shared ai.js, flag fighter.botSD). Command-mode humans keep the
  // plain brain under their orders.
  lobby.match.suddenDeath = lobby.suddenDeath;
  lobby.match.noBurst = lobby.noBurst;   // NO BURST (b1105ox): the room's rule on the match, read by the shared useSkill
  // START HOLD (owner 2026-10-07, "character already starts moving when
  // banner is still there"): the match stands still until holdUntil —
  // tickLobby ignores inputs and skips the bots, the clients mute their own
  // frames (they read holdUntil off the snapshot).
  // EVERY MATCH since b1105gz (THE GAME-START INTRO, constants.js INTRO_MS): held for the intro's length — the two team
  // shots and START — and, in Sudden Death, for the banner after it (SD_START_HOLD_MS; the banner alone until then, and a
  // match of the other rules not held at all). `introUntil` is the moment START is gone: the clients lay the intro's
  // sequence back from it (it rides match:start and every snapshot, as holdUntil does), so a client that came to the
  // match late — its map still loading — joins the intro where everyone is and starts with everyone. No spawn immunity
  // follows the hold (state.js createMatchState, b1105gz), and every bot's first round waits 650 ms past it, as offline.
  // THE LOADING WAIT (b1105hh, loadwait.js): the hold does not begin now but when every player's page has said its
  // match's things are in hand (`match:loaded`, below), and LOAD_WAIT_MAX_MS after the start at the latest. Waited for:
  // the seats whose pages said, as they connected, that they report their loading (the handshake's `auth.loadWait`) — a
  // page older than this build says nothing, would never report, and is not waited for; a bot's seat and a spectator
  // have nothing to wait for. Until the wait is over `introUntil` and `holdUntil` stand at the LATEST they can be — the
  // wait's whole length, then the hold — so the match is held throughout (tickLobby) and an older page, which reads
  // those two alone, stays on its intro's first frame; `loadUntil` (match:start and every snapshot; 0 once the wait is
  // over, or with nobody to wait for) tells a page of this build that the clock has not started: it stays on its
  // loading screen. With nobody to wait for the hold begins now, as it always did.
  const loaders = [];
  for (const [sid, seat] of lobby.players) if (slots.includes(seat) && io.sockets.sockets.get(sid)?.handshake?.auth?.loadWait) loaders.push(seat);
  lobby.match.loadWait = beginLoadWait(loaders, startTime);
  lobby.match.loadUntil = lobby.match.loadWait ? lobby.match.loadWait.until : 0;
  for (const s of slots) {
    const f = lobby.match.fighters[s];
    if (!f) continue;
    if (lobby.suddenDeath) f.hp = 1;
    if (lobby.botSlots.has(s) && lobby.suddenDeath) f.botSD = true;
  }
  stampMatchHold(lobby, lobby.match.loadWait ? lobby.match.loadWait.until : startTime);
  // Command side-table entries for every driven command-side slot up front
  // (owner 2026-09-26): the automatic reload hide lands on the entry (badge
  // + order wipe), so it must exist before any order was ever given.
  for (const s of new Set([...lobby.botSlots, ...lobby.commandSlots])) ensureCommands(lobby.match, s);
  lobby.state = 'active';
  lobby.skillOrders.clear();   // (THE SKILL, b1105od: no card press carried over from the last match)
  for (const s of SLOT_IDS) {
    lobby.inputs[s] = emptyInput();
    lobby.lastAcked[s] = -1;
    lobby.inputQueue[s] = [];
    lobby.rematchRequested[s] = false;
    lobby.endChoice[s] = null;
  }
  lobby.startedAt = startTime;
  lobby.endedAt = 0;
  lobby.winnerId = null;
  io.to(lobby.id).emit('match:start', { startTime, mapKey, mode: lobby.mode, mainMode: lobby.mainMode, suddenDeath: lobby.suddenDeath, noBurst: lobby.noBurst, loadUntil: lobby.match.loadUntil, introUntil: lobby.match.introUntil, holdUntil: lobby.match.holdUntil, shotSeed: lobby.match.shotSeed });
  emitLobbyConfig(lobby);
  console.log(`[${lobby.id}] ${lobby.mode}${lobby.suddenDeath ? ' SUDDEN DEATH' : ''}${lobby.noBurst ? ' NO BURST' : ''} match started (bots: ${Array.from(lobby.botSlots).join(',') || 'none'}; loading wait: ${loaders.join(',') || 'none'})`);
}

// the match's hold, its clock started at `t0`: the game-start intro's length from there and, in Sudden Death, the banner
// after it; every bot's first round 650 ms past it (offline parity). Stamped at the match's start — at once with nobody
// to wait for, else at the latest the wait allows — and again when THE LOADING WAIT is over (b1105hh).
function stampMatchHold(lobby, t0) {
  const m = lobby.match;
  m.introUntil = t0 + INTRO_MS;
  m.holdUntil = m.introUntil + (lobby.suddenDeath ? SD_START_HOLD_MS : 0);
  for (const s of lobby.botSlots) { const f = m.fighters[s]; if (f) f.nextFireAt = m.holdUntil + 650; }
}
// THE LOADING WAIT over (b1105hh): every waited page has loaded or left — the clock starts now — or the time has run
// out — it starts where it stood, at the wait's end. The pages read the new moments off their next snapshot.
function releaseLoadWait(lobby, now) {
  const w = lobby.match?.loadWait;
  if (!w) return;
  const late = [...w.waiting];
  lobby.match.loadWait = null;
  lobby.match.loadUntil = 0;
  stampMatchHold(lobby, late.length ? w.until : now);
  console.log(`[${lobby.id}] loading wait over after ${now - lobby.startedAt} ms (${late.length ? 'time out, still loading: ' + late.join(',') : 'all loaded'})`);
}

function endMatchFor(lobby, winnerId, reason) {
  if (lobby.state !== 'active') return;
  lobby.state = 'ended';
  lobby.endedAt = Date.now();
  lobby.winnerId = winnerId;
  io.to(lobby.id).emit('match:end', { winnerId, reason, endedAt: lobby.endedAt });
  emitLobbyConfig(lobby);   // (THE END OF A MATCH, b1105is: the end page reads who is still here, who left and who chose what off the room's config)
  console.log(`[${lobby.id}] match ended — winner: ${winnerId ?? 'none'} (${reason})`);
}

// ---- THE END OF A MATCH (shared rematch.js; b1105is, user 2026-11-16: "Revamp the current online rematches flow. Currently
// there are only rematch and leave options, any player's wouldn't know if opponents have left. I want there be
// rematch/reselect/leave options, where reselect will let host to reselect the map and both sides to reselect their units.
// The mode could not be changed though. And player should be notified that other human player has left and be replaced by
// BOT.") ---------------------------------------------------------------------------------------------------------------
// A match over, every seated player chooses REMATCH or RESELECT (`match:end-choice`; a page of before sends
// `match:rematch-request`, which is a REMATCH), and may change the choice until the room moves. The room moves when
// everyone who still sits has chosen (endVerdict) — and is looked at again when somebody leaves, so nobody waits for a
// player who has gone (until then a REMATCH asked for before the other left waited for ever); after a leaving at the
// end page it holds a moment first, so that the pages can say who went (settleEnded):
//   everyone REMATCH   the match starts again: the same map (the room's own, lobby.mapKey), the same units and seats; a
//                      seat nobody sits in is a bot's. It needs no host — the host may be the one who left.
//   one RESELECT       the room goes back to its waiting room (beginReselect): every pick is cleared — each player picks
//                      a unit again and the host a map, their pages marking the last ones — the mode stands
//                      (lobby.modeLocked: match:set-mode is refused in a room that has played), and the room is an open
//                      waiting room like a new one: a new player may take a free seat, a 2v2's players may change sides,
//                      and the host starts the match.
// What the pages are told rides lobby:config, which is sent at the match's end too: each seat's choice (endChoice), and
// the seats whose player left since the match began (leftSlots) — in mid-match, where a 2v2's unit plays on as a bot, or
// at the end page; such a seat is a bot's in the next match.
// SEATS DO NOT CHANGE HANDS WHILE A ROOM STANDS ENDED. The end page names its rows by the match's seats and reads who is
// still here, who left and who chose what by them. So a host who leaves at the end page is not replaced THERE (until
// b1105is the longest-seated player was moved into p1 at once — which also turned that player's verdict round, their page
// working "my side" out from its seat): the next host is made when the room goes back to waiting, where a host is needed
// and seats are free to change anyway. And a host who left a 2v2 in mid-match left a room with nobody in p1, in which
// REMATCH waited for ever: it starts now, and a RESELECT there makes a host.
function setEndChoice(lobby, slot, choice) {
  lobby.endChoice[slot] = choice;
  lobby.rematchRequested[slot] = choice === 'rematch';   // (what a page of before b1105is reads)
}
// The host's seat empty where a host is needed (a waiting room): the longest-seated player takes it, picks and all.
function promoteHostIfMissing(lobby) {
  if (occupiedSlotsOf(lobby).has('p1')) return false;
  const entry = [...lobby.players.entries()].find(([, s]) => SLOT_IDS.includes(s));
  if (!entry) return false;
  const [sid, oldSlot] = entry;
  lobby.players.set(sid, 'p1');
  lobby.config.p1 = lobby.config[oldSlot];
  lobby.config[oldSlot] = { unitKey: null, unitKeys: null, mapKey: null, viewMode: 'classic' };
  lobby.lastAcked.p1 = -1;
  lobby.inputQueue.p1 = [];
  setEndChoice(lobby, 'p1', null);
  setEndChoice(lobby, oldSlot, null);
  const s = io.sockets.sockets.get(sid);
  if (s) {
    s.emit('player:assigned', {
      playerId: 'p1',
      team: teamOf('p1'),
      mode: 'online-ready',
      lobbyId: lobby.id,
      lobbyMode: lobby.mode,
      matchState: lobby.state
    });
  }
  console.log(`[${lobby.id}] no host — promoted ${oldSlot} to p1`);
  return true;
}
function beginReselect(lobby) {
  lobby.state = 'waiting';
  lobby.reselects += 1;
  clearTimeout(lobby.endHoldTimer);
  lobby.endLeftAt = 0;
  lobby.botSlots.clear();   // (the match's bots: a waiting room has none — an empty seat is whoever takes it, or a bot at the start)
  for (const s of SLOT_IDS) {
    lobby.config[s].unitKey = null;
    lobby.config[s].unitKeys = null;
    setEndChoice(lobby, s, null);
  }
  lobby.config.p1.mapKey = null;
  promoteHostIfMissing(lobby);
  emitLobbyConfig(lobby);
  console.log(`[${lobby.id}] reselect — back to the waiting room (${lobby.mainMode} ${lobby.mode}${lobby.suddenDeath ? ', SUDDEN DEATH' : ''}${lobby.noBurst ? ', NO BURST' : ''}; players: ${Array.from(occupiedSlotsOf(lobby)).join(',') || 'none'})`);
}
// A PLAYER'S LEAVING DOES NOT MOVE THE ROOM IN THE SAME BREATH (rematch.js, its story): for END_LEAVE_NOTICE_MS after a
// player left the end page the room stands as it is — the pages show the seat as left — and is looked at again when the
// hold is over; a choice made meanwhile is kept and waits with it.
function settleEnded(lobby) {
  if (lobby.state !== 'ended') return;
  clearTimeout(lobby.endHoldTimer);
  const hold = endHoldLeft(lobby.endLeftAt, Date.now());
  if (hold > 0) {
    lobby.endHoldTimer = setTimeout(() => { if (lobbies.get(lobby.id) === lobby) settleEnded(lobby); }, hold);
    return;
  }
  const verdict = endVerdict(occupiedSlotsOf(lobby), lobby.endChoice);
  if (verdict === 'rematch') startMatchFor(lobby);
  else if (verdict === 'reselect') beginReselect(lobby);
}

function maybeStartMatchFor(lobby) {
  // Both 1v1 and 2v2 start MANUALLY now — the host (p1) triggers via
  // match:start-now, choosing to start now (an empty opponent slot fills with a
  // bot) or wait for a human to take the slot. No auto-start on readiness.
  if (lobby.state === 'active') return;
}

function emitLobbyConfig(lobby) {
  const botUnits = {};
  const occupied = occupiedSlotsOf(lobby);
  for (const s of activeSlots(lobby.mode)) botUnits[s] = botUnitKeyFor(lobby, s);
  // Trio: resolved roster per active slot for the queue-room display.
  // Humans who haven't finished their 3-pick show null ("picking…").
  let rosters = null;
  if (lobby.mainMode === 'trio') {
    rosters = {};
    for (const s of activeSlots(lobby.mode)) {
      rosters[s] = (occupied.has(s) && !isValidRoster(lobby.config[s].unitKeys))
        ? null
        : rosterForSlot(lobby, s, occupied);
    }
  }
  const base = {
    state: lobby.state,
    mode: lobby.mode,
    mainMode: lobby.mainMode,
    suddenDeath: lobby.suddenDeath,
    noBurst: lobby.noBurst,   // (NO BURST, b1105ox: the room's rule, for every page's picker)
    botUnits,
    rosters,
    occupied: Array.from(occupied),
    botSlots: Array.from(lobby.botSlots),
    rematchRequested: lobby.rematchRequested,
    // THE END OF A MATCH (b1105is): what each seat chose; the seats whose player left since the match began (while it
    // runs or stands ended); that the mode stands; how often the room has gone back to pick again.
    endChoice: lobby.endChoice,
    leftSlots: lobby.state === 'waiting' ? [] : leftSeats(activeSlots(lobby.mode), lobby.startBotSlots, occupied),
    modeLocked: lobby.modeLocked,
    reselects: lobby.reselects
  };
  // viewMode secrecy (owner decision 3): a slot's Classic|Command pick is
  // visible to its OWN TEAM only — the opponent's config rows ship without
  // the field (spectators see none). Everything else is shared as before.
  for (const [sid, recipSlot] of lobby.players) {
    const recipTeam = SLOT_IDS.includes(recipSlot) ? teamOf(recipSlot) : null;
    const config = {};
    for (const cs of SLOT_IDS) {
      const row = { ...lobby.config[cs] };
      if (recipTeam == null || teamOf(cs) !== recipTeam) delete row.viewMode;
      config[cs] = row;
    }
    io.to(sid).emit('lobby:config', { ...base, config });
  }
}

// Per-team snapshots (command-mode online, phase 3 R1): each side gets its
// own filtered view — enemy boost nulled, enemy bot-intent fields stripped
// (the old single broadcast shipped everyone's full fighter objects to the
// whole room). Two variants are built once per tick and emitted per socket;
// spectators get team A's view (the client renders spectators from p1's
// perspective — owner: spectators see the classic view).
function emitSnapshotsFor(lobby) {
  const extra = {
    mode: lobby.mode,
    suddenDeath: lobby.suddenDeath,   // (the client reads the rules off the first snapshot, like the map)
    // (NO BURST, b1105ox: read the same way; in the snapshot only when the room has it, so a snapshot of any other match is not a byte
    //  longer than it was — the page takes the snapshot's word, else the room's config)
    ...(lobby.noBurst ? { noBurst: true } : {}),
    loadUntil: lobby.match.loadUntil ?? 0,     // (server clock: THE LOADING WAIT's latest end while some page is still loading, 0 once the clock has started — b1105hh)
    introUntil: lobby.match.introUntil ?? 0,   // (server clock: the game-start intro's end, START gone — b1105gz)
    holdUntil: lobby.match.holdUntil ?? 0,   // (server clock; the client mutes its input frames until then)
    botSlots: Array.from(lobby.botSlots),
    // (b1105ir: the seats a bot played at the match's START — the frozen set orderGate takes a commander's orders for, set
    //  anew at every start in startMatchFor. A commander's page reads here whether its teammate can be ordered: it used to
    //  work that out itself from botSlots, once, with a set-up it skips on a rematch. Not botSlots, which a player's leaving
    //  in mid-match adds to.)
    startBotSlots: Array.from(lobby.startBotSlots),
    acks: {
      p1: lobby.lastAcked.p1, p2: lobby.lastAcked.p2,
      p3: lobby.lastAcked.p3, p4: lobby.lastAcked.p4
    }
  };
  // Command-state echo (owner decision 2): a team sees ITS OWN commanders'
  // standing orders (destination/path/phase + force lock + the Fight/Hide
  // stance, owner 2026-09-26) so both command and classic teammates can
  // render the share; the enemy team never receives them. Spectators get
  // team A's fighter view with NO commands (owner decision 5: spectators
  // watch the classic view).
  const teamCommands = (team) => {
    const out = {};
    // Every slot of the team, not just commandSlots — commanded BOT
    // teammates (owner 2026-08-22) carry standing orders too. Commands
    // only ever exist where a commander set them, so this stays exact.
    for (const cs of activeSlots(lobby.mode)) {
      if (teamOf(cs) !== team) continue;
      if ((lobby.match.fighters[cs]?.hp ?? 0) <= 0) continue;   // dead unit
      const cmd = getCommands(lobby.match, cs);
      // (THE ALLY TACTIC, tactic.js; b1105gq: the call standing on a bot teammate — its kind, for the caller's HUD, which lights
      //  the standing one; like every order it reaches its own team alone. No end since b1105jn: tacticEcho writes one no clock
      //  reaches, for the pages of before that build)
      const tactic = tacticEcho(cmd);
      if (!cmd || (!cmd.move && !cmd.lockTargetId && !cmd.hide && !tactic)) continue;
      out[cs] = {
        move: cmd.move ? {
          x: cmd.move.x, z: cmd.move.z, y: cmd.move.y,
          phase: cmd.move.phase, anchorUntil: cmd.move.anchorUntil,
          path: cmd.move.path
        } : null,
        lockTargetId: cmd.lockTargetId,
        hide: !!cmd.hide
      };
      if (tactic) out[cs].tactic = tactic;
    }
    return out;
  };
  const byTeam = {
    A: { ...buildSnapshotFor(lobby.match, 'A'), ...extra, commands: teamCommands('A') },
    B: { ...buildSnapshotFor(lobby.match, 'B'), ...extra, commands: teamCommands('B') }
  };
  const spectator = { ...byTeam.A, commands: {} };
  for (const [sid, slot] of lobby.players) {
    const payload = SLOT_IDS.includes(slot) ? byTeam[teamOf(slot)] : spectator;
    io.to(sid).emit('match:snapshot', payload);
  }
}

function tickLobby(lobby, late = false) {
  if (lobby.state !== 'active' || !lobby.match) return;
  const now = Date.now();
  lobby.match.searchClosed = late;   // (a late tick: no route search this tick — ai.js searchSlot)
  if (lobby.match.loadWait && loadWaitOver(lobby.match.loadWait, now)) releaseLoadWait(lobby, now);   // (THE LOADING WAIT, b1105hh: the hold's clock starts)

  // 1. Drive bots AND command-mode humans — both are tickBot-driven; a
  //    force lock (commandTargetIdOf) overrides the bot target pick, and
  //    the command driver re-steers the legs after tickBot while a move
  //    order stands (reflexes yield per tick inside the driver).
  const driven = lobby.commandSlots.size
    ? new Set([...lobby.botSlots, ...lobby.commandSlots])
    : lobby.botSlots;
  lobby.match.searchDeadline = performance.now() + SEARCH_BUDGET_MS;   // (shared by every search this tick)
  // START HOLD (every match's game-start intro, b1105gz; and Sudden Death's banner after it): until it is over no bot
  // thinks and every human frame reads as empty — the fighters stand on their spawns.
  const holding = (lobby.match.holdUntil ?? 0) > now;
  // (the order rotates each tick, 2026-10-25: the one route search a tick (ai.js searchSlot) went to the first bot in
  //  the list every tick while its search was pending, and the others waited for all of it; the brains read last tick's
  //  bodies, so the order changes nothing else)
  const roster = holding ? [] : [...driven];
  const rot = roster.length ? lobby.match.tick % roster.length : 0;
  const order = roster.slice(rot).concat(roster.slice(0, rot));
  for (const botId of order) {
    const me = lobby.match.fighters[botId];
    if (!me || me.hp <= 0) {
      // A dead unit's standing orders die with it — commander or commanded
      // bot teammate alike — otherwise the team echo keeps showing the
      // ring/lock to teammates. clearCommands is a no-op with none set.
      if (me) clearCommands(lobby.match, botId);
      continue;
    }
    me.targetId = commandTargetIdOf(lobby.match, botId)
      ?? pickBotTargetId(lobby.match, me) ?? me.targetId;
    tickBot(lobby.match, botId, now);
    tickCommandDriver(lobby.match, botId, now);
  }

  // 2. Shared sim tick. Humans drive via lobby.inputs; tickBot-driven
  //    fighters are listed so tickMatch skips applyInput for them.
  // THE INPUT QUEUE: each human's input this tick is the next frame off its queue (two, merged, past the catch-up mark),
  // acknowledged as taken; an empty queue leaves last tick's frame standing (its taps cleared below). During a start
  // hold the queues drain unapplied — the client mutes its frames then, and a backlog must not replay into the match.
  for (const slot of activeSlots(lobby.mode)) {
    if (lobby.botSlots.has(slot) || lobby.commandSlots.has(slot)) continue;
    const q = lobby.inputQueue[slot];
    if (holding) { const a = drainQueue(q); if (a != null && a > lobby.lastAcked[slot]) lobby.lastAcked[slot] = a; continue; }
    const r = consumeFrames(q, lobby.inputs[slot]);
    if (r.acked != null) { lobby.inputs[slot] = r.input; if (r.acked > lobby.lastAcked[slot]) lobby.lastAcked[slot] = r.acked; }
  }
  tickMatch(lobby.match, holding ? HOLD_INPUTS : lobby.inputs, now, TICK_DT, driven);

  // 2.5 THE SKILL (shared skill.js; b1105od): a commander's card presses, then the bots' own — a bot's once its health is down
  //     to half; a commander's units (their own, and a same-side unit that was a bot at the start) wait for their cards ("Wait for
  //     command"). After the tick, so each start rides this tick's snapshot (tickMatch clears the events at its top); a human's own
  //     press was a tap in its frame (applyInput). None while the match is held; none in Sudden Death, none in a NO BURST room (useSkill).
  if (!holding) {
    for (const s of lobby.skillOrders) useSkill(lobby.match, s, now);
    for (const id of driven) if (!skillWaitsForCommander(lobby, id)) botUseSkill(lobby.match, id, now);
  }
  lobby.skillOrders.clear();

  // 3. Clear human tap flags so they fire once per press. `jump` resets to
  //    the last frame's raw HELD value (not false) — held-jump must survive
  //    ticks that received no input frame, or flight climbing flickers.
  for (const slot of activeSlots(lobby.mode)) {
    if (lobby.botSlots.has(slot)) continue;
    const cur = lobby.inputs[slot];
    cur.jump = !!cur.jumpHeld;
    cur.stepTap = false;
    cur.shootTap = false;
    cur.skillTap = false;   // (THE SKILL's press, b1105od)
    cur.targetSwitch = false;
    cur.lockNearest = false;   // (free pov → angled, a tap)
    cur.lockTarget = null;
  }

  // 3.5 Floating sniper unlock: a NEW charge aimed at a HUMAN defender gets
  //     its glint confirmation bumped to the pessimistic cap — the target's
  //     client ack (charge:glint-ack) then improves it to the real moment
  //     the glint rendered. Bot/offline defenders keep attemptFire's
  //     instant-confirm default, so only online-vs-human behavior changes.
  for (const s of activeSlots(lobby.mode)) {
    const fighter = lobby.match.fighters[s];
    if (!fighter || !fighter.sniperChargeTargetId) { lobby.glintCharges.delete(s); continue; }
    const key = `${s}:${fighter.sniperChargeStartAt}`;
    if (lobby.glintCharges.get(s) !== key) {
      lobby.glintCharges.set(s, key);
      const targetSlot = fighter.sniperChargeTargetId;
      const humanIn = (sl) => occupiedSlotsOf(lobby).has(sl) && !lobby.botSlots.has(sl);
      // (free pov, user 2026-10-30: a crosshair charge warns every enemy — any human enemy is a defender to wait for)
      const targetHuman = fighter.freeAim
        ? activeSlots(lobby.mode).some((sl) => teamOf(sl) !== teamOf(s) && humanIn(sl))
        : humanIn(targetSlot);
      if (targetHuman) fighter.sniperGlintAt = fighter.sniperChargeStartAt + GLINT_CONFIRM_CAP_MS;
    }
  }

  // 4. Trio respawns — a dead slot with roster left swaps to its next unit
  //    at the slot's own start, on every map since b1105mj (fresh 3 s immunity; the
  //    killer keeps all its state). Runs before the end check so a mid-swap death is never
  //    counted as a team wipe. Respawned BOTS hold fire briefly (offline
  //    parity: respawnSlotMech's +650 ms nextFireAt).
  if (lobby.match.trio) {
    for (const s of activeSlots(lobby.mode)) {
      const fighter = lobby.match.fighters[s];
      if (fighter && fighter.hp <= 0) {
        const fresh = respawnFighterNext(lobby.match, s);
        if (fresh && lobby.botSlots.has(s)) fresh.nextFireAt = lobby.match.now + 650;
        // Sudden Death: Trio respawns arrive at 1 HP too, bots on the SD brain.
        if (fresh && lobby.suddenDeath) { fresh.hp = 1; if (lobby.botSlots.has(s)) fresh.botSD = true; }
        // Trio + command: a respawned unit starts fully autonomous — its
        // standing orders die with the previous unit (offline parity).
        if (fresh) clearCommands(lobby.match, s);
      }
    }
  }

  // 5. End-of-match check. A slot is "out" when its unit is dead AND (Trio)
  //    its roster is spent — in Duel there's no roster, so out = dead.
  const slotOut = (id) => {
    const fighter = lobby.match.fighters[id];
    if (!fighter) return true;
    if (fighter.hp > 0) return false;
    return !fighter.roster || fighter.rosterIdx >= fighter.roster.length - 1;
  };
  if (lobby.mode === '2v2') {
    const teamAOut = slotOut('p1') && slotOut('p3');
    const teamBOut = slotOut('p2') && slotOut('p4');
    if (teamAOut || teamBOut) {
      emitSnapshotsFor(lobby);
      endMatchFor(lobby, teamAOut ? 'B' : 'A', 'ko');
      return;
    }
  } else if (slotOut('p1') || slotOut('p2')) {
    const winner = slotOut('p1') ? 'p2' : 'p1';
    emitSnapshotsFor(lobby);
    endMatchFor(lobby, winner, 'ko');
    return;
  }

  emitSnapshotsFor(lobby);
}

// THE TICK'S OWN BOOKKEEPING (2026-10-25): whether this tick started late (the loop behind by half a tick or more —
// such a tick grants the bots no route search), and a line every 30 s with the tick's cost and lateness, so the
// server's real numbers can be read off the host's log.
let _lastTickStart = 0;
const _tickStats = { n: 0, ms: 0, max: 0, over16: 0, late: 0, since: 0 };
function tickAllLobbies() {
  const t0 = performance.now();
  const late = _lastTickStart > 0 && t0 - _lastTickStart > LATE_TICK_GAP_MS;
  _lastTickStart = t0;
  for (const lobby of lobbies.values()) {
    tickLobby(lobby, late);
  }
  const d = performance.now() - t0;
  _tickStats.n += 1; _tickStats.ms += d; if (d > _tickStats.max) _tickStats.max = d; if (d > 16) _tickStats.over16 += 1; if (late) _tickStats.late += 1;
  if (!_tickStats.since) _tickStats.since = t0;
  if (t0 - _tickStats.since >= 30000) {
    let active = 0; for (const l of lobbies.values()) if (l.state === 'active') active += 1;
    if (active > 0) console.log(`[tick] 30 s: mean ${(_tickStats.ms / _tickStats.n).toFixed(2)} ms, max ${_tickStats.max.toFixed(0)} ms, over 16 ms ${_tickStats.over16}, late starts ${_tickStats.late} of ${_tickStats.n}, active lobbies ${active}`);
    _tickStats.n = 0; _tickStats.ms = 0; _tickStats.max = 0; _tickStats.over16 = 0; _tickStats.late = 0; _tickStats.since = t0;
  }
}

setInterval(tickAllLobbies, TICK_RATE_MS);

io.on('connection', (socket) => {
  const lobby = pickLobbyForJoin();
  socketToLobby.set(socket.id, lobby.id);
  socket.join(lobby.id);

  // First free slot in the active set (p1 → p2 → p3 → p4). First joiner of
  // a fresh lobby becomes p1 (host).
  const taken = occupiedSlotsOf(lobby);
  const slots = activeSlots(lobby.mode);
  let assigned = 'spectator';
  for (const s of slots) {
    if (!taken.has(s)) { assigned = s; break; }
  }
  lobby.players.set(socket.id, assigned);

  socket.emit('player:assigned', {
    playerId: assigned,
    team: SLOT_IDS.includes(assigned) ? teamOf(assigned) : null,
    mode: assigned === 'spectator' ? 'spectator' : 'online-ready',
    lobbyId: lobby.id,
    lobbyMode: lobby.mode,
    matchState: lobby.state
  });

  socket.emit('match:hello', {
    msg: 'hello from gvg-server',
    playerId: assigned,
    serverTime: Date.now(),
    tick: lobby.match?.tick ?? 0,
    matchState: lobby.state
  });

  // Broadcast to the whole lobby (not just the joiner) so the host sees the new
  // occupant — e.g. a player taking the bot's 1v1 slot.
  emitLobbyConfig(lobby);

  maybeStartMatchFor(lobby);

  socket.on('input:frame', (frame) => {
    const lb = lobbyForSocket(socket);
    if (!lb) return;
    const slot = lb.players.get(socket.id);
    if (!SLOT_IDS.includes(slot)) return;
    if (lb.state !== 'active') return;
    if (lb.botSlots.has(slot)) return;
    if (lb.commandSlots.has(slot)) return;   // command units are bot-driven

    // THE INPUT QUEUE (2026-10-25, shared/src/sim/inputqueue.js — the "backtrace while sprinting"): the frame waits its
    // turn, and the tick takes one and acknowledges it then; it used to overwrite the last frame and be acknowledged on
    // arrival, so two frames in one tick meant a step the client had taken and the server never did — the pull-back.
    // Past the queue's cap the oldest are dropped as taken; their seqs are acknowledged here.
    for (const seq of enqueueFrame(lb.inputQueue[slot], normalizeFrame(frame))) if (seq > lb.lastAcked[slot]) lb.lastAcked[slot] = seq;
  });

  // ---- COMMAND-MODE orders (phase 3 R3) ----------------------------------
  // Only command-slot humans in an active match may order; the server
  // re-validates everything (the client preview is advisory). Move/lock/
  // stance share a per-slot rate limiter — pathfinding is the expensive
  // part, and "latest wins" is the intended semantic anyway. Results go to
  // the sender only; the standing state itself reaches the whole team via
  // the snapshot's `commands` block. `echo` rides along on a rate refusal so
  // the reply keeps the order's own fields (the stance reply carries `hide`).
  const orderGate = (kind, reqSlot, echo = null) => {
    const lb = lobbyForSocket(socket);
    if (!lb || lb.state !== 'active' || !lb.match) return null;
    const sender = lb.players.get(socket.id);
    if (!lb.commandSlots.has(sender)) return null;
    // Target slot (owner 2026-08-22): the commander's own unit (default),
    // or a SAME-TEAM slot that was a bot at match start (startBotSlots —
    // frozen, so a disconnected human's leftover bot is never adopted).
    // 2v2 structure guarantees no arbitration: a bot teammate implies a
    // single human on that team.
    const slot = typeof reqSlot === 'string' && SLOT_IDS.includes(reqSlot) ? reqSlot : sender;
    if (slot !== sender) {
      if (!lb.startBotSlots.has(slot)
        || teamOf(slot) !== teamOf(sender)
        || !activeSlots(lb.mode).includes(slot)) return null;
    }
    if (kind !== 'clear') {
      const nowMs = Date.now();
      // Rate limit is PER TARGET UNIT (owner 2026-08-22): one commander
      // drives two units, and back-to-back orders to different units must
      // not eat each other.
      if (nowMs - lb.lastOrderAt[slot] < ORDER_MIN_INTERVAL_MS) {
        socket.emit('order:result', { kind, ok: false, ...(echo || {}), reason: 'rate' });
        return null;
      }
      lb.lastOrderAt[slot] = nowMs;
    }
    return { lb, slot };
  };

  socket.on('order:move', (data) => {
    const ctx = orderGate('move', data?.slot);
    if (!ctx) return;
    const x = Number(data?.x);
    const z = Number(data?.z);
    const floorY = Number(data?.floorY ?? 0);
    const noLadder = !!data?.noLadder;   // (the way without a ladder, hold-cycled to by the player — command.js setMoveOrder, ladder.js)
    // A landed move order releases a hide stance (owner 2026-09-26) — the
    // setter clears the flag; the echo carries hide:false next tick.
    const ok = setMoveOrder(ctx.lb.match, ctx.slot, x, z, floorY, { noLadder });
    socket.emit('order:result', { kind: 'move', ok, x, z, floorY, noLadder, reason: ok ? null : 'unreachable' });
  });

  socket.on('order:lock', (data) => {
    const ctx = orderGate('lock', data?.slot);
    if (!ctx) return;
    const target = typeof data?.target === 'string' ? data.target : null;
    const cmd = getCommands(ctx.lb.match, ctx.slot);
    // Toggle semantics (offline parity): same enemy again = unlock.
    const want = (cmd?.lockTargetId === target) ? null : target;
    const ok = setForceLock(ctx.lb.match, ctx.slot, want);   // a landed lock releases a hide stance (owner 2026-09-26)
    socket.emit('order:result', {
      kind: 'lock', ok,
      target: ok ? (getCommands(ctx.lb.match, ctx.slot)?.lockTargetId ?? null) : null,
      reason: ok ? null : 'invalid'
    });
  });

  // Fight/Hide stance (owner 2026-09-26): hide=true parks the unit in the
  // hide behaviour (tickBot) and wipes its move order + force lock;
  // hide=false is Fight = plain autonomy. Same per-unit rate limiter as
  // move/lock. The stance reaches the whole team via the snapshot echo.
  socket.on('order:stance', (data) => {
    const hide = !!data?.hide;
    const ctx = orderGate('stance', data?.slot, { hide });
    if (!ctx) return;
    const ok = setStance(ctx.lb.match, ctx.slot, hide);
    socket.emit('order:result', { kind: 'stance', ok, hide, reason: ok ? null : 'invalid' });
  });

  socket.on('order:clear', (data) => {
    const ctx = orderGate('clear', data?.slot);
    if (!ctx) return;
    // Granular clears (owner 2026-08-27): 'move' drops only the standing
    // area order (ring double-tap), 'lock' only the force lock (unselected
    // tap on the pinned enemy). Anything else keeps the wipe-all default
    // (unit double-tap — move, lock AND the hide stance), so old clients
    // stay correct.
    if (data?.what === 'move') clearMoveOrder(ctx.lb.match, ctx.slot);
    else if (data?.what === 'lock') setForceLock(ctx.lb.match, ctx.slot, null);
    else clearCommands(ctx.lb.match, ctx.slot);
    socket.emit('order:result', { kind: 'clear', ok: true });
  });

  // ---- THE SKILL (shared skill.js; b1105od) -------
  // A commander's card: { slot } — the commander's own unit, or a same-side slot that was a bot at the match's start (orderGate's
  // rule, without its rate limit: a unit has one skill a life, and a press costs the server nothing but a set's entry). Taken at
  // the next tick (tickLobby 2.5); useSkill decides the rest (the unit standing, its skill unused this life, not Sudden Death).
  socket.on('skill:use', (data) => {
    const lb = lobbyForSocket(socket);
    if (!lb || lb.state !== 'active' || !lb.match || lb.suddenDeath || lb.noBurst) return;   // (none in a NO BURST room, b1105ox)
    const sender = lb.players.get(socket.id);
    if (!lb.commandSlots.has(sender)) return;
    const slot = typeof data?.slot === 'string' && SLOT_IDS.includes(data.slot) ? data.slot : sender;
    if (slot !== sender && (!lb.startBotSlots.has(slot) || teamOf(slot) !== teamOf(sender) || !activeSlots(lb.mode).includes(slot))) return;
    lb.skillOrders.add(slot);
  });

  // ---- THE ALLY TACTIC (shared tactic.js; PT b1105gq, user 2026-11-12) -------
  // A CLASSIC player's call to the bot on their side: { slot, kind } — 'push' (FORWARD: the bot's range band 30 nearer) or
  // 'hide' (BACK OFF: the Hide stance), which stands until it is taken back (no time limit since b1105jn — 40 s from b1105jm,
  // 20 s from b1105io, 10 s before that), null to take the standing one back. The page sends what the player meant
  // (it knows which one it showed lit), so a call that was wiped on the way — its unit fell — is not set anew by its own take-back.
  //   who   a seated player of this match who is not in command mode (a commander has real orders, and no such buttons);
  //   whom  a slot of the same side that a bot plays now (botSlots) — a seat a player left in mid-match too, since b1105iq
  //         (user 2026-11-16: "Still shows and functions when one of the player is BOT"); until then the match-start bots
  //         alone, as the commander's orders still are (startBotSlots);
  //   when  the match running, not Sudden Death (that brain takes no tactic); two calls to one unit ALLY_TACTIC_MIN_INTERVAL_MS
  //         apart at least — a call drops the bot's route, and a route is a search; a take-back is never held up.
  // Nothing is answered: the standing call reaches the side with the next snapshot (commands[slot].tactic).
  socket.on('ally:tactic', (data) => {
    const lb = lobbyForSocket(socket);
    if (!lb || lb.state !== 'active' || !lb.match || lb.suddenDeath) return;
    const sender = lb.players.get(socket.id);
    if (!SLOT_IDS.includes(sender) || !activeSlots(lb.mode).includes(sender) || lb.commandSlots.has(sender) || lb.botSlots.has(sender)) return;
    const slot = data?.slot;
    if (typeof slot !== 'string' || slot === sender || !activeSlots(lb.mode).includes(slot)
      || teamOf(slot) !== teamOf(sender) || !lb.botSlots.has(slot)) return;
    const kind = data?.kind ?? null;
    if (kind !== null && !ALLY_TACTIC_KINDS.includes(kind)) return;
    if (kind !== null) {
      const nowMs = Date.now();
      if (nowMs - lb.lastTacticAt[slot] < ALLY_TACTIC_MIN_INTERVAL_MS) return;
      lb.lastTacticAt[slot] = nowMs;
    }
    setAllyTactic(lb.match, slot, kind);
  });

  // ---- THE TEAMMATE'S MESSAGES (shared allymsg.js; b1105js, user 2026-11-18) -------
  // A player's word to the PLAYER beside them in a 2v2: { kind } — one of the four (ALLY_MSG_KINDS). Who may send what to
  // whom, and how often, is the shared rule's (allyMsgTo): a seated player not in command mode, to a mate's seat a player
  // sits in now and whose unit stands, three seconds apart; in Sudden Death as in any other match. A message that stands
  // is passed on to two pages and no further — the mate's, and the sender's own, which shows it as sent on that word
  // alone. One that does not stand is answered by nothing. It touches nothing of the match: no state, no snapshot, no tick.
  socket.on('ally:msg', (data) => {
    const lb = lobbyForSocket(socket);
    if (!lb || lb.state !== 'active' || !lb.match) return;
    const sender = lb.players.get(socket.id);
    const humans = new Set();
    for (const s of lb.players.values()) if (SLOT_IDS.includes(s)) humans.add(s);
    const kind = data?.kind, nowMs = Date.now();
    const mate = allyMsgTo({
      mode: lb.mode, sender, kind, humans, bots: lb.botSlots, commanders: lb.commandSlots,
      hpOf: (s) => lb.match.fighters[s]?.hp ?? 0, lastAt: lb.lastMsgAt[sender], now: nowMs
    });
    if (!mate) return;
    lb.lastMsgAt[sender] = nowMs;
    for (const [sid, s] of lb.players) if (s === mate || s === sender) io.to(sid).emit('ally:msg', { from: sender, kind });
  });

  socket.on('match:configure', (cfg) => {
    const lb = lobbyForSocket(socket);
    if (!lb) return;
    const slot = lb.players.get(socket.id);
    if (!SLOT_IDS.includes(slot)) return;
    if (lb.state === 'active') return;

    let dirty = false;
    // (Sudden Death: a sniper picked by hand stands — see sdUnitKey)
    if (cfg && typeof cfg.unitKey === 'string' && UNIT_DATA[cfg.unitKey]) {
      lb.config[slot].unitKey = cfg.unitKey;
      dirty = true;
    }
    // Trio: the player's ordered 3-unit roster (repeats allowed). The lead
    // unit doubles as the Duel unitKey so mainMode flips never leave a slot
    // with no pick at all.
    if (cfg && isValidRoster(cfg.unitKeys)) {
      lb.config[slot].unitKeys = cfg.unitKeys.slice();
      lb.config[slot].unitKey = cfg.unitKeys[0];
      dirty = true;
    }
    // Classic|Command pick (phase 3): locked once the match is active (the
    // state gate above); re-pickable in the 'ended' window before a rematch.
    if (cfg && (cfg.viewMode === 'classic' || cfg.viewMode === 'command')) {
      lb.config[slot].viewMode = cfg.viewMode;
      dirty = true;
    }
    if (cfg && typeof cfg.mapKey === 'string' && slot === 'p1' && MAP_DATA[cfg.mapKey]) {
      lb.config[slot].mapKey = cfg.mapKey;
      dirty = true;
    }
    // Host picks a bot slot's unit (1v1 or 2v2). Stored per-slot in its own field
    // so it never collides with a human's pick, and only for an active non-host
    // slot that is currently an empty bot — occupancy wins if a human takes it
    // concurrently (this gate is re-checked in message order server-side).
    if (cfg && slot === 'p1' && typeof cfg.botSlot === 'string'
        && typeof cfg.botUnitKey === 'string' && UNIT_DATA[cfg.botUnitKey]
        && cfg.botSlot !== 'p1' && activeSlots(lb.mode).includes(cfg.botSlot)
        && !occupiedSlotsOf(lb).has(cfg.botSlot)) {
      lb.botUnits[cfg.botSlot] = cfg.botUnitKey;
      dirty = true;
    }
    // Trio bot roster (host only) — same occupancy gates as botUnitKey.
    if (cfg && slot === 'p1' && typeof cfg.botSlot === 'string'
        && isValidRoster(cfg.botUnitKeys)
        && cfg.botSlot !== 'p1' && activeSlots(lb.mode).includes(cfg.botSlot)
        && !occupiedSlotsOf(lb).has(cfg.botSlot)) {
      lb.botUnits[cfg.botSlot] = cfg.botUnitKeys.slice();
      dirty = true;
    }

    if (dirty) {
      emitLobbyConfig(lb);
      maybeStartMatchFor(lb);
    }
  });

  socket.on('match:set-mode', (data) => {
    const lb = lobbyForSocket(socket);
    if (!lb) return;
    const slot = lb.players.get(socket.id);
    if (slot !== 'p1') return;
    if (lb.state === 'active') return;
    if (lb.modeLocked) return;   // (THE END OF A MATCH, b1105is: a room that has played keeps its mode — a RESELECT changes units and map alone)
    // Main mode ('sd' = Duel | 'trio') rides the same message as the team
    // size — the host picks both up front.
    let changed = false;
    if (data?.mainMode === 'sd' || data?.mainMode === 'trio') {
      lb.mainMode = data.mainMode;
      changed = true;
    }
    // SUDDEN DEATH rules (owner 2026-10-07): the host's Normal | Sudden
    // Death chip rides along too (alone or with the picks). Picks already
    // made stand, sniper or not (owner 2026-10-10: a pick made by hand is
    // the player's own call).
    if (typeof data?.suddenDeath === 'boolean' && data.suddenDeath !== lb.suddenDeath) {
      lb.suddenDeath = data.suddenDeath;
      changed = true;
    }
    // NO BURST (b1105ox): the host's bolt switch beside that chip rides along the same way, alone or with the picks.
    if (typeof data?.noBurst === 'boolean' && data.noBurst !== lb.noBurst) {
      lb.noBurst = data.noBurst;
      changed = true;
    }
    if (data?.mode !== '1v1' && data?.mode !== '2v2') {
      if (changed) emitLobbyConfig(lb);
      return;
    }
    lb.mode = data.mode;
    if (lb.mode === '1v1') {
      const reassigned = [];
      for (const [sid, s] of lb.players) {
        if (s === 'p3' || s === 'p4') reassigned.push(sid);
      }
      for (const sid of reassigned) lb.players.set(sid, 'spectator');
    }
    emitLobbyConfig(lb);
    maybeStartMatchFor(lb);
  });

  // Slot swap: any player can move between p2/p3/p4 freely. The p1 host
  // slot is locked — the original host can't give it up and no one else can
  // claim it. Keeps the state machine simple (host = whoever's at p1 is
  // also the original p1).
  socket.on('match:join-slot', (data) => {
    const lb = lobbyForSocket(socket);
    if (!lb) return;
    const slot = lb.players.get(socket.id);
    if (!SLOT_IDS.includes(slot)) return;
    if (lb.state !== 'waiting') return;
    if (slot === 'p1') return;          // host can't leave p1
    const newSlot = data?.slot;
    if (!SLOT_IDS.includes(newSlot)) return;
    if (newSlot === slot) return;
    if (newSlot === 'p1') return;       // p1 can't be claimed by anyone else
    if (!activeSlots(lb.mode).includes(newSlot)) return;
    if (occupiedSlotsOf(lb).has(newSlot)) return;

    lb.players.set(socket.id, newSlot);
    lb.config[newSlot] = {
      unitKey: lb.config[slot].unitKey,
      unitKeys: lb.config[slot].unitKeys,
      mapKey: null,
      viewMode: lb.config[slot].viewMode ?? 'classic'
    };
    lb.config[slot] = { unitKey: null, unitKeys: null, mapKey: null, viewMode: 'classic' };
    lb.lastAcked[newSlot] = -1;
    lb.lastAcked[slot] = -1;
    lb.inputQueue[newSlot] = [];
    lb.inputQueue[slot] = [];
    setEndChoice(lb, newSlot, null);
    setEndChoice(lb, slot, null);

    socket.emit('player:assigned', {
      playerId: newSlot,
      team: teamOf(newSlot),
      mode: 'online-ready',
      lobbyId: lb.id,
      lobbyMode: lb.mode,
      matchState: lb.state
    });
    emitLobbyConfig(lb);
  });

  // THE LOADING WAIT (b1105hh, loadwait.js): this seat's page has its match's things in hand. `startTime` names the
  // match — a word about the match before, arriving after a rematch began, counts for nothing. The wait is found over
  // at the next tick (tickLobby).
  socket.on('match:loaded', (data) => {
    const lb = lobbyForSocket(socket);
    if (!lb || lb.state !== 'active' || !lb.match?.loadWait) return;
    if (!data || data.startTime !== lb.startedAt) return;
    const seat = lb.players.get(socket.id);
    if (!SLOT_IDS.includes(seat)) return;
    loadWaitDone(lb.match.loadWait, seat);
  });

  socket.on('match:start-now', () => {
    const lb = lobbyForSocket(socket);
    if (!lb) return;
    const slot = lb.players.get(socket.id);
    if (slot !== 'p1') return;
    if (lb.state === 'active') return;
    if (!lb.config.p1.unitKey || !lb.config.p1.mapKey) return;
    // Trio: the host must have a complete 3-pick before starting.
    if (lb.mainMode === 'trio' && !isValidRoster(lb.config.p1.unitKeys)) return;
    // (Sudden Death: a sniper picked by hand starts like any other unit — see sdUnitKey)
    startMatchFor(lb);   // 1v1 or 2v2: empty opponent slots fill with bots
  });

  // Floating sniper unlock: the charge target's client confirms the glint
  // rendered. Improves (never worsens) the pessimistic cap set in tickLobby.
  socket.on('charge:glint-ack', (data) => {
    const lb = lobbyForSocket(socket);
    if (!lb || lb.state !== 'active' || !lb.match) return;
    const slot = lb.players.get(socket.id);
    if (!SLOT_IDS.includes(slot)) return;
    const shooter = data && typeof data.shooterId === 'string' ? lb.match.fighters[data.shooterId] : null;
    if (!shooter || !shooter.sniperChargeTargetId) return;
    if (shooter.sniperChargeTargetId !== slot && !(shooter.freeAim && teamOf(slot) !== teamOf(shooter.id))) return;   // (free pov: every enemy sees the glint)
    shooter.sniperGlintAt = Math.min(shooter.sniperGlintAt, Date.now());
  });

  // THE END OF A MATCH (b1105is, above): a seated player's choice at the end page — REMATCH or RESELECT, changeable until
  // the room moves. Everyone told (lobby:config), then the room is settled: it moves once everyone seated has chosen.
  const chooseEnd = (choice) => {
    const lb = lobbyForSocket(socket);
    if (!lb) return;
    const slot = lb.players.get(socket.id);
    if (!SLOT_IDS.includes(slot)) return;
    if (lb.state !== 'ended') return;
    if (!END_CHOICES.includes(choice) || lb.endChoice[slot] === choice) return;
    setEndChoice(lb, slot, choice);
    emitLobbyConfig(lb);
    settleEnded(lb);
  };
  socket.on('match:end-choice', (data) => chooseEnd(data?.choice));
  socket.on('match:rematch-request', () => chooseEnd('rematch'));   // (a page of before b1105is: its REMATCH)

  socket.on('disconnect', () => {
    const lb = lobbyForSocket(socket);
    socketToLobby.delete(socket.id);
    if (!lb) return;
    const slot = lb.players.get(socket.id);
    const leftEndPage = SLOT_IDS.includes(slot) && lb.state === 'ended';   // (read here: a 1v1 left in mid-match is ended just below)
    lb.players.delete(socket.id);
    if (SLOT_IDS.includes(slot) && lb.state === 'active') {
      loadWaitDone(lb.match?.loadWait, slot);   // (THE LOADING WAIT, b1105hh: a player who leaves is not waited for)
      // A leaving commander's standing orders die with them; the unit
      // continues (2v2) as a plain bot.
      if (lb.commandSlots.has(slot)) {
        lb.commandSlots.delete(slot);
        if (lb.match) clearCommands(lb.match, slot);
      }
      if (lb.mode === '2v2') {
        lb.botSlots.add(slot);
        if (lb.suddenDeath && lb.match?.fighters[slot]) lb.match.fighters[slot].botSD = true;   // the leftover unit plays the SD brain
      } else {
        const winner = slot === 'p1' ? 'p2' : 'p1';
        endMatchFor(lb, winner, 'forfeit');
      }
    }
    if (SLOT_IDS.includes(slot)) {
      lb.config[slot] = { unitKey: null, unitKeys: null, mapKey: null, viewMode: 'classic' };
      setEndChoice(lb, slot, null);
    }
    // Host left a WAITING room: the longest-seated remaining player takes p1 (promoteHostIfMissing). Without this the
    // lobby sits headless — joiners can pick units but nobody can choose the map or start (field case: a host refresh
    // mid-setup rejoined as p2 while the ghost p1 socket drained, then the freed p1 stayed empty). Not at the end page,
    // since b1105is: seats do not change hands while a room stands ended (THE END OF A MATCH, above) — a rematch needs no
    // host, and a RESELECT makes one as the room goes back to waiting.
    if (slot === 'p1' && lb.state === 'waiting') promoteHostIfMissing(lb);
    if (lb.players.size === 0) {
      // Last player left — drop the whole lobby. Otherwise it'd loiter and
      // pickLobbyForJoin would funnel future joiners into a stale 'ended'.
      destroyLobby(lb);
    } else {
      // THE END OF A MATCH (b1105is): the one who left is not waited for — the room is looked at again. Gone from the end
      // page, the room holds for the notice first (settleEnded): the config sent here shows the seat as left meanwhile.
      if (leftEndPage) lb.endLeftAt = Date.now();
      emitLobbyConfig(lb);
      settleEnded(lb);
    }
  });
});

function numericOrZero(v) {
  return Number.isFinite(v) ? v : 0;
}

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`GVG server listening on ${PORT}`);
  // Grids, caches and both bot brains compiled before the first match (see
  // warmup.js) — chunked, so joining players are served meanwhile.
  warmSimulation();
});
