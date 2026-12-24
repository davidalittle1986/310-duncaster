// Painted cabinet work with its shading carried per vertex (23 Dec 2026). The scene's warm lights turn a lit grey paint
// beige beside the baked walls, so these pieces are drawn unlit in one paint colour: each face is toned by the way it
// looks (tops lighter, undersides darker) and by how deep in a recess it sits. World feet.
import * as THREE from 'three';

export function casework() {
  const pos = [], nor = [], col = [];
  const tone = (nx, ny, nz) => 0.95 + (ny > 0 ? 0.06 : 0.25) * ny + 0.03 * nz * Math.abs(nz) - 0.05 * Math.abs(nz);
  // a flat patch: corner o, edges u and v, facing n; `shade(x, y, z)` multiplies the tone
  const patch = (o, u, v, n, nu = 1, nv = 1, shade = null) => {
    const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (c[0] * n[0] + c[1] * n[1] + c[2] * n[2] < 0) { [u, v] = [v, u]; [nu, nv] = [nv, nu]; }
    const l = Math.hypot(...n), N = n.map(k => k / l), k0 = tone(...N);
    const at = (i, j) => { const a = i / nu, b = j / nv, p = [0, 1, 2].map(q => o[q] + u[q] * a + v[q] * b); return [p, k0 * (shade ? shade(...p) : 1)]; };
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const A = at(i, j), B = at(i + 1, j), C = at(i + 1, j + 1), D = at(i, j + 1);
      for (const [p, k] of [A, B, C, A, C, D]) { pos.push(...p); nor.push(...N); col.push(k, k, k); }
    }
  };
  const box = (x0, x1, y0, y1, z0, z1, k = 1) => {
    const X = [x1 - x0, 0, 0], Y = [0, y1 - y0, 0], Z = [0, 0, z1 - z0], s = k === 1 ? null : () => k;
    patch([x0, y0, z0], Y, Z, [-1, 0, 0], 1, 1, s); patch([x1, y0, z0], Y, Z, [1, 0, 0], 1, 1, s);
    patch([x0, y0, z0], X, Z, [0, -1, 0], 1, 1, s); patch([x0, y1, z0], X, Z, [0, 1, 0], 1, 1, s);
    patch([x0, y0, z0], X, Y, [0, 0, -1], 1, 1, s); patch([x0, y0, z1], X, Y, [0, 0, 1], 1, 1, s);
  };
  // an inset beaded shaker front (2 in frame, a bead stepping down to the panel) on the face x = f looking along s
  const front = (f, s, y0, y1, z0, z1, st = 2 / 12) => {
    const G = 0.011, n = [s, 0, 0], q = (d, a0, a1, b0, b1, k = 1) => patch([f - s * d, a0, b0], [0, a1 - a0, 0], [0, 0, b1 - b0], n, 1, 1, () => k);
    for (const r of [[y0, y0 + 2 * G, z0, z1], [y1 - 2 * G, y1, z0, z1], [y0, y1, z0, z0 + 2 * G], [y0, y1, z1 - 2 * G, z1]]) q(0.004, ...r, 0.42);   // the dark reveal round the door
    y0 += G; y1 -= G; z0 += G; z1 -= G; const F = -0.003;
    q(F, y0, y0 + st, z0, z1); q(F, y1 - st, y1, z0, z1); q(F, y0 + st, y1 - st, z0, z0 + st); q(F, y0 + st, y1 - st, z1 - st, z1);
    const ring = (i0, i1, d0, d1, k) => {                                          // four mitred strips from inset i0 / depth d0 to i1 / d1
      const P = (i, d) => [[y0 + i, z0 + i], [y0 + i, z1 - i], [y1 - i, z1 - i], [y1 - i, z0 + i]].map(([y, z]) => [f - s * d, y, z]);
      const A = P(i0, d0), B = P(i1, d1), w = i1 - i0, h = d1 - d0, N = [[1, 0], [0, -1], [-1, 0], [0, 1]];
      for (let e = 0; e < 4; e++) { const [ny, nz] = N[e], a = A[e], b = A[(e + 1) % 4], c = B[(e + 1) % 4], d = B[e];
        const m = [s * w, ny * h, nz * h], l = Math.hypot(...m) || 1, nn = m.map(t => t / l), t = tone(...nn) * k;
        const tri = [a, b, c, a, c, d], u = [0, 1, 2].map(r => b[r] - a[r]), v = [0, 1, 2].map(r => c[r] - a[r]);
        const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const o = cr[0] * nn[0] + cr[1] * nn[1] + cr[2] * nn[2] < 0 ? [a, c, b, a, d, c] : tri;
        for (const p of o) { pos.push(...p); nor.push(...nn); col.push(t, t, t); } } };
    ring(st, st + 0.004, F, 0.012, 0.72); ring(st + 0.004, st + 0.03, 0.012, 0.006, 1.02); ring(st + 0.03, st + 0.046, 0.006, 0.036, 0.84);
    q(0.036, y0 + st + 0.046, y1 - st - 0.046, z0 + st + 0.046, z1 - st - 0.046, 0.985);
  };
  // a moulding: profile [[out, up], ...] swept along a path of [x, z] corners, `out` the outward (x, z) of each run
  const moulding = (prof, y, path, out) => {
    const mit = path.map((_, k) => { const a = out[Math.max(0, k - 1)], b = out[Math.min(out.length - 1, k)], d = 1 + a[0] * b[0] + a[1] * b[1]; return [(a[0] + b[0]) / d, (a[1] + b[1]) / d]; });
    for (let k = 0; k < path.length - 1; k++) for (let i = 0; i < prof.length - 1; i++) {
      const V = (kk, ii) => [path[kk][0] + prof[ii][0] * mit[kk][0], y + prof[ii][1], path[kk][1] + prof[ii][0] * mit[kk][1]];
      const dy = prof[i + 1][1] - prof[i][1], dw = prof[i + 1][0] - prof[i][0], l = Math.hypot(dy, dw); if (l < 1e-5) continue;
      const n = [out[k][0] * dy / l, -dw / l, out[k][1] * dy / l], t = tone(...n);
      const q = [V(k, i), V(k + 1, i), V(k + 1, i + 1), V(k, i + 1)], u = [0, 1, 2].map(r => q[1][r] - q[0][r]), v = [0, 1, 2].map(r => q[2][r] - q[0][r]);
      const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const o = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
      for (const j of o) { pos.push(...q[j]); nor.push(...n); col.push(t, t, t); }
    }
  };
  const mesh = (color, clip, name) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ name: 'Casework', color, vertexColors: true, clippingPlanes: [clip] })); m.name = name; m.castShadow = true; return m;
  };
  return { patch, box, front, moulding, mesh };
}

// brass hardware for a face looking along s: knobs, bar pulls (dir 'y' or 'z'), pierced round vents; one mesh
export function brassware(clip) {
  const list = [], put = g => { list.push(g.index ? g.toNonIndexed() : g); };
  const toX = (g, s, x, y, z) => { g.rotateZ(-s * Math.PI / 2); g.translate(x, y, z); put(g); };    // a turned part with its axis out of the face
  return {
    knob(x, s, y, z) {
      toX(new THREE.CylinderGeometry(0.012, 0.018, 0.05, 10), s, x + s * 0.025, y, z);
      const k = new THREE.SphereGeometry(0.042, 14, 10); k.scale(0.75, 1, 1); k.translate(x + s * 0.066, y, z); put(k);
    },
    pull(x, s, y, z, len, dir) {
      const b = new THREE.CylinderGeometry(0.017, 0.017, len, 10); if (dir === 'z') b.rotateX(Math.PI / 2); b.translate(x + s * 0.09, y, z); put(b);
      for (const d of [-1, 1]) { const o = d * (len / 2 - 0.05); toX(new THREE.CylinderGeometry(0.015, 0.024, 0.09, 10), s, x + s * 0.045, y + (dir === 'y' ? o : 0), z + (dir === 'z' ? o : 0));
        const c = new THREE.SphereGeometry(0.024, 10, 8); c.translate(x + s * 0.09, y + (dir === 'y' ? d * len / 2 : 0), z + (dir === 'z' ? d * len / 2 : 0)); put(c); }
    },
    vent(x, s, y, z, r) {                                          // a round plate pierced with a rosette of petals
      const sh = new THREE.Shape(); sh.absarc(0, 0, r, 0, Math.PI * 2, false);
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, h = new THREE.Path(); h.absellipse(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.25, r * 0.12, 0, Math.PI * 2, true, a); sh.holes.push(h); }
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.004, bevelSegments: 2, curveSegments: 14 });
      g.rotateY(s * Math.PI / 2); g.translate(x + s * 0.006, y, z); put(g);
      const t = new THREE.TorusGeometry(r, 0.009, 6, 32); t.rotateY(Math.PI / 2); t.translate(x + s * 0.016, y, z); put(t);
    },
    mesh() {
      const n = list.reduce((a, g) => a + g.attributes.position.count, 0), P = new Float32Array(n * 3), N = new Float32Array(n * 3); let o = 0;
      for (const g of list) { P.set(g.attributes.position.array, o); N.set(g.attributes.normal.array, o); o += g.attributes.position.count * 3; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));                // blank: shares a draw with the island's brass
      return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#a9864a', metalness: 0.85, roughness: 0.32, envMapIntensity: 1.4, clippingPlanes: [clip] }));
    },
  };
}
