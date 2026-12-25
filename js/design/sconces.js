// Wall sconces from the designer's presentation (Katie Hilburn Homes, Final Full Home Presentation V5), owner 13 Dec 2026:
// "skip the ceiling-mounted lights, but all the wall sconces". Built in world feet, lit live, shades glowing warm.
//   living room   tall cone-shade brass sconces on the panel stiles at 5'-8" (p.33); a pair of brass cones on splayed arms in the arched niches (p.32)
//   dining        brass picture lights over the built-in bays (p.17)
//   game room     woven scalloped task sconces at the desk (p.36)
//   bath 2        reeded glass sconces flanking the mirror (p.38)
//   outside       copper gas lanterns with black gooseneck brackets: on the brick either side of the cast stone at the front
//                 door (p.7; owner, 24 Dec 2026) and at the porte cochère entry (p.4)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const FIXTURES = [
  // [kind, x, y, z, facing]: (x, y, z) is the wall point behind the backplate; facing is the way it looks into the room
  ['cone', 6.15, 5.67, -18.52, '-z'], ['cone', 13.15, 5.67, -18.52, '-z'],
  ['niche', 1.32, 8.55, -36.32, '+x'], ['niche', 1.32, 8.55, -22.16, '+x'],
  // the kitchen window's pair, on the towers' inner sides (owner, 24 Dec 2026; elevation sheet 9: 6'-0" up, 9 in off the wall)
  ['kitchen', 24.395, 6.0, -41.99, '+x'], ['kitchen', 30.545, 6.0, -41.99, '-x'],
  // all three shelf bays; owner, 23 Dec 2026: on the spacer rail between the shelves and the top doors (shelfwall.js)
  ['picture', 46.888, 8.80, -19.208, '-x'], ['picture', 46.888, 8.80, -16.045, '-x'], ['picture', 46.888, 8.80, -12.882, '-x'],
  // owner, 14 Dec 2026 (nook rendering): shaded brass arm sconces over the window seat, one each side of the corner
  ['arm', 48.38, 5.15, -10.05, '-x'], ['arm', 44.35, 5.15, -6.12, '-z'],
  ['woven', 49.4, 3.95, -60.64, '-z'], ['woven', 52.0, 3.95, -60.64, '-z'],
  ['reeded', 6.35, 5.4, -17.88, '+z'], ['reeded', 9.15, 5.4, -17.88, '+z'],
  ['lantern', 14.57, 6.62, 0.13, '+z'], ['lantern', 25.3, 6.62, 0.13, '+z'],
  ['lantern', 47.87, 6.5, -31.0, '+x'], ['lantern', 47.87, 6.5, -26.1, '+x'],
];
const YAW = { '+z': 0, '-z': Math.PI, '+x': Math.PI / 2, '-x': -Math.PI / 2 };

// the lanterns' metal: one draw for copper, black iron and brass, told apart by vertex colour (the outdoor shower shares it)
export const lanternMetal = clip => new THREE.MeshStandardMaterial({ name: 'LanternIron', color: '#ffffff', vertexColors: true, metalness: 0.45, roughness: 0.45, envMapIntensity: 1.1, clippingPlanes: [clip] });

export function buildSconces(clip) {
  const cp = { clippingPlanes: [clip] };
  const brass = new THREE.MeshStandardMaterial({ color: '#b8904a', metalness: 0.85, roughness: 0.3, envMapIntensity: 1.4, ...cp });
  const iron = lanternMetal(clip);
  const glow = (c, i) => new THREE.MeshStandardMaterial({ color: c, emissive: '#ffd9a0', emissiveIntensity: i, roughness: 0.9,
    side: THREE.DoubleSide, ...cp });
  const linen = glow('#f4ede0', 0.75), bulb = glow('#fff1d6', 1.0);   // shared, so each kind of part is one draw
  const reed = new THREE.MeshStandardMaterial({ color: '#f6f1e6', emissive: '#ffe1b0', emissiveIntensity: 0.8, roughness: 0.25,
    transparent: true, opacity: 0.92, ...cp });
  const woven = new THREE.MeshStandardMaterial({ color: '#b48650', emissive: '#ffb860', emissiveIntensity: 0.18, roughness: 0.95,
    side: THREE.DoubleSide, map: wovenTex(), ...cp });
    const glass = new THREE.MeshStandardMaterial({ color: '#f3e2c4', emissive: '#ffcf8a', emissiveIntensity: 0.35, transparent: true,
    opacity: 0.35, roughness: 0.05, depthWrite: false, ...cp });
  const wash = new THREE.MeshBasicMaterial({ map: washTex(), color: '#ffdcae', transparent: true, opacity: 0.55, depthWrite: false,
    blending: THREE.AdditiveBlending, ...cp });

  const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };
  const cyl = (rt, rb, h, m, x = 0, y = 0, z = 0, seg = 24, open = false) => {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), m); o.position.set(x, y, z); return o; };
  const rod = (a, b, r, m) => {                                   // a brass rod between two local points
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), o = cyl(r, r, A.distanceTo(B), m, 0, 0, 0, 10);
    o.position.copy(A).add(B).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); return o; };
  const washAt = (g, y, s) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(s, s * 1.3), wash); p.position.set(0, y, 0.012); g.add(p); };

  // each builder works in a frame with the wall at z = 0 and the room towards +z
  const make = {
    cone(g) {                                                     // square plate, upright stem, tall tapered linen shade
      g.add(box(0.36, 0.36, 0.05, brass, 0, 0, 0.025));
      g.add(rod([0, 0, 0.05], [0, 0, 0.3], 0.025, brass));
      g.add(cyl(0.028, 0.028, 1.25, brass, 0, 0.25, 0.3, 10));
      g.add(cyl(0.16, 0.22, 0.62, linen, 0, 1.12, 0.3, 28, true));
      washAt(g, 1.0, 1.7);
    },
    kitchen(g) {                                                  // round plate, a short arm turned up, a small linen drum taper
      const lat = (P, seg = 24) => new THREE.Mesh(new THREE.LatheGeometry(P.map(p => new THREE.Vector2(...p)), seg), brass);
      g.add(lat([[0.21, 0], [0.205, 0.024], [0.19, 0.034], [0.07, 0.04], [0.05, 0.05], [0, 0.05]], 32).rotateX(Math.PI / 2));
      const arm = new THREE.CatmullRomCurve3([[0, 0, 0.04], [0, 0, 0.2], [0, 0.005, 0.28], [0, 0.04, 0.325], [0, 0.1, 0.33], [0, 0.26, 0.33]].map(p => new THREE.Vector3(...p)));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(arm, 28, 0.02, 10), brass));
      const cup = lat([[0.02, 0], [0.042, 0.02], [0.046, 0.05], [0.03, 0.06], [0.03, 0.2], [0, 0.2]]); cup.position.set(0, 0.24, 0.33); g.add(cup);
      g.add(cyl(0.165, 0.245, 0.56, linen, 0, 0.62, 0.33, 32, true)); washAt(g, 0.55, 1.4);
    },
    niche(g) {                                                    // elevation sheet 6 and presentation p.32: a round rose, two short arms splayed up and
      const lat = (P, seg = 28) => new THREE.Mesh(new THREE.LatheGeometry(P.map(p => new THREE.Vector2(...p)), seg), brass);   // out to swivels, a long brass cone hung from each
      g.add(lat([[0.21, 0], [0.21, 0.02], [0.19, 0.035], [0.1, 0.045], [0.085, 0.09], [0.055, 0.12], [0, 0.125]], 36).rotateX(Math.PI / 2));
      for (const s of [-1, 1]) {
        const J = [s * 0.43, 0.24, 0.36], tilt = s * 0.24;
        g.add(rod([s * 0.03, 0.01, 0.09], J, 0.021, brass)); const b = new THREE.Mesh(new THREE.SphereGeometry(0.043, 16, 12), brass); b.position.set(...J); g.add(b);
        const h = new THREE.Group(); h.position.set(...J); h.rotation.set(-0.12, 0, tilt); g.add(h);                          // the head swings out from the wall and away from its twin
        h.add(lat([[0.265, -0.86], [0.27, -0.855], [0.085, -0.1], [0.075, -0.07], [0.05, -0.05], [0.046, 0.03], [0.02, 0.05], [0, 0.052]], 40));
        h.add(new THREE.Mesh(new THREE.LatheGeometry([[0.262, -0.858], [0.078, -0.12], [0, -0.115]].map(p => new THREE.Vector2(...p)), 40), linen), cyl(0.07, 0.05, 0.12, bulb, 0, -0.5, 0, 14));
        const c = new THREE.CatmullRomCurve3([[s * 0.03, 0.06, 0.1], [s * 0.1, 0.26, 0.2], [s * 0.28, 0.42, 0.33], [s * 0.41, 0.4, 0.37], [s * 0.43, 0.29, 0.36]].map(p => new THREE.Vector3(...p)));
        const cord = new THREE.Mesh(new THREE.TubeGeometry(c, 22, 0.0095, 6), iron); cord.geometry = cord.geometry.toNonIndexed();   // its black cord
        cord.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cord.geometry.attributes.position.count * 3).fill(0.012), 3)); g.add(cord);
        const w = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.0), wash); w.position.set(s * 0.62, -1.15, 0.012); g.add(w);
      }
    },
    picture(g) {                                                  // a long half-round brass hood on two arms
      g.add(box(0.5, 0.14, 0.04, brass, 0, 0, 0.02));
      for (const s of [-0.18, 0.18]) g.add(rod([s, 0, 0.04], [s, 0.12, 0.42], 0.018, brass));
      const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.0, 20, 1, false, 0, Math.PI), brass);
      hood.rotation.z = Math.PI / 2; hood.rotation.x = Math.PI; hood.position.set(0, 0.16, 0.46); g.add(hood);
      const lens = box(1.9, 0.01, 0.12, bulb, 0, 0.12, 0.46); g.add(lens);
      for (const s of [-1, 1]) g.add(cyl(0.11, 0.11, 0.02, brass, s * 1.0, 0.16, 0.46).rotateZ(Math.PI / 2));
      // the light lands on the back of the bay (1.4 ft behind the face frame), not in mid-air in front of the shelves;
      // the blob's upper half falls behind the upper cabinets, leaving a wash that fades downward from the lamp
      const w = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 3.4), wash); w.position.set(0, -0.73, -1.29); g.add(w);
    },
    arm(g) {                                                      // small round plate, a swan arm up and out, linen bell shade
      g.add(cyl(0.12, 0.12, 0.035, brass, 0, 0, 0.018, 24).rotateX(Math.PI / 2));
      g.add(rod([0, -0.04, 0.035], [0, -0.06, 0.22], 0.02, brass), rod([0, -0.06, 0.22], [0, 0.12, 0.36], 0.02, brass));
      g.add(cyl(0.045, 0.035, 0.09, brass, 0, 0.17, 0.36, 16));
      g.add(cyl(0.012, 0.012, 0.16, brass, 0, 0.29, 0.36, 8));
      g.add(cyl(0.12, 0.19, 0.3, linen, 0, 0.36, 0.36, 28, true));
      washAt(g, 0.3, 1.3);
    },
    woven(g) {                                                    // round plate, short arm, scalloped rattan shade
      g.add(cyl(0.14, 0.14, 0.04, brass, 0, 0, 0.02, 24).rotateX(Math.PI / 2));
      g.add(rod([0, 0, 0.04], [0, 0.12, 0.42], 0.022, brass));
      const sh = new THREE.Mesh(scallopShade(0.1, 0.27, 0.5), woven); sh.position.set(0, 0.12, 0.5); g.add(sh);
      g.add(cyl(0.05, 0.05, 0.12, bulb, 0, 0.02, 0.5, 12));
      washAt(g, 0.2, 1.4);
    },
    reeded(g) {                                                   // slim brass plate holding a fluted glass cylinder
      g.add(box(0.16, 0.62, 0.04, brass, 0, 0, 0.02));
      g.add(rod([0, 0, 0.04], [0, 0, 0.27], 0.02, brass));
      const tube = new THREE.Mesh(fluted(0.15, 0.62, 18), reed); tube.position.set(0, 0, 0.27); g.add(tube);
      g.add(cyl(0.16, 0.16, 0.04, brass, 0, 0.33, 0.27), cyl(0.16, 0.16, 0.04, brass, 0, -0.33, 0.27));
      washAt(g, 0, 1.5);
    },
    lantern(g) {                                                  // the swatch's copper lantern, 12 in across and 25 in tall, on a gooseneck
      const part = (geo, hex, k = 1) => { const q = geo.index ? geo.toNonIndexed() : geo, n = q.attributes.position.count, c = new THREE.Color(hex), a = new Float32Array(n * 3), N = q.attributes.normal;
        for (let i = 0; i < n; i++) { const f = k * (0.9 + 0.12 * N.getY(i)); a.set([c.r * f, c.g * f, c.b * f], 3 * i); } q.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.add(new THREE.Mesh(q, iron)); };
      const COPPER = '#613620', ROOF = '#6d3c22', BLACK = '#1d1b1a', Z = 0.5;
      const loft = P => { const pos = [], uv = [], C = [[-1, 1], [1, 1], [1, -1], [-1, -1]];                                      // a square section swept up [half width, y]
        for (let i = 0; i < P.length - 1; i++) for (let s = 0; s < 4; s++) { const [a, b] = [C[s], C[(s + 1) % 4]], V = (c, [h, y]) => [c[0] * h, y, Z + c[1] * h], q = [V(a, P[i]), V(b, P[i]), V(b, P[i + 1]), V(a, P[i + 1])];
          for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...q[k]); uv.push(0, 0); } }
        const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); o.computeVertexNormals(); return o; };
      const lathe = (P, seg = 20) => { const o = new THREE.LatheGeometry(P.map(p => new THREE.Vector2(...p)), seg); o.translate(0, 0, Z); return o; };
      const bar = (a, b, w) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), o = new THREE.BoxGeometry(w, A.distanceTo(B), w); o.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())); o.translate(...A.add(B).multiplyScalar(0.5).toArray()); return o; };
      const h0 = 0.25, h1 = 0.375, y0 = -0.62, y1 = 0.2;                                                                          // the cage: narrower at its foot
      for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) part(bar([a * h0, y0, Z + b * h0], [a * h1, y1, Z + b * h1], 0.036), COPPER);
      for (const [h, y, w] of [[h0, y0, 0.05], [h1, y1 - 0.02, 0.045]]) for (const s of [-1, 1]) { part(bar([-h, y, Z + s * h], [h, y, Z + s * h], w), COPPER); part(bar([s * h, y, Z - h], [s * h, y, Z + h], w), COPPER); }
      { const o = new THREE.BoxGeometry(2 * h0, 0.02, 2 * h0); o.translate(0, y0, Z); part(o, COPPER, 0.6); }
      part(loft([[0.33, 0.19], [0.445, 0.19], [0.45, 0.205], [0.4, 0.235], [0.35, 0.275], [0.31, 0.33], [0.285, 0.4], [0.27, 0.48], [0.25, 0.55], [0.215, 0.61], [0.165, 0.655], [0.12, 0.675], [0.12, 0.7], [0, 0.7]]), ROOF);   // the bell roof
      part(lathe([[0.1, 0.7], [0.095, 0.81], [0.17, 0.82], [0.175, 0.835], [0.16, 0.85], [0.11, 0.885], [0.05, 0.905], [0.02, 0.915], [0.018, 0.94], [0.034, 0.96], [0.03, 0.985], [0.022, 1.0], [0.03, 1.03], [0.016, 1.07], [0, 1.09]]), ROOF, 0.95);
      { const o = new THREE.BoxGeometry(0.46, 0.62, 0.03); o.translate(0, -0.12, 0.17); part(o, BLACK); const w = new THREE.BoxGeometry(0.34, 0.5, 0.05); w.translate(0, -0.12, 0.025); part(w, BLACK); part(bar([0, 0.02, 0.05], [0, 0.02, 0.17], 0.1), BLACK); }
      { const P = [[0, -0.25, Z - 0.06], [0, -0.7, Z - 0.06], [0, -0.94, Z - 0.1], [0, -1.03, Z - 0.2], [0, -0.94, Z - 0.3], [0, -0.7, Z - 0.33], [0, -0.42, Z - 0.35], [0, -0.3, 0.05]].map(p => new THREE.Vector3(...p));
        part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 36, 0.019, 8), BLACK); }                                         // the gooseneck, down and back to the wall
      part(new THREE.CylinderGeometry(0.018, 0.026, 0.26, 10).translate(0, -0.47, Z), '#b98f3f'); part(new THREE.BoxGeometry(0.2, 0.03, 0.05).translate(0, -0.25, Z - 0.03), BLACK);
      for (const [x, k, t] of [[-0.075, 0.75, 0.35], [-0.028, 1.1, 0.12], [0.028, 1.0, -0.12], [0.075, 0.8, -0.35]]) { const f = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.016, 0.02], [0.02, 0.05], [0.012, 0.1], [0, 0.16]].map(p => new THREE.Vector2(...p)), 10), bulb);   // the flames
        f.scale.setScalar(k); f.position.set(x, -0.235, Z - 0.03); f.rotation.z = t; g.add(f); }
      { const o = loft([[h0, y0 + 0.02], [h1, y1 - 0.03]]); g.add(new THREE.Mesh(o, glass)); }
      washAt(g, -0.1, 2.2);
    },
  };

  const all = new THREE.Group(); all.name = 'Sconces';
  for (const [kind, x, y, z, face] of FIXTURES) {
    const g = new THREE.Group(); make[kind](g);
    g.position.set(x, y, z); g.rotation.y = YAW[face]; all.add(g);
  }
  // one draw per material: bake every part's placement into merged geometry
  all.updateMatrixWorld(true);
  const byMat = new Map();
  all.traverse(o => { if (o.isMesh) { const gg = o.geometry.index ? o.geometry.clone() : o.geometry.clone(); gg.applyMatrix4(o.matrixWorld);
    for (const k of Object.keys(gg.attributes)) if (!/^(position|normal|uv)$/.test(k) && !(k === 'color' && o.material === iron)) gg.deleteAttribute(k);
    (byMat.get(o.material) || byMat.set(o.material, []).get(o.material)).push(gg); } });
  const out = new THREE.Group(); out.name = 'Sconces';
  for (const [m, geos] of byMat) { const mesh = new THREE.Mesh(mergeGeometries(geos), m); mesh.renderOrder = m === wash ? 2 : 0; out.add(mesh); }
  return out;
}

// a tapered shade whose lower rim is scalloped
function scallopShade(rt, rb, h, n = 9, seg = 72) {
  const pos = [], idx = [], uv = [];
  for (let i = 0; i <= seg; i++) {
    const a = i / seg * Math.PI * 2, sc = 0.06 * Math.abs(Math.sin(a * n / 2));
    pos.push(rt * Math.sin(a), h / 2, rt * Math.cos(a), rb * Math.sin(a), -h / 2 + sc, rb * Math.cos(a));
    uv.push(i / seg * 4, 1, i / seg * 4, 0);
    if (i < seg) { const k = 2 * i; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// a fluted (reeded) cylinder: radius ripples around the circumference
function fluted(r, h, flutes) {
  const g = new THREE.CylinderGeometry(r, r, h, flutes * 6, 1, false), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), z = P.getZ(i), a = Math.atan2(x, z), rr = Math.hypot(x, z); if (rr < 1e-4) continue;
    const k = (r * (1 - 0.06 * Math.abs(Math.cos(a * flutes / 2)))) / rr; P.setX(i, x * k); P.setZ(i, z * k);
  }
  g.computeVertexNormals(); return g;
}
function wovenTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#c49862'; x.fillRect(0, 0, 128, 128);
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
    x.fillStyle = (i + j) % 2 ? '#a7773f' : '#d8b07a';
    if ((i + j) % 2) x.fillRect(i * 8 + 1, j * 8, 6, 8); else x.fillRect(i * 8, j * 8 + 1, 8, 6);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 3); return t;
}
function washTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
