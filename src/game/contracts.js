// Contracts: optional objectives that pull you off the straight line to the goal. They come over the radio
// (every 5-7 minutes) or from camp traders (Jobs tab). Types: destroy a nest, rescue a captive, repair a radio
// tower and hold it, grab a supply drop, salvage a vault, or cull a faction (kill N of them anywhere: the one job
// with no detour; it replaced the old camp bounty board). Rewards: isotopes, caps, a rare item and XP.
import * as THREE from 'three';
import { RNG, hash2, fx as R } from '../core/rng.js';
import { InstPool } from '../render/instancer.js';
import { simpleGeo, buildEnemyGeometry } from '../render/models.js';
import { patchSurface } from '../render/textures.js';
import { randomItem } from './loot.js';
import { Meta } from './meta.js';
import { condMult, condIds } from './conditions.js';
import { fmtDist } from '../core/math.js';
import { BIOMES } from '../world/biomes.js';

export const JOBS = {
  nest: { name: 'Burn the nest', desc: 'A hive is breeding creatures here. Destroy the Hive Node.', radio: 'A hive is spreading out there. Burn it before it swallows the road.' },
  rescue: { name: 'Rescue', desc: 'A survivor is held by creatures. Clear them out and free the captive.', radio: 'Someone is pinned down out there. Get them out.' },
  tower: { name: 'Radio tower', desc: 'Repair the relay tower, then hold the area while it reboots.', radio: 'A relay tower is down. Fix it and the whole wasteland hears us.' },
  drop: { name: 'Supply drop', desc: 'A supply crate is coming down. Get to it before the scavengers do.', radio: 'Supply drop inbound. Grab it before the raiders do.' },
  vault: { name: 'Vault salvage', desc: 'Clear the marked vault and open its chest.' },
  cull: { name: 'Cull', desc: 'Kill them anywhere along your way. No detour needed.', radio: 'There are too many of them out there. Thin them out.' },
};
export const FACTION_NAMES = { mutant: 'mutants', raider: 'raiders', machine: 'machines', ghoul: 'ghouls' };
const COLOR = '#ffb060', TOWER_T = 25;

export class Contracts {
  constructor(game) {
    this.g = game; this.name = 'contracts';
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true }); mat.onBeforeCompile = patchSurface;
    this.captivePool = new InstPool(game.renderer.scene, buildEnemyGeometry('scav', { a: 0x6a7a8a }), mat, 4, { shadow: true });
    this.towerPool = new InstPool(game.renderer.scene, simpleGeo((g) => {
      for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) g.add('box', { x: x * 0.6, y: 3.5, z: z * 0.6, sx: 0.08, sy: 7, sz: 0.08, rx: -z * 0.08, rz: x * 0.08 }, 0x8a8a8a);
      for (let i = 1; i < 7; i++) g.add('box', { y: i, sx: 0.9 - i * 0.07, sy: 0.05, sz: 0.9 - i * 0.07 }, 0x7a7a7a);
      g.add('cyl8', { y: 7, sx: 0.06, sy: 1.6, sz: 0.06 }, 0x6a6a6a); g.add('boxb', { x: 1.2, y: 0, sx: 0.9, sy: 1.1, sz: 0.7 }, 0x5a6a5a);
      g.add('sphere', { y: 8.6, s: 0.2 }, 0xff3020, 0, 2);
    }, { tex: true }), mat, 4, { shadow: true });
    this.cratePool = new InstPool(game.renderer.scene, simpleGeo((g) => {
      g.add('boxb', { sx: 1.2, sy: 0.9, sz: 0.9 }, 0x5a6a4a); g.add('box', { y: 0.92, sx: 1.24, sy: 0.08, sz: 0.94 }, 0x3a4a2a); g.add('box', { y: 0.45, z: 0.46, sx: 0.4, sy: 0.2, sz: 0.02 }, 0xd8c860);
    }, { tex: true }), mat, 4, { shadow: true });
    this.chutePool = new InstPool(game.renderer.scene, simpleGeo((g) => { g.add('hemi', { y: 3, sx: 3.2, sy: 1.4, sz: 3.2 }, 0xd8d0b8); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add('box', { x: x * 0.7, y: 1.7, z: z * 0.7, sx: 0.02, sy: 2.6, sz: 0.02, rx: -z * 0.4, rz: x * 0.4 }, 0x8a8a8a); }), mat, 4);
    this.reset();
  }

  reset() { this.list = []; this.radioT = R.float(300, 420); this.seq = 0; this.done = 0; }
  save() { return { list: this.list.map(({ _e, _g, ...c }) => c), radioT: this.radioT, seq: this.seq, done: this.done }; }
  load(d) { if (!d) return; this.list = d.list || []; this.radioT = d.radioT ?? 300; this.seq = d.seq || 0; this.done = d.done || 0; for (const c of this.list) { if (c.phase === 'hold') c.phase = 'idle'; if (c.phase === 'falling') c.phase = 'landed'; } }
  active() { return this.list.filter((c) => c.state === 'active'); }

  // a spot 110-230 m away, leaning toward the run's goal, away from camps, the crater and the goal itself
  pickSpot(cx, cz, rng = R) {
    const g = this.g, gen = g.gen, G = g.goal || gen.epicenter, ga = Math.atan2(G.x - cx, G.z - cz);
    for (let t = 0; t < 30; t++) {
      const a = ga + rng.float(-1.3, 1.3), d = rng.float(110, 230), x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d;
      if (gen.progEpi(x, z) < 500 || Math.hypot(G.x - x, G.z - z) < 150 || g.camps.isSafeAt(x, z) || gen.pool(x, z) > 0.05) continue;
      return { x, z };
    }
    return null;
  }

  add(type, x, z, src, extra = {}) {
    const g = this.g, lvl = g.gen.areaLevel(x, z);
    const c = { id: ++this.seq, type, x, z, src, lvl, state: 'active', phase: 'idle', t: 0, placed: type === 'vault' || type === 'cull', ...extra };
    // isotopes scale like a run's payout (difficulty, conditions, expeditions x0.5): about +50% for a run that takes every job
    const mult = ({ survivor: 0.8, hardcore: 1.4 }[g.diffId] ?? 1) * condMult(condIds(g.conds)) * (g.mode === 'expedition' ? 0.5 : 1);
    c.reward = { iso: Math.max(3, Math.round((10 + lvl) * mult)), caps: 25 + 4 * lvl };
    this.list.push(c);
    return c;
  }

  // the radio offers a job now and then (accepted automatically, it's optional anyway)
  radio(dt) {
    const g = this.g, P = g.player;
    if (g.inDungeon || g.safeZone || this.active().length >= 2) return;
    this.radioT -= dt; if (this.radioT > 0) return;
    this.radioT = R.float(300, 420);
    const type = R.pick(['nest', 'rescue', 'tower', 'drop', 'cull']);
    if (type === 'cull') {
      const c = this.add('cull', P.x, P.z, 'radio', this.cullOf(P.x, P.z, R));
      g.hud.toast(`📻 There are too many ${FACTION_NAMES[c.faction]} out there. Kill ${c.need}. (Cull, tracked)`, '#ffc890', 7);
    } else {
      const s = this.pickSpot(P.x, P.z);
      if (!s) return;
      this.add(type, s.x, s.z, 'radio');
      g.hud.toast(`📻 ${JOBS[type].radio} (${JOBS[type].name}, marked)`, '#ffc890', 7);
    }
    g.audio.play('geiger', { vol: 0.3 });
  }

  // a faction that actually lives around (x, z), weighted like the spawner picks packs
  cullOf(x, z, rng) {
    const gen = this.g.gen, B = BIOMES[gen.biome(x, z)], fs = B?.factions ? Object.keys(B.factions) : Object.keys(FACTION_NAMES);
    const faction = B?.factions ? rng.weighted(fs, (f) => B.factions[f]) : rng.pick(fs);
    return { faction, need: Math.min(60, 15 + 2 * gen.areaLevel(x, z)), count: 0 };
  }

  // per camp per day (Jobs tab at the trader): two jobs out in the world plus a cull
  campJobs(C) {
    const g = this.g, day = Math.floor(g.time / 660);
    if (C.jobsDay === day && C.jobs) return C.jobs;
    const r = new RNG(hash2(C.seed, day, 31)); C.jobsDay = day; C.jobs = [];
    const types = ['nest', 'rescue', 'tower', 'drop'];
    const E = g.bunkers.near(C.x, C.z, 420).find((b) => !g.bunkers.cleared.has(b.id) && Math.hypot(b.x - C.x, b.z - C.z) > 60);
    if (E && r.chance(0.6)) C.jobs.push({ type: 'vault', x: E.x, z: E.z + 2.5, bunker: E.id, bname: E.name });
    while (C.jobs.length < 2) { const s = this.pickSpot(C.x, C.z, r); if (!s) break; C.jobs.push({ type: types[r.int(0, types.length - 1)], x: s.x, z: s.z }); }
    C.jobs.push({ type: 'cull', x: C.x, z: C.z, ...this.cullOf(C.x, C.z, r) });
    return C.jobs;
  }
  takeJob(C, i) {
    const j = C.jobs[i]; if (!j || j.taken || this.active().length >= 3) return false;
    j.taken = true; this.add(j.type, j.x, j.z, 'camp', j.bunker ? { bunker: j.bunker, bname: j.bname } : j.type === 'cull' ? { faction: j.faction, need: j.need, count: 0 } : {}); return true;
  }

  place(c) { // clear ground once the chunk is loaded
    const g = this.g, w = g.world;
    for (let k = 0; k < 50; k++) {
      const a = k * 2.4, rr = k * 1.1, x = c.x + Math.sin(a) * rr, z = c.z + Math.cos(a) * rr;
      if (!w.isLoaded(x, z)) return;
      if (w.pointBlocked(x, z, 2) || g.gen.pool(x, z) > 0.02 || g.gen.road(x, z) > 0.3) continue;
      c.x = x; c.z = z; c.placed = true; return;
    }
    c.placed = true;
  }

  spawnAround(c, packs, lvl, tag) {
    const g = this.g, before = new Set(g.enemies.list);
    for (let i = 0; i < packs; i++) { const a = R.float(0, 6.28), d = R.float(5, 12); g.spawner.spawnPack(c.x + Math.sin(a) * d, c.z + Math.cos(a) * d, lvl, { enemyOpts: { aggro: !!tag } }); }
    const out = g.enemies.list.filter((e) => !before.has(e));
    for (const e of out) { e.contract = c.id; e.noDespawn = true; }
    return out;
  }

  update(dt) {
    const g = this.g, P = g.player;
    if (P.dead) return;
    this.radio(dt);
    for (const c of this.list) {
      if (c.state !== 'active') continue;
      if (c.type === 'vault') { if (g.bunkers.cleared.has(c.bunker)) this.complete(c); continue; }
      if (c.type === 'cull') continue; // counted in onKill
      if (g.inDungeon) continue;
      const d = Math.hypot(c.x - P.x, c.z - P.z);
      if (!c.placed && d < 90) this.place(c);
      if (!c.placed) continue;
      if (c.type === 'nest') {
        if (!c._e && d < 70) { c._e = g.enemies.spawn('hivenode', c.x, c.z, c.lvl + 1, { elite: true, noDespawn: true }); if (c._e) { c._e.name = 'Hive Node'; this.spawnAround(c, 1, c.lvl); } }
        if (c._e && !c._e.alive) { if (c._e.hp <= 0) this.complete(c); else c._e = null; }
      } else if (c.type === 'rescue') {
        if (!c._g && c.phase === 'idle' && d < 55) { c._g = this.spawnAround(c, c.packs || 3, c.lvl, true); }
        // guards that vanished without dying (you visited a vault) come back in proportion to how many were left
        if (c._g && c.phase === 'idle' && !c._g.some((e) => e.alive) && c._g.some((e) => e.hp > 0)) { c.packs = Math.max(1, Math.ceil(3 * c._g.filter((e) => e.hp > 0).length / c._g.length)); c._g = null; continue; }
        if (c._g && c.phase === 'idle' && !c._g.some((e) => e.alive)) { c.phase = 'free'; g.hud.toast('The captive is free to go. Cut their bonds.', COLOR, 4); }
        if (c.phase === 'free' && d < 2.6) g.interactable = { label: 'Free the captive', action: () => { g.hud.toast('“Thank you. I’ll tell them at the outpost.”', '#c8d8e8', 4); this.complete(c); } };
      } else if (c.type === 'tower') {
        if (c.phase === 'idle' && d < 3.2) g.interactable = { label: 'Repair the radio tower', action: () => { c.phase = 'hold'; c.t = 0; c.waveT = 2; g.hud.toast('Rebooting the relay. Hold the area!', COLOR, 4); } };
        if (c.phase === 'hold') {
          if (d < 10) c.t += dt;
          c.waveT -= dt;
          if (c.waveT <= 0) { c.waveT = 6; const a = R.float(0, 6.28); g.spawner.spawnPack(c.x + Math.sin(a) * 22, c.z + Math.cos(a) * 22, c.lvl, { enemyOpts: { aggro: true } }); }
          if (!g.activeBoss) g.objectiveBar = { name: 'RELAY TOWER REBOOT', phaseName: d < 10 ? `${Math.ceil(TOWER_T - c.t)} s` : 'stay close!', hp: c.t, maxHp: TOWER_T };
          if (c.t >= TOWER_T) { g.objectiveBar = null; g.hud.toast('Relay online. The wasteland hears you.', COLOR, 4); this.complete(c); }
        }
      } else if (c.type === 'drop') {
        if (c.phase === 'idle' && d < 80) { c.phase = 'falling'; c.t = 0; g.hud.toast('The supply drop is coming down!', COLOR, 4); }
        if (c.phase === 'falling') {
          c.t += dt;
          if (R.next() < dt * 6) g.fx.particle(c.x + 1.5, g.gen.height(c.x, c.z) + 0.3, c.z, R.float(-0.4, 0.4), 2.5, R.float(-0.4, 0.4), 2, 0.5, 0xff5030, { g: -1, smoke: true });
          if (c.t >= 12) { c.phase = 'landed'; this.spawnAround(c, 2, c.lvl, true); g.audio.play('heavy'); }
        }
        if (c.phase === 'landed' && d < 2.6) g.interactable = { label: 'Open the supply drop', action: () => this.openDrop(c) };
      }
    }
  }

  openDrop(c) {
    const g = this.g, rng = g.lootRng;
    g.pickups.add('item', c.x, c.z + 1, 1, { item: randomItem(rng, c.lvl + 1, g.player.S.lootPct + 0.5, { minRarity: 2 }) });
    g.pickups.add('item', c.x, c.z + 1, 1, { item: randomItem(rng, c.lvl + 1, g.player.S.lootPct + 0.5) });
    g.pickups.dropAmmo(c.x, c.z + 1, rng); g.pickups.dropAmmo(c.x, c.z + 1, rng); g.pickups.add('med', c.x, c.z + 1, 1);
    this.complete(c, true);
  }

  complete(c, noItem) {
    const g = this.g, P = g.player;
    c.state = 'done'; this.done++;
    const m = Meta.load(); Meta.add(m, c.reward.iso);
    P.caps += c.reward.caps; P.addXp(12 * c.lvl);
    if (!noItem) g.pickups.add('item', P.x + 0.8, P.z + 0.8, 1, { item: randomItem(g.lootRng, c.lvl + 1, P.S.lootPct + 0.5, { minRarity: 2 }) });
    g.hud.toast(`Contract done: ${this.title(c)} · +${c.reward.iso} isotopes, +${c.reward.caps} caps`, '#ffd040', 5);
    g.audio.play('rare');
  }

  abandon(id) { const c = this.list.find((x) => x.id === id); if (c) { c.state = 'abandoned'; for (const e of this.g.enemies.list) if (e.contract === id) e.noDespawn = false; } }
  title(c) { return c.type === 'vault' ? `Salvage ${c.bname}` : c.type === 'cull' ? `Cull ${FACTION_NAMES[c.faction]}` : JOBS[c.type].name; }
  // progress for lists: kills for a cull, else the distance
  status(c) { const P = this.g.player; return c.type === 'cull' ? `${c.count}/${c.need}` : fmtDist(Math.hypot(c.x - P.x, c.z - P.z)); }

  onKill(e) {
    for (const c of this.list) {
      if (c.state !== 'active' || c.type !== 'cull' || e.def.faction !== c.faction) continue;
      c.count++;
      if (c.count >= c.need) this.complete(c);
      else if (c.count % 5 === 0) this.g.hud.toast(`Cull: ${c.count}/${c.need} ${FACTION_NAMES[c.faction]}`, COLOR, 2);
    }
  }

  render(time) {
    const g = this.g, P = g.player;
    this.captivePool.begin(); this.towerPool.begin(); this.cratePool.begin(); this.chutePool.begin();
    if (!g.inDungeon) for (const c of this.list) {
      if (c.state !== 'active' || !c.placed || Math.abs(c.x - P.x) > 70 || Math.abs(c.z - P.z) > 70) continue;
      const y = g.gen.height(c.x, c.z);
      if (c.type === 'rescue') { this.captivePool.push(c.x, y, c.z, Math.atan2(P.x - c.x, P.z - c.z), 1, 0.75, 1, 1, 1, 1); if (c.phase === 'free') g.fx.glow(c.x, y + 1.8, c.z, 0.8, 0xffd060, 0.5 + 0.3 * Math.sin(time * 5)); }
      if (c.type === 'tower') { this.towerPool.push(c.x, y, c.z, 0.3, 1, 1, 1, 1, 1, 1); g.fx.glow(c.x, y + 8.6, c.z, 1.4, 0xff3020, c.phase === 'hold' || Math.sin(time * 3) > 0 ? 0.7 : 0.15); }
      if (c.type === 'drop' && c.phase !== 'idle') {
        const h = c.phase === 'falling' ? Math.max(0, 40 * (1 - c.t / 12)) : 0;
        this.cratePool.push(c.x, y + h, c.z, 0.5, 1, 1, 1, 1, 1, 1);
        if (h > 0) this.chutePool.push(c.x, y + h + 0.9, c.z, time * 0.3, 1, 1, 1, 1, 1, 1);
        if (c.phase === 'landed') g.fx.glow(c.x, y + 1.2, c.z, 1.4, 0xffd060, 0.5);
      }
    }
    this.captivePool.end(); this.towerPool.end(); this.cratePool.end(); this.chutePool.end();
  }

  markers() {
    const g = this.g, P = g.player, out = [];
    if (g.inDungeon) return out;
    for (const c of this.active()) { if (c.type === 'cull') continue; const d = Math.hypot(c.x - P.x, c.z - P.z); if (d > 6) out.push({ x: c.x, y: 2.5, z: c.z, label: '◆ ' + this.title(c), dist: fmtDist(d), color: COLOR, always: false }); }
    return out;
  }
  mapMarkers() { return this.g.inDungeon ? [] : this.active().filter((c) => c.type !== 'cull').map((c) => ({ x: c.x, z: c.z, icon: '◆', color: COLOR })); }
}
