// Furniture types: default size (inches), colour, a top-down glyph for the plan and a true-size 3D shape.
// Local frame (feet): origin at the piece centre on the floor; FRONT = plan "down" (svg +y / three +z).
import * as THREE from 'three';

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

export function shape3d(p, photoTex) {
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
