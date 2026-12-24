import * as THREE from 'three';
import { IN, photoTex, reliefMap, sheenFabric } from './common.js';

// Rothler dining chair (Four Hands 242649-001; owner, 24 Dec 2026, for the dining room), in Tan Ash, the seat alone
// reupholstered in the owner's blue floral linen (same day; tools/make_seat_print.py), the corded back as it came, from the maker's front, side and back photos and its own swatches (tools/make_rothler.py). An ash frame: back
// posts that sweep from the feet through a knee at the seat and lean back into a mitred, softly rounded top rail, and
// square-shouldered front legs let into the seat's corners. A thick tight seat rolls over all its edges. The back is twisted
// paper cord, wrapped rather than caned: upright cords round both rails with a wide band running rail to rail over the
// middle, and level cords either side of it in a flat loop, all 0.165 in apart. 20.5"W x 24"D x 35"H; seat 20.5"H.
const CORD = 0.165 * IN;                                  // one cord to the next
let M = null;
function mats() {
  if (M) return M;
  const n = (u, k) => ({ normalMap: reliefMap(`data/design/rothler_${u}_n.jpg`), normalScale: new THREE.Vector2(k, k) });
  M = {
    cord: new THREE.MeshStandardMaterial({ map: photoTex('data/design/rothler_cord.jpg'), color: '#ffffff', roughness: 0.88, ...n('cord', 0.9) }),
    ash: new THREE.MeshPhysicalMaterial({ map: photoTex('data/design/rothler_ash.jpg'), color: new THREE.Color(1.3, 1.3, 1.32), roughness: 0.5, clearcoat: 0.12, clearcoatRoughness: 0.45, ...n('ash', 0.5) }),
    cloth: sheenFabric(photoTex('data/design/seat_print.jpg'), new THREE.Color(0.6, 0.645, 0.7), 0.6, 'data/design/seat_print_n.jpg'),
  };
  M.cloth.sheen = 0.25; M.cloth.sheenColor.set('#9fb0b8');   // a flat printed linen: little bloom, so the slate blue stays deep
  return M;
}
const lerpT = (T, v) => {                                 // a smooth curve through [[at, value], ...]
  let i = 0; while (i < T.length - 2 && v > T[i + 1][0]) i++;
  const s = k => { const a = T[Math.max(0, k - 1)], b = T[Math.min(T.length - 1, k + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); };
  const [x0, y0] = T[i], [x1, y1] = T[i + 1], h = x1 - x0, t = Math.max(0, Math.min(1, (v - x0) / h)), t2 = t * t, t3 = t2 * t;
  return y0 * (2 * t3 - 3 * t2 + 1) + s(i) * h * (t3 - 2 * t2 + t) + y1 * (3 * t2 - 2 * t3) + s(i + 1) * h * (t3 - t2);
};
// the back posts, read off the side view (inches): height -> depth of the centre line, thickness front to back, width
const POST_Z = [[0.3, -10.45], [8, -9.1], [16.7, -7.7], [20, -7.95], [23.4, -8.75], [28, -9.75], [34.3, -11.05]];
const POST_D = [[0.3, 0.95], [8, 1.4], [16.7, 1.85], [20, 1.75], [24, 1.7], [29, 1.5], [34.3, 1.3]];
const POST_W = [[0.3, 0.98], [8, 1.35], [16.7, 1.65], [20, 1.5], [26, 1.3], [32, 1.02], [34.3, 1.0]];
const backZ = y => lerpT(POST_Z, y);
const bow = x => -0.55 * Math.max(0, 1 - (x / 8.6) ** 2);  // the rails bow back a little between the posts

// a solid swept along stations { p, o, b, hw, hd }: centre, the two half-axes' directions and sizes (inches); its section is
// a rounded square. Grain runs along it
function sweep(st, { caps = true, seg = 16, pow = 3.4, u0 = 0, v0 = 0 } = {}) {
  const pos = [], uv = [], idx = []; let s = 0;
  const ring = [...Array(seg + 1)].map((_, j) => { const a = (j + 0.5) / seg * Math.PI * 2, c = Math.cos(a), d = Math.sin(a);
    const k = Math.pow(Math.abs(c) ** pow + Math.abs(d) ** pow, -1 / pow); return [c * k, d * k]; });
  st.forEach((q, i) => {
    if (i) s += Math.hypot(...q.p.map((v, k) => v - st[i - 1].p[k]));
    ring.forEach(([c, d], j) => { for (let k = 0; k < 3; k++) pos.push((q.p[k] + q.o[k] * c * q.hw + q.b[k] * d * q.hd) * IN); uv.push(u0 + j / seg * 0.62, v0 + s / 13); });
  });
  const R = seg + 1;
  for (let i = 0; i < st.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * R + j, b = a + R; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  // wind it to face out, then close the normals' seam
  const A = new THREE.Vector3().fromArray(pos, 0), B = new THREE.Vector3().fromArray(pos, 3 * R), C = new THREE.Vector3().fromArray(pos, 3), c0 = new THREE.Vector3(...st[0].p).multiplyScalar(IN);
  if (B.clone().sub(A).cross(C.clone().sub(A)).dot(A.clone().sub(c0)) < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal, n = new THREE.Vector3(), m = new THREE.Vector3();
  for (let i = 0; i < st.length; i++) { const a = i * R, b = a + seg; n.fromBufferAttribute(N, a).add(m.fromBufferAttribute(N, b)).normalize(); N.setXYZ(a, n.x, n.y, n.z); N.setXYZ(b, n.x, n.y, n.z); }
  const out = [g];
  if (caps) for (const e of [0, st.length - 1]) {          // flat ends
    const q = st[e], dir = new THREE.Vector3(...q.p).sub(new THREE.Vector3(...st[e ? e - 1 : 1].p)).normalize(), P = [], U = [], I = [], NN = [];
    const add = (p, c, d) => { P.push(...p); NN.push(dir.x, dir.y, dir.z); U.push(0.3 + c * 0.04, 0.3 + d * 0.04); };
    add(q.p.map(v => v * IN), 0, 0); ring.slice(0, seg).forEach(([c, d]) => add([0, 1, 2].map(k => (q.p[k] + q.o[k] * c * q.hw + q.b[k] * d * q.hd) * IN), c, d));
    const v = i => new THREE.Vector3().fromArray(P, i * 3), flip = v(1).sub(v(0)).cross(v(2).sub(v(0))).dot(dir) < 0;
    for (let j = 0; j < seg; j++) { const a = 1 + j, b = 1 + (j + 1) % seg; I.push(0, flip ? b : a, flip ? a : b); }
    const c = new THREE.BufferGeometry(); c.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); c.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3)); c.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); c.setIndex(I); out.push(c);
  }
  return out;
}

// cords laid side by side over a surface: `at(a, t)` gives the point (inches) and outward normal at `a` across the cords and
// `t` along them. The cords' roundness is in the outline (two faces each); the shading of the round comes from the relief
// map, so it stays quiet at a distance instead of shimmering. `a` runs a0..a1; the outer cords turn under at their edges
function cords(a0, a1, ts, at, v0 = 0) {
  const n = Math.max(1, Math.round((a1 - a0) * IN / CORD)), w = (a1 - a0) / n, rows = [];
  rows.push([a0 + w * 0.02, -0.19]);
  for (let k = 0; k < n; k++) rows.push([a0 + w * k, k ? -0.055 : -0.07], [a0 + w * (k + 0.5), 0.02]);
  rows.push([a1, -0.07], [a1 - w * 0.02, -0.19]);
  const pos = [], nor = [], uv = [], idx = [], T = ts.length, len = [0], mid = (a0 + a1) / 2;
  for (let j = 1; j < T; j++) len.push(len[j - 1] + Math.hypot(...at(mid, ts[j]).p.map((v, k) => v - at(mid, ts[j - 1]).p[k])));
  for (const [a, h] of rows) ts.forEach((t, j) => { const { p, n: N } = at(a, t);
    for (let k = 0; k < 3; k++) pos.push((p[k] + N[k] * h) * IN); nor.push(...N);
    uv.push((a - a0) / w / 16, v0 + len[j] / (32 * 0.165) ); });                  // the tile: 16 cords across, twice that along
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < T - 1; j++) { const q = i * T + j, r = q + T; idx.push(q, r, q + 1, q + 1, r, r + 1); }
  const v = i => new THREE.Vector3().fromArray(pos, i * 3), m = Math.floor(rows.length / 2) * T;
  if (v(m + T).sub(v(m)).cross(v(m + 1).sub(v(m))).dot(new THREE.Vector3().fromArray(nor, m * 3)) < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}

function seat() {
  // plan rings from the underside up and over to the middle: [inset, height, front corner radius, back corner radius]
  const Y0 = 14.75, LEG = 17.3, rings = [[8.5, Y0 + 0.15, 1, 1], [1.2, Y0 + 0.05, 2.6, 1.4], [0.45, Y0 + 0.12, 3.5, 1.7], [0.16, Y0 + 0.5, 3.8, 1.9], [0.04, Y0 + 1.3, 3.8, 1.9], [0, 16.6, 3.8, 1.9], [0.06, LEG - 0.03, 3.8, 1.9],
    [0.08, LEG + 0.03, 1.9, 1.9], [0.24, 17.95, 1.95, 1.95], [0.6, 18.6, 2.1, 2.1], [1.15, 19.2, 2.3, 2.3], [1.9, 19.7, 2.5, 2.5], [2.8, 20.08, 2.6, 2.6], [3.9, 20.34, 2.6, 2.6], [5.3, 20.52, 2.4, 2.4], [7, 20.62, 1.8, 1.8], [8.6, 20.66, 0.8, 0.8], [10.35, 20.67, 0.1, 0.1]];
  const HX = 10.25, ZF = 12, ZB = -8.9, NC = 6, NS = 7, P = [], arcs = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  for (const [d, y, rf, rb] of rings) {
    const hx = Math.max(0.004, HX - d), zf = Math.max(1.553, ZF - d), zb = Math.min(1.547, ZB + d), C = [];
    arcs.forEach(([sx, sz], q) => { const r = Math.min(sz > 0 ? rf : rb, hx * 0.95, (zf - zb) * 0.48), cx = sx * (hx - r), cz = sz > 0 ? zf - r : zb + r, a0 = [0, Math.PI / 2, Math.PI, Math.PI * 1.5][q];
      for (let k = 0; k <= NC; k++) { const a = a0 + Math.PI / 2 * k / NC; C.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); } });
    const ring = [];
    for (let q = 0; q < 4; q++) { for (let k = 0; k <= NC; k++) ring.push(C[q * (NC + 1) + k]);
      const A = C[q * (NC + 1) + NC], B = C[((q + 1) % 4) * (NC + 1)]; for (let k = 1; k < NS; k++) ring.push([A[0] + (B[0] - A[0]) * k / NS, A[1] + (B[1] - A[1]) * k / NS]); }
    for (let [x, z] of ring) {
      const taper = 1 - 0.045 * Math.max(0, Math.min(1, (6 - z) / 14)); x *= taper;                     // a little narrower at the back
      const near = Math.exp(-(((z - backZ(Math.min(y, 20))) / 1.15) ** 4)), lim = 8.75;                     // the cloth tucks in round the posts
      if (Math.abs(x) > lim) x = Math.sign(x) * (Math.abs(x) + (lim - Math.abs(x)) * near);
      P.push(x * IN, y * IN, z * IN);
    }
  }
  const R = 4 * (NC + NS), idx = [];
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < R; j++) { const a = i * R + j, b = i * R + (j + 1) % R; idx.push(a, a + R, b, b, a + R, b + R); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(idx); g.computeVertexNormals();
  g = g.toNonIndexed();                                    // smooth light. One cloth pulled down over every side: the print runs on over
  const p = g.attributes.position, N = g.attributes.normal, uv = new Float32Array(p.count * 2);   // each edge, upright as seen from the front
  const EY = 19.2 * IN, EX = 9.1 * IN, EF = 10.85 * IN, EB = -7.75 * IN, TILE = 24 * IN;          // the ring where top turns to side
  for (let i = 0; i < p.count; i += 3) { let nx = 0, nz = 0, y3 = 0; for (let k = 0; k < 3; k++) { nx += N.getX(i + k); nz += N.getZ(i + k); y3 += p.getY(i + k) / 3; }
    for (let k = i; k < i + 3; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), d = EY - y; let u = x, v = -z;
      if (y3 < EY) { if (Math.abs(nz) >= Math.abs(nx)) v = nz > 0 ? -(EF + d) : -EB + d; else u = Math.sign(nx) * (EX * (1 - 0.045 * Math.max(0, Math.min(1, (6 - z / IN) / 14))) + d); }
      uv[2 * k] = 0.06 + u / TILE; uv[2 * k + 1] = 0.5 + v / TILE; } }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}

function rothler() {
  const g = new THREE.Group(), m = mats();
  const add = (geo, mat) => { for (const q of [].concat(geo)) { const o = new THREE.Mesh(q, mat); o.castShadow = o.receiveShadow = true; g.add(o); } };
  const norm = v => { const l = Math.hypot(...v); return v.map(k => k / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // depth direction square to the back's lean at height y
  const lean = y => { const s = (backZ(y + 0.3) - backZ(y - 0.3)) / 0.6; return norm([0, -s, 1]); };

  // ── the frame: each post with half the top rail, mitred in the corner, in one sweep ──
  const TOPY = 34.32, XP = 9.05, RC = 1.15;                // the rail's centre height, the posts' centre line at the top, the corner's turn
  const xAt = y => 9.68 - lerpT(POST_W, y) / 2 - 0.13 * Math.max(0, (y - 18) / 16);
  for (const sx of [-1, 1]) {
    const pts = [];
    for (const y of [0, 3, 6, 9, 12, 14.5, 16, 17.2, 18.5, 20, 21.7, 23.4, 25.5, 28, 30.5, TOPY - RC]) pts.push([xAt(y), y, lerpT(POST_W, y) / 2, lerpT(POST_D, y) / 2]);
    const X = pts.at(-1)[0];
    for (let k = 1; k <= 7; k++) { const a = k / 7 * Math.PI / 2; pts.push([X - RC + RC * Math.cos(a), TOPY - RC + RC * Math.sin(a), 0.5, 0.64]); }
    for (const x of [6.6, 5]) pts.push([x, TOPY, 0.5, 0.62]);
    const p3 = pts.map(([x, y]) => [sx * x, y, backZ(y) + (y > 24 ? bow(x) * Math.min(1, (y - 24) / 10) : 0)]);
    add(sweep(pts.map((q, i) => { const T = norm([0, 1, 2].map(k => p3[Math.min(i + 1, p3.length - 1)][k] - p3[Math.max(0, i - 1)][k])), L = lean(Math.min(q[1], 33));
      const o = norm(cross(T, L)), b = norm(cross(o, T)); return { p: p3[i], o, b, hw: q[2], hd: q[3] }; }), { u0: sx > 0 ? 0.1 : 0.55, v0: sx > 0 ? 0 : 0.37, pow: 2.9 }), m.ash);
    // front leg: square with eased edges, tapering on the inside, its flat shoulder let into the seat's corner
    const leg = [0, 4, 8, 12, 15, 16.9, 17.18, 17.3].map((y, i, A) => { const w = 1.08 + 0.32 * Math.min(1, y / 15), e = i === A.length - 1 ? 0.07 : i === A.length - 2 ? 0.02 : 0;
      return { p: [sx * (9.86 - w / 2), y, 11.72 - w / 2], o: [1, 0, 0], b: [0, 0, 1], hw: w / 2 - e, hd: w / 2 - e }; });
    add(sweep(leg, { pow: 5, seg: 20, u0: sx > 0 ? 0.3 : 0.75, v0: sx > 0 ? 0.2 : 0.6 }), m.ash);
  }
  // the lower rail, a dowel between the posts
  const LOWY = 23.05, XL = 8.6;
  add(sweep([-XL, -7.5, -6, -3, 0, 3, 6, 7.5, XL].map(x => ({ p: [x, LOWY, backZ(LOWY) + bow(x) * 0.6], o: [0, 1, 0], b: [0, 0, 1], hw: 0.48, hd: 0.5 })), { pow: 2.1, u0: 0.2, v0: 0.1 }), m.ash);

  // ── the cord ──
  const UP = lean(29), U = [0, UP[2], -UP[1]];            // the back's plane: UP out to the front, U up along its lean
  const rail = (y, x) => [x, y, backZ(y) + bow(x) * (y > 30 ? 1 : 0.6)];
  // upright cords wrapped round one rail
  const wrapR = 0.7, loop = 9, tw = [...Array(loop + 1)].map((_, k) => k / loop);
  const round = (y, r) => (x, t) => { const a = t * Math.PI * 2 + Math.PI / 2, c = Math.cos(a), s = Math.sin(a), n = [0, 1, 2].map(k => U[k] * s + UP[k] * c), p = rail(y, x); return { p: p.map((v, k) => v + n[k] * r), n }; };
  const BAND = 3.05, WR = 6.45;
  for (const [y, v] of [[TOPY, 0], [LOWY, 0.4]]) for (const [a, b] of [[-WR, -BAND], [BAND, WR]]) add(cords(a, b, tw, round(y, wrapR), v), m.cord);
  // the band: up the front, over the top rail, down the back and under the lower one
  const arc = 5, tb = [];
  for (let k = 0; k <= arc; k++) tb.push([TOPY, k / arc * Math.PI]);                       // front to back over the top
  for (let k = 0; k <= arc; k++) tb.push([LOWY, Math.PI + k / arc * Math.PI]);             // back to front underneath
  tb.push([TOPY, Math.PI * 2]);
  add(cords(-BAND, BAND, tb.map((_, i) => i), (x, i) => { const [y, a] = tb[i], c = Math.cos(a), s = Math.sin(a), n = [0, 1, 2].map(k => U[k] * s + UP[k] * c), r = 0.86 - 0.12 * Math.abs(s); return { p: rail(y, x).map((v, k) => v + n[k] * r), n }; }, 0.15), m.cord);
  // the level cords either side: a flat loop round the outer edge, running in under the band front and back
  const HT = 0.74, XO = 7.62, tl = [[2.7, 1], [XO - 0.55, 1]];
  const Y0 = LOWY + 0.1, Y1 = TOPY - 0.38, onBack = (y, x) => { const f = (y - LOWY) / (TOPY - LOWY), A = rail(LOWY, x), B = rail(TOPY, x); return A.map((v, k) => v + (B[k] - v) * f); };
  const ends = [Math.PI * 0.5];
  for (const sx of [-1, 1]) {
    const path = [...tl.map(([x]) => ({ x, w: HT, n: [0, 1] })), { x: XO - 0.24, w: HT * 0.86, n: [0.6, 0.8] }, ...ends.map(a => ({ x: XO - 0.3 + 0.3 * Math.sin(a), w: HT * 0.8 * Math.cos(a), n: [Math.sin(a), Math.cos(a)] })), { x: XO - 0.24, w: -HT * 0.86, n: [0.6, -0.8] }, ...tl.slice().reverse().map(([x]) => ({ x, w: -HT, n: [0, -1] }))];
    add(cords(Y0, Y1, path.map((_, i) => i), (y, i) => { const q = path[i], c = onBack(y, sx * q.x), n = norm([sx * q.n[0], UP[1] * q.n[1], UP[2] * q.n[1]]); return { p: c.map((v, k) => v + UP[k] * q.w), n }; }, sx > 0 ? 0.55 : 0.8), m.cord);
  }
  add(seat(), m.cloth);
  return g;
}

export default rothler;
