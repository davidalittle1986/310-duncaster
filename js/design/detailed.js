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
  const tajTex = () => { if (!taj) { taj = texLoader.load(asset(BASE + 'taj_mahal.jpg'), () => redraw?.()); taj.flipY = false;
    taj.colorSpace = THREE.SRGBColorSpace; taj.wrapS = taj.wrapT = THREE.RepeatWrapping; taj.anisotropy = 8; } return taj; };   // seamless tile (tools/make_taj_mahal.py)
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
        // owner, 13 Dec 2026 (pool renderings V8): a deep clear blue over a blue-grey pebble finish, rippled
        const rip = rippleNormal();
        return new THREE.MeshStandardMaterial({ name: 'PoolWater', color: '#1f8fdc', emissive: '#0e6cbc', emissiveIntensity: 0.75, transparent: true, opacity: 0.8, toneMapped: false,   // AgX would wash it grey
          roughness: 0.05, metalness: 0, envMapIntensity: 0.55, normalMap: rip, normalScale: new THREE.Vector2(0.35, 0.35), depthWrite: false, clippingPlanes: [clip] });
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

  // show the scheme's floor / paint choices; rooms left alone keep the model's own oak and plaster
  function applyFinishes(scheme) {
    const fin = scheme.finishes || {};
    for (const [rid, meshes] of Object.entries(layers.floor)) {
      const id = fin[rid]?.floor || MODEL_FLOOR[rid];
      for (const o of meshes) {
        o.visible = !!id;
        if (id) { o.material.map = floorMap(id) || o.userData.baseMap; o.material.needsUpdate = true; }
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
      for (const o of meshes) paintTone(o.material.color, o.userData.fixedPaint || col || PAINT.alabaster.color);
    }
  }
  // owner, 13 Dec 2026: the dining room's built-in shelves and the window returns are painted with its walls
  // (Benjamin Moore 1536 Northern Cliffs), not the white of the trim elsewhere. The built-ins are one object for the
  // whole house, so the part inside the room is split off by triangle and follows the room's paint.
  // Owner, 13 Dec 2026, from the presentation:
  //   - the pantry and guest quarters are painted on all surfaces (Northern Cliffs, Natural Cream), so they follow the walls;
  //   - the mudroom and bath 2 cabinetry is Northern Cliffs over Alabaster walls (fixed);
  //   - the guest wardrobe is Boothbay Gray.
  const PAINT_WITH_WALLS = {
    dining: { re: /^(Builtins|Walls_Exterior)$/, M: 1.6 },   // the shelf wall's end bay runs a little past the room's outline
    pantry: { re: /^(Builtins|Walls_Exterior)$/, M: 0.25 }, quarters: { re: /^(Builtins|Walls_Exterior)$/, M: 0.25 },
    mud: { re: /^Builtins$/, M: 0.25, fixed: true }, bath2: { re: /^Builtins$/, M: 0.25, fixed: true },
  };
  const splitPieces = new Set();
  root.updateMatrixWorld(true);
  for (const [rid, { re: objRe, M, fixed }] of Object.entries(PAINT_WITH_WALLS)) {
    const rm = plan?.rooms.find(r => r.id === rid); if (!rm) continue;
    const pw = root.getObjectByName(`Wallpaper__${rid}`);   // the papered wall keeps white trim and wainscot
    const pwb = pw ? new THREE.Box3().setFromObject(pw).expandByScalar(0.6) : null;
    const inRoom = (x, z) => rm.rects.some(([a, b, c, d]) => x > a - M && x < c + M && -z > b - M && -z < d + M)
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
      const fixedPaint = fixed ? MODEL_CABINET[rid] : null;
      const m = neutralLight(o.material.clone()); paintTone(m.color, fixedPaint || modelPaint(rid) || PAINT.alabaster.color);
      const piece = new THREE.Mesh(part(ins), m); piece.name = `${o.name}__${rid}`; piece.userData.fixedPaint = fixedPaint; splitPieces.add(piece);
      piece.position.copy(o.position); piece.quaternion.copy(o.quaternion); piece.scale.copy(o.scale); o.parent.add(piece);
      (layers.trim[rid] ||= []).push(piece);
      if (outs.length) o.geometry = part(outs); else o.removeFromParent();
    }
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
  // veranda fireplace as built (owner's photo, 12 Dec 2026): a ceiling-high column of cream Austin-chop limestone with
  // a raised hearth and projecting stone ledge, a herringbone firebrick firebox, and a recessed TV niche above
  root.updateMatrixWorld(true);
  const vf = root.getObjectByName('Veranda_Fireplace');
  if (vf) {
    const bb = new THREE.Box3().setFromObject(vf);
    root.getObjectByName('Veranda_Firebox')?.removeFromParent(); vf.visible = false;
    const fp = verandaFireplace(bb, clip, artTex()); fp.scale.setScalar(FT); fp.userData.veranda = true; root.add(fp);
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
        if (spaAtMin) { tint(water.min.z, zd, '#0a3a74', 0.32); tint(zd, water.max.z, '#bfeaf5', 0.3); }
        else { tint(zd, water.max.z, '#0a3a74', 0.32); tint(water.min.z, zd, '#bfeaf5', 0.3); }
      }
      const patch = new THREE.Mesh(new THREE.BoxGeometry(xe - xs + 0.1, 0.1, wb.max.z - wb.min.z + 0.1),   // deck where the old box stood
        new THREE.MeshStandardMaterial({ color: '#f2f1ec', roughness: 0.85, clippingPlanes: [clip] }));
      patch.position.set((xs + xe) / 2, water.max.y + 0.3, (wb.min.z + wb.max.z) / 2); patch.receiveShadow = true; g.add(patch);
      g.scale.setScalar(FT); g.userData.veranda = true; root.add(g);
    }
  }
  // owner, 13 Dec 2026: the privacy trees along the back fence are pleached (clear trunks under one clipped, boxed canopy
  // that runs the fence) - they replace the two flowering trees; the boxwoods and flowers below stay
  const yp = root.getObjectByName('Yard_Plants'), fence = root.getObjectByName('Yard_Fence'), bed = root.getObjectByName('Yard_Bed');
  if (yp && fence) {
    root.updateMatrixWorld(true);
    const v = new THREE.Vector3(), c = new THREE.Vector3();
    for (const o of [...yp.children]) {
      if (/^Bark__/.test(o.material?.name || '')) { o.removeFromParent(); continue; }
      const g = o.geometry, P = g.attributes.position, idx = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i), keepIdx = [];
      for (let t = 0; t < idx.length; t += 3) {
        c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(P, idx[t + k]).applyMatrix4(o.matrixWorld)); c.divideScalar(3);
        if (c.y < 3.5) keepIdx.push(idx[t], idx[t + 1], idx[t + 2]);
      }
      if (!keepIdx.length) { o.removeFromParent(); continue; }
      const ng = new THREE.BufferGeometry(); for (const [n, at] of Object.entries(g.attributes)) ng.setAttribute(n, at); ng.setIndex(keepIdx); o.geometry = ng;
    }
    const fb = new THREE.Box3().setFromObject(fence), bb = bed ? new THREE.Box3().setFromObject(bed) : fb;
    const pr = pleachedRow(fb.min.x + 0.6, fb.max.x - 0.6, fb.min.z + 1.5, clip);
    pr.scale.setScalar(FT); pr.userData.veranda = true; root.add(pr);
  }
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
  // wall sconces and entry lanterns from the presentation (js/design/sconces.js)
  { const sc = buildSconces(clip); sc.scale.setScalar(FT); sc.userData.veranda = true; root.add(sc); }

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

// paint as it reads in the room: the baked light is set so Alabaster shows white (owner, 10 Dec 2026), which washes
// out any deeper colour; whites keep that, darker paints are toned down to look like their chip (owner, 13 Dec 2026)
const lum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;   // linear luminance
const ALABASTER_L = lum(new THREE.Color(PAINT.alabaster.color));
function paintTone(c, hex) {
  c.set(hex); const t = Math.min(1, Math.max(0, (lum(c) - 0.45) / (ALABASTER_L - 0.45)));
  return c.multiplyScalar(0.6 + 0.4 * t);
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
  const g = new THREE.Group(), base = waterY + 0.35, H = top, R = Math.min(1.6, (z1 - z0) / 4);
  const prof = off => {                                  // the wall's side elevation (u = z, v = y), offset down by off
    const sh = new THREE.Shape(); sh.moveTo(z0, base - 0.4); sh.lineTo(z0, base - off);
    sh.quadraticCurveTo(z0 + R * 0.15, H - off, z0 + R, H - off); sh.lineTo(z1 - R, H - off);
    sh.quadraticCurveTo(z1 - R * 0.15, H - off, z1, base - off); sh.lineTo(z1, base - 0.4); sh.closePath(); return sh;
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
  const capShape = new THREE.Shape(prof(0).getPoints(48).filter(p => p.y > base - 0.01).concat(prof(0.16).getPoints(48).filter(p => p.y > base - 0.17).reverse()));
  const cap = new THREE.ExtrudeGeometry(capShape, { depth: x1 - x0 + 0.17, bevelEnabled: false, curveSegments: 16 });
  g.add(new THREE.Mesh(toWorld(cap, x0 - 0.085, 0), capM));
  g.children.forEach(m => { m.castShadow = m.receiveShadow = true; });
  // water from each scupper: a soft arc into the pool
  const jetM = new THREE.MeshStandardMaterial({ color: '#e9f6ff', transparent: true, opacity: 0.5, roughness: 0.1, depthWrite: false, clippingPlanes: [clip] });
  for (const s of spouts) {
    const p0 = new THREE.Vector3(s.x + 0.05, s.y, s.z), p2 = new THREE.Vector3(s.x + 2.4, waterY, s.z), p1 = new THREE.Vector3(s.x + 1.1, s.y + 0.35, s.z);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p0, p1, p2), 20, 0.07, 8, false), jetM));
  }
  return g;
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

// a row of pleached trees in world feet along x at depth z: ~6.5 ft clear trunks every ~7.5 ft, one boxed canopy
// 6.8-13.5 ft high and ~2.6 ft deep, its faces gently lumpy like a clipped hedge
function pleachedRow(xa, xb, z, clip) {
  const g = new THREE.Group(), r = rand(31337), lt = leafTex();
  const leafM = new THREE.MeshStandardMaterial({ map: lt.map, bumpMap: lt.bump, bumpScale: 4, roughness: 0.85, clippingPlanes: [clip] });
  const barkM = new THREE.MeshStandardMaterial({ color: '#6b5d4c', roughness: 0.95, clippingPlanes: [clip] });
  const y0 = 6.8, y1 = 13.5, D = 2.6, L = xb - xa;
  const geo = new THREE.BoxGeometry(L, y1 - y0, D, Math.ceil(L * 2), 28, 8);
  const P = geo.attributes.position, N = geo.attributes.normal, uv = geo.attributes.uv;
  const nz = (x, y, zz) => Math.sin(x * 1.7 + y * 0.6) * 0.5 + Math.sin(x * 0.53 - zz * 2.1 + y * 1.3) * 0.5 + Math.sin(y * 2.3 + x * 0.21) * 0.35;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), zz = P.getZ(i);
    const d = 0.18 * nz(x, y, zz) + 0.06 * (r() - 0.5);
    // soften the box: pull the edges in a little so the corners read rounded
    const ex = Math.abs(x) / (L / 2), ey = Math.abs(y) / ((y1 - y0) / 2), ez = Math.abs(zz) / (D / 2);
    const edge = Math.max(0, Math.max(ey, ez) - 0.85) * 2 + Math.max(0, ex - 0.98) * 6;
    P.setXYZ(i, x + N.getX(i) * d, y + N.getY(i) * d - (y > 0 ? edge * 0.25 : 0), zz + N.getZ(i) * d - Math.sign(zz) * edge * 0.2);
    const ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i));
    uv.setXY(i, (ax > 0.5 ? zz : x) / 3, (ay > 0.5 ? zz : y) / 3);
  }
  geo.computeVertexNormals();
  const can = new THREE.Mesh(geo, leafM); can.position.set((xa + xb) / 2, (y0 + y1) / 2, z); can.castShadow = can.receiveShadow = true; g.add(can);
  const n = Math.max(2, Math.round(L / 7.5));
  for (let i = 0; i <= n; i++) {
    const x = xa + 0.6 + (L - 1.2) * i / n;
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, y0 + 1.2, 10), barkM);
    tr.position.set(x + (r() - 0.5) * 0.3, (y0 + 1.2) / 2, z + (r() - 0.5) * 0.2); tr.rotation.z = (r() - 0.5) * 0.04; tr.castShadow = true; g.add(tr);
  }
  return g;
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
function herringbone() {
  const S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d'), r = rand(77), L = S / 2 / 2.67 * 2.2, w = L / 3.2;
  c.fillStyle = '#9d9a95'; c.fillRect(0, 0, S, S);
  const cw = L / Math.SQRT2;
  for (let col = -1; col * cw < S + cw; col++) {
    const cx = col * cw + cw / 2, a = (col % 2 ? -1 : 1) * Math.PI / 4;
    c.save(); c.beginPath(); c.rect(col * cw, 0, cw, S); c.clip();
    for (let yy = -2 * L; yy < S + 2 * L; yy += w * Math.SQRT2) {
      c.save(); c.translate(cx, yy); c.rotate(a);
      const v = 196 + Math.floor(r() * 26), tone = `rgb(${v},${v - 3},${v - 8})`;
      c.fillStyle = tone; c.fillRect(-L / 2 + 1.5, -w / 2 + 1.5, L - 3, w - 3);
      c.fillStyle = 'rgba(80,78,74,0.1)'; for (let i = 0; i < 25; i++) c.fillRect(-L / 2 + r() * L, -w / 2 + r() * w, 2, 2);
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
  // owner, 13 Dec 2026: a Samsung Frame TV in the niche, like the living room's - oak frame, art mode. The niche is
  // ~4.0 x 2.3 ft, so the 50" model (44.6 x 25.8 in with its frame) is the size that fits
  const tvW = 44.6 / 12, tvH = 25.8 / 12, tvD = 1 / 12, bez = 1.6 / 12, tx = x1 - nD, ty = (nB + nT) / 2;
  const oakM = new THREE.MeshStandardMaterial({ color: '#c9a678', roughness: 0.62, clippingPlanes: [clip] });
  box(tx, tx + tvD, ty - tvH / 2, ty + tvH / 2, zc - tvW / 2, zc + tvW / 2, oakM, 1);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(tvW - 2 * bez, tvH - 2 * bez),
    new THREE.MeshBasicMaterial({ map: art, color: '#e9e6df', clippingPlanes: [clip] }));
  scr.rotation.y = Math.PI / 2; scr.position.set(tx + tvD + 0.004, ty, zc); g.add(scr);
  for (const zz of [zA + npier, zB - npier]) {             // shade the niche and firebox returns
    for (const [xa, ya, yb, d] of [[x1 - nD, nB, nT, nD], [x1 - fbD, h0, fbTop, fbD]]) {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(d, yb - ya), new THREE.MeshBasicMaterial({ color: '#3a3024', transparent: true, opacity: 0.16, depthWrite: false, clippingPlanes: [clip] }));
      q.position.set(xa + d / 2, (ya + yb) / 2, zz + (zz < zc ? 0.006 : -0.006)); g.add(q);
    }
  }
  return g;
}
