import * as THREE from 'three';
import { mat, box, cyl, LEG, edisonOak, woodUV, IN, canvasTex, fabric, fabricMat, woodMat, solid, put, rbox, taperLeg, softBox, sheenFabric, fabricUV, spool, photoTex, shade, cloth, sew, pillow } from './common.js';

// Pippa accent chair (Bassett, owner's choice, 12 Dec 2026): a dark spool-turned frame - bobbin front legs rising to
// the arms, spool back posts with a spool top rail and three spindles behind the back, square splayed back legs - with
// a tall upholstered back, a deep seat cushion over an upholstered deck, short padded arm rests. Owner, 24 Dec 2026: covered
// in their green-olive grid weave with cream nubs (swatch 1), the frame in the dark brown finish sample (2), a sage pillow with
// stitched chevron stripes on the seat (3). 39"H x 28.5"W x 35"D.
function pippa(p) {
  const g = new THREE.Group(), W = 28.5 * IN, D = 35 * IN, H = 39 * IN;
  const wood = woodMat('#4b3b30', 0.4); Object.assign(wood, { envMapIntensity: 1.1 });
  const fab = cloth('lr1_grid', { relief: 0.8 });
  const up = (geo, x, y, z) => put(g, sew(geo, 9), fab, x, y, z);
  const fx = W / 2 - 1.1 * IN, fz = D / 2 - 2 * IN, bx = W / 2 - 1.4 * IN, bz = -D / 2 + 3.5 * IN;
  const apron0 = 7.5 * IN, apron1 = 11 * IN, armY = 23 * IN;
  // front legs: bobbins from the floor to above the arm, a ball finial
  for (const s of [-1, 1]) { put(g, spool(apron0 - 0.2 * IN, 0.6 * IN, 0.95 * IN), wood, s * fx, 0, fz);
    put(g, rbox(2 * IN, apron1 - apron0 + 1.6 * IN, 2 * IN, 0.15 * IN, 1), wood, s * fx, (apron0 + apron1) / 2 + 0.4 * IN, fz, 'y');       // a square block where the rails meet the leg
    put(g, spool(armY + 1.2 * IN - apron1, 0.62 * IN, 0.95 * IN), wood, s * fx, apron1 + 1.2 * IN, fz);
    put(g, new THREE.SphereGeometry(0.95 * IN, 12, 8), wood, s * fx, armY + 2.9 * IN, fz); }
  // back legs: square, splayed back below the seat
  for (const s of [-1, 1]) { const l = put(g, new THREE.BoxGeometry(1.4 * IN, apron1 + 0.3 * IN, 1.4 * IN), wood, s * bx, (apron1 + 0.3 * IN) / 2, bz - 1 * IN, 'y');
    l.rotation.x = 0.14; }
  // back posts: spools from the apron to the top, raked back a little
  const rake = 0.07, postL = H - apron1 - 0.6 * IN;
  const back = new THREE.Group(); back.position.set(0, apron1, bz); back.rotation.x = -rake; g.add(back);
  const bput = (geo, x, y, z, m = wood) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; back.add(o); return o; };
  for (const s of [-1, 1]) { bput(spool(postL, 0.62 * IN, 0.95 * IN), s * bx, 0, 0);
    bput(new THREE.SphereGeometry(0.9 * IN, 12, 8), s * bx, postL + 0.3 * IN, 0); }
  const rail = bput(spool(2 * bx, 0.55 * IN, 0.85 * IN), -bx, postL - 0.4 * IN, 0); rail.rotation.z = -Math.PI / 2;   // spool top rail
  const midY = 6 * IN, mid = bput(new THREE.BoxGeometry(2 * bx, 1.2 * IN, 1.1 * IN), 0, midY, -0.4 * IN);        // rail behind the seat
  for (const x of [-0.5, 0, 0.5]) bput(spool(postL - 0.4 * IN - midY, 0.45 * IN, 0.72 * IN), x * bx * 0.95, midY, -0.6 * IN);  // three spindles
  // the tall upholstered back, in front of the posts
  const bw = 2 * bx - 1.6 * IN, bh = postL - 4 * IN - 1.5 * IN, bt = 5 * IN;
  const bg = sew(softBox(bw, bh, bt, 1.6 * IN, 0.3 * IN, 0.9 * IN, 0.2 * IN), 9); const bo = bput(bg, 0, 4 * IN + bh / 2, 1.2 * IN + bt / 2, fab);
  // apron: dark wood rails round the seat
  const ah = apron1 - apron0, aw = 2 * fx, ad = fz - bz;
  put(g, new THREE.BoxGeometry(aw, ah, 0.9 * IN), wood, 0, apron0 + ah / 2, fz - 0.2 * IN, true);
  for (const s of [-1, 1]) put(g, new THREE.BoxGeometry(0.9 * IN, ah, ad), wood, s * (fx - 0.1 * IN), apron0 + ah / 2, (fz + bz) / 2, true);
  // upholstered deck, then the deep seat cushion
  up(softBox(aw - 1.4 * IN, 3 * IN, ad - 1 * IN, 0.8 * IN, 0.1 * IN, 0.25 * IN), 0, apron1 + 1.5 * IN, (fz + bz) / 2 + 0.3 * IN);
  const sw = 2 * fx - 2.4 * IN, sd = fz + 1.2 * IN - (bz + 1.2 * IN + bt), sh = 6.5 * IN;
  up(softBox(sw, sh, sd, 2 * IN, 0.8 * IN, 0.5 * IN, 0.3 * IN), 0, apron1 + 3 * IN + sh / 2, fz + 1.2 * IN - sd / 2);
  // arms: a spool from the front post back to the back post, a short padded rest on top
  for (const s of [-1, 1]) {
    const a = put(g, spool(fz - bz, 0.5 * IN, 0.78 * IN), wood, s * fx, armY, bz); a.rotation.x = Math.PI / 2;
    up(softBox(3.6 * IN, 2.6 * IN, 13 * IN, 1.1 * IN, 0.3 * IN, 0.1 * IN, 0.2 * IN), s * fx, armY + 1.9 * IN, fz - 1.4 * IN - 6.5 * IN);
  }
  // the pillow, sitting on the seat against the back
  const pl = put(g, pillow(19 * IN, 19 * IN, 6.5 * IN, 8.4, { seed: 2 }), cloth('lr3_chevron', { relief: 0.8 }), 0, apron1 + 3 * IN + sh + 9.4 * IN, bz + 1.2 * IN + bt + 4.4 * IN);
  pl.rotation.set(-0.24, 0, 0.03);
  return g;
}

export default pippa;
