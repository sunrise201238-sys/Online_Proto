// A THING TAKEN OUT OF A MERGED MODEL BY ITS OWN PIECES (b1105pw, user 2026-12-04, of one earth-filled block of Camp between two
// rows of them: "Remove this one specific sand basket (is it what it's called?) visually and physically in Camp."). A thing in a
// merged mesh has no node of its own. glb_delete_boxes.mjs takes it by its place: every triangle whose corners lie in a box goes,
// a neighbour's too where one lies wholly in it, and the new index lists are written at the file's end (Camp's model would have
// grown by 0.7 MB). This takes the thing by its PIECES: a mesh's triangles joined by shared corners (the corners welded by
// position, 1 mm), and only the pieces that lie WHOLLY inside the box (6 cm of slack) are dropped; a neighbour that touches the
// box keeps every triangle. (For Camp's block the two name the same 119 triangles: no triangle of the blocks beside it lies in the box.)
// The file is changed as little as can be: the index lists of the meshes that lose a piece are rewritten where they lie (shorter,
// the rest zeroed) and their counts set in the JSON part's own text; every other byte of the model stands and the file is no
// longer. It stops, writing nothing, unless the pieces found are the ones named — so a box drawn wide cannot take a thing nobody
// asked for.
// usage: node glb_drop_pieces.mjs <in.glb> <out.glb> "x0,x1,z0,z1,y0,y1" "<node>:<primitive>:<triangles>,..."
//   the box in the model's world units (for a map drawn at scale 4 with its middle at the origin: arena units / 4); the second
//   list is what is expected to go, as `node glb_drop_pieces.mjs <in.glb> - "<box>" ?` prints it without writing anything.
// Camp's block: node glb_drop_pieces.mjs camp.glb out.glb "15.72,17.73,55.33,57.37,-0.2,2.2" "50:3:98,50:4:21"
import { readFileSync, writeFileSync } from 'node:fs';
import { accessor, worlds, apply, TYPES } from './glb_read.mjs';
const [inF, outF, spec, expectS = '?'] = process.argv.slice(2); const B = spec.split(',').map(Number), G = 0.06;
const buf = readFileSync(inF); const jl = buf.readUInt32LE(12); let text = buf.subarray(20, 20 + jl).toString('utf8'); const json = JSON.parse(text);
const bl = buf.readUInt32LE(20 + jl); const bin = Buffer.from(buf.subarray(28 + jl, 28 + jl + bl)); const g = { json, bin, bl }; const W = worlds(json);
const users = new Map(); for (const m of json.meshes) for (const pr of m.primitives) if (pr.indices != null) users.set(pr.indices, (users.get(pr.indices) ?? 0) + 1);
const found = [], counts = [];
for (let ni = 0; ni < json.nodes.length; ni += 1) { const n = json.nodes[ni]; if (n.mesh == null) continue;
  json.meshes[n.mesh].primitives.forEach((pr, pi) => { if (pr.indices == null) return; const P = accessor(g, pr.attributes.POSITION), I = accessor(g, pr.indices); const nv = P.length / 3;
    const V = new Float64Array(P.length); let any = false;
    for (let j = 0; j < nv; j += 1) { const v = apply(W[ni], P[j * 3], P[j * 3 + 1], P[j * 3 + 2]); V[j * 3] = v[0]; V[j * 3 + 1] = v[1]; V[j * 3 + 2] = v[2];
      any ||= v[0] >= B[0] - G && v[0] <= B[1] + G && v[2] >= B[2] - G && v[2] <= B[3] + G && v[1] >= B[4] - G && v[1] <= B[5] + G; }
    if (!any) return;   // (no corner of this mesh in the box)
    // the corners welded by position, the triangles joined into pieces
    const key = new Map(), id = new Int32Array(nv); for (let j = 0; j < nv; j += 1) { const k = Math.round(V[j * 3] * 1000) + ',' + Math.round(V[j * 3 + 1] * 1000) + ',' + Math.round(V[j * 3 + 2] * 1000); let q = key.get(k); if (q == null) { q = key.size; key.set(k, q); } id[j] = q; }
    const par = new Int32Array(key.size).map((_, i) => i); const find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    for (let t = 0; t + 2 < I.length; t += 3) { const a = find(id[I[t]]); par[find(id[I[t + 1]])] = a; par[find(id[I[t + 2]])] = a; }
    const box = new Map(); for (let t = 0; t + 2 < I.length; t += 3) { const r = find(id[I[t]]); let p = box.get(r); if (!p) box.set(r, p = { tris: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }); p.tris += 1; for (const j of [I[t], I[t + 1], I[t + 2]]) for (let a = 0; a < 3; a += 1) { const v = V[j * 3 + a]; if (v < p.lo[a]) p.lo[a] = v; if (v > p.hi[a]) p.hi[a] = v; } }
    const drop = new Set();
    for (const [r, p] of box) if (p.lo[0] >= B[0] - G && p.hi[0] <= B[1] + G && p.lo[2] >= B[2] - G && p.hi[2] <= B[3] + G && p.lo[1] >= B[4] - G && p.hi[1] <= B[5] + G) { drop.add(r); found.push(`${ni}:${pi}:${p.tris}`);
      console.log(`out: node ${ni} "${n.name}" primitive ${pi} (${json.materials?.[pr.material]?.name ?? 'no material'}): a piece of ${p.tris} triangles, x ${p.lo[0].toFixed(3)}..${p.hi[0].toFixed(3)} y ${p.lo[1].toFixed(3)}..${p.hi[1].toFixed(3)} z ${p.lo[2].toFixed(3)}..${p.hi[2].toFixed(3)}`); }
    if (!drop.size) return; if (users.get(pr.indices) > 1) throw new Error('the index list is shared by another primitive: not handled');
    const keep = []; for (let t = 0; t + 2 < I.length; t += 3) if (!drop.has(find(id[I[t]]))) keep.push(I[t], I[t + 1], I[t + 2]);
    const a = json.accessors[pr.indices], bv = json.bufferViews[a.bufferView]; if (bv.byteStride) throw new Error('a strided index view: not handled'); if (a.min || a.max) throw new Error('an index list with min and max: not handled');
    const off = (bv.byteOffset || 0) + (a.byteOffset || 0), T = TYPES[a.componentType]; const out = new T(keep);
    bin.fill(0, off, off + a.count * T.BYTES_PER_ELEMENT); Buffer.from(out.buffer, out.byteOffset, out.byteLength).copy(bin, off);
    console.log(`     its index list: ${a.count / 3} triangles -> ${keep.length / 3}`); counts.push([a.count, keep.length]); }); }
if (found.sort().join(',') !== expectS.split(',').sort().join(',')) { console.log(`nothing written: the pieces found are ${found.join(',') || 'none'}, the ones named ${expectS}`); process.exit(expectS === '?' ? 0 : 1); }
// the counts, set in the JSON part's own text: every other character of it stands
for (const [was, now] of counts) { const a = `"count":${was}`; if (text.split(a).length !== 2) throw new Error(`${a} stands ${text.split(a).length - 1} times in the JSON part: not handled`); text = text.replace(a, `"count":${now}`); }
let jb = Buffer.from(text.replace(/ +$/, ''), 'utf8'); const pad = (4 - (jb.length % 4)) % 4; if (pad) jb = Buffer.concat([jb, Buffer.alloc(pad, 0x20)]);
const head = Buffer.alloc(12); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + jb.length + bin.length, 8);
const c1 = Buffer.alloc(8); c1.writeUInt32LE(jb.length, 0); c1.write('JSON', 4); const c2 = Buffer.alloc(8); c2.writeUInt32LE(bin.length, 0); c2.write('BIN\0', 4);
writeFileSync(outF, Buffer.concat([head, c1, jb, c2, bin])); console.log(`-> ${outF}: ${28 + jb.length + bin.length} bytes (was ${buf.length})`);
