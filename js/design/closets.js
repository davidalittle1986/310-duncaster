// Two painted built-ins, to the cabinet drawings (owner, 24 Dec 2026). World feet.
//   Hall 2 coat closet (elevations sheet 1): a 2'-6" x 20 in closet with a pair of beaded shaker doors pierced with a four-petal
//     vent, a second pair over it; beside it 3'-4" of open bench - three hooks at 4'-6", open shelves under an arched
//     rail - below 14 in deep uppers; a cove crown that steps back with the cabinets
//   Bed 2 / Quarters (sheet 7): a 3'-4" wardrobe with fabric-panelled doors, 4'-11" of bi-fold doors over six drawers, and a desk
//     with open shelves; Alno polished-brass ball knobs on round bevelled plates throughout
import * as THREE from 'three';
import { casework } from './casework.js';
import { BRASS, polished, fittings, lilianPull, lilianKnob, ballKnob, turned, swept } from './hardware.js';

const IN = 1 / 12;
const cove = (h, out) => { const p = [[0, 0], [0.045, 0], [0.045, 0.06], [0.03, 0.06]], n = 10; for (let i = 1; i <= n; i++) { const t = i / n * Math.PI / 2; p.push([0.03 + (out - 0.05) * (1 - Math.cos(t)), 0.06 + (h - 0.13) * Math.sin(t)]); } return [...p, [out, h - 0.07], [out, h], [0, h]]; };
const framed = (C, f, s, y0, y1, z0, z1, holes) => {               // a face frame, plain where nothing sits
  const Z = [...new Set([z0, z1, ...holes.flatMap(h => [h[2], h[3]])])].sort((a, b) => a - b), Y = [...new Set([y0, y1, ...holes.flatMap(h => [h[0], h[1]])])].sort((a, b) => a - b);
  for (let i = 0; i < Z.length - 1; i++) for (let j = 0; j < Y.length - 1; j++) { const cz = (Z[i] + Z[i + 1]) / 2, cy = (Y[j] + Y[j + 1]) / 2;
    if (!holes.some(h => cy > h[0] && cy < h[1] && cz > h[2] && cz < h[3])) C.patch([f, Y[j], Z[i]], [0, Y[j + 1] - Y[j], 0], [0, 0, Z[i + 1] - Z[i]], [s, 0, 0]); } };
const doors = (C, f, s, y0, y1, z0, z1) => { const m = (z0 + z1) / 2; C.front(f, s, y0, y1, z0, m + 0.004); C.front(f, s, y0, y1, m - 0.004, z1); };
// an open recess seen from the front: back, floor, top and two sides, darker as it goes in
const recess = (C, f, s, d, y0, y1, z0, z1, k = 0.8) => { const sh = x => 1 - (1 - k) * Math.min(1, Math.abs(x - f) / d), b = f - s * d;
  C.patch([b, y0, z0], [0, y1 - y0, 0], [0, 0, z1 - z0], [s, 0, 0], 1, 1, () => k);
  C.patch([b, y0, z0], [s * d, 0, 0], [0, 0, z1 - z0], [0, 1, 0], 4, 1, sh); C.patch([b, y1, z0], [s * d, 0, 0], [0, 0, z1 - z0], [0, -1, 0], 4, 1, sh);
  C.patch([b, y0, z0], [s * d, 0, 0], [0, y1 - y0, 0], [0, 0, 1], 4, 1, sh); C.patch([b, y0, z1], [s * d, 0, 0], [0, y1 - y0, 0], [0, 0, -1], 4, 1, sh); };

export const HALL2 = { x: [10.61, 13.13, 16.51], F: -16.25, U: -16.77, B: -17.92, TOP: 10.0 };
export function buildHallCloset(clip, paint) {
  // drawn facing +x in its own frame (lx = world z, lz = -world x), then turned to face +z
  const { x: X, F, U, B, TOP } = HALL2, C = casework(), brass = fittings(), z0 = -X[1], z1 = -X[0], b0 = -X[2], FR = TOP - 0.47;
  // the closet: toe, sides, face frame, two tiers of doors
  C.box(B, F - 0.08, 0, TOP, z0, z1); C.box(F - 0.08, F, 0, TOP, z0, z0 + 0.03); C.box(F - 0.08, F, 0, TOP, z1 - 0.03, z1);
  framed(C, F + 0.003, 1, 0, FR, z0, z1, [[0.32, 6.46, z0 + IN, z1 - IN], [6.62, 9.43, z0 + IN, z1 - IN]]);
  C.patch([F + 0.02, 0, z0], [0, 0.3, 0], [0, 0, z1 - z0], [1, 0, 0]); C.patch([F, 0.3, z0], [0.02, 0, 0], [0, 0, z1 - z0], [0, 1, 0]);
  doors(C, F + 0.012, 1, 0.32, 6.46, z0 + IN, z1 - IN); doors(C, F + 0.012, 1, 6.62, 9.43, z0 + IN, z1 - IN);
  const m = (z0 + z1) / 2, W = (z1 - z0) / 2 - IN;
  // the pierced vent, 9 in down from the head of each door: four lozenge petals, dark through, a cut edge catching light
  const holes = casework(), petal = (cy, cz, ay, az, k, x, C2) => { for (const [a, b] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) { const q = 5;
    for (let i = 0; i < q; i++) { const e = t => (1 - t) ** 1.25; const t0 = i / q, t1 = (i + 1) / q, ya = cy + a * ay * t0, yb = cy + a * ay * t1; C2.patch([x, ya, cz], [0, yb - ya, 0], [0, 0, b * az * (e(t0) + e(t1)) / 2], [1, 0, 0], 1, 1, () => k); } } };
  for (const d of [-1, 1]) { const cz = m + d * W / 2, cy = 6.46 - 11.5 * IN;
    for (const [dy, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const oy = cy + dy * 1.6 * IN, oz = cz + dz * 1.6 * IN, ay = (dy ? 1.05 : 0.5) * IN, az = (dy ? 0.5 : 1.05) * IN; petal(oy, oz, ay * 1.16, az * 1.16, 0.7, F - 0.02, C); petal(oy, oz, ay, az, 0.16, F - 0.0185, C); }
    brass.put(lilianPull(11 * IN), [F + 0.015, 2.98, m + d * 0.085], '+x', true); brass.put(lilianKnob(), [F + 0.015, 6.8, m + d * 0.085], '+x'); }
  // the uppers over the bench
  C.box(B, U - 0.08, 6.5, TOP, b0, z0); C.box(U - 0.08, U, 6.5, 6.53, b0, z0);
  framed(C, U + 0.003, 1, 6.5, FR, b0, z0, [[6.6, 9.43, b0 + IN, z0 - IN]]);
  { const a = b0 + IN, c = z0 - IN, mm = (a + c) / 2; doors(C, U + 0.012, 1, 6.6, 9.43, a, c); for (const d of [-1, 1]) brass.put(lilianKnob(), [U + 0.015, 6.78, mm + d * 0.085], '+x'); }
  // the open bay: panelled back, bench seat with a nosing, shelf below, an arched rail
  C.patch([B + 0.02, 1.5, b0], [0, 5.0, 0], [0, 0, z0 - b0], [1, 0, 0], 1, 12, (x, y) => 0.88 - 0.16 * Math.max(0, (y - 5.4) / 1.1) - 0.08 * Math.max(0, (2.1 - y) / 0.6));
  { const n = 5, w = (z0 - b0) / n; for (let i = 1; i < n; i++) C.box(B + 0.02, B + 0.028, 1.5, 6.5, b0 + i * w - 0.006, b0 + i * w + 0.006, 0.66); }     // v-joints
  C.box(B + 0.02, B + 0.085, 4.33, 4.72, b0, z0); C.box(B + 0.02, B + 0.1, 4.72, 4.76, b0, z0);                                            // the hook rail
  C.box(B, F + 0.05, 1.38, 1.5, b0, z0); C.box(B, F + 0.035, 1.35, 1.38, b0, z0, 0.93);
  recess(C, F, 1, 1.55, 0.1, 1.35, b0 + 0.13, z0 - 0.06, 0.45); C.box(B + 0.1, F - 0.02, 0.66, 0.73, b0 + 0.13, z0 - 0.06);
  C.box(F - 0.06, F + 0.003, 0, 0.12, b0, z0); C.box(F - 0.06, F + 0.003, 0.12, 1.35, b0, b0 + 0.13); C.box(F - 0.06, F + 0.003, 0.12, 1.35, z0 - 0.06, z0);
  { const a = b0 + 0.13, c = z0 - 0.06, R = 0.3, n = 10; for (let i = 0; i < n; i++) { const t0 = i / n * Math.PI / 2, t1 = (i + 1) / n * Math.PI / 2;      // the arched top corners
      for (const [e, s] of [[a, 1], [c, -1]]) { const u0 = e + s * R * (1 - Math.cos(t0)), u1 = e + s * R * (1 - Math.cos(t1)), y = 1.35 - R + R * (Math.sin(t0) + Math.sin(t1)) / 2; C.box(F - 0.06, F + 0.003, y, 1.35, Math.min(u0, u1), Math.max(u0, u1)); } } }
  // hooks: a round rose, an arm turned up and a small one below
  for (const f of [0.23, 0.5, 0.77]) { const z = b0 + (z0 - b0) * f, x = B + 0.085, H = []; H.push(turned([[0.075, 0], [0.075, 0.012], [0.05, 0.024], [0, 0.026]], 20));
    const arm = (P, r) => { const g = swept(new THREE.CatmullRomCurve3(P.map(([u, w]) => new THREE.Vector3(u, w, 0))).getPoints(18).map(p => [p.x, p.y, r]), 10); g.rotateZ(Math.PI / 2); return g; };
    H.push(arm([[0.02, 0.01], [0.03, 0.14], [0.09, 0.22], [0.2, 0.25]], 0.017)); H.push(arm([[-0.02, 0.01], [-0.06, 0.1], [-0.05, 0.17], [0.0, 0.19]], 0.014));
    for (const [y, w, r] of [[0.21, 0.252, 0.028], [0.005, 0.19, 0.022]]) { const b = new THREE.SphereGeometry(r, 12, 8); b.translate(0, y, w); H.push(b); }
    brass.put(H, [x, 4.52, z], '+x'); }
  // the crown, stepping back from the closet to the uppers
  C.moulding(cove(0.47, 0.3), FR, [[U, b0], [U, z0], [F, z0], [F, z1]], [[1, 0], [0, -1], [1, 0]]);
  const g = new THREE.Group(); g.name = 'Hall2Closet';
  g.add(C.mesh(paint, clip, 'Hall2Closet'), brass.mesh(polished(BRASS, clip)));
  g.children.forEach(o => o.geometry.rotateY(-Math.PI / 2));
  return g;
}

export const BED2 = { F: 14.33, B: 16.51, z: [-12.32, -8.94, -3.94, -0.43], TOP: 10.98 };
export function buildBed2(clip, paint, fabricTex) {
  const { F, B, z: Z, TOP } = BED2, C = casework(), T = casework(), brass = fittings(), s = -1, FR = 10.36, f = F - 0.012, Q = 0.012;
  const knob = (y, z, x = f) => brass.put(ballKnob(), [x - 0.003, y, z], '-x');
  C.box(F + 0.08, B, 0.0, TOP - 0.02, Z[0], Z[2]); C.box(F, F + 0.08, 0, TOP - 0.02, Z[2] - 0.03, Z[2]);
  C.patch([F - 0.02, 0, Z[0]], [0, 0.25, 0], [0, 0, Z[2] - Z[0]], [-1, 0, 0]); C.patch([F - 0.02, 0.25, Z[0]], [0.02, 0, 0], [0, 0, Z[2] - Z[0]], [0, 1, 0]);
  const a0 = Z[0] + IN, a1 = Z[1] - 0.035, c0 = Z[1] + 0.035, c1 = Z[2] - IN, cm = (c0 + c1) / 2;
  framed(C, F - 0.003, s, 0, FR, Z[0], Z[2], [[0.33, 6.82, a0, a1], [6.91, 10.28, a0, a1], [6.91, FR, c0, cm - 0.035], [6.91, FR, cm + 0.035, c1], [2.5, 6.82, c0, c1], [0.33, 2.41, c0, c1]]);
  // wardrobe: tall doors, an upholstered panel over a beaded one, in 2 in frames
  { const m = (a0 + a1) / 2;
    for (const [p, q] of [[a0, m + 0.004], [m - 0.004, a1]]) {
      C.front(f, s, 0.33, 2.76, p, q); C.front(f, s, 2.72, 6.82, p, q);
      C.patch([f - 0.003, 2.68, p + 0.012], [0, 0.12, 0], [0, 0, q - p - 0.024], [-1, 0, 0]);                              // one stile and rail between the two panels
      const y0 = 2.92, y1 = 6.62, z0 = p + 0.2, z1 = q - 0.2, x = f + 0.016;                                                   // the padded cloth, a little full
      T.patch([x, y0, z0], [0, y1 - y0, 0], [0, 0, z1 - z0], [-1, 0, 0], 10, 8, (_, y, z) => { const u = Math.min(y - y0, y1 - y, z - z0, z1 - z); return 0.9 + 0.1 * Math.min(1, u / 0.12); }); }
    knob(2.99, m - 0.08); knob(2.99, m + 0.08); doors(C, f, s, 6.91, 10.28, a0, a1); knob(7.12, m - 0.08); knob(7.12, m + 0.08); }
  // the middle: two pairs over, four bi-fold leaves, six drawers
  for (const [p, q] of [[c0, cm - 0.035], [cm + 0.035, c1]]) { doors(C, f, s, 6.91, 10.32, p, q); const m = (p + q) / 2; knob(7.12, m - 0.08); knob(7.12, m + 0.08); }
  { const w = (c1 - c0) / 4; for (let i = 0; i < 4; i++) C.front(f, s, 2.5, 6.82, c0 + i * w - (i ? 0.004 : 0), c0 + (i + 1) * w + 0.004); knob(2.99, cm - 0.08); knob(2.99, cm + 0.08); }
  for (let r = 0; r < 3; r++) for (const [p, q] of [[c0, cm + 0.004], [cm - 0.004, c1]]) { const y = 0.33 + r * 0.693; C.front(f, s, y, y + 0.693 + 0.004, p, q); for (const d of [-1, 1]) knob(y + 0.35, (p + q) / 2 + d * 0.335); }
  // the desk: open shelves over, a painted top edge, two shallow drawers, the knee space clear
  { const U = 15.36, p = Z[2], q = Z[3];
    C.box(U, B, 5.45, 5.53, p, q); C.box(U, B, FR, TOP - 0.02, p, q); for (const [z0, z1] of [[p, p + 0.08], [q - 0.08, q]]) C.box(U, B, 5.45, FR, z0, z1);
    C.patch([B - 0.03, 5.5, p], [0, FR - 5.5, 0], [0, 0, q - p], [-1, 0, 0], 1, 1, () => 0.8);
    for (const y of [6.74, 7.94, 9.15]) C.box(U + 0.03, B - 0.03, y - 0.06, y + 0.06, p + 0.08, q - 0.08);
    C.box(F + 0.03, B, 2.03, 2.38, p, q); const m = (p + q) / 2; C.front(F + 0.018, s, 2.04, 2.37, p + 0.02, m + 0.004, 1.1 * IN); C.front(F + 0.018, s, 2.04, 2.37, m - 0.004, q - 0.02, 1.1 * IN);
    knob(2.2, (p + m) / 2, F + 0.03); knob(2.2, (m + q) / 2, F + 0.03);
    C.moulding(cove(TOP - FR, 0.36), FR, [[F, Z[0]], [F, p], [U, p], [U, q]], [[-1, 0], [0, 1], [-1, 0]]); }
  const g = new THREE.Group(); g.name = 'Bed2Cabinets';
  g.add(C.mesh(paint, clip, 'Bed2Cabinets'), T.mesh(new THREE.Color('#d8d0bf'), clip, 'Bed2Cloth'), brass.mesh(polished(BRASS, clip)));
  return g;
}
