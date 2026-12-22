// The game's icon set, drawn on a 16 x 16 grid. Font symbols (radiation sign, skull, gear ...) come out at odd sizes, cut off or as colour
// emoji depending on the phone, so none are used (tests/unit.test.js checks). Three ways in:
//   ic('gear')            SVG for HTML templates, sized by the font (.gi)
//   'text :gear: text'    in toasts, tips and other strings shown through iconize() / rich()
//   drawIcon(ctx, ...)    on a canvas (radar, off-screen markers)
const circ = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const at = (deg, r) => `${(8 + r * Math.sin(deg * Math.PI / 180)).toFixed(2)} ${(8 - r * Math.cos(deg * Math.PI / 180)).toFixed(2)}`;
const poly = (pts) => `M${pts.join('L')}z`;
const range = (n) => Array.from({ length: n }, (_, i) => i);

// name: fill path (even-odd), or [fill path, stroke path, stroke width]
const ICONS = {
  rad: circ(8, 8, 1.6) + [60, 180, 300].map((a) => `M${at(a - 30, 2.7)}L${at(a - 30, 7.8)}A7.8 7.8 0 0 1 ${at(a + 30, 7.8)}L${at(a + 30, 2.7)}A2.7 2.7 0 0 0 ${at(a - 30, 2.7)}z`).join(''),
  skull: `M8 .8C4.2.8 1.6 3.4 1.6 6.7c0 2 .9 3.6 2.5 4.6v3.5h7.8v-3.5c1.6-1 2.5-2.6 2.5-4.6C14.4 3.4 11.8.8 8 .8z${circ(5.3, 7, 1.7)}${circ(10.7, 7, 1.7)}M8 9l1 1.9H7zM6.3 12.6h.9v2.2h-.9zM8.8 12.6h.9v2.2h-.9z`,
  sun: [circ(8, 8, 3.3), range(8).map((i) => `M${at(i * 45, 5.1)}L${at(i * 45, 7.4)}`).join(''), 1.5],
  moon: 'M6.5 1.3A6.9 6.9 0 1 0 14.6 10.2 6.2 6.2 0 0 1 6.5 1.3z',
  swords: ['', 'M2 1.5 11.8 11.3M14 1.5 4.2 11.3M9.7 13.3l3.7-3.7M6.3 13.3 2.6 9.6M12.2 11.8l2.3 2.3M3.8 11.8 1.5 14.1', 1.6],
  gun: 'M1 3.8h14v3.2H9.5L8.9 9.3H6.6L5.4 13.3H1.9L3.2 7H1z',
  armor: 'M5 1 1.2 3.5 2.6 7.2l1-.4v7.9h8.8V6.8l1 .4 1.4-3.7L11 1c-.3 1.6-1.5 2.5-3 2.5S5.3 2.6 5 1z',
  helmet: 'M1.6 10C1.6 5.3 4.4 2.3 8 2.3s6.4 3 6.4 7.7zM.7 11h14.6v2.2H.7z',
  gem: 'M4.2 1.8h7.6L15.2 6 8 14.6.8 6zM5.2 6.8h5.6L8 11z',
  vault: [`${circ(8, 8, 7.3)}${circ(8, 8, 5.4)}${circ(8, 8, 1.8)}`, 'M8 2.7v3.6M8 9.7v3.6M2.7 8h3.6M9.7 8h3.6', 1.4],
  evac: `${circ(8, 8, 7.4)}${circ(8, 8, 6)}M5 4.6h1.7v2.5h2.6V4.6H11v6.8H9.3V8.7H6.7v2.7H5z`,
  house: 'M8 1.3.8 7.7h2.1v6.6h3.7v-4.1h2.8v4.1h3.7V7.7h2.1z',
  car: `M.8 3.6h8.9v6.9H.8zM10.5 5.6h2.7l2 2.5v2.4h-4.7z${circ(4, 12.7, 1.7)}${circ(12, 12.7, 1.7)}`,
  pump: ['M1.8 1.3h8v12.5h-8zM3.4 3v3.2h4.8V3zM1 14.4h9.6v1.3H1z', 'M9.8 7.7h1.5v4a1.2 1.2 0 0 0 2.4 0V5.6L11.7 3.3', 1.2],
  gear: poly(range(32).map((i) => at(i * 11.25 - 5.6, i % 4 < 2 ? 7.7 : 5.7))) + circ(8, 8, 2.5),
  close: ['', 'M3 3l10 10M13 3 3 13', 2.2],
  plus: 'M5.8 1.3h4.4v4.5h4.5v4.4h-4.5v4.5H5.8v-4.5H1.3V5.8h4.5z',
  grenade: 'M7 5.5a4.9 4.9 0 1 0 .01 0zM5.3 1.8h3.5v2.9H5.3zM9.6 1.9l4.8 2.2-.7 1.5-4.1-1.7z',
  bag: 'M5 4v-.9a3 3 0 0 1 6 0V4h.9a1.7 1.7 0 0 1 1.7 1.7v9.2H2.4V5.7A1.7 1.7 0 0 1 4.1 4zM6.5 4h3v-.9a1.5 1.5 0 0 0-3 0zM4.6 9.3v3.3h6.8V9.3z',
  grave: 'M6.8.9h2.4v3.7h3.7V7H9.2v8.1H6.8V7H3.1V4.6h3.7z',
  crate: 'M1.3 2.3h13.4v2.5H1.3zM2.1 5.7h11.8v8.1H2.1zM6.5 7.3v2.2h3V7.3z',
  exit: 'M8 1 13.8 7.3h-3.6v7.4H5.8V7.3H2.2z',
  up: 'M8 2.4 14.6 13H1.4z', down: 'M8 13.6 1.4 3h13.2z', diamond: 'M8 .8 15.2 8 8 15.2.8 8z',
  star: poly(range(10).map((i) => at(i * 36, i % 2 ? 3.2 : 7.8))),
  radio: [`M1.5 5.6h13v8.9h-13z${circ(5.2, 10, 2.5)}M9.2 7.4h3.9v1.5H9.2zM9.2 10.3h3.9v1.2H9.2z`, 'M4 5.6 12.5 1.5', 1.3],
  note: 'M2.8 1.2h7.4l3 3v10.6H2.8zM4.8 5.6v1.2h6.4V5.6zM4.8 8.2v1.2h6.4V8.2zM4.8 10.8V12h4v-1.2z',
  dash: ['', 'M2.8 2.8 8 8l-5.2 5.2M8.3 2.8 13.5 8l-5.2 5.2', 2.2],
  // ammo types
  light: 'M5.2 7V5.6a2.8 3.4 0 0 1 5.6 0V7zM5.2 7.9h5.6v5H5.2zM4.6 13.6h6.8v1.5H4.6z',
  heavy: 'M8 .4c1.7 1.9 2.3 3.5 2.3 5H5.7c0-1.5.6-3.1 2.3-5zM5.7 6.2h4.6l.7 1.7v5.2H5V7.9zM4.6 13.8h6.8v1.6H4.6z',
  shell: 'M4.2 2.2 5.4.8h5.2l1.2 1.4v7.3H4.2zM4.2 10.4h7.6v3.2H4.2zM3.5 14.2h9v1.4h-9z',
  explosive: [`${circ(7, 10, 5.2)}M10.3 5.3 11.7 3.9 13.2 5.4 11.8 6.8z`, 'M12.6 4c.2-1.4.8-2 2-2.2', 1.3],
  fuel: 'M8.8.6c.4 2.6 4.4 4.6 4.4 9a5.2 5.2 0 0 1-10.4 0c0-2 1-3.4 2.1-4.4.1 1.2.6 1.9 1.3 2.3C6 4.9 7 2.3 8.8.6z',
  cell: 'M9.8.5 3 9.2h4L5.9 15.5 13 6.5H8.8z',
};
export const ICON_NAMES = Object.keys(ICONS);
const def = (n) => { const d = ICONS[n]; return Array.isArray(d) ? d : [d, '', 0]; };

const html = {};
export function ic(name) {
  if (html[name]) return html[name];
  if (!ICONS[name]) throw new Error(`no icon "${name}"`);
  const [f, s, w] = def(name);
  return (html[name] = `<svg class="gi gi-${name}" viewBox="0 0 16 16" aria-hidden="true">${f ? `<path fill-rule="evenodd" d="${f}"/>` : ''}${s ? `<path d="${s}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>` : ''}</svg>`);
}
// ":name:" in a string that is already HTML (or plain text of ours) becomes the icon; unknown names stay as they are
export const iconize = (s) => s.replace(/:([a-z]+):/g, (m, n) => (ICONS[n] ? ic(n) : m));
// show plain text with icons in an element (the text itself is escaped)
export function rich(el, text) { el.innerHTML = iconize(String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;')); }
// rank pips: n filled, then `next` highlighted, then the rest empty
export const pips = (n, next, rest) => `<span class="pipsq">${'<i></i>'.repeat(n)}${'<i class="nx"></i>'.repeat(next)}${'<i class="mt"></i>'.repeat(rest)}</span>`;

const paths = {};
// centred on (x, y); outline: dark edge so it reads on any ground
export function drawIcon(ctx, name, x, y, size, color, outline = 0) {
  const p = paths[name] || (paths[name] = (() => { const [f, s, w] = def(name); return { f: f && new Path2D(f), s: s && new Path2D(s), w }; })());
  const k = size / 16;
  ctx.save(); ctx.translate(x - size / 2, y - size / 2); ctx.scale(k, k); ctx.lineCap = ctx.lineJoin = 'round';
  if (outline) { ctx.strokeStyle = 'rgba(0,0,0,0.7)'; if (p.f) { ctx.lineWidth = outline * 2 / k; ctx.stroke(p.f); } if (p.s) { ctx.lineWidth = p.w + outline * 2 / k; ctx.stroke(p.s); } }
  ctx.fillStyle = ctx.strokeStyle = color;
  if (p.f) ctx.fill(p.f, 'evenodd');
  if (p.s) { ctx.lineWidth = p.w; ctx.stroke(p.s); }
  ctx.restore();
}
