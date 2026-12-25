// The dining nook dressed after the owner's rendering (14 Dec 2026): the shelf wall's three bays filled with books
// (23 Dec 2026: restyled after the living room built-ins - a few cream books, stone, black and white vessels, framed
// sketches, black boxes, jute baskets along the bottom); the L window seat gets a piped upholstered
// cushion, linen pillows and two draped cream throws. Built in world feet. Flat-coloured parts carry their colour per
// vertex and share one draw with the painted built pieces, the pictures included.
import * as THREE from 'three';
import { sheenFabric, photoTex } from './shapes/common.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// the shelf wall (built in shelfwall.js; owner, 23 Dec 2026): board tops, board thickness, the clear height above each,
// the three bays (world z), front and back (world x)
const TOPS = [0, 1, 2, 3, 4, 5].map(k => 0.42 + k * 1.378);
export const NOOK = {
  shelves: TOPS, T: 0.145, clear: TOPS.map(() => 1.23), bays: [[-20.67, -17.717], [-17.537, -14.554], [-14.374, -11.39]], XF: 46.888, XB: 48.19,
  seatS: { x0: 40.86, x1: 48.38, z0: -7.62, z1: -6.12 }, seatE: { x0: 46.89, x1: 48.38, z0: -10.95, z1: -7.62 }, SEAT: 1.51,
};

function rand(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// owner, 23 Dec 2026: styled like the living room built-ins - oat, cream and stone bindings with the odd black one
const BOOK = ['#efe8da', '#e6dccb', '#d9cbb2', '#f4f1ea', '#cdbb9c', '#e9e4d8', '#d8cdb8', '#efe9dc', '#c9bda6', '#b9ab94', '#ddd3c0', '#2b2926'];

const MUTE = c => { const k = new THREE.Color(c), g = (k.r + k.g + k.b) / 3; return k.lerp(new THREE.Color(g * 1.02, g, g * 0.95), 0.35).multiplyScalar(0.84).getStyle(); };

export function buildNookDecor(clip, marks = []) {
  const cp = { clippingPlanes: [clip] }, r = rand(310);
  const flat = [], brass = [];                          // flat: geometries with a colour attribute
  const atlas = artAtlas(), px = atlas.getContext('2d').getImageData(0, 0, atlas.width, atlas.height).data;
  const col = (geo, c) => { geo = geo.index ? geo.toNonIndexed() : geo; if (!geo.attributes.normal) geo.computeVertexNormals();
    const k = new THREE.Color(c), n = geo.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[3 * i] = k.r; a[3 * i + 1] = k.g; a[3 * i + 2] = k.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); geo.deleteAttribute('uv'); return geo; };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  // shelf frame: s along the bay (world z, +s = +z), y up, d back from the shelf front (world x = XF + d)
  // a part made facing -x (the room) in a local frame (u across = +z, v up, w toward the room = -x)
  const place = (geo, s, y, d, yaw = 0, roll = 0, pitch = 0) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(NOOK.XF + d, y, s),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, -Math.PI / 2 + yaw, pitch, 'YXZ')), new THREE.Vector3(1, 1, 1));
    geo.applyMatrix4(m); return geo;
  };
  // in the local frame: x = across the shelf, y up, z toward the room. place() turns +z to -x and +x to +z.

  const book = (s, y, d, w, h, dep, c, lean = 0) => {          // lean: radians about the depth axis (tips along s)
    c = MUTE(c);
    const g = col(B(w, h, dep), c); g.translate(0, h / 2, 0);
    const parts = [g];
    if (r() < 0.75) {                                               // spine bands, a shade darker or gilt
      const bc = r() < 0.4 ? '#b8975a' : new THREE.Color(c).multiplyScalar(0.62).getStyle();
      for (const f of r() < 0.5 ? [0.12, 0.86] : [0.1, 0.18, 0.84]) { const b = col(B(w * 1.01, h * 0.025, 0.006), bc); b.translate(0, h * f, dep / 2 + 0.002); parts.push(b); }
    }
    const geo = mergeGeometries(parts); if (lean) geo.applyMatrix4(new THREE.Matrix4().makeRotationZ(lean));
    flat.push(place(geo, s, y, d));
  };
  const bookRun = (s0, s1, y, maxH, opts = {}) => {             // upright books from s0 to s1; returns the s reached
    let s = s0; const dep0 = 0.55 + r() * 0.2;
    while (s < s1 - 0.05) {
      const w = 0.05 + r() * 0.11, h = Math.min(maxH - 0.04, 0.58 + r() * 0.36), c = BOOK[Math.floor(r() * BOOK.length)];
      if (s + w > s1) break;
      const dep = dep0 + r() * 0.06; book(s + w / 2, y, 0.1 + dep / 2 + r() * 0.015, w, h, dep, c); s += w + 0.004;
    }
    if (opts.lean && s < s1 - 0.4) {                               // the last few lean against the run
      const ang = 0.3 + r() * 0.12, h = Math.min(maxH - 0.1, 0.66 + r() * 0.16);
      let at = s + h * Math.sin(ang);                                // the first one's top rests on the last upright
      for (let k = 0; k < 2 + Math.floor(r() * 2); k++) { const w = 0.06 + r() * 0.05;
        at += w / 2 / Math.cos(ang); book(at, y + w / 2 * Math.sin(ang), 0.1 + 0.3, w, h, 0.6, BOOK[Math.floor(r() * BOOK.length)], ang); at += w / 2 / Math.cos(ang) + 0.004; }
      s = at;
    }
    return s;
  };
  const stack = (s, y, d, n) => {                                  // books lying flat; returns the stack's top
    let top = y;
    for (let k = 0; k < n; k++) { const t = 0.05 + r() * 0.06, w = 0.62 + r() * 0.25 - k * 0.04, dp = 0.48 + r() * 0.16;
      const g = col(B(w, t, dp), MUTE(BOOK[Math.floor(r() * BOOK.length)])); g.translate(0, t / 2, 0);
      g.applyMatrix4(new THREE.Matrix4().makeRotationY((r() - 0.5) * 0.12)); flat.push(place(g, s + (r() - 0.5) * 0.04, top, d)); top += t; }
    return top;
  };
  const lathe = (pts, seg = 20) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
  const urn = (s, y, d, sc, metal) => {
    const g = lathe([[0, 0], [0.09, 0], [0.1, 0.03], [0.07, 0.06], [0.13, 0.16], [0.14, 0.24], [0.1, 0.31], [0.06, 0.34], [0.07, 0.38], [0, 0.38]].map(([a, b]) => [a * sc, b * sc]));
    if (metal) brass.push(place(g, s, y, d)); else flat.push(place(col(g, metal === false ? '#e9e4d8' : '#cfc6b2'), s, y, d));
  };
  const vase = (s, y, d, h, c) => flat.push(place(col(lathe([[0, 0], [0.07, 0], [0.11, h * 0.3], [0.09, h * 0.7], [0.05, h * 0.9], [0.06, h], [0, h]]), c), s, y, d));
  const candles = (s, y, d) => {
    for (const [ds, h] of [[-0.13, 0.42], [0, 0.55], [0.13, 0.36]]) {
      brass.push(place(lathe([[0, 0], [0.055, 0], [0.05, 0.02], [0.018, 0.05], [0.025, h * 0.4], [0.015, h * 0.45], [0.02, h * 0.9], [0.035, h], [0, h]], 14), s + ds, y, d + (ds ? 0.04 : -0.02)));
      flat.push(place(col(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 10).translate(0, h + 0.11, 0), '#f1ebdc'), s + ds, y, d + (ds ? 0.04 : -0.02)));
    }
  };
  const clock = (s, y, d) => {                                     // brass carriage-style clock, white face
    const g = new THREE.CylinderGeometry(0.15, 0.15, 0.07, 28).rotateX(Math.PI / 2); g.translate(0, 0.19, 0); brass.push(place(g, s, y, d));
    brass.push(place(new THREE.BoxGeometry(0.2, 0.05, 0.1).translate(0, 0.025, 0), s, y, d));
    brass.push(place(new THREE.TorusGeometry(0.05, 0.008, 6, 16).translate(0, 0.37, 0), s, y, d));
    const f = col(new THREE.CircleGeometry(0.12, 24), '#f3efe4'); f.translate(0, 0.19, 0.0355); flat.push(place(f, s, y, d));
    for (const [w, h, a] of [[0.012, 0.08, 0.5], [0.01, 0.1, 2.2]]) { const hd = col(B(w, h, 0.004), '#1d1b18'); hd.translate(0, h / 2, 0); hd.rotateZ(a); hd.translate(0, 0.19, 0.039); flat.push(place(hd, s, y, d)); }
  };
  const basket = (s, y, d, w, h, dp) => {                          // woven: bands of two tones, a darker rim
    const parts = [];
    const n = Math.round(h / 0.035);
    for (let k = 0; k < n; k++) { const b = col(B(w, h / n, dp), k % 2 ? '#6b5233' : '#806343'); b.translate(0, (k + 0.5) * h / n, 0); parts.push(b); }
    const rim = col(B(w + 0.03, 0.05, dp + 0.03), '#4f3b25'); rim.translate(0, h - 0.02, 0); parts.push(rim);
    flat.push(place(mergeGeometries(parts), s, y, d));
  };
  // a frame leaning on the back of the shelf; `pic` is the picture's cell in the art atlas
  let pic = 0;
  const frame = (s, y, w, h, fc) => {
    const t = 0.07, lean = 0.12, parts = [], dpt = 0.05;
    for (const [a, b, c2, d2] of [[-w / 2, w / 2, 0, t], [-w / 2, w / 2, h - t, h], [-w / 2, -w / 2 + t, 0, h], [w / 2 - t, w / 2, 0, h]]) {
      const g = col(B(b - a, d2 - c2, dpt), fc); g.translate((a + b) / 2, (c2 + d2) / 2, 0); parts.push(g); }
    const mat = col(B(w - 2 * t, h - 2 * t, 0.01), '#efe9db'); mat.translate(0, h / 2, -0.012); parts.push(mat);
    const g = mergeGeometries(parts); g.applyMatrix4(new THREE.Matrix4().makeRotationX(-lean));
    const back = NOOK.XB - NOOK.XF - 0.12 - Math.sin(lean) * h;
    flat.push(place(g, s, y, back));
    // the picture: a fine grid coloured from its cell of the atlas, so it shares the flat-colour draw
    const iw = w - 2 * t - 0.12, ih = h - 2 * t - 0.12, q = new THREE.PlaneGeometry(iw, ih, 40, 32); q.translate(0, h / 2, -0.005);
    const cell = pic++ % 8, uv = q.attributes.uv, ca = new Float32Array(uv.count * 3), k = new THREE.Color();
    for (let i = 0; i < uv.count; i++) {
      const X = Math.min(atlas.width - 1, Math.floor((cell % 4 + uv.getX(i)) / 4 * atlas.width)), Y = Math.min(atlas.height - 1, Math.floor((1 - (Math.floor(cell / 4) + uv.getY(i)) / 2) * atlas.height));
      const s = [0, 0, 0]; for (let a = -3; a <= 3; a += 3) for (let b = -3; b <= 3; b += 3) {                       // averaged, so the grid doesn't show as blocks
        const cx = Math.floor(X / 256), cy = Math.floor(Y / 256), o = (Math.min(cy * 256 + 255, Math.max(cy * 256, Y + b)) * atlas.width + Math.min(cx * 256 + 255, Math.max(cx * 256, X + a))) * 4; for (let e = 0; e < 3; e++) s[e] += px[o + e] / 2295; }
      k.setRGB(...s, THREE.SRGBColorSpace).multiplyScalar(0.9); ca.set([k.r, k.g, k.b], i * 3);
    }
    q.deleteAttribute('uv'); q.setAttribute('color', new THREE.BufferAttribute(ca, 3));
    q.applyMatrix4(new THREE.Matrix4().makeRotationX(-lean)); flat.push(place(q.toNonIndexed(), s, y, back));
  };

  // ─── the shelves: a few quiet pieces to each, with air between, in the living room's stone, black, oak and cream ───
  const Yr = k => NOOK.shelves[k]; let row = 0;
  const mark = (z, d, rz, rx = rz) => marks.push({ row, x: NOOK.XF + d, z, rx, rz });
  const spline = (ctrl, n = 22) => new THREE.SplineCurve(ctrl.map(([a, b]) => new THREE.Vector2(a, b))).getPoints(n).map(q => [Math.max(0.002, q.x), q.y]);
  const STONE = '#a59d90', WHITE = '#e9e5db', BLACK = '#262421', OAK = '#b8946a', JUTE = '#b59873';
  const PROF = {                                                  // the living room's vessels (shelfdecor.js), as [radius, height]
    jug: [[0.17, 0], [0.24, 0.12], [0.26, 0.3], [0.2, 0.5], [0.11, 0.62], [0.1, 0.7], [0.13, 0.76]], tall: [[0.13, 0], [0.18, 0.18], [0.19, 0.42], [0.15, 0.66], [0.09, 0.82], [0.085, 0.9], [0.11, 0.95]],
    moon: [[0.08, 0], [0.2, 0.08], [0.22, 0.2], [0.17, 0.33], [0.07, 0.42], [0.05, 0.47], [0.06, 0.5]], pot: [[0.12, 0], [0.2, 0.1], [0.21, 0.2], [0.15, 0.32], [0.12, 0.34], [0.13, 0.37]],
    foot: [[0.13, 0], [0.11, 0.05], [0.09, 0.1], [0.16, 0.14], [0.3, 0.24], [0.34, 0.34]], wood: [[0.12, 0], [0.15, 0.06], [0.13, 0.16], [0.16, 0.26], [0.17, 0.3]] };
  const pot = (kind, z, d, c, sc = 1, up = 0) => { const pr = spline(PROF[kind]), [er, ey] = pr[pr.length - 1];
    const g = lathe([[0.001, 0], ...pr, [er - 0.018, ey - 0.01], [er - 0.02, ey - 0.09], [0.001, ey - 0.1]], 32); g.scale(sc, sc, sc);
    flat.push(place(col(g, c), z, Yr(row) + up, d)); if (!up) mark(z, d, PROF[kind][0][0] * sc); };
  const loop = (z, d, y0, y1, out, c, side = 1) => { const V = (a, b) => new THREE.Vector3(side * a, b, 0);   // a jug's handle
    flat.push(place(col(new THREE.TubeGeometry(new THREE.CubicBezierCurve3(V(out - 0.04, y1), V(out + 0.2, y1 + 0.04), V(out + 0.16, y0), V(out - 0.03, y0)), 20, 0.026, 8), c), z, Yr(row), d)); };
  const books = (z0, z1) => { const e = bookRun(z0, z1, Yr(row), 0.98); mark((z0 + e) / 2, 0.42, (e - z0) / 2, 0.3); return e; };
  const pile = (z, d, n) => { mark(z, d, 0.36, 0.28); return stack(z, Yr(row), d, n) - Yr(row); };
  const art = (z, w, h, fc) => { frame(z, Yr(row), w, h, fc); mark(z, NOOK.XB - NOOK.XF - 0.16 - Math.sin(0.12) * h, w / 2, 0.05); };
  const boxes = (z, d) => { for (const [w, h, dp, y, yaw] of [[0.8, 0.3, 0.56, 0, 0.05], [0.62, 0.22, 0.43, 0.3, -0.06]]) {
      flat.push(place(col(B(w, h, dp).translate(0, h / 2, 0), BLACK), z, Yr(row) + y, d, yaw)); const lid = col(B(w + 0.012, 0.012, dp + 0.012).translate(0, h * 0.72, 0), '#3a3733'); flat.push(place(lid, z, Yr(row) + y, d, yaw));
      brass.push(place(B(0.1, 0.022, 0.02).translate(0, h / 2, dp / 2 + 0.008), z, Yr(row) + y, d, yaw)); } mark(z, d, 0.4, 0.28); };
  const riser = (z, d) => { flat.push(place(col(B(0.62, 0.05, 0.3).translate(0, 0.27, 0), OAK), z, Yr(row), d)); for (const s of [-0.26, 0.26]) flat.push(place(col(B(0.05, 0.25, 0.26).translate(s, 0.125, 0), OAK), z, Yr(row), d)); mark(z, d, 0.3, 0.14); };
  const sphere = (z, d, R, c, up = 0) => { flat.push(place(col(new THREE.SphereGeometry(R, 28, 20).translate(0, R, 0), c), z, Yr(row) + up, d)); if (!up) mark(z, d, R * 0.35); };
  const bowl = (z, d, c, up = 0) => { flat.push(place(col(lathe([[0.001, 0], [0.1, 0], [0.19, 0.07], [0.23, 0.15], [0.215, 0.15], [0.17, 0.07], [0.001, 0.03]], 32), c), z, Yr(row) + up, d)); if (!up) mark(z, d, 0.1); };
  const beads = (z, d, up = 0) => { for (let k = 0; k < 30; k++) { const a = k / 30 * Math.PI * 2; flat.push(place(col(new THREE.SphereGeometry(0.033, 8, 6), '#ece6da'), z + Math.cos(a) * 0.18, Yr(row) + up + 0.033, d + Math.sin(a) * 0.12)); } };
  const jute = (z) => { const g = lathe(spline([[0.001, 0], [0.4, 0.01], [0.5, 0.16], [0.53, 0.4], [0.5, 0.55]], 26), 40); g.scale(1.05, 1.12, 0.95);          // woven: rings of two tones
    const q = col(g, JUTE), K = q.attributes.color, np = 26, dk = new THREE.Color('#97795a'), lt = new THREE.Color('#c4a785');
    for (let i = 0; i < K.count; i++) { const f = Math.floor(i / 6), w = (f % np + Math.floor(f / np)) & 1 ? dk : lt; K.setXYZ(i, w.r, w.g, w.b); }   // one tone per lathe facet
    flat.push(place(q, z, Yr(row), 0.66)); const rim = new THREE.TorusGeometry(0.52, 0.035, 8, 40); rim.rotateX(Math.PI / 2); rim.scale(1.05, 1, 0.95); rim.translate(0, 0.61, 0); flat.push(place(col(rim, '#a58662'), z, Yr(row), 0.66));
    const in2 = new THREE.CircleGeometry(0.5, 32); in2.rotateX(-Math.PI / 2); in2.scale(1.05, 1, 0.95); in2.translate(0, 0.5, 0); flat.push(place(col(in2, '#4b3b2a'), z, Yr(row), 0.66)); mark(z, 0.66, 0.42, 0.38); };
  const vine = (z, d, y0) => {                                      // greenery spilling from the bowl
    const pts = [], cs = [], g1 = new THREE.Color('#5a7146'), g2 = new THREE.Color('#3f5534'), k = new THREE.Color();
    const leaf = (x, y, w) => { const a = r() * 6.28, t = 0.3 + r() * 0.8, L = 0.085 + r() * 0.05, W = L * 0.36, dx = Math.cos(a), dz = Math.sin(a), up = Math.sin(t) * L * (r() < 0.35 ? -1 : 1), h = Math.cos(t) * L; k.copy(g1).lerp(g2, r());
      const T = [x + dx * h, y + up, w + dz * h], M = [x + dx * h * 0.45, y + up * 0.5 + 0.008, w + dz * h * 0.45], A = [M[0] - dz * W, M[1], M[2] + dx * W], C = [M[0] + dz * W, M[1], M[2] - dx * W], O = [x, y, w];
      for (const q of [[O, A, T], [O, T, C], [O, T, A], [O, C, T]]) for (const p of q) { pts.push(...p); cs.push(k.r, k.g, k.b); } };
    for (let i = 0; i < 90; i++) { const a = r() * 6.28, R = Math.sqrt(r()) * 0.3; leaf(Math.cos(a) * R, y0 + 0.02 + r() * 0.22 * (1.1 - R / 0.3), Math.sin(a) * R); }
    for (let s = 0; s < 7; s++) { const a = 0.2 + s * 0.45, R = 0.36 + r() * 0.3, dr = 0.12 + r() * 0.28; for (let i = 0; i < 22; i++) { const t = i / 22; leaf(Math.cos(a) * (0.25 + R * t), y0 + 0.06 + 0.12 * Math.sin(t * 3) - dr * t * t, Math.sin(a) * (0.2 + 0.2 * t)); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); g.computeVertexNormals(); flat.push(place(g, z, Yr(row), d));
  };
  const [A0, A1, A2] = NOOK.bays.map(b => b[0]), OF = '#c4a47a', DK = '#7a5a3a';
  row = 5; pot('foot', A0 + 0.85, 0.62, WHITE); vine(A0 + 0.85, 0.62, 0.3); pot('tall', A0 + 2.2, 0.7, STONE);
           art(A1 + 1.0, 1.25, 0.95, OF); pot('moon', A1 + 2.25, 0.62, WHITE);
           books(A2 + 0.16, A2 + 1.25); pot('jug', A2 + 2.2, 0.66, BLACK); loop(A2 + 2.2, 0.66, 0.36, 0.64, 0.2, BLACK, -1);
  row = 4; books(A0 + 0.16, A0 + 1.1); { const t = pile(A0 + 2.05, 0.55, 3); sphere(A0 + 2.05, 0.52, 0.13, WHITE, t); }
           pot('jug', A1 + 0.7, 0.66, STONE); loop(A1 + 0.7, 0.66, 0.36, 0.64, 0.2, STONE, -1); boxes(A1 + 2.1, 0.62);
           art(A2 + 0.85, 0.95, 1.0, DK); pot('wood', A2 + 1.9, 0.6, OAK); pot('pot', A2 + 2.45, 0.72, STONE, 0.9);
  row = 3; art(A0 + 1.0, 1.0, 0.98, DK); pot('pot', A0 + 2.2, 0.62, STONE, 1.15);
           books(A1 + 1.55, A1 + 2.82); candles(A1 + 0.7, Yr(row), 0.58); mark(A1 + 0.7, 0.6, 0.18, 0.06);
           pot('tall', A2 + 0.65, 0.68, WHITE, 0.95); { const t = pile(A2 + 2.0, 0.55, 4); bowl(A2 + 2.0, 0.52, STONE, t); }
  row = 2; { const t = pile(A0 + 0.8, 0.55, 3); beads(A0 + 0.8, 0.5, t); } books(A0 + 1.75, A0 + 2.82);
           art(A1 + 1.1, 1.3, 0.98, OF); riser(A1 + 2.35, 0.6); pot('moon', A1 + 2.35, 0.6, WHITE, 0.8, 0.295);
           books(A2 + 0.16, A2 + 1.15); sphere(A2 + 1.65, 0.6, 0.17, STONE); pot('moon', A2 + 2.35, 0.65, WHITE, 1.25);
  row = 1; boxes(A0 + 0.75, 0.62); pot('jug', A0 + 2.1, 0.66, WHITE); loop(A0 + 2.1, 0.66, 0.36, 0.64, 0.2, WHITE, -1);
           books(A1 + 0.16, A1 + 1.3); { const t = pile(A1 + 2.15, 0.55, 4); pot('wood', A1 + 2.15, 0.52, OAK, 0.85, t); }
           pot('pot', A2 + 0.6, 0.62, BLACK, 1.2); art(A2 + 1.9, 1.2, 0.95, OF);
  row = 0; for (const a of [A0, A1, A2]) { jute(a + 0.78); jute(a + 2.2); }

  // ─── the window seat: piped cushion, pillows against the walls, two throws ───
  const S = NOOK.seatS, E = NOOK.seatE, Y = NOOK.SEAT, LIN = '#d9d2c3', CREAM = '#e6dcc8';
  // a soft block: rounded super-ellipsoid, sx/sy/sz half-sizes, e the squareness (smaller = boxier)
  const soft = (sx, sy, sz, ex = 0.25, ey = 0.6, seg = 28) => {
    const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.6)), P = g.attributes.position;
    const f = (v, e) => Math.sign(v) * Math.abs(v) ** e;
    for (let i = 0; i < P.count; i++) P.setXYZ(i, f(P.getX(i), ex) * sx, f(P.getY(i), ey) * sy, f(P.getZ(i), ex) * sz);
    g.computeVertexNormals(); return g;
  };
  // owner, 24 Dec 2026: the bench seat in the blue floral linen (the dining chairs' cloth), the print running on round the corner at
  // one scale and piped in a darker slate
  const seats = [], cushion = (x0, x1, z0, z1) => { const g = soft((x1 - x0) / 2, 0.13, (z1 - z0) / 2, 0.12, 0.45, 48).toNonIndexed(); g.translate((x0 + x1) / 2, Y + 0.13, (z0 + z1) / 2); g.computeVertexNormals();
    const P = g.attributes.position, uv = new Float32Array(P.count * 2), T = 2.4, top = Y + 0.19;                     // the cloth folds down over each edge
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; for (let i = 0; i < P.count; i += 3) { let cx = 0, cz = 0, cy = 0; for (let k = 0; k < 3; k++) { cx += P.getX(i + k) / 3; cy += P.getY(i + k) / 3; cz += P.getZ(i + k) / 3; }
      const ex = (x1 - x0) / 2 - Math.abs(cx - mx), ez = (z1 - z0) / 2 - Math.abs(cz - mz); for (let k = i; k < i + 3; k++) { const d = Math.max(0, top - P.getY(k)); let u = P.getX(k), v = -P.getZ(k); if (cy < top) { if (ex < ez) u += Math.sign(cx - mx) * d; else v -= Math.sign(cz - mz) * d; } uv[2 * k] = u / T; uv[2 * k + 1] = v / T; } }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); seats.push(g); };
  cushion(S.x0 + 0.02, E.x0 - 0.015, S.z0 - 0.02, S.z1 + 0.01);           // the south run butts the east one, which turns the corner
  cushion(E.x0 - 0.02, E.x1 - 0.03, E.z0 + 0.02, S.z1 + 0.01);
  const pipe = (a, b) => { const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), g = new THREE.CylinderGeometry(0.018, 0.018, A.distanceTo(Bv), 8);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), Bv.clone().sub(A).normalize())));
    g.translate((A.x + Bv.x) / 2, (A.y + Bv.y) / 2, (A.z + Bv.z) / 2); flat.push(col(g, '#3f5563')); };
  pipe([S.x0 + 0.05, Y + 0.25, S.z0 - 0.01], [E.x0 - 0.05, Y + 0.25, S.z0 - 0.01]);
  pipe([E.x0 - 0.01, Y + 0.25, E.z0 + 0.06], [E.x0 - 0.01, Y + 0.25, S.z1 - 0.04]);
  // pillows: upright, leaning back a little against the wall behind
  const pillowGeo = (w, h) => {                                   // squarish, plump in the middle, pinched to the seams at the corners
    const g = new THREE.SphereGeometry(1, 32, 24), P = g.attributes.position, f = (v, e) => Math.sign(v) * Math.abs(v) ** e;
    for (let i = 0; i < P.count; i++) { const x = f(P.getX(i), 0.3), y = f(P.getY(i), 0.3), z = P.getZ(i) * (0.25 + 0.75 * (1 - Math.abs(x) ** 3) * (1 - Math.abs(y) ** 3));
      P.setXYZ(i, x * w / 2, y * h / 2, z * 0.2); }
    g.computeVertexNormals(); return g;
  };
  const pillow = (x, z, w, h, yaw, c) => { const g = col(pillowGeo(w, h), c);
    g.applyMatrix4(new THREE.Matrix4().makeRotationX(-0.25)); g.applyMatrix4(new THREE.Matrix4().makeRotationY(yaw)); g.translate(x, Y + 0.26 + h / 2 - 0.04, z); flat.push(g); };
  pillow(41.35, -6.45, 1.25, 1.1, Math.PI, LIN);                 // the seat's west end, against the jog wall's side
  pillow(42.15, -6.5, 1.0, 0.95, Math.PI + 0.25, '#bfb6a4');
  pillow(47.95, -6.65, 1.2, 1.1, Math.PI * 1.25, LIN);           // the corner
  pillow(48.05, -10.25, 1.2, 1.05, -Math.PI / 2, '#cfc6b4');     // the east seat's north end, against the east wall
  // throws: a cream knit blanket folded on the seat, its end slipping over the front with a fringe
  const throwAt = (cxp, czp, along, out, len, wid, edge = 0.75) => {   // along: the seat run (x, z); out: toward the room
    const pos = [], idx = [], nu = 18, nv = 30, top = Y + 0.265, rr = 0.07, front = 0.7, drop = len - front - rr * Math.PI / 2;
    const at = (u, t) => { let o, y;
      if (t < front) { o = edge - front + t; y = top + 0.025 * Math.sin(t * 9 + u * 5); }
      else if (t < front + rr * Math.PI / 2) { const a = (t - front) / rr; o = edge + rr * Math.sin(a); y = top - rr * (1 - Math.cos(a)); }
      else { o = edge + rr + 0.02 * Math.sin(u * 9); y = top - rr - (t - front - rr * Math.PI / 2); }
      o += 0.02 * Math.sin(u * 7 + t * 3); return [cxp + along[0] * u + out[0] * o, y, czp + along[1] * u + out[1] * o]; };
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      pos.push(...at((i / nu - 0.5) * wid, j / nv * len));
      if (i < nu && j < nv) { const k = j * (nu + 1) + i; idx.push(k, k + nu + 1, k + 1, k + 1, k + nu + 1, k + nu + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const back = g.clone(); const ri = []; for (let k = 0; k < idx.length; k += 3) ri.push(idx[k], idx[k + 2], idx[k + 1]); back.setIndex(ri); back.computeVertexNormals();
    flat.push(col(g, CREAM), col(back, CREAM));
    for (let i = 0; i < 24; i++) { const [x, y, z] = at((i / 23 - 0.5) * wid, len);
      const f = col(new THREE.BoxGeometry(0.012, 0.09, 0.012), '#d8ccb4'); f.translate(x, y - 0.045, z); flat.push(f); }
  };

  // ─── materials and meshes ───
  const g = new THREE.Group(); g.name = 'NookDecor';
  const merge = list => mergeGeometries(list.map(q => { q = q.index ? q.toNonIndexed() : q; if (!q.attributes.normal) q.computeVertexNormals(); return q; }));
  const fm = new THREE.MeshStandardMaterial({ roughness: 0.62, vertexColors: true, ...cp });   // shares the painted pieces' draw
  { const cl = sheenFabric(photoTex('data/design/seat_print.jpg'), new THREE.Color(0.6, 0.645, 0.7), 0.6, 'data/design/seat_print_n.jpg'); cl.sheen = 0.25; cl.sheenColor.set('#9fb0b8'); cl.clippingPlanes = [clip];
    const q = new THREE.Mesh(mergeGeometries(seats), cl); q.name = 'NookSeat'; q.castShadow = q.receiveShadow = true; g.add(q); }
  const fl = new THREE.Mesh(merge(flat), fm); fl.castShadow = fl.receiveShadow = true; g.add(fl);
  const bg = merge(brass.map(q => { q = q.index ? q.toNonIndexed() : q; q.deleteAttribute('uv'); return q; }));
  bg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(bg.attributes.position.count * 2), 2));
  const bm = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: '#a9864a', metalness: 0.85, roughness: 0.32, envMapIntensity: 1.4, ...cp })); bm.castShadow = true; g.add(bm);
  return g;
}

// eight small pictures on one canvas, sampled into the frames' vertex colours (4 x 2): soft landscapes in oils and a few ink sketches, after the rendering's art
function artAtlas() {
  const W = 1024, H = 512, cw = W / 4, ch = H / 2, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'), r = rand(9);
  const land = (x, y, sky, far, near, trees) => {
    let g = c.createLinearGradient(0, y, 0, y + ch); g.addColorStop(0, sky[0]); g.addColorStop(0.55, sky[1]); c.fillStyle = g; c.fillRect(x, y, cw, ch);
    c.fillStyle = far; c.beginPath(); c.moveTo(x, y + ch * 0.6); for (let i = 0; i <= 16; i++) c.lineTo(x + i * cw / 16, y + ch * (0.52 + 0.06 * Math.sin(i * 1.3 + r() * 2))); c.lineTo(x + cw, y + ch); c.lineTo(x, y + ch); c.fill();
    c.fillStyle = near; c.beginPath(); c.moveTo(x, y + ch * 0.75); for (let i = 0; i <= 16; i++) c.lineTo(x + i * cw / 16, y + ch * (0.7 + 0.05 * Math.sin(i * 0.8 + r() * 3))); c.lineTo(x + cw, y + ch); c.lineTo(x, y + ch); c.fill();
    for (let k = 0; k < trees; k++) { const tx = x + cw * (0.15 + r() * 0.7), ty = y + ch * (0.55 + r() * 0.12), s = 14 + r() * 26;
      c.fillStyle = `rgba(${40 + r() * 30},${55 + r() * 30},${35 + r() * 20},0.9)`; for (let q = 0; q < 6; q++) { c.beginPath(); c.arc(tx + (r() - 0.5) * s, ty - r() * s * 1.2, s * (0.35 + r() * 0.3), 0, 7); c.fill(); }
      c.fillStyle = '#3b2f22'; c.fillRect(tx - 1.5, ty - 2, 3, s * 0.6); }
    for (let k = 0; k < 900; k++) { c.fillStyle = `rgba(${r() < 0.5 ? 255 : 0},${r() < 0.5 ? 240 : 0},${r() < 0.5 ? 220 : 0},0.035)`; c.fillRect(x + r() * cw, y + r() * ch, 3, 2); }
  };
  const sketch = (x, y) => {
    c.fillStyle = '#efeadf'; c.fillRect(x, y, cw, ch); c.strokeStyle = 'rgba(30,28,25,0.75)'; c.lineWidth = 1.2;
    for (let k = 0; k < 70; k++) { c.beginPath(); const sx = x + cw * (0.2 + r() * 0.6), sy = y + ch * (0.2 + r() * 0.6); c.moveTo(sx, sy);
      c.bezierCurveTo(sx + (r() - 0.5) * 60, sy + (r() - 0.5) * 60, sx + (r() - 0.5) * 60, sy + (r() - 0.5) * 60, sx + (r() - 0.5) * 50, sy + (r() - 0.5) * 50); c.stroke(); }
    c.fillStyle = 'rgba(30,28,25,0.55)'; c.beginPath(); c.ellipse(x + cw * 0.5, y + ch * 0.55, cw * 0.18, ch * 0.22, 0.3, 0, 7); c.fill();
  };
  land(0, 0, ['#c9d3d6', '#e9e2cf'], '#8f9a7e', '#6f7a52', 5);
  land(cw, 0, ['#a9b4b8', '#d8cdb4'], '#7c8670', '#5f6747', 2);
  sketch(cw * 2, 0);
  land(cw * 3, 0, ['#6f7377', '#c9b48e'], '#5b5a48', '#47432f', 3);
  sketch(0, ch);
  land(cw, ch, ['#d4dadb', '#efe6d0'], '#a2a98d', '#7f8a5a', 7);
  land(cw * 2, ch, ['#8a8f8f', '#d9c9a5'], '#6c6f58', '#4d4f36', 1);
  sketch(cw * 3, ch);
  return cv;
}
