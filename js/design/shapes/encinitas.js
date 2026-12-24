import * as THREE from 'three';
import { IN, cloth } from './common.js';

// Encinitas wicker dining chair (Pottery Barn, natural), redrawn from the product photo (owner, 24 Dec 2026: "still don't look
// right"): one thick woven shell - an egg-topped back cupped round the sitter, pinched at the waist, a dished seat rolling
// over the knee, then a base that is a hollow horseshoe on plan: its front falls back under the knee and its two sides sweep
// away to the rear, so from the side the base is a triangle standing on its long edge. Inches; z forward.
function encinitas() {
  const g = new THREE.Group(), TH = 1.9, TOP = 33.2;
  const mix = (a, b, t) => a + (b - a) * t, ease = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  // the middle line from the crown to the floor
  const mid = new THREE.SplineCurve([[-11.4, TOP], [-10.6, 29.5], [-8.8, 25.2], [-6.7, 21.4], [-4.6, 18.6], [-1.6, 17.2], [2.4, 16.9], [6.6, 17.2], [9.6, 16.6], [11.1, 14.4], [10.7, 11.2], [9.7, 7.2], [8.8, 3.4], [8.2, 0]].map(([z, y]) => new THREE.Vector2(z, y)));
  const fine = mid.getSpacedPoints(400), len = [0]; for (let i = 1; i <= 400; i++) len.push(len[i - 1] + fine[i].distanceTo(fine[i - 1]));
  const L = len[400], at = s => { const k = Math.min(399.999, s / L * 400), i = Math.floor(k), f = k - i; return [mix(fine[i].x, fine[i + 1].x, f), mix(fine[i].y, fine[i + 1].y, f)]; };
  const knee = len[fine.findIndex(q => q.x > 9 && q.y < 14.4)], waist = 17.5;
  const S = [0, 0.1, 0.35, 0.8, 1.5, 2.6, 4]; while (S[S.length - 1] < L - 1.5) S.push(S[S.length - 1] + 1.05); S.push(L);
  const half = s => s < waist ? mix(9.9, 8.3, ease((s - 5) / (waist - 5))) * Math.pow(1 - Math.pow(1 - Math.min(1, s / 8.5 + 0.045), 2.5), 1 / 2.5)
    : s < knee ? mix(8.3, 10.1, ease((s - waist) / 9)) : mix(10.1, 8.9, (s - knee) / (L - knee));
  const Q = [0, 0.1, 0.34, 0.95];                         // the rim: rings close to the edge, so it rolls
  const cols = 24, grid = [], U = [];
  for (const s of S) {
    const [zc, yc] = at(s), a = half(s), low = Math.max(0, (s - knee) / (L - knee)), dep = 19 * Math.pow(low, 0.92), r = Math.min(3.4, dep * 0.8);
    const tot = a - r + Math.PI / 2 * r + Math.max(0, dep - r), k = Math.min(1, tot / 4), row = [], us = [];
    const E = []; for (const q of Q) E.push(tot - q * k); const inner = tot - 1.9 * k; for (let i = 0; i <= cols; i++) E.push(inner * (1 - 2 * i / cols)); for (const q of [...Q].reverse()) E.push(-(tot - q * k));
    const back = 1 - ease((s - 9) / 10), seat = ease((s - waist + 3) / 5) * (1 - ease((s - knee + 5) / 5));
    for (const u of E) { const m = Math.abs(u), sg = Math.sign(u); let x, z;
      if (m <= a - r) { x = m; z = 0; } else if (m <= a - r + Math.PI / 2 * r) { const w = (m - a + r) / r; x = a - r + r * Math.sin(w); z = -r + r * Math.cos(w); } else { x = a; z = -r - (m - (a - r) - Math.PI / 2 * r); }
      x += 1.6 * low * Math.max(0, -z) / 19;                                                             // the wings splay a little
      const t = Math.min(1, m / tot), f = Math.min(1, m / a);
      z += (1.9 * back + 1.0 * (1 - back) * (1 - ease((s - waist) / 5))) * t * t;                         // the back cups forward
      z -= 2.6 * ease(low * 3.2) * Math.cos(Math.PI / 2 * f) ** 2;                                       // the front is hollowed
      row.push(new THREE.Vector3(sg * x, yc + 1.15 * seat * t ** 3 - 0.35 * seat * (1 - t * t), zc + z)); us.push(u); }
    grid.push(row); U.push(us);
  }
  const NR = S.length, NC = grid[0].length, pos = [], uv = [], idx = [], n = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3();
  for (const f of [1, -1]) for (let i = 0; i < NR; i++) for (let j = 0; j < NC; j++) {
    const c = grid[i][j]; p1.subVectors(grid[i][Math.min(NC - 1, j + 1)], grid[i][Math.max(0, j - 1)]); p2.subVectors(grid[Math.min(NR - 1, i + 1)][j], grid[Math.max(0, i - 1)][j]);
    n.crossVectors(p2, p1).normalize(); const q = Math.min(Math.min(j, NC - 1 - j) < 4 ? Q[Math.min(j, NC - 1 - j)] : 9, S[i]) / (TH / 2), rim = q >= 1 ? 1 : Math.sqrt(1 - (1 - q) ** 2), o = f * TH / 2 * rim;
    pos.push((c.x + n.x * o) * IN, Math.max(0.02, i === NR - 1 ? 0 : c.y + n.y * o) * IN, (c.z + n.z * o) * IN); uv.push((U[i][j] + f * 0) / 8.8, -S[i] / 8.8);
  }
  for (const f of [0, 1]) for (let i = 0; i < NR - 1; i++) for (let j = 0; j < NC - 1; j++) { const a = f * NR * NC + i * NC + j, b = a + 1, c = a + NC, d = c + 1; if (f) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = cloth('wicker', { tone: 0.8, relief: 1.0, sheen: 0 }); m.roughness = 0.72; m.side = THREE.DoubleSide;
  const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; g.add(o);
  return g;
}

export default encinitas;
