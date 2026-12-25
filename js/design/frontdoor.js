// The front door (owner, 14 Dec 2026, from the photo Gemini_Generated_Image_f6tj28f6tj28f6tj.png): a natural white-oak
// door with an elliptical arched head, a 12-lite arched glazed upper (4 across, the top row following the arch), a
// lock rail with a brass urn knocker and a raised-and-fielded lower panel; brass handleset on the latch side (east,
// the right as you face it from the porch). Fills the model's opening at plan y 6.118 (x 18.14-21.73, 9'-0" high); the
// corners above the arch are fixed oak spandrels. Built in world feet; the exterior face looks +z (to the porch).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { triplanar } from './island.js';
import { BRASS, polished, swept, turned } from './hardware.js';

export const FRONT_DOOR = { X0: 18.14, X1: 21.73, H: 9.0, Z: -6.1, T: 0.15 };

export function buildFrontDoor(clip, { oakMap } = {}) {
  const { X0, X1, H, Z, T } = FRONT_DOOR, W = X1 - X0, cx = W / 2, cp = { clippingPlanes: [clip] };
  const SPRING = 7.45, RISE = H - 0.03 - SPRING, A = W / 2 - 0.012;                       // the slab's arched head
  const G = { x0: 0.5, x1: W - 0.5, y0: 4.4, spring: 7.25, rise: 1.1 }; G.a = (G.x1 - G.x0) / 2;   // the glass
  const parts = { oak: [], dark: [], brass: [], glass: [], groove: [] };
  const archY = (x, a, spring, rise) => spring + rise * Math.sqrt(Math.max(0, 1 - ((x - cx) / a) ** 2));
  const archPath = (p, x0, x1, y0, spring, rise, n = 28, close = true) => {   // rect with an elliptical head, anticlockwise
    const a = (x1 - x0) / 2; p.moveTo(x0, y0); p.lineTo(x1, y0); p.lineTo(x1, spring);
    for (let i = 1; i <= n; i++) { const t = i / n * Math.PI; p.lineTo(cx + a * Math.cos(t), spring + rise * Math.sin(t)); }
    if (close) p.lineTo(x0, y0); return p;
  };
  const ext = (shape, z0, d) => { const e = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 4 }); e.translate(0, 0, z0); return e; };
  const box = (x0, x1, y0, y1, z0, z1, list) => { const b = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); b.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); list.push(b); return b; };

  // the slab, with the glazed opening cut through it
  const slab = archPath(new THREE.Shape(), 0.012, W - 0.012, 0.03, SPRING, RISE);
  slab.holes.push(archPath(new THREE.Path(), G.x0, G.x1, G.y0, G.spring, G.rise));
  parts.oak.push(ext(slab, -T / 2, T));
  // the fixed spandrels in the opening's square corners above the arch, a little back from the door's face
  const sp = new THREE.Shape(); sp.moveTo(0, SPRING); sp.lineTo(0, H); sp.lineTo(W, H); sp.lineTo(W, SPRING);
  for (let i = 1; i < 40; i++) { const t = i / 40 * Math.PI; sp.lineTo(cx + (A + 0.012) * Math.cos(t), SPRING + (RISE + 0.02) * Math.sin(t)); }
  sp.lineTo(0, SPRING); parts.oak.push(ext(sp, -T / 2 + 0.02, T - 0.04));
  // glass stops: an arched ring round the glazing, both faces
  for (const f of [1, -1]) {
    const o = 0.05, ring = archPath(new THREE.Shape(), G.x0 - o, G.x1 + o, G.y0 - o, G.spring, G.rise + o);
    ring.holes.push(archPath(new THREE.Path(), G.x0, G.x1, G.y0, G.spring, G.rise));
    parts.oak.push(ext(ring, f > 0 ? T / 2 : -T / 2 - 0.025, 0.025));
  }
  // muntins: 3 upright, 2 across (the upper one meeting the arch)
  const mw = 0.07, md = 0.1;
  for (let k = 1; k < 4; k++) { const x = G.x0 + k * (G.x1 - G.x0) / 4; box(x - mw / 2, x + mw / 2, G.y0, archY(x, G.a, G.spring, G.rise) - 0.01, -md / 2, md / 2, parts.oak); }
  for (const y of [5.85, 7.36]) {
    const half = y <= G.spring ? G.a : G.a * Math.sqrt(Math.max(0, 1 - ((y - G.spring) / G.rise) ** 2));
    box(cx - half + 0.01, cx + half - 0.01, y - mw / 2, y + mw / 2, -md / 2, md / 2, parts.oak);
  }
  { const gl = archPath(new THREE.Shape(), G.x0, G.x1, G.y0, G.spring, G.rise); const g = new THREE.ShapeGeometry(gl, 6);
    const back = g.clone(); back.rotateY(Math.PI); back.translate(W, 0, 0); parts.glass.push(g, back); }
  // the raised-and-fielded lower panel, each face: a moulded ring, the field proud of a sunk margin
  for (const f of [1, -1]) {
    const z = f * T / 2, px0 = 0.47, px1 = W - 0.47, py0 = 0.67, py1 = 3.31, r = 0.075;
    const zz = (a, b) => f > 0 ? [z + a, z + b] : [z - b, z - a];
    box(px0, px1, py0, py0 + r, ...zz(0, 0.035), parts.oak); box(px0, px1, py1 - r, py1, ...zz(0, 0.035), parts.oak);
    box(px0, px0 + r, py0 + r, py1 - r, ...zz(0, 0.035), parts.oak); box(px1 - r, px1, py0 + r, py1 - r, ...zz(0, 0.035), parts.oak);
    box(px0 + r + 0.13, px1 - r - 0.13, py0 + r + 0.13, py1 - r - 0.13, ...zz(0, 0.022), parts.oak);
    box(px0 + r + 0.06, px1 - r - 0.06, py0 + r + 0.06, py1 - r - 0.06, ...zz(-0.004, 0.011), parts.oak);
    box(0.2, W - 0.2, 0.0, 0.03, ...zz(-0.01, 0.02), parts.dark);                       // bronze kick edge
    // shadow lines where the moulding meets the stiles and where the field rises from its margin
    const line = (x0, x1, y0, y1, w, h) => { box(x0, x1, y0, y0 + w, ...zz(0, h), parts.groove); box(x0, x1, y1 - w, y1, ...zz(0, h), parts.groove);
      box(x0, x0 + w, y0, y1, ...zz(0, h), parts.groove); box(x1 - w, x1, y0, y1, ...zz(0, h), parts.groove); };
    line(px0 - 0.018, px1 + 0.018, py0 - 0.018, py1 + 0.018, 0.02, 0.003);
    line(px0 + r + 0.11, px1 - r - 0.11, py0 + r + 0.11, py1 - r - 0.11, 0.022, 0.012);
  }
  // brass: urn knocker (outside, centred on the lock rail), handleset (outside) and lever + turn (inside)
  const kn = (geo, x, y, z) => { geo.translate(x, y, z); parts.brass.push(geo); };
  { const z = T / 2, y = 3.95;
    kn(new THREE.BoxGeometry(0.1, 0.07, 0.02), cx, y + 0.17, z + 0.01);
    const urn = new THREE.LatheGeometry([[0, -0.1], [0.05, -0.08], [0.065, -0.02], [0.045, 0.05], [0.02, 0.08], [0.03, 0.1], [0, 0.12]].map(([r, h]) => new THREE.Vector2(r, h)), 16);
    urn.scale(1, 1, 0.45); kn(urn, cx, y + 0.06, z + 0.035);
    const ring = new THREE.TorusGeometry(0.075, 0.013, 8, 24, Math.PI); ring.rotateZ(Math.PI); kn(ring, cx, y - 0.03, z + 0.03);
    kn(new THREE.SphereGeometry(0.025, 12, 8), cx, y - 0.11, z + 0.03); }
  // owner, 24 Dec 2026: Emtek 4415 Jefferson handleset in lifetime polished brass - a long bevelled plate with the cylinder at
  // its head, a shaped thumb piece, and an S-curved grip ending in a ball foot; inside, a shorter plate with a thumb turn and
  // the round Waverly knob
  { const hx = W - 0.27, z = T / 2, zi = -T / 2, IN = 1 / 12;
    const plate = (w, y0, y1, s) => { const h = y1 - y0, b = 0.3 * IN, sh = new THREE.Shape(); sh.moveTo(-w / 2 + b, b); sh.lineTo(w / 2 - b, b); sh.lineTo(w / 2 - b, h - b); sh.lineTo(-w / 2 + b, h - b); sh.closePath();
      const e = new THREE.ExtrudeGeometry(sh, { depth: 0.2 * IN, bevelEnabled: true, bevelThickness: 0.28 * IN, bevelSize: b, bevelSegments: 1 }); if (s < 0) e.rotateY(Math.PI); e.translate(hx, y0, s > 0 ? z : zi); parts.brass.push(e); };
    const lathe = (P, y, s, seg = 28) => { const g = turned(P.map(([r, h]) => [r * IN, h * IN]), seg); if (s < 0) g.rotateY(Math.PI); g.translate(hx, y, s > 0 ? z : zi); parts.brass.push(g); };
    plate(2.6 * IN, 2.42, 4.0, 1);                                                           // 19 in, as the maker's drawing
    lathe([[0.98, 0.45], [0.98, 0.72], [0.86, 0.86], [0.62, 0.88], [0.6, 0.8], [0, 0.8]], 3.76, 1);       // the cylinder's collar and plug
    kn(new THREE.BoxGeometry(0.1 * IN, 0.42 * IN, 0.02), hx, 3.76, z + 0.068);
    { const P = [[3.23, 0.46], [3.235, 0.9], [3.21, 1.25], [3.13, 1.62], [3.03, 1.98], [2.92, 2.3], [2.82, 2.42], [2.72, 2.28], [2.63, 1.85], [2.575, 1.3], [2.545, 0.86], [2.54, 0.46]];     // the grip: out under the thumb piece, bellied, back in to its foot
      const c = new THREE.CatmullRomCurve3(P.map(([y, o]) => new THREE.Vector3(0, y, o * IN))).getPoints(44), n = c.length - 1;
      const g = swept(c.map((p, k) => { const t = k / n; return [p.y, p.z, (0.27 + 0.32 * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.06) / 0.84))) ** 1.4) * IN]; }), 14);   // u = height, w = out
      g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1))); g.translate(hx, 0, z); parts.brass.push(g); }
    lathe([[0.62, 0.46], [0.62, 0.6], [0.42, 0.78], [0.3, 0.86]], 2.54, 1, 22); kn(new THREE.SphereGeometry(0.42 * IN, 20, 14), hx, 2.505, z + 0.95 * IN);
    { const sh = new THREE.Shape(); sh.moveTo(-0.3 * IN, 0); sh.lineTo(0.3 * IN, 0); sh.lineTo(0.42 * IN, 1.1 * IN); sh.quadraticCurveTo(0.8 * IN, 1.5 * IN, 0.5 * IN, 1.95 * IN); sh.quadraticCurveTo(0, 2.2 * IN, -0.5 * IN, 1.95 * IN); sh.quadraticCurveTo(-0.8 * IN, 1.5 * IN, -0.42 * IN, 1.1 * IN); sh.closePath();   // the thumb piece, dipped to the thumb
      const e = new THREE.ExtrudeGeometry(sh, { depth: 0.12 * IN, bevelEnabled: true, bevelThickness: 0.05 * IN, bevelSize: 0.05 * IN, bevelSegments: 2, curveSegments: 8 }); e.rotateX(Math.PI / 2 - 0.22); e.translate(hx, 3.31, z + 0.4 * IN); parts.brass.push(e); }
    plate(2.6 * IN, 3.12, 3.95, -1);                                                         // inside, 10 in
    lathe([[0.7, 0.45], [0.7, 0.58], [0.5, 0.72], [0.25, 0.78]], 3.76, -1); { const t = new THREE.SphereGeometry(0.5 * IN, 16, 10); t.scale(0.32, 1.1, 0.75); kn(t, hx, 3.76, zi - 1.0 * IN); }
    lathe([[1.2, 0.45], [1.2, 0.56], [1.0, 0.7], [0.55, 0.8], [0.44, 1.1], [0.5, 1.4], [0.9, 1.6], [1.12, 1.78], [1.17, 2.0], [1.1, 2.2], [0.96, 2.32], [0.92, 2.3], [0.84, 2.37], [0.5, 2.46], [0, 2.5]], 3.27, -1, 32); }
  for (const y of [0.9, 4.5, 8.0]) box(0.0, 0.06, y, y + 0.33, -0.04, 0.04, parts.brass);  // hinge knuckles

  // a dark threshold under it, the width of the frame
  box(-0.3, W + 0.3, -0.01, 0.045, -0.36, 0.36, parts.dark);
  box(-0.3, W + 0.3, 0.0, 0.29, 0.085, 0.36, parts.dark);      // outside, the sill the raised brick pad runs up to (24 Dec 2026)

  const g = new THREE.Group(); g.name = 'FrontDoor';
  const put = (list, mat, uv) => {
    if (!list.length) return;
    const geo = mergeGeometries(list.map(q => { q = q.index ? q.toNonIndexed() : q; q.deleteAttribute('uv'); if (!q.attributes.normal) q.computeVertexNormals(); return q; }));
    geo.translate(X0, 0, Z);
    if (uv === 'oak') triplanar(geo, 3.2);
    else if (uv === 'blank') geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; g.add(m);
  };
  const oakM = new THREE.MeshStandardMaterial(oakMap ? { map: oakMap, color: '#e8c79e', roughness: 0.6, metalness: 0, envMapIntensity: 0.6, ...cp }
    : { color: '#c9a678', roughness: 0.62, ...cp });
  const brassM = polished(BRASS, clip);
  const darkM = new THREE.MeshStandardMaterial({ color: '#2b2722', roughness: 0.6, ...cp });
  put(parts.oak, oakM, oakMap ? 'oak' : null); put(parts.brass, brassM, 'blank'); put(parts.dark, darkM);   // no glass pane: it showed as nothing against the scene behind and cost a draw
  put(parts.groove, new THREE.MeshStandardMaterial({ color: '#8b6a49', roughness: 0.6, ...cp }));
  return g;
}
