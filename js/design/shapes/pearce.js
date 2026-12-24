import * as THREE from 'three';
import { IN, solid, put, softBox, rbox, cloth, sew, pillow, welt } from './common.js';

// Pearce square-arm sofa (Pottery Barn): low square arms, a banded base, two deep corded seat cushions and two tall loose back
// cushions, block feet. Owner, 24 Dec 2026: covered in Bassett Milo linen 6446-0D (swatch 4), with throw pillows in the blue
// flowered cloth (6) and the denim one with cream bands (5) at each end.
function pearce(p) {
  const g = new THREE.Group(), W = p.w, D = p.d, H = p.h, foot = 2 * IN, arm = 6.5 * IN, armH = 24.5 * IN, seatH = 19.5 * IN, ch = 6 * IN;
  const fab = cloth('lr4_milo', { relief: 0.55 }), wood = solid('#33251c', { roughness: 0.45 }), iw = W - 2 * arm;
  const up = (geo, x, y, z, o) => put(g, sew(geo, 8, o), fab, x, y, z);
  const deck = seatH - ch, fr = D / 2 - 1.2 * IN;
  up(softBox(iw + 0.4 * IN, deck - foot, D - 3 * IN, 0.6 * IN, 0, 0.12 * IN), 0, foot + (deck - foot) / 2, fr - (D - 3 * IN) / 2);
  { const w = put(g, new THREE.CylinderGeometry(0.17 * IN, 0.17 * IN, iw, 6).rotateZ(Math.PI / 2), fab, 0, deck - 3.2 * IN, fr + 0.1 * IN); w.castShadow = false; }   // the band's corded line
  up(softBox(iw + 0.4 * IN, H - 4 * IN - foot, 7 * IN, 1.4 * IN, 0.2 * IN, 0.2 * IN), 0, foot + (H - 4 * IN - foot) / 2, -D / 2 + 3.6 * IN);        // the frame behind the cushions
  for (const s of [-1, 1]) {
    up(softBox(arm, armH - foot, D, 0.75 * IN, 0.15 * IN, 0.1 * IN, 0.12 * IN), s * (W / 2 - arm / 2), foot + (armH - foot) / 2, 0, { u0: 0.31 * s });
    // corded edges round the arm's front face
    const w = put(g, welt(arm - 0.42 * IN, armH - foot - 0.4 * IN, 0.6 * IN), fab, s * (W / 2 - arm / 2), foot + (armH - foot) / 2, D / 2 - 0.12 * IN); w.rotation.x = Math.PI / 2; w.castShadow = false;
  }
  const cw = iw / 2, sd = D - 9.5 * IN, sz = D / 2 - 0.5 * IN - sd / 2;
  for (const k of [-0.5, 0.5]) {
    const x = k * cw, w = cw - 0.25 * IN;
    up(softBox(w, ch, sd, 1.1 * IN, 1.0 * IN, 0.35 * IN, 0.1 * IN), x, deck + ch / 2, sz, { u0: k, v0: 0.2 });
    for (const y of [deck + 0.5 * IN, deck + ch - 0.5 * IN]) put(g, welt(w - 0.3 * IN, sd - 0.3 * IN, 1.0 * IN), fab, x, y, sz).castShadow = false;
    const bh = H - seatH + 0.8 * IN, b = up(softBox(w, bh, 8 * IN, 2.2 * IN, 0.7 * IN, 1.5 * IN, 0.2 * IN), x, seatH + bh / 2 - 0.3 * IN, -D / 2 + 10.4 * IN, { u0: 0.4 * k, v0: 0.6 });
    b.rotation.x = -0.15;
  }
  for (const sx of [-1, 1]) for (const z of [-1, 1]) put(g, rbox(3 * IN, foot, 3 * IN, 0.12 * IN, 1), wood, sx * (W / 2 - 2.4 * IN), foot / 2, z * (D / 2 - 2.4 * IN));
  // throw pillows: a flowered one in each corner, a banded one leaning on it
  const flower = cloth('lr6_floral', { relief: 0.5 }), band = cloth('lr5_stripe', { relief: 0.8 }), top = seatH + 0.8 * IN;
  for (const s of [-1, 1]) {
    const a = put(g, pillow(22 * IN, 22 * IN, 7 * IN, 14, { tileV: 11.5, u0: s > 0 ? 0.645 : 0.145, v0: s > 0 ? 0.402 : 0.652, seed: s + 2 }), flower, s * (iw / 2 - 10.4 * IN), top + 10.6 * IN, -D / 2 + 18.6 * IN); a.rotation.set(-0.27, -s * 0.2, s * 0.05, 'YXZ');
    const b = put(g, pillow(19 * IN, 19 * IN, 6.5 * IN, 8.4, { u0: 0.25, seed: s + 5 }), band, s * (iw / 2 - 16.6 * IN), top + 9.0 * IN, -D / 2 + 23.6 * IN); b.rotation.set(-0.36, -s * 0.34, -s * 0.06, 'YXZ');
  }
  return g;
}

export default pearce;
