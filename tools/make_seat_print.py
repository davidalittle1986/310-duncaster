#!/usr/bin/env python3
"""The dining chairs' seat cloth (owner, 24 Dec 2026: seats reupholstered, backs kept): a printed blue linen, from the owner's
photo of the swatch (not kept in the repo). Squares the swatch up, takes the shadow lying across it out, cuts the printed
flowers out, and lays them at the swatch's own spacing over linen woven from its plain parts, so the cloth repeats without a
seam. The swatch is ~12.8 in wide by its pinked edge; the tile is 2280 swatch pixels = 24 in square. How the print goes on past
the swatch's edges is a guess.
  ~/.cache/duncaster-tools/pyenv/bin/python tools/make_seat_print.py <swatch photo, 1366 px wide>"""
import pathlib, sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
OUT = pathlib.Path(__file__).resolve().parent.parent / 'data/design'
im = Image.open(sys.argv[1]).convert('RGB'); W, H = 1220, 812; kk = im.size[0] / 1366
A, B = [], []
for (x, y), (u, v) in zip([(0, 0), (W, 0), (W, H), (0, H)], [(118 * kk, 48 * kk), (1262 * kk, 34 * kk), (1290 * kk, 858 * kk), (50 * kk, 832 * kk)]):
    A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]; B += [u, v]
f = np.asarray(im.transform((W, H), Image.PERSPECTIVE, np.linalg.solve(np.array(A, float), np.array(B, float)), Image.BICUBIC)).astype(np.float32)
def blur(a,r):
    if a.ndim==2: return gb(a,r)
    return np.stack([gb(a[...,i],r) for i in range(a.shape[2])],-1)
def gb(a,r):
    n=int(r*3)+1; k=np.exp(-.5*(np.arange(-n,n+1)/r)**2); k/=k.sum()
    p=np.pad(a,((n,n),(0,0)),mode='edge'); a=sum(k[i]*p[i:i+a.shape[0]] for i in range(2*n+1))
    p=np.pad(a,((0,0),(n,n)),mode='edge'); return sum(k[i]*p[:,i:i+a.shape[1]] for i in range(2*n+1))
lin=(np.clip(f,1,255)/255)**2.2
# band axis: shadow runs (820,0)->(190,812)
d=np.array([190-820,812.]);d/=np.hypot(*d); n=np.array([d[1],-d[0]])
yy,xx=np.mgrid[0:H,0:W]; s=(xx-820)*n[0]+yy*n[1]; t=(xx-820)*d[0]+yy*d[1]
L=np.log(blur(lin,2.5)); g=L.mean(2)
# iterative: motif pixels are outliers from the local ground
sb=np.round((s+1200)/6).astype(int); 
def field(mask):
    out=np.zeros_like(L)
    T0=np.arange(-300,1400,90)
    acc=np.zeros_like(L); ws=np.zeros((H,W))
    nb=sb.max()+1
    for t0 in T0:
        w=np.exp(-.5*((t-t0)/80)**2); m=(w>.15)&mask
        if m.sum()<2000: continue
        prof=np.full((nb,3),np.nan)
        b=sb[m]; o=np.argsort(b,kind='stable'); bs=b[o]; v=L[m][o]
        cut=np.flatnonzero(np.diff(bs))+1; st=np.r_[0,cut]; en=np.r_[cut,len(bs)]
        for a0,e0 in zip(st,en):
            if e0-a0>25: prof[bs[a0]]=np.median(v[a0:e0],0)
        ok=~np.isnan(prof[:,0]); 
        if ok.sum()<5: continue
        pr=np.stack([np.interp(np.arange(nb),np.flatnonzero(ok),prof[ok,c]) for c in range(3)],-1)
        k=np.exp(-.5*(np.arange(-6,7)/2.)**2);k/=k.sum(); pr=np.stack([np.convolve(np.pad(pr[:,c],6,'edge'),k,'valid') for c in range(3)],-1)
        acc+=pr[sb]*w[...,None]; ws+=w
    return acc/np.maximum(ws,1e-6)[...,None]
mask=np.ones((H,W),bool)
for it in range(4):
    F=field(mask); r=(L-F); e=np.abs(r).max(2); big=blur(e,2)
    mask=big<(.30 if it<2 else .22)
ref=np.median(F[(np.abs(s)>220)],0)
fixed=np.exp(np.log(lin)-F+ref)
out=np.clip(fixed,0,1)**(1/2.2)*255

# the printed motifs, outlined on the squared-up swatch
BIG = [(62,330),(70,290),(105,245),(150,222),(200,218),(232,232),(226,180),(228,110),(245,70),(285,55),(275,90),(285,130),(312,170),(300,215),(285,245),(320,270),(345,240),(400,202),(470,205),(520,203),(515,232),(480,245),(430,262),(395,285),(370,310),(325,320),(315,335),(330,355),(385,345),(440,365),(470,395),(508,398),(505,415),(470,418),(500,450),(535,480),(565,508),(530,510),(500,495),(450,490),(400,498),(350,480),(300,458),(312,500),(302,560),(322,612),(295,600),(268,560),(262,500),(252,480),(250,540),(225,600),(212,660),(215,715),(250,745),(256,780),(245,808),(232,808),(240,775),(205,750),(160,735),(125,680),(112,620),(130,575),(165,550),(190,510),(180,485),(120,480),(105,455),(65,425),(80,390),(60,375)]
SMALL = [(8,520),(30,480),(80,465),(140,470),(150,500),(192,520),(185,550),(150,580),(120,605),(80,600),(40,598),(12,560)]
STEM = [(375,495),(405,492),(440,535),(470,560),(510,610),(550,670),(568,650),(598,650),(592,700),(582,740),(602,780),(598,812),(570,812),(562,765),(520,765),(478,752),(490,732),(540,728),(558,735),(545,690),(500,620),(455,570),(420,535),(385,510)]
TOP = [(125,0),(205,0),(208,45),(245,40),(205,85),(170,130),(145,130),(150,90),(165,62),(136,60),(142,130),(152,202),(110,195),(60,175),(20,146),(50,142),(100,157),(130,176),(126,110),(116,70),(108,122),(70,128),(30,105),(40,75),(75,50),(105,52),(95,20),(110,12)]
FROND = [(818,175),(830,135),(865,110),(850,95),(885,70),(940,45),(980,35),(1030,38),(1070,70),(1110,85),(1140,50),(1180,40),(1205,50),(1205,250),(1190,245),(1150,245),(1105,240),(1110,215),(1130,210),(1120,180),(1160,190),(1170,165),(1135,165),(1110,135),(1115,105),(1080,95),(1040,110),(960,110),(900,120),(880,150),(845,175)]
RIBBON = [(780,440),(840,425),(890,390),(930,330),(970,280),(1010,250),(1060,248),(1120,260),(1170,290),(1208,325),(1208,370),(1170,325),(1110,292),(1050,285),(1000,310),(970,370),(920,415),(860,435)]
DAISY = [(1072,395),(1100,350),(1150,345),(1175,385),(1175,400),(1208,400),(1208,480),(1180,470),(1165,500),(1145,495),(1155,460),(1110,455),(1080,435)]
SPRIG = [(645,500),(670,500),(700,540),(740,520),(820,520),(835,555),(870,540),(890,570),(870,605),(890,625),(880,665),(855,680),(850,715),(920,700),(910,675),(940,660),(960,690),(1030,690),(1050,655),(1100,655),(1120,680),(1200,690),(1200,712),(1140,720),(1060,715),(1000,722),(1060,750),(1120,760),(1130,780),(1060,782),(980,735),(960,760),(915,755),(910,730),(840,740),(812,775),(792,775),(805,740),(760,680),(790,680),(815,715),(835,690),(830,640),(800,655),(740,655),(735,620),(790,600),(720,600),(720,580),(770,570),(700,575),(655,550)]
def cut(poly, r=2.2):
    m = Image.new('L', (W, H), 0); ImageDraw.Draw(m).polygon(poly, fill=255); return np.clip(gb(np.asarray(m).astype(np.float32) / 255, r), 0, 1)
print_ = np.zeros((H, W))
for q in (BIG, SMALL, STEM, TOP, FROND, RIBBON, DAISY, SPRIG): print_ = np.maximum(print_, cut(q, 5))
print_[:, :85] = 1; print_[:, 1200:] = 1; print_[760:] = 1

# plain linen, quilted from the swatch's bare, unshadowed parts, wrapping at the edges
N = 2280; rng = np.random.default_rng(7); bw, bh, ov = 152, 114, 38; g0 = np.dstack([out]); low = blur(g0, 26); g0 = g0 - 0.75 * (low - np.median(low.reshape(-1, 3), 0))
rough = np.sqrt(gb((g0.mean(2) - gb(g0.mean(2), 6)) ** 2, 16)); calm = np.median(rough[(print_ < 0.04) & (np.abs(s) > 150)])
bad = (print_ > 0.04) | (np.abs(s) < 150) | (rough > 1.22 * calm)
I = np.pad(np.cumsum(np.cumsum(bad, 0), 1), ((1, 0), (1, 0)))
ys, xs = np.mgrid[0:H - bh - ov, 0:W - bw - ov]
free = np.argwhere(I[ys + bh + ov, xs + bw + ov] - I[ys, xs + bw + ov] - I[ys + bh + ov, xs] + I[ys, xs] == 0); print('places to cut plain linen from', len(free))
cloth = np.zeros((N, N, 3), np.float32); done = np.zeros((N, N), bool)
def seam(e):                                            # cheapest path down a strip of mismatch
    c = e.copy()
    for i in range(1, len(c)): c[i] += np.minimum(np.minimum(np.r_[1e9, c[i - 1, :-1]], c[i - 1]), np.r_[c[i - 1, 1:], 1e9])
    p = [int(np.argmin(c[-1]))]
    for i in range(len(c) - 2, -1, -1): j = p[-1]; a0 = max(0, j - 1); p.append(a0 + int(np.argmin(c[i, a0:j + 2])))
    return np.array(p[::-1])
for by in range(0, N, bh):
    for bx in range(0, N, bw):
        iy = (np.arange(bh + ov) + by) % N; ix = (np.arange(bw + ov) + bx) % N; g = np.ix_(iy, ix); cur, dn = cloth[g], done[g]
        best = None
        for k in rng.integers(0, len(free), 90):
            y, x = free[k]; b = g0[y:y + bh + ov, x:x + bw + ov]; e = (((b - cur) ** 2).sum(2) * dn)[::2, ::2].sum()
            if best is None or e < best[0]: best = (e, b)
        b = best[1]; e = ((b - cur) ** 2).sum(2); m = np.ones(dn.shape, np.float32); jj = np.arange(bw + ov)[None]; ii = np.arange(bh + ov)[:, None]
        if dn[ov:bh, :ov].all(): m *= jj >= seam(e[:, :ov])[:, None]
        if dn[ov:bh, -ov:].all(): m *= jj < bw + seam(e[:, -ov:])[:, None]
        if dn[:ov, ov:bw].all(): m *= ii >= seam(e[:ov].T)[None]
        if dn[-ov:, ov:bw].all(): m *= ii < bh + seam(e[-ov:].T)[None]
        m = np.maximum(gb(m, 1.0), ~dn)[..., None]; cloth[g] = cur * (1 - m) + b * m; done[g] = True

# the print: three rows of the swatch, each a third of the way down, the middle one mirrored; cut stems end in a flower
def lay(poly, dx, dy, flip=None):
    m = cut(poly); y, x = np.nonzero(m > 0.004); a = m[y, x][:, None]; X = (flip - x if flip is not None else x + dx) % N; Y = (y + dy) % N
    cloth[Y, X] = cloth[Y, X] * (1 - a) + out[y, x] * a
rows = [(0, 0, None), (0, 760, 755), (0, 1520, None)]
for layer in ((STEM, FROND, RIBBON, DAISY, SPRIG), (SMALL,), (BIG,), (TOP,)):
    for q in layer:
        for dx, dy, fl in rows:
            for c in (0, 1140): lay(q, dx + c, dy, None if fl is None else fl + c)
for c in (0, 1140): lay(SMALL, 490 + c, 1520 + 300)

def wblur(a, r):
    k = np.exp(-2 * (np.pi * r * np.fft.fftfreq(len(a))) ** 2); return np.fft.ifft2(np.fft.fft2(a) * np.outer(k, k)).real
Image.fromarray(np.uint8(np.clip(cloth, 0, 255))).resize((2048, 2048), Image.LANCZOS).save(OUT / 'seat_print.jpg', quality=82, optimize=True)
h = cloth.mean(2) / 255; h = h - wblur(h, 7); h = np.asarray(Image.fromarray(np.clip(h, -.16, .16).astype(np.float32)).resize((1024, 1024), Image.BICUBIC))
nx, ny = -(np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 2.4, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 2.4; n = np.dstack([nx, ny, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
Image.fromarray(np.uint8((n * .5 + .5) * 255)).save(OUT / 'seat_print_n.jpg', quality=78, optimize=True)
