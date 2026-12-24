import * as THREE from 'three';
import { IN, canvasTex, woodMat, put, rbox } from './common.js';

// Ziegler counter stool (Pottery Barn; owner, 14 Dec 2026, from the listing photos): a backless weathered-oak frame of
// 1.5" square legs, seat rails the cord wraps over, a lower rail under the seat on each side, a footrest all round at
// 7.5". The seat is woven natural paper cord in wide flat bands, three each way, over-and-under in a basket check -
// every band many twisted strands laid side by side, wrapped round the rails at the edges. 19.5"W x 15.5"D x 27.5"H.
let cordT = null;
function cordTex() {                                    // strands along u, 16 per tile across v, each a twisted rope
  if (cordT) return cordT;
  cordT = canvasTex(256, (x, n) => {
    x.fillStyle = '#c9b08a'; x.fillRect(0, 0, n, n);
    const s = n / 16;
    for (let i = 0; i < 16; i++) {
      const y0 = i * s, g = x.createLinearGradient(0, y0, 0, y0 + s);
      g.addColorStop(0, '#9c8262'); g.addColorStop(0.3, '#dcc6a0'); g.addColorStop(0.55, '#e6d3b0'); g.addColorStop(1, '#a58b69');
      x.fillStyle = g; x.fillRect(0, y0 + 0.5, n, s - 1);
      x.strokeStyle = 'rgba(105,82,55,0.45)'; x.lineWidth = 1.1;          // the twist: short diagonal lays
      for (let u = (i % 2) * 4; u < n + s; u += s * 0.75) { x.beginPath(); x.moveTo(u, y0 + 1); x.lineTo(u - s * 0.55, y0 + s - 1); x.stroke(); }
    }
    for (let k = 0; k < 900; k++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '250,238,214' : '120,98,70'},0.12)`;
      x.fillRect(Math.random() * n, Math.random() * n, 1 + Math.random() * 3, 1); }
  });
  return cordT;
}

function ziegler() {
  const g = new THREE.Group(), W = 19.5 * IN, D = 15.5 * IN, H = 27.5 * IN, L = 1.5 * IN;
  const oak = woodMat('#ffffff', 0.72); oak.color.setRGB(1.32, 1.24, 1.12);   // weathered oak: paler and greyer than the worn-oak photo
  const cord = new THREE.MeshStandardMaterial({ map: cordTex(), bumpMap: cordTex(), bumpScale: 1.6, color: '#d8ccb8', roughness: 0.95 });
  const lx = W / 2 - L / 2, lz = D / 2 - L / 2, rt = H - 0.45 * IN;      // leg centres; seat rail top under the cord
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, rbox(L, rt, L, 0.12 * IN), oak, sx * lx, rt / 2, sz * lz, 'y');
  const R = 1.25 * IN;                                  // seat rails
  put(g, rbox(2 * lx, R, 1.1 * IN, 0.1 * IN), oak, 0, rt - R / 2, lz, 'x'); put(g, rbox(2 * lx, R, 1.1 * IN, 0.1 * IN), oak, 0, rt - R / 2, -lz, 'x');
  for (const s of [-1, 1]) {
    put(g, rbox(1.1 * IN, R, 2 * lz, 0.1 * IN), oak, s * lx, rt - R / 2, 0, 'z');
    put(g, rbox(0.9 * IN, 1.1 * IN, 2 * lz, 0.1 * IN), oak, s * lx, rt - 3.6 * IN, 0, 'z');   // the lower rail under the seat
  }
  const f = 7.5 * IN, st = 1.0 * IN;                    // footrest all round, sides a little higher
  put(g, rbox(2 * lx, st * 1.15, st, 0.2 * IN), oak, 0, f + st / 2, lz, 'x'); put(g, rbox(2 * lx, st * 1.15, st, 0.2 * IN), oak, 0, f + st / 2, -lz, 'x');
  for (const s of [-1, 1]) put(g, rbox(st, st, 2 * lz, 0.2 * IN), oak, s * lx, f + 3.2 * IN, 0, 'z');

  // the weave: three bands each way. A band runs over the seat, round the rail and down its outside; along its length
  // it rises where it crosses over and dips where it passes under, and the seat sags a little to the middle
  const T = 0.28 * IN, gap = 0.1 * IN, top = rt + T;
  const band = (along, c, w) => {                       // along 'x' (across the width) or 'z'; c = centre across; w = width
    const half = along === 'x' ? W / 2 + 0.15 * IN : D / 2 + 0.15 * IN, other = along === 'x' ? D / 2 : W / 2;
    const n = 64, pts = [], uvs = [], idx = [], rows = 5;
    // path along the band: down the outside of one rail, over the top, down the other (s from -1 to 1 over the top)
    const path = [];
    path.push([-half, rt - 1.2 * IN]); path.push([-half, rt - 0.1 * IN]);
    for (let i = 0; i <= n; i++) { const t = -half + 0.2 * IN + (2 * half - 0.4 * IN) * i / n; path.push([t, null]); }
    path.push([half, rt - 0.1 * IN]); path.push([half, rt - 1.2 * IN]);
    const cells = 3, cellOf = v => Math.min(cells - 1, Math.max(0, Math.floor((v + (along === 'x' ? W : D) / 2) / ((along === 'x' ? W : D) / cells))));
    const myCell = Math.min(cells - 1, Math.max(0, Math.floor((c + other) / (2 * other / cells))));
    let len = 0, prev = null;
    for (let i = 0; i < path.length; i++) {
      let [t, y] = path[i];
      if (y === null) {
        const oc = cellOf(t), over = ((oc + myCell) % 2 === 0) === (along === 'x');
        const u = t / half, sag = 0.45 * IN * (1 - u * u) * (1 - (c / other) ** 2);
        const edge = Math.min(1, (half - Math.abs(t)) / (1.2 * IN));
        y = top - sag + (over ? T * 0.55 : -T * 0.35) * edge;
      }
      if (prev) len += Math.hypot(t - prev[0], y - prev[1]); prev = [t, y];
      for (let r = 0; r <= rows; r++) {
        const a = c - w / 2 + w * r / rows, puff = T * 0.25 * Math.sin(Math.PI * r / rows);
        const p3 = along === 'x' ? [t, y + puff, a] : [a, y + puff, t];
        pts.push(...p3); uvs.push(len / (2 * IN), (a - c + w / 2) / (3.2 * IN));
      }
    }
    for (let i = 0; i < path.length - 1; i++) for (let r = 0; r < rows; r++) {
      const a = i * (rows + 1) + r, b = a + rows + 1;
      if (along === 'x') idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, cord); m.castShadow = m.receiveShadow = true; m.material.side = THREE.DoubleSide; g.add(m);
  };
  put(g, rbox(W - 2 * IN, 0.1 * IN, D - 2 * IN, 0.04 * IN, 1), cord, 0, top - 0.75 * IN, 0);   // the under layer, so no daylight shows between bands
  const bw = (span, k) => (span - gap * (k + 1)) / k;
  for (let i = 0; i < 3; i++) {
    const wz = bw(D, 3), cz = -D / 2 + gap + wz / 2 + i * (wz + gap); band('x', cz, wz);
    const wx = bw(W, 3), cx = -W / 2 + gap + wx / 2 + i * (wx + gap); band('z', cx, wx);
  }
  return g;
}

export default ziegler;
