# Kept in the repository since 2026-12-04 (shared/tools/maps/rework/README.md); written in the session of Town's rework, b1105pt, and what follows is as it was written there.
# glbio.py — a GLB read into its JSON and its BIN, its accessors as numpy arrays (views where the layout allows, so a write back into
# the same bytes is possible), its nodes' world matrices, and the file written again. For the session's texture work on the maps'
# models; outside the project.
import json, struct
import numpy as np

COMP = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
DTYPE = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}


class Glb:
    def __init__(self, path):
        b = open(path, 'rb').read()
        magic, ver, total = struct.unpack_from('<4sII', b, 0); assert magic == b'glTF' and ver == 2
        n, t = struct.unpack_from('<I4s', b, 12); assert t == b'JSON'
        self.j = json.loads(b[20:20 + n]); off = 20 + n
        m, t2 = struct.unpack_from('<I4s', b, off); assert t2 == b'BIN\x00'
        self.bin = bytearray(b[off + 8: off + 8 + m])

    def view(self, i):
        """accessor i as an array over the BIN's own bytes when it is tightly packed (a change of it changes the file's data)"""
        a = self.j['accessors'][i]; v = self.j['bufferViews'][a['bufferView']]; comp = COMP[a['type']]; dt = np.dtype(DTYPE[a['componentType']]).newbyteorder('<')
        off = v.get('byteOffset', 0) + a.get('byteOffset', 0); stride = v.get('byteStride') or dt.itemsize * comp
        if stride == dt.itemsize * comp:
            return np.frombuffer(self.bin, dtype=dt, count=a['count'] * comp, offset=off).reshape(a['count'], comp)
        raw = np.frombuffer(self.bin, dtype=np.uint8, count=(a['count'] - 1) * stride + dt.itemsize * comp, offset=off)
        idx = (np.arange(a['count'])[:, None] * stride + np.arange(dt.itemsize * comp)[None, :]).ravel()
        return raw[idx].view(dt).reshape(a['count'], comp).copy()          # (a copy: an interleaved view is not written back by this tool)

    def read(self, i):
        a = self.j['accessors'][i]; out = np.array(self.view(i))
        if a.get('normalized'):
            out = out.astype(np.float32) / {5121: 255.0, 5123: 65535.0, 5120: 127.0, 5122: 32767.0}[a['componentType']]
        return out

    def world_matrices(self):
        """node index -> its 4x4 world matrix (column vectors: p_world = M @ [x, y, z, 1])"""
        nodes = self.j.get('nodes', []); local = []
        for nd in nodes:
            if 'matrix' in nd: M = np.array(nd['matrix'], dtype=np.float64).reshape(4, 4).T
            else:
                T = np.eye(4); T[:3, 3] = nd.get('translation', [0, 0, 0]); x, y, z, w = nd.get('rotation', [0, 0, 0, 1])
                R = np.eye(4); R[:3, :3] = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]
                S = np.diag(list(nd.get('scale', [1, 1, 1])) + [1.0]); M = T @ R @ S
            local.append(M)
        world = [None] * len(nodes)
        def walk(i, parent):
            world[i] = parent @ local[i]
            for c in nodes[i].get('children', []): walk(c, world[i])
        sc = self.j['scenes'][self.j.get('scene', 0)]
        for r in sc['nodes']: walk(r, np.eye(4))
        return world

    def prims(self):
        """every drawn primitive: (node index, mesh index, primitive dict, world matrix)"""
        W = self.world_matrices(); out = []
        for ni, nd in enumerate(self.j.get('nodes', [])):
            if 'mesh' in nd and W[ni] is not None:
                for pr in self.j['meshes'][nd['mesh']]['primitives']: out.append((ni, nd['mesh'], pr, W[ni]))
        return out

    def image_bytes(self, i):
        v = self.j['bufferViews'][self.j['images'][i]['bufferView']]; o = v.get('byteOffset', 0); return bytes(self.bin[o:o + v['byteLength']])

    def append_view(self, data, target=None):
        """bytes added at the BIN's end as a new bufferView; its index"""
        while len(self.bin) % 4: self.bin.append(0)
        off = len(self.bin); self.bin.extend(data); v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
        if target: v['target'] = target
        self.j['bufferViews'].append(v); return len(self.j['bufferViews']) - 1

    def write(self, path):
        while len(self.bin) % 4: self.bin.append(0)
        self.j['buffers'][0]['byteLength'] = len(self.bin)
        js = json.dumps(self.j, separators=(',', ':')).encode('utf8'); js += b' ' * ((4 - len(js) % 4) % 4)
        total = 12 + 8 + len(js) + 8 + len(self.bin)
        with open(path, 'wb') as f:
            f.write(struct.pack('<4sII', b'glTF', 2, total)); f.write(struct.pack('<I4s', len(js), b'JSON')); f.write(js)
            f.write(struct.pack('<I4s', len(self.bin), b'BIN\x00')); f.write(self.bin)
        return total
