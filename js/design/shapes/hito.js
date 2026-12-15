import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mat, box, cyl, LEG, edisonOak, woodUV, IN, canvasTex, fabric, fabricMat, woodMat, solid, put, rbox, taperLeg, softBox, sheenFabric, fabricUV, spool, photoTex, shade } from './common.js';

// Four Hands Hito dining chair, Villa Olive (owner's six, dining room): solid parawood frame - square posts, the back
// legs running up as the back's stiles with a slight rake, a deep seat rail and a rear stretcher - with an olive
// performance-linen seat cushion and back panel whose fabric folds over the top.  33.5" h x 21.25" w x 24.5" d.
let oliveTex = null;
function oliveLinen() {
  if (oliveTex) return oliveTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#938665'; x.fillRect(0, 0, 128, 128);                      // Villa Olive (sampled from the product photos)
  for (let i = 0; i < 128; i += 2) {                                        // fine slub weave
    x.fillStyle = `rgba(${i % 4 ? '60,58,44' : '160,152,128'},0.10)`; x.fillRect(0, i, 128, 1);
    x.fillStyle = `rgba(${i % 6 ? '70,66,50' : '150,144,120'},0.08)`; x.fillRect(i, 0, 1, 128);
  }
  for (let k = 0; k < 500; k++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '55,52,40' : '170,162,138'},0.18)`;
    x.fillRect(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 4, 1); }
  oliveTex = new THREE.CanvasTexture(c); oliveTex.wrapS = oliveTex.wrapT = THREE.RepeatWrapping; oliveTex.repeat.set(3, 3);
  oliveTex.colorSpace = THREE.SRGBColorSpace;
  return oliveTex;
}
// owner, 13 Dec 2026: the seat re-covered in a textured fabric - a small woven diamond (matelassé-like) pattern with a
// bump map so it reads as texture; the back panel stays Villa Olive. owner, 14 Dec 2026: beige, not royal blue
let seatTex = null;
function textSeat() {
  if (seatTex) return seatTex;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  const b = document.createElement('canvas'); b.width = b.height = S; const y = b.getContext('2d');
  x.fillStyle = '#c9b89a'; x.fillRect(0, 0, S, S); y.fillStyle = '#808080'; y.fillRect(0, 0, S, S);
  const P = 32;                                                              // 8 diamonds across the tile
  for (let j = -1; j <= S / P; j++) for (let i = -1; i <= S / P; i++) {
    const cx = i * P + (j % 2 ? P / 2 : 0), cy = j * P / 2 * 1.0 + P / 2;
    const dia = (ctx, f) => { ctx.beginPath(); ctx.moveTo(cx, cy - P / 2 + 2); ctx.lineTo(cx + P / 2 - 2, cy); ctx.lineTo(cx, cy + P / 2 - 2); ctx.lineTo(cx - P / 2 + 2, cy); ctx.closePath(); ctx.fillStyle = f; ctx.fill(); };
    dia(x, 'rgba(226,214,192,0.55)'); dia(y, '#b4b4b4');                     // raised quilted diamonds, lighter on top
    x.fillStyle = 'rgba(122,104,78,0.5)'; x.fillRect(cx - 1, cy - 1, 2, 2);   // tack point
  }
  for (let k = 0; k < S; k += 2) {                                          // fine weave
    x.fillStyle = `rgba(${k % 4 ? '120,104,80' : '232,222,200'},0.12)`; x.fillRect(0, k, S, 1);
    x.fillStyle = `rgba(${k % 6 ? '128,112,86' : '226,214,190'},0.10)`; x.fillRect(k, 0, 1, S);
  }
  const mk = cv => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); return t; };
  seatTex = { map: mk(c), bump: mk(b) }; seatTex.map.colorSpace = THREE.SRGBColorSpace;
  return seatTex;
}
function hito() {
  const g = new THREE.Group(), IN = 1 / 12, W = 21.25 * IN, D = 24.5 * IN, H = 33.5 * IN;
  const wood = mat('#b8956a', { roughness: 0.62 });
  const fab = new THREE.MeshStandardMaterial({ map: oliveLinen(), color: '#ffffff', roughness: 0.95 });
  const post = 1.6 * IN, zf = D / 2 - post / 2 - 0.5 * IN, zb = -D / 2 + post / 2 + 1.0 * IN, rail = 3 * IN, zr = 15 * IN;
  const rbox = (w, h, d, x, y, z, m, r = 0.06, rx = 0) => { const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), m);
    mesh.position.set(x, y, z); mesh.rotation.x = rx; g.add(mesh); return mesh; };
  for (const sx of [-1, 1]) {
    const x = sx * (W / 2 - post / 2);
    rbox(post, zr + rail, post, x, (zr + rail) / 2, zf, wood, 0.01);                         // front legs, to the seat rail
    const lean = 0.10, hb = H - 0.4 * IN, back = rbox(post, hb, post, x, hb / 2, zb - lean / 2, wood, 0.01, -Math.atan2(lean, hb));
    rbox(post * 0.75, rail, D - 2 * post, x, zr + rail / 2, (zf + zb) / 2, wood, 0.008);       // side seat rails
  }
  rbox(W - 2 * post, rail, post * 0.75, 0, zr + rail / 2, zf, wood, 0.008);                    // front seat rail
  rbox(W - 2 * post, rail * 0.8, post * 0.75, 0, zr + rail / 2, zb, wood, 0.008);              // back seat rail
  rbox(W - 2 * post, 1.4 * IN, 1.1 * IN, 0, 6.5 * IN, zb, wood, 0.006);                         // rear stretcher
  // seat cushion: sits on the rails, a touch proud at the front and sides, fabric rolled over the edges
  const rs = textSeat(), seatFab = new THREE.MeshStandardMaterial({ map: rs.map, bumpMap: rs.bump, bumpScale: 2.2, color: '#ffffff', roughness: 0.9 });
  rbox(W - 0.6 * IN, 2.6 * IN, D - 2.6 * IN, 0, 20 * IN - 1.3 * IN, 0.3 * IN, seatFab, 0.09);
  // back panel between the stiles, reclined with them, its fabric folding over the top rail to the rear
  const bh = 12 * IN, by = 26.5 * IN, bz = zb - 0.06 + 1.2 * IN, tilt = -Math.atan2(0.10, H);
  rbox(W - 2 * post - 0.3 * IN, bh, 2.0 * IN, 0, by, bz, fab, 0.07, tilt);
  rbox(W - 2 * post - 0.3 * IN, 2.5 * IN, 1.0 * IN, 0, by + bh / 2 - 1.6 * IN, bz - 1.6 * IN, fab, 0.04, tilt);   // fold to the back
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

export default hito;
