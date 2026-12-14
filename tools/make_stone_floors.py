"""Stone and tile floors from the designer's presentation (Katie Hilburn Homes V5), owner 13 Dec 2026.

  checker_stone   pantry (p.28-29): 8x8 tumbled Brittany Gray + Avalon Beige, checkerboard set on the diagonal, Pewter grout
  avalon_beige    mudroom (p.31): Avalon Beige tumbled limestone 16x24, 25% offset, Mapei Warm Gray grout
  thassos_mosaic  bath 2 (p.39): Thassos white marble circles with green marble dots
  roman_vanilla   veranda (p.10): Roman (French) pattern tumbled Vanilla travertine, ivory, Mapei Alabaster grout

Seamless tiles; the tile sizes in feet go in data/design/floors/floors.json.  Needs numpy + Pillow:
  ../openhouse-3d/.venv/bin/python tools/make_stone_floors.py
"""
import numpy as np, os, json
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'data/design/floors')
rng = np.random.default_rng(5)

def blur(a, s):
  fy = np.fft.fftfreq(a.shape[0])[:, None]; fx = np.fft.fftfreq(a.shape[1])[None, :]
  return np.real(np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * np.pi ** 2 * ((fy * s) ** 2 + (fx * s) ** 2))))

def noise(n, s):
  a = blur(rng.standard_normal((n, n)), s); return a / (a.std() + 1e-9)

def stone_face(n, base, var, s1=60, s2=6, pits=0.0):
  """a tumbled stone surface: cloudy tone, fine grain, optional travertine pits"""
  img = np.array(base, float)[None, None] / 255 * (1 + var * noise(n, s1)[..., None] * 0.6 + var * 0.4 * noise(n, s2)[..., None])
  if pits:
    p = blur((rng.random((n, n)) < pits).astype(float), 1.2) * 6
    img *= (1 - np.clip(p, 0, 0.35))[..., None]
  return img

def finish(img, mask_grout, grout, tile_tone, edge):
  """compose: per-tile tone, rounded (tumbled) edge shading, grout lines"""
  img = img * tile_tone[..., None]
  img *= (1 - 0.18 * edge)[..., None]
  g = np.array(grout, float) / 255
  return img * (1 - mask_grout[..., None]) + g * mask_grout[..., None]

def save(name, img):
  Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save(os.path.join(OUT, name + '.jpg'), quality=88)

def checker():
  N = 2048; T_IN = 8 * np.sqrt(2) * 4               # four diagonal periods across the tile
  y, x = np.mgrid[0:N, 0:N] / N * T_IN
  u = (x + y) / np.sqrt(2); v = (x - y) / np.sqrt(2)
  iu, iv = np.floor(u / 8), np.floor(v / 8); fu, fv = u / 8 - iu, v / 8 - iv
  parity = ((iu + iv) % 2).astype(bool)
  key = (iu * 131 + iv * 71) % 997
  tone = 0.92 + 0.16 * ((key * 37 % 101) / 100.0)
  d = np.minimum(np.minimum(fu, 1 - fu), np.minimum(fv, 1 - fv)) * 8      # inches to the tile edge
  grout = np.clip(1 - (d - 0.09) / 0.06, 0, 1)
  edge = np.clip(1 - d / 0.6, 0, 1) ** 2
  gray = stone_face(N, (138, 141, 138), 0.10, 50, 4, 0.0006)
  beige = stone_face(N, (190, 172, 145), 0.10, 50, 4, 0.0006)
  img = np.where(parity[..., None], gray, beige)
  save('checker_stone', finish(img, grout, (121, 117, 109), tone, edge))
  return T_IN / 12

def avalon():
  N = 2048; T_IN = 192.0                            # 16 ft: 12 rows of 16 in, 8 tiles of 24 in, offset 6 in per row
  y, x = np.mgrid[0:N, 0:N] / N * T_IN
  row = np.floor(y / 16); xs = x + (row % 4) * 6
  col = np.floor(xs / 24) % 8
  fx, fy = (xs % 24) / 24, (y % 16) / 16
  d = np.minimum(np.minimum(fx, 1 - fx) * 24, np.minimum(fy, 1 - fy) * 16)
  grout = np.clip(1 - (d - 0.07) / 0.05, 0, 1); edge = np.clip(1 - d / 0.8, 0, 1) ** 2
  key = (row * 17 + col * 29) % 61
  tone = 0.93 + 0.14 * (key / 60.0)
  img = stone_face(N, (203, 190, 168), 0.09, 80, 5, 0.0006)
  save('avalon_beige', finish(img, grout, (168, 162, 152), tone, edge))
  return T_IN / 12

def thassos():
  N = 1024; T_IN = 12.0; P = 2.0                     # 2 in circles on a 2 in grid, green dots between
  y, x = np.mgrid[0:N, 0:N] / N * T_IN
  cx, cy = (x % P) - P / 2, (y % P) - P / 2
  r = np.hypot(cx, cy)
  dx, dy = (x % P), (y % P)
  rd = np.hypot(np.minimum(dx, P - dx), np.minimum(dy, P - dy))
  white = stone_face(N, (238, 237, 233), 0.03, 20, 2)
  green = stone_face(N, (128, 160, 132), 0.10, 10, 2)
  grout = np.array((206, 207, 202), float) / 255
  img = np.ones((N, N, 3)) * grout
  circ = r < 0.93; dot = rd < 0.36
  img[circ] = white[circ]; img[dot] = green[dot]
  ring = (np.abs(r - 0.93) < 0.04) | (np.abs(rd - 0.36) < 0.03)
  img[ring] *= 0.93
  save('thassos_mosaic', img)
  return T_IN / 12

def roman():
  N = 2048; U = 8; G = 12                            # 8 in units, 96 in (8 ft) tile, wrapped
  taken = -np.ones((G, G), int); rects = []
  shapes = [(3, 2), (2, 3), (2, 2), (2, 1), (1, 2), (1, 1)]
  for j in range(G):
    for i in range(G):
      if taken[j, i] >= 0: continue
      for w, h in shapes if rng.random() < 0.85 else shapes[3:]:
        cells = [((j + b) % G, (i + a) % G) for b in range(h) for a in range(w)]
        if all(taken[c] < 0 for c in cells):
          for c in cells: taken[c] = len(rects)
          rects.append((i, j, w, h)); break
  y, x = np.mgrid[0:N, 0:N] / N * (G * U)
  ci, cj = (x // U).astype(int) % G, (y // U).astype(int) % G
  idx = taken[cj, ci]
  R = np.array(rects)
  ox = ((x / U - R[idx, 0]) % G) * U; oy = ((y / U - R[idx, 1]) % G) * U
  w, h = R[idx, 2] * U, R[idx, 3] * U
  d = np.minimum(np.minimum(ox, w - ox), np.minimum(oy, h - oy))
  grout = np.clip(1 - (d - 0.12) / 0.07, 0, 1); edge = np.clip(1 - d / 1.0, 0, 1) ** 2
  tone = 0.93 + 0.12 * ((idx * 53 % 97) / 96.0)
  img = stone_face(N, (236, 226, 207), 0.07, 40, 3, 0.006)
  save('roman_vanilla', finish(img, grout, (214, 209, 198), tone, edge))
  return G * U / 12

if __name__ == '__main__':
  meta = json.load(open(os.path.join(OUT, 'floors.json')))
  for name, fn in [('checker_stone', checker), ('avalon_beige', avalon), ('thassos_mosaic', thassos), ('roman_vanilla', roman)]:
    meta[name] = {'tile': round(fn(), 4), 'along': 'Y', 'wrap': 'repeat'}
  json.dump(meta, open(os.path.join(OUT, 'floors.json'), 'w'), indent=1)
  print({k: meta[k]['tile'] for k in ['checker_stone', 'avalon_beige', 'thassos_mosaic', 'roman_vanilla']})
