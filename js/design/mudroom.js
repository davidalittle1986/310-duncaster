// The mudroom lockers, to the designer's elevation (Final Interior Elevations sheet 16; owner, 23 Dec 2026: "the mud
// lockers actually have doors on them"). Four equal bays along the west wall, each: a wide drawer under a 25 in bench
// top, a tall pair of beaded shaker doors (4'-10") with a round brass vent at 5'-4" and a bar pull each side of the
// meeting line, and a small pair above with knobs, under a flat cap at 8'-0". Northern Cliffs, all closed, so the shelf
// and hooks inside aren't built. World feet; returns a group (the caller scales it).
import * as THREE from 'three';
import { casework, brassware } from './casework.js';

export const LOCKERS = { XB: 40.21, XF: 42.06, Z0: -48.43, Z1: -38.38, H: 8.0 };

export function buildLockers(clip, color) {
  const { XB, XF, Z0, Z1, H } = LOCKERS, C = casework(), B = brassware(clip), N = 4;
  const BASE = 0.27, DR0 = 0.34, DR1 = 1.44, SEAT0 = 1.53, SEAT1 = 1.667, UP0 = 6.583, D1 = 6.5, UP1 = 7.62, CAP = 7.72, END = 0.09, STILE = 1 / 12;
  const face = (y0, y1, z0, z1) => C.patch([XF, y0, z0], [0, y1 - y0, 0], [0, 0, z1 - z0], [1, 0, 0]);   // face frame pieces
  for (const [z, n] of [[Z0, -1], [Z1, 1]]) C.patch([XB, 0, z], [XF - XB, 0, 0], [0, CAP, 0], [0, 0, n]);   // end panels
  for (const [y0, y1] of [[0, DR0], [DR1, SEAT1], [D1, UP0], [UP1, CAP]]) face(y0, y1, Z0, Z1);
  C.box(XF, XF + 0.035, 0, BASE - 0.03, Z0, Z1); C.box(XF, XF + 0.022, BASE - 0.03, BASE, Z0, Z1);   // base board
  C.box(XF, XF + 1 / 12, SEAT0, SEAT1, Z0, Z1); C.box(XF, XF + 0.05, SEAT0 - 0.03, SEAT0, Z0, Z1, 0.82);   // bench top, its shadow under
  C.box(XB, XF + 0.05, CAP, H, Z0, Z1); C.box(XF, XF + 0.025, CAP - 0.03, CAP, Z0, Z1, 0.9);              // flat cap
  const W = (Z1 - Z0 - 2 * END - (N - 1) * STILE) / N;
  for (const [y0, y1] of [[DR0, DR1], [SEAT1, D1], [UP0, UP1]]) for (let i = 0; i <= N; i++)
    face(y0, y1, i ? Z0 + END + i * W + (i - 1) * STILE : Z0, i < N ? Z0 + END + i * (W + STILE) : Z1);
  for (let i = 0; i < N; i++) {
    const a = Z0 + END + i * (W + STILE), b = a + W, m = (a + b) / 2;
    C.front(XF, 1, DR0, DR1, a, b); B.pull(XF, 1, (DR0 + DR1) / 2, m, 1.05, 'z');
    C.front(XF, 1, SEAT1, D1, a, m + 0.004); C.front(XF, 1, SEAT1, D1, m - 0.004, b);
    C.front(XF, 1, UP0, UP1, a, m + 0.004); C.front(XF, 1, UP0, UP1, m - 0.004, b);
    for (const s of [-1, 1]) {
      B.pull(XF, 1, 3.5, m + s * 0.09, 0.78, 'y'); B.knob(XF, 1, UP0 + 0.16, m + s * 0.09);
      const zv = m + s * W / 4; B.vent(XF - 0.036, 1, 5.333, zv, 0.15);
      C.patch([XF - 0.0345, 5.333 - 0.09, zv - 0.09], [0, 0.18, 0], [0, 0, 0.18], [1, 0, 0], 1, 1, () => 0.3);   // the dark behind the piercing
    }
  }
  const g = new THREE.Group(); g.name = 'MudLockers'; g.add(C.mesh(color, clip, 'LockerCase'), B.mesh()); return g;
}
