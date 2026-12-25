// The walk-in pantry's cabinetry (owner, 14 Dec 2026: "too generalized - add the appropriate detail"; the open shelves are
// painted too). Everything in Northern Cliffs like the pantry's walls.
//   - east run (plan x 37.86-39.87, y 36.79-48.64), owner, 19 Dec 2026: rebuilt to the designer's pantry elevation (Katie
//     Hilburn Homes, sheet 12) - left, a 20 in tower: panel-ready fridge/freezer drawers under the counter, a pair of open &
//     slide-back doors on it, a pair of uppers; the middle: a three-drawer stack with integrated (notched) pulls, two
//     three-drawer stacks with two knobs a drawer and a panel-ready under-counter fridge, a 2 cm top with a 4 cm mitred edge,
//     a 1'8" backsplash of 8 in charcoal tile (owner: "about four times" the old 2 in mosaic), uppers in two tiers (3'0" and
//     2'3") over two bays of pairs; a filler pier; right, a tower with two drawers, a Wolf oven, a Wolf microwave and two
//     tiers of doors; a 2 in shaker in a beaded face frame throughout; a cove crown over the lot. The room is about 16 in
//     shorter than the sheet's 13'2", so the three drawer stacks give up the difference; the towers and the fridge keep size.
//   - west open shelving (plan x 33.67-34.67, y 30.24-38.40): two bays of evenly spaced shelves cut off under the stair's slope
//   - under the stair: a flat sloped ceiling down to a short wall, and the dog's sliding brass-mesh doors below it
// World feet. Materials match the shelf wall's paint, the island's brass and the pantry sink's stone, so the lot merges
// into draws that already exist.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { triplanar } from './island.js';
import { brushedMap } from './outdoorkitchen.js';
import { BRASS, polished } from './hardware.js';
import { casework } from './casework.js';

export const PANTRY = {
  east: { XB: 39.87, XT: 38.20, XF: 37.86, XU: 38.72, S0: -48.64, S1: -45.99, N0: -39.44, N1: -36.79, TOP: 9.30, CROWN: 9.97, CUT: 10.3 },
  shelves: { XB: 33.67, XF: 34.67, Z0: -38.40, Z1: -30.24, H: 10.9 },
  // owner, 24 Dec 2026 (elevation sheets 14-15): under the stair a flat sloped ceiling runs down to the dog's door
  slope: { X0: 33.6, X1: 37.52, Z: -30.24, Y: 5.1, K: 0.77, TOP: 11.0 },
  end: { X0: 33.67, X1: 37.51, Z: -30.24, BACK: -27.48, H: 3.667 },
};

export function buildPantry(clip, { paintColor, stoneMap, underColor } = {}) {
  const cp = { clippingPlanes: [clip] }, paint = [], brass = [], stone = [], brushed = [];
  const bx = (x0, x1, y0, y1, z0, z1, list = paint) => { const b = new THREE.BoxGeometry(Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0));
    b.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); list.push(b); return b; };
  const FD = 0.06;
  // a square mosaic on the wall plane x = xw (facing -x) over z0..z1, y0..y1: a grout sheet and, a hair proud of it, each
  // tile as a fan of four triangles whose centre and corners take their own shade, so every tile is softly clouded
  const tile = { p: [], n: [], c: [] }, col = new THREE.Color();
  const rnd = (() => { let a = 11; return () => (a = (a * 16807) % 2147483647) / 2147483647; })();
  const quad = (pts, cs) => { for (const k of [0, 2, 1, 0, 3, 2]) { tile.p.push(...pts[k]); tile.n.push(-1, 0, 0); tile.c.push(...cs[k]); } };
  const srgb = v => { col.setRGB(v[0], v[1], v[2], THREE.SRGBColorSpace); return [col.r, col.g, col.b]; };
  const mosaic = (xw, z0, z1, y0, y1, T = 2 / 12, J = 1 / 16 / 12) => {
    const xg = xw - 0.03, xt = xg - 0.006, grout = srgb([0.6, 0.59, 0.57]);
    quad([[xg, y0, z0], [xg, y1, z0], [xg, y1, z1], [xg, y0, z1]], [grout, grout, grout, grout]);
    for (let y = y0 + J / 2; y < y1 - J; y += T) for (let z = z0 + J / 2; z < z1 - J; z += T) {
      const ya = y, yb = Math.min(y + T - J, y1 - J / 2), za = z, zb = Math.min(z + T - J, z1 - J / 2);
      const big = T > 0.3, base = big ? 0.15 + 0.07 * rnd() : 0.2 + 0.13 * rnd(), sh = () => { const v = Math.max(0.1, base + (rnd() - 0.5) * (big ? 0.05 : 0.09)); return srgb([v * 1.03, v, v * 0.96]); };
      const cs = [sh(), sh(), sh(), sh()], cm = sh(), ym = (ya + yb) / 2, zm = (za + zb) / 2;
      const P = [[xt, ya, za], [xt, yb, za], [xt, yb, zb], [xt, ya, zb]];
      for (let k = 0; k < 4; k++) { const a = P[k], b = P[(k + 1) % 4];
        for (const [q, c] of [[a, cs[k]], [[xt, ym, zm], cm], [b, cs[(k + 1) % 4]]]) { tile.p.push(...q); tile.n.push(-1, 0, 0); tile.c.push(...c); } }
    }
  };
  // a shaker front on a face plane. ax 'x': the face is x = f, the front stands out toward s (+1/-1) in x, spans a0..a1 in z;
  // ax 'z': the face is z = f, spans a0..a1 in x. pull: 'v' (vertical bar at side pv), 'h' (horizontal bar), 'k' (knob at pv)
  const shaker = (ax, f, s, a0, a1, y0, y1, pull, pv) => {
    const st = Math.min(0.167, (y1 - y0) * 0.22, (a1 - a0) * 0.2);
    const B = (d0, d1, b0, b1, c0, c1) => ax === 'x' ? bx(f + s * d0, f + s * d1, b0, b1, c0, c1) : bx(c0, c1, b0, b1, f + s * d0, f + s * d1);
    B(0, FD, y0, y0 + st, a0, a1); B(0, FD, y1 - st, y1, a0, a1);
    B(0, FD, y0 + st, y1 - st, a0, a0 + st); B(0, FD, y0 + st, y1 - st, a1 - st, a1);
    B(0, FD * 0.45, y0 + st, y1 - st, a0 + st, a1 - st);
    const out = f + s * (FD + 0.055), P = (a, y) => ax === 'x' ? [out, y, a] : [a, y, out];
    const bar = (len, a, y, vertical) => {
      const c = new THREE.CylinderGeometry(0.016, 0.016, len, 10);
      if (!vertical) { if (ax === 'x') c.rotateX(Math.PI / 2); else c.rotateZ(Math.PI / 2); }
      c.translate(...P(a, y)); brass.push(c);
      for (const d of [-1, 1]) { const p = new THREE.CylinderGeometry(0.013, 0.017, 0.06, 8); if (ax === 'x') p.rotateZ(Math.PI / 2); else p.rotateX(Math.PI / 2);
        const q = ax === 'x' ? [f + s * (FD + 0.028), y + (vertical ? d * (len / 2 - 0.04) : 0), a + (vertical ? 0 : d * (len / 2 - 0.04))]
          : [a + (vertical ? 0 : d * (len / 2 - 0.04)), y + (vertical ? d * (len / 2 - 0.04) : 0), f + s * (FD + 0.028)];
        p.translate(...q); brass.push(p); }
    };
    if (pull === 'h') bar(Math.min(0.55, (a1 - a0) * 0.4), (a0 + a1) / 2, (y0 + y1) / 2, false);
    else if (pull && pull.h) bar(pull.h, (a0 + a1) / 2, pull.y ?? (y0 + y1) / 2, false);
    else if (pull && pull.k2) for (const d of [-1, 1]) { const k = new THREE.SphereGeometry(0.036, 12, 8); k.translate(...P((a0 + a1) / 2 + d * pull.k2, (y0 + y1) / 2)); brass.push(k); }
    else if (pull === 'v') bar(Math.min(0.9, (y1 - y0) * 0.3), pv, pv === undefined ? 0 : (pull.y ?? (y0 + y1) / 2), true);
    else if (pull && pull.v) bar(pull.v, pv, pull.y, true);
    else if (pull === 'k' || (pull && pull.k)) { const k = new THREE.SphereGeometry(0.04, 12, 8); k.translate(...P(pv, pull.y ?? (y0 + y1) / 2)); brass.push(k); }
  };
  // a stepped crown along a face (ax/f/s as above) from a0 to a1, sitting on y
  const crown = (ax, f, s, a0, a1, y) => {
    for (const [o, y0, y1] of [[0.04, 0, 0.06], [0.09, 0.06, 0.12], [0.14, 0.12, 0.17], [0.17, 0.17, 0.2]])
      ax === 'x' ? bx(f, f + s * o, y + y0, y + y1, a0, a1) : bx(a0, a1, y + y0, y + y1, f, f + s * o);
  };
  const pair = (ax, f, s, a0, a1, y0, y1, pull) => {            // two doors meeting in the middle, pulls at the meeting stiles
    const m = (a0 + a1) / 2, g = 0.006;
    shaker(ax, f, s, a0, m - g, y0, y1, pull, m - g - 0.11); shaker(ax, f, s, m + g, a1, y0, y1, pull, m + g + 0.11);
  };

  // ── east run ── (owner, 19 Dec 2026: to the designer's elevation, sheet 12; heights read off it at 1/2" = 1'-0")
  const steel = [], glass = [];
  const dark = srgb([0.05, 0.05, 0.055]);
  const darkQuad = (x, z0, z1, y0, y1, c = dark) => quad([[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]], [c, c, c, c]);
  // a beaded face frame on the plane x = f (the frame's face at f - FD): the area less its openings, cut into cells and run
  // together along z; a small bead just proud around each opening, and a dark backing behind it so the 1/8" reveals read
  const frame = (f, z0, z1, y0, y1, ops) => {
    const zs = [...new Set([z0, z1, ...ops.flatMap(o => [o[0], o[1]])])].sort((p, q) => p - q);
    const ys = [...new Set([y0, y1, ...ops.flatMap(o => [o[2], o[3]])])].sort((p, q) => p - q);
    const inside = (z, y) => ops.some(o => z > o[0] && z < o[1] && y > o[2] && y < o[3]);
    for (let j = 0; j < ys.length - 1; j++) { let run = null;
      for (let i = 0; i <= zs.length - 1; i++) {
        const solid = i < zs.length - 1 && !inside((zs[i] + zs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2);
        if (solid && run === null) run = zs[i];
        if (!solid && run !== null) { bx(f - FD, f, ys[j], ys[j + 1], run, zs[i]); run = null; }
      } }
    const BW = 0.02, BP = 0.007;
    for (const [a0, a1, b0, b1] of ops) {
      bx(f - FD - BP, f - FD + 0.01, b0 - BW, b0, a0 - BW, a1 + BW); bx(f - FD - BP, f - FD + 0.01, b1, b1 + BW, a0 - BW, a1 + BW);
      bx(f - FD - BP, f - FD + 0.01, b0, b1, a0 - BW, a0); bx(f - FD - BP, f - FD + 0.01, b0, b1, a1, a1 + BW);
      darkQuad(f - 0.004, a0, a1, b0, b1);
    }
  };
  const R = 0.012;                                               // the reveal round an inset front
  const front = (f, o, pull, pv) => shaker('x', f, -1, o[0] + R, o[1] - R, o[2] + R, o[3] - R, pull, pv);
  const pairIn = (f, o, pull) => pair('x', f, -1, o[0] + R, o[1] - R, o[2] + R, o[3] - R, pull);
  // a drawer front with an integrated pull: a flat slab with a finger notch along the middle of its top edge
  const notched = (f, o) => { const [a0, a1, b0, b1] = [o[0] + R, o[1] - R, o[2] + R, o[3] - R], m = (a0 + a1) / 2, nw = Math.min(0.5, (a1 - a0) * 0.3), nd = 0.075;
    bx(f - FD, f, b0, b1, a0, m - nw / 2); bx(f - FD, f, b0, b1, m + nw / 2, a1); bx(f - FD, f, b0, b1 - nd, m - nw / 2, m + nw / 2);
    bx(f - 0.02, f, b1 - nd, b1 - nd + 0.012, m - nw / 2, m + nw / 2); };
  // a stepped cove crown on the plane x = f from z0 to z1: a frieze band, the cove, a cap
  const cove = (f, z0, z1, y0, y1, ret0, ret1) => {
    const N = 12, steps = [[0.015, y0, y0 + 0.09]];
    for (let k = 0; k < N; k++) { const t = (k + 1) / N; steps.push([0.03 + 0.26 * (1 - Math.sqrt(1 - t * t * 0.96)), y0 + 0.09 + (y1 - y0 - 0.16) * k / N, y0 + 0.09 + (y1 - y0 - 0.16) * (k + 1) / N]); }
    steps.push([0.33, y1 - 0.07, y1 - 0.025], [0.35, y1 - 0.025, y1]);
    for (const [o, b0, b1] of steps) { bx(f - o, f, b0, b1, z0 - (ret0 ? o : 0), z1 + (ret1 ? o : 0)); }
  };
  // owner, 24 Dec 2026: Wolf in brushed stainless - a steel control panel with a small black display, a steel door with a dark
  // window set in it, and a tubular handle on two posts
  const appliance = (f, o, micro) => { const [a0, a1, b0, b1] = o, x = f - FD, dm = (a0 + a1) / 2, CPH = micro ? 0.2 : 0.27, G = 0.012;
    bx(x + 0.005, f, b0, b1, a0, a1, glass);                                               // the dark joint behind it all
    bx(x - 0.035, x + 0.005, b1 - CPH, b1 - 0.008, a0 + 0.008, a1 - 0.008, brushed);           // control panel
    bx(x - 0.038, x - 0.035, b1 - CPH * 0.78, b1 - CPH * 0.3, dm - 0.3, dm + 0.3, glass); darkQuad(x - 0.0385, dm - 0.2, dm + 0.2, b1 - CPH * 0.66, b1 - CPH * 0.42, srgb([0.2, 0.25, 0.3]));
    const y0 = b0 + 0.07, y1 = b1 - CPH - G, w0 = a0 + 0.27, w1 = a1 - 0.27, v0 = y0 + (micro ? 0.24 : 0.27), v1 = y1 - (micro ? 0.3 : 0.36), P = 0.055;
    bx(x - P, x + 0.005, y0, v0, a0 + 0.008, a1 - 0.008, brushed); bx(x - P, x + 0.005, v1, y1, a0 + 0.008, a1 - 0.008, brushed);
    bx(x - P, x + 0.005, v0, v1, a0 + 0.008, w0, brushed); bx(x - P, x + 0.005, v0, v1, w1, a1 - 0.008, brushed);
    bx(x - P + 0.014, x, v0, v1, w0, w1, glass);                                             // the window, set back in the steel
    bx(x - 0.03, x + 0.005, b0, b0 + 0.058, a0 + 0.008, a1 - 0.008, brushed);                  // the kick strip
    bx(x - P - 0.004, x - P, b0 + 0.14, b0 + 0.19, dm - 0.11, dm + 0.11, glass);               // the badge
    const hy = y1 - (micro ? 0.13 : 0.16), hl = (a1 - a0) - 0.22, h = new THREE.CylinderGeometry(0.042, 0.042, hl, 20); h.rotateX(Math.PI / 2); h.translate(x - P - 0.155, hy, dm); brushed.push(h);
    for (const d of [-1, 1]) { const c = new THREE.CylinderGeometry(0.049, 0.049, 0.05, 20); c.rotateX(Math.PI / 2); c.translate(x - P - 0.155, hy, dm + d * hl / 2); brushed.push(c);
      const p = new THREE.CylinderGeometry(0.03, 0.036, 0.15, 14); p.rotateZ(Math.PI / 2); p.translate(x - P - 0.075, hy, dm + d * (hl / 2 - 0.09)); brushed.push(p); }
  };

  { const { XB, XT, XF, XU, S0, S1, N0, N1, TOP, CROWN } = PANTRY.east, i = v => v / 12;
    const CB = 2.87, CT = 3.0, UB = 4.74, TOE = 0.24;              // counter underside / top, the uppers' underside, toe kick
    const F0 = N0 - i(3);                                          // the filler pier between the counter and the right tower
    // left tower: base under the counter (24 in deep), above it the 20 in tower
    bx(XF + 0.25, XB, 0, TOE, S0, S1); bx(XF, XB, TOE, CB, S0, S1);
    { const o1 = [S0 + i(1), S1 - i(1), 1.73, 2.78], o2 = [S0 + i(1), S1 - i(1), 0.32, 1.70];
      frame(XF, S0, S1, TOE, CB, [o1, o2]); front(XF, o1, { h: 1.05 }); front(XF, o2, { h: 1.05 }); }
    bx(XT, XB, CT, TOP, S0, S1);
    { const og = [S0 + i(1), S1 - i(1), CT + 0.04, 6.98], ou = [S0 + i(1), S1 - i(1), 7.07, 9.26];
      frame(XT, S0, S1, CT, TOP, [og, ou]); pairIn(XT, og, { v: 0.7, y: 3.62 }); pairIn(XT, ou, { k: 1, y: 7.25 }); }
    // the middle base run
    bx(XF + 0.25, XB, 0, TOE, S1, F0); bx(XF, XB, TOE, CB, S1, F0);
    { const avail = F0 - S1 - i(5) - 2.0, W1 = avail * 24 / 65, W2 = avail * 20.5 / 65;
      const z = [S1 + i(1)]; for (const w of [W1, W2, W2, 2.0]) { z.push(z[z.length - 1] + w); z.push(z[z.length - 1] + i(1)); }
      const rows = [[2.02, 2.78], [1.17, 1.93], [0.32, 1.08]], ops = [];
      for (let c = 0; c < 3; c++) for (const [y0, y1] of rows) { const o = [z[2 * c], z[2 * c + 1], y0, y1]; ops.push(o);
        if (c === 0) notched(XF, o); else front(XF, o, { k2: Math.min(0.25, (o[1] - o[0]) * 0.2) }); }
      const of = [z[6], z[7], 0.32, 2.78]; ops.push(of); front(XF, of, { v: 1.55, y: 1.55 }, z[6] + 0.13);
      frame(XF, S1, F0, TOE, CB, ops); }
    // the filler pier: flush with the base below the counter, with the tower above it
    bx(XF + 0.25, XB, 0, TOE, F0, N0); bx(XF - FD, XB, TOE, CB, F0, N0); bx(XT - FD, XB, CT, TOP, F0, N0);
    // stone: 2 cm top with a 4 cm mitred edge, over the left tower's base, the middle run and the filler, to the right tower
    bx(XF - 0.1, XB, CT - 0.035, CT, S0, N0, stone); bx(XF - 0.1, XF - 0.035, CB, CT - 0.035, S0, N0, stone);
    // owner, 19 Dec 2026: the backsplash tile about four times the old 2 in mosaic - 8 in charcoal squares, counter to uppers
    mosaic(XB, S1, F0, CT, UB, 8 / 12, 1 / 8 / 12);
    // uppers over the middle: two bays, each a pair of 3'0" doors under a pair of 2'3" doors, a light rail under
    bx(XU, XB - 0.05, UB, TOP, S1, F0); bx(XU - 0.05, XU, UB - 0.06, UB + 0.03, S1, F0);
    { const m = (S1 + F0) / 2, bays = [[S1 + i(0.5), m - i(0.5)], [m + i(0.5), F0 - i(0.5)]], ops = [];
      for (const [z0, z1] of bays) { const lo = [z0, z1, UB + 0.04, 7.64], hi = [z0, z1, 7.73, 9.26]; ops.push(lo, hi);
        pairIn(XU, lo, { k: 1, y: UB + 0.22 }); pairIn(XU, hi, { k: 1, y: 7.9 }); }
      frame(XU, S1, F0, UB, TOP, ops); }
    // right tower: two drawers, the oven, the microwave, two tiers of doors
    bx(XT + 0.25, XB, 0, TOE, N0, N1); bx(XT, XB, TOE, TOP, N0, N1);
    { const zz = [N0 + i(1), N1 - i(1)], d1 = [...zz, 0.32, 1.02], d2 = [...zz, 1.12, 1.81], ov = [...zz, 1.90, 3.36], mi = [...zz, 3.51, 4.95];
      const lo = [...zz, 5.08, 7.57], hi = [...zz, 7.82, 9.26];
      frame(XT, N0, N1, TOE, TOP, [d1, d2, ov, mi, lo, hi]);
      front(XT, d1, { k2: 0.3 }); front(XT, d2, { k2: 0.3 }); appliance(XT, ov); appliance(XT, mi, true);
      pairIn(XT, lo, { k: 1, y: 5.25 }); pairIn(XT, hi, { k: 1, y: 7.98 }); }
    // the cove crown: across the towers and the filler at their face, stepping back over the middle uppers with returns
    cove(XT - FD, S0, S1, TOP, CROWN, false, true); cove(XT - FD, F0, N1, TOP, CROWN, true, false);
    cove(XU - FD, S1, F0, TOP, CROWN, false, false);
    bx(XT, XB, TOP, CROWN - 0.02, S0, S1); bx(XT, XB, TOP, CROWN - 0.02, F0, N1); bx(XU, XB, TOP, CROWN - 0.02, S1, F0);   // blocking behind the crown
  }

  // ── under the stair ── a flat sloped ceiling from the pantry's ceiling down to a short wall over the dog's door
  const SL = PANTRY.slope, slopeY = z => SL.Y + SL.K * (SL.Z - z), slopeZ = y => SL.Z - (y - SL.Y) / SL.K;
  const C = casework();                                                            // unlit, like the kitchen's: the scene's floor bounce turned the slope brown
  { const zt = slopeZ(SL.TOP), zc = -33.19, X2 = 37.52, seg = (z0, z1, x1) => C.patch([SL.X0, slopeY(z0), z0], [x1 - SL.X0, 0, 0], [0, slopeY(z1) - slopeY(z0), z1 - z0], [0, -1, -SL.K], 1, 8, (_, y) => 1.16 + 0.03 * (y - SL.Y));
    seg(SL.Z, zc, SL.X1); seg(zc, zt, X2); C.patch([SL.X0, PANTRY.end.H - 0.02, SL.Z - 0.004], [SL.X1 - SL.X0, 0, 0], [0, SL.Y - PANTRY.end.H + 0.02, 0], [0, 0, -1], 1, 6, (_, y) => 1.02 - 0.09 * (y - 3.6) / 1.5); }   // the slope, and the short wall over the crate
  { const x = 37.515, z1 = -36.56, n = 14; for (let k = 0; k < n; k++) { const a = SL.Z + (z1 - SL.Z) * k / n, b = SL.Z + (z1 - SL.Z) * (k + 1) / n; const y = Math.min(SL.TOP, slopeY(b));      // the stair's inner side, one flat sheet
      C.patch([x, 0, b], [0, y, 0], [0, 0, a - b], [-1, 0, 0], 1, 6, (_, yy) => 1.0 - 0.05 * Math.max(0, 1 - yy / 1.2)); }
    C.patch([x, 0, z1], [37.86 - x, 0, 0], [0, SL.TOP, 0], [0, 0, -1]); }
  // ── west open shelving: two bays of 12 in shelves in 1 1/2 in frames, evenly spaced, cut off under the slope ──
  { const { XB, XF, Z0, Z1 } = PANTRY.shelves, D = 1.5 / 12, mid = (Z0 + Z1) / 2, TOP = 9.9, zc = slopeZ(TOP), deep = x => 0.98 - 0.26 * Math.min(1, (XF - x) / 0.9);
    const post = z => C.box(XB, XF, 0, Math.min(TOP, slopeY(z + D / 2) - 0.02), z - D / 2, z + D / 2);
    post(Z0 + D / 2); post(mid); post(Z1 - D / 2 - 0.004);
    for (let k = 0, n = 24; k < n; k++) { const z = Z0 + (Z1 - Z0) * k / n, w = (Z1 - Z0) / n; C.patch([XB + 0.02, 0, z], [0, Math.min(TOP, slopeY(z + w)), 0], [0, 0, w], [1, 0, 0], 1, 1, () => 0.76); }     // the back
    { const h = [0, -1, -SL.K], a = slopeY(Z1) - 0.02, len = [0, TOP - a, Math.max(Z0, zc) - Z1]; C.patch([XF, a - D, Z1], len, [0, D, 0], [1, 0, 0]); C.patch([XB, a - D, Z1], [XF - XB, 0, 0], len, h, 4, 1, deep);        // the frame's raked head
      if (zc > Z0 + 0.01) C.box(XB, XF, TOP - D, TOP, Z0, zc); }
    C.box(XB, XF - 0.02, 0, 0.1, Z0, Z1);
    for (let k = 0; k < 8; k++) { const y = 1.42 + 1.147 * k; for (const [z0, z1] of [[Z0 + D, mid - D / 2], [mid + D / 2, Z1 - D]]) { const lim = Math.min(z1, slopeZ(y + 0.2)); if (lim - z0 < 0.25) continue;
      const x0 = XB + 0.02, x1 = XF - 0.015, X = [x1 - x0, 0, 0], L = [0, 0, lim - z0]; C.patch([x0, y + D / 2, z0], X, L, [0, 1, 0], 4, 1, deep); C.patch([x0, y - D / 2, z0], X, L, [0, -1, 0], 4, 1, x => deep(x) * 0.98); C.patch([x1, y - D / 2, z0], [0, D, 0], L, [1, 0, 0]); } }
  }

  // ── the dog's door: a 1 1/2 in frame the width of the passage, two sliding shaker panels with brass mesh, the space behind ──
  const mesh2 = [];
  { const { X0, X1, Z, BACK, H } = PANTRY.end, FR = 0.125, m = (X0 + X1) / 2, dk = srgb([0.34, 0.33, 0.31]), dk2 = srgb([0.2, 0.17, 0.14]);
    C.box(X0, X1, H - FR, H, Z - 0.02, Z + 0.12); C.box(X0, X0 + FR, 0, H - FR, Z - 0.02, Z + 0.12); C.box(X1 - FR, X1, 0, H - FR, Z - 0.02, Z + 0.12); C.box(X0, X1, 0, 0.09, Z - 0.02, Z + 0.12);
    const wall = (P, c) => { for (const k of [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]) { tile.p.push(...P[k]); tile.n.push(0, 0, -1); tile.c.push(...c); } };       // the space behind: dim walls, the floor's own browns
    wall([[X0, 0, BACK], [X1, 0, BACK], [X1, SL.Y, BACK], [X0, SL.Y, BACK]], dk); wall([[X0 + 0.01, 0, Z], [X0 + 0.01, 0, BACK], [X0 + 0.01, H, BACK], [X0 + 0.01, H, Z]], dk); wall([[X1 - 0.01, 0, Z], [X1 - 0.01, 0, BACK], [X1 - 0.01, H, BACK], [X1 - 0.01, H, Z]], dk);
    wall([[X0, 0.045, Z], [X1, 0.045, Z], [X1, 0.045, BACK], [X0, 0.045, BACK]], dk2); wall([[X0, H, Z], [X1, H, Z], [X1, H, BACK], [X0, H, BACK]], dk);
    const line = (x0, x1, y0, y1, z, k = 0.5) => C.patch([x0, y0, z], [x1 - x0, 0, 0], [0, y1 - y0, 0], [0, 0, -1], 1, 1, () => k);          // the joints that let the frame and panels read
    line(X0, X1, H - 0.004, H + 0.012, Z - 0.0215); line(X0 + FR - 0.012, X1 - FR + 0.012, H - FR - 0.012, H - FR + 0.004, Z - 0.0215); for (const x of [X0 + FR - 0.012, X1 - FR]) line(x, x + 0.012, 0.09, H - FR, Z - 0.0215); line(m + 0.085, m + 0.1, 0.1, H - FR, Z + 0.0585);
    for (const [a, b, zf] of [[X0 + FR, m + 0.085, Z + 0.0], [m - 0.085, X1 - FR, Z + 0.06]]) {                                           // the right panel slides behind the left
      const y0 = 0.1, y1 = H - FR - 0.01, st = 2 / 12, br = 0.42, t = 0.05, w0 = a + st, w1 = b - st, v0 = y0 + br, v1 = y1 - st;
      C.box(a, b, y0, v0, zf, zf + t); C.box(a, b, v1, y1, zf, zf + t); C.box(a, w0, v0, v1, zf, zf + t); C.box(w1, b, v0, v1, zf, zf + t);
      line(w0 - 0.008, w0, v0 - 0.008, v1 + 0.008, zf - 0.001, 0.68); line(w1, w1 + 0.008, v0 - 0.008, v1 + 0.008, zf - 0.001, 0.68); line(w0, w1, v0 - 0.008, v0, zf - 0.001, 0.68); line(w0, w1, v1, v1 + 0.008, zf - 0.001, 0.68);
      for (const r of [[w0, w1, v0, v0 + 0.02], [w0, w1, v1 - 0.02, v1], [w0, w0 + 0.02, v0, v1], [w1 - 0.02, w1, v0, v1]]) C.box(...r, zf + 0.012, zf + 0.03);        // a bead holding the mesh
      const W = w1 - w0, V = v1 - v0, p = 0.128, sl = 1.18;                                          // the diamond mesh: flat brass wire both ways
      for (const d of [1, -1]) for (let k = -Math.ceil(V / sl / p); k <= Math.ceil(W / p); k++) { const u0 = k * p; let ta = Math.max(0, -u0 * sl), tb = Math.min(V, (W - u0) * sl); if (tb - ta < 0.03) continue;
        const A = [u0 + ta / sl, ta], B = [u0 + tb / sl, tb], fx = u => (d > 0 ? w0 + u : w1 - u), L = Math.hypot(B[0] - A[0], B[1] - A[1]), g = new THREE.BoxGeometry(0.0135, L, 0.006); g.rotateZ(-d * Math.atan2(B[0] - A[0], B[1] - A[1])); g.translate((fx(A[0]) + fx(B[0])) / 2, v0 + (A[1] + B[1]) / 2, zf + 0.022 + d * 0.003); mesh2.push(g); } }
    { const c = new THREE.CylinderGeometry(0.017, 0.017, 0.62, 12), x = X0 + FR + 0.085; c.translate(x, 2.95, Z - 0.095); mesh2.push(c); for (const y of [2.72, 3.18]) { const p = new THREE.CylinderGeometry(0.014, 0.02, 0.09, 10); p.rotateX(Math.PI / 2); p.translate(x, y, Z - 0.045); mesh2.push(p); } }
  }

  const g = new THREE.Group(); g.name = 'PantryCabinetry'; g.add(C.mesh(underColor || paintColor, clip, 'PantryUnderStair'));
  const clean = (list, keepUv) => mergeGeometries(list.map(q => { if (!keepUv) q.deleteAttribute('uv'); const n = q.index ? q.toNonIndexed() : q; if (!n.attributes.normal) n.computeVertexNormals(); return n; }));
  const pm = new THREE.MeshStandardMaterial({ color: new THREE.Color(paintColor), roughness: 0.6, ...cp });   // as the shelf wall's uppers
  const mesh = new THREE.Mesh(clean(paint), pm); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
  const bg = clean(brass); bg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(bg.attributes.position.count * 2), 2));
  g.add(new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: '#a9864a', metalness: 0.85, roughness: 0.32, envMapIntensity: 1.4, ...cp })));
  const sg = clean(stone); triplanar(sg, 2);                     // the photo is 2 ft of stone
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(tile.p, 3));
  tg.setAttribute('normal', new THREE.Float32BufferAttribute(tile.n, 3)); tg.setAttribute('color', new THREE.Float32BufferAttribute(tile.c, 3));
  const tm = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, ...cp }));   // merges with the flat paint
  tm.receiveShadow = true; g.add(tm);
  { const bg = clean(brushed); triplanar(bg, 1.4); const bm = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ map: brushedMap(), color: '#e2e4e6', metalness: 0.6, roughness: 0.32, envMapIntensity: 0.85, emissive: '#1d1f22', ...cp })); bm.castShadow = true; g.add(bm); }
  { const q = clean(mesh2); q.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2)); g.add(new THREE.Mesh(q, polished(BRASS, clip))); }
  if (steel.length) { const st = clean(steel); g.add(new THREE.Mesh(st, new THREE.MeshStandardMaterial({ color: '#dfe2e5', metalness: 0.6, roughness: 0.3, emissive: '#2e3135', ...cp }))); }
  if (glass.length) { const gl = clean(glass); g.add(new THREE.Mesh(gl, new THREE.MeshStandardMaterial({ color: '#0a0b0d', metalness: 0.3, roughness: 0.1, envMapIntensity: 1.3, ...cp }))); }
  const sm = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ map: stoneMap || null, color: stoneMap ? '#ffffff' : '#ece6dc', roughness: 0.22, metalness: 0, envMapIntensity: 0.7, ...cp }));
  sm.receiveShadow = true; g.add(sm);
  return g;
}
