// asset_lock.mjs — A BOUGHT MODEL IN A PUBLIC REPOSITORY (b1105pi; user 2026-12-04, of the three ways to put the CQB map's model in
// this repository: "repository 維持公開，模型檔加密後才放進去。 金鑰放在 Render，部署時還原。"). The CQB yard is built from a scene
// bought under a licence that lets a game ship its models and forbids handing the models on as files; this repository is public, so
// the model is here ONLY LOCKED — client/locked/<name>.lock, AES-256-GCM under a key that is in no file of the repository — and
// the client's build unlocks it into client/public before Vite copies that folder (client/package.json: prebuild, predev).
// The key is the ASSET_KEY of the environment: 64 hex characters (32 bytes), set on the static site's service in the Render
// dashboard. A game served on the web hands every model to the browser that plays it, as it always did; what is not done is
// leaving the bought file for anyone to take from the repository.
//
// usage (from anywhere in the tree):
//   node shared/tools/assets/asset_lock.mjs unlock                       every file of client/locked/manifest.json, into client/public
//   node shared/tools/assets/asset_lock.mjs check                        what is locked and whether each file stands unlocked
//   node shared/tools/assets/asset_lock.mjs lock <plain file> <served>   lock a file to be served as client/public/<served>
//                                                                        (e.g. maps/cqb.glb); writes the .lock and the manifest's row
// Without ASSET_KEY: `unlock` leaves a locked file locked, says so and ends well — a build without the key is a build without that
// map's model — but ON RENDER (its RENDER variable is set) it fails the build: the site that is live stays live instead of one
// with a map that cannot be drawn. A wrong key fails everywhere (the cipher's own check, then the file's SHA-256).
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const MAGIC = Buffer.from('GVGLOCK1');                                  // 8 bytes, then the IV (12), the tag (16), the ciphertext
export const LOCKED_DIR = fileURLToPath(new URL('../../../client/locked/', import.meta.url));
export const PUBLIC_DIR = fileURLToPath(new URL('../../../client/public/', import.meta.url));
export const MANIFEST = path.join(LOCKED_DIR, 'manifest.json');
export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

export function keyFrom(text) {
  const t = String(text ?? '').trim();
  if (!/^[0-9a-fA-F]{64}$/.test(t)) throw new Error('ASSET_KEY must be 64 hex characters (32 bytes)');
  return Buffer.from(t, 'hex');
}
export function lockBytes(plain, key, iv = randomBytes(12)) {
  const c = createCipheriv('aes-256-gcm', key, iv); const body = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([MAGIC, iv, c.getAuthTag(), body]);
}
export function unlockBytes(locked, key) {
  if (locked.length < 36 || !locked.subarray(0, 8).equals(MAGIC)) throw new Error('not a locked asset');
  const d = createDecipheriv('aes-256-gcm', key, locked.subarray(8, 20)); d.setAuthTag(locked.subarray(20, 36));
  try { return Buffer.concat([d.update(locked.subarray(36)), d.final()]); } catch { throw new Error('the key does not open this asset'); }
}
export function readManifest(file = MANIFEST) { return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { files: [] }; }

// every file of the manifest unlocked into `publicDir`; returns one row a file: { served, state: 'there' | 'unlocked' | 'locked' }
export function unlockAll({ keyText = process.env.ASSET_KEY, lockedDir = LOCKED_DIR, publicDir = PUBLIC_DIR, mustUnlock = !!process.env.RENDER, log = console.log } = {}) {
  const rows = [];
  for (const f of readManifest(path.join(lockedDir, 'manifest.json')).files) {
    const out = path.join(publicDir, f.served);
    if (existsSync(out) && sha256(readFileSync(out)) === f.sha256) { rows.push({ served: f.served, state: 'there' }); continue; }
    if (!keyText) {
      if (mustUnlock) throw new Error(`ASSET_KEY is not set: ${f.served} cannot be unlocked (set it on this service; shared/tools/assets/asset_lock.mjs)`);
      log(`[asset_lock] ${f.served} stays locked: no ASSET_KEY in the environment — this build has no such file`);
      rows.push({ served: f.served, state: 'locked' }); continue;
    }
    const plain = unlockBytes(readFileSync(path.join(lockedDir, f.locked)), keyFrom(keyText));
    if (plain.length !== f.bytes || sha256(plain) !== f.sha256) throw new Error(`${f.served}: unlocked, but not the file the manifest names`);
    mkdirSync(path.dirname(out), { recursive: true }); writeFileSync(out, plain);
    log(`[asset_lock] ${f.served} unlocked (${plain.length} bytes)`); rows.push({ served: f.served, state: 'unlocked' });
  }
  return rows;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [cmd, a, b] = process.argv.slice(2);
  try {
    if (cmd === 'unlock') unlockAll();
    else if (cmd === 'check') {
      for (const f of readManifest().files) { const out = path.join(PUBLIC_DIR, f.served); const there = existsSync(out) && sha256(readFileSync(out)) === f.sha256;
        console.log(`${f.served}: locked as client/locked/${f.locked} (${f.bytes} bytes plain), ${there ? 'unlocked in client/public' : 'not unlocked here'}`); }
    } else if (cmd === 'lock' && a && b) {
      const key = keyFrom(process.env.ASSET_KEY); const plain = readFileSync(a); const name = path.basename(b) + '.lock';
      mkdirSync(LOCKED_DIR, { recursive: true }); writeFileSync(path.join(LOCKED_DIR, name), lockBytes(plain, key));
      const m = readManifest(); m.files = m.files.filter((f) => f.served !== b); m.files.push({ served: b, locked: name, bytes: plain.length, sha256: sha256(plain) });
      m.files.sort((x, y) => x.served.localeCompare(y.served)); writeFileSync(MANIFEST, JSON.stringify(m, null, 2) + '\n');
      console.log(`${b}: locked as client/locked/${name} (${plain.length} bytes plain)`);
    } else { console.error('usage: node asset_lock.mjs unlock | check | lock <plain file> <served path under client/public>'); process.exit(2); }
  } catch (e) { console.error(`[asset_lock] ${e.message}`); process.exit(1); }
}
