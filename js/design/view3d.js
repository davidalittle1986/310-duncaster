// 3D room view (three.js).  Plan (x, y, z) ft -> three (x, z, −y); a piece's rot (clockwise on the plan) is −rot about +y.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { mat } from './shapes/common.js';
import { createFurnisher } from './furnish.js';
import { asset } from './assets.js';
import { roomAt, roomBounds, fmtFtIn } from './geom.js';
import { roomFinish } from './finishes.js';
import { state } from './store.js';
import { loadDetailed } from './detailed.js';

const BUILTIN = { paint: '#efebe3', bluegrey: '#6f7f8c', oak: '#b88c5e', plaster: '#ebe5da', stone: '#f0eee9', steel: '#a8adb1',
  tread: '#b88c5e', firebox: '#1e1c1a' };
const EXTERIOR = '#e6e1d7';
const CUT = 11;                                                 // overview: roof off, walls cut at 11'-0"

export function createView3d(host, plan) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.localClippingEnabled = true;
  host.appendChild(renderer.domElement);
  const labels = new CSS2DRenderer();
  Object.assign(labels.domElement.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
  host.appendChild(labels.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e9e5de');
  const hemi = new THREE.HemisphereLight(0xffffff, 0x9c9282, 1.6); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff4e6, 1.3); sun.position.set(-30, 60, 40); scene.add(sun);
  const fill = new THREE.DirectionalLight(0xe8eeff, 0.45); fill.position.set(40, 30, -30); scene.add(fill);

  // owner, 14 Dec 2026: the lens is a choice (FOV button in the 3D dock); remembered on the device, kept in saved views
  const FOV_KEY = 'duncaster.design.fov', clampFov = f => Math.min(100, Math.max(25, Math.round(+f || 50)));
  const camera = new THREE.PerspectiveCamera(clampFov(localStorage.getItem(FOV_KEY)), 1, 0.1, 600);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.1; controls.screenSpacePanning = true;
  controls.rotateSpeed = 1;    // owner, 13 Dec 2026: tried the reversed (look-around) drag and asked for it flipped back: drag grabs the model
  const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), CUT);
  let mode = 'over', room = null;
  let dirty = true, anim = null, running = false;

  const house = new THREE.Group(), furn = new THREE.Group(), meas = new THREE.Group(), ceilings = new THREE.Group();
  scene.add(house, furn, meas, ceilings);
  const T = (x, y, z) => new THREE.Vector3(x, z, -y);
  const geomBox = b => { const g = new THREE.BoxGeometry(b.x1 - b.x0, b.z1 - b.z0, b.y1 - b.y0);
    g.translate((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, -(b.y0 + b.y1) / 2); return g; };
  const wallMat = c => mat(c, { roughness: 0.92, clippingPlanes: [clip] });

  // ground: grass outside, slab under the house
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), mat('#a7a7a5', { roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(34, -0.02, -38); scene.add(ground);

  let detailed = null, upgraded = false;
  function buildHouse() {
    if (detailed) { detailed.applyFinishes(state.scheme); envSoon(); dirty = true; return; }
    house.traverse(o => o.geometry?.dispose()); house.clear();
    // floors, per room
    for (const r of plan.rooms) {
      const f = roomFinish(state.scheme, r.id);
      for (const [x0, y0, x1, y1] of r.rects) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), mat(f.floorColor, { roughness: 0.7 }));
        m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, 0.002, -(y0 + y1) / 2); m.userData.floor = r.id; house.add(m);
      }
    }
    // ceilings (eye level only), at each room's real height
    ceilings.clear();
    for (const r of plan.rooms) if (r.ceiling && !r.outdoor) for (const [x0, y0, x1, y1] of r.rects) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), mat('#f6f4ef', { roughness: 0.95 }));
      m.rotation.x = Math.PI / 2; m.position.set((x0 + x1) / 2, r.ceiling, -(y0 + y1) / 2); ceilings.add(m);
    }
    ceilings.visible = mode === 'eye';
    // walls: each vertical face takes the paint of the room it faces
    const faceColor = (x, y) => { const r = roomAt(plan, x, y); return r && !r.outdoor ? roomFinish(state.scheme, r.id).paintColor : EXTERIOR; };
    const faces = b => { const my = (b.y0 + b.y1) / 2, mx = (b.x0 + b.x1) / 2, e = 0.3;
      return [faceColor(b.x1 + e, my), faceColor(b.x0 - e, my), '#f4f1ec', '#f4f1ec', faceColor(mx, b.y0 - e), faceColor(mx, b.y1 + e)].map(wallMat); };
    for (const w of [...plan.walls, ...plan.fireWall.filter(b => b.mat === 'wall')]) house.add(new THREE.Mesh(geomBox(w), faces(w)));
    for (const b of plan.fireWall.filter(b => b.mat !== 'wall')) house.add(new THREE.Mesh(geomBox(b), mat(BUILTIN[b.mat] || '#333')));
    for (const b of plan.builtins) house.add(new THREE.Mesh(geomBox(b), mat(BUILTIN[b.mat] || BUILTIN.paint, { roughness: b.mat === 'stone' ? 0.35 : 0.75, clippingPlanes: [clip] })));
    for (const s of plan.stair) house.add(new THREE.Mesh(geomBox(s), mat(BUILTIN.tread, { clippingPlanes: [clip] })));
    const glass = new THREE.MeshStandardMaterial({ color: '#8fb4cc', transparent: true, opacity: 0.4, roughness: 0.05, clippingPlanes: [clip], depthWrite: false });
    for (const o of plan.openings) if (o.kind === 'window') {
      const th = 0.04, b = o.x0 === o.x1 ? { x0: o.x0 - th, x1: o.x0 + th, y0: o.y0, y1: o.y1, z0: o.z0, z1: o.z1 }
        : { x0: o.x0, x1: o.x1, y0: o.y0 - th, y1: o.y0 + th, z0: o.z0, z1: o.z1 };
      house.add(new THREE.Mesh(geomBox(b), glass));
    }
    dirty = true;
  }

  const texCache = new Map();
  const tex = src => { if (!src) return null; if (!texCache.has(src)) { const t = new THREE.TextureLoader().load(/^data:/.test(src) ? src : asset(src), () => (dirty = true));
    t.colorSpace = THREE.SRGBColorSpace; texCache.set(src, t); } return texCache.get(src); };
  // furniture: shared templates (one draw per material per kind of piece), baked occlusion and contact shadows
  const furnisher = createFurnisher({ renderer, clip, redraw: () => (dirty = true) });
  function buildFurniture() {
    furn.clear();                                       // geometry belongs to the shared templates
    const photoFor = p => (['rug', 'round_rug', 'art', 'tv'].includes(p.type) ? tex(p.photo) : null);
    for (const g of furnisher.build(state.scheme.pieces, photoFor, buildFurniture)) {
      const p = state.scheme.pieces.find(q => q.id === g.userData.piece);
      g.position.copy(T(p.x, p.y, p.z || 0)); g.rotation.y = -p.rot * Math.PI / 180;
      furn.add(g);
    }
    dirty = true;
  }

  // ─── reflections: the room as baked, captured from its middle, so brass, glass and stone mirror the real room ───
  let envRT = null, envTimer = 0, pmrem = null;
  const cubeRT = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType });
  const cubeCam = new THREE.CubeCamera(0.3, 400, cubeRT);
  function captureEnv() {
    if (!detailed) return;
    const [x0, y0, x1, y1] = room ? roomBounds(room) : roomBounds(plan.rooms.find(r => r.id === 'great') || plan.rooms[0]);
    cubeCam.position.copy(T((x0 + x1) / 2, (y0 + y1) / 2, 4.5));
    const vis = [furn.visible, meas.visible], c = clip.constant, env = scene.environment;
    furn.visible = meas.visible = false; clip.constant = 1000; detailed.showRoof(true); scene.environment = null;
    cubeCam.update(renderer, scene);
    [furn.visible, meas.visible] = vis; clip.constant = c; detailed.showRoof(mode === 'eye'); scene.environment = env;
    pmrem ||= new THREE.PMREMGenerator(renderer);
    const next = pmrem.fromCubemap(cubeRT.texture);
    envRT?.dispose(); envRT = next; scene.environment = envRT.texture; dirty = true;
  }
  const envSoon = () => { clearTimeout(envTimer); envTimer = setTimeout(captureEnv, 250); };

  // ─── "Photo": the current view at print size, supersampled 2x2, as a PNG ───
  async function snapshot() {
    const w = host.clientWidth, h = host.clientHeight, out = Math.min(2, 4096 / (2 * Math.max(w, h)));
    const W = Math.round(w * out * 2), H = Math.round(h * out * 2);
    const pr = renderer.getPixelRatio();
    renderer.setPixelRatio(1); renderer.setSize(W, H, false); labels.domElement.hidden = true; camera.aspect = W / H; camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    const cv = document.createElement('canvas'); cv.width = W / 2; cv.height = H / 2;
    const cx = cv.getContext('2d'); cx.imageSmoothingQuality = 'high'; cx.drawImage(renderer.domElement, 0, 0, W / 2, H / 2);
    renderer.setPixelRatio(pr); size(); labels.domElement.hidden = false; renderer.render(scene, camera);
    return new Promise(r => cv.toBlob(r, 'image/png'));
  }

  // ─── cameras ───
  function setMode(m) {
    mode = m;
    // near clip: far enough out in the overview that the oak (1/8" above the slab) never flickers through it
    camera.near = m === 'over' ? 1.0 : 0.15; camera.updateProjectionMatrix();
    clip.constant = m === 'over' ? CUT : 1000; ceilings.visible = m === 'eye' && !detailed; detailed?.showRoof(m === 'eye');
    controls.maxPolarAngle = Math.PI * (m === 'over' ? 0.47 : 0.62); controls.minDistance = 0.05;
    controls.maxDistance = 220;
  }
  function flyTo(pos, tgt, animate = true) {
    if (!animate) { camera.position.copy(pos); controls.target.copy(tgt); controls.update(); dirty = true; return; }
    const p0 = camera.position.clone(), t0 = controls.target.clone(), t = performance.now();
    anim = now => { const k = Math.min(1, (now - t) / 650), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      camera.position.lerpVectors(p0, pos, e); controls.target.lerpVectors(t0, tgt, e); controls.update(); if (k >= 1) anim = null; };
  }
  // a saved view: camera mode, position and target (three.js coordinates)
  const getCam = () => ({ mode, pos: camera.position.toArray().map(v => +v.toFixed(3)), tgt: controls.target.toArray().map(v => +v.toFixed(3)), fov: camera.fov });
  function setFov(f, remember = true) { camera.fov = clampFov(f); camera.updateProjectionMatrix(); dirty = true; if (remember) localStorage.setItem(FOV_KEY, camera.fov); hooks.onFov?.(camera.fov); }
  function setCam(v, animate = true) {
    if (v.fov) setFov(v.fov);
    setMode(v.mode || 'over');
    flyTo(new THREE.Vector3(...v.pos), new THREE.Vector3(...v.tgt), animate);
  }
  function frame(r, m = mode, animate = true) {
    if (r !== room) envSoon();
    room = r; setMode(m);
    const [x0, y0, x1, y1] = r ? roomBounds(r) : plan.bounds;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, span = Math.max(x1 - x0, y1 - y0);
    let pos, tgt;
    if (m === 'over') { tgt = T(cx, cy, 1.5); pos = T(cx + span * 0.3, cy - span * 1.05, span * 1.25 + 9); }
    else { tgt = T(cx, cy, 4.2); pos = T(cx, y0 + Math.min(2.5, (y1 - y0) * 0.15), 5.3); }
    flyTo(pos, tgt, animate);
  }

  // ─── measure: tap two points ───
  let measuring = false, first = null, dot = null;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  // owner, 10 Dec 2026: a thick black line, and a live line trailing the pointer from the first point
  const dotGeo = new THREE.SphereGeometry(0.09, 16, 12), dotMat = new THREE.MeshBasicMaterial({ color: '#111111', depthTest: false });
  const lineMat = new LineMaterial({ color: 0x111111, linewidth: 4, depthTest: false });
  const liveMat = new LineMaterial({ color: 0x111111, linewidth: 3, dashed: true, dashSize: 0.35, gapSize: 0.2, depthTest: false });
  const fatLine = (a, b, m) => { const l = new Line2(new LineGeometry().setPositions([a.x, a.y, a.z, b.x, b.y, b.z]), m);
    l.computeLineDistances(); l.renderOrder = 10; return l; };
  let live = null, liveLab = null, moveQueued = null;
  function clearLive() { if (live) { meas.remove(live); live.geometry.dispose(); live = null; }
    if (liveLab) { liveLab.element.remove(); meas.remove(liveLab); liveLab = null; } }
  renderer.domElement.addEventListener('pointermove', e => {
    if (!measuring || !first || (e.buttons && e.pointerType === 'mouse')) return;
    if (moveQueued) { moveQueued = e; return; }
    moveQueued = e;
    requestAnimationFrame(() => {
      const ev = moveQueued; moveQueued = null;
      if (!first) return;
      const p = pick(ev); if (!p) return;
      clearLive();
      live = fatLine(first, p, liveMat); meas.add(live);
      const el = document.createElement('div'); el.className = 'measure-label live'; el.textContent = fmtFtIn(first.distanceTo(p));
      liveLab = new CSS2DObject(el); liveLab.position.copy(first.clone().add(p).multiplyScalar(0.5)); meas.add(liveLab);
      dirty = true;
    });
  });
  function pick(ev) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects([detailed ? detailed.root : house, furn], true).find(h => h.object.visible && !(h.object.material?.transparent) &&
      (mode !== 'over' || h.point.y <= CUT + 0.01));
    if (!hit) return null;
    const p = hit.point.clone();
    // snap to whole quarter inches, and onto a face's plane exactly
    for (const k of ['x', 'y', 'z']) p[k] = Math.round(p[k] * 48) / 48;
    return p;
  }
  let down = null;
  renderer.domElement.addEventListener('pointerdown', e => (down = [e.clientX, e.clientY]));
  renderer.domElement.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    if (!measuring) { tapThing(e); return; }
    const p = pick(e); if (!p) return;
    const d = new THREE.Mesh(dotGeo, dotMat); d.position.copy(p); d.renderOrder = 10; meas.add(d);
    if (!first) { first = p; dot = d; hooks.onMeasure?.('Move to the second point and tap to finish'); }
    else {
      clearLive();
      meas.add(fatLine(first, p, lineMat));
      const el = document.createElement('div'); el.className = 'measure-label';
      const dist = first.distanceTo(p), dh = Math.hypot(p.x - first.x, p.z - first.z), dv = Math.abs(p.y - first.y);
      el.textContent = fmtFtIn(dist) + (dh > 0.05 && dv > 0.05 ? `  (↔ ${fmtFtIn(dh)}, ↕ ${fmtFtIn(dv)})` : '');
      const lab = new CSS2DObject(el); lab.position.copy(first.clone().add(p).multiplyScalar(0.5)); meas.add(lab);
      first = null; dot = null; hooks.onMeasure?.(`${fmtFtIn(dist)} — tap two more points to measure again`);
    }
    dirty = true;
  });
  // owner, 15 Dec 2026: things that switch when tapped (the living room TV's 65"/75"): a tap on a mesh whose group
  // carries userData.onTap runs it, and a note shows what it switched to
  function tapThing(e) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects([detailed ? detailed.root : house, furn], true).find(h => { for (let o = h.object; o; o = o.parent) if (!o.visible) return false;
      return !(h.object.material?.transparent); });
    if (!hit) return;
    for (let o = hit.object; o; o = o.parent) if (o.userData.onTap) { const msg = o.userData.onTap(); dirty = true; if (msg) tapNote(msg); return; }
  }
  let noteEl = null, noteT = 0;
  function tapNote(msg) {
    if (!noteEl) { noteEl = document.createElement('div'); noteEl.style.cssText = 'position:absolute;left:50%;top:18%;transform:translateX(-50%);' +
      'background:rgba(255,255,255,0.92);color:#2b2621;font:500 14px/1.2 system-ui,sans-serif;padding:8px 14px;border-radius:18px;' +
      'box-shadow:0 2px 10px rgba(0,0,0,0.15);pointer-events:none;transition:opacity .4s;z-index:5'; host.appendChild(noteEl); }
    noteEl.textContent = msg + ' — tap the TV to switch'; noteEl.style.opacity = '1'; clearTimeout(noteT); noteT = setTimeout(() => (noteEl.style.opacity = '0'), 1800);
  }
  function clearMeasures() { live = liveLab = null; meas.traverse(o => { if (o.isCSS2DObject) o.element.remove(); }); meas.clear(); first = null; dirty = true; }

  // ─── loop ───
  const hooks = {};
  controls.addEventListener('change', () => (dirty = true));
  function size() { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h); labels.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true; }
  addEventListener('resize', size);
  function tick(now) {
    if (!running) return;
    requestAnimationFrame(tick);
    if (anim) anim(now);
    controls.update();
    // owner, 15 Dec 2026: zooming never stalls against the orbit centre; once the camera is close to it the centre
    // is carried on ahead, so a zoom keeps moving the camera forward, through walls if need be
    if (!anim) { const D0 = mode === 'over' ? 5 : 2.5, v = controls.target.clone().sub(camera.position), d = v.length();
      if (d < D0 && d > 1e-6) { controls.target.addScaledVector(v, (D0 - d) / d); dirty = true; } }
    if (dirty || anim) { renderer.render(scene, camera); labels.render(scene, camera); dirty = false; }
  }

  buildHouse(); buildFurniture();

  // swap the quick box house for the full model when it arrives
  loadDetailed({ clip, renderer, plan, onProgress: f => hooks.onLoad?.(f), redraw: () => { dirty = true; } }).then(d => {
    detailed = d;
    house.visible = false; ceilings.visible = false; ground.position.y = -0.05;
    scene.add(d.root); d.applyFinishes(state.scheme); d.showRoof(mode === 'eye');
    // the page's ground sits just under the yard's deck; open it over the pool shell so the water shows
    d.root.updateMatrixWorld(true);
    const shell = new THREE.Box3(); d.root.traverse(o => { if (o.isMesh && /^PoolPebble/.test(o.material?.name || '')) shell.expandByObject(o); });
    if (!shell.isEmpty()) {
      const sh = new THREE.Shape([[-200, -200], [200, -200], [200, 200], [-200, 200]].map(([x, y]) => new THREE.Vector2(34 + x, 38 + y)));
      const hx0 = shell.min.x + 0.3, hx1 = shell.max.x - 0.3, hy0 = -shell.max.z + 0.3, hy1 = -shell.min.z - 0.3;
      sh.holes.push(new THREE.Path([[hx0, hy0], [hx0, hy1], [hx1, hy1], [hx1, hy0]].map(([x, y]) => new THREE.Vector2(x, y))));
      ground.geometry.dispose(); ground.geometry = new THREE.ShapeGeometry(sh); ground.position.set(0, -0.05, 0);
    }
    renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.5;   // the renders: AgX, +0.6 EV
    scene.background = new THREE.Color('#e4e4e2');
    // live light for what isn't baked (frames, rails, trees, furniture): soft room reflections + a warm sun
    scene.environmentIntensity = 0.8;
    hemi.intensity = 0.7; sun.intensity = 1.6; fill.intensity = 0.2;
    hooks.onLoad?.(1, true); dirty = true;
    captureEnv();
    d.upgrade(f => hooks.onSharpen?.(f)).then(() => { upgraded = true; captureEnv(); hooks.onSharpen?.(1, true); })
      .catch(e => console.warn('full-size textures', e));
  }).catch(e => { console.error(e); hooks.onLoad?.(1, false); });

  return {
    hooks,
    show(r, m, cam) { running = true; size(); if (cam) setCam(cam, false); else frame(r, m ?? mode, false); requestAnimationFrame(tick); },
    getCam, setCam, setFov, get fov() { return camera.fov; },
    hide() { running = false; },
    frame, rebuildHouse: buildHouse, rebuildFurniture: buildFurniture,
    setMeasuring(on) { measuring = on; if (!on && dot) { meas.remove(dot); first = null; dot = null; } dirty = true; },
    clearMeasures, get mode() { return mode; }, snapshot,
    stats() { renderer.info.autoReset = true; renderer.render(scene, camera); const i = renderer.info;
      return { calls: i.render.calls, triangles: i.render.triangles, textures: i.memory.textures, geometries: i.memory.geometries,
        detailed: !!detailed, upgraded, env: !!envRT, bakesPending: furnisher.pending, pieces: furn.children.length,
        shadows: furn.children.filter(g => g.children.some(c => c.userData.shadow)).length }; },
  };
}
