// Procedural prop builders. Each adds geometry to `gb` (lit) or `glow` (unlit/emissive)
// and pushes colliders: {t:'c',x,z,r} circles or {t:'b',x,z,hw,hd} axis-aligned boxes.
import * as THREE from 'three';
import { TEX } from '../render/textures.js';
const PI = Math.PI, H = PI / 2;
const _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _eu = new THREE.Euler();
// tapered branch/trunk segment from a to b (bottom radius r)
function limbSeg(gb, a, b, r, color, warp = 0) {
  _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = _d.length(); _d.normalize();
  _q.setFromUnitVectors(_up, _d); _eu.setFromQuaternion(_q, 'XYZ');
  gb.add('trunk', { x: a[0], y: a[1], z: a[2], sx: r * 2, sy: L, sz: r * 2, rx: _eu.x, ry: _eu.y, rz: _eu.z, warp: warp * r }, color, 0.06);
}

const C = {
  bark: 0x4a3c2e, barkDark: 0x2e261e, barkPale: 0x8a8070, leafDead: 0x6a6038, pine: 0x34442c, pineDark: 0x283422,
  rock: 0x77726a, rockDark: 0x5a564e, concrete: 0x8a8680, concreteDark: 0x6a6662, brick: 0x7a4a3a, brickDark: 0x5a3428,
  rust: 0x7a4a2a, rustDark: 0x5a3220, metal: 0x6a6a6e, metalDark: 0x45454a, wood: 0x6a5238, woodDark: 0x4a3828,
  yellow: 0xb89a2a, red: 0x8a2a22, teal: 0x2a6a6a, glass: 0x304048, bone: 0xd8d0b8, snow: 0xeef2f6,
  swamp: 0x3a4a28, moss: 0x4a6a2a, fungus: 0x9a6a8a, glowGreen: 0x8aff40, glowCyan: 0x40ffe0, glowPink: 0xff60c0, glowAmber: 0xffb040,
  sand: 0xc8a878, ice: 0xa8d8f0, jungle: 0x2a6a30, jungleLight: 0x4a9a40, cactus: 0x5a7a3a,
};
export const PROP_COLORS = C;

// Surface texture layer for a prop colour: exact or near palette matches (shaded variants of a
// palette colour still match); anything else gets the generic grime layer. t.tex overrides.
const TEX_PAL = [
  [[C.brick, C.brickDark, 0x7a7468], TEX.brick], [[C.wood, C.woodDark, 0x7a6040, 0x6a5a40, 0x5a4a32, 0x9a8460, 0x8a7458, 0x7a6448], TEX.wood],
  [[C.concrete, C.concreteDark, 0x6a6a70, 0x55534c, 0x4a4842], TEX.concrete],
  [[C.metal, C.metalDark, C.rust, C.rustDark, 0x5a6a70, 0x7a3a30, 0x4a5a4a, 0x8a8a7a, 0x3a4a6a, 0x6a5a48, 0x8a8c88, 0x5a5a58, 0x7a7a78, 0x6a6a68, 0x9a9a92, 0x4a5a3a], TEX.metal],
  [[C.bark, C.barkDark, C.barkPale, 0x3a3020, 0x5a4a38], TEX.bark],
  [[C.rock, C.rockDark, 0xa08868, 0x8a9098], TEX.rock],
  [[C.pine, C.pineDark, 0x3a4a30, 0x2a3824, C.leafDead, 0x5a5030, C.jungle, C.jungleLight, C.swamp, 0x445230, 0x6a6238, 0x5a6058, 0x5a5a32], TEX.leaf],
];
const _texCache = new Map();
export function texLayer(hex) {
  let l = _texCache.get(hex);
  if (l !== undefined) return l;
  l = -1; let best = 30;
  const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255;
  for (const [cols, layer] of TEX_PAL) for (const c of cols) {
    const d = Math.abs(r - ((c >> 16) & 255)) + Math.abs(g - ((c >> 8) & 255)) + Math.abs(b - (c & 255));
    // allow darker shades of the same hue (shade() variants): compare normalised colour too
    const sc = (r + g + b) / Math.max(1, ((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255));
    const dn = sc > 0.55 && sc < 1.25 ? Math.abs(r - ((c >> 16) & 255) * sc) + Math.abs(g - ((c >> 8) & 255) * sc) + Math.abs(b - (c & 255) * sc) : 999;
    const dd = Math.min(d, dn * 1.2);
    if (dd < best) { best = dd; l = layer; }
  }
  if (_texCache.size > 4000) _texCache.clear();
  _texCache.set(hex, l);
  return l;
}

// Leaf / needle litter and twigs around a trunk (detail mesh).
function litter(D, x, y, z, r, b, rad, n) {
  if (b.snow) return;
  const cs = b.id === 'jungle' ? [0x3a5a2a, 0x5a5a2a] : b.id === 'swamp' ? [0x4a4a2a, 0x3a3a22] : [0x6a5030, 0x5a4428, 0x7a6038, 0x4a3a28];
  for (let i = 0; i < n; i++) { const a = r.float(0, 6.28), d = Math.sqrt(r.next()) * rad; D.add('plane', { x: x + Math.sin(a) * d, y: y + 0.03, z: z + Math.cos(a) * d, sx: r.float(0.14, 0.3), sz: r.float(0.1, 0.22), ry: r.float(0, 3) }, r.pick(cs), 0.15); }
  for (let i = 0; i < 1; i++) { const a = r.float(0, 6.28), d = r.float(0.6, rad); D.add('trunk', { x: x + Math.sin(a) * d, y: y + 0.04, z: z + Math.cos(a) * d, sx: 0.05, sy: r.float(0.4, 0.9), sz: 0.05, rz: H, ry: r.float(0, 3) }, C.barkDark); }
}

// Conifer: trunk, a few bare lower branches, 5-6 irregular drooping tiers (some missing when dead),
// optional snow layers, needle litter.
function pineTree(gb, x, y, z, r, b, col, snowy) {
  const D = gb.detail || gb, h = r.float(4, 7.8), dead = !snowy && r.chance(0.4), lean = r.float(0, 0.25), la = r.float(0, 6.28);
  const tx = x + Math.sin(la) * lean, tz = z + Math.cos(la) * lean;
  limbSeg(gb, [x, y - 0.2, z], [tx, y + h * 0.95, tz], 0.22, C.barkDark, 0.05);
  for (let i = 0; i < 4; i++) { const a = r.float(0, 6.28), k = r.float(0.1, 0.25), by = y + h * k; limbSeg(D, [x, by, z], [x + Math.sin(a) * 0.8, by - 0.15, z + Math.cos(a) * 0.8], 0.03, C.barkDark); } // dead lower branches
  const tiers = r.int(5, 6);
  for (let i = 0; i < tiers; i++) {
    const k = i / (tiers - 1), s = (2.8 - k * 2.2) * r.float(0.85, 1.12), ty = y + h * (0.22 + k * 0.62), cx = x + (tx - x) * (0.22 + k * 0.62), cz = z + (tz - z) * (0.22 + k * 0.62);
    if (dead && i < tiers - 1 && r.chance(0.35)) { for (let q = 0; q < 4; q++) { const a = q * 1.57 + r.float(0, 1); limbSeg(gb, [cx, ty, cz], [cx + Math.sin(a) * s * 0.5, ty - 0.3, cz + Math.cos(a) * s * 0.5], 0.04, C.barkDark); } continue; }
    const cc = snowy ? (i % 2 ? C.pineDark : 0x2a3824) : dead ? (i % 2 ? C.leafDead : 0x5a5030) : (i % 2 ? C.pine : 0x3a4a30);
    gb.add('cone8', { x: cx + r.float(-0.12, 0.12), y: ty, z: cz + r.float(-0.12, 0.12), sx: s, sy: h * r.float(0.22, 0.3), sz: s * r.float(0.85, 1.05), ry: r.float(0, 6), rx: r.float(-0.08, 0.08), rz: r.float(-0.08, 0.08), warp: 0.18 }, cc, 0.1);
    if (snowy) gb.add('cone8', { x: cx, y: ty + h * 0.07, z: cz, sx: s * 0.7, sy: h * 0.15, sz: s * 0.7, ry: r.float(0, 6), warp: 0.1 }, C.snow, 0.03);
  }
  if (!snowy) litter(D, x, y, z, r, b, 1.8, 7);
  else gb.add('cone8', { x, y: y - 0.05, z, sx: 2.2, sy: 0.25, sz: 2.2 }, C.snow, 0.02);
  col.push({ t: 'c', x, z, r: 0.45 });
}

function snowCap(gb, b, x, y, z, s) { if (b.snow) gb.add('cone6', { x, y, z, sx: s, sy: s * 0.35, sz: s }, C.snow, 0.03); }

export const PROPS = {
  deadTree(gb, g, x, y, z, r, b, col) {
    const D = gb.detail || gb, h = r.float(3.2, 6.2), ry = r.float(0, PI * 2);
    const c = r.chance(0.3) ? C.barkPale : C.bark;
    const lean = r.float(0.2, 0.7), la = r.float(0, 6.28);
    const mid = [x + Math.sin(la) * lean * 0.4, y + h * 0.5, z + Math.cos(la) * lean * 0.4];
    const top = [x + Math.sin(la) * lean + r.float(-0.3, 0.3), y + h, z + Math.cos(la) * lean + r.float(-0.3, 0.3)];
    const r0 = 0.26 + h * 0.025;
    limbSeg(gb, [x, y - 0.2, z], mid, r0, c, 0.08); limbSeg(gb, mid, top, r0 * 0.62, c, 0.06);
    if (r.chance(0.35)) { gb.add('cone6', { x: top[0], y: top[1] - 0.05, z: top[2], sx: r0 * 1.2, sy: 0.5, sz: r0 * 1.2, rx: r.float(-0.4, 0.4) }, c, 0.06); } // snapped top
    for (let i = 0; i < 4; i++) { const a = ry + i * 1.57 + r.float(-0.3, 0.3); gb.add('cone6', { x: x + Math.sin(a) * 0.3, y: y - 0.08, z: z + Math.cos(a) * 0.3, sx: 0.36, sy: 0.75, sz: 0.24, rx: Math.cos(a) * 1.05, rz: -Math.sin(a) * 1.05, ry: a }, C.barkDark, 0.08); } // root flare
    for (let i = 0; i < r.int(2, 4); i++) { const k = r.float(0.15, 0.8), a = r.float(0, 6.28); D.add('octa', { x: x + (top[0] - x) * k + Math.sin(a) * r0 * 0.8, y: y + h * k, z: z + (top[2] - z) * k + Math.cos(a) * r0 * 0.8, s: r0 * r.float(0.5, 0.8) }, C.barkDark, 0.08); } // knots / burls
    if (r.chance(0.3)) for (let i = 0; i < 2; i++) { const a = r.float(0, 6.28), k = r.float(0.2, 0.6); D.add('cyl6', { x: x + Math.sin(a) * r0 * 0.9, y: y + h * k, z: z + Math.cos(a) * r0 * 0.9, sx: 0.5, sy: 0.08, sz: 0.5 }, r.pick([0xb8a070, 0x8a6a48]), 0.1); } // bracket fungus
    const n = r.int(3, 6);
    for (let i = 0; i < n; i++) {
      const k = r.float(0.35, 0.92), a = ry + i * (6.283 / n) + r.float(-0.4, 0.4), bl = r.float(1.0, 2.4) * (1.1 - k * 0.5);
      const bx = x + (top[0] - x) * k, by = y + h * k, bz = z + (top[2] - z) * k;
      if (r.chance(0.25)) { limbSeg(gb, [bx, by, bz], [bx + Math.sin(a) * 0.45, by + 0.15, bz + Math.cos(a) * 0.45], 0.07, c); continue; } // broken stub
      const end = [bx + Math.sin(a) * bl, by + bl * r.float(0.3, 0.8), bz + Math.cos(a) * bl];
      limbSeg(gb, [bx, by, bz], end, 0.08, c, 0.04);
      for (let t = 0; t < 2; t++) { const a2 = a + (t ? 1 : -1) * r.float(0.3, 1.1); limbSeg(D, end, [end[0] + Math.sin(a2) * 0.65, end[1] + r.float(0.05, 0.5), end[2] + Math.cos(a2) * 0.65], 0.035, c); }
      if (b.id === 'swamp' && r.chance(0.6)) D.add('blade', { x: end[0], y: end[1], z: end[2], sx: 0.2, sy: 1.2, rz: PI, ry: r.float(0, 3) }, 0x5a6a3a, 0.15); // hanging moss
    }
    litter(D, x, y, z, r, b, 1.6, 6);
    if (b.snow) { snowCap(gb, b, top[0], top[1] - 0.1, top[2], 0.35); gb.add('cone6', { x, y: y - 0.1, z, sx: 1.4, sy: 0.3, sz: 1.4 }, C.snow); }
    col.push({ t: 'c', x, z, r: 0.35 });
  },
  pine(gb, g, x, y, z, r, b, col) { pineTree(gb, x, y, z, r, b, col, false); },
  snowPine(gb, g, x, y, z, r, b, col) { pineTree(gb, x, y, z, r, b, col, true); },
  rock(gb, g, x, y, z, r, b, col) {
    const s = r.float(0.6, 2.2), base = b.id === 'desert' ? 0xa08868 : b.id === 'tundra' ? 0x8a9098 : b.id === 'crater' ? 0x4a4842 : C.rock;
    const sx = s * r.float(0.8, 1.4), sy = s * r.float(0.5, 0.85), sz = s * r.float(0.8, 1.3), ry = r.float(0, 6);
    gb.add('ico1', { x, y: y + sy * 0.3, z, sx, sy, sz, ry, rx: r.float(-0.2, 0.2), warp: s * 0.14, tex: TEX.rock }, base, 0.08);
    if (s > 1.1 && r.chance(0.6)) gb.add('ico1', { x: x + sx * 0.45, y: y + sy * 0.1, z: z + sz * 0.2, s: s * 0.45, ry, warp: s * 0.08, tex: TEX.rock }, base, 0.1);
    if (b.snow) gb.add('ico1', { x, y: y + sy * 0.62, z, sx: sx * 0.85, sy: sy * 0.25, sz: sz * 0.85, ry, warp: s * 0.05 }, C.snow, 0.02);
    else if ((b.id === 'forest' || b.id === 'swamp' || b.id === 'jungle') && r.chance(0.6)) gb.add('ico1', { x, y: y + sy * 0.58, z, sx: sx * 0.75, sy: sy * 0.22, sz: sz * 0.75, ry, warp: s * 0.06 }, C.moss, 0.1);
    if (s > 1) col.push({ t: 'c', x, z, r: s * 0.5 });
  },
  stump(gb, g, x, y, z, r, b, col) {
    const h = r.float(0.4, 0.9);
    gb.add('trunk', { x, y: y - 0.1, z, sx: 0.8, sy: h, sz: 0.8, warp: 0.04 }, C.bark, 0.1);
    gb.add('cyl8', { x, y: y + h - 0.12, z, sx: 0.5, sy: 0.04, sz: 0.5 }, 0x8a7050);
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + r.float(0, 1); gb.add('cone4', { x: x + Math.sin(a) * 0.35, y: y - 0.05, z: z + Math.cos(a) * 0.35, sx: 0.3, sy: 0.5, sz: 0.2, rx: Math.cos(a) * 1.0, rz: -Math.sin(a) * 1.0 }, C.barkDark); }
    col.push({ t: 'c', x, z, r: 0.4 });
  },
  bush(gb, g, x, y, z, r, b) {
    const D = gb.detail || gb, c = b.id === 'suburbs' ? 0x6a6238 : b.id === 'jungle' ? C.jungle : b.id === 'tundra' ? 0x5a6058 : 0x5a5a32;
    for (let i = 0; i < r.int(3, 5); i++) gb.add('ico1', { x: x + r.float(-0.55, 0.55), y: y + 0.25, z: z + r.float(-0.55, 0.55), s: r.float(0.55, 1.0), sy: r.float(0.45, 0.75), warp: 0.14 }, shade(c, r.float(0.85, 1.15)), 0.15);
    for (let i = 0; i < 3; i++) { const a = r.float(0, 6.28); limbSeg(D, [x, y, z], [x + Math.sin(a) * 0.9, y + r.float(0.6, 1.2), z + Math.cos(a) * 0.9], 0.02, C.barkDark); }
    if (r.chance(0.3)) for (let i = 0; i < 5; i++) D.add('octa', { x: x + r.float(-0.7, 0.7), y: y + r.float(0.4, 0.8), z: z + r.float(-0.7, 0.7), s: 0.08 }, r.pick([0x7a2a2a, 0x8a6a2a])); // berries
  },
  log(gb, g, x, y, z, r, b, col) {
    const ry = r.chance(0.5) ? 0 : H, l = r.float(3, 5);
    gb.add('cyl6', { x, y: y + 0.35, z, sx: 0.6, sy: l, sz: 0.6, rz: H, ry, parent: null }, C.bark, 0.1);
    // cylinder rotated around z lies along x; offset so center is at x
    col.push(ry === 0 ? { t: 'b', x: x - l / 2, z, hw: l / 2, hd: 0.35 } : { t: 'b', x, z: z + l / 2, hw: 0.35, hd: l / 2 });
  },
  house(gb, g, x, y, z, r, b, col) { building(gb, g, x, y, z, r, b, col, r.float(5, 7), r.float(5, 7), r.float(2.6, 3.4), r.chance(0.5) ? C.brick : 0x8a7a62, true); },
  cabin(gb, g, x, y, z, r, b, col) { building(gb, g, x, y, z, r, b, col, r.float(4, 5), r.float(4, 5), 2.4, C.wood, true); },
  shack(gb, g, x, y, z, r, b, col) { building(gb, g, x, y, z, r, b, col, r.float(3.5, 4.5), r.float(3.5, 4.5), 2.2, r.chance(0.5) ? C.rust : C.metalDark, true); },
  tower(gb, g, x, y, z, r, b, col) {
    const D = gb.detail || gb;
    const w = r.float(7, 11), d = r.float(7, 11), floors = r.int(2, 4), fh = 3;
    const c = r.pick([C.concrete, C.brick, 0x7a7468, 0x6a6a70]);
    building(gb, g, x, y, z, r, b, col, w, d, fh, c, false, { flatRoof: false });
    let topK = 1, topY = y + fh;
    for (let f = 1; f < floors; f++) {
      const k = 1 - f * 0.06, fy = y + f * fh, W = w * k, Dd = d * k;
      // floor slab with broken edge and exposed rebar
      gb.add('boxb', { x, y: fy - 0.22, z, sx: W * r.float(0.75, 1), sy: 0.22, sz: Dd * r.float(0.75, 1) }, C.concreteDark, 0.05);
      for (let q = 0; q < 6; q++) { const a2 = r.float(0, 6.28); D.add('box', { x: x + Math.sin(a2) * W * 0.45, y: fy - 0.1, z: z + Math.cos(a2) * Dd * 0.45, sx: 0.03, sy: 0.03, sz: r.float(0.6, 1.4), ry: a2, rx: r.float(-0.4, 0.4) }, C.rust); }
      const sides = [[0, -Dd / 2, W, 0.35, true, -1], [0, Dd / 2, W, 0.35, true, 1], [-W / 2, 0, 0.35, Dd, false, -1], [W / 2, 0, 0.35, Dd, false, 1]];
      for (const [ox, oz, sw, sd, horiz, out] of sides) {
        if (r.chance(f === floors - 1 ? 0.35 : 0.15)) continue;
        const hh = fh * (f === floors - 1 ? r.float(0.4, 1) : 1), L = horiz ? sw : sd;
        // piers between window openings + band below and above
        const n = Math.max(1, Math.floor(L / 2.2));
        const top = f === floors - 1;
        for (let q = 0; q <= n; q++) { const u = -L / 2 + (q * L) / n, ph = top ? Math.max(0.9, hh * r.float(0.35, 1)) : hh; gb.add('boxb', { x: x + ox + (horiz ? u : 0), y: fy, z: z + oz + (horiz ? 0 : u), sx: horiz ? 0.45 : 0.35, sy: ph, sz: horiz ? 0.35 : 0.45, rz: top ? r.float(-0.06, 0.06) : 0 }, c, 0.06); }
        gb.add('boxb', { x: x + ox, y: fy, z: z + oz, sx: horiz ? L : 0.35, sy: 0.85, sz: horiz ? 0.35 : L }, c, 0.06);
        if (hh > 2.3) gb.add('boxb', { x: x + ox, y: fy + 2.3, z: z + oz, sx: horiz ? L : 0.35, sy: hh - 2.3, sz: horiz ? 0.35 : L }, shade(c, 0.9), 0.06);
        // dark window voids with frames and the odd intact pane
        for (let q = 0; q < n; q++) {
          const u = -L / 2 + ((q + 0.5) * L) / n, px = x + ox + (horiz ? u : out * 0.02), pz = z + oz + (horiz ? out * 0.02 : u);
          if (hh < 2.3) continue;
          D.add('box', { x: px, y: fy + 1.57, z: pz, sx: horiz ? L / n - 0.5 : 0.3, sy: 1.4, sz: horiz ? 0.3 : L / n - 0.5 }, 0x1a1a1c);
          D.add('box', { x: px + (horiz ? 0 : out * 0.16), y: fy + 0.88, z: pz + (horiz ? out * 0.16 : 0), sx: horiz ? L / n - 0.3 : 0.12, sy: 0.06, sz: horiz ? 0.12 : L / n - 0.3 }, shade(c, 0.75));
          if (r.chance(0.2)) D.add('box', { x: px + (horiz ? 0 : out * 0.17), y: fy + 1.6, z: pz + (horiz ? out * 0.17 : 0), sx: horiz ? L / n - 0.6 : 0.03, sy: 1.2, sz: horiz ? 0.03 : L / n - 0.6 }, 0x3a5058);
        }
        // balcony
        if (r.chance(0.25) && horiz) {
          const bu = r.float(-L / 4, L / 4), bz = z + oz + out * 0.7;
          gb.add('box', { x: x + ox + bu, y: fy + 0.05, z: bz, sx: 2.2, sy: 0.15, sz: 1.2 }, C.concreteDark);
          for (let q = -2; q <= 2; q++) D.add('boxb', { x: x + ox + bu + q * 0.5, y: fy + 0.1, z: bz + out * 0.55, sx: 0.04, sy: 0.9, sz: 0.04 }, C.metalDark);
          D.add('box', { x: x + ox + bu, y: fy + 1.0, z: bz + out * 0.55, sx: 2.2, sy: 0.05, sz: 0.05, rz: r.float(-0.15, 0.15) }, C.metalDark);
        }
        if (r.chance(0.2)) D.add('boxb', { x: x + ox + (horiz ? r.float(-L / 3, L / 3) : out * 0.45), y: fy + 1.8, z: z + oz + (horiz ? out * 0.45 : r.float(-L / 3, L / 3)), sx: horiz ? 0.8 : 0.5, sy: 0.5, sz: horiz ? 0.5 : 0.8 }, 0x9a9a92, 0.08); // AC unit
      }
      topK = k; topY = fy + fh;
    }
    // rooftop clutter on intact towers: water tank, vents, antenna
    if (floors > 2 && r.chance(0.6)) {
      const tx = x + r.float(-w / 5, w / 5), tz = z + r.float(-d / 5, d / 5);
      for (const [lx, lz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) D.add('boxb', { x: tx + lx, y: topY - 0.4, z: tz + lz, sx: 0.1, sy: 1.0, sz: 0.1 }, C.metalDark);
      gb.add('cyl12', { x: tx, y: topY + 0.6, z: tz, sx: 1.8, sy: 1.6, sz: 1.8 }, r.pick([C.rust, 0x6a5a48]), 0.08);
      gb.add('cone8', { x: tx, y: topY + 2.2, z: tz, sx: 1.9, sy: 0.4, sz: 1.9 }, C.rustDark);
      D.add('cyl6', { x: tx + 1.6, y: topY - 0.3, z: tz, sx: 0.05, sy: 3, sz: 0.05, rz: r.float(-0.2, 0.2) }, C.metalDark);
    }
  },
  ruinWall(gb, g, x, y, z, r, b, col) {
    const horiz = r.chance(0.5), l = r.float(3, 7), h = r.float(1.2, 3.2), c = r.pick([C.concrete, C.brick, C.concreteDark]);
    const segs = r.int(1, 3);
    for (let i = 0; i < segs; i++) {
      const sl = l / segs, o = -l / 2 + sl * (i + 0.5), sh = h * r.float(0.5, 1);
      const px = horiz ? x + o : x, pz = horiz ? z : z + o;
      gb.add('boxb', { x: px, y, z: pz, sx: horiz ? sl * 0.95 : 0.45, sy: sh, sz: horiz ? 0.45 : sl * 0.95 }, c, 0.1);
      col.push({ t: 'b', x: px, z: pz, hw: horiz ? sl / 2 : 0.25, hd: horiz ? 0.25 : sl / 2 });
    }
    gb.add('box', { x: x + r.float(-1, 1), y: y + 0.15, z: z + r.float(-1, 1), sx: 0.8, sy: 0.3, sz: 0.6, ry: r.float(0, 3) }, c);
  },
  concrete(gb, g, x, y, z, r, b, col) {
    const s = r.float(0.8, 1.5);
    gb.add('boxb', { x, y, z, sx: s * 1.6, sy: s * 0.8, sz: s, ry: r.float(-0.4, 0.4), rz: r.float(-0.1, 0.1) }, C.concreteDark, 0.1);
    col.push({ t: 'c', x, z, r: s * 0.7 });
  },
  rubble(gb, g, x, y, z, r, b) {
    for (let i = 0; i < r.int(3, 7); i++) gb.add(r.chance(0.5) ? 'box' : 'dode', { x: x + r.float(-1.2, 1.2), y: y + 0.1, z: z + r.float(-1.2, 1.2), s: r.float(0.2, 0.6), ry: r.float(0, 3), rx: r.float(0, 1) }, r.pick([C.concrete, C.brick, C.rockDark]), 0.12);
  },
  car(gb, g, x, y, z, r, b, col, meta, heading) {
    const ry = heading ?? r.float(0, PI * 2), c = r.pick([C.rust, 0x5a6a70, 0x7a3a30, 0x4a5a4a, 0x8a8a7a, 0x3a4a6a]);
    const M = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(r.float(-0.04, 0.04), ry, r.float(-0.05, 0.05))), new THREE.Vector3(1, 1, 1));
    const A = (tpl, t, col, j = 0) => gb.add(tpl, { ...t, parent: M }, col, j);
    A('boxb', { y: 0.32, sx: 1.8, sy: 0.55, sz: 4.1 }, c, 0.08); // body
    A('box', { y: 0.86, z: 1.35, sx: 1.72, sy: 0.12, sz: 1.3, rx: 0.06 }, c, 0.08); // hood
    A('box', { y: 0.86, z: -1.55, sx: 1.72, sy: 0.12, sz: 0.9 }, c, 0.08); // trunk lid
    A('boxb', { y: 0.86, z: -0.25, sx: 1.62, sy: 0.55, sz: 1.9 }, c, 0.08); // cabin
    A('box', { y: 1.43, z: -0.25, sx: 1.5, sy: 0.08, sz: 1.5 }, c, 0.08); // roof
    A('box', { y: 1.15, z: 0.78, sx: 1.5, sy: 0.42, sz: 0.06, rx: -0.55 }, C.glass); // windshield
    A('box', { y: 1.15, z: -1.25, sx: 1.5, sy: 0.38, sz: 0.06, rx: 0.5 }, C.glass);
    for (const sd of [-1, 1]) A('box', { x: sd * 0.84, y: 1.12, z: -0.25, sx: 0.04, sy: 0.32, sz: 1.5 }, C.glass);
    A('box', { y: 0.38, z: 2.08, sx: 1.9, sy: 0.18, sz: 0.12 }, 0x5a5a5a); A('box', { y: 0.38, z: -2.08, sx: 1.9, sy: 0.18, sz: 0.12 }, 0x5a5a5a); // bumpers
    for (const sd of [-1, 1]) { A('box', { x: sd * 0.62, y: 0.68, z: 2.06, sx: 0.32, sy: 0.16, sz: 0.04 }, 0xc8c0a0); A('box', { x: sd * 0.68, y: 0.68, z: -2.06, sx: 0.28, sy: 0.12, sz: 0.04 }, 0x7a2018); }
    for (let i = 0; i < 3; i++) A('box', { x: r.float(-0.7, 0.7), y: r.float(0.5, 0.9), z: r.float(-1.6, 1.6), sx: 0.06, sy: r.float(0.2, 0.4), sz: r.float(0.3, 0.6) }, C.rustDark); // rust patches
    for (const [wx, wz] of [[-0.86, 1.3], [0.86, 1.3], [-0.86, -1.3], [0.86, -1.3]]) {
      const flat = r.chance(0.3) ? 0.12 : 0;
      A('cyl12', { x: wx + (wx < 0 ? -0.12 : 0.12), y: 0.36 - flat, z: wz, sx: 0.66, sy: 0.24, sz: 0.66, rz: H }, 0x1a1a1a);
      A('cyl8', { x: wx + (wx < 0 ? -0.25 : 0.25), y: 0.36 - flat, z: wz, sx: 0.3, sy: 0.02, sz: 0.3, rz: H }, 0x7a7a7a);
    }
    if (r.chance(0.3)) A('box', { x: 0.4, y: 1.0, z: 1.6, sx: 0.5, sy: 0.04, sz: 0.4, rz: 0.6 }, c); // sprung hood panel
    if (b.snow) A('boxb', { y: 1.16, z: -0.25, sx: 1.5, sy: 0.12, sz: 1.9 }, C.snow);
    const P = (lx, lz) => [x + lx * Math.cos(ry) + lz * Math.sin(ry), z - lx * Math.sin(ry) + lz * Math.cos(ry)];
    const a = P(0, 1.1), bb = P(0, -1.1);
    col.push({ t: 'c', x: a[0], z: a[1], r: 1.05 }, { t: 'c', x: bb[0], z: bb[1], r: 1.05 });
  },
  bus(gb, g, x, y, z, r, b, col) {
    const along = r.chance(0.5), c = r.pick([C.yellow, 0x6a7a8a, C.rust]);
    gb.add('boxb', { x, y: y + 0.4, z, sx: along ? 9 : 2.5, sy: 2.4, sz: along ? 2.5 : 9, rz: along ? r.float(-0.05, 0.05) : 0 }, c, 0.08);
    gb.add('box', { x, y: y + 2, z, sx: along ? 8.4 : 2.56, sy: 0.6, sz: along ? 2.56 : 8.4 }, C.glass);
    col.push({ t: 'b', x, z, hw: along ? 4.5 : 1.25, hd: along ? 1.25 : 4.5 });
  },
  fence(gb, g, x, y, z, r, b, col) {
    const horiz = r.chance(0.5), n = r.int(3, 6), c = r.chance(0.5) ? C.wood : C.metalDark;
    for (let i = 0; i < n; i++) {
      if (r.chance(0.2)) continue;
      const o = (i - n / 2) * 1.2, px = horiz ? x + o : x, pz = horiz ? z : z + o;
      gb.add('boxb', { x: px, y, z: pz, sx: 0.12, sy: 1.2, sz: 0.12 }, c);
      gb.add('box', { x: px + (horiz ? 0.6 : 0), y: y + 0.8, z: pz + (horiz ? 0 : 0.6), sx: horiz ? 1.2 : 0.06, sy: 0.15, sz: horiz ? 0.06 : 1.2, rz: r.float(-0.1, 0.1) }, c);
    }
  },
  barrel(gb, g, x, y, z, r, b, col, meta) {
    const n = r.int(1, 3), toxic = r.chance(0.45);
    for (let i = 0; i < n; i++) {
      const px = x + i * 0.7 - 0.5, pz = z + r.float(-0.3, 0.3), tipped = r.chance(0.2);
      gb.add('cyl8', { x: px, y: y + (tipped ? 0.3 : 0), z: pz, sx: 0.6, sy: 0.9, sz: 0.6, rz: tipped ? H : 0 }, toxic ? C.yellow : C.rust, 0.1);
      if (toxic) { g.add('disc', { x: px + (tipped ? 0.6 : 0), y: y + 0.03, z: pz, s: 1.2 }, C.glowGreen); }
    }
    col.push({ t: 'c', x, z, r: 0.6 });
    if (toxic) meta.hazards.push({ x, z, r: 2.5, rad: 4 });
  },
  lamp(gb, g, x, y, z, r, b, col) { ROADSIDE.lamp(gb, g, x, y, z, r.float(0, 6.28), r, b, col); },
  mailbox(gb, g, x, y, z, r, b, col) { ROADSIDE.mailbox(gb, g, x, y, z, r.float(0, 6.28), r, b, col); },
  tyres(gb, g, x, y, z, r, b, col) {
    const D = gb.detail || gb, n = r.int(1, 2);
    for (let s2 = 0; s2 < n; s2++) {
      const px = x + r.float(-0.9, 0.9), pz = z + r.float(-0.9, 0.9), h = r.int(1, 3);
      for (let k = 0; k < h; k++) gb.add('tyre', { x: px + r.float(-0.06, 0.06), y: y + 0.13 + k * 0.26, z: pz + r.float(-0.06, 0.06), sx: 1.25, sy: 1.25, sz: 2.4, rx: H + r.float(-0.08, 0.08) }, 0x1e1e1e, 0.08);
      if (h > 1) col.push({ t: 'c', x: px, z: pz, r: 0.5 });
    }
    if (r.chance(0.5)) D.add('tyre', { x: x + r.float(-1.5, 1.5), y: y + 0.45, z: z + r.float(-1.5, 1.5), sx: 1.25, sy: 1.25, sz: 2.4, ry: r.float(0, 3), rz: r.float(-0.3, 0.3) }, 0x222222, 0.08);
  },
  cart(gb, g, x, y, z, r, b, col) {
    const D = gb.detail || gb, ry = r.float(0, 6.28), tip = r.chance(0.35);
    const M = frame(x, y + (tip ? 0.45 : 0), z, ry, tip ? H : 0);
    const A = (t, o, c, j = 0) => D.add(t, { ...o, parent: M }, c, j), mc = 0x8a8a88;
    for (const [lx, lz] of [[-0.3, -0.4], [0.3, -0.4], [-0.3, 0.45], [0.3, 0.45]]) { A('boxb', { x: lx, y: 0.1, z: lz, sx: 0.03, sy: 0.4, sz: 0.03 }, mc); A('cyl6', { x: lx, y: 0.06, z: lz, sx: 0.12, sy: 0.04, sz: 0.12, rz: H }, 0x222222); }
    for (let k = 0; k < 5; k++) { A('box', { x: 0, y: 0.5 + k * 0.1, z: 0.05, sx: 0.62, sy: 0.02, sz: 0.95 - k * 0.02 }, mc); }
    A('box', { x: 0, y: 0.75, z: -0.4, sx: 0.62, sy: 0.5, sz: 0.02 }, mc); A('box', { x: 0, y: 0.75, z: 0.52, sx: 0.62, sy: 0.5, sz: 0.02 }, mc);
    for (const sd of [-1, 1]) A('box', { x: sd * 0.31, y: 0.75, z: 0.05, sx: 0.02, sy: 0.5, sz: 0.95 }, mc);
    A('box', { x: 0, y: 1.0, z: -0.55, sx: 0.6, sy: 0.04, sz: 0.04 }, 0x8a2a22);
    if (r.chance(0.5)) A('ico1', { x: 0, y: 0.75, z: 0.05, s: 0.45, warp: 0.1 }, r.pick([0x2a2a2a, 0x5a4a3a]), 0.1);
  },
  pallet(gb, g, x, y, z, r, b, col) {
    const D = gb.detail || gb, n = r.int(1, 4), ry = r.float(0, 6.28);
    for (let k = 0; k < n; k++) {
      const M = frame(x + r.float(-0.08, 0.08), y + k * 0.15, z + r.float(-0.08, 0.08), ry + r.float(-0.15, 0.15));
      for (let q = 0; q < 3; q++) D.add('boxb', { x: (q - 1) * 0.5, y: 0, z: 0, sx: 0.1, sy: 0.1, sz: 1.2, parent: M }, C.woodDark, 0.1);
      for (let q = 0; q < 5; q++) { if (r.chance(0.12)) continue; D.add('box', { x: 0, y: 0.12, z: (q - 2) * 0.27, sx: 1.2, sy: 0.03, sz: 0.16, parent: M }, r.pick([0x9a8460, 0x8a7458, 0x7a6448]), 0.08); }
    }
    if (r.chance(0.6)) { // crates
      for (let k = 0; k < r.int(1, 3); k++) { const s2 = r.float(0.6, 0.95); gb.add('boxb', { x: x + r.float(-1.2, 1.2), y: y + (k === 2 ? 0.8 : 0), z: z + r.float(-1.2, 1.2), s: s2, ry: r.float(0, 1.5) }, r.pick([0x7a6040, 0x6a5a40, 0x4a5a3a]), 0.1); }
      col.push({ t: 'c', x, z, r: 0.9 });
    }
  },
  sandbags(gb, g, x, y, z, r, b, col) {
    const ry = r.float(0, 6.28), len = r.int(3, 6), M = frame(x, y, z, ry), curve = r.float(-0.12, 0.12);
    const bc = b.snow ? 0x9a9482 : 0x8a7a58;
    for (let row = 0; row < 3; row++) for (let i = 0; i < len - (row === 2 ? 1 : 0); i++) {
      if (row === 2 && r.chance(0.3)) continue;
      const u = (i - (len - 1) / 2 + (row % 2) * 0.5) * 0.62, zz = u * u * curve;
      gb.add('ico', { x: u, y: row * 0.24 + 0.12, z: zz, sx: 0.68, sy: 0.26, sz: 0.46, ry: Math.atan(2 * u * curve), parent: M }, shade(bc, r.float(0.85, 1.1)), 0.06);
    }
    const c = Math.cos(ry), sn = Math.sin(ry);
    for (let i = 0; i < len; i += 2) { const u = (i - (len - 1) / 2) * 0.62; col.push({ t: 'c', x: x + u * c, z: z - u * sn, r: 0.45 }); }
  },
  chainFence(gb, g, x, y, z, r, b, col) {
    const D = gb.detail || gb, ry = r.chance(0.5) ? 0 : H, n = r.int(2, 4), M = frame(x, y, z, ry);
    for (let i = 0; i <= n; i++) {
      const u = (i - n / 2) * 2.5, lean = r.float(-0.12, 0.12);
      gb.add('cyl6', { x: u, y: 0, z: 0, sx: 0.07, sy: 2.1, sz: 0.07, rx: lean, parent: M }, C.metal);
      if (i === n) break;
      if (r.chance(0.2)) { D.add('box', { x: u + 1.25, y: 0.12, z: 0.5, sx: 2.4, sy: 0.02, sz: 1.6, ry: r.float(-0.3, 0.3), parent: M }, 0x6a6a6a, 0.1); continue; } // fallen panel
      D.add('box', { x: u + 1.25, y: 2.05, z: 0, sx: 2.5, sy: 0.04, sz: 0.04, parent: M }, C.metal);
      for (let q = 0; q < 5; q++) { const ux = u + 0.25 + q * 0.5; D.add('box', { x: ux, y: 1.03, z: 0, sx: 0.012, sy: 2.0, sz: 0.012, rz: 0.55, parent: M }, 0x7a7a7a); D.add('box', { x: ux, y: 1.03, z: 0.01, sx: 0.012, sy: 2.0, sz: 0.012, rz: -0.55, parent: M }, 0x7a7a7a); }
      if (r.chance(0.4)) D.add('tyre', { x: u + 1.25, y: 2.25, z: 0, sx: 0.5, sy: 0.5, sz: 0.25, ry: H, parent: M }, 0x6a6a6a); // razor wire
    }
    col.push(ry === 0 ? { t: 'b', x, z, hw: n * 1.25, hd: 0.15 } : { t: 'b', x, z, hw: 0.15, hd: n * 1.25 });
  },
  swampTree(gb, g, x, y, z, r, b, col) {
    const D = gb.detail || gb, h = r.float(3, 5.5), la = r.float(0, 6.28), lean = r.float(0.2, 0.8);
    const top = [x + Math.sin(la) * lean, y + h, z + Math.cos(la) * lean];
    limbSeg(gb, [x, y - 0.3, z], top, 0.3, C.barkDark, 0.1);
    for (let i = 0; i < 5; i++) { const a = i * 1.26 + r.float(0, 0.6), L = r.float(0.9, 1.4); limbSeg(gb, [x + Math.sin(a) * 0.15, y + r.float(0.5, 0.9), z + Math.cos(a) * 0.15], [x + Math.sin(a) * L, y - 0.15, z + Math.cos(a) * L], 0.1, C.barkDark, 0.05); } // stilt roots
    const ends = [];
    for (let i = 0; i < 4; i++) { const a = la + i * 1.57 + r.float(-0.4, 0.4), k = r.float(0.6, 0.9), bx = x + (top[0] - x) * k, by = y + h * k, bz = z + (top[2] - z) * k, e = [bx + Math.sin(a) * 1.5, by + r.float(0.1, 0.6), bz + Math.cos(a) * 1.5]; limbSeg(gb, [bx, by, bz], e, 0.08, C.barkDark, 0.04); ends.push(e); }
    for (const e of ends) gb.add('ico', { x: e[0], y: e[1] + 0.2, z: e[2], s: r.float(1.2, 1.8), sy: 0.55, ry: r.float(0, 3) }, r.pick([C.swamp, 0x445230]), 0.15);
    gb.add('ico1', { x: top[0], y: top[1] + 0.2, z: top[2], s: r.float(1.5, 2.1), sy: 0.65, warp: 0.25 }, C.swamp, 0.15);
    for (const e of ends) for (let q = 0; q < 4; q++) D.add('blade', { x: e[0] + r.float(-0.7, 0.7), y: e[1] + 0.05, z: e[2] + r.float(-0.7, 0.7), sx: r.float(0.14, 0.26), sy: r.float(1.0, 2.0), rz: PI, ry: r.float(0, 3) }, r.pick([C.moss, 0x6a7040, 0x5a6038]), 0.15); // hanging moss
    col.push({ t: 'c', x, z, r: 0.5 });
  },
  reed(gb, g, x, y, z, r, b) {
    for (let i = 0; i < r.int(4, 8); i++) gb.add('box', { x: x + r.float(-0.6, 0.6), y: y + 0.5, z: z + r.float(-0.6, 0.6), sx: 0.06, sy: r.float(0.8, 1.6), sz: 0.06, rx: r.float(-0.2, 0.2), rz: r.float(-0.2, 0.2) }, r.chance(0.5) ? C.moss : 0x7a7a3a);
  },
  mushroom(gb, g, x, y, z, r, b) {
    for (let i = 0; i < r.int(2, 5); i++) {
      const px = x + r.float(-0.8, 0.8), pz = z + r.float(-0.8, 0.8), h = r.float(0.3, 0.8);
      gb.add('cyl6', { x: px, y, z: pz, sx: 0.12, sy: h, sz: 0.12 }, C.bone);
      g.add('cone6', { x: px, y: y + h, z: pz, sx: 0.5, sy: 0.25, sz: 0.5 }, b.id === 'swamp' ? C.glowGreen : C.glowCyan);
    }
  },
  mesa(gb, g, x, y, z, r, b, col) {
    const w = r.float(4, 8), d = r.float(4, 8), h = r.float(3, 6);
    gb.add('boxb', { x, y: y - 0.2, z, sx: w, sy: h, sz: d , tex: TEX.rock }, 0xb08a62, 0.06);
    gb.add('boxb', { x, y: y + h - 0.2, z, sx: w * 0.8, sy: h * 0.35, sz: d * 0.8 , tex: TEX.rock }, 0xa07a52, 0.06);
    gb.add('boxb', { x: x + w * 0.4, y: y - 0.2, z: z + d * 0.4, sx: w * 0.4, sy: h * 0.6, sz: d * 0.4 , tex: TEX.rock }, 0xb89470, 0.06);
    col.push({ t: 'b', x, z, hw: w / 2, hd: d / 2 });
    col.push({ t: 'c', x: x + w * 0.4, z: z + d * 0.4, r: Math.min(w, d) * 0.25 });
  },
  bones(gb, g, x, y, z, r, b) {
    const big = r.chance(0.3);
    if (big) { // ribcage of a huge beast
      for (let i = 0; i < 6; i++) gb.add('torus', { x: x + i * 0.7 - 1.75, y: y + 0.6, z, s: 2.2, ry: H, rz: 0 }, C.bone, 0.08);
      gb.add('ico', { x: x + 2.6, y: y + 0.5, z, sx: 1.4, sy: 0.9, sz: 1 }, C.bone);
    } else for (let i = 0; i < 4; i++) gb.add('cyl6', { x: x + r.float(-1, 1), y: y + 0.08, z: z + r.float(-1, 1), sx: 0.12, sy: r.float(0.5, 1.2), sz: 0.12, rz: H, ry: r.float(0, 3) }, C.bone);
  },
  cactus(gb, g, x, y, z, r, b, col) {
    const h = r.float(1.8, 3.5), dead = r.chance(0.4), c = dead ? 0x8a7a52 : C.cactus;
    gb.add('cyl8', { x, y, z, sx: 0.5, sy: h, sz: 0.5 }, c, 0.08);
    for (let i = 0; i < r.int(1, 2); i++) { const sd = r.sign(); gb.add('cyl8', { x: x + sd * 0.45, y: y + h * 0.4, z, sx: 0.35, sy: 0.6, sz: 0.35, rz: H }, c); gb.add('cyl8', { x: x + sd * 0.75, y: y + h * 0.4, z, sx: 0.35, sy: h * 0.4, sz: 0.35 }, c); }
    col.push({ t: 'c', x, z, r: 0.35 });
  },
  pylon(gb, g, x, y, z, r, b, col) {
    const h = r.float(9, 12), tilt = r.chance(0.3) ? r.float(-0.25, 0.25) : 0;
    for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) gb.add('box', { x: x + ox * 0.6, y: y + h / 2, z: z + oz * 0.6, sx: 0.15, sy: h, sz: 0.15, rx: -oz * 0.08, rz: ox * 0.08 + tilt }, C.metalDark);
    for (let i = 1; i < 5; i++) gb.add('box', { x: x + tilt * -i * 2, y: y + (h / 5) * i, z, sx: 1.4 - i * 0.15, sy: 0.1, sz: 1.4 - i * 0.15 }, C.metalDark);
    gb.add('box', { x: x - tilt * h, y: y + h - 1, z, sx: 4, sy: 0.15, sz: 0.2 }, C.metalDark);
    col.push({ t: 'c', x, z, r: 0.9 });
  },
  tank(gb, g, x, y, z, r, b, col) {
    const rad = r.float(1.5, 2.6), h = r.float(2.5, 5);
    gb.add('cyl12', { x, y, z, sx: rad * 2, sy: h, sz: rad * 2 }, r.chance(0.5) ? C.rust : 0x8a8a82, 0.08);
    gb.add('cone8', { x, y: y + h, z, sx: rad * 2, sy: 0.6, sz: rad * 2 }, C.rustDark);
    gb.add('box', { x: x + rad, y: y + h / 2, z, sx: 0.1, sy: h, sz: 0.4 }, C.metalDark);
    col.push({ t: 'c', x, z, r: rad });
  },
  pipe(gb, g, x, y, z, r, b, col) {
    const horiz = r.chance(0.5), l = r.float(5, 10), elev = r.chance(0.5) ? 1.4 : 0.5;
    gb.add('cyl8', { x: horiz ? x - l / 2 : x, y: y + elev, z: horiz ? z : z - l / 2, sx: 0.8, sy: l, sz: 0.8, rz: horiz ? -H : 0, rx: horiz ? 0 : H }, C.rust, 0.08);
    for (let i = 0; i <= 2; i++) { const o = -l / 2 + (l / 2) * i; gb.add('boxb', { x: horiz ? x + o : x, y, z: horiz ? z : z + o, sx: 0.3, sy: elev, sz: 0.3 }, C.metalDark); }
    if (elev < 1) col.push({ t: 'b', x, z, hw: horiz ? l / 2 : 0.4, hd: horiz ? 0.4 : l / 2 });
  },
  scrapPile(gb, g, x, y, z, r, b, col) {
    for (let i = 0; i < r.int(5, 9); i++) gb.add(r.pick(['box', 'cyl6', 'dode', 'tetra']), { x: x + r.float(-1.5, 1.5), y: y + r.float(0, 1.2), z: z + r.float(-1.5, 1.5), s: r.float(0.4, 1.3), rx: r.float(0, 3), ry: r.float(0, 3), rz: r.float(0, 3) }, r.pick([C.rust, C.metal, C.metalDark, C.rustDark, C.yellow]), 0.1);
    col.push({ t: 'c', x, z, r: 1.6 });
  },
  container(gb, g, x, y, z, r, b, col) {
    const along = r.chance(0.5), c = r.pick([C.rust, C.teal, C.red, 0x2a4a7a, C.yellow]), stack = r.chance(0.3);
    gb.add('boxb', { x, y, z, sx: along ? 6 : 2.4, sy: 2.5, sz: along ? 2.4 : 6 }, c, 0.06);
    for (let i = -2; i <= 2; i++) gb.add('box', { x: along ? x + i * 1.2 : x + 1.22, y: y + 1.25, z: along ? z + 1.22 : z + i * 1.2, sx: along ? 0.1 : 0.04, sy: 2.3, sz: along ? 0.04 : 0.1 }, C.metalDark);
    if (stack) gb.add('boxb', { x: x + r.float(-0.4, 0.4), y: y + 2.5, z: z + r.float(-0.4, 0.4), sx: along ? 6 : 2.4, sy: 2.5, sz: along ? 2.4 : 6 }, r.pick([C.rust, C.teal, C.red]), 0.06);
    col.push({ t: 'b', x, z, hw: along ? 3 : 1.2, hd: along ? 1.2 : 3 });
  },
  chimney(gb, g, x, y, z, r, b, col) {
    const h = r.float(10, 16);
    gb.add('cyl8', { x, y, z, sx: 2, sy: h, sz: 2 }, C.brickDark, 0.06);
    gb.add('cyl8', { x, y: y + h * 0.8, z, sx: 2.1, sy: 0.6, sz: 2.1 }, C.red);
    col.push({ t: 'c', x, z, r: 1 });
  },
  crane(gb, g, x, y, z, r, b, col) {
    const h = 12;
    gb.add('boxb', { x, y, z, sx: 1, sy: h, sz: 1 }, C.yellow, 0.05);
    gb.add('box', { x: x + 4, y: y + h, z, sx: 11, sy: 0.6, sz: 0.6 }, C.yellow);
    gb.add('box', { x: x + 8, y: y + h - 3, z, sx: 0.05, sy: 6, sz: 0.05 }, C.metalDark);
    col.push({ t: 'c', x, z, r: 0.8 });
  },
  iceShard(gb, g, x, y, z, r, b, col) {
    for (let i = 0; i < r.int(2, 4); i++) gb.add('cone4', { x: x + r.float(-0.8, 0.8), y, z: z + r.float(-0.8, 0.8), sx: r.float(0.5, 1), sy: r.float(1.5, 3.5), sz: r.float(0.5, 1), rx: r.float(-0.3, 0.3), rz: r.float(-0.3, 0.3) }, C.ice, 0.1);
    col.push({ t: 'c', x, z, r: 0.8 });
  },
  giantMushroom(gb, g, x, y, z, r, b, col) {
    const h = r.float(3, 6), cap = r.float(2.5, 4.5), glow = r.pick([C.glowCyan, C.glowPink, C.glowGreen]);
    gb.add('cyl8', { x, y, z, sx: 0.6, sy: h, sz: 0.6 }, 0xd8d0c0, 0.06);
    gb.add('sphere', { x, y: y + h, z, sx: cap, sy: cap * 0.4, sz: cap }, C.fungus, 0.15);
    for (let i = 0; i < 5; i++) g.add('sphere', { x: x + r.float(-cap / 2.5, cap / 2.5), y: y + h + cap * 0.17, z: z + r.float(-cap / 2.5, cap / 2.5), s: r.float(0.2, 0.45) }, glow);
    col.push({ t: 'c', x, z, r: 0.5 });
  },
  vineTree(gb, g, x, y, z, r, b, col) {
    const D = gb.detail || gb, h = r.float(5, 8), top = [x + r.float(-0.5, 0.5), y + h, z + r.float(-0.5, 0.5)];
    limbSeg(gb, [x, y - 0.3, z], top, 0.42, 0x3a3020, 0.08);
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + r.float(0, 0.5); gb.add('cone4', { x: x + Math.sin(a) * 0.45, y: y - 0.1, z: z + Math.cos(a) * 0.45, sx: 0.16, sy: 1.7, sz: 1.3, ry: a }, 0x3a3020, 0.06); } // buttress roots
    for (let i = 0; i < 5; i++) { const a = i * 1.26 + r.float(0, 0.5), e = [top[0] + Math.sin(a) * r.float(1.2, 2), top[1] + r.float(-1, 0.4), top[2] + Math.cos(a) * r.float(1.2, 2)]; limbSeg(gb, [top[0], top[1] - 1.2, top[2]], e, 0.12, 0x3a3020); gb.add('ico1', { x: e[0], y: e[1] + 0.3, z: e[2], s: r.float(1.6, 2.6), sy: r.float(0.8, 1.2), warp: 0.3 }, r.chance(0.5) ? C.jungle : C.jungleLight, 0.15); }
    for (let i = 0; i < 6; i++) { const a = r.float(0, 6.28), d = r.float(1, 2.2); D.add('blade', { x: x + Math.sin(a) * d, y: y + h * 0.95, z: z + Math.cos(a) * d, sx: 0.1, sy: h * r.float(0.55, 0.8), rz: PI, ry: r.float(0, 3) }, C.jungle, 0.1); }
    if (r.chance(0.4)) g.add('sphere', { x: x + r.float(-1, 1), y: y + h * 0.7, z: z + r.float(-1, 1), s: 0.35 }, C.glowPink);
    litter(D, x, y, z, r, b, 2, 6);
    col.push({ t: 'c', x, z, r: 0.6 });
  },
  fern(gb, g, x, y, z, r, b) {
    for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2 + r.float(0, 1); gb.add('box', { x: x + Math.sin(a) * 0.5, y: y + 0.35, z: z + Math.cos(a) * 0.5, sx: 0.4, sy: 0.05, sz: 1.3, ry: a, rx: -0.6 }, r.chance(0.5) ? C.jungle : C.jungleLight, 0.15); }
  },
  pod(gb, g, x, y, z, r, b, col, meta) {
    gb.add('sphere', { x, y: y + 0.6, z, sx: 1.2, sy: 1.5, sz: 1.2 }, 0x6a4a5a, 0.1);
    g.add('sphere', { x, y: y + 1.1, z, s: 0.6 }, C.glowPink);
    col.push({ t: 'c', x, z, r: 0.6 });
  },
  hive(gb, g, x, y, z, r, b, col) {
    gb.add('cone8', { x, y, z, sx: 3, sy: 4, sz: 3 }, 0x5a4a3a, 0.1);
    for (let i = 0; i < 4; i++) g.add('sphere', { x: x + r.float(-0.8, 0.8), y: y + r.float(0.5, 2.5), z: z + r.float(-0.8, 0.8), s: 0.35 }, C.glowAmber);
    col.push({ t: 'c', x, z, r: 1.4 });
  },
  crystal(gb, g, x, y, z, r, b, col, meta) {
    for (let i = 0; i < r.int(2, 5); i++) g.add(r.chance(0.5) ? 'octa' : 'cone4', { x: x + r.float(-0.9, 0.9), y: y + r.float(0, 0.3), z: z + r.float(-0.9, 0.9), sx: r.float(0.4, 0.8), sy: r.float(1, 3), sz: r.float(0.4, 0.8), rx: r.float(-0.4, 0.4), rz: r.float(-0.4, 0.4) }, r.chance(0.8) ? C.glowGreen : C.glowCyan);
    col.push({ t: 'c', x, z, r: 0.9 });
    meta.hazards.push({ x, z, r: 3, rad: 5 });
  },
};

// Ruined building: walls with door and window openings (frames, broken glass, boards), corner
// pillars, wall caps, brick courses, pitched plank roof with holes and rafters, chimney, porch,
// interior furniture and rubble. Small details go to the non-shadow detail builder.
function building(gb, g, x, y, z, r, b, col, w, d, h, c, roof, opts = {}) {
  const D = gb.detail || gb, t = 0.32, door = r.int(0, 3), brick = c === C.brick || c === C.brickDark;
  const trim = shade(c, 0.78), frameC = r.pick([0xd8d0c0, 0x6a5238, 0x8a8a8a]);
  const walls = [
    { cx: x, cz: z - d / 2, len: w, horiz: true, out: -1 }, { cx: x + w / 2, cz: z, len: d, horiz: false, out: 1 },
    { cx: x, cz: z + d / 2, len: w, horiz: true, out: 1 }, { cx: x - w / 2, cz: z, len: d, horiz: false, out: -1 },
  ];
  // place a box along a wall: u = position along the wall, y0/y1 vertical span, depth offset dn (outward)
  const along = (wl, u, y0, y1, len, depth, color, B = gb, dn = 0, jit = 0.06) => {
    const px = wl.horiz ? wl.cx + u : wl.cx + dn * wl.out, pz = wl.horiz ? wl.cz + dn * wl.out : wl.cz + u;
    B.add('boxb', { x: px, y: y + y0, z: pz, sx: wl.horiz ? len : depth, sy: y1 - y0, sz: wl.horiz ? depth : len }, color, jit);
    return [px, pz];
  };
  walls.forEach((wl, i) => {
    const broken = r.chance(0.3), hh = h * (broken ? r.float(0.55, 0.9) : r.float(0.85, 1));
    // openings: a door on one wall, windows every ~2.4 m elsewhere
    const ops = [];
    if (i === door) ops.push({ u: r.float(-wl.len / 4, wl.len / 4), w: 1.1, b: 0, t: Math.min(hh - 0.1, 2.1), door: true });
    for (let u = -wl.len / 2 + 1.3; u < wl.len / 2 - 1.0; u += 2.4) {
      if (ops.some((o) => Math.abs(o.u - u) < 1.5) || r.chance(0.2)) continue;
      if (hh > 1.9) ops.push({ u, w: 0.9, b: 0.9, t: Math.min(hh - 0.15, 1.95) });
    }
    if (broken && r.chance(0.6)) ops.push({ u: r.float(-wl.len / 3, wl.len / 3), w: r.float(1.2, 2.2), b: 0, t: hh, hole: true });
    ops.sort((a, b2) => a.u - b2.u);
    // solid wall pieces between and around openings
    let u0 = -wl.len / 2;
    const solid = (a0, a1, y0, y1) => { if (a1 - a0 > 0.05 && y1 - y0 > 0.05) along(wl, (a0 + a1) / 2, y0, y1, a1 - a0, t, c); };
    for (const o of ops) {
      const a0 = Math.max(u0, o.u - o.w / 2), a1 = Math.min(wl.len / 2, o.u + o.w / 2);
      solid(u0, a0, 0, hh * (o.hole ? r.float(0.6, 1) : 1));
      if (!o.hole) { solid(a0, a1, 0, o.b); solid(a0, a1, o.t, hh); }
      else if (r.chance(0.5)) solid(a0, a1, 0, r.float(0.2, 0.7));
      // frames, sills, glass shards, boards, door leaf
      if (!o.hole) {
        along(wl, o.u, o.t, o.t + 0.08, o.w + 0.2, t + 0.08, frameC, D, 0, 0.05);
        for (const sgn of [-1, 1]) along(wl, o.u + sgn * (o.w / 2 + 0.03), o.b, o.t, 0.07, t + 0.06, frameC, D, 0, 0.05);
        if (o.door) { if (r.chance(0.5)) along(wl, o.u + o.w * 0.45, 0, o.t - 0.05, 0.06, 0.95, C.woodDark, D, 0.5); }
        else {
          along(wl, o.u, o.b - 0.06, o.b, o.w + 0.25, t + 0.16, trim, D, 0, 0.05);
          const kind = r.next();
          if (kind < 0.25) for (let k = 0; k < 3; k++) { const yy = o.b + 0.2 + k * 0.33; const [px, pz] = wl.horiz ? [wl.cx + o.u, wl.cz + 0.2 * wl.out] : [wl.cx + 0.2 * wl.out, wl.cz + o.u]; D.add('box', { x: px, y: y + yy, z: pz, sx: wl.horiz ? o.w + 0.15 : 0.04, sy: 0.12, sz: wl.horiz ? 0.04 : o.w + 0.15, rx: wl.horiz ? 0 : r.float(-0.2, 0.2), rz: wl.horiz ? r.float(-0.2, 0.2) : 0 }, C.wood, 0.15); }
          else if (kind < 0.75) for (let k = 0; k < r.int(1, 2); k++) { const [px, pz] = wl.horiz ? [wl.cx + o.u + r.float(-0.25, 0.25), wl.cz] : [wl.cx, wl.cz + o.u + r.float(-0.25, 0.25)]; D.add('tetra', { x: px, y: y + o.b + r.float(0.15, 0.4), z: pz, sx: wl.horiz ? 0.4 : 0.03, sy: r.float(0.3, 0.6), sz: wl.horiz ? 0.03 : 0.4, ry: 0 }, 0x7a9aa8); }
        }
      }
      u0 = a1;
    }
    solid(u0, wl.len / 2, 0, hh);
    // wall cap and brick courses / plinth
    along(wl, 0, hh - 0.05, hh + 0.04, wl.len + 0.1, t + 0.1, trim, gb, 0, 0.05);
    along(wl, 0, 0, 0.35, wl.len, t + 0.06, shade(c, 0.7), D, 0, 0.05);
    if (brick) for (let k = 1; k < 4; k++) { const yy = k * 0.72; if (yy < hh - 0.2) along(wl, 0, yy, yy + 0.04, wl.len - 0.1, t + 0.02, shade(c, 0.8), D, 0, 0.03); }
    if (b.snow) along(wl, 0, hh + 0.04, hh + 0.14, wl.len, t + 0.06, C.snow, D);
    // colliders: wall pieces around the door / big holes only (windows are solid for movement)
    let cu = -wl.len / 2;
    for (const o of ops.filter((o2) => o2.door || o2.hole)) {
      const a0 = o.u - o.w / 2; if (a0 - cu > 0.2) { const m = (cu + a0) / 2, L = a0 - cu; col.push(wl.horiz ? { t: 'b', x: wl.cx + m, z: wl.cz, hw: L / 2, hd: t / 2 + 0.05 } : { t: 'b', x: wl.cx, z: wl.cz + m, hw: t / 2 + 0.05, hd: L / 2 }); }
      cu = o.u + o.w / 2;
    }
    if (wl.len / 2 - cu > 0.2) { const m = (cu + wl.len / 2) / 2, L = wl.len / 2 - cu; col.push(wl.horiz ? { t: 'b', x: wl.cx + m, z: wl.cz, hw: L / 2, hd: t / 2 + 0.05 } : { t: 'b', x: wl.cx, z: wl.cz + m, hw: t / 2 + 0.05, hd: L / 2 }); }
  });
  // corner pillars
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) gb.add('boxb', { x: x + sx * w / 2, y, z: z + sz * d / 2, sx: 0.48, sy: h * r.float(0.85, 1.02), sz: 0.48 }, shade(c, 0.85), 0.05);
  // floor boards
  gb.add('plane', { x, y: y + 0.04, z, sx: w - 0.3, sz: d - 0.3 }, C.woodDark, 0.1);
  for (let k = 0; k < 6; k++) D.add('box', { x: x + r.float(-w / 2.6, w / 2.6), y: y + 0.07, z: z + r.float(-d / 2.6, d / 2.6), sx: r.float(0.8, 2), sy: 0.04, sz: 0.18, ry: r.float(0, 3) }, r.pick([C.wood, C.woodDark, 0x5a4a38]), 0.15);
  // pitched plank roof with holes and rafters
  if (roof) {
    const pitch = 0.5, along = w >= d, span = along ? d : w, len = along ? w : d, rise = (span / 2) * Math.tan(pitch);
    const keep = r.float(0.35, 0.85), roofC = r.pick([0x4a3a32, 0x5a3a2a, 0x3a3a3c]);
    for (const side of [-1, 1]) {
      const n = Math.ceil(len / 0.55);
      for (let k = 0; k < n; k++) {
        const u = -len / 2 + (k + 0.5) * (len / n);
        if (r.next() > keep) { // missing planks expose the rafters
          if (k % 2 === 0) D.add('box', { x: along ? x + u : x + side * span / 4, y: y + h + rise / 2, z: along ? z + side * span / 4 : z + u, sx: along ? 0.1 : span / 2 / Math.cos(pitch), sy: 0.1, sz: along ? span / 2 / Math.cos(pitch) : 0.1, rx: along ? side * pitch : 0, rz: along ? 0 : -side * pitch }, C.woodDark);
          continue;
        }
        gb.add('box', { x: along ? x + u : x + side * span / 4, y: y + h + rise / 2 + 0.05, z: along ? z + side * span / 4 : z + u, sx: along ? len / n - 0.03 : span / 2 / Math.cos(pitch) + 0.3, sy: 0.08, sz: along ? span / 2 / Math.cos(pitch) + 0.3 : len / n - 0.03, rx: along ? side * pitch : 0, rz: along ? 0 : -side * pitch, tex: TEX.wood }, roofC, 0.12);
      }
    }
    D.add('box', { x, y: y + h + rise, z, sx: along ? len : 0.14, sy: 0.14, sz: along ? 0.14 : len }, C.woodDark); // ridge beam
    if (r.chance(0.55)) { const cx = x + r.float(-w / 4, w / 4), cz = z + r.float(-d / 4, d / 4); gb.add('boxb', { x: cx, y, z: cz, sx: 0.7, sy: h + rise + 0.8, sz: 0.7 }, C.brickDark, 0.06); gb.add('boxb', { x: cx, y: y + h + rise + 0.8, z: cz, sx: 0.85, sy: 0.12, sz: 0.85 }, shade(C.brickDark, 0.8)); }
  } else if (opts.flatRoof !== false && r.chance(0.5)) {
    const half = r.chance(0.5);
    gb.add('box', { x: half ? x - w / 4 : x, y: y + h, z, sx: half ? w / 2 + 0.3 : w + 0.3, sy: 0.18, sz: d + 0.3, rz: r.float(-0.08, 0.08) }, C.concreteDark, 0.08);
  }
  // interior: furniture and rubble
  const fx = (ox, oz) => [x + ox * (w / 2 - 0.9), z + oz * (d / 2 - 0.9)];
  const items = r.int(2, 4);
  for (let k = 0; k < items; k++) {
    const [ix, iz] = fx(r.float(-1, 1), r.float(-1, 1)), ry = r.pick([0, Math.PI / 2]) + r.float(-0.2, 0.2), kind = r.int(0, 5);
    if (kind === 0) { D.add('boxb', { x: ix, y: y + 0.7, z: iz, sx: 1.2, sy: 0.06, sz: 0.7, ry }, C.wood, 0.1); for (const [lx, lz] of [[-0.5, -0.28], [0.5, -0.28], [-0.5, 0.28], [0.5, 0.28]]) D.add('boxb', { x: ix + lx * Math.cos(ry) + lz * Math.sin(ry), y, z: iz - lx * Math.sin(ry) + lz * Math.cos(ry), sx: 0.06, sy: 0.7, sz: 0.06 }, C.woodDark); }
    else if (kind === 1) { D.add('boxb', { x: ix, y, z: iz, sx: 1.0, sy: 0.35, sz: 2.0, ry }, 0x5a4a3a, 0.1); D.add('boxb', { x: ix, y: y + 0.35, z: iz, sx: 0.9, sy: 0.14, sz: 1.85, ry }, r.pick([0x7a7a6a, 0x6a5a5a, 0x5a6a6a]), 0.15); }
    else if (kind === 2) { D.add('boxb', { x: ix, y, z: iz, sx: 1.2, sy: 1.8, sz: 0.4, ry }, C.woodDark, 0.1); for (let sh = 0; sh < 3; sh++) D.add('box', { x: ix, y: y + 0.5 + sh * 0.5, z: iz, sx: 1.1, sy: 0.04, sz: 0.42, ry }, C.wood); }
    else if (kind === 3) { D.add('boxb', { x: ix, y, z: iz, sx: 0.75, sy: 1.6, sz: 0.7, ry, rz: r.chance(0.3) ? 1.3 : 0 }, r.pick([0xb8b4a8, 0x8a9a8a]), 0.08); }
    else { for (let q = 0; q < 6; q++) D.add(r.pick(['box', 'dode']), { x: ix + r.float(-0.8, 0.8), y: y + 0.1, z: iz + r.float(-0.8, 0.8), s: r.float(0.15, 0.45), ry: r.float(0, 3), rx: r.float(0, 1) }, r.pick([C.concrete, C.brick, C.rockDark, C.woodDark]), 0.12); }
    if (kind < 4) col.push({ t: 'c', x: ix, z: iz, r: 0.55 });
  }
  // exterior extras: gutter downpipe, AC unit, porch steps in front of the door
  if (r.chance(0.6)) gb.add('cyl6', { x: x + w / 2 + 0.12, y, z: z + d / 2 - 0.3, sx: 0.12, sy: h, sz: 0.12 }, C.metalDark);
  if (r.chance(0.35)) D.add('boxb', { x: x - w / 2 - 0.35, y: y + 1.2, z: z + r.float(-d / 4, d / 4), sx: 0.5, sy: 0.55, sz: 0.8 }, 0x9a9a92, 0.08);
}

function shade(hex, k) { return ((Math.min(255, ((hex >> 16) & 255) * k) << 16) | (Math.min(255, ((hex >> 8) & 255) * k) << 8) | Math.min(255, (hex & 255) * k)) >>> 0; }

function frame(x, y, z, ry, rz = 0) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
}

// Street furniture placed along roads by World.dressRoads. ry orients local +z along the road and
// local +x away from it (the road lies toward -x).
export const ROADSIDE = {
  guardrail(gb, g, x, y, z, ry, r, b, col) {
    const M = frame(x, y, z, ry), A = (t, o, c, j = 0) => gb.add(t, { ...o, parent: M }, c, j);
    const c = r.chance(0.5) ? 0x8a8c88 : 0x6a5a48, bent = r.chance(0.15) ? r.float(-0.5, 0.5) : 0, len = 3.6;
    for (const u of [-1.6, 0, 1.6]) if (!(bent && u > 0)) A('boxb', { x: 0.05, y: 0, z: u, sx: 0.12, sy: 0.75, sz: 0.1, rx: r.float(-0.08, 0.08) }, 0x5a5a58);
    const D = gb.detail || gb;
    D.add('box', { x: -0.05, y: 0.58, z: 0, sx: 0.05, sy: 0.3, sz: len, rx: bent, parent: M }, c, 0.06);
    D.add('box', { x: -0.08, y: 0.58, z: 0, sx: 0.03, sy: 0.08, sz: len, rx: bent, parent: M }, shade(c, 0.75));
  },
  pole(gb, g, x, y, z, ry, r, b, col) { // utility pole with crossarm, insulators and snapped dangling lines
    const D = gb.detail || gb, lean = r.float(-0.08, 0.08), M = frame(x, y, z, ry, lean), A = (t, o, c, j = 0) => gb.add(t, { ...o, parent: M }, c, j);
    A('cyl6', { y: -0.3, sx: 0.26, sy: 8, sz: 0.26 }, 0x5a4a38, 0.05);
    A('box', { y: 7.1, sx: 0.12, sy: 0.12, sz: 2.4 }, 0x4a3a2a);
    for (const u of [-1.0, -0.35, 1.0]) { D.add('cyl6', { x: 0, y: 7.16, z: u, sx: 0.08, sy: 0.18, sz: 0.08, parent: M }, 0x7a8a7a); D.add('box', { x: 0, y: 7.1 - 0.6, z: u + r.float(-0.2, 0.2), sx: 0.02, sy: r.float(0.6, 2.6), sz: 0.02, rx: r.float(-0.3, 0.3), parent: M }, 0x1a1a1a); }
    if (r.chance(0.3)) A('cyl8', { x: 0.3, y: 5.6, sx: 0.45, sy: 0.75, sz: 0.45 }, 0x6a6a68, 0.05); // transformer
    for (const sd of [-1, 1]) if (r.chance(0.6)) { const L = r.float(5, 9); D.add('box', { x: 0, y: 7.15 - L * 0.12, z: sd * (1 + L / 2), sx: 0.025, sy: 0.025, sz: L, rx: sd * 0.25, parent: M }, 0x1a1a1a); } // sagging line
    col.push({ t: 'c', x, z, r: 0.2 });
  },
  sign(gb, g, x, y, z, ry, r, b, col) {
    const D = gb.detail || gb, bend = r.chance(0.4) ? r.float(-0.5, 0.5) : r.float(-0.08, 0.08), M = frame(x, y, z, ry, bend), A = (t, o, c, j = 0) => gb.add(t, { ...o, parent: M }, c, j);
    A('cyl6', { sx: 0.07, sy: 2.4, sz: 0.07 }, 0x7a7a78);
    const kind = r.int(0, 3), face = r.float(-0.3, 0.3) - H * 0; // plate faces the road (-x)
    if (kind === 0) A('cyl8', { x: -0.05, y: 2.2, sx: 0.7, sy: 0.04, sz: 0.7, rz: H, ry: face }, 0x8a2a22, 0.1); // stop
    else if (kind === 1) A('box', { x: -0.05, y: 2.15, sx: 0.04, sy: 0.6, sz: 0.6, rx: PI / 4, ry: face }, 0xb89a2a, 0.1); // warning diamond
    else if (kind === 2) A('box', { x: -0.05, y: 2.2, sx: 0.04, sy: 0.5, sz: 0.9, ry: face }, 0xc8c8c0, 0.1);
    else { A('box', { x: -0.05, y: 2.3, sx: 0.05, sy: 0.9, sz: 1.6, ry: face }, 0x2a5a3a, 0.08); A('cyl6', { z: 0.7, sx: 0.07, sy: 2.4, sz: 0.07 }, 0x7a7a78); }
    for (let q = 0; q < 3; q++) D.add('box', { x: -0.08, y: 2.0 + r.float(0, 0.4), z: r.float(-0.3, 0.3), sx: 0.01, sy: 0.04, sz: 0.04, parent: M }, 0x2a2a2a); // bullet holes
  },
  lamp(gb, g, x, y, z, ry, r, b, col) { // street lamp with curved arm over the road
    const D = gb.detail || gb, lean = r.float(-0.15, 0.15), M = frame(x, y, z, ry, lean), A = (t, o, c, j = 0) => gb.add(t, { ...o, parent: M }, c, j);
    A('cyl8', { sx: 0.35, sy: 0.5, sz: 0.35 }, 0x4a4a4a);
    A('cyl6', { sx: 0.15, sy: 5.4, sz: 0.15 }, C.metalDark);
    A('box', { x: -0.25, y: 5.45, sx: 0.6, sy: 0.08, sz: 0.08, rz: -0.5 }, C.metalDark);
    A('box', { x: -1.1, y: 5.62, sx: 1.3, sy: 0.08, sz: 0.08 }, C.metalDark);
    if (r.chance(0.8)) { // head; about a third still work and glow (lens in the glow mesh gets a halo)
      A('box', { x: -1.75, y: 5.52, sx: 0.6, sy: 0.14, sz: 0.3 }, 0x3a3a3a);
      if (r.chance(0.45)) {
        g.add('box', { x: -1.75, y: 5.43, z: 0, sx: 0.5, sy: 0.03, sz: 0.24, parent: M }, 0xffe0a0);
        if (g.halos) { const p = new THREE.Vector3(-1.75, 0, 0).applyMatrix4(M); g.halos.push(p.x, p.y, p.z, 0xffc880, -2.4); } // pool of light on the ground (negative scale: HALO.ground; World sets its height)
      } else D.add('box', { x: -1.75, y: 5.43, z: 0, sx: 0.5, sy: 0.03, sz: 0.24, parent: M }, 0x2a2a2a);
    }
    else D.add('box', { x: -1.7, y: 4.6, z: 0, sx: 0.03, sy: 1.0, sz: 0.03, parent: M }, 0x1a1a1a); // ripped-off head, dangling wire
    col.push({ t: 'c', x, z, r: 0.2 });
  },
  hydrant(gb, g, x, y, z, ry, r, b, col) {
    const D = gb.detail || gb, c = r.pick([0x8a2a22, 0xa08028, 0x6a3a2a]);
    D.add('cyl8', { x, y, z, sx: 0.28, sy: 0.6, sz: 0.28 }, c, 0.08); D.add('cone8', { x, y: y + 0.6, z, sx: 0.3, sy: 0.16, sz: 0.3 }, c);
    D.add('cyl6', { x, y: y + 0.4, z, sx: 0.12, sy: 0.45, sz: 0.12, rz: H, ry }, shade(c, 0.8));
    D.add('cyl8', { x, y, z, sx: 0.38, sy: 0.08, sz: 0.38 }, shade(c, 0.7));
  },
  trash(gb, g, x, y, z, ry, r, b, col) {
    const D = gb.detail || gb;
    for (let q = 0; q < r.int(2, 5); q++) D.add('ico1', { x: x + r.float(-0.5, 0.5), y: y + 0.18, z: z + r.float(-0.5, 0.5), sx: r.float(0.45, 0.65), sy: r.float(0.35, 0.55), sz: r.float(0.4, 0.6), ry: r.float(0, 3), warp: 0.08 }, r.pick([0x1e1e20, 0x2a2a2c, 0x3a3a30, 0x4a4a3a]), 0.06);
    if (r.chance(0.5)) { gb.add('cyl8', { x: x + 0.7, y, z, sx: 0.6, sy: 0.9, sz: 0.6, rz: r.chance(0.3) ? H : 0 }, r.pick([0x4a5a4a, 0x5a5a5a]), 0.08); col.push({ t: 'c', x: x + 0.7, z, r: 0.35 }); }
    for (let q = 0; q < 4; q++) D.add('box', { x: x + r.float(-1, 1), y: y + 0.02, z: z + r.float(-1, 1), sx: r.float(0.1, 0.3), sy: 0.01, sz: r.float(0.1, 0.25), ry: r.float(0, 3) }, r.pick([0xc8c0b0, 0x8a8070, 0xa8a090])); // paper
  },
  bench(gb, g, x, y, z, ry, r, b, col) {
    const D = gb.detail || gb, M = frame(x, y, z, ry + H), A = (t, o, c) => D.add(t, { ...o, parent: M }, c, 0.08);
    for (const u of [-0.7, 0.7]) { A('boxb', { x: u, sx: 0.06, sy: 0.45, sz: 0.5 }, 0x2a2a2a); A('boxb', { x: u, y: 0.45, z: 0.22, sx: 0.06, sy: 0.5, sz: 0.06 }, 0x2a2a2a); }
    for (let q = 0; q < 3; q++) if (r.chance(0.85)) A('box', { y: 0.46, z: -0.15 + q * 0.15, sx: 1.6, sy: 0.04, sz: 0.12 }, C.wood);
    for (let q = 0; q < 2; q++) if (r.chance(0.8)) A('box', { y: 0.7 + q * 0.18, z: 0.24, sx: 1.6, sy: 0.12, sz: 0.03 }, C.wood);
  },
  mailbox(gb, g, x, y, z, ry, r, b, col) {
    const D = gb.detail || gb, M = frame(x, y, z, ry, r.float(-0.25, 0.25)), A = (t, o, c) => D.add(t, { ...o, parent: M }, c, 0.08);
    A('boxb', { sx: 0.09, sy: 1.0, sz: 0.09 }, C.woodDark);
    const c = r.pick([0x5a5a5e, 0x6a2a22, 0x2a3a5a]);
    A('box', { y: 1.08, sx: 0.5, sy: 0.18, sz: 0.24 }, c); A('cyl8', { y: 1.17, sx: 0.24, sy: 0.5, sz: 0.24, rz: H, rx: 0 }, c);
    if (r.chance(0.6)) A('box', { x: 0.05, y: 1.25, z: 0.13, sx: 0.03, sy: 0.18, sz: 0.04 }, 0x8a2a22);
  },
  phone(gb, g, x, y, z, ry, r, b, col) {
    const D = gb.detail || gb, M = frame(x, y, z, ry, r.chance(0.2) ? 0.25 : 0), A = (t, o, c, j = 0) => gb.add(t, { ...o, parent: M }, c, j);
    for (const [lx, lz] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) A('boxb', { x: lx, z: lz, sx: 0.08, sy: 2.3, sz: 0.08 }, 0x6a6a6e);
    A('boxb', { y: 2.3, sx: 1.0, sy: 0.25, sz: 1.0 }, 0x4a5a7a); A('box', { y: 0.45, z: 0.45, sx: 0.9, sy: 0.9, sz: 0.04 }, 0x4a4a4e);
    for (const [lx, lz, h] of [[0.45, 0, 1], [-0.45, 0, 1], [0, -0.45, 0]]) if (r.chance(0.5)) D.add('box', { x: lx, y: 1.4, z: lz, sx: h ? 0.02 : 0.85, sy: 1.6, sz: h ? 0.85 : 0.02, parent: M }, 0x3a5058);
    D.add('box', { x: 0, y: 1.3, z: 0.4, sx: 0.3, sy: 0.45, sz: 0.1, parent: M }, 0x2a2a2a);
    col.push({ t: 'c', x, z, r: 0.6 });
  },
  billboard(gb, g, x, y, z, ry, r, b, col) {
    const D = gb.detail || gb, M = frame(x, y, z, ry), A = (t, o, c, j = 0) => gb.add(t, { ...o, parent: M }, c, j);
    for (const u of [-2, 2]) A('boxb', { z: u, sx: 0.25, sy: 4.8, sz: 0.25 }, C.metalDark);
    A('boxb', { y: 4.4, sx: 0.12, sy: 3.0, sz: 6.4 }, 0x3a3a3a);
    const pal = r.pick([[0xb8a080, 0x8a3a2a, 0x3a5a7a], [0xa8a898, 0x2a4a6a, 0xa87a2a], [0x9a8a70, 0x5a7a3a, 0x8a2a2a]]);
    const torn = r.int(0, 3);
    for (const fx of [-0.08, 0.08]) { for (let q = 0; q < 4; q++) { if (q === torn && r.chance(0.6)) continue; D.add('box', { x: fx, y: 4.55 + (q >> 1) * 1.4, z: -1.55 + (q & 1) * 3.1, sx: 0.02, sy: 1.35, sz: 3.05, parent: M }, shade(pal[q % 3], r.float(0.7, 1)), 0.08); }
      D.add('box', { x: fx * 1.25, y: 5.6, z: r.float(-1.5, 1.5), sx: 0.02, sy: 0.5, sz: 2.2, parent: M }, pal[2]); }
    A('box', { x: -0.5, y: 4.3, sx: 0.8, sy: 0.06, sz: 6.2 }, 0x4a4a4a); // catwalk
    const c = Math.cos(ry), sn = Math.sin(ry);
    for (const u of [-2, 2]) col.push({ t: 'c', x: x + u * sn, z: z + u * c, r: 0.25 });
  },
  traffic(gb, g, x, y, z, ry, r, b, col) { // corner pole with an arm reaching over the junction
    const D = gb.detail || gb, M = frame(x, y, z, ry, r.float(-0.06, 0.06)), A = (t, o, c, j = 0) => gb.add(t, { ...o, parent: M }, c, j);
    A('cyl6', { sx: 0.2, sy: 5.6, sz: 0.2 }, 0x5a5a4a);
    const L = r.float(3, 5);
    A('box', { x: -L / 2, y: 5.4, sx: L, sy: 0.12, sz: 0.12 }, 0x5a5a4a);
    const hang = r.chance(0.3);
    const hx = -L + 0.4, hy = hang ? 4.2 : 5.0;
    A('boxb', { x: hx, y: hy, sx: 0.32, sy: 1.0, sz: 0.32, rz: hang ? 0.3 : 0 }, 0x2a2a22);
    for (let q = 0; q < 3; q++) D.add('cyl8', { x: hx + 0.17, y: hy + 0.2 + q * 0.3, z: 0, sx: 0.2, sy: 0.04, sz: 0.2, rz: H, parent: M }, [0x3a1a1a, 0x3a3a1a, 0x1a3a1a][q]);
    if (hang) D.add('box', { x: hx, y: 5.2, z: 0, sx: 0.02, sy: 0.6, sz: 0.02, parent: M }, 0x1a1a1a);
    A('boxb', { x: 0.15, y: 1.0, sx: 0.2, sy: 0.4, sz: 0.25 }, 0x4a4a3a); // ped button box
    col.push({ t: 'c', x, z, r: 0.2 });
  },
};

// Footprint radius used to keep props from overlapping and away from roads.
export const PROP_SIZE = {
  house: 5, cabin: 4, shack: 3.5, tower: 7.5, mesa: 6, bus: 5, container: 4, tank: 3, chimney: 1.6, crane: 2, pipe: 5,
  ruinWall: 3.5, car: 2.5, chainFence: 5.5, sandbags: 2, tyres: 1.6, pallet: 1.6, cart: 0.8, mailbox: 0.5, pylon: 1.5, scrapPile: 2, hive: 2, giantMushroom: 2.5, vineTree: 2, swampTree: 1.5,
};
export const BIG_PROPS = new Set(['chainFence', 'house', 'cabin', 'shack', 'tower', 'mesa', 'bus', 'container', 'tank', 'chimney', 'crane']);
