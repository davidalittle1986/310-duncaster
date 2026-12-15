"""Camden coffee table top, from the owner's product photo (tools/src/camden_top_photo.png, shot from above).

owner, 14 Dec 2026: "look at this awesome texture ... add a lot more detail". The photo is cropped to the top and
upsampled to 2048 px for the colour map; a normal map is drawn from its fine detail (the reeded grooves of the
X-matched field and the ash grain of the mitred frame) so the grooves catch the light as the view moves.
Writes data/design/camden_top.jpg and camden_top_n.jpg. Needs numpy + Pillow.
"""
import os, numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
im = Image.open(os.path.join(ROOT, 'tools/src/camden_top_photo.png')).convert('RGB').crop((9, 23, 1038, 680))
W = 2048; H = round(W * im.height / im.width)
col = im.resize((W, H), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=2, percent=50, threshold=0))
col.save(os.path.join(ROOT, 'data/design/camden_top.jpg'), quality=90)
print('mean frame colour', np.asarray(im).reshape(-1, 3)[:].mean(0).round())

g = np.asarray(col.convert('L')).astype(np.float32) / 255
blur = np.asarray(Image.fromarray((g * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(10))).astype(np.float32) / 255
h = g - blur                                                         # fine detail only: grooves and grain, not the tone
h = np.asarray(Image.fromarray(np.clip(h * 255 * 2 + 128, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32) / 255
dx = np.roll(h, -1, 1) - np.roll(h, 1, 1); dy = np.roll(h, -1, 0) - np.roll(h, 1, 0)
S = 3.0
n = np.dstack([-dx * S, dy * S, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
Image.fromarray(((n * 0.5 + 0.5) * 255).astype(np.uint8)).save(os.path.join(ROOT, 'data/design/camden_top_n.jpg'), quality=92)
