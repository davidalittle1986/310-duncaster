// Service worker for the design page only (registered with scope ./design, so no other page of the site is touched).
//  - files asked for with ?v=<hash or build> (tools/bump.py stamps them) never change: kept and served from the cache,
//    and the older version of the same file is dropped when a new one arrives
//  - the vendored three.js (versioned folder) likewise
//  - the page and its other files: network first, the cached copy when offline
//  - saved designs (Firebase) and everything else: straight to the network
const CACHE = 'duncaster-design-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('duncaster-design-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

const scopePath = new URL(self.registration.scope).pathname.replace(/design$/, '');   // the site's folder, e.g. /310-duncaster/
const mine = u => u.origin === location.origin && u.pathname.startsWith(scopePath) &&
  /^(design\.html|js\/design\/|js\/vendor\/|css\/design\.css|data\/design\/|icon-|apple-touch-icon)/.test(u.pathname.slice(scopePath.length) || 'design.html');

async function cacheFirst(req, u) {
  const c = await caches.open(CACHE);
  const hit = await c.match(req); if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && res.status === 200) {
    await c.put(req, res.clone());
    if (u.searchParams.has('v')) for (const k of await c.keys()) {               // drop the superseded version
      const ku = new URL(k.url); if (ku.pathname === u.pathname && ku.search !== u.search) await c.delete(k);
    }
  }
  return res;
}
async function networkFirst(req) {
  const c = await caches.open(CACHE);
  try { const res = await fetch(req); if (res.ok && res.status === 200) await c.put(req, res.clone()); return res; }
  catch (e) { const hit = await c.match(req, { ignoreSearch: req.mode === 'navigate' }); if (hit) return hit; throw e; }
}
async function staleWhileRevalidate(req) {
  const c = await caches.open(CACHE), hit = await c.match(req);
  const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
  return hit || net;
}

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) { e.respondWith(staleWhileRevalidate(req)); return; }
  if (!mine(u) || u.pathname.includes('/data/design/schemes/')) return;
  if (u.searchParams.has('v') || u.pathname.includes('/js/vendor/')) e.respondWith(cacheFirst(req, u));
  else e.respondWith(networkFirst(req));
});
