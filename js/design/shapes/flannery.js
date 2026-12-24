import * as THREE from 'three';
import { IN, put, cloth, sew } from './common.js';

// Flannery performance rug (Pottery Barn): ivory high-low ribs across the width with broken sand lines, a plain finer band
// down each side and across the ends (24 Dec 2026: woven tile in place of the old stretched drawing)
function flannery(p) {
  const g = new THREE.Group(), m = cloth('flannery', { tone: 0.8, relief: 0.9, sheen: 0.1 }), T = 0.036, e = 5 * IN, s = 2.5 * IN;
  const up = (w, d, x, z, tile) => { put(g, sew(new THREE.BoxGeometry(w, T, d), tile), m, x, T / 2, z).castShadow = false; };
  up(p.w - 2 * s, p.d - 2 * e, 0, 0, 36);
  for (const k of [-1, 1]) { up(p.w, e, 0, k * (p.d / 2 - e / 2), 15); up(s, p.d - 2 * e, k * (p.w / 2 - s / 2), 0, 15); }
  return g;
}

export default flannery;
