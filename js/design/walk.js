// Walkthrough route (owner, 17 Dec 2026): a line drawn on the plan becomes a walkable path - it goes straight through
// the middle of each door it crosses, keeps a shoulder's width off walls and counters, and is smoothed into easy curves.
// Plan feet throughout; points are [x, y].

import { FLAT, WALL_HUNG } from './catalog.js';
import { corners, aabbOf } from './geom.js';

const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const lengthOf = pts => { let s = 0; for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]); return s; };

// evenly spaced points along a polyline
export function resample(pts, step) {
  if (pts.length < 2) return pts.map(p => [...p]);
  const out = [[...pts[0]]];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], d = dist(a, b);
    let t = step - carry;
    while (t <= d) { out.push([a[0] + (b[0] - a[0]) * t / d, a[1] + (b[1] - a[1]) * t / d]); t += step; }
    carry = d - (t - step);
  }
  const last = pts.at(-1);
  if (dist(out.at(-1), last) > step * 0.3) out.push([...last]); else out[out.length - 1] = [...last];
  return out;
}

// everything the walker must not brush: full-height walls, the fireplace wall, counters and the island, and the furniture
// standing on the floor (rugs and things on the walls don't count)
function obstacles(plan, pieces) {
  const furn = pieces.filter(p => !FLAT.has(p.type) && !WALL_HUNG.has(p.type) && !(p.z > 2)).map(p => {
    const [x0, y0, x1, y1] = aabbOf(corners(p)); return { x0, y0, x1, y1 };
  });
  return [...plan.walls.filter(w => w.z0 < 0.1), ...plan.fireWall.filter(w => w.z0 < 0.1), ...plan.builtins.filter(b => b.z0 < 3), ...furn];
}
// doors and open passages, each as centre, unit normal and half-width
function doorways(plan) {
  return plan.openings.filter(o => (o.kind === 'door' || o.kind === 'gap') && o.z0 < 0.1 && !/cabinet/.test(o.name)).map(o => {
    const vert = Math.abs(o.x1 - o.x0) < 0.01;
    return { c: [(o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2], n: vert ? [1, 0] : [0, 1], t: vert ? [0, 1] : [1, 0],
      half: (vert ? Math.abs(o.y1 - o.y0) : Math.abs(o.x1 - o.x0)) / 2 };
  });
}

export function refineRoute(raw, plan, pieces = []) {
  if (raw.length < 2 || lengthOf(raw) < 1.5) return null;
  let pts = resample(raw, 0.5);
  const fixed = new Set();

  // 1. through each doorway the line crosses (within reach of it), square to the door and through its middle
  const doors = doorways(plan);
  const S = [0]; for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + dist(pts[i - 1], pts[i]));
  const hitsAt = [];
  for (const d of doors) {
    const side = p => (p[0] - d.c[0]) * d.n[0] + (p[1] - d.c[1]) * d.n[1];
    const along = p => (p[0] - d.c[0]) * d.t[0] + (p[1] - d.c[1]) * d.t[1];
    for (let i = 1; i < pts.length; i++) {
      const a = side(pts[i - 1]), b = side(pts[i]);
      if ((a < 0) === (b < 0)) continue;
      const k = a / (a - b), m = [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k];
      if (Math.abs(along(m)) > d.half + 2.2) continue;
      hitsAt.push({ s: S[i - 1] + 0.5 * k, d, sign: b > a ? 1 : -1 });
    }
  }
  if (hitsAt.length) {
    hitsAt.sort((p, q) => p.s - q.s);
    const out = [], R = 2.0, AP = 1.7;
    for (let i = 0; i < pts.length; i++) {
      const near = hitsAt.find(x => Math.abs(S[i] - x.s) < R);
      if (near) {
        if (!near.done) {
          near.done = true;
          const { c, n } = near.d, sg = near.sign;
          for (const off of [-AP, 0, AP]) { fixed.add(out.length); out.push([c[0] + n[0] * off * sg, c[1] + n[1] * off * sg]); }
        }
        continue;
      }
      out.push(pts[i]);
    }
    pts = out;
  }

  // 2. relax: keep clear of walls and counters, and ease the wobbles out of a hand-drawn line
  const obs = obstacles(plan, pieces), CLEAR = 1.15;
  const push = p => {
    for (let pass = 0; pass < 2; pass++) for (const w of obs) {
      const dx = Math.max(w.x0 - p[0], 0, p[0] - w.x1), dy = Math.max(w.y0 - p[1], 0, p[1] - w.y1);
      if (dx === 0 && dy === 0) {                                  // inside: out by the nearest face
        const f = [[w.x0 - p[0], 0], [w.x1 - p[0], 0], [0, w.y0 - p[1]], [0, w.y1 - p[1]]]
          .sort((u, v) => Math.abs(u[0] + u[1]) - Math.abs(v[0] + v[1]))[0];
        const l = Math.abs(f[0] + f[1]) || 1e-6;
        p[0] += f[0] + f[0] / l * CLEAR; p[1] += f[1] + f[1] / l * CLEAR;
        continue;
      }
      const d = Math.hypot(dx, dy);
      if (d < CLEAR) {
        const sx = p[0] < w.x0 ? -1 : p[0] > w.x1 ? 1 : 0, sy = p[1] < w.y0 ? -1 : p[1] > w.y1 ? 1 : 0;
        p[0] += sx * dx / d * (CLEAR - d); p[1] += sy * dy / d * (CLEAR - d);
      }
    }
  };
  for (let it = 0; it < 14; it++) {
    const nx = pts.map(p => [...p]);
    for (let i = 1; i < pts.length - 1; i++) {
      if (fixed.has(i)) continue;
      nx[i][0] = pts[i][0] * 0.5 + (pts[i - 1][0] + pts[i + 1][0]) * 0.25;
      nx[i][1] = pts[i][1] * 0.5 + (pts[i - 1][1] + pts[i + 1][1]) * 0.25;
      push(nx[i]);
    }
    push(nx[0]); push(nx[nx.length - 1]);
    pts = nx;
  }

  // 3. round the corners (Chaikin), then even steps for the camera
  for (let it = 0; it < 3; it++) {
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    out.push(pts.at(-1)); pts = out;
  }
  return resample(pts, 0.25).map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
}

export { lengthOf };
