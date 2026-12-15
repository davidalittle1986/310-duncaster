"""Pantry countertop: grey marble with fine white veins (owner's photo, 14 Dec 2026).

The photo shows two 12x24 in tiles with a joint across the middle. The joint rows go, the two halves are cross-faded
where they meet, and the edges are wrapped into each other so the image tiles seamlessly. One repeat stands for 2 ft
of stone. Usage: make_pantry_marble.py <photo>. Writes data/design/pantry_marble.jpg (1024 px). Needs numpy + Pillow.
"""
import sys, os, numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
a = np.asarray(Image.open(os.path.join(ROOT, "tools/src/pantry_marble_photo.webp")).convert('RGB')).astype(np.float32)
top, bot = a[:552], a[557:]
K = 30                                       # cross-fade the two tiles where the joint was
w = np.linspace(0, 1, K, dtype=np.float32)[:, None, None]
mid = top[-K:] * (1 - w) + bot[:K] * w
img = np.concatenate([top[:-K], mid, bot[K:]], 0)


def wrap(img, axis, k):
  """blend the last k lines into the first k and drop them, so the far edge meets the near one"""
  img = np.moveaxis(img, axis, 0)
  w = np.linspace(0, 1, k, dtype=np.float32)[:, None, None]
  head = img[-k:] * (1 - w) + img[:k] * w
  out = np.concatenate([head, img[k:-k]], 0)
  return np.moveaxis(out, 0, axis)


img = wrap(wrap(img, 0, 120), 1, 120)
img *= np.float32(1.04)                       # a touch lighter: the photo is shot dim against the model's lighting
Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS) \
  .save(os.path.join(ROOT, 'data/design/pantry_marble.jpg'), quality=88)
