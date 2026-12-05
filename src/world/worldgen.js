// Deterministic world sampling: biomes (warped Voronoi), height, roads, pools, area level.
import { createNoise2D } from 'simplex-noise';
import { mulberry32, hash2 } from '../core/rng.js';
import { BIOMES, BIOME_IDS } from './biomes.js';
import { clamp, smoothstep } from '../core/math.js';

export const CELL = 260;
export const EPICENTER_DIST = 2800;
export const START_SAFE = 40;

export class WorldGen {
  constructor(seed) {
    this.seed = seed >>> 0;
    const r = mulberry32(this.seed);
    this.nWarpX = createNoise2D(r); this.nWarpZ = createNoise2D(r);
    this.nHeight = createNoise2D(r); this.nDetail = createNoise2D(r);
    this.nRoadA = createNoise2D(r); this.nRoadB = createNoise2D(r);
    this.nPool = createNoise2D(r); this.nMisc = createNoise2D(r);
    const ang = r() * Math.PI * 2;
    this.epicenter = { x: Math.sin(ang) * EPICENTER_DIST, z: Math.cos(ang) * EPICENTER_DIST };
    this.epiCell = { ix: Math.floor(this.epicenter.x / CELL), iz: Math.floor(this.epicenter.z / CELL) };
    this.cellCache = new Map();
    this._out = { a: null, b: null, t: 0 };
  }

  cell(ix, iz) {
    const k = ix * 100003 + iz;
    let c = this.cellCache.get(k);
    if (c) return c;
    const h = hash2(this.seed, ix, iz);
    const r = mulberry32(h);
    let cx = (ix + 0.15 + r() * 0.7) * CELL, cz = (iz + 0.15 + r() * 0.7) * CELL;
    let biome;
    if (ix === 0 && iz === 0) { cx = 0; cz = 0; biome = 'suburbs'; }
    else if (ix === this.epiCell.ix && iz === this.epiCell.iz) { cx = this.epicenter.x; cz = this.epicenter.z; biome = 'crater'; }
    else {
      const d = Math.hypot(cx, cz), de = Math.hypot(cx - this.epicenter.x, cz - this.epicenter.z);
      if (de < 430) biome = 'crater';
      else if (Math.abs(ix) <= 1 && Math.abs(iz) <= 1) biome = r() < 0.5 ? 'suburbs' : 'forest';
      else {
        const pool = BIOME_IDS.filter((id) => BIOMES[id].weight > 0 && BIOMES[id].minDist <= d && BIOMES[id].maxDist >= d);
        let total = 0; for (const id of pool) total += BIOMES[id].weight;
        let x = r() * total; biome = pool[0];
        for (const id of pool) { x -= BIOMES[id].weight; if (x <= 0) { biome = id; break; } }
        // rare far-out crater scars
        if (d > 1500 && r() < 0.05) biome = 'crater';
      }
    }
    c = { x: cx, z: cz, biome };
    if (this.cellCache.size > 4000) this.cellCache.clear();
    this.cellCache.set(k, c);
    return c;
  }

  // Returns {a, b, t}: dominant biome a, neighbor b, blend t in [0, 0.5]
  biomeAt(x, z, out = this._out) {
    const wx = x + this.nWarpX(x * 0.004, z * 0.004) * 70 + this.nWarpX(x * 0.02, z * 0.02) * 8;
    const wz = z + this.nWarpZ(x * 0.004, z * 0.004) * 70 + this.nWarpZ(x * 0.02, z * 0.02) * 8;
    const ix = Math.floor(wx / CELL), iz = Math.floor(wz / CELL);
    let d1 = Infinity, d2 = Infinity, c1 = null, c2 = null;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const c = this.cell(ix + dx, iz + dz);
      const d = Math.hypot(wx - c.x, wz - c.z);
      if (d < d1) { d2 = d1; c2 = c1; d1 = d; c1 = c; } else if (d < d2) { d2 = d; c2 = c; }
    }
    out.a = c1.biome; out.b = c2.biome;
    out.t = c1.biome === c2.biome ? 0 : 0.5 * (1 - smoothstep(0, 22, d2 - d1));
    return out;
  }
  biome(x, z) { return this.biomeAt(x, z).a; }

  // Road mask 0..1 (1 = center of road)
  road(x, z, biomeId) {
    const ra = Math.abs(this.nRoadA(x * 0.0032, z * 0.0032));
    const rb = Math.abs(this.nRoadB(x * 0.0021 + 50, z * 0.0021));
    let m = Math.max(1 - smoothstep(0.012, 0.024, ra), 1 - smoothstep(0.01, 0.02, rb));
    if (biomeId && BIOMES[biomeId].grid) {
      const gx = Math.abs(((x % 56) + 56) % 56 - 28), gz = Math.abs(((z % 56) + 56) % 56 - 28);
      const g = Math.max(smoothstep(24.5, 26, gx), smoothstep(24.5, 26, gz));
      m = Math.max(m, g);
    }
    return m;
  }

  pool(x, z, biomeId) {
    if (!BIOMES[biomeId].pools) return 0;
    const n = this.nPool(x * 0.03, z * 0.03) + this.nDetail(x * 0.09, z * 0.09) * 0.25;
    return smoothstep(0.45, 0.6, n);
  }

  height(x, z) {
    const b = this.biomeAt(x, z);
    const amp = BIOMES[b.a].heightAmp * (1 - b.t) + BIOMES[b.b].heightAmp * b.t;
    let h = this.nHeight(x * 0.018, z * 0.018) * amp + this.nDetail(x * 0.08, z * 0.08) * 0.12 * amp;
    const dc = Math.hypot(x, z);
    if (dc < 30) h *= dc / 30;
    return h;
  }

  areaLevel(x, z) {
    const d = Math.hypot(x, z);
    return Math.max(1, Math.floor(1 + d / 95));
  }
  distFromStart(x, z) { return Math.hypot(x, z); }
  distToEpicenter(x, z) { return Math.hypot(x - this.epicenter.x, z - this.epicenter.z); }

  // radiation intensity (rads/sec) at a spot; pools and crater are hot.
  radAt(x, z) {
    const b = this.biomeAt(x, z);
    let r = BIOMES[b.a].rad * (1 - b.t) + BIOMES[b.b].rad * b.t;
    r *= 0.6 + 0.8 * clamp(this.nMisc(x * 0.01, z * 0.01) * 0.5 + 0.5, 0, 1);
    const p = this.pool(x, z, b.a);
    if (p > 0.3) r += 6 * p;
    const de = this.distToEpicenter(x, z);
    if (de < 600) r += (1 - de / 600) * 4;
    return r;
  }
}
