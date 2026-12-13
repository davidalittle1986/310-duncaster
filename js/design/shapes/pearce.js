import * as THREE from 'three';
import { mat, box, cyl, LEG, edisonOak, woodUV, IN, canvasTex, fabric, fabricMat, woodMat, solid, put, rbox, taperLeg, softBox, sheenFabric, fabricUV, spool, photoTex, shade } from './common.js';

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

export default pearce;
