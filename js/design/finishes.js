// Per-room finishes.  Defaults follow the drawings' finish notes (wood floors, tile in the baths and porch,
// concrete in the garage) and the finished-variant renders (warm white plaster walls).
export const FLOORS = [
  { id: 'oak_natural', label: 'White oak, natural', color: '#c9a57a' },
  { id: 'oak_light', label: 'White oak, light wash', color: '#ddc7a6' },
  { id: 'oak_smoked', label: 'Oak, smoked', color: '#8a6a4c' },
  { id: 'walnut', label: 'Walnut', color: '#5d4330' },
  { id: 'tile_light', label: 'Tile, light', color: '#e4e0d8' },
  { id: 'tile_dark', label: 'Tile, charcoal', color: '#55534f' },
  { id: 'limestone', label: 'Limestone', color: '#d8ceb9' },
  { id: 'marble', label: 'Marble', color: '#eeece8' },
  { id: 'carpet', label: 'Carpet, oatmeal', color: '#cbbfa8' },
  { id: 'concrete', label: 'Concrete', color: '#a7a49e' },
];
export const PAINTS = [
  { id: 'alabaster', label: 'SW 7008 Alabaster', color: '#edeae0' },     // owner, 10 Dec 2026: every wall downstairs
  { id: 'northern_cliffs', label: 'BM 1536 Northern Cliffs', color: '#bab5a7' },   // owner, 13 Dec 2026: dining walls + shelves
  { id: 'warm_white', label: 'Warm white', color: '#f2eee6' },
  { id: 'bright_white', label: 'Bright white', color: '#f8f8f6' },
  { id: 'greige', label: 'Greige', color: '#d9d1c3' },
  { id: 'putty', label: 'Putty', color: '#c9bba3' },
  { id: 'sage', label: 'Sage', color: '#b4bba2' },
  { id: 'blue_grey', label: 'Blue-grey', color: '#9ea9b0' },
  { id: 'navy', label: 'Navy', color: '#2f3b4c' },
  { id: 'charcoal', label: 'Charcoal', color: '#4a4846' },
  { id: 'clay', label: 'Clay', color: '#b98a6e' },
  { id: 'olive', label: 'Olive', color: '#6f6b4b' },
];
export const FLOOR = Object.fromEntries(FLOORS.map(f => [f.id, f]));
export const PAINT = Object.fromEntries(PAINTS.map(f => [f.id, f]));

const DEFAULT_PAINT = { garage: 'bright_white', dining: 'northern_cliffs' };
const DEFAULT_FLOOR = { bath2: 'tile_light', powder: 'oak_natural', porch: 'limestone', garage: 'concrete', veranda: 'limestone' };
export function roomFinish(scheme, roomId) {
  const f = scheme.finishes?.[roomId] || {};
  const floor = f.floor || DEFAULT_FLOOR[roomId] || 'oak_natural';
  const paint = f.paint || DEFAULT_PAINT[roomId] || 'alabaster';
  return {
    floor, paint,
    floorColor: f.floorColor || FLOOR[floor]?.color || '#c9a57a',
    paintColor: f.paintColor || PAINT[paint]?.color || '#edeae0',
  };
}

// the detailed model's wall layer when a scheme leaves a room alone: Alabaster, except the garage and porch
export const modelPaint = rid => (/^(garage|porch)$/.test(rid) ? null : rid === 'dining' ? PAINT.northern_cliffs.color : PAINT.alabaster.color);
