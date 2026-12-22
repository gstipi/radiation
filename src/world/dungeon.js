// Bunkers: overworld entrances + instanced tile-based mini-dungeons that temporarily replace the world.
import * as THREE from 'three';
import { RNG, hash2, fx as R } from '../core/rng.js';
import { mergeHalos } from '../render/halos.js';
import { GeoBuilder } from '../render/geo.js';
import { World, CHUNK } from './world.js';
import { ENEMIES } from '../game/enemyTypes.js';
import { randomItem } from '../game/loot.js';
import { InstPool } from '../render/instancer.js';
import { simpleGeo } from '../render/models.js';
import { fmtDist } from '../core/math.js';
import { TEX } from '../render/textures.js';
import { texLayer } from './props.js';

const REG = 270, T = 2, ORIGIN = 200000, WALL_H = 1.8;
const NAMES = ['Vault', 'Shelter', 'Bunker', 'Silo', 'Facility', 'Depot'];
const GREEK = ['Alpha', 'Gamma', 'Delta', 'Sigma', 'Omega', 'Theta', 'Kappa', 'Zeta'];

class DungeonGen {
  constructor(base, lvl, entrance) { this.base = base; this.seed = base.seed; this.lvl = lvl; this.ent = entrance; this.epicenter = base.epicenter; this._b = { a: 'bunker', b: 'bunker', t: 0 }; }
  height() { return 0; }
  biome() { return 'bunker'; }
  biomeAt(x, z, out = this._b) { out.a = 'bunker'; out.b = 'bunker'; out.t = 0; return out; }
  road() { return 0; } pool() { return 0; }
  areaLevel() { return this.lvl; }
  radAt() { return 0.2; }
  distToEpicenter() { return this.base.distToEpicenter(this.ent.x, this.ent.z); }
  distFromStart() { return Math.hypot(this.ent.x, this.ent.z); }
}

class DungeonWorld extends World {
  constructor(scene, gen, quality, layout) {
    super(scene, gen, quality);
    this.layout = layout;
    this.fake = { hazards: [], pois: [] };
    this.chunks = new Map();
  }
  update() {}
  ensureAround() {}
  isLoaded() { return true; }
  chunkAt() { return this.fake; }
  hazardRad() { return 0; }
  addCollider(c) {
    const ax = Math.floor((c.x - c.hw) / 8), bx = Math.floor((c.x + c.hw) / 8), az = Math.floor((c.z - c.hd) / 8), bz = Math.floor((c.z + c.hd) / 8);
    for (let ix = ax; ix <= bx; ix++) for (let iz = az; iz <= bz; iz++) { const k = (ix + 32768) * 65536 + (iz + 32768); let a = this.cells.get(k); if (!a) this.cells.set(k, (a = [])); a.push(c); }
  }
  dispose() { for (const m of this.group.children.slice()) { this.group.remove(m); m.geometry.dispose(); } this.scene.remove(this.group); }
}

export class Bunkers {
  constructor(game) {
    this.g = game; this.name = 'bunkers'; this.cache = new Map();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.chestPool = new InstPool(game.renderer.scene, simpleGeo((g) => { g.add('boxb', { sx: 1.6, sy: 0.9, sz: 1 }, 0x5a5a62); g.add('box', { y: 0.92, sx: 1.64, sy: 0.14, sz: 1.04 }, 0x3a3a42); g.add('box', { y: 0.5, z: 0.51, sx: 0.4, sy: 0.3, sz: 0.04 }, 0xffc040, 0, 1.5); }), mat, 2, { shadow: true });
    this.reset();
  }
  reset() { if (this.g.inDungeon) this.exit(true); this.cleared = new Set(); this.cache.clear(); }
  save() { return { cleared: [...this.cleared] }; }
  load(d) { if (d) this.cleared = new Set(d.cleared); }
  attachWorld(world) { if (world instanceof DungeonWorld) return; this.cache.clear(); world.extraBuilders.push((chunk, rng, gb, glow, cols, placed) => this.build(chunk, gb, glow, cols, placed)); }

  entrance(rx, rz) {
    const k = rx * 10007 + rz;
    if (this.cache.has(k)) return this.cache.get(k);
    const gen = this.g.gen, r = new RNG(hash2(gen.seed ^ 0xb0b0, rx, rz));
    let E = null;
    const x = (rx + 0.2 + r.float(0, 0.6)) * REG, z = (rz + 0.2 + r.float(0, 0.6)) * REG;
    if (r.chance(0.45) && gen.prog(x, z) > 160 && gen.progEpi(x, z) > 400) {
      E = { id: `B${rx},${rz}`, x, z, lvl: gen.areaLevel(x, z) + 1, seed: r.int(0, 1e9), name: `${r.pick(NAMES)} ${r.pick(GREEK)}-${r.int(1, 99)}` };
      if ((this.g.camps && this.g.camps.near(x, z, 30).length) || (this.g.pois && this.g.pois.lairsNear(x, z, 30).length)) E = null;
    }
    this.cache.set(k, E);
    return E;
  }
  near(x, z, rad) {
    const out = [];
    const ax = Math.floor((x - rad) / REG), bx = Math.floor((x + rad) / REG), az = Math.floor((z - rad) / REG), bz = Math.floor((z + rad) / REG);
    for (let i = ax; i <= bx; i++) for (let j = az; j <= bz; j++) { const E = this.entrance(i, j); if (E && Math.abs(E.x - x) < rad && Math.abs(E.z - z) < rad) out.push(E); }
    return out;
  }

  build(chunk, gb, glow, cols, placed) {
    const x0 = chunk.x0, z0 = chunk.z0, gen = this.g.gen;
    for (const E of this.near(x0 + CHUNK / 2, z0 + CHUNK / 2, CHUNK / 2 + 6)) {
      placed.push({ x: E.x, z: E.z, s: 5 });
      if (!(E.x >= x0 && E.x < x0 + CHUNK && E.z >= z0 && E.z < z0 + CHUNK)) continue;
      const y = gen.height(E.x, E.z);
      gb.add('boxb', { x: E.x, y: y - 0.3, z: E.z, sx: 5, sy: 1.2, sz: 4 }, 0x6a6862, 0.05);
      gb.add('boxb', { x: E.x, y: y + 0.9, z: E.z - 1.2, sx: 3.2, sy: 2.2, sz: 1.2 }, 0x5a5852, 0.05);
      gb.add('box', { x: E.x, y: y + 1.6, z: E.z - 0.55, sx: 1.8, sy: 1.4, sz: 0.1 }, 0x8a7a2a); // blast door
      gb.add('box', { x: E.x, y: y + 1.6, z: E.z - 0.5, sx: 0.6, sy: 0.6, sz: 0.05, rz: 0.785 }, 0x2a2a2a);
      glow.add('box', { x: E.x - 1.2, y: y + 2.7, z: E.z - 0.55, s: 0.2 }, 0xffb030); glow.add('box', { x: E.x + 1.2, y: y + 2.7, z: E.z - 0.55, s: 0.2 }, 0xffb030);
      for (let i = 0; i < 4; i++) gb.add('box', { x: E.x - 2 + i * 1.3, y: y + 0.95, z: E.z + 1.5, sx: 0.6, sy: 0.12, sz: 0.6, ry: i }, 0x3a3a3a);
      cols.push({ t: 'b', x: E.x, z: E.z - 1.2, hw: 1.6, hd: 0.6 });
    }
  }

  // ---------- layout ----------
  makeLayout(E) {
    const r = new RNG(E.seed), G = E.zero ? 8 : 6, CELL = 8; // grid of cells, each 8 tiles (16 m); Vault Zero is bigger
    const rooms = [], taken = new Set(), W = G * CELL, tiles = new Uint8Array(W * W);
    let cx = 0, cz = Math.floor(G / 2);
    const nRooms = E.zero ? r.int(10, 12) : r.int(6, 9);
    rooms.push({ gx: cx, gz: cz }); taken.add(cx + ',' + cz);
    const links = [];
    let guard = 0;
    while (rooms.length < nRooms && guard++ < 200) {
      const from = rooms[rooms.length - 1 - (r.chance(0.3) ? r.int(0, Math.min(2, rooms.length - 1)) : 0)];
      const [dx, dz] = r.pick([[1, 0], [1, 0], [0, 1], [0, -1], [-1, 0]]);
      const nx = from.gx + dx, nz = from.gz + dz;
      if (nx < 0 || nz < 0 || nx >= G || nz >= G || taken.has(nx + ',' + nz)) continue;
      taken.add(nx + ',' + nz); const room = { gx: nx, gz: nz }; rooms.push(room); links.push([from, room]);
    }
    const set = (x, z) => { if (x >= 0 && z >= 0 && x < W && z < W) tiles[z * W + x] = 1; };
    for (const rm of rooms) {
      let w = r.int(4, 6), h = r.int(4, 6);
      if (E.zero && rm === rooms[rooms.length - 1]) w = h = 12; // Vault Zero: a 24 m arena for the Overseer (room to dodge its rockets)
      rm.x0 = Math.max(0, Math.min(W - w, rm.gx * CELL + Math.floor((CELL - w) / 2))); rm.z0 = Math.max(0, Math.min(W - h, rm.gz * CELL + Math.floor((CELL - h) / 2))); rm.w = w; rm.h = h;
      for (let x = 0; x < w; x++) for (let z = 0; z < h; z++) set(rm.x0 + x, rm.z0 + z);
      rm.cx = rm.x0 + w / 2; rm.cz = rm.z0 + h / 2;
    }
    for (const [a, b] of links) {
      let x = Math.floor(a.cx), z = Math.floor(a.cz); const tx = Math.floor(b.cx), tz = Math.floor(b.cz);
      while (x !== tx) { set(x, z); set(x, z + 1); x += Math.sign(tx - x); }
      while (z !== tz) { set(x, z); set(x + 1, z); z += Math.sign(tz - z); }
    }
    return { rooms, tiles, W, r };
  }

  enter(E) {
    const g = this.g;
    if (g.inDungeon || g.activeBoss) { if (g.activeBoss) g.hud.toast('Not with a boss on your tail!', '#ff8060'); return; }
    const L = this.makeLayout(E);
    this.overWorld = g.world; this.overGen = g.gen; this.E = E;
    g.world.group.visible = false;
    const dgen = new DungeonGen(this.overGen, E.lvl, E);
    const dw = new DungeonWorld(g.renderer.scene, dgen, g.renderer.q, L);
    const tg = new GeoBuilder({ tex: true, texDefault: TEX.gSlab }), wg = new GeoBuilder({ aoBase: 0, aoH: 1.6, aoMin: 0.5, tex: true, texOf: texLayer, texDefault: TEX.concrete }), glow = new GeoBuilder();
    glow.halos = []; glow.haloAll = true;
    const wx = (x) => ORIGIN + x * T, wz = (z) => ORIGIN + z * T;
    const at = (x, z) => (x >= 0 && z >= 0 && x < L.W && z < L.W ? L.tiles[z * L.W + x] : 0);
    for (let z = -1; z <= L.W; z++) for (let x = -1; x <= L.W; x++) {
      if (at(x, z)) { tg.add('plane', { x: wx(x) + T / 2, y: 0, z: wz(z) + T / 2, sx: T, sz: T }, (x + z) % 2 ? 0x34342f : 0x3a3a35, 0.06); continue; }
      let adj = false; for (let dz = -1; dz <= 1 && !adj; dz++) for (let dx = -1; dx <= 1; dx++) if (at(x + dx, z + dz)) { adj = true; break; }
      if (!adj) continue;
      const cxw = wx(x) + T / 2, czw = wz(z) + T / 2;
      wg.add('boxb', { x: cxw, y: 0, z: czw, sx: T, sy: WALL_H, sz: T }, L.r.chance(0.15) ? 0x4a4842 : 0x55534c, 0.05);
      if (L.r.chance(0.08)) {
        const col = L.r.chance(0.5) ? 0xffc070 : 0x60ff90;
        glow.add('box', { x: cxw, y: WALL_H - 0.4, z: czw, sx: T * 1.02, sy: 0.12, sz: T * 1.02, noHalo: true }, col);
        // light the room side only: a small glow on each wall face that looks onto a floor tile
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (at(x + dx, z + dz)) {
          glow.halos.push(cxw + dx * (T / 2 + 0.12), WALL_H - 0.4, czw + dz * (T / 2 + 0.12), col, 0.7);
        }
      }
      dw.addCollider({ t: 'b', x: cxw, z: czw, hw: T / 2, hd: T / 2 });
    }
    // room dressing
    for (const rm of L.rooms) for (let i = 0; i < L.r.int(1, 3); i++) {
      const x = wx(rm.x0 + L.r.int(0, rm.w - 1)) + T / 2, z = wz(rm.z0 + L.r.int(0, rm.h - 1)) + T / 2;
      if (rm === L.rooms[0]) continue;
      const type = L.r.pick(['crate', 'barrel', 'bed', 'locker']);
      if (type === 'crate') wg.add('boxb', { x, y: 0, z, s: 0.9, ry: L.r.float(0, 1) }, 0x5a4a32, 0.1);
      else if (type === 'barrel') { wg.add('cyl8', { x, y: 0, z, sx: 0.6, sy: 0.9, sz: 0.6 }, 0xb89a2a, 0.1); glow.add('disc', { x, y: 0.02, z, s: 1.2 }, 0x8aff40); }
      else if (type === 'bed') wg.add('boxb', { x, y: 0, z, sx: 1, sy: 0.5, sz: 1.9 }, 0x4a5a4a, 0.1);
      else wg.add('boxb', { x, y: 0, z, sx: 0.8, sy: 1.9, sz: 0.5 }, 0x5a6a6a, 0.1);
      dw.addCollider({ t: 'b', x, z, hw: 0.45, hd: 0.45 });
    }
    // exit ladder in first room
    const r0 = L.rooms[0], ex = wx(r0.cx), ez = wz(r0.cz);
    wg.add('boxb', { x: ex - 1.5, y: 0, z: ez, sx: 0.12, sy: WALL_H, sz: 0.12 }, 0x8a8a8a); wg.add('boxb', { x: ex - 0.9, y: 0, z: ez, sx: 0.12, sy: WALL_H, sz: 0.12 }, 0x8a8a8a);
    for (let i = 0; i < 6; i++) wg.add('box', { x: ex - 1.2, y: 0.3 + i * 0.4, z: ez, sx: 0.6, sy: 0.06, sz: 0.06 }, 0x8a8a8a);
    glow.add('disc', { x: ex - 1.2, y: 0.03, z: ez, s: 1.8 }, 0x60c0ff);
    const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; m.receiveShadow = true; dw.group.add(m); };
    add(tg.build(), dw.terrainMat); add(wg.build(), dw.propMat); if (!glow.empty()) add(glow.build(), dw.glowMat);
    dw.halos = mergeHalos(glow.halos, 200);
    this.exitPos = { x: ex - 1.2, z: ez };
    // swap in
    g.world = dw; g.gen = dgen; g.inDungeon = true;
    g.dungeon = { name: E.name, E };
    g.enemies.reset(); g.combat.reset();
    this.savedPickups = g.pickups.list; g.pickups.list = [];
    const P = g.player; P.x = ex + 1; P.z = ez; P.y = 0; g.renderer.snap(P.x, 0, P.z);
    // populate
    const lvl = E.lvl, fac = L.r.pick(['raider', 'machine', 'ghoul', 'mutant']);
    const types = Object.entries(ENEMIES).filter(([, d]) => d.faction === fac && d.minLvl <= lvl + 1 && d.behavior !== 'spawner' && d.behavior !== 'burrow').map(([id]) => id);
    const last = L.rooms[L.rooms.length - 1];
    for (const rm of L.rooms.slice(1)) {
      const n = rm === last ? 2 : L.r.int(3, 5) + Math.floor(lvl / (E.zero ? 14 : 8)); // Vault Zero: more rooms, fewer per room
      for (let i = 0; i < n; i++) {
        const x = wx(rm.x0) + L.r.float(1, rm.w * T - 1), z = wz(rm.z0) + L.r.float(1, rm.h * T - 1);
        g.enemies.spawn(L.r.pick(types), x, z, lvl, { noDespawn: true, elite: L.r.chance(0.08) });
      }
    }
    const bossType = types.reduce((b, t) => (ENEMIES[t].hp > ENEMIES[b].hp ? t : b), types[0]);
    const warden = E.zero ? g.enemies.spawn('overseer', wx(last.cx), wz(last.cz), Math.max(27, lvl + 1), { boss: true, noDespawn: true }) // Vault Zero's final boss (floor like the Radiant's 28)
      : g.enemies.spawn(bossType, wx(last.cx), wz(last.cz), lvl + 1, { elite: true, hpMul: 3, scaleMul: 1.4, noDespawn: true });
    if (warden) { warden.name = E.zero ? 'THE OVERSEER' : 'Warden ' + ENEMIES[bossType].name; warden.warden = true; this.warden = warden; }
    this.chest = { x: wx(last.cx) + 2, z: wz(last.cz) + 1, opened: this.cleared.has(E.id) };
    dw.addCollider({ t: 'b', x: this.chest.x, z: this.chest.z, hw: 0.8, hd: 0.5 });
    g.audio.play('heavy');
    g.hud.toast(`${E.name} — Lv ${lvl}`, '#c0c8d0', 3);
  }

  exit(silent) {
    const g = this.g;
    if (!g.inDungeon) return;
    g.world.dispose();
    g.world = this.overWorld; g.gen = this.overGen; g.inDungeon = false; g.dungeon = null;
    g.world.group.visible = true;
    g.enemies.reset(); g.combat.reset();
    if (this.savedPickups) { g.pickups.list = this.savedPickups.concat(g.pickups.list.filter((p) => p.kind === 'item').map((p) => ({ ...p, x: this.E.x + R.float(-1, 1), z: this.E.z + 2 + R.float(0, 1), ox: this.E.x, oz: this.E.z + 2.5, ok: false, y: g.gen.height(this.E.x, this.E.z) }))); this.savedPickups = null; }
    if (silent) return;
    const P = g.player; P.x = this.E.x; P.z = this.E.z + 2.5; P.y = g.gen.height(P.x, P.z);
    g.world.ensureAround(P.x, P.z);
    g.renderer.snap(P.x, P.y, P.z);
    g.audio.play('heavy');
  }

  update(dt) {
    const g = this.g, P = g.player;
    if (P.dead) return;
    if (!g.inDungeon) {
      for (const E of this.near(P.x, P.z, 6)) if (Math.hypot(P.x - E.x, P.z - (E.z + 0.6)) < 2.6) g.interactable = { label: this.cleared.has(E.id) ? `Enter ${E.name} (cleared)` : `Enter ${E.name}`, action: () => this.enter(E) };
      return;
    }
    if (Math.hypot(P.x - this.exitPos.x, P.z - this.exitPos.z) < 2) g.interactable = { label: 'Climb out', action: () => this.exit() };
    const c = this.chest;
    if (!c.opened && Math.hypot(P.x - c.x, P.z - c.z) < 2.2) {
      if (this.warden && this.warden.alive) g.interactable = { label: 'Vault sealed — defeat the Warden', action: () => g.audio.play('deny') };
      else g.interactable = { label: 'Open vault', action: () => this.openChest() };
    }
  }

  openChest() {
    const g = this.g, c = this.chest, rng = g.lootRng, lvl = this.E.lvl;
    c.opened = true; this.cleared.add(this.E.id);
    for (let i = 0; i < rng.int(2, 4); i++) g.pickups.add('item', c.x, c.z + 1, 1, { item: randomItem(rng, lvl + 1, g.player.S.lootPct + 1, i === 0 ? { minRarity: 2 } : {}) });
    g.pickups.add('caps', c.x, c.z + 1, rng.int(20, 50) + lvl * 3); g.pickups.dropAmmo(c.x, c.z + 1, rng); g.pickups.dropAmmo(c.x, c.z + 1, rng);
    g.pickups.add('med', c.x, c.z + 1, 1);
    g.audio.play('rare'); g.hud.toast('Vault opened!', '#ffd040');
  }

  render() {
    const g = this.g;
    this.chestPool.begin();
    if (g.inDungeon && this.chest) this.chestPool.push(this.chest.x, 0, this.chest.z, 0, 1, this.chest.opened ? 0.5 : 1, 1);
    this.chestPool.end();
  }

  markers() {
    const g = this.g, P = g.player, out = [];
    if (g.inDungeon) {
      if (this.chest && !this.chest.opened) out.push({ x: this.chest.x, y: 1, z: this.chest.z, icon: 'crate', label: 'Vault', color: '#ffd040' });
      out.push({ x: this.exitPos.x, y: 1, z: this.exitPos.z, icon: 'exit', label: 'Exit', color: '#60c0ff' });
      return out;
    }
    for (const E of this.near(P.x, P.z, 90)) { const d = Math.hypot(E.x - P.x, E.z - P.z); if (d > 6 && d < 70 && !this.cleared.has(E.id)) out.push({ x: E.x, y: 3, z: E.z, icon: 'down', label: E.name, dist: fmtDist(d), color: '#c0c8d0' }); }
    return out;
  }
  mapMarkers() { const g = this.g, P = g.player; if (g.inDungeon) return []; return this.near(P.x, P.z, 120).map((E) => ({ x: E.x, z: E.z, icon: 'down', size: 14, color: this.cleared.has(E.id) ? '#7a7a7a' : '#c0c8d0' })); }
}
