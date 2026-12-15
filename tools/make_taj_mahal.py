"""Taj Mahal quartzite slab texture, from the owner's photo (tools/src/taj_mahal_photo.webp).

owner, 14 Dec 2026: the procedural slabs never looked right - "this is what I want them to look like. Add more texture".
So the texture is the photo: its edges wrapped into each other so it tiles without a seam, brought up to 2048 px, local
contrast lifted so the crystal facets and veins hold up at counter distance, and a fine sparkle grain added (the stone's
crystalline surface, below the photo's own resolution). One repeat is the model's 2 m stone tile.

Needs numpy + Pillow. Writes data/design/taj_mahal.jpg.
"""
import os, numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
N = 2048
src = Image.open(os.path.join(ROOT, 'tools/src/taj_mahal_photo.webp')).convert('RGB')
a = np.asarray(src).astype(np.float32)
a = a[6:-6, 6:-6]                                       # trim the photo's soft border


def wrap(img, axis, k):
  """blend the last k lines into the first k and drop them, so the far edge meets the near one"""
  img = np.moveaxis(img, axis, 0)
  t = np.linspace(0, 1, k, dtype=np.float32)
  t = (t * t * (3 - 2 * t))[:, None, None]
  head = img[-k:] * (1 - t) + img[:k] * t
  return np.moveaxis(np.concatenate([head, img[k:-k]], 0), 0, axis)


a = wrap(wrap(a, 0, 180), 1, 180)
img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize((N, N), Image.LANCZOS)
# local contrast: the facets and veins, without changing the overall tone
img = img.filter(ImageFilter.UnsharpMask(radius=24, percent=55, threshold=0))
img = img.filter(ImageFilter.UnsharpMask(radius=3, percent=60, threshold=0))
b = np.asarray(img).astype(np.float32)

# fine crystalline grain: tiny bright and dark specks, periodic so the tile still wraps
rng = np.random.default_rng(7)
fy = np.fft.fftfreq(N)[:, None]; fx = np.fft.fftfreq(N)[None, :]
def noise(scale):
  k = np.exp(-2 * np.pi ** 2 * ((fx * scale) ** 2 + (fy * scale) ** 2))
  n = np.real(np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * k)); return (n / n.std()).astype(np.float32)
grain = noise(0.8) * 3.0 + noise(2.5) * 2.0
sparkle = np.clip(noise(0.7) - 2.6, 0, None) * 22
b = b + (grain + sparkle)[..., None]
# keep the photo's mean tone; the model's material brightens a little on its own
Image.fromarray(np.clip(b, 0, 255).astype(np.uint8)).save(os.path.join(ROOT, 'data/design/taj_mahal.jpg'), quality=90)
