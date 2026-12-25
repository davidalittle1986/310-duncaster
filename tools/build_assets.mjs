#!/usr/bin/env node
// Build the phone-ready 3D assets in data/design/web/ from what export_glb.py writes (house.glb + lightmaps/*.jpg):
//   house.glb.gz      geometry in meshopt (gzipped here, since GitHub Pages won't gzip .glb) with 128 px KTX2 textures
//   tex/t<i>.ktx2     each model texture at full size (max 2048) in KTX2 / ETC1S, swapped in once the house is showing
//   lm/p<i>.ktx2      the 74 lightmaps packed into 2048 px atlas pages (KTX2), lm/p<i>_lo.ktx2 the same at 256 px
//   lm.json           per object: atlas page + where its lightmap sits on it
// Run after each export:  node tools/build_assets.mjs
// Tools live outside iCloud (no node_modules here):  ~/.cache/duncaster-tools  (npm i @gltf-transform/cli@4 ktx2-encoder sharp)
import { createRequire } from 'module'; import { fileURLToPath } from 'url';
import fs from 'fs'; import path from 'path'; import zlib from 'zlib'; import os from 'os';
const DEPS = process.env.DUNCASTER_TOOLS || path.join(os.homedir(), '.cache/duncaster-tools');
const req = createRequire(path.join(DEPS, 'package.json'));
const sharp = req('sharp');
const { NodeIO } = req('@gltf-transform/core');
const { ALL_EXTENSIONS, KHRTextureBasisu, EXTMeshoptCompression } = req('@gltf-transform/extensions');
const { meshopt, prune, dedup, quantize } = req('@gltf-transform/functions');
const draco3d = req('draco3dgltf');
const { MeshoptEncoder, MeshoptDecoder } = req('meshoptimizer');
const { encodeToKTX2 } = await import(path.join(DEPS, 'node_modules/ktx2-encoder/dist/node/index.js'));

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'data/design'), OUT = path.join(SRC, 'web');
fs.mkdirSync(path.join(OUT, 'tex'), { recursive: true }); fs.mkdirSync(path.join(OUT, 'lm'), { recursive: true });
const quiet = async fn => { const w = process.stdout.write.bind(process.stdout); process.stdout.write = () => true;   // the encoder chats per mip
  try { return await fn(); } finally { process.stdout.write = w; } };
const decode = async b => { const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height }; };
const ktx = (png, q = 190) => quiet(() => encodeToKTX2(png, { isUASTC: false, qualityLevel: q, compressionLevel: 2, generateMipmap: true,
  isPerceptual: true, isSetKTX2SRGBTransferFunc: true, imageDecoder: decode }));
const kb = n => `${(n / 1024).toFixed(0)} KB`;
let total = 0; const wrote = (f, buf) => { fs.writeFileSync(f, buf); total += buf.length; };

// ─── 1. lightmaps -> atlas pages ───
const PAGE = 2048, LO = 256;
const lmj = JSON.parse(fs.readFileSync(path.join(SRC, 'lightmaps/lightmaps.json')));
const files = [...new Set(Object.values(lmj.maps))];
const tiles = [];
for (const f of files) {
  const m = await sharp(path.join(SRC, 'lightmaps', f)).metadata();
  const s = Math.min(PAGE, 2 ** Math.ceil(Math.log2(Math.max(m.width, m.height))));   // power-of-two slot, 4096s drop to 2048
  tiles.push({ f, s });
}
tiles.sort((a, b) => b.s - a.s);
// quadtree packing: power-of-two squares into power-of-two pages fill exactly
const pages = []; const free = [];                         // free: [{page, x, y, s}]
for (const t of tiles) {
  let i = free.findIndex(r => r.s >= t.s && r.s === Math.min(...free.filter(q => q.s >= t.s).map(q => q.s)));
  if (i < 0) { pages.push([]); free.push({ page: pages.length - 1, x: 0, y: 0, s: PAGE }); i = free.length - 1; }
  let r = free.splice(i, 1)[0];
  while (r.s > t.s) { const h = r.s / 2;                    // split, keep the top-left quarter
    free.push({ page: r.page, x: r.x + h, y: r.y, s: h }, { page: r.page, x: r.x, y: r.y + h, s: h }, { page: r.page, x: r.x + h, y: r.y + h, s: h });
    r = { ...r, s: h }; }
  Object.assign(t, { page: r.page, x: r.x, y: r.y }); pages[r.page].push(t);
}
const place = {};
for (let p = 0; p < pages.length; p++) {
  const only = process.argv[2] === 'lightmaps' && process.argv[3]?.split(',');         // node tools/build_assets.mjs lightmaps A.jpg,B.jpg: just the pages those sit on
  const comps = [], skip = only && !pages[p].some(t => only.includes(t.f));
  for (const t of pages[p]) {
    const pad = Math.max(2, t.s / 128);                     // gutter, edge pixels copied out, so filtering never reads a neighbour
    const inner = t.s - 2 * pad;
    const img = await sharp(path.join(SRC, 'lightmaps', t.f)).resize(inner, inner, { fit: 'fill', kernel: 'lanczos3' })
      .extend({ top: pad, bottom: pad, left: pad, right: pad, extendWith: 'copy' }).png().toBuffer();
    if (!skip) comps.push({ input: img, left: t.x, top: t.y });
    place[t.f] = { page: p, o: [(t.x + pad) / PAGE, (t.y + pad) / PAGE], s: inner / PAGE };
  }
  if (skip) continue;
  const page = await sharp({ create: { width: PAGE, height: PAGE, channels: 3, background: '#808080' } }).composite(comps).png().toBuffer();
  wrote(path.join(OUT, `lm/p${p}.ktx2`), await ktx(page, 200));
  wrote(path.join(OUT, `lm/p${p}_lo.ktx2`), await ktx(await sharp(page).resize(LO, LO, { kernel: 'lanczos3' }).png().toBuffer(), 255));
  console.log(`lightmap page ${p}: ${pages[p].length} maps`);
}
const lmOut = { scale: lmj.scale, pages: pages.length, maps: {} };
for (const [obj, f] of Object.entries(lmj.maps)) lmOut.maps[obj] = place[f];
fs.writeFileSync(path.join(OUT, 'lm.json'), JSON.stringify(lmOut));

if (process.argv[2] === 'lightmaps') process.exit(0);

// ─── 2. the model ───
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.decoder': await draco3d.createDecoderModule(), 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(path.join(SRC, 'house.glb'));
for (const e of doc.getRoot().listExtensionsUsed()) if (/draco/i.test(e.extensionName)) e.dispose();
await doc.transform(prune({ keepAttributes: true }), dedup());   // keep TEXCOORD_1: the lightmap UVs no glTF material names
const basisu = doc.createExtension(KHRTextureBasisu).setRequired(true);
const texs = doc.getRoot().listTextures();
for (let i = 0; i < texs.length; i++) {
  const t = texs[i], img = Buffer.from(t.getImage()), m = await sharp(img).metadata();
  const full = Math.min(2048, m.width), lo = Math.min(128, m.width);
  wrote(path.join(OUT, `tex/t${i}.ktx2`), await ktx(full < m.width ? await sharp(img).resize(full, full).png().toBuffer() : img, 190));
  const small = await ktx(await sharp(img).resize(lo, lo, { kernel: 'lanczos3' }).png().toBuffer(), 255);
  t.setImage(small).setMimeType('image/ktx2').setName(`t${i}`).setURI('');
  if ((i + 1) % 20 === 0) console.log(`textures ${i + 1}/${texs.length}`);
}
await doc.transform(quantize({ quantizePosition: 14, quantizeTexcoord: 14, quantizeNormal: 10 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
const glb = await io.writeBinary(doc);
const gz = zlib.gzipSync(glb, { level: 9 });
wrote(path.join(OUT, 'house.glb.gz'), gz);
console.log(`house.glb.gz ${kb(gz.length)} (${texs.length} textures, ${pages.length} lightmap pages); all web assets ${kb(total)}`);
