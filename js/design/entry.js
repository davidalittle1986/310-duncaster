// The front of the house as the designer draws it (owner, 24 Dec 2026; Katie Hilburn Homes presentation p.4 and p.7, the
// architect's elevations): the cast stone entry surround with its barrel vault, the brick pier it needs on the right, the
// 310 plaque under the right lantern, and the herringbone wood garage door. World feet; plain geometry data, so that the
// yard's stone, the walls' brick and so on can take each part into a draw they already make.
import * as THREE from 'three';

export const ENTRY = {
  CX: 19.935, W: 8.51, OW: 5.84, SPRING: 7.25, CROWN: 10.17,         // the surround: centre, width, opening, 7'-3" to 10'-2"
  ZF: 0.13, OUT: 0.13, TOP: 12.33, BASE: -0.06,                      // the brick's face, how proud the stone stands, its head
  PIER: 26.35,                                                       // the pier's right corner, 2 ft or so past the stone (plan)
};

const buf = () => ({ p: [], n: [], u: [], c: [] });
export function toGeometry(b) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); return g;
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function tri(b, V, N, UV, C) {                                       // one triangle wound to face its normals
  const f = dot(cross(sub(V[1], V[0]), sub(V[2], V[0])), N[0]) < 0 ? [0, 2, 1] : [0, 1, 2];
  for (const k of f) { b.p.push(...V[k]); b.n.push(...N[k]); b.u.push(...UV[k]); b.c.push(...C[k]); }
}
function quad(b, V, n, uv, col) {
  const N = Array.isArray(n[0]) ? n : [n, n, n, n], UV = V.map((v, k) => (typeof uv === 'function' ? uv(v) : uv[k])), C = Array.isArray(col[0]) ? col : [col, col, col, col];
  for (const t of [[0, 1, 2], [0, 2, 3]]) tri(b, t.map(k => V[k]), t.map(k => N[k]), t.map(k => UV[k]), t.map(k => C[k]));
}

// the cast stone: 'Texas limestone', smooth, in big pieces with fine joints, under a two-step cornice; the porch's vault
export function castStone() {
  const b = buf(), { CX, W, OW, SPRING, CROWN, ZF, OUT, TOP, BASE } = ENTRY, X0 = CX - W / 2, X1 = CX + W / 2, R = OW / 2, a0 = CX - R, a1 = CX + R, F = ZF + OUT, H = CROWN - SPRING;
  const T = k => [1.2 * k, 1.19 * k, 1.16 * k], uvZ = v => [v[0] / 3, v[1] / 3], uvX = v => [v[2] / 3, v[1] / 3], uvY = v => [v[0] / 3, v[2] / 3], N = 40;
  const arch = [...Array(N + 1)].map((_, i) => { const t = Math.PI * i / N; return [CX - R * Math.cos(t), SPRING + H * Math.sin(t)]; });   // left springing over to right
  const Z = [0, 0, 1], e = 0.028;                                    // e: the arris, eased
  // the face: the two legs, then the head in strips over the arch. Each stone a shade of its own
  const JY = [3.42, 7.18, 10.96], tone = (x, y) => { const k = (x < CX ? 0 : 1) + 2 * JY.filter(j => y > j).length; return T([1, 0.985, 0.975, 1, 0.99, 0.98, 1, 0.985][k]); };
  const face = (x0, x1, y0, y1) => { const ys = [y0, ...JY.filter(j => j > y0 + 0.01 && j < y1 - 0.01), y1]; for (let i = 0; i < ys.length - 1; i++) quad(b, [[x0, ys[i], F], [x1, ys[i], F], [x1, ys[i + 1], F], [x0, ys[i + 1], F]], Z, uvZ, tone((x0 + x1) / 2, (ys[i] + ys[i + 1]) / 2)); };
  face(X0 + e, a0 - e, BASE, SPRING); face(a1 + e, X1 - e, BASE, SPRING);
  face(X0 + e, a0 - e, SPRING, TOP); face(a1 + e, X1 - e, SPRING, TOP);
  const ring = arch.map(([x, y]) => { const nx = (x - CX) / R, ny = (y - SPRING) / H, l = Math.hypot(nx, ny); return [x + nx / l * e, y + ny / l * e]; });
  ring[0][1] = ring[N][1] = SPRING;
  for (let i = 0; i < N; i++) { const [xa, ya] = ring[i], [xb, yb] = ring[i + 1], x = (xa + xb) / 2;
    quad(b, [[xa, ya, F], [xb, yb, F], [xb, JY[2], F], [xa, JY[2], F]], Z, uvZ, tone(x, 9)); quad(b, [[xa, JY[2], F], [xb, JY[2], F], [xb, TOP, F], [xa, TOP, F]], Z, uvZ, tone(x, 11.5)); }
  // the eased arrises, the sides back to the brick, and the opening's reveals back into the porch
  const ZB = ZF - 0.5, s7 = Math.SQRT1_2;
  for (const [x, s] of [[X0, -1], [X1, 1]]) {
    quad(b, [[x, BASE, F - e], [x - s * e, BASE, F], [x - s * e, TOP, F], [x, TOP, F - e]], [s * s7, 0, s7], uvZ, T(0.97));
    quad(b, [[x, BASE, ZF - 0.02], [x, BASE, F - e], [x, TOP, F - e], [x, TOP, ZF - 0.02]], [s, 0, 0], uvX, T(0.86)); }
  for (const [x, s] of [[a0, 1], [a1, -1]]) {
    quad(b, [[x, BASE, F - e], [x - s * e, BASE, F], [x - s * e, SPRING, F], [x, SPRING, F - e]], [s * s7, 0, s7], uvZ, T(0.95));
    quad(b, [[x, BASE, ZB], [x, BASE, F - e], [x, SPRING, F - e], [x, SPRING, ZB]], [s, 0, 0], uvX, [T(0.8), T(0.92), T(0.88), T(0.76)]); }
  for (let i = 0; i < N; i++) { const A = arch[i], B = arch[i + 1], ra = ring[i], rb = ring[i + 1], nn = ([x, y]) => { const nx = -(x - CX) / R, ny = -(y - SPRING) / H, l = Math.hypot(nx, ny); return [nx / l, ny / l, 0]; };
    const na = nn(A), nb = nn(B), up = k => 0.88 - 0.12 * Math.max(0, -k[1]);
    quad(b, [[A[0], A[1], F - e], [B[0], B[1], F - e], [rb[0], rb[1], F], [ra[0], ra[1], F]], [na, nb, nb, na].map(k => [k[0] * s7, k[1] * s7, s7]), uvZ, T(0.95));
    quad(b, [[A[0], A[1], ZB], [B[0], B[1], ZB], [B[0], B[1], F - e], [A[0], A[1], F - e]], [na, nb, nb, na], [[ZB / 3, i / N * 3], [ZB / 3, (i + 1) / N * 3], [F / 3, (i + 1) / N * 3], [F / 3, i / N * 3]], [T(up(na) * 0.9), T(up(nb) * 0.9), T(up(nb)), T(up(na))]); }
  // joints: 3/16 in, a line of shade with a lit lower lip
  const jt = (x0, x1, y0, y1) => quad(b, [[x0, y0, F + 0.004], [x1, y0, F + 0.004], [x1, y1, F + 0.004], [x0, y1, F + 0.004]], Z, uvZ, T(0.5)), g = 0.011;
  for (const y of JY.slice(0, 2)) { jt(X0 + 0.01, a0 - 0.01, y - g, y + g); jt(a1 + 0.01, X1 - 0.01, y - g, y + g); }
  jt(X0 + 0.01, X1 - 0.01, JY[2] - g, JY[2] + g); jt(CX - g, CX + g, CROWN + e, TOP);
  // the cornice: two square steps with a small cove's shade under each, returned at the ends; and the head's back and top
  const step = (y0, y1, d) => { const x0 = X0 - d, x1 = X1 + d, z = F + d, zb = ZF - 0.35;
    quad(b, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], Z, uvZ, T(1.02));
    quad(b, [[x0, y0, zb], [x1, y0, zb], [x1, y0, z], [x0, y0, z]], [0, -1, 0], uvY, T(0.55)); quad(b, [[x0, y1, zb], [x1, y1, zb], [x1, y1, z], [x0, y1, z]], [0, 1, 0], uvY, T(1.0));
    for (const [x, s] of [[x0, -1], [x1, 1]]) quad(b, [[x, y0, zb], [x, y0, z], [x, y1, z], [x, y1, zb]], [s, 0, 0], uvX, T(0.86));
    quad(b, [[x0, y0, zb], [x1, y0, zb], [x1, y1, zb], [x0, y1, zb]], [0, 0, -1], uvZ, T(0.9));
    quad(b, [[X0, y0 - 0.1, F + 0.003], [X1, y0 - 0.1, F + 0.003], [X1, y0, F + 0.003], [X0, y0, F + 0.003]], Z, uvZ, [T(0.97), T(0.97), T(0.72), T(0.72)]); };
  step(TOP, TOP + 0.33, 0.085); step(TOP + 0.33, TOP + 0.67, 0.17);
  quad(b, [[X0, 11.0, ZF - 0.35], [X1, 11.0, ZF - 0.35], [X1, TOP, ZF - 0.35], [X0, TOP, ZF - 0.35]], [0, 0, -1], uvZ, T(0.9));
  for (const [x, s] of [[X0, -1], [X1, 1]]) quad(b, [[x, 11.0, ZF - 0.35], [x, 11.0, ZF], [x, TOP, ZF], [x, TOP, ZF - 0.35]], [s, 0, 0], uvX, T(0.86));
  // the barrel vault over the porch, one-sided so the overview still looks straight down on to the door
  const px0 = 16.9, px1 = 22.84, pc = (px0 + px1) / 2, pr = (px1 - px0) / 2, top = 9.94, pz0 = -5.78;
  for (let i = 0; i < 32; i++) { const P = k => { const t = Math.PI * k / 32; return [pc - pr * Math.cos(t), SPRING + (top - SPRING) * Math.sin(t), [Math.cos(t), -Math.sin(t), 0]]; }, A = P(i), B = P(i + 1);
    const k = q => 0.9 - 0.1 * (q[1] - SPRING) / (top - SPRING);
    quad(b, [[A[0], A[1], pz0], [B[0], B[1], pz0], [B[0], B[1], ZB], [A[0], A[1], ZB]], [A[2], B[2], B[2], A[2]], [[pz0 / 3, i / 32 * 3], [pz0 / 3, (i + 1) / 32 * 3], [ZB / 3, (i + 1) / 32 * 3], [ZB / 3, i / 32 * 3]], [T(k(A) * 0.86), T(k(B) * 0.86), T(k(B)), T(k(A))]); }
  // where the opening's soffit meets the vault: a flat ring between their two curves
  for (let i = 0; i < N; i++) { const P = k => { const t = Math.PI * k / N; return [[CX - (R + 0.0) * Math.cos(t), SPRING + H * Math.sin(t)], [pc - pr * Math.cos(t), SPRING + (top - SPRING) * Math.sin(t)]]; }, A = P(i), B = P(i + 1);
    quad(b, [[...A[0], ZB], [...B[0], ZB], [...B[1], ZB], [...A[1], ZB]], Z, uvZ, T(0.8)); }
  // owner, 24 Dec 2026: the inside of the porch is cast stone too - both side walls and the wall round the door - its
  // joints running on from the legs'
  { const wl = px0 + 0.012, wr = px1 - 0.012, zb = pz0 + 0.025, HT = 11.2, ys = [0, ...JY, HT], sh = z => 0.84 + 0.1 * (z - zb) / (ZB - zb), zm = (zb + ZB) / 2;
    for (const [x, s] of [[wl, 1], [wr, -1]]) { for (let i = 0; i < ys.length - 1; i++) for (const [za, zc, k] of [[zb, zm, 0.985], [zm, ZB + 0.01, 1]]) quad(b, [[x, ys[i], za], [x, ys[i], zc], [x, ys[i + 1], zc], [x, ys[i + 1], za]], [s, 0, 0], uvX, [T(sh(za) * k), T(sh(zc) * k), T(sh(zc) * k), T(sh(za) * k)]);
      const j = (y0, y1, za, zc) => quad(b, [[x + s * 0.004, y0, za], [x + s * 0.004, y0, zc], [x + s * 0.004, y1, zc], [x + s * 0.004, y1, za]], [s, 0, 0], uvX, T(0.48));
      for (const y of JY.slice(0, 2)) j(y - g, y + g, zb, ZB); j(0, JY[1], zm - g, zm + g); }
    const dr = 2.05, ds = 7.2, D = [0, 0, 1], tn = T(0.86), col = (xa, xb, ya, yb) => quad(b, [[xa, ya, zb], [xb, yb, zb], [xb, HT, zb], [xa, HT, zb]], D, uvZ, tn);
    col(wl, CX - dr, 0, 0); col(CX + dr, wr, 0, 0);
    for (let i = 0; i < 28; i++) { const P = k => { const t = Math.PI * k / 28; return [CX - dr * Math.cos(t), ds + dr * Math.sin(t)]; }, A = P(i), B = P(i + 1); col(A[0], B[0], A[1], B[1]); }
    for (const y of JY.slice(0, 2)) for (const [xa, xb] of [[wl, CX - dr], [CX + dr, wr]]) quad(b, [[xa, y - g, zb + 0.004], [xb, y - g, zb + 0.004], [xb, y + g, zb + 0.004], [xa, y + g, zb + 0.004]], D, uvZ, T(0.48)); }
  return toGeometry(b);
}

// the garage door, 18 ft x 8 ft in four bays of the swatch's herringbone (data/design/entry_details.jpg), and the plaque
export function doorAndPlaque() {
  const b = buf(), x0 = 49.155, x1 = 66.952, y0 = 0.0, y1 = 8.0, z = -38.98, n = 4, w = (x1 - x0) / n, U = 832 / 1024, V = 1 - 1560 / 2048, m = 1 / 1024;
  for (let i = 0; i < n; i++) { const a = x0 + i * w, uv = [[m, V + m], [U - m, V + m], [U - m, 1 - m], [m, 1 - m]];
    quad(b, [[a, y0, z], [a + w, y0, z], [a + w, y1, z], [a, y1, z]], [0, 0, 1], uv, [[0.9, 0.9, 0.9], [0.9, 0.9, 0.9], [0.82, 0.82, 0.82], [0.82, 0.82, 0.82]]);
    quad(b, [[a, y0, z - 0.15], [a + w, y0, z - 0.15], [a + w, y1, z - 0.15], [a, y1, z - 0.15]], [0, 0, -1], uv, [0.85, 0.85, 0.85]); }
  // the plaque: 14 1/2 x 8 3/4 in, a brass plate 3/8 in thick on the pier's brick, centred under the lantern
  const px = 25.3, py = 4.75, hw = 0.604, hh = 0.366, zf = ENTRY.ZF + 0.05, u1 = 0.5, vt = 1 - 1600 / 2048, vb = 1 - 1910 / 2048, rim = [2 * m, (vt + vb) / 2];
  quad(b, [[px - hw, py - hh, zf], [px + hw, py - hh, zf], [px + hw, py + hh, zf], [px - hw, py + hh, zf]], [0, 0, 1], [[0, vb], [u1, vb], [u1, vt], [0, vt]], [0.78, 0.76, 0.72]);
  const P = [[px - hw, py - hh], [px + hw, py - hh], [px + hw, py + hh], [px - hw, py + hh]], O = [[0, -1, 0], [1, 0, 0], [0, 1, 0], [-1, 0, 0]];
  P.forEach((A, i) => { const B = P[(i + 1) % 4]; quad(b, [[...A, ENTRY.ZF], [...B, ENTRY.ZF], [...B, zf], [...A, zf]], O[i], [rim, rim, rim, rim], O[i][1] > 0 ? [1.05, 1.05, 1.05] : [0.65, 0.65, 0.65]); });
  return toGeometry(b);
}

// ── the walls' brick: 'white slurry on white brick' ──
// the outside faces of the house, taken off the baked white walls and laid in brick over the same baked light. `meshes`:
// [{ mesh, how }], how 'bake' for the walls (their own light), or [x, y, z] of a wall point whose light the piece borrows
const HOUSE = [[-0.05, 0.13], [16.9, 0.13], [16.9, -5.77], [22.84, -5.77], [22.84, -1.58], [40.9, -1.58], [40.9, -5.6], [48.9, -5.6], [48.9, -21.0], [47.87, -21.0], [47.87, -38.76],
  [68.88, -38.76], [68.88, -75.68], [30.97, -75.68], [30.97, -43.42], [20.82, -43.42], [20.82, -40.6], [-0.05, -40.6]];
const inside = (x, z) => { let c = false; for (let i = 0, j = HOUSE.length - 1; i < HOUSE.length; j = i++) { const [xi, zi] = HOUSE[i], [xj, zj] = HOUSE[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
const BU = 12 / 40, BV = 12 / (16 * 8 / 3);                           // the tile: 40 in by 42 2/3 in

export function takeBrick(meshes, openings) {
  const walls = { ...buf(), l: [] }, upper = { ...buf(), l: [] }, faces = [];
  const v = new THREE.Vector3(), a = new THREE.Vector3(), q = new THREE.Vector3(), nn = new THREE.Vector3();
  const lightAt = (x, y, z, n) => {                                    // the bake's uv at a point on a wall already taken
    let best = null, bd = Infinity;
    for (const f of faces) { if (f.n[0] * n[0] + f.n[2] * n[2] < 0.9) continue; const d0 = Math.abs((x - f.P[0][0]) * f.n[0] + (z - f.P[0][2]) * f.n[2]); if (d0 > 0.06) continue;
      const e0 = sub(f.P[1], f.P[0]), e1 = sub(f.P[2], f.P[0]), e2 = sub([x, y, z], f.P[0]), d00 = dot(e0, e0), d01 = dot(e0, e1), d11 = dot(e1, e1), d20 = dot(e2, e0), d21 = dot(e2, e1), den = d00 * d11 - d01 * d01; if (Math.abs(den) < 1e-12) continue;
      let s = (d11 * d20 - d01 * d21) / den, t = (d00 * d21 - d01 * d20) / den; const out = Math.max(0, -s, -t, s + t - 1); if (out >= bd) continue;
      bd = out; if (out > 0) { s = Math.min(1, Math.max(0, s)); t = Math.min(1 - s, Math.max(0, t)); } best = [0, 1].map(k => f.L[0][k] + (f.L[1][k] - f.L[0][k]) * s + (f.L[2][k] - f.L[0][k]) * t); if (!out) break; }
    return best; };
  const uvOf = (p, n) => [(Math.abs(n[0]) > Math.abs(n[2]) ? p[2] : p[0]) * BU, p[1] * BV];
  // the model sets some corner pieces an inch and a half behind the wall's face; brought out to it, so the brick turns the corner clean
  const squareUp = p => { for (let i = 0; i < HOUSE.length; i++) { const [x0, z0] = HOUSE[i], [x1, z1] = HOUSE[(i + 1) % HOUSE.length], k = x0 === x1 ? 0 : 2, j = 2 - k, at = k ? z0 : x0;
    const lo = Math.min(k ? x0 : z0, k ? x1 : z1) - 0.25, hi = Math.max(k ? x0 : z0, k ? x1 : z1) + 0.25; if (p[j] > lo && p[j] < hi && Math.abs(p[k] - at) < 0.2) p[k] = at; } };
  const later = [];
  for (const { mesh: o, how, up, only } of meshes) {
    const g = o.geometry, P = g.attributes.position, L = g.attributes.uv1, idx = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i), keep = [];
    for (let t = 0; t < idx.length; t += 3) {
      const V = [0, 1, 2].map(k => v.fromBufferAttribute(P, idx[t + k]).applyMatrix4(o.matrixWorld).toArray());
      nn.crossVectors(a.fromArray(sub(V[1], V[0])), q.fromArray(sub(V[2], V[0]))); if (o.matrixWorld.determinant() < 0) nn.negate(); nn.normalize();
      const c = [0, 1, 2].map(k => (V[0][k] + V[1][k] + V[2][k]) / 3), out = Math.abs(nn.y) < 0.3 && [c, ...V.map(p => p.map((q, k) => q * 0.9 + c[k] * 0.1))].some(p => !inside(p[0] + nn.x * 0.25, p[2] + nn.z * 0.25) && (p === c || inside(p[0] - nn.x * 0.25, p[2] - nn.z * 0.25))) && (!only || only(V));   // any part of it outside: long faces run past the corners
      if (!out) { keep.push(idx[t], idx[t + 1], idx[t + 2]); continue; }
      const n = nn.toArray(); V.forEach(squareUp);
      if (how === 'bake') { const lt = [0, 1, 2].map(k => [L.getX(idx[t + k]), L.getY(idx[t + k])]); faces.push({ P: V, L: lt, n }); V.forEach((p, k) => { walls.p.push(...p); walls.n.push(...n); walls.u.push(...uvOf(p, n)); walls.c.push(1, 1, 1); walls.l.push(...lt[k]); }); }
      else later.push([V, n, how, up]);
    }
    const ng = new THREE.BufferGeometry(); for (const [k, at] of Object.entries(g.attributes)) ng.setAttribute(k, at); ng.setIndex(keep); o.geometry = ng;
  }
  const put = (b, l, fn) => { const n0 = b.p.length; fn(); for (let i = n0; i < b.p.length; i += 3) b.l.push(...(l || [0, 0])); };
  for (const [V, n, how, up] of later) { const b = up ? upper : walls, l = lightAt(...how.p, how.n);
    V.forEach(p => put(b, how.col ? lightAt(how.p[0], Math.min(10.9, Math.max(0.1, p[1])), how.p[2], how.n) : l, () => { b.p.push(...p); b.n.push(...n); b.u.push(...uvOf(p, n)); b.c.push(...(how.c || [1, 1, 1])); })); }
  { const b = walls, l = lightAt(15, 6, 0.13, [0, 0, 1]);                // the porte-cochere pillar's flat cap, seen when its roof is off
    put(b, l, () => quad(b, [[67.6, 10, -21.0], [69.37, 10, -21.0], [69.37, 10, -22.75], [67.6, 10, -22.75]], [0, 1, 0], () => [0.05, 0.02], [0.96, 0.95, 0.93])); }

  // the pier on the right of the entry (the plan's front corner): brought out to the brick's face line, as high as the walls
  const E = ENTRY, zf = E.ZF, front = lightAt(15, 6, 0.13, [0, 0, 1]), box = (b, y0, y1) => put(b, front, () => {
    const uv = n => v => uvOf(v, n);
    quad(b, [[22.84, y0, zf], [E.PIER, y0, zf], [E.PIER, y1, zf], [22.84, y1, zf]], [0, 0, 1], uv([0, 0, 1]), [1, 1, 1]);
    quad(b, [[E.PIER, y0, -1.62], [E.PIER, y0, zf], [E.PIER, y1, zf], [E.PIER, y1, -1.62]], [1, 0, 0], uv([1, 0, 0]), [0.9, 0.9, 0.9]);
    quad(b, [[22.84, y0, -1.75], [22.84, y0, zf], [22.84, y1, zf], [22.84, y1, -1.75]], [-1, 0, 0], uv([1, 0, 0]), [0.86, 0.86, 0.86]);
    quad(b, [[22.84, y1, -1.62], [E.PIER, y1, -1.62], [E.PIER, y1, zf], [22.84, y1, zf]], [0, 1, 0], () => [0.05, 0.02], [1, 1, 1]); });
  box(walls, -0.05, 11.22); box(upper, 11.22, 12.2);
  // soldier courses over the windows and doors and rowlock sills under the windows (details hd-1, wd-1): brick by brick
  const one = (b, C, n, k, lit = 1) => { const u0 = ((k * 2) % 5) / 5, r = (k * 3 % 8) * 2, v1 = 1 - r / 16, f = lit * (0.965 + 0.05 * ((k * 0.618) % 1)); quad(b, C, n, [[u0, v1 - 1 / 16], [u0, v1], [u0 + 0.2, v1], [u0 + 0.2, v1 - 1 / 16]], [f, f, f]); };
  for (const o of openings) {
    if (o.name === 'front_door') continue;
    const alongX = Math.abs(o.x1 - o.x0) > Math.abs(o.y1 - o.y0), c0 = alongX ? o.x0 : -o.y1, c1 = alongX ? o.x1 : -o.y0, mid = (c0 + c1) / 2, face = alongX ? -(o.y0 + o.y1) / 2 : (o.x0 + o.x1) / 2;
    let hit = null; for (const f of faces) { const d = alongX ? f.n[2] : f.n[0], w = alongX ? f.P[0][2] : f.P[0][0]; if (Math.abs(d) > 0.9 && Math.abs(w - face) < 0.6 && (w - face) * d > 0) {
      const lo = Math.min(...f.P.map(p => p[alongX ? 0 : 2])), hi = Math.max(...f.P.map(p => p[alongX ? 0 : 2])); if (lo < c1 && hi > c0) { hit = [w, Math.sign(d)]; break; } } }
    if (!hit) continue; const [w, s] = hit, n = alongX ? [0, 0, s] : [s, 0, 0], at = (c, y, d) => (alongX ? [c, y, w + s * d] : [w + s * d, y, c]);
    const rows = [[o.z1, 8 / 12, 0.012, 0.33]]; if (o.kind === 'window' && o.z0 > 0.5) rows.push([o.z0 - 0.3, 0.3, 0.1, 0.33]);
    for (const [y, h, d, over] of rows) { const m0 = c0 - over, m1 = c1 + over, N = Math.round((m1 - m0) / (8 / 36)), st = (m1 - m0) / N, l = lightAt(...at(mid, o.z1 + 0.33, 0), n) || front;
      put(walls, l, () => { for (let k = 0; k < N; k++) { const p = m0 + k * st, r = p + st;
        one(walls, [at(p, y, d), at(r, y, d), at(r, y + h, d), at(p, y + h, d)], n, k + 3);
        if (d > 0.05) one(walls, [at(p, y + h, -0.02), at(r, y + h, -0.02), at(r, y + h, d), at(p, y + h, d)], [0, 1, 0], k + 5, 1.04); }
        if (d > 0.05) quad(walls, [at(m0, y, 0), at(m1, y, 0), at(m1, y, d), at(m0, y, d)], [0, -1, 0], () => [0.05, 0.02], [0.55, 0.55, 0.55]); }); }
  }
  const geo = b => { const g = toGeometry(b); g.setAttribute('uv1', new THREE.Float32BufferAttribute(b.l, 2)); return g; };
  return { walls: geo(walls), upper: geo(upper) };
}

// ── the porch and the walk's brick ── one brick of the herringbone tile (12 x 12 modules of 2 2/3 in), chosen by k: its uv corners
export const PORCH_UV = 12 / 32;
export function porchBrick(k) {
  const L = []; for (let j = 0; j < 12; j++) for (let i = 0; i < 10; i++) if (((i - j) % 6 + 6) % 6 === 0) L.push([i, j]);
  const [i, j] = L[k * 7 % L.length], u0 = i / 12, u1 = (i + 3) / 12, v1 = 1 - j / 12, v0 = v1 - 1 / 12; return [[u0, v0], [u0, v1], [u1, v1], [u1, v0]];
}
