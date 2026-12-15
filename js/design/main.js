// 310 Duncaster — interior design planner: 2D plan <-> 3D room view, schemes saved to the repo.
import { createPlan } from './plan2d.js';
import { islandPlanOverride } from './island_dims.js';
import { asset } from './assets.js';
import { roomAt } from './geom.js';
import { state, onChange, commit, snapshot, undo, load, restoreDraft, readScheme, listSchemes, blankScheme, uid,
  listViews, saveView, deleteView } from './store.js';
import { pieceForm, inspector, finishesForm, schemesForm, doSave, toast, closeModal, furnitureOverview } from './ui.js';

const $ = s => document.querySelector(s);
document.addEventListener('gesturestart', e => e.preventDefault());

const plan = islandPlanOverride(await (await fetch(asset('data/design/ground.json'))).json());
const svg = $('#plan');
let view3d = null, view = '2d';

// ─── starting scheme: ?scheme=slug, else the on-device draft, else the newest saved, else blank ───
const want = new URLSearchParams(location.search).get('scheme');
let start = null;
if (want) try { start = await readScheme(want); } catch (e) { toast(e.message, 5000); }
if (!start) {
  start = restoreDraft();
  // a draft this device never changed may be older than what another device saved since: take the newer one
  if (start && !state.dirty && start.slug) try {
    const e = (await listSchemes()).find(x => x.slug === start.slug);
    if (e && (e.updated || '') > (start.updated || '')) start = await readScheme(start.slug);
  } catch (e) { /* offline: keep the draft */ }
}
if (!start) try { const l = await listSchemes(); if (l[0]) start = await readScheme(l[0].slug); } catch (e) { /* none */ }
state.scheme = start || blankScheme('Option A');

// ─── 2D ───
const actions = {
  select: id => p2.select(id),
  remove: id => { snapshot(); state.scheme.pieces = state.scheme.pieces.filter(q => q.id !== id); p2.select(null); commit('pieces'); },
};
const p2 = createPlan(svg, plan, {
  onSelect: id => { inspector(plan, id, actions); hint(); },
  onEdit: () => {},
  onRoomTap: () => {},                                            // rooms are opened from the menu only, so taps never unlock furniture
  onMeasure: m => ($('#hint').textContent = m),
});

// 2D measuring: tap two points; the dimensions belong to the design (saved with it) and show / hide as a set
function setMeasuring2d(on) {
  p2.setMeasuring(on); $('#measure2d-btn').classList.toggle('on', on);
  $('#measure2d-btn').textContent = on ? 'Done measuring' : 'Measure';
  $('#add-btn').hidden = on || !p2.room; $('#finish-btn').hidden = on;
  dimsToggle(); hint();
}
function dimsToggle() {
  const n = (state.scheme.measures || []).length, b = $('#dims-toggle');
  b.hidden = !n || p2.measuring;
  const shown = state.scheme.showMeasures !== false;
  b.innerHTML = `${shown ? 'Hide' : 'Show'}<span class="wide"> measurements</span> (${n})`;
  b.title = shown ? 'Hide all measurements in this design' : 'Show all measurements in this design';
  b.classList.toggle('on', !shown);
  $('#dims-clear').hidden = !n || !p2.measuring;
  $('#dims-clear').textContent = `Clear all (${n})`;
}
$('#dims-clear').onclick = () => {
  const n = (state.scheme.measures || []).length;
  if (!n) return;
  snapshot(); state.scheme.measures = []; commit('measures');
  toast(`Cleared ${n} measurement${n > 1 ? 's' : ''} — Undo brings them back`, 3000);
};
$('#measure2d-btn').onclick = () => setMeasuring2d(!p2.measuring);
$('#dims-toggle').onclick = () => {
  snapshot(); state.scheme.showMeasures = state.scheme.showMeasures === false; commit('measures');
  toast(state.scheme.showMeasures ? 'Measurements shown' : 'Measurements hidden — saved with this design', 2500);
};

// room picker
const sel = $('#room-select');
const ROOMS = (plan.designRooms || plan.rooms.filter(r => !r.outdoor).map(r => r.id)).map(id => plan.rooms.find(r => r.id === id)).filter(Boolean);
sel.innerHTML = `<option value="">Whole floor</option>` + ROOMS.map(r => `<option value="${r.id}">${r.name}</option>`).join('');
function chooseRoom(id) {
  const r = plan.rooms.find(q => q.id === id) || null;
  sel.value = r ? r.id : '';
  p2.setRoom(r);
  if (r) localStorage.setItem('duncaster-room', r.id);
  drawViews();
  $('#add-btn').hidden = !r || p2.measuring;                     // furniture is added / moved inside a room only
  if (view === '3d') view3d.frame(r);
  hint();
}
sel.onchange = () => chooseRoom(sel.value);

function hint() {
  const h = $('#hint');
  if (view === '3d') { h.textContent = measuring ? 'Tap two points to measure' : 'Drag to orbit · pinch to zoom · two fingers to pan'; return; }
  if (p2.measuring) { h.textContent = 'Tap two points to measure · tap × to remove one'; return; }
  if (p2.selected) h.textContent = 'Drag to move · drag the round handle to rotate';
  else if (!p2.room) h.textContent = 'Drag to move around · pick a room above to arrange its furniture';
  else h.textContent = state.scheme.pieces.length ? 'Tap a piece to move it · + Add piece' : 'Tap + Add piece to start';
}

// ─── change handling ───
let lastCount = state.scheme.pieces.length;
onChange(kind => {
  p2.redraw();
  if (kind === 'pieces' && state.scheme.pieces.length > lastCount) p2.select(state.scheme.pieces.at(-1).id);
  else if (p2.selected && !state.scheme.pieces.some(q => q.id === p2.selected)) p2.select(null);
  else inspector(plan, p2.selected, actions);
  lastCount = state.scheme.pieces.length;
  if (view3d) { if (kind === 'finish' || kind === 'load' || kind === 'undo') view3d.rebuildHouse(); view3d.rebuildFurniture(); }
  if (kind === 'load') { p2.select(null); chooseRoom(sel.value); }
  if (kind === 'load' && p2.measuring) setMeasuring2d(false);
  dimsToggle(); meta(); hint();
});
function meta() {
  $('#scheme-name').textContent = state.scheme.name + (state.dirty ? ' · unsaved' : '');
  $('#save-btn').classList.toggle('dirty', state.dirty);
  document.title = `${state.scheme.name} — 310 Duncaster Design`;
}

// ─── buttons ───
const placeHere = () => { const [x, y] = p2.centre(); return [Math.round(x * 4) / 4, Math.round(y * 4) / 4]; };
$('#add-btn').onclick = () => pieceForm(null, placeHere);
// arriving from the "Send to Duncaster" bookmark: #add=<what it read off the product page>
function fromBookmark() {
  const m = location.hash.match(/^#add=(.+)$/);
  if (!m) return false;
  history.replaceState(null, '', location.pathname + location.search);
  let data; try { data = JSON.parse(decodeURIComponent(m[1])); } catch (e) { toast('Could not read that product page'); return true; }
  if (!sel.value) chooseRoom(localStorage.getItem('duncaster-room') || 'great');
  if (view !== '2d') setView('2d');
  pieceForm(null, placeHere, data);
  if (!data.sizes?.length) toast('No sizes found on that page — enter them below', 4000);
  return true;
}
addEventListener('hashchange', fromBookmark);
$('#finish-btn').onclick = () => finishesForm(plan, p2.room?.id || 'great', id => chooseRoom(id));
$('#schemes-btn').onclick = () => schemesForm();
$('#save-btn').onclick = () => doSave();
$('#undo-btn').onclick = () => { if (!undo()) toast('Nothing to undo'); };
// owner, 14 Dec 2026: a double click (or double tap on a phone) on the title goes home - the whole floor, in 2D
{
  const home = async () => { p2.select(null); if (p2.measuring) setMeasuring2d(false); if (view !== '2d') await setView('2d'); chooseRoom(''); };
  const t = $('.title'); let last = 0;
  t.style.cursor = 'pointer'; t.style.userSelect = 'none'; t.style.webkitUserSelect = 'none'; t.style.touchAction = 'manipulation';
  t.addEventListener('pointerup', e => { const now = e.timeStamp; if (now - last < 350) { last = 0; home(); } else last = now; });
}

// 2D <-> 3D
let measuring = false;
async function setView(v, cam) {
  view = v;
  document.querySelectorAll('#view-seg button').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  $('#dock2d').hidden = v !== '2d'; $('#dock3d').hidden = v !== '3d'; if (v !== '3d') window.__fovUI?.open(false);
  svg.style.visibility = v === '2d' ? 'visible' : 'hidden';
  $('#stage3d').hidden = v !== '3d';
  if (v === '3d') {
    if (p2.measuring) setMeasuring2d(false);
    $('#inspector').hidden = true;
    if (!view3d) {
      toast('Loading 3D…', 0);
      const { createView3d } = await import('./view3d.js');
      view3d = createView3d($('#stage3d'), plan);
      view3d.hooks.onFov = f => window.__fovUI?.show(f); window.__fovUI?.show(view3d.fov);
      view3d.hooks.onMeasure = m => ($('#hint').textContent = m);
      view3d.hooks.onSharpen = (f, done) => { if (view === '3d' && !measuring) $('#hint').textContent = done ? 'Drag to orbit · pinch to zoom · two fingers to pan' : `Sharpening textures… ${Math.round(f * 100)}%`; };
      view3d.hooks.onLoad = (f, ok) => {
        if (ok === undefined) { if (view === '3d' && !measuring) $('#hint').textContent = `Loading the full model… ${Math.round(f * 100)}%`; return; }
        if (ok === false) toast('Could not load the detailed model — showing the simple one', 5000);
        hint();
      };
      $('#toast').hidden = true;
    }
    view3d.show(p2.room, view3d.mode, cam);
    syncCamSeg();
  } else {
    view3d?.hide(); setMeasuring(false); inspector(plan, p2.selected, actions); p2.applyView();
  }
  hint();
}
document.querySelectorAll('#view-seg button').forEach(b => b.onclick = () => setView(b.dataset.view));
document.querySelectorAll('#cam-seg button').forEach(b => b.onclick = () => {
  document.querySelectorAll('#cam-seg button').forEach(x => x.classList.toggle('on', x === b));
  view3d.frame(p2.room, b.dataset.cam);
});
function syncCamSeg() { document.querySelectorAll('#cam-seg button').forEach(x => x.classList.toggle('on', x.dataset.cam === view3d.mode)); }

// ─── saved views: a spot in a room (2D pan / zoom, or the 3D camera), shared on every device ───
let views = [];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const roomViews = () => (sel.value ? views.filter(v => v.room === sel.value) : views);
const roomName = id => ROOMS.find(r => r.id === id)?.name || 'Whole floor';
function drawViews() {
  const n = roomViews().length, b = $('#views-btn');
  b.hidden = !n; b.textContent = `Views · ${n}`;
  if (!n) $('#views-list').hidden = true; else if (!$('#views-list').hidden) fillViews();
}
function fillViews() {
  $('#views-list').innerHTML = roomViews().map(v => `<span class="vchip"><button data-go="${esc(v.id)}">${esc(v.name)}`
    + `<small>${sel.value ? '' : esc(roomName(v.room)) + ' · '}${v.view === '3d' ? (v.cam.mode === 'eye' ? 'eye level' : '3D') : '2D'}</small></button>`
    + `<button class="vx" data-del="${esc(v.id)}" aria-label="Delete view">×</button></span>`).join('');
}
async function loadViews() { try { views = await listViews(); } catch (e) { /* offline: none */ } drawViews(); }
$('#views-btn').onclick = async () => {
  const l = $('#views-list'); l.hidden = !l.hidden;
  if (!l.hidden) { fillViews(); await loadViews(); }                // fresh from the other devices
};
$('#views-list').onclick = async e => {
  const go = e.target.closest('[data-go]'), del = e.target.closest('[data-del]');
  if (del) {
    const v = views.find(x => x.id === del.dataset.del);
    if (!v || !confirm(`Delete the view “${v.name}” from every device?`)) return;
    try { await deleteView(v.id); views = views.filter(x => x !== v); drawViews(); toast('View deleted'); } catch (err) { toast(err.message, 5000); }
    return;
  }
  if (go) goToView(views.find(x => x.id === go.dataset.go));
};
async function goToView(v) {
  if (!v) return;
  $('#views-list').hidden = true;
  if (sel.value !== v.room) chooseRoom(v.room);
  if (v.view === '3d') {
    if (view !== '3d') await setView('3d', v.cam);
    else { view3d.setCam(v.cam); syncCamSeg(); }
  } else {
    if (view !== '2d') await setView('2d');
    p2.setView(v.cam);
  }
  toast(v.name, 1500);
}
$('#saveview-btn').onclick = async () => {
  if (view === '3d' && !view3d) return;
  const name = prompt('Name this view', `${roomName(sel.value)} ${roomViews().length + 1}`);
  if (!name || !name.trim()) return;
  const v = { id: uid(), name: name.trim(), room: sel.value, view, cam: view === '3d' ? view3d.getCam() : p2.getView(),
    created: new Date().toISOString() };
  try { await saveView(v); views.push(v); drawViews(); toast(`Saved view “${v.name}” — under Views`); }
  catch (err) { toast(err.message, 5000); }
};
document.addEventListener('pointerdown', e => {                    // tap elsewhere closes the list
  if (!e.target.closest('.views-wrap')) $('#views-list').hidden = true;
});
function setMeasuring(on) {
  measuring = on; $('#measure-btn').classList.toggle('on', on); $('#measure-clear').hidden = !on;
  view3d?.setMeasuring(on); if (!on) view3d?.clearMeasures(); hint();
}
$('#measure-btn').onclick = () => setMeasuring(!measuring);

// field of view (owner, 14 Dec 2026): a slider with presets, opened from the 3D dock
{
  const pop = $('#fov-pop'), btn = $('#fov-btn'), range = $('#fov-range'), val = $('#fov-val');
  const show = f => { range.value = f; val.textContent = `${f}°`; btn.textContent = f === 50 ? 'FOV' : `FOV ${f}°`;
    pop.querySelectorAll('[data-fov]').forEach(b => b.classList.toggle('on', +b.dataset.fov === f)); };
  const open = on => { pop.hidden = !on; btn.classList.toggle('on', on); btn.setAttribute('aria-expanded', on); if (on && view3d) show(view3d.fov); };
  btn.onclick = () => open(pop.hidden);
  range.oninput = () => { view3d?.setFov(+range.value); show(+range.value); };
  pop.querySelectorAll('[data-fov]').forEach(b => b.onclick = () => { view3d?.setFov(+b.dataset.fov); show(+b.dataset.fov); });
  document.addEventListener('pointerdown', e => { if (!pop.hidden && !pop.contains(e.target) && e.target !== btn) open(false); });
  window.__fovUI = { open, show };
}
$('#measure-clear').onclick = () => view3d.clearMeasures();

// a high-resolution picture of the 3D view: the share sheet on a phone (Save Image), a download on a computer
$('#photo-btn').onclick = async () => {
  if (!view3d) return;
  toast('Rendering…', 0);
  try {
    const blob = await view3d.snapshot(), name = `${(state.scheme.name || 'design').replace(/[^\w -]+/g, '')} - ${roomName(sel.value)}.png`;
    const file = new File([blob], name, { type: 'image/png' });
    $('#toast').hidden = true;
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); } catch (e) { /* cancelled */ } return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Picture saved');
  } catch (e) { toast('Could not render the picture', 4000); console.error(e); }
};

// keyboard (computer)
addEventListener('keydown', e => {
  if (e.target.closest('input, textarea, select')) return;
  if (e.key === 'Escape') { closeModal(); p2.select(null); if (p2.measuring) setMeasuring2d(false); return; }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); doSave(); return; }
  if (e.key === '3' && !e.metaKey) { setView(view === '3d' ? '2d' : '3d'); return; }
  const p = state.scheme.pieces.find(q => q.id === p2.selected);
  if (!p || view !== '2d') return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); actions.remove(p.id); return; }
  if (e.key.toLowerCase() === 'r') { snapshot(); p.rot = (p.rot + (e.shiftKey ? -15 : 15) + 360) % 360; commit('move'); return; }
  const step = e.shiftKey ? 1 : 1 / 12, mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
  if (mv) { e.preventDefault(); snapshot(); p.x += mv[0]; p.y += mv[1]; commit('move'); }
});
addEventListener('beforeunload', e => { if (state.dirty) { e.preventDefault(); e.returnValue = ''; } });

// go
p2.redraw(); meta(); dimsToggle();
const hashRoom = location.hash.slice(1);
if (!fromBookmark()) chooseRoom(ROOMS.some(r => r.id === hashRoom) ? hashRoom : '');
hint();
loadViews();

$('#furn-btn').onclick = () => furnitureOverview(state.scheme, plan, roomAt);

// offline + instant repeat visits: the service worker keeps the versioned 3D assets (design-sw.js)
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('design-sw.js', { scope: './design' }).catch(() => {});
// smoke test hook (tools/smoke_test.mjs): ?smoke exposes the 3D view's numbers
if (new URLSearchParams(location.search).has('smoke')) window.__design = { setView, get view3d() { return view3d; }, state };
