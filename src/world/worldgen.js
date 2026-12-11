// Deterministic world sampling: biomes (warped Voronoi), height, roads, pools, area level.
import { createNoise2D } from 'simplex-noise';
import { mulberry32, hash2 } from '../core/rng.js';
import { BIOMES, BIOME_IDS } from './biomes.js';
import { clamp, smoothstep } from '../core/math.js';

export const CELL = 260;
export const EPICENTER_DIST = 2800;
export const START_SAFE = 40;

export const EXPEDITION_DIST = 900;

export class WorldGen {
  // opts.epiDist: distance to the Epicenter (expeditions are shorter). Progression rules work on
  // prog() = distance from start scaled to the full run (span), so a 900 m expedition ramps up 3x faster.
  constructor(seed, opts = {}) {
    this.seed = seed >>> 0;
    this.epiDist = opts.epiDist || EPICENTER_DIST; this.span = EPICENTER_DIST / this.epiDist;
    this.levelCap = Infinity; // expeditions also cap danger by elapsed time (set by the game)
    const r = mulberry32(this.seed);
    this.nWarpX = createNoise2D(r); this.nWarpZ = createNoise2D(r);
    this.nHeight = createNoise2D(r); this.nDetail = createNoise2D(r);
    this.nRoadA = createNoise2D(r); this.nRoadB = createNoise2D(r);
    this.nPool = createNoise2D(r); this.nMisc = createNoise2D(r);
    const ang = r() * Math.PI * 2;
    this.epicenter = { x: Math.sin(ang) * this.epiDist, z: Math.cos(ang) * this.epiDist };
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
      const d = Math.hypot(cx, cz) * this.span, de = Math.hypot(cx - this.epicenter.x, cz - this.epicenter.z) * this.span;
      if (de < 430) biome = 'crater';
      else if (Math.abs(ix) <= 1 && Math.abs(iz) <= 1 && (this.span < 1.5 || (ix === 0 && iz === 0))) biome = r() < 0.5 ? 'suburbs' : 'forest';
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

  // Road fields: signed normalised distance (|v| = 1 at the carriageway edge) to each road network —
  // a: country roads, b: highways, gx/gz: city street grid lines along z / along x (99 outside cities).
  // Tangents (ta*, tb*) are given where the road is near. Shading picks the nearest field per pixel,
  // which keeps intersections clean.
  roadFields(x, z, city, out = this._rf || (this._rf = {})) {
    const fa = 0.0032, fb = 0.0021, wa = 0.021, wb = 0.019, e = 0.6;
    const na = this.nRoadA(x * fa, z * fa), nb = this.nRoadB(x * fb + 50, z * fb);
    out.a = na / wa; out.b = nb / wb; out.tax = 1; out.taz = 0; out.tbx = 1; out.tbz = 0;
    if (Math.abs(out.a) < 1.8) { const gx = this.nRoadA((x + e) * fa, z * fa) - this.nRoadA((x - e) * fa, z * fa), gz = this.nRoadA(x * fa, (z + e) * fa) - this.nRoadA(x * fa, (z - e) * fa), l = Math.hypot(gx, gz) || 1; out.tax = -gz / l; out.taz = gx / l; }
    if (Math.abs(out.b) < 1.8) { const gx = this.nRoadB((x + e) * fb + 50, z * fb) - this.nRoadB((x - e) * fb + 50, z * fb), gz = this.nRoadB(x * fb + 50, (z + e) * fb) - this.nRoadB(x * fb + 50, (z - e) * fb), l = Math.hypot(gx, gz) || 1; out.tbx = -gz / l; out.tbz = gx / l; }
    if (city) { const mx = ((x % 56) + 56) % 56, mz = ((z % 56) + 56) % 56; out.gx = (mx <= 28 ? mx : mx - 56) / 3.5; out.gz = (mz <= 28 ? mz : mz - 56) / 3.5; }
    else { out.gx = 99; out.gz = 99; }
    return out;
  }
  // Nearest-road summary: d (unsigned), kind 0 country / 1 highway / 2 city, cross near junctions
  roadInfo(x, z, city, out = this._ro || (this._ro = {})) {
    const f = this.roadFields(x, z, city), da = Math.abs(f.a), db = Math.abs(f.b), dg = Math.min(Math.abs(f.gx), Math.abs(f.gz));
    out.d = da; out.kind = 0;
    if (db < out.d) { out.d = db; out.kind = 1; }
    if (dg < out.d) { out.d = dg; out.kind = 2; }
    out.cross = (da < 1.3) + (db < 1.3) + (Math.abs(f.gx) < 1.45) + (Math.abs(f.gz) < 1.45) >= 2 ? 1 : 0;
    return out;
  }

  // Road mask 0..1 (1 = on the carriageway) — used for prop placement, terrain flattening and the minimap
  road(x, z, biomeId) {
    const r = this.roadInfo(x, z, !!(biomeId && BIOMES[biomeId].grid));
    return 1 - smoothstep(0.75, r.kind === 2 ? 1.4 : 1.05, r.d);
  }

  // Signed pool field: 0 at the shoreline, > 0 inside the liquid (about 0.15 = deepest), negative
  // outside, -1 where no pools can form. Fades out toward biomes without pools and keeps clear of roads.
  poolN(x, z) {
    const b = this.biomeAt(x, z, this._pb || (this._pb = {}));
    const pa = BIOMES[b.a].pools ? 1 - b.t : 0, pb = BIOMES[b.b].pools ? b.t : 0, w = pa + pb;
    if (w <= 0) return -1;
    let n = this.nPool(x * 0.03, z * 0.03) + this.nDetail(x * 0.09, z * 0.09) * 0.25 - 0.47 - (1 - w) * 0.6;
    // roads are banks: the field is capped so the shore stays clear of the carriageway and shoulder
    if (n > -0.12) { const ri = this.roadInfo(x, z, false); n = Math.min(n, (ri.d - 1.7) * 0.12); }
    return n;
  }
  // 0..1 pool mask used for gameplay (radiation, placement, minimap); the biome argument is ignored
  pool(x, z) { const n = this.poolN(x, z); return n <= -0.02 ? 0 : smoothstep(-0.02, 0.12, n); }

  height(x, z) {
    const b = this.biomeAt(x, z);
    const amp = BIOMES[b.a].heightAmp * (1 - b.t) + BIOMES[b.b].heightAmp * b.t;
    let h = this.nHeight(x * 0.018, z * 0.018) * amp + this.nDetail(x * 0.08, z * 0.08) * 0.12 * amp;
    const dc = Math.hypot(x, z);
    if (dc < 30) h *= dc / 30;
    return h;
  }

  prog(x, z) { return Math.hypot(x, z) * this.span; } // distance as if on the full run
  progEpi(x, z) { return this.distToEpicenter(x, z) * this.span; }
  areaLevel(x, z) {
    const d = this.prog(x, z);
    return Math.max(1, Math.min(this.levelCap, Math.floor(1 + d / 95)));
  }
  distFromStart(x, z) { return Math.hypot(x, z); }
  distToEpicenter(x, z) { return Math.hypot(x - this.epicenter.x, z - this.epicenter.z); }

  // radiation intensity (rads/sec) at a spot; pools and crater are hot.
  radAt(x, z) {
    const b = this.biomeAt(x, z);
    let r = BIOMES[b.a].rad * (1 - b.t) + BIOMES[b.b].rad * b.t;
    r *= 0.6 + 0.8 * clamp(this.nMisc(x * 0.01, z * 0.01) * 0.5 + 0.5, 0, 1);
    const p = this.pool(x, z);
    if (p > 0.3) r += 6 * p;
    const de = this.distToEpicenter(x, z);
    if (de * this.span < 600) r += (1 - de * this.span / 600) * 4;
    return r;
  }
}
