import * as THREE from 'three';
import { IN, canvasTex, fabricUV } from './common.js';

// Baldwin leather barrel back dining chair (Pottery Barn; owner, 14 Dec 2026, for the dining nook, in Statesville
// Pebble). Fully upholstered: a horseshoe shell - round across the back, straight down the sides - whose top falls
// from 32" at the back to 24" where the arms end 20" back from the rear, with a full roll over the top and a welt
// along its outside edge; a tight seat with a welted front edge on a skirted base that runs to within an inch of the
// floor on small dark glides. Pebble is a warm putty-greige pull-up leather: soft lighter wear patches and a fine grain.
// 24.5"W x 25"D x 32"H; seat 19.5"H, 19.5"W x 18.5"D inside.
let leatherT = null;
function leather() {
  if (leatherT) return leatherT;
  const map = canvasTex(512, (x, n) => {
    x.fillStyle = '#a99a7e'; x.fillRect(0, 0, n, n);
    for (let k = 0; k < 70; k++) {                      // pull-up: soft lighter and darker clouds
      const r = 70 + Math.random() * 120, cx = Math.random() * n, cy = Math.random() * n, lite = Math.random() < 0.6;
      const gr = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      gr.addColorStop(0, lite ? 'rgba(222,212,190,0.04)' : 'rgba(120,104,80,0.03)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gr; x.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    }
    for (let k = 0; k < 90; k++) {                      // fine creases and scuffs
      x.strokeStyle = `rgba(${Math.random() < 0.5 ? '228,218,198' : '110,96,74'},${0.12 + Math.random() * 0.12})`; x.lineWidth = 0.7;
      x.beginPath(); let px = Math.random() * n, py = Math.random() * n; x.moveTo(px, py);
      for (let s = 0; s < 4; s++) { px += (Math.random() - 0.5) * 30; py += (Math.random() - 0.5) * 30; x.lineTo(px, py); } x.stroke();
    }
    const d = x.getImageData(0, 0, n, n);              // grain
    for (let i = 0; i < d.data.length; i += 4) { const v = (Math.random() - 0.5) * 10; d.data[i] += v; d.data[i + 1] += v; d.data[i + 2] += v; }
    x.putImageData(d, 0, 0);
  });
  const bump = canvasTex(256, (x, n) => {               // pebble grain for the bump: small irregular cells
    x.fillStyle = '#808080'; x.fillRect(0, 0, n, n);
    for (let k = 0; k < 2600; k++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},0.16)`;
      x.beginPath(); x.arc(Math.random() * n, Math.random() * n, 1 + Math.random() * 2.2, 0, 7); x.fill(); }
  });
  bump.colorSpace = THREE.NoColorSpace; bump.repeat.set(3, 3);
  leatherT = new THREE.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 0.6, roughness: 0.58, clearcoat: 0.08,
    clearcoatRoughness: 0.5, sheen: 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color('#efe6d4') });
  return leatherT;
}

function baldwin() {
  const g = new THREE.Group(), W = 24.5 * IN, D = 25 * IN, R = W / 2, t = 2.6 * IN;
  const zF = D / 2, zB = -D / 2, zc = zB + R, zArm = zB + 20 * IN, seat = 19.5 * IN, yb = 1.1 * IN;
  const lea = leather(), add = (geo, m = lea) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; g.add(o); return o; };

  // the shell's centre line in plan, from the left side's front round the back to the right side's front: point, outward
  // normal, height of the top. The sides run the full depth so the chair's flank is one piece; across the back the top
  // stays near full height, falls away down the arms to 24" at their ends, then rolls down to the seat's level
  const zEnd = zF - t / 2, rc = R - t / 2, Ls = zEnd - zc, La = Math.PI * rc, Ltot = 2 * Ls + La, line = [];
  const N = 140, hs = seat + 0.4 * IN, armD = Ltot / 2 - (zEnd - zArm);
  for (let i = 0; i <= N; i++) {
    const s = Ltot * i / N; let x, z, nx, nz;
    if (s < Ls) { x = -rc; z = zEnd - s; nx = -1; nz = 0; }
    else if (s < Ls + La) { const a = Math.PI + (s - Ls) / rc; x = rc * Math.cos(a); z = zc + rc * Math.sin(a); nx = Math.cos(a); nz = Math.sin(a); }
    else { x = rc; z = zc + (s - Ls - La); nx = 1; nz = 0; }
    let h;
    if (z > zArm) { const f = Math.min(1, (z - zArm) / (2.5 * IN)); h = hs + (24 * IN - hs) * Math.cos(f * Math.PI / 2); }
    else { const d = Math.min(1, Math.abs(s - Ltot / 2) / armD); h = 24 * IN + 8 * IN * Math.pow(Math.cos(d * Math.PI / 2), 1.5); }
    line.push({ x, z, nx, nz, h, s });
  }
  // the cross-section: outside face from the base up, a full roll over the top, inside face down into the seat
  const prof = h => { const p = [[t / 2, yb], [t / 2, seat - 2 * IN]];
    for (let k = 0; k <= 12; k++) { const a = Math.PI * k / 12; p.push([Math.cos(a) * t / 2, h - t / 2 + Math.sin(a) * t / 2 * 1.05]); }
    p.push([-t / 2, seat - 3 * IN]); return p; };
  // rounded front ends: a few stations past each end, the section narrowing on a quarter circle
  const capAt = (e, ks) => ks.map(k => { const a = Math.PI / 2 * k / 6; return { ...e, w: Math.cos(a), dz: Math.sin(a) * t / 2 }; });
  const stations = [...capAt(line[0], [6, 5, 4, 3, 2, 1]), ...line.map(l => ({ ...l, w: 1, dz: 0 })), ...capAt(line[N], [1, 2, 3, 4, 5, 6])];
  const M = prof(32 * IN).length, pos = [], idx = [];
  for (const st of stations) for (const [n, y] of prof(st.h)) {
    const nn = n * Math.max(0.02, st.w), yy = st.w < 1 ? Math.min(y, st.h - t / 2 + Math.sqrt(Math.max(0, (t / 2) ** 2 * st.w * st.w - nn * nn)) * 1.05) : y;
    pos.push(st.x + st.nx * nn, yy, st.z + st.nz * nn + st.dz);
  }
  for (let i = 0; i < stations.length - 1; i++) for (let j = 0; j < M - 1; j++) {
    const a = i * M + j, b = a + M; idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const shell = new THREE.BufferGeometry(); shell.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); shell.setIndex(idx);
  shell.computeVertexNormals(); fabricUV(shell, 0.8); add(shell);

  // welt along the outside top edge, round the back, down the arms and on to the front
  const weltPts = line.map(l => new THREE.Vector3(l.x + l.nx * t * 0.36, l.h - t * 0.17, l.z + l.nz * t * 0.36));
  const welt = r => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(weltPts), 200, r, 8);
  add(fabricUV(welt(0.16 * IN), 1));

  // the base below the seat, between the sides: its front a flat skirt to an inch off the floor
  const bs = new THREE.Shape(), cr = 0.5 * IN, by = seat - 3.6 * IN, Rb = R - t + 0.25 * IN;
  bs.moveTo(-Rb, -zc); bs.lineTo(-Rb, -(zF - cr)); bs.quadraticCurveTo(-Rb, -zF, -Rb + cr, -zF); bs.lineTo(Rb - cr, -zF);
  bs.quadraticCurveTo(Rb, -zF, Rb, -(zF - cr)); bs.lineTo(Rb, -zc); bs.closePath();
  const base = new THREE.ExtrudeGeometry(bs, { depth: by - yb - 0.6 * IN, bevelEnabled: true, bevelThickness: 0.3 * IN, bevelSize: 0.3 * IN, bevelSegments: 3, curveSegments: 10 });
  base.rotateX(-Math.PI / 2); base.translate(0, yb + 0.3 * IN, -0.3 * IN); add(fabricUV(base, 0.8));
  // the seat: a tight cushion filling the horseshoe, crowned a little, its front edge welted
  const ri = R - t + 0.15 * IN, ss = new THREE.Shape();
  const zs = zF - 0.75 * IN;                            // the bevel brings the front out flush with the base
  ss.moveTo(-ri, -zc); ss.lineTo(-ri, -(zs - 1.6 * IN)); ss.quadraticCurveTo(-ri, -zs, -ri + 1.6 * IN, -zs);
  ss.lineTo(ri - 1.6 * IN, -zs); ss.quadraticCurveTo(ri, -zs, ri, -(zs - 1.6 * IN)); ss.lineTo(ri, -zc);
  ss.absarc(0, -zc, ri, 0, Math.PI, false);
  const cush = new THREE.ExtrudeGeometry(ss, { depth: 2.4 * IN, bevelEnabled: true, bevelThickness: 0.75 * IN, bevelSize: 0.7 * IN, bevelSegments: 5, curveSegments: 24 });
  cush.rotateX(-Math.PI / 2); cush.translate(0, by + 0.75 * IN, 0);
  { const P = cush.attributes.position;                 // crown: the middle of the seat a little fuller
    for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y > by + 2.5 * IN) { const u = P.getX(i) / ri, v = (P.getZ(i) - (zF + zc) / 2) / (zF - zc);
      P.setY(i, y + 0.35 * IN * Math.max(0, 1 - u * u) * Math.max(0, 1 - 4 * v * v)); } } cush.computeVertexNormals(); }
  add(fabricUV(cush, 0.8));
  const fw = [];                                        // front welt: along the seat's front edge, round its corners
  for (let i = 0; i <= 40; i++) { const u = -1 + 2 * i / 40, x = u * (ri - 0.2 * IN), bend = Math.max(0, Math.abs(u) - 0.86) / 0.14;
    fw.push(new THREE.Vector3(x, seat - 0.25 * IN, zF + 0.12 * IN - 1.2 * IN * bend * bend)); }
  add(fabricUV(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fw), 60, 0.16 * IN, 8), 1));
  // glides
  const gm = new THREE.MeshStandardMaterial({ color: '#2b2622', roughness: 0.5 });
  for (const [x, z] of [[-R + 1.5 * IN, zF - 1.5 * IN], [R - 1.5 * IN, zF - 1.5 * IN], [-R + 2 * IN, zB + 4 * IN], [R - 2 * IN, zB + 4 * IN]]) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.55 * IN, 0.6 * IN, yb + 0.3 * IN, 12), gm); c.position.set(x, (yb + 0.3 * IN) / 2, z); g.add(c);
  }
  return g;
}

export default baldwin;
