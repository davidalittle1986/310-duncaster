// The kitchen island base as built (owner's site photos IMG_0502-0518, 14 Dec 2026), in world feet.
// Rift white oak in a soft greige stain, furniture-style: inset doors and drawers in a face frame, each panel framed
// by an applied rounded moulding with darker glaze in its profile, reeded top drawers, a moulded plinth on the
// seating side and ends, a recessed toe with ogee bracket feet on the working side.
// Owner's second set of site photos (14 Dec 2026, afternoon):
//   working side (faces the range, +x), south to north: reeded drawer over two drawers | sink-base door pair (full
//     height, centred on the range) | dishwasher panel | a narrow stack of three drawers
//   seating side (-x): full-height raised panels on a moulded plinth, under a 16.5 in overhang
//   south end: a reeded drawer over a pair of doors, under a 16.5 in overhang (owner: both overhangs 16.5 in, base
//     cabinet face to stone edge)
//   north end: runs the full width of the top - a short wing fills the seating overhang there - with a reeded drawer
//     across it over a pair of wide doors; the wing shows a raised panel to the seating side and to the knee space
// The stone top, sink wall and stools stay the model's. Everything merges to a handful of draws.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roundRect, basin, mainFaucet, roFaucet, soapDispenser, airGap } from './sinks.js';

// owner, 14 Dec 2026 (site photo): the island was set 52 in off the range wall's base cabinets (front at x 31.19),
// 11.4 in further than the drawings - the whole island moves that much toward the seating side
export const ISLAND_DX = (31.19 - 52 / 12) - 27.81;
const OH = 16.5 / 12;                                   // the overhangs, seating side and south end
const TX1 = 27.98 + ISLAND_DX, TZ0 = -34.69, TZ1 = -23.70;  // the stone: working edge, south and north ends (the model's)
const X0 = 24.14 + ISLAND_DX, X1 = 27.81 + ISLAND_DX, ZS = TZ0 + OH, ZN = -23.87, TOP = 2.92;   // base footprint and the stone's underside
const TX0 = X0 - OH;                                     // the stone's seating edge
const WX0 = TX0 + (TZ1 - ZN), WL = 1.5;                  // the north wing: out to within the top's edge reveal, 18 in long
export const ISLAND_ZS_PLAN = -ZS;
const RANGE_Z = -28.90;   // the 60 in range's centre line (ground.json: plan y 26.40-31.40)
const PL = 0.36, OPEN0 = 0.46, OPEN1 = 2.80, ST = 0.125, GAP = 0.012;  // plinth height, openings, stile width, reveal

export function buildIsland(clip, { oakMap, stoneMap } = {}) {
  const g = new THREE.Group(); g.name = 'KitchenIsland';
  const cp = { clippingPlanes: [clip] };
  const oakTex = oakMap || fallbackOak();
  const parts = { oak: [], oakDark: [], glaze: [], reed: [], brass: [], shadow: [], stone: [], sink: [], nickel: [], dark: [] };
  let sinkSpan = null;

  // ---- a face of the island: local u along it, v up, w out of it ------------------------------------------------
  const face = (cx, cz, nx, nz, L) => {
    const n = new THREE.Vector3(nx, 0, nz), up = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3().crossVectors(up, n);
    const o = new THREE.Vector3(cx, 0, cz).addScaledVector(a, -L / 2);
    const m = new THREE.Matrix4().makeBasis(a, up, n).setPosition(o);
    return { L, put: (geo, list) => { geo.applyMatrix4(m); list.push(geo); } };
  };
  const box = (u0, u1, v0, v1, w0, w1) => { const b = new THREE.BoxGeometry(u1 - u0, v1 - v0, w1 - w0); b.translate((u0 + u1) / 2, (v0 + v1) / 2, (w0 + w1) / 2); return b; };
  // a rectangular ring (frame or moulding) with rounded front edges
  const ring = (u0, u1, v0, v1, wid, depth, bevel, w0) => {
    const s = new THREE.Shape(); s.moveTo(u0, v0); s.lineTo(u1, v0); s.lineTo(u1, v1); s.lineTo(u0, v1); s.closePath();
    const h = new THREE.Path(); h.moveTo(u0 + wid, v0 + wid); h.lineTo(u0 + wid, v1 - wid); h.lineTo(u1 - wid, v1 - wid); h.lineTo(u1 - wid, v0 + wid); h.closePath();
    s.holes.push(h);
    const e = new THREE.ExtrudeGeometry(s, { depth: depth - bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: Math.min(bevel, wid / 3), bevelSegments: 3, curveSegments: 2 });
    e.translate(0, 0, w0); return e;
  };

  // an inset door or drawer front: frame with rounded edges, sunk panel, applied bolection moulding, glaze line
  const panelFront = (F, u0, u1, v0, v1, sw = 0.2) => {
    F.put(ring(u0, u1, v0, v1, sw, 0.06, 0.01, -0.06), parts.oak);
    F.put(box(u0 + sw, u1 - sw, v0 + sw, v1 - sw, -0.07, -0.035), parts.oak);                 // the sunk panel
    F.put(ring(u0 + sw - 0.005, u1 - sw + 0.005, v0 + sw - 0.005, v1 - sw + 0.005, 0.055, 0.03, 0.014, -0.035), parts.oakDark);
    F.put(ring(u0 + sw + 0.05, u1 - sw - 0.05, v0 + sw + 0.05, v1 - sw - 0.05, 0.02, 0.004, 0, -0.0355), parts.glaze);
    F.put(ring(u0 + 0.035, u1 - 0.035, v0 + 0.035, v1 - 0.035, 0.012, 0.004, 0, -0.0005), parts.glaze);   // glazed bead line in the frame
  };
  // a reeded drawer: narrow frame, the field filled with half-round reeds
  const reededFront = (F, u0, u1, v0, v1) => {
    const sw = 0.09;
    F.put(ring(u0, u1, v0, v1, sw, 0.06, 0.008, -0.06), parts.oak);
    F.put(box(u0 + sw, u1 - sw, v0 + sw, v1 - sw, -0.07, -0.04), parts.glaze);
    const w = u1 - u0 - 2 * sw, n = Math.max(6, Math.round(w / 0.045)), p = w / n, r = p * 0.46;
    for (let i = 0; i < n; i++) {
      const c = new THREE.CylinderGeometry(r, r, v1 - v0 - 2 * sw, 6, 1, true, -Math.PI / 2, Math.PI);
      c.translate(u0 + sw + p * (i + 0.5), (v0 + v1) / 2, -0.04); F.put(c, parts.reed);
    }
  };
  const knob = (F, u, v) => {
    const k = new THREE.SphereGeometry(0.045, 14, 10); k.scale(1, 1, 0.75); k.translate(u, v, 0.075); F.put(k, parts.brass);
    const s = new THREE.CylinderGeometry(0.018, 0.03, 0.05, 10); s.rotateX(Math.PI / 2); s.translate(u, v, 0.025); F.put(s, parts.brass);
    const r = new THREE.CylinderGeometry(0.05, 0.05, 0.008, 16); r.rotateX(Math.PI / 2); r.translate(u, v, 0.004); F.put(r, parts.brass);
  };
  const pull = (F, u, v, len = 0.5) => {                    // a bar pull on two posts
    const b = new THREE.CylinderGeometry(0.016, 0.016, len, 10); b.rotateZ(Math.PI / 2); b.translate(u, v, 0.075); F.put(b, parts.brass);
    for (const d of [-1, 1]) { const p = new THREE.CylinderGeometry(0.016, 0.022, 0.075, 8); p.rotateX(Math.PI / 2); p.translate(u + d * (len / 2 - 0.05), v, 0.037); F.put(p, parts.brass); }
  };

  // the face frame: a glazed back field with oak stiles and rails between the openings; returns the opening spans
  const frame = (F, cuts, { corner = 0.2 } = {}) => {
    const L = F.L, v0 = PL, spans = [];
    F.put(box(0, L, v0, TOP, -0.09, -0.06), parts.glaze);                                  // shadow behind the reveals
    F.put(box(0, corner, v0, TOP, -0.06, 0), parts.oak); F.put(box(L - corner, L, v0, TOP, -0.06, 0), parts.oak);
    F.put(box(corner, L - corner, OPEN1, TOP, -0.06, 0), parts.oak);                         // top rail
    F.put(box(corner, L - corner, v0, OPEN0, -0.06, 0), parts.oak);                          // bottom rail
    let u = corner; const inner = L - 2 * corner - ST * (cuts.length - 1), tot = cuts.reduce((s, c) => s + c, 0);
    cuts.forEach((c, i) => {
      const w = inner * c / tot; spans.push([u, u + w]); u += w;
      if (i < cuts.length - 1) { F.put(box(u, u + ST, OPEN0, OPEN1, -0.06, 0), parts.oak); u += ST; }
    });
    return spans;
  };
  // the moulded plinth along a face (projecting, with an ogee top), or a recessed toe with bracket feet
  const plinth = F => {
    // profile drawn with x = -w so a quarter turn about y lays the sweep along u with the moulding facing out (+w)
    const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(-0.07, 0); s.lineTo(-0.07, PL - 0.1);
    s.bezierCurveTo(-0.07, PL - 0.04, -0.02, PL - 0.06, -0.02, PL - 0.02); s.lineTo(-0.02, PL); s.lineTo(0, PL); s.closePath();
    const e = new THREE.ExtrudeGeometry(s, { depth: F.L + 0.14, bevelEnabled: false, curveSegments: 6 });
    e.rotateY(Math.PI / 2); e.translate(-0.07, 0, 0); F.put(e, parts.oak);
  };
  const toeAndFeet = F => {
    F.put(box(0.32, F.L - 0.32, 0, PL - 0.06, -0.32, -0.26), parts.glaze);                  // recessed toe kick
    F.put(box(0, F.L, PL - 0.06, PL, -0.07, 0.01), parts.oak);                               // base rail over it
    for (const [ua, dir] of [[0, 1], [F.L, -1]]) {                                          // ogee bracket feet at the ends
      const s = new THREE.Shape(), W = 0.34, H = PL - 0.06;
      s.moveTo(0, 0); s.lineTo(0, H); s.lineTo(W, H); s.lineTo(W, H - 0.06);
      s.bezierCurveTo(W - 0.05, H - 0.06, W - 0.06, H - 0.16, W - 0.13, H - 0.17);
      s.bezierCurveTo(W - 0.19, H - 0.18, W - 0.2, 0.1, W - 0.22, 0); s.closePath();
      const e = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 10 });
      if (dir < 0) { e.scale(-1, 1, 1); flip(e); }
      e.translate(ua, 0, -0.06); F.put(e, parts.oak);
    }
  };

  // ---- the four faces -------------------------------------------------------------------------------------------
  const D = X1 - X0, LEN = ZN - ZS, cx = (X0 + X1) / 2, cz = (ZS + ZN) / 2;
  // carcass inside it all
  { const cb = box(X0 + 0.08, X1 - 0.08, 0.02, TOP - 0.01, ZS + 0.08, ZN - 0.08).toNonIndexed(), P = cb.attributes.position, N = cb.attributes.normal, keep = [];
    for (let i = 0; i < P.count; i += 3) if (N.getY(i) < 0.5) for (let k = 0; k < 3; k++) keep.push(P.getX(i + k), P.getY(i + k), P.getZ(i + k));   // open top: the basin shows
    const og = new THREE.BufferGeometry(); og.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3)); og.computeVertexNormals();
    og.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(keep.length / 3 * 2), 2));   // so it merges with the other flat-colour parts
    g.add(new THREE.Mesh(og, new THREE.MeshBasicMaterial({ color: '#3b3128', ...cp }))); }

  { // working side, north to south (u runs south): three-drawer stack | dishwasher panel | sink-base pair | reeded stack
    // (owner, 14 Dec 2026: sink on the range's centre line, z -28.90; the cuts put the sink base's centre there)
    const F = face(X1, cz, 1, 0, LEN); toeAndFeet(F);
    const [n0, b, c, a] = frame(F, [1.12, 2.0, 3.0, 2.63], { corner: 0.16 }); sinkSpan = c;
    for (const [u0, u1] of [a]) {                                                            // reeded drawer over two drawers
      const h = OPEN1 - OPEN0, rd = 0.5, rest = (h - rd - 2 * ST) / 2;
      reededFront(F, u0 + GAP, u1 - GAP, OPEN1 - rd + GAP, OPEN1 - GAP);
      F.put(box(u0, u1, OPEN1 - rd - ST, OPEN1 - rd, -0.06, 0), parts.oak);
      panelFront(F, u0 + GAP, u1 - GAP, OPEN0 + rest + ST + GAP, OPEN1 - rd - ST - GAP, 0.15);
      F.put(box(u0, u1, OPEN0 + rest, OPEN0 + rest + ST, -0.06, 0), parts.oak);
      panelFront(F, u0 + GAP, u1 - GAP, OPEN0 + GAP, OPEN0 + rest - GAP, 0.15);
      const m = (u0 + u1) / 2; pull(F, m, OPEN1 - rd / 2, 0.42); pull(F, m, OPEN1 - rd - ST - rest / 2, 0.42); pull(F, m, OPEN0 + rest / 2, 0.42);
    }
    { // north end of the run: a narrow stack of three equal drawers
      const [u0, u1] = n0, h = (OPEN1 - OPEN0 - 2 * ST) / 3, m = (u0 + u1) / 2;
      for (let k = 0; k < 3; k++) {
        const v0 = OPEN0 + k * (h + ST);
        panelFront(F, u0 + GAP, u1 - GAP, v0 + GAP, v0 + h - GAP, 0.12); pull(F, m, v0 + h / 2, 0.3);
        if (k < 2) F.put(box(u0, u1, v0 + h, v0 + h + ST, -0.06, 0), parts.oak);
      }
    }
    { // dishwasher: one integrated panel styled as a drawer over a door
      const [u0, u1] = b, split = OPEN1 - 0.5;
      panelFront(F, u0 + GAP, u1 - GAP, split + GAP, OPEN1 - GAP, 0.13);
      panelFront(F, u0 + GAP, u1 - GAP, OPEN0 + GAP, split - GAP, 0.2);
      pull(F, (u0 + u1) / 2, OPEN1 - 0.25, 0.55);
    }
    { // sink base pair
      const [u0, u1] = c, m = (u0 + u1) / 2;
      panelFront(F, u0 + GAP, m - GAP / 2, OPEN0 + GAP, OPEN1 - GAP); panelFront(F, m + GAP / 2, u1 - GAP, OPEN0 + GAP, OPEN1 - GAP);
      knob(F, m - 0.14, OPEN1 - 0.32); knob(F, m + 0.14, OPEN1 - 0.32);
    }
  }
  { // seating side, from the south end to the wing: five full-height raised panels on the moulded plinth
    const L = ZN - WL - ZS, F = face(X0, ZS + L / 2, -1, 0, L); plinth(F);
    for (const [u0, u1] of frame(F, [1, 1, 1, 1, 1])) panelFront(F, u0 + GAP, u1 - GAP, OPEN0 + GAP, OPEN1 - GAP, 0.22);
  }
  const reededEnd = F => {                                    // an end: reeded drawer across, over a pair of doors
    const [[u0, u1]] = frame(F, [1]), rd = 0.5, m = (u0 + u1) / 2;
    reededFront(F, u0 + GAP, u1 - GAP, OPEN1 - rd + GAP, OPEN1 - GAP);
    F.put(box(u0, u1, OPEN1 - rd - ST, OPEN1 - rd, -0.06, 0), parts.oak);
    panelFront(F, u0 + GAP, m - GAP / 2, OPEN0 + GAP, OPEN1 - rd - ST - GAP); panelFront(F, m + GAP / 2, u1 - GAP, OPEN0 + GAP, OPEN1 - rd - ST - GAP);
    pull(F, m, OPEN1 - rd / 2, Math.min(0.9, (u1 - u0) * 0.2)); knob(F, m - 0.14, OPEN1 - rd - ST - 0.25); knob(F, m + 0.14, OPEN1 - rd - ST - 0.25);
  };
  { const F = face(cx, ZS, 0, -1, D); plinth(F); reededEnd(F); }                          // south end
  { const F = face((WX0 + X1) / 2, ZN, 0, 1, X1 - WX0); plinth(F); reededEnd(F); }        // north end, full width
  { // the north wing's two exposed sides: one raised panel each
    for (const F of [face(WX0, ZN - WL / 2, -1, 0, WL), face((WX0 + X0) / 2, ZN - WL, 0, -1, X0 - WX0)]) {
      plinth(F); const [[u0, u1]] = frame(F, [1], { corner: 0.14 }); panelFront(F, u0 + GAP, u1 - GAP, OPEN0 + GAP, OPEN1 - GAP, 0.2);
    }
  }

  // corner posts: a solid square stile at each outside corner, just proud of both faces, so the two frames meet cleanly
  for (const [xc, sx, zc, sz] of [[X0, 1, ZS, 1], [X1, -1, ZS, 1], [X1, -1, ZN, -1], [WX0, 1, ZN, -1], [WX0, 1, ZN - WL, 1]]) {
    const b = new THREE.BoxGeometry(0.17, TOP - PL, 0.17); b.translate(xc + sx * 0.08, (TOP + PL) / 2, zc + sz * 0.08); parts.oak.push(b);
  }
  // soft contact shadow on the floor round the base
  {
    const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d');
    const img = c.createImageData(S, S), m = 0.18;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = Math.max(0, Math.abs(x / (S - 1) - 0.5) - (0.5 - m)) / m, dy = Math.max(0, Math.abs(y / (S - 1) - 0.5) - (0.5 - m)) / m;
      const a = Math.max(0, 1 - Math.hypot(dx, dy)) ** 2; img.data[4 * (y * S + x) + 3] = Math.round(255 * a);
    }
    c.putImageData(img, 0, 0);
    const pg = new THREE.PlaneGeometry(X1 - WX0 + 0.9, LEN + 0.9); pg.rotateX(-Math.PI / 2); pg.translate((WX0 + X1) / 2, 0.035, cz);
    const sm = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: '#000000', map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0.38, depthWrite: false, toneMapped: false, ...cp }));
    sm.renderOrder = -1; g.add(sm);
  }

  // ---- the stone top, with an eased edge and the sink cut-out --------------------------------------------------------
  // owner, 14 Dec 2026: a 33.5 in white undermount sink centred on the sink-base doors, 3.5 in back from the working
  // edge; behind it (left to right from the working side) the RO faucet 6 in in from the left lip, the main faucet on
  // the centre line, the soap dispenser 6 in and the air-gap button 2 in in from the right lip
  const TY0 = TOP, TY1 = 3.05;
  const zc = RANGE_Z, SW = 31.5 / 12, SD = 16 / 12, sx = TX1 - 3.5 / 12 - SD / 2;
  {
    const bt = 0.02, sh = new THREE.Shape();
    sh.moveTo(TX0 + bt, -TZ1 - bt); sh.lineTo(TX1 - bt, -TZ1 - bt); sh.lineTo(TX1 - bt, -TZ0 + bt); sh.lineTo(TX0 + bt, -TZ0 + bt); sh.closePath();
    const hole = new THREE.Path(), rr = roundRect(SD + 2 * bt, SW + 2 * bt, 0.09 + bt);
    rr.forEach(([u, v], i) => (i ? hole.lineTo(sx + u, -zc + v) : hole.moveTo(sx + u, -zc + v)));
    hole.closePath(); sh.holes.push(hole);
    const e = new THREE.ExtrudeGeometry(sh, { depth: TY1 - TY0 - 2 * bt, bevelEnabled: true, bevelThickness: bt, bevelSize: bt, bevelSegments: 3, curveSegments: 4 });
    e.rotateX(-Math.PI / 2); e.translate(0, TY0 + bt, 0); parts.stone.push(e);
    const { bowl, drain } = basin(SD, SW, 9.5 / 12); bowl.translate(sx, TY0, zc); parts.sink.push(bowl);
    for (const q of drain) { q.translate(sx, TY0, zc); parts.nickel.push(q); }
    const hx = sx - SD / 2 - 0.2, place = (list, z) => { for (const q of list) { q.translate(hx, TY1, z); parts.nickel.push(q); } };
    place(roFaucet(), zc + SW / 2 - 0.5); place(mainFaucet(), zc); place(soapDispenser(), zc - SW / 2 + 0.5); place(airGap(), zc - SW / 2 + 2 / 12);
  }

  // ---- materials, UVs from world position (grain runs up the stiles and panels) -----------------------------------
  const oakM = new THREE.MeshStandardMaterial({ map: oakTex, color: '#d6c2a8', roughness: 0.62, metalness: 0, envMapIntensity: 0.6, ...cp });
  const oakDarkM = new THREE.MeshStandardMaterial({ map: oakTex, color: '#b8a189', roughness: 0.55, metalness: 0, envMapIntensity: 0.6, ...cp });
  const reedM = new THREE.MeshStandardMaterial({ map: oakTex, color: '#cbb69c', roughness: 0.58, metalness: 0, envMapIntensity: 0.6, ...cp });
  const glazeM = new THREE.MeshStandardMaterial({ color: '#4a3a2b', roughness: 0.8, metalness: 0, ...cp });
  const brassM = new THREE.MeshStandardMaterial({ color: '#a9864a', metalness: 0.85, roughness: 0.32, envMapIntensity: 1.4, ...cp });   // shares a draw with the sink fittings
  const add = (list, m, uv = true) => {
    if (!list.length) return;
    const geo = mergeGeometries(list.map(q => { q.deleteAttribute('uv'); if (q.index) q = q.toNonIndexed(); if (!q.attributes.normal) q.computeVertexNormals(); return q; }));
    if (uv) triplanar(geo, 3.2); else geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));   // blank uv: shares a draw with the other fittings
    const mesh = new THREE.Mesh(geo, m); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
  };
  add(parts.oak, oakM); add(parts.oakDark, oakDarkM); add(parts.reed, reedM); add(parts.glaze, glazeM); add(parts.brass, brassM, false);
  if (stoneMap) {                                                    // the quartzite slab image, 2 m to a repeat as on the model
    const st = new THREE.MeshStandardMaterial({ map: stoneMap, roughness: 0.22, metalness: 0, envMapIntensity: 0.7, ...cp });
    const geo = mergeGeometries(parts.stone.map(q => { q.deleteAttribute('uv'); return q.index ? q.toNonIndexed() : q; })); triplanar(geo, 2 / 0.3048);
    const m = new THREE.Mesh(geo, st); m.castShadow = m.receiveShadow = true; g.add(m);
  }
  add(parts.sink, new THREE.MeshStandardMaterial({ color: '#f2f0eb', roughness: 0.4, metalness: 0, side: THREE.DoubleSide, ...cp }), false);
  add(parts.nickel, new THREE.MeshStandardMaterial({ color: '#d8d3c8', metalness: 0.85, roughness: 0.32, envMapIntensity: 1.4, ...cp }), false);
  return g;
}

// UVs by dominant normal: faces along x take (z, y), along z take (x, y), the tops (x, z); scale in feet per repeat
function triplanar(geo, s) {
  const P = geo.attributes.position, N = geo.attributes.normal, uv = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) {
    const nx = Math.abs(N.getX(i)), ny = Math.abs(N.getY(i)), nz = Math.abs(N.getZ(i)), x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const [a, b] = nx >= ny && nx >= nz ? [z, y] : nz >= ny ? [x, y] : [x, z];
    uv[2 * i] = a / s; uv[2 * i + 1] = b / s;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

function flip(geo) {
  const idx = geo.index;
  if (idx) { const a = idx.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } idx.needsUpdate = true; return; }
  const P = geo.attributes.position;
  for (let i = 0; i < P.count; i += 3) { const t = [P.getX(i + 1), P.getY(i + 1), P.getZ(i + 1)]; P.setXYZ(i + 1, P.getX(i + 2), P.getY(i + 2), P.getZ(i + 2)); P.setXYZ(i + 2, ...t); }
}

// rift oak stand-in if the model's texture isn't to hand: tight straight grain, pale greige
function fallbackOak() {
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d');
  c.fillStyle = '#c9b49a'; c.fillRect(0, 0, S, S);
  for (let i = 0; i < 160; i++) { const x = Math.random() * S; c.strokeStyle = `rgba(${90 + Math.random() * 40},${70 + Math.random() * 30},50,${0.08 + Math.random() * 0.12})`;
    c.lineWidth = 0.5 + Math.random() * 1.5; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + (Math.random() - 0.5) * 4, S); c.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
