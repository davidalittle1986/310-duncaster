// The outdoor shower (owner, 24 Dec 2026): Signature Hardware 304384, the Baywood exposed pipe shower with hand shower, in
// oil rubbed bronze with porcelain levers, on the left wall beside the pool equipment, where the owner marked it. Shapes from
// the maker's photo; only the head (4 7/8 in) and the hose (60 in) have published sizes. Drawn in the lanterns' metal, so it
// adds no draw of its own. World feet; its frame has the wall at z = 0 and the yard towards +z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lanternMetal } from './sconces.js';

export function buildOutdoorShower(clip, { x = -0.046, z = -35.9, floor = 0.11 } = {}) {
  const list = [], lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, BRONZE = lin('#5e3a28'), DARK = lin('#3b2519'), WORN = lin('#8a5538'), CHINA = lin('#f3efe6');
  const add = (geo, col) => { const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set(col, 3 * i); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); list.push(g); };
  const Y = new THREE.Vector3(0, 1, 0), V = p => new THREE.Vector3(...p);
  // a part turned on an axis from p along dir: profile [[radius, distance], ...]
  const turned = (p, dir, prof, col, seg = 20) => { const g = new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(r, h)), seg); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, V(dir).normalize())); g.translate(...p); add(g, col); };
  const tube = (pts, r, col, seg = 32, rad = 12) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(V)), seg, r, rad), col);
  const flange = (px, py, r = 0.115) => turned([px, py, 0], [0, 0, 1], [[r, 0], [r, 0.014], [r * 0.93, 0.024], [r * 0.8, 0.028], [r * 0.74, 0.04], [r * 0.45, 0.056], [0.03, 0.075]], BRONZE, 28);
  const VY = 3.55, D = 0.3, R = 0.036;                                // the valve's height, the pipe's distance off the wall, its radius
  // the valve: a turned cross body between two wall unions, a lever at each side and the diverter's in front
  for (const s of [-1, 1]) {
    flange(s * 0.26, VY); turned([s * 0.26, VY, 0.05], [0, 0, 1], [[0.03, 0], [0.03, 0.09], [0.05, 0.1], [0.055, 0.15], [0.042, 0.17], [0.042, 0.25], [0, 0.29]], BRONZE);
    turned([0, VY, D], [s, 0, 0], [[0.055, 0], [0.055, 0.05], [0.04, 0.07], [0.036, 0.12], [0.05, 0.14], [0.052, 0.2], [0.046, 0.25], [0.056, 0.27], [0.056, 0.31], [0.036, 0.33], [0.028, 0.37], [0.034, 0.39], [0.03, 0.43], [0, 0.44]], BRONZE);
    const hx = s * 0.4; turned([hx, VY, D], [0, 1, 0], [[0, -0.03], [0.022, -0.02], [0.016, 0.03], [0.024, 0.055], [0, 0.075]], WORN, 12);
    turned([hx, VY - 0.02, D], [0, -1, 0.12], [[0.014, 0], [0.02, 0.03], [0.026, 0.05]], BRONZE, 12);
    turned([hx, VY - 0.065, D + 0.005], [0, -1, 0.12], [[0.02, 0], [0.03, 0.03], [0.033, 0.12], [0.026, 0.19], [0.012, 0.205], [0, 0.207]], CHINA, 14);
  }
  turned([0, VY, D], [0, 0, 1], [[0.05, 0], [0.05, 0.07], [0.034, 0.085], [0.028, 0.13], [0.034, 0.145], [0, 0.17]], BRONZE);
  turned([0, VY - 0.02, D + 0.13], [0, -1, 0.2], [[0.014, 0], [0.024, 0.04]], BRONZE, 12); turned([0, VY - 0.06, D + 0.138], [0, -1, 0.2], [[0.018, 0], [0.028, 0.03], [0.031, 0.11], [0.024, 0.17], [0, 0.185]], CHINA, 14);
  // the riser: stepped unions at its foot, then plain pipe up and over in a crook
  const TOPY = 6.55, CR = 0.46;
  turned([0, VY, D], [0, 1, 0], [[0.05, 0.03], [0.05, 0.07], [0.036, 0.09], [0.036, 0.13], [0.052, 0.15], [0.056, 0.2], [0.044, 0.23], [0.038, 0.3], [0.05, 0.32], [0.05, 0.4], [R, 0.42]], BRONZE);
  { const pts = [[0, VY + 0.4, D], [0, 5, D], [0, TOPY - 0.2, D]]; for (let k = 0; k <= 12; k++) { const a = Math.PI * k / 12; pts.push([0, TOPY + CR * Math.sin(a), D + CR - CR * Math.cos(a)]); }
    pts.push([0, TOPY - 0.07, D + 2 * CR + 0.012]); const c = new THREE.CurvePath(), P = pts.map(V); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P, false, 'centripetal'), 72, R, 14), BRONZE); }
  // the head: a swivel ball, collars and a bell 4 7/8 in across, tipped a little back to the bather, its face pierced
  const HP = [0, TOPY - 0.07, D + 2 * CR + 0.012], hd = [0, -1, 0.16];
  turned(HP, hd, [[R, -0.01], [0.05, 0], [0.05, 0.05], [0.036, 0.06], [0.052, 0.085], [0.052, 0.105], [0.034, 0.125], [0.05, 0.14], [0.055, 0.16], [0.075, 0.18], [0.1, 0.205], [0.14, 0.235], [0.18, 0.262], [0.2, 0.275], [0.207, 0.287], [0.203, 0.3], [0.19, 0.303]], BRONZE, 32);
  turned(HP, hd, [[0.19, 0.3], [0.1, 0.308], [0, 0.31]], WORN, 32);
  // the brace: a pierced round plate, a short post and a clamp round the riser
  flange(0, 5.6, 0.105); turned([0, 5.6, 0.05], [0, 0, 1], [[0.026, 0], [0.024, 0.06], [0.036, 0.075], [0.036, 0.1], [0.024, 0.115], [0.024, 0.2]], BRONZE); turned([0, 5.555, D], [0, 1, 0], [[R, 0], [0.052, 0.006], [0.052, 0.084], [R, 0.09]], DARK);
  // the hand shower in its cradle to the right: stepped rose, arm, porcelain grip, an elbow and a small bell looking out
  const HX = 0.82, HY = 4.12, HZ = 0.27; turned([HX, HY, 0], [0, 0, 1], [[0.125, 0], [0.125, 0.012], [0.108, 0.022], [0.1, 0.034], [0.08, 0.044], [0.07, 0.056], [0.045, 0.066], [0.026, 0.08], [0.024, 0.14], [0.038, 0.155], [0.038, 0.18], [0.024, 0.195], [0.024, 0.23]], BRONZE, 28);
  turned([HX, HY - 0.05, HZ], [0, 1, 0], [[0.026, 0], [0.046, 0.01], [0.046, 0.09], [0.036, 0.11], [0.05, 0.13], [0.03, 0.15]], BRONZE);
  turned([HX, HY + 0.09, HZ], [0, 1, 0.1], [[0.024, 0], [0.036, 0.02], [0.042, 0.12], [0.044, 0.22], [0.038, 0.34], [0.026, 0.4]], CHINA, 18);
  tube([[HX, HY + 0.47, HZ + 0.04], [HX, HY + 0.57, HZ + 0.055], [HX, HY + 0.655, HZ + 0.1], [HX, HY + 0.69, HZ + 0.19]], 0.024, BRONZE, 16, 10);
  turned([HX, HY + 0.688, HZ + 0.18], [0, -0.12, 1], [[0.024, 0], [0.036, 0.01], [0.036, 0.03], [0.026, 0.045], [0.05, 0.065], [0.09, 0.085], [0.118, 0.1], [0.124, 0.115], [0.118, 0.13], [0.108, 0.132]], BRONZE, 28); turned([HX, HY + 0.688, HZ + 0.18], [0, -0.12, 1], [[0.11, 0.13], [0, 0.136]], WORN, 28);
  // the hose: 60 in, hanging in a loop from the grip to the valve's outlet, ribbed
  { const c = new THREE.CatmullRomCurve3([[HX, HY - 0.05, HZ], [HX, 3.4, HZ + 0.01], [HX - 0.02, 2.7, HZ + 0.03], [HX - 0.17, 2.12, HZ + 0.05], [0.41, 1.93, HZ + 0.06], [0.16, 2.12, HZ + 0.05], [0.02, 2.7, HZ + 0.03], [0, 3.1, D], [0, VY - 0.2, D]].map(V)), g = new THREE.TubeGeometry(c, 170, 0.024, 8), P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i <= 170; i++) if (i & 1) for (let j = 0; j <= 8; j++) { const k = i * 9 + j; P.setXYZ(k, P.getX(k) - N.getX(k) * 0.006, P.getY(k) - N.getY(k) * 0.006, P.getZ(k) - N.getZ(k) * 0.006); } g.computeVertexNormals(); add(g, WORN); }
  turned([0, VY - 0.02, D], [0, -1, 0], [[0.05, 0], [0.05, 0.06], [0.036, 0.08], [0.05, 0.1], [0.05, 0.15], [0.03, 0.2], [0.026, 0.26]], BRONZE);
  const m = new THREE.Mesh(mergeGeometries(list), lanternMetal(clip)); m.castShadow = true; const g = new THREE.Group(); g.name = 'OutdoorShower'; g.add(m);
  m.position.set(x, floor - 0.11, z); m.rotation.y = -Math.PI / 2; return g;
}
