// The dining room's shelf wall (owner, 23 Dec 2026): three bays of shelving from wall to wall - the solid 12 in filler at
// the stair end is gone - under a flat spacer rail that carries the picture lights, then a row of paired doors and a
// crown. All one grey (the room's Northern Cliffs). The shelves take the living room built-ins' look: thicker boards,
// wider spacing (the boards and the styling are in step with nook.js). Faces look along -x; world feet.
import * as THREE from 'three';
import { casework, brassware } from './casework.js';
import { NOOK } from './nook.js';

export const WALL = { Z0: -21.05, Z1: -11.04, XB: 48.19, RAIL0: 8.55, RAIL1: 9.10, DOOR0: 9.13, DOOR1: 10.03, FRIEZE: 10.10, TOP: 10.44 };

// `marks`: what stands on the shelves ({ row, x, z, rx, rz }), for the soft shadow under each piece
export function buildShelfWall(clip, color, marks = []) {
  const C = casework(), B = brassware(clip), { Z0, Z1, XB, RAIL0, RAIL1, DOOR0, DOOR1, FRIEZE, TOP } = WALL;
  const X = NOOK.XF, T = NOOK.T, S = NOOK.shelves, bays = NOOK.bays, D = XB - X, wallL = 47.27;
  const Y = h => [0, h, 0], Zv = l => [0, 0, l], Xv = l => [l, 0, 0];
  const face = (y0, y1, z0, z1, d = 0) => C.patch([X - d, y0, z0], Y(y1 - y0), Zv(z1 - z0), [-1, 0, 0]);
  // recess shading: darker with depth, along the back's corners and under each board
  const near = (d, w) => Math.exp(-Math.max(0, d) / w);
  // face frame: end stiles, the stiles between bays, base
  face(0, FRIEZE, Z0, bays[0][0]); face(0, FRIEZE, bays[2][1], Z1);
  for (const i of [0, 1]) face(S[0] - T, RAIL0, bays[i][1], bays[i + 1][0]);
  C.box(X - 0.03, X, 0, S[0] - T - 0.01, Z0, Z1);                                    // base board
  C.box(X - 0.045, X, S[0] - T - 0.01, S[0] - T + 0.02, Z0, Z1);
  // ends: the return to the stair wall, and the full end panel over the window seat
  C.patch([X, 0, Z0], Xv(wallL - X), Y(TOP), [0, 0, -1]); C.patch([X, 0, Z1], Xv(48.25 - X), Y(TOP), [0, 0, 1]);
  bays.forEach(([a, b]) => S.forEach((y, r) => {
    const top = r < S.length - 1 ? S[r + 1] - T : RAIL0, h = top - y, w = b - a;
    const deep = x => 1 - 0.2 * Math.pow(Math.max(0, (x - X) / D), 0.8);
    const corner = (yy, z) => 1 - 0.13 * near(Math.min(z - a, b - z), 0.22) - 0.2 * near(top - yy, 0.2) - 0.08 * near(yy - y, 0.12);
    C.patch([XB, y, a], Y(h), Zv(w), [-1, 0, 0], 10, 16, (x, yy, z) => 0.86 * corner(yy, z));                              // back
    for (const [z, n] of [[a, 1], [b, -1]]) C.patch([X, y, z], Xv(D), Y(h), [0, 0, n], 8, 8, (x, yy) => deep(x) * (1 - 0.14 * near(top - yy, 0.2) - 0.1 * near(XB - x, 0.2)));
    C.patch([X, top, a], Xv(D), Zv(w), [0, -1, 0], 8, 6, x => deep(x) * 1.05);                                              // underside of the board above
    const on = marks.filter(m => m.row === r && m.z > a - 0.1 && m.z < b + 0.1);
    C.patch([X, y, a], Xv(D), Zv(w), [0, 1, 0], 14, 34, (x, yy, z) => {                                                     // board top, with contact shadows
      let k = deep(x) * (1 - 0.1 * near(Math.min(z - a, b - z), 0.15) - 0.1 * near(XB - x, 0.2)), s = 0;
      for (const m of on) { const dx = Math.max(0, Math.abs(x - m.x) - m.rx), dz = Math.max(0, Math.abs(z - m.z) - m.rz); s = Math.max(s, 0.38 * near(Math.hypot(dx, dz), 0.07)); }
      return k * (1 - s); });
    // the board's edge, 1-3/4 in thick, a hair proud of the frame with an eased top and bottom
    C.box(X - 0.014, X + 0.01, y - T, y, a, b); C.patch([X - 0.0145, y - T, a], Y(0.012), Zv(w), [-1, -1, 0]); C.patch([X - 0.0145, y - 0.012, a], Y(0.012), Zv(w), [-1, 1.4, 0]);
  }));
  // the spacer: a flat rail between the shelves and the doors, a bead top and bottom; the picture lights mount on it
  face(RAIL0, RAIL1, bays[0][0], bays[2][1]);
  C.box(X - 0.035, X, RAIL0, RAIL0 + 0.045, Z0, Z1); C.box(X - 0.035, X, RAIL1 - 0.045, RAIL1, Z0, Z1);
  // the top row: a pair of doors over each bay, stiles lined up with the ones below
  face(RAIL1, DOOR0, bays[0][0], bays[2][1]); face(DOOR1, FRIEZE, bays[0][0], bays[2][1]);
  for (const i of [0, 1]) face(DOOR0, DOOR1, bays[i][1], bays[i + 1][0]);
  for (const [a, b] of bays) { const m = (a + b) / 2;
    C.front(X, -1, DOOR0, DOOR1, a, m + 0.004); C.front(X, -1, DOOR0, DOOR1, m - 0.004, b);
    B.knob(X, -1, DOOR0 + 0.16, m - 0.085); B.knob(X, -1, DOOR0 + 0.16, m + 0.085); }
  // crown, returned to the walls, and the top
  const prof = [[0, 0], [0.03, 0], [0.03, 0.03]], cv = new THREE.CubicBezierCurve(new THREE.Vector2(0.03, 0.03), new THREE.Vector2(0.13, 0.05), new THREE.Vector2(0.07, 0.22), new THREE.Vector2(0.2, 0.27));
  for (const q of cv.getPoints(10).slice(1)) prof.push([q.x, q.y]); prof.push([0.23, 0.27], [0.23, TOP - FRIEZE], [0, TOP - FRIEZE]);
  C.moulding(prof, FRIEZE, [[wallL, Z0], [X, Z0], [X, Z1], [48.25, Z1]], [[0, -1], [-1, 0], [0, 1]]);
  C.patch([X, TOP, Z0], Xv(D), Zv(Z1 - Z0), [0, 1, 0]);
  const g = new THREE.Group(); g.name = 'ShelfWall'; const body = C.mesh(color, clip, 'ShelfWallCase'); g.add(body);
  const hw = new THREE.Group(); hw.name = 'ShelfWallBrass'; hw.add(B.mesh());
  return { group: g, body, hardware: hw };
}
