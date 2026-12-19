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
  { id: 'checker_stone', label: 'Brittany Gray / Avalon Beige checker', color: '#a59d8f' },   // presentation, pantry
  { id: 'avalon_beige', label: 'Avalon Beige limestone 16×24', color: '#cbbea8' },          // mudroom
  { id: 'thassos_mosaic', label: 'Thassos + green marble mosaic', color: '#dfe3dc' },       // bath 2
  { id: 'roman_vanilla', label: 'Vanilla travertine, Roman pattern', color: '#ece2cf' },     // veranda
];
export const PAINTS = [
  { id: 'alabaster', label: 'SW 7008 Alabaster', color: '#edeae0' },     // owner, 10 Dec 2026: every wall downstairs
  { id: 'northern_cliffs', label: 'BM 1536 Northern Cliffs', color: '#bab5a7' },   // owner, 13 Dec 2026: dining walls + shelves
  { id: 'natural_cream', label: 'BM OC-14 Natural Cream', color: '#dad5c6' },        // presentation: guest quarters, kitchen
  { id: 'french_toile', label: 'BM CSP-595 French Toile', color: '#a2b0b7' },        // presentation: game room cabinetry
  { id: 'boothbay_gray', label: 'BM HC-165 Boothbay Gray', color: '#aab2b0' },       // presentation: guest wardrobe
  { id: 'warm_white', label: 'Warm white', color: '#f2eee6' },
  { id: 'bright_white', label: 'Bright white', color: '#f8f8f6' },
  { id: 'greige', label: 'Greige', color: '#d9d1c3' },
  { id: 'putty', label: 'Putty', color: '#c9bba3' },
  { id: 'sage', label: 'Sage', color: '#b4bba2' },
  { id: 'blue_grey', label: 'Blue-grey', color: '#9ea9b0' },
  { id: 'navy', label: 'Navy', color: '#2f3b4c' },
  { id: 'charcoal', label: 'Charcoal', color: '#4a4846' },
  { id: 'garage_grey', label: 'Garage cabinet grey', color: '#575554' },   // owner, 19 Dec 2026: garage + workroom walls, as the cabinets
  { id: 'clay', label: 'Clay', color: '#b98a6e' },
  { id: 'olive', label: 'Olive', color: '#6f6b4b' },
];
export const FLOOR = Object.fromEntries(FLOORS.map(f => [f.id, f]));
export const PAINT = Object.fromEntries(PAINTS.map(f => [f.id, f]));

// owner, 13 Dec 2026: room colours and floors from the designer's presentation (Final Full Home Presentation V5)
const DEFAULT_PAINT = { garage: 'garage_grey', dining: 'northern_cliffs', pantry: 'northern_cliffs', quarters: 'natural_cream' };
export const MODEL_FLOOR = { pantry: 'checker_stone', mud: 'avalon_beige', bath2: 'thassos_mosaic',
  hall1: 'avalon_beige', powder: 'avalon_beige' };   // owner, 13 Dec 2026: the mudroom stone runs on to the game room
const DEFAULT_FLOOR = { ...MODEL_FLOOR, porch: 'limestone', garage: 'concrete', veranda: 'roman_vanilla' };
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

// the detailed model's wall layer when a scheme leaves a room alone: Alabaster, except the porch (and the garage,
// owner 19 Dec 2026: painted the cabinets' dark grey through, the workroom behind its doors too)
export const modelPaint = rid => (/^porch$/.test(rid) ? null : PAINT[DEFAULT_PAINT[rid]]?.color || PAINT.alabaster.color);
// painted cabinetry that keeps its own colour whatever the walls are
export const MODEL_CABINET = { mud: PAINT.northern_cliffs.color, bath2: PAINT.northern_cliffs.color, game: PAINT.french_toile.color,
  quarters: PAINT.boothbay_gray.color };

// non-furniture finishes listed (with where to buy) at the foot of the Furniture list
export const FINISH_LINKS = [
  { title: 'Sandberg Ewa wallpaper, Gray 806-21', brand: 'Wallpaper Twins', where: 'Dining', img: 'data/design/wallpaper_ewa.jpg',
    url: 'https://wallpapertwins.com/shop/sandberg/ewa/806-21-ewa-gray/' },
];
