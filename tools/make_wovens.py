#!/usr/bin/env python3
"""Woven surfaces drawn from the owner's product photos (24 Dec 2026), as seamless tiles with normal maps (_n):
  wicker    Encinitas patio chair: flat taupe strands over and under upright stakes, 8.8 in
  della     TWOPAGES Della rug, Marble White DA-04: chunky oat and sage loops, 32 in
  flannery  Pottery Barn Flannery rug: ivory high-low ribs with broken sand lines, 36 in
  ~/.cache/duncaster-tools/pyenv/bin/python tools/make_wovens.py [names]"""
import sys, numpy as np
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from make_living_fabrics import N, R, X, Y, rgb, noise, mix, smooth, yarns, save, wrapd

def wicker():
    nx, ny = 16, 32; px, py = N / nx, N / ny
    u = X / px + .05 * noise(40, 60); v = Y / py + .09 * noise(90, 24); j = np.floor(v).astype(int); fv = v - j - .5; fu = u - np.round(u); i = np.round(u).astype(int)
    prof = np.sqrt(np.clip(1 - np.abs(fv / .49) ** 2.6, 0, 1)); ph = .5 + .5 * np.cos(np.pi * (u + j)); hb = prof * (.30 + .70 * ph ** .8)
    ha = np.sqrt(np.clip(1 - (fu / .30) ** 2, 0, 1)) * .50; t = smooth(-.05, .05, ha - hb)
    cols = ['#a8957c', '#b5a28a', '#978469', '#beac95', '#8b7860']; wf = yarns(ny, cols, p=[.32, .26, .2, .12, .1], jit=.04)[j % ny]; wp = yarns(nx, cols[:3], jit=.03)[i % nx]
    wf = wf * (1 + .07 * noise(70, 2) + .07 * noise(22, 1.1))[..., None] * (.42 + .62 * hb)[..., None]; wp = wp * (1 + .06 * noise(1.2, 20))[..., None] * (.30 + .75 * ha)[..., None]
    c = mix(wf, wp, t); h = np.maximum(ha, hb); c = mix(np.broadcast_to(rgb('#4a3c2e'), c.shape), c, smooth(.02, .30, h)); save('wicker', c, h, 7.0)

def della():
    nx, ny = 34, 40; px, py = N / nx, N / ny; best = np.full((N, N), 9., np.float32); sec = best.copy(); who = np.zeros((N, N), int)
    J = np.random.default_rng(7); jx, jy, rot = J.normal(0, .055, (ny, nx)), J.normal(0, .055, (ny, nx)), J.normal(.35, .28, (ny, nx)) * np.where(np.arange(nx) % 2, 1, -1)
    wx, wy = X + 7 * noise(30, 30), Y + 7 * noise(30, 30); J0 = np.floor(wy / py).astype(int)
    for dj in (-1, 0, 1):
        j = (J0 + dj) % ny; off = .5 * (j % 2); I0 = np.floor(wx / px - off).astype(int)
        for di in (-1, 0, 1):
            i = (I0 + di) % nx; a = wrapd(wx, (i + .5 + off + jx[j, i]) * px) / px; b = wrapd(wy, (j + .5 + jy[j, i]) * py) / py; r = rot[j, i]
            d = (np.abs(a * np.cos(r) + b * np.sin(r)) ** 2.3 + np.abs(-a * np.sin(r) + b * np.cos(r)) ** 2.3) ** (1 / 2.3)
            m = d < best; sec = np.where(m, best, np.minimum(sec, d)); who = np.where(m, j * nx + i, who); best = np.where(m, d, best)
    edge = sec - best; dome = smooth(-.10, .34, edge) * (.72 + .28 * np.sqrt(np.clip(1 - (best / .8) ** 2, 0, 1)))
    col = yarns(nx * ny, ['#d3cfbb', '#c4bfa9', '#dedac8', '#b1ab94', '#c9bfac'], p=[.42, .30, .16, .05, .07], jit=.018).reshape(ny, nx, 3)
    st = 1 + .035 * J.standard_normal((1, nx)) + .035 * J.standard_normal((ny, 1)); col = np.clip(col * st[..., None], 0, 1).astype(np.float32).reshape(-1, 3)
    c = col[who] * (.68 + .32 * dome + .035 * noise(2, 2) + .03 * noise(5, 5))[..., None]; c = mix(np.broadcast_to(rgb('#a8a088'), c.shape), c, smooth(-.02, .05, edge)); save('della', c, dome * (1 + .06 * noise(3, 3)), 6.0)

def flannery():
    ny = 96; py = N / ny; v = Y / py + .13 * noise(60, 14); j = np.floor(v).astype(int); f = v - j - .5; rib = np.sqrt(np.clip(1 - (2 * f) ** 2, 0, 1)); j %= ny
    low = np.zeros((N, N), np.float32)                   # each rib drops to its sand-coloured low pile in long broken runs
    for k in range(ny): line = np.interp(np.arange(N), np.arange(0, N + 32, 32) * 1.0, np.r_[(z := (lambda q: np.convolve(np.r_[q[-3:], q, q[:3]], [.12, .22, .32, .22, .12, 0, 0], 'same')[3:-3] * 2.1)(np.random.default_rng(k).standard_normal(64))), z[0]]); low = np.where(j == k, smooth(.10, .95, line + .3 * np.sin(k * 1.7))[None], low)
    c = yarns(ny, ['#ece6d6', '#e5decb', '#f1ecdf'], jit=.012)[j] * (.80 + .20 * rib + .03 * noise(6, 2))[..., None]; c = mix(c, rgb('#cbbf9f') * (.80 + .18 * rib + .04 * noise(5, 1.5))[..., None], low * .62); save('flannery', c, rib * (1 - .55 * low), 3.4)

if __name__ == '__main__':
    for k in sys.argv[1:] or ('wicker', 'della', 'flannery'): globals()[k]()
