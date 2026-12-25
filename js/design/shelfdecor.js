// Living room arched built-ins, styled after the owner's two inspiration photos (13 Dec 2026, "organic modern"):
//  left niche  - footed white bowl spilling greenery, a stone jug and a tall stone vase; a black jug, a little oak
//                riser, a framed sketch, a turned wood vessel, a bead garland and a book stack; a framed landscape,
//                a grey pot and two black lidded boxes
//  right niche - framed art with a white moon vase and a white vase of dried branches; books, a ceramic sphere and a
//                bottle-brush tree; a jute basket and brass candlesticks on a black tray
// Everything is built in world feet, lit live, and merged to one draw per material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// shelf tops (world y) and the niches (world z, centre and width); shelves run from the back x 1.35 to the front x 2.48
const LEVELS = [2.94, 4.40, 5.88, 7.25];
const NICHES = { left: { zc: -22.16, w: 5.28 }, right: { zc: -36.32, w: 5.54 } };   // as seen from the room (facing -x)
const XBACK = 1.36, XFRONT = 2.46;

let rnd = 1;
const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);

export function buildShelfDecor(clip) { return decor(clip, null); }
// owner, 24 Dec 2026: the same vessels, books and branches on the console by the stair; part of the table, so it goes where the
// table goes (js/design/shapes/lipton.js). w: the table's width; top, shelf: the heights they stand on
export const buildConsoleDecor = (w, top, shelf) => decor(null, { w, top, shelf });
function decor(clip, table) {
  rnd = 7;
  const cp = clip ? { clippingPlanes: [clip] } : {};
  const T = canvasTextures();
  const M = {
    stone: new THREE.MeshStandardMaterial({ map: T.stone, bumpMap: T.stoneBump, bumpScale: 1.4, roughness: 0.96, ...cp }),
    white: new THREE.MeshStandardMaterial({ map: T.glaze, bumpMap: T.glazeBump, bumpScale: 0.15, roughness: 0.78, ...cp }),
    black: new THREE.MeshStandardMaterial({ map: T.black, bumpMap: T.stoneBump, bumpScale: 0.8, roughness: 0.88, ...cp }),
    wood: new THREE.MeshStandardMaterial({ map: T.wood, roughness: 0.7, ...cp }),
    brass: new THREE.MeshStandardMaterial({ color: '#b08d57', metalness: 0.9, roughness: 0.32, envMapIntensity: 1.5, ...cp }),
    paper: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...cp }),            // books, frames, wax
    art: new THREE.MeshStandardMaterial({ map: T.art, roughness: 0.9, ...cp }),
    leaf: new THREE.MeshStandardMaterial({ map: T.leaf, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75, ...cp }),
    twig: new THREE.MeshStandardMaterial({ color: '#4a3a2c', roughness: 0.95, ...cp }),
    jute: new THREE.MeshStandardMaterial({ map: T.jute, bumpMap: T.juteBump, bumpScale: 3, roughness: 1, side: THREE.DoubleSide, ...cp }),
    shadow: new THREE.MeshBasicMaterial({ map: T.shadow, color: '#000000', transparent: true, opacity: 0.38, depthWrite: false, ...cp }),
  };
  const parts = new Map(), put = (g, m) => { for (const k of Object.keys(g.attributes)) if (!/^(position|normal|uv|color)$/.test(k)) g.deleteAttribute(k);
    if (m === M.paper && !g.attributes.color) tint(g, '#ffffff'); if (m !== M.paper && g.attributes.color) g.deleteAttribute('color');
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    (parts.get(m) || parts.set(m, []).get(m)).push(g.index ? g.toNonIndexed() : g); };

  // place helpers: (u, d) = along the shelf from the niche centre (+u to the viewer's right) and depth from the back
  let N = null, Y = 0;
  const at = (g, u, d, y = 0, rot = 0) => { g.rotateY(rot); if (table) { g.translate(u, Y + y, d); return g; } g.rotateY(Math.PI / 2); g.translate(XBACK + d, Y + y, N.zc - u); return g; };
  const shadowUnder = (u, d, r, sx = 1) => { const g = new THREE.PlaneGeometry(r * 2.4 * sx, r * 2.4); g.rotateX(-Math.PI / 2);
    put(at(g, u, d, 0.004), M.shadow); };
  const lathe = (pts, seg = 48) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  const vessel = (profile, u, d, m, rot = 0) => { const g = lathe(profile); put(at(g, u, d, 0, rot), m);
    shadowUnder(u, d, Math.max(...profile.map(p => p[0])) * 1.05); };

  // ── profiles (feet): smooth curves sampled from a few control radii ──
  const curve = (ctrl, n = 28) => { const c = new THREE.SplineCurve(ctrl.map(([r, y]) => new THREE.Vector2(r, y))); return c.getPoints(n).map(p => [Math.max(0.002, p.x), p.y]); };
  const closeBase = p => [[0.001, 0], ...p];
  const hollowTop = (p, wall = 0.018) => { const last = p[p.length - 1]; return [...p, [last[0] - wall, last[1] - 0.01], [last[0] - wall, last[1] - 0.08]]; };

  const jugProfile = hollowTop(closeBase(curve([[0.17, 0], [0.24, 0.12], [0.26, 0.3], [0.2, 0.5], [0.11, 0.62], [0.1, 0.7], [0.13, 0.76]])));
  const tallVase = hollowTop(closeBase(curve([[0.13, 0], [0.18, 0.18], [0.19, 0.42], [0.15, 0.66], [0.09, 0.82], [0.085, 0.9], [0.11, 0.95]])));
  const footBowl = hollowTop(closeBase(curve([[0.13, 0], [0.11, 0.05], [0.09, 0.1], [0.16, 0.14], [0.3, 0.24], [0.34, 0.34]])), 0.02);
  const blackJug = hollowTop(closeBase(curve([[0.16, 0], [0.26, 0.2], [0.27, 0.42], [0.18, 0.66], [0.1, 0.8], [0.09, 0.92], [0.12, 1.0]])));
  const woodVessel = hollowTop(closeBase(curve([[0.12, 0], [0.15, 0.06], [0.13, 0.16], [0.16, 0.26], [0.17, 0.3]])), 0.025);
  const greyPot = hollowTop(closeBase(curve([[0.12, 0], [0.2, 0.1], [0.21, 0.2], [0.15, 0.32], [0.12, 0.34], [0.13, 0.37]])));
  const moonVase = hollowTop(closeBase(curve([[0.08, 0], [0.2, 0.08], [0.22, 0.2], [0.17, 0.33], [0.07, 0.42], [0.05, 0.47], [0.06, 0.5]])));
  const whiteVase = hollowTop(closeBase(curve([[0.14, 0], [0.17, 0.12], [0.17, 0.42], [0.12, 0.56], [0.07, 0.62], [0.065, 0.68], [0.08, 0.7]])));

  const handle = (u, d, y0, y1, out, m, rot = 0) => {          // a loop handle on the side of a jug
    const c = new THREE.CubicBezierCurve3(new THREE.Vector3(out - 0.04, y1, 0), new THREE.Vector3(out + 0.2, y1 + 0.04, 0),
      new THREE.Vector3(out + 0.16, y0 + 0.02, 0), new THREE.Vector3(out - 0.03, y0, 0));
    put(at(new THREE.TubeGeometry(c, 24, 0.028, 10), u, d, 0, rot), m);
  };
  const frame = (u, d, w, h, art, lean = 0.1, mat = '#ffffff', moulding = '#c8b08c') => {
    const g = new THREE.Group(), t = 0.09, depth = 0.06, parts2 = [];
    const bar = (bw, bh, x, y) => { const b = new THREE.BoxGeometry(depth, bh, bw); b.translate(0, y, x); tint(b, moulding); parts2.push(b); };
    bar(w, t, 0, h - t / 2); bar(w, t, 0, t / 2); bar(t, h - 2 * t, -w / 2 + t / 2, h / 2); bar(t, h - 2 * t, w / 2 - t / 2, h / 2);
    const mt = new THREE.BoxGeometry(0.01, h - 2 * t, w - 2 * t); mt.translate(-0.01, h / 2, 0); tint(mt, mat); parts2.push(mt);
    const fr = mergeGeometries(parts2.map(p => p.toNonIndexed()));
    const pic = new THREE.PlaneGeometry(w - 2 * t - 2 * art.mat, h - 2 * t - 2 * art.mat); pic.rotateY(Math.PI / 2); pic.translate(0.02, h / 2, 0);
    const uv = pic.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, art.u0 + (1 - uv.getX(i)) * (art.u1 - art.u0), art.v0 + uv.getY(i) * (art.v1 - art.v0));
    for (const [geo, m] of [[fr, M.paper], [pic, M.art]]) {
      geo.translate(0.03, 0, 0); geo.rotateZ(-lean); geo.translate(-0.02, 0, 0);     // leaning back against the niche wall
      geo.rotateY(-Math.PI / 2); put(at(geo, u, d), m);
    }
  };
  // a book: standing (thickness along the shelf, spine to the room) or lying flat (in a stack); pages on the top,
  // the fore-edge (towards the wall) and, lying flat, the two ends
  const book = (u, d, along, height, deep, color, stand = true, rot = 0, lift = 0) => {
    const b = new THREE.BoxGeometry(along, height, deep);
    const col = new THREE.Color(color), page = new THREE.Color('#efe9dc'), c = [], n = b.attributes.normal;
    for (let i = 0; i < n.count; i++) { const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
      const isPage = stand ? (Math.abs(ny) > 0.5 || nz < -0.5) : (Math.abs(nx) > 0.5 || nz < -0.5);
      const cc = isPage ? page : col; c.push(cc.r, cc.g, cc.b); }
    b.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    b.translate(0, height / 2 + lift, 0); b.rotateY(rot); put(at(b, u, d), M.paper);
  };
  const stack = (u, d, specs) => { let y = 0; for (const [w, t, dep, col, r] of specs) { book(u, d, w, t, dep, col, false, r || 0, y); y += t; } };
  const greenery = (u, d, y0, spread) => {                    // trailing vine spilling over the bowl's rim
    const leaves = [];
    for (let s = 0; s < 9; s++) {
      const a = s / 9 * Math.PI * 2 + rand() * 0.4, len = 0.35 + rand() * 0.55, droop = 0.2 + rand() * 0.5;
      const p0 = new THREE.Vector3(Math.cos(a) * 0.08, y0 + 0.06, Math.sin(a) * 0.08);
      const p1 = new THREE.Vector3(Math.cos(a) * (0.2 + len * 0.3) * spread, y0 + 0.2 + rand() * 0.15, Math.sin(a) * (0.2 + len * 0.3) * spread);
      const p2 = new THREE.Vector3(Math.cos(a) * (0.3 + len * 0.6) * spread, y0 + 0.1 - droop * (a > Math.PI * 0.3 && a < Math.PI * 1.7 ? 0.4 : 1), Math.sin(a) * (0.3 + len * 0.5) * spread);
      const cv = new THREE.QuadraticBezierCurve3(p0, p1, p2);
      put(at(new THREE.TubeGeometry(cv, 10, 0.006, 4), u, d), M.twig);
      for (let k = 0; k < 26; k++) {
        const t = k / 26, p = cv.getPoint(t), sz = 0.05 + rand() * 0.035 - t * 0.02;
        const q = new THREE.PlaneGeometry(sz, sz * 1.5); q.translate(0, sz * 0.7, 0);
        q.rotateZ((rand() - 0.5) * 2.4); q.rotateX(-0.6 - rand() * 0.9); q.rotateY(rand() * Math.PI * 2);
        q.translate(p.x + (rand() - 0.5) * 0.03, p.y + (rand() - 0.5) * 0.03, p.z + (rand() - 0.5) * 0.03); leaves.push(q);
      }
    }
    for (let k = 0; k < 70; k++) {                              // a full crown in the bowl
      const a = rand() * Math.PI * 2, r = rand() * 0.26 * spread, sz = 0.06 + rand() * 0.04;
      const q = new THREE.PlaneGeometry(sz, sz * 1.5); q.translate(0, sz * 0.7, 0);
      q.rotateZ((rand() - 0.5) * 1.6); q.rotateX(-0.3 - rand() * 1.0); q.rotateY(rand() * Math.PI * 2);
      q.translate(Math.cos(a) * r, y0 + 0.1 + rand() * 0.22 * (1 - r / 0.3), Math.sin(a) * r); leaves.push(q);
    }
    put(at(mergeGeometries(leaves), u, d), M.leaf);
  };
  const driedBranches = (u, d, y0) => {                       // a loose spray of dried stems with dark seed heads
    const tw = [], seeds = [];
    const grow = (p, dir, len, depth) => {
      const e = p.clone().addScaledVector(dir, len), c = new THREE.LineCurve3(p, e);
      tw.push(new THREE.TubeGeometry(c, 2, 0.008 * (1 + depth) * 0.6, 4));
      if (depth === 0) { for (let k = 0; k < 5; k++) { const s = new THREE.IcosahedronGeometry(0.018 + rand() * 0.012, 0); s.translate(e.x + (rand() - .5) * .05, e.y + (rand() - .5) * .05, e.z + (rand() - .5) * .05); seeds.push(s); } return; }
      for (let k = 0; k < 3; k++) { const nd = dir.clone().add(new THREE.Vector3((rand() - .5) * 1.1, rand() * 0.4, (rand() - .5) * 1.1)).normalize(); grow(e, nd, len * (0.5 + rand() * 0.25), depth - 1); }
    };
    for (let s = 0; s < 6; s++) grow(new THREE.Vector3(0, y0, 0), new THREE.Vector3((rand() - .5) * 0.7, 1, (rand() - .5) * 0.5).normalize(), 0.42 + rand() * 0.18, 3);
    put(at(mergeGeometries(tw), u, d), M.twig); put(at(mergeGeometries(seeds), u, d), M.twig);
  };

  if (table) {
    Y = table.top;                                              // from the left: a tall white vase of dried branches, a low stack with a small bowl, a stone jug, a wood vessel
    const e = table.w / 2;
    vessel(whiteVase, -e + 0.42, -0.02, M.white); driedBranches(-e + 0.42, -0.02, 0.6);
    stack(-e + 1.28, 0.02, [[0.78, 0.075, 0.6, '#e9e4d8'], [0.7, 0.06, 0.56, '#d8cdb8', 0.05], [0.64, 0.05, 0.5, '#f1eee6', -0.04]]);
    Y += 0.185; vessel(curve([[0.001, 0], [0.07, 0.006], [0.12, 0.05], [0.14, 0.1]]).concat([[0.125, 0.095]]), -e + 1.28, 0.02, M.black); Y = table.top;
    vessel(jugProfile, e - 1.02, -0.05, M.stone, 0.5); handle(e - 1.02, -0.05, 0.36, 0.64, 0.2, M.stone, 0.5 + Math.PI);
    vessel(woodVessel, e - 0.45, 0.08, M.wood);
    { const beads = []; for (let k = 0; k < 30; k++) { const a = k / 30 * Math.PI * 2, q = new THREE.SphereGeometry(0.03, 10, 8); q.translate(Math.cos(a) * 0.19 + (k % 3) * 0.01, 0.03 + (k % 6 === 0 ? 0.03 : 0), Math.sin(a) * 0.11); beads.push(q); }
      const q = mergeGeometries(beads); tint(q, '#ece6da'); put(at(q, 0.12, 0.2), M.paper); }
    Y = table.shelf;                                            // the shelf below: a jute basket, a grey pot, books lying flat
    { const b = lathe(curve([[0.001, 0], [0.33, 0.01], [0.42, 0.14], [0.44, 0.34], [0.41, 0.46]]), 56), uv = b.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 12, uv.getY(i) * 4); b.scale(1.15, 1, 0.92); put(at(b, -e + 0.95, 0), M.jute);
      const rim = new THREE.TorusGeometry(0.41, 0.028, 8, 56); rim.rotateX(Math.PI / 2); rim.scale(1.15, 1, 0.92); rim.translate(0, 0.46, 0); put(at(rim, -e + 0.95, 0), M.jute); shadowUnder(-e + 0.95, 0, 0.42); }
    vessel(greyPot, 0.45, 0, M.stone, 1.1);
    stack(e - 0.85, 0, [[0.86, 0.09, 0.66, '#ded5c3'], [0.8, 0.07, 0.62, '#efebe2', 0.05], [0.72, 0.06, 0.55, '#cdbb9c', -0.05]]);
  } else living();
  function living() {
  // ─────────────────────────────── left niche ───────────────────────────────
  N = NICHES.left;
  Y = LEVELS[3];                                              // top: footed bowl with greenery, stone jug + tall vase
  vessel(footBowl, -1.25, 0.55, M.white); greenery(-1.25, 0.55, 0.3, 1.1);
  vessel(jugProfile, 0.55, 0.5, M.stone, 0.4); handle(0.55, 0.5, 0.36, 0.64, 0.2, M.stone, 0.4 + Math.PI);
  vessel(tallVase, 1.25, 0.45, M.stone);
  Y = LEVELS[2];                                              // middle: black jug, riser, framed sketch, wood vessel, garland, books
  vessel(blackJug, -1.85, 0.5, M.black, 0.2); handle(-1.85, 0.5, 0.42, 0.85, 0.22, M.black, 0.2 + Math.PI);
  { const r = new THREE.Group(); const top = new THREE.BoxGeometry(0.5, 0.06, 0.24); top.translate(0, 0.37, 0); put(at(top, -1.15, 0.7), M.wood);
    for (const [a, b] of [[-0.21, -0.08], [0.21, -0.08], [-0.21, 0.08], [0.21, 0.08]]) { const l = new THREE.BoxGeometry(0.05, 0.34, 0.05); l.translate(a, 0.17, b); put(at(l, -1.15, 0.7), M.wood); }
    shadowUnder(-1.15, 0.7, 0.28, 1.6); }
  frame(-0.15, 0.25, 1.35, 1.0, T.slots.sketch, 0.1);
  vessel(woodVessel, 0.9, 0.55, M.wood);
  { const beads = []; for (let k = 0; k < 34; k++) { const a = k / 34 * Math.PI * 2, s = new THREE.SphereGeometry(0.035, 10, 8);
      s.translate(Math.cos(a) * 0.17 + (k % 3) * 0.01, 0.035 + (k % 5 === 0 ? 0.04 : 0), Math.sin(a) * 0.11); beads.push(s); }
    const g = mergeGeometries(beads); tint(g, '#ece6da'); put(at(g, 0.45, 0.82), M.paper); }
  stack(1.55, 0.55, [[0.62, 0.075, 0.82, '#e9e4d8'], [0.6, 0.06, 0.8, '#d8cdb8', 0.06], [0.55, 0.05, 0.74, '#f1eee6', -0.04]]);
  Y = LEVELS[1];                                              // bottom: framed landscape, grey pot, black boxes
  frame(-1.1, 0.25, 1.05, 1.18, T.slots.landscape, 0.09, '#e9e3d4', '#9c7a4f');
  vessel(greyPot, -2.05, 0.6, M.stone, 1.1);
  { const box = (w, h, dp, y, r) => { const b = new THREE.BoxGeometry(w, h, dp); b.rotateY(r); b.translate(0, y + h / 2, 0); put(at(b, 0.9, 0.55), M.black); };
    box(0.78, 0.3, 0.55, 0, 0.05); box(0.6, 0.22, 0.42, 0.3, -0.06);
    for (const [y, r] of [[0.15, 0.05], [0.41, -0.06]]) { const p = new THREE.BoxGeometry(0.1, 0.02, 0.02); p.translate(0, y, 0.3); p.rotateY(r); put(at(p, 0.9, 0.55), M.brass); }
    shadowUnder(0.9, 0.55, 0.36, 1.4); }
  Y = LEVELS[0];                                              // cabinet top: a low stack and a small bowl
  stack(-1.4, 0.55, [[0.7, 0.08, 0.95, '#ded5c3'], [0.62, 0.06, 0.85, '#efebe2', 0.05]]);
  vessel(curve([[0.001, 0], [0.12, 0.01], [0.2, 0.08], [0.22, 0.14]]).concat([[0.2, 0.13]]), 1.3, 0.55, M.white);

  // ─────────────────────────────── right niche ───────────────────────────────
  N = NICHES.right;
  Y = LEVELS[3];                                              // top: framed art, moon vase, white vase of dried branches
  frame(-0.55, 0.22, 1.2, 1.25, T.slots.abstract, 0.08, '#f3efe6', '#7a5a3a');
  vessel(moonVase, -0.85, 0.7, M.white);
  vessel(whiteVase, 0.95, 0.5, M.white); driedBranches(0.95, 0.5, 0.6);
  Y = LEVELS[2];                                              // middle: standing books, a sphere, a bottle-brush tree, a stack
  [['#efe8da', 0.09], ['#d9cbb2', 0.07], ['#f4f1ea', 0.08], ['#cdbb9c', 0.06]].forEach(([c, w], i) => book(-2.15 + i * 0.095, 0.45, w, 0.8 - i * 0.04, 0.58, c, true, i === 3 ? -0.12 : 0));
  { const s = new THREE.SphereGeometry(0.2, 40, 28); s.translate(0, 0.2, 0); put(at(s, -0.95, 0.55), M.white); shadowUnder(-0.95, 0.55, 0.2); }
  stack(-0.95, 0.55, []);
  { const tree = [], needles = new THREE.ConeGeometry(0.17, 0.62, 40, 12); const P = needles.attributes.position;   // bushy, ragged cone
    for (let i = 0; i < P.count; i++) { const k = 1 + (rand() - 0.5) * 0.35; P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); }
    needles.computeVertexNormals(); needles.translate(0, 0.42, 0); tint(needles, '#b9c0b4'); tree.push(needles);
    const trunk = new THREE.CylinderGeometry(0.02, 0.02, 0.1, 8); trunk.translate(0, 0.1, 0); tint(trunk, '#3a2f25'); tree.push(trunk);
    const base = new THREE.CylinderGeometry(0.06, 0.07, 0.06, 16); base.translate(0, 0.03, 0); tint(base, '#2a2622'); tree.push(base);
    put(at(mergeGeometries(tree.map(t => t.toNonIndexed())), 0.15, 0.55), M.paper); shadowUnder(0.15, 0.55, 0.12); }
  stack(-0.15, 0.6, [[0.52, 0.05, 0.72, '#f1ece2'], [0.5, 0.045, 0.7, '#e4dccd', 0.04]]);
  stack(1.75, 0.55, [[0.62, 0.07, 0.82, '#f3efe7'], [0.6, 0.06, 0.8, '#e6dfd2', -0.05], [0.58, 0.055, 0.76, '#f0ebe1', 0.04], [0.55, 0.05, 0.72, '#d9cfbe']]);
  [['#efe8da', 0.08], ['#e2d6c0', 0.07], ['#f4f1ea', 0.09]].forEach(([c, w], i) => book(2.2 + i * 0.085, 0.45, w, 0.76 - i * 0.03, 0.56, c, true));
  Y = LEVELS[1];                                              // a second shelf of the same mood: a framed print and a pair of vessels
  frame(0.85, 0.22, 1.0, 1.2, T.slots.sketch2, 0.09);
  vessel(greyPot, -0.9, 0.55, M.stone, 2.2); vessel(curve([[0.001, 0], [0.09, 0.01], [0.13, 0.12], [0.11, 0.3], [0.06, 0.38], [0.07, 0.42]]), -0.35, 0.65, M.white);
  Y = LEVELS[0];                                              // cabinet top: jute basket, brass candlesticks on a black tray
  { const prof = curve([[0.001, 0], [0.42, 0.01], [0.55, 0.18], [0.58, 0.42], [0.54, 0.56]]); const b = lathe(prof, 64); const uv = b.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 14, uv.getY(i) * 5);
    put(at(b, -0.85, 0.6), M.jute);
    const rim = new THREE.TorusGeometry(0.54, 0.035, 8, 64); rim.rotateX(Math.PI / 2); rim.translate(0, 0.56, 0); put(at(rim, -0.85, 0.6), M.jute);
    for (const s of [-1, 1]) { const h = new THREE.TorusGeometry(0.07, 0.02, 6, 16, Math.PI); h.translate(0, 0.56, 0); h.rotateY(Math.PI / 2); h.translate(s * 0.52, 0, 0); put(at(h, -0.85, 0.6), M.jute); }
    shadowUnder(-0.85, 0.6, 0.6); }
  { const tray = new THREE.CylinderGeometry(0.42, 0.42, 0.03, 48); tray.scale(1, 1, 0.55); tray.translate(0, 0.015, 0); put(at(tray, 1.25, 0.6), M.black);
    for (const [du, h] of [[-0.16, 0.62], [0.17, 0.82]]) {
      const cs = lathe([[0.001, 0.03], [0.09, 0.03], [0.08, 0.05], [0.02, 0.08], [0.018, h * 0.5], [0.03, h * 0.5 + 0.02], [0.022, h * 0.5 + 0.06], [0.04, h * 0.5 + 0.08], [0.035, h * 0.5 + 0.1]], 24);
      put(at(cs, 1.25 + du, 0.6), M.brass);
      const cdl = new THREE.CylinderGeometry(0.03, 0.032, h * 0.5, 16); cdl.translate(0, h * 0.75 + 0.1, 0); tint(cdl, '#f6f2e9'); put(at(cdl, 1.25 + du, 0.6), M.paper);
    }
    shadowUnder(1.25, 0.6, 0.42, 1.6); }

  }
  const g = new THREE.Group(); g.name = 'ShelfDecor';
  for (const [m, geos] of parts) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), m); mesh.castShadow = m !== M.shadow && m !== M.leaf; mesh.receiveShadow = true;
    if (m === M.shadow) mesh.renderOrder = 1; g.add(mesh);
  }
  return g;
}

function tint(g, hex) {
  const c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}

// ── procedural textures ──
function canvasTextures() {
  const mk = (S, draw, srgb = true, rep = 1) => { const c = document.createElement('canvas'); c.width = c.height = S; draw(c.getContext('2d'), S);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const speck = (x, S, n, cols, size = 2) => { for (let i = 0; i < n; i++) { x.fillStyle = cols[i % cols.length]; x.globalAlpha = 0.15 + Math.random() * 0.35;
    x.fillRect(Math.random() * S, Math.random() * S, 0.6 + Math.random() * size, 0.6 + Math.random() * size); } x.globalAlpha = 1; };
  const clouds = (x, S, cols, n = 60) => { for (let i = 0; i < n; i++) { const r = S * (0.05 + Math.random() * 0.2), px = Math.random() * S, py = Math.random() * S;
    const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, cols[i % cols.length]); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px - r, py - r, 2 * r, 2 * r); } };
  const stone = mk(256, (x, S) => { x.fillStyle = '#a49c8e'; x.fillRect(0, 0, S, S); clouds(x, S, ['rgba(130,122,110,0.35)', 'rgba(190,182,168,0.35)', 'rgba(150,140,125,0.3)']);
    speck(x, S, 2500, ['#6f685d', '#cfc6b6', '#8c8475']); for (let k = 0; k < 40; k++) { x.strokeStyle = 'rgba(90,82,72,0.18)'; x.lineWidth = 1; x.beginPath(); const y = Math.random() * S; x.moveTo(0, y); x.bezierCurveTo(S / 3, y + (Math.random() - .5) * 20, S * 2 / 3, y + (Math.random() - .5) * 20, S, y); x.stroke(); } });
  const stoneBump = mk(256, (x, S) => { x.fillStyle = '#808080'; x.fillRect(0, 0, S, S); clouds(x, S, ['rgba(60,60,60,0.4)', 'rgba(200,200,200,0.4)'], 90); speck(x, S, 3000, ['#404040', '#c0c0c0'], 2.5); }, false);
  const glaze = mk(256, (x, S) => { x.fillStyle = '#ece8df'; x.fillRect(0, 0, S, S); clouds(x, S, ['rgba(225,219,206,0.45)', 'rgba(248,246,240,0.4)']); speck(x, S, 500, ['#b8ae9c', '#d6cdbd'], 1.4); });
  const glazeBump = mk(128, (x, S) => { x.fillStyle = '#808080'; x.fillRect(0, 0, S, S); clouds(x, S, ['rgba(100,100,100,0.3)', 'rgba(170,170,170,0.3)'], 40); }, false);
  const black = mk(256, (x, S) => { x.fillStyle = '#1e1d1b'; x.fillRect(0, 0, S, S); clouds(x, S, ['rgba(45,43,40,0.5)', 'rgba(20,19,18,0.5)']); speck(x, S, 1200, ['#3a3733', '#141312'], 1.6); });
  const wood = mk(256, (x, S) => { x.fillStyle = '#9b7652'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 90; i++) { const y = Math.random() * S; x.strokeStyle = `rgba(${Math.random() < .5 ? '110,80,52' : '170,135,96'},${0.25 + Math.random() * 0.3})`; x.lineWidth = 0.5 + Math.random() * 2.5;
      x.beginPath(); x.moveTo(0, y); for (let t = 0; t <= S; t += 16) x.lineTo(t, y + Math.sin(t / 40 + i) * 3); x.stroke(); } });
  const jute = mk(256, (x, S) => { x.fillStyle = '#c4a786'; x.fillRect(0, 0, S, S);
    for (let r = 0; r < S; r += 8) for (let c = 0; c < S; c += 6) { x.fillStyle = (r / 8 + c / 6) % 2 ? '#a07f5c' : '#c7a985'; x.beginPath(); x.ellipse(c + 3, r + 4, 3.2, 4.2, 0.5, 0, Math.PI * 2); x.fill(); }
    speck(x, S, 900, ['#7d6247', '#d9c3a3'], 1.5); }, true, 1);
  const juteBump = mk(256, (x, S) => { x.fillStyle = '#606060'; x.fillRect(0, 0, S, S);
    for (let r = 0; r < S; r += 8) for (let c = 0; c < S; c += 6) { x.fillStyle = '#c8c8c8'; x.beginPath(); x.ellipse(c + 3, r + 4, 2.6, 3.6, 0.5, 0, Math.PI * 2); x.fill(); } }, false, 1);
  const leaf = mk(128, (x, S) => { x.clearRect(0, 0, S, S);                 // one leaf, tip up, with a midrib
    const g = x.createLinearGradient(0, 0, S, S); g.addColorStop(0, '#5f7a45'); g.addColorStop(1, '#3d5530'); x.fillStyle = g;
    x.beginPath(); x.moveTo(S / 2, S * 0.98); x.bezierCurveTo(S * 0.05, S * 0.7, S * 0.12, S * 0.2, S / 2, S * 0.02); x.bezierCurveTo(S * 0.88, S * 0.2, S * 0.95, S * 0.7, S / 2, S * 0.98); x.fill();
    x.strokeStyle = 'rgba(160,190,120,0.6)'; x.lineWidth = 2; x.beginPath(); x.moveTo(S / 2, S * 0.95); x.lineTo(S / 2, S * 0.08); x.stroke(); });
  leaf.wrapS = leaf.wrapT = THREE.ClampToEdgeWrapping;
  const shadow = mk(64, (x, S) => { const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.45, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); }, false);
  shadow.wrapS = shadow.wrapT = THREE.ClampToEdgeWrapping;
  // an atlas of four artworks (2 x 2): a soft charcoal sketch, a moody landscape, a warm abstract, a second sketch
  const slots = {}, A = 1024, H = A / 2;
  const art = mk(A, (x) => {
    const cell = (i, j, draw) => { x.save(); x.translate(i * H, j * H); x.beginPath(); x.rect(0, 0, H, H); x.clip(); draw(x, H); x.restore(); };
    cell(0, 0, (c, S) => { c.fillStyle = '#e6dccb'; c.fillRect(0, 0, S, S); c.strokeStyle = 'rgba(90,72,55,0.55)'; c.lineCap = 'round';
      for (let k = 0; k < 26; k++) { c.lineWidth = 1 + Math.random() * 4; c.beginPath(); const y = S * (0.35 + Math.random() * 0.3); c.moveTo(S * 0.15, y); c.bezierCurveTo(S * 0.4, y - 60 + Math.random() * 120, S * 0.6, y - 60 + Math.random() * 120, S * 0.85, y + (Math.random() - .5) * 40); c.stroke(); }
      speck(c, S, 600, ['#b8a68d', '#f2ebdf'], 2); });
    cell(1, 0, (c, S) => { const g = c.createLinearGradient(0, 0, 0, S); g.addColorStop(0, '#8c8f86'); g.addColorStop(0.5, '#b4ad98'); g.addColorStop(0.62, '#5d5a45'); g.addColorStop(1, '#2f2e24'); c.fillStyle = g; c.fillRect(0, 0, S, S);
      clouds(c, S, ['rgba(220,210,190,0.25)', 'rgba(70,70,60,0.25)'], 25);
      for (let k = 0; k < 7; k++) { const tx = S * (0.1 + k * 0.12 + Math.random() * 0.05), th = S * (0.12 + Math.random() * 0.12); c.fillStyle = 'rgba(40,40,30,0.85)'; c.beginPath(); c.ellipse(tx, S * 0.58 - th / 2, th * 0.35, th / 2, 0, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = 'rgba(190,195,190,0.6)'; c.beginPath(); c.ellipse(S * 0.55, S * 0.8, S * 0.22, S * 0.035, 0, 0, Math.PI * 2); c.fill(); speck(c, S, 900, ['#1c1b16', '#c9c0a8'], 3); });
    cell(0, 1, (c, S) => { c.fillStyle = '#d8ccb6'; c.fillRect(0, 0, S, S); for (let k = 0; k < 9; k++) { c.fillStyle = ['rgba(150,120,90,0.35)', 'rgba(110,95,80,0.3)', 'rgba(230,220,200,0.5)'][k % 3];
      c.beginPath(); c.ellipse(S * Math.random(), S * (0.3 + Math.random() * 0.4), S * (0.15 + Math.random() * 0.25), S * (0.05 + Math.random() * 0.12), Math.random(), 0, Math.PI * 2); c.fill(); } speck(c, S, 700, ['#8a7257', '#efe6d6'], 3); });
    cell(1, 1, (c, S) => { c.fillStyle = '#ebe4d6'; c.fillRect(0, 0, S, S); c.strokeStyle = 'rgba(60,50,40,0.6)'; c.lineWidth = 2;
      c.beginPath(); c.arc(S * 0.5, S * 0.55, S * 0.22, Math.PI * 0.9, Math.PI * 2.3); c.stroke(); c.beginPath(); c.moveTo(S * 0.3, S * 0.8); c.quadraticCurveTo(S * 0.5, S * 0.6, S * 0.72, S * 0.78); c.stroke(); speck(c, S, 400, ['#bfae96'], 2); });
  });
  const slot = (i, j, mat = 0.05) => ({ u0: i * 0.5 + 0.01, u1: i * 0.5 + 0.49, v0: 1 - (j + 1) * 0.5 + 0.01, v1: 1 - j * 0.5 - 0.01, mat });
  slots.sketch = slot(0, 0, 0.12); slots.landscape = slot(1, 0, 0.1); slots.abstract = slot(0, 1, 0.12); slots.sketch2 = slot(1, 1, 0.12);
  return { stone, stoneBump, glaze, glazeBump, black, wood, jute, juteBump, leaf, shadow, art, slots };
}
