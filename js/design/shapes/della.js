import * as THREE from 'three';
import { IN, put, cloth, sew } from './common.js';

// TWOPAGES Della rug, Marble White DA-04 (the colour in the owner's link): chunky oat and sage loops, a bound edge, 0.4 in pile
function della(p) {
  const g = new THREE.Group(), m = cloth('della', { tone: 0.74, tint: [1, 1, 0.94], relief: 1.0, sheen: 0.1 }), T = 0.052, b = 0.5 * IN;
  put(g, sew(new THREE.BoxGeometry(p.w - 2 * b, T, p.d - 2 * b), 32), m, 0, T / 2, 0).castShadow = false;
  for (const s of [-1, 1]) {                             // the serged binding, sewn over the edge
    put(g, sew(new THREE.CylinderGeometry(b, b, p.w, 8).rotateZ(Math.PI / 2).scale(1, 0.6, 1), 9), m, 0, T * 0.5, s * (p.d / 2 - b)).castShadow = false;
    put(g, sew(new THREE.CylinderGeometry(b, b, p.d, 8).rotateX(Math.PI / 2).scale(1, 0.6, 1), 9), m, s * (p.w / 2 - b), T * 0.5, 0).castShadow = false;
  }
  return g;
}

export default della;
