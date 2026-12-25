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
import { PAINT, modelPaint, MODEL_FLOOR, MODEL_CABINET } from './finishes.js';
import { buildSconces } from './sconces.js';
import { castStone, doorAndPlaque, takeBrick, porchBrick, PORCH_UV } from './entry.js';
import { buildOutdoorShower } from './outdoorshower.js';
import { buildDiningArt, buildCloverArt } from './diningart.js';
import { buildGameRoom } from './gameroom.js';
import { buildShelfDecor } from './shelfdecor.js';
import { buildStair } from './stairs.js';
import { buildLockers, LOCKERS } from './mudroom.js';
import { buildShelfWall } from './shelfwall.js';
import { buildPantry, PANTRY } from './pantry.js';
import { buildFrontDoor } from './frontdoor.js';
import { buildHallCloset, buildBed2 } from './closets.js';
import { buildNookDecor } from './nook.js';
import { buildIsland, ISLAND_DX, ISLAND_ZS_PLAN, triplanar } from './island.js';
import { buildPantrySink } from './sinks.js';
import { buildGarageBay } from './garagebay.js';
import { buildOutdoorKitchen } from './outdoorkitchen.js';
import { buildRange } from './range.js';
import { buildKitchenWalls, GLASS } from './kitchenwall.js';
import { buildReededGlass } from './reedglass.js';
import { asset } from './assets.js';

const BASE = 'data/design/', WEB = BASE + 'web/';
const FT = 0.3048;
const CEILING_WHITE = '#efede9';                        // the ceilings' flat white, shown as is (not tone-mapped, which greys it)
const PANTRY_TINT = [0.98, 1.02, 1.06];
const MODEL_TILE_FT = 5.2 / FT;                     // the floor layers' UVs repeat every 5.2 m (export_glb FLOOR_TILE)
const AVALON_RUN = new Set(['hall1', 'powder', 'mud']), AVALON_TONE = '#e6e1d8';   // the stone run into the game room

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

export async function loadDetailed({ clip, renderer, plan, onProgress, redraw }) {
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
  const layers = { floor: {}, paint: {}, trim: {} };
  // textures and UVs for the two picture surfaces (the model carries no UVs for them)
  let art = null, paper = null;
  const artTex = () => (art ||= Object.assign(texLoader.load(asset(BASE + 'frame_art.jpg'), () => redraw?.()), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 }));
  const paperTex = () => { if (!paper) { paper = texLoader.load(asset(BASE + 'wallpaper_ewa.jpg'), () => redraw?.());
    paper.colorSpace = THREE.SRGBColorSpace; paper.wrapS = paper.wrapT = THREE.RepeatWrapping; paper.anisotropy = 8; } return paper; };
  let taj = null;
  let pmb = null;   // owner, 14 Dec 2026: the pantry's grey marble with white veins (tools/make_pantry_marble.py), 2 ft to a repeat
  const pantryMarble = () => { if (!pmb) { pmb = texLoader.load(asset(BASE + 'pantry_marble.jpg'), () => redraw?.()); pmb.colorSpace = THREE.SRGBColorSpace;
    pmb.wrapS = pmb.wrapT = THREE.RepeatWrapping; pmb.anisotropy = 8; } return pmb; };
  let gwn = null;   // owner, 19 Dec 2026: the garage cabinets' walnut niche lining, the owner's veneer from the site photo (tools/make_garage_walnut.py)
  const garageWalnut = () => { if (!gwn) { gwn = texLoader.load(asset(BASE + 'garage_walnut.jpg'), () => redraw?.()); gwn.colorSpace = THREE.SRGBColorSpace;
    gwn.anisotropy = 8; } return gwn; };
  let oqz = null, pbr = null, pbn = null;   // owner, 19 Dec 2026: the outdoor kitchen's quartzite top and painted brick (tools/make_outdoor_quartzite.py, make_painted_brick.py)
  const outdoorQuartzite = () => { if (!oqz) { oqz = texLoader.load(asset(BASE + 'outdoor_quartzite.jpg'), () => redraw?.()); oqz.colorSpace = THREE.SRGBColorSpace;
    oqz.anisotropy = 8; } return oqz; };
  const paintedBrick = normal => { if (normal) { if (!pbn) { pbn = texLoader.load(asset(BASE + 'painted_brick_n.jpg'), () => redraw?.()); pbn.wrapS = pbn.wrapT = THREE.RepeatWrapping; pbn.anisotropy = 8; } return pbn; }
    if (!pbr) { pbr = texLoader.load(asset(BASE + 'painted_brick.jpg'), () => redraw?.()); pbr.colorSpace = THREE.SRGBColorSpace; pbr.wrapS = pbr.wrapT = THREE.RepeatWrapping; pbr.anisotropy = 8; } return pbr; };
  const tajTex = () => { if (!taj) { taj = texLoader.load(asset(BASE + 'taj_mahal.jpg'), () => redraw?.()); taj.flipY = false;
    taj.colorSpace = THREE.SRGBColorSpace; taj.wrapS = taj.wrapT = THREE.RepeatWrapping; taj.anisotropy = 8; } return taj; };   // the owner's slab photo, seamless (tools/make_taj_mahal.py)
  // owner, 24 Dec 2026: the exterior finishes from the designer's swatches (tools/make_exterior.py)
  const exTex = {}, exteriorTex = n => { if (!exTex[n]) { const t = exTex[n] = texLoader.load(asset(BASE + n + '.jpg'), () => redraw?.()); t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; } return exTex[n]; };
  // paint: the wall colour as chosen, lit by the bake's light level only - its warm bounce off the oak floor
  // otherwise tints white paint brown (owner, 10 Dec 2026: walls must read as SW Alabaster)
  // the pantry's lit (MeshStandard) painted parts: Northern Cliffs as the baked walls show it - the scene's warm light
  // turns the plain paint tan, so it is taken a little cooler (tuned against the walls on screen)
  const pantryPanelColor = () => new THREE.Color(modelPaint('pantry') || PAINT.alabaster.color).multiplyScalar(0.8).multiply(new THREE.Color(...PANTRY_TINT));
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
      t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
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
  const convCache = new Map(), SPECIAL = /^(Veranda_Floor|Pool_Water|Yard_Plants|FrameTV_Screen|Wallpaper__dining|Stair_Treads|Veranda_Roof)/;
  const owner = o => (lm.maps[o.name] ? o.name : (o.parent && lm.maps[o.parent.name] ? o.parent.name : null));
  root.traverse(o => {
    if (!o.isMesh) return;
    const key = owner(o), file = key && lm.maps[key];
    const name = key || o.parent?.name || o.name;
    const conv = m => {
      if (/PoolWater/i.test(m.name) || /^Pool_Water/.test(name)) {   // the pool: clear turquoise over the baked pebble finish
        // owner, 13 Dec 2026 (pool renderings V8): a deep clear blue over a blue-grey pebble finish, rippled; 24 Dec 2026: darker
        const rip = rippleNormal();
        return new THREE.MeshStandardMaterial({ name: 'PoolWater', color: '#154e76', emissive: '#073a5b', emissiveIntensity: 0.6, transparent: true, opacity: 0.7, toneMapped: false,   // AgX would wash it grey
          roughness: 0.05, metalness: 0, envMapIntensity: 0.55, normalMap: rip, normalScale: new THREE.Vector2(0.55, 0.55), depthWrite: false, clippingPlanes: [clip] });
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
      if (name === 'Wallpaper__dining' && file) {       // Sandberg "Ewa", Gray 806-21 (owner, 13 Dec 2026): the paper over the baked lighting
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
      if (m.name === 'BubblerFoam') return new THREE.MeshStandardMaterial({ name: m.name, color: '#f4fbff', roughness: 0.3,
        transparent: true, opacity: 0.3, depthWrite: false, clippingPlanes: [clip] });     // soft foam, not white domes
      if (name === 'Veranda_Floor' && file) {          // Roman-pattern tumbled Vanilla travertine pavers (presentation p.10)
        return neutralLight(new THREE.MeshBasicMaterial({ name: 'VerandaPavers', map: floorMap('roman_vanilla').clone(), lightMap: lmPage(file),
          lightMapIntensity: intensity, side: THREE.FrontSide, clippingPlanes: [clip] }));   // no blue sky cast on the ivory stone
      }
      if (/^paint_bluegrey__/.test(m.name) && file) {   // painted cabinetry: French Toile in the game room (split per room below)
        const pm = neutralLight(new THREE.MeshBasicMaterial({ name: m.name, lightMap: lmPage(file), lightMapIntensity: intensity,
          side: THREE.FrontSide, clippingPlanes: [clip] }));
        paintTone(pm.color, MODEL_CABINET.game); return pm;
      }
      if (/^paint_slate__/.test(m.name) && name === 'GameRoom_Ceiling' && file) {   // game room ceiling: SW Alabaster (p.36)
        return neutralLight(new THREE.MeshBasicMaterial({ name: m.name, color: PAINT.alabaster.color, lightMap: lmPage(file),
          lightMapIntensity: intensity, side: THREE.FrontSide, clippingPlanes: [clip] }));
      }
      if (!file) { m.clippingPlanes = [clip]; return m; }
      if (m.map && /^OakFloor__z$/.test(m.name)) { m.map.center.set(0.5, 0.5); m.map.rotation = Math.PI / 2; }
      if (/^OakFloorY__/.test(m.name)) {               // owner, 13 Dec 2026: random 4-12 ft boards (tools/make_oak_floor.py)
        return new THREE.MeshBasicMaterial({ name: m.name, map: floorMap('oak_natural'), color: m.color, lightMap: lmPage(file),
          lightMapIntensity: intensity, side: THREE.FrontSide, clippingPlanes: [clip] });
      }
      if (/^PoolPebble__/.test(m.name)) {               // blue-grey pebble finish, as in the renderings
        return new THREE.MeshBasicMaterial({ name: m.name, map: m.map, color: new THREE.Color('#9fb4c6'), lightMap: lmPage(file),
          lightMapIntensity: intensity, side: THREE.FrontSide, clippingPlanes: [clip] });
      }
      return new THREE.MeshBasicMaterial({ name: m.name, map: m.map, color: m.color, lightMap: lmPage(file),
        lightMapIntensity: intensity, side: THREE.FrontSide, clippingPlanes: [clip] });
    };
    // one converted material per (source material, lightmap page): meshes that share them can merge into one draw
    const ck = mm => mm.uuid + '|' + (file ? file.page : '-') + '|' + (SPECIAL.test(name) ? name : '');
    const cconv = mm => { const k = ck(mm); if (!convCache.has(k)) convCache.set(k, conv(mm)); return convCache.get(k); };
    o.material = Array.isArray(o.material) ? o.material.map(cconv) : cconv(o.material);
    if (file) toAtlas(o, key, file);
    if (/^(Paint__|Wallpaper__|Walls_Interior|Stair_(?!Rails))/.test(name)) lapPanels(o);
    if (name === 'FrameTV_Screen' || name === 'Wallpaper__dining') planarUV(o.geometry, name === 'FrameTV_Screen');
    if (name === 'Veranda_Floor') {                    // pavers in world feet: one 8 ft pattern repeat
      const P = o.geometry.attributes.position, uv = new Float32Array(P.count * 2), v = new THREE.Vector3();
      o.updateWorldMatrix(true, false); o.material.map.repeat.set(1, 1); o.material.map.needsUpdate = true;
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); uv[2 * i] = v.x / 8; uv[2 * i + 1] = v.z / 8; }
      o.geometry = o.geometry.clone(); o.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    if (name === 'Pool_Water') {                       // ripple map in world feet: one 4 ft wave tile
      const P = o.geometry.attributes.position, uv = new Float32Array(P.count * 2), v = new THREE.Vector3();
      o.updateWorldMatrix(true, false);
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); uv[2 * i] = v.x / (4 * FT); uv[2 * i + 1] = v.z / (4 * FT); }
      o.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    const mm = /^(Floor|Paint)__(.+)$/.exec(name);
    if (mm) {
      o.visible = false;                               // shown only for rooms the scheme sets
      o.material = o.material.clone(); o.userData.baseMap = o.material.map;
      if (mm[1] === 'Paint') neutralLight(o.material);
      (layers[mm[1] === 'Floor' ? 'floor' : 'paint'][mm[2]] ||= []).push(o);
    }
  });
  // the model splits each room's paint layer in three (its x/y/z UV sets) though all three are flat paint on one bake
  // page: each room's layer becomes one mesh, a draw per room instead of three
  for (const [rid, list] of Object.entries(layers.paint)) {
    const b = list[0];
    if (list.length < 2 || !list.every(o => o.parent === b.parent && o.material.lightMap === b.material.lightMap)) continue;
    const keys = o => Object.keys(o.geometry.attributes).sort().join();
    if (!list.every(o => keys(o) === keys(b))) continue;
    list.forEach(o => o.updateMatrix());
    const inv = b.matrix.clone().invert();
    b.geometry = mergeGeometries(list.map(o => { const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      return g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrix)); }));
    for (const o of list.slice(1)) o.removeFromParent();
    layers.paint[rid] = [b];
  }
  // owner, 15 Dec 2026: the living room's fireplace wall, cleaned - the model's breast (3.6 in proud, 6 ft 2 in wide) goes
  // back into the wall face, the hollow behind it closes, and the whole face between the corners takes one clean sample of
  // the bake, so the bake's streaks beside the arches go. Owner, 16 Dec 2026 (site photo): the middle does come out - a
  // chimney breast to the architect's plan A1: 7'-0" wide, centred on the 42 in firebox, 4 in proud, floor to ceiling,
  // built new in the room's paint, its face in the wall's light and each return in the old breast's own baked side light
  root.updateMatrixWorld(true);
  { const fw = root.getObjectByName('GreatRoom_FireWall');
    const inBreast = p => p.x > 2.5 && p.x < 2.86 && p.z > -32.5 && p.z < -26.0 && p.y > -0.05 && p.y < 11.1;
    const onWall = p => p.x > 2.4 && p.x < 2.86 && p.z > -39.98 && p.z < -18.42 && p.y > -0.05 && p.y < 11.1;
    const v = new THREE.Vector3(), w = new THREE.Vector3();
    // the bake's level on the pier between the left niche and the breast, read off a mesh's own lightmap UVs
    const sampleOf = o => { for (const pt of [[-33.0, 6.0], [-25.4, 6.0], [-29.2, 9.6]]) { const r = sampleAt(o, pt); if (r) return r; } return null; };
    const sampleAt = (o, pt) => { const g = o.geometry, P = g.attributes.position, U = g.attributes.uv1; if (!U) return null;
      const ix = g.index ? g.index.array : null, cnt = ix ? ix.length : P.count;
      for (let t = 0; t < cnt; t += 3) { const id = [0, 1, 2].map(k => (ix ? ix[t + k] : t + k));
        const ps = id.map(i => v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).clone());
        if (!ps.every(p => p.x > 2.465 && p.x < 2.8)) continue;
        const [a, b, c] = ps.map(p => [p.z, p.y]), d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
        if (Math.abs(d) < 1e-9) continue;
        const l1 = ((b[1] - c[1]) * (pt[0] - c[0]) + (c[0] - b[0]) * (pt[1] - c[1])) / d, l2 = ((c[1] - a[1]) * (pt[0] - c[0]) + (a[0] - c[0]) * (pt[1] - c[1])) / d, l3 = 1 - l1 - l2;
        if (l1 < 0 || l2 < 0 || l3 < 0) continue;
        return [0, 1].map(k => l1 * U.getComponent(id[0], k) + l2 * U.getComponent(id[1], k) + l3 * U.getComponent(id[2], k)); }
      return null; };
    const BZ0 = -29.24 - 3.5, BZ1 = -29.24 + 3.5, BX = 2.48 + 4 / 12, BY = 11.0;   // the breast (plan A1)
    const sampleZ = (o, zp, pt) => { const g = o.geometry, P = g.attributes.position, U = g.attributes.uv1; if (!U) return null;
      const ix = g.index ? g.index.array : null, cnt = ix ? ix.length : P.count;
      for (let t = 0; t < cnt; t += 3) { const id = [0, 1, 2].map(k => (ix ? ix[t + k] : t + k));
        const ps = id.map(i => v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).clone());
        if (!ps.every(p => Math.abs(p.z - zp) < 0.02 && p.x > 2.46 && p.x < 2.8)) continue;
        const [a, b, c] = ps.map(p => [p.x, p.y]), d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
        if (Math.abs(d) < 1e-9) continue;
        const l1 = ((b[1] - c[1]) * (pt[0] - c[0]) + (c[0] - b[0]) * (pt[1] - c[1])) / d, l2 = ((c[1] - a[1]) * (pt[0] - c[0]) + (a[0] - c[0]) * (pt[1] - c[1])) / d, l3 = 1 - l1 - l2;
        if (l1 < -1e-4 || l2 < -1e-4 || l3 < -1e-4) continue;
        return [0, 1].map(k => l1 * U.getComponent(id[0], k) + l2 * U.getComponent(id[1], k) + l3 * U.getComponent(id[2], k)); }
      return null; };
    const wallMeshes = []; fw?.traverse(m => { if (m.isMesh) wallMeshes.push(m); });
    const lmOf = new Map(); for (const o of wallMeshes) lmOf.set(o, { front: sampleOf(o),   // the face in the same light as the wall round it
      left: sampleZ(o, -32.34, [2.63, 6.0]), right: sampleZ(o, -26.14, [2.63, 6.0]) });
    let breastDone = false;
    const paintMeshes = new Set(layers.paint.great || []); root.traverse(m => { if (m.isMesh && /^Paint__great/.test(m.name)) paintMeshes.add(m); });
    const paintList = Object.values(layers.paint).find(l => l.some(m => paintMeshes.has(m))), paintSrc = paintList?.[0];
    const tris = (o, test) => { const P = o.geometry.attributes.position, N = o.geometry.attributes.normal, out = [];
      for (let t = 0; t < P.count; t += 3) { const ps = [0, 1, 2].map(k => v.fromBufferAttribute(P, t + k).applyMatrix4(o.matrixWorld).clone());
        const nx = N ? w.fromBufferAttribute(N, t).transformDirection(o.matrixWorld).x : 0; if (test(ps, nx)) out.push(t); } return out; };
    const subset = (g, list) => { const ng = new THREE.BufferGeometry(); for (const [n, at] of Object.entries(g.attributes)) {
      const arr = new at.array.constructor(list.length * 3 * at.itemSize);
      list.forEach((t, j) => { for (let q = 0; q < 3 * at.itemSize; q++) arr[j * 3 * at.itemSize + q] = at.array[t * at.itemSize + q]; });
      ng.setAttribute(n, new THREE.BufferAttribute(arr, at.itemSize, at.normalized)); } return ng; };
    const face = (ps, nx) => nx > 0.5 && ps.every(p => onWall(p) && p.x < 2.52);
    for (const [o, flushX] of [...wallMeshes.map(m => [m, 2.48]), ...[...paintMeshes].map(m => [m, 2.49])]) {
      const sample = paintMeshes.has(o) ? null : sampleOf(o); o.geometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv1, inv = o.matrixWorld.clone().invert();
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld);
        if (inBreast(v)) { v.x = flushX; w.copy(v).applyMatrix4(inv); P.setXYZ(i, w.x, w.y, w.z); }
        if (sample && U && onWall(v) && N && w.fromBufferAttribute(N, i).transformDirection(o.matrixWorld).x > 0.5) U.setXY(i, sample[0], sample[1]); }
      P.needsUpdate = true; if (U) U.needsUpdate = true;
      if (paintMeshes.has(o)) {                             // the paint layer's UVs on this wall are a smear: its faces here go
        o.geometry = subset(g, tris(o, (ps, nx) => !face(ps, nx))); continue; }
      // the back of the old breast hollow would close the new firebox
      o.geometry = subset(g, tris(o, ps => !ps.every(p => p.x > 1.3 && p.x < 1.45 && p.z > -32.5 && p.z < -26.0)));
      // and the wall face, now one clean bake level, gets a coat of the room's paint just in front (follows the Finishes)
      const fl = tris(o, face); if (!fl.length || !paintSrc || !paintList) continue;
      const pg = subset(o.geometry, fl); pg.translate(0.006 / (o.matrixWorld.elements[0] || 1), 0, 0);
      const pm = paintSrc.material.clone(); pm.onBeforeCompile = paintSrc.material.onBeforeCompile; pm.customProgramCacheKey = paintSrc.material.customProgramCacheKey;
      pm.lightMap = o.material.lightMap; pm.lightMapIntensity = o.material.lightMapIntensity;
      const coat = new THREE.Mesh(pg, pm); coat.name = 'FireWallPaint'; coat.position.copy(o.position); coat.quaternion.copy(o.quaternion); coat.scale.copy(o.scale);
      o.parent.add(coat); coat.visible = paintSrc.visible; paintList.push(coat);
      const lm = lmOf.get(o); if (breastDone || !lm?.front) continue; breastDone = true;
      // the breast: front with the firebox opening (41 in, to the head 37 in off the floor) cut through, and two returns
      // (three panels round the opening, facing into the room, each a little over its neighbour so no seam can open)
      const IN = 1 / 12, zL = -29.24 - 20.5 * IN, zR = -29.24 + 20.5 * IN, ov = 0.02;
      const panel = (z0, z1, y0, y1) => { const q = new THREE.PlaneGeometry(z1 - z0, y1 - y0).toNonIndexed(); q.rotateY(Math.PI / 2); q.translate(BX, (y0 + y1) / 2, (z0 + z1) / 2); return q; };
      const fg = mergeGeometries([panel(BZ0, zL + ov, 0, BY), panel(zR - ov, BZ1, 0, BY), panel(zL, zR, 37 * IN, BY)]);
      const side = (z, nz) => { const q = new THREE.PlaneGeometry(BX - 2.48, BY).toNonIndexed(); if (nz < 0) q.rotateY(Math.PI); q.translate((BX + 2.48) / 2, BY / 2, z); return q; };
      const parts = [[fg, lm.front], [side(BZ0, -1), lm.left || lm.front], [side(BZ1, 1), lm.right || lm.front]];
      const toLocal = o.matrixWorld.clone().invert(), bg = [];
      for (const [q, uv] of parts) { const n = q.attributes.position.count, out = new THREE.BufferGeometry();
        for (const [k, at] of Object.entries(o.geometry.attributes)) {
          if (k === 'position' || k === 'normal') { out.setAttribute(k, q.attributes[k].clone()); continue; }
          const arr = new Float32Array(n * at.itemSize); if (k === 'uv1') for (let i = 0; i < n; i++) { arr[2 * i] = uv[0]; arr[2 * i + 1] = uv[1]; }
          out.setAttribute(k, new THREE.BufferAttribute(arr, at.itemSize)); }
        out.applyMatrix4(toLocal); bg.push(out); }
      const br = new THREE.Mesh(mergeGeometries(bg), pm); br.name = 'FireWallBreast'; br.position.copy(o.position); br.quaternion.copy(o.quaternion); br.scale.copy(o.scale);
      o.parent.add(br); br.visible = paintSrc.visible; paintList.push(br); }
  }

  // show the scheme's floor / paint choices; rooms left alone keep the model's own oak and plaster
  function applyFinishes(scheme) {
    const fin = scheme.finishes || {};
    for (const [rid, meshes] of Object.entries(layers.floor)) {
      const id = fin[rid]?.floor || MODEL_FLOOR[rid];
      for (const o of meshes) {
        o.visible = !!id;
        if (id) { o.material.map = floorMap(id) || o.userData.baseMap; o.material.needsUpdate = true; }
        // owner, 14 Dec 2026: the stone in the halls should read as light as the corridor into the game room, which has
        // no baked light of its own - so the Avalon Beige run drops the model's darker bake and takes the corridor's tone
        if (!('lm' in o.userData)) o.userData.lm = o.material.lightMap;
        const flat = id === 'avalon_beige' && AVALON_RUN.has(rid);
        o.material.lightMap = flat ? null : o.userData.lm; o.material.color.set(flat ? AVALON_TONE : '#ffffff');
      }
    }
    for (const [rid, meshes] of Object.entries(layers.paint)) {
      const f = fin[rid] || {}, col = f.paintColor || PAINT[f.paint]?.color || modelPaint(rid);
      for (const o of meshes) {
        o.visible = !!col;
        if (col) { o.material.map = null; paintTone(o.material.color, col); o.material.needsUpdate = true; }
      }
    }
    for (const [rid, meshes] of Object.entries(layers.trim)) {   // built-ins painted with the room's walls
      const f = fin[rid] || {}, col = f.paintColor || PAINT[f.paint]?.color || modelPaint(rid);
      for (const o of meshes) { const c = o.userData.fixedPaint || col || PAINT.alabaster.color; if (o.userData.onPaint) o.userData.onPaint(c); else paintTone(o.material.color, c); }
    }
  }
  root.updateMatrixWorld(true);
  // owner, 14 Dec 2026: the hall's limestone runs through its doorways. The model's room floors stop at the wall lines,
  // so the slab's oak showed in each opening; the hall's floor quad grows over the wall-thickness strips beside it
  // (to the pantry nook and walk-in pantry on the north, the powder room on the south), its UVs carried on linearly.
  // grow a room's floor quad over extra rects, its UVs carried on linearly; `hold` keeps the bake lookup (uv1) inside the
  // quad's own rect (x0, z0, x1, z1) so a long extension doesn't read another part of the lightmap
  const growFloor = (name, rects, hold, overlay) => {   // overlay: a separate mesh of just the new quads, a hair above
    const f = root.getObjectByName(name);
    if (f) {
      const g = f.geometry.index ? f.geometry.toNonIndexed() : f.geometry.clone(), P = g.attributes.position, inv = new THREE.Matrix4().copy(f.matrixWorld).invert();
      const w = [0, 1, 2].map(i => new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(f.matrixWorld));
      // affine (x, z) -> attribute value, solved on the first triangle's corners
      const det = (w[1].x - w[0].x) * (w[2].z - w[0].z) - (w[2].x - w[0].x) * (w[1].z - w[0].z);
      const fit = (at, c) => { const v0 = at.getComponent(0, c), v1 = at.getComponent(1, c), v2 = at.getComponent(2, c);
        const a = ((v1 - v0) * (w[2].z - w[0].z) - (v2 - v0) * (w[1].z - w[0].z)) / det, b = ((v2 - v0) * (w[1].x - w[0].x) - (v1 - v0) * (w[2].x - w[0].x)) / det;
        return (x, z) => v0 + a * (x - w[0].x) + b * (z - w[0].z); };
      const names = Object.keys(g.attributes).filter(n => n !== 'position' && n !== 'normal'), fits = names.map(n => [0, 1].map(c => fit(g.attributes[n], c)));
      const y = w[0].y + (overlay ? 0.006 : 0), add = { position: [], normal: [] }; names.forEach(n => add[n] = []);
      let H = hold; const at = (n, x, z) => H && n === 'uv1' ? [Math.min(Math.max(x, H[0]), H[2]), Math.min(Math.max(z, H[1]), H[3])] : [x, z];
      for (const [x0, z0, x1, z1, own] of rects) for (const _h of [H = own || hold])
        for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z0], [x1, z1], [x0, z1]]) {
          const l = new THREE.Vector3(x, y, z).applyMatrix4(inv); add.position.push(l.x, l.y, l.z); add.normal.push(0, 1, 0);
          names.forEach((n, k) => { const [u, v] = at(n, x, z); add[n].push(fits[k][0](u, v), fits[k][1](u, v)); });
        }
      // the strips are laid out facing down; turn them to match the model's quad (its world winding faces up)
      const ng = new THREE.BufferGeometry();
      for (const n of ['position', 'normal', ...names]) { const src = g.attributes[n], it = src.itemSize, vals = [];   // decoded: the model's attributes are quantized
        if (!overlay) for (let i = 0; i < src.count; i++) for (let c = 0; c < it; c++) vals.push(src.getComponent(i, c));
        ng.setAttribute(n, new THREE.Float32BufferAttribute([...vals, ...add[n]], it)); }
      const n0 = new THREE.Vector3().subVectors(w[1], w[0]).cross(new THREE.Vector3().subVectors(w[2], w[0]));
      if (n0.y > 0) { const A = ng.attributes; for (let i = overlay ? 0 : P.count; i < A.position.count; i += 3) for (const at of Object.values(A)) { const it = at.itemSize;
        for (let c = 0; c < it; c++) { const t = at.array[(i + 1) * it + c]; at.array[(i + 1) * it + c] = at.array[(i + 2) * it + c]; at.array[(i + 2) * it + c] = t; } } }
      if (!overlay) { f.geometry = ng; return f; }
      const m = new THREE.Mesh(ng, f.material); m.name = name + '__patch'; m.position.copy(f.position); m.quaternion.copy(f.quaternion); m.scale.copy(f.scale);
      m.receiveShadow = true; f.parent.add(m); return m;
    }
  };
  growFloor('Floor__hall1_1', [[31.53, -49.07, 47.40, -48.655], [31.53, -53.38, 37.09, -52.92]]);
  // owner, 14 Dec 2026: the pantry's checker runs on up the corridor past the open shelves to the low unit at its end
  growFloor('Floor__pantry_1', [[33.67, -36.54, 37.53, -30.24]], [33.7, -48.6, 39.88, -36.6]);
  // owner, 15 Dec 2026: the mudroom's stone met the entry's oak 4.5 in short of the end of the stair-side wall (its end
  // face at z -33.11); the entry's oak is laid over that strip so the joint runs on in line with the wall's end
  growFloor('Floor__entry_1', [[42.05, -33.11, 47.40, -32.70, [42.5, -32.15, 47.0, -21.1]]], null, true);
  // owner, 13 Dec 2026: the dining room's built-in shelves and the window returns are painted with its walls
  // (Benjamin Moore 1536 Northern Cliffs), not the white of the trim elsewhere. The built-ins are one object for the
  // whole house, so the part inside the room is split off by triangle and follows the room's paint.
  // Owner, 13 Dec 2026, from the presentation:
  //   - the pantry and guest quarters are painted on all surfaces (Northern Cliffs, Natural Cream), so they follow the walls;
  //   - the mudroom and bath 2 cabinetry is Northern Cliffs over Alabaster walls (fixed);
  //   - the guest wardrobe is Boothbay Gray.
  const PAINT_WITH_WALLS = {
    dining: { re: /^(Builtins|Walls_Exterior)$/, M: 1.6,       // the shelf wall's end bay runs a little past the room's outline,
      extra: [[46.3, 17.9, 48.6, 21.1]] },                     // and its end filler (plan y 20.06-21.05) further still
    pantry: { re: /^(Builtins|Walls_Exterior)$/, M: 0.25 }, quarters: { re: /^(Builtins|Walls_Exterior)$/, M: 0.25 },
    mud: { re: /^Builtins$/, M: 0.25, fixed: true }, bath2: { re: /^Builtins$/, M: 0.25, fixed: true },
    game: { re: /^Walls_Exterior$/, M: 0.6, fixed: true },     // window returns, painted with the shiplap (French Toile)
  };
  const splitPieces = new Set(), trimMats = {};
  root.updateMatrixWorld(true);
  for (const [rid, { re: objRe, M, fixed, extra = [] }] of Object.entries(PAINT_WITH_WALLS)) {
    const rm = plan?.rooms.find(r => r.id === rid); if (!rm) continue;
    const pw = root.getObjectByName(`Wallpaper__${rid}`);   // the papered wall keeps white trim and wainscot
    const pwb = pw ? new THREE.Box3().setFromObject(pw).expandByScalar(0.6) : null;
    const inRoom = (x, z) => (rm.rects.some(([a, b, c, d]) => x > a - M && x < c + M && -z > b - M && -z < d + M)
      || extra.some(([a, b, c, d]) => x > a && x < c && -z > b && -z < d))
      && !(pwb && x > pwb.min.x && x < pwb.max.x && z > pwb.min.z && z < pwb.max.z);
    const found = [];
    root.traverse(o => { if (o.isMesh && !splitPieces.has(o) && (objRe.test(o.name) || objRe.test(o.parent?.name || '')) && !Array.isArray(o.material)
      && /^(fin_paint|WhiteInterior)__/.test(o.material.name)) found.push(o); });
    for (const o of found) {
      const g = o.geometry, P = g.attributes.position, idx = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i);
      const v = new THREE.Vector3(), c = new THREE.Vector3(), ins = [], outs = [];
      for (let t = 0; t < idx.length; t += 3) {
        c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(P, idx[t + k]).applyMatrix4(o.matrixWorld));
        c.divideScalar(3); (inRoom(c.x, c.z) ? ins : outs).push(idx[t], idx[t + 1], idx[t + 2]);
      }
      if (!ins.length) continue;
      const part = idxs => { const ng = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(g.attributes)) ng.setAttribute(n, a); ng.setIndex(idxs); return ng; };
      const fixedPaint = fixed ? MODEL_CABINET[rid] : null, mk = rid + '|' + o.material.uuid;
      const m = trimMats[mk] ||= (() => { const mm = neutralLight(o.material.clone()); paintTone(mm.color, fixedPaint || modelPaint(rid) || PAINT.alabaster.color); return mm; })();
      const piece = new THREE.Mesh(part(ins), m); piece.name = `${o.name}__${rid}`; piece.userData.fixedPaint = fixedPaint; splitPieces.add(piece);
      piece.position.copy(o.position); piece.quaternion.copy(o.quaternion); piece.scale.copy(o.scale); o.parent.add(piece);
      (layers.trim[rid] ||= []).push(piece);
      if (outs.length) o.geometry = part(outs); else o.removeFromParent();
    }
  }
  // owner, 23 Dec 2026: the dining shelf wall rebuilt wall to wall in one grey (js/design/shelfwall.js) - out goes the
  // model's unit (shelves, its solid end filler and the flat uppers), in goes the new one with its books and objects
  // (js/design/nook.js, which also dresses the window seat). It follows the room's paint like the model's did.
  {
    root.updateMatrixWorld(true);                                     // the split pieces above are new
    const v = new THREE.Vector3(), c = new THREE.Vector3(), hit = [];
    const inUnit = c => c.x > 46.75 && c.x < 48.42 && c.z > -21.12 && c.z < -11.02 && c.y > 0.004 && c.y < 9.8;
    root.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && (/^Builtins/.test(o.name) || /^Builtins/.test(o.parent?.name || ''))) hit.push(o); });
    for (const o of hit) {
      const g = o.geometry, P = g.attributes.position, idx = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i), keep = []; let n = 0;
      for (let t = 0; t < idx.length; t += 3) {
        c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(P, idx[t + k]).applyMatrix4(o.matrixWorld));
        c.divideScalar(3); if (inUnit(c)) n++; else keep.push(idx[t], idx[t + 1], idx[t + 2]);
      }
      if (!n) continue;
      const ng = new THREE.BufferGeometry(); for (const [k, at] of Object.entries(g.attributes)) ng.setAttribute(k, at); ng.setIndex(keep); o.geometry = ng;
    }
    const marks = [], nd = buildNookDecor(clip, marks); nd.scale.setScalar(FT); nd.userData.veranda = true; root.add(nd);
    const tone = new THREE.Color(); paintTone(tone, modelPaint('dining') || PAINT.alabaster.color);
    const { group, body, hardware } = buildShelfWall(clip, tone, marks);
    group.scale.setScalar(FT); group.userData.veranda = true; group.userData.ownDraw = true; root.add(group);
    hardware.scale.setScalar(FT); hardware.userData.veranda = true; root.add(hardware);
    (layers.trim.dining ||= []).push(body);                          // its own draw: the colour changes with the room's paint
  }
  // the wainscot below the dining wallpaper stays white: that wall's paint layer is split off and kept Alabaster
  const paperW = root.getObjectByName('Wallpaper__dining');
  if (paperW && layers.paint.dining) {
    const pb = new THREE.Box3().setFromObject(paperW).expandByScalar(0.35);   // world units are feet
    pb.min.y = -1e9; pb.max.y = 1e9;
    const keepWhite = new THREE.MeshBasicMaterial();
    for (const o of [...layers.paint.dining]) {
      const g = o.geometry, P = g.attributes.position, idx = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i);
      const v = new THREE.Vector3(), c = new THREE.Vector3(), ins = [], outs = [];
      for (let t = 0; t < idx.length; t += 3) {
        c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(P, idx[t + k]).applyMatrix4(o.matrixWorld));
        c.divideScalar(3); (pb.containsPoint(c) ? ins : outs).push(idx[t], idx[t + 1], idx[t + 2]);
      }
      if (!ins.length) continue;
      const part = ix => { const ng = new THREE.BufferGeometry(); for (const [n, at] of Object.entries(g.attributes)) ng.setAttribute(n, at); ng.setIndex(ix); return ng; };
      const m = neutralLight(o.material.clone()); m.map = null; m.color.set(PAINT.alabaster.color);
      const w = new THREE.Mesh(part(ins), m); w.name = o.name + '__wainscot';
      w.position.copy(o.position); w.quaternion.copy(o.quaternion); w.scale.copy(o.scale); o.parent.add(w);
      o.geometry = part(outs);
    }
  }
  // owner, 13 Dec 2026 - the dining nook (Final Interior Elevations p.4-5):
  // its window frames are painted with the walls (Northern Cliffs), and the 3'-0" wainscot turns the corner onto the
  // pilaster's narrow return, which the model left papered to the floor
  {
    // owner, 13 Dec 2026: the game room's window frames are painted with its walls too (French Toile)
    const gr = plan?.rooms.find(r => r.id === 'game');
    const inGame = c => gr && gr.rects.some(([a, b, cc, d]) => c.x > a - 1.2 && c.x < cc + 1.2 && -c.z > b - 1.2 && -c.z < d + 1.2);
    const winPaint = c => (c.x > 44.5 && c.x < 50 && c.z < -5.0 && c.z > -9.6) ? PAINT.northern_cliffs.color
      : inGame(c) ? MODEL_CABINET.game : null;
    const sashMats = {};
    const wins = []; root.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && /^win_putty/.test(o.material.name)) wins.push(o); });
    for (const o of wins) {
      const g = o.geometry, P = g.attributes.position, idx = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i);
      const v = new THREE.Vector3(), c = new THREE.Vector3(), ins = {}, outs = [];
      for (let t = 0; t < idx.length; t += 3) {
        c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(P, idx[t + k]).applyMatrix4(o.matrixWorld));
        c.divideScalar(3); const col = winPaint(c); (col ? (ins[col] ||= []) : outs).push(idx[t], idx[t + 1], idx[t + 2]);
      }
      if (!Object.keys(ins).length) continue;
      const part = ix => { const ng = new THREE.BufferGeometry(); for (const [n, at] of Object.entries(g.attributes)) ng.setAttribute(n, at); ng.setIndex(ix); return ng; };
      for (const [col, ix] of Object.entries(ins)) {
        // the bake floods the sashes with window light (they'd read white whatever their paint), so they're drawn
        // unlit at the tone the painted walls beside them show
        const m = sashMats[col] ||= (() => { const mm = new THREE.MeshBasicMaterial({ name: 'SashPaint', side: THREE.FrontSide, clippingPlanes: [clip] });
          paintTone(mm.color, col); mm.color.multiplyScalar(0.92); return mm; })();   // shared, so the pieces merge
        const w = new THREE.Mesh(part(ix), m); w.name = o.name + '__wallpaint';
        w.position.copy(o.position); w.quaternion.copy(o.quaternion); w.scale.copy(o.scale); o.parent.add(w);
      }
      if (outs.length) o.geometry = part(outs); else o.removeFromParent();
    }
    if (paperW) {                                        // wainscot on the pilaster return (x 40.34-40.99, face z -7.93)
      const g = new THREE.Group(), wm = new THREE.MeshBasicMaterial({ color: '#e4e1d8', clippingPlanes: [clip] });
      const sh = new THREE.MeshBasicMaterial({ color: '#d2cfc5', clippingPlanes: [clip] });
      const bx = (x0, x1, y0, y1, d, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, d), m);
        o.position.set((x0 + x1) / 2, (y0 + y1) / 2, -7.93 - d / 2); g.add(o); };
      bx(40.34, 40.99, 0, 3.0, 0.035, wm);                 // smooth panel backing
      bx(40.32, 41.01, 0, 0.42, 0.06, wm);                 // base
      bx(40.31, 41.02, 2.96, 3.08, 0.085, wm);             // 1" cap
      for (const [x0, x1, y0, y1] of [[40.45, 40.88, 0.62, 0.66], [40.45, 40.88, 2.74, 2.78], [40.45, 40.49, 0.62, 2.78], [40.84, 40.88, 0.62, 2.78]])
        bx(x0, x1, y0, y1, 0.055, sh);                     // PM5 moulding inset
      g.scale.setScalar(FT); g.userData.veranda = true; root.add(g);
    }
    // owner, 15 Dec 2026 - the nook's own walls panelled per the Dining Paneling Concept (Final Interior Elevations
    // p.4-5), paint grade in the walls' Northern Cliffs: a 1" cap at 3'-0" over the seat with PM5 moulded panels below it,
    // their edges aligned with the windows; 3-1/2" casings with a 1-1/2" back band round both windows; a frieze band at
    // the window heads, and moulded panels above it to the ceiling. South wall face z -6.30 (x 40.86-48.24, window
    // opening x 45.35-48.24 from 3.2 ft), east wall face x 48.24 (z -10.95 to -6.30, opening z -9.16 to -6.12 from 2.0 ft) -
    // the two windows meet at the corner post; seat top 1.51, window heads 8.8, ceiling 11.0
    {
      const g = new THREE.Group(), tone = k => { const m = new THREE.MeshBasicMaterial({ name: 'NookPanel', clippingPlanes: [clip] });
        paintTone(m.color, PAINT.northern_cliffs.color); m.color.multiplyScalar(k); return m; };
      const field = tone(0.95), trim = tone(1.04), mould = tone(0.8), shade = tone(0.7);
      const ZS = -6.30, XE = 48.24;
      // a box standing proud of a wall: S on the south wall (a along x), E on the east wall (a along z)
      const bS = (a0, a1, y0, y1, d, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(a1 - a0, y1 - y0, d), m); o.position.set((a0 + a1) / 2, (y0 + y1) / 2, ZS - d / 2); g.add(o); };
      const bE = (a0, a1, y0, y1, d, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(d, y1 - y0, a1 - a0), m); o.position.set(XE - d / 2, (y0 + y1) / 2, (a0 + a1) / 2); g.add(o); };
      const panel = (b, a0, a1, y0, y1) => { const w = 0.045;           // PM5: a moulded frame with a shadow line inside
        for (const [p0, p1, q0, q1] of [[a0, a1, y1 - w, y1], [a0, a1, y0, y0 + w], [a0, a0 + w, y0, y1], [a1 - w, a1, y0, y1]]) b(p0, p1, q0, q1, 0.05, mould);
        for (const [p0, p1, q0, q1] of [[a0 + w, a1 - w, y1 - w - 0.014, y1 - w], [a0 + w, a0 + w + 0.014, y0 + w, y1 - w]]) b(p0, p1, q0, q1, 0.03, shade); };
      const cw = 0.29, bb = 0.125, SEAT = 1.51, CAP = 2.96, HEAD = 8.8, CEIL = 11.0, fr0 = HEAD + cw + bb;
      // casing on the jamb side and across the head, its back band outside it (the corner side is the post)
      const casing = (b, a0, a1, y0, sgn) => { const j = sgn < 0 ? a0 : a1, o0 = j + sgn * cw, o1 = o0 + sgn * bb;
        b(Math.min(j, o0), Math.max(j, o0), y0, HEAD + cw, 0.06, trim); b(Math.min(o0, o1), Math.max(o0, o1), y0, fr0, 0.11, trim);
        const h0 = sgn < 0 ? o1 : a0, h1 = sgn < 0 ? a1 : o1; b(h0, h1, HEAD, HEAD + cw, 0.06, trim); b(h0, h1, HEAD + cw, fr0, 0.11, trim); };
      const sOut = 45.35 - cw - bb, eOut = -9.16 - cw - bb;
      // ── south wall ──
      bS(40.86, sOut, CAP, CAP + 0.12, 0.085, trim);                       // cap, to the window's casing
      bS(45.35 - cw - bb, 48.24, 3.2 - 0.09, 3.2, 0.16, trim);             // the window's stool
      bS(45.35, 48.24, CAP, 3.11, 0.05, field);                            // apron under it
      for (const [a0, a1] of [[41.15, 42.75], [43.04, sOut - 0.29], [45.43, 48.16]]) panel(bS, a0, a1, SEAT + 0.24, CAP - 0.2);
      casing(bS, 45.35, 48.24, 3.2, -1);
      bS(40.86, sOut, fr0 - 0.12, fr0, 0.11, trim);                        // the frieze band: the head's back band carried on
      for (const [a0, a1] of [[41.15, sOut - 0.29], [45.35, 48.24]]) panel(bS, a0, a1, fr0 + 0.28, CEIL - 0.42);
      // ── east wall ──
      bE(-10.95, eOut, CAP, CAP + 0.12, 0.085, trim);
      panel(bE, -10.66, eOut - 0.29, SEAT + 0.24, CAP - 0.2);
      casing(bE, -9.16, -6.30, SEAT, -1);
      bE(-10.95, eOut, fr0 - 0.12, fr0, 0.11, trim);
      for (const [a0, a1] of [[-10.66, eOut - 0.29], [-9.16, -6.30]]) panel(bE, a0, a1, fr0 + 0.28, CEIL - 0.42);
      bS(40.86, 48.24, CEIL - 0.3, CEIL, 0.1, trim); bE(-10.95, -6.30, CEIL - 0.3, CEIL, 0.1, trim);   // a plain crown band
      g.scale.setScalar(FT); g.userData.veranda = true; root.add(g);
    }
  }
  // veranda fireplace as built (owner's photo, 12 Dec 2026): a ceiling-high column of cream Austin-chop limestone with
  // a raised hearth and projecting stone ledge, a herringbone firebrick firebox, and a recessed TV niche above
  root.updateMatrixWorld(true);
  const vf = root.getObjectByName('Veranda_Fireplace');
  if (vf) {
    const bb = new THREE.Box3().setFromObject(vf);
    root.getObjectByName('Veranda_Firebox')?.removeFromParent(); vf.visible = false;
    // owner, 24 Dec 2026: the firebox is open toward the pool too. The model's 20 in brick post, buried in the column's back
    // corner, closed that side; on site the column is one mass (owner's photos), so the post goes and the stone runs back to its line
    let back = bb.min.x;
    { const v = new THREE.Vector3(), hit = []; root.traverse(o => { if (o.isMesh && /^(SlurryBrick|WhiteInterior)/.test(o.material?.name || '')) hit.push(o); });
      for (const o of hit) { const gm = o.geometry, P = gm.attributes.position, idx = gm.index ? gm.index.array : Array.from({ length: P.count }, (_, i) => i), keep = [];
        for (let t = 0; t < idx.length; t += 3) { const q = [0, 1, 2].map(k => v.fromBufferAttribute(P, idx[t + k]).applyMatrix4(o.matrixWorld).clone());
          if (q.every(p => p.x > -0.6 && p.x < 1.2 && p.z > -56.65 && p.z < -54.85)) q.forEach(p => { back = Math.min(back, p.x); }); else keep.push(idx[t], idx[t + 1], idx[t + 2]); }
        if (keep.length < idx.length) { const ng = new THREE.BufferGeometry(); for (const [n, at] of Object.entries(gm.attributes)) ng.setAttribute(n, at); ng.setIndex(keep); o.geometry = ng; } } }
    bb.min.x = back;
    const fp = verandaFireplace(bb, clip, artTex()); fp.scale.setScalar(FT); fp.userData.veranda = true; root.add(fp);
    // owner, 19 Dec 2026: an outdoor kitchen in the opening between the house's corner pier and the column (js/design/outdoorkitchen.js)
    const vfl = root.getObjectByName('Veranda_Floor');
    if (vfl) { const fb = new THREE.Box3().setFromObject(vfl);
      // the veranda's corner pier stands 1.64 ft out from the house wall at this end: the counter runs from its side
      const ok = buildOutdoorKitchen(clip, { xFace: 2.0, xBack: fb.min.x + 0.06, zHouse: fb.max.z - 1.64, zFire: bb.max.z,
        quartzMap: outdoorQuartzite(), brickMap: paintedBrick(), brickNormal: paintedBrick(true) });
      ok.scale.setScalar(FT); ok.userData.veranda = true; root.add(ok); }
  }
  // pool's raised wall (renderings V8, owner 13 Dec 2026): 24 in high, stacked-stone face, white cap, curved down at
  // both ends to the coping where the water ends, four bronze cannon scuppers arcing into the pool
  const ph = root.getObjectByName('Pool_Hardscape'), pw = root.getObjectByName('Pool_Water');
  if (ph && pw) {
    root.updateMatrixWorld(true);
    const wb = new THREE.Box3(), water = new THREE.Box3().setFromObject(pw), v = new THREE.Vector3(), c = new THREE.Vector3();
    const decks = ph.children.filter(o => /^YardDeckWhite__/.test(o.material?.name || ''));
    for (const o of decks) { const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); if (v.y > 0.4) wb.expandByPoint(v); } }
    if (!wb.isEmpty()) {
      const xs = wb.min.x, xe = wb.max.x;               // wall thickness (x); its face looks along +x into the pool
      for (const o of decks) {                          // drop the plain box wall from the deck
        const g = o.geometry, P = g.attributes.position, idx = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i), keepIdx = [];
        for (let t = 0; t < idx.length; t += 3) {
          c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(P, idx[t + k]).applyMatrix4(o.matrixWorld)); c.divideScalar(3);
          if (!(c.y > 0.12 && c.x > xs - 0.05 && c.x < xe + 0.05 && c.z > wb.min.z - 0.05 && c.z < wb.max.z + 0.05)) keepIdx.push(idx[t], idx[t + 1], idx[t + 2]);
        }
        const ng = new THREE.BufferGeometry(); for (const [n, at] of Object.entries(g.attributes)) ng.setAttribute(n, at); ng.setIndex(keepIdx); o.geometry = ng;
      }
      const sc = [];                                    // scupper spouts: cluster the bronze by z
      const br = ph.children.find(o => o.material?.name === 'Bronze');
      if (br) { const P = br.geometry.attributes.position, zs = [];
        for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(br.matrixWorld); zs.push([v.z, v.x, v.y]); }
        zs.sort((a, b) => a[0] - b[0]); let cur = [];
        for (const z of zs) { if (cur.length && z[0] - cur[cur.length - 1][0] > 0.8) { sc.push(cur); cur = []; } cur.push(z); }
        if (cur.length) sc.push(cur); }
      const g = raisedWall(xs, xe, water.min.z, water.max.z, 2.0, sc.map(cl => ({ z: cl.reduce((a, b) => a + b[0], 0) / cl.length,
        x: Math.max(...cl.map(q => q[1])), y: cl.reduce((a, b) => a + b[2], 0) / cl.length })), water.max.y, clip);
      // the 8 in tanning shelf reads pale and silvery, the spa deep: tint the water over each (the spa dam marks both)
      const dam = new THREE.Box3(); ph.children.filter(o => /^SpaDamTile/.test(o.material?.name || '')).forEach(o => dam.expandByObject(o));
      if (!dam.isEmpty()) {
        const tint = (za, zb, col, op) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(water.max.x - dam.min.x - 0.25, zb - za - 0.25),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, clippingPlanes: [clip] }));
          m.rotation.x = -Math.PI / 2; m.position.set((dam.min.x + 0.25 + water.max.x) / 2, water.max.y + 0.01, (za + zb) / 2); m.renderOrder = 2; g.add(m); };
        const spaAtMin = Math.abs(dam.min.z - water.min.z) < 0.5;        // the spa sits in the corner the dam tile wraps
        const zd = spaAtMin ? dam.max.z : dam.min.z;
        if (spaAtMin) { tint(water.min.z, zd, '#0a3a74', 0.32); tint(zd, water.max.z, '#b4c6d4', 0.42); }
        else { tint(zd, water.max.z, '#0a3a74', 0.32); tint(water.min.z, zd, '#b4c6d4', 0.42); }
        // owner, 13 Dec 2026: the spa's corner towards the pool is curved, not square - the dam is rebuilt with a rounded
        // corner (renderings: "U shaped bench, rounded edge")
        if (spaAtMin) { ph.children.filter(o => /^SpaDamTile/.test(o.material?.name || '')).forEach(o => o.removeFromParent()); g.add(spaDam(dam, clip)); }
      }
      br?.removeFromParent();                           // the model's bronze spouts give way to the brass cannons
      g.add(poolExtras(water, dam, clip));
      const patch = new THREE.Mesh(new THREE.BoxGeometry(xe - xs + 0.1, 0.1, wb.max.z - wb.min.z + 0.1),   // deck where the old box stood
        new THREE.MeshStandardMaterial({ color: '#f2f1ec', roughness: 0.85, clippingPlanes: [clip] }));
      patch.position.set((xs + xe) / 2, water.max.y + 0.3, (wb.min.z + wb.max.z) / 2); patch.receiveShadow = true; g.add(patch);
      g.scale.setScalar(FT); g.userData.veranda = true; root.add(g);
    }
  }
  // owner, 17 Dec 2026 (landscaper's plan): around the pool, 24 in steps set on the diagonal in artificial turf run the
  // back, right and house sides; nine tree-form hollies stand in an L along the back and left fences with nine Sunshine
  // Ligustrum between them, in a mulched bed; star jasmine is wired to the rest of the back fence. The pleached row, the
  // model's boxwoods and flowers, its bed and its lawn strips all go.
  // owner, 19 Dec 2026 (the full lot, from the architect's site plan): the model's fence stood about 4 ft inside the lot -
  // it goes, and new cedar fences run on the true property lines (frontLandscape), its board texture kept
  let fenceMap = null;
  {
    const meshesOf = o => { const a = []; o?.traverse(m => m.isMesh && a.push(m)); return a; };
    for (const n of ['Yard_Plants', 'Yard_Bed', 'Yard_Turf']) for (const m of meshesOf(root.getObjectByName(n))) m.visible = false;
    for (const m of meshesOf(root.getObjectByName('Yard_Fence'))) if (!Array.isArray(m.material) && m.material.map) { fenceMap = m.material.map; break; }
    root.getObjectByName('Yard_Fence')?.removeFromParent();
    const g = poolLandscape(clip); g.scale.setScalar(FT); g.userData.veranda = true; root.add(g);
  }
  // owner, 18 Dec 2026 (landscaper's plan, front): sod either side of a 4 ft concrete walk that leaves the stoop and swings
  // right to two potted pads at the street; Pringle yews against the house with dwarf yaupons in front and a pyramid holly
  // at each end; 24 in steps on the diagonal in turf under the middle windows with Black Star gravel either side; a
  // half-moon bed of yaupons and seasonal colour; foxtail ferns and colour under the right wing; the drive to the
  // porte-cochere and the gravel strip beside it (the two existing trees, drawn as live oaks, came out 19 Dec 2026)
  { root.updateMatrixWorld(true); const shell = new THREE.Box3();          // the lot's ground opens over the pool shell, as the page's does
    root.traverse(o => { if (o.isMesh && /^PoolPebble/.test(o.material?.name || '')) shell.expandByObject(o); });
    const poolHole = shell.isEmpty() ? null : [shell.min.x + 0.3, shell.min.z + 0.3, shell.max.x - 0.3, shell.max.z - 0.3];
    const g = frontLandscape(clip, { fenceMap, poolHole, brickMap: exteriorTex('porch_brick') }); g.scale.setScalar(FT); g.userData.veranda = true; root.add(g); }
  // the kitchen's apron sink (x 26.32-28.61, floor at y 2.33): the model's dark shadow sheet over the bowl comes out
  // owner, 24 Dec 2026: the kitchen's painted cabinets, crown, hood, hardware, faucets and sink stone are rebuilt to the
  // designer's elevations (js/design/kitchenwall.js); of the model's two walls only the oak bases and the range side's stone stay
  { root.updateMatrixWorld(true); const v = new THREE.Vector3(), out = [];
    root.traverse(o => { if (!o.isMesh || Array.isArray(o.material)) return; const n = o.material.name || '';
      if (/^Kitchen_RangeWall/.test(o.name) && /^fin_(cream|shadow|brass|reed)/.test(n)) out.push(o);
      if (/^Kitchen_SinkWall/.test(o.name)) { if (/^fin_(cream|brass|reed|shade|stone)(__|$)/.test(n)) out.push(o);
        else if (/^fin_shadow/.test(n)) { const gm = o.geometry, P = gm.attributes.position, idx = gm.index ? gm.index.array : Array.from({ length: P.count }, (_, i) => i), keep = [];   // only the gaps in the oak
          for (let t = 0; t < idx.length; t += 3) { const q = [0, 1, 2].map(k => v.fromBufferAttribute(P, idx[t + k]).applyMatrix4(o.matrixWorld).clone());
            const lo = k => Math.min(...q.map(p => p[k])), hi = k => Math.max(...q.map(p => p[k]));
            if (hi('y') < 2.95 && !(hi('x') > 26.3 && lo('x') < 28.6 && lo('z') < -40.8 && lo('y') > 2.15)) keep.push(idx[t], idx[t + 1], idx[t + 2]); }
          const ng = new THREE.BufferGeometry(); for (const [n2, at] of Object.entries(gm.attributes)) ng.setAttribute(n2, at); ng.setIndex(keep); o.geometry = ng; } } });
    out.forEach(o => o.removeFromParent());
    // the paint is set so that a door front reads on screen as Benjamin Moore's own swatch (#bab5a7), past the tone mapping; the hood, warm white plaster
    const paint = new THREE.Color().setRGB(0.445, 0.406, 0.287), plaster = new THREE.Color().setRGB(1.65, 1.45, 1.04);
    // the veranda roof's edge ran through the wall and showed as a tan band over the kitchen window: it stops in the wall
    root.traverse(o => { if (!o.isMesh || !/^Veranda_Roof/.test(o.name)) return; const P = toFloat(o.geometry.attributes.position), inv = o.matrixWorld.clone().invert(); let n = 0;
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); if (v.z < -43.3 || v.z > -42.2) continue; v.z = -43.3; v.applyMatrix4(inv); P.setXYZ(i, v.x, v.y, v.z); n++; }
      if (n) { o.geometry = o.geometry.clone(); o.geometry.setAttribute('position', P); } });
    const kw = buildKitchenWalls(clip, { paint, plaster, stoneMap: tajTex() }); kw.scale.setScalar(FT); kw.userData.veranda = true; root.add(kw);
    const rg = new THREE.Group(); rg.add(buildReededGlass(clip, GLASS)); rg.scale.setScalar(FT); rg.userData.veranda = rg.userData.ownDraw = true; root.add(rg); }
  // owner, 24 Dec 2026: the range is the 60 in - out go the 48 in one and the fillers either side of it (js/design/range.js)
  { const out = []; root.traverse(o => { if (/^(Wolf_Range|Range_Fillers)/.test(o.name)) out.push(o); }); out.forEach(o => o.removeFromParent());
    const rg = buildRange(clip, { xWall: 33.45, z0: -31.40, z1: -26.40 }); rg.scale.setScalar(FT); rg.userData.veranda = true; root.add(rg); }
  { const TILE = 2 / FT, v = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();
    const stones = []; root.traverse(o => { if (o.isMesh && /^fin_stone__/.test(o.material?.name || '')) stones.push(o); });
    const worldUV = o => { if (o.geometry.index) o.geometry = o.geometry.toNonIndexed(); else o.geometry = o.geometry.clone();
      const g = o.geometry, P = g.attributes.position, U = g.attributes.uv; if (!U) return;
      for (let t = 0; t < P.count; t += 3) { const ps = [0, 1, 2].map(k => v.fromBufferAttribute(P, t + k).applyMatrix4(o.matrixWorld).clone());
        fn.crossVectors(e1.subVectors(ps[1], ps[0]), e2.subVectors(ps[2], ps[0])); const ax = Math.abs(fn.x), ay = Math.abs(fn.y), az = Math.abs(fn.z);
        for (let k = 0; k < 3; k++) { const p = ps[k]; const [a, b] = ay >= ax && ay >= az ? [p.x, p.z] : ax >= az ? [p.z, p.y] : [p.x, p.y];
          U.setXY(t + k, a / TILE, b / TILE); } }
      U.needsUpdate = true; };
    // the counters stop at the range's sides: they ran 1 in into its opening, over the fillers
    for (const o of stones) { if (!/^Kitchen_RangeWall/.test(o.name)) continue; const g = o.geometry.clone(), P = g.attributes.position, inv = o.matrixWorld.clone().invert(); let n = 0;
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); if (v.y < 2.9 || v.y > 3.07) continue;
        const to = Math.abs(v.z + 31.32) < 0.03 ? -0.085 : Math.abs(v.z + 26.48) < 0.03 ? 0.085 : 0; if (!to) continue;
        v.z += to; v.applyMatrix4(inv); P.setXYZ(i, v.x, v.y, v.z); n++; }
      if (n) o.geometry = g; }
    for (const o of stones) worldUV(o); }
  // owner, 15 Dec 2026 (second pass): the range wall's subway tile - 3 x 6 in running bond - in a white close to the Taj Mahal,
  // one continuous field from end to end: the model's tile (its own blocks, rows stepping at the hood's sides, a warm bake)
  // gives way to a single sheet whose bond is laid from world position, so every row runs straight through
  { let tile = null, grout = null; root.updateMatrixWorld(true);
    root.traverse(o => { if (o.isMesh && o.material?.name === 'fin_subway') tile = o; if (o.isMesh && o.material?.name === 'fin_grout') grout = o; });
    if (tile) { const v = new THREE.Vector3(), P = tile.geometry.attributes.position; let zL = 1e9, zR = -1e9, yTop = 0, ySide = 0, y0 = 1e9;
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(tile.matrixWorld); y0 = Math.min(y0, v.y); yTop = Math.max(yTop, v.y);
        if (v.y > 4.8) { zL = Math.min(zL, v.z); zR = Math.max(zR, v.z); } else if (v.z < -32.5) ySide = Math.max(ySide, v.y); }
      tile.visible = false; if (grout) grout.visible = false;
      const zA = -34.053, zB = -23.70, sh = new THREE.Shape([[zA, y0], [zB, y0], [zB, ySide], [zR, ySide], [zR, yTop], [zL, yTop], [zL, ySide], [zA, ySide]].map(([a, b]) => new THREE.Vector2(a, b)));
      const g = new THREE.ShapeGeometry(sh); const U = g.attributes.uv, Q = g.attributes.position, ROW = 0.2604, W = 2, H = 4 * ROW;
      for (let i = 0; i < Q.count; i++) U.setXY(i, (Q.getX(i) - zA) / W, (Q.getY(i) - y0) / H);
      g.rotateY(-Math.PI / 2); g.translate(33.392, 0, 0);
      const t = subwayTex(), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 1.2, roughness: 0.2, envMapIntensity: 0.55, clippingPlanes: [clip] }));
      m.name = 'RangeSubway'; m.receiveShadow = true; const tg = new THREE.Group(); tg.add(m); tg.scale.setScalar(FT); tg.userData.veranda = true; root.add(tg); } }
  // owner, 15 Dec 2026: Emtek 1583 US7 multi-point trim on the living room's middle pair of doors, to Emtek's spec sheet
  // (door configuration #5, non-keyed, Euro thumbturn inside): a 2 x 10 3/4 in plate with arched, shouldered ends and a
  // bevelled edge, 3/8 in proud, screws 8 1/2 in apart; a smooth curved lever on a round hub, its tip drooping and
  // flaring, turning away from the meeting line; the thumbturn 3 5/8 in below the lever inside, plain plate outside.
  // US7 French Antique: a darkened, brown-toned brass with warm highlights (owner, 15 Dec: second pass)
  { const hg = new THREE.Group(), IN = 1 / 12;
    const br = new THREE.MeshStandardMaterial({ color: '#8d6b3f', metalness: 0.82, roughness: 0.42, envMapIntensity: 1.2, clippingPlanes: [clip] });
    const add = gm => { const o = new THREE.Mesh(gm, br); o.castShadow = true; hg.add(o); return o; };
    // a tapering, flattened sweep along a path in the plane of the door: w = height of the section, d = its depth
    const sweep = (pts, wOf, dOf, zc, out, flip) => {
      const curve = new THREE.CatmullRomCurve3(pts), N = 36, R = 14, pos = [], idx = [];
      for (let i = 0; i <= N; i++) { const u = i / N, p = curve.getPoint(u), t = curve.getTangent(u); const nrm = new THREE.Vector3(-t.y, t.x, 0).normalize();
        const hw = wOf(u) / 2, hd = dOf(u) / 2;
        for (let j = 0; j < R; j++) { const a = (j / R) * Math.PI * 2; pos.push(p.x + nrm.x * Math.cos(a) * hw, p.y + nrm.y * Math.cos(a) * hw, zc + out * Math.sin(a) * hd); } }
      for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { const a = i * R + j, b = i * R + (j + 1) % R, c = a + R, d = b + R; idx.push(a, c, b, b, c, d); }
      const tip = pos.length / 3; const pe = curve.getPoint(1); pos.push(pe.x, pe.y, zc);
      for (let j = 0; j < R; j++) idx.push(N * R + j, N * R + (j + 1) % R, tip);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      if (flip) { for (let i = 0; i < idx.length; i += 3) { const k = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = k; } g.setIndex(idx); }
      g.computeVertexNormals(); return g; };
    for (const [xc, dir] of [[11.835, -1], [12.083, 1]]) for (const [zf, out] of [[-40.123, 1], [-40.304, -1]]) {
      const yc = 3.35, ys = yc + 3.86 * IN, yp = ys - 4.25 * IN, pw = 2.0 * IN, ph = 10.75 * IN, hw = pw / 2, hh = ph / 2;
      // plate: straight sides, a small shoulder near each end, then a half-round arch
      const sh = new THREE.Shape(), sd = 0.14 * IN, ra = hw - sd, yA = hh - ra - 0.05 * IN;
      sh.moveTo(-hw, -yA + 0.12 * IN); sh.quadraticCurveTo(-hw, -yA, -hw + sd, -yA); sh.absarc(0, -yA, ra, Math.PI, 2 * Math.PI, false);
      sh.quadraticCurveTo(hw, -yA, hw, -yA + 0.12 * IN); sh.lineTo(hw, yA - 0.12 * IN); sh.quadraticCurveTo(hw, yA, hw - sd, yA);
      sh.absarc(0, yA, ra, 0, Math.PI, false); sh.quadraticCurveTo(-hw, yA, -hw, yA - 0.12 * IN); sh.closePath();
      const bev = 0.1 * IN, pl = new THREE.ExtrudeGeometry(sh, { depth: 0.375 * IN - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.9, bevelSegments: 3, curveSegments: 18 });
      pl.translate(0, 0, bev); if (out < 0) pl.rotateY(Math.PI); pl.translate(xc, yp, zf); add(pl);
      const zt = zf + out * 0.375 * IN;                      // the plate's face
      for (const yy of [ys, ys - 8.5 * IN]) { const sc = new THREE.SphereGeometry(0.13 * IN, 12, 6); sc.scale(1, 1, 0.35); sc.translate(xc, yy, zt); add(sc); }
      // lever: a round hub standing off the plate on a short neck, the arm sweeping out level, then easing down to a flared tip
      const zl = zt + out * 0.95 * IN;
      const neck = new THREE.CylinderGeometry(0.3 * IN, 0.38 * IN, 0.8 * IN, 18); neck.rotateX(Math.PI / 2); neck.translate(xc, yc, zt + out * 0.4 * IN); add(neck);
      const hub = new THREE.SphereGeometry(0.46 * IN, 22, 14); hub.scale(1, 1, 0.62); hub.translate(xc, yc, zl); add(hub);
      const P = (a, b) => new THREE.Vector3(xc + dir * a * IN, yc + b * IN, zl);
      add(sweep([P(0.2, 0.12), P(1.3, 0.2), P(2.5, 0.05), P(3.6, -0.3), P(4.5, -0.78), P(4.85, -1.05)],
        u => (u < 0.15 ? 0.78 - 1.6 * u : u < 0.6 ? 0.54 - 0.12 * (u - 0.15) / 0.45 : 0.42 + 0.24 * ((u - 0.6) / 0.4) ** 1.5) * IN,
        u => (0.36 - 0.06 * u) * IN, zl, out, dir * out < 0));
      // the Euro thumbturn inside, 3 5/8 in below the lever: a small round collar and an upright oval paddle
      if (out > 0) { const yt = yc - 3.625 * IN;
        const col = new THREE.CylinderGeometry(0.34 * IN, 0.38 * IN, 0.3 * IN, 18); col.rotateX(Math.PI / 2); col.translate(xc, yt, zt + 0.15 * IN); add(col);
        const pad = new THREE.SphereGeometry(0.5 * IN, 18, 12); pad.scale(0.36, 1.25, 0.5); pad.translate(xc, yt, zt + 0.52 * IN); add(pad); }
    }
    hg.scale.setScalar(FT); hg.userData.veranda = true; root.add(hg); }
  // owner, 15 Dec 2026: the closet door under the stair (off the mudroom) is painted white, with a brass knob each side
  { const d = root.getObjectByName('Closet_Door');
    if (d) { root.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(d);
      d.traverse(m => { if (m.isMesh) { const o = m.material; m.material = neutralLight(new THREE.MeshBasicMaterial({ name: 'ClosetDoorPaint',
        color: PAINT.alabaster.color, lightMap: o.lightMap || null, lightMapIntensity: o.lightMapIntensity ?? 1, clippingPlanes: [clip] })); } });
      const brass = new THREE.MeshStandardMaterial({ color: '#c9a25a', metalness: 0.85, roughness: 0.25, envMapIntensity: 1.6, clippingPlanes: [clip] });
      const kg = new THREE.Group(), zk = b.min.z + 0.21, yk = 3.0;
      for (const sd of [1, -1]) { const xf = sd > 0 ? b.max.x : b.min.x;
        const rose = new THREE.CylinderGeometry(0.1, 0.1, 0.03, 24); rose.rotateZ(Math.PI / 2); rose.translate(xf + sd * 0.015, yk, zk);
        const neck = new THREE.CylinderGeometry(0.035, 0.045, 0.16, 16); neck.rotateZ(Math.PI / 2); neck.translate(xf + sd * 0.1, yk, zk);
        const knob = new THREE.SphereGeometry(0.105, 24, 16); knob.scale(0.75, 1, 1); knob.translate(xf + sd * 0.22, yk, zk);
        for (const gm of [rose, neck, knob]) { const m = new THREE.Mesh(gm, brass); m.castShadow = true; kg.add(m); } }
      kg.scale.setScalar(FT); kg.userData.veranda = true; root.add(kg); } }
  // owner, 15 Dec 2026 (third pass): no picture frame - a Samsung The Frame on its Slim Fit wall mount, ~1/4 in off the
  // wall, its thin charcoal metal edge ~0.6 in round the panel, showing the owner's art in art mode inside a white digital
  // mat (the art image's own painted oak frame cropped away). Owner, fourth pass: a 65" and a 75", tapping the TV in 3D
  // switches between them (remembered on this device). 65" LS03D/LS03F: 57.35 x 32.75 x 0.98 in (Samsung's 2024 LS03D
  // dimension sheet); 75" LS03D: 66.2 x 37.8 x 1.1 in (Samsung US). Both keep the same bottom edge over the mantel.
  { const tv = root.getObjectByName('FrameTV'), scr = root.getObjectByName('FrameTV_Screen');
    if (tv && scr) { root.updateMatrixWorld(true); const sb = new THREE.Box3().setFromObject(scr), IN = 1 / 12;
      tv.visible = false; scr.visible = false;
      const yBot = (sb.min.y + sb.max.y) / 2 - 32.75 * IN / 2, zc = (sb.min.z + sb.max.z) / 2;
      const body = new THREE.MeshStandardMaterial({ color: '#2c2b29', metalness: 0.55, roughness: 0.42, clippingPlanes: [clip] });
      const at = artTex().clone(); at.needsUpdate = true; at.repeat.set(0.956, 0.93); at.offset.set(0.022, 0.035);
      const scM = new THREE.MeshBasicMaterial({ map: at, color: '#ece9e2', clippingPlanes: [clip] });
      const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d');
      c.filter = 'blur(6px)'; c.fillStyle = 'rgba(40,34,28,0.32)'; c.fillRect(14, 16, 100, 100);
      const shM = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, clippingPlanes: [clip] });
      const frameTV = (Wi, Hi, Di) => { const W = Wi * IN, H = Hi * IN, D = Di * IN, bz = 0.6 * IN, x0 = 2.48 + 4 * IN + 0.25 * IN, x1 = x0 + D, yc = yBot + H / 2, g = new THREE.Group();
        const bx = new THREE.Mesh(new THREE.BoxGeometry(D, H, W), body); bx.position.set((x0 + x1) / 2, yc, zc); bx.castShadow = true; g.add(bx);
        const pg = new THREE.PlaneGeometry(W - 2 * bz, H - 2 * bz); pg.rotateY(Math.PI / 2);
        const sc = new THREE.Mesh(pg, scM); sc.position.set(x1 + 0.002, yc, zc); g.add(sc);
        const sh = new THREE.PlaneGeometry(W + 0.5, H + 0.5); sh.rotateY(Math.PI / 2);
        const sm = new THREE.Mesh(sh, shM); sm.position.set(2.48 + 4 * IN + 0.006, yc - 0.06, zc); g.add(sm);
        g.scale.setScalar(FT); g.userData.veranda = true; root.add(g); return g; };
      const sets = { 65: frameTV(57.35, 32.75, 0.98), 75: frameTV(66.2, 37.8, 1.1) };
      let size = 65; try { if (localStorage.getItem('duncaster.livingTV') === '75') size = 75; } catch {}
      const show = () => { for (const k in sets) for (const m of sets[k].children) m.visible = +k === size; };   // (the groups' own visibility belongs to the floor toggles)
      const tap = () => { size = size === 65 ? 75 : 65; show(); try { localStorage.setItem('duncaster.livingTV', String(size)); } catch {}
        return `Samsung The Frame ${size}"`; };
      for (const k in sets) sets[k].userData.onTap = tap;
      show(); } }
  // owner, 15 Dec 2026: the living room mantel to Farmhouse Stone's shop drawing SK3 (24 Aug 2026) - a TX Buff honed
  // limestone bolection surround, 71 x 52 in, 41 x 36 1/2 in opening, on a 1 1/4 x 20 x 73 in chamfered hearth
  { const sur = root.getObjectByName('Fireplace_Surround');
    if (sur) { root.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(sur);
      sur.visible = false; const fbx = root.getObjectByName('Firebox_Detail'); if (fbx) fbx.visible = false;
      const fp = livingMantel(2.48 + 4 / 12 + 0.01, (b.min.z + b.max.z) / 2, b.min.y, clip);   // on the breast's face (above)
      fp.scale.setScalar(FT); fp.userData.veranda = true; root.add(fp); } }

  // the guest quarters' wardrobe shares the game room's painted-cabinet material: split it off in Boothbay Gray
  const qr = plan?.rooms.find(r => r.id === 'quarters');
  if (qr) {
    const inQ = (x, z) => qr.rects.some(([a, b, c, d]) => x > a - 0.6 && x < c + 0.6 && -z > b - 0.6 && -z < d + 0.6);
    const found = []; root.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && /^paint_bluegrey__/.test(o.material.name)) found.push(o); });
    for (const o of found) {
      const g = o.geometry, P = g.attributes.position, idx = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i);
      const v = new THREE.Vector3(), c = new THREE.Vector3(), ins = [], outs = [];
      for (let t = 0; t < idx.length; t += 3) {
        c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(P, idx[t + k]).applyMatrix4(o.matrixWorld));
        c.divideScalar(3); (inQ(c.x, c.z) ? ins : outs).push(idx[t], idx[t + 1], idx[t + 2]);
      }
      if (!ins.length) continue;
      const part = ix => { const ng = new THREE.BufferGeometry(); for (const [n, at] of Object.entries(g.attributes)) ng.setAttribute(n, at); ng.setIndex(ix); return ng; };
      const m = neutralLight(o.material.clone()); paintTone(m.color, MODEL_CABINET.quarters);   // clone() drops the shader hook
      const w = new THREE.Mesh(part(ins), m); w.name = o.name + '__quarters';
      w.position.copy(o.position); w.quaternion.copy(o.quaternion); w.scale.copy(o.scale); o.parent.add(w);
      if (outs.length) o.geometry = part(outs); else o.removeFromParent();
    }
  }
  // owner, 13 Dec 2026: no wall between the game room's corridor (between the powder room and storage) and Hall 1 -
  // the model's wall there (plan x 37.35-43.51, y 52.92-53.26) comes out; the short return beside the storage door and
  // the exposed wall ends are filled back in
  {
    const cut = c => c.x > 37.2 && c.x < 43.6 && c.z > -53.35 && c.z < -52.85 && c.y > 0.03;
    const hit = []; root.traverse(o => { if (o.isMesh && o.geometry.attributes.position) hit.push(o); });
    const v = new THREE.Vector3(), c = new THREE.Vector3();
    for (const o of hit) {
      const g = o.geometry, P = g.attributes.position, idx = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i);
      const keep = []; let n = 0;
      for (let t = 0; t < idx.length; t += 3) {
        c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(P, idx[t + k]).applyMatrix4(o.matrixWorld));
        c.divideScalar(3); if (cut(c)) n++; else keep.push(idx[t], idx[t + 1], idx[t + 2]);
      }
      if (!n) continue;
      if (Array.isArray(o.material)) continue;              // multi-material primitives are split per material on load
      const ng = new THREE.BufferGeometry(); for (const [k, at] of Object.entries(g.attributes)) ng.setAttribute(k, at); ng.setIndex(keep); o.geometry = ng;
    }
    const wm = new THREE.MeshBasicMaterial({ color: '#e7e4db', clippingPlanes: [clip] });
    const fill = new THREE.Group(), bx = (x0, x1, y0, y1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 11, y1 - y0), wm);
      m.position.set((x0 + x1) / 2, 5.5, -(y0 + y1) / 2); fill.add(m); };
    bx(42.396, 43.508, 52.92, 53.262);                       // the return beside the storage door
    bx(37.30, 37.347, 52.92, 53.39);                         // end of the powder room wall
    // owner, 13 Dec 2026: the mudroom's Avalon Beige stone runs on through Hall 1, the powder room and this corridor
    // into the game room (the corridor has no floor layer of its own, so it gets a plane in the same tile)
    { const x0 = 37.1, x1 = 42.75, y0 = 52.9, y1 = 60.62, pg = new THREE.PlaneGeometry(x1 - x0, y1 - y0); pg.rotateX(-Math.PI / 2);
      pg.translate((x0 + x1) / 2, 0.036, -(y0 + y1) / 2);
      const P = pg.attributes.position, uv = pg.attributes.uv;
      for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i) / MODEL_TILE_FT, -P.getZ(i) / MODEL_TILE_FT);
      fill.add(new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: floorMap('avalon_beige'), color: '#e6e1d8', clippingPlanes: [clip] }))); }
    fill.scale.setScalar(FT); fill.userData.veranda = true; root.add(fill);
  }
  // owner, 13 Dec 2026 (site photos): the stair's railing rebuilt in detail, a square corner landing in place of the
  // 45 degree winders, and the missing guard across the landing (js/design/stairs.js). Out go the model's rails and the
  // winder treads, risers and side faces above the landing.
  {
    const gone = []; root.traverse(o => { if (o.isMesh && /^Stair_Rails/.test(o.name)) gone.push(o); });
    for (const o of gone) o.parent.remove(o);
    const cut = c => (c.y > 4.3 && c.y < 5.35 && ((c.x > 33.75 && c.x < 37.75 && c.z > -27.4 && c.z < -21.15) || (c.x > 33.75 && c.x < 38.0 && c.z >= -21.15 && c.z < -20.95)))
      || (c.y > 3.9 && c.y < 4.1 && c.x > 33.7 && c.x < 37.96 && c.z > -24.95 && c.z < -21.0);   // 14 Dec 2026: the winder's triangular landing tread
    // 14 Dec 2026 (owner: no stair is at 45 degrees anywhere): the winder's skewed risers and the diagonal wall under it,
    // which stood up through the square landing - any wall face in the corner that isn't square to the house goes
    const skew = (c, n, m) => /^WhiteInterior__/.test(m.name) && c.x > 33.6 && c.x < 38.1 && c.z > -25.4 && c.z < -20.9 && c.y < 5.4
      && Math.abs(n.y) < 0.5 && Math.min(Math.abs(n.x), Math.abs(n.z)) > 0.04;
    const A = new THREE.Vector3(), B = new THREE.Vector3(), nrm = new THREE.Vector3();
    const v = new THREE.Vector3(), c = new THREE.Vector3(), hit = [];
    root.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && o.geometry.attributes.position) hit.push(o); });
    for (const o of hit) {
      const g = o.geometry, P = g.attributes.position, idx = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i);
      const keep = []; let n = 0;
      for (let t = 0; t < idx.length; t += 3) {
        c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(P, idx[t + k]).applyMatrix4(o.matrixWorld));
        c.divideScalar(3); A.fromBufferAttribute(P, idx[t]).applyMatrix4(o.matrixWorld); B.fromBufferAttribute(P, idx[t + 1]).applyMatrix4(o.matrixWorld);
        nrm.subVectors(B, A).cross(v.fromBufferAttribute(P, idx[t + 2]).applyMatrix4(o.matrixWorld).sub(A)).normalize();
        if (cut(c) || skew(c, nrm, o.material)) n++; else keep.push(idx[t], idx[t + 1], idx[t + 2]);
      }
      if (!n) continue;
      const ng = new THREE.BufferGeometry(); for (const [k, at] of Object.entries(g.attributes)) ng.setAttribute(k, at); ng.setIndex(keep); o.geometry = ng;
    }
    const st = buildStair(clip, { floorMap, white: PAINT.alabaster.color }); st.scale.setScalar(FT); st.userData.veranda = true; root.add(st);
  }
  // owner, 14 Dec 2026: the mudroom lockers read as flat slabs - out go the model's run (its painted box and the hooks
  // hidden inside it) and in goes a detailed one (js/design/mudroom.js)
  {
    const { XB, XF, Z0, Z1, H } = LOCKERS, v = new THREE.Vector3(), c = new THREE.Vector3(), hit = [];
    const inRun = c => c.x > XB - 0.06 && c.x < XF + 0.06 && c.z > Z0 - 0.06 && c.z < Z1 + 0.06 && c.y > 0.005 && c.y < H + 0.06;
    root.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && /^(fin_paint__|Stainless)/.test(o.material.name)) hit.push(o); });
    for (const o of hit) {
      const g = o.geometry, P = g.attributes.position, idx = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i), keep = []; let n = 0;
      for (let t = 0; t < idx.length; t += 3) {
        c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(P, idx[t + k]).applyMatrix4(o.matrixWorld));
        c.divideScalar(3); if (inRun(c)) n++; else keep.push(idx[t], idx[t + 1], idx[t + 2]);
      }
      if (!n) continue;
      const ng = new THREE.BufferGeometry(); for (const [k, at] of Object.entries(g.attributes)) ng.setAttribute(k, at); ng.setIndex(keep); o.geometry = ng;
    }
    const lk = buildLockers(clip, (c => (paintTone(c, MODEL_CABINET.mud), c))(new THREE.Color())); lk.scale.setScalar(FT); lk.userData.veranda = true; root.add(lk);
  }
  // owner, 24 Dec 2026: the Hall 2 coat closet and the Bed 2 built-ins to the cabinet drawings (js/design/closets.js); out go the
  // model's plain boxes. Also out: the model's low box at the pantry's north end, which becomes the dog's space
  {
    root.updateMatrixWorld(true); const v = new THREE.Vector3(), c = new THREE.Vector3(), hit = [];
    const gone = c => (c.x > 10.55 && c.x < 16.56 && c.z > -17.97 && c.z < -16.2 && c.y > -0.02 && c.y < 9.75) || (c.x > 14.28 && c.x < 16.56 && c.z > -12.37 && c.z < -0.38 && c.y > 0.02 && c.y < 9.75 && !(c.y > 2.3 && c.y < 2.6 && c.z > -3.95))
      || (c.x > 33.6 && c.x < 37.55 && c.z > -30.33 && c.z < -27.4 && c.y > -0.02 && c.y < 3.3);
    root.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && o.geometry.attributes.position && /^(fin_|paint_bluegrey|Stainless)/.test(o.material.name)) hit.push(o); });
    for (const o of hit) {
      const g = o.geometry, P = g.attributes.position, idx = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i), keep = []; let n = 0;
      for (let t = 0; t < idx.length; t += 3) {
        c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(P, idx[t + k]).applyMatrix4(o.matrixWorld));
        c.divideScalar(3); if (gone(c)) n++; else keep.push(idx[t], idx[t + 1], idx[t + 2]);
      }
      if (!n) continue; if (!keep.length) { o.visible = false; continue; }
      const ng = new THREE.BufferGeometry(); for (const [k, at] of Object.entries(g.attributes)) ng.setAttribute(k, at); ng.setIndex(keep); o.geometry = ng;
    }
    const tone = (hex, k = 1) => { const c = new THREE.Color(); paintTone(c, hex); return c.multiplyScalar(k); };
    for (const g of [buildHallCloset(clip, tone(MODEL_CABINET.hall2 || PAINT.alabaster.color)), buildBed2(clip, tone(MODEL_CABINET.quarters))]) { g.scale.setScalar(FT); g.userData.veranda = true; root.add(g); }
  }
  // owner, 14 Dec 2026: the walk-in pantry's cabinetry "too generalized" and its open shelves to be painted - out go the
  // model's flat painted run (with its stainless pulls) and the rift-oak shelving, in comes a detailed set (js/design/pantry.js)
  {
    const { east: E, shelves: S } = PANTRY, v = new THREE.Vector3(), c = new THREE.Vector3(), hit = [];
    const inRun = c => c.x > E.XF - 0.06 && c.x < E.XB + 0.03 && c.z > E.S0 - 0.03 && c.z < E.N1 + 0.03 && c.y > 0.005 && c.y < (E.CUT ?? E.TOP + 0.05);
    const inShelves = c => c.x > S.XB - 0.08 && c.x < S.XF + 0.08 && c.z > S.Z0 - 0.06 && c.z < S.Z1 + 0.08;
    root.traverse(o => { if (!o.isMesh || Array.isArray(o.material)) return;
      if (/^(fin_paint__|Stainless|fin_rift_oak)/.test(o.material.name)) hit.push(o); });
    for (const o of hit) {
      const g = o.geometry, P = g.attributes.position, idx = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i), keep = [];
      const rift = /^fin_rift_oak/.test(o.material.name); let n = 0;
      for (let t = 0; t < idx.length; t += 3) {
        c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(P, idx[t + k]).applyMatrix4(o.matrixWorld));
        c.divideScalar(3); if (rift ? inShelves(c) : inRun(c)) n++; else keep.push(idx[t], idx[t + 1], idx[t + 2]);
      }
      if (!n) continue;
      const ng = new THREE.BufferGeometry(); for (const [k, at] of Object.entries(g.attributes)) ng.setAttribute(k, at); ng.setIndex(keep); o.geometry = ng;
    }
    const pc = buildPantry(clip, { paintColor: pantryPanelColor(), stoneMap: pantryMarble(), underColor: new THREE.Color().setRGB(0.445, 0.406, 0.287) }); pc.scale.setScalar(FT); pc.userData.veranda = true; root.add(pc);
  }
  // owner, 13 Dec 2026: the island's north end cabinet (plan y 23.87-25.99) came out for more seating; 14 Dec 2026 it is
  // back, so the only overhang is the seating side. 14 Dec 2026: the whole base is rebuilt from the site photos (js/design/island.js); the model's plain
  // slab base goes, its stone top stays
  {
    const cut = c => c.x > 24.0 && c.x < 27.95 && c.z > -34.6 && c.z < -23.8 && c.y > 0.02 && c.y < 2.9;
    const v = new THREE.Vector3(), c = new THREE.Vector3(); let oakM = null;
    const hit = []; root.traverse(o => { if (o.isMesh && /^Builtins/.test(o.name) && !Array.isArray(o.material)) hit.push(o); });
    for (const o of hit) {
      const g = o.geometry, P = g.attributes.position, idx = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i);
      const keep = []; let n = 0;
      for (let t = 0; t < idx.length; t += 3) {
        c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(P, idx[t + k]).applyMatrix4(o.matrixWorld));
        c.divideScalar(3); if (cut(c)) { n++; if (/rift_oak/.test(o.material.name)) oakM ||= o.material; } else keep.push(idx[t], idx[t + 1], idx[t + 2]);
      }
      if (!n) continue;
      const ng = new THREE.BufferGeometry(); for (const [k, at] of Object.entries(g.attributes)) ng.setAttribute(k, at); ng.setIndex(keep); o.geometry = ng;
    }
    let stoneMap = null;
    { // the model's stone top (and the plate under it) give way to the island's own slab with its sink cut-out
      const inTop = c => c.x > 22.4 && c.x < 28.2 && c.z > -34.9 && c.z < -23.5 && c.y > 2.85 && c.y < 3.4;
      const v = new THREE.Vector3(), c = new THREE.Vector3(), hit = [];
      root.traverse(o => { if (o.isMesh && /^Builtins/.test(o.name) && !Array.isArray(o.material)) hit.push(o); });
      for (const o of hit) {
        const g = o.geometry, P = g.attributes.position, idx = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i);
        const keep = [], move = [];
        for (let t = 0; t < idx.length; t += 3) {
          c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(P, idx[t + k]).applyMatrix4(o.matrixWorld));
          c.divideScalar(3); (inTop(c) ? move : keep).push(idx[t], idx[t + 1], idx[t + 2]);
        }
        if (!move.length) continue;
        if (/^fin_stone/.test(o.material.name)) stoneMap ||= o.material.map;
        const ng = new THREE.BufferGeometry(); for (const [k, at] of Object.entries(g.attributes)) ng.setAttribute(k, at); ng.setIndex(keep);
        o.geometry = ng;
      }
    }
    if (oakM) {
      const eg = buildIsland(clip, { oakMap: oakM.map, stoneMap });
      // the floor's bake is dim where the old base stood: the kitchen floor itself laid again over the strips the move
      // uncovers (its east side, and the south end now under the overhang), lit as the floor right beside each strip
      // (owner, 14 Dec 2026: the flat unlit patch read as lighter strips)
      const xe = 27.81 + ISLAND_DX;
      growFloor('Floor__kitchen_1', [[xe - 0.05, -34.6, 27.85, -23.8, [27.95, -1e9, 1e9, 1e9]],
        [24.09, -34.6, xe - 0.05, -(ISLAND_ZS_PLAN - 0.02), [-1e9, -1e9, 1e9, -34.75]],
        [30.6, -31.4, 33.4, -26.4, [-1e9, -1e9, 30.55, 1e9]]], null, true);   // and under the 60 in range, where the old one's feet are baked in
      eg.scale.setScalar(FT); eg.userData.veranda = true; root.add(eg);
      // owner, 14 Dec 2026: a 3 cm thick, 3 in deep Taj Mahal ledge along the range wall where the subway tile meets the
      // stone backsplash (top of the backsplash y 3.88, tile face x 33.39, between the talls z -34.05..-23.70)
      { const lg = new THREE.BoxGeometry(0.25, 0.03 / 0.3048, 34.05 - 23.70).toNonIndexed();
        lg.translate(33.40 - 0.125, 3.88 + 0.015 / 0.3048, -(34.05 + 23.70) / 2); triplanar(lg, 2 / 0.3048);
        const lm = new THREE.Mesh(lg, new THREE.MeshStandardMaterial({ map: stoneMap || null, color: stoneMap ? '#ffffff' : '#ece6dc',
          roughness: 0.22, metalness: 0, envMapIntensity: 0.7, clippingPlanes: [clip] }));   // as the island's top: one draw
        lm.castShadow = lm.receiveShadow = true; const lgG = new THREE.Group(); lgG.name = 'RangeLedge'; lgG.add(lm);
        // the shadow it throws on the backsplash just below: a band shading from dark under the ledge to nothing
        { const x = 33.385, y1 = 3.88, y0 = y1 - 0.09, z0 = -34.05, z1 = -23.70, c = new THREE.Color(), col = (v, sh) => { c.setRGB(v, v * 0.97, v * 0.93, THREE.SRGBColorSpace); return [c.r, c.g, c.b]; };
          const top = col(0.42), bot = col(0.86), P = [[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]], C = [bot, top, top, bot], pos = [], nor = [], cc = [];
          for (const k of [0, 2, 1, 0, 3, 2]) { pos.push(...P[k]); nor.push(-1, 0, 0); cc.push(...C[k]); }
          const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
          sg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); sg.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3));
          lgG.add(new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, clippingPlanes: [clip] }))); }
        lgG.scale.setScalar(FT); lgG.userData.veranda = true; root.add(lgG); }
      // owner, 14 Dec 2026: the front door, from the owner's photo - arched white oak with a 12-lite glazed head (js/design/frontdoor.js)
      const fd = buildFrontDoor(clip, { oakMap: oakM.map }); fd.scale.setScalar(FT); fd.userData.veranda = true; root.add(fd);
      fd.name = 'FrontDoor'; fd.userData.ownDraw = true;     // its own draws, so a walkthrough can stand it open (view3d.js)
    }
    { // owner, 14 Dec 2026: the pantry's sink under the window - out go the run's painted top and the sink plate
      const inRun = c => c.x > 31.45 && c.x < 33.65 && c.z > -48.7 && c.z < -42.85 && c.y > 2.88 && c.y < 2.96;
      const v = new THREE.Vector3(), c = new THREE.Vector3(), hit = [];
      root.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && o.geometry.attributes.position && !o.userData.veranda) hit.push(o); });
      for (const o of hit) {
        const g = o.geometry, P = g.attributes.position, idx = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i);
        const keep = []; let n = 0;
        for (let t = 0; t < idx.length; t += 3) {
          c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(P, idx[t + k]).applyMatrix4(o.matrixWorld));
          c.divideScalar(3); if (inRun(c)) n++; else keep.push(idx[t], idx[t + 1], idx[t + 2]);
        }
        if (!n) continue;
        const ng = new THREE.BufferGeometry(); for (const [k, at] of Object.entries(g.attributes)) ng.setAttribute(k, at); ng.setIndex(keep); o.geometry = ng;
      }
      const ps = buildPantrySink(clip, { stoneMap: pantryMarble(), repeatFt: 2 }); ps.scale.setScalar(FT); ps.userData.veranda = true; root.add(ps);
    }
  }
  // owner, 24 Dec 2026: no seams round the front door - the foyer's door wall was four panels, each with its own baked light. One sheet
  // goes over them in the room's own paint, lit all the way across by the light down the middle of the left-hand panel
  {
    root.updateMatrixWorld(true); const Zf = -6.463, tri = [], V = [0, 1, 2].map(() => new THREE.Vector3()); let src = null;
    for (const o of layers.paint.foyer || []) { if (src || !o.isMesh || Array.isArray(o.material)) continue; const g = o.geometry, P = g.attributes.position, ix = g.index?.array, n = ix ? ix.length : P.count;
      for (let t = 0; t < n; t += 3) { const id = [0, 1, 2].map(k => ix ? ix[t + k] : t + k); id.forEach((q, k) => V[k].fromBufferAttribute(P, q).applyMatrix4(o.matrixWorld));
        if (V.every(q => Math.abs(q.z - Zf) < 0.012 && q.x < 18.2) && Math.max(...V.map(q => q.y)) - Math.min(...V.map(q => q.y)) > 5 && Math.max(...V.map(q => q.x)) - Math.min(...V.map(q => q.x)) > 0.5) { src = o; tri.push(...V.map(q => q.clone()), id); break; } } }
    if (src) {
      const [a, b, c, id] = tri, det = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y), W = y => { const x = 17.5, u = ((x - a.x) * (c.y - a.y) - (c.x - a.x) * (y - a.y)) / det, v = ((b.x - a.x) * (y - a.y) - (x - a.x) * (b.y - a.y)) / det; return [1 - u - v, u, v]; };
      const sh = new THREE.Shape([[16.9, 0], [22.97, 0], [22.97, 11.03], [16.9, 11.03]].map(p => new THREE.Vector2(...p))), h = new THREE.Path(), R = 1.797, cx = 19.936; h.moveTo(cx - R, 0.001); h.lineTo(cx - R, 7.203); h.absarc(cx, 7.203, R, Math.PI, 0, true); h.lineTo(cx + R, 0.001); h.closePath(); sh.holes.push(h);
      const g = new THREE.ShapeGeometry(sh, 40), ia = g.index.array; for (let k = 0; k < ia.length; k += 3) { const q = ia[k]; ia[k] = ia[k + 1]; ia[k + 1] = q; }       // it faces into the foyer
      const P = g.attributes.position, ys = Array.from({ length: P.count }, (_, i) => Math.min(10.7, Math.max(0.3, P.getY(i))));
      for (const [name, at] of Object.entries(src.geometry.attributes)) { if (name === 'position') continue; const n = at.itemSize, arr = new Float32Array(P.count * n), G = ['getX', 'getY', 'getZ', 'getW'];
        for (let i = 0; i < P.count; i++) { const w = W(ys[i]); for (let k = 0; k < n; k++) arr[i * n + k] = id.reduce((s, q, j) => s + w[j] * at[G[k]](q), 0); } g.setAttribute(name, new THREE.BufferAttribute(arr, n)); }
      g.translate(0, 0, Zf - 0.02); g.applyMatrix4(src.matrixWorld.clone().invert());
      const m = new THREE.Mesh(g, src.material); m.name = 'Paint__foyer_door'; m.position.copy(src.position); m.quaternion.copy(src.quaternion); m.scale.copy(src.scale); src.parent.add(m); layers.paint.foyer.push(m);
      // the panels it covers go, with their buried ends, which drew a faint line through it edge-on
      const Q = src.geometry.attributes.position, I = src.geometry.index?.array, n = I ? I.length : Q.count, keep = [];
      for (let t = 0; t < n; t += 3) { const id3 = [0, 1, 2].map(k => I ? I[t + k] : t + k); id3.forEach((q, k) => V[k].fromBufferAttribute(Q, q).applyMatrix4(src.matrixWorld)); if (!V.every(q => q.z > -6.476 && q.x > 16.95 && q.x < 22.92)&& !V.every(q => q.z > -6.476 && q.z < -6.45)) keep.push(...id3); }
      const ng = src.geometry.clone(); ng.setIndex(keep); src.geometry = ng;
      root.traverse(o => { if (!o.isMesh || Array.isArray(o.material) || !/^(Walls_Interior|Paint__foyer)/.test(o.name) || o === m) return;   // and the wall core's end faces at the opening
        const Q = o.geometry.attributes.position, I = o.geometry.index?.array, n = I ? I.length : Q.count, keep = [];
        for (let t = 0; t < n; t += 3) { const id3 = [0, 1, 2].map(k => I ? I[t + k] : t + k); id3.forEach((q, k) => V[k].fromBufferAttribute(Q, q).applyMatrix4(o.matrixWorld));
          if (!V.every(q => (Math.abs(q.x - 18.14) < 0.02 || Math.abs(q.x - 21.73) < 0.02) && q.z > -6.49 && q.z < -5.7)) keep.push(...id3); }
        if (keep.length < n) { const g2 = o.geometry.clone(); g2.setIndex(keep); o.geometry = g2; } });
    }
  }
  // wall sconces and entry lanterns from the presentation (js/design/sconces.js)
  { const sc = buildSconces(clip); sc.scale.setScalar(FT); sc.userData.veranda = true; root.add(sc); }
  // owner, 24 Dec 2026: the outdoor shower on the left wall by the pool equipment (js/design/outdoorshower.js), and the
  // front's cast stone, herringbone garage door and 310 plaque (js/design/entry.js); the stone shares the yards' stone draw
  { const g = buildOutdoorShower(clip), st = sharedTex('step', stepStoneTex), add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; g.add(m); };
    add(castStone(), new THREE.MeshStandardMaterial({ map: st, bumpMap: st, bumpScale: 0.6, vertexColors: true, roughness: 0.82, clippingPlanes: [clip] }));
    add(doorAndPlaque(), new THREE.MeshStandardMaterial({ name: 'EntryDetails', map: exteriorTex('entry_details'), vertexColors: true, roughness: 0.55, clippingPlanes: [clip] }));
    g.scale.setScalar(FT); g.userData.veranda = true; root.add(g); }
  // owner, 24 Dec 2026: their landscape on the dining room's front wall (js/design/diningart.js)
  root.add(buildDiningArt(clip, exteriorTex('dining_landscape')), buildCloverArt(clip, exteriorTex('dining_clover')));
  { const gm = buildGameRoom(clip, artTex()); gm.scale.setScalar(FT); gm.userData.veranda = true; root.add(gm); }   // js/design/gameroom.js
  { const sd = buildShelfDecor(clip); sd.scale.setScalar(FT); sd.userData.veranda = true; root.add(sd); }      // js/design/shelfdecor.js
  // owner, 19 Dec 2026: the garage's third bay closed off - a wall with a pair of doors and an 8 ft cabinet either side
  // (js/design/garagebay.js); the doors keep their own draws, so a walkthrough can stand them open
  { const { built, doors } = buildGarageBay(clip, { walnutMap: garageWalnut() });
    built.scale.setScalar(FT); built.userData.veranda = true; root.add(built);
    doors.scale.setScalar(FT); doors.userData.veranda = true; doors.userData.ownDraw = true; root.add(doors); }
  // owner, 14 Dec 2026: the model's reeded fringe under the kitchen and great room base cabinets read as odd vertical
  // slats. It goes, and each run gets a clean arched apron between square feet, flush with the old front
  reviseAprons(root, [
    { group: 'Kitchen_SinkWall', axis: 'z', face: -40.73, out: 1, color: '#a3865f' },
    { group: 'GreatRoom_NicheBases', axis: 'x', face: 2.48, out: 1, color: '#a3865f' },
  ], clip);

  // the roof, ceilings and upper floor: hidden in the overview so the rooms are open from above
  const roof = [];
  root.traverse(o => { if (/^(Ceilings|GameRoom_Ceiling|Stair_Ceiling|Veranda_Ceiling|Veranda_Roof|Floor2_Structure|Porte_Cochere)$/.test(o.name)) roof.push(o); });
  // owner, 24 Dec 2026: the outside walls in the designer's brick, 'white slurry on white brick', over their own baked light;
  // the upper floor's edge takes it too, and hides with it in the overview
  { root.updateMatrixWorld(true); const of = n => { const l = []; root.getObjectByName(n)?.traverse(m => { if (m.isMesh) l.push(m); }); return l; }, solid = n => of(n).filter(m => !Array.isArray(m.material) ), key = 'Walls_Exterior';
    const wallLight = { p: [15, 6, 0.13], n: [0, 0, 1] }, shade = { p: [10, 10, -40.6], n: [0, 0, -1], c: [1.3, 1.3, 1.3] }, page = lmPage(lm.maps[key]);
    const list = solid(key).filter(m => m.geometry.attributes.uv1).map(mesh => ({ mesh, how: 'bake' }));
    for (const m of solid('Floor2_Structure')) list.push({ mesh: m, how: wallLight, up: true });
    for (const m of solid('Porte_Cochere')) list.push({ mesh: m, how: wallLight, only: V => Math.min(...V.map(p => p[1])) < 1 });   // the pillar stays when the roof comes off
    // the rooms' paint sheets wrap the wall ends, so their outside faces showed white (the dining and bar corner in front, the
    // kitchen corner on the veranda): brick, in the light of the wall beside them
    const front = { ...wallLight, col: true }, rear = shade;
    root.traverse(m => { if (!m.isMesh || Array.isArray(m.material) || !/^Paint__/.test(m.name) || /porch/.test(m.name)) return;
      const at = s => V => { const z = (V[0][2] + V[1][2] + V[2][2]) / 3; return s ? z > -20 : z <= -20; };
      list.push({ mesh: m, how: front, only: at(true) }, { mesh: m, how: rear, only: at(false) }); });
    root.traverse(m => { if (!m.isMesh || m.userData.veranda || !/^Veranda_/.test(m.name + '') && !/^Veranda_/.test(m.parent?.name || '') || !/WhiteInterior/.test(m.material.name || '') || /Roof|Ceiling|Floor|Fire/.test(m.name + m.parent.name)) return;
      list.push({ mesh: m, how: shade }); });
    for (const m of solid('Ceilings')) { const g = m.geometry, P = g.attributes.position, ix = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i), keep = [], v = new THREE.Vector3(), c = new THREE.Vector3();   // the porch's flat ceiling: the vault takes its place
      for (let t = 0; t < ix.length; t += 3) { c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(P, ix[t + k]).applyMatrix4(m.matrixWorld)); c.divideScalar(3); if (!(c.x > 16.9 && c.x < 22.9 && c.z > -5.9 && c.z < 0.2 && c.y > 9.8 && c.y < 10.3)) keep.push(ix[t], ix[t + 1], ix[t + 2]); }
      if (keep.length < ix.length) { const ng = new THREE.BufferGeometry(); for (const [k, at] of Object.entries(g.attributes)) ng.setAttribute(k, at); ng.setIndex(keep); m.geometry = ng; } }
    const { walls, upper } = takeBrick(list, plan.openings), mat = neutralLight(new THREE.MeshBasicMaterial({ name: 'SlurryBrick', color: '#f3f1ed', map: exteriorTex('slurry_brick'), vertexColors: true,
      lightMap: page, lightMapIntensity: intensity, clippingPlanes: [clip] }));
    for (const [n, geo] of [['Brick_Walls', walls], ['Brick_Upper', upper]]) { const g = new THREE.Group(), m = new THREE.Mesh(geo, mat); m.name = n; g.name = n; g.add(m);
      g.scale.setScalar(FT); g.userData.veranda = true; g.userData.ownDraw = true; root.add(g); if (geo === upper) roof.push(g); } }
  const showRoof = on => roof.forEach(o => (o.visible = on));
  // owner, 17 Dec 2026: the ceilings plain white, with no seams - the bake's mottling and its page edges read as
  // stained, jointed boards at eye level. One flat white, unlit and not tone-mapped, so every ceiling plane is the same clean white.
  const ceilingWhite = new THREE.MeshBasicMaterial({ name: 'CeilingWhite', color: CEILING_WHITE, toneMapped: false, side: THREE.DoubleSide, clippingPlanes: [clip] });
  for (const o of roof) if (/^(Ceilings|GameRoom_Ceiling|Stair_Ceiling)$/.test(o.name)) o.traverse(m => { if (m.isMesh) m.material = ceilingWhite; });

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
  // owner, 14 Dec 2026: the sink nook off the walk-in pantry is the pantry's - every wall in it in Northern Cliffs, the
  // dining shelves' colour - and the hall's end wall round the garden door is white. The model left both in its
  // blue-grey cabinet paint and the kitchen cabinetry's backs. A surface belongs to a zone when a step out along its
  // normal lands inside the zone, so only the faces that look into it change.
  {
    const zones = [{ rid: 'pantry', x0: 31.45, x1: 33.62, z0: -48.62, z1: -42.76 }, { rid: 'hall1', x0: 31.45, x1: 47.4, z0: -52.9, z1: -49.09 }];
    root.updateMatrixWorld(true); const found = []; root.traverse(o => { if (o.isMesh && !Array.isArray(o.material) && !/^Floor__/.test(o.name)
      && /^(fin_paint|WhiteInterior|paint_bluegrey|fin_shadow|fin_cream)(__|$)/.test(o.material.name)) found.push(o); });
    const CUTS = [-49.08, -42.75, -52.91];                       // zone boundaries a wall face may run across
    // a big wall triangle can run across a boundary: cut it there (attributes interpolated) so each part takes its zone
    const cutAcross = o => {
      const g = o.geometry, P = g.attributes.position, idx = g.index ? Array.from(g.index.array) : Array.from({ length: P.count }, (_, i) => i);
      const W = i => new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld);
      const across = (t, zc) => { const zs = [0, 1, 2].map(k => W(idx[t + k]).z); return Math.min(...zs) < zc - 0.01 && Math.max(...zs) > zc + 0.01; };
      const hits = []; for (let t = 0; t < idx.length; t += 3) { const c = [0, 1, 2].map(k => W(idx[t + k])).reduce((a, v) => a.add(v), new THREE.Vector3()).divideScalar(3);
        if (c.x > 31.3 && c.x < 33.9 && CUTS.some(zc => across(t, zc))) hits.push(t); }
      if (!hits.length) return;
      const names = Object.keys(g.attributes), data = {};
      for (const n of names) { const at = g.attributes[n], a = []; for (let i = 0; i < at.count; i++) for (let c = 0; c < at.itemSize; c++) a.push(at.getComponent(i, c)); data[n] = a; }
      const Wd = i => new THREE.Vector3(data.position[i * 3], data.position[i * 3 + 1], data.position[i * 3 + 2]).applyMatrix4(o.matrixWorld);   // new vertices too
      let count = P.count; const lerp = (i, j, f) => { for (const n of names) { const it = g.attributes[n].itemSize; for (let c = 0; c < it; c++) data[n].push(data[n][i * it + c] * (1 - f) + data[n][j * it + c] * f); } return count++; };
      const drop = new Set(hits), out = []; for (let t = 0; t < idx.length; t += 3) if (!drop.has(t)) out.push(idx[t], idx[t + 1], idx[t + 2]);
      let tris = hits.map(t => [idx[t], idx[t + 1], idx[t + 2]]);
      for (const zc of CUTS) {
        const next = [];
        for (const tri of tris) {
          const z = tri.map(i => Wd(i).z), side = z.map(v => v > zc);
          if (side[0] === side[1] && side[1] === side[2]) { next.push(tri); continue; }
          const lone = side.findIndex((sd, k) => side.filter(x => x === sd).length === 1), a = tri[lone], b = tri[(lone + 1) % 3], c = tri[(lone + 2) % 3];
          const za = z[lone], zb = z[(lone + 1) % 3], zcc = z[(lone + 2) % 3];
          const ab = lerp(a, b, (zc - za) / (zb - za)), ac = lerp(a, c, (zc - za) / (zcc - za));
          next.push([a, ab, ac], [ab, b, c], [ab, c, ac]);
        }
        tris = next;
      }
      tris.forEach(t => out.push(...t));
      const ng = new THREE.BufferGeometry(); for (const n of names) ng.setAttribute(n, new THREE.Float32BufferAttribute(data[n], g.attributes[n].itemSize)); ng.setIndex(out);
      o.geometry = ng;
    };
    for (const o of found) {
      cutAcross(o);
      const g = o.geometry, P = g.attributes.position, idx = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i);
      const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Vector3();
      const ins = Object.fromEntries(zones.map(z => [z.rid, []])), outs = [];
      for (let t = 0; t < idx.length; t += 3) {
        A.fromBufferAttribute(P, idx[t]).applyMatrix4(o.matrixWorld); B.fromBufferAttribute(P, idx[t + 1]).applyMatrix4(o.matrixWorld); C.fromBufferAttribute(P, idx[t + 2]).applyMatrix4(o.matrixWorld);
        c.copy(A).add(B).add(C).divideScalar(3); n.subVectors(B, A).cross(C.clone().sub(A)).normalize();
        const p = c.clone().addScaledVector(n, 0.15), top = Math.max(A.y, B.y, C.y);
        const z = top > 2.95 && zones.find(q => p.x > q.x0 && p.x < q.x1 && p.z > q.z0 && p.z < q.z1);
        (z ? ins[z.rid] : outs).push(idx[t], idx[t + 1], idx[t + 2]);
      }
      if (outs.length === idx.length) continue;
      // the zone's triangles stay in this mesh (no extra draw) on vertices of their own, which carry
      // the room paint as a per-vertex factor over the material's colour - re-applied whenever the paint changes
      const names = Object.keys(g.attributes), data = {}, n0 = P.count;
      for (const k of names) { const at = g.attributes[k], arr = []; for (let i = 0; i < at.count; i++) for (let q = 0; q < at.itemSize; q++) arr.push(at.getComponent(i, q)); data[k] = arr; }
      const hadCol = !!data.color, col = hadCol ? data.color : new Array(n0 * 3).fill(1); delete data.color;
      const index = [...outs], ranges = {}; let nv = n0;
      for (const [rid, ix] of Object.entries(ins)) {
        if (!ix.length) continue; const start = nv;
        for (const i of ix) { for (const k of Object.keys(data)) { const it = g.attributes[k].itemSize; for (let q = 0; q < it; q++) data[k].push(data[k][i * it + q]); }
          col.push(1, 1, 1); index.push(nv++); }
        ranges[rid] = [start, nv];
      }
      const ng = new THREE.BufferGeometry(); for (const k of Object.keys(data)) ng.setAttribute(k, new THREE.Float32BufferAttribute(data[k], g.attributes[k].itemSize));
      const ca = new THREE.Float32BufferAttribute(col, 3); ng.setAttribute('color', ca); ng.setIndex(index); o.geometry = ng;
      const om = o.material, nm = om.clone(); nm.onBeforeCompile = om.onBeforeCompile; nm.customProgramCacheKey = om.customProgramCacheKey; nm.vertexColors = true; o.material = nm;
      for (const [rid, [r0, r1]] of Object.entries(ranges)) {
        const tone = new THREE.Color(), proxy = { material: { color: tone }, userData: { onPaint(hex) {
          paintTone(tone, hex); const b = o.material.color;
          const f = [tone.r / Math.max(b.r, 1e-3), tone.g / Math.max(b.g, 1e-3), tone.b / Math.max(b.b, 1e-3)];
          for (let i = r0; i < r1; i++) ca.setXYZ(i, f[0], f[1], f[2]); ca.needsUpdate = true; } } };
        proxy.userData.onPaint(modelPaint(rid) || PAINT.alabaster.color); (layers.trim[rid] ||= []).push(proxy);
      }
    }
  }
  // owner, 14 Dec 2026 (second pass): two faces looking into the pantry still read wrong - the nook's north wall (the
  // kitchen sink run's back, painted above but sitting in a dark patch of the bake, so it showed brown) and the rift-oak
  // end of the pantry built-in. Both get a Northern Cliffs panel just proud of the face, lit like the dining shelves'
  // painted uppers and merged into their draw.
  {
    const panel = (x0, x1, y0, y1, z) => { const q = new THREE.PlaneGeometry(x1 - x0, y1 - y0); q.rotateY(Math.PI); q.translate((x0 + x1) / 2, (y0 + y1) / 2, z); q.deleteAttribute('uv'); return q; };
    const g = mergeGeometries([panel(31.48, 33.43, 3.06, 11.0, -42.755)]);
    const m = new THREE.MeshStandardMaterial({ color: pantryPanelColor(), roughness: 0.6, clippingPlanes: [clip] });
    const mesh = new THREE.Mesh(g, m); mesh.name = 'PantryFacePanels'; mesh.receiveShadow = true;
    const grp = new THREE.Group(); grp.scale.setScalar(FT); grp.add(mesh); grp.userData.veranda = true; root.add(grp);
  }
  // the hand-built groups (veranda, pool, stair, decor...): their parts merge too, one draw per look - parts differing
  // only in flat colour share a draw with the colour carried per vertex
  { const built = root.children.filter(c => c.userData.veranda && !c.userData.ownDraw), into = new THREE.Group();
    into.name = 'BuiltMerged'; into.scale.setScalar(FT); into.userData.veranda = true; root.add(into); compactGroup(built, into); }
  // owner, 24 Dec 2026: painted walls and trim on one baked page that differ only in colour share a draw, the colour carried
  // per vertex (this pays for the new exterior's draws)
  { const sets = new Map(); root.updateMatrixWorld(true);
    root.traverse(o => { const m = o.material; if (!o.isMesh || keep.has(o) || !o.visible || Array.isArray(m) || !m.isMeshBasicMaterial || !m.lightMap || m.map || m.transparent || o.children.length
      || m.customProgramCacheKey() !== 'neutral-light' || !o.geometry.attributes.uv1 || o.parent !== root || o.name !== 'merged') return;
      const k = [m.lightMap.uuid, m.side, m.lightMapIntensity].join('|'); (sets.get(k) || sets.set(k, []).get(k)).push(o); });
    for (const list of sets.values()) { if (list.length < 2) continue;
      const geos = list.map(o => { const src = o.geometry, c = o.material.color, A = src.attributes, cc = o.material.vertexColors && A.color, n = A.position.count, col = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { col[3 * i] = c.r * (cc ? cc.getX(i) : 1); col[3 * i + 1] = c.g * (cc ? cc.getY(i) : 1); col[3 * i + 2] = c.b * (cc ? cc.getZ(i) : 1); }
        const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv1']) g.setAttribute(k, toFloat(A[k])); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        g.setIndex(src.index ? Array.from(src.index.array) : Array.from({ length: n }, (_, i) => i)); g.applyMatrix4(o.matrix); return g; });
      const g = mergeGeometries(geos, false); if (!g) continue; const m0 = list[0].material;
      const mat = neutralLight(new THREE.MeshBasicMaterial({ name: m0.name, vertexColors: true, lightMap: m0.lightMap, lightMapIntensity: m0.lightMapIntensity, side: m0.side, clippingPlanes: [clip] }));
      const mesh = new THREE.Mesh(g, mat); mesh.name = 'merged'; list.forEach(o => o.removeFromParent()); root.add(mesh); } }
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

// paint as it reads in the room: the baked light is set so Alabaster shows white (owner, 10 Dec 2026), which washes
// out any deeper colour; whites keep that, darker paints are toned down to look like their chip (owner, 13 Dec 2026)
const lum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;   // linear luminance
const ALABASTER_L = lum(new THREE.Color(PAINT.alabaster.color));
// The walls are panels standing edge to edge, and a hairline of what lies behind can show at a joint: each upright panel is
// let out 2 mm past its edges, so neighbours lap (owner, 24 Dec 2026: no seams in the walls)
function lapPanels(o) {
  if (o.geometry.userData.lapped) return; o.updateWorldMatrix(true, false); const g = o.geometry, P = toFloat(g.attributes.position), idx = g.index?.array; if (!idx) return;
  const par = Array.from({ length: P.count }, (_, i) => i), find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  for (let t = 0; t < idx.length; t += 3) { par[find(idx[t])] = find(idx[t + 1]); par[find(idx[t + 1])] = find(idx[t + 2]); }
  const ws = o.getWorldScale(new THREE.Vector3()).toArray().map(k => k * FT || 1);                // the packed positions are in the mesh's own units; here in metres
  const box = new Map(), ax = ['getX', 'getY', 'getZ'], st = ['setX', 'setY', 'setZ'];
  for (let i = 0; i < P.count; i++) { const r = find(i), b = box.get(r) || box.set(r, [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]).get(r); for (let k = 0; k < 3; k++) { const v = P[ax[k]](i) * ws[k]; b[2 * k] = Math.min(b[2 * k], v); b[2 * k + 1] = Math.max(b[2 * k + 1], v); } }
  // where two panels meet, their end faces stand back to back inside the wall, and seen edge-on they still draw a dotted line
  // through it: each is cut back to the part its neighbour does not cover
  const ends = new Map();
  for (let t = 0; t < idx.length; t += 3) { const r = find(idx[t]); if (ends.has(r)) continue; const b = box.get(r), k = b[1] - b[0] < 1e-3 ? 0 : b[5] - b[4] < 1e-3 ? 2 : -1; if (k < 0) continue; const h = 2 - k; if (b[2 * h + 1] - b[2 * h] > 0.3 || b[3] - b[2] < 0.05) continue;
    const V = [0, 1, 2].map(q => [0, 1, 2].map(j => P[ax[j]](idx[t + q]) * ws[j])), e = V[1].map((v, j) => v - V[0][j]), f = V[2].map((v, j) => v - V[0][j]); ends.set(r, { b, k, h, s: Math.sign(e[(k + 1) % 3] * f[(k + 2) % 3] - e[(k + 2) % 3] * f[(k + 1) % 3]), y: [b[2], b[3]] }); }
  const E = [...ends.values()];
  for (const A of E) for (const B of E) if (A.k === B.k && A.s === -B.s && Math.abs(A.b[2 * A.k] - B.b[2 * A.k]) < 0.0008 && B.b[2 * A.h] < A.b[2 * A.h] + 0.006 && B.b[2 * A.h + 1] > A.b[2 * A.h + 1] - 0.006) {
    if (B.b[2] <= A.y[0] + 0.004 && B.b[3] > A.y[0]) A.y[0] = Math.min(A.y[1], B.b[3]); if (B.b[3] >= A.y[1] - 0.004 && B.b[2] < A.y[1]) A.y[1] = Math.max(A.y[0], B.b[2]); }
  for (let i = 0; i < P.count; i++) { const A = ends.get(find(i)); if (A && (A.y[0] > A.b[2] || A.y[1] < A.b[3])) P.setY(i, (P.getY(i) * ws[1] - A.b[2] < (A.b[3] - A.b[2]) / 2 ? A.y[0] : A.y[1]) / ws[1]); }
  for (let i = 0; i < P.count; i++) { const b = box.get(find(i)), flat = [0, 1, 2].filter(k => b[2 * k + 1] - b[2 * k] < 1e-3); if (flat.length !== 1 || flat[0] === 1) continue;
    const k = flat[0] === 0 ? 2 : 0; if (b[2 * k + 1] - b[2 * k] < 0.02) continue; const v = P[ax[k]](i) * ws[k];
    if (v - b[2 * k] < 1e-4) P[st[k]](i, (v - 0.002) / ws[k]); else if (b[2 * k + 1] - v < 1e-4) P[st[k]](i, (v + 0.002) / ws[k]); }
  g.setAttribute('position', P); g.userData.lapped = true;
}

function paintTone(c, hex) {
  c.set(hex); const t = Math.min(1, Math.max(0, (lum(c) - 0.45) / (ALABASTER_L - 0.45)));
  return c.multiplyScalar(0.6 + 0.4 * t);
}

// Cut a cabinet run's toe band (everything below its bottom rail, at its front) and rebuild it as square feet with
// arched aprons between them, lit live in the run's colour.
function reviseAprons(root, specs, clip) {
  const RAIL = 0.335, BAND = 0.09, T = 0.06;
  root.updateMatrixWorld(true);
  for (const { group, axis, face, out, color } of specs) {
    const meshes = []; root.traverse(o => { if (o.isMesh && o.parent?.name === group && !Array.isArray(o.material)) meshes.push(o); });
    if (!meshes.length) continue;
    const A = axis === 'x' ? 0 : 2, S = axis === 'x' ? 2 : 0;          // depth axis (0 = x, 2 = z) and the run's axis
    const spans = [], feet = [];
    const v = new THREE.Vector3();
    for (const o of meshes) {
      const g = o.geometry, att = {}; for (const [k, a] of Object.entries(g.attributes)) att[k] = toFloat(a).array;
      const P = att.position, idx = g.index ? Array.from(g.index.array) : Array.from({ length: g.attributes.position.count }, (_, i) => i);
      const keep = []; let cut = 0;
      for (let t = 0; t < idx.length; t += 3) {
        const w = []; for (let k = 0; k < 3; k++) { const i = idx[t + k]; w.push(v.set(P[3 * i], P[3 * i + 1], P[3 * i + 2]).applyMatrix4(o.matrixWorld).toArray()); }
        const inBand = w.every(p => p[1] < RAIL && Math.abs(p[A] - face) < BAND);
        if (!inBand) { keep.push(idx[t], idx[t + 1], idx[t + 2]); continue; }
        cut++;
        const s0 = Math.min(...w.map(p => p[S])), s1 = Math.max(...w.map(p => p[S])), y0 = Math.min(...w.map(p => p[1]));
        spans.push([s0, s1]);
        if (s1 - s0 > 0.15 && y0 < 0.02 && !/shadow/.test(o.material.name)) feet.push([s0, s1]);
      }
      if (!cut) continue;
      const ng = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) ng.setAttribute(k, new THREE.BufferAttribute(att[k], a.itemSize)); ng.setIndex(keep);
      o.geometry = ng.toNonIndexed();
    }
    if (!spans.length) continue;
    const merge = (list, gap) => { const r = []; for (const [a, b] of list.sort((p, q) => p[0] - q[0])) { const l = r[r.length - 1]; if (l && a <= l[1] + gap) l[1] = Math.max(l[1], b); else r.push([a, b]); } return r; };
    const runs = merge(spans, 0.25), fts = merge(feet, 0.03).filter(([a, b]) => b - a > 0.12);
    const tris = { x: [], y: [], z: [] };                               // by face direction, for the matching mesh
    const W = (sv, y, d) => { const p = [0, y, 0]; p[S] = sv; p[A] = face - out * d; return p; };   // d: depth back from the front
    const quad = (dir, a, b, c, d) => tris[dir].push(a, b, c, a, c, d);
    const front = axis;
    for (const [r0, r1] of runs) {
      let fl = fts.filter(([a, b]) => a >= r0 - 0.05 && b <= r1 + 0.05);
      if (!fl.length || fl[0][0] - r0 > 0.3) fl.unshift([r0, r0 + 0.2]);
      if (r1 - fl[fl.length - 1][1] > 0.3) fl.push([r1 - 0.2, r1]);
      for (const [a, b] of fl) {                                        // square feet, floor to rail
        quad(front, W(a, 0, 0), W(b, 0, 0), W(b, RAIL, 0), W(a, RAIL, 0));
        const side = axis === 'x' ? 'z' : 'x';
        for (const sv of [a, b]) { const q = [W(sv, 0, T), W(sv, 0, 0), W(sv, RAIL, 0), W(sv, RAIL, T)]; quad(side, ...q); quad(side, ...q.reverse()); }   // both windings
      }
      for (let i = 0; i < fl.length - 1; i++) {                          // an arched apron between each pair of feet
        const a = fl[i][1], b = fl[i + 1][0], L = b - a; if (L < 0.05) continue;
        const lo = 0.1, hi = L > 0.8 ? 0.22 : 0.16, N = Math.max(6, Math.round(L / 0.08));
        const yb = t => lo + (hi - lo) * Math.pow(Math.sin(Math.PI * t), 0.55);
        for (let k = 0; k < N; k++) {
          const t0 = k / N, t1 = (k + 1) / N, s0 = a + L * t0, s1 = a + L * t1;
          quad(front, W(s0, yb(t0), 0), W(s1, yb(t1), 0), W(s1, RAIL, 0), W(s0, RAIL, 0));
          quad('y', W(s0, yb(t0), T), W(s1, yb(t1), T), W(s1, yb(t1), 0), W(s0, yb(t0), 0));
        }
      }
    }
    // the new faces, lit live in the run's colour (merged with the other built-ins, so no extra draws)
    const pos = [];
    for (const dir of ['x', 'y', 'z']) {
      const list = tris[dir];
      for (let t = 0; t < list.length; t += 3) {
        const a = new THREE.Vector3().fromArray(list[t]), b = new THREE.Vector3().fromArray(list[t + 1]), c = new THREE.Vector3().fromArray(list[t + 2]);
        const n = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a));
        let flip = false;
        if (dir === 'y') flip = n.y > 0; else if (dir === axis) flip = Math.sign(n.getComponent(A)) !== Math.sign(out);
        pos.push(...a.toArray(), ...(flip ? c : b).toArray(), ...(flip ? b : c).toArray());
      }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.6, clippingPlanes: [clip] }));
    mesh.receiveShadow = true; const grp = new THREE.Group(); grp.name = `${group}_Apron`; grp.add(mesh);
    grp.scale.setScalar(FT); grp.userData.veranda = true; root.add(grp);
  }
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
// rippled water: a tileable normal map from a few crossing wave trains
function rippleNormal() {
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d'), img = c.createImageData(S, S), h = new Float32Array(S * S), r = rand(4242);
  const waves = Array.from({ length: 9 }, () => [1 + Math.floor(r() * 5), Math.floor(r() * 7) - 3, r() * 6.28, 0.4 + r()]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let v = 0; for (const [kx, ky, ph, a] of waves) v += a * Math.sin(2 * Math.PI * (kx * x + ky * y) / S + ph);
    h[y * S + x] = v;
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S], dy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x];
    const nx = -dx * 0.5, ny = -dy * 0.5, l = Math.hypot(nx, ny, 1), i = 4 * (y * S + x);
    img.data[i] = (nx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// thin stacked ledgestone, white to grey with a few charcoal pieces (the renderings' raised wall), 4 ft tile
function ledgeStone() {
  const S = 1024, cv = document.createElement('canvas'), bv = document.createElement('canvas'); cv.width = cv.height = bv.width = bv.height = S;
  const c = cv.getContext('2d'), b = bv.getContext('2d'), r = rand(5150), IN = S / 48;
  const tones = ['#ecebe7', '#e2e0db', '#d4d2cc', '#c6c3bc', '#b5b1aa', '#f3f2ee', '#a19d96', '#8a8781', '#dcd9d2'];
  c.fillStyle = '#7c7974'; c.fillRect(0, 0, S, S); b.fillStyle = '#202020'; b.fillRect(0, 0, S, S);
  let y = 0;
  while (y < S) {
    const h = Math.min(S - y, Math.round((1.5 + 2.5 * r()) * IN)); let x = -r() * 10 * IN;
    while (x < S) {
      const w = Math.round((5 + 16 * r()) * IN), tone = tones[Math.floor(r() * (r() < 0.85 ? 7 : tones.length))];
      for (const dx of [0, -S]) {
        const xx = x + dx; if (xx + w < 0 || xx > S) continue;
        c.fillStyle = tone; c.fillRect(xx + 2, y + 2, w - 4, h - 4);
        for (let i = 0; i < w * h / 40; i++) { c.fillStyle = r() < 0.5 ? 'rgba(70,66,60,0.12)' : 'rgba(255,255,255,0.18)'; c.fillRect(xx + 2 + r() * (w - 4), y + 2 + r() * (h - 4), 1 + 3 * r(), 1 + r()); }
        const sh = c.createLinearGradient(0, y, 0, y + h); sh.addColorStop(0, 'rgba(255,255,255,0.25)'); sh.addColorStop(1, 'rgba(60,56,50,0.3)');
        c.fillStyle = sh; c.fillRect(xx + 2, y + 2, w - 4, h - 4);
        b.fillStyle = `rgb(${170 + Math.floor(r() * 70)},0,0)`.replace(/rgb\((\d+),0,0\)/, (m, g) => `rgb(${g},${g},${g})`); b.fillRect(xx + 2, y + 2, w - 4, h - 4);
      }
      x += w;
    }
    y += h;
  }
  const mk = (cnv, srgb) => { const t = new THREE.CanvasTexture(cnv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: mk(cv, true), bump: mk(bv, false) };
}

// the pool's raised wall in world feet: elevation profile along z (curved down at both ends), extruded across x
function raisedWall(x0, x1, z0, z1, top, spouts, waterY, clip) {
  // owner, 13 Dec 2026: the ends are not bullnosed - each drops through a concave cove (a quarter circle hollowed
  // out of the top corner) to a short stub about 8 in above the coping, as in the renderings
  const g = new THREE.Group(), base = waterY + 0.35, H = top, hEnd = base + 0.7, R = H - hEnd;
  const prof = off => {                                  // the wall's side elevation (u = z, v = y), offset down by off
    const sh = new THREE.Shape(); sh.moveTo(z0, base - 0.4); sh.lineTo(z0, hEnd - off);
    sh.absarc(z0, H - off, R, -Math.PI / 2, 0, false); sh.lineTo(z1 - R, H - off);
    sh.absarc(z1, H - off, R, Math.PI, Math.PI * 1.5, false); sh.lineTo(z1, base - 0.4); sh.closePath(); return sh;
  };
  const toWorld = (geo, xa, xb) => {                     // shape (z, y) extruded along +x from xa to xb
    geo.rotateY(Math.PI / 2); geo.translate(xa, 0, 0);   // after rotateY: shape x -> -z
    const P = geo.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, -P.getZ(i)); geo.computeVertexNormals();
    const N = geo.index; if (N) { const a = N.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 2]; a[i + 2] = t; } }
    else { const a = P.array; for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const t = a[i + k]; a[i + k] = a[i + 6 + k]; a[i + 6 + k] = t; } }
    geo.computeVertexNormals();
    const uv = geo.attributes.uv, nn = geo.attributes.normal;   // stone runs in world feet on every face
    for (let i = 0; i < P.count; i++) { const ax = Math.abs(nn.getX(i)); uv.setXY(i, (ax > 0.5 ? P.getZ(i) : P.getX(i) + P.getZ(i)) / 4, P.getY(i) / 4); }
    return geo;
  };
  const st = ledgeStone();
  const stoneM = new THREE.MeshStandardMaterial({ map: st.map, bumpMap: st.bump, bumpScale: 2, roughness: 0.9, clippingPlanes: [clip] });
  const capM = new THREE.MeshStandardMaterial({ color: '#f4f3ef', roughness: 0.75, clippingPlanes: [clip] });
  const body = new THREE.ExtrudeGeometry(prof(0.16), { depth: x1 - x0 - 0.1, bevelEnabled: false, curveSegments: 16 });
  g.add(new THREE.Mesh(toWorld(body, x0 + 0.05, 0), stoneM));
  // cap: a 2 in band following the top edge, overhanging an inch each side
  const capShape = new THREE.Shape(prof(0).getPoints(48).filter(p => p.y > hEnd - 0.01).concat(prof(0.16).getPoints(48).filter(p => p.y > hEnd - 0.17).reverse()));
  const cap = new THREE.ExtrudeGeometry(capShape, { depth: x1 - x0 + 0.17, bevelEnabled: false, curveSegments: 16 });
  g.add(new THREE.Mesh(toWorld(cap, x0 - 0.085, 0), capM));
  g.children.forEach(m => { m.castShadow = m.receiveShadow = true; });
  // water from each scupper: a soft arc into the pool
  const streak = (() => { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const c = cv.getContext('2d'); let q = 5; const r = () => (q = q * 16807 % 2147483647) / 2147483647;   // the sheet's fine falling lines, breaking up toward the pool
    c.fillStyle = '#8d8d8d'; c.fillRect(0, 0, 256, 128); for (let i = 0; i < 260; i++) { const x = r() * 256, y = r() * 90, v = r() < 0.55 ? 255 : 60, w = 0.6 + r() * 2.2; c.strokeStyle = `rgba(${v},${v},${v},${0.12 + r() * 0.3})`; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + r() * 4 - 2, y + 20, x + r() * 6 - 3, y + 50, x + r() * 8 - 4, 128); c.stroke(); }
    const t = new THREE.CanvasTexture(cv); return t; })();
  const jetM = new THREE.MeshStandardMaterial({ color: '#f4f9fb', alphaMap: streak, transparent: true, opacity: 0.95, roughness: 0.08, envMapIntensity: 1.5, side: THREE.DoubleSide, depthWrite: false, clippingPlanes: [clip] });
  const brass = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, metalness: 0.55, roughness: 0.38, envMapIntensity: 1.25, side: THREE.DoubleSide, clippingPlanes: [clip] });
  const tone = (q, k) => { q = q.index ? q.toNonIndexed() : q; const n = q.attributes.position.count, c = new THREE.Color('#b9714f').multiplyScalar(k), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], 3 * i); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q; };
  const jets = [], cans = [], splash = [];
  // owner, 24 Dec 2026 (photo): brushed copper box scuppers - an open trough between two cheeks whose front corner is a quarter
  // round, a sloping back plate with a bright folded edge, and one wide smooth sheet of water off the lip
  const SW2 = 0.5, SH = 0.52, SD = 0.62, tk = 0.018;                                // half width, height, reach, thickness of the plate
  for (const s of spouts) {
    const xf = x1 + 0.004, y = s.y - 0.12, z = s.z, bx = (a, b, c, d, e, f, k = 1) => { const q = new THREE.BoxGeometry(b - a, d - c, f - e); q.translate((a + b) / 2, (c + d) / 2, (e + f) / 2); cans.push(tone(q, k)); };
    const cheek = new THREE.Shape(); cheek.moveTo(0, 0); cheek.lineTo(SD, 0); cheek.lineTo(SD, 0.06); cheek.absellipse(SD - 0.44, 0.06, 0.44, SH - 0.06, 0, Math.PI / 2, false); cheek.lineTo(0, SH); cheek.closePath();
    for (const d of [-1, 1]) { const c = new THREE.ExtrudeGeometry(cheek, { depth: tk, bevelEnabled: false, curveSegments: 18 }); c.translate(xf, y, z + d * SW2 - tk / 2); cans.push(tone(c, 1)); }
    bx(xf, xf + SD, y, y + tk, z - SW2, z + SW2, 0.8);                                                                   // the trough's floor and lip
    { const q = new THREE.BoxGeometry(tk, SH * 1.03, 2 * SW2); q.rotateZ(-0.3); q.translate(xf + 0.09, y + SH / 2 + 0.01, z); cans.push(tone(q, 1.08)); }     // the back plate, leaning to the wall
    bx(xf, xf + 0.05, y + SH - 0.012, y + SH + 0.012, z - SW2 - tk / 2, z + SW2 + tk / 2, 1.9);                           // its bright top edge
    bx(xf - 0.01, xf + 0.012, y - 0.03, y + SH + 0.03, z - SW2 - 0.05, z + SW2 + 0.05, 0.9);                              // the flange on the stone
    const P = [], I = [], U = 26, V = 30, H0 = y + tk + 0.02, fall = H0 - waterY, reach = 0.95;                           // the sheet: over the floor, off the lip, falling clear
    for (let j = 0; j <= V; j++) { const t = j / V, on = Math.min(1, t / 0.16), q = Math.max(0, (t - 0.16) / 0.84), px = xf + 0.14 + (SD - 0.12) * on + reach * q, py = H0 + 0.02 * (1 - on) - fall * q * q;
      for (let i = 0; i <= U; i++) { const u = i / U * 2 - 1, half = (SW2 - 0.03) * (1 - 0.1 * q); P.push(px + 0.018 * q * Math.sin(u * 19 + 2 * s.z) + 0.01 * q * Math.sin(u * 43), py + 0.006 * Math.sin(u * 27 + t * 9), z + u * half);
        if (i < U && j < V) { const k = j * (U + 1) + i; I.push(k, k + 1, k + U + 1, k + 1, k + U + 2, k + U + 1); } } }
    const sheet = new THREE.BufferGeometry(); sheet.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sheet.setIndex(I); { const q = new Float32Array((U + 1) * (V + 1) * 2); for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) q.set([i / U, 1 - j / V], 2 * (j * (U + 1) + i)); sheet.setAttribute('uv', new THREE.BufferAttribute(q, 2)); } sheet.computeVertexNormals(); jets.push(sheet);
    const foam = new THREE.PlaneGeometry(0.34, 2 * SW2 * 1.05, 1, 1); foam.rotateX(-Math.PI / 2); foam.translate(xf + 0.14 + SD - 0.12 + reach + 0.05, waterY + 0.02, z); splash.push(foam);
  }
  if (cans.length) {
    const m = new THREE.Mesh(mergeGeometries(cans.map(q => q.index ? q.toNonIndexed() : q)), brass); m.castShadow = true; g.add(m);
    g.add(new THREE.Mesh(mergeGeometries(jets), jetM));
    g.add(new THREE.Mesh(mergeGeometries(splash), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false, clippingPlanes: [clip] })));
  }
  return g;
}

// merge a built group's meshes whose materials match in everything but colour; the colour moves to the vertices
function compactGroup(groups, into) {
  into.parent.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(into.matrixWorld).invert(), sets = new Map(), id = t => t ? t.uuid : '-';
  const q = (v, st) => v == null ? '' : Math.round(v / st);           // near-equal finishes share a draw
  for (const grp of groups) grp.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || !o.visible || Array.isArray(o.material) || o.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) return;
    const m = o.material, g = o.geometry;
    if (m.lightMap || m.aoMap || g.morphAttributes?.position || !g.attributes.position || !g.attributes.normal) return;
    const sig = [m.type, m.name, id(m.map), id(m.normalMap), id(m.bumpMap), id(m.alphaMap), id(m.emissiveMap), id(m.roughnessMap), q(m.roughness, 0.2), q(m.metalness, 0.3),
      q(m.envMapIntensity, 0.3), m.emissive?.getHex(), q(m.emissiveIntensity, 0.3), m.side, m.toneMapped, m.alphaTest, m.transparent, q(m.opacity, 0.08), m.blending, m.depthWrite,
      m.polygonOffset, m.polygonOffsetFactor, m.flatShading, m.bumpScale, m.normalScale?.x, o.renderOrder, !!g.attributes.uv].join('|');
    (sets.get(sig) || sets.set(sig, []).get(sig)).push(o);
  });
  for (const list of sets.values()) {
    if (list.length < 2) continue;
    const allIdx = list.every(o => o.geometry.index);
    const geos = list.map(o => {
      const src = o.geometry, g = new THREE.BufferGeometry(), n = src.attributes.position.count;
      for (const k of ['position', 'normal', 'uv']) if (src.attributes[k]) g.setAttribute(k, toFloat(src.attributes[k]));
      const c = o.material.color || new THREE.Color(1, 1, 1), col = new Float32Array(n * 3), sc = src.attributes.color;
      for (let i = 0; i < n; i++) { const f = sc ? [sc.getX(i), sc.getY(i), sc.getZ(i)] : [1, 1, 1]; col[3 * i] = c.r * f[0]; col[3 * i + 1] = c.g * f[1]; col[3 * i + 2] = c.b * f[2]; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      if (src.index) g.setIndex(Array.from(src.index.array));
      const mx = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); g.applyMatrix4(mx);
      if (mx.determinant() < 0) flipWinding(g);
      return allIdx ? g : (g.index ? g.toNonIndexed() : g);
    });
    const merged = mergeGeometries(geos, false); if (!merged) continue;
    const mat = list[0].material.clone(); mat.color?.set(1, 1, 1); mat.vertexColors = true; mat.needsUpdate = true;
    mat.clippingPlanes = list[0].material.clippingPlanes;   // clone() copies the planes; keep the live cut, or eye level stays cut at 11 ft
    const mesh = new THREE.Mesh(merged, mat); mesh.castShadow = list.some(o => o.castShadow); mesh.receiveShadow = list.some(o => o.receiveShadow); mesh.renderOrder = list[0].renderOrder;
    into.add(mesh); list.forEach(o => o.removeFromParent());
  }
}

// the spa dam in world feet: an L of tile wrapping the spa's two open sides, its outer corner swept round (R 1.6 ft)
function spaDam(dam, clip) {
  const w = 0.8, R = 1.6, X0 = dam.min.x, X1 = dam.max.x, Y0 = -dam.max.z, Y1 = -dam.min.z, cx = X0 + R, cy = Y0 + R;
  const sh = new THREE.Shape(); sh.moveTo(X1, Y0); sh.lineTo(cx, Y0); sh.absarc(cx, cy, R, -Math.PI / 2, -Math.PI, true);
  sh.lineTo(X0, Y1); sh.lineTo(X0 + w, Y1); sh.lineTo(X0 + w, cy); sh.absarc(cx, cy, R - w, Math.PI, Math.PI * 1.5, false);
  sh.lineTo(X1, Y0 + w); sh.closePath();
  const top = dam.max.y, bot = dam.min.y, geo = new THREE.ExtrudeGeometry(sh, { depth: top - bot, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 28 });
  geo.rotateX(-Math.PI / 2); geo.translate(0, bot, 0);
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d'), r = rand(77);
  c.fillStyle = '#4b4743'; c.fillRect(0, 0, 256, 256);                      // 3 x 6 in tile, dark taupe-grey, thin grout
  for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) { const xx = x * 64 + (y % 2) * 32, t = 0.85 + r() * 0.3;
    c.fillStyle = `rgb(${Math.round(118 * t)},${Math.round(110 * t)},${Math.round(104 * t)})`; c.fillRect(xx + 2, y * 32 + 2, 60, 28);
    c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(xx + 2, y * 32 + 2, 60, 6); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(0.5, 0.5); t.anisotropy = 8;
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, roughness: 0.35, clippingPlanes: [clip] })); m.receiveShadow = true; return m;
}

// the pool's finer points (renderings V8): light caustics on the floor, LED lights, shelf bubblers, umbrella sleeves
function poolExtras(water, dam, clip) {
  const g = new THREE.Group(), cp = { clippingPlanes: [clip] }, wy = water.max.y;
  const X0 = water.min.x, X1 = water.max.x, Z0 = water.min.z, Z1 = water.max.z, xd = dam.isEmpty() ? X1 : dam.min.x, zd = dam.isEmpty() ? Z0 : dam.max.z;
  const ct = causticTex(), cm = new THREE.MeshBasicMaterial({ map: ct, color: '#a8d0e8', transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false, ...cp });
  const planes = [];
  const pl = (xa, xb, za, zb, y) => { const q = new THREE.PlaneGeometry(xb - xa, zb - za); q.rotateX(-Math.PI / 2); q.translate((xa + xb) / 2, y, (za + zb) / 2);
    const P = q.attributes.position, uv = q.attributes.uv; for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i) / 2.2, P.getZ(i) / 2.2); planes.push(q); };
  pl(X0 + 0.05, X1 - 0.05, Z0 + 0.05, Z1 - 0.05, wy - 0.07);                   // just under the surface: reads as light on the floor
  const cmesh = new THREE.Mesh(mergeGeometries(planes), cm); cmesh.renderOrder = 1; g.add(cmesh);
  // LED lights: a glowing lens in a stainless ring, with a soft bloom on the wall
  const lens = [], rings = [], bloom = [];
  const light = (x, y, z, nx, nz, big = 1) => {
    const a = Math.atan2(nx, nz), put = (geo, list, off) => { geo.rotateY(a); geo.translate(x + nx * off, y, z + nz * off); list.push(geo); };
    put(new THREE.CircleGeometry(0.3 * big, 28), lens, 0.02); put(new THREE.RingGeometry(0.3 * big, 0.38 * big, 28), rings, 0.021);
    put(new THREE.PlaneGeometry(3.2 * big, 3.2 * big), bloom, 0.015);
  };
  light((X0 + xd) / 2, wy - 1.6, Z1 - 0.02, 0, -1);                           // pool light
  light(X1 - 0.02, wy - 1.5, (Z0 + zd) / 2, -1, 0, 0.8);                      // spa light
  light(X1 - 0.02, wy - 0.45, (zd + Z1) / 2, -1, 0, 0.45);                    // shelf microbrite
  g.add(new THREE.Mesh(mergeGeometries(lens), new THREE.MeshStandardMaterial({ color: '#f2fbff', emissive: '#e8f8ff', emissiveIntensity: 1, roughness: 0.2, ...cp })));
  g.add(new THREE.Mesh(mergeGeometries(rings), new THREE.MeshStandardMaterial({ color: '#c9cdd0', metalness: 0.9, roughness: 0.25, ...cp })));
  const bc = document.createElement('canvas'); bc.width = bc.height = 128; const bx = bc.getContext('2d'), gr = bx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(210,245,255,0.9)'); gr.addColorStop(0.25, 'rgba(150,225,255,0.35)'); gr.addColorStop(1, 'rgba(120,200,255,0)'); bx.fillStyle = gr; bx.fillRect(0, 0, 128, 128);
  const bm = new THREE.Mesh(mergeGeometries(bloom), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(bc), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5, ...cp }));
  bm.renderOrder = 1; g.add(bm);
  // two bubblers on the shelf: a low dome of white water with rings, and two umbrella sleeves flush in the shelf
  const foam = [], sleeves = [];
  const sx = (xd + X1) / 2 + 1.2, span = Z1 - zd;
  for (const f of [0.32, 0.68]) {
    const z = zd + span * f, d = new THREE.SphereGeometry(0.36, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2); d.scale(1, 0.32, 1); d.translate(sx, wy, z); foam.push(d);
    for (const [r0, r1] of [[0.45, 0.52], [0.68, 0.73]]) { const rg = new THREE.RingGeometry(r0, r1, 32); rg.rotateX(-Math.PI / 2); rg.translate(sx, wy + 0.015, z); foam.push(rg); }
    const sl = new THREE.RingGeometry(0.07, 0.13, 20); sl.rotateX(-Math.PI / 2); sl.translate(sx - 2.6, wy - 0.66, z); sleeves.push(sl);
  }
  const fm = new THREE.Mesh(mergeGeometries(foam.map(q => q.index ? q.toNonIndexed() : q)), new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.7, roughness: 0.3, depthWrite: false, ...cp }));
  fm.renderOrder = 3; g.add(fm);
  g.add(new THREE.Mesh(mergeGeometries(sleeves), new THREE.MeshStandardMaterial({ color: '#b7bcc0', metalness: 0.8, roughness: 0.3, ...cp })));
  return g;
}

// caustic light network: bright thin cells (distance between the two nearest of scattered points), tileable
function causticTex() {
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d'), img = c.createImageData(S, S), r = rand(2468), pts = [];
  for (let i = 0; i < 26; i++) pts.push([r() * S, r() * S]);
  const all = []; for (const [x, y] of pts) for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) all.push([x + dx, y + dy]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const w = 2 * Math.PI / S, X = x + 7 * Math.sin(w * 3 * y + 1) + 4 * Math.sin(w * 7 * y), Y = y + 7 * Math.sin(w * 3 * x + 2) + 4 * Math.sin(w * 8 * x + 1);   // bent, so it reads as light rather than tiles
    let d1 = 1e9, d2 = 1e9; for (const [px, py] of all) { const d = (px - X) ** 2 + (py - Y) ** 2; if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    const e = Math.sqrt(d2) - Math.sqrt(d1), v = Math.max(0, 1 - e / 9) ** 2.6, i = 4 * (y * S + x);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.round(255 * v); img.data[i + 3] = 255;
  }
  c.putImageData(img, 0, 0); c.filter = 'blur(2px)'; c.drawImage(cv, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// leafy canopy texture: small overlapping leaves in mixed greens with sun-catching highlights, 3 ft tile
function leafTex() {
  const S = 512, cv = document.createElement('canvas'), bv = document.createElement('canvas'); cv.width = cv.height = bv.width = bv.height = S;
  const c = cv.getContext('2d'), b = bv.getContext('2d'), r = rand(9090);
  c.fillStyle = '#1f3a1c'; c.fillRect(0, 0, S, S); b.fillStyle = '#101010'; b.fillRect(0, 0, S, S);
  const greens = ['#2f5a2a', '#3a6b31', '#467a37', '#2a4f26', '#557f3c', '#6a9446', '#3f6e34', '#80a752'];
  for (let i = 0; i < 2600; i++) {
    const x = r() * S, y = r() * S, L = 9 + r() * 13, a = r() * Math.PI * 2, d = i / 2600;
    for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
      c.save(); c.translate(x + dx, y + dy); c.rotate(a);
      c.fillStyle = greens[Math.min(greens.length - 1, Math.floor(r() * 5 + d * 3))];
      c.beginPath(); c.ellipse(0, 0, L, L * 0.62, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(20,40,18,0.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-L, 0); c.lineTo(L, 0); c.stroke();
      c.restore();
      b.save(); b.translate(x + dx, y + dy); b.rotate(a); const gv = 90 + Math.floor(d * 160); b.fillStyle = `rgb(${gv},${gv},${gv})`;
      b.beginPath(); b.ellipse(0, 0, L, L * 0.62, 0, 0, Math.PI * 2); b.fill(); b.restore();
    }
  }
  const mk = (cnv, srgb) => { const t = new THREE.CanvasTexture(cnv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: mk(cv, true), bump: mk(bv, false) };
}

// one instance of each yard texture, so the pool and front yards' materials match and share their draws
const yardTex = new Map(), sharedTex = (k, make) => yardTex.get(k) || yardTex.set(k, make()).get(k);

// the yard round the pool in world feet (landscaper's plan, 17 Dec 2026)
function poolLandscape(clip) {
  const g = new THREE.Group(), cp = { clippingPlanes: [clip] }, r = rand(1717);
  // owner, 19 Dec 2026: the fences now stand on the true lot lines (frontLandscape), ~4 ft further out to the left and back.
  // The beds move out with them and keep their depth; the steps keep hugging the pool, with plain turf between. Behind the
  // game room the turf runs on to the fence that closes off the rear-right yard (landscaper's plan)
  const XL = -5.0, XR = 30.95, ZB = -89.52, ZH = -56.6;           // fences' inner faces, the game room's side, the veranda's edge
  const XD = 45.85, ZG = -75.7;                                    // the fence dividing off the rear-right yard, the game room's back
  const PX0 = 5, PX1 = 26.2, PZ0 = -77, PZ1 = -60.8;               // the pool's shell, coping included
  const BX = 22.4, BZ = ZB + 4.1, LX = XL + 5, LZ = -62.4, RB = -81.6;   // the bed: back run to x BX, out to z BZ; left run to x LX, down to z LZ; the steps from z RB
  const TY = 0.112, MY = 0.15;
  const add = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; g.add(m); return m; };
  const flat = (rects, y, tile) => { const pos = [], uv = [], nor = [];
    for (const [x0, z0, x1, z1] of rects) for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]]) { pos.push(x, y, z); uv.push(x / tile, -z / tile); nor.push(0, 1, 0); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    q.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return q; };
  // artificial turf everywhere but the pool and the bed
  const tt = sharedTex('turf', turfTex);
  add(flat([[BX, ZB, XD, BZ], [LX, BZ, XR, PZ0], [XR, BZ, XD, ZG], [PX1, PZ0, XR, PZ1], [LX, PZ0, PX0, PZ1], [XL, LZ, LX, PZ1], [XL, PZ1, XR, ZH]], TY, 4),
    new THREE.MeshStandardMaterial({ map: tt, bumpMap: tt, bumpScale: 1.5, roughness: 0.92, ...cp }), false);
  // the bed: shredded hardwood mulch with a steel edge where it meets the turf
  add(flat([[XL, ZB, BX, BZ], [XL, BZ, LX, LZ]], MY, 4), new THREE.MeshStandardMaterial({ map: sharedTex('mulch', mulchTex), roughness: 1, ...cp }), false);
  const metal = [], edge = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), b = new THREE.BoxGeometry(L + 0.02, 0.1, 0.025);
    b.rotateY(-Math.atan2(z1 - z0, x1 - x0)); b.translate((x0 + x1) / 2, 0.13, (z0 + z1) / 2); metal.push(b); };
  edge(BX, ZB, BX, BZ); edge(BX, BZ, LX, BZ); edge(LX, BZ, LX, LZ); edge(LX, LZ, XL, LZ);

  // ── the steps: 24 in squares on the diagonal, ~3 in of turf between, one lattice for all three runs, cut at the edges ──
  const M = 0.25, H = 20.6 / 13, X0 = 28.575, Z0 = -79.3, HD = Math.SQRT2;   // lattice step H (rows land on each run's centre line)
  // owner, 24 Dec 2026: and on down the left side yard, wall to fence, from the pool to the pool equipment's gravel (z -33.2)
  const SX = -0.76, SZ = -40.47, SE = -33.2 - M;                   // clear of the veranda's wall, where the wall steps back, the end
  const runs = [[LX + M, RB + M, XR - M, PZ0 - M], [PX1 + M, PZ0 - M, XR - M, PZ1 + M], [SX, PZ1 + M, XR - M, ZH - M], [XL, PZ1 + M, SX, SZ], [XL, SZ, -0.05 - M, SE]];
  const seams = [PZ0 - M, PZ1 + M, SZ], seamAt = (A, B) => seams.some(z => Math.abs(A[1] - z) < 1e-6 && Math.abs(B[1] - z) < 1e-6 && !(z === PZ1 + M && Math.max(A[0], B[0]) < SX + 1e-6) && !(z === SZ && Math.max(A[0], B[0]) > SX + 1e-6))
    || Math.abs(A[0] - SX) < 1e-6 && Math.abs(B[0] - SX) < 1e-6 && Math.max(A[1], B[1]) < ZH - M + 1e-6;
  const clipRect = (poly, [x0, z0, x1, z1]) => { let P = poly;
    for (const [k, v, s] of [[0, x0, 1], [0, x1, -1], [1, z0, 1], [1, z1, -1]]) { const out = [];
      for (let i = 0; i < P.length; i++) { const A = P[i], B = P[(i + 1) % P.length], ia = (A[k] - v) * s >= 0, ib = (B[k] - v) * s >= 0;
        if (ia) out.push(A); if (ia !== ib) { const t = (v - A[k]) / (B[k] - A[k]); out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); } }
      P = out; if (P.length < 3) return []; }
    return P; };
  const area2 = P => { let s = 0; for (let i = 0; i < P.length; i++) { const A = P[i], B = P[(i + 1) % P.length]; s += A[0] * B[1] - B[0] * A[1]; } return s; };
  const TOP = 0.165, E = 0.03, BOT = 0.09;
  const sp = [], sn = [], su = [], sc = [], pv = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fnm = new THREE.Vector3();
  const tri = (a, b, c, out, col) => {                            // one triangle, wound to face `out`
    e1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); e2.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]); fnm.crossVectors(e1, e2);
    if (fnm.dot(pv.set(...out)) < 0) [b, c] = [c, b]; fnm.normalize(); if (fnm.dot(pv) < 0) fnm.negate();
    for (const p of [a, b, c]) { sp.push(...p); sn.push(fnm.x, fnm.y, fnm.z); su.push(p[0] / 3, -p[2] / 3); sc.push(...col); } };
  for (let a = Math.floor((XL - X0) / H) - 1; a <= Math.ceil((XR - X0) / H) + 1; a++)
    for (let b = Math.floor((RB - Z0) / H) - 1; b <= Math.ceil((SE - Z0) / H) + 1; b++) {
      if ((a + b) & 1) continue;
      const cx = X0 + a * H, cz = Z0 + b * H, d = HD;              // half-diagonal of a 2 ft square
      const dia = [[cx + d, cz], [cx, cz + d], [cx - d, cz], [cx, cz - d]];
      const k = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453, f = 0.9 + 0.13 * (k - Math.floor(k));   // each stone's own tone
      const warm = [f * 1.0, f * 0.985, f * 0.955];
      for (const rc of runs) {
        let P = clipRect(dia, rc); if (P.length < 3) continue;
        if (Math.abs(area2(P)) / 2 < 0.12) continue;               // no slivers
        if (area2(P) > 0) P = P.reverse();                         // wound so its top faces up
        const n = P.length, ofs = [], nrm = [];
        for (let i = 0; i < n; i++) { const A = P[i], B = P[(i + 1) % n], dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz) || 1;
          nrm.push([dz / L, -dx / L]); ofs.push(seamAt(A, B) ? 0 : E); }
        const inner = P.map((_, i) => {                            // inset corner: the offset lines of edges i-1 and i
          const j = (i + n - 1) % n, A = P[j], B = P[i], C = P[(i + 1) % n];
          const p1 = [A[0] + nrm[j][0] * ofs[j], A[1] + nrm[j][1] * ofs[j]], d1 = [B[0] - A[0], B[1] - A[1]];
          const p2 = [B[0] + nrm[i][0] * ofs[i], B[1] + nrm[i][1] * ofs[i]], d2 = [C[0] - B[0], C[1] - B[1]];
          const den = d1[0] * d2[1] - d1[1] * d2[0]; if (Math.abs(den) < 1e-9) return p2;
          const t = ((p2[0] - p1[0]) * d2[1] - (p2[1] - p1[1]) * d2[0]) / den; return [p1[0] + d1[0] * t, p1[1] + d1[1] * t]; });
        for (let i = 1; i < n - 1; i++) tri([inner[0][0], TOP, inner[0][1]], [inner[i][0], TOP, inner[i][1]], [inner[i + 1][0], TOP, inner[i + 1][1]], [0, 1, 0], warm);
        for (let i = 0; i < n; i++) { const i2 = (i + 1) % n, o = [-nrm[i][0], 0, -nrm[i][1]], A = P[i], B = P[i2], a2 = inner[i], b2 = inner[i2];
          const ch = [o[0] * 0.7, 0.7, o[2] * 0.7], sd = warm.map(x => x * 0.78);
          tri([A[0], TOP - E, A[1]], [B[0], TOP - E, B[1]], [b2[0], TOP, b2[1]], ch, warm); tri([A[0], TOP - E, A[1]], [b2[0], TOP, b2[1]], [a2[0], TOP, a2[1]], ch, warm);
          tri([A[0], BOT, A[1]], [B[0], BOT, B[1]], [B[0], TOP - E, B[1]], o, sd); tri([A[0], BOT, A[1]], [B[0], TOP - E, B[1]], [A[0], TOP - E, A[1]], o, sd); }
      }
    }
  { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(sn, 3));
    q.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2)); q.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
    const st = sharedTex('step', stepStoneTex); add(q, new THREE.MeshStandardMaterial({ map: st, bumpMap: st, bumpScale: 0.6, vertexColors: true, roughness: 0.82, ...cp })); }

  // ── planting ──
  const lt = sharedTex('leaf', leafTex), lumpy = (cx, cy, cz, RX, RY, RZ, amp, seed) => {
    const s = new THREE.SphereGeometry(1, 36, 26), P = s.attributes.position, U = s.attributes.uv;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      const d = 1 + amp * (Math.sin(x * 5.1 + seed + y * 2.3) * 0.5 + Math.sin(z * 4.3 - y * 3.7 + seed * 2) * 0.5 + Math.sin((x + z) * 7.7 + y * 6.1 + seed) * 0.3);
      P.setXYZ(i, cx + x * RX * d, cy + y * RY * d, cz + z * RZ * d); U.setXY(i, U.getX(i) * RX * 6.3 / 2 + seed, U.getY(i) * RY * 3.1 / 2); }
    s.computeVertexNormals(); return s.toNonIndexed(); };
  const q0 = new THREE.Vector3(0, 0, 1), qd = new THREE.Vector3(), qq = new THREE.Quaternion();
  const sprayOn = (list, cx, cy, cz, RX, RY, RZ, n, s0, s1, ylo = -1) => {   // leaf sprays over a head, facing out
    for (let k = 0; k < n; k++) { let u = r() * 2 - 1; if (u < ylo) u = ylo + r() * 0.2; const th = r() * Math.PI * 2, w = Math.sqrt(1 - u * u);
      qd.set(Math.cos(th) * w, u, Math.sin(th) * w); const sz = s0 + r() * (s1 - s0), q = new THREE.PlaneGeometry(sz, sz);
      q.rotateZ(r() * Math.PI * 2); qq.setFromUnitVectors(q0, qd.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.7)).normalize()); q.applyQuaternion(qq);
      const e = 0.94 + r() * 0.16; q.translate(cx + qd.x * RX * e, cy + qd.y * RY * e, cz + qd.z * RZ * e); list.push(q.toNonIndexed()); } };
  // tree-form holly (30 gal): a clear trunk to ~4'-6", one dense, rounded head
  const hc = [], hs = [], bark = [];
  const hollies = [];                                              // an L, 1.95 ft off the fences: five along the back, four down the left
  for (let k = 0; k < 5; k++) hollies.push([XL + 1.8 + (19.4 - XL - 1.8) * k / 4, ZB + 1.95]);
  for (let k = 1; k < 5; k++) hollies.push([XL + 1.95, ZB + 1.95 + (-64.95 - ZB - 1.95) * k / 4]);
  hollies.forEach(([x, z], i) => {
    const s = 0.94 + r() * 0.12, RX = 1.8 * s, RY = 1.85 * s, RZ = 1.8 * s, top = 4.5 + (r() - 0.5) * 0.3, cy = top + RY * 0.82;
    const lean = (r() - 0.5) * 0.12, tx = x + lean;
    hc.push(lumpy(tx, cy, z, RX, RY, RZ, 0.07, i * 3.1));
    sprayOn(hs, tx, cy, z, RX, RY, RZ, 700, 0.45, 0.75, -0.8);
    const tr = new THREE.CylinderGeometry(0.11, 0.17, top + 0.9, 12, 5), TP = tr.attributes.position;
    for (let k = 0; k < TP.count; k++) { const yy = TP.getY(k) + (top + 0.9) / 2, fl = Math.max(0, 1 - yy / 0.5); TP.setX(k, TP.getX(k) * (1 + fl * 0.55) + lean * yy / top); TP.setZ(k, TP.getZ(k) * (1 + fl * 0.55)); }
    tr.translate(x, MY + (top + 0.9) / 2 - 0.05, z); bark.push(tr.toNonIndexed());
    for (let b = 0; b < 3; b++) { const a = b * 2.1 + r(), p0 = new THREE.Vector3(tx, top + 0.3, z), p2 = new THREE.Vector3(tx + Math.cos(a) * RX * 0.5, cy + 0.2, z + Math.sin(a) * RZ * 0.5);
      bark.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p0, new THREE.Vector3((p0.x + p2.x) / 2, p0.y + 0.7, (p0.z + p2.z) / 2), p2), 6, 0.05, 5, false).toNonIndexed()); }
  });
  add(mergeGeometries(hc), new THREE.MeshStandardMaterial({ map: lt.map, bumpMap: lt.bump, bumpScale: 3, color: '#4a6448', roughness: 0.55, ...cp }));
  add(mergeGeometries(hs), new THREE.MeshStandardMaterial({ map: sharedTex('holly', () => sprayTexOf(6161, 'holly')), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.45, ...cp }));
  // Sunshine Ligustrum (3 gal): low golden mounds between the trees
  const lc = [], ls = [];
  const ligs = [...[0, 1, 2, 3].map(k => [(hollies[k][0] + hollies[k + 1][0]) / 2, ZB + 3.15]), [21.3, ZB + 3.15],
    ...[0, 5, 6, 7].map(k => [XL + 3.95, (hollies[k][1] + hollies[k === 0 ? 5 : k + 1][1]) / 2])];
  for (const [x, z] of ligs) {
    const s = 0.9 + r() * 0.2, RX = 0.78 * s, RY = 0.62 * s, cy = MY + RY * 0.8;
    lc.push(lumpy(x, cy, z, RX, RY, RX, 0.08, x + z)); sprayOn(ls, x, cy, z, RX * 0.97, RY * 0.97, RX * 0.97, 420, 0.24, 0.4, -0.3); }
  add(mergeGeometries(lc), new THREE.MeshStandardMaterial({ map: lt.map, bumpMap: lt.bump, bumpScale: 3, color: '#7f7a34', roughness: 0.7, ...cp }));
  add(mergeGeometries(ls), new THREE.MeshStandardMaterial({ map: sprayTexOf(7272, 'ligustrum'), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.7, ...cp }));
  // star jasmine (7 x 3 gal) trained on galvanised wires across the back fence from the hollies to the dividing fence
  const js = [], FZ = ZB + 0.02, J0 = BX + 0.3, J1 = XD - 0.15;
  for (const y of [1.25, 2.5, 3.75, 5.0]) { const w = new THREE.CylinderGeometry(0.012, 0.012, J1 - J0, 5); w.rotateZ(Math.PI / 2); w.translate((J0 + J1) / 2, y, FZ + 0.17); metal.push(w);
    for (let x = J0 + 0.1; x < J1; x += 2.6) { const eb = new THREE.CylinderGeometry(0.02, 0.02, 0.18, 6); eb.rotateX(Math.PI / 2); eb.translate(x, y, FZ + 0.08); metal.push(eb); } }
  for (let p = 0; p < 7; p++) {
    const bx = J0 + (J1 - J0) * (p + 0.5) / 7;
    for (let st = 0; st < 5; st++) { const a = (st / 4 - 0.5) * 1.8 + (r() - 0.5) * 0.3, top = 3.6 + r() * 1.5, p0 = new THREE.Vector3(bx, MY, FZ + 0.34);
      const p2 = new THREE.Vector3(bx + Math.sin(a) * 1.9, top, FZ + 0.19), p1 = new THREE.Vector3(bx + Math.sin(a) * 0.5, top * 0.45, FZ + 0.24);
      bark.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p0, p1, p2), 8, 0.022, 4, false).toNonIndexed()); }
    for (let k = 0; k < 250; k++) {                                // seven plants now spread over 23 ft of fence
      const t = Math.pow(r(), 0.8), y = MY + 0.2 + t * 5.0, half = 0.45 + Math.min(1, t * 1.6) * 1.3, x = bx + (r() * 2 - 1) * half;
      if (x < J0 - 0.2 || x > J1) continue;
      const sz = 0.34 + r() * 0.22, q = new THREE.PlaneGeometry(sz, sz);
      q.rotateZ(r() * Math.PI * 2); q.rotateX((r() - 0.5) * 0.9); q.rotateY((r() - 0.5) * 1.0);
      q.translate(x, y, FZ + 0.16 + r() * 0.26 * (1 - t * 0.5)); js.push(q.toNonIndexed()); }
  }
  add(mergeGeometries(js), new THREE.MeshStandardMaterial({ map: sprayTexOf(8383, 'jasmine'), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.5, ...cp }));
  add(mergeGeometries(bark), new THREE.MeshStandardMaterial({ map: sharedTex('bark', barkTex), roughness: 0.95, ...cp }));
  add(mergeGeometries(metal.map(q => q.index ? q.toNonIndexed() : q)), new THREE.MeshStandardMaterial({ color: '#4f5254', metalness: 0.6, roughness: 0.45, ...cp }));
  return g;
}

// ─── the front yard (owner, 18 Dec 2026: the landscaper's plan, front half) ────────────────────────────────────────────
// World feet: x across the front, z out to the street line at 34.3 ft. The plan sits 0.85 ft to the right of the model,
// so every x read off it is shifted left; then the walk lands on the stoop and both beds meet the house's corners.
function polyArea2(P) { let s = 0; for (let i = 0; i < P.length; i++) { const A = P[i], B = P[(i + 1) % P.length]; s += A[0] * B[1] - B[0] * A[1]; } return s; }
function clipPolyRect(poly, [x0, z0, x1, z1]) {                    // Sutherland-Hodgman against an axis-aligned box
  let P = poly;
  for (const [k, v, s] of [[0, x0, 1], [0, x1, -1], [1, z0, 1], [1, z1, -1]]) { const out = [];
    for (let i = 0; i < P.length; i++) { const A = P[i], B = P[(i + 1) % P.length], ia = (A[k] - v) * s >= 0, ib = (B[k] - v) * s >= 0;
      if (ia) out.push(A); if (ia !== ib) { const t = (v - A[k]) / (B[k] - A[k]); out.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); } }
    P = out; if (P.length < 3) return []; }
  return P;
}
function inPoly(P, x, z) { let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; }
  return c; }
const linRGB = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };   // vertex colours are linear, like material colours

function frontLandscape(clip, site = {}) {
  const g = new THREE.Group(), cp = { clippingPlanes: [clip] }, r = rand(2727);
  // the yard is laid out in the landscaper's plan's own feet (drawn at about 96% across the lot), then fitted to the survey:
  // stretched to the curb in front of the house, and to the right lot line beside the drive (toTrue, below)
  const STREET = 34.27, LOT = -5.35, YL = -0.005, YM = 0.03, YP = 0.03, YB = -0.05, UP = [0, 1, 0];
  const KZ = (35.73 - 0.13) / (STREET - 0.13), KX = (74.65 - 49) / (72.6 - 49);
  const toTrue = (x, z) => [x > 49 && z > -21.801 ? 49 + (x - 49) * KX : x, z > 0.13 ? 0.13 + (z - 0.13) * KZ : z];
  const toPlan = (x, z) => [x > 49 && z > -21.801 ? 49 + (x - 49) / KX : x, z > 0.13 ? 0.13 + (z - 0.13) / KZ : z];
  const tex = { turf: sharedTex('turf', turfTex), mulch: sharedTex('mulch', mulchTex), step: sharedTex('step', stepStoneTex), leaf: sharedTex('leaf', leafTex),
    holly: sharedTex('holly', () => sprayTexOf(6161, 'holly')), bark: sharedTex('bark', barkTex) };
  // made exactly as the pool yard's, so both yards share one draw per material (compactGroup); colour rides on the vertices
  const mat = {
    turf: new THREE.MeshStandardMaterial({ map: tex.turf, bumpMap: tex.turf, bumpScale: 1.5, roughness: 0.92, ...cp }),
    mulch: new THREE.MeshStandardMaterial({ map: tex.mulch, roughness: 1, ...cp }),
    stone: new THREE.MeshStandardMaterial({ map: tex.step, bumpMap: tex.step, bumpScale: 0.6, vertexColors: true, roughness: 0.82, ...cp }),
    hollyBody: new THREE.MeshStandardMaterial({ map: tex.leaf.map, bumpMap: tex.leaf.bump, bumpScale: 3, roughness: 0.55, ...cp }),
    shrubBody: new THREE.MeshStandardMaterial({ map: tex.leaf.map, bumpMap: tex.leaf.bump, bumpScale: 3, roughness: 0.7, ...cp }),
    holly: new THREE.MeshStandardMaterial({ map: tex.holly, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.45, ...cp }),
    bark: new THREE.MeshStandardMaterial({ map: tex.bark, roughness: 0.95, ...cp }),
    metal: new THREE.MeshStandardMaterial({ color: '#4f5254', metalness: 0.6, roughness: 0.45, ...cp }),
    // the two new looks: every new plant on one atlas, and Black Star gravel
    leaf: new THREE.MeshStandardMaterial({ map: foliageAtlas(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.6, vertexColors: true, ...cp }),
    gravel: (() => { const t = gravelTex(); return new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 1.2, roughness: 0.7, vertexColors: true, ...cp }); })(),
    brick: new THREE.MeshStandardMaterial({ name: 'PorchBrick', map: site.brickMap || null, vertexColors: true, roughness: 0.88, ...cp }),   // owner, 24 Dec 2026
    // the lot's cedar fences, in the model's own fence boards (one texture repeat per 6.56 ft, as its fence had)
    fence: new THREE.MeshStandardMaterial({ name: 'FenceCedar', map: site.fenceMap || null, color: site.fenceMap ? '#e8e3dc' : '#b08660', roughness: 0.9, vertexColors: true, ...cp }),
  };
  const B = {}; for (const k of Object.keys(mat)) B[k] = { p: [], n: [], u: [], c: [] };

  // ── geometry helpers: triangles wound to face a given way, filled polygons, chamfered slabs, sprays and ribbons ──
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();
  const tri = (b, a, q, c, out, col, uvs) => {
    e1.set(q[0] - a[0], q[1] - a[1], q[2] - a[2]); e2.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]); fn.crossVectors(e1, e2);
    if (fn.x * out[0] + fn.y * out[1] + fn.z * out[2] < 0) { const t = q; q = c; c = t; fn.negate(); }
    fn.normalize();
    for (const v of [a, q, c]) { const k = typeof col === 'function' ? col(v) : col, uv = uvs(v);
      b.p.push(v[0], v[1], v[2]); b.n.push(fn.x, fn.y, fn.z); b.u.push(uv[0], uv[1]); b.c.push(k[0], k[1], k[2]); }
  };
  const uv3 = v => [v[0] / 3, -v[2] / 3], uv4 = v => [v[0] / 4, -v[2] / 4];
  const earcut = P => THREE.ShapeUtils.triangulateShape(P.map(p => new THREE.Vector2(p[0], p[1])), []);
  const holeOut = (c, h) => { if (!h || c[2] <= h[0] || c[0] >= h[2] || c[3] <= h[1] || c[1] >= h[3]) return [c];   // a cell less a hole
    const o = [], xa = Math.max(c[0], h[0]), xb = Math.min(c[2], h[2]);
    if (c[0] < h[0]) o.push([c[0], c[1], h[0], c[3]]); if (c[2] > h[2]) o.push([h[2], c[1], c[2], c[3]]);
    if (c[1] < h[1]) o.push([xa, c[1], xb, h[1]]); if (c[3] > h[3]) o.push([xa, h[3], xb, c[3]]); return o; };
  const fillH = (b, P, hf, cell, col, uvs, hole) => {               // a polygon cut into cells, so colour (and height, hf) can vary across it
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (let i = Math.floor(x0 / cell); i * cell < x1; i++) for (let j = Math.floor(z0 / cell); j * cell < z1; j++)
      for (const cr of holeOut([i * cell, j * cell, (i + 1) * cell, (j + 1) * cell], hole)) {
        const Q = clipPolyRect(P, cr); if (Q.length < 3 || Math.abs(polyArea2(Q)) < 1e-5) continue;
        const V = Q.map(([x, z]) => [x, hf(x, z), z]);
        for (const [a, q, c] of earcut(Q)) tri(b, V[a], V[q], V[c], UP, col, uvs);
      }
  };
  const fill = (b, P, y, cell, col, uvs) => fillH(b, P, () => y, cell, col, uvs);   // a flat one
  const slab = (b, P0, top, bot, E, col, uvs = uv3) => {           // a slab with a 45 degree tooled edge all round
    let P = P0.filter((p, i) => { const q = P0[(i + 1) % P0.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4; });
    if (P.length < 3 || Math.abs(polyArea2(P)) < 0.02) return; if (polyArea2(P) < 0) P = P.slice().reverse();
    const n = P.length, nr = [], inn = [];
    for (let i = 0; i < n; i++) { const A = P[i], Q = P[(i + 1) % n], dx = Q[0] - A[0], dz = Q[1] - A[1], L = Math.hypot(dx, dz); nr.push([dz / L, -dx / L]); }
    for (let i = 0; i < n; i++) { const j = (i + n - 1) % n, A = P[j], Bq = P[i], C = P[(i + 1) % n];
      const p1 = [A[0] - nr[j][0] * E, A[1] - nr[j][1] * E], d1 = [Bq[0] - A[0], Bq[1] - A[1]];
      const p2 = [Bq[0] - nr[i][0] * E, Bq[1] - nr[i][1] * E], d2 = [C[0] - Bq[0], C[1] - Bq[1]], den = d1[0] * d2[1] - d1[1] * d2[0];
      let q = p2; if (Math.abs(den) > 1e-9) { const t = ((p2[0] - p1[0]) * d2[1] - (p2[1] - p1[1]) * d2[0]) / den; q = [p1[0] + d1[0] * t, p1[1] + d1[1] * t]; }
      if (Math.hypot(q[0] - Bq[0], q[1] - Bq[1]) > 3 * E) q = p2; inn.push(q); }
    const cf = typeof col === 'function' ? col : () => col, side = v => cf(v).map(x => x * 0.8);
    const cc = v => (v[1] < top - E * 0.5 ? cf(v).map(x => x * 0.55) : cf(v));         // the joint reads darker at its root
    for (const [a, q, c] of earcut(inn)) tri(b, [inn[a][0], top, inn[a][1]], [inn[q][0], top, inn[q][1]], [inn[c][0], top, inn[c][1]], UP, cf, uvs);
    for (let i = 0; i < n; i++) { const i2 = (i + 1) % n, o = [nr[i][0], 0, nr[i][1]], A = P[i], Q = P[i2], a2 = inn[i], q2 = inn[i2], ch = [o[0] * 0.7, 0.7, o[2] * 0.7];
      tri(b, [A[0], top - E, A[1]], [Q[0], top - E, Q[1]], [q2[0], top, q2[1]], ch, cc, uvs); tri(b, [A[0], top - E, A[1]], [q2[0], top, q2[1]], [a2[0], top, a2[1]], ch, cc, uvs);
      tri(b, [A[0], bot, A[1]], [Q[0], bot, Q[1]], [Q[0], top - E, Q[1]], o, side, uvs); tri(b, [A[0], bot, A[1]], [Q[0], top - E, Q[1]], [A[0], top - E, A[1]], o, side, uvs); }
  };
  const colorize = (geo, f) => { const q = geo.index ? geo.toNonIndexed() : geo, P = q.attributes.position, a = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { const c = f(P.getX(i), P.getY(i), P.getZ(i)); a[3 * i] = c[0]; a[3 * i + 1] = c[1]; a[3 * i + 2] = c[2]; }
    q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q; };
  const pushGeo = (b, q) => { const P = q.attributes.position, N = q.attributes.normal, U = q.attributes.uv, C = q.attributes.color;
    for (let i = 0; i < P.count; i++) { b.p.push(P.getX(i), P.getY(i), P.getZ(i)); b.n.push(N.getX(i), N.getY(i), N.getZ(i)); b.u.push(U.getX(i), U.getY(i)); b.c.push(C.getX(i), C.getY(i), C.getZ(i)); } };
  const TU = 0.25, PAD = 2 / 1024, tileUV = i => [(i % 4) * TU, 1 - (Math.floor(i / 4) + 1) * TU];
  const nv = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), upv = new THREE.Vector3(0, 1, 0), xv = new THREE.Vector3(1, 0, 0);
  const spray = (b, x, y, z, nx, ny, nz, s, rot, tile, col) => {   // one leaf card facing (nx, ny, nz); tile -1 is a whole texture
    nv.set(nx, ny, nz).normalize(); t1.crossVectors(Math.abs(nv.y) < 0.95 ? upv : xv, nv).normalize(); t2.crossVectors(nv, t1);
    const cr = Math.cos(rot) * s / 2, sr = Math.sin(rot) * s / 2;
    const ax = t1.x * cr + t2.x * sr, ay = t1.y * cr + t2.y * sr, az = t1.z * cr + t2.z * sr, bx = -t1.x * sr + t2.x * cr, by = -t1.y * sr + t2.y * cr, bz = -t1.z * sr + t2.z * cr;
    const [u0, v0] = tile < 0 ? [0, 0] : tileUV(tile), U0 = tile < 0 ? 0 : u0 + PAD, U1 = tile < 0 ? 1 : u0 + TU - PAD, V0 = tile < 0 ? 0 : v0 + PAD, V1 = tile < 0 ? 1 : v0 + TU - PAD;
    const Q = [[x - ax - bx, y - ay - by, z - az - bz, U0, V0], [x + ax - bx, y + ay - by, z + az - bz, U1, V0], [x + ax + bx, y + ay + by, z + az + bz, U1, V1], [x - ax + bx, y - ay + by, z - az + bz, U0, V1]];
    for (const k of [0, 1, 2, 0, 2, 3]) { const q = Q[k]; b.p.push(q[0], q[1], q[2]); b.n.push(nv.x, nv.y, nv.z); b.u.push(q[3], q[4]); b.c.push(col[0], col[1], col[2]); }
  };
  const sprayHead = (b, cx, cy, cz, RX, RY, RZ, n, s0, s1, ylo, tiles, tint, e0 = 0.94) => {   // cards over a head, facing out, shaded underneath and deeper in
    for (let k = 0; k < n; k++) { let u = r() * 2 - 1; if (u < ylo) u = ylo + r() * 0.2; const th = r() * Math.PI * 2, w = Math.sqrt(1 - u * u);
      const dx = Math.cos(th) * w, dz = Math.sin(th) * w, e = e0 + r() * (1.1 - e0), f = (0.7 + 0.3 * (u * 0.5 + 0.5)) * (0.86 + r() * 0.26) * (0.8 + 0.2 * (e - e0) / (1.1 - e0));
      spray(b, cx + dx * RX * e, cy + u * RY * e, cz + dz * RZ * e, dx + (r() - 0.5) * 0.7, u + (r() - 0.5) * 0.7, dz + (r() - 0.5) * 0.7,
        s0 + r() * (s1 - s0), r() * Math.PI * 2, tiles[Math.floor(r() * tiles.length)], [tint[0] * f, tint[1] * f, tint[2] * f]); } };
  const ribbon = (b, pts, hw, tile, cross, col, out) => {          // a card strip along a curve (crossed for plumes); v runs base to tip
    const [u0, v0] = tileUV(tile), n = pts.length, T = [], W1 = [], W2 = [];
    for (let i = 0; i < n; i++) { const t = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), w = new THREE.Vector3().crossVectors(t, out || upv);
      if (w.lengthSq() < 1e-6) w.set(1, 0, 0); w.normalize(); T.push(t); W1.push(w); W2.push(new THREE.Vector3().crossVectors(t, w).normalize()); }
    for (const W of cross ? [W1, W2] : [W1]) for (let i = 0; i < n - 1; i++) {
      const va = v0 + PAD + (TU - 2 * PAD) * i / (n - 1), vb = v0 + PAD + (TU - 2 * PAD) * (i + 1) / (n - 1), ua = u0 + PAD, ub = u0 + TU - PAD, A = pts[i], Q = pts[i + 1], wa = W[i], wb = W[i + 1];
      const q = [[A.x - wa.x * hw, A.y - wa.y * hw, A.z - wa.z * hw, ua, va], [A.x + wa.x * hw, A.y + wa.y * hw, A.z + wa.z * hw, ub, va],
        [Q.x + wb.x * hw, Q.y + wb.y * hw, Q.z + wb.z * hw, ub, vb], [Q.x - wb.x * hw, Q.y - wb.y * hw, Q.z - wb.z * hw, ua, vb]], nm = new THREE.Vector3().crossVectors(wa, T[i]).normalize();
      for (const k of [0, 1, 2, 0, 2, 3]) { b.p.push(q[k][0], q[k][1], q[k][2]); b.n.push(nm.x, nm.y, nm.z); b.u.push(q[k][3], q[k][4]); b.c.push(col[0], col[1], col[2]); } }
  };
  const blob = (b, cx, cy, cz, RX, RY, RZ, amp, seed, col, ws = 22, hs = 15) => {   // a lumpy leafy mass, darker underneath
    const s = new THREE.SphereGeometry(1, ws, hs), P = s.attributes.position, U = s.attributes.uv;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      const d = 1 + amp * (Math.sin(x * 5.1 + seed + y * 2.3) * 0.5 + Math.sin(z * 4.3 - y * 3.7 + seed * 2) * 0.5 + Math.sin((x + z) * 7.7 + y * 6.1 + seed) * 0.3
        + Math.sin(x * 13.1 - z * 11.7 + y * 9.3 + seed * 3) * 0.25);                       // at most 1 + 1.55 amp
      P.setXYZ(i, cx + x * RX * d, cy + y * RY * d, cz + z * RZ * d); U.setXY(i, U.getX(i) * RX * 6.3 / 2 + seed, U.getY(i) * RY * 3.1 / 2); }
    s.computeVertexNormals();
    pushGeo(b, colorize(s, (x, y) => { const f = 0.6 + 0.4 * Math.min(1, Math.max(0, (y - cy + RY) / (2 * RY))); return [col[0] * f, col[1] * f, col[2] * f]; }));
  };
  const taper = (b, pts, rad, r0, r1, col) => {                     // a tapered limb along a smooth curve
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2]))), L = curve.getLength(), seg = Math.max(3, Math.round(L * 1.3));
    const fr = curve.computeFrenetFrames(seg, false), V = [], NN = [], UU = [], us = Math.max(1, Math.round(r0 * 7));
    for (let i = 0; i <= seg; i++) { const t = i / seg, c0 = curve.getPointAt(t), rr = r0 + (r1 - r0) * t, N = fr.normals[i], Bn = fr.binormals[i];
      for (let j = 0; j <= rad; j++) { const a = j / rad * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), nx = N.x * ca + Bn.x * sa, ny = N.y * ca + Bn.y * sa, nz = N.z * ca + Bn.z * sa;
        V.push([c0.x + nx * rr, c0.y + ny * rr, c0.z + nz * rr]); NN.push([nx, ny, nz]); UU.push([j / rad * us, t * L / 5.4]); } }
    const id = (i, j) => i * (rad + 1) + j, A = V[id(0, 0)], Bq = V[id(1, 0)], C = V[id(1, 1)];
    e1.set(Bq[0] - A[0], Bq[1] - A[1], Bq[2] - A[2]); e2.set(C[0] - A[0], C[1] - A[1], C[2] - A[2]); fn.crossVectors(e1, e2);
    const flip = fn.x * NN[0][0] + fn.y * NN[0][1] + fn.z * NN[0][2] < 0;
    for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++)
      for (const [ii, jj] of flip ? [[i, j], [i + 1, j + 1], [i + 1, j], [i, j], [i, j + 1], [i + 1, j + 1]] : [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) {
        const k = id(ii, jj); b.p.push(V[k][0], V[k][1], V[k][2]); b.n.push(NN[k][0], NN[k][1], NN[k][2]); b.u.push(UU[k][0], UU[k][1]); b.c.push(col[0], col[1], col[2]); }
  };

  // ── the layout, read off the plan ──
  // the walk: 4 ft wide, off a landing in front of the stoop, an S to the right, then straight out to two pot pads
  const cl = [], bez = (t, a, b2, c, d) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b2 + 3 * (1 - t) * t * t * c + t ** 3 * d;
  for (let i = 0; i <= 11; i++) cl.push([20.3, 3.0 + 0.5 * i]);
  for (let i = 1; i <= 56; i++) { const t = i / 56; cl.push([bez(t, 20.3, 20.3, 26.5, 26.5), bez(t, 8.5, 14.5, 15.0, 21.0)]); }
  for (let i = 1; i <= 18; i++) cl.push([26.5, 21.0 + 9.3 * i / 18]);
  const eA = [], eB = [], arc = [0];                                // the walk's west and east edges
  cl.forEach((p, i) => { const a = cl[Math.max(0, i - 1)], c = cl[Math.min(cl.length - 1, i + 1)], dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz);
    eA.push([p[0] - dz / L * 2, p[1] + dx / L * 2]); eB.push([p[0] + dz / L * 2, p[1] - dx / L * 2]);
    if (i) arc.push(arc[i - 1] + Math.hypot(p[0] - cl[i - 1][0], p[1] - cl[i - 1][1])); });
  // the drive's edge: down the right bed, then the lawn's long curve out to the street (it flares at the apron)
  // ... into the site plan's curb at the street: up the approach's edge and round its R 5'-9" flare into the straight curb
  const FLARE = [[60.1, 28.0], [59.95, 30.0], [59.45, 31.9], [58.54, 33.53], [57.35, 34.62], [55.93, 35.36], [54.68, 35.67], [53.82, 35.73]].map(([x, z]) => toPlan(x, z));
  const dw = new THREE.CatmullRomCurve3([[48.9, 0], [49.2, 2.0], [49.55, 3.0], [49.95, 4.4], [50.55, 5.8], [51.58, 8.24], [53.08, 11.24], [54.95, 14.98], [56.83, 18.35],
    [58.33, 21.72], [58.89, 25.09], ...FLARE].map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal')
    .getSpacedPoints(200).map(v => [v.x, v.z]);
  const zAt = z => { for (let i = 0; i < dw.length - 1; i++) { const [x0, z0] = dw[i], [x1, z1] = dw[i + 1]; if ((z0 - z) * (z1 - z) <= 0 && z1 !== z0) return [x0 + (x1 - x0) * (z - z0) / (z1 - z0), z]; } return dw[dw.length - 1]; };
  const dwPart = (za, zb) => [zAt(za), ...dw.filter(p => p[1] > za + 1e-3 && p[1] < zb - 1e-3), zAt(zb)];
  const corner = []; for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 * i / 8; corner.push([1.7 - 1.7 * Math.cos(a), 4.3 + 1.7 * Math.sin(a)]); }   // the left bed's round front corner
  const ell = []; for (let i = 0; i <= 64; i++) { const a = Math.PI * i / 64; ell.push([35.01 - 10.2 * Math.cos(a), 5.8 + 6.37 * Math.sin(a)]); }   // the half-moon bed
  const iA6 = cl.findIndex(p => p[1] >= 6.0 - 1e-6), iB6 = iA6;
  const lawnW = [[LOT, -1.0], [-0.05, -1.0], [-0.05, 0.13], [0, 0.13], ...corner, ...eA.slice(iA6), [22.6, 30.3], [22.6, STREET], [LOT, STREET]];   // round to the side gate
  const lawnE = [[22.3, 5.8], ...ell, ...dwPart(5.8, STREET), [30.4, STREET], [30.4, 30.3], ...eB.slice(iB6).reverse()];
  const bedL = [[0, 0.14], [17.16, 0.14], [17.16, 3.0], [18.3, 3.0], [18.3, 6.0], ...corner.slice().reverse()];
  const bedR = [[22.85, 0.13], [26.35, 0.13], [26.35, -2.2], [40.85, -2.2], [40.85, -6.05], [48.9, -6.05], ...dwPart(0, 3.0), [40.65, 3.0], [40.65, 0.45], [28.15, 0.45], [28.15, 3.0], [22.85, 3.0]];
  const gravL = [[22.3, 3.0], [28.15, 3.0], [28.15, 5.8], [22.3, 5.8]], gravR = [[40.65, 3.0], ...dwPart(3.0, 5.8), [40.65, 5.8]];
  const panel = [[28.15, 0.45], [40.65, 0.45], [40.65, 5.8], [28.15, 5.8]];
  // the gravel strip (the site plan's old drive, out to the right lot line), its round end clear of the approach
  const SC = 14.77, strip = [[67.2, -21.8], [72.6, -21.8], [72.6, SC]]; for (let i = 0; i <= 16; i++) { const a = Math.PI * i / 16; strip.push([69.9 + 2.7 * Math.cos(a), SC + 2.7 * Math.sin(a)]); }
  // the approach (site plan): concrete from the drive down to its lip at the gutter - an R 130.7 ft curve into the cul-de-sac -
  // 3 ft deep; the drive's slabs stop at its top edge, which meets the curb's back at Q. Worked in true feet.
  const LIP = [149.8, 127.2, 130.7], RIN = LIP[2] + 3, dC = ([x, z]) => Math.hypot(x - LIP[0], z - LIP[1]);
  const dwT = dw.map(([x, z]) => toTrue(x, z)), iQ = dwT.findIndex(p => dC(p) < RIN);
  const Q = (() => { const A = dwT[iQ - 1], Bq = dwT[iQ], a = dC(A) - RIN, b = dC(Bq) - RIN, t = a / (a - b); return [A[0] + (Bq[0] - A[0]) * t, A[1] + (Bq[1] - A[1]) * t]; })();
  const angOn = (R, x) => Math.atan2(-Math.sqrt(R * R - (x - LIP[0]) ** 2), x - LIP[0]);       // where a lip-centred circle meets the line x
  const arcPts = (R, t0, t1, n) => Array.from({ length: n + 1 }, (_, i) => { const t = t0 + (t1 - t0) * i / n; return [LIP[0] + R * Math.cos(t), LIP[1] + R * Math.sin(t)]; });
  const inner = arcPts(RIN, angOn(RIN, 74.65), Math.atan2(Q[1] - LIP[1], Q[0] - LIP[0]), 16);   // from the right lot line round to Q
  const innerP = inner.map(([x, z]) => toPlan(x, z)), zQp = innerP[innerP.length - 1][1];
  // (-21.802: the porte-cochere's slab keeps its true width; the stretch beside the drive starts at its front, -21.8)
  const drive = [[47.9, -38.9], [69.3, -38.9], [69.3, -21.802], [67.2, -21.8], ...strip.slice(3).reverse(), ...innerP, ...dwPart(0, zQp).reverse().slice(1), [48.9, -21.0], [47.9, -21.0]];
  // planting, as drawn
  const yews = [...[5.6, 7.6, 9.6, 11.6, 13.6].map(x => [x, 1.87]), ...[27.65, 29.57, 31.48, 33.4, 35.32, 37.23, 39.15].map(x => [x, -1.0])];
  const yaupons = [...[4.13, 6.64, 9.19, 11.7, 14.13, 16.57].map(x => [x, 4.57]), ...[27.06, 29.68, 32.3, 34.92, 37.54, 40.16, 42.78].map(x => [x, 7.12])];
  const hollies = [[2.25, 3.0], [44.45, -3.93]], ferns = [[42.6, -1.5], [47.09, -1.6], [44.95, -0.45]];
  const pots = [[15.55, 1.5, YM], [24.75, 1.5, YM], [23.55, 32.3, YP], [29.45, 32.3, YP]];
  const ao = [...yews.map(([x, z]) => [x, z, 0.85, 0.4]), ...yaupons.map(([x, z]) => [x, z, 0.9, 0.38]), ...hollies.map(([x, z]) => [x, z, 1.5, 0.42]),
    ...ferns.map(([x, z]) => [x, z, 1.0, 0.3]), ...pots.map(([x, z]) => [x, z, 0.95, 0.35])];
  const aoAt = (x, z) => { let s = 1; for (const [px, pz, pr, k] of ao) { const d = Math.hypot(x - px, z - pz) / (pr * 1.35); if (d < 1) s -= k * (1 - d) ** 1.4; } return Math.max(0.5, s); };

  // owner, 19 Dec 2026: the two existing trees in the lawn either side of the walk taken out, and their shade on the
  // ground with them. Their leaves were the first 170,924 draws from the yard's random stream; skipping those keeps
  // everything planted after them exactly as it was
  for (let k = 0; k < 170924; k++) r();

  // ── ground: sod, mulched beds, gravel, the stepping-stone panel ──
  const sod = v => { const x = v[0], z = v[2], n = Math.sin(x * 0.31 + z * 0.17) * 0.5 + Math.sin(x * 0.13 - z * 0.29 + 1.7) * 0.5 + Math.sin((x + z) * 0.71 + 0.4) * 0.25 + Math.sin(x * 1.37 - z * 1.11 + 2.2) * 0.12;
    const f = 0.97 + n * 0.085 + 0.035 * Math.sin(z * Math.PI / 3); return [f * (0.98 + n * 0.03), f, f * 0.94]; };   // soft patches, mowing stripes
  fill(B.turf, lawnW, YL, 1, sod, uv4); fill(B.turf, lawnE, YL, 1, sod, uv4);
  const mulchC = v => { const f = aoAt(v[0], v[2]) * (0.96 + 0.05 * Math.sin(v[0] * 2.1 + v[2] * 1.3)); return [f, f, f]; };
  for (const P of [bedL, bedR, ell]) fill(B.mulch, P, YM, 0.5, mulchC, uv4);
  const gravC = v => { const f = 0.95 + 0.06 * Math.sin(v[0] * 0.8 - v[2] * 1.7); return [f, f, f]; };
  for (const P of [gravL, gravR, strip]) fill(B.gravel, P, YM, 1.5, gravC, uv3);
  // 24 in steps on the diagonal in turf under the middle windows (the pool yard's lattice), each stone its own tone
  fill(B.turf, panel, 0.0, 2, [1, 1, 1], uv4);
  { const H = 20.6 / 13, X0 = 34.4, Z0 = 3.125, rc = [28.4, 0.7, 40.4, 5.55], d = Math.SQRT2;
    for (let a = -6; a <= 6; a++) for (let bb = -3; bb <= 3; bb++) { if ((a + bb) & 1) continue;
      const cx = X0 + a * H, cz = Z0 + bb * H, P = clipPolyRect([[cx + d, cz], [cx, cz + d], [cx - d, cz], [cx, cz - d]], rc);
      if (P.length < 3 || Math.abs(polyArea2(P)) / 2 < 0.12) continue;
      const k = Math.sin(a * 12.9898 + bb * 78.233) * 43758.5453, f = 0.9 + 0.13 * (k - Math.floor(k));
      slab(B.stone, P, 0.05, -0.03, 0.025, [f, f * 0.985, f * 0.955]); } }
  // steel edging wherever bed, gravel or turf meets the sod or each other (paving needs none)
  const edgeRun = pts => { for (let i = 0; i < pts.length - 1; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], L = Math.hypot(x1 - x0, z1 - z0); if (L < 1e-3) continue;
    const bx = new THREE.BoxGeometry(L + 0.02, 0.1, 0.025); bx.rotateY(-Math.atan2(z1 - z0, x1 - x0)); bx.translate((x0 + x1) / 2, 0.015, (z0 + z1) / 2); pushGeo(B.metal, colorize(bx, () => [1, 1, 1])); } };
  edgeRun([[0, 0.14], ...corner, [18.3, 6.0]]); edgeRun([[22.3, 5.8], zAt(5.8)]); edgeRun(ell);
  edgeRun([[28.15, 5.8], [28.15, 0.45], [40.65, 0.45], [40.65, 5.8]]); edgeRun([[22.85, 3.0], [28.15, 3.0]]); edgeRun([[40.65, 3.0], zAt(3.0)]); edgeRun([[72.6, -21.8], [72.6, SC]]);

  // ── paving: the landing, the walk in tooled panels, the pads at the street, and the drive with its apron ──
  const concrete = (k, dim = 1) => () => { const f = (0.93 + 0.05 * Math.sin(k * 7.13 + 1.1)) * dim; return [0.87 * f, 0.86 * f, 0.83 * f]; };
  // owner, 24 Dec 2026 (presentation p.4): a brick porch, herringbone inside a soldier course, and the walk accented in the
  // same brick: a soldier course down each side and a band across at every joint
  const PT = 0.062, WB = 8 / 36, LB = 8 / 12, WW = 1.12; let nb = 0;          // the porch's top; a brick with its joint, across and along
  const layBrick = (C, y, f = 1) => { const t = f * (0.78 + 0.1 * ((nb * 0.618) % 1)), uv = porchBrick(nb++), V = C.map(([x, z]) => [x, y, z]);
    for (const q of [[0, 1, 2], [0, 2, 3]]) { const s = V[q[0]], m = (v, k) => uv[V.indexOf(v)]; tri(B.brick, V[q[0]], V[q[1]], V[q[2]], UP, [t, t, t], v => m(v)); } };
  const soldiers = (x0, z0, dx, dz, L, ix, iz) => { const n = Math.round(L / WB), w = L / n; for (let k = 0; k < n; k++) { const a = [x0 + dx * k * w, z0 + dz * k * w], b = [a[0] + dx * w, a[1] + dz * w];   // laid with their heads to the edge
    layBrick([b, a, [a[0] + ix * LB, a[1] + iz * LB], [b[0] + ix * LB, b[1] + iz * LB]], PT); } };
  // owner, 24 Dec 2026 (photo of the finished pad): the floor of the recess stands a brick above the landing - pairs of whitewashed
  // bricks in basket weave, a header course down each wall and at the door, and a front row with its heads to the step
  { const X0 = 16.9, X1 = 22.84, Z0 = -5.8, Z1 = 0.2, PE = 0.27, M = (X1 - X0) / 10, R = 8, N = (Z1 - Z0 - 2 * M) / R, k = z => WW * (z < 0 ? 0.82 + 0.18 * Math.max(0, 1 + z / 5.8) : 1), run = (a, b, c, d) => layBrick([[a, d], [a, c], [b, c], [b, d]], PE, k((c + d) / 2)), up = (a, b, c, d) => layBrick([[a, c], [b, c], [b, d], [a, d]], PE, k((c + d) / 2));
    const F = 22, w = (X1 - X0) / F; for (let i = 0; i < F; i++) { up(X0 + i * w, X0 + (i + 1) * w, Z1 - M, Z1); up(X0 + i * w, X0 + (i + 1) * w, Z0, Z0 + M); }
    for (let j = 0; j < R; j++) { const za = Z0 + M + j * N, zm = za + N / 2, zb = za + N;
      for (let i = 0; i < 10; i++) { const xa = X0 + i * M, xm = xa + M / 2, xb = xa + M; if (i === 0 || i === 9 || (i + j) & 1) { run(xa, xb, za, zm); run(xa, xb, zm, zb); } else { up(xa, xm, za, zb); up(xm, xb, za, zb); } } }
    for (let i = 0; i < F; i++) { const p = X0 + i * w, q = p + w, uv = porchBrick(i + 3), V = [[p, PT - 0.01, Z1], [q, PT - 0.01, Z1], [q, PE, Z1], [p, PE, Z1]], ue = uv[0][0] + 0.06, U = [[uv[0][0], uv[0][1]], [uv[0][0], uv[1][1]], [ue, uv[1][1]], [ue, uv[0][1]]], t = 0.8 * WW;
      for (const r of [[0, 1, 2], [0, 2, 3]]) tri(B.brick, V[r[0]], V[r[1]], V[r[2]], [0, 0, 1], [t, t, t], v => U[V.indexOf(v)]); } }
  { const X0 = 17.02, X1 = 22.85, Z1 = 3.0, uvB = v => [v[0] * PORCH_UV, -v[2] * PORCH_UV], shadeIn = v => { const f = v[2] < 0 ? 0.8 + 0.2 * Math.max(0, 1 + v[2] / 5.8) : 1; return [f * 0.83, f * 0.83, f * 0.83]; };
    fill(B.brick, [[16.9, 0.0], [22.84, 0.0], [22.84, 0.26], [X1 - LB, 0.26], [X1 - LB, Z1 - LB], [X0 + LB, Z1 - LB], [X0 + LB, 0.26], [16.9, 0.26]], PT, 2, shadeIn, uvB);
    soldiers(X0, Z1, 1, 0, X1 - X0, 0, -1); soldiers(X0, 0.26, 0, 1, Z1 - LB - 0.26, 1, 0); soldiers(X1, 0.26, 0, 1, Z1 - LB - 0.26, -1, 0);
    const edge = (a, b, o) => { const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / WB); for (let k = 0; k < n; k++) { const P = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], p = P(k / n), q = P((k + 1) / n), uv = porchBrick(k + 3), lo = uv[0], hi = uv[1], ue = lo[0] + 0.05;
      const V = [[p[0], YB, p[1]], [q[0], YB, q[1]], [q[0], PT, q[1]], [p[0], PT, p[1]]], U = [[lo[0], lo[1]], [lo[0], hi[1]], [ue, hi[1]], [ue, lo[1]]]; for (const t of [[0, 1, 2], [0, 2, 3]]) tri(B.brick, V[t[0]], V[t[1]], V[t[2]], o, [0.72, 0.72, 0.72], v => U[V.indexOf(v)]); } };
    edge([X0, Z1], [X1, Z1], [0, 0, 1]); edge([X0, 0.26], [X0, Z1], [-1, 0, 0]); edge([X1, 0.26], [X1, Z1], [1, 0, 0]); }
  const walkAt = s => { let i = 1; while (i < arc.length - 1 && arc[i] < s) i++; const t = (s - arc[i - 1]) / (arc[i] - arc[i - 1]), mix = (P, w) => [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t];
    const a = mix(eA), b = mix(eB); return w => [a[0] + (b[0] - a[0]) * w / 4, a[1] + (b[1] - a[1]) * w / 4]; };                       // a point w feet in from the walk's west edge
  { const total = arc[arc.length - 1], nP = Math.max(1, Math.round(total / 4.2)), cuts = [0];
    for (let k = 1; k < nP; k++) { const s = total * k / nP; let best = 0; arc.forEach((a, i) => { if (Math.abs(a - s) < Math.abs(arc[best] - s)) best = i; }); cuts.push(best); }
    cuts.push(cl.length - 1);
    const YW = YP + 0.012, nW = Math.round(total / WB), ds = total / nW, sec = Array.from({ length: nW + 1 }, (_, k) => walkAt(k * ds));
    for (let k = 0; k < nW; k++) { layBrick([sec[k](0), sec[k + 1](0), sec[k + 1](LB), sec[k](LB)].map((p, i, A) => A[[0, 1, 2, 3][i]]), YW); layBrick([sec[k](4), sec[k + 1](4), sec[k + 1](4 - LB), sec[k](4 - LB)], YW); }
    for (const c of cuts.slice(1, -1)) { const a = walkAt(arc[c] - LB / 2), b = walkAt(arc[c] + LB / 2), n = 12, w = (4 - 2 * LB) / n; for (let k = 0; k < n; k++) layBrick([a(LB + k * w), a(LB + (k + 1) * w), b(LB + (k + 1) * w), b(LB + k * w)], YW); }
    for (let k = 0; k < cuts.length - 1; k++) slab(B.stone, eA.slice(cuts[k], cuts[k + 1] + 1).concat(eB.slice(cuts[k], cuts[k + 1] + 1).reverse()), YP, YB, 0.035, concrete(k + 1)); }
  [[22.6, 24.5], [24.5, 28.5], [28.5, 30.4]].forEach(([x0, x1], k) => slab(B.stone, [[x0, 30.3], [x1, 30.3], [x1, STREET], [x0, STREET]], YP, YB, 0.035, concrete(k + 20)));
  { const cells = []; const rowsA = [-38.9, -30.0, -21.802, -21.8, -11.0, -1.0, 9.0, 19.0], colsA = [47.0, 58.05, 70.0, 75.0], rowsB = [19.0, 27.0, STREET + 0.01], colsB = [50.0, 58.05, 65.3, 73.0];
    for (const [rows, cols] of [[rowsA, colsA], [rowsB, colsB]]) for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < cols.length - 1; j++) cells.push([cols[j], rows[i], cols[j + 1], rows[i + 1]]);
    cells.forEach((c, k) => { const P = clipPolyRect(drive, c); if (P.length < 3 || Math.abs(polyArea2(P)) / 2 < 0.3) return;
      slab(B.stone, P, YP, YB, 0.04, concrete(k + 40, c[3] <= -21.0 ? 0.62 : 0.97)); });    // shaded under the porte-cochere's roof
    fill(B.stone, drive.filter(p => p[1] > -21.9), YB + 0.015, 4, [0.78, 0.77, 0.74], uv3); }   // a bed under the slabs, for their tight corners

  // ── planting ──
  // Pringle yew (3 gal): dense upright ovals of narrow dark leaves, against the house
  for (const [x, z] of yews) { const s = 0.92 + r() * 0.16, RX = 0.78 * s, RY = 0.98 * s, cy = YM + RY * 0.96;
    blob(B.shrubBody, x, cy, z, RX * 0.84, RY * 0.86, RX * 0.84, 0.16, x * 3 + z, linRGB('#2c4528'));
    sprayHead(B.leaf, x, cy, z, RX, RY, RX, 460, 0.34, 0.54, -0.55, [0, 1], [0.95, 1, 0.95], 0.8); }
  // dwarf yaupon (3 gal): low round mounds of small olive leaves, in front
  for (const [x, z] of yaupons) { const s = 0.9 + r() * 0.18, RX = 0.86 * s, RY = 0.66 * s, cy = YM + RY * 0.82;
    blob(B.shrubBody, x, cy, z, RX * 0.8, RY * 0.82, RX * 0.8, 0.1, x * 5 - z, linRGB('#56693a'));
    sprayHead(B.leaf, x, cy, z, RX, RY, RX, 520, 0.28, 0.44, -0.6, [2, 3], [1, 1, 1], 0.8); }
  // pyramid holly (15 gal): a 6 ft cone, glossy and spined with a few berries (the pool yard's holly)
  const coneR = h => Math.pow(Math.max(0, 1 - h), 0.85) * Math.min(1, Math.sqrt(h / 0.08));
  for (const [x, z] of hollies) { const Hh = 6.1 + r() * 0.4, R = 1.45, s = new THREE.SphereGeometry(1, 22, 20), P = s.attributes.position, U = s.attributes.uv;
    for (let i = 0; i < P.count; i++) { const px = P.getX(i), py = P.getY(i), pz = P.getZ(i), h = (py + 1) / 2, w = Math.hypot(px, pz) || 1;
      const d = 1 + 0.08 * (Math.sin(px * 5.1 + x + py * 7.3) * 0.5 + Math.sin(pz * 4.3 - py * 9.7 + x * 2) * 0.5 + Math.sin((px + pz) * 7.7 + py * 6.1 + x) * 0.3), rr = R * 0.84 * coneR(h) * d;
      P.setXYZ(i, x + px / w * rr, YM - 0.05 + h * Hh * 0.97, z + pz / w * rr); U.setXY(i, U.getX(i) * R * 3.2 + x, U.getY(i) * Hh / 2); }
    s.computeVertexNormals(); const HC = linRGB('#4a6448');
    pushGeo(B.hollyBody, colorize(s, (px, py) => { const f = 0.6 + 0.4 * Math.min(1, (py - YM) / Hh * 1.4); return [HC[0] * f, HC[1] * f, HC[2] * f]; }));
    for (let k = 0; k < 1000; k++) { let h; do { h = r(); } while (r() > coneR(h)); if (k < 8) h = 0.93 + r() * 0.06;
      const th = r() * Math.PI * 2, rr = R * coneR(h) * (0.95 + r() * 0.15), nx = Math.cos(th), nz = Math.sin(th), f = (0.7 + 0.3 * h) * (0.86 + r() * 0.26);
      spray(B.holly, x + nx * rr, YM + h * Hh, z + nz * rr, nx + (r() - 0.5) * 0.6, 0.9 * R / Hh + (r() - 0.3) * 0.5, nz + (r() - 0.5) * 0.6, 0.42 + r() * 0.24, r() * 6.283, -1, [f, f, f]); } }
  // foxtail fern (3 gal): arching plumes from a low crown
  for (const [cx, cz] of ferns) { const rr = rand(Math.round(cx * 100));
    for (let k = 0; k < 18; k++) { const a = rr() * Math.PI * 2, el = 0.55 + rr() * 0.75, L = 1.1 + rr() * 0.8, ca = Math.cos(a), sa = Math.sin(a), pts = [];
      for (let i = 0; i <= 6; i++) { const t = i / 6, hz = L * t * Math.cos(el) * (1 + 0.25 * t), vy = L * t * Math.sin(el) - 0.3 * L * t * t * Math.cos(el);
        pts.push(new THREE.Vector3(cx + ca * (0.08 + hz), YM + 0.05 + vy, cz + sa * (0.08 + hz))); }
      const f = 0.9 + rr() * 0.2; ribbon(B.leaf, pts, 0.17, k % 2 ? 4 : 5, true, [f, f, f * 0.95]); } }
  // seasonal colour: drifts of white and pink in the colour areas and round the house pots; a low carpet of leaves that
  // falls to the mulch at its edge, with the flowers held over it
  const moundH = (x, z) => 0.3 + 0.07 * Math.sin(x * 2.3 + z * 1.7) + 0.05 * Math.sin(x * 4.1 - z * 3.3 + 1.3);
  const GC = linRGB('#3b6331'), muv = v => [v[0] / 2.2, -v[2] / 2.2];
  const colorBed = (inside, x0, z0, x1, z1, mix) => {
    const st = 0.3, nx = Math.ceil((x1 - x0) / st), nz = Math.ceil((z1 - z0) / st), IN = [], V = [];
    for (let i = 0; i <= nx; i++) { IN.push([]); for (let j = 0; j <= nz; j++) IN[i].push(inside(x0 + i * st, z0 + j * st)); }
    for (let i = 0; i <= nx; i++) { V.push([]); for (let j = 0; j <= nz; j++) { const px = x0 + i * st, pz = z0 + j * st;
      const rim = IN[i][j] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !(IN[i + a]?.[j + b] ?? false));
      V[i].push([px, IN[i][j] ? YM + moundH(px, pz) * (rim ? 0.45 : 1) : YM - 0.08, pz]); } }
    const mc = v => { const f = 0.6 + 0.4 * Math.min(1, Math.max(0, (v[1] - YM) / 0.34)); return [GC[0] * f, GC[1] * f, GC[2] * f]; };
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = V[i][j], b = V[i + 1][j], c = V[i + 1][j + 1], d = V[i][j + 1];
      if (a[1] < YM && b[1] < YM && c[1] < YM && d[1] < YM) continue;
      tri(B.shrubBody, a, b, c, UP, mc, muv); tri(B.shrubBody, a, c, d, UP, mc, muv); }
    for (let x = x0; x <= x1; x += 0.45) for (let z = z0; z <= z1; z += 0.45) { const px = x + (r() - 0.5) * 0.25, pz = z + (r() - 0.5) * 0.25; if (!inside(px, pz)) continue;
      const dn = Math.sin(px * 0.9 + pz * 0.4) + Math.sin(px * 0.37 - pz * 1.1 + 2.0), tile = mix ? 8 : dn > 0.35 ? 7 : 6, y0 = YM + moundH(px, pz) * 0.9;
      for (let k = 0; k < 6; k++) { const u = 0.3 + r() * 0.7, th = r() * 6.283, w = Math.sqrt(1 - u * u), dx = Math.cos(th) * w, dz = Math.sin(th) * w, f = 0.85 + r() * 0.25;
        spray(B.leaf, px + dx * 0.15, y0 + u * 0.12, pz + dz * 0.15, dx * 0.9, 0.45 + u * 0.6, dz * 0.9, 0.3 + r() * 0.14, r() * 6.283, tile, [f, f, f]); } } };
  colorBed((x, z) => z > 0.35 && z < 2.85 && Math.hypot(x - 15.55, z - 1.5) > 0.95, 14.3, 0.4, 17.0, 2.8, true);
  colorBed((x, z) => z > 0.15 && z < 2.85 && Math.hypot(x - 24.75, z - 1.5) > 0.95, 23.55, 0.2, 28.0, 2.8, true);
  colorBed((x, z) => inPoly(bedR, x + 0.3, z) && ferns.every(([fx, fz]) => Math.hypot(x - fx, z - fz) > 0.85), 41.1, -0.35, 49.2, 2.8, false);
  colorBed((x, z) => ((x - 35.01) / 9.85) ** 2 + ((z - 5.8) / 6.0) ** 2 < 1, 28.35, 8.45, 41.85, 11.4, false);
  // pots: 20 in cast stone planters with a rolled rim; a spike, a dome of colour and ivy spilling over
  const POT = [[0, 0], [0.46, 0], [0.49, 0.03], [0.46, 0.09], [0.44, 0.13], [0.49, 0.3], [0.6, 0.78], [0.69, 1.2], [0.73, 1.38], [0.77, 1.42], [0.79, 1.5], [0.77, 1.57], [0.72, 1.59], [0.68, 1.52], [0.66, 1.38]];
  for (const [x, z, y0] of pots) {
    const lg = new THREE.LatheGeometry(POT.map(([a, b]) => new THREE.Vector2(a, b)), 40), LU = lg.attributes.uv;
    for (let i = 0; i < LU.count; i++) LU.setXY(i, LU.getX(i) * 1.4, LU.getY(i) * 0.8);
    lg.translate(x, y0, z); pushGeo(B.stone, colorize(lg, (px, py) => { const f = 0.8 + 0.2 * Math.min(1, (py - y0) / 0.7); return [0.97 * f, 0.95 * f, 0.9 * f]; }));
    const soil = new THREE.CircleGeometry(0.665, 24); soil.rotateX(-Math.PI / 2); soil.translate(x, y0 + 1.38, z); pushGeo(B.mulch, colorize(soil, () => [0.55, 0.55, 0.55]));
    const top = y0 + 1.38;
    for (let k = 0; k < 5; k++) { const a = k * Math.PI / 5 + r() * 0.3; spray(B.leaf, x, top + 0.55, z, Math.cos(a), 0, Math.sin(a), 1.15, 0, 12, [1, 1, 1]); }
    for (let k = 0; k < 46; k++) { const u = Math.min(1, r() * 1.2 - 0.2), th = r() * 6.283, w = Math.sqrt(Math.max(0, 1 - u * u)), dx = Math.cos(th) * w, dz = Math.sin(th) * w, f = 0.85 + r() * 0.25;
      spray(B.leaf, x + dx * 0.7, top + 0.12 + u * 0.38, z + dz * 0.7, dx * 0.8, 0.6 + u, dz * 0.8, 0.36 + r() * 0.16, r() * 6.283, 8, [f, f, f]); }
    for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283 + r() * 0.3, ca = Math.cos(a), sa = Math.sin(a), Ld = 0.6 + r() * 0.55, pts = [];
      for (let i = 0; i <= 4; i++) { const t = i / 4, rad = 0.74 + 0.12 * Math.sin(t * 1.6); pts.push(new THREE.Vector3(x + ca * rad, top + 0.18 - t * Ld, z + sa * rad)); }
      ribbon(B.leaf, pts.reverse(), 0.12, 11, false, [1, 1, 1], new THREE.Vector3(ca, 0, sa)); }
  }


  // ════ the rest of the lot (owner, 19 Dec 2026): the architect's site plan for the lot, the curb and the approach; the
  // landscaper's plan for the side yards and the rear-right yard. All of the above was laid out in the plan's feet: fit it to
  // the survey, then build on in true feet ════
  for (const k of Object.keys(B)) { const p = B[k].p, n = B[k].n;
    for (let i = 0; i < p.length; i += 3) { const x = p[i], z = p[i + 2], sx = x > 49 && z > -21.801, sz = z > 0.13; if (!sx && !sz) continue;
      if (sx) { p[i] = 49 + (x - 49) * KX; n[i] /= KX; } if (sz) { p[i + 2] = 0.13 + (z - 0.13) * KZ; n[i + 2] /= KZ; }
      const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; } }

  // ── more helpers: boxes on a run, frustums, plain-coloured solids (one texel of the stone), rods and pipes ──
  const quad = (b, A, Bq, C, D, out, col, uvs) => { tri(b, A, Bq, C, out, col, uvs); tri(b, A, C, D, out, col, uvs); };
  const runBox = (b, O, d, s, a0, a1, w0, w1, y0, y1, col, uvs, under = false) => {     // a along d, w across toward s
    const P = (a, w, y) => [O[0] + d[0] * a + s[0] * w, y, O[1] + d[1] * a + s[1] * w], nS = [s[0], 0, s[1]], nD = [d[0], 0, d[1]];
    if (under) quad(b, P(a0, w0, y0), P(a1, w0, y0), P(a1, w1, y0), P(a0, w1, y0), [0, -1, 0], col, uvs);
    quad(b, P(a0, w1, y0), P(a1, w1, y0), P(a1, w1, y1), P(a0, w1, y1), nS, col, uvs);
    quad(b, P(a0, w0, y0), P(a1, w0, y0), P(a1, w0, y1), P(a0, w0, y1), [-nS[0], 0, -nS[2]], col, uvs);
    quad(b, P(a0, w0, y1), P(a1, w0, y1), P(a1, w1, y1), P(a0, w1, y1), UP, col, uvs);
    quad(b, P(a0, w0, y0), P(a0, w1, y0), P(a0, w1, y1), P(a0, w0, y1), [-nD[0], 0, -nD[2]], col, uvs);
    quad(b, P(a1, w0, y0), P(a1, w1, y0), P(a1, w1, y1), P(a1, w0, y1), nD, col, uvs); };
  const flatUV = () => [0.5, 0.5];
  const abox = (b, x0, x1, y0, y1, z0, z1, col, uvs = flatUV, under = false) => runBox(b, [0, 0], [1, 0], [0, 1], x0, x1, z0, z1, y0, y1, col, uvs, under);
  const fbox = (b, cx, cz, ax, az, bx, bz, y0, y1, col, uvs = flatUV) => {    // a frustum: ax by az at its foot, bx by bz on top
    const lo = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [cx + i * ax / 2, y0, cz + j * az / 2]);
    const hi = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [cx + i * bx / 2, y1, cz + j * bz / 2]);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(b, lo[i], lo[j], hi[j], hi[i], [(lo[i][0] + lo[j][0]) / 2 - cx, 0, (lo[i][2] + lo[j][2]) / 2 - cz], col, uvs); }
    quad(b, hi[0], hi[1], hi[2], hi[3], UP, col, uvs); };
  const plain = (b, geo, col) => { const q = colorize(geo, typeof col === 'function' ? col : () => col), U = q.attributes.uv;
    for (let i = 0; i < U.count; i++) U.setXY(i, 0.5, 0.5); pushGeo(b, q); };
  const cylY = (b, x, z, r0, r1, y0, y1, seg, col) => { const c = new THREE.CylinderGeometry(r1, r0, y1 - y0, seg); c.translate(x, (y0 + y1) / 2, z); plain(b, c, col); };
  const yv = new THREE.Vector3(0, 1, 0), sv = new THREE.Vector3(), sq = new THREE.Quaternion();
  const rod = (b, p, q, rad, col, seg = 8) => { sv.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]); const L = sv.length(); if (L < 1e-4) return;
    const c = new THREE.CylinderGeometry(rad, rad, L, seg); c.applyQuaternion(sq.setFromUnitVectors(yv, sv.normalize()));
    c.translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2); plain(b, c, col); };
  const pipe = (b, pts, rad, col, seg = 8) => { for (let i = 0; i < pts.length - 1; i++) rod(b, pts[i], pts[i + 1], rad, col, seg);
    for (let i = 1; i < pts.length - 1; i++) { const s = new THREE.SphereGeometry(rad * 1.12, seg, 5); s.translate(pts[i][0], pts[i][1], pts[i][2]); plain(b, s, col); } };
  const flatAt = (b, geo, x, y, z, col) => { geo.rotateX(-Math.PI / 2); geo.translate(x, y, z); plain(b, geo, col); };   // a disc or ring, lying flat
  const edgeAt = (pts, y) => { for (let i = 0; i < pts.length - 1; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], L = Math.hypot(x1 - x0, z1 - z0); if (L < 1e-3) continue;
    const bx = new THREE.BoxGeometry(L + 0.02, 0.1, 0.025); bx.rotateY(-Math.atan2(z1 - z0, x1 - x0)); bx.translate((x0 + x1) / 2, y, (z0 + z1) / 2); pushGeo(B.metal, colorize(bx, () => [1, 1, 1])); } };
  const segN = (a, c) => { const dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz) || 1; return [-dz / L, dx / L]; };
  const offsetLine = (P, dist) => P.map((p, i) => {                 // a polyline moved sideways (to (-dz, dx) of its run), mitred
    const n1 = segN(P[Math.max(0, i - 1)], P[Math.max(1, i)]), n2 = segN(P[Math.min(i, P.length - 2)], P[Math.min(i + 1, P.length - 1)]);
    let mx = n1[0] + n2[0], mz = n1[1] + n2[1]; const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
    const k = dist / Math.max(0.5, mx * n1[0] + mz * n1[1]); return [p[0] + mx * k, p[1] + mz * k]; });

  // ── the ground: the lot and its parkway stand as one plinth 6 in above the street (the page's ground), cut and skirted
  // along the lot lines; under everything, a soil-dark floor that opens over the pool, as the page's ground does ──
  const STRT = -0.52, CT = 0.05, SOIL = [0.3, 0.27, 0.23], CURB = [0.88, 0.87, 0.84], CON = [0.9, 0.89, 0.86], vUV = v => [(v[0] + v[2]) / 3, -v[1] / 3];
  const hA = (x, z) => -0.5 + 0.53 * Math.min(1, Math.max(0, (Math.hypot(x - LIP[0], z - LIP[1]) - LIP[2]) / 3));   // the approach: gutter to drive
  fillH(B.mulch, [[-5.35, -89.87], [74.65, -89.87], ...inner, ...dwT.slice(iQ), [-5.35, 35.73]], () => -0.06, 8, [0.5, 0.47, 0.43], uv4, site.poolHole);
  const skirt = (pts, out) => { for (let i = 0; i < pts.length - 1; i++) { const [x0, z0, t0] = pts[i], [x1, z1, t1] = pts[i + 1]; if (Math.hypot(x1 - x0, z1 - z0) < 1e-3) continue;
    quad(B.stone, [x0, STRT, z0], [x1, STRT, z1], [x1, t1, z1], [x0, t0, z0], out, SOIL, vUV); } };
  skirt([[-5.36, -89.88, 0.15], [-5.36, -62.4, 0.15], [-5.36, -62.4, 0.112], [-5.36, -33.2, 0.112], [-5.36, -33.2, 0.03], [-5.36, -1.35, 0.03], [-5.36, -1.35, 0.0], [-5.36, 35.73, 0.0]], [-1, 0, 0]);
  skirt([[-5.36, -89.88, 0.15], [22.4, -89.88, 0.15], [22.4, -89.88, 0.112], [46.2, -89.88, 0.112], [46.2, -89.88, 0.0], [74.66, -89.88, 0.0]], [0, 0, -1]);
  { const zl = LIP[1] - Math.sqrt(LIP[2] ** 2 - (74.65 - LIP[0]) ** 2), z0 = inner[0][1], pts = [[74.66, -89.88, 0.0], [74.66, -75.7, 0.0], [74.66, -75.7, 0.03]];
    for (let k = 0; k <= 8; k++) { const z = z0 + (zl - z0) * k / 8; pts.push([74.66, z, hA(74.65, z)]); } skirt(pts, [1, 0, 0]); }

  // the curb (site plan): 6 in, its back on the lawn's front line, round the flare and up the drive's edge to the approach's
  // top, where it dies; a 1'-6" gutter runs in front of it and of the approach's lip
  const boc = [[-5.35, 35.73], ...dwT.slice(iQ).reverse()];
  if (Math.hypot(boc[boc.length - 1][0] - Q[0], boc[boc.length - 1][1] - Q[1]) < 0.05) boc[boc.length - 1] = Q; else boc.push(Q);
  const nC = boc.length, face = offsetLine(boc, 0.45);
  { const f = face[nC - 1], dd = dC(f); face[nC - 1] = [LIP[0] + (f[0] - LIP[0]) * RIN / dd, LIP[1] + (f[1] - LIP[1]) * RIN / dd]; }
  let iL = nC - 1; while (iL > 1 && dC(face[iL - 1]) >= LIP[2]) iL--;   // face[iL..] stand on the approach
  const L0 = (() => { const A = face[iL - 1], Bq = face[iL], a = dC(A) - LIP[2], b = dC(Bq) - LIP[2], t = Math.min(1, Math.max(0, a / (a - b || 1)));
    return [A[0] + (Bq[0] - A[0]) * t, A[1] + (Bq[1] - A[1]) * t]; })();
  const nose = face.map((f, i) => [f[0] + (boc[i][0] - f[0]) * 0.13, f[1] + (boc[i][1] - f[1]) * 0.13]);   // its rounded front edge
  const yb = i => (i >= iL ? hA(face[i][0], face[i][1]) : -0.5), CF = CURB.map(c => c * 0.9);
  for (let i = 0; i < nC - 1; i++) { const j = i + 1, o = segN(boc[i], boc[j]), at = (p, y) => [p[0], y, p[1]];
    quad(B.stone, at(boc[i], CT), at(boc[j], CT), at(nose[j], CT), at(nose[i], CT), UP, CURB, uv3);
    quad(B.stone, at(nose[i], CT), at(nose[j], CT), at(face[j], CT - 0.06), at(face[i], CT - 0.06), [o[0], 1, o[1]], CURB, uv3);
    quad(B.stone, at(face[i], CT - 0.06), at(face[j], CT - 0.06), at(face[j], yb(j)), at(face[i], yb(i)), [o[0], 0, o[1]], CF, vUV);
    quad(B.stone, at(boc[i], CT), at(boc[j], CT), at(boc[j], -0.06), at(boc[i], -0.06), [-o[0], 0, -o[1]], CF, vUV); }
  for (const [i, y0, out] of [[0, STRT, [-1, 0, 0]], [nC - 1, 0.0, (() => { const o = segN(boc[nC - 1], boc[nC - 2]); return [o[1], 0, -o[0]]; })()]]) {
    const b0 = boc[i], f0 = face[i], n0 = nose[i];                   // its two ends: at the left lot line, and into the approach
    quad(B.stone, [b0[0], CT, b0[1]], [f0[0], CT - 0.06, f0[1]], [f0[0], y0, f0[1]], [b0[0], y0, b0[1]], out, CF, vUV);
    tri(B.stone, [b0[0], CT, b0[1]], [n0[0], CT, n0[1]], [f0[0], CT - 0.06, f0[1]], out, CF, vUV); }
  const lipArc = arcPts(LIP[2], Math.atan2(L0[1] - LIP[1], L0[0] - LIP[0]), angOn(LIP[2], 74.65), 24);
  { let iC = 1; while (iC < nC - 1 && dC(face[iC]) >= LIP[2]) iC++;   // the gutter leaves the curb's face where it first meets the lip's line
    const A = face[iC - 1], Bq = face[iC], a = dC(A) - LIP[2], b = dC(Bq) - LIP[2], t = Math.min(1, Math.max(0, a / (a - b || 1))), C1 = [A[0] + (Bq[0] - A[0]) * t, A[1] + (Bq[1] - A[1]) * t];
    const gin = [...face.slice(0, iC), ...arcPts(LIP[2], Math.atan2(C1[1] - LIP[1], C1[0] - LIP[0]), angOn(LIP[2], 74.65), 28)];
    fill(B.stone, clipPolyRect([...gin, ...offsetLine(gin, 1.5).reverse()], [-5.35, -200, 74.65, 200]), -0.5, 2, CURB.map(c => c * 0.92), uv3); }
  // the approach: from its lip at the gutter up 6 in to the drive, between the curb and the right lot line
  fillH(B.stone, [...lipArc, ...inner.slice(0, inner.length - 1), face[nC - 1], ...face.slice(iL, nC - 1).reverse()], hA, 1, [0.85, 0.84, 0.81], uv3);

  // ── cedar privacy fences on the lot lines, 6 ft: 4x4 posts just inside the line, rails between them, the boards on their
  // inner face (the good side to the yard) under a cap; the boards in the model's own fence texture ──
  const PW = 0.29, FH = 6.0, IN = PW + 0.06;
  const fenceRun = (O, E, s, gates = []) => {
    const dx = E[0] - O[0], dz = E[1] - O[1], L = Math.hypot(dx, dz), d = [dx / L, dz / L], rr = rand(Math.round(Math.abs(O[0] * 31 + O[1] * 17 + E[0] * 7 + E[1] * 3)) + 5);
    const ac = v => [(v[0] - O[0]) * d[0] + (v[2] - O[1]) * d[1], (v[0] - O[0]) * s[0] + (v[2] - O[1]) * s[1]];
    const uvF = v => [ac(v)[0] / 6.56, 1 - v[1] / 6.56], uvH = v => { const [a, w] = ac(v); return [0.13 + w / 6.56 + v[1] * 0.02, a / 6.56]; };
    const bx = (a0, a1, w0, w1, y0, y1, col, uv = uvF, under = false) => runBox(B.fence, O, d, s, a0, a1, w0, w1, y0, y1, col, uv, under);
    const nb = Math.max(1, Math.round(L / 8)); let ps = [];
    for (let i = 0; i <= nb; i++) ps.push(Math.min(L - PW, Math.max(0, i * L / nb - PW / 2)));
    for (const [g0, g1] of gates) { ps = ps.filter(a => a + PW < g0 - PW - 0.3 || a > g1 + 0.6); ps.push(g0 - PW, g1); }   // a post either side of a gate
    ps.sort((a, b) => a - b);
    const inGate = a => gates.some(([g0, g1]) => a > g0 && a < g1);
    for (const a of ps) bx(a, a + PW, 0, PW, -0.3, FH, [0.84, 0.82, 0.78]);
    for (let i = 0; i < ps.length - 1; i++) { const a0 = ps[i] + PW, a1 = ps[i + 1]; if (a1 - a0 < 0.05 || inGate((a0 + a1) / 2)) continue;
      for (const y of [0.45, 2.85, 5.25]) bx(a0, a1, PW - 0.125, PW, y, y + 0.29, [0.78, 0.76, 0.72], uvH); }
    // 5.5 in pickets with a hairline between (the old fence's look came from its boards, not its texture), each its own
    // tone, under a cap; cut around the gates
    const pickets = (a0, a1, y0, y1) => { const n = Math.max(1, Math.round((a1 - a0) / 0.5)), w = (a1 - a0) / n;
      for (let k = 0; k < n; k++) { const f = 0.86 + rr() * 0.17; bx(a0 + k * w + 0.018, a0 + (k + 1) * w - 0.018, PW, IN, y0, y1, [f, f * (0.97 + rr() * 0.04), f * (0.94 + rr() * 0.06)]); } };
    const edges = [0, ...gates.flat(), L].sort((a, b) => a - b);
    for (let i = 0; i < edges.length - 1; i++) { const a0 = edges[i], a1 = edges[i + 1]; if (a1 - a0 < 0.05 || inGate((a0 + a1) / 2)) continue;
      pickets(a0, a1, 0.0, FH); bx(a0, a1, 0, IN + 0.07, FH, FH + 0.1, [0.97, 0.95, 0.92], uvH, true); }
    for (const [g0, g1] of gates) {                                 // the gate: pickets on a ledged back, black hinges and a pull
      pickets(g0 + 0.04, g1 - 0.04, 0.12, FH - 0.04);
      for (const y of [0.5, 2.9, 5.2]) bx(g0 + 0.1, g1 - 0.1, PW - 0.11, PW, y, y + 0.29, [0.8, 0.78, 0.74], uvH);
      const P = (a, w, y) => [O[0] + d[0] * a + s[0] * w, y, O[1] + d[1] * a + s[1] * w];
      for (const y of [0.9, 5.0]) { const c = new THREE.CylinderGeometry(0.045, 0.045, 0.38, 8); c.translate(...P(g0 + 0.02, IN + 0.04, y)); plain(B.metal, c, [0.35, 0.35, 0.35]); }
      const h = new THREE.BoxGeometry(0.07, 0.55, 0.07); h.translate(...P(g1 - 0.35, IN + 0.06, 3.5)); plain(B.metal, h, [0.35, 0.35, 0.35]); }
  };
  fenceRun([-5.35, -89.87], [74.65, -89.87], [0, 1]);                           // the back line
  fenceRun([-5.35, -89.87 + IN], [-5.35, -1.35], [1, 0]);                       // the left line, to the side gate
  fenceRun([74.65, -89.87 + IN], [74.65, -21.8], [-1, 0]);                      // the right line, to the lattice screen
  fenceRun([46.2, -89.87 + IN], [46.2, -75.7], [-1, 0], [[9.83, 13.53]]);      // closing off the rear-right yard, with a gate
  fenceRun([-5.35, -1.35], [-0.05, -1.35], [0, 1], [[1.31, 5.01]]);             // across the left side yard, the side gate

  // ── the lattice screen across the right side yard: posts from the porte-cochere's column to the fence, a fixed panel and
  // a gate wide enough for the carts, cedar lattice on the diagonal in each, a cap over all ──
  { const O = [69.3, -21.8], d = [1, 0], s = [0, -1], LT = [1.0, 0.97, 0.92], wc = PW / 2, zc = O[1] - wc;
    const uvF = v => [v[0] / 6.56, 1 - v[1] / 6.56], uvH = v => [0.13 - v[2] / 6.56 + v[1] * 0.02, v[0] / 6.56];
    const bx = (a0, a1, w0, w1, y0, y1, col, uv = uvF, under = false) => runBox(B.fence, O, d, s, a0, a1, w0, w1, y0, y1, col, uv, under);
    for (const a of [0, 1.59, 4.71]) bx(a, a + PW, 0, PW, -0.3, 6.0, [0.86, 0.84, 0.8]);
    bx(-0.05, 5.0, -0.04, PW + 0.04, 6.0, 6.12, [0.97, 0.95, 0.92], uvH, true);
    const lattice = (a0, a1, y0, y1, gate) => { const fr = 0.22;
      for (const [ya, yz] of [[y0, y0 + fr], [y1 - fr, y1]]) bx(a0, a1, wc - 0.06, wc + 0.06, ya, yz, LT, uvH);
      if (gate) for (const a of [a0, a1 - fr]) bx(a, a + fr, wc - 0.06, wc + 0.06, y0 + fr, y1 - fr, LT);
      const xa = O[0] + a0 + (gate ? fr : 0), xb = O[0] + a1 - (gate ? fr : 0), ya = y0 + fr, yz = y1 - fr;
      const clip = (px, py, dx, dy) => { const ts = [];             // the line p + t d, cut to the panel
        for (const [k, v] of [[0, xa], [0, xb], [1, ya], [1, yz]]) { const den = k ? dy : dx; if (Math.abs(den) < 1e-9) continue;
          const t = (v - (k ? py : px)) / den, X = px + dx * t, Y = py + dy * t; if (X >= xa - 1e-6 && X <= xb + 1e-6 && Y >= ya - 1e-6 && Y <= yz + 1e-6) ts.push(t); }
        if (ts.length < 2) return null; const t0 = Math.min(...ts), t1 = Math.max(...ts); return t1 - t0 > 0.05 ? [px + dx * t0, py + dy * t0, px + dx * t1, py + dy * t1] : null; };
      const cx = (xa + xb) / 2, cy = (ya + yz) / 2, R = Math.hypot(xb - xa, yz - ya) / 2 + 0.2;
      for (const sg of [1, -1]) { const dx = Math.SQRT1_2, dy = sg * Math.SQRT1_2;
        for (let o = -R; o <= R; o += 0.42) { const c = clip(cx - dy * o, cy + dx * o, dx, dy); if (!c) continue;
          const [x0, y0s, x1, y1s] = c, q = new THREE.BoxGeometry(Math.hypot(x1 - x0, y1s - y0s), 0.12, 0.03);
          q.rotateZ(Math.atan2(y1s - y0s, x1 - x0)); q.translate((x0 + x1) / 2, (y0s + y1s) / 2, zc + sg * 0.016);
          const qq = colorize(q, () => LT), U = qq.attributes.uv, Pp = qq.attributes.position;
          for (let i = 0; i < U.count; i++) U.setXY(i, Pp.getX(i) / 6.56, 1 - Pp.getY(i) / 6.56); pushGeo(B.fence, qq); } } };
    lattice(PW, 1.59, 0.3, 5.96, false); lattice(1.59 + PW + 0.04, 4.71 - 0.04, 0.25, 5.92, true);
    const P = (a, y) => [O[0] + a, y, O[1] + 0.03];                   // the gate's hinges and pull, street side
    for (const y of [0.9, 5.0]) { const c = new THREE.CylinderGeometry(0.045, 0.045, 0.38, 8); c.translate(...P(1.9, y)); plain(B.metal, c, [0.35, 0.35, 0.35]); }
    { const h = new THREE.BoxGeometry(0.07, 0.55, 0.07); h.translate(...P(4.35, 3.4)); plain(B.metal, h, [0.35, 0.35, 0.35]); } }
  // Peggy Martin rose (landscaper's plan), trained up the fixed panel and over its cap: long green canes, leaves, pink clusters
  { const rr = rand(4747), rx = 70.2, rz = -21.55, canes = [];
    for (let k = 0; k < 14; k++) { const over = k > 9, ex = over ? 69.6 + rr() * 2.2 : 69.5 + rr() * 1.7, ey = over ? 6.1 + rr() * 0.6 : 2.4 + rr() * 3.6, bend = (rr() - 0.5) * 0.7;
      const p0 = [rx + (rr() - 0.5) * 0.25, YM, rz + (rr() - 0.5) * 0.1], p1 = [(p0[0] + ex) / 2 + bend, ey * 0.55, -21.6 + rr() * 0.1], p2 = [ex, ey, over ? -21.9 + rr() * 0.3 : -21.68 + rr() * 0.06];
      taper(B.bark, [p0, p1, p2], 5, 0.045, 0.016, [0.6, 0.7, 0.48]); canes.push([p0, p1, p2]); }
    const onCane = (c, t) => [0, 1, 2].map(i => (1 - t) ** 2 * c[0][i] + 2 * (1 - t) * t * c[1][i] + t * t * c[2][i]);
    for (let k = 0; k < 760; k++) { const c = canes[k % canes.length], t = 0.1 + rr() * 0.9, p = onCane(c, t), f = 0.78 + rr() * 0.3;
      spray(B.leaf, p[0] + (rr() - 0.5) * 0.95, p[1] + (rr() - 0.5) * 0.5, p[2] + 0.04 + rr() * 0.3, (rr() - 0.5) * 0.9, (rr() - 0.2) * 0.7, 1, 0.3 + rr() * 0.22, rr() * 6.283, 9 + (k & 1), [0.7 * f, 0.92 * f, 0.6 * f]); }
    for (let k = 0; k < 210; k++) { const c = canes[k % canes.length], t = 0.3 + rr() * 0.7, p = onCane(c, t), f = 0.85 + rr() * 0.25;
      spray(B.leaf, p[0] + (rr() - 0.5) * 1.0, p[1] + (rr() - 0.5) * 0.5, p[2] + 0.12 + rr() * 0.25, (rr() - 0.5) * 0.6, (rr() - 0.1) * 0.5, 1, 0.26 + rr() * 0.16, rr() * 6.283, 7, [f, f, f]); } }

  // ── the left side yard (landscaper's plan): turf off the veranda, then Black Star gravel to the side gate; the pool's
  // equipment on a pad against the house, and the two condensers on theirs ──
  const XI = -5.35 + IN, gc = v => { const f = 0.95 + 0.06 * Math.sin(v[0] * 0.8 - v[2] * 1.7); return [f, f, f]; };
  fill(B.turf, [[XI, -56.6], [-0.51, -56.6], [-0.51, -40.47], [0.05, -40.47], [0.05, -33.2], [XI, -33.2]], 0.112, 2, [1, 1, 1], uv4);
  fill(B.gravel, [[XI, -33.2], [-0.05, -33.2], [-0.05, -1.2], [XI, -1.2]], YM, 1.5, gc, uv3);
  edgeAt([[XI, -33.2], [0.05, -33.2]], 0.07);
  slab(B.stone, [[-3.45, -33.0], [-0.05, -33.0], [-0.05, -20.6], [-3.45, -20.6]], 0.25, -0.1, 0.04, CON);
  slab(B.stone, [[-3.75, -12.9], [-0.6, -12.9], [-0.6, -3.2], [-3.75, -3.2]], 0.25, -0.1, 0.04, CON);
  { const TAN = [0.66, 0.66, 0.66], DK = [0.32, 0.33, 0.35], WH = [1.12, 1.17, 1.27], GR = [0.85, 0.87, 0.9];
    // cartridge filter, pump with its strainer pot, heater, valves and the plumbing to the pool, the controls on the wall
    cylY(B.stone, -2.2, -22.2, 0.84, 0.84, 0.25, 0.45, 22, DK); cylY(B.stone, -2.2, -22.2, 0.76, 0.76, 0.45, 2.75, 22, TAN);
    { const dm = new THREE.SphereGeometry(0.76, 22, 8, 0, Math.PI * 2, 0, Math.PI / 2); dm.scale(1, 0.55, 1); dm.translate(-2.2, 2.75, -22.2); plain(B.stone, dm, TAN); }
    cylY(B.stone, -2.2, -22.2, 0.8, 0.8, 1.52, 1.7, 22, DK); cylY(B.metal, -2.2, -22.2, 0.07, 0.07, 3.1, 3.3, 8, [1.2, 1.2, 1.2]);
    abox(B.stone, -2.75, -1.3, 0.25, 0.42, -25.6, -23.6, DK);
    { const m = new THREE.CylinderGeometry(0.4, 0.4, 1.15, 18); m.rotateX(Math.PI / 2); m.translate(-2.0, 0.85, -24.95); plain(B.metal, m, [0.55, 0.55, 0.58]); }
    cylY(B.stone, -2.0, -23.95, 0.42, 0.42, 0.42, 1.28, 18, DK); cylY(B.stone, -2.0, -23.95, 0.46, 0.46, 1.28, 1.4, 18, [0.85, 0.95, 1.05]);
    abox(B.stone, -3.25, -1.05, 0.25, 3.3, -29.6, -27.2, [0.8, 0.8, 0.8]); abox(B.metal, -3.1, -1.2, 3.3, 3.45, -29.45, -27.35, DK);
    abox(B.metal, -3.27, -3.25, 2.2, 2.6, -28.6, -28.2, [0.25, 0.25, 0.25]);
    pipe(B.stone, [[-0.45, 0.25, -21.2], [-0.45, 0.9, -21.2], [-0.45, 0.9, -32.6], [-0.45, 0.25, -32.6]], 0.085, WH);
    pipe(B.stone, [[-0.8, 0.25, -21.6], [-0.8, 1.45, -21.6], [-0.8, 1.45, -32.2], [-0.8, 0.25, -32.2]], 0.085, WH);
    pipe(B.stone, [[-1.45, 1.2, -22.2], [-0.8, 1.2, -22.2], [-0.8, 1.45, -22.2]], 0.085, WH);
    pipe(B.stone, [[-0.45, 0.9, -24.0], [-1.58, 0.9, -24.0]], 0.085, WH);
    pipe(B.stone, [[-1.05, 1.2, -27.8], [-0.45, 1.2, -27.8], [-0.45, 0.9, -27.8]], 0.085, WH);
    pipe(B.stone, [[-1.05, 0.8, -28.9], [-0.8, 0.8, -28.9], [-0.8, 1.45, -28.9]], 0.085, WH);
    for (const [x, y, z] of [[-0.45, 0.9, -30.4], [-0.8, 1.45, -30.9], [-0.45, 0.9, -31.7]]) { const v = new THREE.CylinderGeometry(0.17, 0.17, 0.24, 14); v.rotateZ(Math.PI / 2); v.translate(x, y, z); plain(B.stone, v, GR);
      abox(B.stone, x - 0.04, x + 0.04, y + 0.12, y + 0.2, z - 0.25, z + 0.25, DK); }
    abox(B.stone, -0.35, -0.05, 3.5, 5.3, -27.2, -25.8, GR); pipe(B.metal, [[-0.2, 3.5, -26.1], [-0.2, 0.25, -26.1]], 0.05, [0.9, 0.9, 0.9]);
    // the condensers: light grey cabinets, dark coil guards all round, a fan grille on top; their lines and disconnects
    const ACG = [1.05, 1.08, 1.13];
    for (const zc of [-10.6, -5.5]) { const xc = -2.15;
      abox(B.stone, xc - 1.3, xc + 1.3, 0.25, 0.5, zc - 1.3, zc + 1.3, ACG);
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const x0 = sx < 0 ? xc - 1.3 : xc + 1.14, z0 = sz < 0 ? zc - 1.3 : zc + 1.14; abox(B.stone, x0, x0 + 0.16, 0.5, 3.1, z0, z0 + 0.16, ACG); }
      abox(B.metal, xc - 1.27, xc - 1.24, 0.5, 3.1, zc - 1.14, zc + 1.14, [0.75, 0.75, 0.75]); abox(B.metal, xc + 1.24, xc + 1.27, 0.5, 3.1, zc - 1.14, zc + 1.14, [0.75, 0.75, 0.75]);
      abox(B.metal, xc - 1.14, xc + 1.14, 0.5, 3.1, zc - 1.27, zc - 1.24, [0.75, 0.75, 0.75]); abox(B.metal, xc - 1.14, xc + 1.14, 0.5, 3.1, zc + 1.24, zc + 1.27, [0.75, 0.75, 0.75]);
      abox(B.stone, xc - 1.3, xc + 1.3, 3.1, 3.22, zc - 1.3, zc + 1.3, ACG);
      flatAt(B.metal, new THREE.CircleGeometry(1.0, 32), xc, 3.225, zc, [0.4, 0.4, 0.4]);
      for (const R of [0.45, 0.72, 0.95]) flatAt(B.metal, new THREE.RingGeometry(R - 0.025, R + 0.025, 32), xc, 3.232, zc, [1.1, 1.1, 1.1]);
      cylY(B.metal, xc, zc, 0.2, 0.2, 3.22, 3.31, 14, [0.45, 0.45, 0.45]);
      pipe(B.metal, [[xc + 1.27, 0.85, zc + 0.75], [-0.3, 0.85, zc + 0.75], [-0.3, 1.9, zc + 0.75], [-0.05, 1.9, zc + 0.75]], 0.075, [0.28, 0.28, 0.28]);
      pipe(B.metal, [[xc + 1.27, 0.7, zc + 0.95], [-0.42, 0.7, zc + 0.95], [-0.42, 1.75, zc + 0.95], [-0.05, 1.75, zc + 0.95]], 0.03, [1.5, 1.05, 0.8]);
      abox(B.stone, -0.33, -0.05, 3.6, 4.6, zc - 0.35, zc + 0.35, [0.95, 0.97, 1.0]);
      pipe(B.metal, [[-0.2, 3.6, zc - 0.1], [-0.2, 2.3, zc - 0.1], [xc + 1.27, 2.3, zc - 0.1]], 0.04, [0.3, 0.3, 0.3]); } }

  // ── the right side yard: Black Star gravel, ten 2 ft steps from the lattice gate with the two carts on them, the meters on
  // the garage's wall ──
  fill(B.gravel, [[68.8, -75.7], [74.65 - IN, -75.7], [74.65 - IN, -21.8], [69.3, -21.8], [69.3, -38.9], [68.8, -38.9]], YM, 1.5, gc, uv3);
  [[-24.1, -22.1], [-26.35, -24.35], [-28.6, -26.6], [-30.85, -28.85], [-33.1, -31.1]].forEach(([z0, z1], j) => [[69.6, 71.6], [71.85, 73.85]].forEach(([x0, x1], i) => {
    const k = Math.sin(j * 12.9898 + i * 78.233 + 5) * 43758.5453, f = 0.9 + 0.13 * (k - Math.floor(k));
    slab(B.stone, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], 0.1, -0.05, 0.025, [f, f * 0.985, f * 0.955]); }));
  const cart = (cx, cz, col) => { const y0 = 0.1, dk = col.map(c => c * 0.8);      // a 96 gal cart, its wheels and handle to the path
    fbox(B.stone, cx, cz, 2.0, 2.05, 2.45, 2.35, y0 + 0.12, y0 + 3.4, col);
    abox(B.stone, cx - 1.3, cx + 1.32, y0 + 3.4, y0 + 3.56, cz - 1.24, cz + 1.24, dk);
    pipe(B.stone, [[cx + 1.36, y0 + 3.3, cz - 0.95], [cx + 1.36, y0 + 3.3, cz + 0.95]], 0.065, dk);
    for (const sg of [-1, 1]) { const w = new THREE.CylinderGeometry(0.42, 0.42, 0.24, 18); w.rotateX(Math.PI / 2); w.translate(cx + 0.95, y0 + 0.42, cz + sg * 1.02); plain(B.metal, w, [0.3, 0.3, 0.3]); }
    pipe(B.metal, [[cx + 0.95, y0 + 0.42, cz - 1.0], [cx + 0.95, y0 + 0.42, cz + 1.0]], 0.04, [0.7, 0.7, 0.7]); };
  cart(70.55, -25.2, [0.075, 0.08, 0.09]); cart(70.55, -28.45, [0.055, 0.19, 0.1]);
  abox(B.stone, 68.9, 69.22, 4.4, 5.9, -63.45, -62.55, [0.95, 0.97, 1.0]);         // the electric meter on its base
  { const m = new THREE.CylinderGeometry(0.3, 0.3, 0.3, 20); m.rotateZ(Math.PI / 2); m.translate(69.37, 5.15, -63.0); plain(B.stone, m, [1.2, 1.25, 1.32]); }
  pipe(B.metal, [[69.05, 4.4, -63.0], [69.05, 0.0, -63.0]], 0.07, [1.2, 1.2, 1.2]);
  pipe(B.metal, [[69.45, 0.0, -66.2], [69.45, 1.5, -66.2]], 0.06, [1.2, 1.2, 1.2]);      // the gas riser, meter and line into the wall
  abox(B.stone, 69.1, 69.85, 1.5, 2.55, -66.95, -65.95, [0.9, 0.9, 0.88]);
  pipe(B.metal, [[69.45, 2.55, -66.7], [69.45, 2.85, -66.7], [68.9, 2.85, -66.7]], 0.05, [1.2, 1.2, 1.2]);

  // ── the rear-right yard: sod behind the garage, the standby generator on its pad, the telephone pedestal at the back line ──
  fill(B.turf, [[46.2, -89.87 + IN], [74.65 - IN, -89.87 + IN], [74.65 - IN, -75.7], [46.2, -75.7]], 0.0, 2, sod, uv4);
  edgeAt([[68.8, -75.7], [74.65 - IN, -75.7]], 0.02);
  slab(B.stone, [[58.2, -84.35], [64.2, -84.35], [64.2, -81.25], [58.2, -81.25]], 0.25, -0.1, 0.04, CON);
  { const GEN = [0.86, 0.86, 0.86];
    abox(B.stone, 59.2, 63.2, 0.25, 2.55, -83.85, -81.75, GEN); abox(B.stone, 59.15, 63.25, 2.55, 2.68, -83.9, -81.7, GEN.map(c => c * 0.9));
    for (let k = 0; k < 7; k++) abox(B.metal, 59.65 + k * 0.45, 59.9 + k * 0.45, 0.9, 2.1, -81.75, -81.72, [0.45, 0.45, 0.45]);
    fbox(B.stone, 70.0, -88.6, 0.9, 0.9, 0.9, 0.9, 0.0, 2.9, [0.06, 0.13, 0.085]); fbox(B.stone, 70.0, -88.6, 0.96, 0.96, 0.55, 0.55, 2.9, 3.15, [0.06, 0.13, 0.085]); }

  // ── on the lot and the parkway: the sanitary manhole at the back line, the water meter box at the curb, the gas light
  // standard beside the walk (site plan) ──
  cylY(B.stone, 35.65, -87.6, 1.3, 1.25, -0.05, 0.145, 24, CON);
  cylY(B.metal, 35.65, -87.6, 1.0, 1.0, 0.145, 0.165, 24, [0.6, 0.58, 0.55]);
  for (const R of [0.45, 0.8]) flatAt(B.metal, new THREE.RingGeometry(R - 0.03, R + 0.03, 32), 35.65, 0.168, -87.6, [0.9, 0.88, 0.85]);
  slab(B.stone, [[0.25, 27.5], [1.65, 27.5], [1.65, 29.5], [0.25, 29.5]], 0.012, -0.2, 0.01, [0.72, 0.71, 0.69]);
  fill(B.metal, [[0.4, 27.65], [1.5, 27.65], [1.5, 29.35], [0.4, 29.35]], 0.016, 2, [0.5, 0.5, 0.5], uv3);
  { const x = 31.35, z = 29.3, K = [0.33, 0.33, 0.33];
    cylY(B.metal, x, z, 0.36, 0.3, -0.02, 0.42, 16, K); cylY(B.metal, x, z, 0.12, 0.1, 0.42, 5.9, 12, K); cylY(B.metal, x, z, 0.19, 0.19, 5.8, 6.02, 12, K);
    abox(B.metal, x - 0.33, x + 0.33, 6.0, 6.08, z - 0.33, z + 0.33, K, flatUV, true);     // seen from under, on the walk
    fbox(B.stone, x, z, 0.5, 0.5, 0.66, 0.66, 6.08, 7.05, [1.3, 1.25, 1.05]);
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) rod(B.metal, [x + i * 0.25, 6.08, z + j * 0.25], [x + i * 0.33, 7.05, z + j * 0.33], 0.025, K, 6);
    const c = new THREE.ConeGeometry(0.58, 0.45, 4); c.rotateY(Math.PI / 4); c.translate(x, 7.05 + 0.225, z); plain(B.metal, c, K);
    const fi = new THREE.SphereGeometry(0.07, 10, 6); fi.translate(x, 7.56, z); plain(B.metal, fi, K); }

  for (const k of Object.keys(B)) { const b = B[k]; if (!b.p.length) continue;
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    q.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); q.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
    const m = new THREE.Mesh(q, mat[k]); m.castShadow = !/turf|mulch|gravel/.test(k); m.receiveShadow = true; g.add(m); }
  return g;
}

// the front yard's new planting on one 1024 px atlas of 4 x 4 tiles, so all of it draws at once: 0-1 Pringle yew,
// 2-3 dwarf yaupon, 4-5 foxtail fern plumes (base at the bottom), 6 white, 7 pink and 8 mixed annual colour,
// 9-10 oak leaves (drawn for the live oaks, now the climbing rose's), 11 trailing ivy (hanging from the top), 12 a spike for the pots
function foliageAtlas() {
  const S = 1024, T = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d');
  const tile = (i, seed, draw) => { c.save(); c.translate((i % 4) * T, Math.floor(i / 4) * T); c.beginPath(); c.rect(5, 5, T - 10, T - 10); c.clip(); draw(rand(seed)); c.restore(); };
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  const leafE = (x, y, a, L, W, fill, rib) => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = fill; c.beginPath(); c.ellipse(0, 0, L / 2, W / 2, 0, 0, Math.PI * 2); c.fill();
    if (rib) { c.strokeStyle = rib; c.lineWidth = 0.9; c.beginPath(); c.moveTo(-L / 2, 0); c.lineTo(L / 2, 0); c.stroke(); } c.restore(); };
  const yew = light => r => { const pal = ['#1d3a20', '#244626', '#2c522c', '#1a331c', '#355f33', '#2a4a2a'], tip = light ? ['#6f9f52', '#7fae5e'] : ['#55834a', '#628f4f'];
    for (let s = 0; s < 7; s++) { const a = s * 0.898 + r() * 0.5, len = T * (0.26 + r() * 0.16), ex = T / 2 + Math.cos(a) * len, ey = T / 2 + Math.sin(a) * len;
      c.strokeStyle = '#3c3a26'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(T / 2, T / 2); c.lineTo(ex, ey); c.stroke();
      for (let k = 0; k < 15; k++) { const t = 0.15 + 0.85 * k / 15, px = T / 2 + Math.cos(a) * len * t, py = T / 2 + Math.sin(a) * len * t;
        for (const sd of [-1, 1]) { const la = a + sd * (0.5 + r() * 0.4), L = (15 + r() * 9) * (1.05 - t * 0.3), W = 3.4 + r() * 1.5;
          leafE(px + Math.cos(la) * L * 0.5, py + Math.sin(la) * L * 0.5, la, L, W, t > 0.8 ? pick(r, tip) : pick(r, pal), 'rgba(150,185,130,0.22)'); } } } };
  const yaupon = r => { const pal = ['#4a6a33', '#56773a', '#3e5c2c', '#618443', '#4f6f36', '#6b8c48', '#43622f'], tw = [];
    c.strokeStyle = '#6b6552'; c.lineWidth = 1.4;
    for (let s = 0; s < 9; s++) { const a = r() * Math.PI * 2, len = T * (0.2 + r() * 0.22); tw.push([a, len]); c.beginPath(); c.moveTo(T / 2, T / 2); c.lineTo(T / 2 + Math.cos(a) * len, T / 2 + Math.sin(a) * len); c.stroke(); }
    for (let i = 0; i < 230; i++) { const [a, len] = pick(r, tw), t = Math.pow(r(), 0.7), px = T / 2 + Math.cos(a) * len * t + (r() - 0.5) * 18, py = T / 2 + Math.sin(a) * len * t + (r() - 0.5) * 18;
      const L = 11 + r() * 6, W = L * (0.5 + r() * 0.12); leafE(px, py, r() * Math.PI * 2, L, W, pick(r, pal), null);
      c.fillStyle = 'rgba(255,255,240,0.12)'; c.beginPath(); c.ellipse(px - 1.5, py - 1.5, L * 0.22, W * 0.18, 0, 0, Math.PI * 2); c.fill(); } };
  const plume = light => r => { const pal = light ? ['#6eaa45', '#7cb850', '#88c15a', '#5e9a3c', '#94c866'] : ['#5e9a3c', '#6eaa45', '#4f8a33', '#7cb850', '#5a9038', '#46802f'];
    c.strokeStyle = '#5a7a35'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(T / 2, T - 6); c.lineTo(T / 2, 14); c.stroke();
    for (let i = 0; i < 1500; i++) { const f = Math.pow(r(), 0.8), y = T - 8 - f * (T - 22); if (f < 0.12) continue;
      const w = T * 0.36 * Math.pow(Math.sin(Math.PI * Math.min(1, (f - 0.1) * 1.05)), 0.55) * (1 - Math.pow(f, 4) * 0.5), off = (r() * 2 - 1) * w, L = 7 + r() * 6;
      const a = -Math.PI / 2 + (off / (w || 1)) * 0.9 + (r() - 0.5) * 0.8;
      c.strokeStyle = Math.abs(off) < w * 0.4 && r() < 0.3 ? '#3f6f2a' : pick(r, pal); c.lineWidth = 1.3;
      c.beginPath(); c.moveTo(T / 2 + off, y); c.lineTo(T / 2 + off + Math.cos(a) * L, y + Math.sin(a) * L); c.stroke(); } };
  const flowers = (cols, eye) => r => { const lv = ['#355f2e', '#3f6c35', '#2e5428', '#4a7a3c'];
    for (let i = 0; i < 22; i++) { const a = r() * Math.PI * 2, d = r() * T * 0.36; leafE(T / 2 + Math.cos(a) * d, T / 2 + Math.sin(a) * d, a, 26 + r() * 14, 14 + r() * 6, pick(r, lv), 'rgba(170,200,150,0.25)'); }
    for (let i = 0; i < 10; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * T * 0.3, x = T / 2 + Math.cos(a) * d, y = T / 2 + Math.sin(a) * d, R = 15 + r() * 7, col = pick(r, cols), a0 = r() * 6.28;
      for (let k = 0; k < 5; k++) { const pa = a0 + k * Math.PI * 2 / 5; c.save(); c.translate(x + Math.cos(pa) * R * 0.45, y + Math.sin(pa) * R * 0.45); c.rotate(pa);
        const gr = c.createRadialGradient(-R * 0.3, 0, 1, 0, 0, R * 0.6); gr.addColorStop(0, col[1]); gr.addColorStop(1, col[0]); c.fillStyle = gr;
        c.beginPath(); c.ellipse(0, 0, R * 0.55, R * 0.42, 0, 0, Math.PI * 2); c.fill(); c.restore(); }
      c.fillStyle = eye; c.beginPath(); c.arc(x, y, R * 0.16, 0, Math.PI * 2); c.fill(); } };
  const oak = r => { const pal = ['#28441f', '#2f4f25', '#38592c', '#244020', '#42623a', '#334f28'], under = ['#7d8f6a', '#8a9a76'], tw = [];
    c.strokeStyle = '#4a4236'; c.lineWidth = 2;
    for (let s = 0; s < 6; s++) { const a = r() * Math.PI * 2, len = T * (0.25 + r() * 0.2); tw.push([a, len]); c.beginPath(); c.moveTo(T / 2, T / 2);
      c.quadraticCurveTo(T / 2 + Math.cos(a + 0.3) * len * 0.5, T / 2 + Math.sin(a + 0.3) * len * 0.5, T / 2 + Math.cos(a) * len, T / 2 + Math.sin(a) * len); c.stroke(); }
    for (let i = 0; i < 95; i++) { const [a, len] = pick(r, tw), t = 0.25 + r() * 0.8, px = T / 2 + Math.cos(a) * len * t, py = T / 2 + Math.sin(a) * len * t, la = a + (r() - 0.5) * 2.2, L = 19 + r() * 9;
      leafE(px + Math.cos(la) * L * 0.45, py + Math.sin(la) * L * 0.45, la, L, L * (0.42 + r() * 0.08), r() < 0.14 ? pick(r, under) : pick(r, pal), 'rgba(160,180,130,0.3)');
      c.fillStyle = 'rgba(255,255,245,0.1)'; c.beginPath(); c.ellipse(px + Math.cos(la) * L * 0.4, py + Math.sin(la) * L * 0.4 - 2, L * 0.25, L * 0.08, la, 0, Math.PI * 2); c.fill(); } };
  const ivy = r => { const pal = ['#2f5a2a', '#3d6e34', '#285024', '#46793a'], pts = []; let x = T / 2, y = 8;
    while (y < T - 16) { x = Math.max(60, Math.min(T - 60, x + (r() - 0.5) * 18)); y += 14; pts.push([x, y]); }
    c.strokeStyle = '#5a5a38'; c.lineWidth = 2; c.beginPath(); c.moveTo(T / 2, 6); for (const [px, py] of pts) c.lineTo(px, py); c.stroke();
    pts.forEach(([px, py], i) => { const L = 26 + r() * 10 - i * 0.6, lx = px + (i % 2 ? 1 : -1) * L * 0.55, ly = py + 4;
      c.fillStyle = pick(r, pal); c.beginPath();
      for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = (k % 2 ? 0.28 : 0.5) * L; k ? c.lineTo(lx + Math.cos(a) * rr, ly + Math.sin(a) * rr) : c.moveTo(lx + Math.cos(a) * rr, ly + Math.sin(a) * rr); }
      c.closePath(); c.fill(); c.strokeStyle = 'rgba(200,220,180,0.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(lx, ly); c.lineTo(lx, ly - L * 0.4); c.stroke(); }); };
  const spike = r => { const pal = ['#4d6b3a', '#5c7a45', '#3f5a30', '#6b8a50', '#7a6a3a'];
    for (let i = 0; i < 26; i++) { const a = -Math.PI / 2 + (r() - 0.5) * 1.5, L = T * (0.55 + r() * 0.38), w = 5 + r() * 4, bx = T / 2 + (r() - 0.5) * 10, by = T - 6;
      const tx = bx + Math.cos(a) * L, ty = by + Math.sin(a) * L, mx = bx + Math.cos(a) * L * 0.5, my = by + Math.sin(a) * L * 0.55;
      c.fillStyle = pick(r, pal); c.beginPath(); c.moveTo(bx - w / 2, by); c.quadraticCurveTo(mx - w * 0.3, my, tx, ty); c.quadraticCurveTo(mx + w * 0.3, my, bx + w / 2, by); c.closePath(); c.fill(); } };
  const WHITE = [['#f1efe6', '#fffef8'], ['#e9e7df', '#fbfaf3']], PINK = [['#e0709c', '#f6b3cc'], ['#d6578a', '#f19bbd'], ['#ea86ad', '#fbd0e0']];
  tile(0, 501, yew(false)); tile(1, 502, yew(true)); tile(2, 503, yaupon); tile(3, 504, yaupon); tile(4, 505, plume(false)); tile(5, 506, plume(true));
  tile(6, 507, flowers(WHITE, '#f2c230')); tile(7, 508, flowers(PINK, '#f4c63a')); tile(8, 509, flowers([...WHITE, PINK[0], ['#b8336f', '#e07aa6']], '#f2c230'));
  tile(9, 510, oak); tile(10, 511, oak); tile(11, 512, ivy); tile(12, 513, spike);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// Black Star gravel: dark charcoal and blue-black crushed stone, 3/8 to 3/4 in, a few paler pieces (3 ft tile); also its own bump
function gravelTex() {
  const S = 1024, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'), r = rand(3131);
  c.fillStyle = '#121214'; c.fillRect(0, 0, S, S);
  const tones = [[40, 41, 45], [48, 49, 54], [58, 59, 64], [33, 34, 37], [70, 71, 75], [52, 50, 51], [44, 46, 53], [92, 92, 95]];
  for (let i = 0; i < 5600; i++) {
    const x = r() * S, y = r() * S, R = 6 + r() * 9, n = 5 + Math.floor(r() * 3), a0 = r() * 6.283, t = tones[Math.floor(r() * (r() < 0.93 ? 7 : 8))], k = 0.85 + r() * 0.35, pts = [];
    for (let j = 0; j < n; j++) { const a = a0 + j * 6.283 / n + (r() - 0.5) * 0.7, rr = R * (0.65 + r() * 0.4); pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
    const lit = t.map(v => Math.min(255, Math.round(v * k * 1.55))).join(','), dk = t.map(v => Math.round(v * k * 0.55)).join(',');
    for (const dx of x < R * 1.5 ? [0, S] : x > S - R * 1.5 ? [0, -S] : [0]) for (const dy of y < R * 1.5 ? [0, S] : y > S - R * 1.5 ? [0, -S] : [0]) {
      c.save(); c.translate(x + dx, y + dy); const gr = c.createLinearGradient(-R * 0.7, -R * 0.7, R * 0.7, R * 0.7); gr.addColorStop(0, `rgb(${lit})`); gr.addColorStop(1, `rgb(${dk})`);
      c.fillStyle = gr; c.beginPath(); pts.forEach(([px, py], j) => (j ? c.lineTo(px, py) : c.moveTo(px, py))); c.closePath(); c.fill(); c.restore(); }
  }
  for (let i = 0; i < 1800; i++) { c.fillStyle = r() < 0.7 ? 'rgba(150,152,158,0.5)' : 'rgba(225,225,228,0.55)'; c.fillRect(r() * S, r() * S, 1 + r() * 1.5, 1 + r() * 1.5); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// leaf sprays on a transparent ground: holly (spined, glossy, a few berries), Sunshine Ligustrum (small golden ovals),
// star jasmine (dark glossy ovals with white star flowers)
function sprayTexOf(seed, kind) {
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'), r = rand(seed);
  const pal = { holly: ['#1c381c', '#234423', '#2b5229', '#183018', '#33602f', '#1f3f22'],
    ligustrum: ['#c9bf34', '#b9b52e', '#d8cf55', '#a5ad31', '#e2d660', '#93a33a', '#cfc443'],
    jasmine: ['#1f4220', '#28502a', '#2f5d2e', '#22462a', '#3a6a35'] }[kind];
  const L0 = kind === 'holly' ? 17 : kind === 'ligustrum' ? 11 : 12, N = kind === 'holly' ? 110 : 150;
  c.strokeStyle = kind === 'ligustrum' ? '#6b6a2e' : '#3a3324'; c.lineWidth = 2;
  for (let s = 0; s < 5; s++) { const a = s * 1.25 + r(); c.beginPath(); c.moveTo(S / 2, S / 2); c.lineTo(S / 2 + Math.cos(a) * S * 0.42, S / 2 + Math.sin(a) * S * 0.42); c.stroke(); }
  for (let i = 0; i < N; i++) {
    const a = r() * Math.PI * 2, d = Math.pow(r(), 0.6) * S * 0.42, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d, L = L0 * (0.75 + r() * 0.5);
    c.save(); c.translate(x, y); c.rotate(r() * Math.PI * 2); c.fillStyle = pal[Math.floor(r() * pal.length)];
    c.beginPath();
    if (kind === 'holly') {                                        // a spined outline: points out along both edges
      c.moveTo(-L, 0); for (let k = 1; k <= 5; k++) { const xx = -L + k * L * 2 / 6; c.lineTo(xx - L * 0.12, -L * 0.42); c.lineTo(xx, -L * 0.62 * Math.sin(Math.PI * k / 6) - 2); }
      c.lineTo(L, 0); for (let k = 5; k >= 1; k--) { const xx = -L + k * L * 2 / 6; c.lineTo(xx + L * 0.12, L * 0.42); c.lineTo(xx, L * 0.62 * Math.sin(Math.PI * k / 6) + 2); }
      c.closePath();
    } else c.ellipse(0, 0, L, L * 0.5, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.09)'; c.beginPath(); c.ellipse(-L * 0.2, -L * 0.12, L * 0.5, L * 0.14, 0, 0, Math.PI * 2); c.fill();   // gloss
    c.strokeStyle = 'rgba(10,25,10,0.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-L, 0); c.lineTo(L, 0); c.stroke(); c.restore();
  }
  if (kind === 'holly') for (let i = 0; i < 7; i++) { const x = S * (0.25 + r() * 0.5), y = S * (0.25 + r() * 0.5);
    for (let k = 0; k < 3; k++) { c.fillStyle = k ? '#a3121a' : '#c8202a'; c.beginPath(); c.arc(x + (r() - 0.5) * 10, y + (r() - 0.5) * 10, 3.5, 0, Math.PI * 2); c.fill(); } }
  if (kind === 'jasmine') for (let i = 0; i < 16; i++) { const x = S * (0.15 + r() * 0.7), y = S * (0.15 + r() * 0.7), R = 6 + r() * 3, a0 = r();
    c.fillStyle = '#fbfaf3'; for (let k = 0; k < 5; k++) { const a = a0 + k * Math.PI * 2 / 5; c.save(); c.translate(x, y); c.rotate(a + 0.35); c.beginPath(); c.ellipse(R * 0.55, 0, R * 0.55, R * 0.24, 0, 0, Math.PI * 2); c.fill(); c.restore(); }
    c.fillStyle = '#e9e2b8'; c.beginPath(); c.arc(x, y, 1.6, 0, Math.PI * 2); c.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// turf and sod: dense blades in many greens over a darker thatch (4 ft tile); also its own bump
function turfTex() {
  // owner, 18 Dec 2026 ("as high-resolution as possible"): blades you can make out from the walk - broad, flat and
  // pointed, lying every way - over a shadowed thatch, with soft greener and yellower patches (4 ft tile)
  const S = 1024, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'), r = rand(5151);
  const wrap = (x, y, R, f) => { for (const dx of x < R ? [0, S] : x > S - R ? [0, -S] : [0]) for (const dy of y < R ? [0, S] : y > S - R ? [0, -S] : [0]) f(x + dx, y + dy); };
  c.fillStyle = '#3c6229'; c.fillRect(0, 0, S, S);
  for (let i = 0; i < 240; i++) { const x = r() * S, y = r() * S, R = 30 + r() * 110, k = r(), t = k < 0.45 ? '46,80,32' : k < 0.75 ? '96,124,56' : '70,108,42';
    wrap(x, y, R, (px, py) => { const g = c.createRadialGradient(px, py, 0, px, py, R); g.addColorStop(0, `rgba(${t},0.5)`); g.addColorStop(1, `rgba(${t},0)`); c.fillStyle = g; c.fillRect(px - R, py - R, 2 * R, 2 * R); }); }
  for (let i = 0; i < 12000; i++) { c.fillStyle = r() < 0.75 ? 'rgba(22,40,16,0.55)' : 'rgba(92,80,50,0.45)'; c.fillRect(r() * S, r() * S, 2 + r() * 3, 2 + r() * 3); }
  const cols = ['#3b6628', '#447230', '#4d7e35', '#57893b', '#619341', '#6b9b45', '#76a64d', '#82ae55', '#5a7d33', '#8b9e4a'];
  for (let i = 0; i < 38000; i++) {
    const x = r() * S, y = r() * S, L = 14 + r() * 20, W = 2.2 + r() * 2.4, a = r() * Math.PI * 2, d = i / 38000, ca = Math.cos(a), sa = Math.sin(a);
    const col = cols[Math.min(cols.length - 1, Math.floor(r() * 6 + d * 4))], lit = d > 0.55 && r() < 0.45;   // the later blades lie on top: lighter
    wrap(x, y, L, (px, py) => {
      c.setTransform(ca, sa, -sa, ca, px, py); c.fillStyle = col; c.beginPath(); c.moveTo(0, -W / 2);
      c.quadraticCurveTo(L * 0.55, -W * 0.6, L, 0); c.quadraticCurveTo(L * 0.55, W * 0.6, 0, W / 2); c.closePath(); c.fill();
      if (lit) { c.strokeStyle = 'rgba(205,228,155,0.35)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(1, 0); c.lineTo(L * 0.85, 0); c.stroke(); } });
  }
  c.setTransform(1, 0, 0, 1, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// the steps: pale cast limestone, fine speckle, a few pores and soft clouding (3 ft tile); also its own bump
function stepStoneTex() {
  const S = 1024, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'), r = rand(2424);
  c.fillStyle = '#e3ddd0'; c.fillRect(0, 0, S, S);
  for (let i = 0; i < 180; i++) { const x = r() * S, y = r() * S, R = 40 + r() * 140, g = c.createRadialGradient(x, y, 0, x, y, R);
    const t = r() < 0.5 ? '205,196,178' : '240,236,226'; g.addColorStop(0, `rgba(${t},0.35)`); g.addColorStop(1, `rgba(${t},0)`);
    for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { c.save(); c.translate(dx, dy); c.fillStyle = g; c.fillRect(x - R, y - R, 2 * R, 2 * R); c.restore(); } }
  for (let i = 0; i < 26000; i++) { const x = r() * S, y = r() * S, v = r(); c.fillStyle = v < 0.45 ? 'rgba(150,140,122,0.45)' : v < 0.8 ? 'rgba(250,248,242,0.6)' : 'rgba(120,110,95,0.5)';
    c.fillRect(x, y, 1 + r() * 1.6, 1 + r() * 1.6); }
  for (let i = 0; i < 500; i++) { const x = r() * S, y = r() * S; c.fillStyle = 'rgba(110,100,86,0.45)'; c.beginPath(); c.arc(x, y, 1 + r() * 2.2, 0, Math.PI * 2); c.fill(); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// shredded hardwood mulch, warm brown (4 ft tile)
function mulchTex() {
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'), r = rand(7007);
  c.fillStyle = '#6b5440'; c.fillRect(0, 0, S, S);
  const cols = ['#4a3a2c', '#5b4633', '#7a6047', '#8a6f52', '#3d3024', '#9a7d5e', '#664f3a'];
  for (let i = 0; i < 9000; i++) { const x = r() * S, y = r() * S, L = 4 + r() * 10, a = r() * Math.PI;
    c.strokeStyle = cols[Math.floor(r() * cols.length)]; c.lineWidth = 1.5 + r() * 2.5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); c.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// grey-brown bark (owner, 18 Dec 2026: sharper, 256 px): plates split by deep wandering fissures and short cross-cracks,
// tiled up the trunk
function barkTex() {
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'), r = rand(888), TAU = Math.PI * 2;
  c.fillStyle = '#5f5448'; c.fillRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) { const x = r() * S, y = r() * S, w = 6 + r() * 16, h = 14 + r() * 44, k = r(), rot = (r() - 0.5) * 0.2;
    c.fillStyle = k < 0.5 ? 'rgba(128,116,100,0.45)' : k < 0.8 ? 'rgba(152,142,126,0.4)' : 'rgba(80,70,58,0.5)';
    for (const dx of [0, S, -S]) for (const dy of [0, S, -S]) { c.beginPath(); c.ellipse(x + dx, y + dy, w / 2, h / 2, rot, 0, TAU); c.fill(); } }
  for (let i = 0; i < 100; i++) { const x0 = r() * S, ph = r() * TAU, amp = 1.5 + r() * 3;
    c.strokeStyle = `rgba(28,22,18,${(0.45 + r() * 0.45).toFixed(2)})`; c.lineWidth = 1.2 + r() * 3.2;
    for (const dx of [0, S, -S]) { c.beginPath();
      for (let y = 0; y <= S; y += 4) { const xx = x0 + dx + Math.sin(y / S * TAU * 3 + ph) * amp + Math.sin(y / S * TAU * 11 + ph * 2) * 0.8; if (y) c.lineTo(xx, y); else c.moveTo(xx, y); }
      c.stroke(); } }
  for (let i = 0; i < 170; i++) { const x = r() * S, y = r() * S, L = 4 + r() * 10, jy = (r() - 0.5) * 3; c.strokeStyle = 'rgba(32,26,22,0.6)'; c.lineWidth = 1 + r() * 1.5;
    for (const dx of [0, S, -S]) for (const dy of [0, S, -S]) { c.beginPath(); c.moveTo(x + dx, y + dy); c.lineTo(x + dx + L, y + dy + jy); c.stroke(); } }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.repeat.set(2, 6); return t;
}

function chopStone() {
  // owner, 13 Dec 2026 (presentation p.9): "Farmhouse Blend" stone in white with white mortar - off-white, faintly cool,
  // rock-faced irregular blocks; 2048 px over the 6.5 ft tile
  const S = 2048, PF = S / 4, cv = document.createElement('canvas'), bv = document.createElement('canvas');
  cv.width = cv.height = bv.width = bv.height = S;
  const c = cv.getContext('2d'), b = bv.getContext('2d'), r = rand(1234);
  const tones = ['#eceae5', '#e6e4de', '#f2f0eb', '#e2dfd8', '#ebe7df', '#dddbd5', '#efece6', '#e5e2db', '#d9d7d1', '#e9e8e4'];
  c.fillStyle = '#c4c1ba'; c.fillRect(0, 0, S, S); b.fillStyle = '#202020'; b.fillRect(0, 0, S, S);
  const rows = []; let y = 0;
  while (y < S) { const h = Math.round((0.24 + 0.5 * r() * r() + 0.1 * r()) * PF); rows.push([y, h]); y += h; }
  const k = S / y; let acc = 0; for (const rw of rows) { rw[1] = Math.round(rw[1] * k); rw[0] = acc; acc += rw[1]; }
  rows[rows.length - 1][1] += S - acc;
  const poly = (ctx, x, y0, w, h, g, j) => {             // a slightly irregular four-to-six sided stone face
    const pts = [[x + g, y0 + g], [x + w * (0.3 + 0.4 * r()), y0 + g + (r() - 0.5) * j], [x + w - g, y0 + g],
      [x + w - g + (r() - 0.5) * j, y0 + h * (0.35 + 0.3 * r())], [x + w - g, y0 + h - g],
      [x + w * (0.3 + 0.4 * r()), y0 + h - g + (r() - 0.5) * j], [x + g, y0 + h - g], [x + g + (r() - 0.5) * j, y0 + h * (0.35 + 0.3 * r())]];
    ctx.beginPath(); pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.closePath();
  };
  const stone = (x0, y0, w, h) => {
    const g = 9 + 5 * r(), tone = tones[Math.floor(r() * tones.length)], jit = Math.min(w, h) * 0.08, seed = r() * 1e6;
    for (const dx of [0, -S]) {                            // wrap horizontally so the tile repeats
      const x = x0 + dx; if (x + w < 0 || x > S) continue;
      const rr = rand(seed);
      c.save(); poly(c, x, y0, w, h, g, jit); c.fillStyle = tone; c.fill(); c.clip();
      for (let i = 0; i < w * h / 70; i++) {               // rock-face speckle, pits and quartz glints
        const px = x + rr() * w, py = y0 + rr() * h, d = rr();
        c.fillStyle = d < 0.45 ? `rgba(110,106,100,${0.08 + 0.14 * rr()})` : d < 0.9 ? `rgba(255,255,252,${0.12 + 0.18 * rr()})` : `rgba(196,186,166,${0.1 + 0.1 * rr()})`;
        c.fillRect(px, py, 1 + 4 * rr(), 1 + 3 * rr());
      }
      for (let i = 0; i < 4; i++) {                         // soft cloudy patches across the face
        const cx = x + rr() * w, cy = y0 + rr() * h, rad = Math.max(w, h) * (0.2 + 0.3 * rr());
        const cg = c.createRadialGradient(cx, cy, 0, cx, cy, rad); const dark = rr() < 0.5;
        cg.addColorStop(0, dark ? 'rgba(150,146,140,0.2)' : 'rgba(255,255,250,0.16)'); cg.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = cg; c.fillRect(x, y0, w, h);
      }
      const sh = c.createLinearGradient(0, y0, 0, y0 + h);  // rough face: lit top edge, shaded underside
      sh.addColorStop(0, 'rgba(255,255,252,0.32)'); sh.addColorStop(0.16, 'rgba(255,255,252,0)');
      sh.addColorStop(0.75, 'rgba(96,92,86,0)'); sh.addColorStop(1, 'rgba(96,92,86,0.42)');
      c.fillStyle = sh; c.fillRect(x, y0, w, h); c.restore();
      // bump: domed face with chisel relief; mortar stays low
      b.save(); poly(b, x, y0, w, h, g, jit); b.clip();
      const gb = b.createRadialGradient(x + w / 2, y0 + h / 2, 2, x + w / 2, y0 + h / 2, Math.max(w, h) * 0.7);
      gb.addColorStop(0, '#f2f2f2'); gb.addColorStop(1, '#8e8e8e'); b.fillStyle = gb; b.fillRect(x, y0, w, h);
      for (let i = 0; i < w * h / 120; i++) { b.fillStyle = rr() < 0.5 ? '#6a6a6a' : '#ffffff'; b.fillRect(x + rr() * w, y0 + rr() * h, 2 + 7 * rr(), 2 + 5 * rr()); }
      b.restore();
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

// firebrick in a herringbone, 2 ft square tile: a soft grey (owner, 13 Dec 2026: the firebox reads greyer)
// a true herringbone: 9 x 2 1/4 in bricks interlocked end to side, laid on the diagonal (the owner's site photos)
function brickTile(at, seed) {
  const S = 512, N = 8, k = S / N, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d'), r = rand(seed); c.fillStyle = '#96938e'; c.fillRect(0, 0, S, S);
  for (const [x, y, w, h] of at(N)) {
    const v = 198 + Math.floor(r() * 24), sp = Array.from({ length: 60 }, () => [r(), r(), r()]);
    for (const dx of [0, -S]) for (const dy of [0, -S]) { const X = x * k + dx, Y = y * k + dy, W = w * k, H = h * k; if (X + W < 0 || Y + H < 0) continue;
      c.fillStyle = `rgb(${v},${v - 3},${v - 8})`; c.fillRect(X + 3, Y + 3, W - 6, H - 6);
      for (const [a, b, d] of sp) { c.fillStyle = d < 0.5 ? 'rgba(80,78,74,0.10)' : 'rgba(255,255,255,0.12)'; c.fillRect(X + 4 + a * (W - 11), Y + 4 + b * (H - 11), 3, 3); } }
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function herringbone() {
  const t = brickTile(N => { const n = N / 2, out = []; for (let y = 0; y < N; y++) { out.push([y % N, y, n, 1]); out.push([y, (y + 1) % N, 1, n]); } return out; }, 77);
  t.repeat.setScalar(2 / 1.5); t.rotation = Math.PI / 4; return t;              // callers lay it on a 2 ft tile; it repeats every 18 in
}
const firebrickFloor = () => brickTile(N => { const out = []; for (let y = 0; y < N; y += 2) for (let x = 0; x < N; x += 4) out.push([x + (y % 4 ? 2 : 0), y, 4, 2]); return out; }, 78);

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

// a white oak picture-frame moulding for a TV facing +x: four mitred-looking rails, face from x0 to x1
// owner, 15 Dec 2026 (second pass): the TV frames in white oak to match the cabinetry - a light, straight-grained rift oak
let oakGrain = null;
function tvFrameMat(clip) {
  if (!oakGrain) { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 512; const c = cv.getContext('2d'), r = rand(311);
    c.fillStyle = '#c9a97f'; c.fillRect(0, 0, 64, 512);
    for (let i = 0; i < 90; i++) { const x = r() * 64; c.fillStyle = r() < 0.6 ? `rgba(150,118,80,${0.08 + 0.14 * r()})` : `rgba(226,204,170,${0.1 + 0.12 * r()})`; c.fillRect(x, 0, 0.5 + 1.5 * r(), 512); }
    oakGrain = new THREE.CanvasTexture(cv); oakGrain.colorSpace = THREE.SRGBColorSpace; oakGrain.wrapS = oakGrain.wrapT = THREE.RepeatWrapping; oakGrain.anisotropy = 8; }
  return new THREE.MeshStandardMaterial({ map: oakGrain, color: '#e8dccb', roughness: 0.62, clippingPlanes: [clip] });
}
function tvFrame(x0, x1, yc, zc, w, h, fr) {
  const out = [], bx = (a, b, c, d, e, f) => { const g = new THREE.BoxGeometry(b - a, d - c, f - e); g.translate((a + b) / 2, (c + d) / 2, (e + f) / 2); out.push(g); };
  const z0 = zc - w / 2, z1 = zc + w / 2, y0 = yc - h / 2, y1 = yc + h / 2, lip = 0.25 / 12;
  bx(x0 - 0.01, x1, y1 - lip, y1 + fr, z0 - fr, z1 + fr); bx(x0 - 0.01, x1, y0 - fr, y0 + lip, z0 - fr, z1 + fr);
  bx(x0 - 0.01, x1, y0 + lip, y1 - lip, z0 - fr, z0 + lip); bx(x0 - 0.01, x1, y0 + lip, y1 - lip, z1 - lip, z1 + fr);
  // a raised bead round the inner edge
  const bead = (x1 - x0) * 0.35;
  bx(x1, x1 + bead * 0.4, y1 - lip, y1 + fr * 0.35, z0 - lip, z1 + lip); bx(x1, x1 + bead * 0.4, y0 - fr * 0.35, y0 + lip, z0 - lip, z1 + lip);
  bx(x1, x1 + bead * 0.4, y0 + lip, y1 - lip, z0 - fr * 0.35, z0 + lip); bx(x1, x1 + bead * 0.4, y0 + lip, y1 - lip, z1 - lip, z1 + fr * 0.35);
  return out;
}

// 3 x 6 in white subway in running bond, 4 tiles by 4 rows (2 ft x 1.04 ft): a warm white near the Taj Mahal's ground,
// each tile a touch different, softly cushioned edges, fine pale grout; with a bump map for the cushion
function subwayTex() {
  const Wp = 1024, Hp = 533, cv = document.createElement('canvas'), bv = document.createElement('canvas');
  cv.width = bv.width = Wp; cv.height = bv.height = Hp; const c = cv.getContext('2d'), b = bv.getContext('2d'), r = rand(909);
  c.fillStyle = '#d9d4cb'; c.fillRect(0, 0, Wp, Hp); b.fillStyle = '#5a5a5a'; b.fillRect(0, 0, Wp, Hp);
  const tw = Wp / 4, th = Hp / 4, gj = 2.2;
  for (let row = 0; row < 4; row++) { const off = row % 2 ? tw / 2 : 0, y = Hp - (row + 1) * th;
    for (let k = -1; k < 5; k++) { const x = k * tw + off, v = 236 + Math.floor(r() * 10), warm = r() * 4;
      c.fillStyle = `rgb(${v + 2},${v - 1 - warm * 0.5},${v - 6 - warm})`; c.fillRect(x + gj, y + gj, tw - 2 * gj, th - 2 * gj);
      const gx = c.createLinearGradient(x, 0, x + tw, 0); gx.addColorStop(0, 'rgba(150,140,124,0.18)'); gx.addColorStop(0.06, 'rgba(0,0,0,0)');
      gx.addColorStop(0.94, 'rgba(0,0,0,0)'); gx.addColorStop(1, 'rgba(150,140,124,0.18)'); c.fillStyle = gx; c.fillRect(x + gj, y + gj, tw - 2 * gj, th - 2 * gj);
      const gy = c.createLinearGradient(0, y, 0, y + th); gy.addColorStop(0, 'rgba(255,255,255,0.35)'); gy.addColorStop(0.12, 'rgba(0,0,0,0)');
      gy.addColorStop(0.86, 'rgba(0,0,0,0)'); gy.addColorStop(1, 'rgba(140,130,114,0.22)'); c.fillStyle = gy; c.fillRect(x + gj, y + gj, tw - 2 * gj, th - 2 * gj);
      for (let i = 0; i < 3; i++) { const cx = x + r() * tw, cy = y + r() * th, rad = 20 + 50 * r(), cg = c.createRadialGradient(cx, cy, 0, cx, cy, rad);
        cg.addColorStop(0, `rgba(${r() < 0.5 ? '255,255,252' : '214,204,188'},0.12)`); cg.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = cg; c.fillRect(x, y, tw, th); }
      const bg = b.createRadialGradient(x + tw / 2, y + th / 2, 4, x + tw / 2, y + th / 2, tw * 0.62); bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.8, '#e6e6e6'); bg.addColorStop(1, '#9a9a9a');
      b.fillStyle = bg; b.fillRect(x + gj, y + gj, tw - 2 * gj, th - 2 * gj); } }
  const mk = (cnv, srgb) => { const t = new THREE.CanvasTexture(cnv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: mk(cv, true), bump: mk(bv, false) };
}

// TX Buff honed limestone: a muted grey-buff (owner's showroom photo, 15 Dec 2026), soft cloudy mottling, fine
// fossil-shell grain and faint bedding; 1024 px over a 3 ft tile, with a matching bump map
function limestoneTex() {
  const S = 1024, cv = document.createElement('canvas'), bv = document.createElement('canvas');
  cv.width = cv.height = bv.width = bv.height = S;
  const c = cv.getContext('2d'), b = bv.getContext('2d'), r = rand(4417);
  c.fillStyle = '#a69475'; c.fillRect(0, 0, S, S); b.fillStyle = '#808080'; b.fillRect(0, 0, S, S);
  const wrap = (x, y, rad, f) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
    const X = x + dx, Y = y + dy; if (X + rad < 0 || X - rad > S || Y + rad < 0 || Y - rad > S) continue; f(X, Y); } };
  const blob = (n, r0, r1, cols, a0, a1) => { for (let i = 0; i < n; i++) {
    const x = r() * S, y = r() * S, rad = r0 + (r1 - r0) * r(), col = cols[Math.floor(r() * cols.length)], a = a0 + (a1 - a0) * r();
    wrap(x, y, rad, (X, Y) => { const g = c.createRadialGradient(X, Y, 0, X, Y, rad);
      g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(X - rad, Y - rad, 2 * rad, 2 * rad); }); } };
  blob(40, 180, 420, ['138,124,98', '184,170,140', '158,148,128', '176,156,120'], 0.12, 0.24);   // broad cloudy tone
  blob(160, 30, 110, ['128,116,92', '192,178,150', '152,142,122'], 0.06, 0.16);                  // smaller drifts
  for (let i = 0; i < 9; i++) {                             // faint wavy bedding lines
    const y0 = r() * S, amp = 6 + 14 * r(), ph = r() * 6.3, k = (1 + Math.floor(r() * 3)) * 2 * Math.PI / S;
    c.strokeStyle = r() < 0.5 ? 'rgba(128,118,98,0.10)' : 'rgba(214,204,182,0.12)'; c.lineWidth = 1 + 3 * r();
    for (const dy of [-S, 0, S]) { c.beginPath(); for (let x = 0; x <= S; x += 8) { const y = y0 + dy + amp * Math.sin(k * x + ph); x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); } }
  for (let i = 0; i < 26000; i++) {                         // fine grain: dark pores and pale shell fragments
    const x = r() * S, y = r() * S, d = r();
    if (d < 0.55) { c.fillStyle = `rgba(96,86,68,${0.10 + 0.22 * r()})`; c.fillRect(x, y, 1 + r() * 1.6, 1 + r() * 1.6);
      b.fillStyle = 'rgba(40,40,40,0.5)'; b.fillRect(x, y, 1.5, 1.5); }
    else if (d < 0.9) { c.fillStyle = `rgba(222,212,190,${0.12 + 0.22 * r()})`; c.fillRect(x, y, 1 + r() * 2, 1 + r() * 1.5); }
    else { c.save(); c.translate(x, y); c.rotate(r() * Math.PI); c.fillStyle = `rgba(214,202,176,${0.18 + 0.2 * r()})`;
      c.beginPath(); c.ellipse(0, 0, 2 + 4 * r(), 0.8 + 1.2 * r(), 0, 0, Math.PI * 2); c.fill(); c.restore(); }
  }
  for (let i = 0; i < 70; i++) {                            // a few darker fossil hash marks, as in Texas cream/buff stone
    const x = r() * S, y = r() * S; c.save(); c.translate(x, y); c.rotate(r() * Math.PI);
    c.strokeStyle = `rgba(110,98,76,${0.12 + 0.12 * r()})`; c.lineWidth = 1; c.beginPath(); c.arc(0, 0, 3 + 5 * r(), 0, Math.PI * (0.6 + 0.6 * r())); c.stroke(); c.restore(); }
  const mk = (cnv, srgb) => { const t = new THREE.CanvasTexture(cnv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: mk(cv, true), bump: mk(bv, false) };
}

// the living room's bolection surround (Farmhouse Stone SK3): legs and head swept from the drawing's section, mitred at the
// head corners; the face looks along +x from the wall at xW. Section 02, inches from the opening edge (u) and out from the
// wall (d): a 5 in flat band 1 1/4 in proud, then the 10 in bolection - three small steps, a cyma, and the 8 in outer fillet
const MANTEL_PROFILE = (() => {
  const P = [[0, 0], [0, 1.25], [5, 1.25], [5, 4.75], [6.4, 4.75], [6.4, 5.4], [7.9, 5.4], [7.9, 5.7]];
  const cv = new THREE.SplineCurve([[7.9, 5.7], [9.2, 5.84], [10.4, 6.36], [11.3, 7.06], [12.2, 7.48], [13.45, 7.65]].map(([u, d]) => new THREE.Vector2(u, d)));
  const curve = cv.getPoints(16).slice(1).map(v => [v.x, v.y, true]); curve[curve.length - 1][2] = false;
  return [...P, ...curve, [13.6, 7.65], [13.6, 8], [15, 8], [15, 0]];
})();
function livingMantel(xW, zc, y0, clip) {
  const IN = 1 / 12, g = new THREE.Group(), lin = s => Math.pow(Math.max(0, s), 2.2);   // shades are display values; colours are linear
  const hearthTop = y0 + 0.5 * IN, yO = hearthTop + 36.5 * IN, yJ = hearthTop + 41.125 * IN;   // opening head; the 1/4 in joint
  const zL = zc - 20.5 * IN, zR = zc + 20.5 * IN;
  const st = limestoneTex(), TILE = 3;
  // drawn like the rest of the house (albedo x baked light): the light is folded into the vertex colours - a soft key from
  // the room's windows, up and to the left, over a strong ambient, times the corner occlusion
  const stoneM = new THREE.MeshBasicMaterial({ map: st.map, vertexColors: true, clippingPlanes: [clip] });
  const Lk = new THREE.Vector3(0.78, 0.5, 0.38).normalize();
  const lit = n => 0.66 + 0.4 * Math.max(0, n.dot(Lk)) - 0.12 * Math.max(0, -n.y);
  // ---- surround: one geometry, per-vertex shade for the inside corners, the wall line and the leg joints
  const prof = MANTEL_PROFILE.map(([u, d, smooth]) => ({ u: u * IN, d: d * IN, smooth }));
  const segN = [];                                          // 2-D outward normal of each profile segment
  for (let i = 0; i < prof.length - 1; i++) { const du = prof[i + 1].u - prof[i].u, dd = prof[i + 1].d - prof[i].d, l = Math.hypot(du, dd);
    segN.push([-dd / l, du / l]); }
  const arc = [0]; for (let i = 1; i < prof.length; i++) arc.push(arc[i - 1] + Math.hypot(prof[i].u - prof[i - 1].u, prof[i].d - prof[i - 1].d));
  const concave = [[5, 1.25], [6.4, 4.75], [7.9, 5.4], [13.6, 7.65]].map(([u, d]) => [u * IN, d * IN]);
  const shadeAt = (u, d, n) => {                            // soft occlusion in the inside corners and against the wall
    let a = 1; for (const [cu, cd] of concave) a -= 0.2 * Math.max(0, 1 - Math.hypot(u - cu, d - cd) / (1.1 * IN));
    if (Math.abs(n[0]) > 0.9) a -= 0.28 * Math.max(0, 1 - d / (2 * IN));   // returns die into the wall
    if (n[1] > 0.5 && d < 1.3 * IN) a -= 0.05;              // the band sits in the bolection's shadow
    return Math.max(0.45, a);
  };
  const pos = [], nor = [], uv = [], col = [];
  const quad = (A, B, C, D, nA, nB, nC, nD, tA, tB, tC, tD, sA, sB, sC, sD, want) => {
    const e1 = new THREE.Vector3().subVectors(B, A), e2 = new THREE.Vector3().subVectors(C, A), fn = e1.cross(e2);
    if (fn.lengthSq() < 1e-14) { e1.subVectors(C, A); e2.subVectors(D, A); fn.copy(e1.cross(e2)); }
    const tri = fn.dot(want) >= 0 ? [[A, nA, tA, sA], [B, nB, tB, sB], [C, nC, tC, sC], [A, nA, tA, sA], [C, nC, tC, sC], [D, nD, tD, sD]]
      : [[A, nA, tA, sA], [C, nC, tC, sC], [B, nB, tB, sB], [A, nA, tA, sA], [D, nD, tD, sD], [C, nC, tC, sC]];
    for (const [p, n, t, s] of tri) { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(t[0], t[1]); const l = lin(s); col.push(l, l, l); }
  };
  // a member: map(u, d, t) -> point, nmap(nu, nd) -> 3-D normal, rows(u) -> the stations along its length
  const sweep = (map, nmap, rows, joint) => {
    for (let i = 0; i < prof.length - 1; i++) {
      const p0 = prof[i], p1 = prof[i + 1], n = segN[i];
      const nv = k => { const m = prof[k].smooth && k > 0 && k < segN.length               // smooth through the cyma only
          ? [(segN[k - 1][0] + segN[k][0]) / 2, (segN[k - 1][1] + segN[k][1]) / 2] : n;
        const l = Math.hypot(m[0], m[1]); return nmap(m[0] / l, m[1] / l); };
      const n0 = nv(i), n1 = nv(i + 1), want = nmap(n[0], n[1]);
      const r0 = rows(p0.u), r1 = rows(p1.u);
      for (let k = 0; k < r0.length - 1; k++) {
        const jt = t => (joint ? joint(t, p0.u, p1.u) : 1);
        const s00 = shadeAt(p0.u, p0.d, n) * jt(r0[k]) * lit(n0), s01 = shadeAt(p1.u, p1.d, n) * jt(r1[k]) * lit(n1);
        const s11 = shadeAt(p1.u, p1.d, n) * jt(r1[k + 1]) * lit(n1), s10 = shadeAt(p0.u, p0.d, n) * jt(r0[k + 1]) * lit(n0);
        quad(map(p0.u, p0.d, r0[k]), map(p1.u, p1.d, r1[k]), map(p1.u, p1.d, r1[k + 1]), map(p0.u, p0.d, r0[k + 1]),
          n0, n1, n1, n0, [arc[i] / TILE, r0[k] / TILE], [arc[i + 1] / TILE, r1[k] / TILE], [arc[i + 1] / TILE, r1[k + 1] / TILE], [arc[i] / TILE, r0[k + 1] / TILE],
          s00, s01, s11, s10, want);
      }
    }
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z), dj = 0.125 * IN;
  const legRows = u => [hearthTop, hearthTop + 2.5 * IN, yJ - dj, yJ, yJ + dj, yO + u].map(y => Math.min(y, yO + u));
  const legJoint = (y, u0, u1) => (Math.abs(y - yJ) < 1e-6 && Math.min(u0, u1) >= 4.9 * IN ? 0.6 : y === hearthTop ? 0.82 : 1);
  sweep((u, d, y) => V(xW + d, y, zL - u), (nu, nd) => V(nd, 0, -nu), legRows, legJoint);
  sweep((u, d, y) => V(xW + d, y, zR + u), (nu, nd) => V(nd, 0, nu), legRows, legJoint);
  sweep((u, d, z) => V(xW + d, yO + u, z), (nu, nd) => V(nd, nu, 0), u => [zL - u, zR + u]);
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  sg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); sg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  // ---- hearth: 1 1/4 x 20 x 73 in, chamfered, 1/2 in proud of the floor, in three equal pieces
  const hs = new THREE.Shape(), ch = 0.25 * IN, hx0 = xW, hx1 = xW + 20 * IN, hz0 = zc - 36.5 * IN, hz1 = zc + 36.5 * IN;
  hs.moveTo(hx0 + ch, -(hz0 + ch)); hs.lineTo(hx1 - ch, -(hz0 + ch)); hs.lineTo(hx1 - ch, -(hz1 - ch)); hs.lineTo(hx0 + ch, -(hz1 - ch)); hs.closePath();
  const hg = new THREE.ExtrudeGeometry(hs, { depth: 1.25 * IN - 2 * ch, bevelEnabled: true, bevelThickness: ch, bevelSize: ch, bevelSegments: 1 });
  hg.rotateX(-Math.PI / 2); hg.translate(0, hearthTop - 1.25 * IN + ch, 0);
  { const P = hg.attributes.position, N = hg.attributes.normal, U = hg.attributes.uv, C = [];
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      U.setXY(i, (Math.abs(N.getY(i)) > 0.5 ? z : z + y) / TILE, (Math.abs(N.getY(i)) > 0.5 ? x : y + x) / TILE);
      const top = N.getY(i) > 0.5, nearWall = x < xW + 1.5 * IN, inBox = z > zL && z < zR && x < xW + 1 * IN;
      const s = (top ? (inBox ? 0.55 : nearWall ? 0.8 : 1) : 0.92) * lit(new THREE.Vector3(N.getX(i), N.getY(i), N.getZ(i))); const l = lin(s); C.push(l, l, l); }
    hg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); }
  const stone = new THREE.Mesh(mergeGeometries([sg, hg.toNonIndexed()]), stoneM); stone.castShadow = stone.receiveShadow = true; stone.name = 'LivingMantel'; g.add(stone);
  // hearth joints and the dark line where the hearth meets the floor
  const jm = new THREE.MeshBasicMaterial({ color: '#6c6250', clippingPlanes: [clip] }), jg = [];
  for (const zz of [hz0 + (hz1 - hz0) / 3, hz0 + 2 * (hz1 - hz0) / 3]) {
    const p = new THREE.PlaneGeometry(hx1 - hx0 - ch, 0.09 * IN); p.rotateX(-Math.PI / 2); p.translate((hx0 + hx1 - ch) / 2, hearthTop + 0.002, zz); jg.push(p);
    const f = new THREE.PlaneGeometry(0.09 * IN, 1.25 * IN); f.rotateY(Math.PI / 2); f.translate(hx1 + 0.002, hearthTop - 0.6 * IN, zz); jg.push(f); }
  g.add(new THREE.Mesh(mergeGeometries(jg), jm));
  // ---- firebox to suit the 41 x 36 1/2 opening: splayed sides, a back that rolls forward above 20 in, sooted toward the top
  const xB = xW - 16 * IN, bw = 14 * IN, roll = 5 * IN, yR = hearthTop + 20 * IN;
  const half = x => 20.5 * IN + (bw - 20.5 * IN) * (xW - x) / (xW - xB);     // the side planes' half-width at depth x
  const backX = y => (y <= yR ? xB : xB + roll * (y - yR) / (yO - yR));
  const hb = herringbone(), bpos = [], buv = [], bcol = [];
  const soot = y => { const t = (y - hearthTop) / (yO - hearthTop); return 0.6 - 0.2 * t - 0.32 * t * t; };
  const fquad = (A, B, C, D, ta, tb, tc, td, sa, sb, sc, sd) => { for (const [p, t, s] of [[A, ta, sa], [B, tb, sb], [C, tc, sc], [A, ta, sa], [C, tc, sc], [D, td, sd]]) {
    bpos.push(p.x, p.y, p.z); buv.push(t[0], t[1]); const l = lin(s); bcol.push(l, l, l); } };
  const ys = [hearthTop, hearthTop + 12 * IN, yR, hearthTop + 29 * IN, yO];
  for (let k = 0; k < ys.length - 1; k++) {
    const ya = ys[k], yb = ys[k + 1], xa = backX(ya), xb = backX(yb), sa = soot(ya) * 0.9, sb = soot(yb) * 0.9;
    fquad(V(xa, ya, zc - half(xa)), V(xa, ya, zc + half(xa)), V(xb, yb, zc + half(xb)), V(xb, yb, zc - half(xb)),
      [-half(xa) / 2, ya / 2], [half(xa) / 2, ya / 2], [half(xb) / 2, yb / 2], [-half(xb) / 2, yb / 2], sa, sa, sb, sb);   // back
    for (const sd of [-1, 1]) {                             // sides, front edge on the opening
      const A = V(xW, ya, zc + sd * 20.5 * IN), B = V(xa, ya, zc + sd * half(xa)), C = V(xb, yb, zc + sd * half(xb)), D = V(xW, yb, zc + sd * 20.5 * IN);
      const L = p => Math.hypot(p.x - xW, p.z - (zc + sd * 20.5 * IN)) / 2;
      const pts = sd < 0 ? [A, B, C, D] : [B, A, D, C], tt = pts.map(p => [L(p), p.y / 2]);
      const ss = pts.map(p => soot(p.y) * 0.85);
      fquad(pts[0], pts[1], pts[2], pts[3], ...tt, ...ss); } }
  { const xa = backX(hearthTop);                            // floor, ashy
    fquad(V(xW, hearthTop, zc - 20.5 * IN), V(xW, hearthTop, zc + 20.5 * IN), V(xa, hearthTop, zc + half(xa)), V(xa, hearthTop, zc - half(xa)),
      [-10.25 * IN, 0], [10.25 * IN, 0], [half(xa) / 2, (xW - xa) / 2], [-half(xa) / 2, (xW - xa) / 2], 0.62, 0.62, 0.48, 0.48);
    const xt = backX(yO);                                   // the throat: near black
    fquad(V(xW, yO, zc + 20.5 * IN), V(xW, yO, zc - 20.5 * IN), V(xt, yO, zc - half(xt)), V(xt, yO, zc + half(xt)),
      [0, 0], [1, 0], [1, 1], [0, 1], 0.05, 0.05, 0.03, 0.03); }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(bpos, 3));
  fg.setAttribute('uv', new THREE.Float32BufferAttribute(buv, 2)); fg.setAttribute('color', new THREE.Float32BufferAttribute(bcol, 3)); fg.computeVertexNormals();
  const fb = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ map: hb, vertexColors: true, side: THREE.DoubleSide, clippingPlanes: [clip] }));
  fb.receiveShadow = true; fb.name = 'LivingFirebox'; g.add(fb);
  return g;
}

function verandaFireplace(bb, clip, art) {
  const g = new THREE.Group();
  const x0 = bb.min.x, x1 = bb.max.x, y0 = bb.min.y, y1 = bb.max.y, zA = bb.min.z, zB = bb.max.z, zc = (zA + zB) / 2;
  const W = zB - zA;                                         // face width (~6.2 ft); the face looks along +x
  const st = chopStone(), stoneM = new THREE.MeshStandardMaterial({ map: st.map, bumpMap: st.bump, bumpScale: 3.2,
    roughness: 0.93, color: '#ffffff', emissive: '#ffffff', emissiveMap: st.map, emissiveIntensity: 0.22, clippingPlanes: [clip] });
  const ledgeM = new THREE.MeshStandardMaterial({ map: st.map, roughness: 0.8, color: '#f6f5f1', clippingPlanes: [clip] });
  const hb = herringbone(), brickM = new THREE.MeshStandardMaterial({ map: hb, roughness: 0.9, clippingPlanes: [clip] });
  const add = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const S4 = 6.5, box = (a, b, c, d, e, f, m = stoneM, sc = S4) => add(worldBox(a, b, c, d, e, f, sc), m);
  // read off the owner's site photos against the 34 in tall TV recess: hearth 1.5, the opening to 3.95, the recess ~5.0-7.6.
  // The firebox is a corner opening (owner, 24 Dec 2026): a pier on the house side only, open to the front and to the pool,
  // the stone above carried over the corner on its steel
  const hearth = 1.5, fbTop = 3.95, nB = 5.15, nT = 7.45;
  const pier = 0.95, fbD = 1.6, xb0 = x1 - fbD, zP = zB - pier, h0 = hearth + 0.04;
  box(x0, x1, y0, hearth - 0.12, zA, zB);                                        // hearth base
  box(x0, 1.2, 0.004, 0.018, zA - 0.43, zA, ledgeM); box(x0, 31.08, -0.07, 0.012, zA - 0.46, zA - 0.425, ledgeM);
  box(x0 - 0.05, x0 + 0.01, -0.07, 0.012, zA - 0.46, zB, ledgeM);   // stone where the post stood, and along the slab's edge
  box(xb0 - 0.02, x1 + 0.2, hearth - 0.12, h0, zA - 0.2, zB + 0.04, ledgeM);      // projecting stone ledge, round the corner
  box(x0, xb0 - 0.02, hearth - 0.12, h0, zA, zB);
  box(x0, x1, h0, fbTop, zP, zB);                                                // the house-side pier
  box(x0, xb0, h0, fbTop, zA, zP);                                               // behind the firebox
  // owner, 15 Dec 2026: the TV is set into the stone - a shallow niche just larger than its frame
  const tvW = 44.6 / 12, tvH = 25.8 / 12, ty = (nB + nT) / 2, fr = 2.2 / 12, nd = 2.5 / 12, nz0 = zc - tvW / 2 - fr - 0.04, nz1 = zc + tvW / 2 + fr + 0.04;
  const ny0 = ty - tvH / 2 - fr - 0.04, ny1 = ty + tvH / 2 + fr + 0.04;
  box(x0, x1, fbTop, ny0, zA, zB); box(x0, x1, ny1, y1, zA, zB);
  box(x0, x1, ny0, ny1, zA, nz0); box(x0, x1, ny0, ny1, nz1, zB); box(x0, x1 - nd, ny0, ny1, nz0, nz1);
  // firebox lining: herringbone back and house side, a firebrick floor and soffit
  const fx = xb0 + 0.01, zE = zA + 0.33, floorM = new THREE.MeshStandardMaterial({ map: firebrickFloor(), roughness: 0.9, clippingPlanes: [clip] });
  box(fx, fx + 0.02, h0, fbTop, zE, zP, brickM, 2); box(fx, x1 - 0.33, h0, fbTop, zP - 0.02, zP, brickM, 2);
  box(fx, x1 - 0.1, h0, h0 + 0.015, zA + 0.1, zP, floorM, 1.5);
  box(fx, x1 - 0.33, fbTop - 0.012, fbTop, zE, zP, floorM, 1.5);
  // soft smoke shadow inside the top of the opening, on both lined walls
  const smM = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, clippingPlanes: [clip], map: (() => {
    const cv = document.createElement('canvas'); cv.width = 4; cv.height = 64; const c = cv.getContext('2d');
    const gr = c.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(40,32,24,0.5)'); gr.addColorStop(0.45, 'rgba(40,32,24,0.12)'); gr.addColorStop(1, 'rgba(40,32,24,0.04)');
    c.fillStyle = gr; c.fillRect(0, 0, 4, 64); return new THREE.CanvasTexture(cv); })() });
  const sm = new THREE.Mesh(new THREE.PlaneGeometry(zP - zA, fbTop - h0), smM); sm.rotation.y = Math.PI / 2; sm.position.set(fx + 0.03, (h0 + fbTop) / 2, (zA + zP) / 2); g.add(sm);
  const sm2 = new THREE.Mesh(new THREE.PlaneGeometry(fbD, fbTop - h0), smM); sm2.rotation.y = Math.PI; sm2.position.set(xb0 + fbD / 2, (h0 + fbTop) / 2, zP - 0.03); g.add(sm2);
  // owner, 13 Dec 2026: a Samsung Frame TV in the niche, like the living room's - oak frame, art mode. The niche is
  // ~4.0 x 2.3 ft, so the 50" model (44.6 x 25.8 in with its frame) is the size that fits
  // in a white oak frame, its face an inch back from the stone
  const xb = x1 - nd, tvD = 1 / 12, xs = xb + tvD;
  const walM = tvFrameMat(clip);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(tvW, tvH), new THREE.MeshBasicMaterial({ map: art, color: '#e9e6df', clippingPlanes: [clip] }));
  scr.rotation.y = Math.PI / 2; scr.position.set(xs, ty, zc); g.add(scr);
  box(xb, xs - 0.005, ty - tvH / 2, ty + tvH / 2, zc - tvW / 2, zc + tvW / 2, walM, 1);
  for (const f of tvFrame(xs, x1 - 1 / 12, ty, zc, tvW, tvH, fr)) add(f, walM);
  return g;
}
