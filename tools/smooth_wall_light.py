#!/usr/bin/env python3
"""Take the seams out of the walls' baked light (owner, 24 Dec 2026: "weird seams in the wall ... go through the whole house").
Each wall was built of panels, every panel with its own patch in the lightmap, and the patches' edges baked dark - a line at
every joint. Here the light near a joint is replaced by one smooth field shared by the panels on both sides, read from their
clean middles. Rewrites data/design/lightmaps/*.jpg in place (the originals are in git: run it on those):
  node tools/wall_tris.mjs /tmp/walls.json && python3 -I tools/smooth_wall_light.py /tmp/walls.json && node tools/build_assets.mjs lightmaps
"""
import json, sys, collections, pathlib
import numpy as np
from PIL import Image
LM = pathlib.Path(__file__).resolve().parent.parent / 'data/design/lightmaps'
G, REACH = 0.0125, 1.1          # the field's grid; how far from a joint the light is eased back to the bake (m)
# light that is no longer true: over the kitchen window, where the model's old crown stood (axis, plane, from, to, up from; m)
STALE = [(2, -42.598 * 0.3048, 24.2 * 0.3048, 30.75 * 0.3048, 10.08 * 0.3048)]
walls = json.load(open(sys.argv[1]))
if len(sys.argv) > 2: OUT = pathlib.Path(sys.argv[2]); OUT.mkdir(exist_ok=True)
else: OUT = LM
img = {n: np.asarray(Image.open(LM / f'{n}.jpg').convert('RGB')).astype(np.float32) for n in walls}
new = {n: a.copy() for n, a in img.items()}
def family(n):
    if n.startswith(('Paint__', 'Wallpaper__')): return 'paint'
    if n in ('Walls_Exterior',): return 'ext'
    return n
def box(a, r):                                         # box blur, r cells each way, edges padded with nothing
    for ax in (0, 1):
        p = [(0, 0)] * a.ndim; p[ax] = (r + 1, r); c = np.cumsum(np.pad(a, p), axis=ax); n = a.shape[ax]
        a = np.take(np.pad(c, [(0, r + 1) if i == ax else (0, 0) for i in range(a.ndim)], mode='edge'), np.arange(n) + 2 * r + 1, axis=ax) - np.take(c, np.arange(n), axis=ax)
    return a / (2 * r + 1) ** 2
def soft(a, r): return box(box(a, r), r)
def grow(m):
    o = m.copy(); o[1:] |= m[:-1]; o[:-1] |= m[1:]; o[:, 1:] |= m[:, :-1]; o[:, :-1] |= m[:, 1:]; return o
# charts: triangles joined through shared lightmap corners, on one plane
planes = collections.defaultdict(list)
for n, T in walls.items():
    T = np.array(T).reshape(-1, 3, 5)
    if not len(T): continue
    nn = np.cross(T[:, 1, :3] - T[:, 0, :3], T[:, 2, :3] - T[:, 0, :3]); l = np.linalg.norm(nn, axis=1); ok = l > 1e-7; T, nn = T[ok], nn[ok] / l[ok, None]
    par = list(range(len(T)))
    def find(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    seen = {}
    for i, t in enumerate(T):
        ax = int(np.argmax(abs(nn[i]))); key = (ax, int(np.sign(nn[i][ax])))
        for k in range(3):
            q = (*key, *np.round(t[k, 3:], 4), *np.round(t[k, :3], 3))
            if q in seen: par[find(i)] = find(seen[q])
            else: seen[q] = i
    ch = collections.defaultdict(list)
    for i in range(len(T)): ch[find(i)].append(i)
    for ids in ch.values():
        m = nn[ids[0]]; ax = int(np.argmax(abs(m)))
        if abs(m[ax]) < 0.99 or ax == 1: continue
        planes[(family(n), ax, int(np.sign(m[ax])), round(float(T[ids[0], 0, ax]) / 0.02))].append((n, T[ids]))
# neighbouring offsets (a sheet a few mm proud of the next) count as one plane
keys = sorted(planes); merged = []
for k in keys:
    if merged and merged[-1][0][:3] == k[:3] and k[3] - merged[-1][0][3] <= 1: merged[-1] = (k, merged[-1][1] + planes[k])
    else: merged.append((k, list(planes[k])))
def inside(t2, X, Y, pad=0.0):
    (x0, y0), (x1, y1), (x2, y2) = t2; d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
    if abs(d) < 1e-14: return None
    s = ((X - x0) * (y2 - y0) - (x2 - x0) * (Y - y0)) / d; t = ((x1 - x0) * (Y - y0) - (X - x0) * (y1 - y0)) / d
    return s, t, (s >= -pad) & (t >= -pad) & (s + t <= 1 + pad)
def sample(a, x, y):
    h, w = a.shape[:2]; x = np.clip(x - 0.5, 0, w - 1.001); y = np.clip(y - 0.5, 0, h - 1.001); i, j = x.astype(int), y.astype(int); fx, fy = (x - i)[..., None], (y - j)[..., None]
    return (a[j, i] * (1 - fx) + a[j, i + 1] * fx) * (1 - fy) + (a[j + 1, i] * (1 - fx) + a[j + 1, i + 1] * fx) * fy
joints = 0
for key, charts in merged:
    if len(charts) < 2: continue
    ax = key[1]; h = 2 if ax == 0 else 0
    allp = np.concatenate([t[:, :, [h, 1]].reshape(-1, 2) for _, t in charts]); lo = allp.min(0) - 0.05; sz = np.ceil((allp.max(0) + 0.05 - lo) / G).astype(int) + 1
    if sz[0] * sz[1] > 4e6: continue
    X, Y = np.meshgrid(lo[0] + np.arange(sz[0]) * G, lo[1] + np.arange(sz[1]) * G); num = np.zeros((*X.shape, 3), np.float32); den = np.zeros(X.shape, np.float32); masks = []; got = []
    for n, t in charts:
        a = img[n]; H, W = a.shape[:2]; m = np.zeros(X.shape, bool); val = np.zeros((*X.shape, 3), np.float32)
        px = 0.0
        for tri in t:
            r = inside(tri[:, [h, 1]], X, Y, 1e-6)
            if r is None: continue
            s, q, ok = r; u = tri[0, 3] + s * (tri[1, 3] - tri[0, 3]) + q * (tri[2, 3] - tri[0, 3]); v = tri[0, 4] + s * (tri[1, 4] - tri[0, 4]) + q * (tri[2, 4] - tri[0, 4])
            val[ok] = sample(a, u[ok] * W, v[ok] * H); m |= ok
            cr = lambda c: 0.5 * abs((tri[1, c[0]] - tri[0, c[0]]) * (tri[2, c[1]] - tri[0, c[1]]) - (tri[1, c[1]] - tri[0, c[1]]) * (tri[2, c[0]] - tri[0, c[0]])); A3 = cr((h, 1)); Au = cr((3, 4)) * W * H
            if Au > 0: px = max(px, (A3 / Au) ** 0.5)
        e = m
        for _ in range(int(np.clip(2.5 * px, 0.04, 0.12) / G)):                 # leave out the dark rim (but a sliver keeps its middle)
            q = ~grow(~e)
            if q.sum() < 12: break
            e = q
        lum = float(np.median(val[e].mean(1))) if e.any() else 0.0; got.append((m, e, val, lum))
    # sheets hidden behind another baked black: out of it altogether
    top = max(g[3] for g in got); keep = [g[3] > 0.5 * top for g in got]; charts = [c for c, k in zip(charts, keep) if k]; got = [g for g, k in zip(got, keep) if k]
    if len(charts) < 2: continue
    stale = np.zeros(X.shape, bool)
    for a0, pl, h0, h1, up in STALE:
        if a0 == ax and abs(key[3] * 0.02 - pl) < 0.03: stale |= (X > h0) & (X < h1) & (Y > up)
    for i, (m, e, val, _) in enumerate(got):                                       # a panel speaks for itself mostly from its middle, away from its joints
        oth = np.zeros(X.shape, bool)
        for k, g in enumerate(got):
            if k != i: oth |= g[0]
        f = oth & ~m; d = np.zeros(X.shape, np.float32); R = 28
        for k in range(R): d[f & (d == 0)] = (k + 1) / R; f = grow(f)
        d[d == 0] = 1; wt = e * (0.004 + d ** 4) * ~stale; num += val * wt[..., None]; den += wt; masks.append((m, 0))
    F = None
    for r in (9, 28, 96):                                                          # the nearest clean light, reaching further only where there is none
        n1, d1 = soft(num, r), soft(den, r)
        f = n1 / np.maximum(d1, 1e-6)[..., None]
        if F is None: F, conf = f, np.clip(d1 / 0.02, 0, 1)
        else: F = F * conf[..., None] + f * (1 - conf[..., None]); conf = np.maximum(conf, np.clip(d1 / 0.02, 0, 1))
    for i, (n, t) in enumerate(charts):
        oth = np.zeros(X.shape, bool)
        for k, (m, _) in enumerate(masks):
            if k != i: oth |= m
        oth &= ~masks[i][0]
        near = np.zeros(X.shape, np.float32); K = int(REACH / G); front = oth
        if not (grow(grow(grow(oth))) & masks[i][0]).any(): continue
        joints += 1
        for k in range(K): near[front & (near == 0)] = 1 - k / K; front = grow(front)
        near = near * near * (3 - 2 * near); near[stale] = 1
        # only out from real joints: other panels close by but not touching (across an opening) count for little anyway
        a, o = img[n], new[n]; H, W = a.shape[:2]; uv = t[:, :, 3:] * [W, H]; x0, y0 = np.floor(uv.reshape(-1, 2).min(0)).astype(int) - 3; x1, y1 = np.ceil(uv.reshape(-1, 2).max(0)).astype(int) + 3
        x0, y0 = max(0, x0), max(0, y0); x1, y1 = min(W, x1), min(H, y1); U, V = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5); best = np.full(U.shape, 9e9); PX, PY = np.zeros(U.shape), np.zeros(U.shape)
        for q, tri in zip(uv, t):
            r = inside(q, U, V)
            if r is None: continue
            s, w, _ = r; size = max(1.0, np.ptp(q, axis=0).max()); d = np.maximum(0, np.maximum(np.maximum(-s, -w), s + w - 1)) * size
            better = d < best; best = np.where(better, d, best)
            for arr, c in ((PX, h), (PY, 1)): v = tri[0, c] + s * (tri[1, c] - tri[0, c]) + w * (tri[2, c] - tri[0, c]); arr[better] = v[better]
        ok = best < 2.2; gx = (PX[ok] - lo[0]) / G + 0.5; gy = (PY[ok] - lo[1]) / G + 0.5
        w = sample(near[..., None], gx, gy); f = sample(F, gx, gy); sub = o[y0:y1, x0:x1]; sub[ok] = sub[ok] * (1 - w) + f * w
# the black between the panels' patches: filled out from their edges, or it creeps back in as the picture is made smaller
for n, T in walls.items():
    o = new[n]; H, W = o.shape[:2]; cov = np.zeros((H, W), bool)
    for tri in np.array(T).reshape(-1, 3, 5)[:, :, 3:] * [W, H]:
        x0, y0 = np.maximum(0, np.floor(tri.min(0)).astype(int) - 1); x1, y1 = np.minimum([W, H], np.ceil(tri.max(0)).astype(int) + 1)
        if x1 <= x0 or y1 <= y0: continue
        U, V = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5); r = inside(tri, U, V)
        if r is not None: cov[y0:y1, x0:x1] |= r[2]
    dim = cov & (o.mean(2) < 6); cov &= ~dim                       # a patch baked black is not worth spreading
    for _ in range(14):
        s, c = np.zeros_like(o), np.zeros((H, W), np.float32)
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): m = np.roll(cov, d, ax); s += np.roll(o, d, ax) * m[..., None]; c += m
        f = ~cov & ~dim & (c > 0); o[f] = s[f] / c[f][:, None]; cov |= f
# the arch fill over the front door: one even light (its bake came out ribbed)
if 'FrontDoor_ArchFill' in new: a = new['FrontDoor_ArchFill']; a[:] = np.minimum(255, 1.55 * np.percentile(a.reshape(-1, 3), 80, axis=0))
ch = 0
for n, a in new.items():
    if abs(a - img[n]).max() > 0.6: Image.fromarray(np.clip(a + 0.5, 0, 255).astype(np.uint8)).save(OUT / f'{n}.jpg', quality=95, subsampling=0); ch += 1
print(f'{joints} panel edges eased, {ch} lightmaps rewritten')
