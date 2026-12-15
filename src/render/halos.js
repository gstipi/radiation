// Light halos: additive glow sprites (FX.glow, one draw call for all) on things that emit light:
// the world's glow geometry (lamps, fires, crystals, vault strips), toxic pool hotspots and enemy eyes.
// A cheap stand-in for bloom: stronger at night and in vaults, faint in daylight.

// ground: a pool of light lying on the ground under a lamp (FX.groundGlow, a flat disc: a billboard down there gets cut off by the terrain)
export const HALO = { light: 0, pool: 1, fire: 2, ground: 3 };

// raw GeoBuilder halos [x, y, z, color, scale]* (a negative scale marks a ground pool) -> merged list [x, y, z, color, size, kind, phase]*
export function mergeHalos(raw, cap = 24, kind = null) {
  const out = [];
  for (let i = 0; i < raw.length && out.length < cap * 7; i += 5) {
    const x = raw[i], y = raw[i + 1], z = raw[i + 2], c = raw[i + 3], s = Math.abs(raw[i + 4]), ground = raw[i + 4] < 0;
    let dup = false;
    for (let j = 0; j < out.length; j += 7) if ((out[j + 5] === HALO.ground) === ground && Math.abs(out[j] - x) < 1.2 && Math.abs(out[j + 2] - z) < 1.2 && Math.abs(out[j + 1] - y) < 1.5) { out[j + 4] = Math.max(out[j + 4], s); dup = true; break; }
    if (dup) continue;
    const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
    const k = ground ? HALO.ground : kind ?? (r > 200 && g < 150 && b < 90 ? HALO.fire : HALO.light);
    out.push(x, y, z, c, s, k, (x * 12.9898 + z * 78.233) % 6.283);
  }
  return out;
}

// push the halos within `range` of (px, pz); dark = 0 (day) .. 1 (night / vault)
export function pushHalos(fx, list, px, pz, dark, t, range = 34) {
  const r2 = range * range;
  for (let i = 0; i < list.length; i += 7) {
    const x = list[i], z = list[i + 2], dx = x - px, dz = z - pz;
    if (dx * dx + dz * dz > r2) continue;
    const k = list[i + 5], ph = list[i + 6];
    let size, a;
    if (k === HALO.ground) { fx.groundGlow(x, list[i + 1], z, list[i + 4] * 3, list[i + 3], 0.06 + 0.5 * dark); continue; }
    if (k === HALO.pool) { size = list[i + 4]; a = (0.08 + 0.3 * dark) * (0.85 + 0.15 * Math.sin(t * 1.3 + ph)); }
    else if (k === HALO.fire) { size = Math.min(4, 1.2 + list[i + 4] * 1.8); a = (0.3 + 0.45 * dark) * (0.78 + 0.22 * Math.sin(t * 17 + ph) * Math.sin(t * 7.3 + ph * 2)); }
    else { size = Math.min(3.4, 0.6 + list[i + 4] * 1.5); a = 0.1 + 0.5 * dark; }
    fx.glow(x, list[i + 1], z, size * (1 + 0.25 * dark), list[i + 3], a);
  }
}
