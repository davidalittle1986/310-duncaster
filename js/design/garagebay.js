// The garage's third bay closed off (owner, 19 Dec 2026, from a site photo and a mark-up of the plan): a wall across
// the bay with a cased opening for a pair of 2'-8" x 8'-0" one-panel swing doors, and an 8 ft cabinet either side of
// it on the garage face, against the side walls. Each cabinet, floor up: a plinth, a pair of doors, two drawers, an
// open niche lined in walnut (the owner's own veneer, from the photo: tools/make_garage_walnut.py) with a
// light along its head, a pair of upper doors, a flat cap over a cove. Doors and drawers sit flush in the frame,
// each a recessed panel with a bead round it; the casing is a back-banded profile mitred at the head, on both faces of
// the wall. Cabinets, casing, jambs and doors in one dark grey matched to the photo; no knobs or pulls on the
// cabinets (none are on yet in the photo); the swing doors hang on dark bronze butts, swing into the closed-off bay
// and have bronze knobs. The bay's back wall gets a clean face: the bake carried the game room's blue-grey across it.
// Plan feet on world axes (x, height, -plan y). Returns { built }, to merge with the other hand-built parts, and
// { doors }, which keep their own draws so a walkthrough can stand them open (view3d.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BAY, bayOpening } from './garagebay_dims.js';

// the cabinets, casing and doors: a deep neutral grey matched by eye to the photo, taken a little cool because the
// scene's warm light warms it (as the pantry's paint)
export const GARAGE_GREY = '#4b4d50';
// the new wall: unlit and not tone mapped, in the garage walls' paint as it renders there (owner, 19 Dec 2026: the garage
// and the workroom painted the cabinets' grey through); the workroom side a shade darker, as its own walls are
const WALL_PAINT = '#5a5856', WORKROOM_SHADE = 0.86;
const IN = 1 / 12;
// the casing, outer edge to the opening: [in from the outer edge, out from the wall] in inches, material to the right
const CASING = [[0, 0], [0, 0.95], [0.08, 1.05], [0.7, 1.05], [0.78, 0.98], [0.86, 0.87], [0.97, 0.79], [1.1, 0.74], [1.25, 0.72],
  [4.7, 0.6], [4.72, 0.68], [4.8, 0.76], [4.92, 0.8], [5.04, 0.76], [5.12, 0.68], [5.14, 0.6], [5.22, 0.55], [5.3, 0.5],
  [5.92, 0.5], [6.0, 0.42], [6.04, 0.38], [6.04, 0]];
// the cabinets' cap: [out from the face, height] in inches - the top, its eased edge, the face, a cove under it
const CAP = [[0, 96], [0.8, 96], [0.92, 95.97], [0.99, 95.88], [1.0, 95.72], [1.0, 91.125], [0.65, 91.125],
  ...[1, 2, 3, 4, 5].map(i => { const t = i / 6 * Math.PI / 2; return [0.65 - 0.625 * Math.sin(t), 90.5 + 0.625 * Math.cos(t)]; }), [0, 90.5]];
// a knob and its rose: [radius, out from the door] in inches, turned
const KNOB = [[0.001, 0], [1.3, 0], [1.32, 0.06], [1.3, 0.16], [1.2, 0.26], [0.95, 0.33], [0.55, 0.38], [0.38, 0.46], [0.33, 0.6],
  [0.33, 1.25], [0.42, 1.42], [0.72, 1.56], [0.98, 1.72], [1.1, 1.92], [1.12, 2.1], [1.06, 2.3], [0.88, 2.48], [0.58, 2.6], [0.001, 2.64]];

// a profile swept along a path with mitred corners. path: points; n: each segment's unit normal in the path's plane
// (the profile's first axis); W: the unit normal out of that plane (its second). Normals run smooth across the
// profile except where it turns more than 45 degrees.
function sweep(path, n, W, prof) {
  const m = path.map((_, k) => { if (k === 0) return n[0].clone(); if (k === path.length - 1) return n.at(-1).clone();
    const a = n[k - 1], b = n[k]; return a.clone().add(b).divideScalar(1 + a.dot(b)); });
  const en = []; for (let i = 0; i < prof.length - 1; i++) {
    const td = prof[i + 1][0] - prof[i][0], th = prof[i + 1][1] - prof[i][1], l = Math.hypot(td, th) || 1; en.push([-th / l, td / l]); }
  const pn = (i, j) => { const e = en[i], o = en[j === i ? i - 1 : i + 1];
    if (!o || e[0] * o[0] + e[1] * o[1] < 0.7) return e; const s = [e[0] + o[0], e[1] + o[1]], l = Math.hypot(...s); return [s[0] / l, s[1] / l]; };
  const pos = [], nor = [], u = new THREE.Vector3(), v = new THREE.Vector3();
  const tri = (p, q, r, np, nq, nr) => { u.subVectors(q, p).cross(v.subVectors(r, p));
    if (u.dot(np.clone().add(nr)) < 0) { [q, r] = [r, q]; [nq, nr] = [nr, nq]; }
    for (const x of [p, q, r]) pos.push(x.x, x.y, x.z); for (const x of [np, nq, nr]) nor.push(x.x, x.y, x.z); };
  for (let k = 0; k < path.length - 1; k++) for (let i = 0; i < prof.length - 1; i++) {
    const P = (kk, j) => path[kk].clone().addScaledVector(m[kk], prof[j][0]).addScaledVector(W, prof[j][1]);
    const N = j => { const q = pn(i, j); return n[k].clone().multiplyScalar(q[0]).addScaledVector(W, q[1]); };
    const a = P(k, i), b = P(k + 1, i), c = P(k + 1, i + 1), d = P(k, i + 1), na = N(i), nd = N(i + 1);
    tri(a, b, c, na, na, nd); tri(a, c, d, na, nd, nd);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

export function buildGarageBay(clip, { walnutMap } = {}) {
  const { XW, XE, YS, YN, YB, YJ, H, CW, CD, DW, DH } = BAY, { XL, XR, HJ } = bayOpening(), cp = { clippingPlanes: [clip] };
  const T = 0.75 * IN, YF = YS - CD, YFF = YF + T, REC = 0.3 * IN, REV = 3 / 16 * IN, GAP = 1 / 8 * IN;
  const yLN = YN - IN / 16, yLS = yLN - 1.75 * IN;                  // the leaves, swinging north: their bay and garage faces
  const P = [], WALL = [], WAL = [], LED = [], D = [], BR = [];        // paint, wall, walnut, the niche lights; door paint, bronze
  // a box by plan extents: x, plan y, height
  const B = (x0, x1, y0, y1, z0, z1, list, seg) => { const g = seg ? new THREE.BoxGeometry(x1 - x0, z1 - z0, y1 - y0, ...seg) : new THREE.BoxGeometry(x1 - x0, z1 - z0, y1 - y0);
    g.translate((x0 + x1) / 2, (z0 + z1) / 2, -(y0 + y1) / 2); list.push(g); return g; };
  // a bead round a rectangle on a face at plan y = yf: four rods half sunk in it
  const bead = (list, x0, x1, z0, z1, yf, r) => {
    for (const z of [z0, z1]) { const c = new THREE.CylinderGeometry(r, r, x1 - x0, 8, 1, true); c.rotateZ(Math.PI / 2); c.translate((x0 + x1) / 2, z, -yf); list.push(c); }
    for (const x of [x0, x1]) { const c = new THREE.CylinderGeometry(r, r, z1 - z0, 8, 1, true); c.translate(x, (z0 + z1) / 2, -yf); list.push(c); }
  };
  // a cabinet door or drawer front, flush in the frame: stiles and rails fw wide round a panel set back, a bead round the panel
  const front = (x0, x1, z0, z1, fw) => {
    B(x0, x0 + fw, YF, YFF, z0, z1, P); B(x1 - fw, x1, YF, YFF, z0, z1, P);
    B(x0 + fw, x1 - fw, YF, YFF, z0, z0 + fw, P); B(x0 + fw, x1 - fw, YF, YFF, z1 - fw, z1, P);
    B(x0 + fw, x1 - fw, YF + REC, YFF, z0 + fw, z1 - fw, P);
    const o = 0.2 * IN; bead(P, x0 + fw + o, x1 - fw - o, z0 + fw + o, z1 - fw - o, YF + REC, 0.13 * IN);
  };

  // ── the wall: studs and board, the rough opening a little bigger than the jambs ──
  const RO = 0.25 * IN, xl = XL - T - RO, xr = XR + T + RO, zt = HJ + T + RO;
  const seg = (w, h) => [Math.max(2, Math.ceil(w / 0.5)), Math.max(2, Math.ceil(h / 0.5)), 1];
  B(XW, xl, YS, YN, 0, H, WALL, seg(xl - XW, H)); B(xr, XE, YS, YN, 0, H, WALL, seg(XE - xr, H)); B(xl, xr, YS, YN, zt, H, WALL, seg(xr - xl, H - zt));
  // the bay's back wall: one of the bake's two triangles across the whole rear wall took the game room's blue-grey,
  // so the bay's part of it is faced over in the new wall's paint, just proud of it
  { const g = new THREE.PlaneGeometry(XE - XW, H, ...seg(XE - XW, H).slice(0, 2)); g.translate((XW + XE) / 2, H / 2, -(YB - 0.01)); WALL.push(g); }
  // the outside corner where the garage wall jogs out to the bay: the two painted faces leave a hairline of the white
  // plaster under them there, so a 1/4 in cap of paint covers the arris
  B(XW - 0.02, XW + 0.004, YJ - 0.004, YJ + 0.02, 0, H, WALL);
  // jambs through the wall, and the stops the leaves close against
  B(XL - T, XL, YS, YN, 0, HJ + T, P); B(XR, XR + T, YS, YN, 0, HJ + T, P); B(XL, XR, YS, YN, HJ, HJ + T, P);
  { const sy = yLS - 1.375 * IN, so = 0.375 * IN;
    B(XL, XL + so, sy, yLS, 0, HJ, P); B(XR - so, XR, sy, yLS, 0, HJ, P); B(XL + so, XR - so, sy, yLS, HJ - so, HJ, P); }
  // the casing on both faces, from each cabinet's side to a 3/16 in reveal on the jamb
  for (const [yw, w] of [[YS, 1], [YN, -1]]) {
    const uL = XW + CW, uR = XE - CW, Wc = XL - REV - uL, vT = HJ + REV + Wc, k = Wc / (6.04 * IN), z = -yw;
    const path = [new THREE.Vector3(uL, 0, z), new THREE.Vector3(uL, vT, z), new THREE.Vector3(uR, vT, z), new THREE.Vector3(uR, 0, z)];
    P.push(sweep(path, [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, -1, 0), new THREE.Vector3(-1, 0, 0)], new THREE.Vector3(0, 0, w),
      CASING.map(([d, h]) => [d * IN * k, h * IN])));
  }

  // ── the two cabinets ──
  for (const [x0, x1, side] of [[XW, XW + CW, 1], [XE - CW, XE, -1]]) {        // side: which way the open end faces
    const xa = x0 + IN, xb = x1 - IN, xm = (xa + xb) / 2, r = IN / 16, ov = IN / 64;
    // the open end: one panel, floor to top and frame to wall; the parts beside it run a hair into it so no seam shows
    const [e0, e1] = side > 0 ? [x1 - T, x1] : [x0, x0 + T], i0 = side > 0 ? x0 : e1 - ov, i1 = side > 0 ? e0 + ov : x1;
    B(e0, e1, YF, YS, 0, 96 * IN, P);
    B(i0, i1, YF, YS, 0, 3.5 * IN, P);                                            // plinth, flush with the fronts
    if (side > 0) { B(x0, x0 + IN, YF, YFF, 3.5 * IN, 90.375 * IN, P); B(x1 - IN, e0 + ov, YF, YFF, 3.5 * IN, 90.375 * IN, P); }   // the frame's stiles
    else { B(e1 - ov, x0 + IN, YF, YFF, 3.5 * IN, 90.375 * IN, P); B(x1 - IN, x1, YF, YFF, 3.5 * IN, 90.375 * IN, P); }
    B(i0, i1, YFF, YS, 3.5 * IN, 42.25 * IN, P);                                  // carcass, lower
    if (side > 0) B(x0, x0 + T, YFF, YS, 42.25 * IN, 77.25 * IN, P); else B(x1 - T, x1, YFF, YS, 42.25 * IN, 77.25 * IN, P);   // the niche's wall side
    B(i0, i1, YFF, YS, 77.25 * IN, 96 * IN, P);                                   // carcass, upper: its top is the cabinet's
    B(i0, i1, YF, YFF, 90.375 * IN, 96 * IN, P);                                  // behind the cap
    B(xa, xb, YF, YFF, 41.875 * IN, 43 * IN, P); B(xa, xb, YF, YFF, 76.25 * IN, 76.75 * IN, P);   // rails under and over the niche
    front(xa + r, xm - GAP / 2, 3.625 * IN, 26.75 * IN, 2.25 * IN); front(xm + GAP / 2, xb - r, 3.625 * IN, 26.75 * IN, 2.25 * IN);   // doors
    front(xa + r, xb - r, 26.875 * IN, 34.25 * IN, 1.25 * IN); front(xa + r, xb - r, 34.375 * IN, 41.75 * IN, 1.25 * IN);              // drawers
    front(xa + r, xm - GAP / 2, 76.875 * IN, 90.375 * IN, 2 * IN); front(xm + GAP / 2, xb - r, 76.875 * IN, 90.375 * IN, 2 * IN);     // upper doors
    // the cap: along the front from the side wall, round the open end and back to the new wall
    { const xe = side > 0 ? x1 : x0, xw = side > 0 ? x0 : x1;
      P.push(sweep([new THREE.Vector3(xw, 0, -YF), new THREE.Vector3(xe, 0, -YF), new THREE.Vector3(xe, 0, -YS)],
        [new THREE.Vector3(0, 0, 1), new THREE.Vector3(side, 0, 0)], new THREE.Vector3(0, 1, 0), CAP.map(([d, h]) => [d * IN, h * IN]))); }
    // the niche, lined in walnut: back, sides, head and shelf, each its own piece of the veneer; the light behind the rail
    const ca = x0 + T + IN / 64, cb = x1 - T - IN / 64, cy0 = YFF, cy1 = YS - 0.5 * IN, cz0 = 43 * IN, cz1 = 76.25 * IN, flip = side > 0;
    const plane = (w, h, ws, hs, place, uv) => { const g = new THREE.PlaneGeometry(w, h, ws, hs); place(g);
      const p = g.attributes.position, t = g.attributes.uv; for (let i = 0; i < p.count; i++) t.setXY(i, ...uv(p.getX(i), p.getY(i), p.getZ(i))); WAL.push(g); };
    const fx = x => (x - ca) / (cb - ca), fz = y => (y - cz0) / (cz1 - cz0), fy = z => (-z - cy0) / (cy1 - cy0);
    plane(cb - ca, cz1 - cz0, 6, 8, g => g.translate((ca + cb) / 2, (cz0 + cz1) / 2, -cy1), (x, y) => [flip ? 1 - fx(x) : fx(x), fz(y)]);   // back
    plane(cy1 - cy0, cz1 - cz0, 4, 8, g => { g.rotateY(Math.PI / 2); g.translate(ca, (cz0 + cz1) / 2, -(cy0 + cy1) / 2); }, (x, y, z) => [0.05 + 0.45 * fy(z), 1 - fz(y)]);   // the sides: other leaves, figure upside down
    plane(cy1 - cy0, cz1 - cz0, 4, 8, g => { g.rotateY(-Math.PI / 2); g.translate(cb, (cz0 + cz1) / 2, -(cy0 + cy1) / 2); }, (x, y, z) => [0.95 - 0.45 * fy(z), 1 - fz(y)]);
    plane(cb - ca, cy1 - cy0, 6, 4, g => { g.rotateX(Math.PI / 2); g.translate((ca + cb) / 2, cz1, -(cy0 + cy1) / 2); }, (x, y, z) => [0.2 + 0.6 * fy(z), fx(x)]);   // head
    plane(cb - ca, cy1 - cy0, 6, 4, g => { g.rotateX(-Math.PI / 2); g.translate((ca + cb) / 2, cz0, -(cy0 + cy1) / 2); }, (x, y, z) => [0.3 + 0.6 * fy(z), fx(x)]);  // shelf
    B(xa, xb, YFF + 0.05 * IN, YFF + 0.55 * IN, cz1 - 0.3 * IN, cz1, LED);
  }

  // ── the pair of doors, closed: one-panel leaves, bead both faces, butts on the bay side, knobs at 36 in ──
  const leaf = (x0, x1) => {
    const z0 = 0.5 * IN, z1 = z0 + DH, s = 4.5 * IN, rt = 4.5 * IN, rb = 8.5 * IN;
    B(x0, x0 + s, yLS, yLN, z0, z1, D); B(x1 - s, x1, yLS, yLN, z0, z1, D);
    B(x0 + s, x1 - s, yLS, yLN, z1 - rt, z1, D); B(x0 + s, x1 - s, yLS, yLN, z0, z0 + rb, D);
    B(x0 + s, x1 - s, yLS + REC, yLN - REC, z0 + rb, z1 - rt, D);
    const o = 0.2 * IN; for (const yf of [yLS + REC, yLN - REC]) bead(D, x0 + s + o, x1 - s - o, z0 + rb + o, z1 - rt - o, yf, 0.15 * IN);
  };
  const aL = XL + GAP, bL = aL + DW, bR = XR - GAP, aR = bR - DW;
  leaf(aL, bL); leaf(aR, bR);
  B(aR - 0.875 * IN, aR + 0.75 * IN, yLN, yLN + 0.375 * IN, 0.5 * IN, 0.5 * IN + DH, D);   // the astragal, on the active (east) leaf
  for (const x of [XL + IN / 16, XR - IN / 16]) for (const zc of [13.5, 50.5, 87.5]) {   // 4 in butts on the bay face, ball tips
    const y = yLN + 0.08 * IN, h = 0.78 * IN, r = 0.3 * IN;
    for (let i = 0; i < 5; i++) { const c = new THREE.CylinderGeometry(r, r, h, 16); c.translate(x, (zc - 2) * IN + i * (h + 0.025 * IN) + h / 2, -y); BR.push(c); }
    for (const e of [-1, 1]) { const s = new THREE.SphereGeometry(0.24 * IN, 14, 7); s.scale(1, 0.55, 1); s.translate(x, (zc + e * 2.06) * IN, -y); BR.push(s); }
  }
  const knob = KNOB.map(([r, t]) => new THREE.Vector2(r * IN, t * IN));
  for (const x of [bL - 2.375 * IN, aR + 2.375 * IN]) for (const [yf, w] of [[yLS, 1], [yLN, -1]]) {
    const g = new THREE.LatheGeometry(knob, 28); g.rotateX(w * Math.PI / 2); g.translate(x, 3, -yf); BR.push(g);
  }

  // merged per finish; the wall shaded in its corners and under the ceiling as the baked walls are
  // (positions snapped to 1/4096 ft, so faces that meet share their edges exactly and no crack shows between them)
  const clean = (list, keepUV) => { const g = mergeGeometries(list.map(q => { if (!keepUV) q.deleteAttribute('uv'); return q.index ? q.toNonIndexed() : q; }));
    const a = g.attributes.position.array; for (let i = 0; i < a.length; i++) a[i] = Math.round(a[i] * 4096) / 4096; return g; };
  const shade = (g, f) => { const p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const k = f(p.getX(i), p.getY(i), -p.getZ(i)); c[3 * i] = k[0]; c[3 * i + 1] = k[1]; c[3 * i + 2] = k[2]; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
  const built = new THREE.Group(); built.name = 'GarageBay';
  const paint = new THREE.MeshStandardMaterial({ color: new THREE.Color(GARAGE_GREY).multiplyScalar(0.8), roughness: 0.6, ...cp });
  const add = (grp, g, m, name) => { const o = new THREE.Mesh(g, m); o.name = name; o.castShadow = o.receiveShadow = true; grp.add(o); return o; };
  add(built, clean(P), paint, 'GarageBayPaint');
  add(built, shade(clean(WALL), (x, z, y) => { const a = (y > (YS + YN) / 2 ? WORKROOM_SHADE : 1) * (1 - 0.08 * Math.exp(-(H - z) / 0.6) - 0.12 * Math.exp(-(x - XW) / 0.8) - 0.12 * Math.exp(-(XE - x) / 0.8) - 0.08 * Math.exp(-z / 0.35));
    return [a, a, a]; }), new THREE.MeshBasicMaterial({ color: WALL_PAINT, vertexColors: true, toneMapped: false, ...cp }), 'GarageBayWall');
  // the niche light: brightest high on the back and sides, the head in its own shade, each face darker into its corners
  const NZ0 = 43 * IN, NZ1 = 76.25 * IN, NYB = YS - 0.5 * IN, e = 1e-3;
  add(built, shade(clean(WAL, true), (x, z, y) => {
    const head = Math.abs(z - NZ1) < e, shelf = Math.abs(z - NZ0) < e, back = Math.abs(y - NYB) < e, sideFace = !head && !shelf && !back;
    const dSide = Math.min(...[XW, XE - CW].map(x0 => Math.min(Math.abs(x - x0 - T), Math.abs(x0 + CW - T - x)))), dBack = NYB - y;
    const zr = Math.min(1, Math.max(0, (z - NZ0) / (NZ1 - NZ0)));
    let k = head ? 0.66 : shelf ? 0.7 : 0.98 + 0.45 * zr ** 1.6;                 // the shelf seen low and across, as in the photo
    if (!sideFace) k *= 1 - 0.2 * Math.exp(-dSide / 0.15);
    if (!back) k *= 1 - 0.2 * Math.exp(-dBack / 0.15);
    if (back || sideFace) k *= 1 - 0.12 * Math.exp(-(z - NZ0) / 0.12) - 0.1 * Math.exp(-(NZ1 - z) / 0.12);
    return [k, k * 0.97, k * 0.93]; }),
    new THREE.MeshStandardMaterial({ map: walnutMap || null, color: walnutMap ? '#f0caa0' : '#7a5238', roughness: 0.45, vertexColors: true, ...cp }), 'GarageBayWalnut');
  add(built, clean(LED), new THREE.MeshBasicMaterial({ color: '#fff0d8', toneMapped: false, ...cp }), 'GarageBayNicheLight');   // merges with the wall's draw
  const doors = new THREE.Group(); doors.name = 'GarageBayDoors';
  add(doors, clean(D), new THREE.MeshStandardMaterial({ color: new THREE.Color(GARAGE_GREY).multiplyScalar(0.8), roughness: 0.6, ...cp }), 'GarageBayLeaves');
  add(doors, clean(BR), new THREE.MeshStandardMaterial({ color: '#4b3b2d', metalness: 0.8, roughness: 0.36, envMapIntensity: 1.2, ...cp }), 'GarageBayBronze');
  return { built, doors };
}
