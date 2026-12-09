// Plan geometry in feet.  Plan frame: x right, y toward the rear of the house.  A piece's rot is degrees clockwise
// as seen on the plan; its front faces the street (−y) at rot 0.
import { FLAT, WALL_HUNG } from './catalog.js';

export const fmtFtIn = ft => {
  const tot = Math.round(Math.abs(ft) * 12 * 4) / 4;            // nearest quarter inch
  let f = Math.floor(tot / 12), i = tot - f * 12;
  if (i >= 12) { f += 1; i -= 12; }
  const frac = { 0.25: '¼', 0.5: '½', 0.75: '¾' }[i % 1] || '';
  return `${f}' ${Math.floor(i)}${frac}"`;
};
export const fmtIn = ft => `${Math.round(ft * 12 * 10) / 10}"`;

// corners of a piece's footprint, plan frame
export function corners(p) {
  const a = -p.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), hw = p.w / 2, hd = p.d / 2;
  // local: x right, y toward the BACK of the piece (front is −y)
  return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([u, v]) => [p.x + u * c - v * s, p.y + u * s + v * c]);
}
export function aabbOf(pts) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

// separating-axis test: convex polygon vs convex polygon (2D)
function project(pts, ax) { let lo = Infinity, hi = -Infinity; for (const [x, y] of pts) { const d = x * ax[0] + y * ax[1];
  if (d < lo) lo = d; if (d > hi) hi = d; } return [lo, hi]; }
function axes(pts) { const out = []; for (let i = 0; i < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
  const l = Math.hypot(x1 - x0, y1 - y0) || 1; out.push([-(y1 - y0) / l, (x1 - x0) / l]); } return out; }
export function overlaps(a, b, eps = 0.02) {
  for (const ax of [...axes(a), ...axes(b)]) {
    const [a0, a1] = project(a, ax), [b0, b1] = project(b, ax);
    if (a1 - eps <= b0 || b1 - eps <= a0) return false;
  }
  return true;
}
const rectPts = b => [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]];

// what a piece collides with: walls at its height, built-ins it would sit in, other solid pieces
export function hits(p, plan, pieces) {
  if (FLAT.has(p.type)) return [];
  const pts = corners(p), z0 = p.z || 0, z1 = z0 + p.h, out = [];
  const solid = (b) => b.z0 < z1 - 0.05 && b.z1 > z0 + 0.05;
  for (const w of plan.walls) if (solid(w) && overlaps(pts, rectPts(w))) { out.push('wall'); break; }
  if (!WALL_HUNG.has(p.type)) {
    for (const b of plan.builtins) if (solid(b) && overlaps(pts, rectPts(b))) { out.push(b.name); break; }
    for (const b of plan.fireWall) if (solid(b) && overlaps(pts, rectPts(b))) { out.push('fireplace wall'); break; }
    for (const q of pieces) if (q.id !== p.id && !FLAT.has(q.type) && !WALL_HUNG.has(q.type) &&
      (q.z || 0) < z1 && (q.z || 0) + q.h > z0 && overlaps(pts, corners(q))) { out.push(q.name || q.type); break; }
  }
  return out;
}

// soft snap: a piece square to the house (rot multiple of 90) slides flush to a wall face within `tol` ft
export function snapToWalls(p, plan, tol) {
  if (((p.rot % 90) + 90) % 90 !== 0) return { x: p.x, y: p.y, snapped: false };
  const [x0, y0, x1, y1] = aabbOf(corners(p));
  let best = { dx: 0, dy: 0, ex: tol, ey: tol };
  const faces = [...plan.walls.filter(w => w.z0 < 0.1), ...plan.fireWall.filter(w => w.z0 < 0.1)];
  for (const w of faces) {
    if (w.y0 < y1 && w.y1 > y0) {                                   // shares a y range: snap in x
      for (const [edge, face] of [[x0, w.x1], [x1, w.x0]]) { const d = face - edge;
        if (Math.abs(d) < best.ex) best = { ...best, dx: d, ex: Math.abs(d) }; }
    }
    if (w.x0 < x1 && w.x1 > x0) {
      for (const [edge, face] of [[y0, w.y1], [y1, w.y0]]) { const d = face - edge;
        if (Math.abs(d) < best.ey) best = { ...best, dy: d, ey: Math.abs(d) }; }
    }
  }
  return { x: p.x + best.dx, y: p.y + best.dy, snapped: best.dx !== 0 || best.dy !== 0 };
}

export function roomAt(plan, x, y) {
  for (const r of plan.rooms) for (const [x0, y0, x1, y1] of r.rects) if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return r;
  return null;
}
export function roomBounds(r) {
  return [Math.min(...r.rects.map(q => q[0])), Math.min(...r.rects.map(q => q[1])),
          Math.max(...r.rects.map(q => q[2])), Math.max(...r.rects.map(q => q[3]))];
}
