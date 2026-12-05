# make_concept_tiles.py — the built maps' own tile pictures (b1105qa; user 2026-12-05: "make new textures and use them according to what
# they suit in concept maps instead of looping the existing ones unconditionally. current issue is that sometimes the texture is so mild
# i can't even notice."). Grey tiles that repeat without a seam, each for one kind of surface, drawn by code as Town's own paving is
# drawn: every piece a raised face with a lit edge and a shaded edge (a height field lit from the upper left), the joints sunk, the
# pieces' tones apart — so the pattern reads at a distance. Each is tinted in the game by its surface's colour.
# (each tile's minFace, the least face that wears it: 0.2 m² for all since b1105qe, 0.05 for a crate's face and the hazard stripes — user
#  2026-12-05: "some objects are not fully textured yet. workbench in Factory/Scrapyard, some stuffs in Station etc.")
# usage: python -I make_concept_tiles.py <out dir> [name ...]     -> <name>.jpg each, and tiles.json (metres, the quiet place, means)
import sys, os, json
import numpy as np
from PIL import Image, ImageFilter

OUT = sys.argv[1]; ONLY = set(sys.argv[2:])
N = 512
def grid(n=N):
    Y, X = np.meshgrid(np.arange(n), np.arange(n), indexing='ij'); return Y.astype(np.float64), X.astype(np.float64)
Y, X = grid()

def noise(scale, seed, n=N, aniso=1.0):
    """smooth noise on the torus, -1..1 (scale: the blur's reach in pixels; aniso stretches it along x)"""
    r = np.random.default_rng(seed); w = r.standard_normal((n, n))
    fy = np.fft.fftfreq(n)[:, None]; fx = np.fft.fftfreq(n)[None, :]
    g = np.exp(-2.0 * (np.pi ** 2) * ((fx * scale * aniso) ** 2 + (fy * scale) ** 2))
    v = np.fft.ifft2(np.fft.fft2(w) * g).real; return v / (np.abs(v).max() + 1e-9)

def tdist(a, period):
    a = np.mod(a, period); return np.minimum(a, period - a)
def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)

def shade(H, strength=1.0):
    """light from the upper left on a height field (torus): 1 on a flat face, more on a slope that faces the light, less away"""
    gx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) * 0.5; gy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) * 0.5
    L = np.array([-0.55, -0.62, 0.56]); L /= np.linalg.norm(L)
    nx, ny, nz = -gx * strength, -gy * strength, np.ones_like(H); nl = np.sqrt(nx * nx + ny * ny + nz * nz)
    lam = (nx * L[0] + ny * L[1] + nz * L[2]) / nl
    return lam / L[2]

def pieces_rect(rows, cols, stagger=0.5, jitter_w=0.0, seed=1, n=N):
    """a bond of rows x cols pieces (each row shifted by `stagger` of a piece; widths jittered): per pixel the piece id and the
    distance in pixels to the piece's edge"""
    r = np.random.default_rng(seed); h = n / rows
    row = np.floor(Y / h).astype(int) % rows
    pid = np.zeros((n, n), int); d = np.zeros((n, n))
    for k in range(rows):
        m = row == k
        if jitter_w > 0:   # cut points along the row, jittered, summing to n
            w = np.maximum(0.35, 1 + r.uniform(-jitter_w, jitter_w, cols)); cuts = np.concatenate([[0], np.cumsum(w / w.sum() * n)])
        else:
            cuts = np.linspace(0, n, cols + 1)
        off = (k * stagger % 1.0) * (n / cols)
        xs = np.mod(X[m] + off, n); c = np.searchsorted(cuts, xs, side='right') - 1; c = np.clip(c, 0, cols - 1)
        dx = np.minimum(xs - cuts[c], cuts[c + 1] - xs); yy = Y[m] - k * h; dy = np.minimum(yy, h - yy)
        pid[m] = k * 1000 + c; d[m] = np.minimum(dx, dy)
    return pid, d

def voronoi(count, seed, n=N, jitter=1.0):
    """cells on the torus: per pixel the cell id, the distance to the nearest centre and to the cell's edge (second minus first, halved)"""
    r = np.random.default_rng(seed); g = int(np.ceil(np.sqrt(count)))
    pts = []
    for i in range(g):
        for j in range(g):
            pts.append(((i + 0.5 + r.uniform(-0.5, 0.5) * jitter) * n / g, (j + 0.5 + r.uniform(-0.5, 0.5) * jitter) * n / g))
    pts = np.array(pts); d1 = np.full((n, n), 1e9); d2 = np.full((n, n), 1e9); ids = np.zeros((n, n), int)
    for k, (py, px) in enumerate(pts):
        dy = tdist(Y - py, n); dx = tdist(X - px, n); dd = np.sqrt(dx * dx + dy * dy)
        closer = dd < d1; d2 = np.where(closer, d1, np.minimum(d2, dd)); ids = np.where(closer, k, ids); d1 = np.where(closer, dd, d1)
    return ids, d1, (d2 - d1) * 0.5

def tone(ids, amount, seed):
    r = np.random.default_rng(seed); t = r.uniform(-1, 1, ids.max() + 1); return t[ids] * amount

def finish(v, name, meta, blur=0.5, lo=0.30):
    v = np.clip(v, lo, 1.0)
    im = Image.fromarray((v * 255 + 0.5).astype(np.uint8), 'L')
    if blur > 0:
        big = Image.new('L', (N * 3, N * 3)); [big.paste(im, (i * N, j * N)) for i in range(3) for j in range(3)]
        im = big.filter(ImageFilter.GaussianBlur(blur)).crop((N, N, 2 * N, 2 * N))
    path = os.path.join(OUT, name + '.jpg'); im.convert("RGB").save(path, quality=80, optimize=True)
    a = np.asarray(Image.open(path).convert('L')).astype(np.float64) / 255.0
    lin = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
    # the quiet place: a pixel whose 9-pixel neighbourhood barely moves, near the value a surface's colour is set by — a piece's face (the
    # 75th percentile, not a joint) for a tile of pieces; the mean for a tile with no flat faces (a ridged sheet, sand, grass: `calib: mean`)
    pad = np.pad(lin, 4, mode='wrap'); from numpy.lib.stride_tricks import sliding_window_view as sw
    win = sw(pad, (9, 9)); spread = win.max(axis=(2, 3)) - win.min(axis=(2, 3)); face = lin.mean() if meta.pop('calib', None) == 'mean' else np.percentile(lin, 75)
    score = spread + 4 * np.abs(lin - face); yq, xq = np.unravel_index(np.argmin(score), score.shape)
    meta.update(quiet=[round((xq + 0.5) / N, 6), round((yq + 0.5) / N, 6)], quietLin=round(float(lin[yq, xq]), 6), mean=round(float(lin.mean()), 6),
                bytes=os.path.getsize(path), std=round(float(a.std()), 4))
    TILES[name] = meta; print('%-14s mean %.3f std %.3f quiet %.3f  %6d bytes' % (name, lin.mean(), a.std(), lin[yq, xq], os.path.getsize(path)))

TILES = {}
def want(name): return not ONLY or name in ONLY

# ---------------------------------------------------------------------------------------------------------------- floors
if want('asphalt'):   # a road: dense aggregate in a dark binder, a few tar-sealed cracks, faint wear along the lanes; 4 m a tile
    pts = np.random.default_rng(14).random((N, N))
    stones = smooth(0.0, 1.0, noise(0.6, 11)) * 0.14 + np.where(pts > 0.97, 0.30, 0) + np.where(pts < 0.025, -0.24, 0)
    g = noise(2.5, 12) * 0.05 + noise(30, 13) * 0.05
    crack = np.zeros((N, N)); r = np.random.default_rng(15)
    for _ in range(5):   # a crack: a wandering line
        y, x = r.uniform(0, N, 2); a = r.uniform(0, 2 * np.pi)
        for s_ in range(110):
            a += r.normal(0, 0.25); y = (y + np.sin(a) * 1.6) % N; x = (x + np.cos(a) * 1.6) % N
            dy = tdist(Y - y, N); dx = tdist(X - x, N); crack = np.maximum(crack, np.clip(1 - np.sqrt(dx * dx + dy * dy) / 1.5, 0, 1))
    v = 0.76 + stones + g - 0.34 * crack
    finish(v, 'asphalt', {'calib': 'mean', 'm': [4, 4], 'minFace': 0.2}, blur=0.35)

if want('pavers'):   # concrete pavers, as Town's: 2 x 2 square slabs a tile, each raised with a bevelled rim; 2 m a tile
    pid, d = pieces_rect(2, 2, stagger=0, seed=21)
    H = smooth(0, 14, d) * 0.9 + noise(3, 22) * 0.02
    v = (0.80 + tone(pid, 0.05, 23) + noise(1.2, 24) * 0.03 + noise(30, 25) * 0.04) * (0.62 + 0.38 * smooth(0, 6, d)) * shade(H * 18, 1.0)
    finish(v, 'pavers', {'m': [2, 2], 'minFace': 0.2})

if want('setts'):   # small square setts in running bond, for a sidewalk or a platform: 4 rows of 4 a tile; 2 m a tile
    pid, d = pieces_rect(4, 4, stagger=0.5, seed=31)
    H = smooth(0, 10, d) + noise(2, 32) * 0.03
    v = (0.80 + tone(pid, 0.07, 33) + noise(1.0, 34) * 0.03) * (0.58 + 0.42 * smooth(0, 4, d)) * shade(H * 14, 1.0)
    finish(v, 'setts', {'m': [2, 2], 'minFace': 0.2})

if want('flagstone'):   # a plaza's stone: big flags of uneven length in courses, a soft rim, each its own tone; 3 m a tile
    pid, d = pieces_rect(3, 3, stagger=0.37, jitter_w=0.45, seed=41)
    H = smooth(0, 12, d) + noise(4, 42) * 0.05
    v = (0.80 + tone(pid, 0.08, 43) + noise(1.0, 44) * 0.035 + noise(12, 45) * 0.04) * (0.6 + 0.4 * smooth(0, 5, d)) * shade(H * 16, 1.0)
    finish(v, 'flagstone', {'m': [3, 3], 'minFace': 0.2})

if want('gravel'):   # gravel and ballast: packed pebbles, each rounded and lit, gaps dark; 1.5 m a tile
    ids, d1, de = voronoi(420, 51, jitter=0.9)
    H = np.sqrt(np.clip(de / 7.0, 0, 1)); v = (0.82 + tone(ids, 0.12, 52)) * (0.45 + 0.55 * smooth(0, 3, de)) * shade(H * 10, 1.0)
    finish(v, 'gravel', {'m': [1.5, 1.5], 'minFace': 0.2}, blur=0.6)

if want('grass'):   # a lawn: thousands of short blades, each lit on one side, in tufts; darker clumps, a few dry patches; 3 m a tile
    r = np.random.default_rng(61); acc = np.zeros((N, N)); hgt = np.zeros((N, N))
    for _ in range(9000):
        y, x = r.uniform(0, N, 2); a = r.uniform(-0.7, 0.7) - np.pi / 2; L = r.uniform(6, 14); t = r.uniform(-1, 1)
        ys = (y + np.arange(0, L) * np.sin(a)).astype(int) % N; xs = (x + np.arange(0, L) * np.cos(a)).astype(int) % N
        acc[ys, xs] += 0.10 * t; hgt[ys, xs] = np.maximum(hgt[ys, xs], np.linspace(0.3, 1, len(ys)))
    clumps = noise(10, 63) * 0.13; dry = smooth(0.5, 0.8, noise(45, 64)) * 0.09
    v = (0.76 + np.clip(acc, -0.3, 0.3) + clumps + dry + hgt * 0.12) * (0.78 + 0.22 * shade(hgt * 4, 1.0))
    finish(v, 'grass', {'calib': 'mean', 'm': [3, 3], 'minFace': 0.2}, blur=0.5)

if want('dirt'):   # dry earth: plates cracked apart, the cracks dark, the plates' edges worn; 4 m a tile
    ids, d1, de = voronoi(64, 71, jitter=1.0)
    H = smooth(0, 9, de) + noise(3, 72) * 0.08
    v = (0.80 + tone(ids, 0.06, 73) + noise(1.2, 74) * 0.05 + noise(20, 75) * 0.05) * (0.50 + 0.50 * smooth(0, 3.5, de)) * shade(H * 12, 1.0)
    finish(v, 'dirt', {'m': [4, 4], 'minFace': 0.2})

if want('sand'):   # sand: ripples a wind left, fine grain; 3 m a tile
    warp = noise(40, 81) * 18; rip = np.sin((Y + warp) / N * 2 * np.pi * 14)
    H = rip * 0.5 + noise(1.0, 82) * 0.08
    v = (0.84 + noise(0.8, 83) * 0.05 + noise(30, 84) * 0.04) * shade(H * 5, 1.0)
    finish(v, 'sand', {'calib': 'mean', 'm': [3, 3], 'minFace': 0.2})

if want('factory_floor'):   # a hall's cast floor: slabs with wide saw-cut joints, worn edges, oil stains, tyre scuffs; 6 m a tile
    pid, d = pieces_rect(2, 2, stagger=0, seed=91)
    stains = smooth(0.5, 0.85, noise(22, 92)) * 0.16 + smooth(0.55, 0.9, noise(8, 93)) * 0.10
    scuff = smooth(0.6, 0.95, noise(3, 97, aniso=0.15)) * 0.10
    H = smooth(0, 5, d)
    v = (0.82 + tone(pid, 0.06, 94) + noise(0.8, 95) * 0.06 + noise(50, 96) * 0.05 - stains - scuff) * (0.40 + 0.60 * smooth(0, 3.5, d)) * shade(H * 6, 0.8)
    finish(v, 'factory_floor', {'m': [6, 6], 'minFace': 0.2})

if want('marble'):   # polished marble: 2 x 2 big tiles, veins branching across each, clouds of tone, a fine grout line; 4 m a tile
    pid, d = pieces_rect(2, 2, stagger=0, seed=101)
    w = noise(14, 102) * 40 + noise(4, 106) * 8
    f1 = np.abs(np.sin((X * 0.8 + Y * 0.45 + w + tone(pid, 300, 103)) / N * 2 * np.pi * 2.5))
    f2 = np.abs(np.sin((X * -0.3 + Y * 0.9 + w * 0.7 + tone(pid, 300, 107)) / N * 2 * np.pi * 4))
    veins = (1 - smooth(0, 0.05, f1)) * 0.26 + (1 - smooth(0, 0.035, f2)) * 0.14 + (1 - smooth(0, 0.2, f1)) * 0.05
    v = (0.90 + tone(pid, 0.05, 104) + noise(20, 105) * 0.06 - veins) * (0.50 + 0.50 * smooth(0, 2.2, d))
    finish(v, 'marble', {'m': [4, 4], 'minFace': 0.2})

if want('floor_tiles'):   # a concourse's ceramic tiles: 4 x 4 squares a tile, a grout line, a faint bevel; 2.4 m a tile
    pid, d = pieces_rect(4, 4, stagger=0, seed=111)
    H = smooth(0, 4, d)
    v = (0.86 + tone(pid, 0.05, 112) + noise(1.0, 113) * 0.015) * (0.55 + 0.45 * smooth(0, 2.2, d)) * shade(H * 8, 0.9)
    finish(v, 'floor_tiles', {'m': [2.4, 2.4], 'minFace': 0.2})

if want('diamond'):   # tread plate: raised diamonds in rows, each row leaning the other way; 1.2 m a tile
    k = 11; ry = np.floor(Y / (N / k)) % 2; cy = np.mod(Y, N / k) - N / k / 2; cx = np.mod(X + ry * (N / k / 2), N / k) - N / k / 2
    lean = np.where(ry == 0, 1, -1)
    u = (cx * 0.92 + cy * 0.38 * lean) / (N / k * 0.45); w = (cy * 0.92 - cx * 0.38 * lean) / (N / k * 0.13)
    bump = np.clip(1 - (u * u + w * w), 0, 1) ** 0.6
    H = bump + noise(2, 121) * 0.04
    v = (0.80 + noise(1.0, 122) * 0.04 + noise(30, 123) * 0.06) * shade(H * 11, 1.0)
    finish(v, 'diamond', {'calib': 'mean', 'm': [1.2, 1.2], 'minFace': 0.2})

# ---------------------------------------------------------------------------------------------------------------- walls
if want('bricks'):   # bricks in running bond: 8 courses of 4 a tile, each raised from its mortar, each its own tone; 1.6 m a tile
    pid, d = pieces_rect(8, 4, stagger=0.5, seed=131)
    H = smooth(0, 6, d) + noise(1.5, 132) * 0.05
    v = (0.80 + tone(pid, 0.10, 133) + noise(1.0, 134) * 0.05) * (0.50 + 0.50 * smooth(0, 3, d)) * shade(H * 12, 1.0)
    finish(v, 'bricks', {'m': [1.6, 1.6], 'minFace': 0.2})

if want('blocks'):   # concrete masonry: 5 courses of 2 big blocks a tile, raised, each its tone; 2.4 m a tile
    pid, d = pieces_rect(5, 2, stagger=0.5, seed=141)
    H = smooth(0, 8, d) + noise(2, 142) * 0.04
    v = (0.82 + tone(pid, 0.06, 143) + noise(0.9, 144) * 0.04 + noise(10, 145) * 0.03) * (0.52 + 0.48 * smooth(0, 3.5, d)) * shade(H * 14, 1.0)
    finish(v, 'blocks', {'m': [2.4, 2.4], 'minFace': 0.2})

if want('stone'):   # ashlar: courses of dressed stone, lengths uneven, rims soft, each stone its tone; 3 m a tile
    pid, d = pieces_rect(6, 3, stagger=0.41, jitter_w=0.5, seed=151)
    H = smooth(0, 9, d) + noise(3, 152) * 0.06
    v = (0.82 + tone(pid, 0.08, 153) + noise(1.0, 154) * 0.04 + noise(14, 155) * 0.04) * (0.52 + 0.48 * smooth(0, 3.5, d)) * shade(H * 14, 1.0)
    finish(v, 'stone', {'m': [3, 3], 'minFace': 0.2})


# ---------------------------------------------------------------------------------------------------------------- metal
if want('corrugated'):   # a corrugated sheet: 12 ridges a tile, lit on one flank, a lap seam, rust running down from the laps; 2 x 4 m
    prof = np.sin(X / N * 2 * np.pi * 12); H = prof * 0.5
    lap = tdist(Y - N * 0.18, N); seam = (1 - smooth(0, 3, lap)) * 0.25
    rust = smooth(0.4, 0.9, noise(8, 171, aniso=2.5)) * smooth(0, N * 0.6, np.mod(Y - N * 0.18, N)) * 0.0 + smooth(0.55, 0.95, noise(6, 172, aniso=3.0)) * 0.12
    v = (0.84 + noise(1.0, 173) * 0.02 - rust - seam) * shade(H * 9, 1.0)
    finish(v, 'corrugated', {'calib': 'mean', 'm': [2, 4], 'minFace': 0.2})

if want('plates'):   # riveted plates: 2 x 2 panels a tile, seams sunk, rivets along every edge; 3 m a tile
    pid, d = pieces_rect(2, 2, stagger=0, seed=181)
    pitch = N / 2 / 9; ry = tdist(Y - 9, N / 2); rx = tdist(X - 9, N / 2)
    along = np.minimum(tdist(np.mod(X, pitch) - pitch / 2, pitch), tdist(np.mod(Y, pitch) - pitch / 2, pitch))
    riv = np.clip(1 - np.sqrt(np.minimum(ry, rx) ** 2 + along ** 2) / 3.2, 0, 1) * (np.minimum(ry, rx) < 4)
    H = smooth(0, 6, d) * 0.7 + riv * 0.6 + noise(4, 182) * 0.03
    streak = smooth(0.5, 0.95, noise(7, 183, aniso=3.0)) * 0.08
    v = (0.82 + tone(pid, 0.05, 184) + noise(1.0, 185) * 0.025 - streak) * (0.5 + 0.5 * smooth(0, 2.5, d)) * shade(H * 10, 1.0)
    finish(v, 'plates', {'m': [3, 3], 'minFace': 0.2})

if want('container'):   # a shipping container's side: deep trapezoid ribs down it, dents, rust streaks; 2.4 m a tile
    p = np.mod(X, N / 8) / (N / 8); prof = np.clip(np.abs(p - 0.5) * 4 - 0.6, -1, 1)   # flat crest, sloped flanks
    H = -prof * 0.5 + noise(10, 191) * 0.05
    rust = smooth(0.55, 0.95, noise(5, 192, aniso=3.5)) * 0.14
    v = (0.83 + noise(1.0, 193) * 0.02 + noise(40, 194) * 0.04 - rust) * shade(H * 8, 1.0)
    finish(v, 'container', {'calib': 'mean', 'm': [2.4, 2.4], 'minFace': 0.2})

if want('painted'):   # painted metal: two panels a tile on a sunk seam, a row of bolts along it, chips and scratches, grime running down; 3 m a tile
    pid, d = pieces_rect(1, 2, stagger=0, seed=201)
    sc = np.zeros((N, N)); r = np.random.default_rng(202)
    for _ in range(70):
        y, x = r.uniform(0, N, 2); a = r.uniform(0, np.pi); L = r.uniform(8, 40)
        t = np.clip(((X - x) * np.cos(a) + (Y - y) * np.sin(a)) / L, 0, 1); px = x + t * L * np.cos(a); py = y + t * L * np.sin(a)
        dd = np.sqrt(tdist(X - px, N) ** 2 + tdist(Y - py, N) ** 2); sc = np.maximum(sc, np.clip(1 - dd / 1.3, 0, 1))
    bolt = np.clip(1 - np.sqrt(tdist(X - 10, N / 2) ** 2 + tdist(np.mod(Y, N / 10) - N / 20, N / 10) ** 2) / 3.0, 0, 1)
    grime = smooth(0.45, 0.95, noise(6, 203, aniso=3.0)) * 0.16
    H = smooth(0, 4, d) * 0.5 + bolt * 0.6
    v = (0.84 + noise(30, 204) * 0.05 - grime + sc * 0.14) * (0.45 + 0.55 * smooth(0, 3, d)) * shade(H * 10, 1.0)
    finish(v, 'painted', {'m': [3, 3], 'minFace': 0.2})

if want('hazard'):   # hazard stripes: dark bands across at 45 degrees; 1 m a tile
    s = np.mod((X + Y) / N * 4, 1.0); band = smooth(0.46, 0.5, s) - smooth(0.96, 1.0, s)
    v = (0.88 + noise(1.0, 211) * 0.03 + noise(20, 212) * 0.03) * (1 - 0.72 * band)
    finish(v, 'hazard', {'m': [1, 1], 'minFace': 0.05}, lo=0.2)

# ---------------------------------------------------------------------------------------------------------------- wood, cloth, roofs
if want('planks'):   # planks: 8 a tile, ends staggered, grain along each, a nail at each end; 1.6 m a tile
    pid, d = pieces_rect(8, 2, stagger=0.37, jitter_w=0.3, seed=221)
    grain = noise(0.9, 222, aniso=0.08) * 0.10 + noise(3, 223, aniso=0.1) * 0.06
    H = smooth(0, 4, d) + grain * 0.5
    v = (0.80 + tone(pid, 0.09, 224) + grain) * (0.5 + 0.5 * smooth(0, 2.5, d)) * shade(H * 8, 1.0)
    finish(v, 'planks', {'m': [1.6, 1.6], 'minFace': 0.2}, blur=0.4)

if want('crate'):   # a crate's face, fitted to it: a frame of boards round the edge, a diagonal brace, boards inside
    edge = np.minimum(np.minimum(X, N - 1 - X), np.minimum(Y, N - 1 - Y)); frame = edge < N * 0.13
    diag = np.abs((X - Y)) < N * 0.07
    inner = np.floor(Y / (N / 5)).astype(int)
    board = np.where(frame, 0, np.where(diag, 1, 2 + inner))
    dd = np.minimum(np.where(frame, N * 0.13 - edge, edge - N * 0.13), np.where(diag, N * 0.07 - np.abs(X - Y), np.abs(np.abs(X - Y) - N * 0.07)))
    d = np.clip(np.where(frame | diag, np.abs(dd), np.minimum(np.abs(dd), tdist(Y, N / 5))), 0, 40)
    grain = noise(0.9, 231, aniso=0.08) * 0.10
    H = smooth(0, 5, d) + np.where(frame | diag, 0.6, 0) + grain * 0.4
    v = (0.80 + tone(board, 0.07, 232) + grain) * (0.5 + 0.5 * smooth(0, 2.5, d)) * shade(H * 10, 1.0)
    finish(v, 'crate', {'m': [1, 1], 'minFace': 0.05, 'fit': True}, blur=0.4)

if want('roof_tiles'):   # roof tiles: rows lapping down the slope, each tile's rounded foot throwing a shade on the row below; 2 m a tile
    rows, cols = 8, 6; h = N / rows; w = N / cols; row = np.floor(Y / h); xs = np.mod(X + (row % 2) * w / 2, N); col = np.floor(xs / w)
    yy = (Y - row * h) / h; xx = (xs - col * w) / w - 0.5
    foot = 0.78 + 0.22 * np.sqrt(np.clip(1 - (2 * xx) ** 2, 0, 1))   # where a tile's rounded foot ends, down its own row
    inside = yy < foot; shadow = np.where(inside, 0, 1) * (1 - smooth(0, 0.18, yy - foot))
    gap = 1 - smooth(0, 0.05, 0.5 - np.abs(xx))
    pid = (row * 100 + col).astype(int)
    H = np.where(inside, 0.4 + 0.6 * yy, 0.2)
    v = (0.84 + tone(pid, 0.09, 243) + noise(1.0, 244) * 0.03) * (1 - 0.45 * shadow) * (1 - 0.35 * gap) * shade(H * 5, 1.0)
    finish(v, 'roof_tiles', {'m': [2, 2], 'minFace': 0.2})

if want('fabric'):   # canvas: a coarse visible weave, soft folds, a sewn seam each tile; 1 m a tile
    wx = np.sin(X / N * 2 * np.pi * 48); wy = np.sin(Y / N * 2 * np.pi * 48)
    weave = np.where(wx * wy > 0, 0.06, -0.06) * np.abs(wx * wy) ** 0.5
    folds = noise(20, 251, aniso=0.3) * 0.10
    seam = (1 - smooth(0, 4, tdist(X, N))) * 0.22 - (1 - smooth(0, 1.5, tdist(X - 6, N))) * 0.0
    v = 0.84 + weave + folds + noise(1.0, 252) * 0.02 - seam
    finish(v, 'fabric', {'calib': 'mean', 'm': [1, 1], 'minFace': 0.2})

old = json.load(open(os.path.join(OUT, 'tiles.json'))) if ONLY and os.path.exists(os.path.join(OUT, 'tiles.json')) else {}   # (a partial run keeps the rest)
old.update(TILES); json.dump(old, open(os.path.join(OUT, 'tiles.json'), 'w'), indent=1)
