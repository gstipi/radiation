// Chunk streaming, terrain + prop meshes, static collision grid.
import * as THREE from 'three';
import { RNG, hash2 } from '../core/rng.js';
import { GeoBuilder } from '../render/geo.js';
import { BIOMES } from './biomes.js';
import { PROPS, PROP_SIZE, BIG_PROPS } from './props.js';
import { hexToRgb, mixColor, clamp } from '../core/math.js';

export const CHUNK = 32;
const N = 16; // terrain segments per chunk side
const CELL = 8;

export class World {
  constructor(scene, gen, quality) {
    this.scene = scene; this.gen = gen;
    this.chunks = new Map();
    this.queue = [];
    this.cells = new Map();
    this.loadRadius = quality.chunkRadius ?? 2;
    this.group = new THREE.Group(); scene.add(this.group);
    this.extraBuilders = []; // hooks (POIs etc): fn(chunk, rng, gb, glow, colliders, meta)

    this.terrainMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.propMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.cutU = { uPlayer: { value: new THREE.Vector3() }, uCamDir: { value: new THREE.Vector3(1, 1.15, 1).normalize() }, uCutR: { value: 3.2 } };
    this.propMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.cutU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;\nuniform vec3 uPlayer; uniform vec3 uCamDir; uniform float uCutR;')
        .replace('void main() {', `void main() {
  vec3 rel = vWP - uPlayer;
  float along = dot(rel, uCamDir);
  if (along > 0.6 && vWP.y > 1.1) {
    float perp = length(rel - uCamDir * along);
    float k = smoothstep(uCutR, uCutR * 0.55, perp);
    vec2 fc = floor(mod(gl_FragCoord.xy, 4.0));
    float th = (mod(fc.x * 2.0 + fc.y * 3.0, 4.0) + mod(fc.x + fc.y * 2.0, 2.0) * 0.5) / 4.5;
    if (k * 0.92 > th) discard;
  }`);
    };
  }

  dispose() {
    for (const [k, c] of [...this.chunks]) this.unloadChunk(k, c);
    this.scene.remove(this.group);
  }

  setPlayerPos(x, y, z) { this.cutU.uPlayer.value.set(x, y + 1, z); }

  key(cx, cz) { return cx * 65536 + cz; }

  update(px, pz, budgetMs = 5) {
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK), R = this.loadRadius;
    const want = [];
    for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) {
      const k = this.key(ccx + dx, ccz + dz);
      if (!this.chunks.has(k)) want.push([ccx + dx, ccz + dz, dx * dx + dz * dz]);
    }
    want.sort((a, b) => a[2] - b[2]);
    const t0 = performance.now();
    for (const [cx, cz] of want) {
      this.buildChunk(cx, cz);
      if (performance.now() - t0 > budgetMs) break;
    }
    for (const [k, c] of this.chunks) {
      if (Math.abs(c.cx - ccx) > R + 1 || Math.abs(c.cz - ccz) > R + 1) this.unloadChunk(k, c);
    }
  }
  ensureAround(px, pz) { this.update(px, pz, 1e9); }

  unloadChunk(k, c) {
    for (const m of c.meshes) { this.group.remove(m); m.geometry.dispose(); }
    for (const ck of c.cellKeys) {
      const arr = this.cells.get(ck);
      if (!arr) continue;
      const f = arr.filter((col) => col.chunk !== k);
      if (f.length) this.cells.set(ck, f); else this.cells.delete(ck);
    }
    this.chunks.delete(k);
    if (this.onUnload) this.onUnload(c);
  }

  buildChunk(cx, cz) {
    const gen = this.gen, k = this.key(cx, cz);
    const x0 = cx * CHUNK, z0 = cz * CHUNK, step = CHUNK / N;
    const rng = new RNG(hash2(gen.seed, cx, cz));
    const chunk = { cx, cz, x0, z0, meshes: [], colliders: [], cellKeys: new Set(), hazards: [], pois: [], meta: {} };
    const meta = chunk;

    // --- terrain ---
    const V = N + 1, hs = new Float32Array(V * V), cols = new Array(V * V);
    const b = { a: null, b: null, t: 0 };
    for (let iz = 0; iz < V; iz++) for (let ix = 0; ix < V; ix++) {
      const x = x0 + ix * step, z = z0 + iz * step;
      gen.biomeAt(x, z, b);
      const A = BIOMES[b.a], B = BIOMES[b.b];
      const n = gen.nDetail(x * 0.05, z * 0.05) * 0.5 + 0.5, n2 = gen.nMisc(x * 0.13, z * 0.13);
      let ca = mixColor(hexToRgb(A.ground[0]), hexToRgb(A.ground[1]), n);
      let cb = mixColor(hexToRgb(B.ground[0]), hexToRgb(B.ground[1]), n);
      if (n2 > 0.55) { ca = mixColor(ca, hexToRgb(A.ground2), 0.6); cb = mixColor(cb, hexToRgb(B.ground2), 0.6); }
      let c = mixColor(ca, cb, b.t);
      let h = gen.height(x, z);
      const rd = gen.road(x, z, b.a);
      if (rd > 0) { c = mixColor(c, hexToRgb(A.road), rd * 0.9); h *= 1 - rd * 0.7; }
      const p = gen.pool(x, z, b.a);
      if (p > 0) { c = mixColor(c, hexToRgb(A.pool), p); h -= p * 0.35; }
      hs[iz * V + ix] = h; cols[iz * V + ix] = c;
    }
    const tg = new GeoBuilder(), tri = [];
    for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
      const i00 = iz * V + ix, i10 = i00 + 1, i01 = i00 + V, i11 = i01 + 1;
      const xa = x0 + ix * step, xb = xa + step, za = z0 + iz * step, zb = za + step;
      const flip = (ix + iz) & 1;
      const t1 = flip ? [xa, hs[i00], za, xa, hs[i01], zb, xb, hs[i11], zb] : [xa, hs[i00], za, xa, hs[i01], zb, xb, hs[i10], za];
      const t2 = flip ? [xa, hs[i00], za, xb, hs[i11], zb, xb, hs[i10], za] : [xb, hs[i10], za, xa, hs[i01], zb, xb, hs[i11], zb];
      const c1 = flip ? avg3(cols[i00], cols[i01], cols[i11]) : avg3(cols[i00], cols[i01], cols[i10]);
      const c2 = flip ? avg3(cols[i00], cols[i11], cols[i10]) : avg3(cols[i10], cols[i01], cols[i11]);
      tg.addTris(t1, c1); tg.addTris(t2, c2);
    }
    const terrain = new THREE.Mesh(tg.build(), this.terrainMat);
    terrain.receiveShadow = true;
    terrain.matrixAutoUpdate = false;
    chunk.meshes.push(terrain);

    // --- props ---
    const gb = new GeoBuilder(), glow = new GeoBuilder();
    const placed = [];
    const centerB = gen.biome(x0 + CHUNK / 2, z0 + CHUNK / 2);
    const dens = BIOMES[centerB].density;
    const attempts = Math.round(dens * 1.4);
    const startClear = 14;

    // extra builders (POIs) first so they reserve space
    for (const fn of this.extraBuilders) fn(chunk, rng, gb, glow, chunk.colliders, placed);

    let count = 0;
    for (let i = 0; i < attempts && count < dens; i++) {
      const x = x0 + rng.float(1, CHUNK - 1), z = z0 + rng.float(1, CHUNK - 1);
      if (x * x + z * z < startClear * startClear) continue;
      const bid = gen.biome(x, z), B = BIOMES[bid];
      const rd = gen.road(x, z, bid);
      let type = rng.weighted(Object.keys(B.props), (t) => B.props[t]);
      if (rd > 0.25) { if (rng.chance(0.06)) type = rng.chance(0.85) ? 'car' : 'concrete'; else continue; }
      if (gen.pool(x, z, bid) > 0.15 && type !== 'reed' && type !== 'swampTree') continue;
      const size = PROP_SIZE[type] || 1.2;
      if (BIG_PROPS.has(type) && (gen.road(x + size, z, bid) > 0.2 || gen.road(x - size, z, bid) > 0.2 || gen.road(x, z + size, bid) > 0.2 || gen.road(x, z - size, bid) > 0.2)) continue;
      let ok = true;
      for (const p of placed) { const d = p.s + size; if ((p.x - x) ** 2 + (p.z - z) ** 2 < d * d * 0.8) { ok = false; break; } }
      if (!ok) continue;
      placed.push({ x, z, s: size });
      const y = gen.height(x, z);
      PROPS[type](gb, glow, x, y, z, rng, B, chunk.colliders, chunk);
      count++;
    }
    // ground scatter (no collision)
    for (let i = 0; i < 26; i++) {
      const x = x0 + rng.float(0, CHUNK), z = z0 + rng.float(0, CHUNK);
      const bid = gen.biome(x, z), B = BIOMES[bid];
      if (gen.road(x, z, bid) > 0.4) continue;
      const y = gen.height(x, z);
      if (bid === 'desert' || bid === 'tundra' || bid === 'crater') gb.add('dode', { x, y, z, s: rng.float(0.15, 0.4), ry: rng.float(0, 3) }, B.ground[1], 0.2);
      else gb.add('cone4', { x, y, z, sx: 0.25, sy: rng.float(0.3, 0.6), sz: 0.25, ry: rng.float(0, 3) }, bid === 'jungle' ? 0x3a7a32 : bid === 'swamp' ? 0x4a5a28 : 0x7a7040, 0.25);
    }

    if (!gb.empty()) { const m = new THREE.Mesh(gb.build(), this.propMat); m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; chunk.meshes.push(m); }
    if (!glow.empty()) { const m = new THREE.Mesh(glow.build(), this.glowMat); m.matrixAutoUpdate = false; chunk.meshes.push(m); }
    for (const m of chunk.meshes) this.group.add(m);

    // collision grid
    for (const c of chunk.colliders) {
      c.chunk = k;
      const ex = c.t === 'c' ? c.r : c.hw, ez = c.t === 'c' ? c.r : c.hd;
      const ax = Math.floor((c.x - ex) / CELL), bx = Math.floor((c.x + ex) / CELL), az = Math.floor((c.z - ez) / CELL), bz = Math.floor((c.z + ez) / CELL);
      for (let ix = ax; ix <= bx; ix++) for (let iz = az; iz <= bz; iz++) {
        const ck = (ix + 32768) * 65536 + (iz + 32768);
        let arr = this.cells.get(ck); if (!arr) this.cells.set(ck, (arr = []));
        arr.push(c); chunk.cellKeys.add(ck);
      }
    }
    this.chunks.set(k, chunk);
    if (this.onLoad) this.onLoad(chunk, rng);
    return chunk;
  }

  _cellsAround(x, z, r, fn) {
    const ax = Math.floor((x - r) / CELL), bx = Math.floor((x + r) / CELL), az = Math.floor((z - r) / CELL), bz = Math.floor((z + r) / CELL);
    for (let ix = ax; ix <= bx; ix++) for (let iz = az; iz <= bz; iz++) {
      const arr = this.cells.get((ix + 32768) * 65536 + (iz + 32768));
      if (arr) for (let i = 0; i < arr.length; i++) if (fn(arr[i]) === true) return true;
    }
    return false;
  }

  // Push a circle entity out of static colliders. Returns true if collided.
  resolve(e, r) {
    let hit = false;
    this._cellsAround(e.x, e.z, r, (c) => {
      if (c.t === 'c') {
        const dx = e.x - c.x, dz = e.z - c.z, rr = r + c.r, d2 = dx * dx + dz * dz;
        if (d2 < rr * rr) { const d = Math.sqrt(d2) || 0.001; e.x = c.x + (dx / d) * rr; e.z = c.z + (dz / d) * rr; hit = true; }
      } else {
        const qx = clamp(e.x, c.x - c.hw, c.x + c.hw), qz = clamp(e.z, c.z - c.hd, c.z + c.hd);
        const dx = e.x - qx, dz = e.z - qz, d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          if (d2 > 1e-6) { const d = Math.sqrt(d2); e.x = qx + (dx / d) * r; e.z = qz + (dz / d) * r; }
          else { // center inside box: push out along smallest axis
            const px = c.hw - Math.abs(e.x - c.x), pz = c.hd - Math.abs(e.z - c.z);
            if (px < pz) e.x = c.x + Math.sign(e.x - c.x || 1) * (c.hw + r); else e.z = c.z + Math.sign(e.z - c.z || 1) * (c.hd + r);
          }
          hit = true;
        }
      }
    });
    return hit;
  }

  pointBlocked(x, z, pad = 0) {
    return this._cellsAround(x, z, pad, (c) => {
      if (c.t === 'c') { const dx = x - c.x, dz = z - c.z, rr = c.r + pad; return dx * dx + dz * dz < rr * rr; }
      return Math.abs(x - c.x) < c.hw + pad && Math.abs(z - c.z) < c.hd + pad;
    });
  }

  lineBlocked(x0, z0, x1, z1, step = 0.8) {
    const dx = x1 - x0, dz = z1 - z0, d = Math.hypot(dx, dz), n = Math.ceil(d / step);
    for (let i = 1; i < n; i++) { const t = i / n; if (this.pointBlocked(x0 + dx * t, z0 + dz * t)) return true; }
    return false;
  }

  // Find a free spot near (x,z)
  findFree(x, z, r = 0.6, tries = 20, spread = 3, rng = Math.random) {
    if (!this.pointBlocked(x, z, r)) return { x, z };
    for (let i = 0; i < tries; i++) {
      const a = rng() * Math.PI * 2, d = spread * (0.3 + rng());
      const nx = x + Math.sin(a) * d, nz = z + Math.cos(a) * d;
      if (!this.pointBlocked(nx, nz, r)) return { x: nx, z: nz };
    }
    return null;
  }
  isLoaded(x, z) { return this.chunks.has(this.key(Math.floor(x / CHUNK), Math.floor(z / CHUNK))); }
  chunkAt(x, z) { return this.chunks.get(this.key(Math.floor(x / CHUNK), Math.floor(z / CHUNK))); }

  hazardRad(x, z) {
    let r = 0;
    const c = this.chunkAt(x, z);
    if (!c) return 0;
    for (const h of c.hazards) { const d = Math.hypot(x - h.x, z - h.z); if (d < h.r) r += h.rad * (1 - d / h.r); }
    return r;
  }
}

function avg3(a, b, c) { return [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]; }
