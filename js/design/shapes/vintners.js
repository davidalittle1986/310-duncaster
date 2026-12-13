import * as THREE from 'three';
import { mat, box, cyl, LEG, edisonOak, woodUV, IN, canvasTex, fabric, fabricMat, woodMat, solid, put, rbox, taperLeg, softBox, sheenFabric, fabricUV, spool, photoTex, shade } from './common.js';

// Vintners round extendable table: oak top with an apron, column with four sweeping brackets on a cross base
function vintners(p) {
  const g = new THREE.Group(), R = p.w / 2, H = Math.max(p.h, 30 * IN), T = 1.5 * IN;
  const oak = woodMat('#d1ad7d', 0.6);
  put(g, new THREE.CylinderGeometry(R, R, T, 64), oak, 0, H - T / 2, 0, true);
  put(g, new THREE.CylinderGeometry(R - 2 * IN, R - 2 * IN, 3.5 * IN, 64, 1, true), oak, 0, H - T - 1.75 * IN, 0, 'y');   // apron
  put(g, new THREE.BoxGeometry(5 * IN, H - T - 4 * IN, 5 * IN), oak, 0, (H - T) / 2, 0, 'y');                                // column
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
    const foot = put(g, new THREE.BoxGeometry(R * 0.95, 3.5 * IN, 3 * IN), oak, ca * R * 0.47, 1.75 * IN, sa * R * 0.47, true);
    foot.rotation.y = -a;
    const sh = new THREE.Shape(); const L = R * 0.55, h = H - T - 8 * IN;                // concave bracket in profile
    sh.moveTo(0, 3.5 * IN); sh.lineTo(L, 3.5 * IN); sh.quadraticCurveTo(L * 0.25, h * 0.35, 2.5 * IN, h); sh.lineTo(0, h); sh.lineTo(0, 3.5 * IN);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 2.5 * IN, bevelEnabled: false, curveSegments: 16 }); geo.translate(0, 0, -1.25 * IN);
    const br = put(g, geo, oak, ca * 2.5 * IN, 0, sa * 2.5 * IN, 'x'); br.rotation.y = -a;
  }
  return g;
}

export default vintners;
