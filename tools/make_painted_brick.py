"""Outdoor kitchen base: painted white brick (owner's rendering, 19 Dec 2026).

Modular brick (7 5/8 x 2 1/4 in, 3/8 in joints: an 8 in by 2 2/3 in module) in running bond, painted a soft white
over its rough face: the faces vary a shade from brick to brick, the paint is mottled over the fired texture, the
joints sit back and carry a little shade along their top edges. One tile is 4 ft square (6 bricks by 18 courses) and
repeats seamlessly. Writes data/design/painted_brick.jpg (colour) and painted_brick_n.jpg (tangent-space normals),
1024 px each. Needs numpy + Pillow (~/.cache/duncaster-tools/pyenv/bin/python).
"""
import os, numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
N = 1024
PX = N / 48                                        # px to the inch
rng = np.random.default_rng(310)


def tnoise(cells, octaves, gain=0.5):
  """seamless fractal noise: random grids wrapped and resized"""
  out, amp, tot = np.zeros((N, N), np.float32), 1.0, 0.0
  for o in range(octaves):
    c = cells * 2 ** o
    g = rng.random((c, c)).astype(np.float32)
    g = np.tile(g, (3, 3))
    a = np.asarray(Image.fromarray(g).resize((3 * N, 3 * N), Image.BICUBIC), np.float32)[N:2 * N, N:2 * N]
    out += amp * (a - 0.5); tot += amp; amp *= gain
  return out / tot


yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
course = np.floor(yy / (PX * 8 / 3)).astype(np.int32)
yin = yy - course * PX * 8 / 3                     # within the course
xoff = xx + (course % 2) * PX * 4                  # half-bond
col = np.floor(xoff / (PX * 8)).astype(np.int32) % 6
xin = xoff - np.floor(xoff / (PX * 8)) * PX * 8
J = 0.375 * PX
# height: brick faces at 1, joints back; a little rounding at the arrises, the joint struck slightly concave
ex = np.minimum(xin, PX * 8 - J - xin)
ey = np.minimum(yin, PX * 8 / 3 - J - yin)
inside = (xin < PX * 8 - J) & (yin < PX * 8 / 3 - J)
edge = np.clip(np.minimum(ex, ey) / (0.12 * PX), 0, 1)
h = np.where(inside, 0.35 + 0.65 * np.sqrt(edge), 0.0).astype(np.float32)
rough = tnoise(16, 4, 0.6)
h += np.where(inside, rough * 0.35 + tnoise(64, 2) * 0.25, tnoise(64, 2) * 0.15)

# colour: each brick a shade of its own, paint mottled over the face, the joints a touch greyer and in shade on top
bid = (course * 7 + col * 13) % 97
shade = (np.sin(bid * 12.9898) * 43758.5453) % 1.0
face = 236 + (shade - 0.5) * 12 + tnoise(8, 4) * 14 + rough * 10
joint = 212 + tnoise(32, 3) * 10
lum = np.where(inside, face, joint)
# shadow under each brick's lower arris onto the joint (the light comes from above), and a faint one in the bond
under = (~inside) & (yin >= PX * 8 / 3 - J) & (yin < PX * 8 / 3 - J * 0.45)
lum = np.where(under, lum - 30, lum)
lum += rng.normal(0, 2.0, (N, N))
rgb = np.stack([lum * 1.0, lum * 0.995, lum * 0.985], -1)
Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).save(os.path.join(ROOT, 'data/design/painted_brick.jpg'), quality=86, optimize=True)

# normals from the height
hb = sum(np.roll(np.roll(h, i, 0), j, 1) * w for i, wi in ((-1, 1), (0, 2), (1, 1)) for j, wj in ((-1, 1), (0, 2), (1, 1)) for w in [wi * wj / 16])
k = 2.2
dx = (np.roll(hb, -1, 1) - np.roll(hb, 1, 1)) * k
dy = (np.roll(hb, -1, 0) - np.roll(hb, 1, 0)) * k
n = np.dstack([-dx, dy, np.ones_like(hb)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
Image.fromarray(((n * 0.5 + 0.5) * 255).astype(np.uint8)).save(os.path.join(ROOT, 'data/design/painted_brick_n.jpg'), quality=90)
print('painted_brick.jpg / _n.jpg', N, 'mean', round(float(lum.mean())))
