// Furniture types: default size (inches), colour, a top-down glyph for the plan and a true-size 3D shape.
// Local frame (feet): origin at the piece centre on the floor; FRONT = plan "down" (svg +y / three +z).

const T = (id, label, w, d, h, color, group, extra = {}) => ({ id, label, w, d, h, color, group, z: 0, ...extra });

export const TYPES = [
  T('sofa', 'Sofa', 84, 38, 34, '#cfc6b6', 'Seating'),
  T('sectional', 'Sectional (chaise right)', 112, 64, 34, '#cfc6b6', 'Seating'),
  T('loveseat', 'Loveseat', 64, 36, 34, '#cfc6b6', 'Seating'),
  T('armchair', 'Armchair', 32, 34, 32, '#9a6b45', 'Seating'),
  T('ottoman', 'Ottoman', 30, 30, 17, '#bfb4a2', 'Seating'),
  T('bench', 'Bench', 54, 16, 18, '#a57f58', 'Seating'),
  T('dining_chair', 'Dining chair', 20, 22, 36, '#7a5a3c', 'Dining'),
  T('bar_stool', 'Bar stool', 18, 18, 30, '#3b332b', 'Dining'),
  T('dining_table', 'Dining table', 84, 40, 30, '#9b7652', 'Dining'),
  T('round_table', 'Round table', 54, 54, 30, '#9b7652', 'Dining', { round: true }),
  T('coffee_table', 'Coffee table', 48, 26, 18, '#a8865f', 'Tables'),
  T('round_coffee', 'Round coffee table', 36, 36, 17, '#a8865f', 'Tables', { round: true }),
  T('side_table', 'Side table', 22, 22, 24, '#a8865f', 'Tables', { round: true }),
  T('console', 'Console table', 60, 16, 30, '#8c6a49', 'Tables'),
  T('desk', 'Desk', 54, 26, 30, '#8c6a49', 'Tables'),
  T('media', 'Media console', 72, 18, 24, '#8c6a49', 'Storage'),
  T('dresser', 'Dresser', 60, 20, 34, '#d9d2c4', 'Storage'),
  T('nightstand', 'Nightstand', 24, 18, 26, '#d9d2c4', 'Storage'),
  T('bookcase', 'Bookcase', 36, 14, 84, '#d9d2c4', 'Storage'),
  T('bed_queen', 'Queen bed', 64, 86, 48, '#e6e0d6', 'Bedroom'),
  T('bed_king', 'King bed', 80, 86, 50, '#e6e0d6', 'Bedroom'),
  T('rug', 'Rug', 96, 120, 0.5, '#b9ad97', 'Decor'),
  T('round_rug', 'Round rug', 96, 96, 0.5, '#b9ad97', 'Decor', { round: true }),
  T('floor_lamp', 'Floor lamp', 18, 18, 62, '#e8e2d6', 'Decor', { round: true }),
  T('table_lamp', 'Table lamp', 15, 15, 26, '#e8e2d6', 'Decor', { round: true, z: 24 }),
  T('plant', 'Plant', 24, 24, 60, '#6e8a5a', 'Decor', { round: true }),
  T('tv', 'TV (wall)', 57, 3, 33, '#1d1d1f', 'Decor', { z: 48 }),
  T('art', 'Art / mirror (wall)', 36, 2, 48, '#d8cfc0', 'Decor', { z: 54 }),
  T('piano', 'Piano', 58, 24, 40, '#1d1d1f', 'Other'),
  T('box', 'Other (box)', 36, 24, 30, '#bdb5a6', 'Other'),
];
export const TYPE = Object.fromEntries(TYPES.map(t => [t.id, t]));
export const FLAT = new Set(['rug', 'round_rug']);            // no collision, drawn under everything
export const WALL_HUNG = new Set(['tv', 'art']);

// ─── 2D glyphs (svg-local feet, front toward +y) ───────────────────────────
const r = (x, y, w, h, cls, fill, rx = 0.15) =>
  `<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}"${fill ? ` fill="${fill}"` : ''}/>`;
const c = (cx, cy, rr, cls, fill) => `<ellipse class="${cls}" cx="${cx}" cy="${cy}" rx="${rr[0]}" ry="${rr[1]}"${fill ? ` fill="${fill}"` : ''}/>`;
const shade = (hex, k) => {                                        // darken (k<0) / lighten (k>0)
  const n = parseInt(hex.slice(1), 16); let R = n >> 16, G = (n >> 8) & 255, B = n & 255;
  const f = v => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return '#' + ((1 << 24) | (f(R) << 16) | (f(G) << 8) | f(B)).toString(16).slice(1);
};
export { shade };

export function glyph(p) {
  const t = TYPE[p.type] || TYPE.box, w = p.w, d = p.d, x0 = -w / 2, y0 = -d / 2, col = p.color || t.color;
  const dk = shade(col, -0.18);
  const body = t.round || p.type === 'round_rug' ? c(0, 0, [w / 2, d / 2], 'body', col) : r(x0, y0, w, d, 'body', col,
    FLAT.has(p.type) ? 0.05 : 0.25);
  let det = '';
  const back = Math.min(0.75, d * 0.25), arm = Math.min(0.55, w * 0.12);
  switch (p.type) {
    case 'sofa': case 'loveseat': case 'armchair':
      det = r(x0, y0, w, back, 'detail', dk) + r(x0, y0, arm, d, 'detail', dk) + r(-x0 - arm, y0, arm, d, 'detail', dk);
      if (p.type !== 'armchair') { const n = p.type === 'loveseat' ? 2 : 3, sw = (w - 2 * arm) / n;
        for (let i = 1; i < n; i++) det += `<line class="detail" x1="${x0 + arm + i * sw}" y1="${y0 + back}" x2="${x0 + arm + i * sw}" y2="${-y0}"/>`; }
      break;
    case 'sectional': {                                            // seats along the back, chaise on the right
      const sd = Math.min(d, 38 / 12);
      return `<path class="body" fill="${col}" d="M${x0},${y0} H${-x0} V${-y0} H${-x0 - 3} V${y0 + sd} H${x0} Z"/>` +
        r(x0, y0, w, back, 'detail', dk) + r(x0, y0, arm, sd, 'detail', dk) +
        `<line class="detail" x1="${-x0 - 3}" y1="${y0 + back}" x2="${-x0 - 3}" y2="${y0 + sd}"/>`;
    }
    case 'dining_chair': case 'bar_stool': det = r(x0, y0, w, Math.min(0.25, d * 0.2), 'detail', dk); break;
    case 'bed_queen': case 'bed_king':
      det = r(x0, y0, w, 0.35, 'detail', dk) + r(x0 + 0.3, y0 + 0.5, w / 2 - 0.45, 1.2, 'detail', '#fff') +
        r(0.15, y0 + 0.5, w / 2 - 0.45, 1.2, 'detail', '#fff') + `<line class="detail" x1="${x0}" y1="${y0 + 2.3}" x2="${-x0}" y2="${y0 + 2.3}"/>`;
      break;
    case 'rug': det = r(x0 + 0.35, y0 + 0.35, w - 0.7, d - 0.7, 'detail', null, 0.05); break;
    case 'round_rug': det = c(0, 0, [w / 2 - 0.35, d / 2 - 0.35], 'detail'); break;
    case 'plant': det = [0, 1, 2, 3, 4].map(i => { const a = i * 1.257; return `<line class="detail" x1="0" y1="0" x2="${Math.cos(a) * w * 0.45}" y2="${Math.sin(a) * d * 0.45}"/>`; }).join(''); break;
    case 'floor_lamp': case 'table_lamp': det = c(0, 0, [w * 0.12, d * 0.12], 'detail'); break;
    case 'bookcase': for (let i = 1; i < 3; i++) det += `<line class="detail" x1="${x0 + i * w / 3}" y1="${y0}" x2="${x0 + i * w / 3}" y2="${-y0}"/>`; break;
    case 'dresser': case 'media': case 'nightstand': det = `<line class="detail" x1="${x0}" y1="${-y0 - 0.15}" x2="${-x0}" y2="${-y0 - 0.15}"/>`; break;
    case 'piano': det = r(x0, y0, w, d * 0.45, 'detail', '#2a2a2c'); break;
    default: break;
  }
  const front = t.round || FLAT.has(p.type) ? '' : `<line class="front" x1="${x0 + w * 0.2}" y1="${-y0}" x2="${-x0 - w * 0.2}" y2="${-y0}"/>`;
  return body + det + front;
}
