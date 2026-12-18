// 2D top-down planner (SVG, units = feet, svg y = −plan y so the rear of the house is up, as on the drawings).
import { glyph, TYPE, FLAT, WALL_HUNG } from './catalog.js';
import { corners, aabbOf, hits, snapToWalls, roomAt, roomBounds, fmtFtIn } from './geom.js';
import { roomFinish } from './finishes.js';
import { state, snapshot, commit } from './store.js';
import { refineRoute, lengthOf } from './walk.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (parent) parent.appendChild(e); return e; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function createPlan(svg, plan, hooks) {
  const g = {};
  for (const k of ['rooms', 'floor', 'fixed', 'walls', 'labels', 'pieces', 'dims', 'overlay', 'walk']) g[k] = el('g', { class: k }, svg);
  const view = { cx: 0, cy: 0, k: 10 };                       // centre (plan ft) and pixels per foot
  let selected = null, room = null, measuring = false, mStart = null, mHover = null;
  let walking = false, walkRaw = null, walkRoute = null, stroke = null;

  // ─── static house ───
  const R = (b, cls, parent, extra = {}) => el('rect', { x: b.x0, y: -b.y1, width: b.x1 - b.x0, height: b.y1 - b.y0, class: cls, ...extra }, parent);
  for (const r of plan.rooms) {
    for (const [x0, y0, x1, y1] of r.rects)
      el('rect', { x: x0, y: -y1, width: x1 - x0, height: y1 - y0, class: 'room' + (r.outdoor ? ' outdoor' : ''), 'data-room': r.id }, g.rooms);
  }
  for (const b of plan.builtins) if (b.z0 < 3) R(b, 'builtin', g.fixed);
  for (const b of plan.fireWall) R(b, 'wall', g.walls);
  for (const w of plan.walls) if (w.z0 < 0.1) R(w, 'wall', g.walls);
  for (const o of plan.openings) if (o.kind === 'window')
    el('line', { x1: o.x0, y1: -o.y0, x2: o.x1, y2: -o.y1, class: 'window' }, g.walls);
  for (const s of plan.stair) R(s, 'builtin', g.fixed, { opacity: 0.35 + 0.5 * s.z1 / 12 });
  for (const r of plan.rooms) {
    if (['stair', 'entry', 'closet', 'storage'].includes(r.id)) continue;
    const big = r.rects.reduce((a, q) => ((q[2] - q[0]) * (q[3] - q[1]) > (a[2] - a[0]) * (a[3] - a[1]) ? q : a));
    const cx = (big[0] + big[2]) / 2, cy = (big[1] + big[3]) / 2;
    el('text', { x: cx, y: -cy, class: 'room-label' }, g.labels).textContent = r.name;
  }

  // floors (tinted by the scheme's finish), redrawn on change
  function drawFloors() {
    g.floor.textContent = '';
    for (const r of plan.rooms) {
      const f = roomFinish(state.scheme, r.id);
      for (const [x0, y0, x1, y1] of r.rects)
        el('rect', { x: x0, y: -y1, width: x1 - x0, height: y1 - y0, fill: f.floorColor, opacity: 0.28, 'pointer-events': 'none' }, g.floor);
    }
  }

  // ─── pieces ───
  function drawPieces() {
    g.pieces.textContent = '';
    const ps = [...state.scheme.pieces].sort((a, b) => (FLAT.has(b.type) - FLAT.has(a.type)) || (WALL_HUNG.has(a.type) - WALL_HUNG.has(b.type)));
    for (const p of ps) {
      const bad = hits(p, plan, state.scheme.pieces).length > 0;
      const grp = el('g', { class: 'piece' + (p.id === selected ? ' sel' : '') + (bad ? ' hit' : ''), 'data-id': p.id,
        transform: `translate(${p.x} ${-p.y}) rotate(${p.rot})` }, g.pieces);
      grp.innerHTML = glyph(p);
      if (Math.min(p.w, p.d) > 1.4 && !FLAT.has(p.type)) {
        const t = el('text', { class: 'piece-label', x: 0, y: 0.2, transform: `rotate(${-p.rot})` }, grp);
        t.textContent = (p.name || TYPE[p.type]?.label || '').slice(0, Math.max(4, Math.floor(p.w * 2.4)));
      }
    }
    drawOverlay();
  }

  // selection handle + clearances to the nearest walls
  function drawOverlay() {
    g.overlay.textContent = '';
    const p = state.scheme.pieces.find(q => q.id === selected);
    if (!p) return;
    const a = -p.rot * Math.PI / 180, r = p.d / 2 + Math.max(1.2, 22 / view.k);
    const hx = p.x - Math.sin(a) * r, hy = p.y + Math.cos(a) * r;           // behind the piece (its back side)
    el('line', { x1: p.x, y1: -p.y, x2: hx, y2: -hy, class: 'handle-line' }, g.overlay);
    el('circle', { cx: hx, cy: -hy, r: Math.max(0.45, 11 / view.k), class: 'handle', 'data-handle': 'rot' }, g.overlay);
    if (((p.rot % 90) + 90) % 90 !== 0 || WALL_HUNG.has(p.type)) return;
    const [x0, y0, x1, y1] = aabbOf(corners(p)), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    const faces = [...plan.walls.filter(w => w.z0 < 0.1), ...plan.fireWall, ...plan.builtins.filter(b => b.z0 < p.h)];
    const near = { l: null, r: null, b: null, t: null };
    for (const w of faces) {
      if (w.y0 < my && w.y1 > my) {
        if (w.x1 <= x0 + 0.01 && (near.l === null || w.x1 > near.l)) near.l = w.x1;
        if (w.x0 >= x1 - 0.01 && (near.r === null || w.x0 < near.r)) near.r = w.x0;
      }
      if (w.x0 < mx && w.x1 > mx) {
        if (w.y1 <= y0 + 0.01 && (near.b === null || w.y1 > near.b)) near.b = w.y1;
        if (w.y0 >= y1 - 0.01 && (near.t === null || w.y0 < near.t)) near.t = w.y0;
      }
    }
    const dim = (ax, ay, bx, by) => { const d = Math.hypot(bx - ax, by - ay); if (d < 0.05 || d > 40) return;
      el('line', { x1: ax, y1: -ay, x2: bx, y2: -by, class: 'dimline' }, g.overlay);
      const t = el('text', { x: (ax + bx) / 2, y: -(ay + by) / 2 + 0.2, class: 'dimtext' }, g.overlay); t.textContent = fmtFtIn(d);
      t.style.fontSize = Math.max(0.5, 11 / view.k) + 'px'; };
    if (near.l !== null) dim(near.l, my, x0, my);
    if (near.r !== null) dim(x1, my, near.r, my);
    if (near.b !== null) dim(mx, near.b, mx, y0);
    if (near.t !== null) dim(mx, y1, mx, near.t);
  }

  // ─── saved measurements (per scheme): tap two points; shown or hidden as a set ───
  // snap targets: wall / built-in / piece corners, so a dimension lands exactly on a face
  function snapPoint(px, py, from) {
    const tol = Math.max(0.25, 12 / view.k);
    let best = null, bd = tol;
    const try_ = (x, y) => { const d = Math.hypot(x - px, y - py); if (d < bd) { bd = d; best = [x, y]; } };
    for (const w of [...plan.walls.filter(w => w.z0 < 0.1), ...plan.fireWall, ...plan.builtins.filter(b => b.z0 < 3)])
      for (const x of [w.x0, w.x1]) for (const y of [w.y0, w.y1]) try_(x, y);
    for (const q of state.scheme.pieces) for (const [x, y] of corners(q)) try_(x, y);
    let [x, y] = best || [px, py];
    if (!best) {                                         // slide onto a nearby wall face
      for (const w of [...plan.walls.filter(w => w.z0 < 0.1), ...plan.fireWall]) {
        if (y > w.y0 && y < w.y1) for (const fx of [w.x0, w.x1]) if (Math.abs(fx - x) < tol) { x = fx; break; }
        if (x > w.x0 && x < w.x1) for (const fy of [w.y0, w.y1]) if (Math.abs(fy - y) < tol) { y = fy; break; }
      }
    }
    if (from) {                                          // nearly level / plumb: make it exactly so
      const dx = x - from[0], dy = y - from[1];
      if (Math.abs(dy) < Math.abs(dx) * 0.06) y = from[1]; else if (Math.abs(dx) < Math.abs(dy) * 0.06) x = from[0];
    }
    return [Math.round(x * 96) / 96, Math.round(y * 96) / 96];
  }
  function dimSvg([ax, ay], [bx, by], parent, cls, id) {
    const d = Math.hypot(bx - ax, by - ay); if (d < 0.02) return;
    const grp = el('g', { class: 'mdim ' + cls, ...(id ? { 'data-mid': id } : {}) }, parent);
    const tick = Math.max(0.18, 7 / view.k), ux = (bx - ax) / d, uy = (by - ay) / d, nx = -uy * tick, ny = ux * tick;
    el('line', { x1: ax, y1: -ay, x2: bx, y2: -by, class: 'mline' }, grp);
    for (const [x, y] of [[ax, ay], [bx, by]]) el('line', { x1: x - nx, y1: -(y - ny), x2: x + nx, y2: -(y + ny), class: 'mline' }, grp);
    const fs = Math.max(0.45, 12 / view.k);
    let ang = Math.atan2(-(by - ay), bx - ax) * 180 / Math.PI; if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
    const mx = (ax + bx) / 2, my = -(ay + by) / 2, off = fs * 0.45;
    const t = el('text', { x: mx, y: my - off, class: 'mtext', transform: `rotate(${ang} ${mx} ${my})` }, grp);
    t.textContent = fmtFtIn(d); t.style.fontSize = fs + 'px';
    if (id && measuring) {
      const r = Math.max(0.3, 9 / view.k);
      el('circle', { cx: mx, cy: my, r, class: 'mdel', 'data-mdel': id }, grp);
      const x = el('text', { x: mx, y: my + r * 0.42, class: 'mdelx' }, grp); x.textContent = '×'; x.style.fontSize = r * 1.6 + 'px';
    }
  }
  function drawDims() {
    g.dims.textContent = '';
    const show = state.scheme.showMeasures !== false || measuring;
    if (show) for (const m of state.scheme.measures || []) dimSvg([m.x1, m.y1], [m.x2, m.y2], g.dims, 'saved', m.id);
    if (measuring && mStart) {
      el('circle', { cx: mStart[0], cy: -mStart[1], r: Math.max(0.12, 4 / view.k), class: 'mpt' }, g.dims);
      if (mHover) dimSvg(mStart, mHover, g.dims, 'live');
    }
  }
  function setMeasuring(on) { measuring = on; mStart = mHover = null; if (on) select(null); svg.classList.toggle('measuring', on); drawDims(); }
  function measureTap(px, py) {
    if (!mStart) { mStart = snapPoint(px, py); mHover = null; drawDims(); hooks.onMeasure?.('Tap the second point'); return; }
    const b = snapPoint(px, py, mStart);
    if (Math.hypot(b[0] - mStart[0], b[1] - mStart[1]) < 0.05) return;
    snapshot();
    (state.scheme.measures ||= []).push({ id: 'm' + Date.now().toString(36), x1: mStart[0], y1: mStart[1], x2: b[0], y2: b[1] });
    state.scheme.showMeasures = true;
    mStart = mHover = null; commit('measures');
    hooks.onMeasure?.('Tap two points to measure · tap × to remove one');
  }

  // ─── walkthrough route: draw a line with one finger; it's tidied into a walkable path (walk.js) ───
  function drawWalk() {
    g.walk.textContent = '';
    if (!walking) return;
    const line = (pts, cls) => el('polyline', { points: pts.map(([x, y]) => `${x},${-y}`).join(' '), class: cls }, g.walk);
    if (walkRoute) {
      line(walkRoute, 'walk-route');
      // chevrons along the way, pointing the direction of travel
      const u = Math.max(0.35, 7 / view.k), every = Math.max(4, 70 / view.k);
      let next = every * 0.6, s = 0;
      for (let i = 1; i < walkRoute.length; i++) {
        const [ax, ay] = walkRoute[i - 1], [bx, by] = walkRoute[i]; s += Math.hypot(bx - ax, by - ay);
        if (s < next || i > walkRoute.length - 6) continue;
        next = s + every;
        const a = Math.atan2(-(by - ay), bx - ax) * 180 / Math.PI;
        el('path', { d: `M ${-u} ${-u} L 0 0 L ${-u} ${u}`, class: 'walk-chev', transform: `translate(${bx} ${-by}) rotate(${a})` }, g.walk);
      }
      const [sx, sy] = walkRoute[0], [ex, ey] = walkRoute.at(-1), [px, py] = walkRoute.at(-4) || walkRoute[0];
      el('circle', { cx: sx, cy: -sy, r: Math.max(0.35, 8 / view.k), class: 'walk-start' }, g.walk);
      const r = Math.max(0.5, 11 / view.k), a = Math.atan2(-(ey - py), ex - px) * 180 / Math.PI;
      el('path', { d: `M ${r} 0 L ${-r * 0.7} ${r * 0.75} L ${-r * 0.7} ${-r * 0.75} Z`, class: 'walk-end', transform: `translate(${ex} ${-ey}) rotate(${a})` }, g.walk);
    }
    if (stroke && stroke.length > 1) line(stroke, 'walk-live');
  }
  function setWalking(on) { walking = on; stroke = null; if (on) { select(null); if (measuring) setMeasuring(false); } svg.classList.toggle('walking', on); drawWalk(); }
  function setWalkRaw(raw) { walkRaw = raw && raw.length > 1 ? raw : null; walkRoute = walkRaw ? refineRoute(walkRaw, plan, state.scheme.pieces) : null; drawWalk(); hooks.onWalk?.(walkRoute, walkRaw); }
  function endStroke() {
    const st = stroke; stroke = null;
    if (!st || st.length < 2 || lengthOf(st) < 1.5) { drawWalk(); return; }            // a tap or a dab: ignore it
    // starting near the end of the last line carries it on; anywhere else starts afresh
    const joins = walkRaw && Math.hypot(st[0][0] - walkRaw.at(-1)[0], st[0][1] - walkRaw.at(-1)[1]) < Math.max(2, 34 / view.k);
    setWalkRaw(joins ? walkRaw.concat(st.slice(1)) : st);
  }

  // ─── view ───
  const insets = () => ({ top: (document.querySelector('.topbar')?.getBoundingClientRect().bottom || 100) + 8,
    bottom: 78 + (document.getElementById('inspector')?.hidden === false && innerWidth < 760 ? 150 : 0), side: innerWidth >= 760 && selected ? 340 : 12 });
  function applyView() {
    const W = svg.clientWidth, H = svg.clientHeight, I = insets();
    // the visible region is offset by the bars: centre (cx,cy) lands in the middle of the free area
    const fx = (12 + (W - I.side)) / 2, fy = (I.top + (H - I.bottom)) / 2;
    const vx = view.cx - fx / view.k, vy = -view.cy - fy / view.k;
    svg.setAttribute('viewBox', `${vx} ${vy} ${W / view.k} ${H / view.k}`);
    if (selected) drawOverlay();
    drawDims(); drawWalk();
  }
  function fit([x0, y0, x1, y1], pad = 1.5) {
    const W = svg.clientWidth, H = svg.clientHeight, I = insets();
    view.k = Math.min((W - I.side - 12 - 16) / (x1 - x0 + 2 * pad), (H - I.top - I.bottom) / (y1 - y0 + 2 * pad));
    view.cx = (x0 + x1) / 2; view.cy = (y0 + y1) / 2; applyView();
  }
  const toPlan = (cx, cy) => { const m = svg.getScreenCTM().inverse(); const pt = new DOMPoint(cx, cy).matrixTransform(m); return [pt.x, -pt.y]; };
  function zoomAt(sx, sy, f) {
    const [px, py] = toPlan(sx, sy);
    view.k = Math.max(3, Math.min(160, view.k * f));
    applyView();
    const [qx, qy] = toPlan(sx, sy); view.cx += px - qx; view.cy += py - qy; applyView();
  }

  // ─── pointer interaction ───
  const pts = new Map();
  let drag = null;                                                 // {mode:'piece'|'rot'|'pan'|'pinch', ...}
  svg.addEventListener('pointerdown', e => {
    svg.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) {                                          // second finger: pinch / pan the view
      const [a, b] = [...pts.values()];
      drag = { mode: 'pinch', d: Math.hypot(a[0] - b[0], a[1] - b[1]), m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
      if (stroke) { stroke = null; drawWalk(); }                    // two fingers mean move the plan, not draw
      return;
    }
    const t = e.target, [px, py] = toPlan(e.clientX, e.clientY);
    if (walking) {
      if (e.button === 1 || e.button === 2) { drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, cx: view.cx, cy: view.cy, moved: false }; return; }
      drag = { mode: 'walk' }; stroke = [[px, py]]; return;
    }
    if (measuring) {
      if (t.dataset?.mdel) { drag = { mode: 'mdel', id: t.dataset.mdel }; return; }
      drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, cx: view.cx, cy: view.cy, moved: false }; return;
    }
    if (t.dataset?.handle === 'rot') { drag = { mode: 'rot', moved: false }; return; }
    const pg = room && t.closest?.('.piece');                     // whole floor: furniture is locked, drags pan the plan
    if (pg) {
      const p = state.scheme.pieces.find(q => q.id === pg.dataset.id);
      if (selected !== p.id) select(p.id);
      drag = { mode: 'piece', id: p.id, ox: p.x - px, oy: p.y - py, sx: e.clientX, sy: e.clientY, moved: false };
      return;
    }
    drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, cx: view.cx, cy: view.cy, moved: false };
  });
  svg.addEventListener('pointermove', e => {
    if (measuring && mStart && !drag) { const [px, py] = toPlan(e.clientX, e.clientY); mHover = snapPoint(px, py, mStart); drawDims(); }
    if (!pts.has(e.pointerId) || !drag) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (drag.mode === 'pinch' && pts.size >= 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      view.cx -= (m[0] - drag.m[0]) / view.k; view.cy += (m[1] - drag.m[1]) / view.k; applyView();
      zoomAt(m[0], m[1], d / drag.d); drag.d = d; drag.m = m; return;
    }
    const [px, py] = toPlan(e.clientX, e.clientY);
    if (drag.mode === 'walk') {
      if (!stroke) return;
      const [lx, ly] = stroke.at(-1);
      if (Math.hypot(px - lx, py - ly) >= Math.max(0.15, 3 / view.k)) { stroke.push([px, py]); drawWalk(); }
      return;
    }
    if (drag.mode === 'pan') {
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return;
      drag.moved = true;
      view.cx = drag.cx - (e.clientX - drag.sx) / view.k; view.cy = drag.cy + (e.clientY - drag.sy) / view.k; applyView();
    } else if (drag.mode === 'piece') {
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 4) return;
      const p = state.scheme.pieces.find(q => q.id === drag.id);
      if (!drag.moved) { snapshot(); drag.moved = true; }
      p.x = px + drag.ox; p.y = py + drag.oy;
      if (!e.altKey) { const s = snapToWalls(p, plan, Math.max(0.35, 9 / view.k)); p.x = s.x; p.y = s.y; }
      p.x = Math.round(p.x * 96) / 96; p.y = Math.round(p.y * 96) / 96;        // 1/8"
      drawPieces(); hooks.onEdit?.(p, true);
    } else if (drag.mode === 'rot') {
      const p = state.scheme.pieces.find(q => q.id === selected);
      if (!drag.moved) { snapshot(); drag.moved = true; }
      // handle sits behind the piece: angle from centre to pointer, measured clockwise from plan +y
      let deg = Math.atan2(px - p.x, py - p.y) * 180 / Math.PI;
      deg = e.shiftKey ? Math.round(deg) : Math.round(deg / 15) * 15;
      p.rot = ((deg % 360) + 360) % 360;
      drawPieces(); hooks.onEdit?.(p, true);
    }
  });
  const up = e => {
    pts.delete(e.pointerId);
    if (!drag) return;
    if (drag.mode === 'pinch') { if (pts.size === 0) drag = null; return; }
    if (drag.mode === 'walk') { drag = null; endStroke(); return; }
    if (drag.mode === 'mdel') {
      snapshot(); state.scheme.measures = (state.scheme.measures || []).filter(m => m.id !== drag.id); drag = null; commit('measures'); return;
    }
    if (drag.mode === 'pan' && walking) { drag = null; return; }
    if (drag.mode === 'pan' && !drag.moved && measuring) { const [px, py] = toPlan(e.clientX, e.clientY); drag = null; measureTap(px, py); return; }
    if (drag.mode === 'pan' && !drag.moved) {                    // a tap: pick a room, drop the selection
      const [px, py] = toPlan(e.clientX, e.clientY), r = roomAt(plan, px, py);
      select(null); if (r) hooks.onRoomTap?.(r);
    }
    if ((drag.mode === 'piece' || drag.mode === 'rot') && drag.moved) commit('move');
    drag = null;
  };
  svg.addEventListener('pointerup', up);
  svg.addEventListener('contextmenu', e => { if (walking) e.preventDefault(); });
  svg.addEventListener('pointercancel', up);
  svg.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0018)); }, { passive: false });

  function select(id) { selected = id; drawPieces(); hooks.onSelect?.(id); }
  function setRoom(r) {
    room = r;
    if (!r && selected) select(null);
    for (const n of g.rooms.children) n.classList.toggle('sel', !!r && n.dataset.room === r.id);
    fit(r ? roomBounds(r) : plan.bounds, r ? 2.5 : 1);
  }
  // centre of the free area, for new pieces
  function centre() { const W = svg.clientWidth, H = svg.clientHeight, I = insets();
    return toPlan(svg.getBoundingClientRect().left + (12 + W - I.side) / 2, (I.top + H - I.bottom) / 2); }

  addEventListener('resize', () => applyView());
  return {
    redraw() { drawFloors(); drawPieces(); drawDims(); },
    setMeasuring, get measuring() { return measuring; },
    setWalking, setWalkRaw, get walking() { return walking; }, get walkRoute() { return walkRoute; }, get walkRaw() { return walkRaw; },
    select, setRoom, fit, centre, applyView,
    getView: () => ({ cx: +view.cx.toFixed(2), cy: +view.cy.toFixed(2), span: +(Math.min(svg.clientWidth, svg.clientHeight) / view.k).toFixed(2) }),
    setView(v) { view.cx = v.cx; view.cy = v.cy; view.k = Math.min(svg.clientWidth, svg.clientHeight) / v.span; applyView(); },
    get selected() { return selected; }, get room() { return room; }, get view() { return view; },
  };
}
export { esc };
