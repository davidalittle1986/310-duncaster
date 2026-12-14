// The mudroom lockers (owner, 14 Dec 2026: the model's run read as flat slabs with slots - rebuilt with detail).
// Five bays along the west wall (plan x 40.21-42.06, y 38.38-48.43, 7.88 ft tall), each: a recessed toe, a bench with a
// shaker drawer under the seat, an open cubby with a beadboard back, a shelf and two brass double hooks, a shaker upper
// door, a crown over the lot; full-depth dividers with face stiles between the bays. Northern Cliffs throughout (the
// mudroom cabinetry's fixed colour). World feet; returns a group (the caller scales it). Materials match the shelf
// wall's painted uppers and the island's brass so the run adds no draws once merged.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const LOCKERS = { XB: 40.21, XF: 42.06, Z0: -48.43, Z1: -38.38, H: 7.88 };

export function buildLockers(clip, paintColor) {
  const { XB, XF, Z0, Z1, H } = LOCKERS, cp = { clippingPlanes: [clip] }, N = 5;
  const paint = [], brass = [];
  const bx = (x0, x1, y0, y1, z0, z1, list = paint) => { const b = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); b.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); list.push(b); };
  const TOE = 0.33, SEAT = 1.5, SEAT_T = 0.1, SHELF = 6.0, UP1 = 7.62, DIV = 0.06, STILE = 0.12, FD = 0.06;   // heights, thicknesses
  // a shaker front facing +x at the face plane: frame proud, panel set back, brass knob or pull
  const shaker = (x, y0, y1, z0, z1, knob) => {
    const st = Math.min(0.2, (y1 - y0) * 0.22, (z1 - z0) * 0.2);
    bx(x, x + FD, y0, y0 + st, z0, z1); bx(x, x + FD, y1 - st, y1, z0, z1);
    bx(x, x + FD, y0 + st, y1 - st, z0, z0 + st); bx(x, x + FD, y0 + st, y1 - st, z1 - st, z1);
    bx(x, x + FD * 0.45, y0 + st, y1 - st, z0 + st, z1 - st);
    if (knob === 'pull') { const len = Math.min(0.5, (z1 - z0) * 0.4), c = new THREE.CylinderGeometry(0.016, 0.016, len, 10);
      c.rotateX(Math.PI / 2); c.translate(x + FD + 0.06, (y0 + y1) / 2, (z0 + z1) / 2); brass.push(c);
      for (const d of [-1, 1]) { const p = new THREE.CylinderGeometry(0.014, 0.018, 0.06, 8); p.rotateZ(Math.PI / 2); p.translate(x + FD + 0.03, (y0 + y1) / 2, (z0 + z1) / 2 + d * (len / 2 - 0.04)); brass.push(p); }
    } else if (knob) { const k = new THREE.SphereGeometry(0.04, 12, 8); k.translate(x + FD + 0.045, knob.y, knob.z); brass.push(k); }
  };
  // a double coat hook: a back plate, an arm out and up, a smaller arm below it
  const hook = (y, z) => {
    const plate = new THREE.CylinderGeometry(0.035, 0.035, 0.015, 12); plate.rotateZ(Math.PI / 2); plate.translate(XB + 0.075, y, z); brass.push(plate);
    const arm = new THREE.CylinderGeometry(0.014, 0.014, 0.24, 8); arm.rotateZ(Math.PI / 2); arm.translate(XB + 0.2, y, z); brass.push(arm);
    const up = new THREE.CylinderGeometry(0.014, 0.014, 0.09, 8); up.translate(XB + 0.31, y + 0.045, z); brass.push(up);
    const tip = new THREE.SphereGeometry(0.022, 10, 6); tip.translate(XB + 0.31, y + 0.095, z); brass.push(tip);
    const low = new THREE.CylinderGeometry(0.012, 0.012, 0.15, 8); low.rotateZ(Math.PI / 2 - 0.5); low.translate(XB + 0.15, y - 0.06, z); brass.push(low);
    const ltip = new THREE.SphereGeometry(0.018, 10, 6); ltip.translate(XB + 0.215, y - 0.1, z); brass.push(ltip);
  };

  const W = (Z1 - Z0 - DIV) / N;                                  // bay pitch
  for (let i = 0; i <= N; i++) {                                  // dividers (the ends are the end panels) with face stiles
    const z = Z0 + i * W; bx(XB, XF, TOE, H - 0.18, z, z + DIV);
    const s0 = i === 0 ? z : i === N ? z + DIV - STILE : z + DIV / 2 - STILE / 2; bx(XF - 0.005, XF + 0.02, TOE, H - 0.18, s0, s0 + STILE);
  }
  bx(XB, XF - 0.25, 0, TOE, Z0, Z1 + 0);                          // recessed toe
  for (let i = 0; i < N; i++) {
    const a = Z0 + i * W + DIV, b = a + W - DIV, m = (a + b) / 2;
    // bench: carcass front, a drawer under the seat
    bx(XF - 0.04, XF, TOE, SEAT - SEAT_T, a, b);
    shaker(XF, TOE + 0.08, SEAT - SEAT_T - 0.04, a + 0.06, b - 0.06, 'pull');
    // the cubby: beadboard back (boards with a V between), a shelf, hooks
    const nb = Math.max(4, Math.round((b - a) / 0.29)), bw = (b - a) / nb;
    for (let k = 0; k < nb; k++) bx(XB, XB + 0.035, SEAT, SHELF, a + k * bw + 0.006, a + (k + 1) * bw - 0.006);
    bx(XB, XB + 0.02, SEAT, SHELF, a, b);                          // the shadow line behind the boards
    bx(XB, XF - 0.02, SHELF, SHELF + 0.07, a, b);                  // shelf
    bx(XF - 0.04, XF + 0.01, SHELF - 0.12, SHELF + 0.07, a, b);    // its nosing / the upper's bottom rail
    hook(4.95, m - (b - a) * 0.22); hook(4.95, m + (b - a) * 0.22);
    // the upper: a carcass front and a shaker door
    bx(XF - 0.04, XF, SHELF + 0.07, UP1, a, b);
    shaker(XF, SHELF + 0.1, UP1 - 0.03, a + 0.04, b - 0.04, { y: SHELF + 0.3, z: m });
  }
  bx(XB, XF + 0.05, SEAT - SEAT_T, SEAT, Z0, Z1);                  // the bench seat, one board, eased front
  bx(XF, XF + 0.06, SEAT - SEAT_T - 0.02, SEAT, Z0, Z1);
  bx(XF - 0.02, XF + 0.02, UP1, H - 0.18, Z0, Z1);                 // frieze under the crown
  // crown: an ogee run along the front and returned down both ends to the walls
  const prof = new THREE.Shape(); prof.moveTo(0, 0); prof.lineTo(0.04, 0);
  prof.bezierCurveTo(0.12, 0.02, 0.06, 0.13, 0.15, 0.16); prof.lineTo(0.18, 0.16); prof.lineTo(0.18, 0.18); prof.lineTo(0, 0.18); prof.closePath();
  const run = len => new THREE.ExtrudeGeometry(prof, { depth: len, bevelEnabled: false, curveSegments: 6 });   // profile x = out, y = up; runs along +z
  { const e = run(Z1 - Z0 + 0.36); e.translate(XF, H - 0.18, Z0 - 0.18); paint.push(e); }                       // front
  { const L = XF - XB + 0.18, e = run(L); e.rotateY(Math.PI / 2); e.translate(XB, H - 0.18, Z0); paint.push(e); }    // south end, out to -z
  { const L = XF - XB + 0.18, e = run(L); e.rotateY(-Math.PI / 2); e.translate(XB + L, H - 0.18, Z1); paint.push(e); }  // north end, out to +z

  const g = new THREE.Group(); g.name = 'MudLockers';
  const clean = list => mergeGeometries(list.map(q => { q.deleteAttribute('uv'); const n = q.index ? q.toNonIndexed() : q; if (!n.attributes.normal) n.computeVertexNormals(); return n; }));
  const pm = new THREE.MeshStandardMaterial({ color: new THREE.Color(paintColor).multiplyScalar(0.8), roughness: 0.6, ...cp });   // as the shelf wall's uppers
  const pg = clean(paint); const mesh = new THREE.Mesh(pg, pm); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
  const bg = clean(brass); bg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(bg.attributes.position.count * 2), 2));
  g.add(new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: '#a9864a', metalness: 0.85, roughness: 0.32, envMapIntensity: 1.4, ...cp })));
  return g;
}
