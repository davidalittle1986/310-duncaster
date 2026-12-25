import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { IN, woodUV, canvasTex } from './common.js';
import { buildConsoleDecor } from '../shelfdecor.js';

// Lipton 2-drawer console table (Good Bones Furniture), 54" W x 33" H x 14" D, modelled from the maker's photos
// (owner, 13 Dec 2026): a wood top over a shallow apron with two bookmatched cerejeira drawer fronts and round brass
// ring pulls; square corner posts with stopped flutes; a lower display shelf on a gadrooned (reeded) band with square
// corner blocks; round, fluted, tapered feet below. Built in feet and merged to one draw per material.
let T = null;
function textures() {
  if (T) return T;
  const grain = (x, n, base, dark, light, wav = 3) => {                 // straight cerejeira grain running along u
    x.fillStyle = base; x.fillRect(0, 0, n, n);
    for (let i = 0; i < 160; i++) { const y = Math.random() * n, dk = Math.random() < 0.55;
      x.strokeStyle = dk ? dark : light; x.globalAlpha = 0.12 + Math.random() * 0.3; x.lineWidth = 0.5 + Math.random() * 2.6;
      x.beginPath(); x.moveTo(0, y); for (let t = 0; t <= n; t += 8) x.lineTo(t, y + Math.sin(t / 55 + i) * wav + Math.sin(t / 13 + i * 3) * 0.6); x.stroke(); }
    x.globalAlpha = 1;
  };
  const straight = canvasTex(512, (x, n) => grain(x, n, '#94582a', '#5e3012', '#c48a4c'));
  // bookmatched crotch figure: flames fanning up and out from a point low on the inner edge of each drawer
  const figure = canvasTex(1024, (x, n) => {
    const h = n / 4;                                                    // a 4:1 strip (one drawer front) in a square canvas
    x.fillStyle = '#8a4f20'; x.fillRect(0, 0, n, n);
    const ox = n * 1.02, oy = h * 1.25;
    x.filter = 'blur(2px)';
    for (let i = 0; i < 700; i++) {
      const a = Math.PI * (0.52 + Math.random() * 0.46), len = n * (0.4 + Math.random() * 0.8), dk = Math.random() < 0.5;
      x.strokeStyle = dk ? 'rgba(60,32,14,1)' : 'rgba(196,144,88,1)'; x.globalAlpha = 0.07 + Math.random() * 0.16;
      x.lineWidth = 2 + Math.random() * 9; x.beginPath(); x.moveTo(ox, oy);
      const bend = (Math.random() - 0.5) * 0.5;
      for (let s = 0; s <= 1.0001; s += 0.04) { const aa = a + bend * s * s; x.lineTo(ox + Math.cos(aa) * len * s, oy - Math.sin(aa) * len * s * 0.55 + Math.sin(s * 9 + i * 0.7) * 7 * s); }
      x.stroke();
    }
    x.filter = 'none';
    const g = x.createRadialGradient(ox, oy, 0, ox, oy, n * 0.9);       // the warm glow of the crotch
    g.addColorStop(0, 'rgba(240,180,105,0.3)'); g.addColorStop(0.45, 'rgba(160,95,40,0)'); g.addColorStop(1, 'rgba(50,24,8,0.35)');
    x.globalAlpha = 1; x.fillStyle = g; x.fillRect(0, 0, n, h);
  });
  figure.wrapS = figure.wrapT = THREE.ClampToEdgeWrapping;
  straight.repeat.set(1, 1);
  return (T = { straight, figure });
}

function lipton(p) {
  const W = p.w, D = p.d, H = p.h, tx = textures();
  const wood = new THREE.MeshStandardMaterial({ map: tx.straight, color: '#94a08c', roughness: 0.42, metalness: 0 });
  const flute = new THREE.MeshStandardMaterial({ map: tx.straight, color: '#666e5e', roughness: 0.6 });         // shadowed channels
  const front = new THREE.MeshStandardMaterial({ map: tx.figure, color: '#9c9c88', roughness: 0.32 });
  const brass = new THREE.MeshStandardMaterial({ color: '#d0a54c', metalness: 1, roughness: 0.28, envMapIntensity: 1.3 });
  const dark = new THREE.MeshStandardMaterial({ color: '#24160c', roughness: 0.9 });                              // drawer reveals
  const parts = new Map(), add = (geo, m, x, y, z, along) => {
    if (along) woodUV(geo, along); geo.translate(x, y, z);
    for (const k of Object.keys(geo.attributes)) if (!/^(position|normal|uv)$/.test(k)) geo.deleteAttribute(k);
    const q = geo.index ? geo.toNonIndexed() : geo; (parts.get(m) || parts.set(m, []).get(m)).push(q); return q;
  };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);

  // ── proportions (inches → feet) ──
  const topT = 1.1 * IN, over = 0.6 * IN, post = 1.7 * IN;
  const apronB = H - topT - 6.4 * IN;                                   // apron bottom
  const shelfTop = 9.2 * IN, shelfT = 0.95 * IN, bandH = 2.4 * IN, bandB = shelfTop - shelfT - bandH;
  const blk = 2.05 * IN;                                                // corner block at the shelf
  const px = W / 2 - over - post / 2, pz = D / 2 - over - post / 2;    // post centres
  const ix = W / 2 - over, iz = D / 2 - over;                           // carcass faces

  // top: a slab with a softened, slightly undercut edge
  add(B(W, topT * 0.7, D), wood, 0, H - topT * 0.35, 0, 'x');
  add(B(W - 0.25 * IN, topT * 0.3, D - 0.25 * IN), wood, 0, H - topT * 0.85, 0, 'x');
  add(B(W - over * 1.4, 0.35 * IN, D - over * 1.4), wood, 0, H - topT - 0.17 * IN, 0, 'x');      // a small step under the top

  // corner posts (top of apron down to the shelf block) with two stopped flutes on each outer face
  const postH = H - topT - (shelfTop + 0.0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    add(B(post, postH, post), wood, sx * px, shelfTop + postH / 2, sz * pz, 'y');
    const fl = postH - 3.2 * IN - (H - topT - apronB), fy = shelfTop + 1.6 * IN + fl / 2;
    for (const o of [-0.38, 0.38]) {
      add(B(0.16 * IN, fl, 0.05 * IN), flute, sx * px + o * IN, fy, sz * (pz + post / 2), null);   // front / back face
      add(B(0.05 * IN, fl, 0.16 * IN), flute, sx * (px + post / 2), fy, sz * pz + o * IN, null);   // side face
    }
    // apron-height flutes on the post fronts beside the drawers
    for (const o of [-0.38, 0.38]) add(B(0.16 * IN, (H - topT - apronB) - 1.2 * IN, 0.05 * IN), flute, sx * px + o * IN, apronB + (H - topT - apronB) / 2, sz * (pz + post / 2), null);
  }

  // apron: back and sides, a bottom rail under the drawers and a centre muntin between them
  const aH = H - topT - apronB, aY = apronB + aH / 2;
  add(B(2 * px, aH, 0.75 * IN), wood, 0, aY, -pz, 'x');
  for (const sx of [-1, 1]) add(B(0.75 * IN, aH, 2 * pz), wood, sx * (ix - 0.375 * IN), aY, 0, 'x');
  add(B(2 * px, 0.7 * IN, 0.8 * IN), wood, 0, apronB + 0.35 * IN, iz - 0.4 * IN, 'x');
  add(B(2 * px, 0.45 * IN, 0.8 * IN), wood, 0, H - topT - 0.225 * IN, iz - 0.4 * IN, 'x');
  add(B(0.8 * IN, aH, 0.8 * IN), wood, 0, aY, iz - 0.4 * IN, 'y');
  // the drawer opening's shadow, then the two drawer fronts (proud by a hair, a thin dark reveal all round)
  const dW = px - post / 2 - 0.4 * IN - 0.12 * IN, dH = aH - 0.7 * IN - 0.45 * IN - 0.2 * IN, dY = apronB + 0.7 * IN + 0.1 * IN + dH / 2;
  add(B(2 * px - post, dH + 0.18 * IN, 0.2 * IN), dark, 0, dY, iz - 0.75 * IN, null);
  for (const s of [-1, 1]) {
    const dx = s * (0.4 * IN + 0.06 * IN + dW / 2);
    const g = add(B(dW, dH, 0.75 * IN), front, dx, dY, iz - 0.3 * IN, null);
    // map the figure strip onto the face, mirrored on the right drawer so the two book-match at the centre
    const P = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < P.count; i++) { let u = (P.getX(i) - (dx - dW / 2)) / dW; if (s > 0) u = 1 - u;
      uv.setXY(i, u, 1 - 0.25 + ((P.getY(i) - (dY - dH / 2)) / dH) * 0.25); }
    // ring pull: a beaded rosette backplate, a raised boss and a hanging ring
    const cz = iz - 0.3 * IN + 0.375 * IN;
    const rose = new THREE.LatheGeometry([[0.001, 0], [0.62, 0], [0.64, 0.05], [0.58, 0.09], [0.52, 0.1], [0.5, 0.16], [0.42, 0.2], [0.36, 0.17],
      [0.3, 0.2], [0.22, 0.28], [0.12, 0.33], [0.001, 0.34]].map(([r, h]) => new THREE.Vector2(r * 1.75 * IN, h * 1.2 * IN)), 48);
    rose.rotateX(Math.PI / 2); add(rose, brass, dx, dY + 0.1 * IN, cz, null);
    const ring = new THREE.TorusGeometry(0.78 * IN, 0.1 * IN, 12, 48); add(ring, brass, dx, dY - 0.1 * IN, cz + 0.4 * IN, null);
    const bail = new THREE.TorusGeometry(0.12 * IN, 0.04 * IN, 6, 16); bail.rotateY(Math.PI / 2); add(bail, brass, dx, dY + 0.7 * IN, cz + 0.36 * IN, null);
  }

  // lower shelf: a slab between the posts, on a gadrooned band front and sides, with square corner blocks
  add(B(2 * ix - 0.2 * IN, shelfT, 2 * iz - 0.2 * IN), wood, 0, shelfTop - shelfT / 2, 0, 'x');
  add(B(2 * ix - 0.6 * IN, bandH, 2 * iz - 0.6 * IN), wood, 0, bandB + bandH / 2, 0, 'x');          // the band's core
  const reeds = [], pitch = 0.62 * IN, rr = 0.3 * IN;
  const reedRun = (len, along, place) => { const n = Math.floor(len / pitch);
    for (let i = 0; i < n; i++) { const c = new THREE.CapsuleGeometry(rr, bandH - 2 * rr - 0.3 * IN, 3, 8); c.scale(1, 1, 0.55);
      const t = -len / 2 + (i + 0.5) * (len / n); place(c, t); reeds.push(c); } };
  const runX = 2 * (px - blk / 2), runZ = 2 * (pz - blk / 2);
  reedRun(runX, 'x', (c, t) => c.translate(t, bandB + bandH / 2, iz - 0.3 * IN));
  for (const sx of [-1, 1]) reedRun(runZ, 'z', (c, t) => { c.rotateY(Math.PI / 2); c.translate(sx * (ix - 0.3 * IN), bandB + bandH / 2, t); });
  add(mergeGeometries(reeds.map(r => { r.deleteAttribute('uv'); r.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(r.attributes.position.count * 2), 2)); return r.toNonIndexed(); })), wood, 0, 0, 0, 'y');
  add(B(2 * ix - 0.4 * IN, 0.3 * IN, 2 * iz - 0.4 * IN), wood, 0, bandB + 0.15 * IN, 0, 'x');       // thin fillet under the reeds
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    add(B(blk, shelfTop - bandB, blk), wood, sx * px, bandB + (shelfTop - bandB) / 2, sz * pz, 'y');
    add(B(blk * 0.5, (shelfTop - bandB) * 0.45, 0.04 * IN), flute, sx * px, bandB + (shelfTop - bandB) / 2, sz * (pz + blk / 2), null);  // sunk panel
    add(B(0.04 * IN, (shelfTop - bandB) * 0.45, blk * 0.5), flute, sx * (px + blk / 2), bandB + (shelfTop - bandB) / 2, sz * pz, null);
    // the turned foot: a collar, a fluted taper and a small cap
    const footH = bandB, prof = [[0.001, 0], [0.42, 0], [0.48, 0.25], [0.44, 0.55], [0.48, 0.75], [0.47, 0.9], [0.62, 1.0], [0.66, 1.25], [0.58, 1.45],
      [0.78, footH / IN - 0.55], [0.86, footH / IN - 0.42], [0.86, footH / IN - 0.2], [0.78, footH / IN], [0.001, footH / IN]];
    const foot = new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r * IN, h * IN)), 48);
    const P = foot.attributes.position;                                                               // 12 flutes on the taper
    for (let i = 0; i < P.count; i++) { const y = P.getY(i) / IN; if (y < 1.5 || y > footH / IN - 0.6) continue;
      const a = Math.atan2(P.getZ(i), P.getX(i)), k = 1 - 0.09 * Math.pow(Math.max(0, Math.cos(a * 12)), 2);
      P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); }
    foot.computeVertexNormals(); add(foot, wood, sx * px, 0, sz * pz, 'y');
  }

  const g = new THREE.Group();
  for (const [m, geos] of parts) { const mesh = new THREE.Mesh(mergeGeometries(geos), m); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); }
  g.add(buildConsoleDecor(W, H, shelfTop));                // owner, 24 Dec 2026: dressed like the living room's shelves
  return g;
}

export default lipton;
