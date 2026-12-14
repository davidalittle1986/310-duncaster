"""Taj Mahal quartzite slab texture (owner, 13 Dec 2026: the old one read as contour lines).

Seamless 2048 px tile (covers the model's 2 m stone UV tile).  Palette from the designer's presentation (p.20):
a warm off-white ground with soft grey-lilac clouding, sweeping roughly-parallel diagonal veins in caramel and
taupe (fine and wispy, a few broader golden bands), and a faint crystalline sparkle.
Run with ../openhouse-3d/.venv/bin/python (numpy + Pillow).  Writes data/design/taj_mahal.jpg.
"""
import numpy as np, os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
N = 2048
rng = np.random.default_rng(11)
fy = np.fft.fftfreq(N)[:, None]; fx = np.fft.fftfreq(N)[None, :]

def noise(scale, aniso=(1, 1), angle=0.0):
  """periodic gaussian-filtered noise, unit std; scale = feature size in px, anisotropic along angle"""
  c, s = np.cos(angle), np.sin(angle)
  u = fx * c + fy * s; v = -fx * s + fy * c
  k = np.exp(-2 * np.pi ** 2 * ((u * scale * aniso[0]) ** 2 + (v * scale * aniso[1]) ** 2))
  a = np.real(np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * k))
  return a / (a.std() + 1e-9)

def fbm(base, octaves, aniso=(1, 1), angle=0.0):
  out = 0; amp = 1; tot = 0
  for o in range(octaves):
    out = out + amp * noise(base / 2 ** o, aniso, angle); tot += amp; amp *= 0.55
  return out / tot

def warp(f, dx, dy):
  y, x = np.mgrid[0:N, 0:N]
  xi = (x + dx).astype(int) % N; yi = (y + dy).astype(int) % N
  return f[yi, xi]

ANG = np.deg2rad(-28)                       # the slab's movement: a long diagonal sweep
y, x = np.mgrid[0:N, 0:N].astype(float)
# coordinate across the veins (periodic: integer cycles across the tile so it wraps)
across = (np.sin(ANG) * x + np.cos(ANG) * y)
w1 = fbm(420, 4, (1, 0.35), ANG) * 90 + fbm(120, 3) * 18
phase = 2 * np.pi * (x * 1 + y * 2) / N  # wraps exactly; diagonal ~ atan(1/2)
P = phase * 4 + w1 / 40      # integer multiples of phase only, so the tile wraps

def vein(freq, width, jitter):
  t = np.sin(P * freq + fbm(260, 3, (1, 0.4), ANG) * jitter)
  return np.exp(-((1 - t) / width) ** 2)          # thin ridge where t ~ 1

fine = vein(1.0, 0.032, 2.5) * (0.5 + 0.5 * np.clip(fbm(300, 3), -1, 1))
fine2 = vein(1.5, 0.02, 3.5) * (0.4 + 0.6 * np.clip(fbm(220, 3), -1, 1))
band = vein(0.5, 0.25, 1.5) * np.clip(fbm(500, 3) * 0.8 + 0.3, 0, 1)
clouds = fbm(600, 5)
crystal = noise(1.6) * 0.5 + noise(4) * 0.5
streak = fbm(90, 3, (1, 0.12), np.arctan2(2, 1))   # brushed streaks along the movement

ground = np.array([236, 230, 221], float) / 255      # warm off-white
lilac = np.array([212, 207, 208], float) / 255       # grey-lilac haze
caramel = np.array([178, 148, 112], float) / 255     # vein
taupe = np.array([160, 147, 134], float) / 255
gold = np.array([214, 192, 158], float) / 255        # broad soft bands

img = ground[None, None] * np.ones((N, N, 1))
m = np.clip(clouds * 0.5 + 0.45 + streak * 0.18, 0, 1)[..., None] * 0.7
img = img * (1 - m) + lilac * m
b = (band * 0.42)[..., None]; img = img * (1 - b) + gold * b
f2 = np.clip(fine2 * 0.35, 0, 1)[..., None]; img = img * (1 - f2) + taupe * f2
f1 = np.clip(fine * 0.5, 0, 1)[..., None]; img = img * (1 - f1) + caramel * f1
img *= (1 + crystal[..., None] * 0.012)
Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save(os.path.join(ROOT, 'data/design/taj_mahal.jpg'), quality=90)
print('ok')
