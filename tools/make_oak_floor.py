"""Wide-plank oak floor textures with random-length boards (owner, 13 Dec 2026: boards run 4-12 ft, not one length).

One tile covers 5.2 m (17.06 ft, the model's floor UV repeat) square: 28 boards ~7.3" wide.  Each column is a ring of
boards of random length 4-12 ft (so it tiles top-to-bottom), joints at least 8" from the neighbouring columns' joints.
Grain is synthesised per board (long streaks, a few cathedral arches, fine pores), each board with its own tone.
Run with ../openhouse-3d/.venv/bin/python (numpy + Pillow).
Writes data/design/floors/{oak_natural,oak_light,oak_smoked,walnut}.jpg.
"""
import numpy as np, os, sys
from PIL import Image

def gaussian_filter(a, sigma, mode='wrap'):
  # wrap-around gaussian blur via FFT (numpy only)
  sy, sx = (sigma, sigma) if np.isscalar(sigma) else sigma
  fy = np.fft.fftfreq(a.shape[0])[:, None]; fx = np.fft.fftfreq(a.shape[1])[None, :]
  k = np.exp(-2 * np.pi ** 2 * ((fy * sy) ** 2 + (fx * sx) ** 2))
  return np.real(np.fft.ifft2(np.fft.fft2(a) * k))

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'data/design/floors')
N = 2048; FT = N / 17.0604; COLS = 28; W = N / COLS
SPECIES = {   # base colour, tone spread, grain darkness
  'oak_natural': ((180, 160, 133), 0.035, 0.13),   # the drawings' white oak, as the model had it
  'oak_light':   ((211, 190, 159), 0.03, 0.10),
  'oak_smoked':  ((133, 101, 71), 0.04, 0.16),
  'walnut':      ((90, 62, 42), 0.05, 0.18),
}

def layout(rng):
  cols = []
  for c in range(COLS):
    for _ in range(200):
      js, y = [], rng.uniform(0, N)
      start = y
      while True:
        L = rng.uniform(4, 12) * FT
        if y + L - start > N - 4 * FT: break
        js.append(y % N); y += L
      js.append(y % N)
      if N - (y - start) < 4 * FT or N - (y - start) > 12 * FT: continue
      prev = cols[-1] if cols else []
      first = cols[0] if c == COLS - 1 else []
      d = lambda a, b: min(abs(a - b), N - abs(a - b))
      if all(d(a, b) > 0.67 * FT for a in js for b in prev + first): break
    cols.append(sorted(js))
  return cols

def board_grain(rng, h, w):
  # long streaks: noise stretched along the board
  g = gaussian_filter(rng.standard_normal((h, w)), (60, 1.2), mode='wrap')
  g /= g.std() + 1e-6
  fine = gaussian_filter(rng.standard_normal((h, w)), (6, 0.5), mode='wrap'); fine /= fine.std() + 1e-6
  x = np.arange(w)[None, :] / w; y = np.arange(h)[:, None]
  arch = np.zeros((h, w))
  if rng.random() < 0.45:   # flat-sawn cathedral figure
    cx, k, per = rng.uniform(0.3, 0.7), rng.uniform(0.004, 0.012), rng.uniform(18, 30)
    phase = (y * k * 6 - ((x - cx) ** 2) * rng.uniform(40, 90)) * per
    arch = np.sin(phase) * np.exp(-((x - cx) ** 2) / 0.08) * 0.8
  pores = (rng.random((h, w)) < 0.004) * 1.0
  pores = gaussian_filter(pores, (3, 0.4)) * 25
  return 0.55 * g + 0.25 * fine + arch + 0.6 * pores

def build(seed=7):
  rng = np.random.default_rng(seed)
  cols = layout(rng)
  # grain field and per-board tone, shared by all species (same boards, different stains)
  grain = np.zeros((N, N)); tone = np.zeros((N, N)); seam = np.zeros((N, N))
  for c, js in enumerate(cols):
    x0, x1 = int(round(c * W)), int(round((c + 1) * W)); w = x1 - x0
    col = np.zeros((N, w)); ton = np.zeros((N, w))
    for i, a in enumerate(js):
      b = js[(i + 1) % len(js)]; L = int(round((b - a) % N)) or N
      gb = board_grain(rng, L + 2, w)[:L]; t = rng.standard_normal()
      idx = (int(round(a)) + np.arange(L)) % N
      col[idx] = gb; ton[idx] = t
      seam[int(round(a)) % N, x0:x1] = 1
    grain[:, x0:x1] = col; tone[:, x0:x1] = ton
    seam[:, x0] = 1
  seam = np.clip(gaussian_filter(seam, 0.7, mode='wrap') * 2.2, 0, 1)
  return grain, tone, seam

def main():
  grain, tone, seam = build()
  for name, (rgb, spread, gd) in SPECIES.items():
    base = np.array(rgb, float) / 255
    lum = 1 + tone[..., None] * spread - grain[..., None] * gd * 0.35
    warm = np.array([1.0, 0.985, 0.96]) ** (grain[..., None] * 0.6)
    img = base * lum * warm
    img *= 1 - seam[..., None] * 0.32
    Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save(os.path.join(OUT, f'{name}.jpg'), quality=88)
  print('ok')

if __name__ == '__main__': main()
