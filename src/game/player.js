// Player: movement, dash, auto-aim/fire, reload, consumables, radiation, leveling, rig animation.
import * as THREE from 'three';
import { buildPlayer, buildWeaponMesh } from '../render/models.js';
import { MUT_AT, mutMods, mutFlags } from './mutations.js';
import { computeStats } from './stats.js';
import { perkMods } from './perks.js';
import { itemMods, weaponRuntime, nextUid, RARITY } from './loot.js';
import { AMMO, WEAPONS } from './weapons.js';
import { fx as R } from '../core/rng.js';

export const xpForLevel = (L) => Math.round(12 * Math.pow(L, 1.8) + 10);
export const MAX_MEDS = 5, MAX_ANTIRAD = 3;
const FISTS = { uid: -1, kind: 'weapon', base: 'fists', ilvl: 1, rarity: 0, affixes: [], name: 'Bare Fists' };
// Weapon slots: ranged main/off hand, melee main/off hand. A two-handed weapon in a main slot
// leaves that set's off hand empty. The survivor switches sets automatically.
export const R1 = 0, R2 = 1, M1 = 2, M2 = 3;
const RANGED = [R1, R2], MELEE = [M1, M2];
const DUAL_PENALTY = 0.15;

export class Player {
  constructor(game) {
    this.g = game;
    this.rig = buildPlayer();
    game.renderer.scene.add(this.rig.root);
    this.reset();
  }

  reset() {
    this.x = 0; this.z = 0; this.y = 0; this.vx = 0; this.vz = 0; this.kx = 0; this.kz = 0; this.r = 0.45; this.yaw = 0.8;
    this.level = 1; this.xp = 0; this.perks = {}; this.pendingLevels = 0;
    this.weapons = [null, null, null, null]; this.mode = 'ranged'; this.cd = [0, 0, 0, 0]; this.altR = R1; this.altM = M1; this.swingDir = 1; this.drawBonusT = 0; this.nearT = 0; this.nearD = 99;
    this.equip = { armor: null, helmet: null, trinket1: null, trinket2: null };
    this.backpack = []; this.backpackMax = 16;
    this.ammo = {}; for (const k in AMMO) this.ammo[k] = 0;
    this.meds = 3; this.antirad = 1; this.scrap = 0; this.caps = 0;
    this.grenades = 2; this.grenadeT = 0;
    this.rad = 0; this.radRate = 0; this.radNet = 0; this.radLast = null; this.dead = false; this.burnT = 0; this.burnDps = 0;
    this.muts = []; this.mutFlags = {}; this.mutTier = 0; this.pendingMuts = 0; this.revived = false; this.auraT = 0;
    this.dashCharges = 1; this.dashT = 0; this.dashCd = 0; this.invuln = 0; this.dashDir = { x: 0, z: 1 };
    this.target = null; this.targetT = 0; this.swingT = 0; this.recoil = 0; this.recoilSide = 0; this.walk = 0; this.spin = 0;
    this.idleT = 0; this.healHot = 0; this.hurtFlash = 0; this.noise = 0; this.frenzyStacks = 0; this.frenzyT = 0;
    this.buffs = []; this.kills = 0; this.dmgTaken = 0;
    this.recalc(true);
  }

  // primary item / runtime of the active set (for HUD and movement slowdown)
  get weapon() { const set = this.mode === 'melee' ? MELEE : RANGED; return this.weapons[set[0]] || this.weapons[set[1]] || null; }
  activeHands() { const set = this.mode === 'melee' ? MELEE : RANGED; return set.filter((i) => this.weapons[i]); }
  hasAmmo(i) { const it = this.weapons[i]; return !!it && ((it.magAmmo ?? 0) > 0 || this.ammo[this.wr[i].ammo] > 0); }
  canFire(i) { const it = this.weapons[i]; return !!it && (it.magAmmo ?? 0) > 0 && !(it.reloadT > 0); }
  isTwoHanded(i) { const it = this.weapons[i]; return !!it && WEAPONS[it.base].hands === 2; }

  recalc(fill = false) {
    const prevMax = this.S ? this.maxHp : 0, frac = prevMax ? this.hp / prevMax : 1;
    const sources = [perkMods(this.perks), { maxHp: (this.level - 1) * 3 }, this.g.runMeta?.mods, this.g.conds?.glass ? { dmgPct: 0.5, maxHpPct: -0.5 } : null, mutMods(this.muts)]; // + Shelter upgrades, Glass Cannon, mutations
    this.mutFlags = mutFlags(this.muts);
    for (const k in this.equip) if (this.equip[k]) sources.push(itemMods(this.equip[k]));
    for (const w of this.weapons) if (w) sources.push(itemMods(w));
    for (const b of this.buffs) sources.push(b.mods);
    this.S = computeStats(sources);
    this.S.regen += this.g.diff.regen || 0;
    this.baseMaxHp = this.S.maxHpTotal;
    this.wr = this.weapons.map((w) => (w ? weaponRuntime(w, this.S) : null));
    this.updateLook();
    this.fistsR = weaponRuntime(FISTS, this.S);
    // dual wielding: mild spread/reload penalty (removed by Akimbo) plus dual-wield perk bonuses
    this.dualR = !!(this.wr[R1] && this.wr[R2]); this.dualM = !!(this.wr[M1] && this.wr[M2]);
    const pen = DUAL_PENALTY * Math.max(0, 1 - this.S.akimbo);
    if (this.dualR) for (const i of RANGED) { const w = this.wr[i]; w.spread *= 1 + pen; w.reload *= 1 + pen; w.rate *= 1 + this.S.dualRate; w.crit += this.S.dualCrit; w.dual = true; }
    if (this.dualM) for (const i of MELEE) { const w = this.wr[i]; w.rate *= 1 + this.S.twinRate; w.bleed += this.S.twinRate * 0.6; w.dual = true; }
    this.dashMax = this.S.dashCharges;
    this.grenadeMax = 2 + this.S.grenadeCount;
    if (fill) { this.hp = this.maxHp; this.dashCharges = this.dashMax; }
    else this.hp = frac * this.maxHp; // same fraction as before: taking gear off and on again never heals or hurts
    this.hp = Math.min(this.hp, this.maxHp);
    this.buildWeaponMesh();
  }
  get maxHp() { return Math.max(10, Math.round(this.baseMaxHp * (1 - Math.min(0.85, this.rad / 1000 * 0.85)))); }

  buildWeaponMesh() {
    const rig = this.rig, hands = this.activeHands();
    const key = this.mode + ':' + hands.map((i) => this.weapons[i].uid).join(',');
    if (rig.weaponSlot.userData.key === key) return;
    rig.weaponSlot.userData.key = key;
    for (const slot of [rig.weaponSlot, rig.weaponSlotL]) while (slot.children.length) { const c = slot.children.pop(); c.geometry?.dispose(); }
    const main = hands[0] !== undefined ? this.wr[hands[0]] : this.fistsR, off = hands[1] !== undefined ? this.wr[hands[1]] : null;
    if (main.base.model.kind !== 'none') rig.weaponSlot.add(buildWeaponMesh(main.base, rig.mat));
    if (off) rig.weaponSlotL.add(buildWeaponMesh(off.base, rig.mat));
    rig.weaponSlot.position.x = off ? 0.16 : 0.1;
  }

  curRuntime() { const h = this.activeHands(); return h.length ? this.wr[h[0]] : this.fistsR; }

  // Low-level slot assignment. Keeps sets tidy: an off hand is only used next to a one-handed main weapon.
  // Outfit follows the worn armor and helmet; rare-or-better pieces show an accent in their colour.
  updateLook() {
    const a = this.equip.armor, h = this.equip.helmet;
    const acc = (it) => (it && it.rarity >= 2 ? new THREE.Color(RARITY[it.rarity].color).getHex() : null);
    this.rig.setLook({ armor: a ? a.base : 'none', helmet: h ? h.base : 'none', accA: acc(a), accH: acc(h) });
  }

  // Weapon feel per shot, scaled by its punch (damage x pellets): arm recoil animation (kick back,
  // muzzle flip, a slight shoulder rock), bigger muzzle flash with smoke, ejected casings.
  shotFeel(w, mx, my, mz, sy, cy, side) {
    const g = this.g, b = w.base || w, punch = Math.max(0.15, Math.min(1.4, (b.dmg * (b.pellets || 1)) / 30)); // by weapon type, not item level
    this.lastPunch = punch;
    // recoil is an animation of the arms only: the player and the camera stay put
    this.recoil = Math.min(1, Math.max(this.recoil, 0.35 + 0.45 * punch));
    this.recoilSide = side > 0 ? 1 : side < 0 ? -1 : 0;
    if (punch > 1.1) g.renderer.addShake(0.02 * punch); // only launchers and anti-materiel rifles thump the screen a little
    if (w.proj !== 'flame') {
      const col = w.proj === 'laser' ? 0xff6040 : w.proj === 'rail' || w.proj === 'arc' ? 0x60c0ff : 0xffc060;
      g.fx.flash(mx, my, mz, (w.proj === 'pellet' ? 0.9 : 0.5) * (0.8 + punch * 0.5), col, 0.05 + 0.02 * punch);
      g.fx.flash(mx + sy * 0.25, my, mz + cy * 0.25, 0.35 + 0.3 * punch, 0xfff0c0, 0.03);
      g.fx.light(0, mx, my + 0.3, mz, 0xffb060, 2.5 + punch * 2.5, 0.06);
      if (punch > 0.6 || w.proj === 'pellet') for (let i = 0; i < 2; i++) g.fx.particle(mx, my, mz, sy * R.float(0.5, 1.5), R.float(0.2, 0.6), cy * R.float(0.5, 1.5), R.float(0.5, 0.9), 0.25 + 0.15 * punch, 0x8a8478, { g: -0.4, drag: 3, smoke: true });
    }
    if (w.proj === 'bullet' || w.proj === 'pellet' || w.family === 'sniper' && w.proj !== 'laser' && w.proj !== 'rail') { // casing out of the right side of the gun
      const rx = cy, rz = -sy, ex = this.x + sy * 0.45 + cy * side, ez = this.z + cy * 0.45 - sy * side, s = R.float(2, 3.2);
      g.fx.particle(ex + rx * 0.12, my + 0.05, ez + rz * 0.12, rx * s + sy * R.float(-0.6, 0.3), R.float(2.5, 3.8), rz * s + cy * R.float(-0.6, 0.3), R.float(0.9, 1.4), w.proj === 'pellet' ? 0.07 : 0.045, w.proj === 'pellet' ? 0xa83020 : 0xd0a440, { g: 14, drag: 0.6, ground: this.y + 0.03, shrink: false });
    }
  }

  setWeapon(slot, item) {
    const old = this.weapons[slot];
    this.weapons[slot] = item;
    if (item && item.magAmmo === undefined) item.magAmmo = WEAPONS[item.base].mag || 0;
    for (const [m, o] of [[R1, R2], [M1, M2]]) if (!this.weapons[m] && this.weapons[o]) { this.weapons[m] = this.weapons[o]; this.weapons[o] = null; }
    this.recalc();
    return old;
  }

  addAmmo(type, n) { const m = AMMO[type].max; const before = this.ammo[type]; this.ammo[type] = Math.min(m, this.ammo[type] + n); return this.ammo[type] - before; }
  addXp(n) {
    this.xp += n * (1 + this.S.xpPct) * this.g.diff.xp * (this.g.modeDef?.xp || 1);
    while (this.xp >= xpForLevel(this.level)) { this.xp -= xpForLevel(this.level); this.level++; this.pendingLevels++; this.recalc(); }
  }
  heal(n, silent) {
    if (this.dead) return;
    const before = this.hp; this.hp = Math.min(this.maxHp, this.hp + n);
    if (!silent && this.hp - before >= 1) this.g.overlay.text(this.x, this.y + 2.2, this.z, '+' + Math.round(this.hp - before), '#7aff7a');
  }
  addRad(n) { this.rad = Math.min(1000, this.rad + n * (1 - Math.min(0.9, this.S.radResist))); }
  knock(vx, vz) { this.kx += vx; this.kz += vz; }
  // set on fire (enemy flamers): damage over time, refreshed by further hits
  ignite(dps, dur) { if (this.mutFlags.fireWeak) dps *= 1.5; const on = this.burnT > 0; this.burnDps = on ? Math.max(this.burnDps, dps) : dps; this.burnT = Math.max(this.burnT || 0, dur); }

  hurt(dmg, sx, sz, o = {}) {
    if (this.dead || this.invuln > 0 || this.g.godMode || this.g.time < this.g.safeUntil) return 0; // safeUntil: the moments after a win
    if (!o.dot && R.next() < Math.min(0.6, this.S.dodge)) { this.g.overlay.text(this.x, this.y + 2, this.z, 'DODGE', '#c0e0ff'); return 0; }
    const red = Math.min(0.75, this.S.armor / (this.S.armor + 50 + this.level * 5));
    dmg *= 1 - red;
    const V = this.g.vehicle;
    if (V && V.driving) { this.g.vehicles.damageVehicle(V, dmg * 0.5); dmg *= 0.55; }
    this.hp -= dmg; this.dmgTaken += dmg;
    this.hurtFlash = Math.min(1, this.hurtFlash + 0.25 + dmg / this.maxHp * 2);
    if (!o.dot) {
      this.g.audio.play('hurt'); this.g.renderer.addShake(Math.min(0.6, 0.12 + dmg / this.maxHp * 2));
      this.g.fx.burst(this.x, this.y + 1, this.z, 4 + Math.min(6, Math.round(dmg / 6)), 0x8a1a12, { speed: 3.5, life: 0.55, ground: this.y, stain: true });
      this.lastHitBy = o.src?.name || (o.blast ? 'an explosion' : 'the wasteland'); this.lastHitSrc = o.src?.type ? o.src : null;
    }
    this.g.overlay.number(this.x, this.y + 2, this.z, dmg, false, 'player');
    if (this.hp <= 0) { this.hp = 0; this.killer = (o.src?.type ? o.src : null) || (o.dot ? this.lastHitSrc : null); this.die(o.src?.name || (o.blast ? 'an explosion' : this.lastHitBy) || 'the wasteland'); }
    return dmg;
  }
  die(cause) {
    if (this.dead) return;
    if (this.mutFlags.revive && !this.revived) { // Second Heart
      this.revived = true; this.hp = this.maxHp * 0.5; this.invuln = 2.5; this.burnT = 0;
      const g = this.g; g.fx.burst(this.x, this.y + 1, this.z, 30, 0x9aff40, { glow: true, speed: 6, up: 5, life: 0.9 }); g.fx.ring(this.x, this.y + 0.1, this.z, 5, 0x9aff40, 0.5, { grow: true });
      g.hud.toast('Your second heart kicks in.', '#9aff40', 4); g.audio.play('heal'); return;
    }
    this.dead = true; this.cause = cause;
    this.g.onPlayerDeath(cause);
  }

  update(dt, input) {
    const g = this.g, S = this.S, world = g.world;
    if (this.dead) { this.rig.body.rotation.x = Math.min(Math.PI / 2, this.rig.body.rotation.x + dt * 3); this.rig.body.position.y = Math.max(-0.3, this.rig.body.position.y - dt); return; }
    this.updateMode(dt);
    const w = this.curRuntime();
    // --- movement ---
    const md = g.renderer.screenToWorldDir(input.move.x, input.move.y, { x: 0, z: 0 });
    const mag = Math.hypot(input.move.x, input.move.y);
    let speed = 5 * (1 + S.speedPct) * (1 - (this.mode === 'ranged' && (this.idleT < 0.4 || this.spin > 0) ? w.moveSlow : 0));
    if (g.vehicle?.driving) speed = 0;
    const tvx = md.x * speed, tvz = md.z * speed;
    const acc = 1 - Math.exp(-dt * 14);
    this.vx += (tvx - this.vx) * acc; this.vz += (tvz - this.vz) * acc;
    // dash
    this.dashCd -= dt * (1 + S.dashCdPct);
    if (this.dashCharges < this.dashMax && this.dashCd <= 0) { this.dashCharges++; this.dashCd = this.dashCharges < this.dashMax ? 2.4 : 0; }
    if (!g.vehicle && input.consume('dash') && this.dashCharges > 0) {
      this.dashCharges--; if (this.dashCd <= 0) this.dashCd = 2.4;
      const l = Math.hypot(md.x, md.z);
      this.dashDir = l > 0.1 ? { x: md.x / l, z: md.z / l } : { x: Math.sin(this.yaw), z: Math.cos(this.yaw) };
      this.dashT = 0.17; this.invuln = 0.3;
      g.audio.play('dash');
    }
    let mx = this.vx, mz = this.vz;
    if (this.dashT > 0) { this.dashT -= dt; mx = this.dashDir.x * 21; mz = this.dashDir.z * 21; g.fx.particle(this.x, this.y + 0.2, this.z, R.float(-1, 1), 1, R.float(-1, 1), 0.4, 0.3, 0x9a8a70, { g: -0.5, drag: 2, smoke: true }); }
    this.invuln -= dt;
    this.x += (mx + this.kx) * dt; this.z += (mz + this.kz) * dt;
    const kd = Math.exp(-dt * 7); this.kx *= kd; this.kz *= kd;
    world.resolve(this, this.r);
    this.y = world.gen.height(this.x, this.z);
    const moving = mag > 0.1;
    // --- targeting ---
    const hands = this.activeHands(), melee = this.mode === 'melee';
    this.targetT -= dt;
    const range = melee ? Math.max(5, this.meleeReach() + 3) : Math.max(...hands.filter((i) => this.hasAmmo(i)).map((i) => this.wr[i].range), 0) || this.fistsR.reach + 3;
    if (this.targetT <= 0 || !this.target || !this.target.alive || this.target.hidden) {
      this.targetT = 0.12;
      this.target = this.pickTarget(range, melee);
    }
    const t = this.target;
    let aimYaw = moving ? Math.atan2(md.x, md.z) : this.yaw;
    if (t) aimYaw = Math.atan2(t.x - this.x, t.z - this.z);
    this.yaw = turnTo(this.yaw, aimYaw, dt * 16);
    // --- weapon handling ---
    for (let i = 0; i < 4; i++) this.cd[i] -= dt;
    this.drawBonusT -= dt;
    this.frenzyT -= dt; if (this.frenzyT <= 0) this.frenzyStacks = 0;
    const rateMul = 1 + this.frenzyStacks * S.frenzy;
    // reloads run in the background for both guns, even while fighting in melee
    for (const i of RANGED) {
      const it = this.weapons[i]; if (!it) continue;
      const rw = this.wr[i];
      if (it.reloadT > 0) { it.reloadT -= dt; if (it.reloadT <= 0) { const got = Math.min(rw.mag - it.magAmmo, this.ammo[rw.ammo]); this.ammo[rw.ammo] -= got; it.magAmmo += got; it.reloadT = 0; } }
      else if (it.magAmmo <= 0 && this.ammo[rw.ammo] > 0) this.startReload(it, rw);
      else if ((!t || melee) && it.magAmmo < rw.mag && this.ammo[rw.ammo] > 0 && this.idleT > 1.2) this.startReload(it, rw);
    }
    this.idleT = t && !melee ? 0 : this.idleT + dt;
    if (this.wr[R1]?.spinup) this.spin = t && !melee ? Math.min(1, this.spin + dt / this.wr[R1].spinup) : Math.max(0, this.spin - dt);
    const facing = t && Math.abs(angDiff(this.yaw, aimYaw)) < 0.5;
    if (t && facing) {
      const dist = Math.hypot(t.x - this.x, t.z - this.z);
      if (melee) this.tryMelee(t, dist, rateMul);
      else this.tryShoot(t, dist, rateMul, moving);
    }
    this.noise -= dt;
    // --- consumables ---
    this.grenadeT -= dt * (1 + S.grenadeCdPct);
    if (this.grenades < this.grenadeMax && this.grenadeT <= 0) { this.grenades++; this.grenadeT = this.grenades < this.grenadeMax ? 9 : 0; }
    if (input.consume('grenade')) this.throwGrenade();
    if (input.consume('medkit')) this.useMedkit();
    if (input.consume('antirad') && this.useAntirad()) g.overlay.text(this.x, this.y + 2.2, this.z, '−350 rads', '#b0e050');
    if (this.healHot > 0) { const h = Math.min(this.healHot, this.maxHp * 0.25 * dt); this.healHot -= h; this.heal(h, true); }
    // --- regen & radiation ---
    if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + S.regen * dt);
    const hot = g.conds?.hot ? 2 : 1; // Hot Zone: double exposure, half the clearing
    let env = (world.gen.radAt(this.x, this.z) + world.hazardRad(this.x, this.z) + (g.env?.radBonus || 0)) * hot;
    if (this.mutFlags.gills && !g.inDungeon) { const pl = world.gen.pool(this.x, this.z); if (pl > 0.3) { env = Math.max(0, env - 6 * pl * hot); this.heal(6 * pl * dt, true); } } // Rad Gills
    this.radRate = env * (1 - Math.min(0.9, S.radResist));
    // the body clears low-level exposure: 0.35/s near the start, slowing to 0.2/s far out, so late hot zones build up
    const far = Math.min(1, Math.max(0, ((this.g.gen.areaLevel?.(this.x, this.z) ?? 1) - 6) / 20));
    this.rad = Math.max(0, Math.min(1000, this.rad + (this.radRate - (0.35 - 0.15 * far) / hot * (this.mutFlags.slowClear ? 0.6 : 1)) * dt));
    // radNet: what the rads really do per second (exposure, creatures, natural clearing), smoothed for the HUD.
    // Cures drop them all at once (Rad-X, a camp bed): not a rate.
    if (this.radLast !== null && dt > 0) { const d = this.rad - this.radLast; if (d > -3) this.radNet += (d / dt - this.radNet) * (1 - Math.exp(-dt / 0.5)); }
    this.radLast = this.rad;
    // mutations: each radiation threshold, once per run
    while (this.mutTier < MUT_AT.length && this.rad >= MUT_AT[this.mutTier]) { this.mutTier++; this.pendingMuts++; }
    if (this.mutFlags.aura) this.glowAura(dt);
    if (this.hp > this.maxHp) this.hp = this.maxHp;
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 1.5);
    // burning
    if (this.burnT > 0) {
      this.burnT -= dt; this.burnTick = (this.burnTick || 0) - dt;
      if (this.burnTick <= 0) { this.burnTick = 0.5; this.hurt(this.burnDps * 0.5, this.x, this.z, { dot: true, burn: true }); }
      if (R.next() < dt * 20) g.fx.particle(this.x + R.float(-0.3, 0.3), this.y + R.float(0.3, 1.5), this.z + R.float(-0.3, 0.3), 0, R.float(1, 2.5), 0, 0.4, 0.25, R.next() < 0.5 ? 0xff8020 : 0xffc040, { g: -2, glow: true });
    }
    // buffs
    for (let i = this.buffs.length - 1; i >= 0; i--) { this.buffs[i].t -= dt; if (this.buffs[i].t <= 0) { this.buffs.splice(i, 1); this.recalc(); } }
    this.animate(dt, moving, mag);
  }

  // Glow Skin: burn creatures within 3.5 m every half second
  glowAura(dt) {
    const g = this.g;
    g.fx.glow(this.x, this.y + 0.9, this.z, 3.2, 0x9aff40, 0.22);
    this.auraT -= dt; if (this.auraT > 0) return;
    this.auraT = 0.5;
    const dmg = (3 + this.level * 1.1) * 0.5;
    for (const e of g.enemies.hash.query(this.x, this.z, 3.5, [])) if (e.alive && !e.hidden && Math.hypot(e.x - this.x, e.z - this.z) < 3.5 + e.r) g.combat.damage(e, dmg, { noCrit: true, noProc: true, quiet: true });
  }

  startReload(it, w) { if (it.reloadT > 0 || it.magAmmo >= w.mag) return; it.reloadT = w.reload; this.idleT = 0; this.g.audio.play('reload'); }

  meleeReach() { const m = MELEE.filter((i) => this.weapons[i]); return m.length ? Math.max(...m.map((i) => this.wr[i].reach)) : this.fistsR.reach; }

  // Automatic melee/ranged switching with hysteresis.
  updateMode(dt) {
    const g = this.g;
    this.nearT -= dt;
    if (this.nearT <= 0) { // distance to the nearest visible threat
      this.nearT = 0.1; this.nearD = 99;
      for (const e of g.enemies.hash.query(this.x, this.z, 8, [])) { if (!e.alive || e.hidden || e.spawnT < 0.3) continue; const d = Math.hypot(e.x - this.x, e.z - this.z) - e.r; if (d < this.nearD) this.nearD = d; }
    }
    const guns = RANGED.filter((i) => this.weapons[i]), blades = MELEE.filter((i) => this.weapons[i]);
    const gunsAmmo = guns.some((i) => this.hasAmmo(i)), gunsReady = guns.some((i) => this.canFire(i));
    const reach = this.meleeReach(), d = this.nearD;
    let want = this.mode;
    if (!gunsAmmo) want = 'melee';                                    // nothing to shoot: fists or blades
    else if (!blades.length) want = 'ranged';                           // no melee weapon: keep shooting point-blank
    else if (this.mode === 'ranged' && ((d < reach + 0.9 && this.meleeWorthIt(guns, blades)) || (!gunsReady && d < 4.5))) want = 'melee';
    else if (this.mode === 'melee' && d > reach + 2.2 && (gunsReady || d > 6)) want = 'ranged';
    if (want === this.mode) return;
    this.mode = want; this.target = null; this.targetT = 0;
    const draw = this.S.quickDraw ? 0 : 0.22;
    for (const i of want === 'melee' ? MELEE : RANGED) this.cd[i] = Math.max(this.cd[i], draw);
    if (this.S.quickDraw) this.drawBonusT = 2;
    this.spin = 0;
    this.buildWeaponMesh();
    g.audio.play(want === 'melee' ? 'swing' : 'reload');
  }

  // Is drawing melee worth it at close range? Compare sustained damage of the two sets
  // (melee counts extra for hitting several enemies per swing). Empty/reloading guns always allow melee.
  meleeWorthIt(guns, blades) {
    const dps = (w) => w.dmg * (w.pellets || 1) * (w.projectiles || 1) * w.rate * (1 + w.crit * (w.critDmg - 1));
    let gun = 0, mel = 0;
    for (const i of guns) if (this.canFire(i)) gun += dps(this.wr[i]);
    for (const i of blades) mel += dps(this.wr[i]) * 1.3;
    return mel >= gun * 0.7;
  }

  tryMelee(t, dist, rateMul) {
    const g = this.g, hands = MELEE.filter((i) => this.weapons[i]);
    const order = hands.length ? (hands.length > 1 && this.altM === M2 ? [M2, M1] : hands) : [-1];
    for (const h of order) {
      const w = h < 0 ? this.fistsR : this.wr[h], ci = h < 0 ? M1 : h;
      if (this.cd[ci] > 0 || dist > w.reach + t.r + 0.2) continue;
      this.cd[ci] = 1 / (w.rate * rateMul);
      if (hands.length > 1) { const o = h === M1 ? M2 : M1; this.cd[o] = Math.max(this.cd[o], 0.1); this.altM = o; }
      this.swingDir = h === M2 ? -1 : 1;
      this.swingT = Math.min(0.25, this.cd[ci] * 0.9); this.swingDur = this.swingT;
      g.combat.swing(w, this.x, this.z, this.yaw);
      if (w.legendary === 'twin') setTimeout(() => !this.dead && g.combat.swing(w, this.x, this.z, this.yaw), 120);
      g.audio.play(w.sfx);
      return;
    }
  }

  tryShoot(t, dist, rateMul, moving) {
    const g = this.g, hands = RANGED.filter((i) => this.weapons[i]);
    const order = hands.length > 1 && this.altR === R2 ? [R2, R1] : hands;
    for (const h of order) {
      const it = this.weapons[h], w = this.wr[h];
      if (this.cd[h] > 0 || !this.canFire(h) || dist > w.range + t.r) continue;
      const spinMul = w.spinup ? 0.25 + 0.75 * this.spin : 1;
      this.cd[h] = 1 / (w.rate * rateMul * spinMul);
      if (hands.length > 1) { const o = h === R1 ? R2 : R1; this.cd[o] = Math.max(this.cd[o], 0.05); this.altR = o; } // alternate hands
      if (!(R.next() < w.ammoSave)) it.magAmmo--;
      // muzzle: from the firing hand
      const side = this.dualR ? (h === R1 ? 0.2 : -0.2) : 0, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
      const mxp = this.x + sy * 0.85 + cy * side, mzp = this.z + cy * 0.85 - sy * side, myp = this.y + 1.08;
      g.combat.fire(w, mxp, myp, mzp, this.yaw, t, moving);
      this.shotFeel(w, mxp, myp, mzp, sy, cy, side);
      g.audio.play(w.sfx);
      this.noise = 1.5;
      if (it.magAmmo <= 0 && this.ammo[w.ammo] > 0) this.startReload(it, w);
      return;
    }
  }

  pickTarget(range, melee) {
    const g = this.g;
    let best = null, bs = Infinity;
    for (const e of g.enemies.hash.query(this.x, this.z, range, [])) {
      if (!e.alive || e.hidden || e.spawnT < 0.3) continue;
      const d = Math.hypot(e.x - this.x, e.z - this.z);
      if (d > range + e.r) continue;
      let score = d - (e === this.target ? 2 : 0) - (e.boss ? 3 : 0) - (e.state === 'windup' && e.def.behavior === 'explode' ? 3 : 0);
      if (score < bs) {
        if (!melee && d > 2.5 && g.world.lineBlocked(this.x, this.z, e.x, e.z)) continue;
        bs = score; best = e;
      }
    }
    return best;
  }

  throwGrenade() {
    const g = this.g;
    if (this.grenades <= 0) { g.audio.play('deny'); return; }
    this.grenades--; if (this.grenadeT <= 0) this.grenadeT = 9;
    // aim at the densest nearby cluster
    let tx = this.x + Math.sin(this.yaw) * 7, tz = this.z + Math.cos(this.yaw) * 7, best = 0;
    for (const e of g.enemies.hash.query(this.x, this.z, 11, [])) {
      if (!e.alive || e.hidden) continue;
      let n = 0; for (const o of g.enemies.hash.query(e.x, e.z, 3, [])) if (o.alive) n++;
      if (e.boss || e.elite) n += 2;
      if (n > best) { best = n; tx = e.x; tz = e.z; }
    }
    const dmg = 38 * Math.pow(1.13, this.level - 1) * (1 + this.S.grenadeDmgPct + this.S.demoPct * 0.5 + this.S.dmgPct);
    g.combat.lob('p', this.x, this.y + 1.5, this.z, tx, tz, 14, { dmg, blast: 3.4 * (1 + this.S.blastPct), kind: 'grenade', w: { knock: 3, crit: this.S.critChance, critDmg: 1.5 + this.S.critDmg } });
    g.audio.play('swing');
  }
  useMedkit() {
    const g = this.g;
    if (this.meds <= 0 || this.hp >= this.maxHp) { g.audio.play('deny'); return; }
    this.meds--; this.healHot += this.maxHp * 0.5 * (1 + this.S.medkitPct);
    g.audio.play('heal'); g.fx.burst(this.x, this.y + 1, this.z, 10, 0x60ff80, { glow: true, speed: 2, up: 3, life: 0.6, g: -2 });
  }
  useAntirad() {
    const g = this.g;
    if (this.antirad <= 0 || this.rad < 1) { g.audio.play('deny'); if (g.state === 'play') g.overlay.text(this.x, this.y + 2.2, this.z, this.antirad <= 0 ? 'No Rad-X' : 'No radiation', '#a09880', 13); return false; }
    this.antirad--; this.rad = Math.max(0, this.rad - 350); g.audio.play('heal');
    return true;
  }
  onKill(e) {
    this.kills++;
    if (this.S.frenzy) { this.frenzyStacks = Math.min(5, this.frenzyStacks + 1); this.frenzyT = 3; }
    if (this.S.lifeOnKill) this.heal(this.S.lifeOnKill * (1 + this.level * 0.05), true);
  }

  animate(dt, moving, mag) {
    const rig = this.rig;
    rig.root.position.set(this.x, this.y, this.z);
    rig.root.rotation.y = this.yaw;
    const speed = Math.hypot(this.vx, this.vz);
    this.walk += dt * speed * 2.2;
    const sw = moving ? Math.sin(this.walk) * 0.7 * Math.min(1, speed / 4) : 0;
    rig.legL.rotation.x = sw; rig.legR.rotation.x = -sw;
    const stepN = Math.floor(this.walk / Math.PI);
    if (moving && speed > 1 && stepN !== this.stepN && !this.g.vehicle) {
      const g = this.g, b = g.inDungeon ? 'bunker' : g.gen.biome(this.x, this.z);
      const surface = b === 'bunker' || g.gen.road(this.x, this.z, b) > 0.5 ? 'hard' : b === 'tundra' ? 'snow' : 'gravel';
      g.audio.play('step', { surface });
    }
    this.stepN = stepN;
    rig.body.position.y = moving ? Math.abs(Math.cos(this.walk)) * 0.06 : 0;
    // recoil: snaps to its peak on the shot and eases back within ~0.1-0.2 s
    this.recoil = Math.max(0, this.recoil - dt * 6);
    const rk = this.recoil * this.recoil * (3 - 2 * this.recoil);
    rig.body.rotation.x = (this.dashT > 0 ? 0.4 : moving ? 0.08 : 0) - rk * 0.06; // slight shoulder rock
    rig.arms.position.z = 0.05 - rk * 0.12;                                       // kick back into the shoulder
    rig.arms.rotation.z = rk * 0.07 * (this.recoilSide || 0);                     // the firing hand twists out
    if (this.swingT > 0) {
      this.swingT -= dt;
      const k = 1 - this.swingT / this.swingDur;
      rig.arms.rotation.y = (-1.2 + k * 2.4) * this.swingDir; rig.arms.rotation.x = -0.3 * Math.sin(k * Math.PI);
    } else { const k = Math.exp(-dt * 14); rig.arms.rotation.y *= k; rig.arms.rotation.x = -rk * 0.32; } // muzzle flip
    // blink while invulnerable after dash
    rig.root.visible = !(this.invuln > 0 && this.dashT <= 0 && Math.floor(this.invuln * 30) % 2 === 0);
  }
}

function angDiff(a, b) { let d = b - a; return Math.atan2(Math.sin(d), Math.cos(d)); }
function turnTo(a, b, step) { const d = angDiff(a, b); return Math.abs(d) <= step ? b : a + Math.sign(d) * step; }
