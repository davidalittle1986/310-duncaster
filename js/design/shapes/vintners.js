import * as THREE from 'three';
import { IN, photoTex, put, rbox } from './common.js';

// Vintners round extendable table (Pottery Barn), its pedestal redrawn from the product photo (24 Dec 2026): four bowed
// brackets pinch in to a blocked waist and sweep out again on to a cross of ogee-toed feet; the top in four quartered panels
function vintners(p) {
  const g = new THREE.Group(), R = p.w / 2, H = Math.max(p.h, 30 * IN), T = 2.1 * IN, oak = new THREE.MeshStandardMaterial({ map: photoTex('data/design/floors/oak_natural.jpg'), color: '#dcc4a0', roughness: 0.55 });
  const top = new THREE.Shape(); top.moveTo(0, 0); top.absarc(0, 0, R - 0.25 * IN, 0, Math.PI / 2, false); top.lineTo(0, 0);
  for (let k = 0; k < 4; k++) {                          // quarter panels, their grain in matched pairs, hairline joints between
    const q = new THREE.ExtrudeGeometry(top, { depth: T - 0.5 * IN, bevelEnabled: true, bevelThickness: 0.25 * IN, bevelSize: 0.22 * IN, bevelOffset: -0.02 * IN, bevelSegments: 2, curveSegments: 22 });
    q.rotateX(-Math.PI / 2).rotateY(k * Math.PI / 2); const o = put(g, q, oak, 0, H - T + 0.25 * IN, 0, true); const uv = o.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + (k % 3 ? 0.37 : 0), uv.getY(i) + k * 0.23);
  }
  put(g, new THREE.CylinderGeometry(R * 0.80, R * 0.80, 1.6 * IN, 48, 1, true), oak, 0, H - T - 0.8 * IN, 0, 'y');
  const y1 = H - T - 0.2 * IN, foot = 3.6 * IN, ym = foot + (y1 - foot) * 0.52;
  put(g, rbox(3.4 * IN, y1 - foot * 0.5, 3.4 * IN, 0.15 * IN, 1), oak, 0, (y1 + foot * 0.5) / 2, 0, 'y');
  const ext = (sh, d) => new THREE.ExtrudeGeometry(sh, { depth: d - 0.3 * IN, bevelEnabled: true, bevelThickness: 0.15 * IN, bevelSize: 0.15 * IN, bevelOffset: -0.15 * IN, bevelSegments: 1, curveSegments: 12 }).translate(0, 0, -(d - 0.3 * IN) / 2);
  const br = new THREE.Shape(), a = 3.0 * IN, w = 3.1 * IN, tx = R * 0.44, bx = R * 0.52;
  br.moveTo(tx - w, y1); br.bezierCurveTo(a + 2 * IN, y1 - 3 * IN, a, ym + 5 * IN, a, ym); br.bezierCurveTo(a, ym - 5 * IN, a + 2.4 * IN, foot + 3 * IN, bx - w * 1.15, foot); br.lineTo(bx, foot);
  br.bezierCurveTo(a + w + 2.4 * IN, foot + 4 * IN, a + w - 0.5 * IN, ym - 5 * IN, a + w - 0.5 * IN, ym); br.bezierCurveTo(a + w - 0.5 * IN, ym + 5 * IN, a + w + 1.6 * IN, y1 - 4 * IN, tx, y1); br.lineTo(tx - w, y1);
  const ft = new THREE.Shape(), F = R * 0.80; ft.moveTo(0, 0.4 * IN); ft.lineTo(F * 0.62, 0.4 * IN); ft.lineTo(F * 0.66, 0); ft.lineTo(F, 0); ft.lineTo(F, 1.5 * IN); ft.quadraticCurveTo(F - 0.2 * IN, 2.5 * IN, F - 1.8 * IN, 2.6 * IN); ft.quadraticCurveTo(F - 3 * IN, 2.7 * IN, F - 3.4 * IN, foot); ft.lineTo(0, foot); ft.lineTo(0, 0.4 * IN);
  for (let k = 0; k < 4; k++) {
    const t = -k * Math.PI / 2 - Math.PI / 4, ca = Math.cos(t), sa = -Math.sin(t);
    put(g, ext(br, 2.6 * IN), oak, 0, 0, 0, 'y').rotation.y = t; put(g, ext(ft, 3.2 * IN), oak, 0, 0, 0, true).rotation.y = t;
    put(g, rbox(3.6 * IN, 3 * IN, 3.1 * IN, 0.2 * IN, 1), oak, ca * (a + 1.2 * IN), ym, sa * (a + 1.2 * IN), 'y').rotation.y = t;      // the waist block
  }
  // the oak photo is 5.2 ft across: true-size boards, not strips
  g.traverse(o => { if (o.isMesh) { const uv = o.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2 / 5.2, uv.getY(i) * 2 / 5.2); } });
  return g;
}

export default vintners;
