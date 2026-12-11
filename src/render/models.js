// Procedural low-poly models for creatures, player, weapons and pickups.
// All models face +Z, feet at y=0. Creature parts carry limb tags (see geo.js)
// so instanced enemies animate in the vertex shader.
import * as THREE from 'three';
import { GeoBuilder } from './geo.js';
import { TEX, patchSurface } from './textures.js';

// Surface layer for a creature / gear colour that has no explicit tex: greys are metal gear,
// pale bone/teeth stay flat, saturated reds are raw flesh, dark browns are leather, else skin.
function hsl(hex) {
  const r = ((hex >> 16) & 255) / 255, g = ((hex >> 8) & 255) / 255, b = (hex & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0; if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, sat, l];
}
function creatureTex(hex) {
  const [h, sat, l] = hsl(hex);
  if (l > 0.68) return TEX.flat;
  if (sat < 0.12) return TEX.gear;
  if ((h < 14 || h > 340) && sat > 0.3) return TEX.flesh;
  if (h >= 14 && h <= 45 && l < 0.22) return TEX.leather;
  return -1;
}
function weaponTex(hex) {
  const [h, sat, l] = hsl(hex);
  if (h >= 15 && h <= 45 && sat > 0.2 && l < 0.45) return TEX.wood;
  return sat > 0.45 && l > 0.3 ? TEX.grime : TEX.gear; // painted parts get grime
}

const LEG_L = 1, LEG_R = 2, ARM_L = 3, ARM_R = 4, SWAY = 5, HEAD = 6, SPIN = 7, WING = 8;
const eye = 0xffe060, eyeRed = 0xff3020, eyeGreen = 0x9aff40, eyeCyan = 0x60ffff;

const _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _eu = new THREE.Euler();
// Capsule segment from point a to point b with radius r.
function seg(g, a, b, r, color, o = {}) {
  _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const L = _d.length(); _d.normalize();
  _q.setFromUnitVectors(_up, _d); _eu.setFromQuaternion(_q, 'XYZ');
  g.add(o.tpl || 'capsule', { x: a[0], y: a[1], z: a[2], sx: r * 2, sy: (o.tpl ? L : L / 2), sz: r * 2 * (o.flat || 1), rx: _eu.x, ry: _eu.y, rz: _eu.z, parent: o.parent, limb: o.limb, px: o.pv?.[0], py: o.pv?.[1], pz: o.pv?.[2], tex: o.tex }, color, o.jitter || 0, o.emissive || 0);
}
function hunchMatrix(hipY, angle) {
  return new THREE.Matrix4().makeTranslation(0, hipY, 0).multiply(new THREE.Matrix4().makeRotationX(angle)).multiply(new THREE.Matrix4().makeTranslation(0, -hipY, 0));
}
function eyes(g, y, z, sep, size, color, parent, limb, pv) {
  for (const s of [-1, 1]) g.add('sphere', { x: s * sep, y, z, s: size, parent, limb, px: pv?.[0], py: pv?.[1], pz: pv?.[2] }, color, 0, 2.2);
}

function shadeHex(hex, k) { return ((Math.min(255, ((hex >> 16) & 255) * k) << 16) | (Math.min(255, ((hex >> 8) & 255) * k) << 8) | Math.min(255, (hex & 255) * k)) >>> 0; }

// Detailed humanoid. Returns anchor info for attaching weapons/gear.
function humanoid(g, o) {
  const { skin = 0x8a7a6a, cloth = 0x4a4038, pants = 0x3a3430, boots = 0x2a221c, h = 1, w = 1, hunch = 0, head = skin, eyeCol = null, armLen = 1, headScale = 1, belly = 0 } = o;
  const hipY = 0.86 * h, shY = 1.42 * h;
  const CL = TEX.cloth, SK = TEX.skin, HD = head === skin ? SK : undefined;
  // legs (tagged: swing from the hip)
  for (const s of [-1, 1]) {
    const limb = s < 0 ? LEG_L : LEG_R, pv = [s * 0.13 * w, hipY, 0];
    const hip = [s * 0.13 * w, hipY, 0], knee = [s * 0.14 * w, 0.46 * h, 0.04], ankle = [s * 0.14 * w, 0.1 * h, 0];
    seg(g, hip, knee, 0.105 * w, pants, { limb, pv, tex: CL });
    seg(g, knee, ankle, 0.085 * w, pants, { limb, pv, tex: CL });
    g.add('boxb', { x: s * 0.14 * w, y: 0, z: 0.05, sx: 0.18 * w, sy: 0.14 * h, sz: 0.3, limb, px: pv[0], py: pv[1], pz: pv[2], tex: TEX.leather }, boots);
  }
  const P = hunch ? hunchMatrix(hipY, hunch * 0.55) : undefined;
  // pelvis + torso
  g.add('taperUp', { y: hipY - 0.12 * h, sx: 0.38 * w, sy: 0.22 * h, sz: 0.26 * w, parent: P, tex: CL }, pants);
  g.add('taper', { y: hipY + 0.05 * h, sx: (0.5 + belly) * w, sy: (shY - hipY) * 1.02, sz: (0.3 + belly) * w, parent: P, tex: CL }, cloth, 0.05);
  g.add('box', { y: hipY + 0.06 * h, sx: 0.4 * w, sy: 0.06, sz: 0.3 * w, parent: P, tex: TEX.leather }, 0x2a2218); // belt
  // neck & head (nods)
  const hy = shY + 0.2 * h * headScale, hp = [0, shY, 0];
  g.add('cyl8', { y: shY - 0.04, sx: 0.13, sy: 0.12, sz: 0.13, parent: P, limb: HEAD, px: 0, py: shY, pz: 0, tex: SK }, skin);
  g.add('sphere12', { y: hy, z: 0.02, sx: 0.29 * headScale, sy: 0.33 * headScale, sz: 0.31 * headScale, parent: P, limb: HEAD, px: hp[0], py: hp[1], pz: hp[2], tex: HD }, head);
  g.add('box', { y: hy - 0.12 * headScale, z: 0.08 * headScale, sx: 0.18 * headScale, sy: 0.08, sz: 0.16 * headScale, parent: P, limb: HEAD, px: hp[0], py: hp[1], pz: hp[2], tex: HD }, head); // jaw
  if (eyeCol) eyes(g, hy + 0.03 * headScale, 0.15 * headScale, 0.07 * headScale, 0.06 * headScale, eyeCol, P, HEAD, hp);
  // arms (tagged: swing from the shoulder, raise on attack)
  const arm = {};
  for (const s of [-1, 1]) {
    const limb = s < 0 ? ARM_L : ARM_R, sh = [s * 0.31 * w, shY - 0.05 * h, 0], pv = sh;
    const el = [s * 0.36 * w, shY - 0.33 * h * armLen, 0.06], wr = [s * 0.33 * w, shY - 0.6 * h * armLen, 0.14];
    g.add('sphere', { x: sh[0], y: sh[1], z: 0, s: 0.2 * w, parent: P, limb, px: pv[0], py: pv[1], pz: pv[2], tex: CL }, cloth); // shoulder
    seg(g, sh, el, 0.075 * w, cloth, { limb, pv, parent: P, tex: CL });
    seg(g, el, wr, 0.065 * w, skin, { limb, pv, parent: P, tex: SK });
    g.add('sphere', { x: wr[0], y: wr[1] - 0.04, z: wr[2] + 0.02, s: 0.13 * w, parent: P, limb, px: pv[0], py: pv[1], pz: pv[2], tex: SK }, skin);
    arm[s] = { wr, limb, pv, P };
  }
  return { hipY, shY, hy, P, arm, hp };
}
// put something in the right hand (moves with the arm)
function inHand(g, H, tpl, t, color, emissive) {
  const a = H.arm[1];
  g.add(tpl, { ...t, x: a.wr[0] + (t.x || 0), y: a.wr[1] + (t.y || 0), z: a.wr[2] + (t.z || 0), parent: a.P, limb: a.limb, px: a.pv[0], py: a.pv[1], pz: a.pv[2] }, color, 0, emissive || 0);
}
function gunInHand(g, H, len, color = 0x2a2a2a) {
  inHand(g, H, 'box', { z: len * 0.35, y: 0.02, sx: 0.08, sy: 0.12, sz: len }, color);
  inHand(g, H, 'cyl8', { z: len * 0.85, y: 0.05, sx: 0.05, sy: len * 0.35, sz: 0.05, rx: Math.PI / 2 }, 0x1a1a1a);
  inHand(g, H, 'box', { z: 0.05, y: -0.1, sx: 0.06, sy: 0.16, sz: 0.08 }, 0x3a2a1a);
}

// Quadruped body
function quad(g, o) {
  const { L = 1, H = 0.6, R = 0.25, col = 0x7a5a4a, belly = col, legCol = 0x4a3a30, legR = 0.06, headR = 0.18, neck = 0.25, snout = 0.2, ears = true, tail = 0.5, tailCol = col, eyeCol = eyeRed, spine = 0 } = o;
  const by = H + R * 0.2, FU = TEX.fur;
  seg(g, [0, by, -L / 2], [0, by + 0.04, L / 2], R, col, { jitter: 0.04, tex: FU }); // body (horizontal capsule)
  g.add('blob', { y: by - R * 0.35, sx: R * 1.6, sy: R * 1.1, sz: L * 0.8, tex: FU }, belly);
  // head & neck (nods)
  const hz = L / 2 + neck * 0.7, hy = by + neck * 0.6, hp = [0, by, L / 2];
  seg(g, [0, by + 0.05, L / 2 - 0.05], [0, hy, hz], R * 0.55, col, { limb: HEAD, pv: hp, tex: FU });
  g.add('blob', { y: hy, z: hz, sx: headR * 2, sy: headR * 1.7, sz: headR * 2.2, limb: HEAD, px: hp[0], py: hp[1], pz: hp[2], tex: FU }, col);
  g.add('cone8', { y: hy - 0.02, z: hz + headR * 0.6, sx: headR * 1.1, sy: snout + headR, sz: headR * 0.9, rx: Math.PI / 2, limb: HEAD, px: hp[0], py: hp[1], pz: hp[2], tex: TEX.skin }, belly);
  if (ears) for (const s of [-1, 1]) g.add('cone4', { x: s * headR * 0.6, y: hy + headR * 0.6, z: hz - headR * 0.2, sx: headR * 0.5, sy: headR * 1.1, sz: headR * 0.3, rz: -s * 0.3, limb: HEAD, px: hp[0], py: hp[1], pz: hp[2], tex: TEX.skin }, col);
  eyes(g, hy + headR * 0.25, hz + headR * 0.75, headR * 0.45, headR * 0.35, eyeCol, undefined, HEAD, hp);
  // spine ridge
  for (let i = 0; i < spine; i++) g.add('cone4', { y: by + R * 0.8, z: -L / 2 + (i + 0.5) * (L / spine), sx: 0.08, sy: 0.22, sz: 0.08, rx: -0.4 }, 0xd8d0b8);
  // legs: front-left & back-right share a phase
  for (const [sx, sz, limb] of [[-1, 1, LEG_L], [1, 1, LEG_R], [-1, -1, LEG_R], [1, -1, LEG_L]]) {
    const top = [sx * R * 0.7, by - R * 0.3, sz * L * 0.38], knee = [sx * R * 0.75, H * 0.45, sz * L * 0.38 + (sz > 0 ? 0.04 : -0.08)], foot = [sx * R * 0.72, 0.04, sz * L * 0.38];
    seg(g, top, knee, legR * 1.3, col, { limb, pv: top, tex: FU });
    seg(g, knee, foot, legR, legCol, { limb, pv: top, tex: FU });
  }
  // tail sways
  if (tail) {
    const t0 = [0, by + 0.05, -L / 2 - R * 0.6];
    seg(g, t0, [0, by + 0.15, -L / 2 - R * 0.6 - tail], R * 0.2, tailCol, { limb: SWAY, pv: t0, tex: tailCol === col ? FU : TEX.skin });
  }
  return { by, hy, hz, hp };
}

// Insect with 6 legs
function insect(g, o) {
  const { L = 1, H = 0.35, col = 0x4a2a1a, legCol = 0x2a1a10, head = 0x3a2010, eyeCol = eyeRed } = o;
  const CH = TEX.chitin;
  g.add('ico2', { y: H, z: -L * 0.15, sx: L * 0.7, sy: H * 0.9, sz: L * 1.0, tex: CH }, col);
  g.add('ico1', { y: H, z: L * 0.38, sx: L * 0.42, sy: H * 0.7, sz: L * 0.35, tex: CH }, head);
  eyes(g, H + 0.05, L * 0.52, L * 0.12, 0.07, eyeCol);
  for (const s of [-1, 1]) {
    seg(g, [s * 0.06, H + 0.05, L * 0.5], [s * 0.3, H + 0.3, L * 1.05], 0.015, legCol, { limb: HEAD, pv: [0, H, L * 0.4] }); // antennae
    [-1, 0, 1].forEach((i, k) => {
      const limb = (k + (s > 0 ? 1 : 0)) % 2 ? LEG_L : LEG_R, top = [s * L * 0.25, H, i * L * 0.28];
      const knee = [s * L * 0.62, H + 0.15, i * L * 0.32], foot = [s * L * 0.82, 0.02, i * L * 0.4];
      seg(g, top, knee, 0.035, legCol, { limb, pv: top, tex: CH }); seg(g, knee, foot, 0.028, legCol, { limb, pv: top, tex: CH });
    });
  }
}

export const ENEMY_MODELS = {
  // ---------------- Mutants ----------------
  radrat(g, p) {
    quad(g, { L: 0.65, H: 0.16, R: 0.17, col: p.a ?? 0x6a5a50, belly: p.b ?? 0x8a6a5a, legCol: 0x3a3030, legR: 0.03, headR: 0.12, neck: 0.12, snout: 0.16, tail: 0.6, tailCol: 0xb08a80 });
    for (const s of [-1, 1]) g.add('box', { x: s * 0.04, y: 0.2, z: 0.62, sx: 0.02, sy: 0.05, sz: 0.02 }, 0xe8e0c8); // teeth
    for (let i = 0; i < 3; i++) g.add('sphere', { x: (i - 1) * 0.08, y: 0.36, z: -0.1 + i * 0.1, s: 0.09 }, 0xa04a40); // sores
  },
  dog(g, p) {
    const r = quad(g, { L: 1.0, H: 0.52, R: 0.22, col: p.a ?? 0x7a5a4a, belly: p.b ?? 0x8a6a5a, legCol: 0x4a3a30, legR: 0.05, headR: 0.17, neck: 0.32, snout: 0.22, tail: 0.4, spine: 4 });
    g.add('box', { y: r.by + 0.12, z: -0.05, sx: 0.34, sy: 0.1, sz: 0.5 }, 0xa04a40); // exposed flesh
    for (let i = 0; i < 4; i++) g.add('box', { x: (i % 2 ? 1 : -1) * 0.16, y: r.by + 0.05, z: -0.3 + i * 0.15, sx: 0.04, sy: 0.12, sz: 0.04 }, 0xd8d0b8); // ribs
  },
  bloater(g, p) {
    g.add('ico2', { y: 1.0, sx: 1.45, sy: 1.35, sz: 1.35 }, p.a ?? 0x8a9a50, 0.06);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, b = (i % 3) * 0.6 - 0.3; g.add('sphere12', { x: Math.sin(a) * 0.6, y: 1.0 + b, z: Math.cos(a) * 0.55, s: 0.22 + (i % 3) * 0.08 }, 0xc8d860, 0, 1.5); }
    g.add('blob', { y: 1.65, z: 0.35, sx: 0.32, sy: 0.3, sz: 0.3, limb: HEAD, px: 0, py: 1.5, pz: 0.3 }, 0x6a7040);
    eyes(g, 1.7, 0.5, 0.08, 0.06, eyeGreen, undefined, HEAD, [0, 1.5, 0.3]);
    for (const s of [-1, 1]) { const top = [s * 0.35, 0.5, 0]; seg(g, top, [s * 0.38, 0.03, 0.05], 0.1, 0x5a5a30, { limb: s < 0 ? LEG_L : LEG_R, pv: top }); }
    for (const s of [-1, 1]) { const sh = [s * 0.62, 1.2, 0.1]; seg(g, sh, [s * 0.75, 0.6, 0.35], 0.07, 0x7a8a48, { limb: s < 0 ? ARM_L : ARM_R, pv: sh }); }
  },
  roach(g, p) { insect(g, { L: 1.0, H: 0.3, col: p.a ?? 0x4a2a1a }); g.add('blob', { y: 0.42, z: -0.2, sx: 0.62, sy: 0.12, sz: 0.85 }, 0x5a3a22); },
  spitter(g, p) {
    const H = humanoid(g, { skin: p.a ?? 0x7a8a5a, cloth: 0x5a6a3a, pants: 0x4a4a30, hunch: 0.7, eyeCol: eyeGreen, headScale: 1.1 });
    g.add('blob', { y: 1.38, z: -0.25, sx: 0.75, sy: 0.75, sz: 0.65, parent: H.P }, 0xb0d040, 0, 1.4); // acid sac
    for (let i = 0; i < 4; i++) g.add('sphere', { x: Math.sin(i * 1.6) * 0.3, y: 1.4 + Math.cos(i * 2) * 0.2, z: -0.5, s: 0.12, parent: H.P }, 0xe0ff70, 0, 1.6);
  },
  brute(g, p) {
    const H = humanoid(g, { skin: p.a ?? 0x8a6a5a, cloth: p.b ?? 0x8a6a5a, pants: 0x4a3a30, h: 1.5, w: 1.8, hunch: 0.5, eyeCol: eyeRed, armLen: 1.25, belly: 0.08, headScale: 0.85 });
    for (const s of [-1, 1]) { const a = H.arm[s]; g.add('ico2', { x: a.wr[0], y: a.wr[1] - 0.1, z: a.wr[2], s: 0.42, parent: a.P, limb: a.limb, px: a.pv[0], py: a.pv[1], pz: a.pv[2] }, 0x7a5a4a); }
    for (let i = 0; i < 5; i++) g.add('cone6', { x: (i - 2) * 0.2, y: 2.05, z: -0.15, sx: 0.12, sy: 0.4, sz: 0.12, rx: -0.3, parent: H.P }, 0xd8d0b8);
    for (let i = 0; i < 6; i++) g.add('sphere12', { x: Math.sin(i) * 0.35, y: 1.6 + (i % 3) * 0.15, z: -0.3, s: 0.2, parent: H.P }, 0xa05a4a);
  },
  mantis(g, p) {
    const c = p.a ?? 0x4a7a3a, by = 0.95;
    seg(g, [0, by, -0.7], [0, by + 0.1, 0.1], 0.2, c);
    seg(g, [0, by + 0.1, 0.1], [0, by + 0.55, 0.45], 0.13, 0x5a8a4a, { limb: HEAD, pv: [0, by, 0.1] });
    g.add('cone8', { y: by + 0.6, z: 0.58, sx: 0.35, sy: 0.35, sz: 0.25, rx: Math.PI / 2 + 0.4, limb: HEAD, px: 0, py: by, pz: 0.1 }, 0x6a9a5a);
    eyes(g, by + 0.68, 0.6, 0.13, 0.12, eyeRed, undefined, HEAD, [0, by, 0.1]);
    for (const s of [-1, 1]) { // scythe arms
      const sh = [s * 0.15, by + 0.4, 0.3], el = [s * 0.25, by + 0.7, 0.75], tip = [s * 0.25, by + 0.1, 1.0], limb = s < 0 ? ARM_L : ARM_R;
      seg(g, sh, el, 0.05, 0x6a9a4a, { limb, pv: sh }); seg(g, el, tip, 0.04, 0xd8e0a0, { limb, pv: sh });
    }
    for (const [sx, sz, limb] of [[-1, 0.05, LEG_L], [1, 0.05, LEG_R], [-1, -0.45, LEG_R], [1, -0.45, LEG_L]]) {
      const top = [sx * 0.12, by, sz], knee = [sx * 0.5, by + 0.35, sz + 0.1], foot = [sx * 0.6, 0.02, sz + 0.05];
      seg(g, top, knee, 0.04, 0x3a5a2a, { limb, pv: top }); seg(g, knee, foot, 0.035, 0x3a5a2a, { limb, pv: top });
    }
    for (const s of [-1, 1]) g.add('box', { x: s * 0.2, y: by + 0.22, z: -0.4, sx: 0.3, sy: 0.02, sz: 0.75, rz: s * 0.2, ry: s * 0.15, limb: WING, px: s * 0.06, py: by + 0.2, pz: -0.3 }, 0x5a6a4a);
  },
  worm(g, p) {
    const c = p.a ?? 0x8a6a5a;
    for (let i = 0; i < 6; i++) {
      const r = 1.15 - i * 0.12, z = -i * 0.5, pv = [0, 0, z + 0.25];
      g.add('cyl12', { y: -0.1, z, sx: r, sy: 1.7 - i * 0.24, sz: r, limb: i ? SWAY : 0, px: pv[0], py: pv[1], pz: pv[2] }, i % 2 ? c : 0x7a5a4a, 0.04);
      g.add('torus', { y: 0.9 - i * 0.15, z, sx: r * 1.25, sy: r * 1.25, sz: 1, rx: Math.PI / 2, limb: i ? SWAY : 0, px: pv[0], py: pv[1], pz: pv[2] }, 0x5a3a30);
    }
    g.add('cyl12', { y: 1.58, sx: 1.0, sy: 0.15, sz: 1.0 }, 0x3a1010);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; g.add('cone4', { x: Math.sin(a) * 0.42, y: 1.6, z: Math.cos(a) * 0.42, sx: 0.09, sy: 0.38, sz: 0.09, rx: Math.cos(a) * 0.4, rz: -Math.sin(a) * 0.4 }, 0xe8e0d0); }
  },
  // ---------------- Raiders ----------------
  // ---------------- Added roster ----------------
  crawler(g, p) { // legless ghoul dragging itself on its arms, entrails trailing
    const sk = p.a ?? 0x8a8a6a, T = TEX.skin;
    seg(g, [0, 0.32, -0.35], [0, 0.42, 0.25], 0.2, sk, { tex: T }); // torso, low and long
    g.add('blob', { y: 0.38, z: -0.1, sx: 0.44, sy: 0.28, sz: 0.5, tex: T }, shadeHex(sk, 0.85));
    for (let i = 0; i < 4; i++) g.add('box', { x: (i % 2 ? 0.12 : -0.12), y: 0.5, z: -0.2 + i * 0.1, sx: 0.04, sy: 0.04, sz: 0.12 }, 0xd8d0b8); // ribs
    const hp = [0, 0.45, 0.3];
    g.add('sphere12', { y: 0.5, z: 0.45, sx: 0.28, sy: 0.27, sz: 0.3, limb: HEAD, px: hp[0], py: hp[1], pz: hp[2], tex: T }, sk);
    g.add('box', { y: 0.4, z: 0.56, sx: 0.16, sy: 0.07, sz: 0.1, limb: HEAD, px: hp[0], py: hp[1], pz: hp[2] }, 0x3a1a14); // gaping jaw
    eyes(g, 0.55, 0.58, 0.06, 0.05, eyeGreen, undefined, HEAD, hp);
    for (const s2 of [-1, 1]) { // long arms reaching forward, swinging like legs
      const limb = s2 < 0 ? LEG_L : LEG_R, sh = [s2 * 0.22, 0.45, 0.22], el = [s2 * 0.38, 0.32, 0.5], hd = [s2 * 0.32, 0.03, 0.72];
      seg(g, sh, el, 0.06, sk, { limb, pv: sh, tex: T }); seg(g, el, hd, 0.05, sk, { limb, pv: sh, tex: T });
      g.add('cone4', { x: hd[0], y: 0.02, z: hd[2] + 0.06, sx: 0.12, sy: 0.14, sz: 0.06, rx: Math.PI / 2, limb, px: sh[0], py: sh[1], pz: sh[2] }, 0x2a2a1a); // claws
    }
    for (let i = 0; i < 3; i++) seg(g, [(i - 1) * 0.08, 0.3, -0.5], [(i - 1) * 0.15, 0.04, -0.95 - i * 0.1], 0.04, 0x8a2a22, { limb: SWAY, pv: [0, 0.3, -0.5], tex: TEX.flesh }); // entrails
  },
  wasp(g, p) { // irradiated wasp: striped glowing abdomen, four buzzing wings, stinger
    const c = p.a ?? 0x5a4a1a, CH = TEX.chitin;
    g.add('ico2', { y: 0.0, z: 0.05, sx: 0.26, sy: 0.24, sz: 0.3, tex: CH }, 0x3a2a12); // thorax
    g.add('sphere12', { y: 0.02, z: 0.28, s: 0.2, tex: CH }, 0x2a2010); // head
    eyes(g, 0.06, 0.36, 0.07, 0.08, eyeRed);
    for (let i = 0; i < 4; i++) g.add('sphere12', { y: -0.04 - i * 0.03, z: -0.18 - i * 0.13, sx: 0.3 - i * 0.04, sy: 0.26 - i * 0.03, sz: 0.18, tex: CH }, i % 2 ? 0x1a1a10 : c);
    g.add('sphere', { y: -0.1, z: -0.52, s: 0.12 }, 0x9aff40, 0, 1.6); // glowing sac
    g.add('cone6', { y: -0.13, z: -0.6, sx: 0.05, sy: 0.22, sz: 0.05, rx: -Math.PI / 2 - 0.3 }, 0x1a1a1a); // stinger
    for (const s2 of [-1, 1]) for (const k of [0, 1]) g.add('box', { x: s2 * (0.32 + k * 0.02), y: 0.14, z: 0.06 - k * 0.16, sx: 0.5, sy: 0.01, sz: 0.2 - k * 0.04, rz: s2 * 0.2, limb: WING, px: s2 * 0.08, py: 0.12, pz: 0 }, 0xc8d0c0);
    for (const s2 of [-1, 1]) for (let k = 0; k < 3; k++) seg(g, [s2 * 0.1, -0.08, 0.1 - k * 0.1], [s2 * 0.2, -0.32, 0.12 - k * 0.12], 0.012, 0x1a1a10, { tpl: 'cyl6' });
  },
  pyro(g, p) { // flamethrower raider: fire suit, gas mask, twin fuel tanks
    const H = humanoid(g, { skin: 0x9a7a62, cloth: p.a ?? 0x8a5a2a, pants: 0x4a3a2a, head: 0x3a3a3a, w: 1.05 });
    g.add('sphere12', { y: H.hy, z: 0.12, sx: 0.26, sy: 0.24, sz: 0.2, parent: H.P, limb: HEAD, px: 0, py: H.shY, pz: 0, tex: TEX.leather }, 0x2a2a2a);
    for (const s2 of [-1, 1]) g.add('cyl12', { x: s2 * 0.07, y: H.hy + 0.03, z: 0.2, sx: 0.09, sy: 0.03, sz: 0.09, rx: Math.PI / 2, parent: H.P, limb: HEAD, px: 0, py: H.shY, pz: 0 }, 0xff9030, 0, 1.6);
    for (const s2 of [-1, 1]) { g.add('cyl12', { x: s2 * 0.13, y: H.hipY - 0.05, z: -0.3, sx: 0.2, sy: 0.62, sz: 0.2, parent: H.P, tex: TEX.gear }, 0xa83020); g.add('sphere12', { x: s2 * 0.13, y: H.hipY + 0.57, z: -0.3, s: 0.2, parent: H.P, tex: TEX.gear }, 0xa83020); }
    seg(g, [0.13, H.hipY, -0.25], [0.3, H.hipY - 0.1, 0.1], 0.03, 0x1a1a1a, { tpl: 'cyl6', parent: H.P }); // hose
    inHand(g, H, 'cyl12', { z: 0.3, sx: 0.1, sy: 0.7, sz: 0.1, rx: Math.PI / 2 }, 0x4a4a4a);
    inHand(g, H, 'cyl8', { z: 0.68, sx: 0.14, sy: 0.08, sz: 0.14, rx: Math.PI / 2 }, 0x2a2a2a);
    inHand(g, H, 'sphere', { z: 0.74, s: 0.08 }, 0x60a0ff, 2);
  },
  juggernaut(g, p) { // armoured heavy with a minigun and an ammo pack
    const H = humanoid(g, { skin: 0x8a6a52, cloth: p.a ?? 0x3a3e34, pants: 0x2a2c26, head: 0x2a2c2a, w: 1.45, h: 1.12, eyeCol: eyeRed });
    const GE = TEX.gear;
    g.add('boxb', { y: H.hipY + 0.05, z: 0.04, sx: 0.78, sy: 0.62, sz: 0.5, parent: H.P, tex: GE }, 0x4a4e44); // chest plate
    g.add('box', { y: H.hipY + 0.4, z: 0.27, sx: 0.5, sy: 0.05, sz: 0.04, parent: H.P, tex: GE }, 0x5a5e54);
    for (const s2 of [-1, 1]) g.add('sphere12', { x: s2 * 0.5, y: H.shY + 0.05, sx: 0.44, sy: 0.28, sz: 0.42, parent: H.P, limb: s2 < 0 ? ARM_L : ARM_R, px: s2 * 0.45, py: H.shY, pz: 0, tex: GE }, 0x4a4e44); // pauldrons
    g.add('sphere12', { y: H.hy + 0.03, sx: 0.4, sy: 0.4, sz: 0.42, parent: H.P, limb: HEAD, px: 0, py: H.shY, pz: 0, tex: GE }, 0x2e302c); // helmet
    g.add('box', { y: H.hy, z: 0.19, sx: 0.3, sy: 0.07, sz: 0.04, parent: H.P, limb: HEAD, px: 0, py: H.shY, pz: 0 }, 0xff4020, 0, 1.6); // visor slit
    g.add('boxb', { y: H.hipY, z: -0.4, sx: 0.55, sy: 0.6, sz: 0.3, parent: H.P, tex: GE }, 0x3a3a34); // ammo pack
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; inHand(g, H, 'cyl6', { x: Math.sin(a) * 0.06, y: Math.cos(a) * 0.06, z: 0.55, sx: 0.04, sy: 0.75, sz: 0.04, rx: Math.PI / 2 }, 0x2a2a2a); }
    inHand(g, H, 'cyl12', { z: 0.15, sx: 0.24, sy: 0.32, sz: 0.24, rx: Math.PI / 2 }, 0x4a4a4a);
    seg(g, [0.2, H.hipY + 0.1, -0.3], [0.35, H.hipY - 0.05, 0.25], 0.035, 0xb08a30, { tpl: 'cyl6', parent: H.P }); // ammo belt
  },
  shrieker(g, p) { // gaunt screaming mutant: long limbs, split jaw with a glowing throat
    const sk = p.a ?? 0xb8a898;
    const H = humanoid(g, { skin: sk, cloth: shadeHex(sk, 0.8), pants: shadeHex(sk, 0.7), boots: 0x3a2a22, head: sk, h: 1.2, w: 0.8, hunch: 0.5, armLen: 1.35, headScale: 0.9 });
    const hd = { parent: H.P, limb: HEAD, px: 0, py: H.shY, pz: 0 };
    g.add('cone8', { y: H.hy + 0.08, z: -0.04, sx: 0.26, sy: 0.44, sz: 0.3, rx: -0.6, ...hd, tex: TEX.skin }, sk); // elongated skull
    g.add('box', { y: H.hy - 0.12, z: 0.13, sx: 0.2, sy: 0.22, sz: 0.06, rx: 0.4, ...hd }, 0x2a0a0a); // gaping mouth
    g.add('sphere', { y: H.hy - 0.1, z: 0.1, s: 0.11, ...hd }, 0xff6040, 0, 1.8); // glowing throat
    eyes(g, H.hy + 0.05, 0.13, 0.07, 0.04, 0xffffff, H.P, HEAD, [0, H.shY, 0]);
    for (let i = 0; i < 5; i++) g.add('cone4', { y: H.shY + 0.05 - i * 0.12, z: -0.16, sx: 0.06, sy: 0.18, sz: 0.06, rx: -0.9, parent: H.P }, 0xd8d0b8); // spine spikes
  },
  mortar(g, p) { // four-legged mortar platform with a tilted tube and a targeting eye
    const c = p.a ?? 0x5a5e5a, GE = TEX.gear;
    g.add('boxb', { y: 0.55, sx: 0.9, sy: 0.4, sz: 1.0, tex: GE }, c);
    g.add('box', { y: 0.97, sx: 0.7, sy: 0.06, sz: 0.8, tex: GE }, shadeHex(c, 0.8));
    g.add('cyl12', { y: 0.95, z: -0.05, sx: 0.36, sy: 0.9, sz: 0.36, rx: -0.55, tex: GE }, 0x3a3a3a); // tube
    g.add('cyl12', { y: 1.65, z: -0.48, sx: 0.42, sy: 0.08, sz: 0.42, rx: -0.55 }, 0x2a2a2a);
    g.add('box', { y: 0.7, z: 0.52, sx: 0.34, sy: 0.16, sz: 0.08 }, 0x2a2a2a);
    g.add('sphere12', { y: 0.7, z: 0.56, s: 0.12 }, eyeRed, 0, 2);
    g.add('box', { x: 0.36, y: 1.25, z: -0.3, sx: 0.03, sy: 0.6, sz: 0.03 }, 0x2a2a2a); // antenna
    for (const [sx, sz, limb] of [[-1, 1, LEG_L], [1, 1, LEG_R], [-1, -1, LEG_R], [1, -1, LEG_L]]) {
      const top = [sx * 0.42, 0.55, sz * 0.4], knee = [sx * 0.75, 0.5, sz * 0.6], foot = [sx * 0.8, 0.02, sz * 0.7];
      seg(g, top, knee, 0.06, 0x3a3a3a, { tpl: 'cyl8', limb, pv: top, tex: GE }); seg(g, knee, foot, 0.05, 0x4a4a4a, { tpl: 'cyl8', limb, pv: top, tex: GE });
    }
  },
  scav(g, p) {
    const H = humanoid(g, { skin: 0x9a7a62, cloth: p.a ?? 0x5a4a3a, pants: 0x3a3a3a, head: 0x6a5a4a, eyeCol: 0x202020 });
    g.add('hemi', { y: H.hy + 0.05, sx: 0.36, sy: 0.3, sz: 0.36, parent: H.P, limb: HEAD, px: 0, py: H.shY, pz: 0 }, 0x5a4a32); // hood
    g.add('box', { y: H.hy - 0.06, z: 0.15, sx: 0.26, sy: 0.12, sz: 0.06, parent: H.P, limb: HEAD, px: 0, py: H.shY, pz: 0 }, 0x6a5a4a); // scarf
    inHand(g, H, 'cyl8', { z: 0.4, sx: 0.07, sy: 0.9, sz: 0.07, rx: Math.PI / 2 - 0.4 }, 0x6a6a6a); // pipe
  },
  gunner(g, p) {
    const H = humanoid(g, { skin: 0x9a7a62, cloth: p.a ?? 0x6a3a2a, pants: 0x2a2a2a, head: 0x3a3a3a, eyeCol: eyeRed });
    for (let i = 0; i < 4; i++) g.add('cone4', { y: H.hy + 0.15 + i * 0.02, z: -0.1 + i * 0.08, sx: 0.06, sy: 0.3, sz: 0.06, rx: -0.3, parent: H.P, limb: HEAD, px: 0, py: H.shY, pz: 0 }, 0xc0604a); // mohawk
    g.add('box', { y: H.shY - 0.1, sx: 0.56, sy: 0.08, sz: 0.34, rz: 0.6, parent: H.P }, 0x2a2018); // bandolier
    gunInHand(g, H, 0.8);
  },
  shotgunner(g, p) {
    const H = humanoid(g, { skin: 0x9a7a62, cloth: p.a ?? 0x4a4a3a, pants: 0x2a2a2a, head: 0x5a3a2a, w: 1.25, eyeCol: 0xffaa30, belly: 0.06 });
    g.add('box', { y: H.shY - 0.25, z: 0.1, sx: 0.66, sy: 0.4, sz: 0.38, parent: H.P }, 0x6a6a62); // scrap chestplate
    for (const s of [-1, 1]) g.add('hemi', { x: s * 0.36, y: H.shY - 0.02, sx: 0.28, sy: 0.18, sz: 0.28, parent: H.P }, 0x7a7a6a); // pauldrons
    gunInHand(g, H, 0.7, 0x3a2a20);
  },
  bomber(g, p) {
    const H = humanoid(g, { skin: 0xb0a090, cloth: p.a ?? 0x8a2a22, pants: 0x5a1a1a, head: 0x8a2a22, eyeCol: eyeGreen });
    g.add('cone8', { y: H.hy + 0.1, sx: 0.4, sy: 0.4, sz: 0.4, parent: H.P, limb: HEAD, px: 0, py: H.shY, pz: 0 }, 0x6a1a14); // cultist hood
    for (let i = 0; i < 5; i++) g.add('cyl8', { x: (i - 2) * 0.11, y: H.hipY + 0.15, z: 0.17, sx: 0.09, sy: 0.32, sz: 0.09, parent: H.P }, 0xc8a040, 0, 1.2); // dynamite
    inHand(g, H, 'sphere', { y: -0.05, z: 0.08, s: 0.12 }, 0xff6020, 1.8); // lit fuse
  },
  enforcer(g, p) {
    const H = humanoid(g, { skin: 0x9a7a62, cloth: p.a ?? 0x4a4a52, pants: 0x2a2a30, head: 0x5a5a62, w: 1.3, h: 1.12, eyeCol: eyeRed });
    g.add('hemi', { y: H.hy + 0.02, sx: 0.4, sy: 0.36, sz: 0.4, parent: H.P, limb: HEAD, px: 0, py: H.shY, pz: 0 }, 0x3a3a42); // helmet
    g.add('box', { y: H.hy + 0.02, z: 0.17, sx: 0.3, sy: 0.07, sz: 0.04, parent: H.P, limb: HEAD, px: 0, py: H.shY, pz: 0 }, 0xff3020, 0, 1.6); // visor
    const a = H.arm[-1]; // riot shield on the left arm
    g.add('box', { x: a.wr[0] + 0.12, y: a.wr[1] + 0.25, z: a.wr[2] + 0.18, sx: 0.72, sy: 1.15, sz: 0.08, ry: 0.25, parent: a.P, limb: a.limb, px: a.pv[0], py: a.pv[1], pz: a.pv[2] }, 0x6a6a62, 0.04);
    g.add('box', { x: a.wr[0] + 0.12, y: a.wr[1] + 0.5, z: a.wr[2] + 0.23, sx: 0.4, sy: 0.1, sz: 0.04, ry: 0.25, parent: a.P, limb: a.limb, px: a.pv[0], py: a.pv[1], pz: a.pv[2] }, 0x202020);
    inHand(g, H, 'cyl8', { z: 0.3, sx: 0.08, sy: 0.7, sz: 0.08, rx: Math.PI / 2 - 0.5 }, 0x2a2a2a); // baton
  },
  sniper(g, p) {
    const H = humanoid(g, { skin: 0x9a7a62, cloth: p.a ?? 0x5a5a3a, pants: 0x3a3a2a, head: 0x4a4a3a, eyeCol: eyeRed });
    for (let i = 0; i < 8; i++) g.add('box', { x: Math.sin(i) * 0.2, y: H.shY - 0.2 - (i % 4) * 0.15, z: -0.12 + Math.cos(i) * 0.1, sx: 0.12, sy: 0.25, sz: 0.04, rz: Math.sin(i * 3) * 0.4, parent: H.P }, i % 2 ? 0x4a5a32 : 0x6a6a42); // ghillie
    gunInHand(g, H, 1.4);
    inHand(g, H, 'cyl8', { z: 0.4, y: 0.16, sx: 0.08, sy: 0.32, sz: 0.08, rx: Math.PI / 2 }, 0x1a1a1a); // scope
  },
  // ---------------- Machines ----------------
  drone(g, p) {
    g.add('ico2', { sx: 0.62, sy: 0.3, sz: 0.62 }, p.a ?? 0x5a5a62);
    g.add('cyl12', { y: 0.12, sx: 0.4, sy: 0.08, sz: 0.4 }, 0x3a3a3a);
    g.add('sphere12', { y: -0.05, z: 0.28, s: 0.16 }, eyeRed, 0, 2);
    for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) {
      seg(g, [0, 0, 0], [x * 0.9, 0.05, z * 0.9], 0.04, 0x3a3a3a, { tpl: 'cyl8' });
      g.add('cyl12', { x, y: 0.08, z, sx: 0.12, sy: 0.08, sz: 0.12 }, 0x2a2a2a);
      g.add('box', { x, y: 0.14, z, sx: 0.55, sy: 0.015, sz: 0.07, limb: SPIN, px: x, py: 0.14, pz: z }, 0x9a9a9a);
    }
    g.add('box', { y: -0.25, sx: 0.07, sy: 0.25, sz: 0.25 }, 0x2a2a2a);
    g.add('cyl8', { y: -0.34, z: 0.1, sx: 0.06, sy: 0.3, sz: 0.06, rx: Math.PI / 2 }, 0x1a1a1a); // gun
  },
  sentry(g, p) {
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; seg(g, [0, 0.4, 0], [Math.sin(a) * 0.7, 0, Math.cos(a) * 0.7], 0.05, 0x3a3a3a, { tpl: 'cyl8' }); }
    g.add('cyl12', { y: 0.3, sx: 0.45, sy: 0.6, sz: 0.45 }, 0x3a3a3a);
    g.add('sphere12', { y: 1.15, sx: 0.85, sy: 0.6, sz: 0.85 }, p.a ?? 0x8a7a30, 0.04);
    for (const s of [-1, 1]) g.add('cyl8', { x: s * 0.16, y: 1.18, z: 0.4, sx: 0.1, sy: 0.75, sz: 0.1, rx: Math.PI / 2 }, 0x1a1a1a);
    g.add('box', { y: 1.33, z: 0.36, sx: 0.32, sy: 0.08, sz: 0.04 }, eyeRed, 0, 2);
    g.add('box', { y: 0.95, sx: 0.9, sy: 0.04, sz: 0.9 }, 0x5a5a30); // hazard band
  },
  secbot(g, p) {
    const c = p.a ?? 0xb0b0a8;
    for (const s of [-1, 1]) { const top = [s * 0.25, 0.85, 0], limb = s < 0 ? LEG_L : LEG_R; seg(g, top, [s * 0.27, 0.45, 0.06], 0.11, 0x3a3a3a, { limb, pv: top }); seg(g, [s * 0.27, 0.45, 0.06], [s * 0.27, 0.08, 0], 0.09, 0x3a3a3a, { limb, pv: top }); g.add('boxb', { x: s * 0.27, y: 0, z: 0.06, sx: 0.24, sy: 0.12, sz: 0.38, limb, px: top[0], py: top[1], pz: top[2] }, 0x2a2a2a); }
    g.add('taper', { y: 0.8, sx: 0.95, sy: 0.85, sz: 0.62 }, c, 0.04);
    g.add('box', { y: 1.2, z: 0.31, sx: 0.5, sy: 0.3, sz: 0.04 }, 0x3a4a5a); // chest panel
    g.add('sphere12', { y: 1.85, sx: 0.5, sy: 0.4, sz: 0.48, limb: HEAD, px: 0, py: 1.65, pz: 0 }, c);
    g.add('box', { y: 1.86, z: 0.22, sx: 0.38, sy: 0.08, sz: 0.04, limb: HEAD, px: 0, py: 1.65, pz: 0 }, eyeCyan, 0, 2);
    for (const s of [-1, 1]) { const sh = [s * 0.55, 1.5, 0], limb = s < 0 ? ARM_L : ARM_R; g.add('sphere12', { x: sh[0], y: sh[1], s: 0.3, limb, px: sh[0], py: sh[1], pz: 0 }, 0x6a6a6a); seg(g, sh, [s * 0.62, 1.05, 0.25], 0.09, 0x3a3a3a, { limb, pv: sh }); g.add('box', { x: s * 0.62, y: 1.05, z: 0.5, sx: 0.2, sy: 0.2, sz: 0.55, limb, px: sh[0], py: sh[1], pz: 0 }, 0x2a2a2a); }
  },
  spiderbot(g, p) {
    g.add('ico2', { y: 0.45, sx: 0.72, sy: 0.4, sz: 0.72 }, p.a ?? 0x5a5a5a);
    g.add('sphere12', { y: 0.62, z: 0.15, s: 0.24 }, eyeRed, 0, 2);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.5, limb = i % 2 ? LEG_L : LEG_R, top = [Math.sin(a) * 0.3, 0.45, Math.cos(a) * 0.3];
      const knee = [Math.sin(a) * 0.6, 0.7, Math.cos(a) * 0.6], foot = [Math.sin(a) * 0.8, 0.02, Math.cos(a) * 0.8];
      seg(g, top, knee, 0.035, 0x2a2a2a, { limb, pv: top, tpl: 'cyl8' }); seg(g, knee, foot, 0.03, 0x2a2a2a, { limb, pv: top, tpl: 'cyl8' });
    }
  },
  mech(g, p) {
    const c = p.a ?? 0x6a6a50;
    for (const s of [-1, 1]) {
      const top = [s * 0.6, 1.5, 0], limb = s < 0 ? LEG_L : LEG_R, knee = [s * 0.7, 0.8, 0.35];
      seg(g, top, knee, 0.2, 0x3a3a3a, { limb, pv: top }); seg(g, knee, [s * 0.65, 0.15, 0], 0.16, 0x3a3a3a, { limb, pv: top });
      g.add('boxb', { x: s * 0.65, y: 0, z: 0.1, sx: 0.55, sy: 0.2, sz: 0.9, limb, px: top[0], py: top[1], pz: top[2] }, 0x2a2a2a);
      g.add('sphere12', { x: knee[0], y: knee[1], z: knee[2], s: 0.34, limb, px: top[0], py: top[1], pz: top[2] }, c);
    }
    g.add('boxb', { y: 1.4, sx: 2.0, sy: 1.15, sz: 1.5 }, c, 0.04);
    g.add('box', { y: 2.1, z: 0.1, sx: 1.6, sy: 0.3, sz: 1.2 }, 0x5a5a42);
    g.add('box', { y: 2.2, z: 0.62, sx: 0.8, sy: 0.4, sz: 0.3, limb: HEAD, px: 0, py: 2.0, pz: 0.5 }, 0x202020);
    g.add('box', { y: 2.22, z: 0.78, sx: 0.6, sy: 0.08, sz: 0.02, limb: HEAD, px: 0, py: 2.0, pz: 0.5 }, eyeRed, 0, 2);
    g.add('box', { x: -1.25, y: 1.95, z: 0.35, sx: 0.55, sy: 0.55, sz: 1.4, limb: ARM_L, px: -1.1, py: 2.0, pz: 0 }, 0x4a4a3a);
    for (let i = 0; i < 3; i++) g.add('cyl8', { x: -1.25 + (i - 1) * 0.15, y: 1.95, z: 1.1, sx: 0.1, sy: 0.4, sz: 0.1, rx: Math.PI / 2, limb: ARM_L, px: -1.1, py: 2.0, pz: 0 }, 0x1a1a1a);
    g.add('box', { x: 1.3, y: 2.0, z: 0.1, sx: 0.65, sy: 0.65, sz: 0.85, limb: ARM_R, px: 1.1, py: 2.0, pz: 0 }, 0x4a4a3a);
    for (let i = 0; i < 4; i++) g.add('cyl8', { x: 1.15 + (i % 2) * 0.3, y: 1.9 + Math.floor(i / 2) * 0.25, z: 0.56, sx: 0.18, sy: 0.08, sz: 0.18, rx: Math.PI / 2, limb: ARM_R, px: 1.1, py: 2.0, pz: 0 }, 0xff6020, 0, 1.3);
    for (const s of [-1, 1]) g.add('cyl8', { x: s * 0.5, y: 2.3, z: -0.6, sx: 0.12, sy: 0.6, sz: 0.12 }, 0x2a2a2a); // exhausts
  },
  // ---------------- Ghouls / Anomalies ----------------
  feral(g, p) {
    const H = humanoid(g, { skin: p.a ?? 0x8a8a6a, cloth: p.b ?? 0x6a6a52, pants: 0x4a4a3a, boots: 0x5a5a42, hunch: 0.85, eyeCol: eyeGreen, armLen: 1.2, w: 0.9 });
    for (let i = 0; i < 5; i++) g.add('box', { x: Math.sin(i * 2) * 0.22, y: H.shY - 0.1 - i * 0.12, z: 0.14, sx: 0.12, sy: 0.08, sz: 0.04, parent: H.P }, 0x5a3a2a); // torn shirt
  },
  husk(g, p) {
    const H = humanoid(g, { skin: p.a ?? 0x6a6a5a, cloth: 0x4a4a42, pants: 0x3a3a32, w: 1.45, h: 1.1, hunch: 0.35, eyeCol: eyeGreen, belly: 0.12 });
    for (let i = 0; i < 7; i++) g.add('sphere12', { x: Math.sin(i * 1.7) * 0.4, y: 1.0 + (i % 4) * 0.15, z: Math.cos(i * 1.7) * 0.25, s: 0.22 + (i % 3) * 0.07, parent: H.P }, 0x9a8a50, 0.08);
  },
  glowing(g, p) {
    const H = humanoid(g, { skin: 0x9aff60, cloth: 0x6ac040, pants: 0x4a8030, boots: 0x3a6020, h: 1.1, hunch: 0.2, head: 0xb0ff70, eyeCol: 0xffffff });
    for (let i = 0; i < 6; i++) g.add('sphere', { x: Math.sin(i * 2.1) * 0.25, y: 0.9 + i * 0.12, z: Math.cos(i * 2.1) * 0.18, s: 0.12, parent: H.P }, 0xd0ff90, 0, 1.6);
  },
  wraith(g, p) {
    g.add('cone10', { y: 0.05, sx: 0.95, sy: 1.6, sz: 0.95, limb: SWAY, px: 0, py: 1.4, pz: 0 }, p.a ?? 0x4a5a5a);
    for (let i = 0; i < 6; i++) { const a = i; g.add('cone4', { x: Math.sin(a) * 0.35, y: 0.0, z: Math.cos(a) * 0.35, sx: 0.18, sy: 0.6, sz: 0.1, rx: Math.PI, limb: SWAY, px: 0, py: 1.4, pz: 0 }, 0x3a4a4a); } // tatters
    g.add('sphere12', { y: 1.72, sx: 0.32, sy: 0.4, sz: 0.34, limb: HEAD, px: 0, py: 1.5, pz: 0 }, 0xa0c0b0);
    g.add('hemi', { y: 1.78, sx: 0.46, sy: 0.4, sz: 0.46, limb: HEAD, px: 0, py: 1.5, pz: 0 }, 0x2a3a3a);
    g.add('box', { y: 1.72, z: 0.17, sx: 0.24, sy: 0.05, sz: 0.02, limb: HEAD, px: 0, py: 1.5, pz: 0 }, eyeCyan, 0, 2.5);
    for (const s of [-1, 1]) { const sh = [s * 0.3, 1.45, 0], limb = s < 0 ? ARM_L : ARM_R; seg(g, sh, [s * 0.42, 1.0, 0.4], 0.05, 0xa0c0b0, { limb, pv: sh }); seg(g, [s * 0.42, 1.0, 0.4], [s * 0.4, 0.85, 0.85], 0.04, 0xa0c0b0, { limb, pv: sh }); }
  },
  hivenode(g, p) {
    g.add('cone10', { y: 0, sx: 2.6, sy: 2.6, sz: 2.6 }, p.a ?? 0x6a4a4a, 0.06);
    g.add('ico2', { y: 1.8, s: 1.5, limb: SWAY, px: 0, py: 1.2, pz: 0 }, 0x8a4a5a);
    for (let i = 0; i < 10; i++) g.add('sphere12', { x: Math.sin(i * 1.3) * (0.7 + (i % 3) * 0.2), y: 0.6 + (i % 4) * 0.45, z: Math.cos(i * 1.3) * (0.7 + (i % 3) * 0.2), s: 0.25 + (i % 3) * 0.1 }, 0xffa040, 0, 1.6);
    for (let i = 0; i < 5; i++) { const a = i * 1.26; seg(g, [Math.sin(a) * 1.1, 0.2, Math.cos(a) * 1.1], [Math.sin(a) * 1.9, 0.02, Math.cos(a) * 1.9], 0.15, 0x5a3a3a, { limb: SWAY, pv: [0, 0, 0] }); }
  },
  // ---------------- Bosses ----------------
  ratking(g, p) {
    ENEMY_MODELS.radrat(g, { a: 0x5a4a40, b: 0x8a6a60 });
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.add('cone4', { x: Math.sin(a) * 0.08, y: 0.42, z: 0.48 + Math.cos(a) * 0.06, sx: 0.05, sy: 0.12, sz: 0.05, limb: HEAD, px: 0, py: 0.3, pz: 0.32 }, 0xd8b040, 0, 1.3); }
    g.add('cyl12', { y: 0.39, z: 0.48, sx: 0.2, sy: 0.04, sz: 0.2, limb: HEAD, px: 0, py: 0.3, pz: 0.32 }, 0xd8b040, 0, 1.3);
  },
  warlord(g, p) {
    const H = humanoid(g, { skin: 0x9a7a62, cloth: 0x3a2a2a, pants: 0x1a1a1a, head: 0x2a2a2a, w: 1.6, h: 1.3, eyeCol: eyeRed, belly: 0.08 });
    for (const s of [-1, 1]) g.add('hemi', { x: s * 0.5, y: H.shY, sx: 0.45, sy: 0.3, sz: 0.45, parent: H.P }, 0x6a6a6a);
    for (let i = 0; i < 7; i++) g.add('cone4', { x: (i - 3) * 0.09, y: H.hy + 0.25, z: -0.05, sx: 0.07, sy: 0.45, sz: 0.07, parent: H.P, limb: HEAD, px: 0, py: H.shY, pz: 0 }, 0xc04030);
    const a = H.arm[1];
    for (let i = 0; i < 6; i++) { const ang = (i / 6) * Math.PI * 2; g.add('cyl8', { x: a.wr[0] + Math.sin(ang) * 0.1, y: a.wr[1] + Math.cos(ang) * 0.1, z: a.wr[2] + 0.3, sx: 0.07, sy: 1.1, sz: 0.07, rx: Math.PI / 2, parent: a.P, limb: a.limb, px: a.pv[0], py: a.pv[1], pz: a.pv[2] }, 0x2a2a2a); }
    g.add('cyl12', { x: a.wr[0], y: a.wr[1], z: a.wr[2], sx: 0.35, sy: 0.4, sz: 0.35, rx: Math.PI / 2, parent: a.P, limb: a.limb, px: a.pv[0], py: a.pv[1], pz: a.pv[2] }, 0x4a4a4a);
  },
  behemoth(g, p) { ENEMY_MODELS.brute(g, { a: 0x6a5a4a, b: 0x5a4a3a }); for (let i = 0; i < 6; i++) g.add('dode', { x: Math.sin(i) * 0.6, y: 2.1 + (i % 2) * 0.15, z: -0.45 + Math.cos(i) * 0.3, s: 0.45 }, 0x5a5048); },
  sentinel(g, p) { ENEMY_MODELS.mech(g, { a: 0x5a5a6a }); g.add('cyl12', { y: 2.6, sx: 0.4, sy: 0.6, sz: 0.4 }, 0x2a2a2a); g.add('sphere12', { y: 3.3, s: 0.4, limb: SPIN, px: 0, py: 3.3, pz: 0 }, eyeRed, 0, 2); },
  broodmother(g, p) {
    g.add('ico2', { y: 0.9, z: -1.0, sx: 2.3, sy: 1.5, sz: 2.8, limb: SWAY, px: 0, py: 0.9, pz: -0.2 }, 0x5a3a4a, 0.05);
    for (let i = 0; i < 10; i++) g.add('sphere12', { x: Math.sin(i * 1.2) * 0.9, y: 1.0 + (i % 3) * 0.3, z: -1.3 + Math.cos(i * 1.2) * 0.9, s: 0.35 + (i % 2) * 0.15, limb: SWAY, px: 0, py: 0.9, pz: -0.2 }, 0xffa040, 0, 1.5);
    ENEMY_MODELS.mantis(g, { a: 0x6a4a5a });
  },
  frostworm(g, p) { ENEMY_MODELS.worm(g, { a: 0x8a9aaa }); for (let i = 0; i < 6; i++) g.add('cone4', { x: 0.5, y: 0.5 + i * 0.25, z: -i * 0.45, sx: 0.2, sy: 0.7, sz: 0.2, rz: -0.8, limb: i ? SWAY : 0, px: 0, py: 0, pz: -i * 0.45 + 0.25 }, 0xa8d8f0); },
  radiant(g, p) {
    g.add('octa', { y: 2.3, sx: 2.2, sy: 3.3, sz: 2.2, limb: SPIN, px: 0, py: 2.3, pz: 0 }, 0x9aff40, 0, 1.5);
    g.add('ico2', { y: 2.3, s: 3.4 }, 0x2a4a20, 0.03);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; g.add('cone8', { x: Math.sin(a) * 1.6, y: 1.0, z: Math.cos(a) * 1.6, sx: 0.4, sy: 2.4, sz: 0.4, rx: Math.cos(a) * 0.5, rz: -Math.sin(a) * 0.5 }, 0x6ad030, 0, 1.2); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.3; const b = [Math.sin(a) * 1.2, 1.0, Math.cos(a) * 1.2]; seg(g, b, [Math.sin(a) * 3.0, 0.05, Math.cos(a) * 3.0], 0.18, 0x3a5a2a, { limb: SWAY, pv: [0, 1, 0] }); }
  },
};

export function buildEnemyGeometry(model, pal = {}) {
  const g = new GeoBuilder({ anim: true, aoBase: 0, aoH: 1.0, aoMin: 0.6, tex: true, texOf: creatureTex, texDefault: TEX.skin });
  g.halos = [];
  ENEMY_MODELS[model](g, pal);
  const geo = g.build();
  geo.userData.halos = g.halos.slice(0, 30); // up to 6 emissive points (eyes, cores) for light halos
  return geo;
}

// --- Player rig ---
// The rig's meshes are rebuilt from the worn armor and helmet (rig.setLook). Each armor sets the
// clothes of legs, torso and arms plus its own pieces (plates, pouches, struts); each helmet sets
// the head. Rare-or-better gear adds an accent stripe in its rarity colour.
const SKIN = 0xb08a6a, HAIR = 0x3a2a1e;
// Each armor has its own dominant colour so it reads at game zoom (the player is ~20 px wide):
// none = washed-blue shirt and jeans, rags = pale wraps, leather = red-brown duster, scrap = rust
// and sign-yellow plates, kevlar = black vest, hazmat = yellow, combat = olive plate, exo = steel.
const ARMOR_LOOK = {
  none: { shirt: 0x5a6a7c, sleeve: 0x5a6a7c, pants: 0x46506a, boots: 0x2a221c, bareArms: true },
  rags: { shirt: 0x9a8c70, sleeve: 0x8e826a, pants: 0x5a5040, boots: 0x2a221c, wraps: 0xc8bc9e },
  leather: { shirt: 0x7a4a2a, sleeve: 0x7a4a2a, pants: 0x3e3c32, boots: 0x2a1a12, coat: 0x744222, leatherCoat: true },
  scrap: { shirt: 0x4a4436, sleeve: 0x4a4436, pants: 0x3e3a30, boots: 0x2a221c, plates: [0xa85a26, 0x9a9aa0, 0xd0aa22], scrap: true },
  kevlar: { shirt: 0x50627a, sleeve: 0x50627a, pants: 0x2e3238, boots: 0x1a1a1c, vest: 0x1c1e22, kneePad: 0x18191c },
  hazmat: { shirt: 0xc8a42a, sleeve: 0xc8a42a, pants: 0xc8a42a, boots: 0x1a1a1a, gloves: 0x1a1a1a, bulky: 1.12, hazmat: true },
  combat: { shirt: 0x3e4630, sleeve: 0x3e4630, pants: 0x3e4630, boots: 0x1e1e1a, plate: 0x62723e, kneePad: 0x4a5632, thighPlate: 0x62723e, pauldron: 0x62723e, bulky: 1.1 },
  exo: { shirt: 0x26262a, sleeve: 0x26262a, pants: 0x26262a, boots: 0x1e1e1a, frame: 0xb0b0b8, exo: true },
};
const CL = TEX.cloth, LE = TEX.leather, GE = TEX.gear, SK = TEX.skin;

function playerLegs(A) {
  return (g) => {
    const w = A.bulky || 1;
    seg(g, [0, 0, 0], [0, -0.38, 0.04], 0.1 * w, A.pants, { tex: CL });
    g.add('box', { x: -0.08 * w, y: -0.2, z: 0.02, sx: 0.06, sy: 0.14, sz: 0.12, tex: CL }, A.pants === 0xb89a2a ? 0x9a8020 : 0x34322a); // pocket
    seg(g, [0, -0.38, 0.04], [0, -0.7, 0], 0.085 * w, A.pants, { tex: CL });
    if (A.kneePad) g.add('sphere', { y: -0.39, z: 0.1, sx: 0.17, sy: 0.16, sz: 0.1, tex: GE }, A.kneePad);
    if (A.thighPlate) g.add('box', { x: -0.02, y: -0.2, z: 0.09, sx: 0.17, sy: 0.24, sz: 0.05, rx: -0.08, tex: GE }, A.thighPlate);
    if (A.wraps) for (let i = 0; i < 3; i++) g.add('cyl8', { y: -0.5 - i * 0.07, sx: 0.19, sy: 0.04, sz: 0.19, rz: (i - 1) * 0.15, tex: CL }, A.wraps);
    if (A.scrap) g.add('box', { x: -0.03, y: -0.5, z: 0.09, sx: 0.16, sy: 0.2, sz: 0.04, rz: 0.12, tex: GE }, A.plates[1]);
    if (A.exo) { // struts along the outside of the leg, knee servo
      for (const [y0, y1] of [[0.02, -0.38], [-0.38, -0.72]]) g.add('box', { x: 0.11, y: (y0 + y1) / 2, z: 0.01, sx: 0.04, sy: y0 - y1, sz: 0.05, tex: GE }, A.frame);
      g.add('cyl12', { x: 0.12, y: -0.38, z: 0.03, sx: 0.12, sy: 0.06, sz: 0.12, rz: Math.PI / 2, tex: GE }, 0x4a4a50);
      g.add('cyl12', { x: 0.155, y: -0.38, z: 0.03, sx: 0.06, sy: 0.01, sz: 0.06, rz: Math.PI / 2 }, 0x60d0ff, 0, 1.8);
    }
    const bh = A.hazmat ? 0.3 : 0.22;
    g.add('cyl12', { y: -0.8, sx: 0.2, sy: bh, sz: 0.22, tex: LE }, A.boots); // boot shaft
    g.add('boxb', { y: -0.82, z: 0.06, sx: 0.2, sy: 0.12, sz: 0.34, tex: LE }, A.boots === 0x1a1a1a ? 0x161616 : 0x221a14);
    g.add('box', { y: -0.81, z: 0.06, sx: 0.21, sy: 0.03, sz: 0.35, tex: LE }, 0x141010); // sole
  };
}

function playerHead(g, A, helmet, acc) {
  const hy = 1.6, covered = helmet === 'mask' || helmet === 'riot' || helmet === 'nv';
  g.add('cyl8', { y: 1.38, sx: 0.16, sy: 0.12, sz: 0.16, tex: A.hazmat ? CL : SK }, A.hazmat ? A.shirt : SKIN); // neck
  if (!covered) { // face
    g.add('sphere12', { y: hy, sx: 0.3, sy: 0.34, sz: 0.31, tex: SK }, SKIN);
    g.add('box', { y: hy - 0.12, z: 0.07, sx: 0.18, sy: 0.08, sz: 0.16, tex: SK }, 0xa07a5c); // jaw / stubble
    for (const s of [-1, 1]) g.add('box', { x: s * 0.06, y: hy + 0.03, z: 0.15, sx: 0.04, sy: 0.025, sz: 0.02 }, 0x1a1410); // eyes
  }
  if (A.hazmat && !covered) { // suit hood with a clear visor
    g.add('sphere12', { y: hy + 0.01, sx: 0.38, sy: 0.4, sz: 0.38, tex: CL }, A.shirt);
    g.add('box', { y: hy, z: 0.16, sx: 0.24, sy: 0.18, sz: 0.06 }, 0x4a6a6a);
  }
  switch (helmet) {
    case 'cap':
      g.add('hemi', { y: hy + 0.01, sx: 0.34, sy: 0.42, sz: 0.35, tex: CL }, 0x5a5a3a);
      g.add('box', { y: hy + 0.06, z: 0.2, sx: 0.26, sy: 0.025, sz: 0.16, rx: -0.12, tex: CL }, 0x4a4a30);
      break;
    case 'mask': // hood + gas mask with glowing lenses and filter
      g.add('sphere12', { y: hy, sx: 0.36, sy: 0.38, sz: 0.38, tex: CL }, 0x6a6a5a);
      g.add('hemi', { y: hy + 0.04, sx: 0.4, sy: 0.32, sz: 0.4, tex: CL }, 0x5e5e4e);
      g.add('sphere12', { y: hy - 0.04, z: 0.12, sx: 0.28, sy: 0.26, sz: 0.2, tex: LE }, 0x2a2a2a);
      for (const s of [-1, 1]) { g.add('cyl12', { x: s * 0.08, y: hy + 0.02, z: 0.2, sx: 0.12, sy: 0.04, sz: 0.12, rx: Math.PI / 2, tex: GE }, 0x6a6a6a); g.add('cyl12', { x: s * 0.08, y: hy + 0.02, z: 0.22, sx: 0.09, sy: 0.02, sz: 0.09, rx: Math.PI / 2 }, 0xffc040, 0, 1.7); }
      g.add('cyl12', { y: hy - 0.15, z: 0.28, sx: 0.15, sy: 0.12, sz: 0.15, rx: Math.PI / 2 - 0.3, tex: GE }, 0x3a3a3a);
      g.add('cyl12', { y: hy - 0.17, z: 0.34, sx: 0.11, sy: 0.02, sz: 0.11, rx: Math.PI / 2 - 0.3, tex: GE }, 0x8a8a6a);
      break;
    case 'hardhat':
      g.add('hemi', { y: hy + 0.04, sx: 0.37, sy: 0.44, sz: 0.39, tex: GE }, 0xc8a020);
      g.add('cyl12', { y: hy + 0.05, sx: 0.46, sy: 0.025, sz: 0.48, tex: GE }, 0xb89018);
      g.add('box', { y: hy + 0.24, sx: 0.05, sy: 0.05, sz: 0.3, tex: GE }, 0xb89018); // ridge
      break;
    case 'goggles': // shaggy hair, goggles over the eyes, scarf over the mouth
      g.add('hemi', { y: hy, sx: 0.33, sy: 0.42, sz: 0.34, tex: TEX.fur }, HAIR);
      g.add('cyl12', { y: hy + 0.04, sx: 0.32, sy: 0.05, sz: 0.33, tex: LE }, 0x2a2018); // strap
      for (const s of [-1, 1]) { g.add('cyl12', { x: s * 0.07, y: hy + 0.04, z: 0.15, sx: 0.1, sy: 0.06, sz: 0.1, rx: Math.PI / 2, tex: GE }, 0x5a4a3a); g.add('cyl12', { x: s * 0.07, y: hy + 0.04, z: 0.18, sx: 0.075, sy: 0.01, sz: 0.075, rx: Math.PI / 2 }, 0xff9a40, 0, 1.5); }
      g.add('box', { y: hy - 0.1, z: 0.09, sx: 0.3, sy: 0.12, sz: 0.2, tex: CL }, 0x7a3a2a); // scarf
      break;
    case 'riot': // full helmet, dark visor, neck guard
      g.add('sphere12', { y: hy + 0.02, sx: 0.37, sy: 0.38, sz: 0.39, tex: GE }, 0x23262a);
      g.add('box', { y: hy, z: 0.17, sx: 0.3, sy: 0.18, sz: 0.06, rx: -0.1 }, 0x1a2a38);
      g.add('box', { y: hy - 0.16, z: -0.1, sx: 0.34, sy: 0.12, sz: 0.12, rx: 0.3, tex: GE }, 0x23262a);
      g.add('box', { y: hy + 0.2, z: 0.05, sx: 0.06, sy: 0.04, sz: 0.3, tex: GE }, 0x33363a);
      break;
    case 'nv': // combat helm with a night-vision mount and green tubes
      g.add('sphere12', { y: hy, sx: 0.34, sy: 0.36, sz: 0.36, tex: CL }, 0x3a3a32); // balaclava
      g.add('hemi', { y: hy + 0.06, sx: 0.39, sy: 0.3, sz: 0.41, tex: GE }, 0x4a5240);
      g.add('box', { y: hy + 0.14, z: 0.2, sx: 0.1, sy: 0.06, sz: 0.06, tex: GE }, 0x2a2a2a);
      for (const s of [-1, 1]) { g.add('cyl12', { x: s * 0.06, y: hy + 0.05, z: 0.25, sx: 0.08, sy: 0.12, sz: 0.08, rx: Math.PI / 2, tex: GE }, 0x2a2a2a); g.add('cyl12', { x: s * 0.06, y: hy + 0.05, z: 0.315, sx: 0.06, sy: 0.01, sz: 0.06, rx: Math.PI / 2 }, 0x60ff70, 0, 2); }
      break;
    default: // bare head: short hair
      if (!A.hazmat) { g.add('hemi', { y: hy, sx: 0.33, sy: 0.42, sz: 0.34, tex: TEX.fur }, HAIR); g.add('box', { y: hy - 0.04, z: 0.08, sx: 0.3, sy: 0.1, sz: 0.2, tex: CL }, 0x5a5048); } // bandana
  }
  if (acc != null && helmet !== 'none') g.add('box', { y: hy + 0.12, z: 0.17, sx: 0.06, sy: 0.06, sz: 0.04 }, acc, 0, 1.3); // rarity badge
}

function playerTorso(A, helmet, accA, accH, noHead = false) {
  return (g) => {
    const w = A.bulky || 1;
    g.add('taperUp', { y: 0.66, sx: 0.4 * w, sy: 0.22, sz: 0.28 * w, tex: CL }, A.pants);
    g.add('taper', { y: 0.82, sx: 0.54 * w, sy: 0.6, sz: 0.33 * w, tex: A.leatherCoat ? LE : CL }, A.shirt, 0.03);
    if (A.leatherCoat) { g.add('taperUp', { y: 0.5, sx: 0.62, sy: 0.42, sz: 0.38, tex: LE }, A.coat); g.add('box', { y: 1.36, z: -0.02, sx: 0.5, sy: 0.12, sz: 0.36, tex: LE }, A.coat); } // tails + collar
    if (A.wraps) {
      for (let i = 0; i < 4; i++) g.add('box', { y: 0.95 + i * 0.1, sx: 0.57, sy: 0.05, sz: 0.36, rz: (i % 2 ? 0.25 : -0.2), tex: CL }, A.wraps);
      g.add('torus', { y: 1.38, sx: 0.5, sy: 0.5, sz: 0.9, rx: Math.PI / 2, tex: CL }, 0x8a5a3a); // scarf
      g.add('box', { x: 0.12, y: 0.78, z: 0.17, sx: 0.14, sy: 0.12, sz: 0.02, tex: CL }, 0x5a5a48); // patch
    }
    if (A.vest) {
      g.add('boxb', { y: 0.84, sx: 0.58, sy: 0.5, sz: 0.38, tex: CL }, A.vest);
      for (let i = 0; i < 3; i++) g.add('boxb', { x: (i - 1) * 0.13, y: 0.86, z: 0.19, sx: 0.11, sy: 0.15, sz: 0.06, tex: CL }, 0x3a4232); // mag pouches
      g.add('box', { y: 1.34, sx: 0.46, sy: 0.06, sz: 0.36, tex: CL }, A.vest);
    }
    if (A.scrap) { // mismatched plates: hubcap, road-sign pauldron, sheet metal
      g.add('box', { x: -0.06, y: 1.08, z: 0.17, sx: 0.4, sy: 0.3, sz: 0.05, rz: 0.12, tex: GE }, A.plates[1]);
      g.add('box', { x: 0.1, y: 0.84, z: 0.18, sx: 0.34, sy: 0.24, sz: 0.05, rz: -0.18, tex: GE }, A.plates[0]);
      g.add('box', { x: 0.2, y: 1.2, z: 0.0, sx: 0.06, sy: 0.3, sz: 0.36, rz: -0.3, tex: GE }, A.plates[2]);
      g.add('cyl12', { x: 0.13, y: 1.12, z: 0.2, sx: 0.16, sy: 0.02, sz: 0.16, rx: Math.PI / 2, tex: GE }, 0x8a8a8a);
      g.add('cyl8', { x: -0.33, y: 1.38, sx: 0.44, sy: 0.05, sz: 0.44, rz: 0.4, tex: GE }, A.plates[2]); // road-sign pauldron
      g.add('box', { y: 0.97, z: 0.2, sx: 0.5, sy: 0.02, sz: 0.02, tex: LE }, 0x2a2218);
    }
    if (A.plate) { // combat plate: chest, abdomen bands, groin guard
      g.add('boxb', { y: 0.98, z: 0.02, sx: 0.6, sy: 0.4, sz: 0.42, tex: GE }, A.plate);
      g.add('box', { y: 1.18, z: 0.22, sx: 0.4, sy: 0.04, sz: 0.04, tex: GE }, 0x5a6454);
      for (let i = 0; i < 2; i++) g.add('box', { y: 0.86 - i * 0.09, z: 0.04, sx: 0.5 - i * 0.04, sy: 0.08, sz: 0.38, tex: GE }, 0x424a3c);
      g.add('box', { y: 0.62, z: 0.15, sx: 0.22, sy: 0.16, sz: 0.04, rx: 0.1, tex: GE }, A.plate);
    }
    if (A.hazmat) { g.add('box', { y: 1.0, z: 0.185, sx: 0.04, sy: 0.6, sz: 0.01 }, 0x3a3a3a); g.add('cyl12', { y: 1.0, z: -0.32, sx: 0.22, sy: 0.5, sz: 0.22, tex: GE }, 0x8a8a8a); } // zip, air tank
    if (A.exo) { // spine, hip ring, chest harness, power cell
      g.add('box', { y: 1.0, z: -0.2, sx: 0.08, sy: 0.75, sz: 0.06, tex: GE }, A.frame);
      g.add('cyl12', { y: 0.76, sx: 0.5, sy: 0.06, sz: 0.36, tex: GE }, A.frame);
      for (const s of [-1, 1]) g.add('box', { x: s * 0.14, y: 1.05, z: 0.18, sx: 0.05, sy: 0.5, sz: 0.03, rz: s * 0.2, tex: GE }, A.frame);
      g.add('cyl12', { y: 1.05, z: -0.48, sx: 0.2, sy: 0.4, sz: 0.2, tex: GE }, 0x4a4a50);
      g.add('cyl12', { y: 1.26, z: -0.48, sx: 0.12, sy: 0.02, sz: 0.12 }, 0x60d0ff, 0, 2);
    }
    // belt with shells, bandolier strap
    g.add('box', { y: 0.86, sx: 0.44 * w, sy: 0.07, sz: 0.36 * w, tex: LE }, 0x2a2218);
    g.add('box', { x: 0.12, y: 0.86, z: 0.18 * w, sx: 0.08, sy: 0.08, sz: 0.04, tex: GE }, 0x9a8a5a);
    if (!A.plate && !A.vest) {
      g.add('box', { y: 1.12, sx: 0.62 * w, sy: 0.08, sz: 0.38 * w, rz: 0.55, tex: LE }, 0x3a2a20);
      for (let i = 0; i < 3; i++) g.add('box', { x: -0.08 + i * 0.08, y: 1.0 + i * 0.05, z: 0.17 * w, sx: 0.05, sy: 0.1, sz: 0.04, rz: 0.55, tex: GE }, 0xb08a30);
    }
    // backpack, bedroll, canteen, radio
    const bz = -0.3 * w - (A.hazmat ? 0.1 : 0);
    g.add('boxb', { y: 0.82, z: bz, sx: 0.46, sy: 0.55, sz: 0.26, tex: CL }, 0x4a4030, 0.03);
    g.add('box', { y: 1.0, z: bz - 0.14, sx: 0.36, sy: 0.2, sz: 0.06, tex: CL }, 0x3a3226);
    seg(g, [-0.26, 1.42, bz - 0.02], [0.26, 1.42, bz - 0.02], 0.09, 0x6a5a3a, { tex: CL });
    g.add('cyl8', { x: 0.27, y: 0.78, z: bz + 0.02, sx: 0.12, sy: 0.32, sz: 0.12, tex: GE }, 0x5a6a4a);
    g.add('box', { x: -0.26, y: 1.38, z: bz + 0.12, sx: 0.04, sy: 0.6, sz: 0.04, rz: -0.15, tex: GE }, 0x2a2a2a);
    if (accA != null) g.add('box', { x: -0.18, y: 1.12, z: 0.19 * w, sx: 0.12, sy: 0.05, sz: 0.02 }, accA, 0, 1.3); // rarity stripe
    if (!noHead) playerHead(g, A, helmet, accH);
  };
}

function playerArms(A, accA) {
  return (g) => {
    const w = A.bulky || 1;
    for (const s of [-1, 1]) {
      g.add('sphere12', { x: s * 0.31, y: 0.06, s: 0.2 * w, tex: A.leatherCoat ? LE : CL }, A.sleeve);
      seg(g, [s * 0.31, 0.04, 0], [s * 0.3, -0.2, 0.18], 0.075 * w, A.sleeve, { tex: A.leatherCoat ? LE : CL });
      seg(g, [s * 0.3, -0.2, 0.18], [s * 0.12, -0.2, 0.42], 0.065 * w, A.bareArms ? SKIN : A.sleeve, { tex: A.bareArms ? SK : A.leatherCoat ? LE : CL });
      g.add('sphere12', { x: s * 0.11, y: -0.2, z: 0.44, s: 0.13 * w, tex: A.bareArms ? SK : LE }, A.gloves ?? (A.bareArms ? SKIN : 0x3a2e24));
      if (A.wraps) for (let i = 0; i < 2; i++) g.add('cyl8', { x: s * (0.24 - i * 0.07), y: -0.2, z: 0.26 + i * 0.07, sx: 0.15, sy: 0.04, sz: 0.15, rx: Math.PI / 2, ry: s * 0.9, tex: CL }, A.wraps);
      if (A.pauldron) { g.add('sphere12', { x: s * 0.36, y: 0.13, sx: 0.36, sy: 0.22, sz: 0.36, tex: GE }, A.pauldron); g.add('box', { x: s * 0.33, y: -0.12, z: 0.06, sx: 0.12, sy: 0.18, sz: 0.14, rx: -0.4, tex: GE }, A.pauldron); }
      if (A.scrap && s > 0) g.add('box', { x: 0.27, y: -0.2, z: 0.3, sx: 0.12, sy: 0.12, sz: 0.2, ry: 0.9, tex: GE }, A.plates[0]); // bracer
      if (A.exo) { g.add('box', { x: s * 0.4, y: -0.08, z: 0.08, sx: 0.05, sy: 0.06, sz: 0.38, rx: -0.5, tex: GE }, A.frame); g.add('cyl12', { x: s * 0.4, y: 0.08, sx: 0.24, sy: 0.12, sz: 0.24, rz: Math.PI / 2, tex: GE }, A.frame); g.add('cyl12', { x: s * 0.465, y: 0.08, sx: 0.12, sy: 0.01, sz: 0.12, rz: Math.PI / 2 }, 0x60d0ff, 0, 1.8); }
      if (A.kneePad) g.add('sphere', { x: s * 0.3, y: -0.2, z: 0.2, sx: 0.12, sy: 0.12, sz: 0.1, tex: GE }, A.kneePad); // elbow pads
    }
    if (accA != null) g.add('cyl8', { x: -0.31, y: -0.07, z: 0.08, sx: 0.17 * w, sy: 0.05, sz: 0.17 * w, rx: 0.5 }, accA, 0, 1.2); // armband
  };
}

export function buildPlayer() {
  const root = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = patchSurface;
  const mk = (fn) => { const g = new GeoBuilder({ aoBase: 0, aoH: 1.1, aoMin: 0.65, tex: true, texDefault: TEX.cloth }); fn(g); const m = new THREE.Mesh(g.build(), mat); m.castShadow = true; return m; };
  const body = new THREE.Group(); root.add(body);
  const legL = new THREE.Group(), legR = new THREE.Group();
  legL.position.set(-0.14, 0.82, 0); legR.position.set(0.14, 0.82, 0);
  body.add(legL, legR);
  const torsoSlot = new THREE.Group(); body.add(torsoSlot);
  const arms = new THREE.Group(); arms.position.set(0, 1.25, 0.05); body.add(arms);
  const weaponSlot = new THREE.Group(); weaponSlot.position.set(0.1, -0.2, 0.42); arms.add(weaponSlot);
  const weaponSlotL = new THREE.Group(); weaponSlotL.position.set(-0.14, -0.2, 0.42); arms.add(weaponSlotL); // off-hand (dual wield)
  // x-ray silhouette so the player stays visible behind buildings: the player's meshes write
  // stencil 1 wherever they are visible, and the silhouette (GreaterDepth = behind something) is
  // only drawn where they did not, i.e. where the world hides the player, never over the player.
  Object.assign(mat, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp });
  const xray = new THREE.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0.35, depthFunc: THREE.GreaterDepth, depthWrite: false,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp });
  const sil = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.1, 3, 8), xray); sil.position.y = 0.85; sil.renderOrder = 10; root.add(sil);
  const rig = { root, body, legL, legR, arms, weaponSlot, weaponSlotL, mat, look: null };
  const parts = [];
  // look = { armor: base id | 'none', helmet: base id | 'none', accA, accH: rarity colours or null }
  rig.setLook = (look) => {
    const key = `${look.armor}|${look.helmet}|${look.accA}|${look.accH}`;
    if (rig.look === key) return false;
    rig.look = key;
    for (const m of parts) { m.parent?.remove(m); m.geometry.dispose(); }
    parts.length = 0;
    const A = ARMOR_LOOK[look.armor] || ARMOR_LOOK.none;
    const add = (grp, m) => { grp.add(m); parts.push(m); };
    add(legL, mk(playerLegs(A))); add(legR, mk(playerLegs(A)));
    add(torsoSlot, mk(playerTorso(A, look.helmet || 'none', look.accA, look.accH)));
    add(arms, mk(playerArms(A, look.accA)));
    return true;
  };
  rig.setLook({ armor: 'none', helmet: 'none', accA: null, accH: null });
  return rig;
}

// --- Weapon models ---
export function buildWeaponMesh(w, mat) {
  const g = new GeoBuilder({ tex: true, texOf: weaponTex, texDefault: TEX.gear }), m = w.model || {};
  const c = m.color ?? 0x2a2a2a, c2 = m.color2 ?? 0x5a4030, L = m.len ?? 0.6;
  const barrel = (z, len, r = 0.035, col = 0x1a1a1a) => g.add('cyl8', { z, sx: r * 2, sy: len, sz: r * 2, rx: Math.PI / 2 }, col);
  switch (m.kind) {
    case 'pistol':
      g.add('box', { z: 0.08, y: 0.02, sx: 0.08, sy: 0.1, sz: L * 0.7 }, c); barrel(0.08, L * 0.6);
      g.add('box', { y: -0.1, z: -0.04, sx: 0.07, sy: 0.18, sz: 0.1, rx: 0.3 }, c2); g.add('cyl12', { z: 0.02, y: 0.0, sx: 0.12, sy: 0.12, sz: 0.12, rx: Math.PI / 2 }, 0x4a4a4a);
      if (m.mag) g.add('box', { y: -0.26, z: 0.0, sx: 0.05, sy: 0.22, sz: 0.07, rx: 0.15 }, 0x1a1a1a);
      break;
    case 'rifle':
      g.add('box', { z: L * 0.2, sx: 0.08, sy: 0.12, sz: L * 0.75 }, c); barrel(L * 0.45, L * 0.55);
      g.add('box', { z: -0.25, y: -0.03, sx: 0.07, sy: 0.15, sz: 0.4 }, c2); g.add('box', { z: 0.12, y: -0.15, sx: 0.06, sy: 0.2, sz: 0.1, rx: 0.2 }, c);
      g.add('box', { z: L * 0.35, y: -0.06, sx: 0.09, sy: 0.07, sz: L * 0.3 }, c2); // handguard
      if (m.scope) { g.add('cyl12', { z: 0.12, y: 0.12, sx: 0.08, sy: 0.38, sz: 0.08, rx: Math.PI / 2 }, 0x1a1a1a); g.add('cyl12', { z: 0.32, y: 0.12, sx: 0.07, sy: 0.01, sz: 0.07, rx: Math.PI / 2 }, 0x60a0ff, 0, 1.4); }
      if (m.box) g.add('box', { y: -0.18, z: 0.15, sx: 0.2, sy: 0.2, sz: 0.22 }, 0x4a4a3a);
      break;
    case 'shotgun':
      barrel(L * 0.3, L, 0.045, c); barrel(L * 0.3, L, 0.04, c); g.add('box', { z: L * 0.25, y: -0.08, sx: 0.1, sy: 0.07, sz: L * 0.55 }, c2);
      g.add('box', { z: -0.25, y: -0.04, sx: 0.08, sy: 0.15, sz: 0.38, rx: 0.1 }, c2);
      break;
    case 'heavy':
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.add('cyl8', { x: Math.sin(a) * 0.07, y: Math.cos(a) * 0.07, z: L * 0.5, sx: 0.04, sy: L, sz: 0.04, rx: Math.PI / 2 }, c); }
      g.add('cyl12', { z: 0.05, sx: 0.24, sy: 0.3, sz: 0.24, rx: Math.PI / 2 }, 0x4a4a4a); g.add('box', { y: -0.12, z: -0.1, sx: 0.2, sy: 0.22, sz: 0.35 }, c2);
      break;
    case 'launcher': g.add('cyl12', { z: -0.3, sx: 0.24, sy: L + 0.4, sz: 0.24, rx: Math.PI / 2 }, c); g.add('cyl12', { z: L * 0.7, sx: 0.28, sy: 0.08, sz: 0.28, rx: Math.PI / 2 }, 0x2a2a2a); g.add('box', { y: -0.18, sx: 0.08, sy: 0.2, sz: 0.1 }, c2); g.add('box', { y: 0.16, z: 0.1, sx: 0.06, sy: 0.08, sz: 0.2 }, 0x1a1a1a); break;
    case 'flamer': g.add('cyl12', { z: 0.0, sx: 0.12, sy: L, sz: 0.12, rx: Math.PI / 2 }, c); g.add('cyl12', { z: -0.2, y: -0.12, sx: 0.22, sy: 0.4, sz: 0.22 }, 0xa03020); g.add('cyl8', { z: L * 0.9, sx: 0.16, sy: 0.1, sz: 0.16, rx: Math.PI / 2 }, 0x3a3a3a); g.add('sphere', { z: L * 0.98, s: 0.06 }, 0x60a0ff, 0, 2); break;
    case 'crossbow': g.add('box', { z: 0.15, sx: 0.08, sy: 0.08, sz: L }, c2); seg(g, [-0.42, 0, 0.32], [0, 0, 0.48], 0.02, c); seg(g, [0.42, 0, 0.32], [0, 0, 0.48], 0.02, c); g.add('box', { z: 0.3, y: 0.05, sx: 0.84, sy: 0.005, sz: 0.005 }, 0xd8d0c0); break;
    case 'blade': g.add('cyl8', { z: 0.08, sx: 0.06, sy: 0.25, sz: 0.06, rx: Math.PI / 2 }, c2); g.add('box', { z: 0.21, sx: 0.16, sy: 0.04, sz: 0.04 }, 0x5a5a5a); g.add('box', { z: 0.24 + L / 2, y: 0.02, sx: 0.02, sy: 0.12, sz: L }, c); g.add('cone4', { z: 0.24 + L, y: 0.02, sx: 0.02, sy: 0.15, sz: 0.12, rx: Math.PI / 2 }, c); break;
    case 'blunt': g.add('cyl8', { z: 0, sx: 0.07, sy: L, sz: 0.07, rx: Math.PI / 2 }, c2); g.add(m.head > 0.25 ? 'box' : 'cyl12', { z: L, sx: m.head ?? 0.25, sy: m.head ?? 0.25, sz: (m.head ?? 0.25) * 1.4, rx: m.head > 0.25 ? 0 : Math.PI / 2 }, c); break;
    case 'chainsaw': g.add('box', { sx: 0.2, sy: 0.25, sz: 0.4 }, 0xb08020); g.add('box', { z: 0.2 + L / 2, sx: 0.05, sy: 0.16, sz: L }, c); for (let i = 0; i < 8; i++) g.add('box', { z: 0.25 + (i / 8) * L, y: 0.09, sx: 0.06, sy: 0.03, sz: 0.04 }, 0x5a5a5a); break;
    case 'hatchet': g.add('cyl8', { z: 0.05, sx: 0.06, sy: L, sz: 0.06, rx: Math.PI / 2 }, c2); g.add('box', { z: L * 0.92, y: 0.08, sx: 0.04, sy: 0.22, sz: 0.16 }, c); g.add('box', { z: L * 0.92, y: 0.19, sx: 0.035, sy: 0.04, sz: 0.24 }, 0xd0d0d8); break;
    case 'fist': g.add('ico2', { z: 0.05, sx: 0.3, sy: 0.3, sz: 0.38 }, c); g.add('cyl12', { z: -0.12, y: 0.15, sx: 0.12, sy: 0.35, sz: 0.12, rx: Math.PI / 2 }, c2); for (let i = 0; i < 4; i++) g.add('box', { x: (i - 1.5) * 0.07, z: 0.24, sx: 0.05, sy: 0.08, sz: 0.06 }, 0x8a8a8a); break;
    case 'spear': g.add('cyl8', { z: 0.2, sx: 0.05, sy: L, sz: 0.05, rx: Math.PI / 2 }, c2); g.add('cone4', { z: 0.2 + L, sx: 0.1, sy: 0.32, sz: 0.1, rx: Math.PI / 2 }, c); g.add('box', { z: 0.15 + L, sx: 0.07, sy: 0.07, sz: 0.1 }, 0x8a3a2a); break;
    case 'tesla': g.add('box', { z: 0.1, sx: 0.12, sy: 0.14, sz: L }, c); for (let i = 0; i < 3; i++) g.add('torus', { z: 0.1 + i * 0.15, s: 0.35 }, 0x60c0ff, 0, 1.4); g.add('sphere12', { z: 0.1 + L / 2 + 0.05, s: 0.1 }, 0xa0e0ff, 0, 2); break;
    default: g.add('box', { z: 0.1, sx: 0.08, sy: 0.12, sz: L }, c);
  }
  const mesh = new THREE.Mesh(g.build(), mat);
  mesh.castShadow = true;
  if (m.small) mesh.scale.setScalar(0.72);
  return mesh;
}

// --- Inventory icons: one geometry per item base (see render/icons.js) ---
const shifted = (g, m) => ({ add: (n, t, ...r) => g.add(n, { ...t, parent: t.parent ? t.parent.clone().premultiply(m) : m }, ...r) });
const TRINKET_MODEL = {
  dogtag: (g) => {
    g.add('boxb', { x: -0.06, y: 0.02, sx: 0.5, sy: 0.3, sz: 0.03, rz: 0.15 }, 0xb8b8b0); g.add('boxb', { x: 0.08, y: -0.08, z: 0.04, sx: 0.5, sy: 0.3, sz: 0.03, rz: -0.2 }, 0xa0a098);
    for (let i = 0; i < 3; i++) g.add('box', { x: 0.0 + i * 0.03, y: -0.06 + i * 0.05, z: 0.06, sx: 0.28 - i * 0.04, sy: 0.025, sz: 0.01, rz: -0.2 }, 0x5a5a52);
    for (let i = 0; i < 12; i++) { const a = -0.4 + i * 0.25; g.add('sphere', { x: -0.3 + Math.cos(a) * 0.35, y: 0.16 + Math.sin(a) * 0.2, s: 0.045 }, 0x9a9a90); }
  },
  lighter: (g) => { // cyl*, cone* and boxb templates grow up from their base; box/sphere/torus are centred
    g.add('boxb', { y: -0.28, sx: 0.3, sy: 0.4, sz: 0.14 }, 0xc0c0c8); g.add('boxb', { x: -0.12, y: 0.12, sx: 0.3, sy: 0.13, sz: 0.14, rz: 0.6 }, 0xb0b0b8);
    g.add('cyl8', { x: 0.06, y: 0.12, sx: 0.08, sy: 0.1, sz: 0.08 }, 0x6a6a6a); g.add('cone8', { x: 0.06, y: 0.22, sx: 0.12, sy: 0.26, sz: 0.12 }, 0xffa030, 0, 1.6);
    g.add('box', { y: -0.08, z: 0.075, sx: 0.12, sy: 0.12, sz: 0.01 }, 0x8a6a30);
  },
  watch: (g) => {
    for (const s of [-1, 1]) g.add('box', { y: s * 0.38, z: -0.04, sx: 0.2, sy: 0.34, sz: 0.04, rx: s * 0.35 }, 0x4a3020);
    g.add('cyl16', { z: -0.04, sx: 0.44, sy: 0.08, sz: 0.44, rx: Math.PI / 2 }, 0xa08850); g.add('cyl16', { z: 0.04, sx: 0.36, sy: 0.012, sz: 0.36, rx: Math.PI / 2 }, 0xf0e8d0, 0, 1.1);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.add('box', { x: Math.sin(a) * 0.14, y: Math.cos(a) * 0.14, z: 0.056, sx: 0.015, sy: i % 3 ? 0.025 : 0.045, sz: 0.004, rz: -a }, 0x2a2a2a); }
    g.add('box', { z: 0.06, y: 0.045, sx: 0.022, sy: 0.1, sz: 0.006 }, 0x1a1a1a); g.add('box', { z: 0.06, x: 0.04, y: 0.015, sx: 0.08, sy: 0.02, sz: 0.006, rz: 0.4 }, 0x1a1a1a);
    g.add('box', { z: 0.064, x: -0.02, y: -0.02, sx: 0.34, sy: 0.01, sz: 0.004, rz: 0.9 }, 0x7a7a7a); g.add('box', { z: 0.064, x: 0.04, y: -0.06, sx: 0.16, sy: 0.01, sz: 0.004, rz: -0.5 }, 0x7a7a7a);
    g.add('cyl8', { x: 0.27, sx: 0.06, sy: 0.06, sz: 0.06, rz: Math.PI / 2 }, 0xa08850);
  },
  photo: (g) => {
    g.add('box', { sx: 0.5, sy: 0.6, sz: 0.01, rz: 0.12 }, 0xd8ccb0); g.add('box', { z: 0.008, y: 0.04, sx: 0.4, sy: 0.42, sz: 0.01, rz: 0.12 }, 0x6a5a40);
    g.add('sphere', { z: 0.02, x: -0.06, y: 0.12, sx: 0.1, sy: 0.12, sz: 0.01 }, 0x9a8a68); g.add('sphere', { z: 0.02, x: 0.08, y: 0.1, sx: 0.09, sy: 0.11, sz: 0.01 }, 0x9a8a68);
    g.add('box', { z: 0.02, x: 0.0, y: -0.06, sx: 0.32, sy: 0.12, sz: 0.01, rz: 0.12 }, 0x8a7a5a); g.add('box', { z: 0.012, x: 0.16, y: 0.22, sx: 0.12, sy: 0.14, sz: 0.01, rz: 0.7 }, 0xc8bc9e);
  },
  rabbit: (g) => {
    g.add('sphere12', { y: -0.06, sx: 0.26, sy: 0.5, sz: 0.24, rz: -0.25, warp: 0.02 }, 0xd8ccb8); g.add('sphere12', { x: 0.08, y: -0.3, sx: 0.2, sy: 0.16, sz: 0.2 }, 0xc8bca8);
    g.add('cyl8', { x: -0.06, y: 0.16, sx: 0.14, sy: 0.1, sz: 0.14, rz: -0.25 }, 0xb09040); g.add('torus', { x: -0.1, y: 0.33, s: 0.22, ry: Math.PI / 2 }, 0xa8a8a0);
  },
  tooth: (g) => { // one curved fang on a cord
    g.add('cone8', { y: 0.03, sx: 0.24, sy: 0.4, sz: 0.2, rx: Math.PI, rz: 0.1 }, 0xe8dcc0);
    g.add('cone8', { x: 0.03, y: -0.3, sx: 0.13, sy: 0.2, sz: 0.11, rx: Math.PI, rz: 0.5 }, 0xd8c8a4);
    g.add('cyl8', { y: 0.02, sx: 0.26, sy: 0.07, sz: 0.22 }, 0x8a6a44); g.add('cyl8', { y: 0.08, sx: 0.18, sy: 0.05, sz: 0.16 }, 0x5a4030);
    g.add('torus', { y: 0.24, s: 0.3 }, 0x6a5a40);
  },
  chip: (g) => {
    g.add('box', { sx: 0.62, sy: 0.4, sz: 0.03 }, 0x2a6a34); g.add('box', { z: 0.03, sx: 0.26, sy: 0.22, sz: 0.04 }, 0x1a1a1c);
    for (let i = 0; i < 6; i++) g.add('box', { x: -0.28 + i * 0.03, y: 0.19, z: 0.02, sx: 0.015, sy: 0.04, sz: 0.01 }, 0xd8b040);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) g.add('box', { x: -0.1 + i * 0.065, y: s * 0.135, z: 0.03, sx: 0.025, sy: 0.04, sz: 0.01 }, 0xd8b040);
    g.add('box', { x: 0.2, y: -0.08, z: 0.025, sx: 0.08, sy: 0.08, sz: 0.03 }, 0x40c0ff, 0, 1.4); g.add('box', { x: -0.2, y: -0.1, z: 0.02, sx: 0.14, sy: 0.02, sz: 0.01 }, 0xb8a040);
  },
  medal: (g) => {
    g.add('box', { y: 0.2, sx: 0.24, sy: 0.3, sz: 0.02 }, 0x8a2a22); g.add('box', { y: 0.2, z: 0.012, sx: 0.06, sy: 0.3, sz: 0.01 }, 0xd8d0c0);
    g.add('cyl16', { y: -0.12, z: -0.025, sx: 0.36, sy: 0.05, sz: 0.36, rx: Math.PI / 2 }, 0x9a6a30); g.add('cyl8', { y: -0.12, z: 0.025, sx: 0.2, sy: 0.012, sz: 0.2, rx: Math.PI / 2 }, 0x7a4e20);
    g.add('cone4', { y: -0.12, z: 0.045, sx: 0.12, sy: 0.02, sz: 0.12, rx: Math.PI / 2 }, 0xb08040);
  },
};
export function buildItemGeometry(it) {
  const g = new GeoBuilder({ tex: true, texOf: it.kind === 'weapon' ? weaponTex : undefined, texDefault: TEX.gear });
  if (it.kind === 'armor') { // the outfit on a headless mannequin
    const A = ARMOR_LOOK[it.base] || ARMOR_LOOK.none, M = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
    playerLegs(A)(shifted(g, M(-0.14, 0.82, 0))); playerLegs(A)(shifted(g, M(0.14, 0.82, 0)));
    playerTorso(A, 'none', null, null, true)(g);
    playerArms(A, null)(shifted(g, M(0, 1.25, 0.05)));
  } else if (it.kind === 'helmet') playerHead(g, ARMOR_LOOK.none, it.base, null);
  else if (it.kind === 'trinket') (TRINKET_MODEL[it.base] || TRINKET_MODEL.dogtag)(g);
  return g;
}

export function simpleGeo(fn, opts) { const g = new GeoBuilder(opts); fn(g); return g.build(); }
