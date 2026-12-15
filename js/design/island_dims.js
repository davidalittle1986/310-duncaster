// The kitchen island's footprint, shared by the 3D build (island.js) and the 2D plan (main.js) - no three.js here.
// owner, 14 Dec 2026: 52 in clear from the stone's working edge to the range run's face (plan x 31.187); the island
// moves west from the model's position (stone edge x 27.98) by ISLAND_DX.
export const ISLAND_DX = (31.187 - 52 / 12) - 27.98;
export const OH = 16.5 / 12;                                   // the overhangs, seating side and south end
export const TX1 = 27.98 + ISLAND_DX, TZ0 = -34.69, TZ1 = -23.70;   // the stone: working edge, south and north ends (world z)
export const X0 = 24.14 + ISLAND_DX, X1 = 27.81 + ISLAND_DX, ZS = TZ0 + OH, ZN = -23.87, TOP = 2.92;   // base footprint, stone underside
export const TX0 = X0 - OH;                                     // the stone's seating edge
export const WX0 = TX0 + (TZ1 - ZN), WL = 1.5;                  // the north wing
export const ISLAND_ZS_PLAN = -ZS;
// the plan's island and its top (ground.json is generated from the as-built model and still has the old position)
export function islandPlanOverride(plan) {
  for (const b of plan.builtins) {
    if (b.name === 'island') Object.assign(b, { x0: X0, x1: X1, y0: -ZN, y1: -ZS });
    if (b.name === 'island_top') Object.assign(b, { x0: TX0, x1: TX1, y0: -TZ1, y1: -TZ0 });
  }
  return plan;
}
