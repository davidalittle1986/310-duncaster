import * as THREE from 'three';
import { mat, box, cyl, LEG, edisonOak, woodUV, IN, canvasTex, fabric, fabricMat, woodMat, solid, put, rbox, taperLeg, softBox, sheenFabric, fabricUV, spool, photoTex, shade } from './common.js';

// Camden coffee table (Pottery Barn): one thick oak loop with 45-degree chamfered corners, open at both ends with the
// bottom run as the shelf; the top is a mitred picture-frame border round a four-way book-matched field (an X of
// seams, each triangle's grain catching the light differently), in a warm honey oak
function camdenTop(W, D) {
  const S = 1024, w = S, h = Math.round(S * D / W), cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d'), px = w / W, B = 3.6 * IN * px, rnd = (() => { let a = 7; return () => (a = (a * 16807) % 2147483647) / 2147483647; })();
  const grain = (poly, ang, base, seed) => {          // fill a polygon with wood grain running at angle ang
    c.save(); c.beginPath(); poly.forEach(([x, y], k) => k ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.clip();
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    c.translate(w / 2, h / 2); c.rotate(ang); const L = Math.hypot(w, h);
    for (let k = 0; k < 520; k++) {
      const y = -L / 2 + L * rnd(), dark = rnd() < 0.55;
      c.strokeStyle = dark ? `rgba(92,52,22,${0.05 + 0.13 * rnd()})` : `rgba(255,226,170,${0.04 + 0.1 * rnd()})`;
      c.lineWidth = 0.6 + 2.6 * rnd() * rnd(); c.beginPath();
      const amp = 2 + 9 * rnd(), f = 0.002 + 0.006 * rnd(), ph = rnd() * 6 + seed;
      for (let x = -L / 2; x <= L / 2; x += 12) { const yy = y + amp * Math.sin(x * f + ph) + 3 * Math.sin(x * f * 3.1 + ph * 2); x === -L / 2 ? c.moveTo(x, yy) : c.lineTo(x, yy); }
      c.stroke();
    }
    for (let k = 0; k < 6; k++) {                       // a few soft cathedral flames
      const x0 = -L / 2 + L * rnd(), y0 = -L / 4 + (L / 2) * rnd();
      c.strokeStyle = `rgba(96,56,24,${0.06 + 0.06 * rnd()})`; c.lineWidth = 1.2;
      for (let r = 8; r < 70; r += 9) { c.beginPath(); c.ellipse(x0, y0, r * 5, r, 0, Math.PI * 0.15, Math.PI * 0.85); c.stroke(); }
    }
    c.restore();
  };
  const cx = w / 2, cy = h / 2, fx0 = B, fy0 = B, fx1 = w - B, fy1 = h - B;
  // field: four triangles meeting at the centre seam lines (X match)
  const m = Math.min(fx1 - fx0, fy1 - fy0) / 2, ax = cx - (fx1 - fx0) / 2 + m, bx = cx + (fx1 - fx0) / 2 - m;
  grain([[fx0, fy0], [fx1, fy0], [bx, cy], [ax, cy]], Math.PI / 4, '#9a6434', 1);      // back
  grain([[fx0, fy1], [fx1, fy1], [bx, cy], [ax, cy]], -Math.PI / 4, '#a87240', 2);     // front (lighter)
  grain([[fx0, fy0], [ax, cy], [fx0, fy1]], -Math.PI / 4, '#8f5a2e', 3);               // left
  grain([[fx1, fy0], [bx, cy], [fx1, fy1]], Math.PI / 4, '#b27c48', 4);                // right (catches light)
  // border: mitred frame, grain running along each side
  grain([[0, 0], [w, 0], [fx1, fy0], [fx0, fy0]], 0, '#94602f', 5);
  grain([[0, h], [w, h], [fx1, fy1], [fx0, fy1]], 0, '#9d6836', 6);
  grain([[0, 0], [fx0, fy0], [fx0, fy1], [0, h]], Math.PI / 2, '#8a5629', 7);
  grain([[w, 0], [fx1, fy0], [fx1, fy1], [w, h]], Math.PI / 2, '#a46e3c', 8);
  c.strokeStyle = 'rgba(70,38,14,0.45)'; c.lineWidth = 1.6;                           // the joints
  c.strokeRect(fx0, fy0, fx1 - fx0, fy1 - fy0);
  for (const [a, b] of [[[0, 0], [fx0, fy0]], [[w, 0], [fx1, fy0]], [[0, h], [fx0, fy1]], [[w, h], [fx1, fy1]],
    [[fx0, fy0], [ax, cy]], [[fx1, fy0], [bx, cy]], [[fx0, fy1], [ax, cy]], [[fx1, fy1], [bx, cy]], [[ax, cy], [bx, cy]]]) {
    c.lineWidth = 1.1; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke();
  }
  const g = c.createLinearGradient(0, 0, 0, B * 0.35); g.addColorStop(0, 'rgba(60,32,12,0.35)'); g.addColorStop(1, 'rgba(60,32,12,0)');
  c.fillStyle = g; c.fillRect(0, 0, w, B * 0.35);                                   // eased outer edge
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function camden(p) {
  const g = new THREE.Group(), W = p.w, D = p.d, H = p.h, t = 2.25 * IN, C = 3.5 * IN;
  const oct = (s, x0, y0, x1, y1, c) => { s.moveTo(x0 + c, y0); s.lineTo(x1 - c, y0); s.lineTo(x1, y0 + c); s.lineTo(x1, y1 - c);
    s.lineTo(x1 - c, y1); s.lineTo(x0 + c, y1); s.lineTo(x0, y1 - c); s.lineTo(x0, y0 + c); s.lineTo(x0 + c, y0); };
  const outer = new THREE.Shape(); oct(outer, -W / 2, 0, W / 2, H, C);
  const hole = new THREE.Path(); oct(hole, -W / 2 + t, t, W / 2 - t, H - t, C * 0.55); outer.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(outer, { depth: D - 0.4 * IN, bevelEnabled: true, bevelThickness: 0.2 * IN, bevelSize: 0.2 * IN, bevelSegments: 2, curveSegments: 4 });
  geo.translate(0, 0, -(D - 0.4 * IN) / 2); geo.computeVertexNormals();
  const oak = woodMat('#e0a466', 0.5);
  put(g, geo, oak, 0, 0, 0, true);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(W - 2 * C + 0.2 * IN, D), new THREE.MeshStandardMaterial({ map: camdenTop(W - 2 * C, D), roughness: 0.45, metalness: 0 }));
  top.rotation.x = -Math.PI / 2; top.position.y = H + 0.21 * IN; top.receiveShadow = true; g.add(top);
  return g;
}

export default camden;
