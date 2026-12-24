import * as THREE from 'three';
import { IN, put } from './common.js';

// Pomona outdoor table (Pottery Barn): a thick white cast-concrete disc with an eased edge on a plain straight-sided cone,
// proportions off the product photo (24 Dec 2026)
function pomona(p) {
  const g = new THREE.Group(), R = p.w / 2, H = Math.max(p.h, 30 * IN), T = 2.8 * IN, r = 0.35 * IN, V = (x, y) => new THREE.Vector2(x, y);
  const conc = new THREE.MeshStandardMaterial({ color: '#dedbd4', roughness: 0.8 });
  const lathe = (pts, n) => put(g, new THREE.LatheGeometry(pts, n), conc, 0, 0, 0);
  const ease = (x, y, a0, a1) => [0, 1, 2, 3].map(k => { const a = a0 + (a1 - a0) * k / 3; return V(x + r * Math.cos(a), y + r * Math.sin(a)); });
  lathe([V(0, H - T), ...ease(R - r, H - T + r, -Math.PI / 2, 0), ...ease(R - r, H - r, 0, Math.PI / 2), V(0, H)], 72);
  lathe([...ease(R * 0.47 - r, r, -Math.PI / 2, 0.12), V(R * 0.315, H - T)], 56);
  return g;
}

export default pomona;
