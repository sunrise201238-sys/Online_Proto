// THE BURST IN A MATCH ONLY WATCHED (b1105pk; user 2026-12-04: "When user is in spectator mode, even in commander view, the unit should
// use their burst on their own.", then "even in spectator command mode where BOT uses their burst on their own, player can still
// activate it earlier manually."). Offline the page runs the skill (client skills.js offlineFrame): a bot presses once its health is
// down to half, and in the command view your own two units wait for their cards' buttons instead — unless the match is only watched,
// Spectator mode, where a bot plays the viewer's unit and nothing is theirs to command: there the two press at half as every bot
// does, and a card's button still sets one off sooner. The wait is the shared rule skillWaitsForCard; these tests hold the rule, the
// page to asking it, and the online game to having no part in it (a room's spectator sits in no seat and is no commander).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { skillWaitsForCard } from '../src/sim/index.js';

test('offline, a unit waits for its card in the command view alone, and never in a match only watched', () => {
  const rows = [];
  for (const commandView of [false, true]) for (const spectating of [false, true]) for (const own of [false, true]) rows.push([commandView, spectating, own, skillWaitsForCard({ commandView, spectating, own })]);
  // the one case that waits: the command view, a match that is played, one of your own two units
  assert.deepEqual(rows.filter((r) => r[3]).map((r) => r.slice(0, 3)), [[true, false, true]]);
  assert.equal(skillWaitsForCard({ commandView: true, spectating: true, own: true }), false, 'Spectator mode, the command view: your side presses at half by itself');
  assert.equal(skillWaitsForCard({ commandView: true, spectating: false, own: false }), false, 'the other side never waited');
  assert.equal(skillWaitsForCard({ commandView: 1, spectating: undefined, own: 1 }), true, 'a flag left unset is a match that is played');
});

test("the page asks that rule for a bot's own press, takes a card's press whatever the mode, and Spectator mode is the offline game's alone", () => {
  const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
  const skills = read('../../client/src/skills.js');
  const a = skills.indexOf('function offlineFrame'), b = skills.indexOf('\nfunction onlineFrame', a); assert.ok(a > 0 && b > a);
  const body = skills.slice(a, b);
  assert.ok(body.includes('!skillWaitsForCard({ commandView: cmd, spectating: st.spectatorActive, own: m === st.player || m === st.ally })'), "the bots' own press asks the rule");
  assert.ok(body.includes('if (_cardFire) { const m = st[_cardFire]; _cardFire = null; if (m) activate(m, now); }'), "a card's press sets its unit's skill off, no mode asked");
  assert.ok(body.indexOf('_cardFire') < body.indexOf('skillWaitsForCard'), "the card's press comes first in the frame: a press at half health is the card's");
  // the online frame presses nothing by itself: the server runs the skill there
  const online = skills.slice(b, skills.indexOf('\nfunction onlineSync', b)); assert.ok(!online.includes('skillWaitsForCard') && !online.includes('halfHp('));
  const main = read('../../client/src/main.js');
  assert.ok(main.includes("state.spectatorActive = !!(state.spectatorMode && state.mapKey !== 'range');"), 'the flag is the offline match start\'s');
  assert.match(main, /Spectator mode is an offline-only toggle[\s\S]{0,220}state\.spectatorActive = false;/, 'and is put off at every online match');
  // the server waits on a seated commander alone
  const srv = read('../../server/src/index.js'); const f0 = srv.indexOf('function skillWaitsForCommander'); const fn = srv.slice(f0, srv.indexOf('\n}', f0));
  assert.ok(f0 > 0 && fn.includes('lobby.commandSlots.has(id)') && !/spectator/i.test(fn));
  assert.ok(srv.includes("commandSlots: new Set(),          // HUMAN slots playing command mode"), 'a commander is a seated player');
});
