import * as THREE from 'three';
import { mat, box, cyl, LEG, edisonOak, woodUV, IN, canvasTex, fabric, fabricMat, woodMat, solid, put, rbox, taperLeg, softBox, sheenFabric, fabricUV, spool, photoTex, shade } from './common.js';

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

export default claremore;
