import * as THREE from 'three';
import { mat, box, cyl, LEG, edisonOak, woodUV, IN, canvasTex, fabric, fabricMat, woodMat, solid, put, rbox, taperLeg, softBox, sheenFabric, fabricUV, spool, photoTex, shade } from './common.js';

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

export default webb;
