// THE COMMAND VIEW HEARS AS IT SEES (b1105pu, user 2026-12-04: "for the commander mode. i want the audio sound to be third person pov
// instead of first person pov."; of the four things put to them: "go as your suggestions except 命中提示和被打中聲 ... turn it off.";
// "apply the commander mode sound to PT and 1.0.2 (online and offline)"). The page's own code is read here (client/src/main.js):
// the command view's ears are a function of numbers alone, taken out of the file and run; the rest — that no unit is the
// viewer's own there, that the hit hint, the being-hit sound and the shield's two stay silent there, that the frame's pass
// hands the command view's ear on — is read off the source, as the other tests of the page's code do.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const main = fs.readFileSync(new URL('../../client/src/main.js', import.meta.url), 'utf8');
// a function's own text, from its first line to the closing brace at the line's start
const fnText = (name) => { const m = main.match(new RegExp(`\\nfunction ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n\\}`)); assert.ok(m, `${name} is in main.js`); return m[0]; };
const spaceLine = main.match(/\nconst SFX_SPACE = (\{[^}]*\});/);
assert.ok(spaceLine, 'SFX_SPACE is in main.js');
const SFX_SPACE = new Function(`return ${spaceLine[1]};`)();
const ears = new Function('SFX_SPACE', `${fnText('sfxSpaceEars')}\nreturn sfxSpaceEars;`)(SFX_SPACE);
const earsCmd = new Function('SFX_SPACE', `${fnText('sfxSpaceEarsCmd')}\nreturn sfxSpaceEarsCmd;`)(SFX_SPACE);
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

test('command view: the middle of the screen is the full level in both ears, at every zoom', () => {
  for (const s of [1, 2.5, 5.4, 10.4, 21]) {
    const [l, r] = earsCmd(0, 0, 1, 0, s);
    assert.ok(near(l, 1) && near(r, 1), `at ${s} times the closest zoom: ${l}, ${r}`);
    const [l2, r2] = earsCmd(0, -SFX_SPACE.near * s, 1, 0, s);   // (straight up the screen, at the near distance of that zoom)
    assert.ok(near(l2, 1) && near(r2, 1), `the near distance scales with the zoom (${s}): ${l2}, ${r2}`);
  }
});

test('command view: what is heard is told as the screen shows it — the same ears for the same place on the picture at any zoom', () => {
  for (const [dx, dz] of [[10, 0], [-40, 25], [67, -30], [130, 90], [-300, 5]]) {
    const a = earsCmd(dx, dz, 1, 0, 1);
    for (const s of [2, 5.4, 10.4]) {
      const b = earsCmd(dx * s, dz * s, 1, 0, s);
      assert.ok(near(a[0], b[0]) && near(a[1], b[1]), `(${dx}, ${dz}) at the closest zoom and (${dx * s}, ${dz * s}) at ${s} times: ${a} against ${b}`);
    }
  }
});

test('command view: at the closest zoom the level by distance is the shooter view\'s own law; pulled back, the same place is louder', () => {
  for (const d of [10, 24, 40, 80, 160, 400]) {
    const foot = Math.max(...ears(0, 0, d, 1, 0));    // (straight ahead: no side to it)
    const cmd = Math.max(...earsCmd(0, d, 1, 0, 1));
    assert.ok(near(foot, cmd), `${d} units off: ${foot} on foot, ${cmd} in the command view at its closest`);
  }
  assert.ok(near(Math.max(...earsCmd(0, 100, 1, 0, 1)), (SFX_SPACE.near / 100) ** SFX_SPACE.roll), 'a hundred units off, close in: the law');
  assert.ok(Math.max(...earsCmd(0, 100, 1, 0, 5.4)) > 0.99, 'the same hundred units with the whole of a small board in the picture: full');
  assert.ok(near(Math.max(...earsCmd(0, 5000, 1, 0, 1)), SFX_SPACE.floor), 'and never under the floor');
});

test('command view: the side is the screen\'s — right of the middle in the right ear, left in the left, by how far out', () => {
  const drop = 10 ** (-SFX_SPACE.sideDb / 20);
  const [l, r] = earsCmd(SFX_SPACE.cmdPan, 0, 1, 0, 1);
  assert.ok(r > l && near(l / r, drop), `at cmdPan to the right: the left ear sideDb under (${l}, ${r})`);
  const [l2, r2] = earsCmd(-SFX_SPACE.cmdPan * 3, 0, 1, 0, 1);
  assert.ok(l2 > r2 && near(r2 / l2, drop), `far to the left: the right ear sideDb under and no more (${l2}, ${r2})`);
  const [l3, r3] = earsCmd(SFX_SPACE.cmdPan / 2, 0, 1, 0, 1);
  assert.ok(near(l3 / r3, 10 ** (-SFX_SPACE.sideDb * 0.5 / 20)), `halfway out: half of it (${l3}, ${r3})`);
  const [l4, r4] = earsCmd(0, -50, 1, 0, 1);
  assert.ok(near(l4, r4), 'straight up the screen: both ears alike');
  // the screen's right is the camera's own x axis on the ground, whatever way the camera is turned
  const [l5, r5] = earsCmd(0, 20, 0, 1, 1);
  assert.ok(r5 > l5, 'with the screen\'s right along +z, a unit at +z is in the right ear');
  // the side follows the zoom as the level does
  const a = earsCmd(16, 0, 1, 0, 1), b = earsCmd(16 * 6, 0, 1, 0, 6);
  assert.ok(near(a[0], b[0]) && near(a[1], b[1]), 'the same place on the picture, the same side');
});

test('command view: no unit is the viewer\'s own there, and the hit hint, the being-hit sound and the shield\'s two stay silent', () => {
  assert.match(fnText('sfxCmdView'), /return dioramaActive\(\) && !finale\.active;/, 'the command view as the sounds read it: the picture is the command camera\'s');
  assert.match(fnText('sfxOwn'), /mech === state\.player[^\n]*&& !sfxCmdView\(\)/, 'sfxOwn: not in the command view');
  assert.match(fnText('hitSfx'), /\{\n  if \(sfxCmdView\(\)\) return;/, 'the hit hint and the being-hit sound: not in the command view');
  assert.match(fnText('blockSfx'), /\{\n  if \(sfxCmdView\(\)\) return;/, 'the shield\'s two, which stand in for them: not in the command view');
  const cmdEar = fnText('sfxCmdEar');
  assert.match(cmdEar, /if \(!sfxCmdView\(\)\) return null;/, 'the ear is the command view\'s alone');
  assert.match(cmdEar, /x: c\.tx, z: c\.tz, s: Math\.max\(1, c\.dist \/ DIORAMA_VIEW\.minDist\)/, 'the middle of the screen on the ground, and how far back the camera stands against its closest');
});

test('command view: the frame\'s pass tells every unit\'s place from the command view\'s ear, the player\'s own unit too', () => {
  const pass = fnText('updateUnitSfx');
  assert.match(pass, /const cmdEar = sfxCmdEar\(\);/, 'the ear is found once a frame');
  assert.match(pass, /sfxViewMech = !cmdEar && \(/, 'a spectator\'s watched unit is not heard as its own in the command view');
  assert.match(pass, /sfxSpaceTell\(m, ear, earRx, earRz, cmdEar\);/, 'and handed to every unit\'s place');
  const tell = fnText('sfxSpaceTell');
  const cmdAt = tell.indexOf('if (cmd && m.root)'), directAt = tell.indexOf('m === ear');
  assert.ok(cmdAt > 0 && directAt > cmdAt, 'the command view\'s branch comes before the one that leaves the ear\'s own unit direct');
  assert.match(tell, /sfxSpaceEarsCmd\(a\.x - cmd\.x, a\.z - cmd\.z, rx, rz, cmd\.s\); sfxPlaceSet\(at, e\[0\], e\[1\], false\)/, 'a place, never direct');
});
