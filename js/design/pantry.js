// The walk-in pantry's cabinetry (owner, 14 Dec 2026: "too generalized - add the appropriate detail"; the open shelves are
// painted too). Everything in Northern Cliffs like the pantry's walls.
//   - east run (plan x 37.86-39.87, y 36.79-48.64): a full-height pantry cabinet at each end (pairs of tall shaker doors
//     over pairs of upper doors), between them a base run - a three-drawer stack and two drawer-over-door bays - under a
//     Taj Mahal top and full-height stone backsplash, and shaker uppers with a light rail; a stepped crown over it all
//   - west open shelving (plan x 33.67-34.67, y 30.24-38.40): three bays of shelves with nosed edges, full-height
//     dividers with face stiles, a recessed toe, end panels and a frieze to the ceiling
//   - the low unit closing the corridor's north end: drawer-over-door fronts
// World feet. Materials match the shelf wall's paint, the island's brass and the pantry sink's stone, so the lot merges
// into draws that already exist.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const PANTRY = {
  east: { XB: 39.87, XT: 38.20, XF: 37.86, XU: 38.72, S0: -48.64, S1: -45.99, N0: -39.44, N1: -36.79, TOP: 9.91 },
  shelves: { XB: 33.67, XF: 34.67, Z0: -38.40, Z1: -30.24, H: 10.9 },
  end: { X0: 34.67, X1: 37.48, Z: -30.24, H: 3.12 },
};

export function buildPantry(clip, { paintColor, stoneMap } = {}) {
  const cp = { clippingPlanes: [clip] }, paint = [], brass = [], stone = [];
  const bx = (x0, x1, y0, y1, z0, z1, list = paint) => { const b = new THREE.BoxGeometry(Math.abs(x1 - x0), y1 - y0, Math.abs(z1 - z0));
    b.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); list.push(b); return b; };
  const FD = 0.06;
  // a shaker front on a face plane. ax 'x': the face is x = f, the front stands out toward s (+1/-1) in x, spans a0..a1 in z;
  // ax 'z': the face is z = f, spans a0..a1 in x. pull: 'v' (vertical bar at side pv), 'h' (horizontal bar), 'k' (knob at pv)
  const shaker = (ax, f, s, a0, a1, y0, y1, pull, pv) => {
    const st = Math.min(0.2, (y1 - y0) * 0.22, (a1 - a0) * 0.2);
    const B = (d0, d1, b0, b1, c0, c1) => ax === 'x' ? bx(f + s * d0, f + s * d1, b0, b1, c0, c1) : bx(c0, c1, b0, b1, f + s * d0, f + s * d1);
    B(0, FD, y0, y0 + st, a0, a1); B(0, FD, y1 - st, y1, a0, a1);
    B(0, FD, y0 + st, y1 - st, a0, a0 + st); B(0, FD, y0 + st, y1 - st, a1 - st, a1);
    B(0, FD * 0.45, y0 + st, y1 - st, a0 + st, a1 - st);
    const out = f + s * (FD + 0.055), P = (a, y) => ax === 'x' ? [out, y, a] : [a, y, out];
    const bar = (len, a, y, vertical) => {
      const c = new THREE.CylinderGeometry(0.016, 0.016, len, 10);
      if (!vertical) { if (ax === 'x') c.rotateX(Math.PI / 2); else c.rotateZ(Math.PI / 2); }
      c.translate(...P(a, y)); brass.push(c);
      for (const d of [-1, 1]) { const p = new THREE.CylinderGeometry(0.013, 0.017, 0.06, 8); if (ax === 'x') p.rotateZ(Math.PI / 2); else p.rotateX(Math.PI / 2);
        const q = ax === 'x' ? [f + s * (FD + 0.028), y + (vertical ? d * (len / 2 - 0.04) : 0), a + (vertical ? 0 : d * (len / 2 - 0.04))]
          : [a + (vertical ? 0 : d * (len / 2 - 0.04)), y + (vertical ? d * (len / 2 - 0.04) : 0), f + s * (FD + 0.028)];
        p.translate(...q); brass.push(p); }
    };
    if (pull === 'h') bar(Math.min(0.55, (a1 - a0) * 0.4), (a0 + a1) / 2, (y0 + y1) / 2, false);
    else if (pull === 'v') bar(Math.min(0.9, (y1 - y0) * 0.3), pv, pv === undefined ? 0 : (pull.y ?? (y0 + y1) / 2), true);
    else if (pull && pull.v) bar(pull.v, pv, pull.y, true);
    else if (pull === 'k' || (pull && pull.k)) { const k = new THREE.SphereGeometry(0.04, 12, 8); k.translate(...P(pv, pull.y ?? (y0 + y1) / 2)); brass.push(k); }
  };
  // a stepped crown along a face (ax/f/s as above) from a0 to a1, sitting on y
  const crown = (ax, f, s, a0, a1, y) => {
    for (const [o, y0, y1] of [[0.04, 0, 0.06], [0.09, 0.06, 0.12], [0.14, 0.12, 0.17], [0.17, 0.17, 0.2]])
      ax === 'x' ? bx(f, f + s * o, y + y0, y + y1, a0, a1) : bx(a0, a1, y + y0, y + y1, f, f + s * o);
  };
  const pair = (ax, f, s, a0, a1, y0, y1, pull) => {            // two doors meeting in the middle, pulls at the meeting stiles
    const m = (a0 + a1) / 2, g = 0.006;
    shaker(ax, f, s, a0, m - g, y0, y1, pull, m - g - 0.11); shaker(ax, f, s, m + g, a1, y0, y1, pull, m + g + 0.11);
  };

  // ── east run ──
  { const { XB, XT, XF, XU, S0, S1, N0, N1, TOP } = PANTRY.east;
    for (const [z0, z1] of [[S0, S1], [N0, N1]]) {                // the tall pantry cabinets
      bx(XT + 0.25, XB, 0, 0.33, z0, z1); bx(XT, XB, 0.33, TOP, z0, z1);
      pair('x', XT, -1, z0 + 0.03, z1 - 0.03, 0.38, 6.12, { v: 0.9, y: 3.9 });
      pair('x', XT, -1, z0 + 0.03, z1 - 0.03, 6.18, 9.55, { v: 0.5, y: 6.55 });
      crown('x', XT, -1, z0, z1, TOP);
    }
    // the base run
    bx(XF + 0.25, XB, 0, 0.33, S1, N0); bx(XF, XB, 0.33, 2.83, S1, N0);
    const W = (N0 - S1) / 3, b = i => [S1 + i * W + 0.02, S1 + (i + 1) * W - 0.02];
    { const [a0, a1] = b(0); for (const [y0, y1] of [[0.38, 1.18], [1.22, 2.0], [2.04, 2.78]]) shaker('x', XF, -1, a0, a1, y0, y1, 'h'); }
    for (const i of [1, 2]) { const [a0, a1] = b(i); shaker('x', XF, -1, a0, a1, 2.22, 2.78, 'h'); pair('x', XF, -1, a0, a1, 0.38, 2.18, { k: 1, y: 1.95 }); }
    // stone: top with a 1.5" edge and a full-height backsplash
    const top = bx(XF - 0.1, XB, 2.83, 2.95, S1, N0, stone), spl = bx(XB - 0.05, XB, 2.95, 6.99, S1, N0, stone);
    const s = 1 / 6.5617;                                         // 2 m to a repeat, as the island's
    { const P = top.attributes.position, uv = top.attributes.uv; for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i) * s, -P.getZ(i) * s); }
    { const P = spl.attributes.position, uv = spl.attributes.uv; for (let i = 0; i < P.count; i++) uv.setXY(i, -P.getZ(i) * s, P.getY(i) * s); }
    // uppers with a light rail, the crown stepping back to the talls at both ends
    bx(XU, XB - 0.05, 6.99, TOP, S1, N0); bx(XU - 0.04, XU, 6.93, 7.02, S1, N0);
    for (let i = 0; i < 3; i++) { const [a0, a1] = b(i); pair('x', XU, -1, a0, a1, 7.06, 9.55, { k: 1, y: 7.3 }); }
    crown('x', XU, -1, S1, N0, TOP);
    crown('z', S1, 1, XT - 0.2, XU, TOP); crown('z', N0, -1, XT - 0.2, XU, TOP);
  }

  // ── west open shelving ──
  { const { XB, XF, Z0, Z1, H } = PANTRY.shelves, N = 3, D = 0.06, W = (Z1 - Z0) / N;
    bx(XB, XF, 0, H, Z0, Z0 + D); bx(XB, XF, 0, H, Z1 - D, Z1);   // end panels
    bx(XB, XB + 0.04, 0.33, 9.75, Z0, Z1);                         // back
    bx(XB, XF - 0.25, 0, 0.33, Z0, Z1);                             // recessed toe
    bx(XB, XF + 0.02, 9.75, H, Z0, Z1);                             // frieze to the ceiling
    bx(XF + 0.02, XF + 0.05, 10.55, 10.65, Z0, Z1); bx(XF + 0.02, XF + 0.08, 10.65, 10.75, Z0, Z1);   // a bead under it
    for (let i = 1; i < N; i++) { const z = Z0 + i * W; bx(XB, XF, 0.33, 9.75, z - D / 2, z + D / 2); bx(XF, XF + 0.02, 0.33, 9.75, z - 0.07, z + 0.07); }
    bx(XF, XF + 0.02, 0.33, 9.75, Z0, Z0 + 0.12); bx(XF, XF + 0.02, 0.33, 9.75, Z1 - 0.12, Z1);   // face stiles at the ends
    for (let y = 0.33; y < 9.6; y += 1.08) {                        // shelves, each with a nosed front edge
      bx(XB + 0.04, XF - 0.02, y, y + 0.06, Z0 + D, Z1 - D); bx(XF - 0.04, XF + 0.01, y - 0.03, y + 0.08, Z0 + D, Z1 - D);
    }
  }

  // ── the low unit closing the corridor ──
  { const { X0, X1, Z, H } = PANTRY.end, m = (X0 + X1) / 2;
    for (const [a0, a1] of [[X0 + 0.04, m - 0.01], [m + 0.01, X1 - 0.04]]) {
      shaker('z', Z, -1, a0, a1, H - 0.62, H - 0.08, 'h');
      shaker('z', Z, -1, a0, a1, 0.4, H - 0.68, { k: 1, y: H - 0.95 }, a0 < m ? a1 - 0.12 : a0 + 0.12);
    }
  }

  const g = new THREE.Group(); g.name = 'PantryCabinetry';
  const clean = (list, keepUv) => mergeGeometries(list.map(q => { if (!keepUv) q.deleteAttribute('uv'); const n = q.index ? q.toNonIndexed() : q; if (!n.attributes.normal) n.computeVertexNormals(); return n; }));
  const pm = new THREE.MeshStandardMaterial({ color: new THREE.Color(paintColor), roughness: 0.6, ...cp });   // as the shelf wall's uppers
  const mesh = new THREE.Mesh(clean(paint), pm); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
  const bg = clean(brass); bg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(bg.attributes.position.count * 2), 2));
  g.add(new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: '#a9864a', metalness: 0.85, roughness: 0.32, envMapIntensity: 1.4, ...cp })));
  const sm = new THREE.Mesh(clean(stone, true), new THREE.MeshStandardMaterial({ map: stoneMap || null, color: stoneMap ? '#ffffff' : '#ece6dc', roughness: 0.22, metalness: 0, envMapIntensity: 0.7, ...cp }));
  sm.receiveShadow = true; g.add(sm);
  return g;
}
