import * as THREE from 'three';
import { mat, box, cyl, LEG, edisonOak, woodUV, IN, canvasTex, fabric, fabricMat, woodMat, solid, put, rbox, taperLeg, softBox, sheenFabric, fabricUV, spool, photoTex, shade } from './common.js';

// Corinna slope-arm swivel glider (Bassett, owner's choice, 12 Dec 2026): flat upholstered sides whose arms sweep in an
// S-curve from the top of the tall back down to the front, a tight back, a welted box seat cushion over a front panel,
// floating on a recessed black swivel-glider ring - in the owner's greige linen weave. 35.5"H x 31"W x 34"D.
function corinna(p) {
  const g = new THREE.Group(), W = 31 * IN, D = 34 * IN, H = 35.5 * IN, baseH = 3 * IN, armT = 3.5 * IN;
  const ft = photoTex('data/design/corinna_fabric.jpg');
  const fab = sheenFabric(ft, '#d6cfc6', 0.8, 'data/design/corinna_fabric_n.jpg');
  const up = (geo, x, y, z, k = 3.4) => put(g, fabricUV(geo, k), fab, x, y, z);
  const iw = W - 2 * armT, seat0 = 16.5 * IN, seat1 = 21.5 * IN, armF = 25 * IN, bk = -D / 2;
  // the two sides: one flat panel each, the arm line sweeping from the back top down to the front
  const sh = new THREE.Shape(), X = z => -z;               // shape x = -z so rotateY(+90deg) maps it back to +z
  sh.moveTo(X(bk + 1 * IN), baseH); sh.lineTo(X(D / 2 - 0.5 * IN), baseH); sh.lineTo(X(D / 2 - 0.5 * IN), armF - 1.2 * IN);
  sh.quadraticCurveTo(X(D / 2 - 0.5 * IN), armF, X(D / 2 - 2 * IN), armF);
  sh.bezierCurveTo(X(D / 2 - 13 * IN), armF + 0.3 * IN, X(bk + 13 * IN), armF + 2 * IN, X(bk + 5 * IN), H - 1.5 * IN);
  sh.quadraticCurveTo(X(bk + 3.2 * IN), H, X(bk + 1 * IN), H - 0.8 * IN); sh.lineTo(X(bk + 1 * IN), baseH);
  for (const s of [-1, 1]) {
    const sg = new THREE.ExtrudeGeometry(sh, { depth: armT - 1.2 * IN, bevelEnabled: true, bevelThickness: 0.6 * IN, bevelSize: 0.6 * IN, bevelSegments: 4, curveSegments: 32 });
    sg.rotateY(Math.PI / 2); sg.translate(-(armT - 1.2 * IN) / 2, 0, 0); sg.computeVertexNormals();
    up(sg, s * (W / 2 - armT / 2), 0, 0);
  }
  // outer back, full width, with a soft rounded top
  up(softBox(iw + 0.6 * IN, H - baseH - 0.3 * IN, 5 * IN, 1.8 * IN, 0.2 * IN, 0.3 * IN), 0, baseH + (H - baseH - 0.3 * IN) / 2, bk + 3.4 * IN);
  // tight inner back, leaning back a little
  const ibh = H - seat1 - 2.5 * IN, ib = up(softBox(iw - 0.2 * IN, ibh, 3.2 * IN, 1.2 * IN, 0.2 * IN, 0.9 * IN, 0.1 * IN), 0, seat1 + ibh / 2 - 0.5 * IN, bk + 7.2 * IN);
  ib.rotation.x = -0.1;
  // front panel / deck under the cushion
  const dd = D / 2 - 0.3 * IN - (bk + 5 * IN);
  up(softBox(iw, seat0 - baseH, dd, 0.8 * IN, 0, 0.35 * IN), 0, baseH + (seat0 - baseH) / 2, D / 2 - 0.3 * IN - dd / 2);
  // welted box seat cushion
  const cd = D / 2 + 0.4 * IN - (bk + 8.6 * IN), cz = D / 2 + 0.4 * IN - cd / 2, ch = seat1 - seat0;
  up(softBox(iw - 0.3 * IN, ch, cd, 1.4 * IN, 0.7 * IN, 0.35 * IN, 0.15 * IN), 0, seat0 + ch / 2, cz);
  const welt = new THREE.MeshStandardMaterial({ map: ft, roughness: 0.9, color: '#c9c1b7' }), wr = 0.2 * IN;
  for (const y of [seat0 + 0.35 * IN, seat1 - 0.35 * IN]) {
    put(g, new THREE.CylinderGeometry(wr, wr, iw - 2.8 * IN, 8).rotateZ(Math.PI / 2), welt, 0, y, cz + cd / 2 - 0.05 * IN);
    for (const s of [-1, 1]) put(g, new THREE.CylinderGeometry(wr, wr, cd - 2.8 * IN, 8).rotateX(Math.PI / 2), welt, s * ((iw - 0.3 * IN) / 2 - 0.05 * IN), y, cz);
  }
  // swivel-glider base: a black steel ring and plate, set in under the body
  const steel = solid('#1a1a1a', { roughness: 0.4, metalness: 0.6 });
  put(g, new THREE.TorusGeometry(10.5 * IN, 0.45 * IN, 10, 48).rotateX(Math.PI / 2), steel, 0, 0.45 * IN, 0);
  put(g, new THREE.CylinderGeometry(9 * IN, 9 * IN, 0.5 * IN, 40), steel, 0, 1.4 * IN, 0);
  put(g, new THREE.CylinderGeometry(12 * IN, 12 * IN, 1.2 * IN, 40), solid('#2a2725', { roughness: 0.8 }), 0, baseH - 0.6 * IN, 0);
  return g;
}

export default corinna;
