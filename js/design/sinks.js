// Sinks and their deck fixtures (owner, 14 Dec 2026, from the selections sheets):
//   kitchen island - a 33.5 in white undermount basin; polished nickel RO faucet, main pull-down faucet, soap
//                    dispenser and air-gap button behind it, measured from the basin's inside lip
//   pantry         - a 27 in taupe undermount basin in front of the window; an unlacquered brass bridge faucet on
//                    8 in centres and a side sprayer 6.5 in on
// Everything here is in feet. A fixture is built at the origin standing on the deck (y up), its spout reaching +x.
import * as THREE from 'three';

// a rounded rectangle as a closed list of [u, v] points, centre (0, 0)
export function roundRect(w, d, r, seg = 5) {
  const pts = [], hw = w / 2 - r, hd = d / 2 - r;
  for (const [cx, cy, a0] of [[hw, hd, 0], [-hw, hd, Math.PI / 2], [-hw, -hd, Math.PI], [hw, -hd, 1.5 * Math.PI]])
    for (let i = 0; i <= seg; i++) { const a = a0 + (i / seg) * Math.PI / 2; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
  return pts;
}

// an undermount basin under a cut-out of w x d (u along x, v along z), its rim at y = 0, going down `depth`;
// returns { bowl, drain } geometries (bowl drawn double-sided)
export function basin(w, d, depth) {
  const top = roundRect(w, d, 0.09), bot = roundRect(w - 0.12, d - 0.12, 0.14);
  const pos = [];
  for (let i = 0; i < top.length; i++) {
    const j = (i + 1) % top.length, a = top[i], b = top[j], c = bot[j], e = bot[i];
    pos.push(a[0], 0, a[1], b[0], 0, b[1], c[0], -depth, c[1], a[0], 0, a[1], c[0], -depth, c[1], e[0], -depth, e[1]);
  }
  for (let i = 1; i < bot.length - 1; i++) pos.push(bot[0][0], -depth, bot[0][1], bot[i][0], -depth, bot[i][1], bot[i + 1][0], -depth, bot[i + 1][1]);
  const bowl = new THREE.BufferGeometry(); bowl.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bowl.computeVertexNormals();
  const ring = new THREE.TorusGeometry(0.11, 0.018, 6, 24); ring.rotateX(Math.PI / 2); ring.translate(0, -depth + 0.012, 0);
  const plate = new THREE.CylinderGeometry(0.095, 0.095, 0.006, 24); plate.translate(0, -depth + 0.006, 0);
  return { bowl, drain: [ring, plate] };
}

const lathe = (prof, seg = 20) => new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const tube = (pts, r, n = 40) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), n, r, 10, false);
const cyl = (r0, r1, h, x, y, z, seg = 14) => { const c = new THREE.CylinderGeometry(r1, r0, h, seg); c.translate(x, y + h / 2, z); return c; };
const lever = (y, side, len = 0.16) => {                           // a traditional lever on a short hub, off to one side
  const hub = new THREE.CylinderGeometry(0.03, 0.03, 0.08, 12); hub.rotateX(Math.PI / 2); hub.translate(0, y, side * 0.07);
  const arm = tube([[0, y, side * 0.1], [0.02, y + 0.04, side * 0.13], [0.06, y + 0.12, side * 0.15], [0.08, y + len, side * 0.15]], 0.014, 12);
  return [hub, arm];
};

// a traditional pull-down kitchen faucet with a side lever
export function mainFaucet() {
  const g = [lathe([[0, 0], [0.1, 0], [0.1, 0.025], [0.07, 0.04], [0.055, 0.06], [0.05, 0.3], [0.058, 0.32], [0.05, 0.34], [0.045, 0.62],
    [0.055, 0.64], [0.048, 0.66], [0.04, 0.72], [0, 0.72]])];
  g.push(tube([[0, 0.7, 0], [0, 1.05, 0], [0.04, 1.27, 0], [0.22, 1.36, 0], [0.42, 1.3, 0], [0.5, 1.14, 0], [0.5, 1.06, 0]], 0.035));
  g.push(lathe([[0, -0.24], [0.03, -0.24], [0.045, -0.22], [0.045, -0.04], [0.05, -0.02], [0.038, 0], [0, 0]], 16).translate(0.5, 1.06, 0));
  g.push(...lever(0.42, -1));
  return g;
}
// the smaller RO (filtered water) faucet
export function roFaucet() {
  const g = [lathe([[0, 0], [0.075, 0], [0.075, 0.02], [0.045, 0.04], [0.035, 0.2], [0.042, 0.22], [0.034, 0.24], [0.03, 0.42], [0, 0.42]])];
  g.push(tube([[0, 0.4, 0], [0, 0.66, 0], [0.04, 0.82, 0], [0.18, 0.88, 0], [0.32, 0.8, 0], [0.34, 0.68, 0]], 0.018, 30));
  g.push(...lever(0.22, -1, 0.11));
  return g;
}
export function soapDispenser() {
  const g = [lathe([[0, 0], [0.075, 0], [0.075, 0.02], [0.045, 0.04], [0.038, 0.24], [0.05, 0.26], [0.055, 0.3], [0.04, 0.34], [0.012, 0.37], [0, 0.37]])];
  g.push(tube([[0, 0.3, 0], [0.08, 0.33, 0], [0.16, 0.32, 0], [0.2, 0.27, 0]], 0.012, 12));
  return g;
}
export function airGap() {
  return [lathe([[0, 0], [0.075, 0], [0.075, 0.015], [0.065, 0.04], [0.04, 0.06], [0, 0.065]])];
}
// a bridge faucet on two legs `span` apart (along z), spout centred and reaching +x, cross handles with levers
export function bridgeFaucet(span) {
  const g = [], h = span / 2;
  for (const s of [-1, 1]) {
    g.push(lathe([[0, 0], [0.085, 0], [0.085, 0.02], [0.05, 0.04], [0.04, 0.3], [0.05, 0.32], [0.045, 0.36], [0.05, 0.42], [0, 0.42]]).translate(0, 0, s * h));
    g.push(lathe([[0, 0], [0.04, 0], [0.048, 0.04], [0.03, 0.1], [0, 0.11]]).translate(0, 0.42, s * h));
    g.push(tube([[0, 0.5, s * h], [0.03, 0.55, s * (h + 0.05)], [0.02, 0.62, s * (h + 0.16)]], 0.018, 10));
  }
  const bar = new THREE.CylinderGeometry(0.032, 0.032, span, 14); bar.rotateX(Math.PI / 2); bar.translate(0, 0.27, 0); g.push(bar);
  g.push(lathe([[0, 0], [0.05, 0], [0.042, 0.06], [0.035, 0.12], [0, 0.12]]).translate(0, 0.27, 0));
  g.push(tube([[0, 0.36, 0], [0, 0.9, 0], [0.04, 1.08, 0], [0.18, 1.16, 0], [0.34, 1.08, 0], [0.38, 0.9, 0]], 0.03));
  return g;
}
// the kitchen's own bridge faucet, after Perrin & Rowe (owner, 24 Dec 2026): two pillars with levers, a low bridge, and one
// even tube rising from its middle and over in a tall round gooseneck; and its hand spray
export function perrinBridge(span) {
  const g = [], h = span / 2, R = 0.29, up = 0.98;
  for (const s of [-1, 1]) {
    g.push(lathe([[0, 0], [0.088, 0], [0.088, 0.014], [0.07, 0.03], [0.044, 0.045], [0.04, 0.1], [0.05, 0.115], [0.05, 0.13], [0.038, 0.145], [0.036, 0.26], [0.052, 0.275], [0.056, 0.31], [0.052, 0.345], [0.04, 0.36], [0.034, 0.4], [0.046, 0.415], [0.046, 0.435], [0.022, 0.455], [0, 0.46]], 24).translate(0, 0, s * h));
    g.push(tube([[0, 0.41, s * h], [0.01, 0.425, s * (h + 0.07)], [0.02, 0.45, s * (h + 0.15)], [0.025, 0.475, s * (h + 0.22)]], 0.0165, 14)); const e = new THREE.SphereGeometry(0.024, 12, 8); e.translate(0.025, 0.477, s * (h + 0.225)); g.push(e);
  }
  const bar = new THREE.CylinderGeometry(0.03, 0.03, span, 16); bar.rotateX(Math.PI / 2); bar.translate(0, 0.31, 0); g.push(bar);
  g.push(lathe([[0, 0.25], [0.03, 0.25], [0.044, 0.265], [0.048, 0.31], [0.044, 0.355], [0.034, 0.37], [0.034, 0.42], [0.043, 0.43], [0.043, 0.45], [0.032, 0.46]], 22));
  const P = [[0, 0.4, 0], [0, 0.6, 0], [0, 0.8, 0], [0, up, 0]]; for (let i = 1; i <= 12; i++) { const a = Math.PI * i / 12; P.push([R - R * Math.cos(a), up + R * Math.sin(a), 0]); } P.push([2 * R, up - 0.1, 0]);
  g.push(tube(P, 0.031, 60)); g.push(lathe([[0, -0.03], [0.034, -0.03], [0.038, -0.02], [0.038, 0], [0.034, 0.01], [0.034, 0.035], [0.039, 0.045], [0.031, 0.06]], 20).translate(2 * R, up - 0.11, 0));
  return g;
}
export function perrinSpray() {
  return [lathe([[0, 0], [0.075, 0], [0.075, 0.014], [0.05, 0.03], [0.038, 0.05], [0.038, 0.09], [0.03, 0.1], [0.026, 0.2], [0.031, 0.29], [0.043, 0.33], [0.046, 0.38], [0.04, 0.41], [0.02, 0.425], [0, 0.427]], 22), tube([[0.03, 0.31, 0], [0.06, 0.29, 0], [0.066, 0.2, 0]], 0.009, 10)];
}
export function sideSprayer() {
  const g = [lathe([[0, 0], [0.08, 0], [0.08, 0.02], [0.05, 0.035], [0.05, 0.06], [0, 0.06]])];
  g.push(lathe([[0, 0.06], [0.04, 0.06], [0.045, 0.12], [0.035, 0.3], [0.045, 0.34], [0.05, 0.38], [0.03, 0.4], [0, 0.4]]));
  g.push(tube([[0.02, 0.24, 0], [0.07, 0.27, 0], [0.09, 0.34, 0]], 0.012, 8));
  return g;
}

// the pantry's sink run under the window (plan x 31.53-33.54, y 42.95-48.60, 24 in deep, its front facing +x): a stone
// (owner, 14 Dec 2026: the pantry's grey-veined marble)
// top with an eased edge, the 27 in taupe undermount basin centred on the window, and behind it, left to right as you
// stand at it, the bridge faucet's two legs on 8 in centres (spout on the sink's centre line) and the side sprayer
// 6.5 in on from the right leg. Returns a group in feet.
export function buildPantrySink(clip, { stoneMap, repeatFt = 2 / 0.3048 } = {}) {
  const cp = { clippingPlanes: [clip] }, g = new THREE.Group(); g.name = 'PantrySink';
  const X0 = 31.53, X1 = 33.62, Z0 = -48.60, Z1 = -42.95, Y0 = 2.92, Y1 = 3.05, bt = 0.02;
  const zc = -45.755, SW = 25 / 12, SD = 16 / 12, sx = X1 - 3 / 12 - SD / 2;
  const sh = new THREE.Shape();
  sh.moveTo(X0, -Z1 - bt); sh.lineTo(X1 - bt, -Z1 - bt); sh.lineTo(X1 - bt, -Z0 + bt); sh.lineTo(X0, -Z0 + bt); sh.closePath();
  const hole = new THREE.Path();
  roundRect(SD + 2 * bt, SW + 2 * bt, 0.09 + bt).forEach(([u, v], i) => (i ? hole.lineTo(sx + u, -zc + v) : hole.moveTo(sx + u, -zc + v)));
  hole.closePath(); sh.holes.push(hole);
  const slab = new THREE.ExtrudeGeometry(sh, { depth: Y1 - Y0 - 2 * bt, bevelEnabled: true, bevelThickness: bt, bevelSize: bt, bevelSegments: 3, curveSegments: 4 });
  slab.rotateX(-Math.PI / 2); slab.translate(0, Y0 + bt, 0);
  { const P = slab.attributes.position, uv = slab.attributes.uv, s = 1 / repeatFt;   // the slab image, repeatFt to a repeat
    for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i) * s, -P.getZ(i) * s); }
  const stone = new THREE.MeshStandardMaterial({ map: stoneMap || null, color: stoneMap ? '#ffffff' : '#ece6dc', roughness: 0.22, metalness: 0, envMapIntensity: 0.7, ...cp });   // as the island's: one draw
  const sm = new THREE.Mesh(slab, stone); sm.castShadow = sm.receiveShadow = true; g.add(sm);
  const { bowl, drain } = basin(SD, SW, 9 / 12); bowl.translate(sx, Y0, zc);
  if (bowl.attributes.uv) bowl.deleteAttribute('uv'); bowl.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(bowl.attributes.position.count * 2), 2));   // as the island basin's: one draw
  g.add(new THREE.Mesh(bowl, new THREE.MeshStandardMaterial({ color: '#9d9284', roughness: 0.4, side: THREE.DoubleSide, ...cp })));
  const brass = [], put = (list, x, z) => { for (const q of list) { q.translate(x, 0, z); brass.push(q); } };
  for (const q of drain) { q.translate(sx, Y0, zc); brass.push(q); }
  const hx = sx - SD / 2 - 0.2;
  put(bridgeFaucet(8 / 12).map(q => q.translate(0, Y1, 0)), hx, zc);
  put(sideSprayer().map(q => q.translate(0, Y1, 0)), hx, zc - 4 / 12 - 6.5 / 12);
  const bg = brass.map(q => { q.deleteAttribute('uv'); return q.index ? q.toNonIndexed() : q; });
  const merged = new THREE.Mesh(mergeAll(bg), new THREE.MeshStandardMaterial({ color: '#b58c4c', metalness: 0.85, roughness: 0.32, envMapIntensity: 1.4, ...cp }));
  merged.castShadow = true; g.add(merged);
  return g;
}
function mergeAll(list) {
  let n = 0; for (const q of list) n += q.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3); let o = 0;
  for (const q of list) { if (!q.attributes.normal) q.computeVertexNormals(); P.set(q.attributes.position.array, o * 3); N.set(q.attributes.normal.array, o * 3); o += q.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); return g;   // blank uv: merges with the other metals
}
