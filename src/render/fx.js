// Visual effects: particles (solid chunks, glowing sparks, soft smoke), splatter decals,
// blob shadows, beams, glow flashes, telegraph rings and dynamic lights.
import * as THREE from 'three';
import { InstPool } from './instancer.js';
import { CAM_DIR } from './geo.js';
import { fx as R } from '../core/rng.js';

// ---------- procedural textures ----------
function canvasTex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function glowTexture() {
  return canvasTex(64, (x, s) => {
    const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,0.85)'); g.addColorStop(0.45, 'rgba(255,255,255,0.28)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
  });
}
function smokeTexture() {
  return canvasTex(64, (x, s) => {
    for (let i = 0; i < 14; i++) { // lumpy puff
      const cx = s / 2 + (Math.random() - 0.5) * s * 0.3, cy = s / 2 + (Math.random() - 0.5) * s * 0.3, r = s * (0.18 + Math.random() * 0.16);
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, s, s);
    }
  });
}
// 2×2 atlas: three blood splatters + one scorch mark
function decalAtlas() {
  return canvasTex(512, (x, S) => {
    const C = S / 2;
    const splat = (ox, oy, seed) => {
      let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      const cx = ox + C / 2, cy = oy + C / 2;
      x.save(); x.beginPath(); x.rect(ox + 2, oy + 2, C - 4, C - 4); x.clip();
      // main body: overlapping lobes
      x.fillStyle = 'rgba(255,255,255,1)';
      for (let i = 0; i < 14; i++) { const a = rnd() * 6.283, d = rnd() * C * 0.16, r = C * (0.07 + rnd() * 0.12); x.beginPath(); x.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r, 0, 6.283); x.fill(); }
      // irregular rim
      for (let i = 0; i < 40; i++) { const a = rnd() * 6.283, d = C * (0.17 + rnd() * 0.1), r = C * (0.015 + rnd() * 0.035); x.beginPath(); x.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r, 0, 6.283); x.fill(); }
      // streaks and droplets flung outward
      for (let i = 0; i < 26; i++) {
        const a = rnd() * 6.283, d = C * (0.22 + rnd() * 0.22), r = C * (0.006 + rnd() * 0.02);
        x.save(); x.translate(cx + Math.cos(a) * d, cy + Math.sin(a) * d); x.rotate(a);
        x.beginPath(); x.ellipse(0, 0, r * (1.5 + rnd() * 3), r, 0, 0, 6.283); x.fill(); x.restore();
      }
      // darker, thicker centre for depth
      const g = x.createRadialGradient(cx, cy, 0, cx, cy, C * 0.22);
      g.addColorStop(0, 'rgba(150,150,150,0.55)'); g.addColorStop(1, 'rgba(150,150,150,0)');
      x.globalCompositeOperation = 'source-atop'; x.fillStyle = g; x.fillRect(ox, oy, C, C); x.globalCompositeOperation = 'source-over';
      x.restore();
    };
    splat(0, 0, 12345); splat(C, 0, 777); splat(0, C, 4242);
    // scorch
    const cx = C * 1.5, cy = C * 1.5;
    x.save(); x.beginPath(); x.rect(C + 2, C + 2, C - 4, C - 4); x.clip();
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, C * 0.42);
    g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.5, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(C, C, C, C);
    x.strokeStyle = 'rgba(255,255,255,0.5)'; x.lineCap = 'round';
    for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283 + Math.random() * 0.2, r0 = C * 0.12, r1 = C * (0.3 + Math.random() * 0.16); x.lineWidth = 2 + Math.random() * 5; x.beginPath(); x.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); x.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); x.stroke(); }
    x.restore();
  });
}

// Basic material whose per-instance alpha comes from attribute iA (and optional atlas cell iDec).
function spriteMaterial(map, opts = {}) {
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, ...opts });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 iA;\nvarying float vIA;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvIA = iA.y;\n#ifdef USE_MAP\nif (iA.x >= 0.0) vMapUv = vMapUv * 0.5 + vec2(mod(iA.x, 2.0), 1.0 - floor(iA.x / 2.0)) * 0.5; // canvas rows are flipped\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vIA;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vIA;');
  };
  m.customProgramCacheKey = () => 'sprite-iA';
  return m;
}
function billboardGeo() {
  const g = new THREE.PlaneGeometry(1, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), CAM_DIR));
  return g;
}

function shade(hex, k) { return ((Math.min(255, ((hex >> 16) & 255) * k) << 16) | (Math.min(255, ((hex >> 8) & 255) * k) << 8) | Math.min(255, (hex & 255) * k)) >>> 0; }

export class FX {
  constructor(scene, quality) {
    this.scene = scene; this.qmul = quality.particles ?? 1;
    const add = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
    this.glowTex = glowTexture(); this.smokeTex = smokeTexture(); this.atlas = decalAtlas();
    const bb = billboardGeo();
    this.partPool = new InstPool(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), 256);
    this.glowPool = new InstPool(scene, bb, spriteMaterial(this.glowTex, { blending: THREE.AdditiveBlending }), 256, { extra: { name: 'iA', size: 2 }, order: 3 });
    this.smokePool = new InstPool(scene, bb.clone(), spriteMaterial(this.smokeTex, {}), 128, { extra: { name: 'iA', size: 2 }, order: 2 });
    const plane = new THREE.PlaneGeometry(1, 1); plane.rotateX(-Math.PI / 2);
    this.decalPool = new InstPool(scene, plane, spriteMaterial(this.atlas, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 160, { extra: { name: 'iA', size: 2 } });
    // pools of light on the ground (street lamps): flat additive discs, one draw call
    this.lightPool = new InstPool(scene, plane.clone(), spriteMaterial(this.glowTex, { blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 64, { extra: { name: 'iA', size: 2 } });
    const disc = new THREE.CircleGeometry(0.5, 16); disc.rotateX(-Math.PI / 2);
    this.shadowPool = new InstPool(scene, plane.clone(), spriteMaterial(this.glowTex, { color: 0x000000, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 128, { extra: { name: 'iA', size: 2 } });
    const beamGeo = new THREE.BoxGeometry(1, 1, 1); beamGeo.translate(0, 0, 0.5);
    this.beamPool = new InstPool(scene, beamGeo, new THREE.MeshBasicMaterial(add), 64);
    const ring = new THREE.RingGeometry(0.9, 1, 40); ring.rotateX(-Math.PI / 2);
    this.ringPool = new InstPool(scene, ring, new THREE.MeshBasicMaterial({ ...add, side: THREE.DoubleSide, forceSinglePass: true }), 32); // additive: one pass looks identical
    const fillDisc = new THREE.CircleGeometry(1, 40); fillDisc.rotateX(-Math.PI / 2);
    this.fillPool = new InstPool(scene, fillDisc, new THREE.MeshBasicMaterial({ ...add, opacity: 0.35 }), 32);
    // gibs: tumbling chunks of flesh and bone (one lumpy geometry, scaled per instance)
    const gibGeo = new THREE.IcosahedronGeometry(0.5, 0), gp = gibGeo.attributes.position;
    for (let i = 0; i < gp.count; i++) { const k = 0.75 + ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1 * 0.5; gp.setXYZ(i, gp.getX(i) * k, gp.getY(i) * k, gp.getZ(i) * k); }
    gibGeo.computeVertexNormals();
    this.gibPool = new InstPool(scene, gibGeo, new THREE.MeshLambertMaterial(), 128);
    this.gibs = [];
    this.glows = []; this.groundGlows = [];
    this.parts = []; this.decals = []; this.beams = []; this.flashes = []; this.rings = []; this.shadows = [];
    this.stainBudget = 20;
    this.lights = [new THREE.PointLight(0xffc070, 0, 9, 1.6), new THREE.PointLight(0xff8040, 0, 14, 1.6)];
    for (const l of this.lights) { l.castShadow = false; scene.add(l); l._t = 0; l._max = 0; }
    this.c = new THREE.Color();
  }

  // opts: g (gravity), drag, glow (additive sprite), smoke (soft puff that grows), ground (floor y), stain (leave blood drops)
  particle(x, y, z, vx, vy, vz, life, size, color, opts = {}) {
    if (this.parts.length > 700 * this.qmul) return;
    this.parts.push({ x, y, z, vx, vy, vz, life, max: life, size, c: color, g: opts.g ?? 12, drag: opts.drag ?? 0.5, glow: !!opts.glow, smoke: !!opts.smoke, ground: opts.ground ?? 0, stain: !!opts.stain, rot: R.float(0, 6), shrink: opts.shrink ?? true, landed: false });
  }
  burst(x, y, z, n, color, { speed = 4, up = 3, life = 0.6, size = 0.15, g = 12, glow = false, ground = 0, drag = 0.5, smoke = false, stain = false } = {}) {
    n = Math.ceil(n * this.qmul);
    for (let i = 0; i < n; i++) {
      const a = R.float(0, Math.PI * 2), s = R.float(0.3, 1) * speed;
      this.particle(x, y, z, Math.sin(a) * s, R.float(0.3, 1) * up, Math.cos(a) * s, life * R.float(0.6, 1.2), size * R.float(0.6, 1.3), color, { g: smoke ? -0.6 : g, glow, ground, drag: smoke ? 2.5 : drag, smoke, stain });
    }
  }
  directional(x, y, z, dx, dz, n, color, { speed = 5, spread = 0.6, up = 2, life = 0.5, size = 0.12, glow = false, ground = 0, stain = false } = {}) {
    n = Math.ceil(n * this.qmul);
    const base = Math.atan2(dx, dz);
    for (let i = 0; i < n; i++) {
      const a = base + R.float(-spread, spread), s = R.float(0.4, 1) * speed;
      this.particle(x, y, z, Math.sin(a) * s, R.float(0, 1) * up, Math.cos(a) * s, life * R.float(0.6, 1.2), size * R.float(0.6, 1.3), color, { glow, ground, stain });
    }
  }
  // variant: 0-2 splatters (random), 3 scorch. opts.grow: seconds to spread out; opts.ry/stretch: smears.
  decal(x, y, z, size, color, life = 25, opts = {}) {
    if (this.decals.length > 200) this.decals.shift();
    this.decals.push({ x, y: y + 0.03, z, s: size, c: color, life, max: life, ry: opts.ry ?? R.float(0, 6.28), sx: (opts.stretch || 1) * R.float(0.85, 1.15), v: opts.variant ?? R.int(0, 2), a: opts.alpha ?? 0.92, grow: opts.grow || 0, age: 0 });
  }
  // a chunk of flesh/bone/metal that tumbles, bounces, smears blood where it lands and lies there a while
  gib(x, y, z, vx, vy, vz, size, color, ground, opts = {}) {
    if (this.gibs.length >= 100 * this.qmul) this.gibs.shift();
    this.gibs.push({ x, y, z, vx, vy, vz, s: size, c: color, ground, bone: !!opts.bone, stain: opts.stain !== false, blood: opts.blood ?? color, life: opts.life ?? R.float(9, 14), rx: R.float(0, 6), ry: R.float(0, 6), sp: R.float(6, 14), hit: false });
  }
  // gory death: chunks, bone shards, blood mist, a radial spray and a large splatter pool
  gore(x, y, z, scale, color, dx = 0, dz = 0, ground = 0, metal = false) {
    const n = Math.round((3 + scale * 2) * Math.min(1, this.qmul + 0.3)), base = Math.atan2(dx, dz), dir = dx || dz ? 1 : 0;
    const flesh = [color, shade(color, 0.7), shade(color, 1.25), 0x5a1810];
    for (let i = 0; i < n; i++) {
      const a = dir ? base + R.float(-1.3, 1.3) : R.float(0, 6.28), s = R.float(2, 6.5) * Math.sqrt(scale);
      this.gib(x + R.float(-0.2, 0.2), y + R.float(0.5, 1.1) * scale, z + R.float(-0.2, 0.2), Math.sin(a) * s, R.float(3, 7.5), Math.cos(a) * s, R.float(0.12, 0.26) * scale,
        metal ? R.pick([0x5a5a5e, 0x3a3a3e, 0x7a6a4a]) : flesh[i % flesh.length], ground, { stain: !metal, blood: color });
    }
    if (!metal) {
      for (let i = 0; i < 1; i++) { const a = R.float(0, 6.28), s = R.float(2, 5); this.gib(x, y + 0.8 * scale, z, Math.sin(a) * s, R.float(4, 7), Math.cos(a) * s, R.float(0.08, 0.12) * scale, 0xd8cfb8, ground, { bone: true, blood: color }); }
      this.burst(x, y + 0.9 * scale, z, 10 + scale * 3, color, { speed: 5 * Math.sqrt(scale), up: 5, life: 0.8, size: 0.09 * scale, ground, stain: true });
      this.burst(x, y + 0.9 * scale, z, 3, shade(color, 0.6), { speed: 1.5, up: 1.2, life: 1.2, size: 0.9 * scale, smoke: true });
      this.decal(x, ground, z, (1.6 + R.float(0, 0.5)) * scale, color, 40, { grow: 0.35 });
    } else this.burst(x, y + 0.8, z, 10, 0xffc060, { glow: true, speed: 6, life: 0.4, size: 0.1 });
  }
  // hit spray: blood out of the entry side and through the exit side, plus a little mist
  spray(x, y, z, dx, dz, n, color, ground, power = 1) {
    this.directional(x, y, z, -dx, -dz, Math.ceil(n * 0.25), color, { speed: 3 * power, spread: 0.9, up: 2.2, life: 0.5, size: 0.08, ground, stain: true });
    this.directional(x, y, z, dx, dz, n, color, { speed: 6.5 * power, spread: 0.45, up: 1.6, life: 0.6, size: 0.09, ground, stain: true });
    if (R.next() < 0.15 * power) this.particle(x, y, z, dx * 0.08, 0.4, dz * 0.08, 0.7, 0.45 * power, shade(color, 0.7), { g: -0.3, drag: 2.5, smoke: true });
  }
  beam(x0, y0, z0, x1, y1, z1, color, width = 0.08, life = 0.08) { this.beams.push({ x0, y0, z0, x1, y1, z1, c: color, w: width, life, max: life }); }
  flash(x, y, z, size, color, life = 0.25) { this.flashes.push({ x, y, z, s: size, c: color, life, max: life }); }
  ring(x, y, z, r, color, life, opts = {}) { const o = { x, y, z, r, c: color, life, max: life, fill: !!opts.fill, grow: opts.grow ?? false, follow: opts.follow }; this.rings.push(o); return o; }
  light(i, x, y, z, color, intensity, dur) { const l = this.lights[i]; l.position.set(x, y, z); l.color.setHex(color); l._max = intensity; l._t = dur; l._d = dur; }
  explosion(x, y, z, radius, color = 0xff8030) {
    this.flash(x, y + 0.8, z, radius * 2.6, color, 0.3);
    this.flash(x, y + 0.8, z, radius * 1.2, 0xfff0d0, 0.14);
    this.ring(x, y + 0.1, z, radius, color, 0.35, { grow: true });
    const n = Math.ceil(10 * this.qmul);
    for (let i = 0; i < n; i++) { const a = R.float(0, 6.28), s = R.float(0.4, 1) * radius * 1.6; this.particle(x, y + 0.4, z, Math.sin(a) * s, R.float(1, 4), Math.cos(a) * s, R.float(0.25, 0.5), radius * R.float(0.5, 0.9), color, { glow: true, g: -2, drag: 3 }); }
    this.burst(x, y + 0.5, z, 14, 0xffc060, { speed: radius * 3.5, up: 7, life: 0.5, size: 0.18, glow: true });
    this.burst(x, y + 0.5, z, 8, 0x3a3430, { speed: radius * 1.2, up: 2.5, life: 1.8, size: radius * 0.9, smoke: true });
    this.burst(x, y + 0.3, z, 8, 0x4a3e34, { speed: radius * 2.5, up: 6, life: 1.1, size: 0.2, ground: y });
    this.decal(x, y, z, radius * 1.3, 0x1e1a16, 22, { variant: 3, alpha: 0.85 });
    this.light(1, x, y + 2, z, color, 6, 0.3);
  }
  shadow(x, y, z, r) { if (this.shadows.length < 2400) this.shadows.push(x, y, z, r); }
  // one-frame glow halo (projectiles, orbs, lamps)
  glow(x, y, z, size, color, a = 1) { if (this.glows.length < 3600) this.glows.push(x, y, z, size, color, a); }
  // one-frame pool of light lying flat on the ground (size = disc diameter)
  groundGlow(x, y, z, size, color, a = 1) { if (this.groundGlows.length < 384) this.groundGlows.push(x, y, z, size, color, a); }

  update(dt) {
    const c = this.c;
    this.stainBudget = Math.min(30, this.stainBudget + dt * 32);
    // gibs
    this.gibPool.begin();
    for (let i = this.gibs.length - 1; i >= 0; i--) {
      const b = this.gibs[i];
      b.life -= dt;
      if (b.life <= 0) { this.gibs[i] = this.gibs[this.gibs.length - 1]; this.gibs.pop(); continue; }
      if (!b.rest) {
        b.vy -= 16 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.rx += b.sp * dt; b.ry += b.sp * 0.7 * dt;
        if (b.y < b.ground + b.s * 0.3) {
          b.y = b.ground + b.s * 0.3;
          if (!b.hit && b.stain && this.stainBudget >= 1) { this.stainBudget--; const sp = Math.hypot(b.vx, b.vz); this.decal(b.x, b.ground, b.z, R.float(0.25, 0.45) + b.s, b.blood, 30, { ry: Math.atan2(b.vx, b.vz) + Math.PI / 2, stretch: 1 + Math.min(1.6, sp * 0.3) }); }
          b.hit = true; b.vy *= -0.25; b.vx *= 0.45; b.vz *= 0.45; b.sp *= 0.5;
          if (Math.abs(b.vy) < 0.6 && Math.hypot(b.vx, b.vz) < 0.4) b.rest = true;
        }
      }
      const k = Math.min(1, b.life), s = b.s * k;
      c.setHex(b.c);
      this.gibPool.push(b.x, b.y, b.z, b.ry, b.bone ? s * 0.45 : s, b.bone ? s * 0.45 : s * 0.75, b.bone ? s * 2.2 : s, c.r, c.g, c.b, b.rx, b.bone ? 0 : b.rx * 0.6);
    }
    this.gibPool.end();
    // particles
    this.partPool.begin(); this.glowPool.begin(); this.smokePool.begin();
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) { this.parts[i] = this.parts[this.parts.length - 1]; this.parts.pop(); continue; }
      p.vy -= p.g * dt; const d = Math.max(0, 1 - p.drag * dt);
      p.vx *= d; p.vz *= d; if (p.smoke) p.vy *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < p.ground) {
        p.y = p.ground;
        if (p.stain && !p.landed && this.stainBudget >= 1) { this.stainBudget--; this.decal(p.x, p.ground, p.z, R.float(0.16, 0.42), p.c, 22); p.life = Math.min(p.life, 0.05); }
        p.landed = true; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6;
      }
      p.rot += dt * 5;
      const k = p.life / p.max;
      c.setHex(p.c);
      if (p.smoke) {
        const s = p.size * (0.6 + (1 - k) * 1.6), a = Math.min(1, (1 - k) * 6) * k * 0.9;
        this.smokePool.push(p.x, p.y, p.z, 0, s, s, s, c.r, c.g, c.b); this.smokePool.setExtra(-1, a);
      } else if (p.glow) {
        const s = p.size * (0.5 + 0.9 * k) * 2.4;
        this.glowPool.push(p.x, p.y, p.z, 0, s, s, s, c.r, c.g, c.b); this.glowPool.setExtra(-1, k);
      } else {
        const s = p.size * (p.shrink ? 0.35 + 0.65 * k : 1);
        this.partPool.push(p.x, p.y, p.z, p.rot, s, s, s, c.r, c.g, c.b, p.rot * 0.7);
      }
    }
    // flashes (glow sprites)
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i]; f.life -= dt;
      if (f.life <= 0) { this.flashes[i] = this.flashes[this.flashes.length - 1]; this.flashes.pop(); continue; }
      const k = f.life / f.max, s = f.s * (1.5 - 0.4 * k); c.setHex(f.c);
      this.glowPool.push(f.x, f.y, f.z, 0, s, s, s, c.r, c.g, c.b); this.glowPool.setExtra(-1, k * k);
    }
    const G = this.glows;
    for (let i = 0; i < G.length; i += 6) { c.setHex(G[i + 4]); this.glowPool.push(G[i], G[i + 1], G[i + 2], 0, G[i + 3], G[i + 3], G[i + 3], c.r, c.g, c.b); this.glowPool.setExtra(-1, G[i + 5]); }
    G.length = 0;
    this.lightPool.begin();
    const L = this.groundGlows;
    for (let i = 0; i < L.length; i += 6) { c.setHex(L[i + 4]); this.lightPool.push(L[i], L[i + 1], L[i + 2], 0, L[i + 3], 1, L[i + 3], c.r, c.g, c.b); this.lightPool.setExtra(-1, L[i + 5]); }
    L.length = 0; this.lightPool.end();
    this.partPool.end(); this.glowPool.end(); this.smokePool.end();
    // decals
    this.decalPool.begin();
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i]; d.life -= dt; d.age += dt;
      if (d.life <= 0) { this.decals.splice(i, 1); continue; }
      const fade = Math.min(1, d.life / 4), g = d.grow ? 1 - Math.pow(1 - Math.min(1, d.age / d.grow), 3) : 1, s = d.s * (0.25 + 0.75 * g);
      c.setHex(d.c);
      this.decalPool.push(d.x, d.y, d.z, d.ry, s * d.sx, 1, s, c.r, c.g, c.b);
      this.decalPool.setExtra(d.v, d.a * fade);
    }
    this.decalPool.end();
    // beams
    this.beamPool.begin();
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i]; b.life -= dt;
      if (b.life <= 0) { this.beams[i] = this.beams[this.beams.length - 1]; this.beams.pop(); continue; }
      const k = b.life / b.max, dx = b.x1 - b.x0, dy = b.y1 - b.y0, dz = b.z1 - b.z0, L = Math.hypot(dx, dy, dz);
      c.setHex(b.c);
      this.beamPool.push(b.x0, b.y0, b.z0, Math.atan2(dx, dz), b.w * (0.4 + 0.6 * k), b.w * (0.4 + 0.6 * k), L, c.r * k, c.g * k, c.b * k, -Math.atan2(dy, Math.hypot(dx, dz)));
    }
    this.beamPool.end();
    // rings
    this.ringPool.begin(); this.fillPool.begin();
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.life -= dt;
      if (r.life <= 0 || r.dead) { this.rings[i] = this.rings[this.rings.length - 1]; this.rings.pop(); continue; }
      if (r.follow) { r.x = r.follow.x; r.z = r.follow.z; }
      const k = r.life / r.max; c.setHex(r.c);
      const rr = r.grow ? r.r * (1.1 - k) : r.r;
      const pulse = r.grow ? k : 0.6 + 0.4 * Math.sin(r.life * 20);
      this.ringPool.push(r.x, r.y, r.z, 0, rr, 1, rr, c.r * pulse, c.g * pulse, c.b * pulse);
      if (r.fill) { const fk = 1 - k; this.fillPool.push(r.x, r.y - 0.01, r.z, 0, rr * fk, 1, rr * fk, c.r * 0.4, c.g * 0.4, c.b * 0.4); }
    }
    this.ringPool.end(); this.fillPool.end();
    // soft contact shadows
    this.shadowPool.begin();
    const S = this.shadows;
    for (let i = 0; i < S.length; i += 4) { const s = S[i + 3] * 3.2; this.shadowPool.push(S[i], S[i + 1] + 0.04, S[i + 2], 0, s, 1, s); this.shadowPool.setExtra(-1, 1); }
    this.shadowPool.end();
    S.length = 0;
    for (const l of this.lights) { if (l._t > 0) { l._t -= dt; l.intensity = l._max * Math.max(0, l._t / l._d); } else l.intensity = 0; }
  }
  clear() { this.gibs.length = 0; this.glows.length = 0; this.groundGlows.length = 0; this.parts.length = 0; this.decals.length = 0; this.beams.length = 0; this.flashes.length = 0; this.rings.length = 0; }
}
