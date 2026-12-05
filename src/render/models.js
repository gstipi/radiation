// Procedural low-poly models for creatures, player, weapons and pickups.
// All models face +Z, feet at y=0.
import * as THREE from 'three';
import { GeoBuilder } from './geo.js';

const eye = 0xffe060, eyeRed = 0xff3020, eyeGreen = 0x9aff40, eyeCyan = 0x60ffff;

function legs4(g, w, l, h, c, t = 0.14) {
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) g.add('boxb', { x: sx * w, y: 0, z: sz * l, sx: t, sy: h, sz: t }, c);
}
function humanoid(g, o) {
  const { skin = 0x8a7a6a, cloth = 0x4a4038, pants = 0x3a3430, h = 1, w = 1, hunch = 0, head = skin, eyes = null, arms = true, armLen = 0.7 } = o;
  g.add('boxb', { x: -0.14 * w, y: 0, z: 0, sx: 0.2 * w, sy: 0.75 * h, sz: 0.22 }, pants);
  g.add('boxb', { x: 0.14 * w, y: 0, z: 0, sx: 0.2 * w, sy: 0.75 * h, sz: 0.22 }, pants);
  g.add('boxb', { x: 0, y: 0.72 * h, z: hunch * 0.15, sx: 0.55 * w, sy: 0.62 * h, sz: 0.32 * w, rx: hunch * 0.5 }, cloth);
  g.add('box', { x: 0, y: 1.5 * h - hunch * 0.12, z: 0.06 + hunch * 0.3, sx: 0.34, sy: 0.34, sz: 0.34 }, head);
  if (eyes) { g.add('box', { x: -0.08, y: 1.53 * h - hunch * 0.12, z: 0.24 + hunch * 0.3, sx: 0.07, sy: 0.05, sz: 0.02 }, eyes, 0, 2); g.add('box', { x: 0.08, y: 1.53 * h - hunch * 0.12, z: 0.24 + hunch * 0.3, sx: 0.07, sy: 0.05, sz: 0.02 }, eyes, 0, 2); }
  if (arms) for (const s of [-1, 1]) g.add('boxb', { x: s * 0.36 * w, y: (1.3 - armLen) * h, z: 0.1 + hunch * 0.2, sx: 0.15, sy: armLen * h, sz: 0.15, rx: -0.3 - hunch * 0.6 }, s < 0 ? cloth : skin);
}

export const ENEMY_MODELS = {
  radrat(g, p) {
    g.add('box', { y: 0.25, sx: 0.4, sy: 0.3, sz: 0.7 }, p.a ?? 0x6a5a50, 0.1);
    g.add('cone4', { y: 0.28, z: 0.35, sx: 0.3, sy: 0.35, sz: 0.25, rx: Math.PI / 2 }, p.b ?? 0x9a7a70);
    g.add('box', { y: 0.25, z: -0.6, sx: 0.06, sy: 0.06, sz: 0.6 }, 0xb08a80);
    g.add('box', { x: -0.1, y: 0.35, z: 0.52, sx: 0.05, sy: 0.05, sz: 0.02 }, eyeRed, 0, 2); g.add('box', { x: 0.1, y: 0.35, z: 0.52, sx: 0.05, sy: 0.05, sz: 0.02 }, eyeRed, 0, 2);
    legs4(g, 0.15, 0.22, 0.15, 0x3a3030, 0.08);
  },
  dog(g, p) {
    g.add('box', { y: 0.65, sx: 0.45, sy: 0.4, sz: 1.1 }, p.a ?? 0x7a5a4a, 0.1);
    g.add('box', { y: 0.8, z: 0.65, sx: 0.35, sy: 0.35, sz: 0.45 }, p.b ?? 0x8a6a5a);
    g.add('box', { y: 0.7, z: 0.95, sx: 0.22, sy: 0.18, sz: 0.3 }, 0x5a3a30);
    g.add('box', { y: 0.85, z: -0.1, sx: 0.5, sy: 0.12, sz: 0.6 }, 0xa04a40); // exposed flesh
    g.add('box', { x: -0.1, y: 0.88, z: 0.88, sx: 0.06, sy: 0.05, sz: 0.02 }, eyeRed, 0, 2); g.add('box', { x: 0.1, y: 0.88, z: 0.88, sx: 0.06, sy: 0.05, sz: 0.02 }, eyeRed, 0, 2);
    legs4(g, 0.17, 0.4, 0.5, 0x4a3a30, 0.12);
  },
  bloater(g, p) {
    g.add('ico1', { y: 0.9, sx: 1.4, sy: 1.3, sz: 1.3 }, p.a ?? 0x8a9a50, 0.1);
    for (let i = 0; i < 5; i++) g.add('sphere', { x: Math.sin(i * 1.3) * 0.55, y: 0.9 + Math.cos(i * 2.1) * 0.4, z: Math.cos(i * 1.3) * 0.5, s: 0.35 }, 0xc8d860, 0, 1.6);
    g.add('box', { y: 1.5, z: 0.4, sx: 0.3, sy: 0.25, sz: 0.25 }, 0x6a7040);
    legs4(g, 0.3, 0.2, 0.35, 0x5a5a30, 0.16);
  },
  roach(g, p) {
    g.add('ico', { y: 0.3, sx: 0.8, sy: 0.35, sz: 1.2 }, p.a ?? 0x4a2a1a, 0.1);
    g.add('box', { y: 0.3, z: 0.6, sx: 0.4, sy: 0.25, sz: 0.3 }, 0x3a2010);
    for (const s of [-1, 1]) { g.add('box', { x: s * 0.15, y: 0.4, z: 1.0, sx: 0.03, sy: 0.03, sz: 0.8, rx: -0.3, ry: s * 0.3 }, 0x2a1a10); for (let i = -1; i <= 1; i++) g.add('box', { x: s * 0.45, y: 0.15, z: i * 0.3, sx: 0.5, sy: 0.05, sz: 0.05, rz: s * 0.4 }, 0x2a1a10); }
  },
  spitter(g, p) {
    humanoid(g, { skin: p.a ?? 0x7a8a5a, cloth: 0x5a6a3a, pants: 0x4a4a30, hunch: 0.6, eyes: eyeGreen });
    g.add('sphere', { y: 1.35, z: -0.25, sx: 0.7, sy: 0.7, sz: 0.6 }, 0xb0d040, 0, 1.4);
  },
  brute(g, p) {
    humanoid(g, { skin: p.a ?? 0x8a6a5a, cloth: p.b ?? 0x8a6a5a, pants: 0x4a3a30, h: 1.5, w: 1.7, hunch: 0.5, eyes: eyeRed, armLen: 1.0 });
    g.add('box', { x: -0.7, y: 0.2, z: 0.3, sx: 0.4, sy: 0.45, sz: 0.4 }, 0x7a5a4a); g.add('box', { x: 0.7, y: 0.2, z: 0.3, sx: 0.4, sy: 0.45, sz: 0.4 }, 0x7a5a4a);
    for (let i = 0; i < 4; i++) g.add('cone4', { x: (i - 1.5) * 0.25, y: 2.0, z: -0.1, sx: 0.12, sy: 0.35, sz: 0.12 }, 0xd8d0b8);
  },
  mantis(g, p) {
    g.add('box', { y: 0.9, sx: 0.35, sy: 0.35, sz: 1.2, rx: -0.3 }, p.a ?? 0x4a7a3a, 0.1);
    g.add('box', { y: 1.4, z: 0.6, sx: 0.4, sy: 0.3, sz: 0.4 }, 0x5a8a4a);
    g.add('box', { x: -0.12, y: 1.45, z: 0.82, sx: 0.12, sy: 0.12, sz: 0.04 }, eyeRed, 0, 2); g.add('box', { x: 0.12, y: 1.45, z: 0.82, sx: 0.12, sy: 0.12, sz: 0.04 }, eyeRed, 0, 2);
    for (const s of [-1, 1]) { g.add('box', { x: s * 0.3, y: 1.1, z: 0.8, sx: 0.08, sy: 0.08, sz: 0.9, rx: 0.5 }, 0x6a9a4a); g.add('cone4', { x: s * 0.3, y: 0.8, z: 1.2, sx: 0.1, sy: 0.5, sz: 0.1, rx: 2.6 }, 0xd8e0a0); }
    legs4(g, 0.35, 0.35, 0.8, 0x3a5a2a, 0.07);
  },
  worm(g, p) {
    for (let i = 0; i < 5; i++) g.add('cyl8', { y: 0, z: -i * 0.55, sx: 1.1 - i * 0.12, sy: 1.6 - i * 0.25, sz: 1.1 - i * 0.12 }, i % 2 ? (p.a ?? 0x8a6a5a) : 0x7a5a4a, 0.08);
    g.add('cyl8', { y: 1.6, sx: 1.0, sy: 0.2, sz: 1.0 }, 0x3a1a1a);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.add('cone4', { x: Math.sin(a) * 0.4, y: 1.7, z: Math.cos(a) * 0.4, sx: 0.1, sy: 0.35, sz: 0.1 }, 0xe8e0d0); }
  },
  scav(g, p) {
    humanoid(g, { skin: 0x9a7a62, cloth: p.a ?? 0x5a4a3a, pants: 0x3a3a3a, head: 0x6a5a4a, eyes: 0x202020 });
    g.add('box', { x: 0.36, y: 0.55, z: 0.45, sx: 0.08, sy: 0.08, sz: 0.9, rx: -0.6 }, 0x6a6a6a);
  },
  gunner(g, p) {
    humanoid(g, { skin: 0x9a7a62, cloth: p.a ?? 0x6a3a2a, pants: 0x2a2a2a, head: 0x3a3a3a, eyes: eyeRed });
    g.add('box', { x: 0.2, y: 1.0, z: 0.45, sx: 0.1, sy: 0.14, sz: 0.85 }, 0x2a2a2a);
    for (let i = 0; i < 3; i++) g.add('cone4', { x: (i - 1) * 0.1, y: 1.66, z: -0.05, sx: 0.06, sy: 0.25, sz: 0.06 }, 0xb0a090); // mohawk spikes
  },
  shotgunner(g, p) {
    humanoid(g, { skin: 0x9a7a62, cloth: p.a ?? 0x4a4a3a, pants: 0x2a2a2a, head: 0x5a3a2a, w: 1.2, eyes: 0xffaa30 });
    g.add('box', { x: 0.25, y: 1.0, z: 0.45, sx: 0.14, sy: 0.14, sz: 0.7 }, 0x3a2a20);
    g.add('box', { y: 1.1, z: 0.05, sx: 0.7, sy: 0.4, sz: 0.4 }, 0x6a6a6a); // scrap armor
  },
  bomber(g, p) {
    humanoid(g, { skin: 0xb0a090, cloth: p.a ?? 0x8a2a22, pants: 0x5a1a1a, head: 0x8a2a22, eyes: eyeGreen });
    for (let i = 0; i < 4; i++) g.add('cyl6', { x: (i - 1.5) * 0.14, y: 0.85, z: 0.2, sx: 0.12, sy: 0.4, sz: 0.12 }, 0xc8a040, 0, 1.3);
  },
  enforcer(g, p) {
    humanoid(g, { skin: 0x9a7a62, cloth: p.a ?? 0x4a4a52, pants: 0x2a2a30, head: 0x5a5a62, w: 1.3, h: 1.15, eyes: eyeRed });
    g.add('box', { x: -0.2, y: 0.4, z: 0.6, sx: 1.1, sy: 1.5, sz: 0.12 }, 0x7a7a72, 0.05); // shield
    g.add('box', { x: -0.2, y: 1.15, z: 0.67, sx: 0.4, sy: 0.12, sz: 0.04 }, 0x202020);
  },
  sniper(g, p) {
    humanoid(g, { skin: 0x9a7a62, cloth: p.a ?? 0x5a5a3a, pants: 0x3a3a2a, head: 0x4a4a3a, eyes: eyeRed });
    g.add('box', { x: 0.2, y: 1.05, z: 0.65, sx: 0.08, sy: 0.1, sz: 1.4 }, 0x2a2a2a);
    g.add('cyl6', { x: 0.2, y: 1.15, z: 0.5, sx: 0.08, sy: 0.3, sz: 0.08, rx: Math.PI / 2 }, 0x1a1a1a);
  },
  drone(g, p) {
    g.add('box', { y: 0, sx: 0.6, sy: 0.25, sz: 0.6 }, p.a ?? 0x5a5a62, 0.05);
    g.add('box', { y: 0.05, z: 0.3, sx: 0.25, sy: 0.15, sz: 0.1 }, eyeRed, 0, 2);
    for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) { g.add('box', { x: x * 0.7, y: 0, z: z * 0.7, sx: 0.08, sy: 0.08, sz: 0.5, ry: Math.atan2(x, z) }, 0x3a3a3a); g.add('cyl8', { x, y: 0.1, z, sx: 0.5, sy: 0.03, sz: 0.5 }, 0x8a8a8a); }
    g.add('box', { y: -0.25, sx: 0.08, sy: 0.25, sz: 0.25 }, 0x2a2a2a);
  },
  sentry(g, p) {
    g.add('cyl8', { y: 0, sx: 1.2, sy: 0.5, sz: 1.2 }, 0x4a4a4a);
    g.add('cyl8', { y: 0.5, sx: 0.4, sy: 0.6, sz: 0.4 }, 0x3a3a3a);
    g.add('box', { y: 1.2, sx: 0.8, sy: 0.5, sz: 0.8 }, p.a ?? 0x8a7a30, 0.05);
    g.add('box', { x: -0.15, y: 1.25, z: 0.7, sx: 0.1, sy: 0.1, sz: 0.8 }, 0x1a1a1a); g.add('box', { x: 0.15, y: 1.25, z: 0.7, sx: 0.1, sy: 0.1, sz: 0.8 }, 0x1a1a1a);
    g.add('box', { y: 1.35, z: 0.41, sx: 0.3, sy: 0.08, sz: 0.02 }, eyeRed, 0, 2);
  },
  secbot(g, p) {
    g.add('boxb', { x: -0.25, y: 0, sx: 0.25, sy: 0.8, sz: 0.35 }, 0x3a3a3a); g.add('boxb', { x: 0.25, y: 0, sx: 0.25, sy: 0.8, sz: 0.35 }, 0x3a3a3a);
    g.add('boxb', { y: 0.75, sx: 0.9, sy: 0.8, sz: 0.6 }, p.a ?? 0xb0b0a8, 0.04);
    g.add('box', { y: 1.75, sx: 0.5, sy: 0.35, sz: 0.45 }, p.a ?? 0xb0b0a8);
    g.add('box', { y: 1.78, z: 0.23, sx: 0.36, sy: 0.08, sz: 0.02 }, eyeCyan, 0, 2);
    g.add('box', { x: 0.6, y: 1.1, z: 0.3, sx: 0.2, sy: 0.2, sz: 0.8 }, 0x2a2a2a); g.add('box', { x: -0.6, y: 1.1, z: 0.1, sx: 0.2, sy: 0.6, sz: 0.2 }, 0x2a2a2a);
  },
  spiderbot(g, p) {
    g.add('sphere', { y: 0.45, sx: 0.7, sy: 0.4, sz: 0.7 }, p.a ?? 0x5a5a5a);
    g.add('sphere', { y: 0.65, s: 0.25 }, eyeRed, 0, 2);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.5; g.add('box', { x: Math.sin(a) * 0.45, y: 0.3, z: Math.cos(a) * 0.45, sx: 0.06, sy: 0.06, sz: 0.6, ry: a, rx: 0.6 }, 0x2a2a2a); }
  },
  mech(g, p) {
    for (const s of [-1, 1]) { g.add('boxb', { x: s * 0.6, y: 0, sx: 0.4, sy: 1.6, sz: 0.5 }, 0x3a3a3a); g.add('box', { x: s * 0.6, y: 0.1, z: 0.2, sx: 0.6, sy: 0.2, sz: 1.0 }, 0x2a2a2a); }
    g.add('boxb', { y: 1.5, sx: 2.0, sy: 1.2, sz: 1.5 }, p.a ?? 0x6a6a50, 0.04);
    g.add('box', { y: 2.3, z: 0.6, sx: 0.8, sy: 0.4, sz: 0.3 }, 0x202020); g.add('box', { y: 2.3, z: 0.76, sx: 0.6, sy: 0.1, sz: 0.02 }, eyeRed, 0, 2);
    g.add('box', { x: -1.25, y: 2.0, z: 0.4, sx: 0.5, sy: 0.5, sz: 1.4 }, 0x4a4a3a); g.add('box', { x: 1.25, y: 2.0, z: 0.2, sx: 0.6, sy: 0.6, sz: 0.8 }, 0x4a4a3a);
    for (let i = 0; i < 4; i++) g.add('cyl6', { x: 1.1 + (i % 2) * 0.3, y: 2.1 + Math.floor(i / 2) * 0.25, z: 0.6, sx: 0.18, sy: 0.1, sz: 0.18, rx: Math.PI / 2 }, 0xff6020, 0, 1.3);
  },
  feral(g, p) { humanoid(g, { skin: p.a ?? 0x8a8a6a, cloth: p.b ?? 0x6a6a52, pants: 0x4a4a3a, hunch: 0.8, eyes: eyeGreen, armLen: 0.9 }); },
  husk(g, p) {
    humanoid(g, { skin: p.a ?? 0x6a6a5a, cloth: 0x4a4a42, pants: 0x3a3a32, w: 1.4, h: 1.1, hunch: 0.3, eyes: eyeGreen });
    for (let i = 0; i < 4; i++) g.add('sphere', { x: Math.sin(i * 1.7) * 0.3, y: 1.0 + i * 0.15, z: Math.cos(i * 1.7) * 0.2, s: 0.3 }, 0x9a8a50);
  },
  glowing(g, p) {
    humanoid(g, { skin: 0x9aff60, cloth: 0x6ac040, pants: 0x4a8030, h: 1.1, hunch: 0.2, head: 0xb0ff70, eyes: 0xffffff });
    g.add('sphere', { y: 1.1, s: 1.6 }, 0x4aff20, 0, 0.35);
  },
  wraith(g, p) {
    g.add('cone6', { y: 0, sx: 0.9, sy: 1.6, sz: 0.9, rx: Math.PI }, p.a ?? 0x5a6a6a); // trailing robe (inverted)
    g.add('cone6', { y: 0.2, sx: 0.8, sy: 1.4, sz: 0.8 }, 0x3a4a4a);
    g.add('box', { y: 1.7, sx: 0.35, sy: 0.4, sz: 0.35 }, 0xa0c0b0);
    g.add('box', { y: 1.72, z: 0.18, sx: 0.25, sy: 0.06, sz: 0.02 }, eyeCyan, 0, 2.5);
    for (const s of [-1, 1]) g.add('box', { x: s * 0.4, y: 1.0, z: 0.3, sx: 0.08, sy: 0.08, sz: 0.9, rx: -0.4 }, 0xa0c0b0);
  },
  hivenode(g, p) {
    g.add('cone8', { y: 0, sx: 2.6, sy: 2.6, sz: 2.6 }, p.a ?? 0x6a4a4a, 0.08);
    g.add('ico1', { y: 1.8, s: 1.4 }, 0x8a4a5a, 0.1);
    for (let i = 0; i < 6; i++) g.add('sphere', { x: Math.sin(i) * 0.9, y: 0.8 + (i % 3) * 0.5, z: Math.cos(i) * 0.9, s: 0.4 }, 0xffa040, 0, 1.6);
  },
  // --- bosses ---
  ratking(g, p) {
    ENEMY_MODELS.radrat(g, { a: 0x5a4a40, b: 0x8a6a60 });
    g.add('cone4', { x: 0, y: 0.5, z: 0.1, sx: 0.4, sy: 0.25, sz: 0.4 }, 0xd8b040, 0, 1.3); // crown
  },
  warlord(g, p) {
    humanoid(g, { skin: 0x9a7a62, cloth: 0x3a2a2a, pants: 0x1a1a1a, head: 0x2a2a2a, w: 1.6, h: 1.3, eyes: eyeRed });
    g.add('box', { y: 1.5, sx: 1.4, sy: 0.3, sz: 0.6 }, 0x6a6a6a); // shoulder plates
    g.add('cyl8', { x: 0.55, y: 1.1, z: 0.7, sx: 0.4, sy: 1.2, sz: 0.4, rx: Math.PI / 2 }, 0x2a2a2a); // minigun
    for (let i = 0; i < 5; i++) g.add('cone4', { x: (i - 2) * 0.12, y: 2.15, z: -0.05, sx: 0.08, sy: 0.4, sz: 0.08 }, 0xc04030);
  },
  behemoth(g, p) { ENEMY_MODELS.brute(g, { a: 0x6a5a4a, b: 0x5a4a3a }); g.add('box', { y: 1.6, z: -0.3, sx: 1.6, sy: 0.6, sz: 1.0 }, 0x4a3a30); },
  sentinel(g, p) { ENEMY_MODELS.mech(g, { a: 0x5a5a6a }); g.add('cyl8', { y: 2.7, sx: 0.4, sy: 0.6, sz: 0.4 }, 0x2a2a2a); g.add('sphere', { y: 3.3, s: 0.35 }, eyeRed, 0, 2); },
  broodmother(g, p) {
    g.add('ico1', { y: 0.8, z: -0.8, sx: 2.2, sy: 1.4, sz: 2.6 }, 0x5a3a4a, 0.08);
    for (let i = 0; i < 6; i++) g.add('sphere', { x: Math.sin(i) * 0.9, y: 1.0 + (i % 2) * 0.4, z: -1.2 + Math.cos(i) * 0.8, s: 0.45 }, 0xffa040, 0, 1.5);
    ENEMY_MODELS.mantis(g, { a: 0x6a4a5a });
  },
  frostworm(g, p) { ENEMY_MODELS.worm(g, { a: 0x8a9aaa }); for (let i = 0; i < 4; i++) g.add('cone4', { x: 0.5, y: 0.5 + i * 0.3, z: -i * 0.5, sx: 0.2, sy: 0.6, sz: 0.2, rz: -0.8 }, 0xa8d8f0); },
  radiant(g, p) {
    g.add('octa', { y: 2.2, sx: 2.2, sy: 3.2, sz: 2.2 }, 0x9aff40, 0, 1.5);
    g.add('ico1', { y: 2.2, s: 3.6 }, 0x2a4a20, 0.05);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.add('cone4', { x: Math.sin(a) * 1.6, y: 1.0, z: Math.cos(a) * 1.6, sx: 0.4, sy: 2.2, sz: 0.4, rx: Math.cos(a) * 0.5, rz: -Math.sin(a) * 0.5 }, 0x6ad030, 0, 1.2); }
  },
};

export function buildEnemyGeometry(model, pal = {}) {
  const g = new GeoBuilder();
  ENEMY_MODELS[model](g, pal);
  return g.build();
}

// --- Player rig ---
export function buildPlayer() {
  const root = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const mk = (fn) => { const g = new GeoBuilder(); fn(g); const m = new THREE.Mesh(g.build(), mat); m.castShadow = true; return m; };
  const body = new THREE.Group(); root.add(body);
  const legL = new THREE.Group(), legR = new THREE.Group();
  legL.position.set(-0.14, 0.78, 0); legR.position.set(0.14, 0.78, 0);
  const leg = (g) => { g.add('boxb', { y: -0.78, sx: 0.2, sy: 0.78, sz: 0.24 }, 0x3a3a32); g.add('box', { y: -0.72, z: 0.05, sx: 0.22, sy: 0.14, sz: 0.34 }, 0x2a221c); };
  legL.add(mk(leg)); legR.add(mk(leg));
  body.add(legL, legR);
  const torso = mk((g) => {
    g.add('boxb', { y: 0.74, sx: 0.56, sy: 0.64, sz: 0.34 }, 0x5a5238); // jacket
    g.add('box', { y: 1.0, z: 0.0, sx: 0.6, sy: 0.12, sz: 0.38, rz: 0.5 }, 0x3a2a20); // strap
    g.add('boxb', { y: 0.78, z: -0.3, sx: 0.46, sy: 0.55, sz: 0.28 }, 0x4a4030); // backpack
    g.add('cyl8', { y: 1.28, z: -0.3, sx: 0.5, sy: 0.18, sz: 0.18, rz: Math.PI / 2 }, 0x6a5a3a); // bedroll
    g.add('box', { y: 1.58, sx: 0.36, sy: 0.36, sz: 0.36 }, 0x6a6a5a); // hood
    g.add('box', { y: 1.54, z: 0.17, sx: 0.3, sy: 0.24, sz: 0.06 }, 0x2a2a2a); // mask
    g.add('box', { x: -0.08, y: 1.6, z: 0.2, sx: 0.1, sy: 0.08, sz: 0.02 }, 0xffc040, 0, 1.6); g.add('box', { x: 0.08, y: 1.6, z: 0.2, sx: 0.1, sy: 0.08, sz: 0.02 }, 0xffc040, 0, 1.6);
    g.add('cyl8', { y: 1.42, z: 0.26, sx: 0.14, sy: 0.12, sz: 0.14, rx: Math.PI / 2 }, 0x3a3a3a); // filter
  });
  body.add(torso);
  const arms = new THREE.Group(); arms.position.set(0, 1.25, 0.05); body.add(arms);
  arms.add(mk((g) => {
    g.add('box', { x: -0.33, y: -0.18, z: 0.18, sx: 0.14, sy: 0.14, sz: 0.5, rx: 0.2 }, 0x5a5238);
    g.add('box', { x: 0.33, y: -0.18, z: 0.18, sx: 0.14, sy: 0.14, sz: 0.5, rx: 0.2 }, 0x5a5238);
  }));
  const weaponSlot = new THREE.Group(); weaponSlot.position.set(0.1, -0.2, 0.42); arms.add(weaponSlot);
  // x-ray silhouette so the player stays visible behind buildings
  const xray = new THREE.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0.35, depthFunc: THREE.GreaterDepth, depthWrite: false });
  const sil = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.7, 8), xray); sil.position.y = 0.85; sil.renderOrder = 10; root.add(sil);
  return { root, body, legL, legR, arms, weaponSlot, mat };
}

// --- Weapon models ---
export function buildWeaponMesh(w, mat) {
  const g = new GeoBuilder(), m = w.model || {};
  const c = m.color ?? 0x2a2a2a, c2 = m.color2 ?? 0x5a4030, L = m.len ?? 0.6;
  switch (m.kind) {
    case 'pistol': g.add('box', { z: 0.1, sx: 0.08, sy: 0.12, sz: L }, c); g.add('box', { y: -0.12, z: -0.05, sx: 0.07, sy: 0.18, sz: 0.1, rx: 0.3 }, c2); break;
    case 'rifle': g.add('box', { z: L * 0.3, sx: 0.08, sy: 0.12, sz: L }, c); g.add('box', { z: -0.25, y: -0.04, sx: 0.08, sy: 0.16, sz: 0.4 }, c2); g.add('box', { z: 0.15, y: -0.14, sx: 0.06, sy: 0.18, sz: 0.1 }, c); if (m.scope) g.add('cyl8', { z: 0.2, y: 0.12, sx: 0.07, sy: 0.35, sz: 0.07, rx: Math.PI / 2 }, 0x1a1a1a); if (m.box) g.add('box', { y: -0.18, z: 0.15, sx: 0.18, sy: 0.18, sz: 0.2 }, 0x4a4a3a); break;
    case 'shotgun': g.add('box', { z: L * 0.3, sx: 0.1, sy: 0.1, sz: L }, c); g.add('box', { z: L * 0.25, y: -0.09, sx: 0.09, sy: 0.08, sz: L * 0.7 }, c2); g.add('box', { z: -0.25, y: -0.05, sx: 0.08, sy: 0.16, sz: 0.35 }, c2); break;
    case 'heavy': g.add('cyl8', { z: L * 0.5, sx: 0.2, sy: L, sz: 0.2, rx: Math.PI / 2 }, c); g.add('box', { y: -0.05, sx: 0.2, sy: 0.25, sz: 0.4 }, c2); break;
    case 'launcher': g.add('cyl8', { z: -0.3, sx: 0.24, sy: L + 0.4, sz: 0.24, rx: Math.PI / 2 }, c); g.add('box', { y: -0.18, sx: 0.08, sy: 0.2, sz: 0.1 }, c2); break;
    case 'flamer': g.add('cyl8', { z: 0.0, sx: 0.12, sy: L, sz: 0.12, rx: Math.PI / 2 }, c); g.add('cyl8', { z: -0.2, y: -0.12, sx: 0.22, sy: 0.4, sz: 0.22 }, 0xa03020); break;
    case 'crossbow': g.add('box', { z: 0.15, sx: 0.08, sy: 0.08, sz: L }, c2); g.add('box', { z: 0.4, sx: 0.8, sy: 0.04, sz: 0.06, rx: 0 }, c); break;
    case 'blade': g.add('box', { z: 0.08, sx: 0.06, sy: 0.06, sz: 0.25 }, c2); g.add('box', { z: 0.2 + L / 2, sx: 0.03, sy: 0.12, sz: L }, c); break;
    case 'blunt': g.add('cyl6', { z: 0, sx: 0.07, sy: L, sz: 0.07, rx: Math.PI / 2 }, c2); g.add('box', { z: L, sx: m.head ?? 0.25, sy: m.head ?? 0.25, sz: (m.head ?? 0.25) * 1.4 }, c); break;
    case 'chainsaw': g.add('box', { sx: 0.2, sy: 0.25, sz: 0.4 }, 0xb08020); g.add('box', { z: 0.2 + L / 2, sx: 0.05, sy: 0.14, sz: L }, c); break;
    case 'fist': g.add('box', { z: 0.05, sx: 0.28, sy: 0.28, sz: 0.35 }, c); g.add('cyl6', { z: -0.1, y: 0.15, sx: 0.1, sy: 0.3, sz: 0.1, rx: Math.PI / 2 }, c2); break;
    case 'spear': g.add('cyl6', { z: 0.2, sx: 0.05, sy: L, sz: 0.05, rx: Math.PI / 2 }, c2); g.add('cone4', { z: 0.2 + L, sx: 0.1, sy: 0.3, sz: 0.1, rx: Math.PI / 2 }, c); break;
    case 'tesla': g.add('box', { z: 0.1, sx: 0.12, sy: 0.14, sz: L }, c); for (let i = 0; i < 3; i++) g.add('torus', { z: 0.1 + i * 0.15, s: 0.35, rx: 0 }, 0x60c0ff, 0, 1.4); break;
    default: g.add('box', { z: 0.1, sx: 0.08, sy: 0.12, sz: L }, c);
  }
  const mesh = new THREE.Mesh(g.build(), mat);
  mesh.castShadow = true;
  return mesh;
}

export function simpleGeo(fn) { const g = new GeoBuilder(); fn(g); return g.build(); }
