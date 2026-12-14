// Game room media wall (owner, 13 Dec 2026): a Samsung Frame TV in the open bay between the bookcases, and the
// cabinet fronts given their detail - Shaker frames with a stepped inner edge on every door, and polished-nickel
// hardware as in the presentation (p.36: bar pulls on the base doors, octagonal knobs on the uppers).
// Measured from the model, world feet; the wall is at x 55.5 and the room is towards -x.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const LOWER = { x: 54.03, y0: 0.04, y1: 2.40, z0: -73.11, z1: -62.29, n: 6 };    // base cabinet fronts
const UPPER = { x: 54.55, y0: 7.47, y1: 8.81, z0: -70.12, z1: -65.11, n: 3 };    // doors over the TV bay
const BAY = { x: 55.45, y0: 2.52, y1: 7.44, z0: -70.12, z1: -65.11 };            // TV bay back

export function buildGameRoom(clip, art) {
  const cp = { clippingPlanes: [clip], toneMapped: false };
  // painted trim drawn at the tones French Toile shows on these fronts (the baked doors), lit from the window side
  const face = new THREE.MeshBasicMaterial({ color: '#919da3', ...cp });
  const lit = new THREE.MeshBasicMaterial({ color: '#a9b4b9', ...cp });
  const shade = new THREE.MeshBasicMaterial({ color: '#6c777d', ...cp });
  const nickel = new THREE.MeshStandardMaterial({ color: '#d9d9d4', metalness: 1, roughness: 0.18, envMapIntensity: 1.5, clippingPlanes: [clip] });
  const oak = new THREE.MeshStandardMaterial({ color: '#c9a678', roughness: 0.62, clippingPlanes: [clip] });
  const screen = new THREE.MeshBasicMaterial({ map: art, color: '#e9e6df', clippingPlanes: [clip] });
  const parts = new Map(), put = (geo, m) => (parts.get(m) || parts.set(m, []).get(m)).push(geo);
  // a box on a front: z along the wall, y up, d = how far it stands proud of the face at x (towards -x)
  const slab = (x, z0, z1, y0, y1, d, m) => { const g = new THREE.BoxGeometry(d, y1 - y0, z1 - z0); g.translate(x - d / 2, (y0 + y1) / 2, (z0 + z1) / 2); put(g, m); };

  const shaker = (F, pull) => {
    const w = (F.z1 - F.z0) / F.n, gap = 0.012;
    for (let i = 0; i < F.n; i++) {
      const z0 = F.z0 + i * w + gap, z1 = F.z0 + (i + 1) * w - gap, y0 = F.y0, y1 = F.y1, s = 0.2, t = 0.022;   // 2.4" stiles and rails
      slab(F.x, z0, z0 + s, y0, y1, t, face); slab(F.x, z1 - s, z1, y0, y1, t, face);           // stiles
      slab(F.x, z0 + s, z1 - s, y1 - s, y1, t, face); slab(F.x, z0 + s, z1 - s, y0, y0 + s, t, face);   // rails
      // the stepped inner edge: light on the lower and window-side edges of the frame opening, shadow on the others
      const e = 0.018;
      slab(F.x, z0 + s, z1 - s, y1 - s - e, y1 - s, t * 0.6, shade);                         // under the top rail
      slab(F.x, z0 + s, z0 + s + e, y0 + s, y1 - s, t * 0.6, shade);                         // inside the left stile
      slab(F.x, z0 + s, z1 - s, y0 + s, y0 + s + e, t * 0.6, lit);                           // on the bottom rail
      slab(F.x, z1 - s - e, z1 - s, y0 + s, y1 - s, t * 0.6, lit);                           // inside the right stile
      slab(F.x - t, z0, z1, y1 - 0.01, y1, 0.004, lit);                                      // catch light on the top edge
      // hardware at the meeting stiles of each pair
      const meet = i % 2 === 0 ? z1 - s / 2 : z0 + s / 2;
      if (pull === 'bar') {                                                                    // 6" bar pull, upright
        const len = 0.5, yc = y1 - 0.42, xb = F.x - t - 0.06;
        const bar = new THREE.CylinderGeometry(0.018, 0.018, len, 10); bar.translate(xb, yc, meet); put(bar, nickel);
        for (const dy of [-len / 2 + 0.04, len / 2 - 0.04]) {
          const post = new THREE.CylinderGeometry(0.012, 0.012, 0.06, 8); post.rotateZ(Math.PI / 2); post.translate(F.x - t - 0.03, yc + dy, meet); put(post, nickel);
        }
      } else {                                                                                 // octagonal knob
        const k = new THREE.CylinderGeometry(0.045, 0.05, 0.05, 8); k.rotateZ(Math.PI / 2); k.translate(F.x - t - 0.05, y0 + 0.28, meet); put(k, nickel);
        const st = new THREE.CylinderGeometry(0.014, 0.018, 0.04, 8); st.rotateZ(Math.PI / 2); st.translate(F.x - t - 0.015, y0 + 0.28, meet); put(st, nickel);
      }
    }
  };
  shaker(LOWER, 'bar');
  shaker(UPPER, 'knob');

  // Samsung Frame TV, 55" (49.0 x 28.3 in with the frame), on the back of the bay, centred a little above the middle
  const tvW = 49.0 / 12, tvH = 28.3 / 12, tvD = 1 / 12, bez = 1.6 / 12, zc = (BAY.z0 + BAY.z1) / 2, yc = 5.05;
  slab(BAY.x, zc - tvW / 2, zc + tvW / 2, yc - tvH / 2, yc + tvH / 2, tvD, oak);
  const scr = new THREE.PlaneGeometry(tvW - 2 * bez, tvH - 2 * bez); scr.rotateY(-Math.PI / 2); scr.translate(BAY.x - tvD - 0.004, yc, zc); put(scr, screen);

  const g = new THREE.Group(); g.name = 'GameRoomDetail';
  for (const [m, geos] of parts) {
    const geo = mergeGeometries(geos.map(x => { for (const k of Object.keys(x.attributes)) if (!/^(position|normal|uv)$/.test(k)) x.deleteAttribute(k); return x; }));
    const o = new THREE.Mesh(geo, m); o.receiveShadow = true; g.add(o);
  }
  return g;
}
