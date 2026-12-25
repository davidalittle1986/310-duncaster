// Cabinet and door hardware (owner, 24 Dec 2026). Kitchen: Tradition Hardware's Lilian pulls and knob in polished, lacquered
// brass, with the presentation's cremone bolts; Bed 2: Alno A1033 ball knobs on A615 round bevelled plates. World feet.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const BRASS = '#d9b25a', NICKEL = '#d3d9e4';
export const polished = (color, clip) => new THREE.MeshStandardMaterial({ color, metalness: 0.92, roughness: 0.16, envMapIntensity: 1.6, clippingPlanes: [clip] });

// a round bar of changing thickness along a plane curve; pts [[u, w, radius], ...], u along the front, w out of it
export function swept(pts, seg = 10) {
  const pos = [], idx = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tu = (b[0] - a[0]) / l, tw = (b[1] - a[1]) / l;
    for (let k = 0; k < seg; k++) { const t = k / seg * 2 * Math.PI, c = Math.cos(t) * pts[i][2], s = Math.sin(t) * pts[i][2]; pos.push(pts[i][0] - tw * c, s, pts[i][1] + tu * c); }
    if (i) for (let k = 0; k < seg; k++) { const p = (i - 1) * seg + k, q = (i - 1) * seg + (k + 1) % seg; idx.push(p, q, p + seg, q, q + seg, p + seg); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export const turned = (prof, seg = 18) => { const g = new THREE.LatheGeometry(prof.map(([r, w]) => new THREE.Vector2(r, w)), seg); g.rotateX(Math.PI / 2); return g; };   // axis out of the front

// the Lilian pull: an oval foot each end, a bar that rises and bends over, a bead collar, and a grip that swells in the middle
export function lilianPull(cc) {
  const h = cc / 2, k = cc > 1 ? 1.35 : 1, W = 0.108 * k, B = Math.min(0.12 * k, h * 0.45), col = h - B - Math.max(0.05, h * 0.2), P = [];
  for (let i = 0; i <= 7; i++) { const t = i / 7 * Math.PI / 2; P.push([-h + B * (1 - Math.cos(t)) , 0.008 + (W - 0.012) * Math.sin(t), k * (0.0215 - 0.0055 * Math.sin(t))]); }   // up out of the foot
  P.push([-col - 0.02 * k, W, 0.0175 * k]);
  for (const [d, r] of [[-0.016, 0.019], [-0.012, 0.0265], [0, 0.029], [0.012, 0.0265], [0.016, 0.0185]]) P.push([-col + d * k, W + 0.001, r * k]);
  for (let i = 1; i <= 5; i++) { const t = i / 5; P.push([-(col - 0.016 * k) * (1 - t), W + 0.006 * Math.sin(t * Math.PI / 2), k * (0.0185 + 0.0065 * Math.sin(t * Math.PI / 2))]); }
  for (let i = P.length - 2; i >= 0; i--) P.push([-P[i][0], P[i][1], P[i][2]]);
  const out = [swept(P)];
  for (const s of [-1, 1]) { const f = turned([[0.046, 0], [0.046, 0.006], [0.04, 0.012], [0.026, 0.016], [0.02, 0.02]], 16); f.scale(k, 0.8 * k, k); f.translate(s * h, 0, 0); out.push(f); }
  return out;
}
export const lilianKnob = () => [turned([[0.032, 0], [0.032, 0.008], [0.02, 0.014], [0.0165, 0.034], [0.022, 0.052], [0.046, 0.062], [0.055, 0.074], [0.054, 0.083], [0.046, 0.088], [0.043, 0.0865], [0.036, 0.094], [0.018, 0.099], [0, 0.1]], 20)];
// Alno A1033 1-1/8 in ball on an A615-14 1-1/4 in plate with a bevelled edge
export const ballKnob = () => { const b = new THREE.SphereGeometry(0.047, 18, 12); b.translate(0, 0, 0.092);
  return [turned([[0.052, 0], [0.052, 0.005], [0.043, 0.012], [0.022, 0.013], [0.0175, 0.03], [0.021, 0.05]], 20), b]; };
// one cremone bolt: a rod the height of the door through guides, worked by an oval knob on a shaped plate
export function cremone(y0, y1, yk) {
  const L = y1 - y0, out = [], rod = new THREE.CylinderGeometry(0.0175, 0.0175, L, 10); rod.translate(0, (y0 + y1) / 2, 0.036); out.push(rod);
  const sh = new THREE.Shape(); const w = 0.052, H = 0.2;                       // the plate: waisted, with rounded ears
  sh.moveTo(-w * 0.55, -H); sh.lineTo(w * 0.55, -H); sh.quadraticCurveTo(w * 1.25, -H * 0.92, w, -H * 0.66); sh.quadraticCurveTo(w * 0.72, -H * 0.4, w * 1.05, -H * 0.2); sh.lineTo(w * 1.05, H * 0.2);
  sh.quadraticCurveTo(w * 0.72, H * 0.4, w, H * 0.66); sh.quadraticCurveTo(w * 1.25, H * 0.92, w * 0.55, H); sh.lineTo(-w * 0.55, H); sh.quadraticCurveTo(-w * 1.25, H * 0.92, -w, H * 0.66);
  sh.quadraticCurveTo(-w * 0.72, H * 0.4, -w * 1.05, H * 0.2); sh.lineTo(-w * 1.05, -H * 0.2); sh.quadraticCurveTo(-w * 0.72, -H * 0.4, -w, -H * 0.66); sh.quadraticCurveTo(-w * 1.25, -H * 0.92, -w * 0.55, -H);
  const pl = new THREE.ExtrudeGeometry(sh, { depth: 0.042, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.008, bevelSegments: 2, curveSegments: 5 }); pl.translate(0, yk, 0); out.push(pl);
  const stem = turned([[0.024, 0.05], [0.016, 0.062], [0.014, 0.1]], 12); stem.translate(0, yk, 0); out.push(stem);
  const kb = new THREE.SphereGeometry(0.05, 18, 12); kb.scale(0.72, 1.12, 0.6); kb.translate(0, yk, 0.118); out.push(kb);
  for (const y of [y0 + 0.06, (y0 + yk) / 2, yk - 0.29, yk + 0.29, (y1 + yk) / 2, y1 - 0.06]) {       // turned guides
    const c = new THREE.LatheGeometry([[0.0175, -0.04], [0.027, -0.032], [0.027, -0.022], [0.021, -0.014], [0.03, 0], [0.021, 0.014], [0.027, 0.022], [0.027, 0.032], [0.0175, 0.04]].map(p => new THREE.Vector2(...p)), 12); c.translate(0, y, 0.036); out.push(c);
    const b = new THREE.BoxGeometry(0.05, 0.05, 0.02); b.translate(0, y, 0.01); out.push(b); }
  return out;
}

const N = { '+x': [1, 0, 0], '-x': [-1, 0, 0], '+z': [0, 0, 1], '-z': [0, 0, -1] };
// collects parts standing on faces; put(list, [x, y, z], face, upright) - u runs level, or up when `upright`
export function fittings() {
  const list = [];
  return {
    list,
    put(geos, at, face, upright = false) {
      const n = new THREE.Vector3(...N[face]), up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, n), up, n).setPosition(...at);
      for (let q of geos) { q = q.clone(); if (upright) q.rotateZ(Math.PI / 2); q.applyMatrix4(m); list.push(q); }
    },
    add(geos) { list.push(...geos); },
    mesh(mat) {
      const g = mergeGeometries(list.map(q => { q = q.index ? q.toNonIndexed() : q; for (const k of Object.keys(q.attributes)) if (!/^(position|normal)$/.test(k)) q.deleteAttribute(k);
        q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2)); return q; }), false);
      const o = new THREE.Mesh(g, mat); o.castShadow = true; return o;
    },
  };
}
