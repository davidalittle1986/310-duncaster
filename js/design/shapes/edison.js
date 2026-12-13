import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mat, box, cyl, LEG, edisonOak, woodUV, IN, canvasTex, fabric, fabricMat, woodMat, solid, put, rbox, taperLeg, softBox, sheenFabric, fabricUV, spool, photoTex, shade } from './common.js';

// Four Hands Edison dining table, worn oak (owner's, dining room; 246678-001): planked top over an apron with three
// drawers a side, four turned legs with square blocks at the apron and low down, curved end stretchers bowing in,
// and a centre stretcher running apex to apex through a middle post.  100.5" x 40" x 30.5".
function edison(p) {
  const g = new THREE.Group(), IN = 1 / 12, W = p.w, D = p.d, H = p.h;
  const oak = new THREE.MeshStandardMaterial({ map: edisonOak(), color: '#d9c7ad', roughness: 0.78 });
  const dark = new THREE.MeshStandardMaterial({ color: '#4a3a2a', roughness: 0.6, metalness: 0.3 });
  const add = (geo, x, y, z, m = oak, along) => { const o = new THREE.Mesh(woodUV(geo, along), m); o.position.set(x, y, z); g.add(o); return o; };
  const T = 1.75 * IN, AH = 4.5 * IN, oh = 2.5 * IN, ohs = 1.5 * IN;          // top, apron height, end / side overhang
  const top = new THREE.Mesh(woodUV(new RoundedBoxGeometry(W, T, D, 2, 0.012)), oak); top.position.set(0, H - T / 2, 0); g.add(top);
  for (let i = 1; i < 6; i++) add(new THREE.BoxGeometry(W - 0.02, 0.004, 0.006), 0, H + 0.001, -D / 2 + D * i / 6, dark);   // plank joints
  const lx = W / 2 - oh - 1.5 * IN, lz = D / 2 - ohs - 1.5 * IN, at = 0.75 * IN, ya = H - T - AH / 2;
  // apron: long sides with three drawer fronts each, short ends plain
  for (const sz of [-1, 1]) {
    add(new THREE.BoxGeometry(2 * lx, AH, at), 0, ya, sz * (lz + 1.5 * IN - at / 2));
    for (const k of [-1, 0, 1]) {
      const dw = (2 * lx - 7 * IN) / 3, cx = k * (dw + 1.5 * IN);
      add(new THREE.BoxGeometry(dw, AH - 1.0 * IN, 0.25 * IN), cx, ya, sz * (lz + 1.5 * IN + 0.06 * IN));
      add(new THREE.BoxGeometry(2.5 * IN, 0.4 * IN, 0.35 * IN), cx, ya, sz * (lz + 1.5 * IN + 0.25 * IN), dark);   // pull
    }
  }
  for (const sx of [-1, 1]) add(new THREE.BoxGeometry(at, AH, 2 * lz), sx * (lx + 1.5 * IN - at / 2), ya, 0);
  // legs: square block under the apron, turned shaft, square block at stretcher height, short turned foot
  const legAt = (x, z, full = true) => {
    const yb = H - T - AH, sb = 3 * IN, low = 6 * IN, lb = 3.25 * IN;
    if (full) add(new THREE.BoxGeometry(sb, AH, sb), x, ya, z, oak, 'y');
    add(new THREE.CylinderGeometry(1.25 * IN, 1.35 * IN, yb - low - lb / 2, 20), x, (yb + low + lb / 2) / 2, z, oak, 'y');
    add(new THREE.CylinderGeometry(1.5 * IN, 1.5 * IN, 0.5 * IN, 20), x, yb - 0.5 * IN, z, oak, 'y');      // collar
    add(new THREE.BoxGeometry(lb, lb, lb), x, low, z, oak, 'y');
    add(new THREE.CylinderGeometry(0.45 * IN, 0.45 * IN, 0.2 * IN, 12), x, low, z + Math.sign(z || 1) * lb / 2, dark).rotation.x = Math.PI / 2;  // peg
    add(new THREE.CylinderGeometry(1.1 * IN, 1.2 * IN, low - lb / 2, 16), x, (low - lb / 2) / 2, z, oak, 'y');
  };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) legAt(sx * lx, sz * lz);
  // end stretchers: half-round arcs between the corner legs, bowing toward the middle; centre stretcher + post
  const ys = 6 * IN, bow = 12 * IN, rr = 0.7 * IN;
  for (const sx of [-1, 1]) {
    const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24, a = Math.PI * t;
      pts.push(new THREE.Vector3(sx * (lx - Math.sin(a) * bow), ys, -lz + 2 * lz * t)); }
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, rr, 10), oak); g.add(m);
  }
  const span = 2 * (lx - bow);
  add(new THREE.CylinderGeometry(rr, rr, span, 12), 0, ys, 0).rotation.z = Math.PI / 2;
  legAt(0, 0, false);                                                       // middle post, up to the top's underside
  add(new THREE.BoxGeometry(2.5 * IN, AH - 2 * IN, 2.5 * IN), 0, H - T - AH / 2 - 1 * IN, 0, oak, 'y');
  add(new THREE.BoxGeometry(2 * IN, 2 * IN, 2 * lz), 0, H - T - 1 * IN, 0); // cross rail it carries
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

export default edison;
