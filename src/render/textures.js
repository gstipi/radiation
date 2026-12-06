// Procedural surface textures, packed into one tileable texture array (one layer per surface).
// Each layer is a colour *multiplier* stored at half scale (128 = x1.0); shaders do
// `color *= texture(uTexArr, vec3(uv, layer)).rgb * 2.0`, so vertex colours keep the palette
// and the texture adds the pattern: mortar, planks, grain, rust, cracks, litter, ripples...
import * as THREE from 'three';

export const TEX = {
  grime: 0, brick: 1, wood: 2, concrete: 3, metal: 4, bark: 5, rock: 6, leaf: 7,
  gDirt: 8, gForest: 9, gSand: 10, gMud: 11, gSnow: 12, gAsh: 13, gSlab: 14, gJungle: 15,
  // creatures, player and weapons (finer scale)
  flat: 16, skin: 17, fur: 18, cloth: 19, leather: 20, chitin: 21, gear: 22, flesh: 23,
};
// texture repeats per metre (32 * scale must be an integer so chunk-local UVs stay continuous)
export const TEX_SCALE = [0.25, 1, 1, 0.5, 0.5, 1, 0.5, 1, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 1, 1.5, 2, 1.5, 2, 1.5, 1.5, 1.5];
const LAYERS = 24, S = 256, N = S * S;

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Periodic value noise: px x py lattice cells across the tile (both must divide nothing; wrap is exact).
function noiseField(R, px, py = px) {
  const g = new Float32Array(px * py); for (let i = 0; i < g.length; i++) g[i] = R();
  const out = new Float32Array(N);
  for (let y = 0; y < S; y++) {
    const fy = (y / S) * py, iy = Math.floor(fy), ty = fy - iy, sy = ty * ty * (3 - 2 * ty), y0 = iy % py, y1 = (iy + 1) % py;
    for (let x = 0; x < S; x++) {
      const fx = (x / S) * px, ix = Math.floor(fx), tx = fx - ix, sx = tx * tx * (3 - 2 * tx), x0 = ix % px, x1 = (ix + 1) % px;
      const a = g[y0 * px + x0], b = g[y0 * px + x1], c = g[y1 * px + x0], d = g[y1 * px + x1];
      out[y * S + x] = a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    }
  }
  return out;
}
function fbm(R, base, oct = 4, ax = 1, ay = 1) {
  const out = new Float32Array(N); let amp = 0.5, tot = 0;
  for (let o = 0; o < oct; o++) { const f = noiseField(R, base * ax << o, base * ay << o); for (let i = 0; i < N; i++) out[i] += f[i] * amp; tot += amp; amp *= 0.5; }
  for (let i = 0; i < N; i++) out[i] /= tot;
  return out;
}

let _white = null;
function white() { if (!_white) { const R = rng(77); _white = new Float32Array(N); for (let i = 0; i < N; i++) _white[i] = R(); } return _white; }

class Layer {
  constructor() { this.r = new Float32Array(N).fill(1); this.g = new Float32Array(N).fill(1); this.b = new Float32Array(N).fill(1); }
  mul(i, k, kg = k, kb = k) { this.r[i] *= k; this.g[i] *= kg; this.b[i] *= kb; }
  // multiply every pixel by f(i) (scalar)
  each(f) { for (let i = 0; i < N; i++) { const k = f(i); this.r[i] *= k; this.g[i] *= k; this.b[i] *= k; } }
  tint(i, k, tr, tg, tb) { this.r[i] *= 1 + (tr - 1) * k; this.g[i] *= 1 + (tg - 1) * k; this.b[i] *= 1 + (tb - 1) * k; }
  px(x, y) { return (((y % S) + S) % S) * S + (((x % S) + S) % S); }
  // filled ellipse with wrap; fn(i, edge 0..1) applies the effect
  blob(cx, cy, rx, ry, fn) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2; if (d <= 1) fn(this.px(x, y), d);
    }
  }
  rect(x0, y0, w, h, fn) { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) fn(this.px(x, y), x - x0, y - y0); }
  // random-walk crack
  crack(R, x, y, len, k, wob = 0.6, ang = R() * 6.283) {
    for (let s = 0; s < len; s++) { ang += (R() - 0.5) * wob; x += Math.cos(ang); y += Math.sin(ang); this.mul(this.px(Math.round(x), Math.round(y)), k); if (R() < 0.02) this.crack(R, x, y, len * 0.4, k, wob); }
  }
  line(x0, y0, x1, y1, fn) { const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) || 1; for (let s = 0; s <= n; s++) fn(this.px(Math.round(x0 + ((x1 - x0) * s) / n), Math.round(y0 + ((y1 - y0) * s) / n))); }
  grain(R, amt) { const W = white(), o = Math.floor(R() * N); for (let i = 0; i < N; i++) { const k = 1 + (W[(i + o) % N] - 0.5) * amt; this.r[i] *= k; this.g[i] *= k; this.b[i] *= k; } }
  // vertical water/dirt streaks
  streaks(R, amt, cols = 40) { const f = noiseField(R, cols, 5), f2 = noiseField(R, 6, 3); this.each((i) => 1 - Math.max(0, f[i] - 0.55) * amt * (0.6 + f2[i])); }
}

const GEN = [
  // 0 grime: plaster / painted surfaces, blotchy dirt and run-off streaks
  (L, R) => { const f = fbm(R, 4, 4); L.each((i) => 0.88 + f[i] * 0.24); L.streaks(R, 0.5); L.grain(R, 0.08); for (let i = 0; i < 40; i++) L.blob(R() * S, R() * S, 2 + R() * 8, 2 + R() * 6, (i2, d) => L.mul(i2, 0.92 + d * 0.08)); },
  // 1 brick: 5 courses x 2 bricks per metre, light mortar, per-brick tone, chipped edges, soot
  (L, R) => {
    const rows = 5, ch = S / rows, bw = S / 2, n = fbm(R, 8, 3);
    for (let r = 0; r < rows; r++) for (let c = -1; c < 2; c++) {
      const x0 = Math.round(c * bw + (r % 2) * bw / 2), y0 = Math.round(r * ch), tone = 0.8 + R() * 0.35, soot = R() < 0.12 ? 0.75 : 1;
      L.rect(x0, y0, bw, Math.round(ch), (i, x, y) => {
        const edge = x < 3 || y < 3 || x > bw - 4 || y > ch - 4;
        if (edge) { L.mul(i, 1.32, 1.3, 1.25); return; }
        const chip = (x < 6 || y < 6 || x > bw - 7 || y > ch - 7) && n[i] > 0.62;
        L.mul(i, tone * soot * (0.9 + n[i] * 0.2) * (chip ? 1.2 : 1));
      });
    }
    L.grain(R, 0.14); L.streaks(R, 0.6);
  },
  // 2 wood: 4 planks per metre along u, grain lines, gaps, end joints, knots, greyed weathering
  (L, R) => {
    const pw = S / 4, w = fbm(R, 4, 3, 1, 4);
    for (let p = 0; p < 4; p++) {
      const tone = 0.82 + R() * 0.3, joint = Math.floor(R() * S), ph = R() * 10;
      L.rect(0, p * pw, S, pw, (i, x, y) => {
        if (y < 2) { L.mul(i, 0.4); return; }
        const g = Math.sin((y + w[i] * 26) * 0.55 + ph) * 0.5 + 0.5;
        let k = tone * (0.86 + g * 0.2);
        if (Math.abs(x - joint) < 2) k *= 0.5;
        L.mul(i, k);
      });
      if (R() < 0.7) { const kx = R() * S, ky = p * pw + pw * (0.3 + R() * 0.4); L.blob(kx, ky, 5 + R() * 4, 3 + R() * 2, (i, d) => L.mul(i, 0.55 + d * 0.4)); }
    }
    const f = fbm(R, 3, 3); L.each((i) => 0.9 + f[i] * 0.2); L.grain(R, 0.1);
  },
  // 3 concrete: blotches, pits, cracks, form-work seams, water stains
  (L, R) => {
    const f = fbm(R, 4, 5); L.each((i) => 0.84 + f[i] * 0.3); L.grain(R, 0.12);
    for (let i = 0; i < 260; i++) L.blob(R() * S, R() * S, 0.6 + R() * 1.6, 0.6 + R() * 1.6, (i2) => L.mul(i2, 0.6));
    for (let i = 0; i < 5; i++) L.crack(R, R() * S, R() * S, 40 + R() * 80, 0.62);
    for (const y of [0, S / 2]) L.rect(0, y, S, 2, (i) => L.mul(i, 0.9));
    L.streaks(R, 0.45);
  },
  // 4 metal: panel seams with rivets, brushed grain, rust blotches (orange tint), scratches
  (L, R) => {
    const f = fbm(R, 4, 4, 1, 1), rust = fbm(R, 3, 4), br = noiseField(R, 64, 2);
    L.each((i) => 0.9 + f[i] * 0.15 + (br[i] - 0.5) * 0.025);
    for (let i = 0; i < N; i++) { const t = Math.max(0, rust[i] - 0.5) * 3.2; if (t > 0) L.tint(i, Math.min(1, t), 1.18, 0.72, 0.45); }
    for (const s of [0, S / 2]) { L.rect(0, s, S, 2, (i) => L.mul(i, 0.55)); L.rect(s, 0, 2, S, (i) => L.mul(i, 0.55)); L.rect(0, s + 2, S, 1, (i) => L.mul(i, 1.2)); for (let k = 8; k < S; k += 16) { L.blob(k, s + 6, 1.6, 1.6, (i) => L.mul(i, 1.3)); L.blob(s + 6, k, 1.6, 1.6, (i) => L.mul(i, 1.3)); } }
    for (let i = 0; i < 30; i++) { const x = R() * S, y = R() * S, a = R() * 6.28, l = 6 + R() * 20; L.line(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, (i2) => L.mul(i2, 1.25)); }
    L.streaks(R, 0.9); L.grain(R, 0.08);
  },
  // 5 bark: deep vertical fissures, plates, lichen
  (L, R) => {
    const f = noiseField(R, 24, 3), f2 = noiseField(R, 48, 6), lich = fbm(R, 4, 3);
    L.each((i) => { const v = Math.abs(f[i] - 0.5) * 2, v2 = Math.abs(f2[i] - 0.5) * 2; return 0.55 + Math.min(1, v * 1.4) * 0.45 + v2 * 0.15; });
    for (let i = 0; i < N; i++) if (lich[i] > 0.66) L.tint(i, (lich[i] - 0.66) * 3, 1.05, 1.2, 0.95);
    L.grain(R, 0.12);
  },
  // 6 rock: multi-octave mottling, strata, cracks, lichen
  (L, R) => {
    const f = fbm(R, 4, 5), st = noiseField(R, 2, 14), lich = fbm(R, 5, 3);
    L.each((i) => 0.78 + f[i] * 0.4 + (st[i] - 0.5) * 0.12);
    for (let i = 0; i < 7; i++) L.crack(R, R() * S, R() * S, 50 + R() * 90, 0.6, 0.9);
    for (let i = 0; i < N; i++) if (lich[i] > 0.68) L.tint(i, (lich[i] - 0.68) * 2.5, R() < 0.5 ? 1.15 : 1.0, 1.12, 0.85);
    L.grain(R, 0.12);
  },
  // 7 foliage: overlapping leaf clusters with dark gaps
  (L, R) => {
    L.each(() => 0.6);
    for (let i = 0; i < 700; i++) { const k = 0.95 + R() * 0.75, a = R() * 3.14; const rx = 3 + R() * 5, ry = 2 + R() * 3; const cx = R() * S, cy = R() * S; L.blob(cx, cy, rx + ry * Math.abs(Math.sin(a)), ry + rx * Math.abs(Math.sin(a)) * 0.5, (i2, d) => { L.r[i2] = 0.6 * k * (1 - d * 0.25); L.g[i2] = L.r[i2]; L.b[i2] = L.r[i2]; }); }
    const f = fbm(R, 3, 3); L.each((i) => 0.85 + f[i] * 0.3);
  },
  // 8 ground: dry dirt with pebbles, dry grass strokes, faint cracks
  (L, R) => { groundBase(L, R, 0.4); patches(L, R, 14, 14, (i) => L.mul(i, 0.9, 0.88, 0.85)); pebbles(L, R, 260); straw(L, R, 260, [1.2, 1.12, 0.78]); for (let i = 0; i < 6; i++) L.crack(R, R() * S, R() * S, 30 + R() * 50, 0.75); },
  // 9 ground: forest floor, needles and leaf litter
  (L, R) => { groundBase(L, R, 0.42); patches(L, R, 10, 18, (i, d) => L.mul(i, 0.9 + d * 0.06, 0.88 + d * 0.06, 0.85 + d * 0.06)); straw(L, R, 700, [0.8, 0.74, 0.66], 6); straw(L, R, 350, [1.25, 1.08, 0.8], 6); for (let i = 0; i < 260; i++) { const t = R(); L.blob(R() * S, R() * S, 3 + R() * 4, 2 + R() * 3, (i2, d) => L.tint(i2, 0.9 - d * 0.3, t < 0.4 ? 1.35 : t < 0.7 ? 1.1 : 0.75, t < 0.4 ? 0.95 : t < 0.7 ? 0.85 : 0.72, 0.62)); } pebbles(L, R, 80); },
  // 10 ground: sand ripples and fine grain
  (L, R) => {
    const w = fbm(R, 3, 3);
    L.each((i) => { const x = i % S, y = (i / S) | 0; return 1 + Math.sin(((x + y * 0.35) / S) * 6.283 * 9 + w[i] * 9) * 0.1; });
    groundBase(L, R, 0.24); pebbles(L, R, 90);
  },
  // 11 ground: swamp mud, wet dark patches, puddle rims, reeds stubble
  (L, R) => {
    groundBase(L, R, 0.4); const wet = fbm(R, 3, 4);
    for (let i = 0; i < N; i++) { const w = wet[i]; L.mul(i, 1.06 - Math.max(0, Math.min(1, (w - 0.45) / 0.2)) * 0.3 + Math.max(0, 0.04 - Math.abs(w - 0.47)) * 2); }
    straw(L, R, 500, [0.95, 1.1, 0.8], 4);
  },
  // 12 ground: snow, wind ripples and sparkle
  (L, R) => { const w = fbm(R, 3, 4); L.each((i) => { const x = i % S, y = (i / S) | 0; return 1 + Math.sin(((x * 0.4 + y) / S) * 6.283 * 6 + w[i] * 8) * 0.035 + (w[i] - 0.5) * 0.08; }); for (let i = 0; i < 900; i++) L.mul(L.px(Math.floor(R() * S), Math.floor(R() * S)), R() < 0.5 ? 1.12 : 0.93); },
  // 13 ground: cracked scorched earth and ash (Voronoi plates)
  (L, R) => {
    groundBase(L, R, 0.26);
    const C = 5, cw = S / C, pts = [], brk = fbm(R, 4, 3); for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) pts.push([(i + 0.05 + R() * 0.9) * cw, (j + 0.05 + R() * 0.9) * cw, 0.93 + R() * 0.12]);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let d1 = 1e9, d2 = 1e9, t = 1; const ci = Math.floor(x / cw), cj = Math.floor(y / cw);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = ci + di, jj = cj + dj, p = pts[((jj + C) % C) * C + ((ii + C) % C)];
        const px = p[0] + (ii < 0 ? -S : ii >= C ? S : 0), py = p[1] + (jj < 0 ? -S : jj >= C ? S : 0), d = (x - px) ** 2 + (y - py) ** 2;
        if (d < d1) { d2 = d1; d1 = d; t = p[2]; } else if (d < d2) d2 = d;
      }
      const e = Math.sqrt(d2) - Math.sqrt(d1), k = y * S + x, show = brk[k] > 0.42; L.mul(k, show && e < 1.6 ? 0.62 : show && e < 3 ? 0.9 : t);
    }
    for (let i = 0; i < 300; i++) L.blob(R() * S, R() * S, 1 + R() * 2, 1 + R() * 2, (i2) => L.mul(i2, R() < 0.5 ? 0.7 : 1.2));
  },
  // 14 ground: broken concrete slabs (1 m), seams, cracks, rubble bits
  (L, R) => {
    const n = 2, sw = S / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const tone = 0.92 + R() * 0.14; L.rect(i * sw, j * sw, sw, sw, (k, x, y) => L.mul(k, x < 3 || y < 3 ? 0.62 : tone)); }
    groundBase(L, R, 0.34); patches(L, R, 10, 16, (i) => L.mul(i, 0.88));
    for (let i = 0; i < 10; i++) L.crack(R, R() * S, R() * S, 30 + R() * 70, 0.6);
    pebbles(L, R, 110);
  },
  // 15 ground: jungle floor, moss and wet leaves
  (L, R) => { groundBase(L, R, 0.42); const m = fbm(R, 4, 3); for (let i = 0; i < N; i++) if (m[i] > 0.55) L.tint(i, Math.min(1, (m[i] - 0.55) * 4), 0.9, 1.18, 0.85); for (let i = 0; i < 260; i++) L.blob(R() * S, R() * S, 3 + R() * 4, 2 + R() * 2, (i2, d) => L.mul(i2, 0.75 + d * 0.3)); straw(L, R, 400, [0.9, 1.1, 0.85], 4); },
  // 16 flat: no pattern (glowing eyes, lenses)
  () => {},
  // 17 skin: mottling, veins, pores, sores and grime
  (L, R) => {
    const f = fbm(R, 3, 4); L.each((i) => 0.86 + f[i] * 0.28); L.grain(R, 0.1);
    for (let i = 0; i < 18; i++) { let x = R() * S, y = R() * S, a = R() * 6.28; for (let k = 0; k < 70; k++) { a += (R() - 0.5) * 0.5; x += Math.cos(a); y += Math.sin(a); L.tint(L.px(Math.round(x), Math.round(y)), 0.5, 0.75, 0.7, 0.95); } }
    for (let i = 0; i < 16; i++) { const x = R() * S, y = R() * S, r = 3 + R() * 6; L.blob(x, y, r * 1.5, r * 1.5, (i2, d) => L.tint(i2, 0.25, 1.1, 0.9, 0.85)); L.blob(x, y, r, r * 0.8, (i2, d) => L.tint(i2, 0.8 - d * 0.4, 0.6, 0.32, 0.28)); }
    patches(L, R, 6, 16, (i) => L.mul(i, 0.9, 0.88, 0.84));
  },
  // 18 fur: short downward strands in clumps, darker roots between clumps
  (L, R) => {
    const f = fbm(R, 4, 3); L.each((i) => 0.8 + f[i] * 0.3);
    for (let i = 0; i < 2600; i++) { const x = R() * S, y = R() * S, l = 4 + R() * 9, a = Math.PI / 2 + (R() - 0.5) * 0.7, k = R() < 0.5 ? 0.72 : 1.28; L.line(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, (i2) => L.mul(i2, k)); }
    patches(L, R, 8, 14, (i) => L.mul(i, 0.86));
  },
  // 19 cloth: weave, seams, stitched patches, stains, tears
  (L, R) => {
    L.each((i) => { const x = i % S, y = (i / S) | 0; return 1 + ((x >> 1) % 2 ? 0.04 : -0.04) * ((y >> 1) % 2 ? 1 : -1); });
    const f = fbm(R, 3, 4); L.each((i) => 0.86 + f[i] * 0.28);
    for (const y of [64, 192]) { L.rect(0, y, S, 2, (i) => L.mul(i, 0.7)); for (let x = 0; x < S; x += 6) L.rect(x, y + 3, 3, 1, (i) => L.mul(i, 1.2)); }
    for (let i = 0; i < 4; i++) { const x0 = Math.floor(R() * S), y0 = Math.floor(R() * S), w = 24 + Math.floor(R() * 40), h = 20 + Math.floor(R() * 36), t = 0.78 + R() * 0.4; L.rect(x0, y0, w, h, (k, x, y) => L.mul(k, x < 2 || y < 2 || x > w - 3 || y > h - 3 ? (((x + y) >> 2) % 2 ? 0.6 : 1.25) : t)); }
    patches(L, R, 7, 14, (i, d) => L.mul(i, 0.78 + d * 0.15));
    for (let i = 0; i < 5; i++) { const x = R() * S, y = R() * S; L.blob(x, y, 6 + R() * 8, 1.5, (i2) => L.mul(i2, 0.35)); }
  },
  // 20 leather: creases, scuffs, worn edges
  (L, R) => {
    const f = fbm(R, 4, 4); L.each((i) => 0.84 + f[i] * 0.32); L.grain(R, 0.14);
    for (let i = 0; i < 40; i++) { const x = R() * S, y = R() * S, l = 10 + R() * 30; let px = x, py = y, a = R() * 6.28; for (let k = 0; k < l; k++) { a += (R() - 0.5) * 0.3; px += Math.cos(a); py += Math.sin(a); L.mul(L.px(Math.round(px), Math.round(py)), 0.7); L.mul(L.px(Math.round(px), Math.round(py) + 1), 1.15); } }
    patches(L, R, 8, 12, (i) => L.mul(i, 1.22, 1.18, 1.12));
  },
  // 21 chitin: overlapping plates with dark joints, glossy highlight and speckles
  (L, R) => {
    const f = fbm(R, 3, 3), bands = 6, bh = S / bands;
    L.each((i) => { const y = (i / S) | 0, t = (y % bh) / bh; return (t < 0.08 ? 0.45 : 0.8 + t * 0.35 + (t > 0.75 && t < 0.85 ? 0.25 : 0)) * (0.9 + f[i] * 0.2); });
    for (let i = 0; i < 500; i++) L.blob(R() * S, R() * S, 1 + R() * 1.5, 1 + R() * 1.5, (i2) => L.mul(i2, R() < 0.5 ? 0.7 : 1.25));
  },
  // 22 gear: scratched, dented metal with rivets and rust at the edges (finer than props' metal)
  (L, R) => {
    const f = fbm(R, 4, 4), rust = fbm(R, 4, 3); L.each((i) => 0.88 + f[i] * 0.22);
    for (let i = 0; i < N; i++) { const t = Math.max(0, rust[i] - 0.56) * 3.5; if (t > 0) L.tint(i, Math.min(1, t), 1.2, 0.72, 0.45); }
    for (let i = 0; i < 70; i++) { const x = R() * S, y = R() * S, a = R() * 6.28, l = 5 + R() * 22; L.line(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, (i2) => L.mul(i2, 1.35)); }
    for (let i = 0; i < 14; i++) L.blob(R() * S, R() * S, 4 + R() * 7, 3 + R() * 5, (i2, d) => L.mul(i2, 0.8 + d * 0.25));
    for (let k = 8; k < S; k += 24) { L.blob(k, 10, 2, 2, (i) => L.mul(i, 1.4)); L.blob(k, 138, 2, 2, (i) => L.mul(i, 1.4)); }
    L.grain(R, 0.08);
  },
  // 23 flesh: raw mutated tissue, ropey striations, swollen veins, wet glints
  (L, R) => {
    const st = noiseField(R, 6, 40), f = fbm(R, 4, 4);
    L.each((i) => 0.75 + st[i] * 0.3 + f[i] * 0.2);
    for (let i = 0; i < 22; i++) { let x = R() * S, y = R() * S, a = R() * 6.28; for (let k = 0; k < 90; k++) { a += (R() - 0.5) * 0.45; x += Math.cos(a); y += Math.sin(a); L.blob(x, y, 1.6, 1.6, (i2) => L.tint(i2, 0.4, 0.55, 0.45, 0.75)); } }
    for (let i = 0; i < 260; i++) L.blob(R() * S, R() * S, 1, 1, (i2) => L.mul(i2, 1.6));
  }
];

function groundBase(L, R, amt) { const f = fbm(R, 2, 3), f2 = fbm(R, 12, 3); L.each((i) => (1 - amt / 2 + f[i] * amt) * (0.88 + f2[i] * 0.24)); L.grain(R, 0.18); }
function pebbles(L, R, n) { for (let i = 0; i < n; i++) { const x = R() * S, y = R() * S, r = 1.5 + R() * 3.5, k = R() < 0.5 ? 0.68 : 1.25; L.blob(x, y, r, r * 0.8, (i2, d) => L.mul(i2, k * (1 - d * 0.1))); L.blob(x + r * 0.6, y + r * 0.7, r * 0.8, r * 0.5, (i2) => L.mul(i2, 0.9)); } }
function straw(L, R, n, col, len = 7) { for (let i = 0; i < n; i++) { const x = R() * S, y = R() * S, a = R() * 6.283, l = 4 + R() * len * 1.6, k = 0.85 + R() * 0.3, ox = Math.round(-Math.sin(a)), oy = Math.round(Math.cos(a)); const f = (i2) => L.mul(i2, col[0] * k, col[1] * k, col[2] * k); L.line(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, f); L.line(x + ox, y + oy, x + ox + Math.cos(a) * l * 0.8, y + oy + Math.sin(a) * l * 0.8, f); } }
// irregular patch of litter / moss: a cluster of overlapping blobs
function patches(L, R, n, rad, fn) { for (let i = 0; i < n; i++) { const cx = R() * S, cy = R() * S, k = 3 + Math.floor(R() * 5); for (let j = 0; j < k; j++) { const r = rad * (0.4 + R() * 0.6); L.blob(cx + (R() - 0.5) * rad * 2, cy + (R() - 0.5) * rad * 2, r, r * (0.6 + R() * 0.4), fn); } } }

let _arr = null;
export function surfaceTextures() {
  if (_arr) return _arr;
  const data = new Uint8Array(N * 4 * LAYERS);
  for (let l = 0; l < LAYERS; l++) {
    const L = new Layer(), R = rng(9001 + l * 7919);
    GEN[l](L, R);
    // renormalise so the layer's mean multiplier is 1 (keeps the palette brightness)
    let m = 0; for (let i = 0; i < N; i++) m += L.r[i] + L.g[i] + L.b[i]; m /= N * 3;
    const o = l * N * 4, k = l >= TEX.skin ? 1.5 : 1; // creature layers get extra contrast (small on screen)
    const q = (v) => Math.max(0, Math.min(255, (1 + (v / m - 1) * k) * 127.5));
    for (let i = 0; i < N; i++) { data[o + i * 4] = q(L.r[i]); data[o + i * 4 + 1] = q(L.g[i]); data[o + i * 4 + 2] = q(L.b[i]); data[o + i * 4 + 3] = 255; }
  }
  const t = new THREE.DataArrayTexture(data, S, S, LAYERS);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = 4; t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return (_arr = t);
}

// Patch a Lambert/Phong shader to multiply its colour by the surface layer in attribute aTx.
// Apply it before other patches that replace <begin_vertex> (e.g. limb animation).
export function patchSurface(sh) {
  sh.uniforms.uTexArr = { value: surfaceTextures() };
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aTx; varying vec3 vTx;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTx = aTx;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTx;\n' + TEX_GLSL).replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= surf(vTx);');
}

// GLSL snippet: sample the array as a multiplier
export const TEX_GLSL = 'uniform mediump sampler2DArray uTexArr;\nvec3 surf(vec3 t) { return texture(uTexArr, t).rgb * 2.0; }';
