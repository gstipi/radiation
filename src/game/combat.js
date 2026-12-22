// Combat: projectiles, hitscan, melee, explosions, damage pipeline, status effects, engineer gadgets.
import * as THREE from 'three';
import { InstPool } from '../render/instancer.js';
import { simpleGeo } from '../render/models.js';
import { fx as R } from '../core/rng.js';
import { weaponDmgScale } from './weapons.js';

const _q = [];
const _c = new THREE.Color();

export class Combat {
  constructor(game) {
    this.g = game;
    this.proj = []; this.puddles = []; this.turrets = []; this.drones = [];
    const scene = game.renderer.scene;
    const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
    this.tracerPool = new InstPool(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(add), 128);
    this.coreOrbPool = new InstPool(scene, new THREE.IcosahedronGeometry(0.5, 0), new THREE.MeshBasicMaterial(), 128);
    this.solidPool = new InstPool(scene, simpleGeo((g) => { g.add('cyl8', { y: -0.3, sx: 0.5, sy: 0.6, sz: 0.5 }, 0x4a5a3a); g.add('cone8', { y: 0.3, sx: 0.5, sy: 0.3, sz: 0.5 }, 0x8a3a20); }), new THREE.MeshLambertMaterial({ vertexColors: true }), 32);
    this.gadgetMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.turretGeo = simpleGeo((g) => { g.add('cyl8', { sx: 0.9, sy: 0.3, sz: 0.9 }, 0x3a3a3a); g.add('cyl6', { y: 0.3, sx: 0.25, sy: 0.5, sz: 0.25 }, 0x4a4a4a); g.add('box', { y: 0.95, sx: 0.5, sy: 0.35, sz: 0.5 }, 0xc89a30); g.add('box', { y: 0.98, z: 0.45, sx: 0.1, sy: 0.1, sz: 0.6 }, 0x1a1a1a); g.add('box', { y: 1.08, z: 0.26, sx: 0.2, sy: 0.05, sz: 0.02 }, 0x40ff80, 0, 2); });
    this.droneGeo = simpleGeo((g) => { g.add('box', { sx: 0.45, sy: 0.18, sz: 0.45 }, 0xc89a30); g.add('box', { z: 0.25, sx: 0.15, sy: 0.1, sz: 0.1 }, 0x40ff80, 0, 2); for (const [x, z] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) g.add('cyl8', { x, y: 0.08, z, sx: 0.35, sy: 0.02, sz: 0.35 }, 0x8a8a8a); });
    this.turretPool = new InstPool(scene, this.turretGeo, this.gadgetMat, 8, { shadow: true });
    this.dronePool = new InstPool(scene, this.droneGeo, this.gadgetMat, 4, { shadow: true });
    this.turretCd = 4; this.hitCounter = 0;
  }

  reset() { this.proj.length = 0; this.puddles.length = 0; this.turrets.length = 0; this.drones.length = 0; this.turretCd = 4; }

  // ---------- Player firing ----------
  fire(w, ox, oy, oz, ang, target, moving) {
    const g = this.g, P = g.player;
    const n = w.projectiles, fan = n > 1 ? 0.12 : 0;
    const spreadMul = moving ? 1.25 - P.S.moveShoot * 0.6 : 1;
    if (w.proj === 'laser' || w.proj === 'rail') {
      for (let i = 0; i < n; i++) this.hitscan(w, ox, oy, oz, ang + (i - (n - 1) / 2) * fan * 0.5, P.x, P.z);
      return;
    }
    if (w.proj === 'arc') {
      const t = target && target.alive && !g.world.lineBlocked(P.x, P.z, target.x, target.z) ? target : g.enemies.nearest(P.x, P.z, w.range, true);
      if (t) {
        this.g.fx.beam(ox, oy, oz, t.x, t.y + 1, t.z, 0x80d0ff, 0.12, 0.12);
        this.damage(t, w.dmg, { w, sx: ox, sz: oz, kind: 'shock' });
        this.chain(t, w.dmg * 0.8, w.chain + (n - 1), new Set([t]), w);
      } else this.g.fx.beam(ox, oy, oz, ox + Math.sin(ang) * 3, oy, oz + Math.cos(ang) * 3, 0x80d0ff, 0.06, 0.06);
      return;
    }
    for (let i = 0; i < n; i++) {
      const a0 = ang + (i - (n - 1) / 2) * fan;
      for (let k = 0; k < w.pellets; k++) {
        const a = a0 + (R.next() - 0.5) * 2 * w.spread * spreadMul;
        if (w.proj === 'grenade') {
          let tx = ox + Math.sin(a) * w.range, tz = oz + Math.cos(a) * w.range;
          if (target) { const d = Math.min(w.range, Math.hypot(target.x - ox, target.z - oz)); tx = ox + Math.sin(a) * d; tz = oz + Math.cos(a) * d; }
          this.lob('p', ox, oy, oz, tx, tz, w.speed, { dmg: w.dmg, blast: w.blast, w, kind: 'grenade' });
          continue;
        }
        const sp = w.speed * (w.proj === 'flame' ? R.float(0.85, 1.15) : 1);
        this.proj.push({
          o: 'p', kind: w.proj, x: ox, y: oy, z: oz, lx: P.x, lz: P.z, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp, vy: 0,
          life: (w.range / sp) * (w.proj === 'pellet' ? R.float(0.8, 1.05) : 1.02), age: 0, dmg: w.dmg, pierce: w.pierce, hit: null,
          r: w.proj === 'flame' ? 0.5 : w.proj === 'rocket' ? 0.4 : 0.25, w, blast: w.blast, sx: ox, sz: oz,
        });
      }
    }
  }

  hitscan(w, ox, oy, oz, ang, bx = ox, bz = oz) {
    const g = this.g, dx = Math.sin(ang), dz = Math.cos(ang);
    let len = w.range;
    // walls stop beams: first the shooter's body to the muzzle (muzzle poking through a wall), then the beam
    if (g.world.lineBlocked(bx, bz, ox, oz)) len = 0;
    else { const t = g.world.segmentHit(ox, oz, ox + dx * len, oz + dz * len); if (t >= 0) len *= t; }
    const cand = g.enemies.hash.query(ox + dx * len / 2, oz + dz * len / 2, len / 2 + 2, _q);
    const hits = [];
    for (const e of cand) {
      if (!e.alive || e.hidden) continue;
      const rx = e.x - ox, rz = e.z - oz, along = rx * dx + rz * dz;
      if (along < 0 || along > len) continue;
      const perp = Math.abs(rx * dz - rz * dx);
      if (perp < e.r + 0.25) hits.push([along, e]);
    }
    hits.sort((a, b) => a[0] - b[0]);
    let n = 0;
    for (const [along, e] of hits) {
      if (n > w.pierce) { len = along; break; }
      this.damage(e, w.dmg, { w, sx: ox, sz: oz });
      n++;
    }
    const color = w.proj === 'rail' ? 0x60e0ff : 0xff4030;
    g.fx.beam(ox, oy, oz, ox + dx * len, oy, oz + dz * len, color, w.proj === 'rail' ? 0.22 : 0.1, w.proj === 'rail' ? 0.3 : 0.09);
    g.fx.burst(ox + dx * len, oy, oz + dz * len, 4, color, { glow: true, speed: 3, life: 0.25, size: 0.1 });
  }

  chain(from, dmg, count, hitSet, w) {
    if (count <= 0 || dmg < 1) return;
    let best = null, bd = 30;
    for (const e of this.g.enemies.hash.query(from.x, from.z, 5.5, _q)) {
      if (!e.alive || e.hidden || hitSet.has(e)) continue;
      const d = (e.x - from.x) ** 2 + (e.z - from.z) ** 2;
      if (d < bd && !this.g.world.lineBlocked(from.x, from.z, e.x, e.z)) { bd = d; best = e; } // no arcing through walls
    }
    if (!best) return;
    hitSet.add(best);
    this.g.fx.beam(from.x, from.y + 1, from.z, best.x, best.y + 1, best.z, 0x80d0ff, 0.1, 0.12);
    this.damage(best, dmg, { w, sx: from.x, sz: from.z, kind: 'shock', noProc: true });
    this.chain(best, dmg * 0.8, count - 1, hitSet, w);
  }

  swing(w, x, z, ang) {
    const g = this.g;
    const reach = w.reach, arc = w.arc;
    let hitAny = false;
    for (const e of g.enemies.hash.query(x, z, reach + 2, _q)) {
      if (!e.alive || e.hidden) continue;
      const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz);
      if (d > reach + e.r) continue;
      let da = Math.atan2(dx, dz) - ang; da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) > arc / 2 && d > e.r + 0.6) continue;
      this.damage(e, w.dmg, { w, sx: x, sz: z, melee: true });
      if (!e.def.metal) { const l = d || 1; g.fx.spray(e.x, e.y + 1.0 * (e.scale || 1), e.z, dx / l, dz / l, 5, e.blood ?? 0x7a1a12, e.y, 1.1); }
      hitAny = true;
    }
    // swoosh
    const steps = 7;
    for (let i = 0; i < steps; i++) {
      const a = ang - arc / 2 + (arc * i) / (steps - 1), r = reach * 0.85;
      g.fx.particle(x + Math.sin(a) * r, g.player.y + 1.0, z + Math.cos(a) * r, Math.sin(a) * 2, 0, Math.cos(a) * 2, 0.15, 0.18, 0xfff0d0, { g: 0, glow: true });
    }
    if (hitAny) { g.audio.play('meleeHit'); if (w.shockwave) this.explosion(x + Math.sin(ang) * reach * 0.6, z + Math.cos(ang) * reach * 0.6, w.shockwave, w.dmg * 0.4, 'p', { w, color: 0xd0b080, noDecal: true, quiet: true }); }
    return hitAny;
  }

  lob(owner, ox, oy, oz, tx, tz, speed, opts) {
    const d = Math.hypot(tx - ox, tz - oz), T = Math.max(0.35, d / speed);
    const gY = 18;
    this.proj.push({ o: owner, kind: opts.kind || 'grenade', x: ox, y: oy, z: oz, vx: (tx - ox) / T, vz: (tz - oz) / T, vy: (gY * T) / 2 - (oy - this.g.world.gen.height(tx, tz)) / T, gY, life: T + 0.05, age: 0, ...opts, r: 0.3, lob: true, sx: ox, sz: oz, color: opts.color });
  }

  enemyShot(e, ang, def, dmg, opts = {}) {
    const p = def.proj, oy = e.y + (def.flying ? 0 : 1.1) * (e.scale || 1);
    if (p.lob) {
      const P = this.g.player;
      const tx = P.x + P.vx * 0.4 + R.float(-1, 1), tz = P.z + P.vz * 0.4 + R.float(-1, 1);
      if (p.blast) { // mortar shell: warn where it will land
        const T = Math.max(0.5, Math.hypot(tx - e.x, tz - e.z) / p.speed);
        this.g.fx.ring(tx, this.g.world.gen.height(tx, tz) + 0.1, tz, p.blast, 0xff3020, T, { fill: true });
        this.lob('e', e.x, oy + 0.6, e.z, tx, tz, p.speed, { kind: 'eshell', dmg, color: p.color, size: p.size, blast: p.blast, src: e });
        return;
      }
      this.lob('e', e.x, oy, e.z, tx, tz, p.speed, { kind: 'acid', dmg, color: p.color, size: p.size, puddle: p.puddle, src: e });
      return;
    }
    const sp = p.speed * (opts.speedMul || 1) * (p.flame ? R.float(0.8, 1.2) : 1);
    if (p.flame) ang += R.float(-0.12, 0.12);
    this.proj.push({ o: 'e', kind: p.rocket ? 'erocket' : p.flame ? 'eflame' : 'eshot', flame: !!p.flame, x: e.x, y: oy, z: e.z, vx: Math.sin(ang) * sp, vz: Math.cos(ang) * sp, vy: 0, life: (def.range || 15) * 1.4 / sp, age: 0, dmg, r: p.size, color: p.color, blast: p.blast, src: e, homing: opts.homing || 0 });
  }

  // ---------- Damage pipeline ----------
  damage(e, base, o = {}) {
    if (!e.alive) return 0;
    const g = this.g, P = g.player, S = P.S, w = o.w;
    let dmg = base, crit = false;
    if (!o.noCrit) {
      const cc = (w ? w.crit : S.critChance) + (e.status.stun > 0 ? 0.15 : 0);
      if (R.next() < cc) { crit = true; dmg *= w ? w.critDmg : 1.5 + S.critDmg; }
    }
    if (S.firstShot && e.hp >= e.maxHp) dmg *= 1 + S.firstShot;
    if (P.drawBonusT > 0 && !o.dot && w) { dmg *= 1 + 0.4 * S.quickDraw; P.drawBonusT = 0; } // Quick Draw: first hit after a switch
    const dist = Math.hypot(e.x - P.x, e.z - P.z);
    if (S.closeDmg && dist < 4) dmg *= 1 + S.closeDmg;
    if (S.farDmg && dist > 12) dmg *= 1 + S.farDmg;
    if (e.elite || e.boss) dmg *= 1 + S.eliteDmgPct + (w?.eliteDmg || 0);
    if (o.kind === 'burn' || o.kind === 'shock' || o.kind === 'bleed') dmg *= 1 + S.elemDmgPct;
    if (P.frenzyStacks) dmg *= 1; // frenzy affects rate, not damage
    // directional shield
    if (e.def.shield && o.sx !== undefined && !o.dot) {
      const a = Math.atan2(o.sx - e.x, o.sz - e.z);
      let da = a - e.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) < 1.1) { dmg *= 1 - e.def.shield; if (R.next() < 0.3) g.fx.burst(e.x + Math.sin(e.yaw) * 0.6, e.y + 1, e.z + Math.cos(e.yaw) * 0.6, 2, 0xffe0a0, { glow: true, speed: 3, life: 0.15, size: 0.08 }); }
    }
    if (e.armorMul) dmg *= e.armorMul;
    if (e.def.final) dmg = this.finalArmor(e, dmg);
    dmg = Math.max(1, dmg);
    e.hp -= dmg;
    e.flash = 0.09;
    if (!o.dot && !e.boss) e.flinch = Math.min(0.5, (e.flinch || 0) + 0.1 + Math.min(0.3, dmg / e.maxHp)); // jolt back on impact
    if (!o.dot) e.aggro = true;
    // knockback
    if (o.sx !== undefined && !o.dot) {
      const kb = ((w?.knock || 0.4) * (o.melee ? 1.5 : 1)) / (e.def.mass || 1) / (e.boss ? 6 : 1);
      if (kb > 0) { const dx = e.x - o.sx, dz = e.z - o.sz, l = Math.hypot(dx, dz) || 1; e.kx += (dx / l) * kb * 4; e.kz += (dz / l) * kb * 4; }
    }
    g.overlay.number(e.x, e.y + 1.6 * (e.scale || 1) + (e.def.flying || 0), e.z, dmg, crit, o.kind);
    if (!o.dot && !o.quiet) g.audio.play(crit ? 'crit' : 'hit', { metal: e.def.metal, at: e });
    // lifesteal
    const ls = (w?.lifesteal || 0) + (w ? 0 : 0) + (w ? 0 : S.lifesteal * 0);
    const lsTot = ls + (o.melee ? S.lifesteal : S.lifesteal * 0.5);
    if (lsTot > 0 && !o.dot) P.heal(dmg * lsTot, true);
    // status procs
    if (!o.noProc && !o.dot) {
      const burn = (w?.burn || 0) + (w ? 0 : S.burnChance);
      if (burn && R.next() < burn) { e.status.burn = 3; e.status.burnDps = Math.max(e.status.burnDps * 0.5, dmg * 0.35); }
      const bleed = (w?.bleed || 0);
      if (bleed && R.next() < bleed) { e.status.bleed = 4; e.status.bleedDps = Math.max(e.status.bleedDps * 0.5, dmg * 0.25); }
      if (w && w.stun && R.next() < w.stun) e.status.stun = Math.max(e.status.stun, e.boss ? 0.2 : 0.8);
      const shock = (w?.shock || 0);
      if (shock && R.next() < shock) { e.status.shock = 2; this.chain(e, dmg * 0.6, 3, new Set([e]), w); }
      if (w?.legendary === 'explodeHits' && !o.splash) this.explosion(e.x, e.z, 1.6, dmg * 0.35, 'p', { w, noProc: true, splash: true, quiet: true, small: true });
      if (w?.legendary === 'storm' && (++this.hitCounter % 4 === 0)) this.chain(e, dmg * 0.7, 4, new Set([e]), w);
    }
    if (e.status.burn > 0 && o.kind !== 'burn' && R.next() < 0.1) g.fx.burst(e.x, e.y + 1, e.z, 1, 0xff8020, { glow: true, speed: 1, up: 2, life: 0.4 });
    // execute
    if (S.execute && !e.boss && e.hp > 0 && e.hp < e.maxHp * S.execute) { e.hp = 0; g.overlay.text(e.x, e.y + 2, e.z, 'EXECUTED', '#ff6040'); }
    if (e.hp <= 0) {
      g.enemies.kill(e, { w, crit, sx: o.sx, sz: o.sz, over: -e.hp, blast: o.kind === 'blast', melee: o.melee });
      // hit-stop: a few frames of slow motion on heavy or critical kills (rate-limited)
      if (!o.dot && (crit || o.melee || (P.lastPunch || 0) > 0.8 || e.elite || e.boss) && g.clock - (this.lastStop || 0) > 0.5) { this.lastStop = g.clock; g.hitStop = Math.max(g.hitStop || 0, e.boss ? 0.25 : e.elite ? 0.1 : 0.05); }
    }
    return dmg;
  }

  // Final bosses soak extreme burst: past a sustained 2.5% of their health per second (a 6% reserve refills at that
  // rate) a hit lands at a fifth. Normal builds deal 0.5-1.5% and never notice; runaway ones can't end the run's
  // last fight in a few seconds.
  finalArmor(e, dmg) {
    const now = this.g.time, max = e.maxHp;
    e.soak = Math.max(0, (e.soak || 0) - (now - (e.soakT ?? now)) * 0.025 * max); e.soakT = now;
    const free = Math.max(0, 0.06 * max - e.soak), out = dmg <= free ? dmg : free + (dmg - free) * 0.2;
    e.soak += Math.min(dmg, free);
    return out;
  }

  explosion(x, z, radius, dmg, owner, opts = {}) {
    const g = this.g, y = g.world.gen.height(x, z);
    if (!opts.small) { g.fx.explosion(x, y, z, radius, opts.color ?? 0xff8030); g.renderer.addShake(Math.min(0.8, radius * 0.15)); }
    else g.fx.flash(x, y + 0.6, z, radius * 1.6, opts.color ?? 0xff9040, 0.18);
    if (!opts.quiet) g.audio.play('boom', { size: Math.min(1.4, radius / 3), at: { x, z } });
    if (owner === 'p') {
      for (const e of g.enemies.hash.query(x, z, radius + 2, [])) {
        if (!e.alive || e.hidden) continue;
        const d = Math.hypot(e.x - x, e.z - z);
        if (d > radius + e.r) continue;
        const f = 1 - 0.5 * Math.min(1, d / (radius + e.r));
        this.damage(e, dmg * f, { w: opts.w, sx: x, sz: z, noProc: opts.noProc, splash: true, quiet: true, kind: 'blast' });
      }
    } else {
      const P = g.player, d = Math.hypot(P.x - x, P.z - z);
      if (d < radius + P.r) P.hurt(dmg * (1 - 0.4 * Math.min(1, d / radius)), x, z, { blast: true, src: opts.src });
      if (opts.friendly !== false) for (const e of g.enemies.hash.query(x, z, radius + 1, [])) {
        if (e === opts.src || !e.alive || e.boss) continue;
        if (Math.hypot(e.x - x, e.z - z) < radius) this.damage(e, dmg * 0.5, { sx: x, sz: z, noCrit: true, noProc: true, quiet: true });
      }
    }
    if (opts.fire) this.puddles.push({ x, z, r: radius * 0.8, life: 3, dps: dmg * 0.15, color: 0xff6020, owner });
  }

  // ---------- Update ----------
  update(dt) {
    const g = this.g, P = g.player, world = g.world;
    for (let i = this.proj.length - 1; i >= 0; i--) {
      const p = this.proj[i];
      p.age += dt;
      let dead = p.age >= p.life;
      if (p.homing && p.o === 'e') {
        const a = Math.atan2(P.x - p.x, P.z - p.z), sp = Math.hypot(p.vx, p.vz), cur = Math.atan2(p.vx, p.vz);
        let da = a - cur; da = Math.atan2(Math.sin(da), Math.cos(da));
        const na = cur + Math.max(-p.homing * dt, Math.min(p.homing * dt, da));
        p.vx = Math.sin(na) * sp; p.vz = Math.cos(na) * sp;
      }
      if (p.kind === 'shard') {
        const t = p.target && p.target.alive ? p.target : (p.target = g.enemies.nearest(p.x, p.z, 12, false));
        if (t) { const a = Math.atan2(t.x - p.x, t.z - p.z), sp = 18, cur = Math.atan2(p.vx, p.vz); let da = a - cur; da = Math.atan2(Math.sin(da), Math.cos(da)); const na = cur + Math.max(-8 * dt, Math.min(8 * dt, da)); p.vx = Math.sin(na) * sp; p.vz = Math.cos(na) * sp; }
      }
      const mx = p.vx * dt, mz = p.vz * dt, md = Math.hypot(mx, mz);
      const steps = Math.max(1, Math.ceil(md / 0.45));
      for (let s = 0; s < steps && !dead; s++) {
        const px0 = p.lx ?? p.x, pz0 = p.lz ?? p.z; p.lx = undefined;
        p.x += mx / steps; p.z += mz / steps;
        if (p.lob) { p.vy -= p.gY * dt / steps; p.y += p.vy * dt / steps; }
        // walls: exact swept test from the previous position (the first step starts at the shooter's body)
        if (!p.lob) {
          const th = world.segmentHit(px0, pz0, p.x, p.z);
          if (th >= 0) {
            dead = true;
            const k = Math.max(0, th - 0.02), hx = px0 + (p.x - px0) * k, hz = pz0 + (p.z - pz0) * k;
            p.x = hx; p.z = hz;
            if (p.kind !== 'flame') {
              g.fx.burst(hx, p.y, hz, 3, 0xffd080, { glow: true, speed: 3, life: 0.2, size: 0.08 });
              if (p.blast) this.explosion(hx, hz, p.blast, p.dmg, p.o, { w: p.w, src: p.src });
            }
            break;
          }
        }
        if (p.lob) {
          const gh = world.gen.height(p.x, p.z);
          if (p.y <= gh + 0.1 && p.vy < 0) { dead = true; this.land(p); break; }
          continue;
        }
        if (p.o === 'p') {
          for (const e of g.enemies.hash.query(p.x, p.z, p.r + 2.5, _q)) {
            if (!e.alive || e.hidden || (p.hit && p.hit.has(e))) continue;
            const rr = e.r + p.r;
            if ((e.x - p.x) ** 2 + (e.z - p.z) ** 2 > rr * rr) continue;
            if (p.blast) { this.explosion(p.x, p.z, p.blast, p.dmg, 'p', { w: p.w }); dead = true; break; }
            const dmgMul = p.kind === 'flame' ? Math.max(0.4, 1 - p.age / p.life * 0.6) : 1;
            this.damage(e, p.dmg * dmgMul, { w: p.w, sx: p.sx, sz: p.sz, kind: p.kind === 'flame' ? 'burn' : undefined, quiet: p.kind === 'flame' });
            if (p.kind === 'flame' && R.next() < 0.5) { e.status.burn = 2.5; e.status.burnDps = Math.max(e.status.burnDps, p.dmg * 1.2); }
            if (p.kind !== 'flame') { if (e.def.metal) g.fx.directional(p.x, p.y, p.z, p.vx, p.vz, 4, 0xffd080, { speed: 4.5, life: 0.4, size: 0.1, glow: true, ground: e.y }); else { const l = Math.hypot(p.vx, p.vz) || 1; g.fx.spray(p.x, p.y, p.z, p.vx / l, p.vz / l, 3 + Math.min(4, Math.round(p.dmg / 10)), e.blood ?? 0x7a1a12, e.y, Math.min(1.4, 0.7 + p.dmg / 50)); } }
            (p.hit ||= new Set()).add(e);
            if (p.pierce-- <= 0) { dead = true; break; }
          }
        } else {
          if (!P.dead && P.invuln <= 0) {
            const rr = P.r + p.r;
            if ((P.x - p.x) ** 2 + (P.z - p.z) ** 2 < rr * rr && Math.abs(p.y - (P.y + 1)) < 1.6) {
              dead = true;
              if (p.blast) this.explosion(p.x, p.z, p.blast, p.dmg, 'e', { src: p.src });
              else P.hurt(p.dmg, p.x - p.vx, p.z - p.vz, { src: p.src });
              if (p.flame) P.ignite(p.dmg * 0.9, 2);
              g.fx.burst(p.x, p.y, p.z, 4, p.color ?? 0xff8040, { glow: true, speed: 3, life: 0.25, size: 0.1 });
            }
          }
        }
      }
      if (!dead && p.age >= p.life && p.blast && !p.lob) { this.explosion(p.x, p.z, p.blast, p.dmg, p.o, { w: p.w, src: p.src }); }
      if (!dead && p.age >= p.life && p.lob) this.land(p);
      // trails
      if (p.kind === 'rocket' || p.kind === 'erocket') g.fx.particle(p.x, p.y, p.z, R.float(-0.5, 0.5), R.float(0, 1), R.float(-0.5, 0.5), 0.9, 0.5, 0x8a8a8a, { g: -1, drag: 2, smoke: true });
      if (p.kind === 'eflame' && R.next() < 0.5) g.fx.particle(p.x, p.y, p.z, R.float(-0.5, 0.5), R.float(0.5, 1.5), R.float(-0.5, 0.5), 0.35, 0.3, R.next() < 0.5 ? 0xff9030 : 0xffd060, { g: -2, glow: true });
      if (p.kind === 'acid' && R.next() < 0.3) g.fx.particle(p.x, p.y, p.z, 0, 0, 0, 0.3, 0.15, p.color, { g: 2, glow: true });
      if (dead || p.age >= p.life) { this.proj[i] = this.proj[this.proj.length - 1]; this.proj.pop(); }
    }

    // puddles (acid / fire)
    for (let i = this.puddles.length - 1; i >= 0; i--) {
      const u = this.puddles[i]; u.life -= dt;
      if (u.life <= 0) { this.puddles.splice(i, 1); continue; }
      u.tick = (u.tick || 0) - dt;
      if (R.next() < dt * 6) g.fx.particle(u.x + R.float(-u.r, u.r) * 0.7, g.world.gen.height(u.x, u.z) + 0.1, u.z + R.float(-u.r, u.r) * 0.7, 0, R.float(0.5, 1.5), 0, 0.6, 0.15, u.color, { g: -1, glow: true });
      if (u.tick <= 0) {
        u.tick = 0.4;
        if (u.owner === 'e') { if (Math.hypot(P.x - u.x, P.z - u.z) < u.r + P.r * 0.5) { P.hurt(u.dps * 0.4, u.x, u.z, { dot: true, src: { name: 'toxic sludge' } }); if (u.rad) P.addRad(u.rad * 0.4); } }
        else for (const e of g.enemies.hash.query(u.x, u.z, u.r + 1, _q)) if (e.alive && Math.hypot(e.x - u.x, e.z - u.z) < u.r) this.damage(e, u.dps * 0.4, { dot: true, kind: 'burn', noCrit: true });
      }
    }

    this.updateGadgets(dt);
  }

  land(p) {
    const g = this.g;
    if (p.kind === 'grenade' || p.blast) this.explosion(p.x, p.z, p.blast || 3, p.dmg, p.o, { w: p.w, src: p.src, fire: p.fire });
    else if (p.kind === 'acid') {
      g.fx.burst(p.x, p.y + 0.2, p.z, 8, p.color, { glow: true, speed: 3, life: 0.4, size: 0.15 });
      const P = g.player;
      if (Math.hypot(P.x - p.x, P.z - p.z) < 1.4 + P.r) P.hurt(p.dmg, p.x, p.z, { src: p.src });
      if (p.puddle) { this.puddles.push({ x: p.x, z: p.z, r: 1.6, life: 4, dps: p.dmg * 0.6, color: p.color, owner: 'e', rad: 6 }); g.fx.decal(p.x, g.world.gen.height(p.x, p.z), p.z, 3, 0x4a8a20, 4.5); }
    }
  }

  // ---------- Engineer gadgets ----------
  updateGadgets(dt) {
    const g = this.g, P = g.player, S = P.S;
    const scale = weaponDmgScale(Math.max(1, P.level)) * (1 + S.dmgPct + S.demoPct);
    // turrets
    if (S.turret > 0 && !P.dead) {
      this.turretCd -= dt;
      const maxT = 1 + Math.floor(S.turret / 2);
      if (this.turretCd <= 0 && g.enemies.list.length) {
        this.turretCd = 11 - S.turret;
        if (this.turrets.length >= maxT) this.turrets.shift();
        const sp = g.world.findFree(P.x + R.float(-1.5, 1.5), P.z + R.float(-1.5, 1.5), 0.5, 10, 2);
        if (sp) { this.turrets.push({ x: sp.x, z: sp.z, y: g.world.gen.height(sp.x, sp.z), life: 14 + S.turret * 2, cd: 0.5, yaw: P.yaw, pop: 0 }); g.audio.play('reload'); g.fx.burst(sp.x, P.y + 0.3, sp.z, 6, 0xc89a30, { speed: 2, life: 0.4 }); }
      }
    }
    this.turretPool.begin();
    for (let i = this.turrets.length - 1; i >= 0; i--) {
      const t = this.turrets[i]; t.life -= dt; t.cd -= dt; t.pop = Math.min(1, t.pop + dt * 4);
      if (t.life <= 0) { this.turrets.splice(i, 1); g.fx.burst(t.x, t.y + 0.5, t.z, 8, 0x5a5a5a, { speed: 3, life: 0.5 }); continue; }
      const e = g.enemies.nearest(t.x, t.z, 13, true);
      if (e) {
        const a = Math.atan2(e.x - t.x, e.z - t.z); t.yaw = a;
        if (t.cd <= 0) {
          t.cd = 1 / (3 + S.turret * 0.5);
          const w = { dmg: 6 * scale * (1 + 0.35 * (S.turret - 1)), crit: S.critChance, critDmg: 1.5 + S.critDmg, knock: 0.3, pierce: 0 };
          this.proj.push({ o: 'p', kind: 'bullet', x: t.x + Math.sin(a) * 0.6, y: t.y + 1, z: t.z + Math.cos(a) * 0.6, vx: Math.sin(a) * 32, vz: Math.cos(a) * 32, vy: 0, life: 0.45, age: 0, dmg: w.dmg, pierce: 0, r: 0.25, w, sx: t.x, sz: t.z });
          g.fx.flash(t.x + Math.sin(a) * 0.9, t.y + 1, t.z + Math.cos(a) * 0.9, 0.4, 0xffc060, 0.05);
          g.audio.play('smg');
        }
      }
      const s = t.pop;
      this.turretPool.push(t.x, t.y, t.z, t.yaw, s, s, s);
      g.fx.shadow(t.x, t.y, t.z, 0.5);
    }
    this.turretPool.end();
    // drones
    const want = S.drone > 0 ? 1 + Math.floor(S.drone / 3) : 0;
    while (this.drones.length < want) this.drones.push({ a: this.drones.length * Math.PI, cd: 0.5, x: P.x, z: P.z, y: P.y + 2 });
    while (this.drones.length > want) this.drones.pop();
    this.dronePool.begin();
    for (const d of this.drones) {
      d.a += dt * 1.4; d.cd -= dt;
      const tx = P.x + Math.sin(d.a) * 2.2, tz = P.z + Math.cos(d.a) * 2.2;
      d.x += (tx - d.x) * Math.min(1, dt * 6); d.z += (tz - d.z) * Math.min(1, dt * 6); d.y = P.y + 2.2 + Math.sin(d.a * 3) * 0.15;
      const e = g.enemies.nearest(d.x, d.z, 12, true);
      let yaw = d.a + Math.PI / 2;
      if (e) {
        yaw = Math.atan2(e.x - d.x, e.z - d.z);
        if (d.cd <= 0) {
          d.cd = 0.5 - S.drone * 0.04;
          const w = { dmg: 5 * scale * (1 + 0.3 * (S.drone - 1)), crit: S.critChance, critDmg: 1.5 + S.critDmg, knock: 0.2, shock: S.drone >= 2 ? 0.1 : 0, pierce: 0 };
          this.g.fx.beam(d.x, d.y, d.z, e.x, e.y + 1, e.z, 0x40ff80, 0.06, 0.08);
          this.damage(e, w.dmg, { w, sx: d.x, sz: d.z, quiet: true });
          g.audio.play('laser');
        }
      }
      this.dronePool.push(d.x, d.y, d.z, yaw);
      g.fx.shadow(d.x, g.world.gen.height(d.x, d.z), d.z, 0.3);
    }
    this.dronePool.end();
  }

  render() {
    const g = this.g;
    this.tracerPool.begin(); this.coreOrbPool.begin(); this.solidPool.begin();
    const fx = g.fx;
    for (const p of this.proj) {
      const yaw = Math.atan2(p.vx, p.vz);
      switch (p.kind) {
        case 'bullet': this.tracerPool.push(p.x, p.y, p.z, yaw, 0.06, 0.06, 1.0, 1.0, 0.85, 0.45); fx.glow(p.x, p.y, p.z, 0.45, 0xffc060, 0.6); break;
        case 'pellet': this.tracerPool.push(p.x, p.y, p.z, yaw, 0.06, 0.06, 0.45, 1.0, 0.75, 0.35); break;
        case 'bolt': this.tracerPool.push(p.x, p.y, p.z, yaw, 0.06, 0.06, 1.0, 0.8, 0.7, 0.5); fx.glow(p.x, p.y, p.z, 0.35, 0xd0c0a0, 0.4); break;
        case 'shard': this.tracerPool.push(p.x, p.y, p.z, yaw, 0.1, 0.1, 0.6, 0.6, 1.0, 0.7); fx.glow(p.x, p.y, p.z, 0.8, 0x90ffb0, 0.8); break;
        case 'flame': {
          const k = p.age / p.life, s = 0.8 + k * 2.6;
          fx.glow(p.x, p.y + k * 0.8, p.z, s, k < 0.35 ? 0xffd070 : 0xff7020, (1 - k) * 0.9);
          break;
        }
        case 'grenade': case 'rocket': case 'erocket':
          this.solidPool.push(p.x, p.y, p.z, yaw, 0.45, 0.45, 0.45, 1, 1, 1, p.lob ? p.age * 10 : Math.PI / 2);
          if (p.kind !== 'grenade') fx.glow(p.x - p.vx * 0.03, p.y, p.z - p.vz * 0.03, 1.4, 0xff9030, 0.9);
          break;
        default: { // enemy shots / acid
          _c.setHex(p.color ?? 0xff6030);
          const s = (p.r || 0.2) * 2;
          fx.glow(p.x, p.y, p.z, s * 4, p.color ?? 0xff6030, 0.85);
          this.coreOrbPool.push(p.x, p.y, p.z, 0, s * 0.7, s * 0.7, s * 0.7, Math.min(1, _c.r + 0.5), Math.min(1, _c.g + 0.5), Math.min(1, _c.b + 0.5));
        }
      }
      if (p.lob) g.fx.shadow(p.x, g.world.gen.height(p.x, p.z), p.z, 0.25);
    }
    this.tracerPool.end(); this.coreOrbPool.end(); this.solidPool.end();
  }
}
