"""Outdoor kitchen countertop: the owner's quartzite (slab photo, 19 Dec 2026).

The slab in the photo is a cool white-grey quartzite: soft clouds, a fine crystalline grain, thin jagged grey-taupe
veins wandering on the diagonal with one long fracture vein across them, and a pale rust vein down the right side.
It stands leaning in a yard under dappled tree shade. A wide strip across its upper half - about the counter's
proportions, clear of the blue tape and the glare on its left edge - is squared up out of the perspective, the
dappled light is divided out (a wide blur of the brightness, the dark veins lifted out of it first so they stay),
and the stone is set to the cool white it reads in open shade, the figure a little stronger for the model's light
and the mip levels. One image covers the whole run of counter (10 ft by 3 ft 1.5 in), so nothing repeats.
Usage: make_outdoor_quartzite.py. Reads tools/src/outdoor_quartzite_photo.webp (that part of the photo), writes
data/design/outdoor_quartzite.jpg (2048 x 640). Needs numpy + Pillow (~/.cache/duncaster-tools/pyenv/bin/python).
"""
import os, numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = Image.open(os.path.join(ROOT, 'tools/src/outdoor_quartzite_photo.webp')).convert('RGB')
W, H = 2048, 640
# the strip's corners in the crop (TL, TR, BR, BL): under the slab's top edge, right of the tape and the glare
quad = [(0, 130), (3320, 40), (3230, 1900), (350, 1970)]
A, rhs = [], []
for (x, y), (X, Y) in zip([(0, 0), (W, 0), (W, H), (0, H)], quad):
  A.append([x, y, 1, 0, 0, 0, -x * X, -y * X]); rhs.append(X)
  A.append([0, 0, 0, x, y, 1, -x * Y, -y * Y]); rhs.append(Y)
img = src.transform((W, H), Image.PERSPECTIVE, list(np.linalg.solve(np.array(A, float), np.array(rhs, float))), Image.BICUBIC)
a = np.asarray(img, np.float32)
lum = a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722
light = np.asarray(Image.fromarray(np.clip(lum, 0, 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(36)), np.float32)
a *= np.clip(light.mean() / np.maximum(light, 1), 0.5, 2.2)[..., None]
m = a.reshape(-1, 3).mean(0)
a = np.array([224, 225, 228], np.float32) + (a - m) * 1.35
out = os.path.join(ROOT, 'data/design/outdoor_quartzite.jpg')
Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(out, quality=88, optimize=True)
print('outdoor_quartzite.jpg', (W, H), os.path.getsize(out) // 1024, 'KB')
