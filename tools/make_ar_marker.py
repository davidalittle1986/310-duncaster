#!/usr/bin/env python3
"""The AR marker (owner, 21 Dec 2026: furniture in the camera as you walk the house).

Writes
  data/design/ar/marker.png  - the reference image the AR viewer looks for (1024 px square, 7 in printed)
(the printable sheet - the marker at 7 in, trim lines, a 6 in check bar - is drawn by js/design/ar.js in true inches,
as PDFs stay out of the repo)

The image is busy on purpose: ARKit finds an image by its many distinct, high-contrast features, and an image with
no symmetry also tells it which way round the sheet lies. The black corner is the one tucked into the room's corner.
"""
import math, os, random
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'data', 'design', 'ar')
INCHES = 7.0
FONT = '/System/Library/Fonts/HelveticaNeue.ttc'

def font(px, bold=True):
    try: return ImageFont.truetype(FONT, px, index=1 if bold else 0)
    except OSError: return ImageFont.load_default()

def marker(N=1024):
    rnd = random.Random(310)
    im = Image.new('RGB', (N, N), (246, 243, 236)); d = ImageDraw.Draw(im)
    cols = [(20, 33, 61), (176, 38, 44), (214, 160, 30), (32, 110, 72), (12, 12, 12), (52, 104, 168), (120, 64, 140)]
    for _ in range(170):                                   # scattered shapes, big to small, each its own angle
        c = rnd.choice(cols); x, y = rnd.uniform(0, N), rnd.uniform(0, N); s = rnd.choice([18, 26, 34, 48, 64, 90]) * rnd.uniform(0.7, 1.3)
        k = rnd.random(); a = rnd.uniform(0, math.pi)
        if k < 0.3: d.ellipse([x - s / 2, y - s / 2, x + s / 2, y + s / 2], fill=c)
        elif k < 0.45: d.ellipse([x - s / 2, y - s / 2, x + s / 2, y + s / 2], outline=c, width=max(4, int(s / 7)))
        elif k < 0.75:
            pts = [(x + s * 0.6 * math.cos(a + i * 2 * math.pi / 3), y + s * 0.6 * math.sin(a + i * 2 * math.pi / 3)) for i in range(3)]
            d.polygon(pts, fill=c)
        else:
            w, h = s, s * rnd.uniform(0.25, 0.7)
            pts = [(x + px * math.cos(a) - py * math.sin(a), y + px * math.sin(a) + py * math.cos(a)) for px, py in [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]]
            d.polygon(pts, fill=c)
    # a few long strokes and the name, for large-scale structure
    for _ in range(9):
        c = rnd.choice(cols); x0, y0 = rnd.uniform(0, N), rnd.uniform(0, N); a = rnd.uniform(0, math.pi); L = rnd.uniform(180, 420)
        d.line([(x0, y0), (x0 + L * math.cos(a), y0 + L * math.sin(a))], fill=c, width=rnd.choice([6, 9, 12]))
    t = Image.new('RGBA', (900, 140), (0, 0, 0, 0)); ImageDraw.Draw(t).text((10, 10), '310 DUNCASTER', font=font(104), fill=(12, 12, 12, 255))
    t = t.rotate(18, expand=True); im.paste(t, (150, 330), t)
    # the corner that goes into the room's corner: bottom-left, solid black with a white arrow into the corner
    L = 250; d.polygon([(0, N), (0, N - L), (L, N)], fill=(0, 0, 0))
    d.line([(int(L * 0.42), N - int(L * 0.42)), (22, N - 22)], fill=(255, 255, 255), width=12)
    d.polygon([(14, N - 14), (14, N - 80), (80, N - 14)], fill=(255, 255, 255))
    d.rectangle([0, 0, N - 1, N - 1], outline=(0, 0, 0), width=6)
    return im

def page(mk, dpi=300):
    W, H = int(8.5 * dpi), int(11 * dpi); pg = Image.new('RGB', (W, H), 'white'); d = ImageDraw.Draw(pg)
    S = int(INCHES * dpi); x0, y0 = int(0.75 * dpi), int(0.8 * dpi)
    pg.paste(mk.resize((S, S), Image.LANCZOS), (x0, y0))
    # trim lines on the left and bottom edges, carried out past the paper's printable area
    for i in range(0, H, 40): d.line([(x0, i), (x0, i + 22)], fill=(90, 90, 90), width=3)
    for i in range(0, W, 40): d.line([(i, y0 + S), (i + 22, y0 + S)], fill=(90, 90, 90), width=3)
    d.text((x0 + 30, y0 + S + 30), 'Cut along the two dashed lines (left edge and bottom edge of the picture).', font=font(42, False), fill='black')
    # 6 in check bar
    by = y0 + S + 150; d.rectangle([x0 + 30, by, x0 + 30 + 6 * dpi, by + 30], fill='black')
    for k in range(7): d.line([(x0 + 30 + k * dpi, by - 25), (x0 + 30 + k * dpi, by + 30)], fill='black', width=4)
    d.text((x0 + 30, by + 50), 'Check: this bar must measure exactly 6 inches. If not, print again at 100% / Actual Size.', font=font(38, False), fill='black')
    ty = by + 160
    for line in ['310 Duncaster - AR marker (7 in square)', '',
                 '1. Cut on the two dashed lines.',
                 '2. Lay the picture flat on the floor, face up, with its BLACK CORNER',
                 '    pushed into the room corner shown in the app.',
                 '3. In the app tap Open in AR and point the phone at the picture.']:
        d.text((x0 + 30, ty), line, font=font(46 if line.startswith('310') else 40, line.startswith('310')), fill='black'); ty += 62
    return pg

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    mk = marker(); mk.save(os.path.join(OUT, 'marker.png'), optimize=True)
    print('wrote', os.path.join(OUT, 'marker.png'))
