// True-size 3D furniture.  Owner's named pieces (Pottery Barn, Bassett, Four Hands...) each live in their own module,
// fetched the first time a design uses them; everything else is drawn from its type by generic() below.
import * as THREE from 'three';
import { TYPE } from '../catalog.js';
import { mat, box, cyl, LEG, shade } from './common.js';
export { mat };

// product name -> maker module (js/design/shapes/<module>.js, default export (p) => THREE.Group)
const MAKERS = [[/encinitas/i, 'encinitas'], [/\bhito\b/i, 'hito'], [/\bremmy\b/i, 'remmy'], [/\bcamden\b.*coffee/i, 'camden'],
  [/\bpearce\b/i, 'pearce'], [/\bthornton\b/i, 'thornton'], [/\bclaremore\b/i, 'claremore'], [/\bvintners\b/i, 'vintners'],
  [/\bpomona\b/i, 'pomona'], [/\bwebb\b.*sideboard/i, 'webb'], [/\bflannery\b/i, 'flannery'], [/\bdella\b.*rug/i, 'della'], [/\bpippa\b/i, 'pippa'],
  [/\bcorinna\b/i, 'corinna'], [/\bedison\b.*table/i, 'edison'], [/\blipton\b/i, 'lipton'],
  [/\bziegler\b/i, 'ziegler'], [/\bbaldwin\b/i, 'baldwin'], [/\brothler\b/i, 'rothler']];
const loaded = {}, loading = {};
export const makerOf = p => MAKERS.find(([re]) => re.test(p.name || ''))?.[1] || null;
// load the maker modules these pieces need; resolves true if anything new arrived
export async function prepareShapes(pieces) {
  const need = [...new Set(pieces.map(makerOf).filter(k => k && !loaded[k]))];
  if (!need.length) return false;
  await Promise.all(need.map(k => (loading[k] ||= import(`./${k}.js`).then(m => { loaded[k] = m.default; }))));
  return true;
}
export const shapeReady = p => { const k = makerOf(p); return !k || !!loaded[k]; };
// a piece's group in its local frame; a maker not loaded yet draws as its generic type until it arrives
export function shape3d(p, photoTex) {
  const k = makerOf(p);
  if (k && loaded[k]) return loaded[k](p);
  return generic(p, photoTex);
}

function generic(p, photoTex) {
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