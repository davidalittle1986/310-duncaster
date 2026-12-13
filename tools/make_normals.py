#!/usr/bin/env python3
"""Tangent-space normal maps for the seamless material tiles (fabric weave, oak grain): the fine relief from the photo's
luminance (large-scale shading removed first), wrapped so the tile still repeats.  Needs numpy + Pillow:
  ../openhouse-3d/.venv/bin/python tools/make_normals.py"""
import pathlib, numpy as np
from PIL import Image, ImageFilter
D = pathlib.Path(__file__).resolve().parent.parent / 'data/design'
JOBS = {'pippa_fabric.jpg': 3.0, 'corinna_fabric.jpg': 2.6, 'edison_oak.jpg': 1.4}   # relief strength
for name, k in JOBS.items():
    im = Image.open(D / name).convert('L'); w, h = im.size
    big = Image.new('L', (3 * w, 3 * h))
    for i in range(3):
        for j in range(3): big.paste(im, (i * w, j * h))
    a = np.asarray(big, np.float32) / 255
    low = np.asarray(big.filter(ImageFilter.GaussianBlur(w / 24)), np.float32) / 255
    fine = np.asarray(Image.fromarray(np.uint8(np.clip((a - low) * 2 + 0.5, 0, 1) * 255)).filter(ImageFilter.GaussianBlur(0.7)), np.float32) / 255
    hgt = fine[h:2 * h, w:2 * w]
    dx = (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)) * k
    dy = (np.roll(hgt, -1, 0) - np.roll(hgt, 1, 0)) * k
    n = np.dstack([-dx, dy, np.ones_like(hgt)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    out = D / name.replace('.jpg', '_n.jpg')
    Image.fromarray(np.uint8((n * 0.5 + 0.5) * 255)).save(out, quality=92)
    print(out.name, w, h)
