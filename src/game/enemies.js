// Enemy manager: spawning, AI behaviors, separation, instanced rendering, death.
import * as THREE from 'three';
import { InstPool } from '../render/instancer.js';
import { buildEnemyGeometry } from '../render/models.js';
import { applyLimbAnimation } from '../render/geo.js';
import { SpatialHash } from '../core/spatial.js';
import { fx as R } from '../core/rng.js';
import { ENEMIES, BOSSES, BIOME_PALETTE, hpScale, dmgScale, xpScale } from './enemyTypes.js';
import { BIOMES } from '../world/biomes.js';

const _q = [], _v = { x: 0, z: 0 };
// how each creature sounds when it is hunting you
const VOICE = { radrat: 'squeal', dog: 'snarl', bloater: 'moan', roach: 'chitter', spitter: 'moan', brute: 'roar', mantis: 'chitter', worm: 'roar',
  scav: 'shout', gunner: 'shout', shotgunner: 'shout', bomber: 'shout', enforcer: 'shout', drone: 'servo', sentry: 'servo', secbot: 'servo',
  spiderbot: 'chitter', mech: 'servo', feral: 'snarl', husk: 'moan', glowing: 'moan', wraith: 'moan', hivenode: 'chitter' , crawler: 'moan', wasp: 'chitter', shrieker: 'squeal', pyro: 'shout', juggernaut: 'shout', mortar: 'servo' };
const ELITE_AFFIX = [
  { id: 'swift', name: 'Swift', speed: 1.35 }, { id: 'armored', name: 'Armored', armor: 0.6 }, { id: 'volatile', name: 'Volatile', volatile: true },
  { id: 'vampiric', name: 'Leeching', leech: true }, { id: 'irradiated', name: 'Irradiated', aura: true }, { id: 'frenzied', name: 'Frenzied', atk: 0.6 },
];

function shade(hex, k) { return ((Math.min(255, ((hex >> 16) & 255) * k) << 16) | (Math.min(255, ((hex >> 8) & 255) * k) << 8) | Math.min(255, (hex & 255) * k)) >>> 0; }

export class Enemies {
  constructor(game) {
    this.g = game; this.list = []; this.hash = new SpatialHash(4);
    this.pools = new Map();
    this.mat = applyLimbAnimation(new THREE.MeshLambertMaterial({ vertexColors: true }), true);
    this.uid = 1; this.corpses = [];
  }
  // removed, not killed (hp stays > 0): whoever still tracks one of them (contracts, lairs, the nemesis) can tell and respawn it
  reset() { for (const e of this.list) e.alive = false; this.list.length = 0; this.corpses.length = 0; }

  // Building an enemy type's model costs 2-20 ms on a mid-range phone, which used to land in the frame
  // its first pack spawned. Every few seconds, queue the types that can spawn around the player and
  // build them one at a time when the browser reports idle time (setTimeout fallback where
  // requestIdleCallback is missing).
  prewarm() {
    const g = this.g; if (g.inDungeon) return;
    const P = g.player, biome = g.world.gen.biome(P.x, P.z), lvl = g.world.gen.areaLevel(P.x, P.z), B = BIOMES[biome];
    const palKey = biome in BIOME_PALETTE ? biome : 'x', pal = BIOME_PALETTE[biome] || {};
    this.warmQ = this.warmQ || [];
    for (const [id, d] of Object.entries(ENEMIES)) {
      if (d.minLvl > lvl + 3 || (B?.factions && !B.factions[d.faction]) || (d.biomes && !d.biomes.includes(biome))) continue;
      const k = d.model + '|' + palKey;
      if (!this.pools.has(k) && !this.warmQ.some((q) => q.k === k)) this.warmQ.push({ k, model: d.model, palKey, pal });
    }
    if (this.warmQ.length && !this.warmBusy) this.warmNext();
  }
  warmNext() {
    const q = this.warmQ.shift(); if (!q) { this.warmBusy = false; return; }
    this.warmBusy = true;
    const run = (dl) => {
      if (dl && dl.timeRemaining() < 6 && !dl.didTimeout) { this.warmQ.unshift(q); return schedule(); }
      if (!this.pools.has(q.k)) this.pool(q.model, q.palKey, q.pal);
      this.warmNext();
    };
    const schedule = () => (typeof requestIdleCallback === 'function' ? requestIdleCallback(run, { timeout: 1500 }) : setTimeout(run, 120));
    schedule();
  }

  pool(model, palKey, pal) {
    const k = model + '|' + palKey;
    let p = this.pools.get(k);
    if (!p) { const geo = buildEnemyGeometry(model, pal); p = new InstPool(this.g.renderer.scene, geo, this.mat, 16, { shadow: false, anim: true }); p.halos = geo.userData.halos; this.pools.set(k, p); }
    return p;
  }

  spawn(typeId, x, z, level, opts = {}) {
    const def = opts.boss ? BOSSES[typeId] : ENEMIES[typeId];
    if (!def) return null;
    const D = this.g.diff;
    const biome = this.g.world.gen.biome(x, z);
    const pal = BIOME_PALETTE[biome] && !opts.boss ? BIOME_PALETTE[biome] : {};
    const elite = !!opts.elite;
    const hpMul = hpScale(level) * D.hp * (elite ? 3.2 : 1) * (opts.hpMul || 1);
    const e = {
      id: this.uid++, type: typeId, def, x, z, y: this.g.world.gen.height(x, z), r: def.r * (elite ? 1.2 : 1), level,
      hp: def.hp * hpMul, maxHp: def.hp * hpMul, dmg: def.dmg * dmgScale(level) * D.dmg * (elite ? 1.4 : 1),
      speed: def.speed * R.float(0.92, 1.08), yaw: R.float(0, 6.28), kx: 0, kz: 0, vx: 0, vz: 0,
      state: 'move', t: 0, cd: R.float(0.5, 1.5), flash: 0, alive: true, aggro: !!opts.aggro, spawnT: 0,
      status: { burn: 0, burnDps: 0, bleed: 0, bleedDps: 0, shock: 0, stun: 0 },
      scale: (def.scale || 1) * (elite ? 1.3 : 1) * (opts.scaleMul || 1), elite, boss: !!opts.boss, phase: R.float(0, 6),
      homeX: x, homeZ: z, strafe: R.sign(), pool: this.pool(def.model, opts.boss ? 'boss' : biome in BIOME_PALETTE ? biome : 'x', pal),
      xp: def.xp * xpScale(level) * (elite ? 4 : 1), lair: opts.lair || null, minions: 0, parent: opts.parent || null,
      blood: def.metal ? 0x2a2a2a : def.faction === 'ghoul' ? 0x4a6a20 : def.model === 'bloater' ? 0x6a7a20 : 0x6a1a12,
      noDespawn: !!opts.noDespawn,
    };
    if (elite) {
      const a = opts.affix || ELITE_AFFIX[Math.floor(R.next() * ELITE_AFFIX.length)];
      e.affix = a; e.name = a.name + ' ' + def.name;
      if (a.speed) e.speed *= a.speed;
      if (a.armor) e.armorMul = a.armor;
      if (a.atk) e.atkMul = a.atk;
    } else e.name = def.name;
    if (def.behavior === 'burrow') { e.state = 'under'; e.hidden = true; }
    this.list.push(e);
    if (opts.boss && this.g.bosses) this.g.bosses.init(e);
    return e;
  }

  nearest(x, z, range, visible) {
    let best = null, bd = range * range;
    for (const e of this.hash.query(x, z, range, _q)) {
      if (!e.alive || e.hidden || e.spawnT < 0.3) continue;
      const d = (e.x - x) ** 2 + (e.z - z) ** 2;
      if (d < bd && !(visible && this.g.world.lineBlocked(x, z, e.x, e.z))) { bd = d; best = e; }
    }
    return best;
  }

  shriek(e) {
    const g = this.g, R2 = e.def.shriekR || 10, P = g.player;
    g.fx.ring(e.x, e.y + 0.15, e.z, R2, 0xff4060, 0.7, { grow: true }); g.fx.ring(e.x, e.y + 0.15, e.z, R2 * 0.55, 0xffa0a0, 0.5, { grow: true });
    g.fx.flash(e.x, e.y + 1.4, e.z, 1.4, 0xff6040, 0.3);
    g.audio.play('voice', { kind: 'squeal', at: e }); g.audio.play('voice', { kind: 'roar', at: e });
    for (const o of this.hash.query(e.x, e.z, R2, [])) {
      if (o === e || !o.alive || o.boss || Math.hypot(o.x - e.x, o.z - e.z) > R2) continue;
      if (!(o.hasteT > 0)) { o.baseSpeed = o.speed; o.speed *= 1.6; o.prevAtkMul = o.atkMul; o.atkMul = (o.atkMul || 1) * 0.65; }
      o.hasteT = 5; o.aggro = true;
    }
    if (Math.hypot(P.x - e.x, P.z - e.z) < R2) g.renderer.addShake(0.2);
  }

  kill(e, o = {}) {
    if (!e.alive) return;
    e.alive = false;
    const g = this.g, fx = g.fx;
    const s = e.scale;
    const bursts = e.def.behavior === 'explode';
    // gory deaths: blasts usually, big overkills and crits sometimes, plus a small random share
    const gib = !e.hidden && !e.boss && (bursts || (o.blast && R.next() < 0.5) || (o.over > e.maxHp * 0.5 && R.next() < 0.35) || (o.crit && R.next() < 0.12) || R.next() < 0.05);
    const kdx = o.sx !== undefined ? e.x - o.sx : 0, kdz = o.sx !== undefined ? e.z - o.sz : 0, kl = Math.hypot(kdx, kdz) || 1;
    if (gib) { fx.gore(e.x, e.y, e.z, s, e.blood, kdx / kl, kdz / kl, e.y, !!e.def.metal); g.renderer.addShake?.(0.08 * s); }
    fx.burst(e.x, e.y + 0.8 * s, e.z, (bursts ? 12 : 7) + s * 3, e.blood, { speed: 4.5 * Math.sqrt(s), up: 5, life: 0.8, size: 0.12 * s, ground: e.y, stain: !e.def.metal });
    if (bursts || e.def.metal) fx.burst(e.x, e.y + 0.6 * s, e.z, 4 + s * 2, e.def.metal ? 0x5a5a5a : 0x3a2a22, { speed: 3, up: 4, life: 1.2, size: 0.22 * s, ground: e.y });
    if (e.def.metal) fx.burst(e.x, e.y + 0.8, e.z, 6, 0xffc060, { glow: true, speed: 5, life: 0.4, size: 0.1 });
    if (!bursts && !e.hidden && !gib) {
      if (this.corpses.length > 30) this.corpses.shift();
      this.corpses.push({ pool: e.pool, x: e.x, y: e.y, z: e.z, yaw: e.yaw + (Math.random() - 0.5) * 0.6, s: e.scale, t: 0, fly: (e.def.flying || 0) + (e.jumpY || 0), blood: e.blood, metal: !!e.def.metal, r: e.r, side: Math.random() < 0.5 ? -1 : 1, spurt: e.def.metal ? 0 : R.float(0.4, 0.9), st: 0 });
    } else if (!gib) fx.decal(e.x, e.y, e.z, 1.4 * s + 0.6, e.blood, 45, { grow: 0.3 });
    g.audio.play('die', { kind: e.def.metal ? 'metal' : 'flesh', at: e });
    g.onKill(e, o);
    // on-death effects
    if (e.def.behavior === 'explode' || e.affix?.volatile) {
      const blast = e.def.blast || 2.5;
      g.combat.explosion(e.x, e.z, blast * 0.85, e.dmg * (o.selfDestruct ? 1 : e.def.behavior === 'explode' ? 0.6 : 0.5), 'e', { src: e, color: e.def.metal ? 0xffa040 : e.def.fire ? 0xff6020 : 0x9aff40, fire: e.def.fire });
      if (e.def.rad) for (let i = 0; i < 1; i++) g.combat.puddles.push({ x: e.x, z: e.z, r: 2, life: 4, dps: e.dmg * 0.3, color: 0x9aff40, owner: 'e', rad: e.def.rad });
    }
    if (e.def.splits) for (let i = 0; i < 2; i++) { const c = this.spawn(e.def.splits, e.x + R.float(-1, 1), e.z + R.float(-1, 1), Math.max(1, e.level - 1), { aggro: true }); if (c) c.spawnT = 0.3; }
    if (e.parent) e.parent.minions--;
    if (e.boss && g.bosses) g.bosses.onDeath(e);
  }

  update(dt) {
    const g = this.g, P = g.player, world = g.world;
    this.warmT = (this.warmT ?? 1) - dt; if (this.warmT <= 0) { this.warmT = 3; this.prewarm(); }
    this.hash.clear();
    for (const e of this.list) if (e.alive) this.hash.insert(e);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      if (!e.alive) { this.list[i] = this.list[this.list.length - 1]; this.list.pop(); continue; }
      const dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz);
      // despawn when far away (not bosses / lair guards)
      if (d > 75 && !e.boss && !e.noDespawn) { e.alive = false; if (e.parent) e.parent.minions--; continue; }
      if (e.lair && d > 70) { e.alive = false; continue; }
      e.spawnT += dt; e.flash -= dt; e.t -= dt; e.cd -= dt * (e.status.shock > 0 ? 0.6 : 1);
      // status
      const st = e.status;
      if (st.burn > 0) { st.burn -= dt; st.bt = (st.bt || 0) - dt; if (st.bt <= 0) { st.bt = 0.5; g.combat.damage(e, st.burnDps * 0.5, { dot: true, kind: 'burn', noCrit: true }); g.fx.burst(e.x, e.y + 1, e.z, 2, 0xff8020, { glow: true, speed: 1, up: 3, life: 0.5, g: -2 }); } }
      if (st.bleed > 0) { st.bleed -= dt; st.blt = (st.blt || 0) - dt; if (st.blt <= 0) { st.blt = 0.6; g.combat.damage(e, st.bleedDps * 0.6, { dot: true, kind: 'bleed', noCrit: true }); g.fx.burst(e.x, e.y + 0.8, e.z, 2, e.blood, { speed: 1, life: 0.5, ground: e.y }); } }
      if (st.shock > 0) st.shock -= dt;
      if (!e.alive) continue;
      // sight, every 0.25 s per enemy (staggered): los = a clear shot, clear = a clear walk for its body
      if (e.aggro && !e.def.flying) {
        e.sightT = (e.sightT ?? R.float(0, 0.25)) - dt;
        if (e.sightT <= 0) { e.sightT = 0.25; e.los = !world.lineBlocked(e.x, e.z, P.x, P.z); e.clear = e.los && world.segmentHit(e.x, e.z, P.x, P.z, Math.min(0.6, e.r * 0.8)) < 0; }
      } else { e.los = true; e.clear = true; }
      if (st.stun > 0) { st.stun -= dt; e.state = e.state === 'under' ? 'under' : 'move'; }
      else if (e.boss && g.bosses) g.bosses.think(e, dt, d, dx, dz);
      else this.ai(e, dt, d, dx, dz);
      // knockback
      e.x += e.kx * dt; e.z += e.kz * dt;
      const kd = Math.exp(-dt * 8); e.kx *= kd; e.kz *= kd;
      // separation
      if (!e.hidden) for (const o of this.hash.query(e.x, e.z, e.r + 1.5, _q)) {
        if (o === e || o.hidden || !o.alive) continue;
        const ox = e.x - o.x, oz = e.z - o.z, rr = e.r + o.r, d2 = ox * ox + oz * oz;
        if (d2 < rr * rr && d2 > 1e-6) {
          const dd = Math.sqrt(d2), push = (rr - dd) * 0.5, m = (o.def.mass || 1) / ((e.def.mass || 1) + (o.def.mass || 1)) * 2;
          e.x += (ox / dd) * push * m; e.z += (oz / dd) * push * m;
        }
      }
      // player body block
      if (!e.hidden && !P.dead) {
        const rr = e.r + P.r, pd = Math.hypot(e.x - P.x, e.z - P.z);
        if (pd < rr && pd > 1e-4) { e.x = P.x + ((e.x - P.x) / pd) * rr; e.z = P.z + ((e.z - P.z) / pd) * rr; }
      }
      if (!e.def.flying && e.state !== 'leap') {
        const bx = e.x, bz = e.z;
        if (world.resolve(e, e.r * 0.9)) {
          e.blocked = (e.blocked || 0) + dt;
          if (e.state === 'charge') { e.state = 'move'; e.status.stun = 1; g.fx.burst(e.x, e.y + 1, e.z, 6, 0xd0c0a0, { speed: 3, life: 0.5 }); g.renderer.addShake(0.2); }
        } else e.blocked = Math.max(0, (e.blocked || 0) - dt * 2);
      }
      e.y = world.gen.height(e.x, e.z);
    }
  }

  moveToward(e, tx, tz, speed, dt, faceTarget = true) {
    let dx = tx - e.x, dz = tz - e.z; const d = Math.hypot(dx, dz) || 1;
    dx /= d; dz /= d;
    // chasing the player around walls: follow the flow field (nav.js) instead of walking into the obstacle
    const P = this.g.player, nav = this.g.nav;
    if (tx === P.x && tz === P.z && nav && !e.def.flying && (!e.clear || e.blocked > 0.3) && nav.flow(e.x, e.z, _v)) {
      const k = Math.min(1, dt * 12); // smooth the turn between cells
      e.fdx = (e.fdx ?? _v.x) + (_v.x - (e.fdx ?? _v.x)) * k; e.fdz = (e.fdz ?? _v.z) + (_v.z - (e.fdz ?? _v.z)) * k;
      const l = Math.hypot(e.fdx, e.fdz) || 1; dx = e.fdx / l; dz = e.fdz / l;
    } else if (e.blocked > 0.15) { // simple obstacle steering: when blocked, slide perpendicular
      const s = e.strafe; const nx = dx * 0.3 + -dz * s, nz = dz * 0.3 + dx * s; dx = nx; dz = nz; if (e.blocked > 1.5) { e.strafe *= -1; e.blocked = 0.2; } }
    const sp = speed * (e.status.shock > 0 ? 0.6 : 1);
    e.x += dx * sp * dt; e.z += dz * sp * dt;
    if (faceTarget) e.yaw = turn(e.yaw, Math.atan2(dx, dz), dt * 10);
    e.moving = true;
  }

  ai(e, dt, d, dx, dz) {
    const g = this.g, P = g.player, def = e.def;
    e.moving = false;
    const aggroR = def.behavior === 'turret' || def.behavior === 'spawner' ? 18 : 24;
    if (!e.aggro) {
      if (d < aggroR || (P.noise > 0 && d < 34)) { e.aggro = true; e.vocT = R.float(0, 1.5); }
      else { // idle wander
        if (def.speed > 0) { if (e.t <= 0) { e.t = R.float(2, 5); e.wx = e.homeX + R.float(-6, 6); e.wz = e.homeZ + R.float(-6, 6); } if (e.wx !== undefined && Math.hypot(e.wx - e.x, e.wz - e.z) > 0.5) this.moveToward(e, e.wx, e.wz, e.speed * 0.3, dt); }
        return;
      }
    }
    if (P.dead) { if (def.speed > 0) this.moveToward(e, e.homeX, e.homeZ, e.speed * 0.4, dt); return; }
    e.vocT = (e.vocT ?? R.float(2, 6)) - dt;
    if (e.vocT <= 0) { e.vocT = R.float(3, 8); const v = VOICE[e.def.model]; if (v && d < 26) g.audio.play('voice', { kind: v, at: e }); }
    const face = Math.atan2(dx, dz);
    const atkMul = e.atkMul || 1;
    const reachD = e.r + P.r + (def.reach || 0.6);
    // irradiated elites / glowing ones
    if ((def.behavior === 'aura' || e.affix?.aura) && d < (def.auraR || 3.5)) P.addRad((def.auraRad || 12) * dt * (1 - d / (def.auraR || 3.5)));

    // shrieker haste wears off
    if (e.hasteT > 0) { e.hasteT -= dt; if (e.hasteT <= 0) { e.speed = e.baseSpeed ?? e.speed; e.atkMul = e.prevAtkMul; } }
    switch (def.behavior) {
      case 'chase': case 'blink': case 'aura': case 'charge': case 'leap': {
        if (e.state === 'windup') {
          e.yaw = turn(e.yaw, face, dt * 8);
          if (e.t <= 0) { if (d < reachD + 0.5) this.hitPlayer(e, e.dmg); e.state = 'move'; e.cd = def.atkCd * atkMul; }
          break;
        }
        if (e.state === 'charge') {
          e.x += Math.sin(e.cyaw) * def.chargeSpeed * dt; e.z += Math.cos(e.cyaw) * def.chargeSpeed * dt; e.yaw = e.cyaw;
          if (!e.chit && d < reachD + 0.3) { e.chit = true; this.hitPlayer(e, e.dmg * 1.3); P.knock(Math.sin(e.cyaw) * 14, Math.cos(e.cyaw) * 14); }
          if (R.next() < 0.5) g.fx.particle(e.x, e.y + 0.1, e.z, R.float(-1, 1), 1, R.float(-1, 1), 0.6, 0.35, 0x8a7a60, { g: -0.5, drag: 2, smoke: true });
          if (e.t <= 0) { e.state = 'move'; e.cd = def.atkCd; }
          break;
        }
        if (e.state === 'chargeWind') {
          e.yaw = turn(e.yaw, face, dt * 3);
          if (e.t <= 0) { e.state = 'charge'; e.cyaw = e.yaw; e.t = 0.75; e.chit = false; g.audio.play('growl', { at: e }); }
          break;
        }
        if (e.state === 'leapWind') { e.yaw = turn(e.yaw, face, dt * 8); if (e.t <= 0) { e.state = 'leap'; e.lt = 0; e.lx0 = e.x; e.lz0 = e.z; e.ltx = P.x; e.ltz = P.z; } break; }
        if (e.state === 'leap') {
          e.lt += dt / 0.5; const k = Math.min(1, e.lt);
          e.x = e.lx0 + (e.ltx - e.lx0) * k; e.z = e.lz0 + (e.ltz - e.lz0) * k; e.jumpY = Math.sin(k * Math.PI) * 2.5;
          if (k >= 1) { e.state = 'move'; e.jumpY = 0; e.cd = def.atkCd; g.fx.burst(e.x, e.y + 0.1, e.z, 8, 0x8a7a60, { speed: 4, life: 0.4 }); if (Math.hypot(P.x - e.x, P.z - e.z) < 1.8) this.hitPlayer(e, e.dmg); }
          break;
        }
        // special openers
        if (def.behavior === 'charge' && e.cd <= 0 && d > 4 && d < 12 && !g.world.lineBlocked(e.x, e.z, P.x, P.z)) {
          e.state = 'chargeWind'; e.t = def.windup; g.fx.beam(e.x, e.y + 0.15, e.z, e.x + dx / d * 10, e.y + 0.15, e.z + dz / d * 10, 0xff3020, 0.5, def.windup); g.audio.play('windup', { at: e }); break;
        }
        if (def.behavior === 'leap' && e.cd <= 0 && d > 3 && d < 9) { e.state = 'leapWind'; e.t = def.windup; g.fx.ring(P.x, P.y + 0.1, P.z, 1.8, 0xff3020, def.windup + 0.5, { fill: true }); g.audio.play('windup', { at: e }); break; }
        if (def.behavior === 'blink' && e.cd <= 0 && d > 5 && d < 18) {
          const a = R.float(0, 6.28), nx = P.x + Math.sin(a) * 2.2, nz = P.z + Math.cos(a) * 2.2;
          if (!g.world.pointBlocked(nx, nz, e.r)) {
            g.fx.burst(e.x, e.y + 1, e.z, 10, 0x60ffff, { glow: true, speed: 3, life: 0.4 }); e.x = nx; e.z = nz;
            g.fx.burst(e.x, e.y + 1, e.z, 10, 0x60ffff, { glow: true, speed: 3, life: 0.4 });
            e.state = 'windup'; e.t = def.windup + 0.2; e.cd = def.blinkCd; break;
          }
        }
        if (def.behavior === 'aura' && e.cd <= 0 && d < def.range && d > 3) {
          e.cd = def.atkCd * atkMul; g.combat.enemyShot(e, face, def, e.dmg, { homing: 1.2 }); g.audio.play('spit', { at: e }); g.fx.flash(e.x, e.y + 1.2, e.z, 2.5, 0x9aff40, 0.3);
        }
        if (d < reachD) {
          if (e.cd <= 0) { e.state = 'windup'; e.t = def.windup; }
          e.yaw = turn(e.yaw, face, dt * 8);
        } else this.moveToward(e, P.x, P.z, e.speed, dt);
        break;
      }
      case 'ranged': case 'turret': {
        if (e.state === 'windup') {
          e.yaw = turn(e.yaw, face, dt * 6);
          if (def.laser) { const ex = e.x + Math.sin(e.yaw) * 0.6, ez = e.z + Math.cos(e.yaw) * 0.6; g.fx.beam(ex, e.y + 1.1, ez, ex + Math.sin(e.yaw) * def.range, e.y + 1.1, ez + Math.cos(e.yaw) * def.range, 0xff2020, 0.04, 0.03); }
          if (e.t <= 0) { e.state = 'burst'; e.shots = def.burst || 1; e.t = 0; }
          break;
        }
        if (e.state === 'burst') {
          if (e.t <= 0) {
            const aim = def.laser ? e.yaw : face + R.float(-0.06, 0.06);
            if (def.pellets) for (let i = 0; i < def.pellets; i++) g.combat.enemyShot(e, aim + (i - (def.pellets - 1) / 2) * (def.spread / def.pellets), def, e.dmg);
            else g.combat.enemyShot(e, aim, def, e.dmg);
            g.fx.flash(e.x + Math.sin(aim) * 0.8, e.y + 1.1, e.z + Math.cos(aim) * 0.8, 0.5, def.proj.color, 0.06);
            g.audio.play(def.proj.lob ? 'spit' : 'enemyShot', { at: e });
            e.shots--; e.t = def.burstGap || 0.1;
            if (e.shots <= 0) { e.state = 'move'; e.cd = def.atkCd * atkMul * R.float(0.85, 1.2); }
          }
          break;
        }
        if (def.speed > 0) {
          if (d > def.prefDist + 1.5 || !e.los) this.moveToward(e, P.x, P.z, e.speed, dt); // no line of fire: close in around the wall
          else if (d < def.prefDist - 2) this.moveToward(e, e.x - dx, e.z - dz, e.speed * 0.8, dt, false);
          else { this.moveToward(e, e.x + (-dz / d) * e.strafe * 3, e.z + (dx / d) * e.strafe * 3, e.speed * 0.5, dt, false); if (R.next() < dt * 0.4) e.strafe *= -1; }
          e.yaw = turn(e.yaw, face, dt * 6);
        } else e.yaw = turn(e.yaw, face, dt * 3);
        if (e.cd <= 0 && d < def.range) {
          if (e.los) { e.state = 'windup'; e.t = def.windup; if (def.laser) g.audio.play('windup', { at: e }); }
        }
        break;
      }
      case 'shriek': { // keeps its distance and screams: nearby enemies get faster and attack more often
        if (e.state === 'windup') { e.yaw = turn(e.yaw, face, dt * 6); if (e.t <= 0) { this.shriek(e); e.state = 'move'; e.cd = def.atkCd * R.float(0.9, 1.2); } break; }
        if (d > def.prefDist + 1.5 || !e.los) this.moveToward(e, P.x, P.z, e.speed, dt);
        else if (d < def.prefDist - 2) this.moveToward(e, e.x - dx, e.z - dz, e.speed * 0.9, dt, false);
        else { this.moveToward(e, e.x + (-dz / d) * e.strafe * 3, e.z + (dx / d) * e.strafe * 3, e.speed * 0.5, dt, false); if (R.next() < dt * 0.4) e.strafe *= -1; }
        e.yaw = turn(e.yaw, face, dt * 6);
        if (e.cd <= 0 && d < def.range) { e.state = 'windup'; e.t = def.windup; }
        break;
      }
      case 'explode': {
        if (e.state === 'windup') {
          if (e.t <= 0) { e.hp = 0; this.kill(e, { selfDestruct: true }); }
          break;
        }
        if (d < reachD + 1.2) { e.state = 'windup'; e.t = def.windup; g.fx.ring(e.x, e.y + 0.1, e.z, def.blast * 0.85, 0xff3020, def.windup, { fill: true, follow: e }); g.audio.play('windup', { at: e }); }
        else this.moveToward(e, P.x, P.z, e.speed, dt);
        break;
      }
      case 'burrow': {
        if (e.state === 'under') {
          e.hidden = true;
          if (R.next() < dt * 10) g.fx.particle(e.x + R.float(-0.5, 0.5), e.y + 0.1, e.z + R.float(-0.5, 0.5), R.float(-1, 1), 2, R.float(-1, 1), 0.5, 0.25, 0x8a7a60, { drag: 1, smoke: true });
          if (d < 1.6) { e.state = 'emerge'; e.t = 0.55; g.fx.ring(e.x, e.y + 0.1, e.z, 2, 0xff3020, 0.55, { fill: true }); g.audio.play('growl', { at: e }); }
          else this.moveToward(e, P.x, P.z, e.speed * 1.2, dt);
        } else if (e.state === 'emerge') {
          if (e.t <= 0) { e.hidden = false; e.state = 'up'; e.ut = 3.5; g.fx.burst(e.x, e.y + 0.5, e.z, 14, 0x8a7a60, { speed: 5, up: 6, life: 0.7, size: 0.3 }); g.renderer.addShake(0.3); if (Math.hypot(P.x - e.x, P.z - e.z) < 2 + P.r) this.hitPlayer(e, e.dmg * 1.2); }
        } else if (e.state === 'windup') {
          e.yaw = turn(e.yaw, face, dt * 8);
          if (e.t <= 0) { if (d < reachD + 0.5) this.hitPlayer(e, e.dmg); e.state = 'up'; e.cd = def.atkCd; }
        } else {
          e.ut -= dt;
          if (e.ut <= 0 && d > 4) { e.state = 'under'; e.hidden = true; g.fx.burst(e.x, e.y + 0.3, e.z, 10, 0x8a7a60, { speed: 3, life: 0.5 }); break; }
          if (d < reachD) { if (e.cd <= 0) { e.state = 'windup'; e.t = def.windup; } }
          else this.moveToward(e, P.x, P.z, e.speed * 0.7, dt);
        }
        break;
      }
      case 'spawner': {
        e.yaw += dt * 0.3;
        if (e.cd <= 0 && d < 26 && e.minions < def.spawnMax) {
          e.cd = def.spawnCd;
          const t = def.spawn[Math.floor(R.next() * def.spawn.length)];
          const a = R.float(0, 6.28), m = this.spawn(t, e.x + Math.sin(a) * 2, e.z + Math.cos(a) * 2, e.level, { aggro: true, parent: e });
          if (m) { e.minions++; g.fx.burst(m.x, m.y + 0.5, m.z, 8, 0xffa040, { glow: true, speed: 3, life: 0.4 }); }
        }
        break;
      }
    }
  }

  hitPlayer(e, dmg) {
    const P = this.g.player;
    const got = P.hurt(dmg, e.x, e.z, { src: e });
    if (got > 0 && e.affix?.leech) e.hp = Math.min(e.maxHp, e.hp + got * 3);
    if (got > 0 && P.S.thorns) this.g.combat.damage(e, P.S.thorns * (1 + P.level * 0.08), { noCrit: true, noProc: true, quiet: true });
  }

  render(time) {
    const g = this.g;
    for (const p of this.pools.values()) p.begin();
    const pulse = (Math.sin(time * 14) + 1) * 0.5;
    const dark = g.inDungeon ? 0.8 : g.env.nightAmt, eyeA = 0.28 + 0.6 * dark, eyeS = 1 + 0.5 * dark;
    for (const e of this.list) {
      if (!e.alive) continue;
      const s = e.scale * Math.min(1, e.spawnT * 4 + 0.2);
      let y = e.y + (e.def.flying || 0) + (e.jumpY || 0);
      let sy = s, rx = 0, rz = 0;
      if (e.hidden) { // burrowed: only a dust mound
        g.fx.shadow(e.x, e.y, e.z, e.r * 1.2);
        continue;
      }
      const dtR = this.g.frameDt ?? 0.016;
      e.phase += dtR * (e.def.flying ? 11 : e.moving ? 1.6 + e.speed * 2.2 / Math.max(0.6, e.scale) : 1.2);
      e.animAmt = (e.animAmt || 0) + ((e.moving ? 1 : 0) - (e.animAmt || 0)) * Math.min(1, dtR * 10);
      const attacking = e.state === 'windup' || e.state === 'burst' || e.state === 'chargeWind' || e.state === 'leapWind';
      e.atkAnim = (e.atkAnim || 0) + ((attacking ? 1 : 0) - (e.atkAnim || 0)) * Math.min(1, dtR * (attacking ? 7 : 16));
      if (e.def.flying) y += Math.sin(e.phase * 0.3) * 0.15;
      else if (e.moving) { y += Math.abs(Math.sin(e.phase)) * 0.06 * s; rx = 0.05; }
      let r = 1, gg = 1, b = 1;
      if (e.hasteT > 0) { r = 1.35; gg = 0.78; b = 0.78; }
      const wind = e.state === 'windup' || e.state === 'chargeWind' || e.state === 'leapWind' || e.state === 'emerge';
      if (wind) { sy *= 1 + pulse * 0.05; const k = 1 + pulse * 1.2; r = k; gg = 1 + pulse * 0.3; b = 1 + pulse * 0.3; }
      if (e.elite) { r *= 1.25; gg *= 1.1; b *= 0.8; }
      if (e.status.burn > 0) { r *= 1.3; gg *= 0.9; b *= 0.7; }
      if (e.status.shock > 0) { r *= 0.8; gg *= 1.1; b *= 1.5; }
      if (e.flash > 0) { r = gg = b = 4; }
      if (e.state === 'charge') rx = 0.35;
      if (e.flinch) { rx -= e.flinch * 0.8; e.flinch = Math.max(0, e.flinch - (g.frameDt ?? 0.016) * 4); }
      e.pool.push(e.x, y, e.z, e.yaw, s, sy, s, r, gg, b, rx, rz);
      const H = e.pool.halos; // glowing eyes and cores
      if (H?.length && !e.hidden) {
        const cs = Math.cos(e.yaw), sn = Math.sin(e.yaw);
        for (let k = 0; k < H.length; k += 5) { const lx = H[k] * s, lz = H[k + 2] * s; g.fx.glow(e.x + lx * cs + lz * sn, y + H[k + 1] * sy, e.z - lx * sn + lz * cs, (0.18 + H[k + 4] * 2.2) * s * eyeS, H[k + 3], eyeA); }
      }
      // wounded enemies drip a blood trail (faster the closer they are to death)
      if (!e.def.metal && e.hp < e.maxHp * 0.4 && e.spawnT > 0.3) { e.drip = (e.drip ?? 0) - (g.frameDt ?? 0.016); if (e.drip <= 0) { e.drip = 0.35 + 1.2 * (e.hp / e.maxHp); g.fx.particle(e.x + R.float(-0.2, 0.2) * e.scale, y + 0.7 * e.scale, e.z + R.float(-0.2, 0.2) * e.scale, 0, -0.5, 0, 0.6, 0.05 * e.scale, e.blood, { ground: e.y, stain: true }); } }
      e.pool.setAnim(e.phase, e.animAmt, e.atkAnim);
      g.fx.shadow(e.x, e.y, e.z, e.r * (e.def.flying ? 0.7 : 1));
    }
    // corpses: topple, lie still, then sink into the ground
    const dtC = this.g.frameDt ?? 0.016;
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const c = this.corpses[i];
      c.t += dtC;
      if (c.t > 5) { this.corpses.splice(i, 1); continue; }
      const k = Math.min(1, c.t / 0.32), fall = k * k;
      let y = c.y + c.fly * (1 - fall);
      if (c.t > 4.2) y -= (c.t - 4.2) * 1.4 * c.s;
      // arterial spurts while the body falls and settles
      if (c.spurt > 0 && c.t < c.spurt) { c.st -= dtC; if (c.st <= 0) { c.st = 0.1; const a = c.yaw + R.float(-0.8, 0.8); g.fx.particle(c.x + Math.sin(c.yaw) * 0.4 * c.s, c.y + 0.35 * c.s, c.z + Math.cos(c.yaw) * 0.4 * c.s, Math.sin(a) * R.float(0.5, 2), R.float(1.5, 3.5) * (1 - c.t / c.spurt), Math.cos(a) * R.float(0.5, 2), 0.7, 0.07 * c.s, c.blood, { ground: c.y, stain: true }); } }
      if (!c.pooled && c.t > 0.3) { c.pooled = true; if (!c.metal) { g.fx.decal(c.x + Math.sin(c.yaw) * 0.5 * c.s, c.y, c.z + Math.cos(c.yaw) * 0.5 * c.s, 1.1 + c.r * 1.6, c.blood, 40, { grow: 2.5 }); } g.fx.burst(c.x, c.y + 0.1, c.z, 4, 0x8a7a60, { speed: 2, up: 1, life: 0.5, size: 0.18, smoke: true }); }
      const tint = c.metal ? 0.55 : 0.75;
      c.pool.push(c.x, y + 0.05, c.z, c.yaw, c.s, c.s, c.s, tint, tint, tint, fall * 1.45, fall * 0.25 * c.side);
      c.pool.setAnim(0, 0, 0.15);
    }
    for (const p of this.pools.values()) p.end();
  }
}

function turn(a, b, step) {
  let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d));
  return Math.abs(d) <= step ? b : a + Math.sign(d) * step;
}
