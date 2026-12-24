import * as THREE from 'three';
import { mat, box, cyl, LEG, edisonOak, woodUV, IN, canvasTex, fabric, fabricMat, woodMat, solid, put, rbox, taperLeg, softBox, sheenFabric, fabricUV, spool, photoTex, shade, cloth, sew } from './common.js';

// Claremore counter stool (Pottery Barn; owner's product photos, front and three-quarter): a honey ash frame of
// rounded-square posts. Front legs run straight up to the seat; the back legs kick out a little below the seat and
// rake back above it as the back posts, with rounded tops. Two curved back rails bow downward like a smile - a
// dipped top rail and an arched lower rail - and natural paper cord is wrapped vertically round both, leaving bare
// oak by the posts. The front apron has an arched underside. An ivory linen seat pad, softly crowned, sits on the
// frame. The front footrest is low; the side and back stretchers are higher.
// About 20"W x 23.5"D x 39"H, seat 26.5".
let cordTex = null;
function cord() {                                       // vertical paper cord: rounded strands with a slight twist
  if (cordTex) return cordTex;
  cordTex = canvasTex(256, (x, n) => {
    x.fillStyle = '#bda37c'; x.fillRect(0, 0, n, n);
    const w = n / 12;
    for (let i = 0; i < 12; i++) {
      const g = x.createLinearGradient(i * w, 0, (i + 1) * w, 0);
      g.addColorStop(0, '#b39871'); g.addColorStop(0.35, '#e8d7b6'); g.addColorStop(0.62, '#dcc7a2'); g.addColorStop(1, '#a98d65');
      x.fillStyle = g; x.fillRect(i * w + 0.4, 0, w - 0.8, n);
      x.strokeStyle = 'rgba(110,88,58,0.28)'; x.lineWidth = 1;
      for (let y = (i % 3) * 4; y < n; y += 12) { x.beginPath(); x.moveTo(i * w + 1, y + 6); x.lineTo((i + 1) * w - 1, y); x.stroke(); }
    }
  });
  return cordTex;
}

function claremore(p) {
  const g = new THREE.Group(), IN2 = IN;
  const W = Math.max(p.w, 19 * IN2), D = Math.max(p.d, 21 * IN2), seatTop = Math.max(p.h, 25 * IN2), H = 39 * IN2;
  const ash = woodMat('#e6c497', 0.5);
  const linen = cloth('lr4_milo', { tone: 0.80, tint: [0.90, 0.94, 1.02], relief: 0.55 });   // 24 Dec 2026: a real linen weave, no longer blown out to white
  const cordM = new THREE.MeshStandardMaterial({ map: cord(), bumpMap: cord(), bumpScale: 1.2, color: '#ddd2c0', roughness: 0.92 });
  const L = 1.4 * IN2, r = 0.45 * IN2;                    // post section and edge radius
  const frameTop = seatTop - 2.6 * IN2;                   // the seat pad sits on the frame
  const lx = W / 2 - L / 2 - 0.4 * IN2, fz = D / 2 - L / 2 - 0.6 * IN2, bz = -D / 2 + L / 2 + 1.6 * IN2;

  // front legs, straight to just above the frame, rounded tops
  for (const s of [-1, 1]) put(g, rbox(L, frameTop + 0.6 * IN2, L, r), ash, s * lx, (frameTop + 0.6 * IN2) / 2, fz, 'y');
  // back legs: kick back 1.4" at the floor; above the frame they rake back 3.4" as the back posts
  const kick = 1.4 * IN2, lowA = Math.atan2(kick, frameTop);
  for (const s of [-1, 1]) {
    const lo = put(g, rbox(L, frameTop / Math.cos(lowA), L, r), ash, s * lx, frameTop / 2, bz - kick / 2, 'y');
    lo.rotation.x = lowA;
  }
  const backH = H - frameTop, rake = 3.4 * IN2, upA = -Math.atan2(rake, backH);
  const back = new THREE.Group(); back.position.set(0, frameTop - 0.5 * IN2, bz); back.rotation.x = upA; g.add(back);
  const postL = (backH + 0.5 * IN2) / Math.cos(upA);
  for (const s of [-1, 1]) put(back, rbox(L * 0.95, postL, L * 0.95, r), ash, s * lx, postL / 2, 0, 'y');

  // the two curved rails and the cord wrapped round them (in the back's frame: y up from the seat frame)
  const hw = lx - L / 2 + 0.2 * IN2;                     // rails run into the posts
  const cw = hw - 2.4 * IN2;                             // cord stops short of the posts
  const yTop = H - frameTop - 0.4 * IN2, yLow = 30.6 * IN2 - frameTop;   // top of top rail; bottom of lower rail (at the ends)
  const dipTop = 1.4 * IN2, dipLow = 1.2 * IN2, railH = 1.3 * IN2, railD = 0.85 * IN2;
  const bow = (x, dip) => { const u = Math.min(1, Math.abs(x) / (hw - 0.8 * IN2)); return -dip * Math.pow(1 - u * u, 1.4); };
  const band = (x0, x1, top, bot, steps = 40) => {       // a shape between two curves y = top(x) (above) and bot(x)
    const sh = new THREE.Shape(); sh.moveTo(x0, bot(x0));
    for (let i = 1; i <= steps; i++) { const x = x0 + (x1 - x0) * i / steps; sh.lineTo(x, bot(x)); }
    for (let i = steps; i >= 0; i--) { const x = x0 + (x1 - x0) * i / steps; sh.lineTo(x, top(x)); }
    return sh;
  };
  const ext = (sh, d) => { const e = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelThickness: 0.12 * IN2,
    bevelSize: 0.12 * IN2, bevelSegments: 2, curveSegments: 4 }); e.translate(0, 0, -d / 2); return e; };
  const topRail = ext(band(-hw, hw, x => yTop + bow(x, dipTop), x => yTop - railH + bow(x, dipTop)), railD);
  const lowRail = ext(band(-hw, hw, x => yLow + railH + bow(x, dipLow), x => yLow + bow(x, dipLow)), railD);
  put(back, topRail, ash, 0, 0, 0, 'x'); put(back, lowRail, ash, 0, 0, 0, 'x');
  const panel = ext(band(-cw, cw, x => yTop + 0.08 * IN2 + bow(x, dipTop), x => yLow - 0.08 * IN2 + bow(x, dipLow)), railD + 0.35 * IN2);
  const P = panel.attributes.position, uv = panel.attributes.uv;    // cord runs vertically: u across, 4 strands per inch
  for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i) / (3 * IN2), P.getY(i) / (3 * IN2));
  put(back, panel, cordM, 0, 0, 0);

  // seat frame: arched front apron, straight side and back rails
  const apH = 2.4 * IN2, aw = lx - L / 2 + 0.2 * IN2;
  const apron = ext(band(-aw, aw, () => frameTop, x => frameTop - apH + 0.9 * IN2 * Math.pow(Math.max(0, 1 - (x / (aw - 0.6 * IN2)) ** 2), 1.2)), 0.9 * IN2);
  put(g, apron, ash, 0, 0, fz, 'x');
  for (const s of [-1, 1]) put(g, rbox(0.9 * IN2, 2.2 * IN2, fz - bz, 0.2 * IN2), ash, s * lx, frameTop - 1.1 * IN2, (fz + bz) / 2, 'z');
  put(g, rbox(2 * lx, 2.2 * IN2, 0.9 * IN2, 0.2 * IN2), ash, 0, frameTop - 1.1 * IN2, bz, 'x');

  // stretchers: a low front footrest, the sides and back higher
  const st = 1.0 * IN2, foot = 7.2 * IN2, high = 10.6 * IN2;
  put(g, rbox(2 * lx, st * 1.1, st, 0.3 * IN2), ash, 0, foot, fz, 'x');
  for (const s of [-1, 1]) put(g, rbox(st * 0.9, st, fz - bz + kick * (1 - high / frameTop), 0.3 * IN2), ash, s * lx, high, (fz + bz) / 2 - kick * (1 - high / frameTop) / 2, 'z');
  put(g, rbox(2 * lx, st, st * 0.9, 0.3 * IN2), ash, 0, high, bz - kick * (1 - high / frameTop), 'x');

  // ivory linen seat pad, softly crowned, a little proud of the frame all round
  const pad = softBox(2 * lx + L + 0.5 * IN2, 2.6 * IN2, fz - bz + L + 0.6 * IN2, 0.9 * IN2, 0.45 * IN2, 0.15 * IN2, 0.1 * IN2);
  put(g, sew(pad, 8), linen, 0, frameTop + 1.3 * IN2, (fz + bz) / 2 + 0.2 * IN2);
  return g;
}

export default claremore;
