# Kept in the repository since 2026-12-04 (shared/tools/maps/rework/README.md); written in the session of Town's rework, b1105pt, and what follows is as it was written there.
# meshparts.py — the parts of a mesh: triangles joined through corners that stand at one place (welded to a millimetre). For the
# session's texture work; outside the project.
import numpy as np

def weld(P, tol=1e-3):
    """each vertex's welded id (vertices at one place share it)"""
    q = np.round(P / tol).astype(np.int64); _, inv = np.unique(q, axis=0, return_inverse=True); return inv.ravel()

def parts(tri_w, nw):
    """tri_w: triangles as welded ids (n, 3); the part id of every triangle and the number of parts"""
    parent = np.arange(nw)
    def find(x):
        r = x
        while parent[r] != r: r = parent[r]
        while parent[x] != r: parent[x], x = r, parent[x]
        return r
    for a, b, c in tri_w:
        ra, rb, rc = find(a), find(b), find(c)
        if ra != rb: parent[rb] = ra
        ra = find(a)
        if rc != ra: parent[rc] = ra
    root = np.array([find(x) for x in range(nw)]); _, comp = np.unique(root, return_inverse=True)
    return comp[tri_w[:, 0]], comp, comp.max() + 1


def regions(tri_w, normals, cos_min, same=None):
    """the smooth faces of a mesh: triangles joined across an edge they share (two welded corners) when their normals are within the
    angle (and, given `same`, when they carry the same mark there: one colour a face); the region id of every triangle and the
    number of regions"""
    n = len(tri_w); parent = np.arange(n)
    def find(x):
        r = x
        while parent[r] != r: r = parent[r]
        while parent[x] != r: parent[x], x = r, parent[x]
        return r
    e = np.concatenate([tri_w[:, [0, 1]], tri_w[:, [1, 2]], tri_w[:, [2, 0]]]); e.sort(axis=1); owner = np.tile(np.arange(n), 3)
    key = e[:, 0].astype(np.int64) * (int(tri_w.max()) + 1) + e[:, 1]; order = np.argsort(key, kind='stable'); key = key[order]; owner = owner[order]
    eq = np.nonzero(key[1:] == key[:-1])[0]
    a = owner[eq]; b = owner[eq + 1]; ok = (normals[a] * normals[b]).sum(axis=1) >= cos_min
    if same is not None: ok &= same[a] == same[b]
    for x, y in zip(a[ok], b[ok]):
        rx, ry = find(x), find(y)
        if rx != ry: parent[ry] = rx
    root = np.array([find(x) for x in range(n)]); _, reg = np.unique(root, return_inverse=True)
    return reg, reg.max() + 1
