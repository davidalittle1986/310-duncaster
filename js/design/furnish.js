// Furniture for the 3D view, built once per kind of piece and shared:
//  - a template per distinct piece (type, maker, size, colour, photo), its meshes merged to one draw per material;
//    identical pieces (six dining chairs) are clones sharing geometry and materials
//  - ambient occlusion baked into the template's vertex colours: the creases between cushions, under arms and seats
//  - a soft contact shadow on the floor, taken from the piece's own underside (legs read as legs, a plinth as a block)
// Both bakes render the piece's depth from many directions on the GPU (a few dozen 128 px views), once per template.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shape3d, shapeReady, prepareShapes } from './shapes/index.js';
import { FLAT, WALL_HUNG } from './catalog.js';

const DIRS = (() => {                                   // 48 directions spread evenly over the sphere
  const n = 48, out = [];
  for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), a = i * Math.PI * (3 - Math.sqrt(5));
    out.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); }
  return out;
})();

// linear depth packed into red + green (16 bits), so it survives an ordinary 8-bit render target
const depthMat = new THREE.ShaderMaterial({
  uniforms: { near: { value: 0 }, far: { value: 1 } }, side: THREE.DoubleSide,
  vertexShader: 'varying float vD; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
  fragmentShader: `uniform float near, far; varying float vD;
    void main() { float d = clamp((vD - near) / (far - near), 0.0, 1.0); float h = floor(d * 255.0) / 255.0; gl_FragColor = vec4(h, (d - h) * 255.0, 0.0, 1.0); }`,
});

function toFloat(a) {
  const n = a.count, k = a.itemSize, out = new Float32Array(n * k), get = ['getX', 'getY', 'getZ', 'getW'];
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) out[i * k + j] = a[get[j]](i);
  return new THREE.BufferAttribute(out, k);
}
function flipWinding(g) {
  if (!g.index) { const idx = []; for (let i = 0; i < g.attributes.position.count; i++) idx.push(i); g.setIndex(idx); }
  const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
}

export function createFurnisher({ renderer, clip, redraw }) {
  const cache = new Map();                              // key -> template group
  const meta = new WeakMap();                           // template -> { key, instances, baked }  (not userData: clones copy that)
  const rt = new THREE.WebGLRenderTarget(128, 128, { depthBuffer: true });
  const px = new Uint8Array(128 * 128 * 4);
  const bakeScene = new THREE.Scene(); bakeScene.overrideMaterial = depthMat;
  const queue = []; let baking = false;

  const keyOf = (p, photoTex) => {
    const { id, x, y, z, rot, photo, ...shape } = p;
    return JSON.stringify(shape) + '|' + (photoTex?.uuid || '') + '|' + shapeReady(p);
  };

  // merge a maker's group into one mesh per material, in the group's frame; every mesh gets a (white) colour channel
  function mergeTemplate(g) {
    g.updateMatrixWorld(true);
    const byMat = new Map(), others = [];
    g.traverse(o => { if (!o.isMesh) return; if (Array.isArray(o.material)) { others.push(o); return; }
      (byMat.get(o.material) || byMat.set(o.material, []).get(o.material)).push(o); });
    const out = new THREE.Group();
    for (const [m0, list] of byMat) {
      const geos = list.map(o => {
        const s = o.geometry, gg = new THREE.BufferGeometry();
        gg.setAttribute('position', toFloat(s.attributes.position));
        if (s.attributes.normal) gg.setAttribute('normal', toFloat(s.attributes.normal));
        gg.setAttribute('uv', s.attributes.uv ? toFloat(s.attributes.uv) : new THREE.BufferAttribute(new Float32Array(s.attributes.position.count * 2), 2));
        gg.setAttribute('color', m0.vertexColors && s.attributes.color ? toFloat(s.attributes.color) : new THREE.BufferAttribute(new Float32Array(s.attributes.position.count * 3).fill(1), 3));
        if (s.index) gg.setIndex(Array.from(s.index.array));
        gg.applyMatrix4(o.matrixWorld); if (o.matrixWorld.determinant() < 0) flipWinding(gg);
        if (!gg.attributes.normal) gg.computeVertexNormals();
        if (!gg.index) gg.setIndex(Array.from({ length: gg.attributes.position.count }, (_, i) => i));   // all indexed, so all can merge
        return gg;
      });
      const geo = mergeGeometries(geos, false); geos.forEach(x => x.dispose());
      const m = m0.clone(); m.clippingPlanes = [clip]; m.vertexColors = true;
      const mesh = new THREE.Mesh(geo, m); mesh.renderOrder = list[0].renderOrder; out.add(mesh);
    }
    for (const o of others) {                            // multi-material meshes stay as they are (rare)
      const c = o.clone(); c.applyMatrix4(o.matrixWorld.clone().multiply(o.matrix.clone().invert()));
      c.material = o.material.map(m => { const k = m.clone(); k.clippingPlanes = [clip]; return k; }); out.add(c);
    }
    return out;
  }

  // ─── GPU depth views of the template, from direction `dir` (unit), over a square of half-size R around `c` ───
  function depthView(obj, dir, c, R, size = 128) {
    const cam = new THREE.OrthographicCamera(-R, R, R, -R, 0.01, 4 * R);
    cam.position.copy(c).addScaledVector(dir, 2 * R);
    cam.up.set(Math.abs(dir.y) > 0.9 ? 1 : 0, Math.abs(dir.y) > 0.9 ? 0 : 1, 0);
    cam.lookAt(c); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    depthMat.uniforms.near.value = cam.near; depthMat.uniforms.far.value = cam.far;
    if (rt.width !== size) rt.setSize(size, size);
    renderer.setRenderTarget(rt); renderer.setClearColor(0xffffff, 1); renderer.clear();
    renderer.render(bakeScene, cam);
    const buf = size === 128 ? px : new Uint8Array(size * size * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, size, size, buf);
    const depth = new Float32Array(size * size), span = cam.far - cam.near;
    for (let i = 0; i < size * size; i++) depth[i] = cam.near + (buf[4 * i] / 255 + buf[4 * i + 1] / 65025) * span;
    return { cam, depth, size };
  }
  const sq = new THREE.Vector3();
  const sample = (v, p) => {                            // view-space depth of point p, and the stored depth there
    const q = sq.copy(p).applyMatrix4(v.cam.matrixWorldInverse), d = -q.z;
    const n = q.applyMatrix4(v.cam.projectionMatrix);
    const x = Math.floor((n.x * 0.5 + 0.5) * v.size), y = Math.floor((n.y * 0.5 + 0.5) * v.size);
    if (x < 0 || y < 0 || x >= v.size || y >= v.size) return [d, Infinity];
    return [d, v.depth[y * v.size + x]];
  };

  function bake(tpl, p) {
    const prevRT = renderer.getRenderTarget(), prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
    const prevClip = renderer.localClippingEnabled; renderer.localClippingEnabled = false;
    const box = new THREE.Box3().setFromObject(tpl), sph = box.getBoundingSphere(new THREE.Sphere());
    const R = sph.radius * 1.02, c = sph.center, texel = 2 * R / 128;
    const meshes = tpl.children.filter(o => o.isMesh && o.geometry.attributes.color);
    bakeScene.add(...meshes.map(o => { const k = new THREE.Mesh(o.geometry); k.matrix.copy(o.matrix); k.matrixAutoUpdate = false; return k; }));
    try {
      // ambient occlusion per vertex; light from below (the floor's bounce) counts a little over half
      const views = DIRS.map(d => depthView(bakeScene, d, c, R));
      const P = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Vector3();
      for (const o of meshes) {
        const pos = o.geometry.attributes.position, nor = o.geometry.attributes.normal, col = o.geometry.attributes.color;
        for (let i = 0; i < pos.count; i++) {
          P.fromBufferAttribute(pos, i); N.fromBufferAttribute(nor, i).normalize();
          Q.copy(P).addScaledVector(N, texel * 1.2);
          let vis = 0, sum = 0;
          for (let k = 0; k < DIRS.length; k++) {
            const ndl = N.dot(DIRS[k]); if (ndl <= 0.05) continue;
            const w = ndl * (DIRS[k].y < 0 ? 0.55 : 1);
            const [d, stored] = sample(views[k], Q);
            sum += w; if (d <= stored + texel * 1.5) vis += w;
          }
          const ao = sum ? vis / sum : 1;
          const low = 0.82 + 0.18 * Math.min(1, P.y / 0.6);     // a little darker right by the floor
          const v = Math.min(1, (0.28 + 0.78 * Math.pow(ao, 1.25)) * low);
          col.setXYZ(i, v * col.getX(i), v * col.getY(i), v * col.getZ(i));     // over the part's own tint, where it has one
        }
        col.needsUpdate = true;
      }
      // contact shadow: the piece seen from below; the closer a surface is to the floor, the darker its shadow
      if (!FLAT.has(p.type) && !WALL_HUNG.has(p.type) && !(p.z > 0.3)) {
        const M = 0.45, hx = Math.max(-box.min.x, box.max.x) + M, hz = Math.max(-box.min.z, box.max.z) + M, H = Math.max(hx, hz);
        const S = 96, v = depthView(bakeScene, new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 0), H, S);
        const floorD = 2 * H;                            // the camera sits 2H below the floor
        const a = new Float32Array(S * S);
        for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
          const x = -hx + 2 * hx * (i + 0.5) / S, z = hz - 2 * hz * (j + 0.5) / S;
          const [, stored] = sample(v, new THREE.Vector3(x, 0, z));
          const h = stored - floorD; a[j * S + i] = stored < v.cam.far * 0.995 ? Math.exp(-Math.max(0, h) / 0.55) : 0;
        }
        for (let pass = 0; pass < 3; pass++) for (const horiz of [true, false]) {   // soften: box blur, 3 passes each way
          const b = a.slice(), r = 3;
          for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
            let s = 0, n = 0; for (let k = -r; k <= r; k++) { const ii = horiz ? i + k : i, jj = horiz ? j : j + k;
              if (ii >= 0 && jj >= 0 && ii < S && jj < S) { s += b[jj * S + ii]; n++; } }
            a[j * S + i] = s / n;
          }
        }
        const data = new Uint8Array(S * S * 4);
        for (let i = 0; i < S * S; i++) data[4 * i + 3] = Math.round(255 * Math.min(1, a[i]));
        const tex = new THREE.DataTexture(data, S, S); tex.needsUpdate = true; tex.magFilter = tex.minFilter = THREE.LinearFilter;
        const blob = new THREE.Mesh(new THREE.PlaneGeometry(2 * hx, 2 * hz).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ color: 0x000000, map: tex, transparent: true, opacity: 0.62, depthWrite: false,
            polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, clippingPlanes: [clip], toneMapped: false }));
        blob.position.y = 0.012; blob.renderOrder = -1; blob.userData.shadow = true; blob.raycast = () => {};
        tpl.add(blob);
        for (const inst of meta.get(tpl).instances) inst.add(blob.clone());
      }
    } finally {
      bakeScene.clear(); renderer.setRenderTarget(prevRT); renderer.setClearColor(prevClear, prevAlpha);
      renderer.localClippingEnabled = prevClip;
    }
  }
  function pump() {
    if (baking || !queue.length) return;
    baking = true;
    setTimeout(() => {
      const [tpl, p] = queue.shift();
      if (cache.get(meta.get(tpl)?.key) === tpl) try { bake(tpl, p); meta.get(tpl).baked = true; } catch (e) { console.warn('furniture bake', e); }
      baking = false; redraw?.(); pump();
    }, 30);
  }

  function template(p, photoTex) {
    const key = keyOf(p, photoTex);
    let tpl = cache.get(key);
    if (!tpl) {
      tpl = mergeTemplate(shape3d(p, photoTex)); meta.set(tpl, { key, instances: [], baked: false });
      cache.set(key, tpl); queue.push([tpl, p]); pump();
    }
    return tpl;
  }

  // build every piece; returns the groups. A maker module not loaded yet shows its generic shape, then `onReady` rebuilds.
  function build(pieces, photoFor, onReady) {
    if (pieces.some(p => !shapeReady(p))) prepareShapes(pieces).then(n => n && onReady?.());
    const used = new Set(), out = [];
    for (const tpl of cache.values()) meta.get(tpl).instances = [];
    for (const p of pieces) {
      const tpl = template(p, photoFor(p)); used.add(tpl);
      const g = tpl.clone(); meta.get(tpl).instances.push(g); g.userData = { piece: p.id };
      out.push(g);
    }
    for (const [k, tpl] of cache) if (!used.has(tpl)) {   // pieces gone from the design: free their meshes
      cache.delete(k); tpl.traverse(o => { if (o.isMesh) { o.geometry.dispose(); [].concat(o.material).forEach(m => m.dispose()); } });
    }
    return out;
  }
  return { build, get pending() { return queue.length + (baking ? 1 : 0); }, get templates() { return cache.size; } };
}
