// The full model, as rendered: exported from the openhouse-3d Blender scene by export_glb.py, then made phone-ready by
// tools/build_assets.mjs (data/design/web/): meshopt geometry, KTX2 textures, the lightmaps packed into atlas pages.
// Lit surfaces draw as albedo × lightmap (MeshBasicMaterial): the look of the stills, nothing to light at run time.
// It arrives in two steps: the geometry with 128 px textures and 256 px lightmap pages (~5 MB) shows first, then the
// full-size textures and lightmaps stream in and swap over.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PAINT, modelPaint } from './finishes.js';
import { asset } from './assets.js';

const BASE = 'data/design/', WEB = BASE + 'web/';
const FT = 0.3048;
const MODEL_TILE_FT = 5.2 / FT;                     // the floor layers' UVs repeat every 5.2 m (export_glb FLOOR_TILE)

let ktx2 = null;
export function ktx2Loader(renderer) {
  if (!ktx2) ktx2 = new KTX2Loader().setTranscoderPath('js/vendor/three-0.170.0/addons/libs/basis/').detectSupport(renderer);
  return ktx2;
}

// fetch with progress; the model is gzipped by the build (GitHub Pages won't), unless a server already undid it
async function fetchModel(url, onProgress) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const total = +r.headers.get('content-length') || 0, reader = r.body.getReader(), parts = []; let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; if (total) onProgress?.(Math.min(1, got / total)); }
  let buf = new Uint8Array(got); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
  if (buf[0] === 0x1f && buf[1] === 0x8b) buf = new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return buf.buffer;
}

export async function loadDetailed({ clip, renderer, onProgress, redraw }) {
  const kt = ktx2Loader(renderer);
  const loader = new GLTFLoader().setKTX2Loader(kt).setMeshoptDecoder(MeshoptDecoder);
  const [buf, lm, floors] = await Promise.all([
    fetchModel(asset(WEB + 'house.glb.gz'), onProgress),
    fetch(asset(WEB + 'lm.json')).then(r => r.json()),
    fetch(asset(BASE + 'floors/floors.json')).then(r => r.json()),
  ]);
  const [gltf, ...loPages] = await Promise.all([loader.parseAsync(buf, ''),
    ...Array.from({ length: lm.pages }, (_, i) => kt.loadAsync(asset(WEB + `lm/p${i}_lo.ktx2`)))]);
  for (const t of loPages) t.channel = 1;
  const root = gltf.scene;
  root.scale.setScalar(1 / FT);                        // metres -> feet; glTF's Y-up matches the page's frame
  const texLoader = new THREE.TextureLoader();
  const lmPage = f => loPages[f.page];
  // move a mesh's lightmap UVs (uv1) onto its atlas page; a geometry shared with another lightmap gets its own copy
  const lmGeo = new Map();
  const toAtlas = (o, key, f) => {
    if (lmGeo.has(o.geometry)) { if (lmGeo.get(o.geometry) === key) return; o.geometry = o.geometry.clone(); }
    const uv = o.geometry.attributes.uv1; if (!uv) return;
    if (!(uv.array instanceof Float32Array)) o.geometry.setAttribute('uv1', toFloat(uv));
    const a = o.geometry.attributes.uv1;
    for (let i = 0; i < a.count; i++) a.setXY(i, f.o[0] + a.getX(i) * f.s, f.o[1] + a.getY(i) * f.s);
    a.needsUpdate = true; lmGeo.set(o.geometry, key);
  };
  const intensity = Math.PI / lm.scale;               // stored = lighting × scale; Basic divides by π
  const layers = { floor: {}, paint: {} };
  // textures and UVs for the two picture surfaces (the model carries no UVs for them)
  let art = null, paper = null;
  const artTex = () => (art ||= Object.assign(texLoader.load(asset(BASE + 'frame_art.jpg'), () => redraw?.()), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 }));
  const paperTex = () => { if (!paper) { paper = texLoader.load(asset(BASE + 'wallpaper_ewa.jpg'), () => redraw?.());
    paper.colorSpace = THREE.SRGBColorSpace; paper.wrapS = paper.wrapT = THREE.RepeatWrapping; paper.anisotropy = 8; } return paper; };
  let taj = null;
  const tajTex = () => { if (!taj) { taj = texLoader.load(asset(BASE + 'taj_mahal.jpg'), () => redraw?.()); taj.flipY = false;
    taj.colorSpace = THREE.SRGBColorSpace; taj.wrapS = taj.wrapT = THREE.MirroredRepeatWrapping; taj.anisotropy = 8; } return taj; };
  // paint: the wall colour as chosen, lit by the bake's light level only - its warm bounce off the oak floor
  // otherwise tints white paint brown (owner, 10 Dec 2026: walls must read as SW Alabaster)
  const neutralLight = mat => { mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace(
    '#include <aomap_fragment>', `float nl = 0.28 + 0.78 * dot(reflectedLight.indirectDiffuse, vec3(0.2126, 0.7152, 0.0722));
    reflectedLight.indirectDiffuse = vec3(nl) * vec3(1.24, 1.22, 1.17);
    #include <aomap_fragment>`); };
    mat.customProgramCacheKey = () => 'neutral-light'; return mat; };
  function planarUV(geo, fit) {
    const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
    geo.computeBoundingBox(); const b = geo.boundingBox;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (fit) { uv[2 * i] = (b.max.z - z) / (b.max.z - b.min.z); uv[2 * i + 1] = (y - b.min.y) / (b.max.y - b.min.y); continue; }
      const along = Math.abs(n.getX(i)) > Math.abs(n.getZ(i)) ? z : x;     // across the wall it faces
      uv[2 * i] = along / 0.53; uv[2 * i + 1] = y / 0.589;                    // 53 cm roll, 58.9 cm repeat
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }

  const floorTex = {};
  const floorMap = id => {
    if (!floorTex[id] && floors[id]) {
      const t = texLoader.load(asset(BASE + `floors/${id}.jpg`), () => redraw?.());
      t.flipY = false; t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = floors[id].wrap === 'mirror' ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
      t.repeat.setScalar(MODEL_TILE_FT / floors[id].tile);
      if (floors[id].along !== 'Y') { t.center.set(0.5, 0.5); t.rotation = Math.PI / 2; }   // older bakes ran along X
      floorTex[id] = t;
    }
    return floorTex[id];
  };

  // name of the Blender object a mesh came from (multi-material objects load as a group of primitives)
  // owner, 10 Dec 2026: just the house's footprint - no lawn or trees outside the lot's yard (the page's ground is grey)
  const hidden = [];
  root.traverse(o => { if (/^(Ground|Treeline_\d+|Oak_)/.test(o.name)) hidden.push(o); });
  hidden.forEach(o => o.removeFromParent());
  const convCache = new Map(), SPECIAL = /^(Pool_Water|Yard_Plants|FrameTV_Screen|Wallpaper__dining|Stair_Treads|Veranda_Roof)/;
  const owner = o => (lm.maps[o.name] ? o.name : (o.parent && lm.maps[o.parent.name] ? o.parent.name : null));
  root.traverse(o => {
    if (!o.isMesh) return;
    const key = owner(o), file = key && lm.maps[key];
    const name = key || o.parent?.name || o.name;
    const conv = m => {
      if (/PoolWater/i.test(m.name) || /^Pool_Water/.test(name)) {   // the pool: clear turquoise over the baked pebble finish
        return new THREE.MeshStandardMaterial({ name: 'PoolWater', color: '#12b8e0', emissive: '#0b6f8c', emissiveIntensity: 0.45, transparent: true, opacity: 0.86,
          roughness: 0.06, metalness: 0, envMapIntensity: 1.4, depthWrite: false, clippingPlanes: [clip] });
      }
      if (/^fin_brass/.test(m.name)) {                // lacquered brass: lit live (thin parts bake badly), shiny
        return new THREE.MeshStandardMaterial({ name: m.name, color: '#c9a25a', metalness: 0.85, roughness: 0.22,
          envMapIntensity: 1.6, clippingPlanes: [clip] });
      }
      if (m.transmission > 0 || /glass/i.test(m.name)) {
        return new THREE.MeshStandardMaterial({ color: '#cfe0e8', transparent: true, opacity: 0.18, roughness: 0.05,
          metalness: 0, depthWrite: false, clippingPlanes: [clip] });
      }
      if (/^Yard_Plants/.test(name)) {                // small leaves and blooms: lit live (they bake too coarse)
        return new THREE.MeshStandardMaterial({ name: m.name, map: m.map, color: m.color, roughness: 0.8, metalness: 0,
          clippingPlanes: [clip] });
      }
      if (name === 'FrameTV_Screen') {                // Frame TV in art mode: the owner's landscape, softly lit
        return new THREE.MeshBasicMaterial({ name: 'FrameArt', map: artTex(), color: '#e9e6df', clippingPlanes: [clip] });
      }
      if (name === 'Wallpaper__dining' && file) {       // Sandberg "Ewa", Sandstone: the paper over the baked lighting
        return neutralLight(new THREE.MeshBasicMaterial({ name: 'Wallpaper', map: paperTex(), lightMap: lmPage(file),
          lightMapIntensity: intensity, clippingPlanes: [clip] }));   // off-white ground, no warm cast
      }
      if (/^(fin_paint|WhiteInterior)__/.test(m.name) && file && name !== 'Veranda_Roof') {   // trim, panel mouldings, plaster:
        return neutralLight(new THREE.MeshBasicMaterial({ name: m.name, color: PAINT.alabaster.color,   // white, like the paint
          lightMap: lmPage(file), lightMapIntensity: intensity, side: THREE.FrontSide, clippingPlanes: [clip] }));
      }
      if (/^OakPale__/.test(m.name) && name === 'Stair_Treads' && file) {   // treads in the house's oak floor
        const t = floorMap('oak_natural').clone(); t.needsUpdate = true; t.repeat.setScalar(2 / 5.2);
        return new THREE.MeshBasicMaterial({ name: m.name, map: t, lightMap: lmPage(file), lightMapIntensity: intensity,
          side: THREE.FrontSide, clippingPlanes: [clip] });
      }
      if (m.name === 'BlackMetal') return new THREE.MeshStandardMaterial({ name: m.name, color: '#141414', roughness: 0.55, metalness: 0.2, clippingPlanes: [clip] });
      if (/^fin_stone__/.test(m.name) && file) {       // Taj Mahal quartzite: a 2048 px slab image over the 2 m tile
        return neutralLight(new THREE.MeshBasicMaterial({ name: m.name, map: tajTex(), color: new THREE.Color(1.1, 1.09, 1.07),
          lightMap: lmPage(file), lightMapIntensity: intensity, side: THREE.FrontSide, clippingPlanes: [clip] }));
      }
      if (!file) { m.clippingPlanes = [clip]; return m; }
      if (m.map && /^OakFloor__z$/.test(m.name)) { m.map.center.set(0.5, 0.5); m.map.rotation = Math.PI / 2; }
      return new THREE.MeshBasicMaterial({ name: m.name, map: m.map, color: m.color, lightMap: lmPage(file),
        lightMapIntensity: intensity, side: THREE.FrontSide, clippingPlanes: [clip] });
    };
    // one converted material per (source material, lightmap page): meshes that share them can merge into one draw
    const ck = mm => mm.uuid + '|' + (file ? file.page : '-') + '|' + (SPECIAL.test(name) ? name : '');
    const cconv = mm => { const k = ck(mm); if (!convCache.has(k)) convCache.set(k, conv(mm)); return convCache.get(k); };
    o.material = Array.isArray(o.material) ? o.material.map(cconv) : cconv(o.material);
    if (file) toAtlas(o, key, file);
    if (name === 'FrameTV_Screen' || name === 'Wallpaper__dining') planarUV(o.geometry, name === 'FrameTV_Screen');
    const mm = /^(Floor|Paint)__(.+)$/.exec(name);
    if (mm) {
      o.visible = false;                               // shown only for rooms the scheme sets
      o.material = o.material.clone(); o.userData.baseMap = o.material.map;
      if (mm[1] === 'Paint') neutralLight(o.material);
      (layers[mm[1] === 'Floor' ? 'floor' : 'paint'][mm[2]] ||= []).push(o);
    }
  });

  // show the scheme's floor / paint choices; rooms left alone keep the model's own oak and plaster
  function applyFinishes(scheme) {
    const fin = scheme.finishes || {};
    for (const [rid, meshes] of Object.entries(layers.floor)) {
      const id = fin[rid]?.floor;
      for (const o of meshes) {
        o.visible = !!id;
        if (id) { o.material.map = floorMap(id) || o.userData.baseMap; o.material.needsUpdate = true; }
      }
    }
    for (const [rid, meshes] of Object.entries(layers.paint)) {
      const f = fin[rid] || {}, col = f.paintColor || PAINT[f.paint]?.color || modelPaint(rid);
      for (const o of meshes) {
        o.visible = !!col;
        if (col) { o.material.map = null; o.material.color.set(col); o.material.needsUpdate = true; }
      }
    }
  }
  // veranda fireplace as built (owner's photo, 12 Dec 2026): a ceiling-high column of cream Austin-chop limestone with
  // a raised hearth and projecting stone ledge, a herringbone firebrick firebox, and a recessed TV niche above
  root.updateMatrixWorld(true);
  const vf = root.getObjectByName('Veranda_Fireplace');
  if (vf) {
    const bb = new THREE.Box3().setFromObject(vf);
    root.getObjectByName('Veranda_Firebox')?.removeFromParent(); vf.visible = false;
    const fp = verandaFireplace(bb, clip); fp.scale.setScalar(FT); fp.userData.veranda = true; root.add(fp);
  }
  // the roof, ceilings and upper floor: hidden in the overview so the rooms are open from above
  const roof = [];
  root.traverse(o => { if (/^(Ceilings|GameRoom_Ceiling|Stair_Ceiling|Veranda_Ceiling|Veranda_Roof|Floor2_Structure|Porte_Cochere)$/.test(o.name)) roof.push(o); });
  const showRoof = on => roof.forEach(o => (o.visible = on));

  // ─── fewer draw calls: static meshes sharing a material merge, per 20 ft cell so culling and picking stay quick ───
  const keep = new Set();                              // things that switch on and off, or are drawn their own way
  const keepTree = o => o.traverse(c => keep.add(c));
  roof.forEach(keepTree); Object.values(layers.floor).flat().forEach(keepTree); Object.values(layers.paint).flat().forEach(keepTree);
  if (vf) keepTree(vf); root.children.filter(c => c.userData.veranda).forEach(keepTree);
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), groups = new Map();
  root.traverse(o => {
    if (!o.isMesh || keep.has(o) || !o.visible || Array.isArray(o.material) || o.material.transparent) return;
    const g = o.geometry; if (!g.attributes.position) return;
    g.computeBoundingSphere(); const c = g.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);
    const sig = Object.keys(g.attributes).sort().join(',') + (g.index ? 'i' : 'n');
    const k = `${o.material.uuid}|${sig}|${Math.floor(c.x / (20 * FT))},${Math.floor(c.z / (20 * FT))}`;
    (groups.get(k) || groups.set(k, []).get(k)).push(o);
  });
  let merged = 0;
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const geos = list.map(o => {
      const g = new THREE.BufferGeometry();
      for (const [n, a] of Object.entries(o.geometry.attributes)) g.setAttribute(n, toFloat(a));
      if (o.geometry.index) g.setIndex(Array.from(o.geometry.index.array));
      const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); g.applyMatrix4(m);
      if (m.determinant() < 0) flipWinding(g);           // mirrored objects: keep their faces pointing out
      return g;
    });
    const g = mergeGeometries(geos, false); if (!g) continue;
    geos.forEach(x => x.dispose());
    const mesh = new THREE.Mesh(g, list[0].material); mesh.name = 'merged';
    root.add(mesh); mesh.scale.setScalar(1);             // root's own scale applies, as it did to the parts
    for (const o of list) { o.removeFromParent(); merged++; }
  }
  // empty groups left behind
  const empty = []; root.traverse(o => { if (!o.isMesh && o !== root && !o.children.length && !keep.has(o)) empty.push(o); });
  empty.forEach(o => o.removeFromParent());

  // ─── step two: full-size textures and lightmaps, swapped in over the small ones ───
  async function upgrade(onStep) {
    const uses = new Map();                            // small texture -> [[material, slot]]
    root.traverse(o => { if (!o.isMesh) return; for (const mm of [].concat(o.material)) for (const slot of ['map', 'lightMap']) {
      const t = mm[slot]; if (t) (uses.get(t) || uses.set(t, []).get(t)).push([mm, slot]); } });
    const jobs = [];
    for (const [t, list] of uses) {
      const pi = loPages.indexOf(t);
      const url = pi >= 0 ? WEB + `lm/p${pi}.ktx2` : /^t\d+$/.test(t.name) ? WEB + `tex/${t.name}.ktx2` : null;
      if (url) jobs.push([t, list, url]);
    }
    let done = 0;
    const run = async ([t, list, url]) => {
      const hi = await kt.loadAsync(asset(url));
      for (const k of ['wrapS', 'wrapT', 'channel', 'flipY', 'matrixAutoUpdate']) hi[k] = t[k];
      hi.repeat.copy(t.repeat); hi.offset.copy(t.offset); hi.center.copy(t.center); hi.rotation = t.rotation; hi.matrix.copy(t.matrix);
      hi.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); hi.name = t.name;
      for (const [mm, slot] of list) mm[slot] = hi;
      root.traverse(o => { if (o.userData.baseMap === t) o.userData.baseMap = hi; });
      t.dispose(); onStep?.(++done / jobs.length); redraw?.();
    };
    for (let i = 0; i < jobs.length; i += 4) await Promise.all(jobs.slice(i, i + 4).map(run));   // four at a time
  }
  return { root, applyFinishes, showRoof, upgrade, stats: { merged } };
}

// a float copy of any (quantized, interleaved) attribute
function toFloat(a) {
  const n = a.count, k = a.itemSize, out = new Float32Array(n * k), get = ['getX', 'getY', 'getZ', 'getW'];
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) out[i * k + j] = a[get[j]](i);
  return new THREE.BufferAttribute(out, k);
}
function flipWinding(g) {
  if (!g.index) { const idx = []; for (let i = 0; i < g.attributes.position.count; i++) idx.push(i); g.setIndex(idx); }
  const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
}



// ---- veranda fireplace -------------------------------------------------------------------------------------------
const rand = seed => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// Austin chop limestone, 4 ft square tile at 256 px/ft: coursed rows of rough rectangular blocks, a few stacked pairs,
// cream to warm grey with chisel speckle, shaded edges and slightly recessed mortar; returns { map, bump }
function chopStone() {
  const S = 1024, PF = S / 4, cv = document.createElement('canvas'), bv = document.createElement('canvas');
  cv.width = cv.height = bv.width = bv.height = S;
  const c = cv.getContext('2d'), b = bv.getContext('2d'), r = rand(1234);
  const tones = ['#f0e7d3', '#e7dcc4', '#f5efe2', '#dccfb5', '#ece2cc', '#d6c9ae', '#f2e9d7', '#e2d6bf', '#cfc4ad'];
  c.fillStyle = '#a79c88'; c.fillRect(0, 0, S, S); b.fillStyle = '#3a3a3a'; b.fillRect(0, 0, S, S);
  const rows = []; let y = 0;
  while (y < S) { const h = Math.round((0.22 + 0.5 * r() * r() + 0.08 * r()) * PF); rows.push([y, h]); y += h; }
  const k = S / y; let acc = 0; for (const rw of rows) { rw[1] = Math.round(rw[1] * k); rw[0] = acc; acc += rw[1]; }
  rows[rows.length - 1][1] += S - acc;
  const stone = (x0, y0, w, h) => {
    const g = 4, tone = tones[Math.floor(r() * tones.length)];
    for (const dx of [0, -S]) {                            // wrap horizontally so the tile repeats
      const x = x0 + dx; if (x + w < 0 || x > S) continue;
      c.fillStyle = tone; c.fillRect(x + g, y0 + g, w - 2 * g, h - 2 * g);
      for (let i = 0; i < w * h / 90; i++) {               // chisel speckle and pitting
        const px = x + g + r() * (w - 2 * g), py = y0 + g + r() * (h - 2 * g), d = r();
        c.fillStyle = d < 0.5 ? `rgba(120,108,88,${0.05 + 0.1 * r()})` : `rgba(255,252,244,${0.1 + 0.15 * r()})`;
        c.fillRect(px, py, 1 + 3 * r(), 1 + 2 * r());
      }
      const sh = c.createLinearGradient(0, y0, 0, y0 + h);  // rough face: lit top edge, shaded underside
      sh.addColorStop(0, 'rgba(255,253,245,0.35)'); sh.addColorStop(0.18, 'rgba(255,255,250,0)');
      sh.addColorStop(0.8, 'rgba(90,80,64,0)'); sh.addColorStop(1, 'rgba(90,76,56,0.42)');
      c.fillStyle = sh; c.fillRect(x + g, y0 + g, w - 2 * g, h - 2 * g);
      c.fillStyle = 'rgba(90,80,64,0.18)'; c.fillRect(x + w - g - 4, y0 + g, 4, h - 2 * g);
      const gb = b.createRadialGradient(x + w / 2, y0 + h / 2, 2, x + w / 2, y0 + h / 2, Math.max(w, h) * 0.7);
      gb.addColorStop(0, '#f0f0f0'); gb.addColorStop(1, '#9a9a9a'); b.fillStyle = gb; b.fillRect(x + g, y0 + g, w - 2 * g, h - 2 * g);
      for (let i = 0; i < w * h / 160; i++) { b.fillStyle = r() < 0.5 ? '#707070' : '#ffffff'; b.fillRect(x + g + r() * (w - 2 * g), y0 + g + r() * (h - 2 * g), 2 + 4 * r(), 2 + 3 * r()); }
    }
  };
  for (const [y0, h] of rows) {
    let x = -r() * PF;
    while (x < S) {
      const w = Math.round((0.55 + 1.9 * r() * r() + 0.3 * r()) * PF);
      if (h > 0.42 * PF && r() < 0.22) { const h1 = Math.round(h * (0.4 + 0.2 * r())); stone(x, y0, w, h1); stone(x, y0 + h1, w, h - h1); }
      else stone(x, y0, w, h);
      x += w;
    }
  }
  const mk = (cnv, srgb) => { const t = new THREE.CanvasTexture(cnv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: mk(cv, true), bump: mk(bv, false) };
}

// cream firebrick in a herringbone, 2 ft square tile
function herringbone() {
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d'), r = rand(77), L = S / 2 / 2.67 * 2.2, w = L / 3.2;
  c.fillStyle = '#b3a58d'; c.fillRect(0, 0, S, S);
  const cw = L / Math.SQRT2;
  for (let col = -1; col * cw < S + cw; col++) {
    const cx = col * cw + cw / 2, a = (col % 2 ? -1 : 1) * Math.PI / 4;
    c.save(); c.beginPath(); c.rect(col * cw, 0, cw, S); c.clip();
    for (let yy = -2 * L; yy < S + 2 * L; yy += w * Math.SQRT2) {
      c.save(); c.translate(cx, yy); c.rotate(a);
      const v = 225 + Math.floor(r() * 22), tone = `rgb(${v},${v - 12},${v - 30})`;
      c.fillStyle = tone; c.fillRect(-L / 2 + 1.5, -w / 2 + 1.5, L - 3, w - 3);
      c.fillStyle = 'rgba(120,100,70,0.08)'; for (let i = 0; i < 25; i++) c.fillRect(-L / 2 + r() * L, -w / 2 + r() * w, 2, 2);
      c.restore();
    }
    c.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// a box with UVs in world feet (u, v per face from the two in-plane axes), so stone runs on across neighbouring boxes
function worldBox(x0, x1, y0, y1, z0, z1, scale) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const P = g.attributes.position, N = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), nx = Math.abs(N.getX(i)), ny = Math.abs(N.getY(i));
    const [u, v] = nx > 0.5 ? [z, y] : ny > 0.5 ? [x, z] : [x, y];
    uv.setXY(i, u / scale, v / scale);
  }
  return g;
}

function verandaFireplace(bb, clip) {
  const g = new THREE.Group();
  const x0 = bb.min.x, x1 = bb.max.x, y0 = bb.min.y, y1 = bb.max.y, zA = bb.min.z, zB = bb.max.z, zc = (zA + zB) / 2;
  const W = zB - zA;                                         // face width (~6.2 ft); the face looks along +x
  const st = chopStone(), stoneM = new THREE.MeshStandardMaterial({ map: st.map, bumpMap: st.bump, bumpScale: 2.2,
    roughness: 0.93, color: '#ffffff', clippingPlanes: [clip] });
  const ledgeM = new THREE.MeshStandardMaterial({ map: st.map, roughness: 0.8, color: '#f3efe6', clippingPlanes: [clip] });
  const hb = herringbone(), brickM = new THREE.MeshStandardMaterial({ map: hb, roughness: 0.9, clippingPlanes: [clip] });
  const add = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const S4 = 6.5, box = (a, b, c, d, e, f, m = stoneM, sc = S4) => add(worldBox(a, b, c, d, e, f, sc), m);
  // heights from the photo (column ~10 ft): hearth 1.5, firebox to 3.4, niche 4.7-7.0
  const hearth = 1.5, fbTop = 3.4, nB = 4.7, nT = 7.0;
  const fbW = 0.66 * W, nW = 0.64 * W, fbD = 1.35, nD = 0.75, pier = (W - fbW) / 2, npier = (W - nW) / 2;
  box(x0, x1, y0, hearth - 0.12, zA, zB);                                        // hearth base
  box(x0, x1 + 0.2, hearth - 0.12, hearth + 0.04, zA - 0.04, zB + 0.04, ledgeM);  // projecting stone ledge
  box(x0, x1, hearth + 0.04, fbTop, zA, zA + pier); box(x0, x1, hearth + 0.04, fbTop, zB - pier, zB);   // firebox piers
  box(x0, x1 - fbD, hearth + 0.04, fbTop, zA + pier, zB - pier);                 // behind the firebox
  box(x0, x1, fbTop, nB - 0.1, zA, zB);                                          // band between
  box(x0, x1 + 0.12, nB - 0.1, nB + 0.02, zA + npier - 0.05, zB - npier + 0.05, ledgeM);   // niche sill
  box(x0, x1, nB + 0.02, nT, zA, zA + npier); box(x0, x1, nB + 0.02, nT, zB - npier, zB);   // niche piers
  box(x0, x1 - nD, nB + 0.02, nT, zA + npier, zB - npier);                      // niche back
  box(x0, x1, nT, y1, zA, zB);                                                   // to the ceiling
  // firebox lining: herringbone back and sides, a smooth stone floor
  const fx = x1 - fbD + 0.01, h0 = hearth + 0.04, za = zA + pier + 0.01, zb = zB - pier - 0.01;
  box(fx, fx + 0.02, h0, fbTop, za, zb, brickM, 2);
  box(fx, x1 - 0.02, h0, fbTop, za, za + 0.02, brickM, 2); box(fx, x1 - 0.02, h0, fbTop, zb - 0.02, zb, brickM, 2);
  // soft smoke shadow inside the top of the opening
  const sm = new THREE.Mesh(new THREE.PlaneGeometry(fbW - 0.04, fbTop - h0), new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, clippingPlanes: [clip], map: (() => {
      const cv = document.createElement('canvas'); cv.width = 4; cv.height = 64; const c = cv.getContext('2d');
      const gr = c.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(40,32,24,0.55)'); gr.addColorStop(0.45, 'rgba(40,32,24,0.12)'); gr.addColorStop(1, 'rgba(40,32,24,0)');
      c.fillStyle = gr; c.fillRect(0, 0, 4, 64); return new THREE.CanvasTexture(cv); })() }));
  sm.rotation.y = Math.PI / 2; sm.position.set(fx + 0.04, (h0 + fbTop) / 2, zc); g.add(sm);
  const nm = sm.clone(); nm.scale.set(nW / (fbW - 0.04), (nT - nB) / (fbTop - h0), 1);   // the niche reads as a recess
  nm.material = sm.material.clone(); nm.material.opacity = 0.75; nm.position.set(x1 - nD + 0.04, (nB + nT) / 2, zc); g.add(nm);
  for (const zz of [zA + npier, zB - npier]) {             // shade the niche and firebox returns
    for (const [xa, ya, yb, d] of [[x1 - nD, nB, nT, nD], [x1 - fbD, h0, fbTop, fbD]]) {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(d, yb - ya), new THREE.MeshBasicMaterial({ color: '#3a3024', transparent: true, opacity: 0.16, depthWrite: false, clippingPlanes: [clip] }));
      q.position.set(xa + d / 2, (ya + yb) / 2, zz + (zz < zc ? 0.006 : -0.006)); g.add(q);
    }
  }
  return g;
}
