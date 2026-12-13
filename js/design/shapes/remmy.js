import * as THREE from 'three';
import { mat, box, cyl, LEG, edisonOak, woodUV, IN, canvasTex, fabric, fabricMat, woodMat, solid, put, rbox, taperLeg, softBox, sheenFabric, fabricUV, spool, photoTex, shade } from './common.js';

// Remmy chair: a thick rounded roll sweeps round a horseshoe - back and arms in one, a touch taller at the back - over
// an upholstered base with a deep seat cushion, on short tapered walnut legs
function remmy(p) {
  const g = new THREE.Group(), W = p.w, D = p.d, H = Math.min(p.h, 31 * IN), legH = 4 * IN;
  const fab = fabricMat('boucle', '#ddd5c8'), wood = solid('#5a3d28', { roughness: 0.5 });
  const t = 7 * IN, baseTop = legH + 9 * IN, R = (W - t) / 2, cz = -D / 2 + t / 2 + R, front = D / 2 - 2.5 * IN;
  // the roll's centre line in plan: up the left side, round the back, down the right side
  const path = [], N = 64, straight = front - cz;
  for (let i = 0; i <= 10; i++) path.push([-R, front - straight * i / 10]);
  for (let i = 1; i < N; i++) { const a = Math.PI * i / N; path.push([-R * Math.cos(a), cz - R * Math.sin(a)]); }
  for (let i = 0; i <= 10; i++) path.push([R, cz + straight * i / 10]);
  const top = q => { const back = Math.max(0, cz - q[1]) / R; return H - (1 - Math.min(1, back * 1.4)) * 4 * IN; };   // arms 4" lower
  const M = 28, pos = [], idx = [];
  path.forEach((q, i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz);
    const nx = tz / l, nz = -tx / l, y0 = baseTop - 1 * IN, y1 = top(q), hh = y1 - y0;
    for (let k = 0; k < M; k++) {                                     // rounded-rect section: soft top, firmer bottom
      const th = 2 * Math.PI * k / M, c = Math.cos(th), s_ = Math.sin(th);
      const ex = Math.sign(c) * Math.pow(Math.abs(c), 0.55), ey = Math.sign(s_) * Math.pow(Math.abs(s_), s_ > 0 ? 0.8 : 0.35);
      const off = ex * t / 2, y = y0 + hh / 2 + ey * hh / 2;
      pos.push(q[0] + nx * off, y, q[1] + nz * off);
    }
  });
  for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < M; k++) {
    const a = i * M + k, b = i * M + (k + 1) % M, c = a + M, d = b + M; idx.push(a, c, b, b, c, d);
  }
  for (const [i, flip] of [[0, true], [path.length - 1, false]]) {     // cap the two arm fronts
    const cIdx = pos.length / 3, base = i * M; let cx = 0, cy = 0, cz2 = 0;
    for (let k = 0; k < M; k++) { cx += pos[(base + k) * 3]; cy += pos[(base + k) * 3 + 1]; cz2 += pos[(base + k) * 3 + 2]; }
    pos.push(cx / M, cy / M, cz2 / M);
    for (let k = 0; k < M; k++) { const a = base + k, b = base + (k + 1) % M; flip ? idx.push(cIdx, a, b) : idx.push(cIdx, b, a); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
  geo.computeVertexNormals();
  const uv = new Float32Array(pos.length / 3 * 2); for (let i = 0; i < pos.length / 3; i++) { uv[2 * i] = (pos[3 * i] + pos[3 * i + 2]) * 2; uv[2 * i + 1] = pos[3 * i + 1] * 2; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const roll = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: fab.map, roughness: 0.95, side: THREE.DoubleSide }));
  roll.castShadow = true; g.add(roll);
  // base: a rounded plinth the width of the chair, its back following the curve
  const bs = new THREE.Shape(); bs.moveTo(-W / 2, front + 1.5 * IN); bs.lineTo(-W / 2, cz); bs.absarc(0, cz, W / 2, Math.PI, 0, false);
  bs.lineTo(W / 2, front + 1.5 * IN); bs.lineTo(-W / 2, front + 1.5 * IN);
  const bg = new THREE.ExtrudeGeometry(bs, { depth: baseTop - legH - 2 * IN, bevelEnabled: true, bevelThickness: 1 * IN, bevelSize: 1 * IN, bevelSegments: 4, curveSegments: 40 });
  bg.rotateX(Math.PI / 2); bg.translate(0, baseTop - 1 * IN, 0);          // shape y -> +z (front), extrusion -> down
  bg.computeVertexNormals();
  const base = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ map: fab.map, roughness: 0.95, side: THREE.DoubleSide })); base.castShadow = true; g.add(base);
  put(g, rbox(2 * R - t + 1 * IN, 6 * IN, front - cz + R * 0.55, 2.8 * IN), fab, 0, baseTop + 2.5 * IN, (front + cz - R * 0.55) / 2 + 0.5 * IN);   // seat cushion
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    put(g, taperLeg(0.9 * IN, 0.6 * IN, legH), wood, sx * (W / 2 - 3.5 * IN), legH / 2, sz * (D / 2 - 4.5 * IN)).rotation.z = sx * 0.1;
  return g;
}

export default remmy;
