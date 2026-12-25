// The kitchen's two cabinet walls, built to the designer's elevations (Final Interior Elevations, sheets 8 and 9; owner,
// 24 Dec 2026): the painted cabinets in BM 1536 Northern Cliffs with beaded shaker fronts, the cove crown swept along each
// wall as one moulding, mitred at every corner, the painted hood with its reeded band, Lilian hardware and cremone bolts in
// polished brass, polished nickel faucet and pot filler, and one sheet of Taj Mahal over and down the front of the sink.
// The oak bases under the window stay the model's. World feet; returns a group (the caller scales it).
import * as THREE from 'three';
import { casework } from './casework.js';
import { BRASS, NICKEL, polished, fittings, lilianPull, lilianKnob, cremone, turned } from './hardware.js';
import { perrinBridge, perrinSpray, roundRect } from './sinks.js';

const IN = 1 / 12, TOP = 10.99, CR = 7.5 * IN;
// the crown (sheet 8's section, 7-1/2 in tall and 2-3/16 in out): a fillet, a long shallow cove, a square cap
const CROWN = (() => { const p = [[0, 0], [0.058, 0], [0.058, 0.083], [0.042, 0.083]], a = 22.5 * Math.PI / 180, R = 1.2;
  for (let i = 1; i <= 8; i++) { const t = a * i / 8; p.push([0.042 + R * (1 - Math.cos(t)), 0.083 + R * Math.sin(t)]); }
  return [...p, [0.183, 0.542], [0.183, CR], [0, CR]]; })();
const RW = { W: 33.45, TWR: 31.19, UP: 32.30, HOOD: 31.95, LIP: 31.45, z: [-36.71, -34.05, -31.40, -26.40, -23.71, -21.05] };
const SW = { B: -42.598, F: -41.24, x: [21.48, 24.39, 30.55, 33.45] };
export const KITCHEN_LIGHTS = { x0: SW.x[1], x1: SW.x[2], z: SW.B + 9 * IN };
export const GLASS = [];                                          // the glazed doors' openings, for reedglass.js

export function buildKitchenWalls(clip, { paint, stoneMap }) {
  const g = new THREE.Group(); g.name = 'KitchenWalls'; GLASS.length = 0;
  const C = casework(), S = casework(), H = casework(), brass = fittings(), nickel = fittings();
  // ---- shared: a face frame with openings, plain where nothing sits; f the face, s the way it looks -----------------
  const frame = (K, f, s, y0, y1, z0, z1, holes) => {
    const Z = [...new Set([z0, z1, ...holes.flatMap(h => [h[2], h[3]])])].sort((a, b) => a - b), Y = [...new Set([y0, y1, ...holes.flatMap(h => [h[0], h[1]])])].sort((a, b) => a - b);
    for (let i = 0; i < Z.length - 1; i++) for (let j = 0; j < Y.length - 1; j++) { const cz = (Z[i] + Z[i + 1]) / 2, cy = (Y[j] + Y[j + 1]) / 2;
      if (!holes.some(h => cy > h[0] && cy < h[1] && cz > h[2] && cz < h[3])) K.patch([f, Y[j], Z[i]], [0, Y[j + 1] - Y[j], 0], [0, 0, Z[i + 1] - Z[i]], [s, 0, 0]); } };
  const pair = (K, f, s, y0, y1, z0, z1) => { const m = (z0 + z1) / 2; K.front(f, s, y0, y1, z0, m + 0.004); K.front(f, s, y0, y1, m - 0.004, z1); };
  const glazed = (K, f, s, y0, y1, z0, z1, st = 2 * IN) => {       // a glazed door: its frame, reveal and the bead round the glass
    const n = [s, 0, 0], q = (d, a0, a1, b0, b1, k = 1) => K.patch([f - s * d, a0, b0], [0, a1 - a0, 0], [0, 0, b1 - b0], n, 1, 1, () => k), G = 0.011;
    for (const r of [[y0, y0 + 2 * G, z0, z1], [y1 - 2 * G, y1, z0, z1], [y0, y1, z0, z0 + 2 * G], [y0, y1, z1 - 2 * G, z1]]) q(0.004, ...r, 0.42);
    y0 += G; y1 -= G; z0 += G; z1 -= G;
    for (const r of [[y0, y0 + st, z0, z1], [y1 - st, y1, z0, z1], [y0 + st, y1 - st, z0, z0 + st], [y0 + st, y1 - st, z1 - st, z1]]) q(-0.003, ...r);
    const a = [y0 + st, y1 - st, z0 + st, z1 - st], t = 0.02;
    for (const r of [[a[0], a[0] + t, a[2], a[3]], [a[1] - t, a[1], a[2], a[3]], [a[0], a[1], a[2], a[2] + t], [a[0], a[1], a[3] - t, a[3]]]) q(0.006, ...r, 0.74);
    return a; };
  const toe = (K, f, s, z0, z1) => {                               // square feet and an apron arched between them
    const ft = 0.24, a = z0 + ft, b = z1 - ft, N = 26, R = 0.15, y = z => { const d = Math.min(z - a, b - z); return d >= R ? 0.2 : 0.05 + 0.15 * Math.sqrt(Math.max(0, 1 - (1 - d / R) ** 2)); };
    for (const [p, q] of [[z0, a], [b, z1]]) K.patch([f, 0, p], [0, 0.34, 0], [0, 0, q - p], [s, 0, 0]);
    const cut = [...Array(9).keys()].map(i => a + R * (1 - Math.cos(i / 8 * Math.PI / 2))), all = [...cut, ...cut.map(z => a + b - z).reverse()];
    for (let i = 0; i < all.length - 1; i++) { const p = all[i], q = all[i + 1], h = y((p + q) / 2); if (q - p < 1e-4) continue; K.patch([f, h, p], [0, 0.34 - h, 0], [0, 0, q - p], [s, 0, 0]); }
    K.patch([f - s * 0.3, 0, z0], [0, 0.34, 0], [0, 0, z1 - z0], [s, 0, 0], 1, 1, () => 0.22); };

  // ---- the range wall, facing -x ------------------------------------------------------------------------------------
  const { W, TWR, UP, HOOD, LIP, z: Z } = RW, i1 = 1 * IN, HI = TOP - CR;
  for (const [a, b, side] of [[Z[0], Z[1], 1], [Z[4], Z[5], -1]]) {   // refrigerator and freezer columns, cupboards over them
    const o = [a + i1, b - i1]; C.front(TWR, -1, 0.39, 6.99, ...o); pair(C, TWR, -1, 7.07, 10.285, ...o);
    frame(C, TWR, -1, 0.34, HI + 0.02, a, b, [[0.39, 6.99, ...o], [7.07, 10.285, ...o]]); toe(C, TWR, -1, a, b);
    for (const [z, n] of [[a, -1], [b, 1]]) C.patch([TWR, 0, z], [W - TWR, 0, 0], [0, HI + 0.02, 0], [0, 0, n]);
    const m = (a + b) / 2; for (const d of [-0.1, 0.1]) brass.put(lilianKnob(), [TWR - 0.003, 7.25, m + d], '-x');
    brass.put(lilianPull(18 * IN), [TWR - 0.003, 2.97, side > 0 ? o[1] - 0.12 : o[0] + 0.12], '-x', true);
  }
  for (const [a, b] of [[Z[1], Z[2]], [Z[3], Z[4]]]) {              // 14 in uppers with reeded glass over, drawers under
    const o = [a + i1, b - i1], m = (a + b) / 2; pair(C, UP, -1, 4.75, 8.66, ...o);
    for (const [p, q] of [[o[0], m + 0.004], [m - 0.004, o[1]]]) { const h = glazed(C, UP, -1, 8.74, 10.285, p, q); GLASS.push({ face: '-x', at: UP + 0.012, u0: h[2], u1: h[3], y0: h[0], y1: h[1] }); }
    frame(C, UP, -1, 4.667, HI + 0.02, a, b, [[4.75, 8.66, ...o], [8.74, 10.285, ...o]]);
    for (const [z, n] of [[a, -1], [b, 1]]) C.patch([UP, 4.667, z], [W - UP, 0, 0], [0, HI - 4.647, 0], [0, 0, n]);
    C.patch([UP, 4.667, a], [W - UP, 0, 0], [0, 0, b - a], [0, -1, 0]);
    for (const d of [-0.1, 0.1]) { brass.put(lilianKnob(), [UP - 0.003, 4.94, m + d], '-x'); brass.put(lilianKnob(), [UP - 0.003, 8.87, m + d], '-x'); }
    const dr = [[0.41, 1.25], [1.33, 2.17], [2.25, 2.84]];
    for (const [p, q] of dr) { C.front(TWR, -1, p, q, ...o, q - p < 0.7 ? 1.6 * IN : 2 * IN); brass.put(lilianPull(8 * IN), [TWR + (q - p < 0.7 ? 0.03 : 0.033), (p + q) / 2, m], '-x'); }
    frame(C, TWR, -1, 0.34, 2.93, a, b, dr.map(d => [...d, ...o])); toe(C, TWR, -1, a, b);
    for (const [z, n] of [[a, -1], [b, 1]]) C.patch([TWR, 0, z], [W - TWR, 0, 0], [0, 2.93, 0], [0, 0, n]);
  }
  // the hood, painted like the cabinets (owner, 24 Dec 2026): plumb, then a cove out to the reeded band (sheet 8's section)
  { const [a, b] = [Z[2], Z[3]], y0 = 5.45, yb = 6.167, yc = 6.833, P = [[HOOD, HI + 0.02], [HOOD, yc]], A = 62.7 * Math.PI / 180;
    for (let i = 1; i <= 12; i++) { const t = A * i / 12; P.push([HOOD - (HOOD - LIP) * (1 - Math.cos(t)) / (1 - Math.cos(A)), yc - (yc - yb) * Math.sin(t) / Math.sin(A)]); }
    // one paint all over, so the form is drawn by shade: a soft shadow under the crown, the cove dark where it turns out and light at
    // its lip, the returns in shade, and a fine line down each front edge and under the cove
    const side = () => 0.87, soft = (x, y) => y >= yc ? 1 - 0.12 * Math.max(0, 1 - (HI - y) / 0.6) - 0.1 * Math.max(0, 1 - (y - yc) / 0.7) : 0.9 + 0.17 * ((yc - y) / (yc - yb)) ** 1.5;
    for (const z of [a, b - 0.014]) H.patch([HOOD - 0.002, yc, z], [0, HI - yc, 0], [0, 0, 0.014], [-1, 0, 0], 1, 1, () => 0.76);
    H.patch([LIP - 0.002, yb - 0.012, a], [0, 0.012, 0], [0, 0, b - a], [-1, 0, 0], 1, 1, () => 0.7);
    for (let i = 0; i < P.length - 1; i++) { const [p, q] = [P[i], P[i + 1]], n = [-(p[1] - q[1]), p[0] - q[0], 0];
      H.patch([q[0], q[1], a], [p[0] - q[0], p[1] - q[1], 0], [0, 0, b - a], n, 6, 1, soft);
      for (const [z, s] of [[a, -1], [b, 1]]) { H.patch([p[0], q[1], z], [W - p[0], 0, 0], [0, p[1] - q[1], 0], [0, 0, s], 1, 1, side); if (p[0] - q[0] > 1e-5) H.patch([q[0], q[1], z], [p[0] - q[0], 0, 0], [0, (p[1] - q[1]) / 2, 0], [0, 0, s], 1, 1, side); } }
    for (const [z, s] of [[a, -1], [b, 1]]) H.patch([LIP, y0, z], [W - LIP, 0, 0], [0, yb - y0, 0], [0, 0, s], 1, 1, side);
    const n = 37, w = (b - a) / n, r = w * 0.44, m = 0.05, X = LIP + 0.03;
    H.patch([X, y0 + m, a], [0, yb - y0 - 2 * m, 0], [0, 0, b - a], [-1, 0, 0], 1, 1, () => 0.55);
    for (const y of [y0, yb - m]) { H.patch([LIP, y, a], [0, m, 0], [0, 0, b - a], [-1, 0, 0]); H.patch([LIP, y === y0 ? y + m : y, a], [0.03, 0, 0], [0, 0, b - a], [0, y === y0 ? 1 : -1, 0]); }
    for (let i = 0; i < n; i++) { const c = a + w * (i + 0.5), K = 6;   // half-round reeds, lighter where they turn to the room
      for (let k = 0; k < K; k++) { const t0 = Math.PI * k / K, t1 = Math.PI * (k + 1) / K, p = [X - 0.034 * Math.sin(t0), c - r * Math.cos(t0)], q = [X - 0.034 * Math.sin(t1), c - r * Math.cos(t1)], tm = (t0 + t1) / 2;
        H.patch([p[0], y0 + m, p[1]], [0, yb - y0 - 2 * m, 0], [q[0] - p[0], 0, q[1] - p[1]], [-Math.sin(tm), 0, -Math.cos(tm)], 1, 1, () => 0.62 + 0.42 * Math.sin(tm) - 0.06 * Math.cos(tm)); } }
    H.patch([LIP, y0, a], [W - LIP, 0, 0], [0, 0, b - a], [0, -1, 0]);
    H.patch([LIP + 0.3, y0 - 0.004, a + 0.5], [1.35, 0, 0], [0, 0, b - a - 1], [0, -1, 0], 1, 1, () => 0.28);   // the liner
  }
  const run = (path, out) => C.moulding(CROWN, HI, path, out), cap = (x0, x1, z0, z1) => C.patch([x0, TOP, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], [0, 1, 0]);
  const L = [-1, 0], P1 = [0, 1], M1 = [0, -1];
  run([[W, Z[0]], [TWR, Z[0]], [TWR, Z[1]], [UP, Z[1]], [UP, Z[2]], [HOOD, Z[2]], [HOOD, Z[3]], [UP, Z[3]], [UP, Z[4]], [TWR, Z[4]], [TWR, Z[5]], [W, Z[5]]], [M1, L, P1, L, M1, L, P1, L, M1, L, P1]);
  for (const [x, i] of [[TWR, 0], [UP, 1], [HOOD, 2], [UP, 3], [TWR, 4]]) cap(x, W, Z[i], Z[i + 1]);

  // ---- the window wall, facing +z: the two 18 in towers (drawn in a frame turned a quarter: its z is -x) --------------
  const { B, F, x: X } = SW;
  for (const [a, b, s] of [[X[0], X[1], 1], [X[2], X[3], -1]]) {
    const u0 = -b, u1 = -a, o = [u0 + i1, u1 - i1], m = (u0 + u1) / 2; pair(S, F, 1, 3.1, 8.03, ...o);
    for (const [p, q] of [[o[0], m + 0.004], [m - 0.004, o[1]]]) { const h = glazed(S, F, 1, 8.19, 10.285, p, q); GLASS.push({ face: 'z', at: F - 0.012, u0: -h[3], u1: -h[2], y0: h[0], y1: h[1] }); }
    frame(S, F, 1, 3.05, HI + 0.02, u0, u1, [[3.1, 8.03, ...o], [8.19, 10.285, ...o]]);
    const f = s > 0 ? b : a, z0 = B + 0.01, z1 = F - 0.01;         // the side toward the window is panelled to match
    frame(C, f, s, 3.05, HI + 0.02, B, F, [[3.1, 8.03, z0, z1], [8.19, 10.285, z0, z1]]); C.front(f, s, 3.1, 8.03, z0, z1); C.front(f, s, 8.19, 10.285, z0, z1);
    C.patch([s > 0 ? a : b, 3.05, B], [0, HI - 3.03, 0], [0, 0, F - B], [-s, 0, 0]);
    const xm = -m; for (const d of [-0.0725, 0.0725]) brass.put(cremone(3.22, 7.9, 5.35), [xm + d, 0, F + 0.003], '+z');
    for (const d of [-0.1, 0.1]) brass.put(lilianKnob(), [xm + d, 8.32, F + 0.003], '+z');
  }
  run([[X[0], F], [X[1], F], [X[1], B], [X[2], B], [X[2], F], [X[3], F]], [P1, [1, 0], P1, L, P1]);
  cap(X[0], X[1], B, F); cap(X[2], X[3], B, F);
  // the oak bases' hardware
  const O = -40.73;
  for (const xm of [22.755, 32.175]) for (const [y, d] of [[0.861, 0.03], [1.755, 0.03], [2.51, 0.03]]) brass.put(lilianPull(8 * IN), [xm, y, O - d], '+z');
  for (const xm of [24.97, 29.96]) brass.put(lilianPull(18 * IN), [xm, 2.66, O], '+z');
  for (const x of [27.318, 27.613]) brass.put(lilianKnob(), [x, 1.9, O], '+z');

  // ---- polished nickel: the bridge faucet and spray, the pot filler ---------------------------------------------------
  const turn = (list, x, z) => list.map(q => { q.rotateY(-Math.PI / 2); q.translate(x, 3.052, z); return q; });
  nickel.add(turn(perrinBridge(8 * IN), 27.465, -42.47)); nickel.add(turn(perrinSpray(), 28.3, -42.47));
  nickel.add([new THREE.TorusGeometry(0.13, 0.016, 8, 28).rotateX(Math.PI / 2).translate(27.465, 2.342, -41.45), new THREE.CylinderGeometry(0.125, 0.125, 0.012, 28).translate(27.465, 2.338, -41.45)]);
  { const x = 33.375, y = 4.5, z = -28.9, tube = (pts, r, n = 20) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'catmullrom', 0.1), n, r, 12);
    const lat = (P, at, seg = 20) => { const q = new THREE.LatheGeometry(P.map(p => new THREE.Vector2(...p)), seg); q.translate(...at); return q; };
    nickel.put([turned([[0.115, 0], [0.115, 0.012], [0.095, 0.03], [0.05, 0.045], [0.036, 0.07], [0.036, 0.2], [0, 0.2]], 24)], [x, y, z], '-x');
    const joint = [[0, -0.075], [0.028, -0.075], [0.04, -0.06], [0.04, 0.06], [0.028, 0.075], [0.014, 0.085], [0, 0.088]];
    const X0 = x - 0.21, X1 = x - 0.3, E = z + 0.98, T = z - 0.32, up = y + 0.2;
    nickel.add([lat(joint, [X0, y, z]), tube([[X0, y, z], [X0, y + 0.1, z], [X0, up - 0.02, z], [X0, up, z + 0.03], [X0, up, z + 0.2], [X0, up, E]], 0.023, 30), lat(joint, [X0 - 0.03, up, E]), lat(joint, [X0 - 0.03, up + 0.12, E], 16),
      tube([[X1 + 0.06, up + 0.13, E], [X1, up + 0.13, E - 0.08], [X1, up + 0.13, T + 0.1], [X1, up + 0.13, T]], 0.023, 24), lat(joint, [X1, up + 0.13, T]),
      tube([[X1, up + 0.13, T], [X1, up + 0.13, T - 0.13], [X1, up + 0.1, T - 0.2], [X1, up - 0.12, T - 0.21]], 0.023, 20), lat([[0, -0.03], [0.03, -0.03], [0.032, 0.02], [0.026, 0.03]], [X1, up - 0.13, T - 0.21])]);
    for (const [px, py, pz] of [[X0, y - 0.01, z], [X1, up + 0.13, T]])          // the lever valves
      nickel.add([lat([[0, 0], [0.02, 0], [0.026, 0.02], [0.016, 0.03], [0, 0.03]], [px, py - 0.11, pz]), tube([[px - 0.03, py, pz], [px - 0.09, py, pz], [px - 0.13, py + 0.03, pz], [px - 0.16, py + 0.11, pz]], 0.013, 12), new THREE.SphereGeometry(0.021, 12, 8).translate(px - 0.16, py + 0.115, pz)]); }

  g.add(stoneTop(clip, stoneMap));
  const sm = S.mesh(paint, clip, 'KitchenTowers'); sm.geometry.rotateY(-Math.PI / 2);
  g.add(C.mesh(paint, clip, 'KitchenPaint'), sm, H.mesh(paint, clip, 'KitchenHood'), brass.mesh(polished(BRASS, clip)), nickel.mesh(polished(NICKEL, clip)));
  return g;
}

// the window wall's counter with its apron sink: one sheet, the veining running over the edge and down the apron
function stoneTop(clip, map) {
  const X0 = 21.48, X1 = 33.45, Z0 = -42.74, Z1 = -40.645, Y = 3.052, E = 2.92, A0 = 26.215, A1 = 28.715, AY = 2.235, FL = 2.33, bx = [26.31, 28.62], bz = [-42.21, -40.74], T = 2 / 0.3048, R = 0.022;
  const pos = [], uv = [], col = [], quad = (P, U, k) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...P[i]); uv.push(U[i][0] / T, U[i][1] / T); const c = Array.isArray(k) ? k[i] : k; col.push(c, c, c); } };
  const sh = new THREE.Shape([[X0, -Z0], [X1, -Z0], [X1, -(Z1 - R)], [X0, -(Z1 - R)]].map(p => new THREE.Vector2(...p))), cx = (bx[0] + bx[1]) / 2, cz = (bz[0] + bz[1]) / 2, rim = roundRect(bx[1] - bx[0], bz[1] - bz[0], 0.07, 5).map(([a, b]) => [cx + a, cz + b]);
  sh.holes.push(new THREE.Path(rim.map(([a, b]) => new THREE.Vector2(a, -b))));
  { const f = new THREE.ShapeGeometry(sh).toNonIndexed(), P = f.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = -P.getY(i); pos.push(x, Y, z); uv.push(x / T, z / T); const k = z < -42.7 ? 0.95 : 1; col.push(k, k, k); } }
  // the front: an eased edge, then plumb - full width to the counter's underside, on down at the apron
  const face = (a, b, y0) => { const P = []; for (let i = 0; i <= 4; i++) { const t = i / 4 * Math.PI / 2; P.push([Y - R + R * Math.cos(t), Z1 - R + R * Math.sin(t), 1 - 0.1 * i / 4]); } P.push([y0, Z1, 0.86]);
    let s = Z1 - R; for (let i = 0; i < P.length - 1; i++) { const [p, q] = [P[i], P[i + 1]], d = Math.hypot(p[0] - q[0], p[1] - q[1]);
      quad([[a, q[0], q[1]], [b, q[0], q[1]], [b, p[0], p[1]], [a, p[0], p[1]]], [[a, s + d], [b, s + d], [b, s], [a, s]], [q[2], q[2], p[2], p[2]]); s += d; } };
  face(X0, A0, E); face(A0, A1, AY); face(A1, X1, E);
  quad([[X0, E, Z1 - 0.1], [X1, E, Z1 - 0.1], [X1, E, Z1], [X0, E, Z1]], [[X0, 0], [X1, 0], [X1, 0.1], [X0, 0.1]], 0.5);
  quad([[A0, AY, Z1 - 0.12], [A1, AY, Z1 - 0.12], [A1, AY, Z1], [A0, AY, Z1]], [[A0, 0], [A1, 0], [A1, 0.1], [A0, 0.1]], 0.5);
  quad([[A0, AY, Z1 - 0.12], [A0, AY, Z1], [A0, E, Z1], [A0, E, Z1 - 0.12]], [[0, AY], [0.12, AY], [0.12, E], [0, E]], 0.7); quad([[A1, AY, Z1], [A1, AY, Z1 - 0.12], [A1, E, Z1 - 0.12], [A1, E, Z1]], [[0, AY], [0.12, AY], [0.12, E], [0, E]], 0.7);
  let s = 0; for (let i = 0; i < rim.length; i++) { const p = rim[i], q = rim[(i + 1) % rim.length], d = Math.hypot(q[0] - p[0], q[1] - p[1]), k = 0.8 + 0.06 * (p[1] < cz ? 1 : -1);   // the bowl
    quad([[p[0], FL, p[1]], [q[0], FL, q[1]], [q[0], Y, q[1]], [p[0], Y, p[1]]], [[s, FL], [s + d, FL], [s + d, Y], [s, Y]], [k * 0.86, k * 0.86, k, k]); s += d; }
  quad([[bx[0], FL, bz[1]], [bx[1], FL, bz[1]], [bx[1], FL, bz[0]], [bx[0], FL, bz[0]]], [[bx[0], bz[1]], [bx[1], bz[1]], [bx[1], bz[0]], [bx[0], bz[0]]], 0.82);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ name: 'KitchenStone', map, color: new THREE.Color(1.0, 0.985, 0.955), vertexColors: true, side: THREE.DoubleSide, clippingPlanes: [clip] })); o.name = 'KitchenStone'; return o;
}
