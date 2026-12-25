// owner, 24 Dec 2026: their own landscape in its reeded bronze and blue frame, on the dining room's wall nearest the house's
// entrance (it hung on the front wall until the clover painting took that place). 3 ft wide x 4 ft high over the frame, its middle 6 ft off the floor. The picture is the
// owner's photo squared up; the frame's steps, the blue liner and the white fillet are modelled, each strip carrying its
// own part of the photo.
import * as THREE from 'three';

const FT = 0.3048;
const W = 3, H = 4;
// [inset from the outer edge (ft), how far it stands off the wall (ft), the same line in the photo: left, top, right, bottom (px of 1200 x 1600)]
const R = [[0, 0.004, 2, 2, 2, 2], [0, 0.135, 2, 2, 2, 2], [0.05, 0.142, 17, 16, 17, 17], [0.054, 0.126, 18, 18, 18, 19], [0.082, 0.128, 27, 28, 28, 29], [0.086, 0.114, 28, 30, 30, 31],
  [0.114, 0.116, 38, 41, 41, 43], [0.118, 0.102, 39, 43, 43, 45], [0.142, 0.104, 48, 54, 53, 56], [0.15, 0.094, 50, 58, 55, 60], [0.186, 0.108, 63, 73, 71, 76], [0.206, 0.124, 69, 80, 79, 85],
  [0.222, 0.112, 74, 87, 86, 93], [0.234, 0.078, 78, 92, 92, 100], [0.268, 0.066, 92, 114, 109, 121], [0.27, 0.05, 93, 116, 111, 123], [0.448, 0.05, 153, 196, 184, 208], [0.476, 0.064, 165, 211, 189, 218],
  [0.484, 0.072, 168, 214, 192, 220], [0.518, 0.07, 178, 231, 205, 236], [0.522, 0.054, 181, 236, 208, 240]];

export function buildDiningArt(clip, tex, { x = 23.726, y = 6, z = -6.22 } = {}) {
  const pos = [], uv = [], ix = [], at = r => { const [d, , l, t, rt, b] = r; return [[d, d, l, t], [W - d, d, 1200 - rt, t], [W - d, H - d, 1200 - rt, 1600 - b], [d, H - d, l, 1600 - b]]; };
  // seen from the room (looking to +z) left is +x
  const put = (c, off) => { pos.push(W / 2 - c[0], H / 2 - c[1], -off); uv.push(c[2] / 1200, 1 - c[3] / 1600); return pos.length / 3 - 1; };
  for (let i = 0; i < R.length - 1; i++) { const A = at(R[i]), B = at(R[i + 1]);
    for (let s = 0; s < 4; s++) { const n = (s + 1) % 4, a = put(A[s], R[i][1]), b = put(A[n], R[i][1]), c = put(B[n], R[i + 1][1]), d = put(B[s], R[i + 1][1]); ix.push(a, c, b, a, d, c); } }
  // the canvas: a grid, so the photo stays square to it
  { const L = R[R.length - 1], [p, q, r] = at(L), n = 8, id = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const m = (k, t) => (k === 0 || k === 2 ? p[k] + (q[k] - p[k]) * t : p[k] + (r[k] - p[k]) * t); id.push(put([m(0, i / n), m(1, j / n), m(2, i / n), m(3, j / n)], L[1])); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = id[j * (n + 1) + i], b = id[j * (n + 1) + i + 1], c = id[(j + 1) * (n + 1) + i + 1], d = id[(j + 1) * (n + 1) + i]; ix.push(a, c, b, a, d, c); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  const art = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'DiningLandscape', map: tex, color: new THREE.Color(1.32, 1.3, 1.28), roughness: 0.62, metalness: 0, clippingPlanes: [clip] }));
  art.name = 'DiningLandscape'; art.receiveShadow = true;
  // its soft shadow on the wallpaper
  const cv = document.createElement('canvas'); cv.width = 96; cv.height = 128; const c = cv.getContext('2d'); c.filter = 'blur(5px)'; c.fillStyle = 'rgba(38,36,34,0.6)'; c.fillRect(12, 12, 72, 104);
  const sg = new THREE.PlaneGeometry(W * 96 / 69, H * 128 / 100); sg.rotateY(Math.PI);
  const sh = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ name: 'DiningLandscapeShadow', map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, clippingPlanes: [clip] }));
  sh.position.set(0, -0.07, -0.006);
  const out = new THREE.Group(); out.name = 'DiningLandscape'; out.add(sh, art); out.position.set(x * FT, y * FT, z * FT); out.rotation.y = -Math.PI / 2; out.scale.setScalar(FT); out.userData.veranda = true; out.userData.ownDraw = true;
  return out;
}

// owner, 24 Dec 2026: the clover painting, 5 ft wide x 4 ft high, on the front wall between the window and the adjoining wall, its
// middle 6 ft up like the landscape's: an unframed canvas on 1 1/2 in stretchers, the picture carried round the edges
export function buildCloverArt(clip, tex, { x = 28.46, y = 6, z = -2.206 } = {}) {
  const w = 5, h = 4, d = 0.125, r = 0.018, pos = [], uv = [], ix = [], ring = [[0, 0, 0.03], [0, d - r, 0.004], [r * 0.3, d - r * 0.3, 0.002], [r, d, 0]];
  const put = (px, py, off, k) => { pos.push(w / 2 - px, h / 2 - py, -off); uv.push(k + (1 - 2 * k) * px / w, 1 - k - (1 - 2 * k) * py / h); return pos.length / 3 - 1; };
  const at = ([i, o, k], s) => put([i, w - i, w - i, i][s], [i, i, h - i, h - i][s], o, 0.004 + k);
  for (let q = 0; q < ring.length - 1; q++) for (let s = 0; s < 4; s++) { const n = (s + 1) % 4, a = at(ring[q], s), b = at(ring[q], n), c = at(ring[q + 1], n), e = at(ring[q + 1], s); ix.push(a, c, b, a, e, c); }
  { const L = ring[3], a = at(L, 0), b = at(L, 1), c = at(L, 2), e = at(L, 3); ix.push(a, c, b, a, e, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  const art = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'DiningClover', map: tex, color: new THREE.Color(1.3, 1.29, 1.27), roughness: 0.7, metalness: 0, clippingPlanes: [clip] })); art.name = 'DiningClover'; art.receiveShadow = true;
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 104; const c = cv.getContext('2d'); c.filter = 'blur(4px)'; c.fillStyle = 'rgba(38,36,34,0.55)'; c.fillRect(10, 10, 108, 84);
  const sg = new THREE.PlaneGeometry(w * 128 / 106, h * 104 / 82); sg.rotateY(Math.PI);
  const sh = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ name: 'DiningCloverShadow', map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, clippingPlanes: [clip] })); sh.position.set(0, -0.06, -0.006);
  const out = new THREE.Group(); out.name = 'DiningClover'; out.add(sh, art); out.position.set(x * FT, y * FT, z * FT); out.scale.setScalar(FT); out.userData.veranda = true; out.userData.ownDraw = true; return out;
}
