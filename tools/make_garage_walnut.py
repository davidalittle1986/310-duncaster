"""Garage cabinets: the walnut lining of the open niches (owner's site photo, 19 Dec 2026).

The photo shows the right-hand cabinet's niche almost square on: its back is black walnut in narrow book-matched
leaves with a cathedral figure, lit warm by a light under the niche head. The back's four corners are picked off the
photo and the panel is squared up, the light's falloff is divided out (a wide blur of the panel itself) so the model's
own lighting can put it back, the figure is strengthened a little, and it is written square: one image to the whole back panel (about 32 x 33 in). The
strip in shade down the left edge and along the shelf is left out.
Usage: make_garage_walnut.py. Reads tools/src/garage_walnut_photo.webp (that corner of the photo), writes
data/design/garage_walnut.jpg (512 px). Pillow only.
"""
import os
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = Image.open(os.path.join(ROOT, "tools/src/garage_walnut_photo.webp")).convert('RGB')
N = 512
# the back panel's corners in the crop (TL, TR, BR, BL), pulled in off the joints with the head and the right side,
# and clear of the shade down its left edge and along the shelf (about the left eighth and the bottom twentieth)
quad = [(76, 57), (403, 41), (394, 393), (75, 391)]


def solve(A, b):
  """Gaussian elimination with partial pivoting"""
  n = len(b); M = [row[:] + [v] for row, v in zip(A, b)]
  for c in range(n):
    p = max(range(c, n), key=lambda r: abs(M[r][c])); M[c], M[p] = M[p], M[c]
    for r in range(n):
      if r != c and M[r][c]:
        f = M[r][c] / M[c][c]; M[r] = [x - f * y for x, y in zip(M[r], M[c])]
  return [M[r][n] / M[r][r] for r in range(n)]


# output (x, y) -> input ((a x + b y + c) / (g x + h y + 1), (d x + e y + f) / (g x + h y + 1))
A, rhs = [], []
for (x, y), (X, Y) in zip([(0, 0), (N, 0), (N, N), (0, N)], quad):
  A.append([x, y, 1, 0, 0, 0, -x * X, -y * X]); rhs.append(X)
  A.append([0, 0, 0, x, y, 1, -x * Y, -y * Y]); rhs.append(Y)
img = src.transform((N, N), Image.PERSPECTIVE, solve(A, rhs), Image.BICUBIC)

# divide out the light: the panel's brightness, blurred wide, against its mean
lum = img.convert('L')
blur = lum.filter(ImageFilter.GaussianBlur(44))
px, bl = list(img.getdata()), list(blur.getdata())
mean = sum(bl) / len(bl)
out = []
for (r, g, b), m in zip(px, bl):
  k = min(1.8, max(0.6, mean / max(m, 1)))
  out.append((min(255, round(r * k)), min(255, round(g * k)), min(255, round(b * k))))
# the figure a little stronger than the photo: the model's lighting and the mip levels both soften it
avg = [sum(c[i] for c in out) / len(out) for i in range(3)]
out = [tuple(min(255, max(0, round(avg[i] + (c[i] - avg[i]) * 1.6))) for i in range(3)) for c in out]
img.putdata(out)
img = img.filter(ImageFilter.UnsharpMask(radius=1.2, percent=60, threshold=2))
img.save(os.path.join(ROOT, "data/design/garage_walnut.jpg"), quality=90, optimize=True)
avg = [sum(c[i] for c in out) / len(out) for i in range(3)]
print('garage_walnut.jpg', img.size, 'mean rgb', [round(v) for v in avg])
