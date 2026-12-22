// Boss AI: phase-based attack patterns built from a generic toolkit, plus roaming Alphas.
import { fx as R } from '../core/rng.js';
import { ENEMIES } from './enemyTypes.js';

// Attack lists per boss and phase: [type, weight, params]
const PATTERNS = {
  ratking: [
    [['summon', 3, { type: 'radrat', n: 6 }], ['charge', 2, { speed: 15, windup: 0.8, dur: 0.8 }], ['volley', 2, { n: 5, spread: 0.7, speed: 10, color: 0x9aff40, size: 0.35, burst: 2 }]],
    [['summon', 3, { type: 'radrat', n: 8 }], ['charge', 3, { speed: 17, windup: 0.7, dur: 0.9 }], ['radial', 2, { n: 12, speed: 8, waves: 2, color: 0x9aff40, size: 0.35 }]],
    [['summon', 2, { type: 'dog', n: 3 }], ['charge', 3, { speed: 19, windup: 0.6, dur: 1.0 }], ['radial', 3, { n: 16, speed: 9, waves: 3, color: 0x9aff40, size: 0.35 }], ['slam', 2, { r: 4, windup: 0.9 }]],
  ],
  warlord: [
    [['volley', 4, { n: 7, spread: 0.9, speed: 18, burst: 4, gap: 0.15, color: 0xffa040, size: 0.18 }], ['mortar', 2, { n: 3, r: 2.6, windup: 1.2 }], ['summon', 1, { type: 'scav', n: 3 }]],
    [['spray', 4, { dur: 2.2, rate: 22, speed: 18, arc: 1.6, color: 0xffa040 }], ['mortar', 3, { n: 5, r: 2.6, windup: 1.1 }], ['summon', 1, { type: 'gunner', n: 2 }]],
    [['spray', 4, { dur: 2.8, rate: 30, speed: 20, arc: 2.2, color: 0xff7030 }], ['mortar', 3, { n: 7, r: 2.8, windup: 1.0 }], ['charge', 2, { speed: 14, windup: 0.8, dur: 0.8 }]],
  ],
  behemoth: [
    [['slam', 3, { r: 5, windup: 1.1 }], ['charge', 3, { speed: 16, windup: 1.0, dur: 1.0 }], ['boulder', 2, { n: 1, r: 2.6, windup: 1.2 }]],
    [['slam', 3, { r: 6, windup: 1.0, pulse: true }], ['charge', 3, { speed: 18, windup: 0.9, dur: 1.1 }], ['boulder', 2, { n: 3, r: 2.6, windup: 1.1 }]],
    [['slam', 3, { r: 7, windup: 0.9, pulse: true }], ['charge', 4, { speed: 20, windup: 0.7, dur: 1.2, chain: 2 }], ['boulder', 2, { n: 5, r: 2.6, windup: 1.0 }]],
  ],
  sentinel: [
    [['volley', 3, { n: 3, spread: 0.3, speed: 16, burst: 5, gap: 0.12, color: 0x40e0ff, size: 0.28 }], ['mortar', 3, { n: 4, r: 2.4, windup: 1.3, rocket: true }], ['summon', 1, { type: 'drone', n: 3 }]],
    [['sweep', 3, { arc: 2.6, dur: 2.4, range: 18 }], ['mortar', 3, { n: 6, r: 2.4, windup: 1.2, rocket: true }], ['summon', 1, { type: 'spiderbot', n: 4 }]],
    [['sweep', 3, { arc: 4.4, dur: 3.0, range: 20 }], ['mortar', 3, { n: 8, r: 2.6, windup: 1.1, rocket: true }], ['radial', 2, { n: 20, speed: 10, waves: 3, color: 0x40e0ff, size: 0.28 }]],
  ],
  broodmother: [
    [['summon', 3, { type: 'roach', n: 6 }], ['acid', 3, { n: 4, r: 2, windup: 1.0 }], ['leap', 2, { windup: 0.8, r: 3.5 }]],
    [['summon', 3, { type: 'mantis', n: 2 }], ['acid', 3, { n: 6, r: 2.2, windup: 0.9 }], ['leap', 2, { windup: 0.7, r: 4 }], ['radial', 2, { n: 14, speed: 8, waves: 2, color: 0xb0ff40, size: 0.35 }]],
    [['summon', 3, { type: 'roach', n: 10 }], ['acid', 3, { n: 8, r: 2.2, windup: 0.8 }], ['leap', 3, { windup: 0.6, r: 4.5 }], ['spiral', 2, { arms: 3, dur: 3, rate: 12, speed: 9, spin: 2.2, color: 0xb0ff40 }]],
  ],
  frostworm: [
    [['burrow', 4, { r: 4, windup: 0.9 }], ['radial', 2, { n: 12, speed: 10, waves: 1, color: 0xa8e0ff, size: 0.35 }]],
    [['burrow', 4, { r: 5, windup: 0.8, shards: 12 }], ['radial', 3, { n: 16, speed: 11, waves: 2, color: 0xa8e0ff, size: 0.35 }], ['charge', 2, { speed: 20, windup: 0.8, dur: 1.0 }]],
    [['burrow', 4, { r: 6, windup: 0.7, shards: 18 }], ['spiral', 3, { arms: 4, dur: 3, rate: 14, speed: 10, spin: -2, color: 0xa8e0ff }], ['charge', 2, { speed: 22, windup: 0.7, dur: 1.2 }]],
  ],
  radiant: [
    [['radial', 3, { n: 18, speed: 8, waves: 3, gap: 0.5, color: 0x9aff40, size: 0.4 }], ['volley', 2, { n: 5, spread: 0.6, speed: 12, burst: 3, gap: 0.25, color: 0x9aff40, size: 0.35 }], ['pulse', 2, { speed: 9, maxR: 22 }], ['summon', 1, { type: 'glowing', n: 2 }]],
    [['spiral', 3, { arms: 3, dur: 3.5, rate: 14, speed: 9, spin: 1.8, color: 0x9aff40 }], ['mortar', 2, { n: 6, r: 3, windup: 1.2, color: 0x9aff40 }], ['sweep', 3, { arc: 3.5, dur: 3, range: 22, color: 0x9aff40 }], ['summon', 1, { type: 'wraith', n: 3 }], ['pulse', 2, { speed: 10, maxR: 24, double: true }]],
    [['spiral', 3, { arms: 5, dur: 4, rate: 18, speed: 10, spin: -2.2, color: 0xd0ff60 }], ['pulse', 3, { speed: 11, maxR: 26, double: true }], ['sweep', 3, { arc: 6.28, dur: 4, range: 24, color: 0xd0ff60 }], ['mortar', 2, { n: 10, r: 3, windup: 1.0, color: 0x9aff40 }], ['summon', 1, { type: 'glowing', n: 3 }]],
  ],
};
PATTERNS.overseer = [
  [['volley', 3, { n: 4, spread: 0.45, speed: 16, burst: 4, gap: 0.14, color: 0xffb040, size: 0.3 }], ['mortar', 3, { n: 5, r: 2.4, windup: 1.2, rocket: true }], ['summon', 2, { type: 'drone', n: 3 }]],
  [['sweep', 3, { arc: 3.2, dur: 2.6, range: 18, color: 0xffb040 }], ['mortar', 3, { n: 6, r: 2.4, windup: 1.15, rocket: true }], ['summon', 2, { type: 'spiderbot', n: 4 }], ['radial', 2, { n: 18, speed: 9, waves: 2, color: 0xffb040, size: 0.3 }]],
  [['sweep', 3, { arc: 6.28, dur: 3.4, range: 20, color: 0xff7030 }], ['spiral', 3, { arms: 4, dur: 3.5, rate: 16, speed: 10, spin: 2.0, color: 0xffb040 }], ['mortar', 3, { n: 7, r: 2.5, windup: 1.05, rocket: true }], ['summon', 1, { type: 'spiderbot', n: 5 }]],
];
const PHASE_NAMES = { radiant: ['', 'Fission', 'Meltdown'], overseer: ['', 'Lockdown', 'Purge'] };

export class Bosses {
  constructor(game) { this.g = game; this.name = 'bosses'; this.alphaT = 540; this.hazards = []; }
  reset() { this.alphaT = R.float(480, 600); this.hazards.length = 0; }
  save() { return { alphaT: this.alphaT }; }
  load(d) { if (d) this.alphaT = d.alphaT; }

  init(e) {
    e.phaseIdx = 0; e.atk = null; e.cd = 2.5; e.contactT = 0;
    e.patterns = PATTERNS[e.type] || PATTERNS.behemoth;
    this.g.audio.play('bossRoar');
    this.g.renderer.addShake(0.6);
  }

  shoot(e, ang, speed, size, color, dmg, y = 1.4) {
    const p = { speed, size, color };
    this.g.combat.proj.push({ o: 'e', kind: 'eshot', x: e.x + Math.sin(ang) * e.r * 0.8, y: e.y + y * Math.min(2, e.scale * 0.6), z: e.z + Math.cos(ang) * e.r * 0.8, vx: Math.sin(ang) * speed, vz: Math.cos(ang) * speed, vy: 0, life: 32 / speed, age: 0, dmg, r: size, color, src: e });
  }

  think(e, dt, d, dx, dz) {
    const g = this.g, P = g.player;
    const face = Math.atan2(dx, dz);
    // phases
    const hpK = e.hp / e.maxHp, ph = hpK < 0.33 ? 2 : hpK < 0.66 ? 1 : 0;
    if (ph > e.phaseIdx) {
      e.phaseIdx = ph; e.phaseName = PHASE_NAMES[e.type]?.[ph] || ''; e.speed *= 1.12;
      g.audio.play('bossRoar'); g.renderer.addShake(0.8);
      g.hud.toast(`${e.name} grows enraged!`, '#ff6040');
      g.fx.ring(e.x, e.y + 0.1, e.z, 8, 0xff4020, 0.6, { grow: true });
    }
    if (P.dead) { e.atk = null; return; }
    // contact damage
    e.contactT -= dt;
    if (!e.hidden && d < e.r + P.r + 0.3 && e.contactT <= 0) { e.contactT = 1; g.enemies.hitPlayer(e, e.dmg * 0.6); }
    if (e.atk) { this.runAttack(e, dt, d, face); return; }
    // movement
    const pref = e.type === 'radiant' ? 7 : e.type === 'warlord' || e.type === 'sentinel' ? 8 : 2;
    if (d > pref + e.r) g.enemies.moveToward(e, P.x, P.z, e.speed, dt);
    else if (e.type !== 'radiant' && d < pref) g.enemies.moveToward(e, e.x - dx, e.z - dz, e.speed * 0.5, dt, false);
    e.yaw = turn(e.yaw, face, dt * 4);
    e.cd -= dt;
    if (e.cd <= 0) {
      const list = e.patterns[Math.min(e.phaseIdx, e.patterns.length - 1)];
      const [type, , params] = R.weighted(list, (a) => a[1] * (e.lastAtk === a[0] ? 0.4 : 1));
      e.lastAtk = type;
      e.atk = { type, p: params, t: 0, n: 0, s: 0 };
      this.startAttack(e, e.atk, face, d);
    }
  }

  startAttack(e, a, face, d) {
    const g = this.g, P = g.player, p = a.p;
    switch (a.type) {
      case 'slam': a.dur = p.windup; g.fx.ring(e.x, e.y + 0.1, e.z, p.r + e.r, 0xff3020, p.windup, { fill: true, follow: e }); g.audio.play('windup', { at: e }); break;
      case 'charge': a.dur = p.windup; a.yaw = face; g.fx.beam(e.x, e.y + 0.2, e.z, e.x + Math.sin(face) * 14, e.y + 0.2, e.z + Math.cos(face) * 14, 0xff3020, e.r * 1.4, p.windup); g.audio.play('windup', { at: e }); a.left = p.chain || 1; break;
      case 'mortar': case 'boulder': case 'acid': {
        a.dur = p.windup; a.spots = [];
        for (let i = 0; i < p.n; i++) {
          const sx = i === 0 ? P.x + P.vx * 0.5 : P.x + R.float(-6, 6), sz = i === 0 ? P.z + P.vz * 0.5 : P.z + R.float(-6, 6);
          a.spots.push([sx, sz]); g.fx.ring(sx, g.world.gen.height(sx, sz) + 0.1, sz, p.r, a.type === 'acid' ? 0x9aff40 : 0xff3020, p.windup, { fill: true });
        }
        if (a.type === 'boulder') g.audio.play('growl', { at: e });
        break;
      }
      case 'radial': a.dur = (p.waves || 1) * (p.gap || 0.4); a.next = 0; a.off = R.float(0, 6.28); break;
      case 'volley': a.dur = (p.burst || 1) * (p.gap || 0.15) + 0.4; a.next = 0.4; g.audio.play('windup', { at: e }); break;
      case 'spray': a.dur = p.dur; a.next = 0.5; a.base = face; g.audio.play('windup', { at: e }); break;
      case 'spiral': a.dur = p.dur; a.next = 0; a.ang = R.float(0, 6.28); break;
      case 'summon': a.dur = 0.8; g.fx.ring(e.x, e.y + 0.1, e.z, e.r + 3, 0xffa040, 0.8, { grow: true }); break;
      case 'sweep': a.dur = 0.9 + p.dur; a.ang = face - p.arc / 2; a.spin = p.arc / p.dur * (R.next() < 0.5 ? 1 : -1); if (a.spin < 0) a.ang = face + p.arc / 2; a.hitT = 0; g.audio.play('windup', { at: e }); break;
      case 'pulse': a.dur = p.maxR / p.speed + (p.double ? 0.8 : 0) + 0.6; a.rings = []; g.audio.play('windup', { at: e }); g.fx.flash(e.x, e.y + 2, e.z, 6, 0x9aff40, 0.6); break;
      case 'leap': a.dur = p.windup + 0.6; a.tx = P.x; a.tz = P.z; g.fx.ring(P.x, P.y + 0.1, P.z, p.r, 0xff3020, p.windup + 0.6, { fill: true }); a.x0 = e.x; a.z0 = e.z; g.audio.play('windup', { at: e }); break;
      case 'burrow': a.dur = 1.2 + p.windup + 0.4; a.phase = 0; e.hidden = true; g.fx.burst(e.x, e.y + 0.5, e.z, 20, 0x8a8a8a, { speed: 6, life: 0.8, size: 0.4 }); break;
    }
  }

  runAttack(e, dt, d, face) {
    const g = this.g, P = g.player, a = e.atk, p = a.p;
    a.t += dt;
    const done = () => { e.atk = null; e.cd = Math.max(0.6, 2.2 - e.phaseIdx * 0.5) * R.float(0.8, 1.2); };
    switch (a.type) {
      case 'slam':
        if (a.t >= a.dur) {
          const r = p.r + e.r;
          g.fx.explosion(e.x, e.y, e.z, r * 0.7, 0xc0a070); g.audio.play('boom', { size: 1.2, at: e }); g.renderer.addShake(0.7);
          if (d < r + P.r) { P.hurt(e.dmg * 1.4, e.x, e.z, { src: e }); P.knock((P.x - e.x) / d * 12, (P.z - e.z) / d * 12); }
          if (p.pulse) this.hazards.push({ kind: 'ring', src: e, x: e.x, z: e.z, r: r, speed: 8, maxR: r + 10, dmg: e.dmg * 0.8, hit: false, color: 0xc0a070, obj: g.fx.ring(e.x, e.y + 0.15, e.z, r, 0xffa060, 99) });
          done();
        }
        break;
      case 'charge':
        if (a.t < a.dur) { e.yaw = turn(e.yaw, face, dt * 2); a.yaw = e.yaw; break; }
        if (!a.charging) { a.charging = true; a.ct = 0; a.hit = false; g.audio.play('growl', { at: e }); }
        a.ct += dt;
        e.x += Math.sin(a.yaw) * p.speed * dt; e.z += Math.cos(a.yaw) * p.speed * dt;
        if (R.next() < 0.6) g.fx.particle(e.x, e.y + 0.2, e.z, R.float(-2, 2), 2, R.float(-2, 2), 0.7, 0.5, 0x8a7a60, { g: -0.5, drag: 2, smoke: true });
        if (!a.hit && d < e.r + P.r + 0.5) { a.hit = true; P.hurt(e.dmg * 1.5, e.x, e.z, { src: e }); P.knock(Math.sin(a.yaw) * 16, Math.cos(a.yaw) * 16); }
        if (a.ct >= p.dur || (e.blocked > 0.05 && a.ct > 0.15)) {
          if (e.blocked > 0.05) { g.renderer.addShake(0.5); g.fx.burst(e.x, e.y + 1, e.z, 10, 0xc0b090, { speed: 4, life: 0.6 }); }
          if (--a.left > 0) { a.t = 0; a.dur = 0.5; a.charging = false; g.fx.beam(e.x, e.y + 0.2, e.z, P.x, P.y + 0.2, P.z, 0xff3020, e.r * 1.4, 0.5); }
          else done();
        }
        break;
      case 'mortar': case 'boulder': case 'acid':
        if (a.t >= a.dur) {
          for (const [sx, sz] of a.spots) {
            if (a.type === 'acid') { g.combat.puddles.push({ x: sx, z: sz, r: p.r, life: 4, dps: e.dmg * 0.7, color: 0x9aff40, owner: 'e', rad: 8 }); g.fx.burst(sx, g.world.gen.height(sx, sz) + 0.3, sz, 10, 0x9aff40, { glow: true, speed: 4, life: 0.5 }); if (Math.hypot(P.x - sx, P.z - sz) < p.r + P.r) P.hurt(e.dmg * 0.8, sx, sz, { src: e }); }
            else g.combat.explosion(sx, sz, p.r, e.dmg * (a.type === 'boulder' ? 1.3 : 1.0), 'e', { src: e, color: p.color ?? (a.type === 'boulder' ? 0xa08060 : 0xff8030), friendly: false });
          }
          done();
        }
        break;
      case 'radial':
        a.next -= dt;
        if (a.next <= 0 && a.n < (p.waves || 1)) {
          a.next = p.gap || 0.4; a.n++;
          for (let i = 0; i < p.n; i++) this.shoot(e, a.off + (i / p.n) * 6.283 + a.n * 0.2, p.speed, p.size, p.color, e.dmg * 0.7);
          g.audio.play('enemyShot', { at: e });
        }
        if (a.t >= a.dur + 0.2) done();
        break;
      case 'volley':
        a.next -= dt;
        if (a.next <= 0 && a.n < (p.burst || 1)) {
          a.next = p.gap || 0.15; a.n++;
          for (let i = 0; i < p.n; i++) this.shoot(e, face + (p.n > 1 ? (i / (p.n - 1) - 0.5) * p.spread : 0), p.speed, p.size, p.color, e.dmg * 0.6);
          g.audio.play('enemyShot', { at: e });
        }
        if (a.t >= a.dur) done();
        break;
      case 'spray':
        a.next -= dt;
        if (a.t > 0.5) while (a.next <= 0) { a.next += 1 / p.rate; const k = (a.t - 0.5) / (p.dur - 0.5); this.shoot(e, a.base - p.arc / 2 + p.arc * (0.5 - 0.5 * Math.cos(k * Math.PI * 2)), p.speed, 0.18, p.color, e.dmg * 0.4); g.audio.play('smg'); }
        if (a.t >= a.dur) done();
        break;
      case 'spiral':
        a.next -= dt; a.ang += p.spin * dt;
        while (a.next <= 0) { a.next += 1 / p.rate; for (let i = 0; i < p.arms; i++) this.shoot(e, a.ang + (i / p.arms) * 6.283, p.speed, 0.32, p.color, e.dmg * 0.55); }
        if (R.next() < dt * 6) g.audio.play('enemyShot', { at: e });
        if (a.t >= a.dur) done();
        break;
      case 'summon':
        if (a.t >= a.dur) {
          const n = p.n + e.phaseIdx;
          for (let i = 0; i < n; i++) { const ang = (i / n) * 6.28; const sp = g.world.findFree(e.x + Math.sin(ang) * (e.r + 2), e.z + Math.cos(ang) * (e.r + 2), 0.6, 6, 2); if (sp) { const m = g.enemies.spawn(p.type, sp.x, sp.z, Math.max(1, e.level - 2), { aggro: true, noDespawn: !!g.inDungeon }); if (m) g.fx.burst(sp.x, m.y + 0.5, sp.z, 6, 0xffa040, { glow: true, speed: 3, life: 0.4 }); } }
          done();
        }
        break;
      case 'sweep': {
        const len = p.range, col = p.color ?? 0xff3020;
        if (a.t < 0.9) { g.fx.beam(e.x, e.y + 1.4, e.z, e.x + Math.sin(a.ang) * len, e.y + 1.4, e.z + Math.cos(a.ang) * len, col, 0.06, 0.03); break; }
        a.ang += a.spin * dt;
        const bx = Math.sin(a.ang), bz = Math.cos(a.ang);
        g.fx.beam(e.x, e.y + 1.4, e.z, e.x + bx * len, e.y + 1.4, e.z + bz * len, col, 0.5, 0.05);
        if (R.next() < 0.5) g.fx.particle(e.x + bx * len * R.next(), e.y + 0.2, e.z + bz * len * R.next(), 0, 2, 0, 0.4, 0.2, col, { glow: true, g: -2 });
        a.hitT -= dt;
        const rx = P.x - e.x, rz = P.z - e.z, along = rx * bx + rz * bz, perp = Math.abs(rx * bz - rz * bx);
        if (a.hitT <= 0 && along > 0 && along < len && perp < 0.8 + P.r) { a.hitT = 0.35; P.hurt(e.dmg * 0.6, e.x, e.z, { src: e }); }
        if (a.t >= a.dur) done();
        break;
      }
      case 'pulse':
        if (a.rings.length === 0 || (p.double && a.rings.length === 1 && a.t > 0.8)) {
          a.rings.push(1);
          this.hazards.push({ kind: 'ring', src: e, x: e.x, z: e.z, r: e.r, speed: p.speed, maxR: p.maxR, dmg: e.dmg * 0.9, hit: false, color: 0x9aff40, rad: 30, obj: g.fx.ring(e.x, e.y + 0.15, e.z, e.r, 0x9aff40, 99) });
          g.audio.play('boom', { size: 0.6, at: e });
        }
        if (a.t >= a.dur) done();
        break;
      case 'leap': {
        if (a.t < p.windup) { e.yaw = turn(e.yaw, Math.atan2(a.tx - e.x, a.tz - e.z), dt * 6); break; }
        const k = Math.min(1, (a.t - p.windup) / 0.6);
        e.x = a.x0 + (a.tx - a.x0) * k; e.z = a.z0 + (a.tz - a.z0) * k; e.jumpY = Math.sin(k * Math.PI) * 4;
        if (k >= 1) { e.jumpY = 0; g.fx.explosion(e.x, e.y, e.z, p.r * 0.6, 0xa09070); g.audio.play('boom', { at: e }); if (Math.hypot(P.x - e.x, P.z - e.z) < p.r + P.r) P.hurt(e.dmg * 1.3, e.x, e.z, { src: e }); done(); }
        break;
      }
      case 'burrow':
        if (a.t < 1.2) { // tunnel toward player
          g.enemies.moveToward(e, P.x, P.z, e.speed * 2.2, dt);
          if (R.next() < 0.6) g.fx.particle(e.x + R.float(-1, 1), e.y + 0.1, e.z + R.float(-1, 1), R.float(-2, 2), 3, R.float(-2, 2), 0.6, 0.35, 0xc0c8d0, { drag: 1, smoke: true });
        } else if (!a.marked) { a.marked = true; a.ex = P.x; a.ez = P.z; g.fx.ring(a.ex, P.y + 0.1, a.ez, p.r, 0xff3020, p.windup, { fill: true }); }
        if (a.marked && a.t >= 1.2 + p.windup) {
          e.x = a.ex; e.z = a.ez; e.hidden = false;
          g.fx.explosion(e.x, e.y, e.z, p.r * 0.6, 0xc0d8f0); g.audio.play('boom', { size: 1.2, at: e }); g.renderer.addShake(0.7);
          if (Math.hypot(P.x - e.x, P.z - e.z) < p.r + P.r) P.hurt(e.dmg * 1.4, e.x, e.z, { src: e });
          if (p.shards) for (let i = 0; i < p.shards; i++) this.shoot(e, (i / p.shards) * 6.283, 10, 0.35, 0xa8e0ff, e.dmg * 0.5, 0.8);
          done();
        }
        break;
      default: done();
    }
  }

  onDeath(e) {
    const g = this.g;
    if (g.activeBoss === e) g.activeBoss = null;
    g.fx.explosion(e.x, e.y, e.z, 4, 0xffd080);
    g.renderer.addShake(1);
    if (!e.alpha) g.bossesKilled++;
    g.hud.toast(`${e.name} has fallen`, '#ffd040', 5);
    g.audio.play('rare');
    // cleanup hazards
    for (const h of this.hazards) if (h.obj) h.obj.dead = true;
    this.hazards.length = 0;
    if (e.def.final) g.onVictory();
  }

  update(dt) {
    const g = this.g, P = g.player;
    // expanding ring hazards
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.r += h.speed * dt;
      if (h.obj) h.obj.r = h.r;
      const d = Math.hypot(P.x - h.x, P.z - h.z);
      if (!h.hit && Math.abs(d - h.r) < 0.7) { h.hit = true; if (P.hurt(h.dmg, h.x, h.z, { src: h.src }) > 0 && h.rad) P.addRad(h.rad); }
      if (h.r >= h.maxR) { if (h.obj) h.obj.dead = true; this.hazards.splice(i, 1); }
    }
    // roaming Alphas
    if (!P.dead && !g.activeBoss && g.state === 'play' && !g.inDungeon && !g.safeZone) {
      this.alphaT -= dt;
      if (this.alphaT <= 0) { this.alphaT = R.float(480, 660); this.spawnAlpha(); }
    }
    if (g.activeBoss && (!g.activeBoss.alive || Math.hypot(g.activeBoss.x - P.x, g.activeBoss.z - P.z) > 70)) {
      if (g.activeBoss.alive && g.activeBoss.alpha) { g.activeBoss.alive = false; g.hud.toast('The Alpha lost your trail', '#c0b090'); }
      g.activeBoss = null;
    }
  }

  spawnAlpha() {
    const g = this.g, P = g.player;
    const lvl = g.world.gen.areaLevel(P.x, P.z) + 1;
    const biome = g.world.gen.biome(P.x, P.z);
    const type = g.spawner.pickType(biome, lvl);
    const def = ENEMIES[type];
    if (def.behavior === 'spawner' || def.behavior === 'turret' || def.r < 0.4) return;
    for (let t = 0; t < 10; t++) {
      const a = R.float(0, 6.28), x = P.x + Math.sin(a) * 24, z = P.z + Math.cos(a) * 24;
      if (!g.world.isLoaded(x, z) || g.world.pointBlocked(x, z, 1.5)) continue;
      const e = g.enemies.spawn(type, x, z, lvl, { elite: true, hpMul: 4, scaleMul: 1.5, aggro: true, noDespawn: true });
      if (!e) return;
      e.alpha = true; e.name = 'Alpha ' + def.name; e.xp *= 4; e.dmg *= 1.2; e.r *= 1.3;
      g.activeBoss = e;
      g.hud.toast(`An ${e.name} is hunting you!`, '#ff6040', 5);
      g.audio.play('bossRoar');
      for (let i = 0; i < 3; i++) g.spawner.spawnPack(x + R.float(-4, 4), z + R.float(-4, 4), lvl - 1, { type: def.pack[1] > 1 ? type : undefined, enemyOpts: { aggro: true } });
      return;
    }
  }

  onKill(e) {
    if (e.alpha) { const g = this.g; g.hud.toast(`${e.name} slain!`, '#ffd040', 4); if (g.activeBoss === e) g.activeBoss = null; g.pickups.dropFromEnemy({ ...e, boss: true }); }
  }
}

function turn(a, b, step) { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return Math.abs(d) <= step ? b : a + Math.sign(d) * step; }
