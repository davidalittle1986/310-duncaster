import * as THREE from 'three';
import { IN, put, softBox, cloth, sew, pillow, welt } from './common.js';

// Corinna slope-arm swivel glider (Bassett): upholstered sides that sweep up from square-fronted arms into wings leaning in
// round a tall crowned back, a corded box seat cushion over a plain front, on a black steel swivel ring. Owner, 24 Dec 2026:
// covered in their chunky cream tweed (swatch 7), with a plaid pillow (8) and a knotted-stripe one (9). 35.5"H x 31"W x 34"D.
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
function side(s, { W, D, H, base, arm, t }) {             // one side, swept from back to front: its top line falls from wing to arm
  const NZ = 22, U = 7, C = 5, pos = [], idx = [], bk = -D / 2 + 1 * IN, fr = D / 2 - 0.4 * IN;
  const topAt = z => { const q = (z - bk) / (fr - bk); return H - 0.7 * IN - (H - 0.7 * IN - arm) * smooth((q - 0.1) / 0.62) - 0.5 * IN * smooth((q - 0.8) / 0.2); };
  const lean = y => 3.1 * IN * smooth((y - arm + 3 * IN) / (H - arm + 3 * IN)) ** 1.1;   // the wings lean in
  const zs = [bk, bk + 0.2 * IN, bk + 0.6 * IN]; for (let i = 1; i < NZ; i++) zs.push(bk + 0.6 * IN + (fr - bk - 1.2 * IN) * i / NZ); zs.push(fr - 0.6 * IN, fr - 0.2 * IN, fr);
  const R = 2 * U + 2 * C + 1;
  zs.forEach((z, i) => { const e = [0.6, 0.2, 0][Math.min(i, zs.length - 1 - i)] ?? 0, T = topAt(z) - e * IN, b = base + e * IN * 0.5, th = t - 2 * e * IN, r = Math.min(1.25 * IN, th / 2 - 0.02 * IN);
    const row = []; for (let k = 0; k < U; k++) row.push([th / 2, b + (T - r - b) * k / (U - 1) * (k < U ? 1 : 0)]);
    for (let k = 1; k <= C; k++) { const a = k / (C + 1) * Math.PI / 2; row.push([th / 2 - r + r * Math.cos(a), T - r + r * Math.sin(a)]); }
    row.push([0, T]);
    for (let k = C; k >= 1; k--) { const a = k / (C + 1) * Math.PI / 2; row.push([-(th / 2 - r + r * Math.cos(a)), T - r + r * Math.sin(a)]); }
    for (let k = U - 1; k >= 0; k--) row.push([-th / 2, b + (T - r - b) * k / (U - 1)]);
    for (const [x, y] of row) pos.push(s * (W / 2 - t / 2 + x - lean(y)), y, z); });
  for (let i = 0; i < zs.length - 1; i++) for (let j = 0; j < R - 1; j++) { const a = i * R + j, b = a + R; if (s > 0) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, a + 1, b, b + 1); }
  for (const e of [0, zs.length - 1]) for (let j = 0; j < (R - 1) / 2; j++) { const a = e * R + j, b = a + 1, c = e * R + R - 1 - j, d = c - 1; const f = (e > 0) === (s > 0); if (f) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function corinna(p) {
  const g = new THREE.Group(), W = 31 * IN, D = 34 * IN, H = 35.5 * IN, base = 3 * IN, t = 3.4 * IN, bk = -D / 2;
  const fab = cloth('lr7_tweed', { tone: 0.74, tint: [0.97, 1, 0.89], relief: 0.9 }), up = (geo, x, y, z, o) => put(g, sew(geo, 11, o), fab, x, y, z);
  const iw = W - 2 * t, seat0 = 14.5 * IN, seat1 = 20.5 * IN, arm = 24.5 * IN;
  for (const s of [-1, 1]) up(side(s, { W, D, H, base, arm, t }), 0, 0, 0, { u0: 0.3 * s });
  up(softBox(iw - 3 * IN, H - base, 5 * IN, 1.6 * IN, 0.5 * IN, 0.4 * IN), 0, base + (H - base) / 2, bk + 3.4 * IN);                                      // the outside back
  up(softBox(iw + 0.6 * IN, 20 * IN, 5 * IN, 1 * IN, 0, 0.3 * IN), 0, base + 10 * IN, bk + 3.3 * IN);
  const ih = H - seat1 + 1.6 * IN, ib = up(softBox(iw - 2.6 * IN, ih, 6 * IN, 2 * IN, 0.7 * IN, 1.1 * IN, 0.9 * IN), 0, seat1 + ih / 2 - 1.2 * IN, bk + 7.4 * IN, { v0: 0.4 }); ib.rotation.x = -0.13;   // the back, full height, crowned
  const fz = D / 2 - 0.9 * IN, dd = fz - bk - 4 * IN;
  up(softBox(iw + 0.4 * IN, seat0 - base, dd, 0.5 * IN, 0, 0.15 * IN), 0, base + (seat0 - base) / 2, fz - dd / 2);                                         // the plain front
  const cd = fz + 0.5 * IN - (bk + 8 * IN), cz = fz + 0.5 * IN - cd / 2, ch = seat1 - seat0, cw = iw - 0.3 * IN;
  up(softBox(cw, ch, cd, 1.1 * IN, 0.9 * IN, 0.35 * IN, 0.1 * IN), 0, seat0 + ch / 2, cz, { v0: 0.7 });
  for (const y of [seat0 + 0.5 * IN, seat1 - 0.5 * IN]) put(g, welt(cw - 0.3 * IN, cd - 0.3 * IN, 1.0 * IN, 0.2 * IN, 11), fab, 0, y, cz).castShadow = false;
  // the swivel ring and plate, set in under the body
  const steel = new THREE.MeshStandardMaterial({ color: '#1b1a1a', roughness: 0.42, metalness: 0.55 });
  put(g, new THREE.TorusGeometry(10.5 * IN, 0.45 * IN, 8, 40).rotateX(Math.PI / 2), steel, 0, 0.45 * IN, 0);
  put(g, new THREE.CylinderGeometry(11.5 * IN, 9.5 * IN, 2.2 * IN, 32), steel, 0, 2.0 * IN, 0);
  // the pillows
  const a = put(g, pillow(18 * IN, 18 * IN, 6 * IN, 8.4, { u0: 0.31, v0: 0.62, seed: 4 }), cloth('lr8_plaid', { relief: 0.6 }), -1.0 * IN, seat1 + 9.2 * IN, bk + 14.0 * IN); a.rotation.set(-0.28, 0.06, 0.05, 'YXZ');
  const b = put(g, pillow(19 * IN, 12 * IN, 5 * IN, 9.6, { u0: 0, v0: 0, seed: 7 }), cloth('lr9_knots', { relief: 0.8 }), 1.2 * IN, seat1 + 6.4 * IN, bk + 18.4 * IN); b.rotation.set(-0.42, -0.08, -0.03, 'YXZ');
  return g;
}

export default corinna;
