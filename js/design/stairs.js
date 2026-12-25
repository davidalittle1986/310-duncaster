// The main stair's railing, rebuilt from the owner's site photos (13 Dec 2026). What the photos show:
//  - a natural white-oak handrail with a rounded, plowed profile, running continuously: up the lower flight, rising
//    through a curved gooseneck over the inside-corner newel, and rolling over into the long run;
//  - black iron balusters, two to a tread, each with a turned ornament (alternating a long vase and a double
//    knuckle) and a square shoe on the tread;
//  - square oak box newels at the foot of the flight and at the inside corner;
//  - a square landing at the corner (the model had it split on a 45 degree diagonal), with the long run's first two
//    steps running straight off it;
//  - a guard rail across the landing's open side towards the hall, which the model was missing.
// World feet, plan (x, y) = world (x, -z). Merged to one draw per material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const IN = 1 / 12;
// lower flight: six treads rising west from x 42.05; tread i (1-6) has its nosing at x = 42.05 - RUN_L (i - 1)
const X0 = 42.05, RUN_L = 0.682, RISE = 0.5806;
const LAND = 4.07;                                      // the corner landing
const ZS = -24.82, ZN = -21.24;                         // the lower flight's open sides (south, north)
const XL = 37.56;                                       // the long run's open side
const RAIL = 2.95;                                      // rail centre above the nosing line
// long run: two deep steps off the landing, then twelve standard treads (nosing z, top y)
const UP = [[-24.9, 4.65], [-26.19, 5.23]];
for (let k = 0; k < 12; k++) UP.push([-27.47 - 0.7555 * k, 5.81 + RISE * k]);

const lowNose = x => RISE * (1 + (X0 - x) / RUN_L);
function upNose(z) {                                    // nosing line along the long run, piecewise linear
  if (z >= UP[0][0]) return UP[0][1];
  for (let i = 1; i < UP.length; i++) if (z >= UP[i][0]) { const [z0, y0] = UP[i - 1], [z1, y1] = UP[i]; return y0 + (y1 - y0) * (z - z0) / (z1 - z0); }
  return UP[UP.length - 1][1];
}

export function buildStair(clip, { floorMap, white }) {
  const cp = { clippingPlanes: [clip] };
  const iron = new THREE.MeshStandardMaterial({ color: '#1a1918', roughness: 0.42, metalness: 0.65, envMapIntensity: 0.8, ...cp });
  const tt = floorMap('oak_natural').clone(); tt.needsUpdate = true; tt.repeat.setScalar(2 / 5.2);
  const tread = new THREE.MeshBasicMaterial({ map: tt, color: '#c4ae95', ...cp });   // toned to the model's baked treads
  // the railing in the floor's own white oak (owner, 23 Dec 2026): the same image and tone as the treads, every part cut
  // from one long board of it so no joint line crosses a post or the rail; the shading is carried per vertex
  const ot = floorMap('oak_natural').clone(); ot.needsUpdate = true; ot.repeat.set(1, 1); ot.offset.set(0, 0); ot.rotation = 0;
  const oak = new THREE.MeshBasicMaterial({ name: 'RailOak', map: ot, color: '#c4ae95', vertexColors: true, ...cp });
  const paint = new THREE.MeshBasicMaterial({ color: white, ...cp }); paint.color.multiplyScalar(0.93);
  const parts = new Map(), add = (g, m) => { for (const k of Object.keys(g.attributes)) if (!/^(position|normal|uv)$/.test(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (m === oak) { const { swept, k } = g.userData; g = g.index ? g.toNonIndexed() : g; Object.assign(g.userData, { swept, k }); boardUV(g); }
    (parts.get(m) || parts.set(m, []).get(m)).push(g.index ? g.toNonIndexed() : g); return g; };
  const box = (x0, x1, y0, y1, z0, z1, m) => { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return add(g, m); };

  // ── the square corner landing (owner, 14 Dec 2026: the model's floor here was still the winder's triangle) ──
  box(33.67, 37.95, 0, LAND - 0.1, -24.9, -21.05, paint);                       // the platform, solid to the floor, painted
  { const t = box(33.67, 37.95 + 0.07, LAND - 0.1, LAND, -24.9, -21.05 + 0.07, tread); planarUV(t, 'y'); }   // oak, nosed on both open edges
  box(37.9, 38.72, 2.6, 3.39, -21.12, -21.05, paint);                             // close the skirt under the flight's top tread
  // owner, 24 Dec 2026: the flight's sides are one piece of sheetrock - a flat sheet over the model's column-by-column faces
  for (const [z, s] of [[-21.05 + 0.011, 1], [-24.898 - 0.012, -1]]) { const x1 = s > 0 ? 33.67 : 37.95, sh = new THREE.Shape(); sh.moveTo(x1, 0); sh.lineTo(X0 - 0.03, 0);
    for (let i = 1; i <= 6; i++) { sh.lineTo(X0 - 0.03 - RUN_L * (i - 1), RISE * i - 0.085); sh.lineTo(X0 - 0.03 - RUN_L * i, RISE * i - 0.085); }
    sh.lineTo(37.93, RISE * 6 - 0.085); sh.lineTo(37.93, LAND - 0.1); sh.lineTo(x1, LAND - 0.1); sh.closePath(); const g = new THREE.ShapeGeometry(sh); if (s < 0) { const a = g.index.array; for (let k = 0; k < a.length; k += 3) [a[k + 1], a[k + 2]] = [a[k + 2], a[k + 1]]; g.computeVertexNormals(); } g.translate(0, 0, z); add(g, paint); }
  // the long run's side: one flat sheet under the treads outside, and one across the landing's end (the pantry's side is in pantry.js)
  { const flat = (P, x, s) => { const sh = new THREE.Shape(P.map(([z, y]) => new THREE.Vector2(-z, y))), g = new THREE.ShapeGeometry(sh); g.rotateY(Math.PI / 2); if (s < 0) { const a = g.index.array; for (let k = 0; k < a.length; k += 3) [a[k + 1], a[k + 2]] = [a[k + 2], a[k + 1]]; g.computeVertexNormals(); } g.translate(x, 0, 0); add(g, paint); };
    const T = UP.slice(2).filter(([z]) => z > -33.2), P = [[-27.47, 0]]; for (const [z, y] of T) P.push([z, y - 0.09], [Math.max(-33.22, z - 0.7555), y - 0.09]); P.push([-33.22, 0]); flat(P, 37.72, 1); flat([[-27.47, 0], [-27.47, 5.12], [-33.2, 9.5], [-33.2, 0]], 37.712, 1);   // a plain backing, so no hairline between the steps' triangles shows
    box(37.6, 37.955, 0, 5.12, -27.49, -27.46, paint);                             // and round the corner at the landing's end
    flat([[-21.05, 0], [-21.05, LAND - 0.1], [-24.9, LAND - 0.1], [-24.9, 4.55], [-26.19, 4.55], [-26.19, 5.13], [-27.47, 5.13], [-27.47, 0]], 37.962, 1); }
  // ── the landing's two straight steps (replacing the diagonal winders) ──
  const steps = [[-24.9, -26.19, 4.65], [-26.19, -27.47, 5.23]];
  for (const [zf, zb, top] of steps) {
    box(33.67, 37.72, 3.2, top - 0.09, zb, zf, paint);                           // block, painted riser and open side
    const t = box(33.67, 37.69 + 0.07, top - 0.09, top, zb, zf + 0.09, tread);   // oak tread with nosing + return
    planarUV(t, 'y');
  }

  // ── handrail: a swept plowed profile ──
  const prof = railProfile();
  const sweep = (pts) => add(sweepGeo(new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5), prof, Math.ceil(pts.length * 14)), oak);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  // main rail: foot newel -> lower flight -> gooseneck at the corner newel -> long run -> top
  const main = [];
  for (const x of [41.76, 41.2, 40.4, 39.6, 38.8, 38.3]) main.push(V(x, lowNose(x) + RAIL, ZS));
  main.push(V(38.02, lowNose(38.02) + RAIL + 0.03, ZS), V(37.86, 7.2, ZS - 0.01), V(37.8, 7.48, ZS - 0.04),
    V(37.72, 7.7, -24.98), V(37.6, 7.84, -25.25));
  for (const z of [-25.7, -26.3, -26.9, -27.47]) main.push(V(XL, upNose(z) + RAIL, z));
  for (let k = 2; k < 13; k += 2) main.push(V(XL, UP[k + 1][1] + RAIL, UP[k + 1][0]));
  main.push(V(XL, UP[13][1] + RAIL, -36.2));
  sweep(main);
  // north rail: foot newel -> lower flight -> easing over to level -> across the landing to the wall
  const north = [];
  for (const x of [41.76, 41.0, 40.2, 39.4, 38.8, 38.4]) north.push(V(x, lowNose(x) + RAIL, ZN));
  north.push(V(38.12, 6.9, ZN), V(37.85, 7.02, ZN), V(37.5, 7.06, ZN), V(36.2, 7.07, ZN), V(34.9, 7.07, ZN), V(33.72, 7.07, ZN));
  sweep(north);
  // wall rosette where the north rail meets the wall
  { const r = new THREE.CylinderGeometry(0.16, 0.16, 0.06, 24); r.rotateZ(Math.PI / 2); r.translate(33.7, 7.07, ZN); add(r, oak); }

  // ── newels: square box posts with a plinth, a sunk panel line and a moulded cap ──
  const newel = (x, z, y0, top, capped = true) => {
    const s = 0.31;
    box(x - s / 2, x + s / 2, y0, top - 0.12, z - s / 2, z + s / 2, oak);
    box(x - 0.2, x + 0.2, y0, y0 + 0.55, z - 0.2, z + 0.2, oak);                 // plinth
    box(x - 0.215, x + 0.215, y0 + 0.55, y0 + 0.6, z - 0.215, z + 0.215, oak);
    for (const [dx, dz, w, d] of [[0, s / 2, s * 0.55, 0.012], [0, -s / 2, s * 0.55, 0.012], [s / 2, 0, 0.012, s * 0.55], [-s / 2, 0, 0.012, s * 0.55]]) {
      const panel = new THREE.BoxGeometry(w + 0.006, (top - 0.12) - (y0 + 0.75) - 0.35, d + 0.006);     // a fine bead outlining the panel
      panel.translate(x + dx, (y0 + 0.75 + top - 0.47) / 2, z + dz); add(panel, oak);
      const line = new THREE.BoxGeometry(w + (dz ? 0.022 : -0.004), (top - 0.12) - (y0 + 0.75) - 0.334, d + (dx ? 0.022 : -0.004)); line.userData.k = 0.72;   // the shadow line round it
      line.translate(x + dx, (y0 + 0.75 + top - 0.47) / 2, z + dz); add(line, oak);
    }
    box(x - 0.2, x + 0.2, top - 0.25, top - 0.19, z - 0.2, z + 0.2, oak);         // collar under the cap
    if (capped) { box(x - 0.23, x + 0.23, top - 0.12, top - 0.04, z - 0.23, z + 0.23, oak);
      const c = new THREE.CylinderGeometry(0.17, 0.23, 0.06, 4, 1); c.rotateY(Math.PI / 4); c.translate(x, top - 0.01, z); add(c, oak); }
  };
  newel(41.92, ZS, 0, lowNose(41.76) + RAIL + 0.42);
  newel(41.92, ZN, 0, lowNose(41.76) + RAIL + 0.42);
  newel(37.84, -24.86, 0, 7.12, false);                                          // the gooseneck sits on the corner newel
  newel(XL, -36.35, UP[13][1], UP[13][1] + RAIL + 0.45);

  // ── balusters ──
  const bal = [];
  let n = 0;
  const baluster = (x, z, y0, railY) => {
    const y1 = railY - 0.08, kind = n++ % 2;
    const bar = new THREE.BoxGeometry(0.042, y1 - y0, 0.042); bar.translate(x, (y0 + y1) / 2, z); bal.push(bar);
    const shoe = new THREE.BoxGeometry(0.1, 0.09, 0.1); shoe.translate(x, y0 + 0.045, z); bal.push(shoe);
    const sh2 = new THREE.BoxGeometry(0.075, 0.03, 0.075); sh2.translate(x, y0 + 0.105, z); bal.push(sh2);
    const oc = railY - 1.55;                                                       // ornaments ride parallel to the rail
    const orn = new THREE.LatheGeometry(ornament(kind).map(([r, h]) => new THREE.Vector2(r, h)), 16);
    const h = kind ? 0.95 : 0.8; orn.translate(x, oc - h / 2, z); bal.push(orn);
  };
  for (const z of [ZS, ZN]) for (let i = 1; i <= 6; i++) {
    const xf = X0 - RUN_L * (i - 1);
    for (const f of [0.25, 0.75]) { const x = xf - RUN_L * f + 0.04; baluster(x, z, RISE * i, lowNose(x) + RAIL); }
  }
  for (let k = 0; k < UP.length - 1; k++) {
    const [zf, top] = UP[k], zb = UP[k + 1][0], fr = k < 2 ? [0.17, 0.5, 0.83] : [0.25, 0.75];
    for (const f of fr) { const z = zf + (zb - zf) * f; baluster(XL, z, top, upNose(z + 0.04) + RAIL); }
  }
  { const [zf, top] = UP[13]; for (const f of [0.25]) baluster(XL, zf - 0.19, top, top + RAIL + 0.1); }
  for (let x = 37.55; x > 33.85; x -= 0.37) baluster(x, ZN, LAND, 7.07);          // landing guard
  add(mergeGeometries(bal.map(g => { if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g.index ? g.toNonIndexed() : g; })), iron);

  const g = new THREE.Group(); g.name = 'StairRailing';
  for (const [m, geos] of parts) { const mesh = new THREE.Mesh(mergeGeometries(geos), m); mesh.castShadow = m !== tread && m !== paint; mesh.receiveShadow = true; g.add(mesh); }
  return g;
}

// turned iron ornaments (feet): 0 = a long vase between collars, 1 = a double knuckle
function ornament(kind) {
  const c = (y, r = 0.045) => [[0.021, y], [r, y + 0.01], [r, y + 0.035], [0.021, y + 0.045]];
  if (kind === 0) {
    const pts = [[0.021, 0], ...c(0.0).slice(1)], vase = [];
    for (let i = 0; i <= 14; i++) { const t = i / 14; vase.push([0.024 + 0.05 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.85)), 1.3), 0.06 + t * 0.62]); }
    return [...pts, ...vase, ...c(0.69).slice(1), [0.021, 0.8]];
  }
  const knuck = (y0) => { const k = []; for (let i = 0; i <= 10; i++) { const t = i / 10; k.push([0.024 + 0.055 * Math.sin(Math.PI * t), y0 + t * 0.2]); } return k; };
  return [[0.021, 0], ...c(0.0).slice(1), ...knuck(0.06), ...c(0.27).slice(1), [0.024, 0.34], [0.03, 0.4], [0.024, 0.46], ...c(0.48).slice(1), ...knuck(0.54), ...c(0.75).slice(1), [0.021, 0.95]];
}

// handrail cross-section (feet, x across, y up, centred): a 2-5/8" x 2-3/8" rounded top with coves and a plowed foot
function railProfile() {
  const p = [], w = 2.6 * IN / 2;
  for (let i = 0; i <= 12; i++) { const a = Math.PI * i / 12; p.push([Math.cos(a) * w, 0.35 * IN + Math.sin(a) * 0.85 * IN]); }     // crown
  p.push([-w, 0.1 * IN], [-w + 0.25 * IN, -0.25 * IN], [-w + 0.3 * IN, -0.55 * IN], [-0.8 * IN, -0.7 * IN], [-0.8 * IN, -1.15 * IN],
    [0.8 * IN, -1.15 * IN], [0.8 * IN, -0.7 * IN], [w - 0.3 * IN, -0.55 * IN], [w - 0.25 * IN, -0.25 * IN], [w, 0.1 * IN]);
  return p;
}

// sweep a closed profile along a curve with a frame that keeps "up" up (no Frenet twist through the vertical gooseneck)
function sweepGeo(curve, prof, segs) {
  const pos = [], uv = [], idx = [], np = prof.length, up = new THREE.Vector3(0, 1, 0);
  let side = new THREE.Vector3(1, 0, 0); let len = 0, prev = null;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, P = curve.getPointAt(t), T = curve.getTangentAt(t);
    const s = new THREE.Vector3().crossVectors(T, up); if (s.lengthSq() > 1e-4) side = s.normalize();
    const u = new THREE.Vector3().crossVectors(side, T).normalize();
    if (prev) len += P.distanceTo(prev); prev = P;
    for (let j = 0; j < np; j++) { const [a, b] = prof[j]; pos.push(P.x + side.x * a + u.x * b, P.y + side.y * a + u.y * b, P.z + side.z * a + u.z * b); uv.push(len, 0.3 * Math.abs(2 * j / np - 1)); }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < np; j++) {
    const a = i * np + j, b = i * np + (j + 1) % np, c = a + np, d = b + np; idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); g.userData.swept = true;
  return g;
}

function planarUV(g, axis) {
  const P = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i) / 2, P.getZ(i) / 2);
}

// one board of the floor image (2048 px = 17.06 ft): its left edge, top and length, in feet. `len` runs along the grain.
const BOARD = { u: 2.50, v: 7.70, w: 0.5, l: 7.7, tile: 17.0604 };
function boardUV(g) {
  const P = g.attributes.position, N = g.attributes.normal, uv = g.attributes.uv, col = new Float32Array(P.count * 3), swept = g.userData.swept;
  g.computeBoundingBox(); const b = g.boundingBox, c = b.getCenter(new THREE.Vector3());
  const back = (t, L) => { t = Math.abs(t) % (2 * L); return t > L ? 2 * L - t : t; };                  // runs up the board and back down it
  for (let i = 0; i < P.count; i++) {
    const nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i), x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    let along, across;
    if (swept) { along = uv.getX(i); across = uv.getY(i); }
    else if (Math.abs(ny) > 0.6) { along = x - b.min.x; across = z - c.z + 0.25; }
    else { along = y + 0.9 * c.z; across = (Math.abs(nx) > Math.abs(nz) ? z - c.z : x - c.x) + 0.25; }   // posts: grain runs up, each from its own spot
    uv.setXY(i, (BOARD.u + Math.min(BOARD.w, Math.max(0, across))) / BOARD.tile, (BOARD.v + back(along, BOARD.l)) / BOARD.tile);
    const k = (0.97 + (ny > 0 ? 0.1 : 0.32) * ny + 0.05 * nx - 0.05 * nz) * (g.userData.k || 1); col[3 * i] = col[3 * i + 1] = col[3 * i + 2] = k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
