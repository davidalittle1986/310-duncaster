// Reeded glass in the kitchen's upper doors (owner, 24 Dec 2026, from their photo of the glass): clear glass pressed into
// upright half-round reeds, 1/2 in apart. Each reed is a little lens: it squeezes a slice of what stands behind it, soft and
// streaked, between a bright edge and a fine dark line. The empty cupboard behind is painted,
// blurred and passed through the reeds once; the reeds' own relief then catches the room's reflections live.
import * as THREE from 'three';

const REED = 0.5 / 12, CELL = 512, PX = 24;     // reed pitch (ft); one pane's picture (px); px per reed
const REEDS = CELL / PX;                         // reeds across one picture

function pictures() {
  const cv = document.createElement('canvas'); cv.width = CELL * 4; cv.height = CELL * 2; const out = cv.getContext('2d');
  let s = 4711; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let n = 0; n < 8; n++) {
    const a = document.createElement('canvas'); a.width = a.height = CELL; const c = a.getContext('2d');
    const bg = c.createLinearGradient(0, 0, 0, CELL); bg.addColorStop(0, '#5b5b5b'); bg.addColorStop(0.3, '#7d7d7c'); bg.addColorStop(1, '#8c8b89');
    c.fillStyle = bg; c.fillRect(0, 0, CELL, CELL);
    // nothing stands in the cupboards (owner, 24 Dec 2026): just the painted back, shaded at the sides
    const sd = c.createLinearGradient(0, 0, CELL, 0); sd.addColorStop(0, 'rgba(40,38,34,0.3)'); sd.addColorStop(0.18, 'rgba(40,38,34,0)'); sd.addColorStop(0.82, 'rgba(40,38,34,0)'); sd.addColorStop(1, 'rgba(40,38,34,0.3)'); c.fillStyle = sd; c.fillRect(0, 0, CELL, CELL);
    // blur by scaling down and back (canvas filters are not on every phone)
    const b = document.createElement('canvas'); b.width = b.height = 40; const bc = b.getContext('2d'); bc.imageSmoothingQuality = 'high'; bc.drawImage(a, 0, 0, 40, 40);
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(b, 0, 0, CELL, CELL);
    const ox = (n % 4) * CELL, oy = Math.floor(n / 4) * CELL;
    const src = c.getImageData(0, 0, CELL, CELL).data, im = out.createImageData(CELL, CELL), d = im.data;
    const gain = Array.from({ length: Math.ceil(REEDS) + 1 }, () => 0.95 + 0.1 * r());
    for (let x = 0; x < CELL; x++) {
      const i = Math.floor(x / PX), t = (x % PX + 0.5) / PX * 2 - 1;                 // -1..1 across the reed
      const from = Math.max(0, Math.min(CELL - 1, Math.round((i + 0.5) * PX - t * PX * 2.1)));   // a lens: the slice turned about and squeezed
      const shade = (0.62 + 0.44 * Math.sqrt(1 - t * t)) * gain[i];
      const dark = Math.exp(-(((t - 0.93) / 0.09) ** 2)) * 0.72 + Math.exp(-(((t + 0.97) / 0.07) ** 2)) * 0.5;
      const lit = Math.exp(-(((t + 0.6) / 0.13) ** 2)) * 88 + Math.exp(-(((t - 0.48) / 0.09) ** 2)) * 24;
      for (let y = 0; y < CELL; y++) { const p = 4 * (y * CELL + from), q = 4 * (y * CELL + x);
        for (let k = 0; k < 3; k++) d[q + k] = Math.max(0, Math.min(255, (src[p + k] * shade) * (1 - dark) + lit)); d[q + 3] = 255; }
    }
    out.putImageData(im, ox, oy);
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

function relief() {                               // one reed: a half-round, as a normal map
  const cv = document.createElement('canvas'); cv.width = 32; cv.height = 4; const c = cv.getContext('2d'), im = c.createImageData(32, 4);
  for (let x = 0; x < 32; x++) for (let y = 0; y < 4; y++) { const nx = ((x + 0.5) / 16 - 1) * 0.8, i = 4 * (y * 32 + x);
    im.data[i] = (nx * 0.5 + 0.5) * 255; im.data[i + 1] = 128; im.data[i + 2] = (Math.sqrt(1 - nx * nx) * 0.5 + 0.5) * 255; im.data[i + 3] = 255; }
  c.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.channel = 1; return t;
}

// panes: { at, u0, u1, y0, y1, face } in feet; face 'z' looks along +z (u is x), face '-x' looks along -x (u is z)
export function buildReededGlass(clip, panes) {
  const pos = [], nor = [], uv = [], uv1 = [], idx = [];
  panes.forEach((p, i) => {
    const n = pos.length / 3, w = (p.u1 - p.u0) / REED, cu = (i % 4) / 4, cv = 1 - (Math.floor(i / 4) % 2) / 2, su = Math.min(1, w / REEDS) / 4;
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const u = p.u0 + (p.u1 - p.u0) * a, y = p.y0 + (p.y1 - p.y0) * b;
      p.face === 'z' ? pos.push(u, y, p.at) : pos.push(p.at, y, u);
      nor.push(...(p.face === 'z' ? [0, 0, 1] : [-1, 0, 0])); uv.push(cu + a * su, cv - 0.5 + b * 0.5); uv1.push(a * w, b);
    }
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2)); g.setIndex(idx);
  const map = pictures();
  const m = new THREE.MeshStandardMaterial({ name: 'ReededGlass', map, normalMap: relief(), roughness: 0.16, metalness: 0, envMapIntensity: 1.1,
    emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.14, side: THREE.DoubleSide, clippingPlanes: [clip] });
  const o = new THREE.Mesh(g, m); o.name = 'ReededGlass'; return o;
}
