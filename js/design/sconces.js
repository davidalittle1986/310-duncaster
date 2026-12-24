// Wall sconces from the designer's presentation (Katie Hilburn Homes, Final Full Home Presentation V5), owner 13 Dec 2026:
// "skip the ceiling-mounted lights, but all the wall sconces". Built in world feet, lit live, shades glowing warm.
//   living room   tall cone-shade brass sconces on the panel stiles at 5'-8" (p.33); double brass cones in the arched niches (p.32)
//   dining        brass picture lights over the built-in bays (p.17)
//   game room     woven scalloped task sconces at the desk (p.36)
//   bath 2        reeded glass sconces flanking the mirror (p.38)
//   outside       black gas-style lanterns at the front door and the porte cochère entry (p.4)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const FIXTURES = [
  // [kind, x, y, z, facing]: (x, y, z) is the wall point behind the backplate; facing is the way it looks into the room
  ['cone', 6.15, 5.67, -18.52, '-z'], ['cone', 13.15, 5.67, -18.52, '-z'],
  ['niche', 1.32, 8.55, -36.32, '+x'], ['niche', 1.32, 8.55, -22.16, '+x'],
  // all three shelf bays; owner, 23 Dec 2026: on the spacer rail between the shelves and the top doors (shelfwall.js)
  ['picture', 46.888, 8.80, -19.208, '-x'], ['picture', 46.888, 8.80, -16.045, '-x'], ['picture', 46.888, 8.80, -12.882, '-x'],
  // owner, 14 Dec 2026 (nook rendering): shaded brass arm sconces over the window seat, one each side of the corner
  ['arm', 48.38, 5.15, -10.05, '-x'], ['arm', 44.35, 5.15, -6.12, '-z'],
  ['woven', 49.4, 3.95, -60.64, '-z'], ['woven', 52.0, 3.95, -60.64, '-z'],
  ['reeded', 6.35, 5.4, -17.88, '+z'], ['reeded', 9.15, 5.4, -17.88, '+z'],
  ['lantern', 17.25, 6.6, -5.68, '+z'], ['lantern', 22.62, 6.6, -5.68, '+z'],
  ['lantern', 47.62, 6.4, -30.45, '+x'], ['lantern', 47.62, 6.4, -26.65, '+x'],
];
const YAW = { '+z': 0, '-z': Math.PI, '+x': Math.PI / 2, '-x': -Math.PI / 2 };

export function buildSconces(clip) {
  const cp = { clippingPlanes: [clip] };
  const brass = new THREE.MeshStandardMaterial({ color: '#b8904a', metalness: 0.85, roughness: 0.3, envMapIntensity: 1.4, ...cp });
  const iron = new THREE.MeshStandardMaterial({ name: 'LanternIron', color: '#1c1b19', metalness: 0.4, roughness: 0.55, ...cp });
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
    niche(g) {                                                    // two brass cones back to back, throwing light up and down
      g.add(cyl(0.06, 0.06, 0.32, brass, 0, 0, 0.03, 16));
      g.add(rod([0, 0, 0.03], [0, 0, 0.26], 0.025, brass));
      const up = cyl(0.17, 0.06, 0.38, brass, 0, 0.2, 0.26, 24, true), dn = cyl(0.06, 0.17, 0.38, brass, 0, -0.2, 0.26, 24, true);
      g.add(up, dn, cyl(0.15, 0.15, 0.01, bulb, 0, 0.37, 0.26), cyl(0.15, 0.15, 0.01, bulb, 0, -0.37, 0.26));
      washAt(g, 0, 2.0);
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
    lantern(g) {                                                  // black iron lantern with glass sides and a flame
      g.add(box(0.3, 0.55, 0.05, iron, 0, 0, 0.025));
      g.add(rod([0, 0.1, 0.05], [0, 0.1, 0.32], 0.035, iron));
      const L = new THREE.Group(); L.position.set(0, 0, 0.6); g.add(L);
      L.add(box(0.56, 0.05, 0.56, iron, 0, -0.55, 0));
      L.add(box(0.5, 0.9, 0.5, glass, 0, -0.08, 0));
      for (const [x, z] of [[-0.26, -0.26], [0.26, -0.26], [-0.26, 0.26], [0.26, 0.26]]) L.add(box(0.04, 0.95, 0.04, iron, x, -0.08, z));
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.32, 4), iron); cap.rotation.y = Math.PI / 4; cap.position.y = 0.55; L.add(cap);
      L.add(box(0.6, 0.06, 0.6, iron, 0, 0.39, 0), cyl(0.05, 0.05, 0.12, iron, 0, 0.75, 0, 10));
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), bulb); f.scale.set(1, 1.8, 1); f.position.y = -0.2; L.add(f);
      L.add(cyl(0.035, 0.05, 0.2, iron, 0, -0.42, 0, 10));
      washAt(g, -0.05, 2.0);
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
    for (const k of Object.keys(gg.attributes)) if (!/^(position|normal|uv)$/.test(k)) gg.deleteAttribute(k);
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
