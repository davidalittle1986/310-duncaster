"""Taj Mahal quartzite slab texture.

owner, 13 Dec 2026: the first one read as contour lines; owner, 14 Dec 2026: the second "looks terrible" (wormy
even-width lines over beige blotches). This one is built the way the stone is: sediment. A coordinate across the
slab's movement, gently warped, carries a stack of veins at random depths - a few broad translucent golden drifts,
medium caramel/taupe veins and many fine hairlines - each soft-edged, of its own width, and fading in and out along
its length. Warm white ground with faint smoky clouding and a fine crystalline grain.

Seamless 2048 px tile (the model's 2 m stone UV tile). Needs numpy + Pillow. Writes data/design/taj_mahal.jpg.
"""
import numpy as np, os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
N = 2048
rng = np.random.default_rng(23)
fy = np.fft.fftfreq(N)[:, None].astype(np.float32); fx = np.fft.fftfreq(N)[None, :].astype(np.float32)
TAU = 2 * np.pi


def noise(scale, aniso=(1, 1), angle=0.0):
  """periodic gaussian-filtered noise, unit std; scale = feature size in px"""
  c, s = np.cos(angle), np.sin(angle)
  u = fx * c + fy * s; v = -fx * s + fy * c
  k = np.exp(-2 * np.pi ** 2 * ((u * scale * aniso[0]) ** 2 + (v * scale * aniso[1]) ** 2))
  a = np.real(np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * k)).astype(np.float32)
  return a / (a.std() + 1e-9)


def fbm(base, octaves, aniso=(1, 1), angle=0.0, gain=0.5):
  out = 0; amp = 1; tot = 0
  for o in range(octaves):
    out = out + amp * noise(base / 2 ** o, aniso, angle); tot += amp; amp *= gain
  return out / tot


y, x = np.mgrid[0:N, 0:N].astype(np.float32)
# across the movement: one cycle over the tile along (1, 2) - veins run at about -27 degrees and wrap exactly
ALONG = np.arctan2(-1, 2)
P = TAU * (x * 1 + y * 2) / N
# gentle meander: long slow swells and a little mid-scale drift, elongated along the veins
P = P + fbm(700, 3, (1, 0.45), ALONG) * 0.8 + fbm(160, 3, (1, 0.35), ALONG) * 0.07
P = np.mod(P, TAU)

# along-length fades, shared by groups of veins (elongated noise, so a vein swells and thins as it runs)
fades = [np.clip(fbm(s, 3, (1, 0.3), ALONG) * 0.6 + o, 0, 1) for s, o in ((520, 0.55), (380, 0.45), (260, 0.35), (640, 0.6))]
pinch = fbm(220, 3, (1, 0.3), ALONG)        # width wobble along a vein


def wrapd(a, c):
  d = np.abs(a - c); return np.minimum(d, TAU - d)


ground = np.array([240, 234, 224], np.float32) / 255      # warm white
smoke = np.array([222, 219, 216], np.float32) / 255       # faint grey cloud
gold = np.array([222, 200, 160], np.float32) / 255        # broad translucent drifts
caramel = np.array([186, 154, 112], np.float32) / 255     # medium veins
taupe = np.array([168, 152, 134], np.float32) / 255       # medium veins, cooler
umber = np.array([140, 116, 90], np.float32) / 255        # hairlines' darkest

img = np.ones((N, N, 3), np.float32) * ground
cloud = np.clip(fbm(500, 5) * 0.5 + 0.35, 0, 1)[..., None] * 0.35
img = img * (1 - cloud) + smoke * cloud


def lay(col, alpha):
  global img
  a = np.clip(alpha, 0, 1)[..., None]; img = img * (1 - a) + col * a


# veins cluster in a few zones across the slab (as quartzite's do), leaving calm stretches between
zones = rng.uniform(0, TAU, 4)
def depth():
  z = zones[rng.integers(len(zones))]; return np.mod(z + rng.normal(0, 0.5), TAU)

for _ in range(7):                                            # broad drifts
  c, w = depth(), rng.uniform(0.06, 0.2)
  f = fades[rng.integers(4)]
  lay(gold, np.exp(-(wrapd(P, c) / w) ** 2) * rng.uniform(0.35, 0.6) * f)
for _ in range(22):                                           # medium veins, softer on one side
  c, w = depth(), rng.uniform(0.006, 0.02) * (1 + 0.35 * pinch)
  d = np.mod(P - c + np.pi, TAU) - np.pi
  prof = np.where(d > 0, np.exp(-(d / w) ** 2), np.exp(-(d / (w * rng.uniform(1.8, 3.2))) ** 2))
  lay(caramel if rng.random() < 0.6 else taupe, prof * rng.uniform(0.25, 0.55) * fades[rng.integers(4)])
for _ in range(70):                                           # fine hairlines
  c, w = depth() if rng.random() < 0.75 else rng.uniform(0, TAU), rng.uniform(0.0012, 0.0035)
  col = umber if rng.random() < 0.3 else caramel
  lay(col, np.exp(-(wrapd(P, c) / w) ** 2) * rng.uniform(0.15, 0.45) * fades[rng.integers(4)])

# fine streaking along the movement and a crystalline grain
streak = fbm(60, 3, (1, 0.08), ALONG)
img *= (1 + streak[..., None] * 0.012)
grain = noise(1.2) * 0.6 + noise(3) * 0.4
img *= (1 + grain[..., None] * 0.01)

Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save(os.path.join(ROOT, 'data/design/taj_mahal.jpg'), quality=90)
print('ok')
