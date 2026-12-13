import * as THREE from 'three';
import { mat, box, cyl, LEG, edisonOak, woodUV, IN, canvasTex, fabric, fabricMat, woodMat, solid, put, rbox, taperLeg, softBox, sheenFabric, fabricUV, spool, photoTex, shade } from './common.js';

// Pottery Barn Encinitas wicker dining chair (owner's, natural finish): one woven S-curve ribbon - a rolled back,
// a dished seat, the front falling in a waisted curve to a flared foot that runs back along the floor.
let wickerTex = null;
function wicker() {
  if (wickerTex) return wickerTex;
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#a08560'; x.fillRect(0, 0, 256, 256);                       // gaps between strands
  const n = 6, s = 256 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {                 // basket weave: strands over-under
    const horiz = (i + j) % 2 === 0, x0 = i * s, y0 = j * s;
    for (let k = 0; k < 3; k++) {
      const g = horiz ? x.createLinearGradient(0, y0 + k * s / 3, 0, y0 + (k + 1) * s / 3) : x.createLinearGradient(x0 + k * s / 3, 0, x0 + (k + 1) * s / 3, 0);
      g.addColorStop(0, '#b39a74'); g.addColorStop(0.5, '#d8c29c'); g.addColorStop(1, '#b09670');
      x.fillStyle = g;
      if (horiz) x.fillRect(x0 + 1, y0 + k * s / 3 + 1, s - 2, s / 3 - 2); else x.fillRect(x0 + k * s / 3 + 1, y0 + 1, s / 3 - 2, s - 2);
    }
  }
  wickerTex = new THREE.CanvasTexture(c); wickerTex.wrapS = wickerTex.wrapT = THREE.RepeatWrapping;
  wickerTex.colorSpace = THREE.SRGBColorSpace; wickerTex.anisotropy = 8;
  return wickerTex;
}
function encinitas(p) {
  const g = new THREE.Group(), W = p.w, D = p.d, H = Math.max(p.h, 34.5 / 12), sh = 18 / 12;
  // side profile (z forward, y up) as fractions of depth / height, with the ribbon width at each point
  const P = [[-0.40, 1.00, 0.70], [-0.45, 0.88, 0.78], [-0.45, 0.72, 0.84], [-0.38, 0.56, 0.88], [-0.22, 0.47, 0.92],
    [0.05, 0.44, 0.94], [0.30, 0.43, 0.94], [0.42, 0.40, 0.92], [0.40, 0.30, 0.80], [0.30, 0.20, 0.70], [0.26, 0.10, 0.74],
    [0.33, 0.06, 0.92], [0.43, 0.031, 1.0], [0.30, 0.031, 1.02], [0.10, 0.031, 0.96], [-0.08, 0.031, 0.78]];
  const pts = P.map(([z, y]) => new THREE.Vector2(z * D, y < 0.44 ? y * sh / 0.44 : sh + (y - 0.44) / 0.56 * (H - sh)));
  const curve = new THREE.SplineCurve(pts), N = 120, wid = t => { const f = t * (P.length - 1), i = Math.min(P.length - 2, Math.floor(f)), u = f - i; return (P[i][2] * (1 - u) + P[i + 1][2] * u) * W; };
  const sp = curve.getSpacedPoints(N), th = 2.5 / 12, M = 14;               // a chunky 2-1/2" woven body
  const pos = [], uv = [], idx = [];
  let len = 0; const L = [0]; for (let i = 1; i <= N; i++) { len += sp[i].distanceTo(sp[i - 1]); L.push(len); }
  for (let side = 0; side < 2; side++) for (let i = 0; i <= N; i++) {
    const a = sp[Math.max(0, i - 1)], b = sp[Math.min(N, i + 1)], tz = b.x - a.x, ty = b.y - a.y, tl = Math.hypot(tz, ty) || 1;
    const nz = -ty / tl, ny = tz / tl, off = (side ? -1 : 1) * th / 2, w = wid(i / N);
    for (let j = 0; j <= M; j++) {
      const sx = (j / M - 0.5) * w, round = Math.sqrt(Math.max(0, 1 - (2 * j / M - 1) ** 2));   // rolled edges
      pos.push(sx, sp[i].y + ny * off * (0.15 + 0.85 * round), sp[i].x + nz * off * (0.15 + 0.85 * round));
      uv.push(sx / 0.6, L[i] / 0.6);
    }
  }
  const row = M + 1, half = (N + 1) * row;
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    const a = i * row + j, b = a + row;
    idx.push(a, b, a + 1, b, b + 1, a + 1);                                   // one face
    idx.push(half + a, half + a + 1, half + b, half + b, half + a + 1, half + b + 1);   // the other
  }
  for (let i = 0; i < N; i++) for (const j of [0, M]) {                     // close the two long edges
    const a = i * row + j, b = a + row, c = half + a, d = half + b;
    if (j === 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
  }
  for (const i of [0, N]) for (let j = 0; j < M; j++) {                    // close the two ends
    const a = i * row + j, c = half + a;
    if (i === 0) idx.push(a, a + 1, c, a + 1, c + 1, c); else idx.push(a, c, a + 1, a + 1, c, c + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  const tex = wicker();
  const m = new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 1.2, color: '#efdcbc', roughness: 0.9, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, m); mesh.castShadow = true; g.add(mesh);
  return g;
}

export default encinitas;
