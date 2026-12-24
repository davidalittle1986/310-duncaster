#!/usr/bin/env python3
"""The living room's upholstery (owner, 24 Dec 2026, a photo of nine numbered swatches), woven thread by thread so it stays crisp
close up: colours, counts, spacings and motifs are read off the photo (scale from the phone lying in it, ~46 px to the inch).
  1 spool chairs   green-olive grid weave, cream nubs in fours    6 couch pillows     blue flowers and olive scrolls, ikat edges
  3 their pillows  sage twill, cream stitched chevron stripes     7 wingbacks         chunky cream and oat tweed
  4 couch          Bassett Milo linen 6446-0D                     8 wingback pillows  grey-blue plaid, olive and slate lines
  5 couch pillows  denim linen, cream bands with a tan braid      9 wingback pillows  grey chambray, fine lines, cream knots
Each is a seamless tile (TILE inches square) with a normal map (_n).
  ~/.cache/duncaster-tools/pyenv/bin/python tools/make_living_fabrics.py [numbers]"""
import pathlib, sys, numpy as np
from PIL import Image
OUT = pathlib.Path(__file__).resolve().parent.parent / 'data/design'
N = 2048                                                 # drawn at twice the saved size
R = np.random.default_rng(24)
Y, X = np.mgrid[0:N, 0:N].astype(np.float32); X += .5; Y += .5
rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255

def noise(sx, sy, seed=None):                            # wrapped gaussian noise, sx / sy px soft, unit spread
    r = np.random.default_rng(seed) if seed is not None else R
    k = np.exp(-2 * (np.pi * sx * np.fft.rfftfreq(N)) ** 2)[None] * np.exp(-2 * (np.pi * sy * np.fft.fftfreq(N)) ** 2)[:, None]
    a = np.fft.irfft2(np.fft.rfft2(r.standard_normal((N, N))) * k, s=(N, N)).astype(np.float32); return a / a.std()
def mix(a, b, t): t = np.clip(t, 0, 1)[..., None]; return a * (1 - t) + b * t
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def weave(nx, ny, warp, weft, over=None, wob=.16, slub=.10, gap=.5, fibre=.05, wx=1.0, wy=1.0):
    """plain weave: warp (nx x 3) and weft (ny x 3) colours; over[j, i] says the warp is on top. Returns colour, height"""
    px, py = N / nx, N / ny
    u = X / px + wob * noise(px * .8, py * 2.2); v = Y / py + wob * noise(px * 2.2, py * .8)
    i, j = np.floor(u).astype(int), np.floor(v).astype(int); fu, fv = u - i - .5, v - j - .5; i %= nx; j %= ny
    top = ((i + j) % 2 == 0) if over is None else over[j, i]
    prof = lambda f, w: np.sqrt(np.clip(1 - (2 * f / w) ** 2, 0, 1))
    ha = prof(fu, wx) * (.62 + .38 * np.cos(np.pi * fv)); hb = prof(fv, wy) * (.62 + .38 * np.cos(np.pi * fu))
    sa = 1 + slub * noise(px * .4, py * 7) + fibre * noise(.8, 7); sb = 1 + slub * noise(px * 7, py * .4) + fibre * noise(7, .8)
    ca = warp[i] * (sa * (1 - gap + gap * ha))[..., None]; cb = weft[j] * (sb * (1 - gap + gap * hb))[..., None]
    a = ha + (.35 * top - .35 * ~top); b = hb; t = smooth(-.08, .08, a - b)
    return mix(cb, ca, t), np.maximum(ha * .8 + .2 * top, hb * .8 + .2 * ~top) * .5
def yarns(n, cols, p=None, jit=.03): c = np.stack([rgb(h) for h in cols]); return np.clip(c[R.choice(len(cols), n, p=p)] * (1 + jit * R.standard_normal((n, 1))), 0, 1).astype(np.float32)
def save(name, c, h, k, size=1024, nsize=1024, q=88):
    Image.fromarray(np.uint8(np.clip(c, 0, 1) * 255 + .5)).resize((size, size), Image.LANCZOS).save(OUT / f'{name}.jpg', quality=q, optimize=True)
    h = np.asarray(Image.fromarray(h.astype(np.float32)).resize((nsize, nsize), Image.BOX)); k *= nsize / 1024
    n = np.dstack([-(np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    Image.fromarray(np.uint8((n * .5 + .5) * 255)).save(OUT / f'{name}_n.jpg', quality=82, optimize=True)
    print(name, (np.clip(c, 0, 1).reshape(-1, 3).mean(0) * 255).round())
def wrapd(a, b, p=N): return (a - b + p / 2) % p - p / 2

def f1():                                                # 9 in: 96 columns, 128 rows; fours of nubs, half-dropped every 8 columns
    nx, ny = 96, 128; px, py = N / nx, N / ny
    u = X / px + .09 * noise(60, 40); v = Y / py + .09 * noise(40, 60); i, j = np.floor(u), np.floor(v); fu, fv = u - i - .5, v - j - .5
    cell = np.clip(1 - np.abs(fu / .5) ** 3.2, 0, 1) * np.clip(1 - np.abs(fv / .5) ** 3.0, 0, 1); cell = smooth(.12, .75, cell)
    base = yarns(ny, ['#c6b994', '#cfc39f', '#bbae88', '#c1b594'])[j.astype(int) % ny] * (1 + .07 * noise(9, 2) + .05 * noise(2, 1))[..., None]
    c = mix(np.broadcast_to(rgb('#463d2a'), base.shape) * (1 + .12 * noise(2, 2))[..., None], base, cell); h = cell * .42
    for ox, oy in ((0, 0), (4, 8)):
        for dx, dy in ((0, -2.0), (0, 2.0), (-1.55, 0), (1.55, 0)):
            jx, jy = np.floor((X / px - ox) / 8 + .5).astype(int) % 12, np.floor((Y / py - oy) / 16 + .5).astype(int) % 8
            J = np.random.default_rng(int(ox * 7 + dx * 100 + dy * 10 + 999)).normal(0, .10, (8, 12, 3))[jy, jx]
            a = wrapd(X / px, ox + 4 * 0 + dx + J[..., 0], 8); b = wrapd(Y / py, oy + dy + J[..., 1], 16)
            r = np.sqrt((a / (.70 + .3 * J[..., 2])) ** 2 + (b / .92) ** 2); m = smooth(1.05, .86, r); dome = np.sqrt(np.clip(1 - r ** 2, 0, 1))
            c = mix(c * (1 - .35 * smooth(1.35, 1.0, r))[..., None], rgb('#efe5cd') * (.66 + .36 * dome + .035 * noise(3, 1.5))[..., None], m); h = np.where(m > .5, .35 + .65 * dome, h)
    save('lr1_grid', c, h, 5.0)

def f3():                                                # 8.4 in: six stitched chevron stripes on fine twill
    nx = 200; I, J = np.meshgrid(np.arange(nx), np.arange(nx)); over = ((I + J) % 4) < 2
    c, h = weave(nx, nx, yarns(nx, ['#a39b87', '#aca490', '#98907c']), yarns(nx, ['#afa896', '#a59d8a', '#b7b09f']), over, slub=.045, gap=.34); h = h * .45
    P, st = N / 6, N / 52; a = wrapd(X, 0, P) + 3 * noise(40, 120); s = np.abs(a); w = N / 8.4 * .175
    t = (Y + s * .85) / st + .06 * noise(12, 12); f = t - np.floor(t) - .5; k = np.floor(t).astype(int)
    e = np.sqrt(np.clip(1 - (f / .43) ** 2, 0, 1)) * smooth(w, w - 7, s) * smooth(0, 5, s); m = smooth(.10, .42, e)
    c = c * (1 - .28 * smooth(w + 12, w, s) * (1 - m))[..., None]
    c = mix(c, rgb('#eee4d3') * (.60 + .42 * e + .05 * noise(2, 5))[..., None], m); save('lr3_chevron', c, np.maximum(h, m * (.35 + .65 * e)), 4.2, nsize=1024)

def f4():                                                # 8 in of Milo linen
    n = 192; c, h = weave(n, n, yarns(n, ['#dccbab', '#e1d1b3', '#d5c3a1'], jit=.022), yarns(n, ['#e3d4b7', '#dac8a8', '#e8dbc1', '#d0bc99'], p=[.42, .3, .18, .10], jit=.025), slub=.045, gap=.24, fibre=.045)
    c = c * (1 + .028 * noise(130, 4) + .012 * noise(4, 130))[..., None]; save('lr4_milo', c, h, 2.6)

def f5():                                                # 8.4 in: two repeats of denim ground and cream band
    n = 150; c, h = weave(n, n, yarns(n, ['#747c7f', '#6b7478', '#7d8588']), yarns(n, ['#8c9497', '#9ca2a3', '#828a8e', '#b0b4b2'], p=[.42, .28, .24, .06], jit=.03), slub=.085, gap=.40); h *= .7
    P = N / 2; IN = N / 8.4; a = wrapd(X, 0, P) + 2 * noise(30, 200); s = np.abs(a); m = smooth(.70 * IN + 3, .70 * IN - 3, s)
    r = 9.2; q = Y / r + (np.floor(X / 13) % 2) * .5; rib = np.sqrt(np.clip(1 - (2 * ((X / 13) % 1) - 1) ** 2, 0, 1)) * (.7 + .3 * np.cos(2 * np.pi * q)); 
    cream = rgb('#efe4d0') * (.74 + .30 * rib + .04 * noise(2, 4))[..., None]; c = mix(c, cream, m); h = h * (1 - m) + m * (.35 + .35 * rib)
    bw = .135 * IN; col = np.floor(a / bw); inb = (col >= -2) & (col < 2); fx = a / bw - col - .5; q = Y / (N / 84) + (col % 2) * .5; fy = q - np.floor(q) - .5
    d = np.sqrt((fx / .52) ** 2 + (fy / .50) ** 2); dome = np.sqrt(np.clip(1 - d ** 2, 0, 1)); mb = smooth(1.02, .84, d) * inb
    c = np.where((inb)[..., None], c * .62 + rgb('#8b6f55') * .18, c)
    c = mix(c, rgb('#b3957a') * (.62 + .45 * dome + .05 * noise(4, 2))[..., None], mb); h = np.where(mb > .5, .4 + .6 * dome, h); save('lr5_stripe', c, h, 4.0)

def f6():                                                # 14 x 11.5 in, drawn in the photo's own coordinates (1240 x 1020), then broken into weft streaks
    TW, TH = 1240, 1020; sx, sy = N / TW, N / TH; shift = noise(150, 1.5) * 2.6 + noise(30, 1.1) * 2.2
    x, y = (X + shift * 1.6) / sx, (Y + .8 * noise(20, 6)) / sy
    c = np.broadcast_to(rgb('#eadfc6'), (N, N, 3)).copy() * (1 + .02 * noise(60, 2))[..., None]
    olive, deep, pale = rgb('#8f8d62'), rgb('#6a6942'), rgb('#bdbb9a')
    def leaf(pts, w, light=0, ox=0, oy=0):
        nonlocal c
        p = np.array(pts, float); t = np.linspace(0, 1, len(p)); T = np.linspace(0, 1, 60)
        def cr(k):                                       # Catmull-Rom through the traced points
            q = np.r_[[2 * p[0, k] - p[1, k]], p[:, k], [2 * p[-1, k] - p[-2, k]]]; g = T * (len(p) - 1); i = np.minimum(g.astype(int), len(p) - 2); f = g - i
            a, b, d, e = q[i], q[i + 1], q[i + 2], q[i + 3]; return .5 * (2 * b + (d - a) * f + (2 * a - 5 * b + 4 * d - e) * f ** 2 + (3 * b - a - 3 * d + e) * f ** 3)
        cx, cy = cr(0) + ox, cr(1) + oy; best = np.full((N, N), 1e9, np.float32); who = np.zeros((N, N), np.float32); side = np.zeros((N, N), np.float32)
        for k in range(59):
            ax, ay, bx, by = cx[k], cy[k], cx[k + 1], cy[k + 1]; dx, dy = bx - ax, by - ay; L = dx * dx + dy * dy + 1e-6
            X0 = wrapd(x, ax, TW); Y0 = wrapd(y, ay, TH); u = np.clip((X0 * dx + Y0 * dy) / L, 0, 1); ex, ey = X0 - u * dx, Y0 - u * dy; d = ex * ex + ey * ey; m = d < best
            best[m] = d[m]; who[m] = (T[k] + u[m] / 59); side[m] = (dx * Y0 - dy * X0)[m]
        d = np.sqrt(best); W = w / 2 * np.clip(np.sin(np.pi * np.clip(who, 0, 1) ** .8), 0, 1) ** .75 + 1.6; e = d / W; m = smooth(1.08, .92, e)
        hatch = .5 + .5 * np.sin(2 * np.pi * (who * 34 + np.sign(side) * e * 1.2)); body = mix(np.broadcast_to(olive if not light else pale, c.shape), pale if not light else rgb('#d9d5b9'), smooth(.0, .9, np.sign(side) * e * .9 + .1) * (.35 + .45 * hatch))
        body = mix(body, deep if not light else olive, smooth(.70, .98, e) * .85 * (side < 0) + smooth(3.2, 1.2, d) * .7); c = mix(c, body, m)
    V = [([(480, 600), (468, 700), (474, 820), (468, 930), (480, 1110)], 22, 1), ([(480, 600), (466, 480), (490, 365), (560, 318), (640, 322), (697, 288)], 34, 0), ([(585, 316), (566, 240), (528, 185), (488, 148)], 52, 0),
         ([(480, 20), (545, 48), (572, 120), (592, 188), (642, 226)], 60, 0), ([(598, 18), (640, 60), (652, 110), (640, 165)], 36, 0), ([(484, 592), (498, 520), (540, 440), (596, 398)], 56, 0), ([(688, 388), (740, 366), (804, 362)], 26, 0),
         ([(452, 566), (408, 500), (335, 474), (255, 494)], 38, 1), ([(470, 572), (405, 546), (346, 568), (330, 632)], 32, 1), ([(512, 610), (430, 640), (398, 715), (424, 800), (398, 905)], 60, 0), ([(490, 618), (545, 690), (574, 770), (528, 856)], 50, 0), ([(496, 940), (580, 890), (680, 888), (750, 944)], 52, 0)]
    for ox, oy in ((0, 0), (620, 255)):
        for pts, w, l in V: leaf(pts, w, l, ox, oy)
    for k, (fx, fy) in enumerate(((800, 100), (800, 610), (180, 355), (180, 865))):
        a, b = wrapd(x, fx, TW), wrapd(y, fy, TH); r = np.hypot(a / 196, b / 206); th = np.arctan2(b, a)
        rag = lambda n, amp, ph: amp * np.abs(np.sin(th * n / 2 + ph + k)) + amp * .5 * np.sin(th * (n * 2 + 1) + k)
        light, navy, slate, ice = rgb('#98a2a5'), rgb('#424c58'), rgb('#6d7880'), rgb('#bcc5c7')
        spokes = .5 + .5 * np.sin(th * 58 + 3 * noise(9, 9, 5 + k))
        R1 = 1 - rag(34, .045, 0); m = smooth(R1 + .015, R1 - .015, r); f = mix(np.broadcast_to(light, c.shape), slate, spokes * .55)
        for rr, amp, n, col, st in ((.80, .06, 30, navy, .22), (.545, .035, 22, slate, .5), (.47, .035, 22, navy, .15), (.32, .05, 9, ice, .12), (.20, .05, 7, light, .3), (.13, .03, 6, rgb('#e6dfcb'), .1)):
            q = rr - rag(n, amp, rr * 9); f = mix(f, col, smooth(q + .014, q - .014, r)); f = mix(f, slate, smooth(q + .014, q - .014, r) * spokes * st * .6)
        c = mix(c, f, m)
    v = Y / (N / 186) + .12 * noise(60, 3); fv = v - np.floor(v) - .5; h = np.sqrt(np.clip(1 - (2 * fv) ** 2, 0, 1)); row = (np.random.default_rng(3).normal(0, .028, 187))[np.floor(v).astype(int) % 186]
    c = c * ((.84 + .2 * h) * (1 + row + .035 * noise(9, .9)))[..., None]; save('lr6_floral', c, h * .5, 2.6)

def f7():                                                # 11 in of chunky tweed
    n, m = 78, 92; w1 = yarns(n, ['#efe3d2', '#e6d6c1', '#f4ebdd', '#d9c5ad'], p=[.45, .27, .2, .08]); w2 = yarns(m, ['#f3e9da', '#e9dbc7', '#dfcdb6', '#cdb59b'], p=[.42, .32, .18, .08])
    c, h = weave(n, m, w1, w2, wob=.20, slub=.03, gap=.20, fibre=.05); lum = h * 2
    c = mix(np.broadcast_to(rgb('#9a7e64'), c.shape) * (1 + .15 * noise(5, 5))[..., None], c, smooth(.40, .78, lum + .07 * noise(7, 7))); save('lr7_tweed', c * (1 + .03 * noise(24, 24))[..., None], h * (1 + .12 * noise(10, 10)), 5.2)

def plaid(n, cols, lines, period, reps):                 # a colour per yarn from [start, end, colour] in inches
    out = np.zeros((n, 3), np.float32); pos = (np.arange(n) + .5) / n * period * reps % period
    for a, b, h in lines: out[(pos >= a) & (pos < b)] = rgb(h)
    return out * (1 + .045 * R.standard_normal((n, 1))).astype(np.float32)
def f8():                                                # 8.4 in: olive lines one way (every 4.2 in), slate lines the other
    n = 168; g, cr = '#adb2ad', '#e8dbc7'; ol, sl = '#93865f', '#636c70'
    warp = plaid(n, 0, [(0, .25, cr), (.25, .35, ol), (.35, .75, cr), (.75, .85, ol), (.85, 1.25, cr), (1.25, 1.35, ol), (1.35, 1.6, cr), (1.6, 4.2, g)], 4.2, 2)
    weft = plaid(n, 0, [(0, .3, cr), (.3, .45, sl), (.45, .95, cr), (.95, 1.1, sl), (1.1, 1.65, g), (1.65, 1.8, sl), (1.8, 2.3, g), (2.3, 2.45, sl), (2.45, 2.8, cr), (2.8, 8.4, g)], 8.4, 1)
    c, h = weave(n, n, warp, weft, slub=.065, gap=.30, fibre=.05); c = c * (1 + .03 * noise(70, 6))[..., None]; save('lr8_plaid', c, h, 3.0)

def f9():                                                # 9.6 in: eight fine lines, seven knots down each, half-dropped
    n = 192; c, h = weave(n, n, yarns(n, ['#aeb3ab', '#b9bdb4', '#a3a9a2']), yarns(n, ['#bfc3ba', '#b2b7af', '#9ca39d', '#c9ccc4'], p=[.4, .33, .15, .12], jit=.025), slub=.07, gap=.30); c = c * (1 + .05 * noise(90, 4))[..., None]; h *= .5
    P, K = N / 8, N / 7; a = wrapd(X, P / 2, P) + 2.2 * noise(60, 90); c = mix(c, rgb('#5f625b') * np.ones_like(c), smooth(3.6, 1.6, np.abs(a)) * .75)
    b = wrapd(Y, (np.floor(X / P) % 2) * K / 2 + K / 4, K); ca, sa = np.cos(.35), np.sin(.35); p, q = a * ca + b * sa, -a * sa + b * ca
    d = np.hypot(p / 25, q / 19); dome = np.sqrt(np.clip(1 - d * d, 0, 1)); wrap = .5 + .5 * np.sin((q + p * p * .012) * 1.05); m = smooth(1.04, .9, d)
    c = c * (1 - .35 * smooth(1.45, 1.0, d))[..., None]; c = mix(c, rgb('#ece6d8') * (.56 + .34 * dome + .16 * wrap)[..., None], m); h = np.where(m > .5, .4 + .6 * dome + .08 * wrap, h); save('lr9_knots', c, h, 3.6)

if __name__ == '__main__':
    for k in sys.argv[1:] or '1345678' + '9': globals()['f' + k]()
