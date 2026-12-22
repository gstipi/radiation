// Day/night cycle and weather events (dust storms, acid rain, snow, rad storms).
import * as THREE from 'three';
import { InstPool } from '../render/instancer.js';
import { fx as R } from '../core/rng.js';
import { smoothstep } from '../core/math.js';
import { ic } from '../ui/glyphs.js';

const DAY_LEN = 660; // seconds per full day
const WEATHER = {
  dust: { name: 'Dust storm', fog: 0xa08a64, dens: 2.4, biomes: ['desert', 'suburbs', 'city', 'industrial'], color: 0xa08a64, n: 220, fall: 0.5, wind: 14, size: [0.08, 0.08, 0.4], rad: 0, sun: 0.55 },
  rain: { name: 'Acid rain', fog: 0x56605a, dens: 1.5, biomes: ['swamp', 'forest', 'jungle', 'city', 'suburbs'], color: 0x9ab0a0, n: 300, fall: 22, wind: 3, size: [0.03, 0.7, 0.03], rad: 0.5, sun: 0.5 },
  snow: { name: 'Blizzard', fog: 0xd0d8e2, dens: 2.0, biomes: ['tundra'], color: 0xffffff, n: 300, fall: 2.5, wind: 6, size: [0.1, 0.1, 0.1], rad: 0, sun: 0.7 },
  radstorm: { name: 'Rad storm', fog: 0x5a7a2a, dens: 1.7, biomes: ['crater', 'swamp', 'jungle', 'industrial', 'desert'], color: 0x9aff40, n: 160, fall: 1.5, wind: 8, size: [0.12, 0.12, 0.12], rad: 3, sun: 0.4, lightning: true, minDist: 900 },
};

export class Environment {
  constructor(game) {
    this.g = game; this.name = 'env';
    const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
    this.pool = new InstPool(game.renderer.scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ ...add, fog: false }), 300);
    this.lantern = new THREE.PointLight(0xffc880, 0, 14, 1.4); game.renderer.scene.add(this.lantern);
    this.parts = []; this.flashEl = document.createElement('div'); this.flashEl.className = 'flash'; game.root.appendChild(this.flashEl);
    this.reset();
    this.c = new THREE.Color(); this.night = new THREE.Color(0x0c1220); this.nightSky = new THREE.Color(0x404a70);
  }
  reset() { this.dayT = 0.3; this.weather = null; this.wAmt = 0; this.wT = R.float(90, 200); this.dangerMul = 1; this.radBonus = 0; this.nightAmt = 0; this.outNight = 0; this._inside = undefined; }
  save() { return { dayT: this.dayT }; }
  load(d) { if (d) this.dayT = d.dayT; }

  // Clock hour (dayT 0 = 06:00). Daylight runs 05:00-21:00 (16 h), night 21:00-05:00 (8 h), with
  // about 1.5 h of twilight blended at dawn and dusk.
  get hour() { return (this.dayT * 24 + 6) % 24; }
  get dayAmt() { const h = this.hour; return smoothstep(4.25, 5.75, h) * (1 - smoothstep(20.25, 21.75, h)); }
  // HTML (sun or moon icon)
  clockStr() { const h = this.hour; return `${ic(this.dayAmt > 0.5 ? 'sun' : 'moon')} ${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`; }

  update(dt) {
    const g = this.g, P = g.player;
    this.dayT = g.conds?.night ? 0.79 : (this.dayT + dt / DAY_LEN) % 1; // Long Night: the clock stays at 01:00
    // The clock keeps running underground, but vaults have no day/night: nightAmt (lighting, night
    // buff, danger, music and ambience) is 0 inside and only the outdoor clock advances.
    this.outNight = 1 - this.dayAmt;
    this.nightAmt = g.inDungeon ? 0 : this.outNight;
    this.dangerMul = 1 + 0.45 * this.nightAmt;
    // night bonus: loot find buff (silent when it changes because you entered or left a vault)
    const wantBuff = this.nightAmt > 0.6, moved = this._inside !== undefined && this._inside !== !!g.inDungeon;
    this._inside = !!g.inDungeon;
    const has = P.buffs.find((b) => b.id === 'night');
    if (wantBuff && !has) { P.buffs.push({ id: 'night', t: 1e9, mods: { lootPct: 0.25, xpPct: 0.1 } }); P.recalc(); if (!moved) g.hud.toast('Night falls. The wastes grow bolder — and richer.', '#8aa0ff', 4); }
    else if (!wantBuff && has) { P.buffs.splice(P.buffs.indexOf(has), 1); P.recalc(); if (!moved) g.hud.toast('Dawn breaks.', '#ffd890', 3); }
    this.lantern.position.set(P.x, P.y + 2.2, P.z);
    this.lantern.intensity = Math.max(this.nightAmt, g.inDungeon ? 0.9 : 0) * 14 * (0.95 + Math.random() * 0.05);
    // weather
    if (g.inDungeon) { this.wAmt = Math.max(0, this.wAmt - dt); }
    else if (this.weather) {
      this.wDur -= dt;
      this.wAmt = this.wDur > 0 ? Math.min(1, this.wAmt + dt / 8) : Math.max(0, this.wAmt - dt / 8);
      if (this.wDur <= 0 && this.wAmt <= 0) { this.weather = null; this.wT = R.float(150, 300); }
    } else if (g.conds?.acid) { this.startWeather('rain'); this.wDur = 1e9; // Acid Season: the rain never stops
    } else {
      this.wT -= dt;
      if (this.wT <= 0) this.startWeather();
    }
    const W = this.weather;
    this.radBonus = W ? W.rad * this.wAmt : 0;
    if (W && W.lightning && this.wAmt > 0.5 && R.next() < dt * 0.25) this.lightning();
    this.updateParticles(dt);
    this.flashEl.style.opacity = Math.max(0, (parseFloat(this.flashEl.style.opacity) || 0) - dt * 3);
  }

  startWeather(force) {
    const g = this.g, P = g.player, b = g.gen.biome(P.x, P.z), d = g.gen.prog(P.x, P.z);
    const opts = Object.entries(WEATHER).filter(([id, w]) => (force ? id === force : w.biomes.includes(b) && d >= (w.minDist || 0)));
    if (!opts.length) { this.wT = R.float(60, 120); return; }
    const [id, w] = R.pick(opts);
    this.weather = w; this.weatherId = id; this.wDur = R.float(60, 130); this.wAmt = 0;
    g.hud.toast(`${w.name} approaching`, '#' + w.color.toString(16).padStart(6, '0'), 4);
    this.parts.length = 0;
  }

  lightning() {
    const g = this.g, P = g.player;
    this.flashEl.style.opacity = 0.7;
    const x = P.x + R.float(-15, 15), z = P.z + R.float(-15, 15);
    g.fx.beam(x, 30, z, x, g.gen.height(x, z), z, 0xd0ff90, 0.4, 0.2);
    g.fx.light(1, x, 6, z, 0xd0ff90, 30, 0.4);
    setTimeout(() => g.audio.play('boom', { size: 1.6 }), 300 + Math.random() * 600);
    if (Math.hypot(x - P.x, z - P.z) < 3) P.hurt(P.maxHp * 0.15, x, z);
    P.addRad(15);
  }

  updateParticles(dt) {
    const g = this.g, W = this.weather, T = g.renderer.target;
    this.pool.begin();
    if (W && this.wAmt > 0) {
      const n = Math.floor(W.n * this.wAmt * (g.renderer.q.particles ?? 1));
      while (this.parts.length < n) this.parts.push({ x: T.x + R.float(-25, 25), y: R.float(0, 18), z: T.z + R.float(-25, 25), s: R.float(0.6, 1.4) });
      if (this.parts.length > n) this.parts.length = n;
      const c = this.c.setHex(W.color), k = 0.6;
      for (const p of this.parts) {
        p.y -= W.fall * dt * p.s; p.x += W.wind * dt * p.s * 0.7; p.z -= W.wind * dt * p.s * 0.3;
        if (W === WEATHER.snow || W === WEATHER.radstorm) { p.x += Math.sin(p.y + p.s * 10) * dt; }
        if (p.y < T.y - 1 || Math.abs(p.x - T.x) > 26 || Math.abs(p.z - T.z) > 26) { p.x = T.x + R.float(-25, 25); p.z = T.z + R.float(-25, 25); p.y = T.y + R.float(8, 18); if (W === WEATHER.dust) p.y = T.y + R.float(0, 5); }
        this.pool.push(p.x, p.y, p.z, W === WEATHER.dust ? 0.3 : 0, W.size[0] * p.s, W.size[1] * p.s, W.size[2] * p.s, c.r * k, c.g * k, c.b * k);
      }
    }
    this.pool.end();
  }

  atmosphere(a, dt) {
    const n = this.nightAmt, g = this.g;
    if (g.inDungeon) return; // vault lighting is fixed: no night tint, no weather
    // night: darken and cool the palette
    a.fog.lerp(this.night, n * 0.85);
    a.sky.lerp(this.nightSky, n * 0.8);
    a.ground.lerp(this.night, n * 0.7);
    a.sunI *= 1 - n * 0.85; a.hemiI *= 1 - n * 0.6;
    if (n > 0.3) a.sun.lerp(this.c.setHex(0x8090c0), n);
    const W = this.weather;
    if (W && this.wAmt > 0) {
      a.fog.lerp(this.c.setHex(W.fog).multiplyScalar(1 - n * 0.7), this.wAmt * 0.7);
      a.fogDensity *= 1 + (W.dens - 1) * this.wAmt;
      a.sunI *= 1 - (1 - W.sun) * this.wAmt;
    }
  }
}
