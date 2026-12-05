// Visual effects: particles, ground decals, blob shadows, beams, flashes, telegraph rings, dynamic lights.
import * as THREE from 'three';
import { InstPool } from './instancer.js';
import { fx as R } from '../core/rng.js';

export class FX {
  constructor(scene, quality) {
    this.scene = scene; this.qmul = quality.particles ?? 1;
    const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
    this.partPool = new InstPool(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 256);
    this.glowPool = new InstPool(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(add), 256);
    const disc = new THREE.CircleGeometry(0.5, 12); disc.rotateX(-Math.PI / 2);
    this.decalPool = new InstPool(scene, disc, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 128);
    this.shadowPool = new InstPool(scene, disc, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), 128);
    const beamGeo = new THREE.BoxGeometry(1, 1, 1); beamGeo.translate(0, 0, 0.5);
    this.beamPool = new InstPool(scene, beamGeo, new THREE.MeshBasicMaterial(add), 64);
    this.flashPool = new InstPool(scene, new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshBasicMaterial(add), 32);
    const ring = new THREE.RingGeometry(0.9, 1, 32); ring.rotateX(-Math.PI / 2);
    this.ringPool = new InstPool(scene, ring, new THREE.MeshBasicMaterial({ ...add, side: THREE.DoubleSide }), 32);
    const fillDisc = new THREE.CircleGeometry(1, 32); fillDisc.rotateX(-Math.PI / 2);
    this.fillPool = new InstPool(scene, fillDisc, new THREE.MeshBasicMaterial({ ...add, opacity: 0.35 }), 32);
    this.parts = []; this.decals = []; this.beams = []; this.flashes = []; this.rings = [];
    this.shadows = [];
    this.lights = [new THREE.PointLight(0xffc070, 0, 9, 1.6), new THREE.PointLight(0xff8040, 0, 14, 1.6)];
    for (const l of this.lights) { l.castShadow = false; scene.add(l); l._t = 0; l._max = 0; }
  }

  particle(x, y, z, vx, vy, vz, life, size, color, opts = {}) {
    if (this.parts.length > 600 * this.qmul) return;
    this.parts.push({ x, y, z, vx, vy, vz, life, max: life, size, c: color, g: opts.g ?? 12, drag: opts.drag ?? 0.5, glow: !!opts.glow, ground: opts.ground ?? 0, rot: R.float(0, 6), shrink: opts.shrink ?? true });
  }
  burst(x, y, z, n, color, { speed = 4, up = 3, life = 0.6, size = 0.15, g = 12, glow = false, ground = 0, drag = 0.5 } = {}) {
    n = Math.ceil(n * this.qmul);
    for (let i = 0; i < n; i++) {
      const a = R.float(0, Math.PI * 2), s = R.float(0.3, 1) * speed;
      this.particle(x, y, z, Math.sin(a) * s, R.float(0.3, 1) * up, Math.cos(a) * s, life * R.float(0.6, 1.2), size * R.float(0.6, 1.3), color, { g, glow, ground, drag });
    }
  }
  directional(x, y, z, dx, dz, n, color, { speed = 5, spread = 0.6, up = 2, life = 0.5, size = 0.12, glow = false, ground = 0 } = {}) {
    n = Math.ceil(n * this.qmul);
    const base = Math.atan2(dx, dz);
    for (let i = 0; i < n; i++) {
      const a = base + R.float(-spread, spread), s = R.float(0.4, 1) * speed;
      this.particle(x, y, z, Math.sin(a) * s, R.float(0, 1) * up, Math.cos(a) * s, life * R.float(0.6, 1.2), size * R.float(0.6, 1.3), color, { glow, ground });
    }
  }
  decal(x, y, z, size, color, life = 25) {
    if (this.decals.length > 110) this.decals.shift();
    this.decals.push({ x, y: y + 0.04, z, s: size, c: color, life, max: life, ry: R.float(0, 6), sx: R.float(0.7, 1.3) });
  }
  beam(x0, y0, z0, x1, y1, z1, color, width = 0.08, life = 0.08) {
    this.beams.push({ x0, y0, z0, x1, y1, z1, c: color, w: width, life, max: life });
  }
  flash(x, y, z, size, color, life = 0.25) { this.flashes.push({ x, y, z, s: size, c: color, life, max: life }); }
  ring(x, y, z, r, color, life, opts = {}) { const o = { x, y, z, r, c: color, life, max: life, fill: !!opts.fill, grow: opts.grow ?? false, follow: opts.follow }; this.rings.push(o); return o; }
  light(i, x, y, z, color, intensity, dur) { const l = this.lights[i]; l.position.set(x, y, z); l.color.setHex(color); l._max = intensity; l._t = dur; l._d = dur; }
  explosion(x, y, z, radius, color = 0xff8030) {
    this.flash(x, y + 0.5, z, radius * 1.5, color, 0.25);
    this.flash(x, y + 0.5, z, radius * 0.7, 0xffeecc, 0.12);
    this.ring(x, y + 0.1, z, radius, color, 0.35, { grow: true });
    this.burst(x, y + 0.5, z, 18, 0xffa040, { speed: radius * 3, up: 6, life: 0.5, size: 0.25, glow: true });
    this.burst(x, y + 0.3, z, 12, 0x3a3430, { speed: radius * 1.5, up: 4, life: 1.2, size: 0.45, g: -1, drag: 1.5 });
    this.decal(x, y, z, radius * 1.4, 0x1a1612, 40);
    this.light(1, x, y + 2, z, color, 6, 0.3);
  }
  shadow(x, y, z, r) { this.shadows.push(x, y, z, r); }

  update(dt) {
    const c = new THREE.Color();
    // particles
    this.partPool.begin(); this.glowPool.begin();
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) { this.parts[i] = this.parts[this.parts.length - 1]; this.parts.pop(); continue; }
      p.vy -= p.g * dt; const d = Math.max(0, 1 - p.drag * dt);
      p.vx *= d; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < p.ground) { p.y = p.ground; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
      p.rot += dt * 5;
      const k = p.shrink ? p.life / p.max : 1, s = p.size * (0.3 + 0.7 * k);
      c.setHex(p.c);
      if (p.glow) this.glowPool.push(p.x, p.y, p.z, p.rot, s, s, s, c.r * k, c.g * k, c.b * k, p.rot * 0.7);
      else this.partPool.push(p.x, p.y, p.z, p.rot, s, s, s, c.r, c.g, c.b, p.rot * 0.7);
    }
    this.partPool.end(); this.glowPool.end();
    // decals
    this.decalPool.begin();
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i]; d.life -= dt;
      if (d.life <= 0) { this.decals.splice(i, 1); continue; }
      const k = Math.min(1, d.life / 4); c.setHex(d.c);
      this.decalPool.push(d.x, d.y, d.z, d.ry, d.s * d.sx * (0.5 + 0.5 * k), 1, d.s * (0.5 + 0.5 * k), c.r, c.g, c.b);
    }
    this.decalPool.end();
    // beams
    this.beamPool.begin();
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i]; b.life -= dt;
      if (b.life <= 0) { this.beams.splice(i, 1); continue; }
      const k = b.life / b.max, dx = b.x1 - b.x0, dy = b.y1 - b.y0, dz = b.z1 - b.z0, L = Math.hypot(dx, dy, dz);
      c.setHex(b.c);
      this.beamPool.push(b.x0, b.y0, b.z0, Math.atan2(dx, dz), b.w * (0.4 + 0.6 * k), b.w * (0.4 + 0.6 * k), L, c.r * k, c.g * k, c.b * k, -Math.atan2(dy, Math.hypot(dx, dz)));
    }
    this.beamPool.end();
    // flashes
    this.flashPool.begin();
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i]; f.life -= dt;
      if (f.life <= 0) { this.flashes.splice(i, 1); continue; }
      const k = f.life / f.max, s = f.s * (1.2 - 0.5 * k), kk = k * k * 0.8; c.setHex(f.c);
      this.flashPool.push(f.x, f.y, f.z, 0, s, s, s, c.r * kk, c.g * kk, c.b * kk);
    }
    this.flashPool.end();
    // rings
    this.ringPool.begin(); this.fillPool.begin();
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.life -= dt;
      if (r.life <= 0 || r.dead) { this.rings.splice(i, 1); continue; }
      if (r.follow) { r.x = r.follow.x; r.z = r.follow.z; }
      const k = r.life / r.max; c.setHex(r.c);
      const rr = r.grow ? r.r * (1.1 - k) : r.r;
      const pulse = r.grow ? k : 0.6 + 0.4 * Math.sin(r.life * 20);
      this.ringPool.push(r.x, r.y, r.z, 0, rr, 1, rr, c.r * pulse, c.g * pulse, c.b * pulse);
      if (r.fill) { const fk = 1 - k; this.fillPool.push(r.x, r.y - 0.01, r.z, 0, rr * fk, 1, rr * fk, c.r * 0.4, c.g * 0.4, c.b * 0.4); }
    }
    this.ringPool.end(); this.fillPool.end();
    // shadows
    this.shadowPool.begin();
    const S = this.shadows;
    for (let i = 0; i < S.length; i += 4) this.shadowPool.push(S[i], S[i + 1] + 0.05, S[i + 2], 0, S[i + 3] * 2, 1, S[i + 3] * 2);
    this.shadowPool.end();
    S.length = 0;
    // lights
    for (const l of this.lights) { if (l._t > 0) { l._t -= dt; l.intensity = l._max * Math.max(0, l._t / l._d); } else l.intensity = 0; }
  }
  clear() { this.parts.length = 0; this.decals.length = 0; this.beams.length = 0; this.flashes.length = 0; this.rings.length = 0; }
}
