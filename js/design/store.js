// Scheme state, undo, the on-device draft and saving to GitHub (the gallery's gh_token, same repo).
export const REPO = { owner: 'davidalittle1986', name: '310-duncaster', branch: 'main' };
const DIR = 'data/design/schemes';
const PHOTO_DIR = 'data/design/photos';
const API = `https://api.github.com/repos/${REPO.owner}/${REPO.name}/contents/`;
const DRAFT = 'designDraft', LOCAL = 'designSchemes';

// ─── shared save: one online database every phone / computer reads and writes, no sign-in ───
// Firebase Realtime Database (REST). Designs live at <CLOUD>/duncaster/designs/<slug>, the list at /duncaster/index.
// The house plan isn't private, so the database is open to anyone who has the site.
export const CLOUD = 'https://duncaster-design-default-rtdb.firebaseio.com';
const ROOT = 'duncaster';
async function cloud(method, path, body) {
  let r;
  try {
    r = await fetch(`${CLOUD}/${ROOT}/${path}.json`, { method, cache: 'no-store',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
      body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch (e) { throw new Error('Could not reach the saved designs — check the connection and try again.'); }
  if (!r.ok) throw new Error(`The saved designs answered ${r.status} — try again in a minute.`);
  return r.json();
}
// the database drops empty lists and turns lists into numbered objects; put them back
function tidy(sc) {
  const list = v => (v ? Object.values(v) : []);
  sc.pieces = list(sc.pieces); sc.measures = list(sc.measures); sc.finishes = sc.finishes || {};
  return sc;
}

export const slugify = s => (s || 'scheme').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'scheme';
export const uid = () => Math.random().toString(36).slice(2, 9);

export function blankScheme(name = 'Option A') {
  return { version: 1, name, slug: slugify(name), updated: null, pieces: [], finishes: {} };
}

// ─── live state + undo ───
const listeners = new Set();
export const state = { scheme: blankScheme(), dirty: false, savedSha: null };
const undoStack = [];
export function onChange(fn) { listeners.add(fn); }
function emit(kind) { for (const fn of listeners) fn(kind); }
export function snapshot() {
  undoStack.push(JSON.stringify(state.scheme));
  if (undoStack.length > 80) undoStack.shift();
}
export function commit(kind = 'edit') {
  state.dirty = true;
  try { localStorage.setItem(DRAFT, JSON.stringify(state.scheme)); localStorage.setItem(DRAFT + 'Dirty', '1'); } catch (e) { /* photos can overflow quota */ }
  emit(kind);
}
export function undo() {
  if (!undoStack.length) return false;
  state.scheme = JSON.parse(undoStack.pop());
  commit('undo');
  return true;
}
export function load(scheme, { dirty = false } = {}) {
  state.scheme = scheme; state.dirty = dirty; undoStack.length = 0;
  try { localStorage.setItem(DRAFT, JSON.stringify(scheme)); localStorage.setItem(DRAFT + 'Dirty', dirty ? '1' : '0'); } catch (e) { /* ignore */ }
  emit('load');
}
export function restoreDraft() {
  try { const d = JSON.parse(localStorage.getItem(DRAFT) || 'null');
    if (d && d.pieces) { state.dirty = localStorage.getItem(DRAFT + 'Dirty') === '1'; return d; } } catch (e) { /* ignore */ }
  return null;
}

// ─── listing / reading schemes (public: no token needed) ───
function localIndex() { try { return JSON.parse(localStorage.getItem(LOCAL) || '{}'); } catch (e) { return {}; } }
function rememberLocal(s) { const i = localIndex(); i[s.slug] = { name: s.name, updated: s.updated }; localStorage.setItem(LOCAL, JSON.stringify(i)); }

export async function listSchemes() {
  if (CLOUD) {
    const idx = (await cloud('GET', 'index')) || {};
    return Object.entries(idx).map(([slug, v]) => ({ slug, ...v })).sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));
  }
  let index = {};
  try { const r = await fetch(`${DIR}/index.json?t=${Date.now()}`); if (r.ok) index = await r.json(); } catch (e) { /* none yet */ }
  const merged = { ...index };
  for (const [slug, v] of Object.entries(localIndex())) if (!merged[slug] || (v.updated || '') > (merged[slug].updated || '')) merged[slug] = v;
  return Object.entries(merged).map(([slug, v]) => ({ slug, ...v })).sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));
}
export async function readScheme(slug) {
  if (CLOUD) {
    const sc = await cloud('GET', `designs/${slug}`);
    if (sc) return tidy(sc);
  }
  const tok = CLOUD ? '' : token();
  if (tok) {                                                   // fresh copy straight from the repo
    const r = await gh('GET', `${DIR}/${slug}.json`);
    if (r) return JSON.parse(decodeURIComponent(escape(atob(r.content.replace(/\n/g, '')))));
  }
  const r = await fetch(`${DIR}/${slug}.json?t=${Date.now()}`);
  if (!r.ok) throw new Error(`Could not load “${slug}” (it may still be publishing; try again in a minute)`);
  return r.json();
}

// ─── GitHub writes ───
export const token = () => { try { return localStorage.getItem('gh_token') || ''; } catch (e) { return ''; } };
export const setToken = t => { if (t) localStorage.setItem('gh_token', t.trim()); else localStorage.removeItem('gh_token'); };

// check a token before keeping it: returns '' if it can write to the repo, else a plain-English reason
export async function checkToken(tok) {
  let r;
  try {
    r = await fetch(`https://api.github.com/repos/${REPO.owner}/${REPO.name}`, { cache: 'no-store',
      headers: { Authorization: `Bearer ${tok}`, Accept: 'application/vnd.github+json' } });
  } catch (e) { return 'Could not reach GitHub — check the connection and try again.'; }
  if (r.status === 401) return 'GitHub does not recognise this token: it was mistyped, revoked or has expired. Make a new one.';
  if (r.status === 404 || r.status === 403) return 'The token works but cannot see 310-duncaster. Edit it on GitHub: Repository access → Only select repositories → 310-duncaster.';
  if (!r.ok) return `GitHub answered ${r.status}. Try again in a minute.`;
  const j = await r.json();
  if (j.permissions && !j.permissions.push) return 'The token can read 310-duncaster but not write to it. Edit it on GitHub: Permissions → Repository → Contents → Read and write.';
  return '';
}

async function gh(method, path, body) {
  const r = await fetch(API + path + (method === 'GET' ? `?ref=${REPO.branch}&t=${Date.now()}` : ''), {
    method, cache: 'no-store',
    headers: { Authorization: `Bearer ${token()}`, Accept: 'application/vnd.github+json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (method === 'GET' && r.status === 404) return null;
  if (r.status === 401) { const e = new Error('GitHub no longer accepts the saved token (expired or revoked) — paste a new one.'); e.auth = true; throw e; }
  if (r.status === 403) { const e = new Error('The saved token cannot write to 310-duncaster — it needs Contents: Read and write.'); e.auth = true; throw e; }
  if (!r.ok) throw new Error(`GitHub ${method} ${path}: ${r.status} ${(await r.text()).slice(0, 160)}`);
  return r.json();
}
const b64 = s => btoa(unescape(encodeURIComponent(s)));
async function putFile(path, contentB64, message) {
  const cur = await gh('GET', path);
  return gh('PUT', path, { message, content: contentB64, branch: REPO.branch, ...(cur ? { sha: cur.sha } : {}) });
}

// upload any pasted photos (data: URLs) once, as small JPEGs; pieces then point at the repo copy
async function uploadPhotos(scheme, progress) {
  const pending = scheme.pieces.filter(p => p.photo && p.photo.startsWith('data:'));
  let n = 0;
  for (const p of pending) {
    progress?.(`Uploading photo ${++n} of ${pending.length}…`);
    const data = p.photo.split(',')[1];
    const name = `${PHOTO_DIR}/${slugify(p.name || p.type)}-${(await hash(data)).slice(0, 10)}.jpg`;
    if (!(await gh('GET', name))) await gh('PUT', name, { message: `Design photo: ${p.name || p.type}`, content: data, branch: REPO.branch });
    for (const q of scheme.pieces) if (q.photo === p.photo) q.photo = name;
  }
}
async function hash(s) {
  const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

// designs that ask for a PIN on every save (owner, 24 Dec 2026), by the name being saved, so renaming another design to it
// asks too. It stops accidental overwrites from the app; the database itself is open, so it is not real security
const LOCKED = { 'david-s-design': '9fa74a68c6f222ecbb7ae55cdbe7fb3c483c7fccea0821757f9791de909da979' };
export const pinNeeded = () => !!LOCKED[slugify(state.scheme.name)];
async function pinOk(pin) {
  const slug = slugify(state.scheme.name), buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`duncaster:${slug}:${pin || ''}`));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('') === LOCKED[slug];
}

export async function saveScheme(progress, pin) {
  if (pinNeeded() && !(await pinOk(pin))) { const e = new Error('That PIN is not right — nothing was saved.'); e.pin = true; throw e; }
  if (CLOUD) {
    const sc = state.scheme;
    sc.slug = slugify(sc.name); sc.updated = new Date().toISOString();
    progress?.('Saving…');
    await cloud('PUT', `designs/${sc.slug}`, sc);
    await cloud('PUT', `index/${sc.slug}`, { name: sc.name, updated: sc.updated, pieces: sc.pieces.length });
    state.dirty = false;
    try { localStorage.setItem(DRAFT, JSON.stringify(sc)); localStorage.setItem(DRAFT + 'Dirty', '0'); } catch (e) { /* ignore */ }
    emit('saved');
    return;
  }
  if (!token()) { const e = new Error('No GitHub token on this device yet.'); e.auth = true; throw e; }
  const s = state.scheme;
  s.slug = slugify(s.name); s.updated = new Date().toISOString();
  await uploadPhotos(s, progress);
  progress?.('Saving scheme…');
  await putFile(`${DIR}/${s.slug}.json`, b64(JSON.stringify(s, null, 1)), `Design scheme: ${s.name}`);
  progress?.('Updating list…');
  const cur = await gh('GET', `${DIR}/index.json`);
  const index = cur ? JSON.parse(decodeURIComponent(escape(atob(cur.content.replace(/\n/g, ''))))) : {};
  index[s.slug] = { name: s.name, updated: s.updated, pieces: s.pieces.length };
  await gh('PUT', `${DIR}/index.json`, { message: `Design schemes index: ${s.name}`, content: b64(JSON.stringify(index, null, 1)),
    branch: REPO.branch, ...(cur ? { sha: cur.sha } : {}) });
  rememberLocal(s);
  state.dirty = false;
  try { localStorage.setItem(DRAFT, JSON.stringify(s)); localStorage.setItem(DRAFT + 'Dirty', '0'); } catch (e) { /* ignore */ }
  emit('saved');
}

export async function deleteScheme(slug) {
  if (CLOUD) { await cloud('DELETE', `index/${slug}`); await cloud('DELETE', `designs/${slug}`); return; }
  const cur = await gh('GET', `${DIR}/${slug}.json`);
  if (cur) await gh('DELETE', `${DIR}/${slug}.json`, { message: `Delete design scheme ${slug}`, sha: cur.sha, branch: REPO.branch });
  const idx = await gh('GET', `${DIR}/index.json`);
  if (idx) { const index = JSON.parse(decodeURIComponent(escape(atob(idx.content.replace(/\n/g, ''))))); delete index[slug];
    await gh('PUT', `${DIR}/index.json`, { message: `Design schemes index: remove ${slug}`, content: b64(JSON.stringify(index, null, 1)), sha: idx.sha, branch: REPO.branch }); }
  const l = localIndex(); delete l[slug]; localStorage.setItem(LOCAL, JSON.stringify(l));
}

// ─── saved views (shared, not per design: compare designs from the same spot) ───
export async function listViews() {
  if (!CLOUD) return [];
  const v = (await cloud('GET', 'views')) || {};
  return Object.entries(v).map(([id, x]) => ({ id, ...x })).sort((a, b) => (a.created || '').localeCompare(b.created || ''));
}
export const saveView = v => cloud('PUT', `views/${v.id}`, v);
export const deleteView = id => cloud('DELETE', `views/${id}`);

// shrink a pasted / chosen image to a ≤ 640 px JPEG data URL
export function shrinkImage(blob, max = 640) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(blob);
    img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.8)); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Could not read that image')); };
    img.src = url;
  });
}
// average colour of an image (to tint the 3D shape from the product photo)
export function dominantColor(src) {
  return new Promise(res => {
    const img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 24; const g = c.getContext('2d');
      g.drawImage(img, 0, 0, 24, 24); const d = g.getImageData(0, 0, 24, 24).data; let r = 0, gg = 0, b = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) { const R = d[i], G = d[i + 1], B = d[i + 2];
        if (R > 235 && G > 235 && B > 235) continue;                    // skip the white studio background
        r += R; gg += G; b += B; n++; }
      if (!n) return res(null);
      res('#' + [r, gg, b].map(v => Math.round(v / n).toString(16).padStart(2, '0')).join('')); };
    img.onerror = () => res(null); img.src = src;
  });
}
