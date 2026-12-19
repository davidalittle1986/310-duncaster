// The garage's third bay closed off (owner, 19 Dec 2026, from a site photo and a mark-up of the plan): a wall across
// the bay 3 ft 2 in north of the game room's south wall line, a pair of 2'-8" x 8'-0" swing doors in a cased opening
// in its middle, and an 8 ft painted cabinet either side of the doors on the garage face, each against its side wall.
// Shared by the 3D build (garagebay.js) and the 2D plan (main.js) - no three.js here. Plan feet: x across, y back
// (world z = -y), z up.
export const BAY = {
  XW: 55.786, XE: 68.188,      // the bay's west (game room wall) and east (exterior wall) faces, as built in the model
  YS: 63.42, YN: 63.816,       // the new wall's garage (south) and bay (north) faces: 2x4 studs, 5/8 in board each side
  YB: 74.992,                  // the bay's back wall (the rear exterior wall's inside face)
  YJ: 60.278,                  // the garage's wall jogs out to the bay's west wall here: an outside corner at XW
  H: 10.0,                     // the garage ceiling
  CW: 3.0, CD: 2.0, CH: 8.0,   // the cabinets: 36 in wide, 24 in deep, 8 ft tall
  DW: 32 / 12, DH: 8.0,        // each door leaf 2'-8" x 8'-0", 1/2 in off the floor
};
// the opening between the cabinets: jamb faces XL / XR (two leaves and three 1/8 in gaps), the head jamb's underside HJ
export function bayOpening() {
  const { XW, XE, CW, DW, DH } = BAY, mid = (XW + CW + XE - CW) / 2, half = (2 * DW + 3 / 96) / 2;
  return { XL: mid - half, XR: mid + half, HJ: DH + 0.5 / 12 + 1 / 96, mid };
}
// the wall, the doorway and the two cabinets into the plan's walls, openings and built-ins
export function garageBayPlanOverride(plan) {
  const { XW, XE, YS, YN, H, CW, CD, CH } = BAY, { XL, XR, HJ } = bayOpening(), src = 'owner, 19 Dec 2026: site photo';
  plan.walls.push(
    { x0: XW, x1: XL, y0: YS, y1: YN, z0: 0, z1: H, kind: 'int', wall: 'bay3_w' },
    { x0: XR, x1: XE, y0: YS, y1: YN, z0: 0, z1: H, kind: 'int', wall: 'bay3_e' },
    { x0: XL, x1: XR, y0: YS, y1: YN, z0: HJ, z1: H, kind: 'int', wall: 'bay3_head' });
  plan.openings.push({ name: 'bay3_doors', kind: 'door', x0: XL, x1: XR, y0: (YS + YN) / 2, y1: (YS + YN) / 2, z0: 0, z1: HJ });
  plan.builtins.push(
    { x0: XW, x1: XW + CW, y0: YS - CD, y1: YS, z0: 0, z1: CH, name: 'bay3_cab_w', mat: 'darkpaint', style: 'doors', src },
    { x0: XE - CW, x1: XE, y0: YS - CD, y1: YS, z0: 0, z1: CH, name: 'bay3_cab_e', mat: 'darkpaint', style: 'doors', src });
  return plan;
}
