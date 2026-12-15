import * as THREE from 'three';
import { mat, box, cyl, LEG, edisonOak, woodUV, IN, canvasTex, fabric, fabricMat, woodMat, solid, put, rbox, taperLeg, softBox, sheenFabric, fabricUV, spool, photoTex, shade, reliefMap } from './common.js';

// Camden coffee table (Pottery Barn): one thick oak loop with 45-degree chamfered corners, open at both ends with the
// bottom run as the shelf; the top is a mitred picture-frame border round a reeded field laid in an X of seams.
// owner, 14 Dec 2026: the top is the product photo itself (tools/make_camden_top.py) with a normal map drawn from its
// grooves, and the loop toned to the photo's mid-brown ash
function topPhoto() {
  const t = photoTex('data/design/camden_top.jpg'); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
function camden(p) {
  const g = new THREE.Group(), W = p.w, D = p.d, H = p.h, t = 2.25 * IN, C = 3.5 * IN;
  const oct = (s, x0, y0, x1, y1, c) => { s.moveTo(x0 + c, y0); s.lineTo(x1 - c, y0); s.lineTo(x1, y0 + c); s.lineTo(x1, y1 - c);
    s.lineTo(x1 - c, y1); s.lineTo(x0 + c, y1); s.lineTo(x0, y1 - c); s.lineTo(x0, y0 + c); s.lineTo(x0 + c, y0); };
  const outer = new THREE.Shape(); oct(outer, -W / 2, 0, W / 2, H, C);
  const hole = new THREE.Path(); oct(hole, -W / 2 + t, t, W / 2 - t, H - t, C * 0.55); outer.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(outer, { depth: D - 0.4 * IN, bevelEnabled: true, bevelThickness: 0.2 * IN, bevelSize: 0.2 * IN, bevelSegments: 2, curveSegments: 4 });
  geo.translate(0, 0, -(D - 0.4 * IN) / 2); geo.computeVertexNormals();
  const oak = woodMat('#f4dcb0', 0.55);                 // the photo's frame: a mid-brown ash, not the old orange honey
  put(g, geo, oak, 0, 0, 0, true);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(W - 2 * C + 0.2 * IN, D), new THREE.MeshStandardMaterial({ map: topPhoto(), normalMap: reliefMap('data/design/camden_top_n.jpg'),
    normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.5, metalness: 0 }));
  top.rotation.x = -Math.PI / 2; top.position.y = H + 0.21 * IN; top.receiveShadow = true; g.add(top);
  return g;
}

export default camden;
