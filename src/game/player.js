// Player: movement, dash, auto-aim/fire, reload, consumables, radiation, leveling, rig animation.
import * as THREE from 'three';
import { buildPlayer, buildWeaponMesh } from '../render/models.js';
import { computeStats } from './stats.js';
import { perkMods } from './perks.js';
import { itemMods, weaponRuntime, nextUid } from './loot.js';
import { AMMO, WEAPONS } from './weapons.js';
import { fx as R } from '../core/rng.js';

export const xpForLevel = (L) => Math.round(12 * Math.pow(L, 1.8) + 10);
export const MAX_MEDS = 8, MAX_ANTIRAD = 6;
const FISTS = { uid: -1, kind: 'weapon', base: 'fists', ilvl: 1, rarity: 0, affixes: [], name: 'Bare Fists' };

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
    this.weapons = [null, null]; this.active = 0;
    this.equip = { armor: null, helmet: null, trinket1: null, trinket2: null };
    this.backpack = []; this.backpackMax = 16;
    this.ammo = {}; for (const k in AMMO) this.ammo[k] = 0;
    this.meds = 3; this.antirad = 1; this.scrap = 0; this.caps = 0;
    this.grenades = 2; this.grenadeT = 0;
    this.rad = 0; this.radRate = 0; this.dead = false;
    this.dashCharges = 1; this.dashT = 0; this.dashCd = 0; this.invuln = 0; this.dashDir = { x: 0, z: 1 };
    this.fireCd = 0; this.target = null; this.targetT = 0; this.swingT = 0; this.recoil = 0; this.walk = 0; this.spin = 0;
    this.idleT = 0; this.healHot = 0; this.hurtFlash = 0; this.noise = 0; this.frenzyStacks = 0; this.frenzyT = 0;
    this.buffs = []; this.kills = 0; this.dmgTaken = 0;
    this.recalc(true);
  }

  get weapon() { return this.weapons[this.active]; }

  recalc(fill = false) {
    const prevMax = this.S ? this.maxHp : 0;
    const sources = [perkMods(this.perks), { maxHp: (this.level - 1) * 3 }];
    for (const k in this.equip) if (this.equip[k]) sources.push(itemMods(this.equip[k]));
    for (const w of this.weapons) if (w) sources.push(itemMods(w));
    for (const b of this.buffs) sources.push(b.mods);
    this.S = computeStats(sources);
    this.S.regen += this.g.diff.regen || 0;
    this.baseMaxHp = this.S.maxHpTotal;
    this.wr = this.weapons.map((w) => (w ? weaponRuntime(w, this.S) : null));
    this.fistsR = weaponRuntime(FISTS, this.S);
    this.dashMax = this.S.dashCharges;
    this.grenadeMax = 2 + this.S.grenadeCount;
    if (fill) { this.hp = this.maxHp; this.dashCharges = this.dashMax; }
    else if (prevMax && this.maxHp > prevMax) this.hp += this.maxHp - prevMax;
    this.hp = Math.min(this.hp, this.maxHp);
    this.buildWeaponMesh();
  }
  get maxHp() { return Math.max(10, Math.round(this.baseMaxHp * (1 - Math.min(0.85, this.rad / 1000 * 0.85)))); }

  buildWeaponMesh() {
    const slot = this.rig.weaponSlot;
    const key = this.currentWeaponKey();
    if (slot.userData.key === key) return;
    slot.userData.key = key;
    while (slot.children.length) { const c = slot.children.pop(); c.geometry?.dispose(); }
    const w = this.curRuntime();
    if (w.base.model.kind !== 'none') slot.add(buildWeaponMesh(w.base, this.rig.mat));
  }
  currentWeaponKey() { const w = this.weapons[this.active]; return w ? w.uid + ':' + this.active : 'fists'; }

  curRuntime() {
    const w = this.wr[this.active];
    if (w && this.canUse(this.active)) return w;
    return this.fistsR;
  }
  canUse(i) {
    const it = this.weapons[i], w = this.wr[i];
    if (!it) return false;
    if (w.melee) return true;
    return (it.magAmmo ?? 0) > 0 || this.ammo[w.ammo] > 0;
  }

  setWeapon(slot, item) {
    const old = this.weapons[slot];
    this.weapons[slot] = item;
    if (item && item.magAmmo === undefined) item.magAmmo = WEAPONS[item.base].mag || 0;
    this.recalc();
    return old;
  }

  addAmmo(type, n) { const m = AMMO[type].max; const before = this.ammo[type]; this.ammo[type] = Math.min(m, this.ammo[type] + n); return this.ammo[type] - before; }
  addXp(n) {
    this.xp += n * (1 + this.S.xpPct) * this.g.diff.xp;
    while (this.xp >= xpForLevel(this.level)) { this.xp -= xpForLevel(this.level); this.level++; this.pendingLevels++; this.recalc(); }
  }
  heal(n, silent) {
    if (this.dead) return;
    const before = this.hp; this.hp = Math.min(this.maxHp, this.hp + n);
    if (!silent && this.hp - before >= 1) this.g.overlay.text(this.x, this.y + 2.2, this.z, '+' + Math.round(this.hp - before), '#7aff7a');
  }
  addRad(n) { this.rad = Math.min(1000, this.rad + n * (1 - Math.min(0.9, this.S.radResist))); }
  knock(vx, vz) { this.kx += vx; this.kz += vz; }

  hurt(dmg, sx, sz, o = {}) {
    if (this.dead || this.invuln > 0 || this.g.godMode) return 0;
    if (!o.dot && R.next() < Math.min(0.6, this.S.dodge)) { this.g.overlay.text(this.x, this.y + 2, this.z, 'DODGE', '#c0e0ff'); return 0; }
    const red = Math.min(0.75, this.S.armor / (this.S.armor + 50 + this.level * 5));
    dmg *= 1 - red;
    const V = this.g.vehicle;
    if (V && V.driving) { this.g.vehicles.damageVehicle(V, dmg * 0.5); dmg *= 0.55; }
    this.hp -= dmg; this.dmgTaken += dmg;
    this.hurtFlash = Math.min(1, this.hurtFlash + 0.25 + dmg / this.maxHp * 2);
    if (!o.dot) {
      this.g.audio.play('hurt'); this.g.renderer.addShake(Math.min(0.6, 0.12 + dmg / this.maxHp * 2));
      this.g.fx.burst(this.x, this.y + 1, this.z, 5, 0x8a1a12, { speed: 3, life: 0.5, ground: this.y });
      this.lastHitBy = o.src?.name || (o.blast ? 'an explosion' : 'the wasteland');
    }
    this.g.overlay.number(this.x, this.y + 2, this.z, dmg, false, 'player');
    if (this.hp <= 0) { this.hp = 0; this.die(o.src?.name || (o.blast ? 'an explosion' : this.lastHitBy) || 'the wasteland'); }
    return dmg;
  }
  die(cause) {
    if (this.dead) return;
    this.dead = true; this.cause = cause;
    this.g.onPlayerDeath(cause);
  }

  update(dt, input) {
    const g = this.g, S = this.S, world = g.world;
    if (this.dead) { this.rig.body.rotation.x = Math.min(Math.PI / 2, this.rig.body.rotation.x + dt * 3); this.rig.body.position.y = Math.max(-0.3, this.rig.body.position.y - dt); return; }
    const w = this.curRuntime();
    this.buildWeaponMesh();
    // --- movement ---
    const md = g.renderer.screenToWorldDir(input.move.x, input.move.y, { x: 0, z: 0 });
    const mag = Math.hypot(input.move.x, input.move.y);
    let speed = 5 * (1 + S.speedPct) * (1 - (this.fireCd > 0 || this.spin > 0 ? w.moveSlow : 0));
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
    this.targetT -= dt;
    const range = w.melee ? Math.max(5, w.reach + 3) : w.range;
    if (this.targetT <= 0 || !this.target || !this.target.alive || this.target.hidden) {
      this.targetT = 0.12;
      this.target = this.pickTarget(range, w);
    }
    const t = this.target;
    let aimYaw = moving ? Math.atan2(md.x, md.z) : this.yaw;
    if (t) aimYaw = Math.atan2(t.x - this.x, t.z - this.z);
    this.yaw = turnTo(this.yaw, aimYaw, dt * 16);
    // --- weapon handling ---
    this.fireCd -= dt;
    const it = this.weapons[this.active];
    this.frenzyT -= dt; if (this.frenzyT <= 0) this.frenzyStacks = 0;
    const rateMul = 1 + this.frenzyStacks * S.frenzy;
    if (it && !w.melee && w === this.wr[this.active]) {
      // reload
      if (it.reloadT > 0) {
        it.reloadT -= dt;
        if (it.reloadT <= 0) { const need = w.mag - it.magAmmo, got = Math.min(need, this.ammo[w.ammo]); this.ammo[w.ammo] -= got; it.magAmmo += got; it.reloadT = 0; }
      } else if (it.magAmmo <= 0 && this.ammo[w.ammo] > 0) this.startReload(it, w);
      else if (!t && it.magAmmo < w.mag && this.ammo[w.ammo] > 0) { this.idleT += dt; if (this.idleT > 1.2) this.startReload(it, w); }
    }
    if (t) this.idleT = 0;
    if (w.spinup) this.spin = t ? Math.min(1, this.spin + dt / w.spinup) : Math.max(0, this.spin - dt);
    const inRange = t && (w.melee ? Math.hypot(t.x - this.x, t.z - this.z) < w.reach + t.r + 0.2 : true);
    const facing = t && Math.abs(angDiff(this.yaw, aimYaw)) < 0.5;
    if (t && inRange && facing && this.fireCd <= 0 && !(it && it.reloadT > 0 && w === this.wr[this.active])) {
      if (w.melee) {
        this.fireCd = 1 / (w.rate * rateMul);
        this.swingT = Math.min(0.25, this.fireCd * 0.9); this.swingDur = this.swingT;
        g.combat.swing(w, this.x, this.z, this.yaw);
        if (w.legendary === 'twin') setTimeout(() => !this.dead && g.combat.swing(w, this.x, this.z, this.yaw), 120);
        g.audio.play(w.sfx);
      } else if (it.magAmmo > 0) {
        const spinMul = w.spinup ? 0.25 + 0.75 * this.spin : 1;
        this.fireCd = 1 / (w.rate * rateMul * spinMul);
        if (!(R.next() < w.ammoSave)) it.magAmmo--;
        const mxp = this.x + Math.sin(this.yaw) * 0.85, mzp = this.z + Math.cos(this.yaw) * 0.85, myp = this.y + 1.08;
        g.combat.fire(w, mxp, myp, mzp, this.yaw, t, moving);
        this.recoil = Math.min(0.25, this.recoil + 0.1);
        if (w.proj !== 'flame') { g.fx.flash(mxp, myp, mzp, w.proj === 'pellet' ? 0.9 : 0.55, w.proj === 'laser' ? 0xff6040 : w.proj === 'rail' || w.proj === 'arc' ? 0x60c0ff : 0xffc060, 0.05); g.fx.light(0, mxp, myp + 0.3, mzp, 0xffb060, 3, 0.06); }
        g.audio.play(w.sfx);
        this.noise = 1.5;
        if (it.magAmmo <= 0 && this.ammo[w.ammo] > 0) this.startReload(it, w);
      }
    }
    // auto-swap when out of ammo
    if (it && !this.canUse(this.active) && this.weapons[1 - this.active] && this.canUse(1 - this.active)) this.swap();
    if (input.consume('swap')) this.swap(true);
    this.noise -= dt;
    // --- consumables ---
    this.grenadeT -= dt * (1 + S.grenadeCdPct);
    if (this.grenades < this.grenadeMax && this.grenadeT <= 0) { this.grenades++; this.grenadeT = this.grenades < this.grenadeMax ? 9 : 0; }
    if (input.consume('grenade')) this.throwGrenade();
    if (input.consume('medkit')) this.useMedkit();
    if (this.healHot > 0) { const h = Math.min(this.healHot, this.maxHp * 0.25 * dt); this.healHot -= h; this.heal(h, true); }
    // --- regen & radiation ---
    if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + S.regen * dt);
    const env = world.gen.radAt(this.x, this.z) + world.hazardRad(this.x, this.z) + (g.env?.radBonus || 0);
    this.radRate = env * (1 - Math.min(0.9, S.radResist));
    // the body slowly clears low-level exposure; only real hot spots accumulate
    this.rad = Math.max(0, Math.min(1000, this.rad + (this.radRate - 0.35) * dt));
    if (this.hp > this.maxHp) this.hp = this.maxHp;
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 1.5);
    // buffs
    for (let i = this.buffs.length - 1; i >= 0; i--) { this.buffs[i].t -= dt; if (this.buffs[i].t <= 0) { this.buffs.splice(i, 1); this.recalc(); } }
    this.animate(dt, moving, mag);
  }

  startReload(it, w) { if (it.reloadT > 0 || it.magAmmo >= w.mag) return; it.reloadT = w.reload; this.idleT = 0; this.g.audio.play('reload'); }
  swap(manual) {
    if (!this.weapons[1 - this.active]) { if (manual) this.g.audio.play('deny'); return; }
    this.active = 1 - this.active; this.fireCd = Math.max(this.fireCd, 0.25); this.target = null; this.spin = 0;
    this.g.audio.play('reload');
  }

  pickTarget(range, w) {
    const g = this.g;
    let best = null, bs = Infinity;
    for (const e of g.enemies.hash.query(this.x, this.z, range, [])) {
      if (!e.alive || e.hidden || e.spawnT < 0.3) continue;
      const d = Math.hypot(e.x - this.x, e.z - this.z);
      if (d > range + e.r) continue;
      let score = d - (e === this.target ? 2 : 0) - (e.boss ? 3 : 0) - (e.state === 'windup' && e.def.behavior === 'explode' ? 3 : 0);
      if (score < bs) {
        if (!w.melee && d > 2.5 && g.world.lineBlocked(this.x, this.z, e.x, e.z, 1.0)) continue;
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
    if (this.antirad <= 0 || this.rad <= 0) { g.audio.play('deny'); return false; }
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
    rig.body.position.y = moving ? Math.abs(Math.cos(this.walk)) * 0.06 : 0;
    rig.body.rotation.x = this.dashT > 0 ? 0.4 : moving ? 0.08 : 0;
    this.recoil = Math.max(0, this.recoil - dt * 1.5);
    rig.arms.position.z = 0.05 - this.recoil * 0.4;
    if (this.swingT > 0) {
      this.swingT -= dt;
      const k = 1 - this.swingT / this.swingDur;
      rig.arms.rotation.y = -1.2 + k * 2.4; rig.arms.rotation.x = -0.3 * Math.sin(k * Math.PI);
    } else { rig.arms.rotation.y *= 0.8; rig.arms.rotation.x *= 0.8; }
    // blink while invulnerable after dash
    rig.root.visible = !(this.invuln > 0 && this.dashT <= 0 && Math.floor(this.invuln * 30) % 2 === 0);
  }
}

function angDiff(a, b) { let d = b - a; return Math.atan2(Math.sin(d), Math.cos(d)); }
function turnTo(a, b, step) { const d = angDiff(a, b); return Math.abs(d) <= step ? b : a + Math.sign(d) * step; }
