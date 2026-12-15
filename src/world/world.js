// Chunk streaming, terrain + prop meshes, static collision grid.
import * as THREE from 'three';
import { RNG, hash2 } from '../core/rng.js';
import { GeoBuilder } from '../render/geo.js';
import { BIOMES } from './biomes.js';
import { PROPS, PROP_SIZE, BIG_PROPS, ROADSIDE, texLayer } from './props.js';
import { TEX, TEX_GLSL, surfaceTextures } from '../render/textures.js';
import { hexToRgb, mixColor, clamp, smoothstep } from '../core/math.js';
import { mergeHalos, pushHalos, HALO } from '../render/halos.js';

export const CHUNK = 32;
const N = 16; // terrain segments per chunk side
const CELL = 8;
// ground surface texture per biome (layers of the surface texture array)
const GROUND_TEX = { suburbs: TEX.gDirt, forest: TEX.gForest, city: TEX.gSlab, swamp: TEX.gMud, desert: TEX.gSand, industrial: TEX.gSlab, tundra: TEX.gSnow, jungle: TEX.gJungle, crater: TEX.gAsh, bunker: TEX.gSlab };

export class World {
  constructor(scene, gen, quality) {
    this.scene = scene; this.gen = gen;
    this.chunks = new Map();
    this.queue = [];
    this.cells = new Map();
    this.loadRadius = quality.chunkRadius ?? 2;
    this.group = new THREE.Group(); scene.add(this.group);
    this.extraBuilders = []; // hooks (POIs etc): fn(chunk, rng, gb, glow, colliders, meta)

    // terrain: two biome ground layers per triangle (aTx = u, v, layer A; aTw = layer B, weight of B)
    const surf = surfaceTextures();
    this.terrainMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.terrainMat.color.setScalar(0.97);
    this.terrainMat.onBeforeCompile = (sh) => {
      sh.uniforms.uTexArr = { value: surf };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aTx; attribute vec2 aTw; varying vec3 vTx; varying vec2 vTw;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTx = aTx; vTw = aTw;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTx; varying vec2 vTw;\n' + TEX_GLSL)
        .replace('#include <color_fragment>', '#include <color_fragment>\n  vec3 gA = surf(vTx); diffuseColor.rgb *= vTw.y > 0.003 ? mix(gA, surf(vec3(vTx.xy, vTw.x)), vTw.y) : gA;');
    };
    this.roadMat = roadMaterial(detailTexture(), blotchTexture());
    this.liquidU = { uTime: { value: 0 } };
    this.liquidMat = poolMaterial(this.liquidU);
    this.propMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.scatterMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.cutU = { uPlayer: { value: new THREE.Vector3() }, uCamDir: { value: new THREE.Vector3(1, 1.15, 1).normalize() }, uCutR: { value: 3.2 } };
    const cutout = (sh) => {
      Object.assign(sh.uniforms, this.cutU);
      // surface textures (aTx from GeoBuilder: u, v, layer)
      sh.uniforms.uTexArr = { value: surf };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aTx; varying vec3 vTx;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTx = aTx;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTx;\n' + TEX_GLSL).replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= surf(vTx);');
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
    this.propMat.onBeforeCompile = cutout;
    this.scatterMat.onBeforeCompile = cutout; // building details live in the scatter mesh too
  }

  dispose() {
    this.job = null;
    for (const [k, c] of [...this.chunks]) this.unloadChunk(k, c);
    this.scene.remove(this.group);
  }

  setPlayerPos(x, y, z) { this.cutU.uPlayer.value.set(x, y + 1, z); }

  key(cx, cz) { return cx * 65536 + cz; }

  // Chunks are built as resumable jobs (chunkSteps yields every few milliseconds of work), so one chunk
  // never takes a whole frame: a mid-range phone spends 30-60 ms per chunk, which was a visible hitch.
  // Chunks are wanted two rings out, so a job has many frames to finish before the player sees it;
  // the player's own ring is still built synchronously if it is ever missing (teleports, very fast travel).
  update(px, pz, budgetMs = 3) {
    const ccx = Math.floor(px / CHUNK), ccz = Math.floor(pz / CHUNK), R = this.loadRadius;
    const want = [];
    for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) {
      const k = this.key(ccx + dx, ccz + dz);
      if (!this.chunks.has(k)) want.push([ccx + dx, ccz + dz, dx * dx + dz * dz, k]);
    }
    want.sort((a, b) => a[2] - b[2]);
    for (const w of want) if (w[2] <= 2) this.buildChunk(w[0], w[1]); // immediate ring: must exist now
    const t0 = performance.now();
    this.sliceEnd = t0 + budgetMs;
    while (performance.now() - t0 < budgetMs) {
      if (!this.job) {
        const w = want.find((q) => !this.chunks.has(q[3]));
        if (!w) break;
        this.job = { k: w[3], it: this.chunkSteps(w[0], w[1]) };
      }
      if (this.job.it.next().done) this.job = null;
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

  // Build a chunk right now (drains an in-progress job for the same chunk instead of starting over).
  buildChunk(cx, cz) {
    const k = this.key(cx, cz);
    if (this.chunks.has(k)) return this.chunks.get(k);
    let it;
    if (this.job && this.job.k === k) { it = this.job.it; this.job = null; } else it = this.chunkSteps(cx, cz);
    const prevEnd = this.sliceEnd; this.sliceEnd = Infinity; // synchronous: never pause
    let r; do r = it.next(); while (!r.done);
    this.sliceEnd = prevEnd;
    return r.value;
  }
  sliceOver() { return performance.now() > this.sliceEnd; }

  *chunkSteps(cx, cz) {
    const gen = this.gen, k = this.key(cx, cz);
    const x0 = cx * CHUNK, z0 = cz * CHUNK, step = CHUNK / N;
    const rng = new RNG(hash2(gen.seed, cx, cz));
    const chunk = { cx, cz, x0, z0, meshes: [], colliders: [], cellKeys: new Set(), hazards: [], pois: [], meta: {} };
    const meta = chunk;

    // --- terrain ---
    const V = N + 1, hs = new Float32Array(V * V), cols = new Array(V * V), pools = new Float32Array(V * V), vb = new Array(V * V);
    const gla = new Uint8Array(V * V), glb = new Uint8Array(V * V), glt = new Float32Array(V * V);
    let roadNear = false, poolAny = false;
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
      const ri = gen.roadInfo(x, z, !!A.grid);
      if (ri.d < 1.9) roadNear = true;
      const rd = 1 - smoothstep(0.7, ri.kind === 2 ? 1.6 : 1.25, ri.d); // gravel bed under the road surface
      if (rd > 0) { c = mixColor(c, mixColor(c, hexToRgb(A.road), 0.5), rd * 0.55); h *= 1 - rd * 0.7; }
      vb[iz * V + ix] = b.a;
      gla[iz * V + ix] = GROUND_TEX[b.a] ?? TEX.gDirt; glb[iz * V + ix] = GROUND_TEX[b.b] ?? TEX.gDirt; glt[iz * V + ix] = b.t;
      const pn = gen.poolN(x, z);
      if (pn > -0.1) { // basin: dark mud under the liquid (the pool shader draws the soft wet rim), dug in
        const wet = smoothstep(-0.04, 0.03, pn), dep = smoothstep(-0.01, 0.13, pn);
        c = mixColor(c, [0.09, 0.085, 0.06], wet * 0.6); h -= dep * 0.7 + wet * 0.05; poolAny = true;
      }
      hs[iz * V + ix] = h; cols[iz * V + ix] = c; pools[iz * V + ix] = pn;
      if (ix === V - 1 && this.sliceOver()) yield;
    }
    const tg = new GeoBuilder();
    const txA = [], twA = [], wsum = new Float32Array(16);
    // ground layers for one triangle: the two layers with the most weight over its corners,
    // then each corner's share of the second one (same pair on both sides of an edge => seamless)
    const groundTri = (ia, ib, ic, px) => {
      wsum.fill(0);
      for (const i of [ia, ib, ic]) { wsum[gla[i]] += 1 - glt[i]; wsum[glb[i]] += glt[i]; }
      let A = 0, B = -1;
      for (let l = 1; l < 16; l++) if (wsum[l] > wsum[A]) A = l;
      for (let l = 0; l < 16; l++) if (l !== A && wsum[l] > 0 && (B < 0 || wsum[l] > wsum[B])) B = l;
      if (B < 0) B = A;
      if (B < A) { const t = A; A = B; B = t; }
      let k = 0;
      for (const i of [ia, ib, ic]) {
        const wa = (gla[i] === A ? 1 - glt[i] : 0) + (glb[i] === A ? glt[i] : 0), wb = (gla[i] === B ? 1 - glt[i] : 0) + (glb[i] === B ? glt[i] : 0);
        txA.push((px[k * 3] - x0) * 0.25, (px[k * 3 + 2] - z0) * 0.25, A); twA.push(B, A === B || wa + wb <= 0 ? 0 : wb / (wa + wb)); k++;
      }
    };
    for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
      const i00 = iz * V + ix, i10 = i00 + 1, i01 = i00 + V, i11 = i01 + 1;
      const xa = x0 + ix * step, xb = xa + step, za = z0 + iz * step, zb = za + step;
      const flip = (ix + iz) & 1;
      const t1 = flip ? [xa, hs[i00], za, xa, hs[i01], zb, xb, hs[i11], zb] : [xa, hs[i00], za, xa, hs[i01], zb, xb, hs[i10], za];
      const t2 = flip ? [xa, hs[i00], za, xb, hs[i11], zb, xb, hs[i10], za] : [xb, hs[i10], za, xa, hs[i01], zb, xb, hs[i11], zb];
      const c1 = flip ? avg3(cols[i00], cols[i01], cols[i11]) : avg3(cols[i00], cols[i01], cols[i10]);
      const c2 = flip ? avg3(cols[i00], cols[i11], cols[i10]) : avg3(cols[i10], cols[i01], cols[i11]);
      tg.addTris(t1, c1); tg.addTris(t2, c2);
      if (flip) { groundTri(i00, i01, i11, t1); groundTri(i00, i11, i10, t2); } else { groundTri(i00, i01, i10, t1); groundTri(i10, i01, i11, t2); }
    }
    // --- road surface: 1 m grid laid exactly on the terrain facets, shaded per pixel ---
    if (this.sliceOver()) yield;
    if (roadNear) { const rm = yield* this.buildRoads(x0, z0, hs, vb, V, step); if (rm) chunk.meshes.push(rm); }
    const tgeo = tg.build();
    tgeo.setAttribute('aTx', new THREE.Float32BufferAttribute(txA, 3)); tgeo.setAttribute('aTw', new THREE.Float32BufferAttribute(twA, 2));
    const terrain = new THREE.Mesh(tgeo, this.terrainMat);
    terrain.receiveShadow = true;
    terrain.matrixAutoUpdate = false;
    chunk.meshes.push(terrain);
    // --- toxic pools: 1 m overlay carrying the signed shoreline field, shaded per pixel ---
    const poolSpots = [];
    if (poolAny) { const pm = yield* this.buildPools(x0, z0, hs, V, step, poolSpots); if (pm) chunk.meshes.push(pm); }
    if (this.sliceOver()) yield;

    // --- props ---
    const gb = new GeoBuilder({ aoBase: 0, aoH: 1.6, aoMin: 0.58, tex: true, texOf: texLayer }), glow = new GeoBuilder();
    glow.halos = []; glow.haloAll = true; // every glowing piece also gets a light halo
    const placed = [];
    const centerB = gen.biome(x0 + CHUNK / 2, z0 + CHUNK / 2);
    const dens = BIOMES[centerB].density;
    const attempts = Math.round(dens * 1.4);
    const startClear = 14;

    // small non-shadow details (frames, furniture, litter) go to the scatter builder via gb.detail
    const sg = new GeoBuilder({ aoBase: 0, aoH: 0.5, aoMin: 0.5, tex: true, texOf: texLayer });
    gb.detail = sg;
    // extra builders (POIs) first so they reserve space
    for (const fn of this.extraBuilders) fn(chunk, rng, gb, glow, chunk.colliders, placed);
    if (this.sliceOver()) yield;

    // street furniture along roads (guardrails, poles, signs, lamps, hydrants, junction lights, wrecks)
    if (roadNear) yield* this.dressRoads(chunk, rng, gb, sg, glow, placed, hs, V, step);

    let count = 0;
    for (let i = 0; i < attempts && count < dens; i++) {
      const x = x0 + rng.float(1, CHUNK - 1), z = z0 + rng.float(1, CHUNK - 1);
      if (x * x + z * z < startClear * startClear) continue;
      const bid = gen.biome(x, z), B = BIOMES[bid];
      const rd = gen.road(x, z, bid);
      let type = rng.weighted(Object.keys(B.props), (t) => B.props[t]);
      if (rd > 0.25) { if (rng.chance(0.06)) type = rng.chance(0.85) ? 'car' : 'concrete'; else continue; }
      if (gen.poolN(x, z) > (type === 'reed' || type === 'swampTree' ? 0.03 : -0.03)) continue;
      const size = PROP_SIZE[type] || 1.2;
      if (BIG_PROPS.has(type) && (gen.road(x + size, z, bid) > 0.2 || gen.road(x - size, z, bid) > 0.2 || gen.road(x, z + size, bid) > 0.2 || gen.road(x, z - size, bid) > 0.2)) continue;
      let ok = true;
      for (const p of placed) { const d = p.s + size; if ((p.x - x) ** 2 + (p.z - z) ** 2 < d * d * 0.8) { ok = false; break; } }
      if (!ok) continue;
      placed.push({ x, z, s: size });
      const y = facetHeight(hs, V, step, x - x0, z - z0);
      gb.aoBase = y - 0.1; sg.aoBase = y - 0.05;
      PROPS[type](gb, glow, x, y, z, rng, B, chunk.colliders, chunk);
      count++;
      if (this.sliceOver()) yield;
    }
    // ground scatter (no collision): grass tufts, pebbles, debris
    for (let i = 0; i < 70; i++) {
      const x = x0 + rng.float(0, CHUNK), z = z0 + rng.float(0, CHUNK);
      const bid = gen.biome(x, z), B = BIOMES[bid];
      const onRoad = gen.road(x, z, bid);
      if ((i & 15) === 15 && this.sliceOver()) yield;
      if ((onRoad > 0.4 && !rng.chance(0.18)) || gen.poolN(x, z) > -0.02) continue;
      const y = facetHeight(hs, V, step, x - x0, z - z0);
      sg.aoBase = y - 0.05;
      const roll = rng.next();
      if (bid === 'desert' || bid === 'crater' || roll < 0.25) {
        sg.add('dode', { x, y, z, s: rng.float(0.1, 0.32), sy: rng.float(0.08, 0.2), ry: rng.float(0, 3) }, B.ground[1], 0.25); // pebble
      } else if ((bid === 'city' || bid === 'industrial' || bid === 'suburbs') && roll < 0.35) {
        sg.add(rng.chance(0.5) ? 'box' : 'cyl6', { x, y: y + 0.04, z, sx: rng.float(0.1, 0.5), sy: 0.06, sz: rng.float(0.1, 0.3), ry: rng.float(0, 3) }, rng.pick([0x6a6662, 0x5a4a3a, 0x7a3a2a, 0x4a4a4a]), 0.2); // debris
      } else {
        const gc = bid === 'jungle' ? 0x3a7a32 : bid === 'swamp' ? 0x5a6a2a : bid === 'tundra' ? 0x9aa098 : bid === 'forest' ? 0x6a6838 : 0x8a7a48;
        const n = rng.int(3, 6), hh = rng.float(0.25, 0.6) * (bid === 'jungle' ? 1.6 : 1);
        for (let k = 0; k < n; k++) sg.add('blade', { x: x + rng.float(-0.12, 0.12), y, z: z + rng.float(-0.12, 0.12), sx: 0.07, sy: hh * rng.float(0.6, 1.2), ry: rng.float(0, 6.28), rx: rng.float(-0.35, 0.35), rz: rng.float(-0.35, 0.35) }, gc, 0.25);
      }
    }
    if (this.sliceOver()) yield;
    if (!gb.empty()) { const m = new THREE.Mesh(gb.build(), this.propMat); m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; chunk.meshes.push(m); }
    if (this.sliceOver()) yield;
    if (!sg.empty()) { const m = new THREE.Mesh(sg.build(), this.scatterMat); m.receiveShadow = true; m.matrixAutoUpdate = false; chunk.meshes.push(m); }
    if (this.sliceOver()) yield;
    if (!glow.empty()) { const m = new THREE.Mesh(glow.build(), this.glowMat); m.matrixAutoUpdate = false; chunk.meshes.push(m); }
    chunk.halos = mergeHalos(glow.halos, 24).concat(mergeHalos(poolSpots, 4, HALO.pool));
    // ground light pools lie flat just above the highest terrain under them, so no slope cuts into the disc
    for (let i = 0; i < chunk.halos.length; i += 7) if (chunk.halos[i + 5] === HALO.ground) {
      const hx = chunk.halos[i], hz = chunk.halos[i + 2], r = chunk.halos[i + 4] * 1.1; let h = this.gen.height(hx, hz);
      for (let k = 0; k < 8; k++) h = Math.max(h, this.gen.height(hx + Math.sin(k * 0.785) * r, hz + Math.cos(k * 0.785) * r));
      chunk.halos[i + 1] = h + 0.04;
    }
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

  *buildRoads(x0, z0, hs, vb, V, step) {
    const gen = this.gen, R = 32, S = R + 1, N4 = S * S;
    const F = new Float32Array(N4 * 4), TT = new Float32Array(N4 * 4), Hh = new Float32Array(N4), DM = new Float32Array(N4), CT = new Uint8Array(N4), tint = new Float32Array(N4 * 3);
    const c = new THREE.Color();
    // exact terrain facet height (matches the triangulation used for the terrain mesh)
    const facetH = (lx, lz) => facetHeight(hs, V, step, lx, lz);
    let any = false;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      if (i === 0 && j > 0 && this.sliceOver()) yield;
      const k = j * S + i, B = BIOMES[vb[Math.min(V - 1, Math.round(j / 2)) * V + Math.min(V - 1, Math.round(i / 2))]];
      const f = gen.roadFields(x0 + i, z0 + j, !!B.grid);
      F[k * 4] = f.a; F[k * 4 + 1] = f.b; F[k * 4 + 2] = f.gx; F[k * 4 + 3] = f.gz;
      TT[k * 4] = f.tax; TT[k * 4 + 1] = f.taz; TT[k * 4 + 2] = f.tbx; TT[k * 4 + 3] = f.tbz;
      const dRoad = Math.min(Math.abs(f.a), Math.abs(f.b)), dCity = Math.min(Math.abs(f.gx), Math.abs(f.gz));
      DM[k] = Math.min(dRoad, dCity / 1.42); CT[k] = dCity < 1.6 ? 1 : 0; // normalised so 1 = outer edge of whatever is drawn
      Hh[k] = facetH(i, j);
      c.setHex(B.ground[0]); tint[k * 3] = c.r; tint[k * 3 + 1] = c.g; tint[k * 3 + 2] = c.b;
      if (DM[k] < 1.1) any = true;
    }
    if (!any) return null;
    const pos = [], nrm = [], fld = [], tan = [], tn = [];
    const lift = 0.035;
    const push = (i, j) => { const k = j * S + i; pos.push(x0 + i, Hh[k] + lift, z0 + j); for (let q = 0; q < 4; q++) { fld.push(F[k * 4 + q]); tan.push(TT[k * 4 + q]); } tn.push(tint[k * 3], tint[k * 3 + 1], tint[k * 3 + 2]); };
    const tri = (a, b, d) => { // flat facet normal per triangle
      const ha = Hh[a[1] * S + a[0]], hb = Hh[b[1] * S + b[0]], hc = Hh[d[1] * S + d[0]];
      const ux = b[0] - a[0], uy = hb - ha, uz = b[1] - a[1], vx = d[0] - a[0], vy = hc - ha, vz = d[1] - a[1];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
      push(a[0], a[1]); push(b[0], b[1]); push(d[0], d[1]); for (let q = 0; q < 3; q++) nrm.push(nx / l, ny / l, nz / l);
    };
    for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) {
      const k = j * S + i;
      if (Math.min(DM[k], DM[k + 1], DM[k + S], DM[k + S + 1]) > 1.06) continue;
      // split each 1 m cell along the same diagonal as the 2 m terrain facet it sits in
      const flip = ((i >> 1) + (j >> 1)) & 1, li = i & 1, lj = j & 1;
      if (flip ? li === lj : li !== lj) { tri([i, j], [i, j + 1], [i + 1, j + 1]); tri([i, j], [i + 1, j + 1], [i + 1, j]); }
      else { tri([i, j], [i, j + 1], [i + 1, j]); tri([i + 1, j], [i, j + 1], [i + 1, j + 1]); }
    }
    if (!pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute('aF', new THREE.Float32BufferAttribute(fld, 4));
    g.setAttribute('aT', new THREE.Float32BufferAttribute(tan, 4));
    g.setAttribute('aTint', new THREE.Float32BufferAttribute(tn, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.roadMat);
    // ground overlays draw first among transparent objects, so decals, shadows, beams and sprites layer on top
    m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = -2;
    return m;
  }

  // Street furniture. Country roads and highways: a 2 m scan of each road field projects samples onto
  // the road edge (metres = field / gradient), then keeps the ones far enough apart per item kind.
  // City streets lie on a fixed 56 m grid, so their sidewalks and corners are walked directly.
  *dressRoads(chunk, rng, gb, sg, glow, placed, hs, V, step) {
    const gen = this.gen, x0 = chunk.x0, z0 = chunk.z0, col = chunk.colliders, B0 = BIOMES[gen.biome(x0 + CHUNK / 2, z0 + CHUNK / 2)];
    if (!B0.density) return;
    const items = [], e = 0.6;
    const keep = (kind, x, z, minD) => {
      if (x < x0 + 0.3 || z < z0 + 0.3 || x > x0 + CHUNK - 0.3 || z > z0 + CHUNK - 0.3 || x * x + z * z < 196) return false;
      for (const it of items) if (it.kind === kind && (it.x - x) ** 2 + (it.z - z) ** 2 < minD * minD) return false;
      for (const p of placed) if ((p.x - x) ** 2 + (p.z - z) ** 2 < (p.s + 0.6) ** 2) return false;
      if (gen.poolN(x, z) > -0.05) return false;
      return true;
    };
    const put = (kind, x, z, ry, size = 0) => {
      const B = BIOMES[gen.biome(x, z)], y = facetHeight(hs, V, step, x - x0, z - z0);
      items.push({ kind, x, z }); gb.aoBase = y - 0.1; sg.aoBase = y - 0.05;
      if (kind === 'car') PROPS.car(gb, glow, x, y, z, rng, B, col, chunk, ry);
      else ROADSIDE[kind](gb, glow, x, y, z, ry, rng, B, col);
      if (size) placed.push({ x, z, s: size });
    };
    const fld = (x, z, which) => { const f = gen.roadFields(x, z, false); return which ? f.b : f.a; };
    for (const which of [0, 1]) { // 0 country, 1 highway
      for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
        if (i === 0 && this.sliceOver()) yield;
        const x = x0 + i * 2 + 1, z = z0 + j * 2 + 1, f = fld(x, z, which);
        if (Math.abs(f) > 5) continue;
        const gx = (fld(x + e, z, which) - fld(x - e, z, which)) / (2 * e), gz = (fld(x, z + e, which) - fld(x, z - e, which)) / (2 * e), gl = Math.hypot(gx, gz);
        if (gl < 1e-4) continue;
        const nx = gx / gl, nz = gz / gl, dist = f / gl, hw = 1 / gl, sd = Math.sign(f) || 1;
        if (Math.abs(dist) > hw + 8) continue;
        const cx = x - nx * dist, cz = z - nz * dist; // nearest centreline point
        // orientation: local +x points away from the road on side sd
        const ox = nx * sd, oz = nz * sd, ry = Math.atan2(ox, oz) - Math.PI / 2;
        const at = (off) => [cx + ox * (hw + off), cz + oz * (hw + off)];
        const B = BIOMES[gen.biome(x, z)], wild = B.id === 'jungle' || B.id === 'crater';
        const roll = rng.next();
        if (which === 1) {
          if (!wild || roll < 0.3) { const [px, pz] = at(0.9); if (keep('guardrail', px, pz, 3.4)) put('guardrail', px, pz, ry); }
          if (roll < 0.012) { const [px, pz] = at(8); if (keep('billboard', px, pz, 60)) put('billboard', px, pz, ry, 3.5); }
          else if (roll > 0.985) { const [px, pz] = at(-hw * rng.float(0.3, 0.9)); if (keep('car', px, pz, 30)) put('car', px, pz, Math.atan2(-oz, ox) + rng.float(-0.35, 0.35) + (rng.chance(0.5) ? Math.PI : 0), 2.6); }
        } else {
          if (sd > 0 && !wild && B.id !== 'city') { const [px, pz] = at(1.8); if (roll < 0.5 && keep('pole', px, pz, 24)) put('pole', px, pz, ry, 0.5); }
          if (roll > 0.96) { const [px, pz] = at(1.1); if (keep('sign', px, pz, 30)) put('sign', px, pz, ry); }
          else if (B.id === 'suburbs' && roll > 0.94) { const [px, pz] = at(1.3); if (keep('mailbox', px, pz, 16)) put('mailbox', px, pz, ry); }
          else if (roll > 0.993) { const [px, pz] = at(-hw * rng.float(0.2, 0.7)); if (keep('car', px, pz, 40)) put('car', px, pz, Math.atan2(-oz, ox) + rng.float(-0.5, 0.5), 2.6); }
        }
      }
    }
    // city: sidewalks 4.6 m from each grid line, corners get traffic lights
    const G = 56;
    for (const axis of [0, 1]) { // 0: lines x = k*G (street runs along z); 1: lines z = k*G
      if (this.sliceOver()) yield;
      const lo = axis ? z0 : x0, k0 = Math.ceil((lo - 6) / G), k1 = Math.floor((lo + CHUNK + 6) / G);
      for (let k = k0; k <= k1; k++) for (const side of [-1, 1]) {
        const line = k * G + side * 4.6;
        if (line < lo || line > lo + CHUNK) continue;
        for (let t = 1; t < CHUNK; t += 2) {
          const x = axis ? x0 + t : line, z = axis ? line : z0 + t;
          if (!BIOMES[gen.biome(x, z)].grid) continue;
          const along = axis ? x : z, m = ((along % G) + G) % G, dj = Math.min(m, G - m);
          const ry = axis ? (side > 0 ? 0 : Math.PI) : (side > 0 ? -Math.PI / 2 : Math.PI / 2);
          if (dj < 6.5) continue; // junction: corners handled below
          const roll = rng.next();
          if (roll < 0.09 && keep('lamp', x, z, 13)) put('lamp', x, z, ry, 0.4);
          else if (roll < 0.13 && keep('trash', x, z, 7)) put('trash', x, z, ry);
          else if (roll < 0.155 && keep('hydrant', x, z, 18)) put('hydrant', x, z, ry);
          else if (roll < 0.17 && keep('bench', x, z, 16)) put('bench', x, z, ry);
          else if (roll < 0.178 && keep('phone', x, z, 40)) put('phone', x, z, ry, 0.8);
          else if (roll < 0.19 && keep('sign', x, z, 20)) put('sign', x, z, ry);
        }
      }
    }
    // junction corners: traffic lights on two diagonal corners, arms reaching over the street
    for (let kx = Math.ceil((x0 - 6) / G); kx <= Math.floor((x0 + CHUNK + 6) / G); kx++) for (let kz = Math.ceil((z0 - 6) / G); kz <= Math.floor((z0 + CHUNK + 6) / G); kz++) {
      const X = kx * G, Z = kz * G;
      if (!BIOMES[gen.biome(X, Z)].grid) continue;
      const jr = new RNG(hash2(gen.seed + 77, kx, kz)), diag = jr.chance(0.5) ? 1 : -1;
      for (const sx of [-1, 1]) {
        const sz = sx * diag, x = X + sx * 4.8, z = Z + sz * 4.8;
        if (jr.chance(0.2) || !keep('traffic', x, z, 4)) continue;
        // arm points back over the street along x (ry 0 / PI) or z (ry -PI/2 / PI/2)
        const ry = jr.chance(0.5) ? (sx > 0 ? 0 : Math.PI) : (sz > 0 ? -Math.PI / 2 : Math.PI / 2);
        put('traffic', x, z, ry, 0.4);
      }
    }
  }

  // Pool liquid: a 1 m grid over every cell near a shoreline. Each vertex carries the signed pool
  // field; the shader cuts a smooth organic shore, a wet-mud rim, scum, ripples and bubbles from it.
  // The surface sits over the dug-in basin and is lifted toward the middle so it reads as level water.
  *buildPools(x0, z0, hs, V, step, spots = []) {
    const gen = this.gen, R = 32, S = R + 1, P = new Float32Array(S * S), Hh = new Float32Array(S * S), col = new Float32Array(S * S * 3);
    const c = new THREE.Color();
    let any = false;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      if (i === 0 && j > 0 && this.sliceOver()) yield;
      const k = j * S + i, x = x0 + i, z = z0 + j, pn = gen.poolN(x, z);
      P[k] = pn; if (pn > -0.09) any = true;
      Hh[k] = facetHeight(hs, V, step, i, j) + 0.05 + smoothstep(-0.01, 0.13, pn) * 0.42;
      const pc = BIOMES[gen.biome(x, z)].pool || 0x6ab032;
      c.setHex(pc); col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
      if (i % 8 === 4 && j % 8 === 4 && pn > 0.12) spots.push(x, Hh[k] + 0.3, z, pc, 4.2); // glow hotspot over deep liquid
    }
    if (!any) return null;
    const pos = [], pf = [], cl = [];
    const push = (i, j) => { const k = j * S + i; pos.push(x0 + i, Hh[k], z0 + j); pf.push(P[k]); cl.push(col[k * 3], col[k * 3 + 1], col[k * 3 + 2]); };
    for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) {
      const k = j * S + i;
      if (Math.max(P[k], P[k + 1], P[k + S], P[k + S + 1]) < -0.09) continue;
      push(i, j); push(i, j + 1); push(i + 1, j + 1); push(i, j); push(i + 1, j + 1); push(i + 1, j);
    }
    if (!pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aP', new THREE.Float32BufferAttribute(pf, 1));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(0).map((v, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.liquidMat);
    m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = -1;
    return m;
  }

  // light halos of the loaded chunks near (px, pz) (a DungeonWorld keeps one list in this.halos)
  pushHalos(fx, px, pz, dark, t) {
    if (this.halos) { pushHalos(fx, this.halos, px, pz, dark, t); return; }
    for (const c of this.chunks.values()) {
      if (!c.halos?.length) continue;
      const dx = c.x0 + CHUNK / 2 - px, dz = c.z0 + CHUNK / 2 - pz;
      if (dx * dx + dz * dz < 64 * 64) pushHalos(fx, c.halos, px, pz, dark, t);
    }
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

  // Exact segment test against static colliders: the fraction t (0..1) along (x0,z0)->(x1,z1) where
  // it first enters a collider (0 if it starts inside one), or -1 if the path is clear. Point sampling
  // missed thin walls (0.42 m) between samples; this cannot. No allocations (hot path for projectiles).
  segmentHit(x0, z0, x1, z1, pad = 0) {
    const dx = x1 - x0, dz = z1 - z0;
    let best = 2;
    const ax = Math.floor((Math.min(x0, x1) - pad - 1) / CELL), bx = Math.floor((Math.max(x0, x1) + pad + 1) / CELL);
    const az = Math.floor((Math.min(z0, z1) - pad - 1) / CELL), bz = Math.floor((Math.max(z0, z1) + pad + 1) / CELL);
    for (let ix = ax; ix <= bx; ix++) for (let iz = az; iz <= bz; iz++) {
      const arr = this.cells.get((ix + 32768) * 65536 + (iz + 32768));
      if (!arr) continue;
      for (let i = 0; i < arr.length; i++) {
        const c = arr[i];
        let t;
        if (c.t === 'c') {
          const fx = x0 - c.x, fz = z0 - c.z, rr = c.r + pad, A = dx * dx + dz * dz, B = fx * dx + fz * dz, C = fx * fx + fz * fz - rr * rr;
          if (C <= 0) t = 0;
          else { if (A < 1e-9) continue; const disc = B * B - A * C; if (disc < 0) continue; t = (-B - Math.sqrt(disc)) / A; }
        } else {
          const hx = c.hw + pad, hz = c.hd + pad;
          let t0 = 0, t1 = 1;
          if (Math.abs(dx) < 1e-9) { if (Math.abs(x0 - c.x) > hx) continue; }
          else { let ta = (c.x - hx - x0) / dx, tb = (c.x + hx - x0) / dx; if (ta > tb) { const q = ta; ta = tb; tb = q; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; }
          if (Math.abs(dz) < 1e-9) { if (Math.abs(z0 - c.z) > hz) continue; }
          else { let ta = (c.z - hz - z0) / dz, tb = (c.z + hz - z0) / dz; if (ta > tb) { const q = ta; ta = tb; tb = q; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; }
          if (t0 > t1) continue;
          t = t0;
        }
        if (t >= 0 && t <= 1 && t < best) best = t;
      }
    }
    return best <= 1 ? best : -1;
  }

  lineBlocked(x0, z0, x1, z1) { return this.segmentHit(x0, z0, x1, z1) >= 0; }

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

// Per-pixel road shading: asphalt grain, patches, tyre wear, cracks, markings, shoulders,
// curbs and sidewalks, plus sand/snow/moss drifting in from the surrounding biome.
// Exact height of the terrain mesh at chunk-local (lx, lz): matches its alternating triangulation.
function facetHeight(hs, V, step, lx, lz) {
  const ix = Math.min(V - 2, Math.floor(lx / step)), iz = Math.min(V - 2, Math.floor(lz / step));
  const fx = lx / step - ix, fz = lz / step - iz, i00 = iz * V + ix, h00 = hs[i00], h10 = hs[i00 + 1], h01 = hs[i00 + V], h11 = hs[i00 + V + 1];
  if ((ix + iz) & 1) return fz >= fx ? h00 + (h11 - h01) * fx + (h01 - h00) * fz : h00 + (h10 - h00) * fx + (h11 - h10) * fz;
  return fx + fz <= 1 ? h00 + (h10 - h00) * fx + (h01 - h00) * fz : h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
}

// Toxic pool shader: lit body (dark when deep), emissive radioactive glow, wobbly shoreline,
// wet-mud rim outside it, scum ring and drifting scum patches, ripples, sheen and popping bubbles.
function poolMaterial(U) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aP;\nvarying float vP;\nvarying vec3 vLW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = aP;\nvLW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vP; varying vec3 vLW; uniform float uTime;
float ph21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(ph21(i), ph21(i + vec2(1.0, 0.0)), f.x), mix(ph21(i + vec2(0.0, 1.0)), ph21(i + vec2(1.0, 1.0)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  vec2 q = vLW.xz; float t = uTime;
  float e = vP + (vn(q * 0.85) - 0.5) * 0.05 + (vn(q * 2.6) - 0.5) * 0.02;
  float liquid = smoothstep(-0.004, 0.006, e), depth = smoothstep(0.0, 0.13, e);
  vec3 body = diffuseColor.rgb;
  float w1 = sin(q.x * 1.9 + t * 1.2 + sin(q.y * 0.7)), w2 = sin(q.y * 2.3 - t * 0.9 + sin(q.x * 0.9) * 1.3), w3 = sin((q.x - q.y) * 3.7 + t * 2.1);
  float wave = (w1 + w2) * 0.5 + w3 * 0.3;
  vec3 col = mix(body * 0.36, body * 0.08, depth);
  float caus = pow(abs(sin(q.x * 1.3 + w2) * sin(q.y * 1.1 + w1 + t * 0.4)), 6.0);
  col += body * caus * 0.22 * (1.0 - depth * 0.5);
  col += vec3(0.32, 0.36, 0.28) * smoothstep(0.62, 1.0, wave * 0.55 + 0.42) * 0.22;
  float scum = smoothstep(0.004, 0.012, e) * (1.0 - smoothstep(0.014, 0.04 + 0.025 * vn(q * 3.1 + t * 0.05), e));
  float patches = smoothstep(0.58, 0.78, vn(q * 0.55 + vec2(t * 0.03, t * 0.02))) * (1.0 - depth * 0.55);
  vec3 scumCol = mix(body * 1.15, vec3(0.62, 0.66, 0.3), 0.35);
  float sc = max(scum, patches * 0.65 * smoothstep(0.02, 0.05, e));
  col = mix(col, scumCol * (0.75 + 0.25 * vn(q * 7.0)), sc);
  vec2 cell = floor(q / 1.7); float h1 = ph21(cell), h2 = ph21(cell + 17.3);
  vec2 cc = (cell + 0.2 + vec2(h1, h2) * 0.6) * 1.7;
  float bp = fract(t * 0.32 + h1 * 7.0), dd = length(q - cc);
  float ring = (1.0 - smoothstep(0.0, 0.045, abs(dd - bp * 0.5))) * (1.0 - bp) * step(0.55, h2) * smoothstep(0.03, 0.06, e);
  float blob = (1.0 - smoothstep(0.05, 0.09, dd)) * step(bp, 0.12) * step(0.55, h2) * smoothstep(0.03, 0.06, e);
  col += scumCol * (ring * 0.5 + blob * 0.6);
  float wetRim = smoothstep(-0.09, -0.004, e) * (1.0 - liquid);
  diffuseColor.rgb = mix(vec3(0.05, 0.045, 0.035), col, liquid);
  diffuseColor.a = mix(wetRim * 0.6, 0.9 + depth * 0.08, liquid);
  vec3 pGlow = body * (0.04 + 0.11 * depth * (0.8 + 0.2 * sin(t * 1.3 + q.x * 0.4))) * liquid + scumCol * (sc * 0.12 + ring * 0.45 + blob * 0.5);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += pGlow;');
  };
  return m;
}

function roadMaterial(tex, blot) {
  const m = new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBlot = { value: blot };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aF; attribute vec4 aT; attribute vec3 aTint; varying vec4 vF; varying vec4 vT; varying vec3 vTint; varying vec3 vRW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = aF; vT = aT; vTint = aTint; vRW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vF; varying vec4 vT; varying vec3 vTint; varying vec3 vRW; uniform sampler2D uBlot;
vec3 L(vec3 c) { return pow(c, vec3(2.2)); }`)
      .replace('#include <map_fragment>', `
  // nearest road field per pixel (country, highway, city x, city z)
  float dA = abs(vF.x), dB = abs(vF.y), dX = abs(vF.z), dZ = abs(vF.w);
  float d = dA, kind = 0.0; vec2 T = vT.xy;
  if (dB < d) { d = dB; kind = 1.0; T = vT.zw; }
  float dC = min(dX, dZ);
  if (dC < d) { d = dC; kind = 2.0; T = dX < dZ ? vec2(0.0, 1.0) : vec2(1.0, 0.0); }
  float near = step(dA, 1.25) + step(dB, 1.25) + step(dX, 1.4) + step(dZ, 1.4);
  bool crossing = near > 1.5;
  float tl = length(T); T = tl > 0.001 ? T / tl : vec2(1.0, 0.0);
  vec2 P = vRW.xz;
  float g1 = texture2D(map, P * 0.23).r;                       // fine grain + hairline cracks
  float b2 = texture2D(uBlot, P * 0.055 + 0.31).r;             // smooth mid-scale variation
  float b3 = texture2D(uBlot, P * 0.017 + 0.77).r;             // smooth large-scale variation
  float along = dot(P, T);
  vec3 asphalt = L(vec3(0.34, 0.335, 0.33)) * (0.82 + 0.26 * g1) * (0.88 + 0.24 * b2);
  if (kind > 0.5 && kind < 1.5) asphalt *= 0.86;
  asphalt = mix(asphalt, asphalt * vec3(0.74, 0.75, 0.78), smoothstep(0.64, 0.68, b3) * (1.0 - smoothstep(0.88, 0.94, d))); // patched asphalt
  asphalt *= 1.0 - 0.16 * (1.0 - smoothstep(0.0, 0.14, abs(d - 0.5)));                     // darker tyre tracks
  asphalt *= 0.86 + 0.14 * smoothstep(0.4, 0.62, g1);                                          // grit
  // crack network: thin contour lines of the smooth noise, denser where the road is in worse shape
  float decay = smoothstep(0.35, 0.65, b3);
  float crack = (1.0 - smoothstep(0.0, 0.006, abs(b2 - 0.5))) * decay * 0.45 + (1.0 - smoothstep(0.0, 0.007, abs(texture2D(uBlot, P * 0.21 + 0.5).r - 0.5))) * decay;
  asphalt *= 1.0 - 0.38 * clamp(crack, 0.0, 1.0);
  // potholes
  float ph = texture2D(uBlot, P * 0.09 + 0.13).r * 0.6 + b3 * 0.4;
  asphalt = mix(asphalt, L(vec3(0.12, 0.11, 0.1)), smoothstep(0.735, 0.76, ph) * step(d, 0.85));
  vec3 col = asphalt;
  // decades-old markings: dull grimy paint, missing/faded dashes, flaking, cracked and scuffed away
  float paint = 0.0, seg = 0.0;
  vec3 pc = L(vec3(0.6, 0.58, 0.5));                                        // grimy off-white
  if (!crossing) {
    if (kind < 0.5) { seg = floor(along / 6.0); paint = (1.0 - smoothstep(0.025, 0.045, d)) * step(0.55, fract(along / 6.0)); }
    else if (kind < 1.5) {
      seg = floor(along / 9.0);
      paint = 1.0 - smoothstep(0.015, 0.028, abs(d - 0.05)); pc = L(vec3(0.62, 0.5, 0.26));     // faded ochre
      float e = 1.0 - smoothstep(0.016, 0.03, abs(d - 0.86)); if (e > paint) { paint = e; pc = L(vec3(0.56, 0.55, 0.5)); }
      paint *= step(0.42, texture2D(uBlot, vec2(along * 0.021, d * 0.3 + 0.6)).r);              // long gaps in solid lines
    } else { seg = floor(along / 4.0); paint = (1.0 - smoothstep(0.03, 0.055, d)) * step(0.5, fract(along / 4.0)); }
  }
  float h = fract(sin(seg * 12.9898 + kind * 78.233) * 43758.5453);         // per-dash condition
  float cond = h < 0.3 ? 0.0 : 0.35 + 0.45 * h;                              // ~30% of dashes are gone
  float chips = smoothstep(0.42, 0.6, texture2D(map, P * 0.9).r * 0.6 + texture2D(uBlot, P * 0.35).r * 0.6); // flaking
  paint *= cond * chips;
  paint *= 1.0 - smoothstep(0.35, 0.65, b2) * 0.6;                            // sun-bleached patches
  paint *= 1.0 - clamp(crack, 0.0, 1.0);                                       // broken by cracks
  paint *= 1.0 - 0.6 * (1.0 - smoothstep(0.0, 0.18, abs(d - 0.5)));            // scuffed off in tyre tracks
  col = mix(col, pc * (0.78 + 0.25 * g1), paint * 0.72);
  float alpha;
  if (kind > 1.5) {
    vec3 conc = L(vec3(0.58, 0.57, 0.54)) * (0.8 + 0.26 * g1);
    vec2 tp = fract(P / 1.6); float seam = step(0.93, max(tp.x, tp.y));
    vec3 walk = conc * (1.0 - 0.28 * seam) * (0.88 + 0.2 * b2);
    float curb = smoothstep(0.97, 1.0, d) * (1.0 - smoothstep(1.06, 1.09, d));
    if (d > 0.985) col = mix(walk, conc * 1.22, curb);
    col *= 1.0 - 0.3 * smoothstep(0.95, 0.985, d) * (1.0 - smoothstep(0.985, 1.0, d));        // gutter
    alpha = 1.0 - smoothstep(1.37, 1.44, d);
    alpha *= 1.0 - smoothstep(0.7, 0.73, b3) * step(1.08, d);                                  // broken sidewalk
  } else {
    col = mix(col, vTint * (0.66 + 0.26 * g1), smoothstep(0.9, 0.98, d) * 0.75);                 // gravel shoulder
    alpha = 1.0 - smoothstep(0.95, 1.03, d + (b2 - 0.5) * 0.1);                                    // crumbling edge
  }
  col = mix(col, vTint * (0.84 + 0.2 * g1), smoothstep(0.7, 0.86, b3 * 0.75 + b2 * 0.25 + d * 0.12) * 0.55); // sand / snow / moss drifts
  diffuseColor.rgb *= col;
  diffuseColor.a *= alpha;
`);
  };
  m.customProgramCacheKey = () => 'road';
  return m;
}

// smooth tileable value noise (soft light/dark blobs) for large-scale variation
let _blot = null;
function blotchTexture() {
  if (_blot) return _blot;
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  x.fillStyle = 'rgb(128,128,128)'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 90; i++) {
    const px = Math.random() * S, py = Math.random() * S, r = 6 + Math.random() * 22, v = Math.random() < 0.5 ? 255 : 0;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      const g = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, r);
      g.addColorStop(0, `rgba(${v},${v},${v},0.22)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`);
      x.fillStyle = g; x.fillRect(px + ox - r, py + oy - r, r * 2, r * 2);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return (_blot = t);
}

// tileable grayscale grain for the ground (multiplied over vertex colors)
let _detail = null;
function detailTexture() {
  if (_detail) return _detail;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  x.fillStyle = '#e6e6e6'; x.fillRect(0, 0, S, S);
  const dot = (px, py, r, col) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { x.beginPath(); x.arc(px + ox, py + oy, r, 0, 6.283); x.fillStyle = col; x.fill(); } };
  for (let i = 0; i < 60; i++) { const v = 170 + Math.random() * 70; dot(Math.random() * S, Math.random() * S, 8 + Math.random() * 26, `rgba(${v},${v},${v},0.18)`); }
  for (let i = 0; i < 1600; i++) { const v = Math.random() < 0.5 ? 120 + Math.random() * 60 : 235 + Math.random() * 20; dot(Math.random() * S, Math.random() * S, 0.6 + Math.random() * 1.6, `rgba(${v},${v},${v},0.55)`); }
  for (let i = 0; i < 40; i++) { x.strokeStyle = 'rgba(140,140,140,0.25)'; x.lineWidth = 1; x.beginPath(); let px = Math.random() * S, py = Math.random() * S; x.moveTo(px, py); for (let k = 0; k < 4; k++) { px += (Math.random() - 0.5) * 30; py += (Math.random() - 0.5) * 30; x.lineTo(px, py); } x.stroke(); } // cracks
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (_detail = t);
}

function avg3(a, b, c) { return [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]; }
