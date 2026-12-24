// Forms and sheets: add / edit a piece, the selected-piece inspector, finishes, schemes, GitHub token.
import { TYPES, TYPE, WALL_HUNG } from './catalog.js';
import { asset } from './assets.js';
import { FLOORS, PAINTS, roomFinish, FINISH_LINKS } from './finishes.js';
import { fmtFtIn, fmtIn, hits } from './geom.js';
import { checkToken, state, snapshot, commit, uid, shrinkImage, dominantColor, listSchemes, readScheme, load, blankScheme,
  saveScheme, pinNeeded, token, setToken, slugify, CLOUD } from './store.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const modal = $('#modal'), card = $('#modal-card');
export function closeModal() { modal.hidden = true; card.innerHTML = ''; document.onpaste = null; }
modal.addEventListener('pointerdown', e => { if (e.target === modal) closeModal(); });
export function openModal(html) { card.innerHTML = html; modal.hidden = false; card.scrollTop = 0; }

let toastT;
export function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT);
  if (ms) toastT = setTimeout(() => (t.hidden = true), ms); }

// lengths: 84 / 84" / 7' / 7'2" / 7 ft 2 in / 213 cm  ->  inches
export function parseLen(s) {
  s = String(s || '').trim().toLowerCase().replace(/[”″]/g, '"').replace(/[’′]/g, "'");
  if (!s) return NaN;
  let m = s.match(/^([\d.]+)\s*cm$/); if (m) return +m[1] / 2.54;
  m = s.match(/^([\d.]+)\s*mm$/); if (m) return +m[1] / 25.4;
  m = s.match(/^([\d.]+)\s*(?:'|ft|feet)\s*(?:([\d.]+)\s*(?:"|in|inches)?)?$/); if (m) return +m[1] * 12 + (+m[2] || 0);
  m = s.match(/^([\d.]+)\s*(?:"|in|inches)?$/); if (m) return +m[1];
  return NaN;
}
// a product name from the link: …/products/york-slope-arm-sofa/?… -> York Slope Arm Sofa
function nameFromUrl(u) {
  try {
    const parts = new URL(u).pathname.split('/').filter(p => p && !/^(products?|p|shop|catalog|item|dp|ip)$/i.test(p) && !/^\d+$/.test(p));
    const best = parts.sort((a, b) => (b.match(/-/g) || []).length - (a.match(/-/g) || []).length)[0] || '';
    return best.replace(/\.(html?|aspx)$/, '').replace(/[-_]+/g, ' ').replace(/\b[a-z]/g, c => c.toUpperCase()).replace(/\s\w*\d\w*$/, '').trim();
  } catch (e) { return ''; }
}
const retailer = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };

// best guess at the piece type from a product name / link (most specific first)
const GUESS = [
  [/round[\s-]*(rug|carpet)|rug.*\bround\b/, 'round_rug'], [/\b(rugs?|carpet|runner|dhurrie|kilim)\b/, 'rug'],
  [/floor[\s-]*lamp/, 'floor_lamp'], [/\blamp\b/, 'table_lamp'], [/nightstand|bedside/, 'nightstand'],
  [/sectional/, 'sectional'], [/loveseat|love[\s-]seat|settee/, 'loveseat'], [/\b(sofa|couch)\b/, 'sofa'],
  [/ottoman|pouf|footstool/, 'ottoman'], [/bar[\s-]*stool|counter[\s-]*stool|\bstool\b/, 'bar_stool'],
  [/dining[\s-]*(side|arm)?[\s-]*chair/, 'dining_chair'], [/arm[\s-]*chair|swivel|lounge[\s-]*chair|accent[\s-]*chair|club[\s-]*chair|\bchair\b/, 'armchair'],
  [/\bbench\b/, 'bench'], [/(round|oval|pedestal).*coffee|coffee.*\b(round|drum)\b/, 'round_coffee'], [/coffee[\s-]*table|cocktail[\s-]*table/, 'coffee_table'],
  [/side[\s-]*table|end[\s-]*table|accent[\s-]*table|drink[\s-]*table|\bc[\s-]*table/, 'side_table'], [/console/, 'console'],
  [/(round|pedestal).*(dining|table)|dining.*\bround\b/, 'round_table'], [/dining[\s-]*table|kitchen[\s-]*table|extending[\s-]*table/, 'dining_table'],
  [/\bdesk\b/, 'desk'], [/media|tv[\s-]*(stand|console)|entertainment/, 'media'],
  [/dresser|chest[\s-]*of[\s-]*drawers|\bchest\b/, 'dresser'], [/bookcase|bookshelf|etagere|shelving/, 'bookcase'],
  [/\bking\b/, 'bed_king'], [/\bbed\b|headboard/, 'bed_queen'],
  [/\bplant\b|\btree\b|\bfaux\b|\bolive\b|\bfig\b/, 'plant'], [/\btv\b|television/, 'tv'], [/mirror|\bart\b|\bprint\b|canvas/, 'art'],
  [/piano/, 'piano'], [/\btable\b/, 'coffee_table'],
];
export function guessType(text) {
  const s = ' ' + String(text || '').toLowerCase().replace(/https?:\/\/[^/]+/, '').replace(/[-_/?=&.+%]+/g, ' ') + ' ';
  for (const [re, id] of GUESS) if (re.test(s) && TYPE[id]) return id;
  return null;
}

// ─── add / edit piece ───
// from: what the "Send to Duncaster" bookmark read off a product page — { name, url, photo, sizes: [{ w, d, h, round, label }] }
export function pieceForm(existing, place, from) {
  const p = existing ? { ...existing } : { type: 'sofa', name: from?.name || '', url: from?.url || '', w: 0, d: 0, h: 0, color: '', photo: '' };
  const sizes = (from?.sizes || []).filter(s => s.w > 0 && s.d > 0);
  const inch = v => `${round(v)}"`;
  const t0 = TYPE[p.type];
  const groups = [...new Set(TYPES.map(t => t.group))];
  openModal(`
    <h2>${existing ? 'Edit piece' : 'Add a piece'}</h2>
    <label class="field"><span>Product link (optional)</span>
      <input id="f-url" type="url" inputmode="url" placeholder="https://www.potterybarn.com/products/…" value="${esc(p.url)}"></label>
    <label class="field"><span>Name</span><input id="f-name" placeholder="e.g. York slope-arm sofa" value="${esc(p.name)}"></label>
    ${sizes.length ? `<div class="field"><span>Sizes on the product page</span><div class="sizes">${sizes.map((s, i) =>
      `<button type="button" data-size="${i}">${s.round ? `${inch(s.w)} round` : `${inch(s.w)} × ${inch(s.d)}`}${s.h ? `<small>${inch(s.h)} high</small>` : ''}</button>`).join('')}</div></div>` : ''}
    <div class="field"><span>Type</span>
      ${groups.map(gr => `<div class="types" style="margin-bottom:6px">${TYPES.filter(t => t.group === gr).map(t =>
        `<button type="button" data-type="${t.id}" class="${t.id === p.type ? 'on' : ''}">${t.label}</button>`).join('')}</div>`).join('')}
    </div>
    <div class="field"><span>${sizes.length ? 'Or a custom size' : 'Size from the product page'} — inches (or 7' 2", 213 cm)</span>
      <div class="dims">
        <input id="f-w" placeholder="Width ${t0.w}" value="${p.w ? round(p.w * 12) : ''}">
        <input id="f-d" placeholder="Depth ${t0.d}" value="${p.d ? round(p.d * 12) : ''}">
        <input id="f-h" placeholder="Height ${t0.h}" value="${p.h ? round(p.h * 12) : ''}">
      </div></div>
    <label class="field" id="f-z-wrap"><span>Height off the floor (inches)</span><input id="f-z" value="${p.z ? round(p.z * 12) : ''}" placeholder="${t0.z}"></label>
    <div class="field"><span>Product photo (optional — paste, or choose from Photos)</span>
      <div class="paste-zone" id="f-photo-zone">${p.photo ? `<img src="${esc(p.photo)}">` : ''}Tap to choose a photo, or copy the image on the product page and press Paste</div>
      <div class="row"><button type="button" class="mini" id="f-paste">Paste image</button>
        <button type="button" class="mini danger" id="f-photo-clear" ${p.photo ? '' : 'hidden'}>Remove photo</button>
        <input type="file" id="f-file" accept="image/*" hidden></div></div>
    <label class="field"><span>Colour</span><div class="row"><input type="color" id="f-color" value="${p.color || t0.color}" style="width:64px;padding:2px">
      <button type="button" class="mini" id="f-color-photo">Match photo</button></div></label>
    ${existing ? '' : `<p class="hint-link"><button type="button" class="linkish" id="f-bm">Add from a store page in one tap — set up the bookmark</button></p>`}
    <p class="err" id="f-err"></p>
    <div class="btns"><button type="button" class="pill-btn" id="f-cancel">Cancel</button>
      <button type="button" class="pill-btn accent" id="f-ok">${existing ? 'Update' : 'Place it'}</button></div>`);
  let type = p.type, photo = p.photo, colorTouched = !!p.color;
  const showZ = () => { $('#f-z-wrap').hidden = !(WALL_HUNG.has(type) || TYPE[type].z > 0); };
  showZ();
  let typeTouched = !!existing;
  const pickType = (b, guessed) => {
    card.querySelectorAll('[data-type]').forEach(x => { x.classList.toggle('on', x === b); x.classList.toggle('guessed', guessed && x === b); });
    type = b.dataset.type;
    const t = TYPE[type]; $('#f-w').placeholder = `Width ${t.w}`; $('#f-d').placeholder = `Depth ${t.d}`; $('#f-h').placeholder = `Height ${t.h}`;
    $('#f-z').placeholder = t.z; if (!colorTouched) $('#f-color').value = t.color; showZ();
  };
  card.querySelectorAll('[data-type]').forEach(b => b.onclick = () => { typeTouched = true; pickType(b, false); });
  const pickSize = i => {
    const s = sizes[i];
    card.querySelectorAll('[data-size]').forEach(b => b.classList.toggle('on', +b.dataset.size === i));
    $('#f-w').value = round(s.w); $('#f-d').value = round(s.d); $('#f-h').value = s.h ? round(s.h) : '';
  };
  card.querySelectorAll('[data-size]').forEach(b => b.onclick = () => pickSize(+b.dataset.size));
  ['#f-w', '#f-d', '#f-h'].forEach(id => $(id).addEventListener('input', () => card.querySelectorAll('[data-size]').forEach(b => b.classList.remove('on'))));
  // guess the type from the link / name until the owner picks one themselves
  const guess = () => {
    if (typeTouched) return;
    const id = guessType($('#f-name').value + ' ' + $('#f-url').value);
    const b = id && card.querySelector(`[data-type="${id}"]`);
    if (b && id !== type) pickType(b, true); else if (b) b.classList.add('guessed');
  };
  const fromUrl = () => { const u = $('#f-url').value.trim(); if (u && !$('#f-name').value) $('#f-name').value = nameFromUrl(u); guess(); };
  $('#f-url').addEventListener('change', fromUrl);
  $('#f-url').addEventListener('paste', () => setTimeout(fromUrl, 0));
  $('#f-name').addEventListener('input', guess);
  $('#f-color').addEventListener('input', () => (colorTouched = true));
  const setPhoto = async blob => {
    try { photo = await shrinkImage(blob); $('#f-photo-zone').innerHTML = `<img src="${photo}">Photo added`; $('#f-photo-clear').hidden = false;
      if (!colorTouched) { const c = await dominantColor(photo); if (c) $('#f-color').value = c; } }
    catch (e) { $('#f-err').textContent = e.message; }
  };
  $('#f-photo-zone').onclick = () => $('#f-file').click();
  $('#f-file').onchange = e => e.target.files[0] && setPhoto(e.target.files[0]);
  document.onpaste = e => { const it = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/')); if (it) { e.preventDefault(); setPhoto(it.getAsFile()); } };
  $('#f-paste').onclick = async () => {
    try { for (const it of await navigator.clipboard.read()) { const ty = it.types.find(x => x.startsWith('image/')); if (ty) return setPhoto(await it.getType(ty)); }
      $('#f-err').textContent = 'No image on the clipboard. On the product page, press and hold the photo and choose Copy.'; }
    catch (e) { $('#f-err').textContent = 'This browser blocked clipboard reading — tap the box above to choose the photo instead.'; }
  };
  if (from) {
    if (sizes.length) pickSize(0);
    guess();
    // the listing's own photo, when the store lets the image be read
    if (from.photo) fetch(from.photo).then(r => (r.ok ? r.blob() : null)).then(b => b && !photo && setPhoto(b)).catch(() => {});
  }
  $('#f-photo-clear').onclick = () => { photo = ''; $('#f-photo-zone').textContent = 'Tap to choose a photo'; $('#f-photo-clear').hidden = true; };
  $('#f-color-photo').onclick = async () => { if (!photo) return; const c = await dominantColor(photo); if (c) { $('#f-color').value = c; colorTouched = true; } };
  $('#f-cancel').onclick = closeModal;
  $('#f-bm')?.addEventListener('click', bookmarkHelp);
  $('#f-ok').onclick = () => {
    const t = TYPE[type], val = (id, def) => { const v = $(id).value.trim(); return v ? parseLen(v) : def; };
    const w = val('#f-w', t.w), d = val('#f-d', t.d), h = val('#f-h', t.h), z = val('#f-z', t.z);
    if ([w, d, h, z].some(v => !isFinite(v) || v < 0) || w < 0.5 || d < 0.1) {
      $('#f-err').textContent = 'Enter sizes as inches (84), feet-inches (7\' 2") or cm (213 cm).'; return; }
    if (w > 300 || d > 300 || h > 144) { $('#f-err').textContent = 'That is bigger than 25 ft — check the units.'; return; }
    snapshot();
    const out = { ...(existing || {}), type, name: $('#f-name').value.trim() || t.label, url: $('#f-url').value.trim(),
      w: w / 12, d: d / 12, h: Math.max(h, 0.5) / 12, z: (WALL_HUNG.has(type) || t.z) ? z / 12 : 0,
      color: $('#f-color').value, photo };
    if (existing) Object.assign(state.scheme.pieces.find(q => q.id === existing.id), out);
    else { const [x, y] = place(); state.scheme.pieces.push({ id: uid(), x, y, rot: 0, ...out }); }
    closeModal(); commit('pieces');
    return out;
  };
}
const round = v => Math.round(v * 10) / 10;

// ─── inspector for the selected piece ───
export function inspector(plan, id, actions) {
  const box = $('#inspector'), p = state.scheme.pieces.find(q => q.id === id);
  if (!p) { box.hidden = true; return; }
  const h = hits(p, plan, state.scheme.pieces);
  box.innerHTML = `
    ${p.photo ? `<img class="photo" src="${esc(p.photo)}" alt="">` : ''}
    <h3>${esc(p.name || TYPE[p.type]?.label)}</h3>
    <div class="meta">${esc(TYPE[p.type]?.label)} · ${fmtIn(p.w)} W × ${fmtIn(p.d)} D × ${fmtIn(p.h)} H
      ${p.url ? `<br><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(retailer(p.url))} ↗</a>` : ''}
      ${h.length ? `<br><span style="color:var(--danger)">Overlaps ${esc(h[0].replace(/_/g, ' '))}</span>` : ''}</div>
    <div class="row"><label>Rotate</label>
      <button class="mini" data-r="-15">⟲ 15°</button><button class="mini" data-r="15">15° ⟳</button>
      <button class="mini" data-r="90">90°</button><span class="meta" style="margin:0">${Math.round(p.rot)}°</span></div>
    <div class="row"><button class="mini" id="i-edit">Edit</button><button class="mini" id="i-dup">Duplicate</button>
      <button class="mini danger" id="i-del">Delete</button><button class="mini" id="i-close">Done</button></div>`;
  box.hidden = false;
  box.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { snapshot(); p.rot = (((p.rot + +b.dataset.r) % 360) + 360) % 360; commit('move'); });
  $('#i-edit').onclick = () => pieceForm(p);
  $('#i-dup').onclick = () => { snapshot(); const q = { ...p, id: uid(), x: p.x + 1, y: p.y - 1 }; state.scheme.pieces.push(q); commit('pieces'); actions.select(q.id); };
  $('#i-del').onclick = () => actions.remove(p.id);
  $('#i-close').onclick = () => actions.select(null);
}

// ─── finishes for a room ───
export function finishesForm(plan, roomId, onRoom) {
  const rooms = plan.rooms.filter(r => !['stair', 'entry'].includes(r.id));
  const r = rooms.find(q => q.id === roomId) || rooms[0];
  const f = roomFinish(state.scheme, r.id);
  openModal(`
    <h2>Finishes</h2>
    <label class="field"><span>Room</span><select id="fin-room">${rooms.map(q => `<option value="${q.id}" ${q.id === r.id ? 'selected' : ''}>${esc(q.name)}</option>`).join('')}</select></label>
    <div class="field"><span>Floor</span><div class="swatches">${FLOORS.map(x => `<button class="swatch ${x.id === f.floor ? 'on' : ''}" data-floor="${x.id}" title="${x.label}" style="background:${x.color}"></button>`).join('')}</div>
      <small class="meta" id="fin-floor-l" style="color:var(--muted);font-size:.75rem">${FLOORS.find(x => x.id === f.floor)?.label || ''}</small></div>
    <div class="field"><span>Wall paint</span><div class="swatches">${PAINTS.map(x => `<button class="swatch ${x.id === f.paint && !state.scheme.finishes?.[r.id]?.paintColor ? 'on' : ''}" data-paint="${x.id}" title="${x.label}" style="background:${x.color}"></button>`).join('')}
      <input type="color" id="fin-custom" value="${f.paintColor}" title="Custom colour" style="width:34px;height:34px;border-radius:50%;border:2px solid var(--border);padding:0"></div>
      <small class="meta" style="color:var(--muted);font-size:.75rem">Exact paint name / code (optional)</small>
      <input id="fin-note" placeholder="e.g. Benjamin Moore White Dove OC-17" value="${esc(state.scheme.finishes?.[r.id]?.note || '')}"></div>
    <div class="btns"><button class="pill-btn" id="fin-all">Use on every room</button><button class="pill-btn accent" id="fin-done">Done</button></div>`);
  const set = (patch) => { snapshot(); state.scheme.finishes = state.scheme.finishes || {};
    state.scheme.finishes[r.id] = { ...(state.scheme.finishes[r.id] || {}), ...patch }; commit('finish'); };
  $('#fin-room').onchange = e => { finishesForm(plan, e.target.value, onRoom); onRoom?.(e.target.value); };
  card.querySelectorAll('[data-floor]').forEach(b => b.onclick = () => { set({ floor: b.dataset.floor, floorColor: undefined });
    card.querySelectorAll('[data-floor]').forEach(x => x.classList.toggle('on', x === b)); $('#fin-floor-l').textContent = b.title; });
  card.querySelectorAll('[data-paint]').forEach(b => b.onclick = () => { set({ paint: b.dataset.paint, paintColor: undefined });
    card.querySelectorAll('[data-paint]').forEach(x => x.classList.toggle('on', x === b)); });
  $('#fin-custom').onchange = e => { set({ paintColor: e.target.value }); card.querySelectorAll('[data-paint]').forEach(x => x.classList.remove('on')); };
  $('#fin-note').onchange = e => set({ note: e.target.value.trim() });
  $('#fin-all').onclick = () => { const cur = state.scheme.finishes[r.id] || {}; snapshot();
    for (const q of rooms) if (!['garage', 'porch', 'veranda', 'bath2'].includes(q.id)) state.scheme.finishes[q.id] = { ...cur };
    commit('finish'); toast('Applied to the interior rooms (not the bath, porch or garage)'); };
  $('#fin-done').onclick = closeModal;
}

// ─── GitHub token ───
export function tokenForm(after) {
  openModal(`
    <h2>Connect saving</h2>
    <p>Saving writes your schemes into the site's GitHub repository. This device needs a GitHub access token once (the
      photo gallery uses the same one, so if you upload photos here you may already have it).</p>
    <p>1. Open <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">GitHub → new fine-grained token</a>.<br>
      2. Repository access: <b>Only select repositories → 310-duncaster</b>.<br>
      3. Permissions → Repository → <b>Contents: Read and write</b>. Generate, copy it.<br>
      4. Paste it below. It stays on this device only.</p>
    <label class="field"><span>Token</span><input id="t-tok" type="password" autocomplete="off" placeholder="github_pat_…" value=""></label>
    <p class="err" id="t-err"></p>
    <div class="btns">${token() ? '<button class="pill-btn" id="t-forget">Forget token</button>' : ''}
      <button class="pill-btn" id="t-cancel">Cancel</button><button class="pill-btn accent" id="t-ok">Save token</button></div>`);
  $('#t-cancel').onclick = closeModal;
  if ($('#t-forget')) $('#t-forget').onclick = () => { setToken(''); toast('Token removed from this device'); closeModal(); };
  $('#t-ok').onclick = async () => { const v = $('#t-tok').value.trim();
    if (!/^(github_pat_|ghp_)/.test(v)) { $('#t-err').textContent = 'That does not look like a GitHub token (starts with github_pat_).'; return; }
    const ok = $('#t-ok'); ok.disabled = true; ok.textContent = 'Checking…';
    const why = await checkToken(v);
    ok.disabled = false; ok.textContent = 'Save token';
    if (why) { $('#t-err').textContent = why; return; }
    setToken(v); closeModal(); toast('Token works — saving'); after?.(); };
}

// the PIN a locked design asks for on every save
function pinForm(err = '') {
  openModal(`
    <h2>Enter PIN to save</h2>
    <p>“${esc(state.scheme.name)}” is protected. To keep your changes without the PIN, use <b>Saved Designs → Save a copy as…</b></p>
    <label class="field"><span>PIN</span><input id="p-pin" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="off" style="-webkit-text-security:disc"></label>
    <p class="err" id="p-err">${esc(err)}</p>
    <div class="btns"><button class="pill-btn" id="p-cancel">Cancel</button><button class="pill-btn accent" id="p-ok">Save</button></div>`);
  const box = $('#p-pin'), go = () => { const v = box.value.trim(); if (!v) { $('#p-err').textContent = 'Enter the PIN.'; return; } closeModal(); doSave(v); };
  $('#p-cancel').onclick = closeModal; $('#p-ok').onclick = go;
  box.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go(); } }; box.focus();
}

export async function doSave(pin) {
  if (!CLOUD && !token()) return tokenForm(doSave);
  if (pin === undefined && pinNeeded()) return pinForm();
  const btn = $('#save-btn'); btn.disabled = true;
  try { await saveScheme(m => toast(m, 0), pin); toast(CLOUD ? `Saved “${state.scheme.name}” — it's on every device now.` : `Saved “${state.scheme.name}”. Others see it in about a minute.`); }
  catch (e) { if (e.pin) pinForm(e.message); else if (e.auth) { toast(e.message, 5000); tokenForm(doSave); } else toast(e.message, 6000); }
  finally { btn.disabled = false; }
}

// ─── schemes ───
export async function schemesForm() {
  openModal(`<h2>Saved Designs</h2><p>Loading…</p>`);
  let list = [];
  try { list = await listSchemes(); } catch (e) { /* offline */ }
  const cur = state.scheme;
  openModal(`
    <h2>Saved Designs</h2>
    <label class="field"><span>This design's name</span><div class="row" style="margin:0"><input id="s-name" style="flex:1" value="${esc(cur.name)}">
      <button class="mini" id="s-rename">Rename</button></div></label>
    <div class="row"><button class="mini" id="s-new">New blank design</button><button class="mini" id="s-copy">Save a copy as…</button></div>
    <div class="field"><span>Saved</span><div class="list">${list.length ? list.map(s => `
      <div class="item ${s.slug === cur.slug ? 'on' : ''}" data-slug="${esc(s.slug)}"><div class="grow"><b>${esc(s.name)}</b>
        <small>${s.updated ? new Date(s.updated).toLocaleString() : 'not saved yet'}${s.pieces != null ? ` · ${s.pieces} pieces` : ''}</small></div></div>`).join('') : '<p>Nothing saved yet — press Save to keep this one.</p>'}</div></div>
    ${state.dirty ? '<p style="color:var(--danger)">This design has unsaved changes.</p>' : ''}
    <div class="btns">${CLOUD ? '' : `<button class="pill-btn" id="s-token">${token() ? 'GitHub token…' : 'Connect saving…'}</button>`}<button class="pill-btn accent" id="s-done">Done</button></div>`);
  $('#s-done').onclick = closeModal;
  if ($('#s-token')) $('#s-token').onclick = () => tokenForm();
  $('#s-rename').onclick = () => { const n = $('#s-name').value.trim(); if (!n) return; snapshot(); cur.name = n; commit('meta'); toast('Renamed — press Save to keep it'); };
  $('#s-new').onclick = () => { if (state.dirty && !confirm('Discard unsaved changes to this design?')) return;
    const n = prompt('Name for the new design', 'Option B'); if (!n) return; load(blankScheme(n), { dirty: true }); closeModal(); };
  $('#s-copy').onclick = () => { const n = prompt('Name for the copy', cur.name + ' (copy)'); if (!n) return;
    load({ ...JSON.parse(JSON.stringify(cur)), name: n, slug: slugify(n), updated: null }, { dirty: true }); closeModal(); toast('Copy made — press Save to keep it'); };
  card.querySelectorAll('.item[data-slug]').forEach(it => it.onclick = async e => {
    if (state.dirty && !confirm('Discard unsaved changes to this design?')) return;
    try { load(await readScheme(it.dataset.slug)); closeModal(); history.replaceState(null, '', `?scheme=${it.dataset.slug}`); }
    catch (err) { toast(err.message, 5000); }
  });
  // owner, 10 Dec 2026: saved designs can't be deleted from the app - only by the owner, via Claude Code
}

// ─── "Send to Duncaster" bookmark: set-up help.  The bookmark is js/design/grab.js, read fresh so it never goes stale ───
export async function bookmarkHelp() {
  let code;
  try {
    const src = await (await fetch(new URL('./grab.js', import.meta.url))).text();
    code = 'javascript:' + encodeURIComponent(src.split('\n').map(l => l.replace(/^\s*\/\/.*$/, '').replace(/\s+\/\/ [^'"]*$/, '').trim()).filter(Boolean).join(' '));
  } catch (e) { toast('Could not load the bookmark — check the connection', 4000); return; }
  const phone = /iPhone|iPad|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && innerWidth < 900);
  openModal(`
    <h2>Send to Duncaster</h2>
    <p>A bookmark that reads a product page's sizes and opens <b>Add a piece</b> here with each size as a button. Works on any store. Set it up once in each browser.</p>
    ${phone ? `
    <ol class="steps">
      <li><button type="button" class="pill-btn accent" id="bm-copy">Copy the bookmark code</button></li>
      <li>In Safari, open any page, tap <b>Share</b> → <b>Add Bookmark</b>, name it <b>Send to Duncaster</b>, Save.</li>
      <li>Open <b>Bookmarks</b>, tap <b>Edit</b>, tap the new bookmark, clear the address, and paste.</li>
      <li>On a product page, open Bookmarks and tap <b>Send to Duncaster</b>.</li>
    </ol>` : `
    <ol class="steps">
      <li>Show the bookmarks bar (<b>⌘⇧B</b> in Chrome, <b>⌘⇧B</b> in Safari's View menu; <b>Ctrl+Shift+B</b> on Windows).</li>
      <li>Drag this button onto the bar: <a class="pill-btn accent bm-drag" href="#">Send to Duncaster</a></li>
      <li>On a product page, click it in the bar.</li>
    </ol>
    <p class="muted">Can't drag? <button type="button" class="linkish" id="bm-copy">Copy the code</button>, add any bookmark and paste it in as the address.</p>`}
    <div class="btns"><button type="button" class="pill-btn" id="bm-close">Done</button></div>`);
  const drag = card.querySelector('.bm-drag');
  if (drag) { drag.setAttribute('href', code); drag.onclick = e => { e.preventDefault(); toast('Drag it to the bookmarks bar — clicking here does nothing', 3000); }; }
  $('#bm-copy').onclick = async () => {
    try { await navigator.clipboard.writeText(code); toast('Copied — now paste it as the bookmark address', 3000); }
    catch (e) { prompt('Copy this, then paste it as the bookmark address:', code); }
  };
  $('#bm-close').onclick = closeModal;
}

// ─── furniture overview (owner, 10 Dec 2026): every piece placed in this design, grouped, with product links ───
let productInfo = null;
export async function furnitureOverview(scheme, plan, roomAt) {
  productInfo ||= await fetch('data/design/products/products.json').then(r => (r.ok ? r.json() : {})).catch(() => ({}));
  const e = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const key = p => (p.url || p.name || '').split(/[?#]/)[0].replace(/\/$/, '');
  const groups = new Map();
  for (const p of scheme.pieces || []) {
    if (!p) continue;
    const k = key(p) || p.id, g = groups.get(k) || { p, n: 0, rooms: new Set() };
    g.n++; const r = roomAt(plan, +p.x, +p.y); g.rooms.add(r ? r.name || r.id : 'Outside');
    groups.set(k, g);
  }
  // under 4 ft in inches; 4 ft and over in feet (owner, 13 Dec 2026: a 10' x 14' rug, not 120" x 168")
  const frac = q => ['', '¼', '½', '¾'][q];
  const inch = f => {
    const q = Math.round(+f * 12 * 4); if (q < 48 * 4) return Math.floor(q / 4) + frac(q % 4) + '"';
    const ft = Math.floor(q / 48), r = q - ft * 48; return r ? `${ft}'-${Math.floor(r / 4)}${frac(r % 4)}"` : `${ft}'`;
  };
  const byRoom = new Map();
  for (const g of groups.values()) { const r = [...g.rooms][0]; (byRoom.get(r) || byRoom.set(r, []).get(r)).push(g); }
  const total = [...groups.values()].reduce((a, g) => a + g.n, 0);
  let html = `<div class="furn-head"><h2>Furniture</h2><small>${e(scheme.name || '')} · ${groups.size} items · ${total} pieces</small></div>`;
  for (const [room, list] of [...byRoom].sort((a, b) => String(a[0]).localeCompare(String(b[0])))) {
    html += `<div class="furn-room">${e(room)}</div>`;
    for (const g of list.sort((a, b) => a.p.name.localeCompare(b.p.name))) {
      const p = g.p, info = productInfo[key(p)] || {}, img = info.img || p.photo;
      const brand = info.brand || (p.url ? new URL(p.url).hostname.replace(/^www\./, '') : '');
      const rooms = g.rooms.size > 1 ? ` · also in ${[...g.rooms].slice(1).map(e).join(', ')}` : '';
      html += `<div class="furn-item">${img ? `<img src="${e(img)}" alt="" loading="lazy">` : '<i class="nophoto"></i>'}
        <div><b>${e(info.title || p.name)}<span class="furn-qty">×${g.n}</span></b>
        <span>${e(brand)}${info.finish ? ' · ' + e(info.finish) : ''} · ${inch(p.w)} w × ${inch(p.d)} d × ${inch(p.h)} h${rooms}</span></div>
        ${p.url ? `<a class="go" href="${e(p.url)}" target="_blank" rel="noopener">Link ↗</a>` : '<span></span>'}</div>`;
    }
  }
  if (!groups.size) html += '<p>No furniture placed in this design yet.</p>';
  // finishes that aren't furniture but are bought the same way (owner, 13 Dec 2026)
  html += '<div class="furn-room">Finishes</div>';
  for (const f of FINISH_LINKS) html += `<div class="furn-item"><img src="${e(asset(f.img))}" alt="" loading="lazy">
    <div><b>${e(f.title)}</b><span>${e(f.brand)} · ${e(f.where)}</span></div>
    <a class="go" href="${e(f.url)}" target="_blank" rel="noopener">Link ↗</a></div>`;
  setTimeout(() => { const c = document.getElementById('furn-close'); if (c) c.onclick = closeModal; });
  openModal(html + '<div class="btns"><button class="pill-btn accent" type="button" id="furn-close">Close</button></div>');
}
