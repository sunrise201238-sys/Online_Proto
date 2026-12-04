// A BOUGHT MODEL IN A PUBLIC REPOSITORY (b1105pi, shared/tools/assets/asset_lock.mjs): the CQB map's model is in the repository only
// locked, and the client's build unlocks it with the ASSET_KEY of its environment. The Camp map's model, of the same bought scene, likewise
// (b1105pm).
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { keyFrom, lockBytes, unlockBytes, unlockAll, readManifest, sha256, LOCKED_DIR } from '../tools/assets/asset_lock.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

test('a locked asset opens with its key and with no other', () => {
  const key = randomBytes(32), plain = randomBytes(5000);
  const locked = lockBytes(plain, key);
  assert.equal(locked.length, plain.length + 36, 'the mark, the IV and the tag before the bytes');
  assert.ok(!locked.includes(plain.subarray(0, 64)), 'nothing of the plain file in the locked one');
  assert.deepEqual(unlockBytes(locked, key), plain);
  assert.throws(() => unlockBytes(locked, randomBytes(32)), /does not open/);
  const bent = Buffer.from(locked); bent[locked.length - 1] ^= 1;
  assert.throws(() => unlockBytes(bent, key), /does not open/, 'a changed byte is refused');
  assert.throws(() => unlockBytes(plain, key), /not a locked asset/);
  assert.throws(() => keyFrom('abc'), /64 hex/); assert.throws(() => keyFrom(undefined), /64 hex/);
  assert.equal(keyFrom(key.toString('hex')).length, 32);
});

test('the build unlocks what the manifest names; without the key a file stays locked, and on Render that fails the build', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'lock-')); const lockedDir = path.join(dir, 'locked'), publicDir = path.join(dir, 'public'); mkdirSync(lockedDir);
  const key = randomBytes(32), plain = randomBytes(3000);
  writeFileSync(path.join(lockedDir, 'thing.glb.lock'), lockBytes(plain, key));
  writeFileSync(path.join(lockedDir, 'manifest.json'), JSON.stringify({ files: [{ served: 'maps/thing.glb', locked: 'thing.glb.lock', bytes: plain.length, sha256: sha256(plain) }] }));
  const said = []; const log = (s) => said.push(s);
  assert.deepEqual(unlockAll({ keyText: '', lockedDir, publicDir, mustUnlock: false, log }), [{ served: 'maps/thing.glb', state: 'locked' }]);
  assert.match(said.join('\n'), /stays locked/); assert.equal(existsSync(path.join(publicDir, 'maps/thing.glb')), false);
  assert.throws(() => unlockAll({ keyText: '', lockedDir, publicDir, mustUnlock: true, log }), /ASSET_KEY is not set/);
  assert.throws(() => unlockAll({ keyText: randomBytes(32).toString('hex'), lockedDir, publicDir, mustUnlock: true, log }), /does not open/);
  assert.deepEqual(unlockAll({ keyText: key.toString('hex'), lockedDir, publicDir, mustUnlock: true, log }), [{ served: 'maps/thing.glb', state: 'unlocked' }]);
  assert.deepEqual(readFileSync(path.join(publicDir, 'maps/thing.glb')), plain);
  assert.deepEqual(unlockAll({ keyText: '', lockedDir, publicDir, mustUnlock: true, log }), [{ served: 'maps/thing.glb', state: 'there' }], 'a file already unlocked asks for no key');
});

test("the repository's own locked files: each is there, none is committed plain, and the client's build unlocks them first", () => {
  const m = readManifest(); assert.ok(m.files.some((f) => f.served === 'maps/cqb.glb'), "the CQB map's model is locked"); assert.ok(m.files.some((f) => f.served === 'maps/camp.glb'), "the Camp map's model is locked");
  const ignore = readFileSync(path.join(ROOT, '.gitignore'), 'utf8').split('\n').map((l) => l.trim());
  for (const f of m.files) {
    assert.equal(statSync(path.join(LOCKED_DIR, f.locked)).size, f.bytes + 36, f.locked);
    assert.equal(readFileSync(path.join(LOCKED_DIR, f.locked)).subarray(0, 8).toString(), 'GVGLOCK1', f.locked);
    assert.ok(ignore.includes(`client/public/${f.served}`), `${f.served} is ignored by git`);
    assert.match(f.sha256, /^[0-9a-f]{64}$/);
  }
  const pkg = JSON.parse(readFileSync(path.join(ROOT, 'client/package.json'), 'utf8'));
  for (const hook of ['prebuild', 'predev']) assert.match(pkg.scripts[hook], /asset_lock\.mjs unlock/, hook);
});

test('with the key in the environment, the locked files are the files the manifest names', { skip: !process.env.ASSET_KEY && 'no ASSET_KEY in the environment' }, () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'lock-real-'));
  const rows = unlockAll({ publicDir: dir, mustUnlock: true, log: () => {} });
  for (const f of readManifest().files) { assert.ok(rows.some((r) => r.served === f.served && r.state === 'unlocked'), f.served); assert.equal(sha256(readFileSync(path.join(dir, f.served))), f.sha256); }
});
