"""Exterior finishes from the designer's presentation, p.4 (owner, 24 Dec 2026): usage make_exterior.py <page-4 image, 2880 px wide>

slurry_brick.jpg   'white slurry on white brick': modular brick in running bond, 5 bricks x 16 courses (40 x 42 2/3 in),
                   every brick a crop of one in the swatch, its joints smeared over as in the photo
porch_brick.jpg    'brick front porch': herringbone, 12 x 12 modules of 2 2/3 in (32 in square), bricks and mortar from the swatch
entry_details.jpg  1024 x 2048: one bay of the herringbone wood garage door (832 x 1560 at 0, 0) and the 310 plaque
Needs numpy + Pillow.
"""
import os, sys, numpy as np
from PIL import Image, ImageFilter

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data/design')
src = Image.open(sys.argv[1]).convert('RGB'); K = src.width / 2200
crop = lambda *b: src.crop(tuple(int(round(v * K)) for v in b))
rng = np.random.default_rng(310)
F = lambda im: np.asarray(im, np.float32)
save = lambda a, n, q=84: Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(os.path.join(OUT, n), quality=q, optimize=True)


def paste(dst, w, img, x, y, feather):
  """blend img into a wrapping canvas with soft edges"""
  h, wd = img.shape[:2]; H, W = dst.shape[:2]
  ax = np.clip(np.minimum(np.arange(wd) + 1, wd - np.arange(wd)) / feather, 0, 1); ay = np.clip(np.minimum(np.arange(h) + 1, h - np.arange(h)) / feather, 0, 1)
  a = (ay[:, None] * ax[None, :])[..., None] + 1e-4
  yy = (np.arange(h) + y) % H; xx = (np.arange(wd) + x) % W
  dst[np.ix_(yy, xx)] += img * a; w[np.ix_(yy, xx)] += a


def slurry():
  s = crop(31, 121, 529, 619)                                      # 652 px square at 2880
  B = [(180, 131, 535, 262), (40, 400, 440, 555), (315, 262, 650, 400), (0, 262, 315, 400), (185, 2, 640, 131), (178, 131, 535, 262)]
  N, nx, ny = 1024, 5, 16; bw, bh = N / nx, N / ny
  dst = np.zeros((N, N, 3), np.float32); w = np.zeros((N, N, 1), np.float32); last = None
  for j in range(ny):
    for i in range(nx):
      k = rng.integers(len(B));
      while k == last: k = rng.integers(len(B))
      last = k; c = s.crop(B[k])
      if rng.random() < 0.5: c = c.transpose(Image.FLIP_LEFT_RIGHT)
      p = 5; im = F(c.resize((int(bw + 2 * p), int(bh + 2 * p)), Image.LANCZOS))
      m = im.mean((0, 1)); im = (im - m) * 1.35 + np.array([221, 216, 209]) + rng.normal(0, 6.0)
      paste(dst, w, im, int(round((i + (j % 2) * 0.5) * bw)) - p, int(round(j * bh)) - p, 7)
  a = dst / w
  # the joints: soft, half filled with slurry, in shade under each course and lit along its lower lip
  yy, xx = np.mgrid[0:N, 0:N].astype(np.float32); wob = F(Image.fromarray((rng.random((32, 32)) * 255).astype(np.uint8)).resize((N, N), Image.BICUBIC)) / 255 - 0.5
  d = np.abs((yy + wob * 5 + bh / 2) % bh - bh / 2); row = np.floor(yy / bh); x = xx - (row % 2) * bw / 2; dx = np.abs((x + wob * 6 + bw / 2) % bw - bw / 2)
  fill = np.clip(0.75 + wob * 1.1, 0.3, 1)                          # where the slurry has bridged the joint it nearly vanishes
  a *= (1 - 0.36 * fill * np.exp(-(d / 3.4) ** 2) - 0.28 * fill * np.exp(-(dx / 3.0) ** 2))[..., None]
  save(a, 'slurry_brick.jpg', 86)


def porch():
  s = crop(967, 738, 1600, 1106)
  Hs = [(93, 152, 332, 224), (180, 66, 422, 138), (536, 248, 780, 324), (446, 334, 692, 412), (4, 234, 250, 312)]
  Vs = [(358, 158, 428, 406), (444, 80, 516, 324), (533, 0, 602, 232), (268, 246, 342, 440)]
  G = 8                                                             # a margin of the swatch's own mortar round each
  Hs, Vs = [[(max(0, a - G), max(0, b - G), min(s.width, c + G), min(s.height, d + G)) for a, b, c, d in q] for q in (Hs, Vs)]
  N, n = 1024, 12; m = N / n; dst = np.zeros((N, N, 3), np.float32); w = np.zeros((N, N, 1), np.float32); p = 3; lh = lv = None
  for j in range(n):
    for i in range(n):
      t = (i - j) % 6
      if t == 0:                                                   # a level brick starts here
        k = rng.integers(len(Hs))
        while k == lh: k = rng.integers(len(Hs))
        lh = k; c = s.crop(Hs[k]); size = (3 * m, m)
      elif t == 5:                                                 # the top cell of an upright one
        k = rng.integers(len(Vs))
        while k == lv: k = rng.integers(len(Vs))
        lv = k; c = s.crop(Vs[k]); size = (m, 3 * m)
      else: continue
      if rng.random() < 0.5: c = c.transpose(Image.FLIP_LEFT_RIGHT)
      if rng.random() < 0.5: c = c.transpose(Image.FLIP_TOP_BOTTOM)
      im = F(c.resize((int(size[0] + 2 * p), int(size[1] + 2 * p)), Image.LANCZOS)) * (1 + rng.normal(0, 0.035))
      paste(dst, w, im, int(round(i * m)) - p, int(round(j * m)) - p, 5)
  save(whitewash(dst / w), 'porch_brick.jpg', 84)


def whitewash(a):
  """owner, 24 Dec 2026 (photo of the finished pad): the porch brick is whitewashed, its red showing through only in patches"""
  from PIL import ImageFilter
  a = np.clip(np.asarray(a, np.float64), 0, 255); soft = lambda q, r: np.asarray(Image.fromarray(np.uint8(np.clip(q, 0, 255))).filter(ImageFilter.GaussianBlur(r)), np.float64)
  L = a[..., 0] * .3 + a[..., 1] * .59 + a[..., 2] * .11; det = (L - soft(L, 14))[..., None]
  brick = soft(np.clip((np.abs(a - L[..., None]).max(2) - 10) / 18, 0, 1) * 255, 4)[..., None] / 255
  r = np.random.default_rng(3); n = np.asarray(Image.fromarray(np.uint8(r.random((72, 72)) * 255)).resize((a.shape[1], a.shape[0]), Image.BICUBIC), np.float64) / 255
  wash = np.clip(.78 + .5 * (n - .5), .45, .93)[..., None]
  return (a * (1 - wash) + (np.array([246, 241, 235.]) + det * .8) * wash) * brick + (np.array([184, 177, 167.]) + det * .5) * (1 - brick)


def details():
  g = crop(533, 868, 889, 1154)                                    # 466 x 374 at 2880
  A = np.zeros((2048, 1024, 3), np.float32) + 90
  z = 2.0; L = lambda im, s: im.resize(s, Image.LANCZOS)
  f = F(g)[:, 53:411]                                              # the chevron field: it repeats every 78 px down
  P = 78; y0 = 85; unit = np.stack([f[y0 + i:y0 + i + 1][0] * 0.5 + f[y0 + P + i:y0 + P + i + 1][0] * 0.5 if False else f[y0 + i] for i in range(3 * P)])
  e = 14                                                           # close the tile: fade its foot into what runs on above its head
  for i in range(e): t = (i + 1) / (e + 1); unit[3 * P - e + i] = unit[3 * P - e + i] * (1 - t) + f[y0 - e + i] * t
  fw, fh = 716, 1560 - 2 * 72
  tile = F(L(Image.fromarray(unit.clip(0, 255).astype(np.uint8)), (fw, int(3 * P * z)))); field = np.concatenate([tile] * 4)[:fh]
  st = F(g)[12:372, 4:50]; stile = F(L(Image.fromarray(np.concatenate([st, st[::-1], st, st[::-1]])[:780].astype(np.uint8)), (92, 1560)))
  A[0:1560, 0:58] = stile[:, 0:58]; A[0:1560, 774:832] = stile[::-1, 34:92]
  A[72:1488, 58:774] = field
  rail = np.rot90(stile, 1)[:72]; rail = np.concatenate([rail, rail], 1)[:, 200:200 + 716]
  A[0:72, 58:774] = rail; A[1488:1560, 58:774] = rail[::-1, ::-1]
  for y in (71, 1488): A[y - 2:y + 2, 58:774] *= 0.5                # the grooves round the field
  for x in (58, 774): A[70:1490, x - 2:x + 2] *= 0.5
  for k in (1, 2, 3):                                              # the sectional door's three joints
    y = 1560 * k // 4; A[y - 1:y + 2, :832] *= 0.52; A[y + 2:y + 4, :832] *= 1.08
  pl = F(L(crop(1072, 38, 1300.5, 176.5), (512, 310))); A[1600:1910, 0:512] = pl
  save(A, 'entry_details.jpg', 84)


slurry(); porch(); details()
