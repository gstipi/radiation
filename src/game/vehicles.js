// Drivable vehicles: buggies and motorbikes. Ram enemies, drive-by shooting, fuel, damage.
import * as THREE from 'three';
import { RNG, hash2, fx as R } from '../core/rng.js';
import { InstPool } from '../render/instancer.js';
import { simpleGeo } from '../render/models.js';
import { fmtDist } from '../core/math.js';

const REG = 360;
const TYPES = {
  buggy: { name: 'Buggy', speed: 15, accel: 9, turn: 2.4, hp: 300, r: 1.3, ram: 1.0 },
  bike: { name: 'Motorbike', speed: 19, accel: 12, turn: 3.0, hp: 160, r: 0.9, ram: 0.6 },
};

function buggyGeo() {
  return simpleGeo((g) => {
    g.add('boxb', { y: 0.45, sx: 1.7, sy: 0.45, sz: 3.0 }, 0x6a5a3a, 0.05);
    g.add('box', { y: 0.75, z: 1.2, sx: 1.5, sy: 0.25, sz: 0.8, rx: -0.25 }, 0x7a6a42);
    g.add('box', { y: 1.0, z: -0.3, sx: 1.3, sy: 0.3, sz: 1.2 }, 0x3a3a32);
    for (const x of [-0.7, 0.7]) { g.add('box', { x, y: 1.45, z: -0.1, sx: 0.08, sy: 1.0, sz: 0.08, rx: 0.3 }, 0x2a2a2a); g.add('box', { x, y: 1.45, z: -0.9, sx: 0.08, sy: 1.0, sz: 0.08, rx: -0.2 }, 0x2a2a2a); }
    g.add('box', { y: 1.92, z: -0.45, sx: 1.5, sy: 0.08, sz: 1.0 }, 0x2a2a2a);
    g.add('box', { y: 0.9, z: -1.4, sx: 0.8, sy: 0.5, sz: 0.5 }, 0x8a3a2a); // fuel tank
    for (const [x, z] of [[-0.95, 1.05], [0.95, 1.05], [-0.95, -1.05], [0.95, -1.05]]) g.add('cyl12', { x: x - (x < 0 ? 0.25 : -0.25) * 0, y: 0.45, z, sx: 0.9, sy: 0.4, sz: 0.9, rz: Math.PI / 2 }, 0x1e1e1e);
    g.add('box', { x: -0.4, y: 0.7, z: 1.55, sx: 0.2, sy: 0.15, sz: 0.05 }, 0xffe0a0, 0, 1.6); g.add('box', { x: 0.4, y: 0.7, z: 1.55, sx: 0.2, sy: 0.15, sz: 0.05 }, 0xffe0a0, 0, 1.6);
  });
}
function bikeGeo() {
  return simpleGeo((g) => {
    g.add('box', { y: 0.7, sx: 0.35, sy: 0.4, sz: 1.5 }, 0x5a2a22, 0.05);
    g.add('box', { y: 0.95, z: -0.3, sx: 0.4, sy: 0.15, sz: 0.7 }, 0x1e1e1e);
    g.add('box', { y: 1.15, z: 0.7, sx: 0.8, sy: 0.06, sz: 0.06 }, 0x8a8a8a);
    g.add('box', { y: 0.9, z: 0.65, sx: 0.06, sy: 0.6, sz: 0.06, rx: 0.3 }, 0x8a8a8a);
    for (const z of [0.85, -0.75]) g.add('cyl12', { y: 0.38, z, sx: 0.75, sy: 0.18, sz: 0.75, rz: Math.PI / 2, x: -0.09 }, 0x1e1e1e);
    g.add('box', { y: 0.9, z: 0.95, sx: 0.15, sy: 0.12, sz: 0.05 }, 0xffe0a0, 0, 1.6);
  });
}

export class Vehicles {
  constructor(game) {
    this.g = game; this.name = 'vehicles';
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.pools = { buggy: new InstPool(game.renderer.scene, buggyGeo(), mat, 4, { shadow: true }), bike: new InstPool(game.renderer.scene, bikeGeo(), mat, 4, { shadow: true }) };
    this.cache = new Map(); this.state = {};
  }
  reset() { this.cache.clear(); this.state = {}; if (this.g.vehicle) this.g.vehicle = null; this.g.renderer.setZoom(this.g.settings.zoom || 1); }
  save() { if (this.g.vehicle) { this.state[this.g.vehicle.id] = this.snap(this.g.vehicle); } return { state: this.state }; }
  load(d) { if (d) this.state = d.state || {}; }
  snap(v) { return { x: v.x, z: v.z, yaw: v.yaw, hp: v.hp, fuel: v.fuel, dead: v.dead }; }
  attachWorld() { this.cache.clear(); }

  region(rx, rz) {
    const k = rx * 10007 + rz;
    if (this.cache.has(k)) return this.cache.get(k);
    const g = this.g, gen = g.gen, r = new RNG(hash2(gen.seed ^ 0x7e1c, rx, rz));
    let V = null;
    if (rx === 0 && rz === 0) { // starter buggy parked near Last Light
      const C = g.camps?.camp(0, 0);
      if (C) { const a = Math.atan2(C.x, C.z) + 0.5; V = { x: C.x + Math.sin(a) * 23, z: C.z + Math.cos(a) * 23, type: 'buggy' }; }
    } else if (r.chance(0.35)) {
      V = { x: (rx + 0.2 + r.float(0, 0.6)) * REG, z: (rz + 0.2 + r.float(0, 0.6)) * REG, type: r.chance(0.55) ? 'buggy' : 'bike' };
    }
    if (V) {
      V.id = `V${rx},${rz}`; V.yaw = r.float(0, 6.28); const T = TYPES[V.type];
      V.hp = T.hp; V.fuel = r.float(40, 90); V.speed = 0; V.def = T; V.r = T.r;
      const s = this.state[V.id]; if (s) Object.assign(V, s);
    }
    this.cache.set(k, V);
    return V;
  }
  near(x, z, rad) {
    const out = [];
    // vehicles can be driven far from their home region: check the saved/driven one first
    if (this.g.vehicle) out.push(this.g.vehicle);
    const ax = Math.floor((x - rad) / REG), bx = Math.floor((x + rad) / REG), az = Math.floor((z - rad) / REG), bz = Math.floor((z + rad) / REG);
    for (let i = ax; i <= bx; i++) for (let j = az; j <= bz; j++) { const V = this.region(i, j); if (V && !V.dead && V !== this.g.vehicle && Math.abs(V.x - x) < rad && Math.abs(V.z - z) < rad) out.push(V); }
    this.region(0, 0); // starter buggy may lie outside its region cell
    // vehicles that were driven out of their home region
    for (const V of this.cache.values()) if (V && !V.dead && V !== this.g.vehicle && !out.includes(V) && Math.abs(V.x - x) < rad && Math.abs(V.z - z) < rad) out.push(V);
    return out;
  }

  enter(V) {
    const g = this.g;
    g.vehicle = V; V.driving = true; V.speed = 0;
    g.player.rig.root.visible = false;
    g.renderer.easeZoom((g.settings.zoom || 1) * 0.82);
    g.audio.play('heavy');
    g.hud.toast(`Driving ${V.def.name}. Dash = boost. Ramming hurts. Refuels from your fuel ammo.`, '#e0c060', 4);
  }
  exit() {
    const g = this.g, V = g.vehicle, P = g.player;
    if (!V) return;
    V.driving = false; g.vehicle = null; this.state[V.id] = this.snap(V);
    const a = V.yaw + Math.PI / 2, sp = g.world.findFree(V.x + Math.sin(a) * 2, V.z + Math.cos(a) * 2, 0.5, 12, 2) || { x: V.x + Math.sin(a) * 2, z: V.z + Math.cos(a) * 2 };
    P.x = sp.x; P.z = sp.z; P.rig.root.visible = true;
    g.renderer.easeZoom(g.settings.zoom || 1);
  }

  damageVehicle(V, d) {
    const g = this.g;
    V.hp -= d;
    if (V.hp <= 0) {
      V.dead = true; this.state[V.id] = this.snap(V);
      if (g.vehicle === V) this.exit();
      g.combat.explosion(V.x, V.z, 4, 60, 'p', {});
      g.hud.toast('Your vehicle exploded!', '#ff6040');
    }
  }

  update(dt) {
    const g = this.g, P = g.player, V = g.vehicle;
    if (g.inDungeon) return;
    if (P.dead) { if (V) this.exit(); return; }
    if (!V) {
      for (const v of this.near(P.x, P.z, 6)) if (Math.hypot(v.x - P.x, v.z - P.z) < 2.6) g.interactable = { label: `Drive ${v.def.name} (${Math.round(v.hp / v.def.hp * 100)}%)`, action: () => this.enter(v) };
      return;
    }
    g.interactable = { label: 'Get out', action: () => this.exit() };
    const T = V.def, input = g.input;
    // refuel from player's fuel reserve
    if (V.fuel < 5 && P.ammo.fuel > 0) { const t = Math.min(P.ammo.fuel, 100 - V.fuel); P.ammo.fuel -= t; V.fuel += t; }
    const md = g.renderer.screenToWorldDir(input.move.x, input.move.y, { x: 0, z: 0 });
    const mag = Math.min(1, Math.hypot(input.move.x, input.move.y));
    let boost = 1;
    if (input.consume('dash') && V.fuel > 3) { V.boostT = 1.2; V.fuel -= 3; g.audio.play('rocket'); }
    if (V.boostT > 0) { V.boostT -= dt; boost = 1.5; g.fx.particle(V.x - Math.sin(V.yaw) * 1.6, P.y + 0.6, V.z - Math.cos(V.yaw) * 1.6, R.float(-1, 1), 1, R.float(-1, 1), 0.4, 0.3, 0xff8030, { glow: true, g: -1 }); }
    const maxS = (V.fuel > 0 ? T.speed : 3) * boost;
    if (mag > 0.1) {
      const want = Math.atan2(md.x, md.z);
      let d = want - V.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      const steer = T.turn * dt * Math.min(1, 0.3 + Math.abs(V.speed) / 6);
      V.yaw += Math.max(-steer, Math.min(steer, d));
      const target = Math.abs(d) > 2.2 ? -maxS * 0.3 : maxS * mag * (1 - Math.min(0.5, Math.abs(d) * 0.3));
      V.speed += Math.sign(target - V.speed) * Math.min(Math.abs(target - V.speed), T.accel * dt * (boost > 1 ? 2 : 1));
    } else V.speed *= Math.exp(-dt * 1.6);
    const dist = Math.abs(V.speed) * dt;
    if (V.fuel > 0) V.fuel = Math.max(0, V.fuel - dist / 25);
    V.x += Math.sin(V.yaw) * V.speed * dt; V.z += Math.cos(V.yaw) * V.speed * dt;
    const bx = V.x, bz = V.z;
    if (g.world.resolve(V, T.r)) {
      if (Math.abs(V.speed) > 6) { this.damageVehicle(V, Math.abs(V.speed) * 1.5); g.renderer.addShake(0.4); g.audio.play('heavy'); g.fx.burst(V.x, P.y + 0.6, V.z, 8, 0xffc060, { glow: true, speed: 4, life: 0.3 }); }
      V.speed *= 0.4;
    }
    // ram enemies
    if (Math.abs(V.speed) > 4) for (const e of g.enemies.hash.query(V.x, V.z, T.r + 2, [])) {
      if (!e.alive || e.hidden || (e.ramT && e.ramT > g.time)) continue;
      if (Math.hypot(e.x - V.x, e.z - V.z) > T.r + e.r) continue;
      e.ramT = g.time + 0.5;
      const dmg = (V.speed * V.speed) * 0.6 * T.ram * Math.pow(1.13, P.level - 1) * (1 + P.S.dmgPct);
      g.combat.damage(e, dmg, { sx: V.x, sz: V.z, w: { knock: 6 * T.ram, crit: 0.1, critDmg: 2 }, melee: true });
      this.damageVehicle(V, e.boss ? 25 : 4);
      if (!e.boss) V.speed *= 0.92; else V.speed *= 0.2;
    }
    // player rides along
    P.x = V.x; P.z = V.z; P.y = g.gen.height(V.x, V.z); P.vx = Math.sin(V.yaw) * V.speed; P.vz = Math.cos(V.yaw) * V.speed;
    if (R.next() < Math.abs(V.speed) / 20) g.fx.particle(V.x - Math.sin(V.yaw) * 1.5, P.y + 0.2, V.z - Math.cos(V.yaw) * 1.5, R.float(-1, 1), 1.5, R.float(-1, 1), 0.8, 0.4, 0x9a8a70, { g: -0.5, drag: 2, smoke: true });
    if (R.next() < dt * (2 + Math.abs(V.speed) / 3)) g.audio.play('saw');
  }

  render(time) {
    const g = this.g, P = g.player;
    for (const p of Object.values(this.pools)) p.begin();
    if (!g.inDungeon) for (const V of this.near(P.x, P.z, 60)) {
      const y = g.gen.height(V.x, V.z), bob = V.driving ? Math.sin(time * 20) * 0.02 * Math.min(1, Math.abs(V.speed) / 5) : 0;
      const tilt = V.driving ? -Math.max(-0.08, Math.min(0.08, V.speed * 0.004)) : 0;
      this.pools[V.type].push(V.x, y + bob, V.z, V.yaw, 1, 1, 1, 1, 1, 1, tilt);
      g.fx.shadow(V.x, y, V.z, V.r);
    }
    for (const p of Object.values(this.pools)) p.end();
  }

  markers() { return []; }
  mapMarkers() { const g = this.g, P = g.player; if (g.inDungeon) return []; return this.near(P.x, P.z, 120).filter((v) => !v.driving).map((V) => ({ x: V.x, z: V.z, icon: 'car', color: '#a0d0ff' })); }
}
