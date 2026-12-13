#!/usr/bin/env node
// Smoke test for the design page: serves the site, opens design.html in headless Chrome at iPhone size, switches to 3D,
// waits for the full model, and fails on any page error or a blown budget.  Run before pushing (the pre-push hook does):
//   node tools/smoke_test.mjs            (needs Google Chrome and ~/.cache/duncaster-tools with playwright-core)
import { createRequire } from 'module'; import { fileURLToPath } from 'url';
import http from 'http'; import fs from 'fs'; import path from 'path'; import os from 'os';
const DEPS = process.env.DUNCASTER_TOOLS || path.join(os.homedir(), '.cache/duncaster-tools');
const { chromium } = createRequire(path.join(DEPS, 'package.json'))('playwright-core');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const BUDGET = { calls: 320, triangles: 1.6e6, firstViewSec: 20, fullSec: 60 };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.ktx2': 'image/ktx2', '.gz': 'application/octet-stream', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Content-Length': fs.statSync(p).size });
  fs.createReadStream(p).pipe(res);
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;

const fails = [], log = (...a) => console.log('  ', ...a);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => fails.push(`page error: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_INTERNET|firebaseio/i.test(m.text())) fails.push(`console: ${m.text()}`); });
  page.on('requestfailed', r => { if (!/firebaseio|fonts\.g/.test(r.url())) fails.push(`request failed: ${r.url()}`); });
  // designs come from Firebase: give the page a fixed one instead, so the test needs no network and can't touch real data
  const scheme = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'smoke_scheme.json')));
  await page.route(/firebaseio\.com/, r => r.request().method() !== 'GET' ? r.abort()
    : r.fulfill({ contentType: 'application/json', body: JSON.stringify(/index\.json/.test(r.request().url()) ? { smoke: { name: scheme.name, pieces: scheme.pieces.length, updated: scheme.updated } }
      : /views/.test(r.request().url()) ? null : scheme) }));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ body: '' }));
  await page.goto(`${base}/design.html?smoke=1&scheme=smoke`);
  await page.waitForFunction(() => window.__design, null, { timeout: 15000 });
  const t0 = Date.now();
  await page.evaluate(() => window.__design.setView('3d'));
  await page.waitForFunction(() => window.__design.view3d?.stats().detailed, null, { timeout: BUDGET.firstViewSec * 1000 }).catch(() => fails.push('model did not show in time'));
  const first = (Date.now() - t0) / 1000;
  await page.waitForFunction(() => { const s = window.__design.view3d.stats(); return s.upgraded && !s.bakesPending; }, null, { timeout: BUDGET.fullSec * 1000 })
    .catch(() => fails.push('full-size textures / furniture bakes did not finish in time'));
  const s = await page.evaluate(() => window.__design.view3d.stats());
  log(`3D shown in ${first.toFixed(1)} s, complete in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  log(`draw calls ${s.calls}, triangles ${s.triangles}, textures ${s.textures}, pieces ${s.pieces} (${s.shadows} with shadows), reflections ${s.env}`);
  if (s.calls > BUDGET.calls) fails.push(`draw calls ${s.calls} > ${BUDGET.calls}`);
  if (s.triangles > BUDGET.triangles) fails.push(`triangles ${s.triangles} > ${BUDGET.triangles}`);
  if (s.pieces !== scheme.pieces.length) fails.push(`pieces shown ${s.pieces}, design has ${scheme.pieces.length}`);
  if (!s.shadows) fails.push('no contact shadows under the furniture');
  if (!s.env) fails.push('room reflections not captured');
  const photo = await page.evaluate(async () => (await window.__design.view3d.snapshot())?.size || 0);
  log(`photo ${(photo / 1024).toFixed(0)} KB`); if (photo < 20000) fails.push('Photo render came out empty');
  const sw = await page.evaluate(() => Promise.race([navigator.serviceWorker.ready.then(r => !!r.active), new Promise(r => setTimeout(() => r(false), 10000))]));
  log(`service worker ${sw ? 'active' : 'missing'}`); if (!sw) fails.push('service worker did not activate');
  await page.evaluate(() => window.__design.setView('2d'));
  if (!(await page.locator('#plan g').count())) fails.push('2D plan drew nothing');
} finally { await browser.close(); server.close(); }
if (fails.length) { console.error('SMOKE TEST FAILED\n' + fails.map(f => '  - ' + f).join('\n')); process.exit(1); }
console.log('smoke test passed');
