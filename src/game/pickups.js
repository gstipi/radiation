// Pickups: XP orbs, ammo, consumables, scrap, caps and item drops.
import * as THREE from 'three';
import { InstPool } from '../render/instancer.js';
import { simpleGeo } from '../render/models.js';
import { fx as R, RNG } from '../core/rng.js';
import { AMMO } from './weapons.js';
import { RARITY, randomItem } from './loot.js';
import { MAX_MEDS, MAX_ANTIRAD } from './player.js';

const KIND_COLOR = { ammo: 0xc8a040, med: 0xe04040, antirad: 0xe08a20, scrap: 0x8a8a8a, caps: 0xd0b040, grenade: 0x4a6a3a };

export class Pickups {
  constructor(game) {
    this.g = game; this.list = [];
    const scene = game.renderer.scene;
    const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
    this.orbPool = new InstPool(scene, new THREE.OctahedronGeometry(0.18, 0), new THREE.MeshBasicMaterial(), 256);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.boxPool = new InstPool(scene, simpleGeo((g) => { g.add('boxb', { sx: 0.5, sy: 0.32, sz: 0.36 }, 0xffffff); g.add('box', { y: 0.33, sx: 0.52, sy: 0.04, sz: 0.2 }, 0x8a8a8a); }), mat, 32);
    this.bagPool = new InstPool(scene, simpleGeo((g) => { g.add('ico', { y: 0.3, sx: 0.65, sy: 0.55, sz: 0.55 }, 0x6a5a40); g.add('box', { y: 0.6, sx: 0.15, sy: 0.15, sz: 0.15 }, 0x4a3a2a); }), mat, 32);
    const beamGeo = new THREE.CylinderGeometry(0.12, 0.25, 4, 6, 1, true); beamGeo.translate(0, 2, 0);
    this.beamPool = new InstPool(scene, beamGeo, new THREE.MeshBasicMaterial({ ...add, side: THREE.DoubleSide, forceSinglePass: true }), 32);
  }
  reset() { this.list.length = 0; }
  // Loot on the ground (not XP). In a vault you resume outside its door, so its items wait there (as in Bunkers.exit).
  save() {
    const g = this.g, pack = (p, x = p.x, z = p.z) => ({ k: p.kind, x: +x.toFixed(1), z: +z.toFixed(1), v: p.value, a: p.ammo, i: p.item, t: Math.round(p.t) });
    if (!g.inDungeon) return this.list.filter((p) => p.kind !== 'xp').map((p) => pack(p));
    const E = g.dungeon.E;
    return (g.bunkers.savedPickups || []).filter((p) => p.kind !== 'xp').map((p) => pack(p)).concat(this.list.filter((p) => p.kind === 'item').map((p, i) => pack(p, E.x + Math.sin(i * 2.4) * 1.2, E.z + 2.8 + Math.cos(i * 2.4) * 0.8)));
  }
  load(d) { for (const p of d || []) if (p.k !== 'item' || p.i) this.add(p.k, p.x, p.z, p.v, { ammo: p.a, item: p.i, t: p.t || 0, h: 0, vy: 0, vx: 0, vz: 0 }); }

  add(kind, x, z, value = 1, extra = {}) {
    const y = this.g.world.gen.height(x, z);
    const p = { kind, x, z, y, h: 0.6, vy: 3 + R.float(0, 2), vx: R.float(-1.5, 1.5), vz: R.float(-1.5, 1.5), value, t: 0, ox: x, oz: z, ok: false, ...extra };
    if (this.list.length >= 350) this.trim(); // full: make room (never hide new drops in some far-away orb)
    this.list.push(p);
    return p;
  }

  // drop the stalest pickup, preferring ones left far behind; rare-or-better items are kept
  trim() {
    const P = this.g.player; let bi = -1, bs = -1;
    for (let i = 0; i < this.list.length; i++) {
      const p = this.list[i];
      if (p.kind === 'item' && p.item.rarity >= 2) continue;
      const s = p.t + (Math.hypot(p.x - P.x, p.z - P.z) > 30 ? 1e4 : 0);
      if (s > bs) { bs = s; bi = i; }
    }
    if (bi >= 0) { this.list[bi] = this.list[this.list.length - 1]; this.list.pop(); }
  }

  dropXp(x, z, total) {
    let n = Math.min(6, Math.max(1, Math.round(Math.log2(total + 1))));
    for (let i = 0; i < n; i++) this.add('xp', x, z, total / n);
  }

  dropFromEnemy(e) {
    const g = this.g, P = g.player, S = P.S, D = g.diff;
    const luck = S.lootPct + (D.loot - 1);
    const rng = g.lootRng;
    const lvl = e.level;
    const dm = e.def.drops || 1;
    let items = 0;
    if (e.boss) items = rng.int(3, 5);
    else if (e.elite) items = rng.chance(0.5) ? 2 : 1;
    else if (rng.chance(0.032 * dm * (1 + luck) * (g.modeDef?.loot || 1))) items = 1;
    for (let i = 0; i < items; i++) {
      const it = randomItem(rng, lvl, luck + (e.elite ? 0.6 : 0) + (e.boss ? 1.5 : 0), { minRarity: e.boss ? 2 : e.elite ? 1 : 0 });
      this.add('item', e.x + R.float(-0.6, 0.6), e.z + R.float(-0.6, 0.6), 1, { item: it });
    }
    // Supplies taper with distance: full rates up to area ~6, about half by area 26+. Ammo also
    // thins out while every equipped ammo type is mostly full, so reserves don't sit at the cap.
    const taper = 1 - 0.5 * Math.min(1, Math.max(0, (lvl - 6) / 20));
    const full = P.wr.some((w) => w && w.ammo) && P.wr.every((w) => !w || !w.ammo || P.ammo[w.ammo] >= AMMO[w.ammo].max * 0.75);
    const sup = (g.modeDef?.supply || 1) * (g.conds?.scarce ? 0.5 : 1); // expeditions: more supplies per kill; Scarcity: half
    if (rng.chance((0.27 * dm * taper * sup + (e.elite ? 0.5 : 0)) * (full ? 0.35 : 1))) this.dropAmmo(e.x, e.z, rng);
    if (rng.chance(0.015 * taper * sup + (e.elite ? 0.2 : 0) + (e.boss ? 1 : 0))) this.add('med', e.x, e.z, 1);
    // Rad-X is need-based: scarce while clean, common once radiation has built up
    if (rng.chance(0.004 + Math.min(0.04, Math.max(0, P.rad - 250) / 12000) + (P.radRate > 1 ? 0.01 : 0) + (e.boss ? 1 : 0))) this.add('antirad', e.x, e.z, 1);
    if (rng.chance((e.def.metal ? 0.35 : 0.1) * sup)) this.add('scrap', e.x, e.z, rng.int(1, 3) + Math.floor(lvl / 6));
    if (rng.chance((e.def.faction === 'raider' ? 0.35 : 0.08) * sup)) this.add('caps', e.x, e.z, rng.int(2, 6) + lvl);
  }

  dropAmmo(x, z, rng) {
    const P = this.g.player;
    // weighted toward ammo used by equipped weapons, and toward what's running low
    const types = Object.keys(AMMO);
    const used = new Set(P.wr.filter((w) => w && w.ammo).map((w) => w.ammo));
    const t = rng.weighted(types, (k) => (used.has(k) ? 6 * Math.max(0.1, 1.5 - (P.ammo[k] / AMMO[k].max) * 1.4) : 0.3));
    const [a, b] = AMMO[t].drop;
    this.add('ammo', x, z, Math.round(rng.int(a, b) * (1 + P.level * 0.02)), { ammo: t });
  }

  update(dt) {
    const g = this.g, P = g.player;
    const pr = P.S.pickupR;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.t += dt;
      if (p.vy !== 0 || p.h > 0) { // pop physics: walls and props stop the sideways hop
        p.vy -= 18 * dt; p.h += p.vy * dt;
        const nx = p.x + p.vx * dt, nz = p.z + p.vz * dt;
        if (g.world.pointBlocked(nx, nz, 0.15)) { p.vx = 0; p.vz = 0; } else { p.x = nx; p.z = nz; }
        if (p.h <= 0) { p.h = 0; p.vy = p.vy < -2 ? -p.vy * 0.3 : 0; p.vx *= 0.5; p.vz *= 0.5; if (p.vy === 0) { p.vx = 0; p.vz = 0; } }
        p.y = g.world.gen.height(p.x, p.z);
      } else if (!p.ok) this.place(p);
      if (P.dead) continue;
      const dx = P.x - p.x, dz = P.z - p.z, d = Math.hypot(dx, dz);
      const auto = p.kind !== 'item';
      // only home in on the player when the pickup can actually be taken (full ammo / max medkits stay put)
      const takeable = auto && this.canTake(p);
      if (!takeable) p.magnet = false;
      if (takeable && (d < (p.kind === 'xp' ? pr : pr * 1.6) || p.magnet || (p.kind === 'xp' && p.t > 3 && d < 25)) && p.t > 0.3) {
        p.magnet = true;
        const sp = 6 + Math.min(p.t, 6) * 4;
        p.x += (dx / d) * sp * dt * Math.min(1, d * 2 + 0.5); p.z += (dz / d) * sp * dt * Math.min(1, d * 2 + 0.5);
      }
      if (d < (auto ? 0.6 : 1.1) && p.t > 0.25) {
        if (this.collect(p)) { this.list[i] = this.list[this.list.length - 1]; this.list.pop(); continue; }
        if (auto && (!this.fullHint || performance.now() - this.fullHint > 4000)) { this.fullHint = performance.now(); g.overlay.text(P.x, P.y + 2.2, P.z, this.fullText(p), '#a09880', 13); }
      }
      // supplies fade after 4 min; items you left behind (over 100 m away, 5 min old) too, except epic and legendary
      if (p.kind !== 'item' ? p.t > 240 : p.t > 300 && d > 100 && p.item.rarity < 3) { this.list[i] = this.list[this.list.length - 1]; this.list.pop(); }
    }
  }

  // Once a pickup has landed, make sure the player can reach it: if no player-sized spot is free at
  // it (dropped into a rock, a bunker wall block, a car...), move it to the nearest free spot, preferring
  // spots with a clear line back to where it dropped so it stays on the same side of a wall.
  place(p) {
    const W = this.g.world, pad = this.g.player.r + 0.05;
    p.ok = true;
    if (!W.pointBlocked(p.x, p.z, pad)) return;
    const ox = p.ox ?? p.x, oz = p.oz ?? p.z;
    let fb = null;
    for (let rr = 0.3; rr <= 5; rr += 0.3) {
      const n = Math.ceil(rr * 9);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rr, x = p.x + Math.sin(a) * rr, z = p.z + Math.cos(a) * rr;
        if (W.pointBlocked(x, z, pad)) continue;
        if (!W.lineBlocked(ox, oz, x, z)) { p.x = x; p.z = z; p.y = W.gen.height(x, z); return; }
        if (!fb) fb = [x, z];
      }
    }
    if (fb) { p.x = fb[0]; p.z = fb[1]; p.y = W.gen.height(fb[0], fb[1]); }
  }

  canTake(p) {
    const P = this.g.player;
    switch (p.kind) {
      case 'ammo': return P.ammo[p.ammo] < AMMO[p.ammo].max;
      case 'med': return P.meds < MAX_MEDS;
      case 'antirad': return P.antirad < MAX_ANTIRAD;
      case 'grenade': return P.grenades < P.grenadeMax;
      default: return true;
    }
  }
  fullText(p) { return p.kind === 'ammo' ? `${AMMO[p.ammo].name} full` : p.kind === 'med' ? 'Medkits full' : p.kind === 'antirad' ? 'Rad-X full' : 'Full'; }

  collect(p) {
    const g = this.g, P = g.player;
    switch (p.kind) {
      case 'xp': P.addXp(p.value); g.audio.play('pickup'); return true;
      case 'ammo': { const got = P.addAmmo(p.ammo, p.value); if (got <= 0) return false; g.overlay.text(P.x, P.y + 2, P.z, `+${got} ${AMMO[p.ammo].name}`, '#e0c060'); g.audio.play('reload'); return true; }
      case 'med': if (P.meds >= MAX_MEDS) return false; P.meds++; g.overlay.text(P.x, P.y + 2, P.z, '+1 Medkit', '#ff7070'); g.audio.play('item'); return true;
      case 'antirad': if (P.antirad >= MAX_ANTIRAD) return false; P.antirad++; g.overlay.text(P.x, P.y + 2, P.z, '+1 Rad-X', '#ffa040'); g.audio.play('item'); return true;
      case 'scrap': P.scrap += p.value; g.overlay.text(P.x, P.y + 2, P.z, `+${p.value} scrap`, '#b0b0b0'); g.audio.play('pickup'); return true;
      case 'caps': P.caps += p.value; g.overlay.text(P.x, P.y + 2, P.z, `+${p.value} caps`, '#e0c040'); g.audio.play('pickup'); return true;
      case 'grenade': if (P.grenades >= P.grenadeMax) return false; P.grenades++; g.audio.play('item'); return true;
      case 'item': return g.inventory.pickup(p.item);
    }
    return true;
  }

  render(time) {
    const g = this.g;
    this.orbPool.begin(); this.boxPool.begin(); this.bagPool.begin(); this.beamPool.begin();
    const c = new THREE.Color();
    for (const p of this.list) {
      const bob = Math.sin(time * 3 + p.x) * 0.1;
      const y = p.y + p.h;
      if (p.kind === 'xp') {
        const v = p.value, col = v > 60 ? [0.9, 0.5, 1.0] : v > 15 ? [0.4, 0.7, 1.0] : [0.5, 1.0, 0.4];
        const s = Math.min(2, 0.8 + Math.log10(v + 1) * 0.5);
        this.orbPool.push(p.x, y + 0.4 + bob, p.z, time * 2, s, s, s, col[0], col[1], col[2]);
        g.fx.glow(p.x, y + 0.4 + bob, p.z, s * 0.9, v > 60 ? 0xe080ff : v > 15 ? 0x60b0ff : 0x80ff60, 0.7);
      } else if (p.kind === 'item') {
        c.set(RARITY[p.item.rarity].color);
        this.bagPool.push(p.x, y, p.z, p.t, 1, 1, 1, c.r * 0.6 + 0.4, c.g * 0.6 + 0.4, c.b * 0.6 + 0.4);
        const k = 0.35 + 0.15 * Math.sin(time * 4);
        if (p.item.rarity > 0) this.beamPool.push(p.x, y, p.z, 0, 1, 0.6 + p.item.rarity * 0.35, 1, c.r * k, c.g * k, c.b * k);
        g.fx.shadow(p.x, p.y, p.z, 0.4);
      } else {
        c.setHex(KIND_COLOR[p.kind] ?? 0xffffff);
        this.boxPool.push(p.x, y + 0.05 + Math.max(0, bob), p.z, time + p.x, 1, 1, 1, c.r, c.g, c.b);
        g.fx.glow(p.x, y + 0.35, p.z, 1.1, KIND_COLOR[p.kind] ?? 0xffffff, 0.35);
      }
    }
    this.orbPool.end(); this.boxPool.end(); this.bagPool.end(); this.beamPool.end();
  }
}
