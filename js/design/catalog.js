// Furniture types: default size (inches), colour, a top-down glyph for the plan and a true-size 3D shape.
// Local frame (feet): origin at the piece centre on the floor; FRONT = plan "down" (svg +y / three +z).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const T = (id, label, w, d, h, color, group, extra = {}) => ({ id, label, w, d, h, color, group, z: 0, ...extra });

export const TYPES = [
  T('sofa', 'Sofa', 84, 38, 34, '#cfc6b6', 'Seating'),
  T('sectional', 'Sectional (chaise right)', 112, 64, 34, '#cfc6b6', 'Seating'),
  T('loveseat', 'Loveseat', 64, 36, 34, '#cfc6b6', 'Seating'),
  T('armchair', 'Armchair', 32, 34, 32, '#9a6b45', 'Seating'),
  T('ottoman', 'Ottoman', 30, 30, 17, '#bfb4a2', 'Seating'),
  T('bench', 'Bench', 54, 16, 18, '#a57f58', 'Seating'),
  T('dining_chair', 'Dining chair', 20, 22, 36, '#7a5a3c', 'Dining'),
  T('bar_stool', 'Bar stool', 18, 18, 30, '#3b332b', 'Dining'),
  T('dining_table', 'Dining table', 84, 40, 30, '#9b7652', 'Dining'),
  T('round_table', 'Round table', 54, 54, 30, '#9b7652', 'Dining', { round: true }),
  T('coffee_table', 'Coffee table', 48, 26, 18, '#a8865f', 'Tables'),
  T('round_coffee', 'Round coffee table', 36, 36, 17, '#a8865f', 'Tables', { round: true }),
  T('side_table', 'Side table', 22, 22, 24, '#a8865f', 'Tables', { round: true }),
  T('console', 'Console table', 60, 16, 30, '#8c6a49', 'Tables'),
  T('desk', 'Desk', 54, 26, 30, '#8c6a49', 'Tables'),
  T('media', 'Media console', 72, 18, 24, '#8c6a49', 'Storage'),
  T('dresser', 'Dresser', 60, 20, 34, '#d9d2c4', 'Storage'),
  T('nightstand', 'Nightstand', 24, 18, 26, '#d9d2c4', 'Storage'),
  T('bookcase', 'Bookcase', 36, 14, 84, '#d9d2c4', 'Storage'),
  T('bed_queen', 'Queen bed', 64, 86, 48, '#e6e0d6', 'Bedroom'),
  T('bed_king', 'King bed', 80, 86, 50, '#e6e0d6', 'Bedroom'),
  T('rug', 'Rug', 96, 120, 0.5, '#b9ad97', 'Decor'),
  T('round_rug', 'Round rug', 96, 96, 0.5, '#b9ad97', 'Decor', { round: true }),
  T('floor_lamp', 'Floor lamp', 18, 18, 62, '#e8e2d6', 'Decor', { round: true }),
  T('table_lamp', 'Table lamp', 15, 15, 26, '#e8e2d6', 'Decor', { round: true, z: 24 }),
  T('plant', 'Plant', 24, 24, 60, '#6e8a5a', 'Decor', { round: true }),
  T('tv', 'TV (wall)', 57, 3, 33, '#1d1d1f', 'Decor', { z: 48 }),
  T('art', 'Art / mirror (wall)', 36, 2, 48, '#d8cfc0', 'Decor', { z: 54 }),
  T('piano', 'Piano', 58, 24, 40, '#1d1d1f', 'Other'),
  T('box', 'Other (box)', 36, 24, 30, '#bdb5a6', 'Other'),
];
export const TYPE = Object.fromEntries(TYPES.map(t => [t.id, t]));
export const FLAT = new Set(['rug', 'round_rug']);            // no collision, drawn under everything
export const WALL_HUNG = new Set(['tv', 'art']);

// ─── 2D glyphs (svg-local feet, front toward +y) ───────────────────────────
const r = (x, y, w, h, cls, fill, rx = 0.15) =>
  `<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"${fill ? ` fill="${fill}"` : ''}/>`;
const c = (cx, cy, rr, cls, fill) => `<ellipse class="${cls}" cx="${cx}" cy="${cy}" rx="${rr[0]}" ry="${rr[1]}"${fill ? ` fill="${fill}"` : ''}/>`;
const shade = (hex, k) => {                                        // darken (k<0) / lighten (k>0)
  const n = parseInt(hex.slice(1), 16); let R = n >> 16, G = (n >> 8) & 255, B = n & 255;
  const f = v => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return '#' + ((1 << 24) | (f(R) << 16) | (f(G) << 8) | f(B)).toString(16).slice(1);
};
export { shade };

export function glyph(p) {
  const t = TYPE[p.type] || TYPE.box, w = p.w, d = p.d, x0 = -w / 2, y0 = -d / 2, col = p.color || t.color;
  const dk = shade(col, -0.18);
  const body = t.round || p.type === 'round_rug' ? c(0, 0, [w / 2, d / 2], 'body', col) : r(x0, y0, w, d, 'body', col,
    FLAT.has(p.type) ? 0.05 : 0.25);
  let det = '';
  const back = Math.min(0.75, d * 0.25), arm = Math.min(0.55, w * 0.12);
  switch (p.type) {
    case 'sofa': case 'loveseat': case 'armchair':
      det = r(x0, y0, w, back, 'detail', dk) + r(x0, y0, arm, d, 'detail', dk) + r(-x0 - arm, y0, arm, d, 'detail', dk);
      if (p.type !== 'armchair') { const n = p.type === 'loveseat' ? 2 : 3, sw = (w - 2 * arm) / n;
        for (let i = 1; i < n; i++) det += `<line class="detail" x1="${x0 + arm + i * sw}" y1="${y0 + back}" x2="${x0 + arm + i * sw}" y2="${-y0}"/>`; }
      break;
    case 'sectional': {                                            // seats along the back, chaise on the right
      const sd = Math.min(d, 38 / 12);
      return `<path class="body" fill="${col}" d="M${x0},${y0} H${-x0} V${-y0} H${-x0 - 3} V${y0 + sd} H${x0} Z"/>` +
        r(x0, y0, w, back, 'detail', dk) + r(x0, y0, arm, sd, 'detail', dk) +
        `<line class="detail" x1="${-x0 - 3}" y1="${y0 + back}" x2="${-x0 - 3}" y2="${y0 + sd}"/>`;
    }
    case 'dining_chair': case 'bar_stool': det = r(x0, y0, w, Math.min(0.25, d * 0.2), 'detail', dk); break;
    case 'bed_queen': case 'bed_king':
      det = r(x0, y0, w, 0.35, 'detail', dk) + r(x0 + 0.3, y0 + 0.5, w / 2 - 0.45, 1.2, 'detail', '#fff') +
        r(0.15, y0 + 0.5, w / 2 - 0.45, 1.2, 'detail', '#fff') + `<line class="detail" x1="${x0}" y1="${y0 + 2.3}" x2="${-x0}" y2="${y0 + 2.3}"/>`;
      break;
    case 'rug': det = r(x0 + 0.35, y0 + 0.35, w - 0.7, d - 0.7, 'detail', null, 0.05); break;
    case 'round_rug': det = c(0, 0, [w / 2 - 0.35, d / 2 - 0.35], 'detail'); break;
    case 'plant': det = [0, 1, 2, 3, 4].map(i => { const a = i * 1.257; return `<line class="detail" x1="0" y1="0" x2="${Math.cos(a) * w * 0.45}" y2="${Math.sin(a) * d * 0.45}"/>`; }).join(''); break;
    case 'floor_lamp': case 'table_lamp': det = c(0, 0, [w * 0.12, d * 0.12], 'detail'); break;
    case 'bookcase': for (let i = 1; i < 3; i++) det += `<line class="detail" x1="${x0 + i * w / 3}" y1="${y0}" x2="${x0 + i * w / 3}" y2="${-y0}"/>`; break;
    case 'dresser': case 'media': case 'nightstand': det = `<line class="detail" x1="${x0}" y1="${-y0 - 0.15}" x2="${-x0}" y2="${-y0 - 0.15}"/>`; break;
    case 'piano': det = r(x0, y0, w, d * 0.45, 'detail', '#2a2a2c'); break;
    default: break;
  }
  const front = t.round || FLAT.has(p.type) ? '' : `<line class="front" x1="${x0 + w * 0.2}" y1="${-y0}" x2="${-x0 - w * 0.2}" y2="${-y0}"/>`;
  return body + det + front;
}

// ─── 3D shapes (three: x right, y up, z = front) ─────────────────────────────
const matCache = new Map();
export function mat(color, opts = {}) {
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

// Pottery Barn Encinitas wicker dining chair (owner's, natural finish): one woven S-curve ribbon - a rolled back,
// a dished seat, the front falling in a waisted curve to a flared foot that runs back along the floor.
let wickerTex = null;
function wicker() {
  if (wickerTex) return wickerTex;
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#a08560'; x.fillRect(0, 0, 256, 256);                       // gaps between strands
  const n = 6, s = 256 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {                 // basket weave: strands over-under
    const horiz = (i + j) % 2 === 0, x0 = i * s, y0 = j * s;
    for (let k = 0; k < 3; k++) {
      const g = horiz ? x.createLinearGradient(0, y0 + k * s / 3, 0, y0 + (k + 1) * s / 3) : x.createLinearGradient(x0 + k * s / 3, 0, x0 + (k + 1) * s / 3, 0);
      g.addColorStop(0, '#b39a74'); g.addColorStop(0.5, '#d8c29c'); g.addColorStop(1, '#b09670');
      x.fillStyle = g;
      if (horiz) x.fillRect(x0 + 1, y0 + k * s / 3 + 1, s - 2, s / 3 - 2); else x.fillRect(x0 + k * s / 3 + 1, y0 + 1, s / 3 - 2, s - 2);
    }
  }
  wickerTex = new THREE.CanvasTexture(c); wickerTex.wrapS = wickerTex.wrapT = THREE.RepeatWrapping;
  wickerTex.colorSpace = THREE.SRGBColorSpace; wickerTex.anisotropy = 8;
  return wickerTex;
}
function encinitas(p) {
  const g = new THREE.Group(), W = p.w, D = p.d, H = Math.max(p.h, 34.5 / 12), sh = 18 / 12;
  // side profile (z forward, y up) as fractions of depth / height, with the ribbon width at each point
  const P = [[-0.40, 1.00, 0.70], [-0.45, 0.88, 0.78], [-0.45, 0.72, 0.84], [-0.38, 0.56, 0.88], [-0.22, 0.47, 0.92],
    [0.05, 0.44, 0.94], [0.30, 0.43, 0.94], [0.42, 0.40, 0.92], [0.40, 0.30, 0.80], [0.30, 0.20, 0.70], [0.26, 0.10, 0.74],
    [0.33, 0.06, 0.92], [0.43, 0.031, 1.0], [0.30, 0.031, 1.02], [0.10, 0.031, 0.96], [-0.08, 0.031, 0.78]];
  const pts = P.map(([z, y]) => new THREE.Vector2(z * D, y < 0.44 ? y * sh / 0.44 : sh + (y - 0.44) / 0.56 * (H - sh)));
  const curve = new THREE.SplineCurve(pts), N = 120, wid = t => { const f = t * (P.length - 1), i = Math.min(P.length - 2, Math.floor(f)), u = f - i; return (P[i][2] * (1 - u) + P[i + 1][2] * u) * W; };
  const sp = curve.getSpacedPoints(N), th = 2.5 / 12, M = 14;               // a chunky 2-1/2" woven body
  const pos = [], uv = [], idx = [];
  let len = 0; const L = [0]; for (let i = 1; i <= N; i++) { len += sp[i].distanceTo(sp[i - 1]); L.push(len); }
  for (let side = 0; side < 2; side++) for (let i = 0; i <= N; i++) {
    const a = sp[Math.max(0, i - 1)], b = sp[Math.min(N, i + 1)], tz = b.x - a.x, ty = b.y - a.y, tl = Math.hypot(tz, ty) || 1;
    const nz = -ty / tl, ny = tz / tl, off = (side ? -1 : 1) * th / 2, w = wid(i / N);
    for (let j = 0; j <= M; j++) {
      const sx = (j / M - 0.5) * w, round = Math.sqrt(Math.max(0, 1 - (2 * j / M - 1) ** 2));   // rolled edges
      pos.push(sx, sp[i].y + ny * off * (0.15 + 0.85 * round), sp[i].x + nz * off * (0.15 + 0.85 * round));
      uv.push(sx / 0.6, L[i] / 0.6);
    }
  }
  const row = M + 1, half = (N + 1) * row;
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    const a = i * row + j, b = a + row;
    idx.push(a, b, a + 1, b, b + 1, a + 1);                                   // one face
    idx.push(half + a, half + a + 1, half + b, half + b, half + a + 1, half + b + 1);   // the other
  }
  for (let i = 0; i < N; i++) for (const j of [0, M]) {                     // close the two long edges
    const a = i * row + j, b = a + row, c = half + a, d = half + b;
    if (j === 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
  }
  for (const i of [0, N]) for (let j = 0; j < M; j++) {                    // close the two ends
    const a = i * row + j, c = half + a;
    if (i === 0) idx.push(a, a + 1, c, a + 1, c + 1, c); else idx.push(a, c, a + 1, a + 1, c, c + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  const tex = wicker();
  const m = new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 1.2, color: '#efdcbc', roughness: 0.9, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, m); mesh.castShadow = true; g.add(mesh);
  return g;
}

// Four Hands Hito dining chair, Villa Olive (owner's six, dining room): solid parawood frame - square posts, the back
// legs running up as the back's stiles with a slight rake, a deep seat rail and a rear stretcher - with an olive
// performance-linen seat cushion and back panel whose fabric folds over the top.  33.5" h x 21.25" w x 24.5" d.
let oliveTex = null;
function oliveLinen() {
  if (oliveTex) return oliveTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#938665'; x.fillRect(0, 0, 128, 128);                      // Villa Olive (sampled from the product photos)
  for (let i = 0; i < 128; i += 2) {                                        // fine slub weave
    x.fillStyle = `rgba(${i % 4 ? '60,58,44' : '160,152,128'},0.10)`; x.fillRect(0, i, 128, 1);
    x.fillStyle = `rgba(${i % 6 ? '70,66,50' : '150,144,120'},0.08)`; x.fillRect(i, 0, 1, 128);
  }
  for (let k = 0; k < 500; k++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '55,52,40' : '170,162,138'},0.18)`;
    x.fillRect(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 4, 1); }
  oliveTex = new THREE.CanvasTexture(c); oliveTex.wrapS = oliveTex.wrapT = THREE.RepeatWrapping; oliveTex.repeat.set(3, 3);
  oliveTex.colorSpace = THREE.SRGBColorSpace;
  return oliveTex;
}
function hito() {
  const g = new THREE.Group(), IN = 1 / 12, W = 21.25 * IN, D = 24.5 * IN, H = 33.5 * IN;
  const wood = mat('#b8956a', { roughness: 0.62 });
  const fab = new THREE.MeshStandardMaterial({ map: oliveLinen(), color: '#ffffff', roughness: 0.95 });
  const post = 1.6 * IN, zf = D / 2 - post / 2 - 0.5 * IN, zb = -D / 2 + post / 2 + 1.0 * IN, rail = 3 * IN, zr = 15 * IN;
  const rbox = (w, h, d, x, y, z, m, r = 0.06, rx = 0) => { const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), m);
    mesh.position.set(x, y, z); mesh.rotation.x = rx; g.add(mesh); return mesh; };
  for (const sx of [-1, 1]) {
    const x = sx * (W / 2 - post / 2);
    rbox(post, zr + rail, post, x, (zr + rail) / 2, zf, wood, 0.01);                         // front legs, to the seat rail
    const lean = 0.10, hb = H - 0.4 * IN, back = rbox(post, hb, post, x, hb / 2, zb - lean / 2, wood, 0.01, -Math.atan2(lean, hb));
    rbox(post * 0.75, rail, D - 2 * post, x, zr + rail / 2, (zf + zb) / 2, wood, 0.008);       // side seat rails
  }
  rbox(W - 2 * post, rail, post * 0.75, 0, zr + rail / 2, zf, wood, 0.008);                    // front seat rail
  rbox(W - 2 * post, rail * 0.8, post * 0.75, 0, zr + rail / 2, zb, wood, 0.008);              // back seat rail
  rbox(W - 2 * post, 1.4 * IN, 1.1 * IN, 0, 6.5 * IN, zb, wood, 0.006);                         // rear stretcher
  // seat cushion: sits on the rails, a touch proud at the front and sides, fabric rolled over the edges
  rbox(W - 0.6 * IN, 2.6 * IN, D - 2.6 * IN, 0, 20 * IN - 1.3 * IN, 0.3 * IN, fab, 0.09);
  // back panel between the stiles, reclined with them, its fabric folding over the top rail to the rear
  const bh = 12 * IN, by = 26.5 * IN, bz = zb - 0.06 + 1.2 * IN, tilt = -Math.atan2(0.10, H);
  rbox(W - 2 * post - 0.3 * IN, bh, 2.0 * IN, 0, by, bz, fab, 0.07, tilt);
  rbox(W - 2 * post - 0.3 * IN, 2.5 * IN, 1.0 * IN, 0, by + bh / 2 - 1.6 * IN, bz - 1.6 * IN, fab, 0.04, tilt);   // fold to the back
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// Four Hands Edison dining table, worn oak (owner's, dining room; 246678-001): planked top over an apron with three
// drawers a side, four turned legs with square blocks at the apron and low down, curved end stretchers bowing in,
// and a centre stretcher running apex to apex through a middle post.  100.5" x 40" x 30.5".
let oakTex = null;
function edisonOak() {
  if (!oakTex) { oakTex = new THREE.TextureLoader().load('data/design/edison_oak.jpg');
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
function edison(p) {
  const g = new THREE.Group(), IN = 1 / 12, W = p.w, D = p.d, H = p.h;
  const oak = new THREE.MeshStandardMaterial({ map: edisonOak(), color: '#d9c7ad', roughness: 0.78 });
  const dark = new THREE.MeshStandardMaterial({ color: '#4a3a2a', roughness: 0.6, metalness: 0.3 });
  const add = (geo, x, y, z, m = oak, along) => { const o = new THREE.Mesh(woodUV(geo, along), m); o.position.set(x, y, z); g.add(o); return o; };
  const T = 1.75 * IN, AH = 4.5 * IN, oh = 2.5 * IN, ohs = 1.5 * IN;          // top, apron height, end / side overhang
  const top = new THREE.Mesh(woodUV(new RoundedBoxGeometry(W, T, D, 2, 0.012)), oak); top.position.set(0, H - T / 2, 0); g.add(top);
  for (let i = 1; i < 6; i++) add(new THREE.BoxGeometry(W - 0.02, 0.004, 0.006), 0, H + 0.001, -D / 2 + D * i / 6, dark);   // plank joints
  const lx = W / 2 - oh - 1.5 * IN, lz = D / 2 - ohs - 1.5 * IN, at = 0.75 * IN, ya = H - T - AH / 2;
  // apron: long sides with three drawer fronts each, short ends plain
  for (const sz of [-1, 1]) {
    add(new THREE.BoxGeometry(2 * lx, AH, at), 0, ya, sz * (lz + 1.5 * IN - at / 2));
    for (const k of [-1, 0, 1]) {
      const dw = (2 * lx - 7 * IN) / 3, cx = k * (dw + 1.5 * IN);
      add(new THREE.BoxGeometry(dw, AH - 1.0 * IN, 0.25 * IN), cx, ya, sz * (lz + 1.5 * IN + 0.06 * IN));
      add(new THREE.BoxGeometry(2.5 * IN, 0.4 * IN, 0.35 * IN), cx, ya, sz * (lz + 1.5 * IN + 0.25 * IN), dark);   // pull
    }
  }
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(at, AH, 2 * lz), sx * (lx + 1.5 * IN - at / 2), ya, 0);
  // legs: square block under the apron, turned shaft, square block at stretcher height, short turned foot
  const legAt = (x, z, full = true) => {
    const yb = H - T - AH, sb = 3 * IN, low = 6 * IN, lb = 3.25 * IN;
    if (full) add(new THREE.BoxGeometry(sb, AH, sb), x, ya, z, oak, 'y');
    add(new THREE.CylinderGeometry(1.25 * IN, 1.35 * IN, yb - low - lb / 2, 20), x, (yb + low + lb / 2) / 2, z, oak, 'y');
    add(new THREE.CylinderGeometry(1.5 * IN, 1.5 * IN, 0.5 * IN, 20), x, yb - 0.5 * IN, z, oak, 'y');      // collar
    add(new THREE.BoxGeometry(lb, lb, lb), x, low, z, oak, 'y');
    add(new THREE.CylinderGeometry(0.45 * IN, 0.45 * IN, 0.2 * IN, 12), x, low, z + Math.sign(z || 1) * lb / 2, dark).rotation.x = Math.PI / 2;  // peg
    add(new THREE.CylinderGeometry(1.1 * IN, 1.2 * IN, low - lb / 2, 16), x, (low - lb / 2) / 2, z, oak, 'y');
  };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) legAt(sx * lx, sz * lz);
  // end stretchers: half-round arcs between the corner legs, bowing toward the middle; centre stretcher + post
  const ys = 6 * IN, bow = 12 * IN, rr = 0.7 * IN;
  for (const sx of [-1, 1]) {
    const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24, a = Math.PI * t;
      pts.push(new THREE.Vector3(sx * (lx - Math.sin(a) * bow), ys, -lz + 2 * lz * t)); }
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, rr, 10), oak); g.add(m);
  }
  const span = 2 * (lx - bow);
  add(new THREE.CylinderGeometry(rr, rr, span, 12), 0, ys, 0).rotation.z = Math.PI / 2;
  legAt(0, 0, false);                                                       // middle post, up to the top's underside
  add(new THREE.BoxGeometry(2.5 * IN, AH - 2 * IN, 2.5 * IN), 0, H - T - AH / 2 - 1 * IN, 0, oak, 'y');
  add(new THREE.BoxGeometry(2 * IN, 2 * IN, 2 * lz), 0, H - T - 1 * IN, 0); // cross rail it carries
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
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
  return new THREE.MeshStandardMaterial({ map: t, color: tint, roughness: rough });
}
const solid = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
function put(g, geo, m, x, y, z, uvAlong) { const o = new THREE.Mesh(uvAlong ? woodUV(geo, uvAlong === true ? 'x' : uvAlong) : geo, m);
  o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; }
const rbox = (w, h, d, r = 0.05, seg = 3) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
const taperLeg = (r0, r1, h, seg = 12) => new THREE.CylinderGeometry(r0, r1, h, seg);

// Remmy chair: a thick rounded roll sweeps round a horseshoe - back and arms in one, a touch taller at the back - over
// an upholstered base with a deep seat cushion, on short tapered walnut legs
function remmy(p) {
  const g = new THREE.Group(), W = p.w, D = p.d, H = Math.min(p.h, 31 * IN), legH = 4 * IN;
  const fab = fabricMat('boucle', '#ddd5c8'), wood = solid('#5a3d28', { roughness: 0.5 });
  const t = 7 * IN, baseTop = legH + 9 * IN, R = (W - t) / 2, cz = -D / 2 + t / 2 + R, front = D / 2 - 2.5 * IN;
  // the roll's centre line in plan: up the left side, round the back, down the right side
  const path = [], N = 64, straight = front - cz;
  for (let i = 0; i <= 10; i++) path.push([-R, front - straight * i / 10]);
  for (let i = 1; i < N; i++) { const a = Math.PI * i / N; path.push([-R * Math.cos(a), cz - R * Math.sin(a)]); }
  for (let i = 0; i <= 10; i++) path.push([R, cz + straight * i / 10]);
  const top = q => { const back = Math.max(0, cz - q[1]) / R; return H - (1 - Math.min(1, back * 1.4)) * 4 * IN; };   // arms 4" lower
  const M = 28, pos = [], idx = [];
  path.forEach((q, i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz);
    const nx = tz / l, nz = -tx / l, y0 = baseTop - 1 * IN, y1 = top(q), hh = y1 - y0;
    for (let k = 0; k < M; k++) {                                     // rounded-rect section: soft top, firmer bottom
      const th = 2 * Math.PI * k / M, c = Math.cos(th), s_ = Math.sin(th);
      const ex = Math.sign(c) * Math.pow(Math.abs(c), 0.55), ey = Math.sign(s_) * Math.pow(Math.abs(s_), s_ > 0 ? 0.8 : 0.35);
      const off = ex * t / 2, y = y0 + hh / 2 + ey * hh / 2;
      pos.push(q[0] + nx * off, y, q[1] + nz * off);
    }
  });
  for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < M; k++) {
    const a = i * M + k, b = i * M + (k + 1) % M, c = a + M, d = b + M; idx.push(a, c, b, b, c, d);
  }
  for (const [i, flip] of [[0, true], [path.length - 1, false]]) {     // cap the two arm fronts
    const cIdx = pos.length / 3, base = i * M; let cx = 0, cy = 0, cz2 = 0;
    for (let k = 0; k < M; k++) { cx += pos[(base + k) * 3]; cy += pos[(base + k) * 3 + 1]; cz2 += pos[(base + k) * 3 + 2]; }
    pos.push(cx / M, cy / M, cz2 / M);
    for (let k = 0; k < M; k++) { const a = base + k, b = base + (k + 1) % M; flip ? idx.push(cIdx, a, b) : idx.push(cIdx, b, a); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
  geo.computeVertexNormals();
  const uv = new Float32Array(pos.length / 3 * 2); for (let i = 0; i < pos.length / 3; i++) { uv[2 * i] = (pos[3 * i] + pos[3 * i + 2]) * 2; uv[2 * i + 1] = pos[3 * i + 1] * 2; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const roll = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: fab.map, roughness: 0.95, side: THREE.DoubleSide }));
  roll.castShadow = true; g.add(roll);
  // base: a rounded plinth the width of the chair, its back following the curve
  const bs = new THREE.Shape(); bs.moveTo(-W / 2, front + 1.5 * IN); bs.lineTo(-W / 2, cz); bs.absarc(0, cz, W / 2, Math.PI, 0, false);
  bs.lineTo(W / 2, front + 1.5 * IN); bs.lineTo(-W / 2, front + 1.5 * IN);
  const bg = new THREE.ExtrudeGeometry(bs, { depth: baseTop - legH - 2 * IN, bevelEnabled: true, bevelThickness: 1 * IN, bevelSize: 1 * IN, bevelSegments: 4, curveSegments: 40 });
  bg.rotateX(Math.PI / 2); bg.translate(0, baseTop - 1 * IN, 0);          // shape y -> +z (front), extrusion -> down
  bg.computeVertexNormals();
  const base = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ map: fab.map, roughness: 0.95, side: THREE.DoubleSide })); base.castShadow = true; g.add(base);
  put(g, rbox(2 * R - t + 1 * IN, 6 * IN, front - cz + R * 0.55, 2.8 * IN), fab, 0, baseTop + 2.5 * IN, (front + cz - R * 0.55) / 2 + 0.5 * IN);   // seat cushion
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    put(g, taperLeg(0.9 * IN, 0.6 * IN, legH), wood, sx * (W / 2 - 3.5 * IN), legH / 2, sz * (D / 2 - 4.5 * IN)).rotation.z = sx * 0.1;
  return g;
}

// Camden coffee table (Pottery Barn): one thick oak loop with 45-degree chamfered corners, open at both ends with the
// bottom run as the shelf; the top is a mitred picture-frame border round a four-way book-matched field (an X of
// seams, each triangle's grain catching the light differently), in a warm honey oak
function camdenTop(W, D) {
  const S = 1024, w = S, h = Math.round(S * D / W), cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d'), px = w / W, B = 3.6 * IN * px, rnd = (() => { let a = 7; return () => (a = (a * 16807) % 2147483647) / 2147483647; })();
  const grain = (poly, ang, base, seed) => {          // fill a polygon with wood grain running at angle ang
    c.save(); c.beginPath(); poly.forEach(([x, y], k) => k ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.clip();
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    c.translate(w / 2, h / 2); c.rotate(ang); const L = Math.hypot(w, h);
    for (let k = 0; k < 520; k++) {
      const y = -L / 2 + L * rnd(), dark = rnd() < 0.55;
      c.strokeStyle = dark ? `rgba(92,52,22,${0.05 + 0.13 * rnd()})` : `rgba(255,226,170,${0.04 + 0.1 * rnd()})`;
      c.lineWidth = 0.6 + 2.6 * rnd() * rnd(); c.beginPath();
      const amp = 2 + 9 * rnd(), f = 0.002 + 0.006 * rnd(), ph = rnd() * 6 + seed;
      for (let x = -L / 2; x <= L / 2; x += 12) { const yy = y + amp * Math.sin(x * f + ph) + 3 * Math.sin(x * f * 3.1 + ph * 2); x === -L / 2 ? c.moveTo(x, yy) : c.lineTo(x, yy); }
      c.stroke();
    }
    for (let k = 0; k < 6; k++) {                       // a few soft cathedral flames
      const x0 = -L / 2 + L * rnd(), y0 = -L / 4 + (L / 2) * rnd();
      c.strokeStyle = `rgba(96,56,24,${0.06 + 0.06 * rnd()})`; c.lineWidth = 1.2;
      for (let r = 8; r < 70; r += 9) { c.beginPath(); c.ellipse(x0, y0, r * 5, r, 0, Math.PI * 0.15, Math.PI * 0.85); c.stroke(); }
    }
    c.restore();
  };
  const cx = w / 2, cy = h / 2, fx0 = B, fy0 = B, fx1 = w - B, fy1 = h - B;
  // field: four triangles meeting at the centre seam lines (X match)
  const m = Math.min(fx1 - fx0, fy1 - fy0) / 2, ax = cx - (fx1 - fx0) / 2 + m, bx = cx + (fx1 - fx0) / 2 - m;
  grain([[fx0, fy0], [fx1, fy0], [bx, cy], [ax, cy]], Math.PI / 4, '#9a6434', 1);      // back
  grain([[fx0, fy1], [fx1, fy1], [bx, cy], [ax, cy]], -Math.PI / 4, '#a87240', 2);     // front (lighter)
  grain([[fx0, fy0], [ax, cy], [fx0, fy1]], -Math.PI / 4, '#8f5a2e', 3);               // left
  grain([[fx1, fy0], [bx, cy], [fx1, fy1]], Math.PI / 4, '#b27c48', 4);                // right (catches light)
  // border: mitred frame, grain running along each side
  grain([[0, 0], [w, 0], [fx1, fy0], [fx0, fy0]], 0, '#94602f', 5);
  grain([[0, h], [w, h], [fx1, fy1], [fx0, fy1]], 0, '#9d6836', 6);
  grain([[0, 0], [fx0, fy0], [fx0, fy1], [0, h]], Math.PI / 2, '#8a5629', 7);
  grain([[w, 0], [fx1, fy0], [fx1, fy1], [w, h]], Math.PI / 2, '#a46e3c', 8);
  c.strokeStyle = 'rgba(70,38,14,0.45)'; c.lineWidth = 1.6;                           // the joints
  c.strokeRect(fx0, fy0, fx1 - fx0, fy1 - fy0);
  for (const [a, b] of [[[0, 0], [fx0, fy0]], [[w, 0], [fx1, fy0]], [[0, h], [fx0, fy1]], [[w, h], [fx1, fy1]],
    [[fx0, fy0], [ax, cy]], [[fx1, fy0], [bx, cy]], [[fx0, fy1], [ax, cy]], [[fx1, fy1], [bx, cy]], [[ax, cy], [bx, cy]]]) {
    c.lineWidth = 1.1; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke();
  }
  const g = c.createLinearGradient(0, 0, 0, B * 0.35); g.addColorStop(0, 'rgba(60,32,12,0.35)'); g.addColorStop(1, 'rgba(60,32,12,0)');
  c.fillStyle = g; c.fillRect(0, 0, w, B * 0.35);                                   // eased outer edge
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function camden(p) {
  const g = new THREE.Group(), W = p.w, D = p.d, H = p.h, t = 2.25 * IN, C = 3.5 * IN;
  const oct = (s, x0, y0, x1, y1, c) => { s.moveTo(x0 + c, y0); s.lineTo(x1 - c, y0); s.lineTo(x1, y0 + c); s.lineTo(x1, y1 - c);
    s.lineTo(x1 - c, y1); s.lineTo(x0 + c, y1); s.lineTo(x0, y1 - c); s.lineTo(x0, y0 + c); s.lineTo(x0 + c, y0); };
  const outer = new THREE.Shape(); oct(outer, -W / 2, 0, W / 2, H, C);
  const hole = new THREE.Path(); oct(hole, -W / 2 + t, t, W / 2 - t, H - t, C * 0.55); outer.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(outer, { depth: D - 0.4 * IN, bevelEnabled: true, bevelThickness: 0.2 * IN, bevelSize: 0.2 * IN, bevelSegments: 2, curveSegments: 4 });
  geo.translate(0, 0, -(D - 0.4 * IN) / 2); geo.computeVertexNormals();
  const oak = woodMat('#e0a466', 0.5);
  put(g, geo, oak, 0, 0, 0, true);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(W - 2 * C + 0.2 * IN, D), new THREE.MeshStandardMaterial({ map: camdenTop(W - 2 * C, D), roughness: 0.45, metalness: 0 }));
  top.rotation.x = -Math.PI / 2; top.position.y = H + 0.21 * IN; top.receiveShadow = true; g.add(top);
  return g;
}

// Pearce square-arm sofa: tailored track arms, two seat and two back cushions on a plinth, small dark feet
function pearce(p) {
  const g = new THREE.Group(), W = p.w, D = p.d, H = p.h, foot = 2 * IN, arm = 6 * IN, armH = 24 * IN, seatH = 19 * IN;
  const fab = fabricMat('linen', '#d8d1c5'), wood = solid('#3a2a20', { roughness: 0.5 });
  put(g, rbox(W - 2 * arm, seatH - 5 * IN - foot, D - 3 * IN, 1 * IN), fab, 0, foot + (seatH - 5 * IN - foot) / 2, 1.5 * IN);  // base
  put(g, rbox(W - 2 * arm, H - foot, 8 * IN, 1.5 * IN), fab, 0, foot + (H - foot) / 2 - 2 * IN, -D / 2 + 4 * IN);        // back frame
  for (const sx of [-1, 1]) put(g, rbox(arm, armH - foot, D, 1.5 * IN), fab, sx * (W / 2 - arm / 2), foot + (armH - foot) / 2, 0);
  const cw = (W - 2 * arm) / 2;
  for (const k of [-0.5, 0.5]) {
    put(g, rbox(cw - 0.3 * IN, 5.5 * IN, D - 10 * IN, 2 * IN), fab, k * cw, seatH - 2.5 * IN, 3.5 * IN);                     // seat cushions
    const b = put(g, rbox(cw - 0.5 * IN, H - seatH - 2 * IN, 7 * IN, 3 * IN), fab, k * cw, seatH + (H - seatH) / 2 - 1 * IN, -D / 2 + 11 * IN);
    b.rotation.x = -0.12;                                                                                                       // back cushions
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, taperLeg(1 * IN, 0.8 * IN, foot), wood, sx * (W / 2 - 2 * IN), foot / 2, sz * (D / 2 - 2 * IN));
  return g;
}

// Thornton chaise: slipcovered in ivory, scrolled back and arm at one end, long seat cushion, dressmaker skirt
function thornton(p) {
  const g = new THREE.Group(), W = p.w, D = p.d, H = p.h, seatH = 18 * IN, armH = 25 * IN;
  const fab = fabricMat('linen', '#dfd7c7');
  put(g, rbox(W, 10 * IN, D, 1 * IN), fab, 0, 5 * IN, 0);                                   // skirted base
  put(g, rbox(W - 1 * IN, 1.5 * IN, D - 1 * IN, 0.5 * IN), fab, 0, 9.6 * IN, 0);             // skirt welt
  put(g, rbox(W - 2 * IN, seatH - 10 * IN, D - 2 * IN, 1 * IN), fab, 0, 10 * IN + (seatH - 10 * IN) / 2, 0);
  const backD = 9 * IN, armLen = 22 * IN;
  put(g, rbox(W, H - 8 * IN, backD, 3 * IN), fab, 0, 8 * IN + (H - 8 * IN) / 2, -D / 2 + backD / 2).rotation.x = -0.1;   // back
  for (const sx of [-1, 1]) {                                                               // scroll arms at the back end
    put(g, rbox(5 * IN, armH - 10 * IN, armLen, 2 * IN), fab, sx * (W / 2 - 2.5 * IN), 10 * IN + (armH - 10 * IN) / 2, -D / 2 + backD + armLen / 2 - 2 * IN);
    put(g, new THREE.CylinderGeometry(3 * IN, 3 * IN, armLen, 20), fab, sx * (W / 2 - 2.5 * IN), armH - 1 * IN, -D / 2 + backD + armLen / 2 - 2 * IN).rotation.x = Math.PI / 2;
  }
  put(g, rbox(W - 10 * IN, 5 * IN, D - backD - 2 * IN, 2.2 * IN), fab, 0, seatH + 2 * IN, backD / 2 + 1 * IN);   // seat cushion
  put(g, rbox(W - 12 * IN, 14 * IN, 6 * IN, 3 * IN), fab, 0, seatH + 10 * IN, -D / 2 + backD + 3 * IN).rotation.x = -0.25;  // back cushion
  return g;
}

// Claremore counter stool: oak frame, woven back panel, ivory upholstered seat, footrest stretchers
function claremore(p) {
  const g = new THREE.Group(), W = Math.max(p.w, 19 * IN), D = Math.max(p.d, 21 * IN), seatH = 26 * IN, H = 38 * IN;
  const oak = woodMat('#c9a477', 0.6), fab = fabricMat('linen', '#e8e2d6');
  const weave = new THREE.MeshStandardMaterial({ map: fabric('weave', '#cdb38c'), roughness: 0.9 });
  const lw = 1.5 * IN, fx = W / 2 - lw, fz = D / 2 - lw, bz = -D / 2 + lw;
  for (const sx of [-1, 1]) {
    put(g, new THREE.BoxGeometry(lw, seatH, lw), oak, sx * fx, seatH / 2, fz, 'y').rotation.x = -0.04;            // front legs
    put(g, new THREE.BoxGeometry(lw, H, lw), oak, sx * (fx - 1 * IN), H / 2, bz - 0.5 * IN, 'y').rotation.x = 0.06;  // back legs -> stiles
    put(g, new THREE.BoxGeometry(lw * 0.8, lw * 0.8, D - 2 * lw), oak, sx * fx, 8 * IN, 0);                           // side stretchers
  }
  put(g, new THREE.BoxGeometry(2 * fx, lw, lw), oak, 0, 9 * IN, fz, true);                                          // footrest
  put(g, new THREE.BoxGeometry(2 * fx, lw * 0.8, lw * 0.8), oak, 0, 8 * IN, bz, true);
  put(g, new THREE.BoxGeometry(2 * fx, 2.5 * IN, D - lw), oak, 0, seatH - 2.5 * IN, 0, true);                      // seat rail
  put(g, rbox(W - 0.5 * IN, 3 * IN, D - 1.5 * IN, 1.2 * IN), fab, 0, seatH + 0.5 * IN, 0.5 * IN);                  // cushion
  const bp = put(g, new THREE.BoxGeometry(2 * fx - 2.5 * IN, 9 * IN, 0.6 * IN), weave, 0, H - 7 * IN, bz + 0.2 * IN);
  bp.rotation.x = 0.06;
  put(g, new THREE.BoxGeometry(2 * fx, 1.5 * IN, 1 * IN), oak, 0, H - 2 * IN, bz - 0.2 * IN, true);                // top rail
  return g;
}

// Vintners round extendable table: oak top with an apron, column with four sweeping brackets on a cross base
function vintners(p) {
  const g = new THREE.Group(), R = p.w / 2, H = Math.max(p.h, 30 * IN), T = 1.5 * IN;
  const oak = woodMat('#d1ad7d', 0.6);
  put(g, new THREE.CylinderGeometry(R, R, T, 64), oak, 0, H - T / 2, 0, true);
  put(g, new THREE.CylinderGeometry(R - 2 * IN, R - 2 * IN, 3.5 * IN, 64, 1, true), oak, 0, H - T - 1.75 * IN, 0, 'y');   // apron
  put(g, new THREE.BoxGeometry(5 * IN, H - T - 4 * IN, 5 * IN), oak, 0, (H - T) / 2, 0, 'y');                                // column
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
    const foot = put(g, new THREE.BoxGeometry(R * 0.95, 3.5 * IN, 3 * IN), oak, ca * R * 0.47, 1.75 * IN, sa * R * 0.47, true);
    foot.rotation.y = -a;
    const sh = new THREE.Shape(); const L = R * 0.55, h = H - T - 8 * IN;                // concave bracket in profile
    sh.moveTo(0, 3.5 * IN); sh.lineTo(L, 3.5 * IN); sh.quadraticCurveTo(L * 0.25, h * 0.35, 2.5 * IN, h); sh.lineTo(0, h); sh.lineTo(0, 3.5 * IN);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 2.5 * IN, bevelEnabled: false, curveSegments: 16 }); geo.translate(0, 0, -1.25 * IN);
    const br = put(g, geo, oak, ca * 2.5 * IN, 0, sa * 2.5 * IN, 'x'); br.rotation.y = -a;
  }
  return g;
}

// Pomona outdoor table: white cast-concrete top on a smooth tapered column that flares to the floor
function pomona(p) {
  const g = new THREE.Group(), R = p.w / 2, H = Math.max(p.h, 30 * IN);
  const conc = new THREE.MeshStandardMaterial({ map: fabric('boucle', '#ecebe7'), color: '#ffffff', roughness: 0.85 });
  put(g, new THREE.CylinderGeometry(R, R - 0.3 * IN, 2 * IN, 72), conc, 0, H - 1 * IN, 0);
  const prof = [[0, 0], [R * 0.62, 0], [R * 0.6, 1 * IN], [R * 0.42, 6 * IN], [R * 0.3, 14 * IN], [R * 0.28, H - 6 * IN], [R * 0.34, H - 2 * IN], [0, H - 2 * IN]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  put(g, new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(40), 64), conc, 0, 0, 0);
  return g;
}

// Webb outdoor sideboard: natural teak case with horizontal louvred doors, on a bronze aluminium base
function webb(p) {
  const g = new THREE.Group(), W = p.w, D = p.d, H = p.h, legH = 5 * IN;
  const teak = woodMat('#d7a265', 0.65), bronze = solid('#3b3229', { metalness: 0.55, roughness: 0.4 });
  const cH = H - legH, t = 0.9 * IN;
  put(g, new THREE.BoxGeometry(W, t, D), teak, 0, H - t / 2, 0, true);
  put(g, new THREE.BoxGeometry(W, t, D), teak, 0, legH + t / 2, 0, true);
  for (const sx of [-1, 0, 1]) put(g, new THREE.BoxGeometry(t, cH, D), teak, sx * (W / 2 - t / 2), legH + cH / 2, 0, 'y');
  put(g, new THREE.BoxGeometry(W - 2 * t, cH - 2 * t, 0.4 * IN), solid('#2a2018'), 0, legH + cH / 2, -D / 2 + 1 * IN);   // shadowed interior
  const n = 14, sh = (cH - 2 * t) / n;
  for (let i = 0; i < n; i++) for (const sx of [-0.5, 0.5]) {
    const sl = put(g, new THREE.BoxGeometry(W / 2 - 1.5 * t, sh * 0.7, 0.6 * IN), teak, sx * (W / 2 - t / 2), legH + t + sh * (i + 0.5), D / 2 - 0.6 * IN, true);
    sl.rotation.x = -0.35;
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, new THREE.BoxGeometry(0.9 * IN, legH, 0.9 * IN), bronze, sx * (W / 2 - 2 * IN), legH / 2, sz * (D / 2 - 1.5 * IN));
  for (const sz of [-1, 1]) put(g, new THREE.BoxGeometry(W - 3 * IN, 0.8 * IN, 0.8 * IN), bronze, 0, legH - 0.4 * IN, sz * (D / 2 - 1.5 * IN));
  return g;
}

// Flannery performance rug: ivory flatweave with a fine slubbed stripe and a border band
function flanneryTex() {
  return texCache.flannery ||= canvasTex(1024, (x, n) => {
    x.fillStyle = '#e8e2d4'; x.fillRect(0, 0, n, n);
    for (let y = 0; y < n; y += 2) { const l = Math.random(); x.fillStyle = l < 0.4 ? 'rgba(255,255,255,0.35)' : l < 0.7 ? 'rgba(170,155,130,0.22)' : 'rgba(120,105,85,0.12)';
      let xx = 0; while (xx < n) { const len = 20 + Math.random() * 160; if (Math.random() < 0.8) x.fillRect(xx, y, len, 2); xx += len; } }
    x.strokeStyle = 'rgba(200,188,165,0.9)'; x.lineWidth = 10; x.strokeRect(34, 34, n - 68, n - 68);
  });
}
function flannery(p) {
  const g = new THREE.Group();
  const geo = new THREE.BoxGeometry(p.w, 0.04, p.d);
  put(g, geo, new THREE.MeshStandardMaterial({ map: flanneryTex(), roughness: 1 }), 0, 0.02, 0);
  return g;
}



// a soft upholstered block: a finely divided rounded box whose faces crown outward like a filled cushion
// (top/bottom by `crown`, front/back by `belly`, sides a little), so light rolls over it instead of flat facets
function softBox(w, h, d, r, crown = 0, belly = 0, side = 0) {
  const n = k => Math.max(2, Math.round(k / (0.6 * IN)));
  let g = new THREE.BoxGeometry(w, h, d, Math.min(40, n(w)), Math.min(40, n(h)), Math.min(40, n(d)));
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
const sheenFabric = (map, color, bump = 1.2) => new THREE.MeshPhysicalMaterial({ map, bumpMap: map, bumpScale: bump, color, roughness: 0.93,
  sheen: 0.6, sheenRoughness: 0.75, sheenColor: new THREE.Color('#f3ede4') });

// Pippa accent chair (Bassett, owner's choice, 12 Dec 2026): a dark spool-turned frame - bobbin front legs rising to
// the arms, spool back posts with a spool top rail and three spindles behind the back, square splayed back legs - with
// a tall upholstered back, a deep seat cushion over an upholstered deck, short padded arm rests, all in the owner's
// Bassett taupe weave with cream nub dots (photo of the swatch, made seamless). 39"H x 28.5"W x 35"D.
let pippaTex = null;
function pippaFabric() {
  if (!pippaTex) { pippaTex = new THREE.TextureLoader().load('data/design/pippa_fabric.jpg');
    pippaTex.colorSpace = THREE.SRGBColorSpace; pippaTex.wrapS = pippaTex.wrapT = THREE.RepeatWrapping; pippaTex.anisotropy = 8; }
  return pippaTex;
}
function fabricUV(geo, k) {                              // box-projected UVs, k repeats per foot
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v; if (ay >= ax && ay >= az) { u = x; v = z; } else if (az >= ax) { u = x; v = y; } else { u = z; v = y; }
    uv[2 * i] = u * k; uv[2 * i + 1] = v * k;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo;
}
function spool(L, r0, r1, pitch = 1.3 * IN, seg = 14) {  // a bobbin-turned rod along +y from 0 to L
  const n = Math.max(1, Math.round(L / pitch)), pts = [new THREE.Vector2(0.001, 0)];
  for (let i = 0; i <= n * 10; i++) { const f = i / (n * 10), b = (f * n) % 1;
    pts.push(new THREE.Vector2(r0 + (r1 - r0) * Math.pow(Math.sin(Math.PI * b), 0.55), f * L)); }
  pts.push(new THREE.Vector2(0.001, L));
  return new THREE.LatheGeometry(pts, seg);
}
function pippa(p) {
  const g = new THREE.Group(), W = 28.5 * IN, D = 35 * IN, H = 39 * IN;
  const wood = woodMat('#5e4433', 0.38); wood.metalness = 0; Object.assign(wood, { envMapIntensity: 1.2 });
  const ft = pippaFabric(), fab = sheenFabric(ft, '#bdb6ac', 1.6);
  const up = (geo, x, y, z) => put(g, fabricUV(geo, 2.1), fab, x, y, z);
  const fx = W / 2 - 1.1 * IN, fz = D / 2 - 2 * IN, bx = W / 2 - 1.4 * IN, bz = -D / 2 + 3.5 * IN;
  const apron0 = 7.5 * IN, apron1 = 11 * IN, armY = 23 * IN;
  // front legs: bobbins from the floor to above the arm, a ball finial
  for (const s of [-1, 1]) { put(g, spool(armY + 2.5 * IN, 0.62 * IN, 0.95 * IN), wood, s * fx, 0, fz);
    put(g, new THREE.SphereGeometry(0.95 * IN, 14, 10), wood, s * fx, armY + 2.9 * IN, fz); }
  // back legs: square, splayed back below the seat
  for (const s of [-1, 1]) { const l = put(g, new THREE.BoxGeometry(1.4 * IN, apron1 + 0.3 * IN, 1.4 * IN), wood, s * bx, (apron1 + 0.3 * IN) / 2, bz - 1 * IN, 'y');
    l.rotation.x = 0.14; }
  // back posts: spools from the apron to the top, raked back a little
  const rake = 0.07, postL = H - apron1 - 0.6 * IN;
  const back = new THREE.Group(); back.position.set(0, apron1, bz); back.rotation.x = -rake; g.add(back);
  const bput = (geo, x, y, z, m = wood) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; back.add(o); return o; };
  for (const s of [-1, 1]) { bput(spool(postL, 0.62 * IN, 0.95 * IN), s * bx, 0, 0);
    bput(new THREE.SphereGeometry(0.9 * IN, 14, 10), s * bx, postL + 0.3 * IN, 0); }
  const rail = bput(spool(2 * bx, 0.55 * IN, 0.85 * IN), -bx, postL - 0.4 * IN, 0); rail.rotation.z = -Math.PI / 2;   // spool top rail
  const midY = 6 * IN, mid = bput(new THREE.BoxGeometry(2 * bx, 1.2 * IN, 1.1 * IN), 0, midY, -0.4 * IN);        // rail behind the seat
  for (const x of [-0.5, 0, 0.5]) bput(spool(postL - 0.4 * IN - midY, 0.45 * IN, 0.72 * IN), x * bx * 0.95, midY, -0.6 * IN);  // three spindles
  // the tall upholstered back, in front of the posts
  const bw = 2 * bx - 1.6 * IN, bh = postL - 4 * IN - 1.5 * IN, bt = 5 * IN;
  const bg = fabricUV(softBox(bw, bh, bt, 1.6 * IN, 0.3 * IN, 0.9 * IN, 0.2 * IN), 2.1); const bo = bput(bg, 0, 4 * IN + bh / 2, 1.2 * IN + bt / 2, fab);
  // apron: dark wood rails round the seat
  const ah = apron1 - apron0, aw = 2 * fx, ad = fz - bz;
  put(g, new THREE.BoxGeometry(aw, ah, 0.9 * IN), wood, 0, apron0 + ah / 2, fz - 0.2 * IN, true);
  for (const s of [-1, 1]) put(g, new THREE.BoxGeometry(0.9 * IN, ah, ad), wood, s * (fx - 0.1 * IN), apron0 + ah / 2, (fz + bz) / 2, true);
  // upholstered deck, then the deep seat cushion
  up(softBox(aw - 1.4 * IN, 3 * IN, ad - 1 * IN, 0.8 * IN, 0.1 * IN, 0.25 * IN), 0, apron1 + 1.5 * IN, (fz + bz) / 2 + 0.3 * IN);
  const sw = 2 * fx - 2.4 * IN, sd = fz + 1.2 * IN - (bz + 1.2 * IN + bt), sh = 6.5 * IN;
  up(softBox(sw, sh, sd, 2 * IN, 0.8 * IN, 0.5 * IN, 0.3 * IN), 0, apron1 + 3 * IN + sh / 2, fz + 1.2 * IN - sd / 2);
  // arms: a spool from the front post back to the back post, a short padded rest on top
  for (const s of [-1, 1]) {
    const a = put(g, spool(fz - bz, 0.5 * IN, 0.78 * IN), wood, s * fx, armY, bz); a.rotation.x = Math.PI / 2;
    up(softBox(3.6 * IN, 2.6 * IN, 13 * IN, 1.1 * IN, 0.3 * IN, 0.1 * IN, 0.2 * IN), s * fx, armY + 1.9 * IN, fz - 1.4 * IN - 6.5 * IN);
  }
  return g;
}


// Corinna slope-arm swivel glider (Bassett, owner's choice, 12 Dec 2026): flat upholstered sides whose arms sweep in an
// S-curve from the top of the tall back down to the front, a tight back, a welted box seat cushion over a front panel,
// floating on a recessed black swivel-glider ring - in the owner's greige linen weave. 35.5"H x 31"W x 34"D.
const photoTexCache = {};
function photoTex(url) {
  if (!photoTexCache[url]) { const t = new THREE.TextureLoader().load(url); t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; photoTexCache[url] = t; }
  return photoTexCache[url];
}
function corinna(p) {
  const g = new THREE.Group(), W = 31 * IN, D = 34 * IN, H = 35.5 * IN, baseH = 3 * IN, armT = 3.5 * IN;
  const ft = photoTex('data/design/corinna_fabric.jpg');
  const fab = sheenFabric(ft, '#d6cfc6', 1.2);
  const up = (geo, x, y, z, k = 3.4) => put(g, fabricUV(geo, k), fab, x, y, z);
  const iw = W - 2 * armT, seat0 = 16.5 * IN, seat1 = 21.5 * IN, armF = 25 * IN, bk = -D / 2;
  // the two sides: one flat panel each, the arm line sweeping from the back top down to the front
  const sh = new THREE.Shape(), X = z => -z;               // shape x = -z so rotateY(+90deg) maps it back to +z
  sh.moveTo(X(bk + 1 * IN), baseH); sh.lineTo(X(D / 2 - 0.5 * IN), baseH); sh.lineTo(X(D / 2 - 0.5 * IN), armF - 1.2 * IN);
  sh.quadraticCurveTo(X(D / 2 - 0.5 * IN), armF, X(D / 2 - 2 * IN), armF);
  sh.bezierCurveTo(X(D / 2 - 13 * IN), armF + 0.3 * IN, X(bk + 13 * IN), armF + 2 * IN, X(bk + 5 * IN), H - 1.5 * IN);
  sh.quadraticCurveTo(X(bk + 3.2 * IN), H, X(bk + 1 * IN), H - 0.8 * IN); sh.lineTo(X(bk + 1 * IN), baseH);
  for (const s of [-1, 1]) {
    const sg = new THREE.ExtrudeGeometry(sh, { depth: armT - 1.2 * IN, bevelEnabled: true, bevelThickness: 0.6 * IN, bevelSize: 0.6 * IN, bevelSegments: 4, curveSegments: 32 });
    sg.rotateY(Math.PI / 2); sg.translate(-(armT - 1.2 * IN) / 2, 0, 0); sg.computeVertexNormals();
    up(sg, s * (W / 2 - armT / 2), 0, 0);
  }
  // outer back, full width, with a soft rounded top
  up(softBox(iw + 0.6 * IN, H - baseH - 0.3 * IN, 5 * IN, 1.8 * IN, 0.2 * IN, 0.3 * IN), 0, baseH + (H - baseH - 0.3 * IN) / 2, bk + 3.4 * IN);
  // tight inner back, leaning back a little
  const ibh = H - seat1 - 2.5 * IN, ib = up(softBox(iw - 0.2 * IN, ibh, 3.2 * IN, 1.2 * IN, 0.2 * IN, 0.9 * IN, 0.1 * IN), 0, seat1 + ibh / 2 - 0.5 * IN, bk + 7.2 * IN);
  ib.rotation.x = -0.1;
  // front panel / deck under the cushion
  const dd = D / 2 - 0.3 * IN - (bk + 5 * IN);
  up(softBox(iw, seat0 - baseH, dd, 0.8 * IN, 0, 0.35 * IN), 0, baseH + (seat0 - baseH) / 2, D / 2 - 0.3 * IN - dd / 2);
  // welted box seat cushion
  const cd = D / 2 + 0.4 * IN - (bk + 8.6 * IN), cz = D / 2 + 0.4 * IN - cd / 2, ch = seat1 - seat0;
  up(softBox(iw - 0.3 * IN, ch, cd, 1.4 * IN, 0.7 * IN, 0.35 * IN, 0.15 * IN), 0, seat0 + ch / 2, cz);
  const welt = new THREE.MeshStandardMaterial({ map: ft, roughness: 0.9, color: '#c9c1b7' }), wr = 0.2 * IN;
  for (const y of [seat0 + 0.35 * IN, seat1 - 0.35 * IN]) {
    put(g, new THREE.CylinderGeometry(wr, wr, iw - 2.8 * IN, 8).rotateZ(Math.PI / 2), welt, 0, y, cz + cd / 2 - 0.05 * IN);
    for (const s of [-1, 1]) put(g, new THREE.CylinderGeometry(wr, wr, cd - 2.8 * IN, 8).rotateX(Math.PI / 2), welt, s * ((iw - 0.3 * IN) / 2 - 0.05 * IN), y, cz);
  }
  // swivel-glider base: a black steel ring and plate, set in under the body
  const steel = solid('#1a1a1a', { roughness: 0.4, metalness: 0.6 });
  put(g, new THREE.TorusGeometry(10.5 * IN, 0.45 * IN, 10, 48).rotateX(Math.PI / 2), steel, 0, 0.45 * IN, 0);
  put(g, new THREE.CylinderGeometry(9 * IN, 9 * IN, 0.5 * IN, 40), steel, 0, 1.4 * IN, 0);
  put(g, new THREE.CylinderGeometry(12 * IN, 12 * IN, 1.2 * IN, 40), solid('#2a2725', { roughness: 0.8 }), 0, baseH - 0.6 * IN, 0);
  return g;
}

const MAKERS = [[/encinitas/i, encinitas], [/\bhito\b/i, () => hito()], [/\bremmy\b/i, remmy], [/\bcamden\b.*coffee/i, camden],
  [/\bpearce\b/i, pearce], [/\bthornton\b/i, thornton], [/\bclaremore\b/i, claremore], [/\bvintners\b/i, vintners],
  [/\bpomona\b/i, pomona], [/\bwebb\b.*sideboard/i, webb], [/\bflannery\b/i, flannery], [/\bpippa\b/i, pippa], [/\bcorinna\b/i, corinna], [/\bedison\b.*table/i, edison]];

export function shape3d(p, photoTex) {
  for (const [re, fn] of MAKERS) if (re.test(p.name || '')) return fn(p);
  if (/encinitas/i.test(p.name || '')) return encinitas(p);
  const t = TYPE[p.type] || TYPE.box, g = new THREE.Group();
  const w = p.w, d = p.d, h = p.h, col = p.color || t.color;
  const M = mat(col), Md = mat(shade(col, -0.15)), Ml = mat(LEG, { roughness: 0.6 });
  const legs = (lh, inset = 0.15, r = 0.06) => { for (const sx of [-1, 1]) for (const sz of [-1, 1])
    cyl(g, r * 0.7, r, lh, sx * (w / 2 - inset), 0, sz * (d / 2 - inset), Ml, 10); };
  switch (p.type) {
    case 'sofa': case 'loveseat': case 'armchair': {
      const lh = 0.33, seat = 1.45, arm = Math.min(0.5, w * 0.14), backD = Math.min(0.6, d * 0.25);
      legs(lh, 0.2, 0.05);
      box(g, w, seat - lh - 0.35, d, 0, lh, 0, Md);                                  // base
      box(g, w - 2 * arm, 0.38, d - backD, 0, seat - 0.38, backD / 2, M);             // seat cushions
      box(g, w, h - lh, backD, 0, lh, -d / 2 + backD / 2, M);                         // back
      for (const s of [-1, 1]) box(g, arm, 2.1 - lh, d, s * (w / 2 - arm / 2), lh, 0, M);   // arms
      break;
    }
    case 'sectional': {
      const lh = 0.3, sd = Math.min(d, 38 / 12), backD = 0.6, arm = 0.45;
      box(g, w, 1.1 - lh, sd, 0, lh, -d / 2 + sd / 2, Md);
      box(g, w - arm, 0.38, sd - backD, arm / 2, 1.1, -d / 2 + backD + (sd - backD) / 2, M);
      box(g, w, h - lh, backD, 0, lh, -d / 2 + backD / 2, M);
      box(g, arm, 2.1 - lh, sd, -w / 2 + arm / 2, lh, -d / 2 + sd / 2, M);
      box(g, 3, 1.1 - lh, d - sd, w / 2 - 1.5, lh, -d / 2 + sd + (d - sd) / 2, Md);   // chaise
      box(g, 3, 0.38, d - sd, w / 2 - 1.5, 1.1, -d / 2 + sd + (d - sd) / 2, M);
      break;
    }
    case 'ottoman': legs(0.3, 0.15, 0.04); box(g, w, h - 0.3, d, 0, 0.3, 0, M); break;
    case 'bench': legs(h - 0.15, 0.2, 0.06); box(g, w, 0.15, d, 0, h - 0.15, 0, M); break;
    case 'dining_chair': case 'bar_stool': {
      const sh = p.type === 'bar_stool' ? h : 1.5;
      legs(sh - 0.1, 0.08, 0.04); box(g, w, 0.12, d, 0, sh - 0.12, 0, M);
      if (p.type === 'dining_chair') box(g, w, h - sh, 0.12, 0, sh, -d / 2 + 0.06, M);
      break;
    }
    case 'dining_table': case 'coffee_table': case 'console': case 'desk': case 'side_table':
    case 'round_table': case 'round_coffee': {
      const top = 0.12;
      if (t.round) { cyl(g, w / 2, w / 2, top, 0, h - top, 0, M, 40); cyl(g, w * 0.12, w * 0.18, h - top, 0, 0, 0, Ml, 20);
        cyl(g, w * 0.28, w * 0.28, 0.08, 0, 0, 0, Ml, 30); }
      else { box(g, w, top, d, 0, h - top, 0, M); legs(h - top, 0.25, 0.09); }
      break;
    }
    case 'media': case 'dresser': case 'nightstand': case 'box': {
      const lh = p.type === 'box' ? 0 : 0.3;
      if (lh) legs(lh, 0.15, 0.05);
      box(g, w, h - lh, d, 0, lh, 0, M);
      if (p.type !== 'box') { const n = p.type === 'nightstand' ? 2 : 3;
        for (let i = 1; i < n; i++) box(g, w - 0.1, 0.02, 0.02, 0, lh + (h - lh) * i / n, d / 2 + 0.005, Md); }
      break;
    }
    case 'bookcase': {
      const tk = 0.07; box(g, w, h, tk, 0, 0, -d / 2 + tk / 2, M);
      for (const s of [-1, 1]) box(g, tk, h, d, s * (w / 2 - tk / 2), 0, 0, M);
      for (let i = 0; i <= 5; i++) box(g, w, tk, d, 0, i * (h - tk) / 5, 0, M);
      break;
    }
    case 'bed_queen': case 'bed_king': {
      box(g, w, 1.1, d - 0.25, 0, 0, 0.125, Md);                                     // frame
      box(g, w - 0.15, 0.85, d - 0.45, 0, 1.0, 0.2, mat('#f3efe8'));                // mattress
      box(g, w, h, 0.25, 0, 0, -d / 2 + 0.125, M);                                   // headboard
      for (const s of [-1, 1]) box(g, w / 2 - 0.5, 0.45, 1.2, s * w / 4, 1.85, -d / 2 + 0.95, mat('#ffffff'));
      box(g, w - 0.1, 0.12, d * 0.45, 0, 1.85, d * 0.22, M);                         // throw at the foot
      break;
    }
    case 'rug': case 'round_rug': {
      const m = photoTex ? new THREE.MeshStandardMaterial({ map: photoTex, roughness: 1 }) : mat(col, { roughness: 1 });
      if (p.type === 'round_rug') cyl(g, w / 2, w / 2, 0.04, 0, 0.005, 0, m, 48);
      else box(g, w, 0.04, d, 0, 0.005, 0, m);
      break;
    }
    case 'floor_lamp': case 'table_lamp': {
      const sh = Math.min(1.2, h * 0.3), base = p.type === 'table_lamp' ? mat(shade(col, -0.35)) : Ml;
      if (p.type === 'table_lamp') cyl(g, w * 0.25, w * 0.15, h - sh, 0, 0, 0, base, 20);
      else { cyl(g, w * 0.3, w * 0.3, 0.06, 0, 0, 0, base, 20); cyl(g, 0.03, 0.03, h - sh, 0, 0, 0, base, 8); }
      cyl(g, w / 2, w * 0.38, sh, 0, h - sh, 0, mat(col, { emissive: new THREE.Color('#fff3d6'), emissiveIntensity: 0.35 }), 28);
      break;
    }
    case 'plant': {
      cyl(g, w * 0.22, w * 0.28, Math.min(1.4, h * 0.3), 0, 0, 0, mat('#d8cfc0'), 20);
      const leaf = mat(col); const ph = Math.min(1.4, h * 0.3);
      for (let i = 0; i < 7; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(w * 0.28, 12, 8), leaf);
        const a = i * 0.9; s.position.set(Math.cos(a) * w * 0.15, ph + (h - ph) * (0.35 + 0.1 * (i % 4)), Math.sin(a) * d * 0.15);
        s.scale.y = 1.3; g.add(s); }
      break;
    }
    case 'tv': case 'art': {
      box(g, w, h, d, 0, 0, 0, p.type === 'tv' ? mat('#111') : Md);
      const face = photoTex ? new THREE.MeshStandardMaterial({ map: photoTex, roughness: 0.6 }) : mat(p.type === 'tv' ? '#2a2f36' : col);
      box(g, w - 0.15, h - 0.15, 0.01, 0, 0.075, d / 2 + 0.006, face);
      break;
    }
    case 'piano': box(g, w, h, d, 0, 0, 0, M); box(g, w * 0.9, 0.1, 0.9, 0, 2.3, d / 2 + 0.45, mat('#f4f1ea')); break;
    default: box(g, w, h, d, 0, 0, 0, M);
  }
  return g;
}
