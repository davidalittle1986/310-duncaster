#!/usr/bin/env node
// The walls' triangles (world metres) with their lightmap UVs, as JSON for tools/smooth_wall_light.py:  node tools/wall_tris.mjs out.json
import { createRequire } from 'module'; import { fileURLToPath } from 'url'; import fs from 'fs'; import path from 'path'; import os from 'os';
const DEPS = process.env.DUNCASTER_TOOLS || path.join(os.homedir(), '.cache/duncaster-tools'), req = createRequire(path.join(DEPS, 'package.json'));
const { NodeIO } = req('@gltf-transform/core'), { ALL_EXTENSIONS } = req('@gltf-transform/extensions'), draco3d = req('draco3dgltf');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() }).read(path.join(ROOT, 'data/design/house.glb'));
const out = {};
for (const n of doc.getRoot().listNodes()) { const name = n.getName(), mesh = n.getMesh(); if (!mesh || !/^(Paint__|Wallpaper__|Walls_|GameRoom_Paint|GreatRoom_FireWall|FrontDoor_ArchFill|Floor2_Structure)/.test(name)) continue;
  const M = n.getWorldMatrix(), T = out[name] = [];
  for (const p of mesh.listPrimitives()) { const P = p.getAttribute('POSITION'), U = p.getAttribute('TEXCOORD_1'), I = p.getIndices(); if (!U) continue; const cnt = I ? I.getCount() : P.getCount();
    for (let t = 0; t + 2 < cnt; t += 3) { const r = []; for (let k = 0; k < 3; k++) { const i = I ? I.getScalar(t + k) : t + k, [x, y, z] = P.getElement(i, []), [u, v] = U.getElement(i, []);
      r.push(M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14], u, v); } T.push(r.map(q => +q.toFixed(6))); } } }
fs.writeFileSync(process.argv[2], JSON.stringify(out)); console.log(Object.entries(out).map(([k, v]) => `${k}:${v.length}`).join(' '));
