// World memory: graves of earlier survivors and the nemesis.
// - Every death stores the survivor's best item (`rec.legacy`) on its Hall record. Later runs place up to four
//   graves of unlooted records at the progress where they fell; searching one shows their Polaroid and returns the item.
// - The enemy type that killed you becomes your nemesis (localStorage `rad.nemesis`): a named, tougher hunter that
//   finds you a few minutes into each run, ranks up whenever it kills you again, and pays isotopes when slain.
// Daily expeditions skip both, so everyone gets the same run.
import * as THREE from 'three';
import { RNG, hash2, fx as R } from '../core/rng.js';
import { InstPool } from '../render/instancer.js';
import { simpleGeo } from '../render/models.js';
import { patchSurface } from '../render/textures.js';
import { Save } from '../core/save.js';
import { Meta } from './meta.js';
import { ENEMIES } from './enemyTypes.js';
import { itemPower, nextUid } from './loot.js';
import { fmtDist } from '../core/math.js';

const FIRST = ['Ash', 'Rook', 'Jo', 'Sam', 'Wren', 'Kit', 'Mags', 'Dez', 'Ollie', 'Rae', 'Teo', 'Bix', 'Nell', 'Cass', 'Jory', 'Lux', 'Fen', 'Indy', 'Moss', 'Tam'];
const LAST = ['Halloran', 'Voss', 'Kincaid', 'Reyes', 'Okafor', 'Brandt', 'Mercer', 'Quill', 'Novak', 'Abara', 'Lindqvist', 'Duarte', 'Sato', 'Fenwick', 'Mbeki', 'Calder', 'Ruiz', 'Hart'];
const NEM = ['Rustjaw', 'Gutter', 'Skinner', 'Hollow Jack', 'Blister', 'Old Scratch', 'Grin', 'Mother Rot', 'Widowmaker', 'Cinder', 'Marrow', 'the Pale Duke'];
const EPI = ['the Unburied', 'the Patient', 'Who Remembers', 'the Ravenous', 'the Glowing', 'Twice-Born', 'of the Ash', 'the Collector'];
export const survivorName = (seed) => { const r = new RNG(hash2(seed >>> 0, 41, 7)); return `${r.pick(FIRST)} ${r.pick(LAST)}`; };
const nemesisName = (seed) => { const r = new RNG(hash2(seed >>> 0, 13, 99)); return `${r.pick(NEM)} ${r.pick(EPI)}`; };

const NKEY = 'rad.nemesis';
export const Nemesis = {
  get() { try { return JSON.parse(localStorage.getItem(NKEY) || 'null'); } catch { return null; } },
  set(n) { try { if (n) localStorage.setItem(NKEY, JSON.stringify(n)); else localStorage.removeItem(NKEY); } catch { /* full */ } },
};

// the best item a survivor carried (stored on the Hall record)
export function legacyItem(P) {
  let best = null, bp = -1;
  for (const it of [...P.weapons, ...Object.values(P.equip)]) if (it) { const p = itemPower(it); if (p > bp) { bp = p; best = it; } }
  if (!best) return null;
  const { reloadT, magAmmo, ...copy } = best; return JSON.parse(JSON.stringify(copy));
}

export class Memory {
  constructor(game) {
    this.g = game; this.name = 'memory';
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true }); mat.onBeforeCompile = patchSurface;
    this.pool = new InstPool(game.renderer.scene, simpleGeo((g) => {
      g.add('hemi', { y: -0.02, sx: 1.4, sy: 0.55, sz: 2.1 }, 0x4a3a28, 0.12);                    // earth mound
      for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28; g.add('dode', { x: Math.sin(a) * 0.75, y: 0.05, z: Math.cos(a) * 1.1, s: 0.22 }, 0x6a6560, 0.15); }
      g.add('boxb', { x: 0, y: 0, z: -0.95, sx: 0.12, sy: 1.25, sz: 0.1 }, 0x5a4030, 0.08);        // cross
      g.add('box', { x: 0, y: 0.95, z: -0.95, sx: 0.62, sy: 0.1, sz: 0.1 }, 0x5a4030, 0.08);
      g.add('box', { x: 0.14, y: 0.78, z: -0.89, sx: 0.07, sy: 0.11, sz: 0.01, rz: 0.2 }, 0xb0b0a8); // dog tag
      g.add('hemi', { x: 0.25, y: 0.12, z: 0.35, sx: 0.42, sy: 0.4, sz: 0.44, rz: 0.5 }, 0x4a5240);  // helmet
      g.add('cyl8', { x: -0.4, y: 0.1, z: -0.6, sx: 0.09, sy: 0.14, sz: 0.09 }, 0xd8d0b8);           // candle
      g.add('cone4', { x: -0.4, y: 0.24, z: -0.6, sx: 0.05, sy: 0.1, sz: 0.05 }, 0xffb040, 0, 1.8);
    }, { tex: true }), mat, 4, { shadow: true });
    this.graves = []; this.nem = null;
  }

  reset() { this.graves = []; this.nem = null; this.nemT = 0; this.nemDone = false; this.nemE = null; }

  // called by Game.newRun once the world exists
  start() {
    const g = this.g;
    this.reset();
    if (g.daily) return;
    this.nem = Nemesis.get();
    this.nemT = g.mode === 'expedition' ? 150 : 240; // seconds before it finds you
    const recs = Save.hall().filter((r) => (!r.won || r.fell) && r.legacy && !r.looted && r.prog > 60).slice(0, 4);
    const gen = g.gen, E = gen.epicenter, ea = Math.atan2(E.x, E.z);
    for (const r of recs) {
      const rr = new RNG(hash2(g.seed, Math.floor(r.date / 1000) & 0xffffff, 5));
      const d = Math.min(gen.epiDist - 120, Math.max(70, r.prog / (gen.span || 1))), a = ea + rr.float(-0.45, 0.45);
      this.graves.push({ date: r.date, x: Math.sin(a) * d, z: Math.cos(a) * d, placed: false, looted: false, name: r.name || 'A survivor' });
    }
  }

  save() { return { graves: this.graves, nem: this.nem, nemT: this.nemT, nemDone: this.nemDone }; }
  load(d) { if (!d) return; this.graves = d.graves || []; this.nem = d.nem || null; this.nemT = d.nemT ?? 240; this.nemDone = !!d.nemDone; this.nemE = null; }

  // move a grave to a clear spot once its ground is loaded (off roads, pools and props)
  place(gr) {
    const g = this.g, gen = g.gen, w = g.world;
    for (let k = 0; k < 60; k++) {
      const a = k * 2.4, rr = k * 0.9, x = gr.x + Math.sin(a) * rr, z = gr.z + Math.cos(a) * rr;
      if (!w.isLoaded(x, z)) return;
      if (w.pointBlocked(x, z, 1.4) || gen.pool(x, z) > 0.02 || gen.road(x, z) > 0.3 || g.camps.isSafeAt(x, z)) continue;
      gr.x = x; gr.z = z; gr.placed = true; return;
    }
    gr.placed = true;
  }

  update(dt) {
    const g = this.g, P = g.player;
    if (g.inDungeon || P.dead) return;
    for (const gr of this.graves) {
      if (gr.looted) continue;
      const d = Math.hypot(gr.x - P.x, gr.z - P.z);
      if (!gr.placed && d < 90) this.place(gr);
      if (gr.placed && d < 2.6 && !g.interactable) g.interactable = { label: `Search the grave of ${gr.name}`, action: () => this.search(gr) };
    }
    // the nemesis comes looking for you
    if (this.nem && !this.nemDone && !this.nemE && g.state === 'play') {
      this.nemT -= dt;
      if (this.nemT <= 0 && !g.activeBoss && !g.safeZone) { if (!this.spawnNemesis()) this.nemT = 8; }
    }
    if (this.nemE && !this.nemE.alive && !this.nemDone) this.nemE = null; // despawned somehow: it will come back
  }

  spawnNemesis() {
    const g = this.g, P = g.player, N = this.nem, def = ENEMIES[N.type];
    if (!def) { this.nemDone = true; return true; }
    const lvl = g.gen.areaLevel(P.x, P.z) + 1 + N.rank;
    for (let t = 0; t < 12; t++) {
      const a = R.float(0, 6.28), x = P.x + Math.sin(a) * 22, z = P.z + Math.cos(a) * 22;
      if (!g.world.isLoaded(x, z) || g.world.pointBlocked(x, z, 1.5)) continue;
      const e = g.enemies.spawn(N.type, x, z, lvl, { elite: true, hpMul: 3 + N.rank * 1.5, scaleMul: 1.45, aggro: true, noDespawn: true });
      if (!e) return false;
      e.nemesis = true; e.alpha = true; e.name = N.name; e.phaseName = `Nemesis · rank ${N.rank}`; e.dmg *= 1.15 + 0.15 * N.rank; e.xp *= 5; e.speed *= 1.08; e.r *= 1.25;
      g.activeBoss = e; this.nemE = e;
      g.hud.toast(`${N.name} has picked up your trail.`, '#ff4030', 6);
      g.audio.play('bossRoar');
      return true;
    }
    return false;
  }

  onKill(e) {
    if (!e.nemesis) return;
    const g = this.g, N = this.nem, bounty = 40 + 40 * (N?.rank || 1);
    this.nemDone = true; this.nemE = null;
    if (g.activeBoss === e) g.activeBoss = null;
    Nemesis.set(null);
    const m = Meta.load(); Meta.add(m, bounty);
    g.isoBounty = (g.isoBounty || 0) + bounty;
    g.pickups.dropFromEnemy({ ...e, boss: true });
    g.hud.toast(`Nemesis slain: ${e.name}! +${bounty} isotopes`, '#ffd040', 6);
    g.audio.play('rare');
  }

  // the player died: the killer becomes (or ranks up) the nemesis
  onPlayerDeath(killer) {
    const g = this.g;
    if (g.daily || !killer || killer.boss || killer.lair || !ENEMIES[killer.type]) return;
    const N = Nemesis.get();
    if (killer.nemesis && N) { N.rank = Math.min(6, N.rank + 1); N.kills = (N.kills || 1) + 1; Nemesis.set(N); return N; }
    if (!N) { const n = { type: killer.type, name: nemesisName(g.seed ^ Math.floor(g.time)), rank: 1, kills: 1, since: Date.now() }; Nemesis.set(n); return n; }
    return null;
  }

  search(gr) {
    const g = this.g, rec = Save.hall().find((r) => r.date === gr.date);
    g.state = 'grave'; g.input.endJoy();
    g.screens.grave(rec || { name: gr.name }, () => {
      gr.looted = true;
      if (rec?.legacy) { // the item comes back at least at this area's level
        const it = { ...rec.legacy, uid: nextUid(), ilvl: Math.max(rec.legacy.ilvl || 1, g.gen.areaLevel(gr.x, gr.z)) };
        if (it.kind === 'weapon') it.magAmmo = undefined;
        g.pickups.add('item', gr.x + 0.6, gr.z + 1.2, 1, { item: it });
      }
      Save.markLooted(gr.date);
      g.resume();
    });
  }

  render(time) {
    const g = this.g, P = g.player, dark = g.inDungeon ? 0 : g.env.nightAmt;
    this.pool.begin();
    if (!g.inDungeon) for (const gr of this.graves) {
      if (!gr.placed || gr.looted || Math.abs(gr.x - P.x) > 70 || Math.abs(gr.z - P.z) > 70) continue;
      const y = g.gen.height(gr.x, gr.z);
      this.pool.push(gr.x, y, gr.z, 0.4, 1, 1, 1, 1, 1, 1);
      g.fx.glow(gr.x - 0.4 * Math.cos(0.4) - 0.6 * Math.sin(0.4), y + 0.32, gr.z + 0.4 * Math.sin(0.4) - 0.6 * Math.cos(0.4), 0.9 + 0.6 * dark, 0xffb040, (0.4 + 0.5 * dark) * (0.85 + 0.15 * Math.sin(time * 9 + gr.x)));
    }
    this.pool.end();
  }

  markers() {
    const g = this.g, P = g.player, out = [];
    if (g.inDungeon) return out;
    for (const gr of this.graves) { if (gr.looted) continue; const d = Math.hypot(gr.x - P.x, gr.z - P.z); if (d < 130 && d > 4) out.push({ x: gr.x, y: 2, z: gr.z, icon: 'grave', label: gr.name, dist: fmtDist(d), color: '#d8d0c0' }); }
    return out;
  }
  mapMarkers() { const g = this.g; if (g.inDungeon) return []; return this.graves.filter((gr) => !gr.looted).map((gr) => ({ x: gr.x, z: gr.z, icon: 'grave', color: '#d8d0c0' })); }
}
