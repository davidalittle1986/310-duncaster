// AR on the phone (owner, 21 Dec 2026: "open my camera and walk the house with the furniture where it is in the render").
// No app and nothing to pay for: iOS's own AR viewer (AR Quick Look) opens a .usdz straight from Safari. We build one per
// room, in the browser, from the design as it stands, and anchor it to a printed picture (data/design/ar/marker.png,
// tools/make_ar_marker.py; printSheet() below lays it out at 7 in) laid on the floor with its black corner pushed into a known corner of the room. When the camera
// finds the picture, the room's furniture appears at full size where the plan has it.
//
// Frames. Plan: feet, x right, y toward the rear, z up. The viewer's image anchor: origin at the picture's centre, +y out of
// the picture (up, as it lies on the floor), +x toward the picture's right edge, -z toward its top edge. The black corner is
// the picture's bottom-left, so with the corner tucked in, its bottom edge runs along one wall (r) and its left edge along
// the other (w), r x w pointing up. The stage is in centimetres (metersPerUnit 0.01) so the marker's physicalWidth reads the
// same whichever unit the viewer takes it in.
import * as THREE from 'three';
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js';
import { unzipSync, zipSync, strToU8, strFromU8 } from 'three/addons/libs/fflate.module.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { shape3d, prepareShapes } from './shapes/index.js';
import { roomAt, corners as footprint } from './geom.js';
import { asset } from './assets.js';

const S = 7 / 12;                    // the printed picture: 7 in square
const CM = 30.48;                    // feet -> centimetres
const MARKER_PNG = 'data/design/ar/marker.png';

// ─── where the marker can go: wall corners of the room, both walls solid at the floor, no cabinet or piece in it ───
const inWall = (plan, x, y) => plan.walls.some(w => w.z0 < 0.4 && w.z1 > 3 && x >= w.x0 - 0.15 && x <= w.x1 + 0.15 && y >= w.y0 - 0.15 && y <= w.y1 + 0.15);
const inRoom = (r, x, y) => r.rects.some(([a, b, c, d]) => x > a && x < c && y > b && y < d);
export function markerSpots(plan, r, pieces) {
  const out = [], seen = new Set();
  for (const [x0, y0, x1, y1] of r.rects) for (const [cx, sx] of [[x0, 1], [x1, -1]]) for (const [cy, sy] of [[y0, 1], [y1, -1]]) {
    const k = cx.toFixed(2) + ',' + cy.toFixed(2); if (seen.has(k)) continue; seen.add(k);
    if (!inRoom(r, cx + sx * 0.3, cy + sy * 0.3) || inRoom(r, cx - sx * 0.3, cy + sy * 0.3) || inRoom(r, cx + sx * 0.3, cy - sy * 0.3)) continue;
    if (![0.6, 1.4].every(t => inWall(plan, cx - sx * 0.2, cy + sy * t) && inWall(plan, cx + sx * t, cy - sy * 0.2))) continue;
    const qx = cx + sx * 0.35, qy = cy + sy * 0.35;     // the floor the sheet covers must be clear
    if (plan.builtins.some(b => b.z0 < 0.5 && qx > b.x0 - 0.1 && qx < b.x1 + 0.1 && qy > b.y0 - 0.1 && qy < b.y1 + 0.1)) continue;
    const blocked = pieces.some(p => { if (p.type === 'rug' || p.type === 'round_rug' || (p.z || 0) > 1) return false;
      const f = footprint(p), xs = f.map(q => q[0]), ys = f.map(q => q[1]);
      return qx > Math.min(...xs) - 0.2 && qx < Math.max(...xs) + 0.2 && qy > Math.min(...ys) - 0.2 && qy < Math.max(...ys) + 0.2; });
    const u = [sx, 0], v = [0, sy], up = u[0] * v[1] - u[1] * v[0] > 0;
    out.push({ c: [cx, cy], r: up ? u : v, w: up ? v : u, blocked });
  }
  return out.sort((a, b) => a.blocked - b.blocked);
}

// ─── the room's furniture as plain lit meshes in the anchor's frame ───
const drawable = t => !!t?.image && ['HTMLImageElement', 'HTMLCanvasElement', 'ImageBitmap', 'OffscreenCanvas']
  .some(k => typeof globalThis[k] !== 'undefined' && t.image instanceof globalThis[k]) && t.image.width > 0;
function toStd(m) {
  const s = new THREE.MeshStandardMaterial({ color: m.color ? m.color.clone() : new THREE.Color(1, 1, 1),
    roughness: m.roughness ?? 0.7, metalness: m.metalness ?? 0, map: drawable(m.map) ? m.map : null });
  if (m.emissive && m.emissive.getHex()) s.emissive.copy(m.emissive);
  if (m.transparent && (m.opacity ?? 1) < 0.99) { s.transparent = true; s.opacity = m.opacity; }
  return s;
}
// every mesh under `root` baked into world space and run together, one mesh per material (double-sided ones twice, the
// second copy turned round, as the viewer draws one side only)
export function bake(root) {                // world matrices must be current (relative to root's parent)
  const buckets = new Map(), nm = new THREE.Matrix3(), v = new THREE.Vector3();
  root.traverse(o => {
    if (!o.isMesh || !o.visible || o.userData.shadow) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, n = P.count;
    nm.getNormalMatrix(o.matrixWorld); const flip = o.matrixWorld.determinant() < 0;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const groups = Array.isArray(o.material) && g.groups.length ? g.groups : [{ start: 0, count: n, materialIndex: 0 }];
    for (const gr of groups) {
      const m = mats[gr.materialIndex ?? 0]; if (!m || m.visible === false) continue;
      let b = buckets.get(m.uuid); if (!b) buckets.set(m.uuid, b = { m, p: [], n: [], uv: [] });
      const end = Math.min(n, gr.start + gr.count);
      for (const twice of m.side === THREE.DoubleSide ? [false, true] : [false]) {
        for (let t = gr.start; t + 2 < end; t += 3) {
          const order = (flip !== twice) ? [t, t + 2, t + 1] : [t, t + 1, t + 2];
          for (const i of order) {
            v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); b.p.push(v.x, v.y, v.z);
            v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); if (twice) v.negate(); b.n.push(v.x, v.y, v.z);
            b.uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
          }
        }
      }
    }
    g.dispose();
  });
  const out = new THREE.Group();
  for (const b of buckets.values()) {
    if (!b.p.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    out.add(new THREE.Mesh(mergeVertices(g, 1e-4), toStd(b.m)));
  }
  return out;
}

const texCache = new Map();
const photo = src => {
  if (!src) return Promise.resolve(null);
  if (!texCache.has(src)) texCache.set(src, new Promise(res => {
    const t = new THREE.TextureLoader().load(/^data:/.test(src) ? src : asset(src), () => res(t), undefined, () => res(null));
    t.colorSpace = THREE.SRGBColorSpace; }));
  return texCache.get(src);
};

const flat = (col, emissive) => new THREE.MeshStandardMaterial({ color: col, emissive: emissive || 0x000000, roughness: 0.8 });
const boxAt = (parent, w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); parent.add(b); return b; };

// the marker's own outline (green), its black corner (a short post) and, for the check file, an arrow to its top edge and
// a 3 ft bar along its bottom edge: all in the anchor's frame, feet
function markerGuides(check) {
  const g = new THREE.Group(), h = S / 2, t = 0.03, y = 0.01, M = flat(0x1fb45a, 0x0b4a24);
  boxAt(g, S + t, 0.02, t, 0, y, -h, M); boxAt(g, S + t, 0.02, t, 0, y, h, M);
  boxAt(g, t, 0.02, S + t, -h, y, 0, M); boxAt(g, t, 0.02, S + t, h, y, 0, M);
  boxAt(g, 0.06, 0.35, 0.06, -h, 0.175, h, flat(0x111111));
  if (check) {
    const R = flat(0xd23a2e, 0x4a120e);
    boxAt(g, 0.05, 0.05, 1.0, 0, 0.05, -0.5, R);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 16), R); cone.rotation.x = -Math.PI / 2; cone.position.set(0, 0.05, -1.1); g.add(cone);
    const B = flat(0x2f6fd0, 0x0c2450);
    for (let k = 0; k < 3; k++) boxAt(g, 1 - 0.02, 0.04, 0.05, -h + k + 0.5, 0.02, h + 0.12, k % 2 ? B : flat(0xffffff, 0x444444));
  }
  return g;
}

// the room's floor outline (thin cyan strips on its walls' feet), plan frame -> three frame (x, z, -y)
function roomOutline(plan, r) {
  const g = new THREE.Group(), M = flat(0x29b6d6, 0x0b3d4a), W = 1 / 12, H = 0.03;
  for (const [x0, y0, x1, y1] of r.rects) for (const [ax, ay, bx, by] of [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]]) {
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    if (ax === bx ? inRoom(r, mx + 0.2, my) && inRoom(r, mx - 0.2, my) : inRoom(r, mx, my + 0.2) && inRoom(r, mx, my - 0.2)) continue;   // an edge inside the room
    const len = Math.hypot(bx - ax, by - ay);
    boxAt(g, ax === bx ? W : len, H, ax === bx ? len : W, mx, H / 2, -my, M);
  }
  return g;
}

// build the .usdz: the room's pieces placed by the plan, carried into the anchor's frame, guides on top
export async function roomUSDZ(plan, scheme, r, spot, { check = false } = {}) {
  const pieces = check ? [] : (scheme.pieces || []).filter(p => p && roomAt(plan, +p.x, +p.y)?.id === r.id);
  await prepareShapes(pieces);
  const scene = new THREE.Scene(), top = new THREE.Group(), rot = new THREE.Group(), shift = new THREE.Group();
  top.scale.setScalar(CM); scene.add(top); top.add(rot); rot.add(shift);
  const M = [spot.c[0] + S / 2 * (spot.r[0] + spot.w[0]), spot.c[1] + S / 2 * (spot.r[1] + spot.w[1])];
  rot.rotation.y = -Math.atan2(spot.r[1], spot.r[0]);
  shift.position.set(-M[0], 0, M[1]);
  // one baked template per distinct piece (the six dining chairs share one), each piece an instance of it
  const tpls = new Map();
  for (const p of pieces) {
    const tex = ['rug', 'round_rug', 'art', 'tv'].includes(p.type) ? await photo(p.photo) : null;
    const { id: _i, x: _x, y: _y, z: _z, rot: _r, ...shape } = p, key = JSON.stringify(shape) + '|' + (tex?.uuid || '');
    if (!tpls.has(key)) { const g = shape3d(p, tex); g.updateMatrixWorld(true); tpls.set(key, bake(g)); }
    const inst = new THREE.Group(); inst.position.set(+p.x, +(p.z || 0), -p.y); inst.rotation.y = -(+p.rot || 0) * Math.PI / 180;
    for (const m of tpls.get(key).children) inst.add(new THREE.Mesh(m.geometry, m.material));
    shift.add(inst);
  }
  if (!check) shift.add(roomOutline(plan, r));
  top.add(markerGuides(check));
  scene.updateMatrixWorld(true);
  const zip = await new USDZExporter().parseAsync(scene, { includeAnchoringProperties: false, quickLookCompatible: true, maxTextureSize: 512 });
  const marker = new Uint8Array(await (await fetch(asset(MARKER_PNG))).arrayBuffer());
  return { bytes: anchorToImage(zip, marker), pieces: pieces.length };
}

// the exporter's archive, re-packed: centimetre stage, the scene anchored to the marker picture, the picture inside,
// every file's data on a 64-byte boundary (the usdz rule)
function anchorToImage(zip, markerPng) {
  const files = unzipSync(zip), out = {};
  const names = ['model.usda', ...Object.keys(files).filter(n => n !== 'model.usda')];
  for (const name of names) {
    let data = files[name];
    if (name.endsWith('.usda')) {
      let t = strFromU8(data).replace(/metersPerUnit = 1\b/, 'metersPerUnit = 0.01');
      if (name.startsWith('geometries/')) t = t.replace(/(\.\d{3})\d+/g, '$1');            // 3 decimals: a third of a millimetre
      // two input types this exporter writes wrong (the viewer copes; the validator does not)
      t = t.replace(/token inputs:varname/g, 'string inputs:varname').replace(/token inputs:in\.connect/g, 'float2 inputs:in.connect');
      if (name === 'model.usda') t = t.replace(/(def Xform "Scene" \([\s\S]*?\n\t\t\)\n\t\t\{\n)/, `$1\t\t\ttoken preliminary:anchoring:type = "image"
\t\t\trel preliminary:imageAnchoring:referenceImage = </Root/Scenes/Scene/Marker>

\t\t\tdef Preliminary_ReferenceImage "Marker"
\t\t\t{
\t\t\t\tuniform asset image = @marker.png@
\t\t\t\tuniform double physicalWidth = ${(S * CM).toFixed(3)}
\t\t\t}

`);
      data = strToU8(t);
    }
    out[name] = data;
  }
  out['marker.png'] = markerPng;
  let offset = 0; const aligned = {};
  for (const [name, data] of Object.entries(out)) {
    const base = offset + 30 + strToU8(name).length;
    if (base % 64) { const pad = (64 - ((base + 4) % 64)) % 64; aligned[name] = [data, { extra: { 12345: new Uint8Array(pad) } }]; offset = base + 4 + pad + data.length; }
    else { aligned[name] = data; offset = base + data.length; }
  }
  return zipSync(aligned, { level: 0 });
}

// ─── the panel ───
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const canAR = (() => { const a = document.createElement('a'); return !!a.relList?.supports?.('ar'); })();

// a pill-shaped image for the AR link (the viewer opens only from a link whose child is an <img>)
function pillImage(text, accent = true) {
  const c = document.createElement('canvas'), k = 2, ctx = c.getContext('2d'); ctx.font = `600 ${15 * k}px -apple-system, system-ui, sans-serif`;
  const w = Math.ceil(ctx.measureText(text).width) + 40 * k, h = 40 * k; c.width = w; c.height = h;
  ctx.fillStyle = accent ? '#a8864a' : '#ffffff'; ctx.beginPath(); ctx.roundRect(0, 0, w, h, h / 2); ctx.fill();
  if (!accent) { ctx.strokeStyle = '#d8d2c4'; ctx.lineWidth = 2; ctx.stroke(); }
  ctx.font = `600 ${15 * k}px -apple-system, system-ui, sans-serif`; ctx.fillStyle = accent ? '#fff' : '#2b2620'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 20 * k, h / 2 + k);
  const img = new Image(); img.src = c.toDataURL(); img.width = w / k; img.height = h / k; img.alt = text; return img;
}

function mapSVG(plan, r, pieces, spot) {
  const xs = r.rects.flatMap(q => [q[0], q[2]]), ys = r.rects.flatMap(q => [q[1], q[3]]);
  const x0 = Math.min(...xs) - 1.2, x1 = Math.max(...xs) + 1.2, y0 = Math.min(...ys) - 1.2, y1 = Math.max(...ys) + 1.2;
  const W = x1 - x0, H = y1 - y0, P = (x, y) => `${(x - x0).toFixed(2)},${(y1 - y).toFixed(2)}`;
  let s = `<svg viewBox="0 0 ${W.toFixed(2)} ${H.toFixed(2)}" style="width:100%;max-height:300px;display:block;background:#f6f3ec;border-radius:10px">`;
  for (const [a, b, c, d] of r.rects) s += `<rect x="${(a - x0).toFixed(2)}" y="${(y1 - d).toFixed(2)}" width="${(c - a).toFixed(2)}" height="${(d - b).toFixed(2)}" fill="#fff"/>`;
  for (const w of plan.walls) if (w.z0 < 0.4 && w.z1 > 3 && w.x1 > x0 && w.x0 < x1 && w.y1 > y0 && w.y0 < y1)
    s += `<rect x="${(Math.max(w.x0, x0) - x0).toFixed(2)}" y="${(y1 - Math.min(w.y1, y1)).toFixed(2)}" width="${(Math.min(w.x1, x1) - Math.max(w.x0, x0)).toFixed(2)}" height="${(Math.min(w.y1, y1) - Math.max(w.y0, y0)).toFixed(2)}" fill="#6d6559"/>`;
  for (const b of plan.builtins) if (b.z0 < 0.5 && b.x1 > x0 && b.x0 < x1 && b.y1 > y0 && b.y0 < y1)
    s += `<rect x="${(Math.max(b.x0, x0) - x0).toFixed(2)}" y="${(y1 - Math.min(b.y1, y1)).toFixed(2)}" width="${(Math.min(b.x1, x1) - Math.max(b.x0, x0)).toFixed(2)}" height="${(Math.min(b.y1, y1) - Math.max(b.y0, y0)).toFixed(2)}" fill="#d9d3c6"/>`;
  for (const p of pieces) s += `<polygon points="${footprint(p).map(q => P(...q)).join(' ')}" fill="${p.type === 'rug' || p.type === 'round_rug' ? '#efe6d4' : '#c9b48f'}" stroke="#8a7350" stroke-width="0.05"/>`;
  if (spot) {
    const E = 2.6, c = spot.c, q = k => [c[0] + k[0] * spot.r[0] + k[1] * spot.w[0], c[1] + k[0] * spot.r[1] + k[1] * spot.w[1]];
    s += `<circle cx="${P(...c).split(',')[0]}" cy="${P(...c).split(',')[1]}" r="1.6" fill="none" stroke="#c0392b" stroke-width="0.14"><animate attributeName="r" values="1.0;2.0;1.0" dur="1.6s" repeatCount="indefinite"/></circle>`;
    s += `<polygon points="${[[0, 0], [E * S, 0], [E * S, E * S], [0, E * S]].map(k => P(...q(k))).join(' ')}" fill="#fff" stroke="#1fb45a" stroke-width="0.1"/>`;
    s += `<polygon points="${[[0, 0], [E * S * 0.45, 0], [0, E * S * 0.45]].map(k => P(...q(k))).join(' ')}" fill="#000"/>`;
  }
  return s + '</svg>';
}

// the print sheet: a page sized in real inches (CSS inches print true at 100%), opened in its own tab with a Print button
function printSheet() {
  const src = new URL(asset(MARKER_PNG), location.href).href;
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>310 Duncaster - AR marker</title><style>
  @page { size: letter portrait; margin: 0.4in; }
  body { font: 14px -apple-system, system-ui, sans-serif; color: #111; margin: 0.4in; }
  .wrap { position: relative; width: 7in; height: 7in; margin: 0.15in 0 0 0.15in; }
  .wrap img { width: 7in; height: 7in; display: block; }
  .cut-l { position: absolute; left: -1px; top: -0.15in; height: 7.6in; border-left: 1.5px dashed #555; }
  .cut-b { position: absolute; left: -0.15in; top: calc(7in - 1px); width: 7.6in; border-top: 1.5px dashed #555; }
  .bar { width: 6in; height: 0.12in; background: #000; margin: 0.25in 0 0.06in 0.15in; position: relative; }
  p { margin: 0.06in 0 0 0.15in; } h1 { font-size: 16px; margin: 0.15in 0 0 0.15in; }
  .noprint button { font: 600 16px -apple-system, system-ui; padding: 10px 22px; border-radius: 22px; border: 0; background: #a8864a; color: #fff; margin: 0 0 12px 0.15in; }
  @media print { .noprint { display: none; } body { margin: 0; } }
</style></head><body>
<div class="noprint"><button onclick="print()">Print</button> <span>Print at 100% / Actual Size (no "fit to page").</span></div>
<div class="wrap"><img src="${src}" alt="AR marker"><i class="cut-l"></i><i class="cut-b"></i></div>
<div class="bar"></div><p>Check: this bar must measure exactly 6 inches. If not, print again at 100% / Actual Size.</p>
<h1>310 Duncaster - AR marker (7 in square)</h1>
<p>1. Cut along the two dashed lines (the picture's left and bottom edges).</p>
<p>2. Lay it flat on the floor, face up, with its black corner pushed into the room corner shown in the app.</p>
<p>3. In the app tap Open in AR and point the phone at the picture.</p>
</body></html>`;
  const w = window.open(URL.createObjectURL(new Blob([html], { type: 'text/html' })), '_blank');
  if (!w) location.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
}

export function arPanel({ plan, scheme, roomId, openModal, closeModal, toast }) {
  const rooms = (plan.designRooms || plan.rooms.map(r => r.id)).map(id => plan.rooms.find(r => r.id === id)).filter(r => r && !r.outdoor);
  const count = r => (scheme.pieces || []).filter(p => p && roomAt(plan, +p.x, +p.y)?.id === r.id).length;
  let room = rooms.find(r => r.id === roomId) || rooms.slice().sort((a, b) => count(b) - count(a))[0];
  let spots = [], k = 0, url = null, job = 0;
  openModal(`
    <h2>Furniture in your camera (AR)</h2>
    <label class="field"><span>Room</span><select id="ar-room">${rooms.map(r => `<option value="${r.id}">${esc(r.name)} (${count(r)})</option>`).join('')}</select></label>
    <div id="ar-map"></div>
    <p id="ar-where" class="muted" style="margin:8px 0"></p>
    <ol class="steps">
      <li>Print the marker once: <button type="button" class="linkish" id="ar-print">marker sheet</button>, at 100% / Actual Size. The bar on it must measure 6 in. Cut along its two dashed lines.</li>
      <li>Lay it flat on the floor, face up, with its <b>black corner</b> pushed into the room corner circled above.</li>
      <li>Tap <b>Open in AR</b> and point the phone at the sheet. When the furniture appears, walk around the room.</li>
    </ol>
    <p class="muted" style="margin:6px 0">First time? Open <b>Marker check</b>: a green outline should sit exactly on the sheet's edges and a red arrow point to its top edge.</p>
    <div class="btns" id="ar-btns"><span id="ar-status" class="muted">Preparing…</span></div>
    <div class="btns"><button type="button" class="pill-btn" id="ar-next">Another corner</button><button type="button" class="pill-btn" id="ar-close">Close</button></div>`);
  const $ = s => document.querySelector(s);
  $('#ar-close').onclick = () => { closeModal(); if (url) URL.revokeObjectURL(url); };
  $('#ar-print').onclick = () => printSheet();
  $('#ar-room').value = room?.id || '';
  const link = (bytes, text, accent, name) => {
    const blob = new Blob([bytes], { type: 'model/vnd.usdz+zip' }), u = URL.createObjectURL(blob), a = document.createElement('a');
    if (canAR) { a.rel = 'ar'; a.href = u + '#allowsContentScaling=0'; } else { a.href = u; a.download = name; }
    a.appendChild(pillImage(canAR ? text : text + ' (download .usdz)', accent)); a.style.display = 'inline-block'; return [a, u];
  };
  async function rebuild() {
    const my = ++job, pieces = (scheme.pieces || []).filter(p => p && roomAt(plan, +p.x, +p.y)?.id === room.id);
    spots = markerSpots(plan, room, pieces); k = Math.min(k, Math.max(0, spots.length - 1));
    const spot = spots[k];
    $('#ar-map').innerHTML = mapSVG(plan, room, pieces, spot);
    $('#ar-next').hidden = spots.length < 2;
    $('#ar-next').textContent = `Another corner (${k + 1} of ${spots.length})`;
    $('#ar-btns').innerHTML = '<span id="ar-status" class="muted">Preparing…</span>';
    if (!spot) { $('#ar-where').textContent = 'No clear wall corner found in this room. Try a neighbouring room, whose furniture is close by.'; $('#ar-status').textContent = ''; return; }
    $('#ar-where').innerHTML = `${pieces.length} piece${pieces.length === 1 ? '' : 's'}. The circled corner, black corner of the sheet in it.${spot.blocked ? ' (Something stands in this corner in the design; move it aside for a moment.)' : ''}`;
    try {
      const [main, chk] = await Promise.all([roomUSDZ(plan, scheme, room, spot), roomUSDZ(plan, scheme, room, spot, { check: true })]);
      if (my !== job) return;
      if (url) URL.revokeObjectURL(url);
      const [a, u] = link(main.bytes, 'Open in AR', true, `duncaster-${room.id}.usdz`), [b] = link(chk.bytes, 'Marker check', false, `duncaster-marker-check.usdz`);
      url = u; $('#ar-btns').replaceChildren(a, b);
      window.__arLast = { room: room.id, bytes: main.bytes, check: chk.bytes };   // for the headless check
    } catch (e) { console.error(e); if (my === job) { $('#ar-btns').innerHTML = ''; toast('Could not build the AR file: ' + e.message, 5000); } }
  }
  $('#ar-room').onchange = () => { room = rooms.find(r => r.id === $('#ar-room').value); k = 0; rebuild(); };
  $('#ar-next').onclick = () => { k = (k + 1) % spots.length; rebuild(); };
  rebuild();
}
