import * as THREE from 'three';
import { texCache, mat, box, cyl, LEG, edisonOak, woodUV, IN, canvasTex, fabric, fabricMat, woodMat, solid, put, rbox, taperLeg, softBox, sheenFabric, fabricUV, spool, photoTex, shade } from './common.js';

// Flannery performance rug: ivory flatweave with a fine slubbed stripe and a border band
function flanneryTex() {
  return texCache.flannery ||= canvasTex(1024, (x, n) => {
    x.fillStyle = '#e8e2d4'; x.fillRect(0, 0, n, n);
    for (let y = 0; y < n; y += 2) { const l = Math.random(); x.fillStyle = l < 0.4 ? 'rgba(255,255,255,0.35)' : l < 0.7 ? 'rgba(170,155,130,0.22)' : 'rgba(120,105,85,0.12)';
      let xx = 0; while (xx < n) { const len = 20 + Math.random() * 160; if (Math.random() < 0.8) x.fillRect(xx, y, len, 2); xx += len; } }
    x.strokeStyle = 'rgba(200,188,165,0.9)'; x.lineWidth = 10; x.strokeRect(34, 34, n - 68, n - 68);
  });
}
function flannery(p) {
  const g = new THREE.Group();
  const geo = new THREE.BoxGeometry(p.w, 0.04, p.d);
  put(g, geo, new THREE.MeshStandardMaterial({ map: flanneryTex(), roughness: 1 }), 0, 0.02, 0);
  return g;
}

export default flannery;
