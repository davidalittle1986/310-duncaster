// Shared pieces of the 3D furniture: materials, primitives, fabrics and wood, used by the per-maker modules.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { shade } from '../catalog.js';
import { asset } from '../assets.js';

// ─── 3D shapes (three: x right, y up, z = front) ─────────────────────────────
const matCache = new Map();
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...opts }));
  return matCache.get(key);
}
function box(g, w, h, d, x, y, z, m) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(Math.max(w, 0.01), Math.max(h, 0.01), Math.max(d, 0.01)), m);
  mesh.position.set(x, y + h / 2, z); g.add(mesh); return mesh;
}
function cyl(g, r0, r1, h, x, y, z, m, seg = 24) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, Math.max(h, 0.01), seg), m);
  mesh.position.set(x, y + h / 2, z); g.add(mesh); return mesh;
}
const LEG = '#5b4632';
let oakTex = null;
function edisonOak() {
  if (!oakTex) { oakTex = new THREE.TextureLoader().load(asset('data/design/edison_oak.jpg'));
    oakTex.colorSpace = THREE.SRGBColorSpace; oakTex.wrapS = oakTex.wrapT = THREE.RepeatWrapping; oakTex.anisotropy = 8; }
  return oakTex;
}
function woodUV(geo, along = 'x') {                     // planar UVs by world size (2 ft per image), grain along `along`
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2), k = 1 / 2;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (along === 'y') { u = y; v = ax > az ? z : x; }                     // legs: grain runs up
    else if (ay >= ax && ay >= az) { u = x; v = z; }
    else if (az >= ax) { u = x; v = y; } else { u = z; v = y; }
    uv[2 * i] = u * k; uv[2 * i + 1] = v * k;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}
// ─── owner's furniture, modelled from the makers' product photos (owner, 10 Dec 2026) ───
const IN = 1 / 12;
const canvasTex = (size, draw, rep = 1) => { const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep, rep); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const texCache = {};
function fabric(kind, base) {                            // 'boucle' | 'linen' | 'weave', tinted by base colour
  const k = kind + base; if (texCache[k]) return texCache[k];
  const t = canvasTex(256, (x, n) => {
    x.fillStyle = base; x.fillRect(0, 0, n, n);
    if (kind === 'boucle') for (let i = 0; i < 2600; i++) { const r = 1 + Math.random() * 2.2, l = Math.random();
      x.fillStyle = l < 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(90,80,65,0.16)'; x.beginPath();
      x.arc(Math.random() * n, Math.random() * n, r, 0, 7); x.fill(); }
    else if (kind === 'linen') { for (let i = 0; i < n; i += 2) { x.fillStyle = `rgba(${i % 4 ? '255,255,255' : '80,70,55'},0.07)`;
      x.fillRect(0, i, n, 1); x.fillRect(i, 0, 1, n); }
      for (let i = 0; i < 400; i++) { x.fillStyle = 'rgba(90,80,60,0.12)'; x.fillRect(Math.random() * n, Math.random() * n, 2 + Math.random() * 10, 1); } }
    else for (let y = 0; y < n; y += 3) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '120,105,85'},${0.08 + Math.random() * 0.12})`;
      x.fillRect(0, y, n, 2); }
  }, kind === 'weave' ? 1 : 3);
  return (texCache[k] = t);
}
const fabricMat = (kind, base, rough = 0.95) => new THREE.MeshStandardMaterial({ map: fabric(kind, base), roughness: rough });
function woodMat(tint, rough = 0.6) {                    // the worn-oak photo texture, tinted
  const t = edisonOak().clone(); t.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map: t, color: tint, roughness: rough, normalMap: reliefMap('data/design/edison_oak_n.jpg'),
    normalScale: new THREE.Vector2(0.5, 0.5) });
}
const solid = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
function put(g, geo, m, x, y, z, uvAlong) { const o = new THREE.Mesh(uvAlong ? woodUV(geo, uvAlong === true ? 'x' : uvAlong) : geo, m);
  o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; }
const rbox = (w, h, d, r = 0.05, seg = 3) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
const taperLeg = (r0, r1, h, seg = 12) => new THREE.CylinderGeometry(r0, r1, h, seg);

// a soft upholstered block: a finely divided rounded box whose faces crown outward like a filled cushion
// (top/bottom by `crown`, front/back by `belly`, sides a little), so light rolls over it instead of flat facets
function softBox(w, h, d, r, crown = 0, belly = 0, side = 0) {
  // three steps round each edge, wide ones over the middle (owner, 24 Dec 2026: the detail goes where it shows)
  const E = 3, n = k => Math.max(2, Math.min(9, Math.round((k - 2 * r) / (2.4 * IN)))), nw = n(w), nh = n(h), nd = n(d);
  let g = new THREE.BoxGeometry(w, h, d, nw + 2 * E, nh + 2 * E, nd + 2 * E);
  { const P = g.attributes.position, re = (v, half, m) => { const T = m + 2 * E, i = Math.round((v / (2 * half) + 0.5) * T), k = Math.min(i, T - i), sg = i < T / 2 ? -1 : 1;
      return k < E ? sg * (half - r + r * Math.tan(Math.PI / 4 * (1 - k / E))) : (half - r) * (2 * (i - E) / m - 1); };
    for (let i = 0; i < P.count; i++) P.setXYZ(i, re(P.getX(i), w / 2, nw), re(P.getY(i), h / 2, nh), re(P.getZ(i), d / 2, nd)); }
  g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g);
  const P = g.attributes.position, hx = w / 2, hy = h / 2, hz = d / 2, ix = hx - r, iy = hy - r, iz = hz - r, v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const cx = Math.max(-ix, Math.min(ix, x)), cy = Math.max(-iy, Math.min(iy, y)), cz = Math.max(-iz, Math.min(iz, z));
    v.set(x - cx, y - cy, z - cz); if (v.lengthSq() > 1e-12) v.setLength(r);
    let X = cx + v.x, Y = cy + v.y, Z = cz + v.z;
    const u = X / hx, t = Y / hy, q = Z / hz, e = a => Math.max(0, 1 - a * a);
    Y += crown * e(u) * e(q) * t; Z += belly * e(u) * e(t) * q; X += side * e(t) * e(q) * u;
    P.setXYZ(i, X, Y, Z);
  }
  g.computeVertexNormals(); return g;
}
// upholstery: the swatch photo for colour, its relief (tools/make_normals.py) for the weave catching the light, and a
// soft sheen; maximum anisotropy keeps the weave crisp on cushions seen at a glancing angle
const reliefCache = {};
function reliefMap(url) {
  if (!reliefCache[url]) { const t = new THREE.TextureLoader().load(asset(url)); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 16; reliefCache[url] = t; }
  return reliefCache[url];
}
const sheenFabric = (map, color, relief = 1, normalUrl = null) => new THREE.MeshPhysicalMaterial({ map, color, roughness: 0.93,
  ...(normalUrl ? { normalMap: reliefMap(normalUrl), normalScale: new THREE.Vector2(relief, relief) } : { bumpMap: map, bumpScale: relief }),
  sheen: 0.6, sheenRoughness: 0.75, sheenColor: new THREE.Color('#f3ede4') });

function fabricUV(geo, k) {                              // box-projected UVs, k repeats per foot
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v; if (ay >= ax && ay >= az) { u = x; v = z; } else if (az >= ax) { u = x; v = y; } else { u = z; v = y; }
    uv[2 * i] = u * k; uv[2 * i + 1] = v * k;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo;
}
function spool(L, r0, r1, pitch = 1.3 * IN, seg = 11) {  // a bobbin-turned rod along +y from 0 to L
  const n = Math.max(1, Math.round(L / pitch)), pts = [new THREE.Vector2(0.001, 0)], B = [0, 0.09, 0.26, 0.5, 0.74, 0.91];
  for (let i = 0; i < n; i++) for (const b of B) pts.push(new THREE.Vector2(r0 + (r1 - r0) * Math.pow(Math.sin(Math.PI * b), 0.55), (i + b) / n * L));
  pts.push(new THREE.Vector2(r0, L), new THREE.Vector2(0.001, L));
  return new THREE.LatheGeometry(pts, seg);
}
const photoTexCache = {};
function photoTex(url) {
  if (!photoTexCache[url]) { const t = new THREE.TextureLoader().load(asset(url)); t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; photoTexCache[url] = t; }
  return photoTexCache[url];
}

// ── upholstery in the owner's swatches (24 Dec 2026; tools/make_living_fabrics.py) ──
// a woven cloth: its picture and relief, toned so it reads in the room as the swatch does in the hand
const clothCache = {};
function cloth(name, { tone = 0.6, tint = [1, 1, 1], relief = 0.7, sheen = 0.2 } = {}) {
  return clothCache[name + tone + tint] ||= new THREE.MeshPhysicalMaterial({ map: photoTex(`data/design/${name}.jpg`), normalMap: reliefMap(`data/design/${name}_n.jpg`), normalScale: new THREE.Vector2(relief, relief),
    color: new THREE.Color(...tint.map(k => k * tone)), roughness: 0.94, sheen, sheenRoughness: 0.8, sheenColor: new THREE.Color('#d9d3c6') });
}
// cloth cut square to every face, `tile` inches to the repeat: threads never smear round an edge, the panels meet at a seam
function sew(geo, tile, { u0 = 0, v0 = 0, tileV = tile } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2), ku = 1 / (tile * IN), kv = 1 / (tileV * IN);
  for (let i = 0; i < p.count; i += 3) { let x = 0, y = 0, z = 0; for (let k = i; k < i + 3; k++) { x += n.getX(k); y += n.getY(k); z += n.getZ(k); } const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
    for (let k = i; k < i + 3; k++) { const X = p.getX(k), Y = p.getY(k), Z = p.getZ(k); const [u, v] = ay >= ax && ay >= az ? [X, -Z] : az >= ax ? [z < 0 ? -X : X, Y] : [x < 0 ? Z : -Z, Y]; uv[2 * k] = u0 + u * ku; uv[2 * k + 1] = v0 + v * kv; } }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
// a knife-edge pillow standing in the xy plane, w x h, `t` deep: plump in the middle, drawn in between its corners, with the
// slack gathering toward them
function pillow(w, h, t, tile, { u0 = 0.5, v0 = 0.5, tileV = tile, n = 14, seed = 1 } = {}) {
  const pos = [], uv = [], idx = [], R = n + 1, e = a => Math.sign(a) * (1 - (1 - Math.abs(a)) ** 1.35);
  for (const f of [1, -1]) for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const a = e(2 * i / n - 1), b = e(2 * j / n - 1), A = 1 - a * a, B = 1 - b * b, x = w / 2 * a * (1 - 0.055 * B * a * a), y = h / 2 * b * (1 - 0.055 * A * b * b);
    const fold = 0.035 * t * Math.sin(5.2 * (a + b * f) + seed * 1.7) * Math.sin(4.4 * (a - b) + seed) * Math.min(1, 3 * A * B) * (1 - 0.5 * A * B);
    pos.push(x, y, f * (t / 2 * Math.pow(A * B, 0.4) * (0.86 + 0.14 * A * B) + (A * B > 0 ? 0.004 + fold : 0)));
    uv.push(u0 + f * x / (tile * IN), v0 + y / (tileV * IN)); }
  for (const f of [0, 1]) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = f * R * R + j * R + i, b = a + 1, c = a + R, d = c + 1; if (f) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// the corded seam round a box cushion: a level ring w x d with corners of radius r
function welt(w, d, r, cord = 0.17 * IN, tile = 8) {
  const pts = [], S = 5, C = 4; for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let k = 0; k <= C; k++) { const a = (a0 + k / C) * Math.PI / 2; pts.push([sx * (w / 2 - r) + r * Math.cos(a), sz * (d / 2 - r) + r * Math.sin(a), Math.cos(a), Math.sin(a)]); }
  const pos = [], nor = [], uv = [], idx = [], n = pts.length; let len = 0;
  for (let i = 0; i <= n; i++) { const p = pts[i % n], q = pts[(i + n - 1) % n]; if (i) len += Math.hypot(p[0] - q[0], p[1] - q[1]);
    for (let j = 0; j <= S; j++) { const t = j / S * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); pos.push(p[0] + p[2] * c * cord, s * cord, p[1] + p[3] * c * cord); nor.push(p[2] * c, s, p[3] * c); uv.push(len / (tile * IN), j / S * 0.13); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < S; j++) { const a = i * (S + 1) + j, b = a + S + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}

export { cloth, sew, pillow, welt, texCache, reliefMap, mat, box, cyl, LEG, edisonOak, woodUV, IN, canvasTex, fabric, fabricMat, woodMat, solid, put, rbox, taperLeg, softBox, sheenFabric, fabricUV, spool, photoTex, shade };
