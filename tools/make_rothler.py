#!/usr/bin/env python3
"""Seamless tiles for the Rothler dining chair (js/design/shapes/rothler.js), cut from the maker's own swatches on
https://fourhands.com/product/242649-001 (the photos themselves are not kept in the repo):
  det.jpg     the weave close-up      -> rothler_cord.jpg    16 paper cords across, running up the image
  ash.jpg     the Tan Ash swatch      -> rothler_ash.jpg     grain running up the image
  fabric.jpg  the Alcala Wheat swatch -> rothler_fabric.jpg  about a foot of cloth
each with a normal map (_n) for its relief.
  ~/.cache/duncaster-tools/pyenv/bin/python tools/make_rothler.py <folder with the three photos, 2000 px>"""
import pathlib, sys, numpy as np
from PIL import Image, ImageFilter
SRC, OUT = pathlib.Path(sys.argv[1]), pathlib.Path(__file__).resolve().parent.parent / 'data/design'
load = lambda n: np.asarray(Image.open(SRC / n).convert('RGB'), np.float32)

def wrap(a, k, axis):                                   # fade the last k rows / columns into the ones before the start
    a = np.moveaxis(a, axis, 0); n = len(a) - k
    t = np.linspace(0, 1, k)[:, None, None]; t = t * t * (3 - 2 * t)
    out = a[k:].copy(); out[n - k:] = a[n:] * (1 - t) + a[:k] * t
    return np.moveaxis(out, 0, axis)
def blur(a, r):                                         # wrapped gaussian, so the tile still repeats
    f = lambda n: np.exp(-2 * (np.pi * r * np.fft.fftfreq(n)) ** 2)
    g = np.outer(f(a.shape[0]), f(a.shape[1]))
    return np.stack([np.fft.ifft2(np.fft.fft2(a[..., c]) * g).real for c in range(a.shape[2])], 2)
def even(a, r, amount=1.0):                             # take out slow light and dark patches that would show as repeats
    return a - amount * (blur(a, r) - a.mean((0, 1)))
def save(name, a, size, hgt, k):
    im = Image.fromarray(np.uint8(np.clip(a, 0, 255))).resize(size, Image.LANCZOS); im.save(OUT / f'{name}.jpg', quality=86)
    h = np.asarray(Image.fromarray(hgt.astype(np.float32)).resize(size, Image.BICUBIC))
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-dx, dy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    Image.fromarray(np.uint8((n * 0.5 + 0.5) * 255)).save(OUT / f'{name}_n.jpg', quality=88)
    print(name, size, np.asarray(im).reshape(-1, 3).mean(0).round())
def relief(a, r): g = a.mean(2, keepdims=True) / 255; return (g - blur(g, r))[..., 0]

# paper cord: from one valley between cords to the valley sixteen cords on
d = load('det.jpg'); col = d[:, 340:1690].mean((0, 2)); per = 40.0
cut = lambda x: int(x) - 8 + int(np.argmin(col[int(x) - 340 - 8:int(x) - 340 + 9]))
x0 = 340 + 40 + int(np.argmin(col[40:80])); x1 = cut(x0 + 16 * per)
c = wrap(d[100:1500, x0:x1], 120, 0); c = even(c, 160)
round_ = np.abs(np.sin(np.pi * 16 * (np.arange(c.shape[1]) + 0.5) / c.shape[1]))[None, :] ** 0.7      # each cord's own roundness
save('rothler_cord', c, (512, 1024), round_ * 0.35 + relief(c, 14) * 1.6, 5.0)
# ash and cloth
a = even(wrap(wrap(load('ash.jpg')[20:-20, 20:-20], 260, 0), 260, 1), 220, 0.8); save('rothler_ash', a, (1024, 1024), relief(a, 20), 3.0)
f = even(wrap(wrap(load('fabric.jpg')[20:-20, 20:-20], 160, 0), 160, 1), 130, 0.9); save('rothler_fabric', f, (1024, 1024), relief(f, 14), 2.4)
