#!/usr/bin/env python3
"""Light oak veneer without board joints (the Vintners table, 24 Dec 2026): the figure of rothler_ash.jpg, turned to run along
the image, softened and toned to the product photo's honey oak.  python tools/make_oak_veneer.py"""
import pathlib, numpy as np
from PIL import Image
D = pathlib.Path(__file__).resolve().parent.parent / 'data/design'
a = np.asarray(Image.open(D / 'rothler_ash.jpg').convert('RGB').rotate(90)).astype(float); l = a @ [.3, .59, .11]; l = l / l.mean()
c = np.array([196, 160, 116.]) * np.clip(l, .3, 2.2)[..., None] ** np.array([.26, .32, .40])
Image.fromarray(np.uint8(np.clip(c, 0, 255))).save(D / 'oak_veneer.jpg', quality=88, optimize=True)
