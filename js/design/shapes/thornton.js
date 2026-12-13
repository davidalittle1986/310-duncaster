import * as THREE from 'three';
import { mat, box, cyl, LEG, edisonOak, woodUV, IN, canvasTex, fabric, fabricMat, woodMat, solid, put, rbox, taperLeg, softBox, sheenFabric, fabricUV, spool, photoTex, shade } from './common.js';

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

export default thornton;
