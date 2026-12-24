// The kitchen range (owner, 24 Dec 2026: "the stove is the 60 in"): a Wolf 60 in dual-fuel range filling the 5'-0" opening
// between the drawer bases, no fillers. The front is read off the designer's elevation, sheet 8: two equal 30 in ovens, ten
// knobs with four buttons between the middle pair, a kick panel over legs. On top, six burners with an 11 in charbroiler
// and an 11 in griddle in the wide centre section (Wolf DF60650CG). Red knobs as on the owner's first range.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { brushedMap } from './outdoorkitchen.js';

const IN = 1 / 12, W = 59.875, D = 28.75;       // published width; depth to the door face (in)

function badgeMap() {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 72; const c = cv.getContext('2d');
  c.fillStyle = '#d5d7d9'; c.fillRect(0, 0, 256, 72); c.fillStyle = '#17181a'; c.fillRect(5, 5, 246, 62);
  c.fillStyle = '#e9eaeb'; c.font = '900 46px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.setTransform(1.25, 0, 0, 1, 128, 38); c.fillText('WOLF', 0, 0);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// xWall: the wall behind; z0, z1: the opening's ends, z0 on the left as you face the range (it faces -x)
export function buildRange(clip, { xWall, z0, z1 }) {
  const cp = { clippingPlanes: [clip] }, g = new THREE.Group(); g.name = 'Range60';
  const xf = xWall - D * IN, zl = (z0 + z1) / 2 - W / 2 * IN;
  const parts = { steel: [], dark: [], red: [], badge: [] };
  const mats = {
    steel: new THREE.MeshStandardMaterial({ map: brushedMap(), color: '#e2e4e6', metalness: 0.6, roughness: 0.32, envMapIntensity: 0.85, emissive: '#1d1f22', ...cp }),
    dark: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15, envMapIntensity: 0.7, ...cp }),
    red: new THREE.MeshStandardMaterial({ color: '#8c0911', roughness: 0.3, envMapIntensity: 0.8, ...cp }),
    badge: new THREE.MeshStandardMaterial({ map: badgeMap(), roughness: 0.4, metalness: 0.2, ...cp }),
  };
  // every part is drawn in the range's own inches: u from its left edge, d back from the door face, y up from the floor
  const place = (geo, m, col) => {
    const q = geo.index ? geo.toNonIndexed() : geo;
    if (m === 'dark') { const c = new THREE.Color(col || '#1b1b1c'), n = q.attributes.position.count, a = new Float32Array(3 * n); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], 3 * i); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
    parts[m].push(q);
  };
  const box = (u0, u1, y0, y1, d0, d1, m = 'steel', { r = 0, col } = {}) => {
    const w = d1 - d0, h = y1 - y0, l = u1 - u0;
    const b = r ? new RoundedBoxGeometry(w * IN, h * IN, l * IN, 2, Math.min(r, w / 2.01, h / 2.01, l / 2.01) * IN) : new THREE.BoxGeometry(w * IN, h * IN, l * IN);
    b.translate(xf + (d0 + d1) / 2 * IN, (y0 + y1) / 2 * IN, zl + (u0 + u1) / 2 * IN);
    if (m === 'steel') {                                 // the brushing runs level along the front, at one scale everywhere
      const P = b.attributes.position, N = b.attributes.normal, U = b.attributes.uv;
      for (let i = 0; i < P.count; i++) Math.abs(N.getX(i)) > 0.5 ? U.setXY(i, P.getZ(i), P.getY(i)) : Math.abs(N.getY(i)) > 0.5 ? U.setXY(i, P.getZ(i), P.getX(i)) : U.setXY(i, P.getX(i), P.getY(i));
    }
    place(b, m, col);
  };
  const turned = (u, y, prof, m, seg = 28, col) => {      // turned on an axis pointing out of the front; prof: [radius, proud]
    const b = new THREE.LatheGeometry(prof.map(([r, p]) => new THREE.Vector2(r * IN, p * IN)), seg);
    b.rotateZ(Math.PI / 2); b.translate(xf, y * IN, zl + u * IN); place(b, m, col);
  };
  const disc = (u, d, y0, y1, r0, r1, col) => { const b = new THREE.CylinderGeometry(r1 * IN, r0 * IN, (y1 - y0) * IN, 28); b.translate(xf + d * IN, (y0 + y1) / 2 * IN, zl + u * IN); place(b, 'dark', col); };

  // legs, the kick panel, the carcass
  for (const u of [2.6, W / 2, W - 2.6]) for (const d of [3, D - 3]) { const b = new THREE.CylinderGeometry(0.75 * IN, 0.9 * IN, 2.9 * IN, 18); b.translate(xf + d * IN, 1.45 * IN, zl + u * IN); place(b, 'steel'); }
  box(0, W, 2.7, 33.2, 1.6, D);
  box(0.9, W - 0.9, 2.8, 7.0, 0.5, 1.7, 'steel', { r: 0.12 });
  box(0.6, W - 0.6, 7.0, 28.3, 1.3, 1.65, 'dark', { col: '#101011' });   // the shadow gaps round the doors
  // two equal oven doors, each a slab with a framed window, a tubular handle on end posts and the maker's badge
  for (const [a, b] of [[0.9, 29.4], [W - 29.4, W - 0.9]]) {
    const c = (a + b) / 2, wa = c - 10.5, wb = c + 10.5, ya = 11.5, yb = 23.4, y0 = 7.3, y1 = 27.7;
    box(a, wa, y0, y1, 0, 1.4, 'steel', { r: 0.1 }); box(wb, b, y0, y1, 0, 1.4, 'steel', { r: 0.1 });
    box(wa - 0.12, wb + 0.12, y0, ya, 0, 1.4); box(wa - 0.12, wb + 0.12, yb, y1, 0, 1.4);
    const f = 0.95;                                      // the window's raised, softly rounded frame
    box(wa, wb, ya, ya + f, -0.35, 0.6, 'steel', { r: 0.22 }); box(wa, wb, yb - f, yb, -0.35, 0.6, 'steel', { r: 0.22 });
    box(wa, wa + f, ya, yb, -0.35, 0.6, 'steel', { r: 0.22 }); box(wb - f, wb, ya, yb, -0.35, 0.6, 'steel', { r: 0.22 });
    box(wa + f - 0.1, wb - f + 0.1, ya + f - 0.1, yb - f + 0.1, 0.2, 0.4, 'dark', { col: '#0d0e10' });
    box(wa + 2.2, wb - 2.2, ya + 2.0, yb - 2.0, 0.16, 0.2, 'dark', { col: '#1f2124' });      // the clear pane in its black border
    const h = new THREE.CylinderGeometry(0.62 * IN, 0.62 * IN, (b - a - 0.6) * IN, 24); h.rotateX(Math.PI / 2);
    { const U = h.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getY(i) * 2.2, U.getX(i) * 0.32); }   // brushed along its length
    h.translate(xf - 2.3 * IN, 25.9 * IN, zl + c * IN); place(h, 'steel');
    for (const u of [a + 1.1, b - 1.1]) box(u - 0.75, u + 0.75, 25.0, 26.8, -3.0, 0.1, 'steel', { r: 0.25 });
    const p = new THREE.PlaneGeometry(6.2 * IN, 1.7 * IN); p.rotateY(-Math.PI / 2); p.translate(xf - 0.06 * IN, 9.15 * IN, zl + c * IN); place(p, 'badge');
    box(c - 3.1, c + 3.1, 8.3, 10.0, -0.05, 0.1);
  }
  // the control panel: ten red knobs in steel bezels, four buttons between the middle pair
  box(0.9, W - 0.9, 28.5, 33.1, 0, 1.7, 'steel', { r: 0.15 });
  for (const u of [3.4, 7.1, 14.4, 18.2, 25.3, 34.6, 41.7, 45.4, 52.75, 56.45]) {
    turned(u, 30.7, [[1.42, 0], [1.42, 0.12], [1.3, 0.22], [1.0, 0.22]], 'steel');
    turned(u, 30.7, [[1.2, 0.2], [1.2, 0.5], [1.1, 0.62], [0.98, 0.66], [0.9, 1.5], [0.8, 1.62], [0, 1.64]], 'red');
    box(u - 0.2, u + 0.2, 29.72, 31.68, -1.86, -1.5, 'red', { r: 0.12 });                    // the grip
    box(u - 0.05, u + 0.05, 31.05, 31.6, -1.9, -1.8, 'steel');                              // its mark
  }
  for (const u of [27.9, 29.25, 30.6, 31.95]) turned(u, 30.7, [[0.45, 0], [0.45, 0.14], [0.36, 0.22], [0, 0.22]], 'steel', 18);
  // the cooktop: a rounded front landing over the panel, a steel pan, low sides and the back trim
  box(0, W, 33.2, 36.0, -0.35, 2.2, 'steel', { r: 0.45 });
  box(0, W, 33.2, 35.4, 2.0, D);
  box(0, 0.7, 35.3, 36.1, 1.8, D - 1); box(W - 0.7, W, 35.3, 36.1, 1.8, D - 1);
  box(0, W, 33.2, 37.4, D - 1.6, D, 'steel', { r: 0.15 });
  const d0 = 2.6, d1 = D - 2.1, iron = '#1a1a1b', t = 0.42, y0 = 36.45, y1 = 37.15;
  const bar = (u0, u1, a, b, lo = y0) => box(u0, u1, lo, y1, a, b, 'dark', { col: iron });
  const burners = (a, b) => {
    const c = (a + b) / 2, m = (d0 + d1) / 2;
    bar(a, b, d0, d0 + t); bar(a, b, d1 - t, d1); bar(a, a + t, d0, d1); bar(b - t, b, d0, d1); bar(a, b, m - t / 2, m + t / 2);
    for (const u of [a, b - t]) for (const d of [d0, m - t / 2, d1 - t]) box(u, u + t, 35.4, y0, d, d + t, 'dark', { col: iron });   // its feet
    for (const [lo, hi] of [[d0, m], [m, d1]]) { const d = (lo + hi) / 2;
      disc(c, d, 35.4, 35.65, 2.5, 2.4, '#8d9093'); disc(c, d, 35.65, 36.05, 1.95, 1.85, '#55575a'); disc(c, d, 36.05, 36.35, 1.7, 1.55, '#141415');
      bar(a, c - 1.0, d - t / 2, d + t / 2); bar(c + 1.0, b, d - t / 2, d + t / 2);             // four fingers toward the flame
      bar(c - t / 2, c + t / 2, lo, d - 1.0); bar(c - t / 2, c + t / 2, d + 1.0, hi); }
  };
  burners(1.3, 13.1); burners(13.3, 25.1); burners(W - 13.1, W - 1.3);
  { const a = 25.4, b = 35.8;                            // the charbroiler: ridged iron over a dark well
    box(a, b, 35.4, 35.7, d0, d1, 'dark', { col: '#0c0c0d' }); bar(a, b, d0, d0 + 0.5, 35.6); bar(a, b, d1 - 0.5, d1, 35.6);
    for (let i = 0; i < 18; i++) { const u = a + 0.2 + i * (b - a - 0.4) / 17; bar(u - 0.16, u + 0.16, d0, d1, 36.0); } }
  { const a = 36.1, b = W - 13.4;                        // the griddle: a steel plate in a raised guard, a grease trough in front
    box(a, b, 35.4, 36.5, d0 + 2.2, d1, 'dark', { col: '#8b8d90' }); box(a, b, 35.4, 35.8, d0, d0 + 2.2, 'dark', { col: '#4c4e51' });
    box(a, a + 0.25, 35.4, 37.2, d0, d1); box(b - 0.25, b, 35.4, 37.2, d0, d1); box(a, b, 35.4, 37.2, d1 - 0.25, d1); box(a, b, 35.4, 36.6, d0, d0 + 0.25); }
  { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 4; const c = cv.getContext('2d'), gr = c.createLinearGradient(0, 0, 64, 0);   // the shade beneath
    gr.addColorStop(0, 'rgba(24,17,10,0)'); gr.addColorStop(0.25, 'rgba(24,17,10,0.45)'); gr.addColorStop(0.5, 'rgba(18,13,8,0.85)'); gr.addColorStop(1, 'rgba(14,10,6,0.95)');
    c.fillStyle = gr; c.fillRect(0, 0, 64, 4); const pl = new THREE.PlaneGeometry(18 * IN, W * IN); pl.rotateX(-Math.PI / 2); pl.translate(xf + 6 * IN, 0.034, zl + W / 2 * IN);
    g.add(new THREE.Mesh(pl, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, ...cp }))); }
  for (const [k, list] of Object.entries(parts)) { const o = new THREE.Mesh(mergeGeometries(list, false), mats[k]); o.castShadow = o.receiveShadow = true; g.add(o); }
  return g;
}
