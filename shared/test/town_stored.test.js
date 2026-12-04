// TOWN'S REWORKED BOXES, KEPT AND NOT USED (b1105pv, user 2026-12-04: "the new Town cboxes actually looks good. It's a shame to keep
// it only in PT. Can you save the new Town cboxes somewhere in 1.0.2? Also note in 1.0.2 that this version is not fully play tested
// yet. It should be stored but not used in actual offline/online games."). The data of b1105pt's rework lies in
// docs/stored_maps/town_reworked/ with a note; these hold the user's two conditions: what is stored is what the note names, and the
// game — the page, the server, the shared sim — reads its own Town data and knows nothing of the store.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { generatedDataFile, FILE_DATA_MAPS } from '../src/sim/arena.js';
import { navDataFile } from '../src/sim/navgrid.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const STORE = 'docs/stored_maps/town_reworked/';
const bytes = (p) => readFileSync(path.join(ROOT, p));
const sha = (p) => createHash('sha256').update(bytes(p)).digest('hex');
const DATA_SHA = '1488c1f95b98ba8d3108c6d0b74161db25398864ee5dbbd38a0e3a893d0eb1e6', NAV_SHA = '9fffa0699159246d74de210eb2f48f5d9cd7a3a5f74a7ecb14fd0b848dad5f5a';

test('the store holds the reworked data the note names, byte for byte, and the note says what it is', () => {
  assert.equal(bytes(STORE + 'town_data.json').length, 946907); assert.equal(sha(STORE + 'town_data.json'), DATA_SHA);
  assert.equal(bytes(STORE + 'town_nav.nav').length, 673448); assert.equal(sha(STORE + 'town_nav.nav'), NAV_SHA);
  const d = JSON.parse(bytes(STORE + 'town_data.json').toString('utf8'));
  assert.deepEqual(Object.keys(d), ['obstacles', 'surfaces'], 'the game\'s own format: the boxes and the floors');
  assert.equal(d.obstacles.length, 4420); assert.equal(d.surfaces.length, 4818);
  const note = bytes(STORE + 'README.md').toString('utf8');
  assert.ok(note.includes('NOT USED BY THE GAME') && note.includes('NOT FULLY PLAY TESTED'), 'the note\'s first words');
  assert.ok(note.includes(DATA_SHA) && note.includes(NAV_SHA), 'the note names both files by their sha256');
});

test('the game reads its own Town data: the files it reads are not the stored ones, and no file it serves is', () => {
  assert.ok(FILE_DATA_MAPS.includes('town'));
  const dataF = 'client/public/' + generatedDataFile('town'), navF = 'client/public/' + navDataFile('town');
  assert.equal(dataF, 'client/public/maps/town_data.json'); assert.equal(navF, 'client/public/maps/town_nav.nav');
  assert.notEqual(sha(dataF), DATA_SHA, 'Town\'s data in the game is its own'); assert.notEqual(sha(navF), NAV_SHA, 'and its route grid');
  const game = JSON.parse(bytes(dataF).toString('utf8'));
  assert.ok(game.obstacles.length > 4420, `the game's Town holds its own boxes (${game.obstacles.length})`);
  // (nothing served beside the maps is a copy of the stored files under another name)
  for (const f of readdirSync(path.join(ROOT, 'client/public/maps'))) {
    const p = 'client/public/maps/' + f, n = statSync(path.join(ROOT, p)).size;
    if (n === 946907) assert.notEqual(sha(p), DATA_SHA, `${p} is the stored data`);
    if (n === 673448) assert.notEqual(sha(p), NAV_SHA, `${p} is the stored grid`);
  }
  assert.ok(!existsSync(path.join(ROOT, 'client/public/stored_maps')) && !existsSync(path.join(ROOT, 'client/public/maps/town_reworked')), 'the store is not among the served files');
});

test('the scripts of the rework are kept beside the map tools: each one named by their README, and each one parses', () => {
  // (user 2026-12-04, asked whether the scripts that reworked Town's boxes should be kept in 1.0.2 too: "okay". Run from that folder on
  //  the game's Town data they write the stored data byte for byte — 73 s, so the run itself is the README's, not this test's.)
  const DIR = 'shared/tools/maps/rework/'; const names = ['town_things.py', 'glbio.py', 'meshparts.py', 'town_reach.mjs', 'town_simplify.mjs', 'town_shadow.mjs', 'town_rework.sh', 'overshoot.mjs', 'floor_diff.mjs', 'nav_diff.mjs'];
  const note = bytes(DIR + 'README.md').toString('utf8');
  assert.deepEqual(readdirSync(path.join(ROOT, DIR)).filter((f) => f !== '__pycache__').sort(), [...names, 'README.md'].sort(), 'the folder holds these and no other file (but what a run of the Python one leaves)');
  for (const n of names) assert.ok(note.includes('`' + n + '`'), `${n} is named in the README`);
  assert.ok(note.includes(DATA_SHA) && note.includes('docs/stored_maps/town_reworked/town_data.json'), 'the README names what the scripts make');
  for (const n of names.filter((f) => f.endsWith('.mjs'))) assert.equal(spawnSync(process.execPath, ['--check', path.join(ROOT, DIR, n)]).status, 0, `${n} parses`);
  const sh = bytes(DIR + 'town_rework.sh').toString('utf8');
  assert.ok(/RULE=faces GAP=1 EXZ=0\.2 EY=0\.2 TOP=face FTXZ=0\.25 LIDS=join/.test(sh), 'the rule that was accepted, with its measures');
  assert.ok(!/scratchpad|town_cb/.test(sh.split('\n').filter((l) => !l.startsWith('#')).join('\n')), 'no line of it names the session\'s own folders');
});

test('nothing of the game names the store: the page\'s source, the server\'s and the shared sim\'s', () => {
  const files = []; const walk = (dir) => { for (const f of readdirSync(path.join(ROOT, dir))) { const p = dir + '/' + f; if (statSync(path.join(ROOT, p)).isDirectory()) walk(p); else if (/\.(js|mjs|cjs|json|html)$/.test(f)) files.push(p); } };
  for (const dir of ['client/src', 'server/src', 'shared/src']) walk(dir);
  files.push('client/index.html', 'client/vite.config.js', 'package.json', 'client/package.json', 'server/package.json', 'render.yaml');
  assert.ok(files.length > 20, `${files.length} files read`);
  for (const p of files) { if (!existsSync(path.join(ROOT, p))) continue; const s = bytes(p).toString('utf8'); assert.ok(!s.includes('stored_maps') && !s.includes('town_reworked') && !s.includes('tools/maps/rework'), `${p} names the store or the rework's scripts`); }
});
