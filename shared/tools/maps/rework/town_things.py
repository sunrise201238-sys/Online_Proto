# Kept in the repository since 2026-12-04 (shared/tools/maps/rework/README.md); written in the session of Town's rework, b1105pt, and what follows is as it was written there.
# town_things.py — the things a merged model is made of (assess only, outside the project): each mesh node's triangles joined into
# pieces (by shared corners), the pieces into things (pieces whose boxes touch or lie within GAP of each other), inside a crop of the
# model's metres and under a ceiling. Prints, a group of nodes at a time, how many things there are and how big.
# usage: python -I town_things.py <glb> <x0> <x1> <z0> <z1> <ground y> <ceil m> <out.json> [gap m=0.10]
import sys, os, json, re
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # (glbio.py and meshparts.py lie beside this file; python -I leaves the script's own folder off the path)
from glbio import Glb
from meshparts import weld, parts
g = Glb(sys.argv[1]); X0, X1, Z0, Z1, GY, CEIL = (float(v) for v in sys.argv[2:8]); outp = sys.argv[8]; GAP = float(sys.argv[9]) if len(sys.argv) > 9 else 0.10
j = g.j; parent = {}
for i, n in enumerate(j['nodes']):
    for c in n.get('children', []): parent[c] = i
def cluster(lo, hi, gap):
    """boxes -> cluster ids: boxes whose extents grown by gap/2 overlap are one cluster (sweep on x)"""
    n = len(lo); par = np.arange(n)
    def find(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    a = lo - gap / 2; b = hi + gap / 2; order = np.argsort(a[:, 0]); active = []
    for i in order:
        active = [k for k in active if b[k, 0] >= a[i, 0]]
        for k in active:
            if a[i, 1] <= b[k, 1] and b[i, 1] >= a[k, 1] and a[i, 2] <= b[k, 2] and b[i, 2] >= a[k, 2]:
                ri, rk = find(i), find(k)
                if ri != rk: par[ri] = rk
        active.append(i)
    root = np.array([find(x) for x in range(n)]); _, ids = np.unique(root, return_inverse=True); return ids
groups = {}; things = []
for ni, mesh, pr, M in g.prims():
    node = j['nodes'][ni]; pn = j['nodes'][parent[ni]].get('name', '') if ni in parent else node.get('name', '')
    grp = re.sub(r'[_ ]?\d+$', '', pn) if not pn.startswith(('Building', 'Cars', 'Decor', 'gbase', 'tree', 'Background')) else re.sub(r'_\d+$', '', pn) if pn.startswith('Cars') else pn
    p = g.read(pr['attributes']['POSITION']).astype(np.float64); idx = g.read(pr['indices']).astype(np.int64).reshape(-1, 3); w = (M[:3, :3] @ p.T).T + M[:3, 3]
    wid = weld(w); tcomp, vcomp, ncomp = parts(wid[idx], int(wid.max()) + 1)
    lo = np.full((ncomp, 3), 1e9); hi = np.full((ncomp, 3), -1e9)
    for a in range(3): np.minimum.at(lo[:, a], vcomp[wid], w[:, a]); np.maximum.at(hi[:, a], vcomp[wid], w[:, a])
    used = np.unique(tcomp); lo = lo[used]; hi = hi[used]; ntri = np.bincount(tcomp, minlength=ncomp)[used]
    groups.setdefault(grp, []).append((pn, lo, hi, ntri))
print('crop x %.0f..%.0f z %.0f..%.0f, ground y %.2f, ceiling %.1f m, gap %.2f m' % (X0, X1, Z0, Z1, GY, CEIL, GAP))
tot = {'pieces': 0, 'things': 0}
for grp in sorted(groups):
    lo = np.concatenate([r[1] for r in groups[grp]]); hi = np.concatenate([r[2] for r in groups[grp]]); ntri = np.concatenate([r[3] for r in groups[grp]])
    # (inside the crop and under the ceiling: a piece's middle in the crop, its bottom under the ceiling)
    mid = (lo + hi) / 2; keep = (mid[:, 0] >= X0) & (mid[:, 0] <= X1) & (mid[:, 2] >= Z0) & (mid[:, 2] <= Z1) & (lo[:, 1] - GY < CEIL)
    lo, hi, ntri = lo[keep], hi[keep], ntri[keep]
    if not len(lo): print('%-24s nothing in the crop' % grp); continue
    ids = cluster(lo, hi, GAP); nth = ids.max() + 1; tlo = np.full((nth, 3), 1e9); thi = np.full((nth, 3), -1e9); tn = np.bincount(ids, minlength=nth); ttri = np.bincount(ids, weights=ntri, minlength=nth)
    for a in range(3): np.minimum.at(tlo[:, a], ids, lo[:, a]); np.maximum.at(thi[:, a], ids, hi[:, a])
    sz = thi - tlo; plan = np.maximum(sz[:, 0], sz[:, 2]); small = (plan < 0.3) & (sz[:, 1] < 0.3)
    big = ~small; tot['pieces'] += len(lo); tot['things'] += int(big.sum())
    print('%-24s pieces %5d -> things %4d (and %3d smaller than 0.3 m every way) | by longest side on the plan: under 1 m %3d, 1 to 3 m %3d, 3 to 8 m %3d, over 8 m %3d | taller than 2 m %3d' % (grp, len(lo), int(big.sum()), int(small.sum()), int((big & (plan < 1)).sum()), int((big & (plan >= 1) & (plan < 3)).sum()), int((big & (plan >= 3) & (plan < 8)).sum()), int((big & (plan >= 8)).sum()), int((big & (sz[:, 1] > 2)).sum())))
    for k in np.nonzero(big)[0]: things.append({'group': grp, 'lo': [round(float(v), 3) for v in tlo[k]], 'hi': [round(float(v), 3) for v in thi[k]], 'pieces': int(tn[k]), 'tris': int(ttri[k])})
print('in all: pieces', tot['pieces'], '-> things', tot['things'])
json.dump(things, open(outp, 'w'))
