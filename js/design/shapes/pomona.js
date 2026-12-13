import * as THREE from 'three';
import { mat, box, cyl, LEG, edisonOak, woodUV, IN, canvasTex, fabric, fabricMat, woodMat, solid, put, rbox, taperLeg, softBox, sheenFabric, fabricUV, spool, photoTex, shade } from './common.js';

// Pomona outdoor table: white cast-concrete top on a smooth tapered column that flares to the floor
function pomona(p) {
  const g = new THREE.Group(), R = p.w / 2, H = Math.max(p.h, 30 * IN);
  const conc = new THREE.MeshStandardMaterial({ map: fabric('boucle', '#ecebe7'), color: '#ffffff', roughness: 0.85 });
  put(g, new THREE.CylinderGeometry(R, R - 0.3 * IN, 2 * IN, 72), conc, 0, H - 1 * IN, 0);
  const prof = [[0, 0], [R * 0.62, 0], [R * 0.6, 1 * IN], [R * 0.42, 6 * IN], [R * 0.3, 14 * IN], [R * 0.28, H - 6 * IN], [R * 0.34, H - 2 * IN], [0, H - 2 * IN]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  put(g, new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(40), 64), conc, 0, 0, 0);
  return g;
}

export default pomona;
