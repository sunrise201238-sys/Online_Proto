// THE MAP CARDS' PICTURES (b1105qn; user 2026-12-05, with five pictures of the built maps: "Update map card image. PT and 1.0.3 (online
// and offline)."): every map card the page names (`mapCardFile`: MAP_CARD_ART, else `<key>.png`) is a picture in client/public/maps;
// Square's, Scrapyard's, Factory's, Lobby's and Streets' the user's own WebP pictures, 1024 x 1024 as given, their old PNGs gone; since
// b1105qo Flashpoint's, Station's, the Shooting Range's and Airport's too (the four the user sent again), since b1105qq Plain Field's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const main = readFileSync(new URL('client/src/main.js', ROOT), 'utf8');
const MAPS = new URL('client/public/maps/', ROOT);
// a WebP's canvas: RIFF ... WEBP, then VP8X (its canvas), VP8L or VP8 (its frame)
const webpSize = (b) => {
  assert.equal(b.toString('latin1', 0, 4), 'RIFF'); assert.equal(b.toString('latin1', 8, 12), 'WEBP');
  const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === 'VP8L') { const v = b.readUInt32LE(21); return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)]; }
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  throw new Error(`not a WebP frame: ${kind}`);
};

test('the map cards: the ten pictures of b1105qn, b1105qo and b1105qq WebP as given, every card the page names on disk', () => {
  const art = Function(`return (${main.match(/const MAP_CARD_ART = (\{[^}]*\});/)[1]});`)();
  assert.deepEqual(art, { dust: 'dust_v2.png', square: 'square.webp', factory2: 'factory2.webp', factory: 'factory.webp', lobby: 'lobby.webp', arena2: 'arena2.webp',
    flashpoint: 'flashpoint.webp', station: 'station.webp', range: 'range.webp', airport: 'airport.webp', arena1: 'arena1.webp' });
  assert.match(main, /function mapCardFile\(mapKey\) \{ return `\$\{import\.meta\.env\.BASE_URL\}maps\/\$\{MAP_CARD_ART\[mapKey\] \?\? `\$\{mapKey\}\.png`\}`; \}/);
  for (const key of ['square', 'factory2', 'factory', 'lobby', 'arena2', 'flashpoint', 'station', 'range', 'airport', 'arena1']) {
    const b = readFileSync(new URL(`${key}.webp`, MAPS));
    assert.deepEqual(webpSize(b), [1024, 1024], `${key}: 1024 x 1024`);
    assert.ok(!existsSync(new URL(`${key}.png`, MAPS)), `${key}: its old PNG gone`);
  }
  // every map the menus offer has its card: MAP_DATA's keys, each one's file on disk
  const block = main.slice(main.indexOf('const MAP_DATA = {'), main.indexOf('\n};\n', main.indexOf('const MAP_DATA = {')));
  const keys = [...block.matchAll(/^  ([a-z0-9_]+): \{/gm)].map((m) => m[1]);
  assert.ok(keys.length >= 10 && keys.includes('station') && keys.includes('square'), `the maps: ${keys.join(', ')}`);
  for (const key of keys) assert.ok(existsSync(new URL(art[key] ?? `${key}.png`, MAPS)), `${key}'s card on disk`);
});

test('the map list\'s wide thumbs: seven maps at the heights the user picked in the crop tool (b1105qp)', () => {
  // (thumb: the picker's 110 x 61.7 tile shows a band of the square picture, `object-position` 50% Y%: 0% its top, 100% its bottom)
  const block = main.slice(main.indexOf('const MAP_DATA = {'), main.indexOf('\n};\n', main.indexOf('const MAP_DATA = {')));
  const thumb = Object.fromEntries([...block.matchAll(/^  ([a-z0-9_]+): \{[^\n]*?thumb: '([^']+)'/gm)].map((m) => [m[1], m[2]]));
  assert.deepEqual(thumb, { arena1: '50% 28%', arena2: '50% 20%', factory: '50% 49%', factory2: '50% 5%', square: '50% 7%', station: '50% 51%', flashpoint: '50% 38%',
    cqb: '50% 25%', camp: '50% 25%', warehouse: 'top', spacecraft: 'bottom', backrooms: 'top', backrooms_anomaly: 'top', range: '50% 12%' });
  assert.match(main, /<img class="unit-thumb map-thumb" src="\$\{mapCardFile\(id\)\}" alt="\$\{m\.name\}" draggable="false"\$\{m\.thumb \? ` style="object-position:\$\{m\.thumb\}"` : ''\} \/>/, 'the picker\'s tile wears it');
});

test('the map picker one list: no Scene / Concept tabs, every map in MAP_MENU_ORDER, one Random card over them all (b1105qr)', () => {
  // (user 2026-12-05: "I want to merge the scene map and concept map in map selection menu. No more scene/concept differences shown in
  //  game.", "Merge the random map selection card as well. Merge the random pool from both types.")
  assert.ok(!/MAP_SECTIONS|mapSectionName|map-tabs|data-map-section|Scene map|Concept map|scene or concept/.test(main), 'no section, tab or section name left in the page');
  const order = Function(`return ${main.match(/const MAP_MENU_ORDER = (\[[^\]]*\]);/)[1]};`)();
  const block = main.slice(main.indexOf('const MAP_DATA = {'), main.indexOf('\n};\n', main.indexOf('const MAP_DATA = {')));
  const keys = [...block.matchAll(/^  ([a-z0-9_]+): \{/gm)].map((m) => m[1]);
  assert.deepEqual([...order].sort(), [...keys].sort(), 'every map on the list once');
  assert.deepEqual(order, ['town', 'cqb', 'camp', 'factory', 'station', 'flashpoint', 'airport', 'compound', 'neon', 'arena2', 'dust', 'factory2', 'square',
    'hospital', 'lobby', 'warehouse', 'backrooms', 'backrooms_anomaly', 'district', 'spacecraft', 'arena1', 'range'], 'the user\'s order (b1105qs)');
  const fn = main.slice(main.indexOf('function mapGridHTML('), main.indexOf('\nfunction wireMapGrid('));
  assert.equal((fn.match(/data-map-card="\$\{RANDOM_PICK_KEY\}"/g) ?? []).length, 1, 'one Random card');
  assert.equal((fn.match(/class="unit-grid map-grid"/g) ?? []).length, 1, 'one grid');
  // the grid as the page draws it, in a tiny stand-in of its helpers: the list's order, Random last
  const RANDOM_PICK_KEY = '__random', MAP_MENU_ORDER = order, mapCardFile = (k) => k;
  const mapGridHTML = Function('MAP_MENU_ORDER', 'RANDOM_PICK_KEY', 'mapCardFile', `${fn}\nreturn mapGridHTML;`)(MAP_MENU_ORDER, RANDOM_PICK_KEY, mapCardFile);
  const entries = [...keys].reverse().map((k) => [k, { name: k }]);
  const html = mapGridHTML(entries);
  assert.deepEqual([...html.matchAll(/data-map-card="([^"]+)"/g)].map((m) => m[1]), [...order, RANDOM_PICK_KEY]);
  const wire = main.slice(main.indexOf('function wireMapGrid('), main.indexOf('\n}\n', main.indexOf('function wireMapGrid(')));
  assert.match(wire, /\.filter\(\(k\) => k !== RANDOM_PICK_KEY && !MAP_DATA\[k\]\?\.noRandom\);/, 'the pool: every enabled card but the noRandom maps');
  assert.match(main, /<small class="slot-sub"><i class="pip-map">MAP<\/i>\$\{size\}<\/small>/, 'the lobby\'s map slot: the size alone');
});
