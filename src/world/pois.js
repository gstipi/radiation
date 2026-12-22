// Points of interest: boss lairs, supply caches, the Epicenter. Deterministic from the seed.
import * as THREE from 'three';
import { RNG, hash2, fx as R } from '../core/rng.js';
import { InstPool } from '../render/instancer.js';
import { simpleGeo } from '../render/models.js';
import { BOSSES } from '../game/enemyTypes.js';
import { randomItem } from '../game/loot.js';
import { NOTES } from '../game/lore.js';
import { CHUNK } from './world.js';
import { fmtDist } from '../core/math.js';

const REG = 380;
const FACTION_COLOR = { mutant: 0xff5030, raider: 0xffa030, machine: 0x40c0ff, ghoul: 0x9aff40 };

export class POIs {
  constructor(game) {
    this.g = game; this.name = 'pois';
    this.cleared = new Set(); this.opened = new Set(); this.known = new Set();
    this.lairCache = new Map();
    const scene = game.renderer.scene;
    const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
    const bg = new THREE.CylinderGeometry(0.35, 0.9, 40, 8, 1, true); bg.translate(0, 20, 0);
    this.beamPool = new InstPool(scene, bg, new THREE.MeshBasicMaterial({ ...add, side: THREE.DoubleSide, fog: false, forceSinglePass: true }), 8);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.cratePool = new InstPool(scene, simpleGeo((g) => { g.add('boxb', { sx: 1.3, sy: 0.7, sz: 0.85 }, 0x4a5a32); g.add('box', { y: 0.72, sx: 1.34, sy: 0.12, sz: 0.89 }, 0x3a4a28); g.add('box', { y: 0.35, z: 0.43, sx: 0.3, sy: 0.2, sz: 0.04 }, 0xc8b040); g.add('box', { y: 0.35, sx: 1.36, sy: 0.08, sz: 0.9 }, 0x2a3220); }), mat, 16, { shadow: true });
    this.openPool = new InstPool(scene, simpleGeo((g) => { g.add('boxb', { sx: 1.3, sy: 0.7, sz: 0.85 }, 0x3a4628); g.add('box', { y: 0.9, z: -0.5, sx: 1.34, sy: 0.12, sz: 0.89, rx: -1.1 }, 0x2a3420); }), mat, 16);
  }
  reset() { this.cleared.clear(); this.opened.clear(); this.known.clear(); this.lairCache.clear(); this.epiSpawned = false; this.lairBoss = null; }
  save() { return { cleared: [...this.cleared], opened: [...this.opened].slice(-400), known: [...this.known] }; }
  load(d) { if (!d) return; this.cleared = new Set(d.cleared); this.opened = new Set(d.opened); this.known = new Set(d.known); }

  attachWorld(world) {
    this.lairCache.clear();
    world.extraBuilders.push((chunk, rng, gb, glow, cols, placed) => this.buildInChunk(chunk, rng, gb, glow, cols, placed));
  }

  lair(rx, rz) {
    const k = rx * 10007 + rz;
    if (this.lairCache.has(k)) return this.lairCache.get(k);
    const gen = this.g.gen;
    const r = new RNG(hash2(gen.seed ^ 0x1a1a1a, rx, rz));
    let L = null;
    const x = (rx + 0.2 + r.float(0, 0.6)) * REG, z = (rz + 0.2 + r.float(0, 0.6)) * REG;
    const d = gen.prog(x, z);
    if (r.chance(0.62) && d > 260 && gen.progEpi(x, z) > 520) {
      const lvl = gen.areaLevel(x, z), biome = gen.biome(x, z);
      let pool = Object.entries(BOSSES).filter(([id, b]) => !b.final && b.biome.includes(biome) && b.minLvl <= lvl + 3);
      if (!pool.length) pool = Object.entries(BOSSES).filter(([id, b]) => !b.final && b.minLvl <= lvl + 2);
      if (!pool.length) pool = [['ratking', BOSSES.ratking]];
      const [boss] = r.weighted(pool, ([, b]) => 1 + Math.max(0, 4 - Math.abs(lvl - b.minLvl - 2)));
      L = { id: `L${rx},${rz}`, x, z, boss, lvl: lvl + 1, faction: BOSSES[boss].faction };
    }
    this.lairCache.set(k, L);
    return L;
  }
  lairsNear(x, z, rad) {
    const out = [];
    const ax = Math.floor((x - rad) / REG), bx = Math.floor((x + rad) / REG), az = Math.floor((z - rad) / REG), bz = Math.floor((z + rad) / REG);
    for (let i = ax; i <= bx; i++) for (let j = az; j <= bz; j++) { const L = this.lair(i, j); if (L && Math.abs(L.x - x) < rad && Math.abs(L.z - z) < rad) out.push(L); }
    return out;
  }

  buildInChunk(chunk, rng, gb, glow, cols, placed) {
    const gen = this.g.gen, x0 = chunk.x0, z0 = chunk.z0, cx = x0 + CHUNK / 2, cz = z0 + CHUNK / 2;
    // lairs: reserve clearing, build geometry in the owning chunk
    for (const L of this.lairsNear(cx, cz, CHUNK / 2 + 16)) {
      placed.push({ x: L.x, z: L.z, s: 13 });
      if (L.x >= x0 && L.x < x0 + CHUNK && L.z >= z0 && L.z < z0 + CHUNK) this.buildLair(L, gb, glow, cols);
    }
    // epicenter
    const E = gen.epicenter;
    if (Math.abs(E.x - cx) < CHUNK / 2 + 26 && Math.abs(E.z - cz) < CHUNK / 2 + 26) {
      placed.push({ x: E.x, z: E.z, s: 24 });
      if (E.x >= x0 && E.x < x0 + CHUNK && E.z >= z0 && E.z < z0 + CHUNK) this.buildEpicenter(E, gb, glow, cols);
    }
    // supply cache
    const d = gen.prog(cx, cz);
    if (d > 40 && rng.chance(0.07 + Math.min(0.06, d / 30000))) {
      for (let t = 0; t < 6; t++) {
        const x = x0 + rng.float(3, CHUNK - 3), z = z0 + rng.float(3, CHUNK - 3);
        const b = gen.biome(x, z);
        if (gen.road(x, z, b) > 0.3 || gen.pool(x, z, b) > 0.1 || placed.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.s + 2) ** 2)) continue;
        placed.push({ x, z, s: 2 });
        const id = `C${chunk.cx},${chunk.cz}`;
        chunk.pois.push({ type: 'cache', id, x, z, y: gen.height(x, z), ry: rng.float(0, 6), lvl: gen.areaLevel(x, z) });
        cols.push({ t: 'c', x, z, r: 0.6 });
        break;
      }
    }
  }

  buildLair(L, gb, glow, cols) {
    const gen = this.g.gen, r = new RNG(hash2(gen.seed, Math.floor(L.x), Math.floor(L.z)));
    const col = FACTION_COLOR[L.faction];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + r.float(-0.1, 0.1), rr = 11 + r.float(-0.8, 0.8);
      const x = L.x + Math.sin(a) * rr, z = L.z + Math.cos(a) * rr, y = gen.height(x, z);
      if (i % 6 === 0) continue; // gaps to enter
      gb.add('cone4', { x, y, z, sx: 0.35, sy: r.float(1.6, 3), sz: 0.35, rx: Math.cos(a) * 0.3, rz: -Math.sin(a) * 0.3 }, L.faction === 'machine' ? 0x5a5a5a : 0xd8d0b8, 0.1);
      if (i % 3 === 1) gb.add('box', { x, y: y + 2.2, z, sx: 0.3, sy: 0.3, sz: 0.3, ry: a }, 0xe8e0d0);
      cols.push({ t: 'c', x, z, r: 0.3 });
    }
    const y = gen.height(L.x, L.z);
    gb.add('cyl8', { x: L.x, y: y - 0.1, z: L.z, sx: 4, sy: 0.4, sz: 4 }, 0x3a3028);
    gb.add('boxb', { x: L.x, y: y + 0.3, z: L.z, sx: 0.7, sy: 2.4, sz: 0.7 }, 0x4a3a30);
    gb.add('ico', { x: L.x, y: y + 3, z: L.z, sx: 1, sy: 0.9, sz: 1.1 }, 0xe8e0d0);
    glow.add('box', { x: L.x - 0.2, y: y + 3.05, z: L.z + 0.5, s: 0.18 }, col); glow.add('box', { x: L.x + 0.2, y: y + 3.05, z: L.z + 0.5, s: 0.18 }, col);
    for (let i = 0; i < 10; i++) { const a = r.float(0, 6.28), rr = r.float(2.5, 9); gb.add('cyl6', { x: L.x + Math.sin(a) * rr, y: gen.height(L.x + Math.sin(a) * rr, L.z + Math.cos(a) * rr) + 0.06, z: L.z + Math.cos(a) * rr, sx: 0.12, sy: r.float(0.5, 1.2), sz: 0.12, rz: Math.PI / 2, ry: r.float(0, 3) }, 0xd8d0b8); }
    cols.push({ t: 'c', x: L.x, z: L.z, r: 0.6 });
  }

  buildEpicenter(E, gb, glow, cols) {
    const gen = this.g.gen, r = new RNG(gen.seed ^ 0xe91c);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2, rr = 20 + r.float(-1.5, 1.5), x = E.x + Math.sin(a) * rr, z = E.z + Math.cos(a) * rr, y = gen.height(x, z);
      if (i % 5 === 0) continue;
      glow.add(r.chance(0.5) ? 'octa' : 'cone4', { x, y, z, sx: r.float(0.6, 1.2), sy: r.float(2, 5), sz: r.float(0.6, 1.2), rx: r.float(-0.3, 0.3), rz: r.float(-0.3, 0.3) }, 0x8aff40);
      cols.push({ t: 'c', x, z, r: 0.8 });
    }
    const y = gen.height(E.x, E.z);
    gb.add('cyl12', { x: E.x, y: y - 0.3, z: E.z, sx: 14, sy: 0.4, sz: 14 }, 0x2a2a22);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; gb.add('boxb', { x: E.x + Math.sin(a) * 9, y, z: E.z + Math.cos(a) * 9, sx: 1.2, sy: 6 + i, sz: 1.2, rx: Math.cos(a) * 0.15, rz: -Math.sin(a) * 0.15 }, 0x3a3a32); cols.push({ t: 'c', x: E.x + Math.sin(a) * 9, z: E.z + Math.cos(a) * 9, r: 0.8 }); }
  }

  update(dt) {
    const g = this.g, P = g.player, gen = g.gen;
    if (P.dead || g.inDungeon) return;
    // lairs
    for (const L of this.lairsNear(P.x, P.z, 160)) {
      const d = Math.hypot(P.x - L.x, P.z - L.z);
      if (d < 150 && !this.known.has(L.id)) { this.known.add(L.id); g.hud.toast(`A ${BOSSES[L.boss].name} lair is nearby`, '#ff8060', 4); }
      if (d < 15 && !this.cleared.has(L.id) && !g.activeBoss && !this.lairBoss) this.wakeLair(L);
    }
    if (this.lairBoss) {
      const b = this.lairBoss;
      if (!b.alive) {
        if (b.hp <= 0) { this.cleared.add(b.lair.id); g.hud.toast('Lair cleared', '#ffd040'); }
        this.lairBoss = null; if (g.activeBoss === b) g.activeBoss = null;
      }
    }
    // epicenter
    const de = gen.distToEpicenter(P.x, P.z);
    if (de < 18 && !g.won && !this.epiSpawned && !g.activeBoss && (g.goal?.id || 'epicenter') === 'epicenter') {
      this.epiSpawned = true;
      const lvl = Math.max(28, gen.areaLevel(P.x, P.z));
      const e = g.enemies.spawn('radiant', gen.epicenter.x, gen.epicenter.z, lvl, { boss: true, noDespawn: true, aggro: true });
      e.name = BOSSES.radiant.name; g.activeBoss = e; this.lairBoss = null; this.epiBoss = e;
      g.hud.toast('THE RADIANT AWAKENS', '#9aff40', 6);
    }
    if (this.epiBoss && !this.epiBoss.alive) { if (this.epiBoss.hp > 0 && !g.won) this.epiSpawned = false; this.epiBoss = null; }
    if (this.epiBoss && de > 60) { this.epiBoss.alive = false; this.epiBoss = null; this.epiSpawned = false; g.activeBoss = null; g.hud.toast('The Radiant slumbers again…', '#9aff40'); }
    // caches
    let best = null, bd = 2.2;
    for (const c of g.world.chunks.values()) for (const p of c.pois) {
      if (p.type !== 'cache' || this.opened.has(p.id)) continue;
      const d = Math.hypot(P.x - p.x, P.z - p.z);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) g.interactable = { label: 'Open supply cache', action: () => this.openCache(best) };
  }

  wakeLair(L) {
    const g = this.g;
    const e = g.enemies.spawn(L.boss, L.x, L.z, L.lvl, { boss: true, lair: L, noDespawn: true, aggro: true });
    if (!e) return;
    e.name = BOSSES[L.boss].name; e.lair = L;
    this.lairBoss = e; g.activeBoss = e;
    g.hud.toast(`${e.name} awakens!`, '#ff6040', 4);
    const guards = { mutant: 'dog', raider: 'gunner', machine: 'drone', ghoul: 'feral' }[L.faction];
    for (let i = 0; i < 3; i++) { const a = i * 2.1; g.enemies.spawn(guards, L.x + Math.sin(a) * 5, L.z + Math.cos(a) * 5, L.lvl - 1, { aggro: true, lair: L, noDespawn: true }); }
  }

  openCache(p) {
    const g = this.g, rng = g.lootRng, P = g.player;
    this.opened.add(p.id);
    g.audio.play('item');
    g.fx.burst(p.x, p.y + 0.8, p.z, 12, 0xffd080, { glow: true, speed: 3, up: 4, life: 0.6 });
    const n = rng.int(1, 2) + (rng.chance(0.25) ? 1 : 0);
    for (let i = 0; i < n; i++) g.pickups.add('item', p.x, p.z, 1, { item: randomItem(rng, p.lvl, P.S.lootPct + 0.3, i === 0 ? { minRarity: 1 } : {}) });
    for (let i = 0; i < 2; i++) g.pickups.dropAmmo(p.x, p.z, rng);
    if (rng.chance(0.5)) g.pickups.add('med', p.x, p.z, 1);
    if (rng.chance(0.35)) g.pickups.add('antirad', p.x, p.z, 1);
    g.pickups.add('scrap', p.x, p.z, rng.int(3, 8));
    if (rng.chance(0.4)) g.hud.toast(':note: ' + NOTES[Math.floor(R.next() * NOTES.length)], '#d8c8a0', 8);
  }

  render(time) {
    const g = this.g, P = g.player;
    this.beamPool.begin(); this.cratePool.begin(); this.openPool.begin();
    const c = new THREE.Color();
    if (g.inDungeon) { this.beamPool.end(); this.cratePool.end(); this.openPool.end(); return; }
    for (const L of this.lairsNear(P.x, P.z, 120)) {
      if (this.cleared.has(L.id)) continue;
      c.setHex(FACTION_COLOR[L.faction]); const k = 0.28 + 0.1 * Math.sin(time * 2);
      this.beamPool.push(L.x, g.gen.height(L.x, L.z), L.z, 0, 1, 1, 1, c.r * k, c.g * k, c.b * k);
    }
    if (!g.won && g.goal?.id === 'epicenter') { const E = g.gen.epicenter; if (Math.hypot(E.x - P.x, E.z - P.z) < 400) { const k = 0.4 + 0.15 * Math.sin(time * 3); this.beamPool.push(E.x, g.gen.height(E.x, E.z), E.z, 0, 3, 1.5, 3, 0.5 * k, 1 * k, 0.25 * k); } }
    for (const ch of g.world.chunks.values()) for (const p of ch.pois) {
      if (p.type !== 'cache') continue;
      (this.opened.has(p.id) ? this.openPool : this.cratePool).push(p.x, p.y, p.z, p.ry);
      if (!this.opened.has(p.id)) g.fx.shadow(p.x, p.y, p.z, 0.8);
    }
    this.beamPool.end(); this.cratePool.end(); this.openPool.end();
  }

  markers() {
    const g = this.g, P = g.player, out = [];
    if (g.inDungeon) return out;
    for (const L of this.lairsNear(P.x, P.z, 200)) {
      if (!this.known.has(L.id) || this.cleared.has(L.id)) continue;
      const d = Math.hypot(L.x - P.x, L.z - P.z);
      if (d < 14) continue;
      out.push({ x: L.x, y: 3, z: L.z, icon: 'skull', label: BOSSES[L.boss].name, dist: fmtDist(d), color: '#ff8060' });
    }
    if (!g.won && g.goal?.id === 'epicenter') { const E = g.gen.epicenter, d = Math.hypot(E.x - P.x, E.z - P.z); if (d < 500 && d > 20) out.push({ x: E.x, y: 2, z: E.z, icon: 'rad', label: 'EPICENTER', dist: fmtDist(d), color: '#9aff40' }); }
    return out;
  }
  mapMarkers() {
    const g = this.g, P = g.player, out = [];
    if (g.inDungeon) return out;
    for (const L of this.lairsNear(P.x, P.z, 120)) if (this.known.has(L.id)) out.push({ x: L.x, z: L.z, icon: 'skull', color: this.cleared.has(L.id) ? '#8a8070' : '#ff6040' });
    for (const ch of g.world.chunks.values()) for (const p of ch.pois) if (p.type === 'cache' && !this.opened.has(p.id)) out.push({ x: p.x, z: p.z, icon: 'crate', size: 12, color: '#e0c060' });
    return out;
  }
}
