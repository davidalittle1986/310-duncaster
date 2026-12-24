// The veranda's outdoor kitchen (owner, 19 Dec 2026, from a rendering and the appliance list): a 36 in counter filling
// the opening between the house's corner pier and the fireplace column at the veranda's west end, looking out to the side
// yard. A painted white brick base; a quartzite top (the owner's slab: tools/make_outdoor_quartzite.py) with an eased
// edge. Left to right as one faces it: a Ruvati 20 x 21 in insulated drop-in ice sink with a Delta Nicoli pull-down
// faucet behind it; below, a Wolf double trash/recycling drawer and a Wolf 18 in access door; on the right a Le Griddle
// GFE75 30 in built-in griddle over a Wolf combo door-and-drawer. Positions along the run are read off the rendering
// (its perspective taken out), sizes from the appliances. All brushed stainless.
// Built in inches in a local frame - x along the counter from the house end, y up from the veranda floor, z out from
// the brick face towards the veranda - and placed by the caller's frame: { xFace, xBack, zHouse (the pier's side), zFire } in world feet.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TOP = 34.5, TH = 1.5;                    // the stone sits on the brick at 34.5 in, 1 1/2 in thick: 36 in to the top
const OVER = 1.5;                              // the top's overhang at the front
const GD = 20;                                 // the griddle's depth behind the brick face
const TRASH = 28, DOOR = 18.5, COMBO = 30.5, GW = 32, END = 3.5;   // the fronts' widths, and the margin at each end (in)
let GS0, GS1, SINK;                            // the griddle's housing along the run; the sink's rim and bowl (in) - set per run

let brushed = null, panelTex = null;
export function brushedMap() {                        // fine horizontal brushing
  if (brushed) return brushed;
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; const c = cv.getContext('2d');
  c.fillStyle = '#cfd1d2'; c.fillRect(0, 0, 256, 256);
  let s = 77; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 900; i++) { const y = r() * 256, l = 20 + r() * 200, x = r() * 256, v = r() < 0.5 ? 255 : 150;
    c.fillStyle = `rgba(${v},${v},${v},${0.05 + 0.09 * r()})`; c.fillRect(x, y, l, 0.6 + r()); c.fillRect(x - 256, y, l, 0.6 + r()); }
  brushed = new THREE.CanvasTexture(cv); brushed.colorSpace = THREE.SRGBColorSpace; brushed.wrapS = brushed.wrapT = THREE.RepeatWrapping;
  brushed.anisotropy = 8; return brushed;
}
// the griddle's control panel: brushed steel in a raised border, the maker's name between the knobs, a flame mark by each
function griddlePanel() {
  if (panelTex) return panelTex;
  const W = 1024, H = Math.round(W * 11.1 / 32), cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'); let s = 41; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  c.fillStyle = '#c9cbcc'; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 1400; i++) { const y = r() * H, v = r() < 0.5 ? 255 : 140; c.fillStyle = `rgba(${v},${v},${v},${0.05 + 0.08 * r()})`; c.fillRect(r() * W - 100, y, 60 + r() * 400, 0.7 + r()); }
  const b = 22;                                // the raised border: lit along its top, in shade under it
  c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(0, 0, W, 5); c.fillRect(0, 0, 4, H);
  c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(0, H - 6, W, 6); c.fillRect(W - 4, 0, 4, H);
  c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(b, b, W - 2 * b, 3); c.fillRect(b, b, 3, H - 2 * b);
  c.fillStyle = 'rgba(255,255,255,0.4)'; c.fillRect(b, H - b - 3, W - 2 * b, 3); c.fillRect(W - b - 3, b, 3, H - 2 * b);
  const flame = (x, y, k, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(x, y - 14 * k);
    c.bezierCurveTo(x + 9 * k, y - 4 * k, x + 8 * k, y + 8 * k, x, y + 8 * k); c.bezierCurveTo(x - 8 * k, y + 8 * k, x - 9 * k, y - 2 * k, x, y - 14 * k); c.fill(); };
  const ky = H * 0.47;
  for (const f of [0.27, 0.71]) flame(W * f - 92, ky - 6, 0.9, '#3d3f42');
  c.font = '600 38px Georgia, "Times New Roman", serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
  const t = 'Le Griddle', tw = c.measureText(t).width, tx = W * 0.49 - tw / 2 + 16;
  flame(tx - 22, H * 0.4, 1.2, '#c4262e');
  c.fillStyle = '#2f3134'; c.fillText(t, tx, H * 0.41);
  c.font = '500 19px Helvetica, Arial, sans-serif'; c.textAlign = 'center'; c.fillStyle = '#55585c'; c.fillText('GFE75', W * 0.49 + 8, H * 0.58);
  panelTex = new THREE.CanvasTexture(cv); panelTex.colorSpace = THREE.SRGBColorSpace; panelTex.anisotropy = 8; return panelTex;
}

// a box in local inches, UVs in inches (scaled by the caller's material repeat)
function box(x0, x1, y0, y1, z0, z1, uvScale = 1, dropTop = false) {
  let g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const P = g.attributes.position, N = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), nx = Math.abs(N.getX(i)), ny = Math.abs(N.getY(i));
    const [u, v] = nx > 0.5 ? [z, y] : ny > 0.5 ? [x, z] : [x, y]; uv.setXY(i, u * uvScale, v * uvScale);
  }
  if (dropTop) { const idx = Array.from(g.index.array); idx.splice(12, 6); g.setIndex(idx); }
  return g.toNonIndexed();
}
// the inside of a box: its faces turned to look in, the top left open
function tub(x0, x1, y0, y1, z0, z1) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const idx = Array.from(g.index.array); idx.splice(12, 6);
  for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2], idx[t + 1]];
  g.setIndex(idx); const N = g.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i));
  const P = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < P.count; i++) uv.setXY(i, (P.getX(i) + P.getZ(i)) / 24, P.getY(i) / 24);
  return g.toNonIndexed();
}
// a flat outline (points in [along x, back from the brick face]) with holes, extruded from y0 up by h
function slab(outline, holes, y0, h, bevel) {
  const sh = new THREE.Shape(outline.map(([x, d]) => new THREE.Vector2(x, d)));
  for (const hl of holes) sh.holes.push(new THREE.Path(hl.map(([x, d]) => new THREE.Vector2(x, d))));
  const b = bevel || 0;
  const g = new THREE.ExtrudeGeometry(sh, { depth: h - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2, curveSegments: 4 });
  // shape (x, d, e) -> local (x, y0 + b + e, -d)
  g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0)));
  g.translate(0, y0 + b, 0);
  return g.index ? g.toNonIndexed() : g;
}
const rect = (x0, x1, d0, d1) => [[x0, d0], [x1, d0], [x1, d1], [x0, d1]];
function lathe(prof, seg = 28) { return new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg).toNonIndexed(); }

export function buildOutdoorKitchen(clip, { xFace, xBack, zHouse, zFire, quartzMap, brickMap, brickNormal }) {
  const L = (zHouse - zFire) * 12;               // the run, house wall to fireplace (in)
  const D = (xFace - xBack) * 12;                // the base's depth, brick face to the yard
  const cp = { clippingPlanes: [clip] };
  // the run is the opening between the corner pier and the column (about 7 ft 10 in): the three fronts spread evenly
  // in it, the sink centred over the trash drawer and the griddle over the combo, as in the rendering
  const gap = (L - 2 * END - TRASH - DOOR - COMBO) / 2;
  const tr0 = END, dr0 = tr0 + TRASH + gap, cb0 = dr0 + DOOR + gap, cbc = cb0 + COMBO / 2, tc = tr0 + TRASH / 2;
  GS0 = cbc - GW / 2; GS1 = cbc + GW / 2;
  SINK = { s0: tc - 10.5, s1: tc + 10.5, d0: 1.5, d1: 21.5, b0: tc - 8.75, b1: tc + 8.75, bd0: 3, bd1: 15, depth: 9 };
  const brickM = new THREE.MeshStandardMaterial({ map: brickMap, normalMap: brickNormal, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.92,
    emissive: '#ffffff', emissiveMap: brickMap, emissiveIntensity: 0.18, ...cp });
  const stoneM = new THREE.MeshStandardMaterial({ map: quartzMap, roughness: 0.2, metalness: 0, envMapIntensity: 0.6,
    emissive: '#ffffff', emissiveMap: quartzMap, emissiveIntensity: 0.12, ...cp });
  // stainless: only part metal, a cool grey lifted a little - fully metallic it mirrors the veranda's warm cedar and
  // reads tan, where the rendering's steel is a bright cool silver
  const steelM = new THREE.MeshStandardMaterial({ map: brushedMap(), color: '#eef1f4', metalness: 0.55, roughness: 0.3, envMapIntensity: 1.0,
    emissive: '#3a3d42', ...cp });
  const plateM = new THREE.MeshStandardMaterial({ map: brushedMap(), color: '#cdd0d4', metalness: 0.5, roughness: 0.36, envMapIntensity: 0.9, emissive: '#2c2f33', ...cp });
  const darkM = new THREE.MeshStandardMaterial({ color: '#232425', roughness: 0.7, metalness: 0.2, ...cp });
  const panelM = new THREE.MeshStandardMaterial({ map: griddlePanel(), color: '#f2f4f6', metalness: 0.5, roughness: 0.32, envMapIntensity: 1.0, emissive: '#ffffff', emissiveMap: griddlePanel(), emissiveIntensity: 0.18, ...cp });
  const parts = { brick: [], stone: [], steel: [], plate: [], dark: [], panel: [] };
  const mats = { brick: brickM, stone: stoneM, steel: steelM, plate: plateM, dark: darkM, panel: panelM };

  // the base: one brick mass, open at the top (the sink's tub drops into it)
  parts.brick.push(box(0, L, 0, TOP, -D, 0, 1 / 48, true));
  // the top: front edge 1 1/2 in proud, notched round the griddle, a hole under the sink's rim
  const back = D + 1.2;
  parts.stone.push(slab([[0, -OVER], [GS0, -OVER], [GS0, GD], [GS1, GD], [GS1, -OVER], [L, -OVER], [L, back], [0, back]],
    [rect(SINK.s0 + 1.2, SINK.s1 - 1.2, SINK.d0 + 1.2, SINK.d1 - 1.2)], TOP, TH, 0.12));

  // the stainless fronts: a flange round each, flush panels in it with a gap, each panel's pull a lip along its top
  const FL = 0.9, GAP = 0.14, FZ = 0.35;
  const front = (s0, s1, y0, y1, cells) => {         // cells: [x0, x1, y0, y1] fractions of the inside of the flange
    parts.dark.push(box(s0 + 0.3, s1 - 0.3, y0 + 0.3, y1 - 0.3, -0.2, 0.06));
    parts.steel.push(box(s0, s1, y0, y0 + FL, 0, FZ), box(s0, s1, y1 - FL, y1, 0, FZ), box(s0, s0 + FL, y0 + FL, y1 - FL, 0, FZ), box(s1 - FL, s1, y0 + FL, y1 - FL, 0, FZ));
    const ix0 = s0 + FL, ix1 = s1 - FL, iy0 = y0 + FL, iy1 = y1 - FL;
    for (const [a, b, c, d] of cells) {
      const x0 = ix0 + (ix1 - ix0) * a + (a > 0 ? GAP / 2 : GAP), x1 = ix0 + (ix1 - ix0) * b - (b < 1 ? GAP / 2 : GAP);
      const py0 = iy0 + (iy1 - iy0) * c + (c > 0 ? GAP / 2 : GAP), py1 = iy0 + (iy1 - iy0) * d - (d < 1 ? GAP / 2 : GAP);
      if (a > 0) parts.steel.push(box(ix0 + (ix1 - ix0) * a - 0.32, ix0 + (ix1 - ix0) * a + 0.32, iy0, iy1, 0, FZ - 0.02));   // mullion
      if (c > 0) parts.steel.push(box(x0 - GAP, x1 + GAP, iy0 + (iy1 - iy0) * c - 0.3, iy0 + (iy1 - iy0) * c + 0.3, 0, FZ - 0.02));
      const lip = 1.35;                             // the pull: a lip standing proud along the top, a dark undercut below it
      parts.steel.push(box(x0, x1, py0, py1 - lip - 0.22, 0.06, 0.3));
      parts.dark.push(box(x0, x1, py1 - lip - 0.22, py1 - lip, 0.06, 0.2));
      parts.steel.push(box(x0, x1, py1 - lip, py1, 0.06, 0.62), box(x0 + 0.05, x1 - 0.05, py1 - lip - 0.12, py1 - lip, 0.3, 0.62));
    }
  };
  front(tr0, tr0 + TRASH, 2.8, 26, [[0, 0.5, 0, 1], [0.5, 1, 0, 1]]);                      // Wolf double trash/recycling drawer
  front(dr0, dr0 + DOOR, 1.5, 30.5, [[0, 1, 0, 1]]);                                    // Wolf 18 in access door
  front(cb0, cb0 + COMBO, 1.5, 23, [[0, 0.37, 0.7, 1], [0, 0.37, 0, 0.7], [0.37, 1, 0, 1]]);   // Wolf combo: two drawers, a door

  // the griddle: a housing in the notch, its panel standing 1.6 in proud, a cooking plate inside guards on three sides
  const PZ = 1.6, PY0 = 25.5, PY1 = 36.6, HT = 36.9;
  parts.steel.push(box(GS0, GS1, PY0, HT, -GD, PZ - 0.02));
  const pg = new THREE.PlaneGeometry(GS1 - GS0, PY1 - PY0); pg.translate((GS0 + GS1) / 2, (PY0 + PY1) / 2, PZ); parts.panel.push(pg.toNonIndexed());
  parts.steel.push(box(GS0, GS1, PY1, HT, PZ - 0.3, PZ + 0.15));               // the panel's rolled top
  parts.plate.push(box(GS0 + 1, GS1 - 1, HT, HT + 0.7, -GD + 2.2, -0.4, 1 / 2));
  const GH = 40.1;                                  // guards: the back full height, the sides falling to the front
  parts.steel.push(box(GS0 + 0.4, GS1 - 0.4, HT, GH, -GD + 1.2, -GD + 2.2));
  for (const [a, b] of [[GS0 + 0.4, GS0 + 1.0], [GS1 - 1.0, GS1 - 0.4]]) {
    const sg = new THREE.Shape([new THREE.Vector2(-GD + 1.2, HT), new THREE.Vector2(-0.4, HT), new THREE.Vector2(-0.4, HT + 1.4),
      new THREE.Vector2(-4, GH - 0.6), new THREE.Vector2(-GD + 1.2, GH)]);
    const g = new THREE.ExtrudeGeometry(sg, { depth: b - a, bevelEnabled: false });
    g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)));
    g.translate(b, 0, 0); parts.steel.push(g.index ? g.toNonIndexed() : g);
  }
  parts.steel.push(box(GS0 + 1, GS1 - 1, HT, HT + 1.1, -0.9, 0.4));             // the front lip over the grease trough
  parts.dark.push(box(GS0 + 1.4, GS1 - 1.4, HT + 0.7, HT + 0.75, -1.3, -0.9));
  const KY = PY0 + (PY1 - PY0) * 0.53;
  for (const f of [0.27, 0.71]) {                   // knobs: a bezel ring, a fluted grip, a pointer
    const k = lathe([[0.001, 0], [1.35, 0], [1.35, 0.12], [1.05, 0.2], [0.95, 0.25], [0.95, 0.95], [0.9, 1.05], [0.6, 1.12], [0.001, 1.14]]);
    k.rotateX(Math.PI / 2); k.translate(GS0 + (GS1 - GS0) * f, KY, PZ); parts.steel.push(k);
    parts.dark.push(box(GS0 + (GS1 - GS0) * f - 0.06, GS0 + (GS1 - GS0) * f + 0.06, KY + 0.15, KY + 0.8, PZ + 1.1, PZ + 1.16));
  }
  { const ig = lathe([[0.001, 0], [0.62, 0], [0.62, 0.15], [0.42, 0.18], [0.42, 0.45], [0.001, 0.48]], 20);
    ig.rotateX(Math.PI / 2); ig.translate(GS0 + (GS1 - GS0) * 0.87, KY, PZ); parts.dark.push(ig); }

  // the ice sink: a thin stainless rim on the stone, a deep tub, a lid slot along the back deck, a drain
  const RY = TOP + TH, RT = 0.2;
  parts.steel.push(slab(rect(SINK.s0, SINK.s1, SINK.d0, SINK.d1), [rect(SINK.b0, SINK.b1, SINK.bd0, SINK.bd1)], RY, RT, 0.06));
  parts.steel.push(tub(SINK.b0, SINK.b1, RY - SINK.depth, RY + 0.01, -SINK.bd1, -SINK.bd0));
  parts.dark.push(box(SINK.b0 + 1.5, (SINK.b0 + SINK.b1) / 2 + 2.6, RY + RT, RY + RT + 0.02, -(SINK.bd1 + 2.4), -(SINK.bd1 + 1.4)));
  { const dr = lathe([[0.001, 0], [1.3, 0], [1.3, 0.08], [1.1, 0.1], [0.001, 0.02]], 24); dr.translate((SINK.b0 + SINK.b1) / 2, RY - SINK.depth + 0.01, -(SINK.bd0 + SINK.bd1) / 2);
    parts.steel.push(dr);
    const hole = new THREE.CircleGeometry(0.75, 20); hole.rotateX(-Math.PI / 2); hole.translate((SINK.b0 + SINK.b1) / 2, RY - SINK.depth + 0.13, -(SINK.bd0 + SINK.bd1) / 2);
    parts.dark.push(hole.toNonIndexed()); }

  // the faucet (Delta Nicoli): an escutcheon, a straight body with a side lever, a tall arched spout, the spray head down
  { const fx = tc + 5, fz = -(SINK.bd1 + 3.2), fy = RY + RT;
    const base = lathe([[0.001, 0], [1.45, 0], [1.45, 0.12], [1.2, 0.3], [0.001, 0.32]]); base.translate(fx, fy, fz); parts.steel.push(base);
    const body = lathe([[0.001, 0], [0.78, 0], [0.78, 6.4], [0.62, 6.9], [0.5, 7.2], [0.001, 7.2]]); body.translate(fx, fy + 0.3, fz); parts.steel.push(body);
    const lever = new THREE.CylinderGeometry(0.2, 0.26, 3.6, 12); lever.rotateZ(-Math.PI / 2 + 0.35); lever.translate(fx + 2.3, fy + 5.6, fz - 0.2);
    parts.steel.push(lever.toNonIndexed());
    const curve = new THREE.CatmullRomCurve3([[0, 7], [0, 12], [0, 14.6], [0.4, 16.2], [2, 17.3], [4.4, 17.4], [6.6, 16.4], [7.8, 14.6], [8, 12.6]]
      .map(([z, y]) => new THREE.Vector3(fx, fy + y, fz + z)));
    parts.steel.push(new THREE.TubeGeometry(curve, 48, 0.43, 14, false).toNonIndexed());
    const head = lathe([[0.001, 0], [0.38, 0], [0.5, 0.15], [0.56, 0.5], [0.56, 3.0], [0.45, 3.2], [0.001, 3.2]], 20);
    head.translate(fx, fy + 9.4, fz + 8); parts.steel.push(head);
    const spray = new THREE.CircleGeometry(0.34, 16); spray.rotateX(Math.PI / 2); spray.translate(fx, fy + 9.39, fz + 8); parts.dark.push(spray.toNonIndexed()); }

  // soft shade: under the stone's overhang on the brick, and on the pavers along the foot of the base
  const shade = (() => { const cv = document.createElement('canvas'); cv.width = 4; cv.height = 64; const c = cv.getContext('2d');
    const gr = c.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.35, 'rgba(0,0,0,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = gr; c.fillRect(0, 0, 4, 64); return new THREE.CanvasTexture(cv); })();
  const shadeM = new THREE.MeshBasicMaterial({ color: '#2a2622', alphaMap: shade, transparent: true, opacity: 0.45, depthWrite: false, ...cp });
  parts.shade = [];
  { const q = new THREE.PlaneGeometry(L, 5); q.translate(L / 2, TOP - 2.5, 0.03); parts.shade.push(q.toNonIndexed());   // uv v=1 at the top
    const f = new THREE.PlaneGeometry(L, 7); f.rotateX(-Math.PI / 2); f.translate(L / 2, 0.06, 3.5);                      // v=1 at the base
    parts.shade.push(f.toNonIndexed()); }
  mats.shade = shadeM;
  // merge by material, the top's UVs laid over the whole run so the veining reads as one slab
  const g = new THREE.Group(), inner = new THREE.Group();
  inner.rotation.y = Math.PI / 2; inner.position.set(xFace, 0, zHouse); inner.scale.setScalar(1 / 12); g.add(inner);
  for (const [k, list] of Object.entries(parts)) {
    if (!list.length) continue;
    for (const q of list) for (const n of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(n)) q.deleteAttribute(n);
    const geo = mergeGeometries(list, false);
    if (k === 'stone') {                       // top and bottom: plan position; edges: carried round from the top's edge
      const P = geo.attributes.position, N = geo.attributes.normal, uv = geo.attributes.uv;
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), nx = Math.abs(N.getX(i)), ny = Math.abs(N.getY(i));
        const dd = -z + OVER, hh = TOP + TH - y;
        uv.setXY(i, (ny > 0.5 ? x : nx > 0.5 ? x + hh * Math.sign(N.getX(i)) : x) / 120, (ny > 0.5 || nx > 0.5 ? dd : dd - hh) / 37.5); }
    }
    if (k === 'steel' || k === 'plate') { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 10, uv.getY(i) / 10); }
    const m = new THREE.Mesh(geo, mats[k]); m.castShadow = m.receiveShadow = k !== 'shade'; if (k === 'shade') m.renderOrder = 2; m.name = 'OutdoorKitchen_' + k; inner.add(m);
  }
  return g;
}
