// Procedural prop builders. Each adds geometry to `gb` (lit) or `glow` (unlit/emissive)
// and pushes colliders: {t:'c',x,z,r} circles or {t:'b',x,z,hw,hd} axis-aligned boxes.
import * as THREE from 'three';
const PI = Math.PI, H = PI / 2;
const _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _eu = new THREE.Euler();
// tapered branch/trunk segment from a to b (bottom radius r)
function limbSeg(gb, a, b, r, color, warp = 0) {
  _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = _d.length(); _d.normalize();
  _q.setFromUnitVectors(_up, _d); _eu.setFromQuaternion(_q, 'XYZ');
  gb.add('trunk', { x: a[0], y: a[1], z: a[2], sx: r * 2, sy: L, sz: r * 2, rx: _eu.x, ry: _eu.y, rz: _eu.z, warp: warp * r }, color, 0.06);
}

const C = {
  bark: 0x4a3c2e, barkDark: 0x2e261e, barkPale: 0x8a8070, leafDead: 0x6a6038, pine: 0x34442c, pineDark: 0x283422,
  rock: 0x77726a, rockDark: 0x5a564e, concrete: 0x8a8680, concreteDark: 0x6a6662, brick: 0x7a4a3a, brickDark: 0x5a3428,
  rust: 0x7a4a2a, rustDark: 0x5a3220, metal: 0x6a6a6e, metalDark: 0x45454a, wood: 0x6a5238, woodDark: 0x4a3828,
  yellow: 0xb89a2a, red: 0x8a2a22, teal: 0x2a6a6a, glass: 0x304048, bone: 0xd8d0b8, snow: 0xeef2f6,
  swamp: 0x3a4a28, moss: 0x4a6a2a, fungus: 0x9a6a8a, glowGreen: 0x8aff40, glowCyan: 0x40ffe0, glowPink: 0xff60c0, glowAmber: 0xffb040,
  sand: 0xc8a878, ice: 0xa8d8f0, jungle: 0x2a6a30, jungleLight: 0x4a9a40, cactus: 0x5a7a3a,
};
export const PROP_COLORS = C;

function snowCap(gb, b, x, y, z, s) { if (b.snow) gb.add('cone6', { x, y, z, sx: s, sy: s * 0.35, sz: s }, C.snow, 0.03); }

export const PROPS = {
  deadTree(gb, g, x, y, z, r, b, col) {
    const h = r.float(3.2, 6.2), ry = r.float(0, PI * 2);
    const c = r.chance(0.3) ? C.barkPale : C.bark;
    const top = [x + r.float(-0.5, 0.5), y + h, z + r.float(-0.5, 0.5)];
    limbSeg(gb, [x, y - 0.2, z], top, 0.26 + h * 0.025, c, 0.06);
    for (let i = 0; i < 3; i++) { const a = ry + i * 2.1; gb.add('cone4', { x: x + Math.sin(a) * 0.25, y: y - 0.05, z: z + Math.cos(a) * 0.25, sx: 0.35, sy: 0.6, sz: 0.25, rx: Math.cos(a) * 0.9, rz: -Math.sin(a) * 0.9, ry: a }, C.barkDark); } // roots
    const n = r.int(3, 5);
    for (let i = 0; i < n; i++) {
      const k = r.float(0.4, 0.92), a = ry + i * (6.283 / n) + r.float(-0.4, 0.4), bl = r.float(1.0, 2.2) * (1.1 - k * 0.5);
      const bx = x + (top[0] - x) * k, by = y + h * k, bz = z + (top[2] - z) * k;
      const end = [bx + Math.sin(a) * bl, by + bl * r.float(0.35, 0.8), bz + Math.cos(a) * bl];
      limbSeg(gb, [bx, by, bz], end, 0.08, c, 0.04);
      const a2 = a + r.float(-1, 1); limbSeg(gb, end, [end[0] + Math.sin(a2) * 0.6, end[1] + r.float(0.1, 0.5), end[2] + Math.cos(a2) * 0.6], 0.035, c);
    }
    if (b.snow) { snowCap(gb, b, top[0], top[1] - 0.1, top[2], 0.35); gb.add('cone6', { x, y: y - 0.1, z, sx: 1.4, sy: 0.3, sz: 1.4 }, C.snow); }
    col.push({ t: 'c', x, z, r: 0.35 });
  },
  pine(gb, g, x, y, z, r, b, col) {
    const h = r.float(4, 7.5), dead = r.chance(0.45);
    limbSeg(gb, [x, y - 0.2, z], [x, y + h * 0.9, z], 0.2, C.barkDark);
    for (let i = 0; i < 4; i++) { const s = 2.6 - i * 0.55; gb.add('cone8', { x, y: y + h * (0.18 + i * 0.18), z, sx: s, sy: h * 0.32, sz: s, ry: i * 0.7, warp: 0.12 }, dead ? (i % 2 ? C.leafDead : 0x5a5030) : (i % 2 ? C.pine : 0x3a4a30), 0.1); }
    col.push({ t: 'c', x, z, r: 0.45 });
  },
  snowPine(gb, g, x, y, z, r, b, col) {
    const h = r.float(4, 7.5);
    limbSeg(gb, [x, y - 0.2, z], [x, y + h * 0.9, z], 0.2, C.barkDark);
    for (let i = 0; i < 4; i++) {
      const s = 2.7 - i * 0.58;
      gb.add('cone8', { x, y: y + h * (0.18 + i * 0.18), z, sx: s, sy: h * 0.32, sz: s, ry: i * 0.7, warp: 0.1 }, C.pineDark, 0.08);
      gb.add('cone8', { x, y: y + h * (0.27 + i * 0.18), z, sx: s * 0.72, sy: h * 0.2, sz: s * 0.72, ry: i * 0.7 }, C.snow, 0.03);
    }
    col.push({ t: 'c', x, z, r: 0.45 });
  },
  rock(gb, g, x, y, z, r, b, col) {
    const s = r.float(0.6, 2.2), base = b.id === 'desert' ? 0xa08868 : b.id === 'tundra' ? 0x8a9098 : b.id === 'crater' ? 0x4a4842 : C.rock;
    const sx = s * r.float(0.8, 1.4), sy = s * r.float(0.5, 0.85), sz = s * r.float(0.8, 1.3), ry = r.float(0, 6);
    gb.add('ico1', { x, y: y + sy * 0.3, z, sx, sy, sz, ry, rx: r.float(-0.2, 0.2), warp: s * 0.14 }, base, 0.08);
    if (s > 1.1 && r.chance(0.6)) gb.add('ico1', { x: x + sx * 0.45, y: y + sy * 0.1, z: z + sz * 0.2, s: s * 0.45, ry, warp: s * 0.08 }, base, 0.1);
    if (b.snow) gb.add('ico1', { x, y: y + sy * 0.62, z, sx: sx * 0.85, sy: sy * 0.25, sz: sz * 0.85, ry, warp: s * 0.05 }, C.snow, 0.02);
    else if ((b.id === 'forest' || b.id === 'swamp' || b.id === 'jungle') && r.chance(0.6)) gb.add('ico1', { x, y: y + sy * 0.58, z, sx: sx * 0.75, sy: sy * 0.22, sz: sz * 0.75, ry, warp: s * 0.06 }, C.moss, 0.1);
    if (s > 1) col.push({ t: 'c', x, z, r: s * 0.5 });
  },
  stump(gb, g, x, y, z, r, b, col) {
    const h = r.float(0.4, 0.9);
    gb.add('trunk', { x, y: y - 0.1, z, sx: 0.8, sy: h, sz: 0.8, warp: 0.04 }, C.bark, 0.1);
    gb.add('cyl8', { x, y: y + h - 0.12, z, sx: 0.5, sy: 0.04, sz: 0.5 }, 0x8a7050);
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + r.float(0, 1); gb.add('cone4', { x: x + Math.sin(a) * 0.35, y: y - 0.05, z: z + Math.cos(a) * 0.35, sx: 0.3, sy: 0.5, sz: 0.2, rx: Math.cos(a) * 1.0, rz: -Math.sin(a) * 1.0 }, C.barkDark); }
    col.push({ t: 'c', x, z, r: 0.4 });
  },
  bush(gb, g, x, y, z, r, b) {
    const c = b.id === 'suburbs' ? 0x6a6238 : b.id === 'jungle' ? C.jungle : b.id === 'tundra' ? 0x5a6058 : 0x5a5a32;
    for (let i = 0; i < r.int(3, 5); i++) gb.add('ico1', { x: x + r.float(-0.55, 0.55), y: y + 0.25, z: z + r.float(-0.55, 0.55), s: r.float(0.55, 1.0), sy: r.float(0.45, 0.75), warp: 0.1 }, c, 0.15);
    for (let i = 0; i < 3; i++) { const a = r.float(0, 6.28); limbSeg(gb, [x, y, z], [x + Math.sin(a) * 0.8, y + r.float(0.5, 1), z + Math.cos(a) * 0.8], 0.02, C.barkDark); }
  },
  log(gb, g, x, y, z, r, b, col) {
    const ry = r.chance(0.5) ? 0 : H, l = r.float(3, 5);
    gb.add('cyl6', { x, y: y + 0.35, z, sx: 0.6, sy: l, sz: 0.6, rz: H, ry, parent: null }, C.bark, 0.1);
    // cylinder rotated around z lies along x; offset so center is at x
    col.push(ry === 0 ? { t: 'b', x: x - l / 2, z, hw: l / 2, hd: 0.35 } : { t: 'b', x, z: z + l / 2, hw: 0.35, hd: l / 2 });
  },
  house(gb, g, x, y, z, r, b, col) { building(gb, g, x, y, z, r, b, col, r.float(5, 7), r.float(5, 7), r.float(2.6, 3.4), r.chance(0.5) ? C.brick : 0x8a7a62, true); },
  cabin(gb, g, x, y, z, r, b, col) { building(gb, g, x, y, z, r, b, col, r.float(4, 5), r.float(4, 5), 2.4, C.wood, true); },
  shack(gb, g, x, y, z, r, b, col) { building(gb, g, x, y, z, r, b, col, r.float(3.5, 4.5), r.float(3.5, 4.5), 2.2, r.chance(0.5) ? C.rust : C.metalDark, true); },
  tower(gb, g, x, y, z, r, b, col) {
    const w = r.float(7, 11), d = r.float(7, 11), floors = r.int(2, 4), fh = 3;
    const c = r.pick([C.concrete, C.brick, 0x7a7468, 0x6a6a70]);
    building(gb, g, x, y, z, r, b, col, w, d, fh, c, false);
    // upper floors: shrinking broken shells
    for (let f = 1; f < floors; f++) {
      const k = 1 - f * 0.08, fy = y + f * fh;
      const sides = [[0, -d / 2 * k, w * k, 0.4], [0, d / 2 * k, w * k, 0.4], [-w / 2 * k, 0, 0.4, d * k], [w / 2 * k, 0, 0.4, d * k]];
      for (const [ox, oz, sw, sd] of sides) {
        if (r.chance(0.25)) continue;
        const hh = fh * r.float(0.5, 1);
        gb.add('boxb', { x: x + ox, y: fy, z: z + oz, sx: sw * r.float(0.5, 1), sy: hh, sz: sd }, c, 0.08);
        // windows
        if (sw > 1) for (let wx = -sw / 2 + 1; wx < sw / 2 - 0.5; wx += 1.8) gb.add('box', { x: x + ox + wx, y: fy + hh * 0.55, z: z + oz + (oz < 0 ? -0.22 : 0.22), sx: 0.8, sy: 0.9, sz: 0.06 }, C.glass);
      }
      gb.add('boxb', { x: x + r.float(-1, 1), y: fy - 0.2, z: z + r.float(-1, 1), sx: w * k * r.float(0.5, 0.9), sy: 0.25, sz: d * k * r.float(0.5, 0.9) }, C.concreteDark);
    }
  },
  ruinWall(gb, g, x, y, z, r, b, col) {
    const horiz = r.chance(0.5), l = r.float(3, 7), h = r.float(1.2, 3.2), c = r.pick([C.concrete, C.brick, C.concreteDark]);
    const segs = r.int(1, 3);
    for (let i = 0; i < segs; i++) {
      const sl = l / segs, o = -l / 2 + sl * (i + 0.5), sh = h * r.float(0.5, 1);
      const px = horiz ? x + o : x, pz = horiz ? z : z + o;
      gb.add('boxb', { x: px, y, z: pz, sx: horiz ? sl * 0.95 : 0.45, sy: sh, sz: horiz ? 0.45 : sl * 0.95 }, c, 0.1);
      col.push({ t: 'b', x: px, z: pz, hw: horiz ? sl / 2 : 0.25, hd: horiz ? 0.25 : sl / 2 });
    }
    gb.add('box', { x: x + r.float(-1, 1), y: y + 0.15, z: z + r.float(-1, 1), sx: 0.8, sy: 0.3, sz: 0.6, ry: r.float(0, 3) }, c);
  },
  concrete(gb, g, x, y, z, r, b, col) {
    const s = r.float(0.8, 1.5);
    gb.add('boxb', { x, y, z, sx: s * 1.6, sy: s * 0.8, sz: s, ry: r.float(-0.4, 0.4), rz: r.float(-0.1, 0.1) }, C.concreteDark, 0.1);
    col.push({ t: 'c', x, z, r: s * 0.7 });
  },
  rubble(gb, g, x, y, z, r, b) {
    for (let i = 0; i < r.int(3, 7); i++) gb.add(r.chance(0.5) ? 'box' : 'dode', { x: x + r.float(-1.2, 1.2), y: y + 0.1, z: z + r.float(-1.2, 1.2), s: r.float(0.2, 0.6), ry: r.float(0, 3), rx: r.float(0, 1) }, r.pick([C.concrete, C.brick, C.rockDark]), 0.12);
  },
  car(gb, g, x, y, z, r, b, col) {
    const ry = r.float(0, PI * 2), c = r.pick([C.rust, 0x5a6a70, 0x7a3a30, 0x4a5a4a, 0x8a8a7a, 0x3a4a6a]);
    const M = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(r.float(-0.04, 0.04), ry, r.float(-0.05, 0.05))), new THREE.Vector3(1, 1, 1));
    const A = (tpl, t, col, j = 0) => gb.add(tpl, { ...t, parent: M }, col, j);
    A('boxb', { y: 0.32, sx: 1.8, sy: 0.55, sz: 4.1 }, c, 0.08); // body
    A('box', { y: 0.86, z: 1.35, sx: 1.72, sy: 0.12, sz: 1.3, rx: 0.06 }, c, 0.08); // hood
    A('box', { y: 0.86, z: -1.55, sx: 1.72, sy: 0.12, sz: 0.9 }, c, 0.08); // trunk lid
    A('boxb', { y: 0.86, z: -0.25, sx: 1.62, sy: 0.55, sz: 1.9 }, c, 0.08); // cabin
    A('box', { y: 1.43, z: -0.25, sx: 1.5, sy: 0.08, sz: 1.5 }, c, 0.08); // roof
    A('box', { y: 1.15, z: 0.78, sx: 1.5, sy: 0.42, sz: 0.06, rx: -0.55 }, C.glass); // windshield
    A('box', { y: 1.15, z: -1.25, sx: 1.5, sy: 0.38, sz: 0.06, rx: 0.5 }, C.glass);
    for (const sd of [-1, 1]) A('box', { x: sd * 0.84, y: 1.12, z: -0.25, sx: 0.04, sy: 0.32, sz: 1.5 }, C.glass);
    A('box', { y: 0.38, z: 2.08, sx: 1.9, sy: 0.18, sz: 0.12 }, 0x5a5a5a); A('box', { y: 0.38, z: -2.08, sx: 1.9, sy: 0.18, sz: 0.12 }, 0x5a5a5a); // bumpers
    for (const sd of [-1, 1]) { A('box', { x: sd * 0.62, y: 0.68, z: 2.06, sx: 0.32, sy: 0.16, sz: 0.04 }, 0xc8c0a0); A('box', { x: sd * 0.68, y: 0.68, z: -2.06, sx: 0.28, sy: 0.12, sz: 0.04 }, 0x7a2018); }
    for (let i = 0; i < 3; i++) A('box', { x: r.float(-0.7, 0.7), y: r.float(0.5, 0.9), z: r.float(-1.6, 1.6), sx: 0.06, sy: r.float(0.2, 0.4), sz: r.float(0.3, 0.6) }, C.rustDark); // rust patches
    for (const [wx, wz] of [[-0.86, 1.3], [0.86, 1.3], [-0.86, -1.3], [0.86, -1.3]]) {
      const flat = r.chance(0.3) ? 0.12 : 0;
      A('cyl12', { x: wx + (wx < 0 ? -0.12 : 0.12), y: 0.36 - flat, z: wz, sx: 0.66, sy: 0.24, sz: 0.66, rz: H }, 0x1a1a1a);
      A('cyl8', { x: wx + (wx < 0 ? -0.25 : 0.25), y: 0.36 - flat, z: wz, sx: 0.3, sy: 0.02, sz: 0.3, rz: H }, 0x7a7a7a);
    }
    if (r.chance(0.3)) A('box', { x: 0.4, y: 1.0, z: 1.6, sx: 0.5, sy: 0.04, sz: 0.4, rz: 0.6 }, c); // sprung hood panel
    if (b.snow) A('boxb', { y: 1.16, z: -0.25, sx: 1.5, sy: 0.12, sz: 1.9 }, C.snow);
    const P = (lx, lz) => [x + lx * Math.cos(ry) + lz * Math.sin(ry), z - lx * Math.sin(ry) + lz * Math.cos(ry)];
    const a = P(0, 1.1), bb = P(0, -1.1);
    col.push({ t: 'c', x: a[0], z: a[1], r: 1.05 }, { t: 'c', x: bb[0], z: bb[1], r: 1.05 });
  },
  bus(gb, g, x, y, z, r, b, col) {
    const along = r.chance(0.5), c = r.pick([C.yellow, 0x6a7a8a, C.rust]);
    gb.add('boxb', { x, y: y + 0.4, z, sx: along ? 9 : 2.5, sy: 2.4, sz: along ? 2.5 : 9, rz: along ? r.float(-0.05, 0.05) : 0 }, c, 0.08);
    gb.add('box', { x, y: y + 2, z, sx: along ? 8.4 : 2.56, sy: 0.6, sz: along ? 2.56 : 8.4 }, C.glass);
    col.push({ t: 'b', x, z, hw: along ? 4.5 : 1.25, hd: along ? 1.25 : 4.5 });
  },
  fence(gb, g, x, y, z, r, b, col) {
    const horiz = r.chance(0.5), n = r.int(3, 6), c = r.chance(0.5) ? C.wood : C.metalDark;
    for (let i = 0; i < n; i++) {
      if (r.chance(0.2)) continue;
      const o = (i - n / 2) * 1.2, px = horiz ? x + o : x, pz = horiz ? z : z + o;
      gb.add('boxb', { x: px, y, z: pz, sx: 0.12, sy: 1.2, sz: 0.12 }, c);
      gb.add('box', { x: px + (horiz ? 0.6 : 0), y: y + 0.8, z: pz + (horiz ? 0 : 0.6), sx: horiz ? 1.2 : 0.06, sy: 0.15, sz: horiz ? 0.06 : 1.2, rz: r.float(-0.1, 0.1) }, c);
    }
  },
  barrel(gb, g, x, y, z, r, b, col, meta) {
    const n = r.int(1, 3), toxic = r.chance(0.45);
    for (let i = 0; i < n; i++) {
      const px = x + i * 0.7 - 0.5, pz = z + r.float(-0.3, 0.3), tipped = r.chance(0.2);
      gb.add('cyl8', { x: px, y: y + (tipped ? 0.3 : 0), z: pz, sx: 0.6, sy: 0.9, sz: 0.6, rz: tipped ? H : 0 }, toxic ? C.yellow : C.rust, 0.1);
      if (toxic) { g.add('disc', { x: px + (tipped ? 0.6 : 0), y: y + 0.03, z: pz, s: 1.2 }, C.glowGreen); }
    }
    col.push({ t: 'c', x, z, r: 0.6 });
    if (toxic) meta.hazards.push({ x, z, r: 2.5, rad: 4 });
  },
  lamp(gb, g, x, y, z, r, b, col) {
    const lean = r.float(-0.25, 0.25);
    gb.add('cyl6', { x, y, z, sx: 0.15, sy: 5, sz: 0.15, rz: lean }, C.metalDark);
    gb.add('box', { x: x - lean * 5, y: y + 4.9, z: z + 0.4, sx: 0.25, sy: 0.18, sz: 1 }, C.metalDark);
    col.push({ t: 'c', x, z, r: 0.2 });
  },
  swampTree(gb, g, x, y, z, r, b, col) {
    const h = r.float(3, 5.5);
    gb.add('cyl6', { x, y, z, sx: 0.5, sy: h, sz: 0.5, rz: r.float(-0.15, 0.15) }, C.barkDark, 0.1);
    for (let i = 0; i < 4; i++) { const a = i * H + r.float(0, 1); gb.add('cyl6', { x: x + Math.sin(a) * 0.5, y: y - 0.1, z: z + Math.cos(a) * 0.5, sx: 0.2, sy: 1.1, sz: 0.2, rx: Math.cos(a) * 0.9, rz: -Math.sin(a) * 0.9 }, C.barkDark); }
    for (let i = 0; i < 3; i++) gb.add('ico', { x: x + r.float(-1, 1), y: y + h + r.float(-0.5, 0.3), z: z + r.float(-1, 1), s: r.float(1.4, 2.2), sy: 0.7 }, C.swamp, 0.15);
    for (let i = 0; i < 3; i++) gb.add('box', { x: x + r.float(-1.2, 1.2), y: y + h - 1, z: z + r.float(-1.2, 1.2), sx: 0.06, sy: 1.8, sz: 0.06 }, C.moss);
    col.push({ t: 'c', x, z, r: 0.5 });
  },
  reed(gb, g, x, y, z, r, b) {
    for (let i = 0; i < r.int(4, 8); i++) gb.add('box', { x: x + r.float(-0.6, 0.6), y: y + 0.5, z: z + r.float(-0.6, 0.6), sx: 0.06, sy: r.float(0.8, 1.6), sz: 0.06, rx: r.float(-0.2, 0.2), rz: r.float(-0.2, 0.2) }, r.chance(0.5) ? C.moss : 0x7a7a3a);
  },
  mushroom(gb, g, x, y, z, r, b) {
    for (let i = 0; i < r.int(2, 5); i++) {
      const px = x + r.float(-0.8, 0.8), pz = z + r.float(-0.8, 0.8), h = r.float(0.3, 0.8);
      gb.add('cyl6', { x: px, y, z: pz, sx: 0.12, sy: h, sz: 0.12 }, C.bone);
      g.add('cone6', { x: px, y: y + h, z: pz, sx: 0.5, sy: 0.25, sz: 0.5 }, b.id === 'swamp' ? C.glowGreen : C.glowCyan);
    }
  },
  mesa(gb, g, x, y, z, r, b, col) {
    const w = r.float(4, 8), d = r.float(4, 8), h = r.float(3, 6);
    gb.add('boxb', { x, y: y - 0.2, z, sx: w, sy: h, sz: d }, 0xb08a62, 0.06);
    gb.add('boxb', { x, y: y + h - 0.2, z, sx: w * 0.8, sy: h * 0.35, sz: d * 0.8 }, 0xa07a52, 0.06);
    gb.add('boxb', { x: x + w * 0.4, y: y - 0.2, z: z + d * 0.4, sx: w * 0.4, sy: h * 0.6, sz: d * 0.4 }, 0xb89470, 0.06);
    col.push({ t: 'b', x, z, hw: w / 2, hd: d / 2 });
    col.push({ t: 'c', x: x + w * 0.4, z: z + d * 0.4, r: Math.min(w, d) * 0.25 });
  },
  bones(gb, g, x, y, z, r, b) {
    const big = r.chance(0.3);
    if (big) { // ribcage of a huge beast
      for (let i = 0; i < 6; i++) gb.add('torus', { x: x + i * 0.7 - 1.75, y: y + 0.6, z, s: 2.2, ry: H, rz: 0 }, C.bone, 0.08);
      gb.add('ico', { x: x + 2.6, y: y + 0.5, z, sx: 1.4, sy: 0.9, sz: 1 }, C.bone);
    } else for (let i = 0; i < 4; i++) gb.add('cyl6', { x: x + r.float(-1, 1), y: y + 0.08, z: z + r.float(-1, 1), sx: 0.12, sy: r.float(0.5, 1.2), sz: 0.12, rz: H, ry: r.float(0, 3) }, C.bone);
  },
  cactus(gb, g, x, y, z, r, b, col) {
    const h = r.float(1.8, 3.5), dead = r.chance(0.4), c = dead ? 0x8a7a52 : C.cactus;
    gb.add('cyl8', { x, y, z, sx: 0.5, sy: h, sz: 0.5 }, c, 0.08);
    for (let i = 0; i < r.int(1, 2); i++) { const sd = r.sign(); gb.add('cyl8', { x: x + sd * 0.45, y: y + h * 0.4, z, sx: 0.35, sy: 0.6, sz: 0.35, rz: H }, c); gb.add('cyl8', { x: x + sd * 0.75, y: y + h * 0.4, z, sx: 0.35, sy: h * 0.4, sz: 0.35 }, c); }
    col.push({ t: 'c', x, z, r: 0.35 });
  },
  pylon(gb, g, x, y, z, r, b, col) {
    const h = r.float(9, 12), tilt = r.chance(0.3) ? r.float(-0.25, 0.25) : 0;
    for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) gb.add('box', { x: x + ox * 0.6, y: y + h / 2, z: z + oz * 0.6, sx: 0.15, sy: h, sz: 0.15, rx: -oz * 0.08, rz: ox * 0.08 + tilt }, C.metalDark);
    for (let i = 1; i < 5; i++) gb.add('box', { x: x + tilt * -i * 2, y: y + (h / 5) * i, z, sx: 1.4 - i * 0.15, sy: 0.1, sz: 1.4 - i * 0.15 }, C.metalDark);
    gb.add('box', { x: x - tilt * h, y: y + h - 1, z, sx: 4, sy: 0.15, sz: 0.2 }, C.metalDark);
    col.push({ t: 'c', x, z, r: 0.9 });
  },
  tank(gb, g, x, y, z, r, b, col) {
    const rad = r.float(1.5, 2.6), h = r.float(2.5, 5);
    gb.add('cyl12', { x, y, z, sx: rad * 2, sy: h, sz: rad * 2 }, r.chance(0.5) ? C.rust : 0x8a8a82, 0.08);
    gb.add('cone8', { x, y: y + h, z, sx: rad * 2, sy: 0.6, sz: rad * 2 }, C.rustDark);
    gb.add('box', { x: x + rad, y: y + h / 2, z, sx: 0.1, sy: h, sz: 0.4 }, C.metalDark);
    col.push({ t: 'c', x, z, r: rad });
  },
  pipe(gb, g, x, y, z, r, b, col) {
    const horiz = r.chance(0.5), l = r.float(5, 10), elev = r.chance(0.5) ? 1.4 : 0.5;
    gb.add('cyl8', { x: horiz ? x - l / 2 : x, y: y + elev, z: horiz ? z : z - l / 2, sx: 0.8, sy: l, sz: 0.8, rz: horiz ? -H : 0, rx: horiz ? 0 : H }, C.rust, 0.08);
    for (let i = 0; i <= 2; i++) { const o = -l / 2 + (l / 2) * i; gb.add('boxb', { x: horiz ? x + o : x, y, z: horiz ? z : z + o, sx: 0.3, sy: elev, sz: 0.3 }, C.metalDark); }
    if (elev < 1) col.push({ t: 'b', x, z, hw: horiz ? l / 2 : 0.4, hd: horiz ? 0.4 : l / 2 });
  },
  scrapPile(gb, g, x, y, z, r, b, col) {
    for (let i = 0; i < r.int(5, 9); i++) gb.add(r.pick(['box', 'cyl6', 'dode', 'tetra']), { x: x + r.float(-1.5, 1.5), y: y + r.float(0, 1.2), z: z + r.float(-1.5, 1.5), s: r.float(0.4, 1.3), rx: r.float(0, 3), ry: r.float(0, 3), rz: r.float(0, 3) }, r.pick([C.rust, C.metal, C.metalDark, C.rustDark, C.yellow]), 0.1);
    col.push({ t: 'c', x, z, r: 1.6 });
  },
  container(gb, g, x, y, z, r, b, col) {
    const along = r.chance(0.5), c = r.pick([C.rust, C.teal, C.red, 0x2a4a7a, C.yellow]), stack = r.chance(0.3);
    gb.add('boxb', { x, y, z, sx: along ? 6 : 2.4, sy: 2.5, sz: along ? 2.4 : 6 }, c, 0.06);
    for (let i = -2; i <= 2; i++) gb.add('box', { x: along ? x + i * 1.2 : x + 1.22, y: y + 1.25, z: along ? z + 1.22 : z + i * 1.2, sx: along ? 0.1 : 0.04, sy: 2.3, sz: along ? 0.04 : 0.1 }, C.metalDark);
    if (stack) gb.add('boxb', { x: x + r.float(-0.4, 0.4), y: y + 2.5, z: z + r.float(-0.4, 0.4), sx: along ? 6 : 2.4, sy: 2.5, sz: along ? 2.4 : 6 }, r.pick([C.rust, C.teal, C.red]), 0.06);
    col.push({ t: 'b', x, z, hw: along ? 3 : 1.2, hd: along ? 1.2 : 3 });
  },
  chimney(gb, g, x, y, z, r, b, col) {
    const h = r.float(10, 16);
    gb.add('cyl8', { x, y, z, sx: 2, sy: h, sz: 2 }, C.brickDark, 0.06);
    gb.add('cyl8', { x, y: y + h * 0.8, z, sx: 2.1, sy: 0.6, sz: 2.1 }, C.red);
    col.push({ t: 'c', x, z, r: 1 });
  },
  crane(gb, g, x, y, z, r, b, col) {
    const h = 12;
    gb.add('boxb', { x, y, z, sx: 1, sy: h, sz: 1 }, C.yellow, 0.05);
    gb.add('box', { x: x + 4, y: y + h, z, sx: 11, sy: 0.6, sz: 0.6 }, C.yellow);
    gb.add('box', { x: x + 8, y: y + h - 3, z, sx: 0.05, sy: 6, sz: 0.05 }, C.metalDark);
    col.push({ t: 'c', x, z, r: 0.8 });
  },
  iceShard(gb, g, x, y, z, r, b, col) {
    for (let i = 0; i < r.int(2, 4); i++) gb.add('cone4', { x: x + r.float(-0.8, 0.8), y, z: z + r.float(-0.8, 0.8), sx: r.float(0.5, 1), sy: r.float(1.5, 3.5), sz: r.float(0.5, 1), rx: r.float(-0.3, 0.3), rz: r.float(-0.3, 0.3) }, C.ice, 0.1);
    col.push({ t: 'c', x, z, r: 0.8 });
  },
  giantMushroom(gb, g, x, y, z, r, b, col) {
    const h = r.float(3, 6), cap = r.float(2.5, 4.5), glow = r.pick([C.glowCyan, C.glowPink, C.glowGreen]);
    gb.add('cyl8', { x, y, z, sx: 0.6, sy: h, sz: 0.6 }, 0xd8d0c0, 0.06);
    gb.add('sphere', { x, y: y + h, z, sx: cap, sy: cap * 0.4, sz: cap }, C.fungus, 0.15);
    for (let i = 0; i < 5; i++) g.add('sphere', { x: x + r.float(-cap / 2.5, cap / 2.5), y: y + h + cap * 0.17, z: z + r.float(-cap / 2.5, cap / 2.5), s: r.float(0.2, 0.45) }, glow);
    col.push({ t: 'c', x, z, r: 0.5 });
  },
  vineTree(gb, g, x, y, z, r, b, col) {
    const h = r.float(5, 8);
    gb.add('cyl8', { x, y, z, sx: 0.8, sy: h, sz: 0.8 }, 0x3a3020, 0.1);
    for (let i = 0; i < 4; i++) gb.add('ico', { x: x + r.float(-1.5, 1.5), y: y + h + r.float(-1, 0.5), z: z + r.float(-1.5, 1.5), s: r.float(2, 3.2), sy: r.float(1, 1.6) }, r.chance(0.5) ? C.jungle : C.jungleLight, 0.15);
    for (let i = 0; i < 4; i++) gb.add('box', { x: x + r.float(-2, 2), y: y + h * 0.6, z: z + r.float(-2, 2), sx: 0.07, sy: h * 0.6, sz: 0.07 }, C.jungle);
    if (r.chance(0.4)) g.add('sphere', { x: x + r.float(-1, 1), y: y + h * 0.7, z: z + r.float(-1, 1), s: 0.35 }, C.glowPink);
    col.push({ t: 'c', x, z, r: 0.6 });
  },
  fern(gb, g, x, y, z, r, b) {
    for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2 + r.float(0, 1); gb.add('box', { x: x + Math.sin(a) * 0.5, y: y + 0.35, z: z + Math.cos(a) * 0.5, sx: 0.4, sy: 0.05, sz: 1.3, ry: a, rx: -0.6 }, r.chance(0.5) ? C.jungle : C.jungleLight, 0.15); }
  },
  pod(gb, g, x, y, z, r, b, col, meta) {
    gb.add('sphere', { x, y: y + 0.6, z, sx: 1.2, sy: 1.5, sz: 1.2 }, 0x6a4a5a, 0.1);
    g.add('sphere', { x, y: y + 1.1, z, s: 0.6 }, C.glowPink);
    col.push({ t: 'c', x, z, r: 0.6 });
  },
  hive(gb, g, x, y, z, r, b, col) {
    gb.add('cone8', { x, y, z, sx: 3, sy: 4, sz: 3 }, 0x5a4a3a, 0.1);
    for (let i = 0; i < 4; i++) g.add('sphere', { x: x + r.float(-0.8, 0.8), y: y + r.float(0.5, 2.5), z: z + r.float(-0.8, 0.8), s: 0.35 }, C.glowAmber);
    col.push({ t: 'c', x, z, r: 1.4 });
  },
  crystal(gb, g, x, y, z, r, b, col, meta) {
    for (let i = 0; i < r.int(2, 5); i++) g.add(r.chance(0.5) ? 'octa' : 'cone4', { x: x + r.float(-0.9, 0.9), y: y + r.float(0, 0.3), z: z + r.float(-0.9, 0.9), sx: r.float(0.4, 0.8), sy: r.float(1, 3), sz: r.float(0.4, 0.8), rx: r.float(-0.4, 0.4), rz: r.float(-0.4, 0.4) }, r.chance(0.8) ? C.glowGreen : C.glowCyan);
    col.push({ t: 'c', x, z, r: 0.9 });
    meta.hazards.push({ x, z, r: 3, rad: 5 });
  },
};

// Ruined building shell: 4 walls (with gaps / door), optional partial roof, interior debris.
function building(gb, g, x, y, z, r, b, col, w, d, h, c, roof) {
  const t = 0.35, door = r.int(0, 3);
  const walls = [
    { cx: x, cz: z - d / 2, len: w, horiz: true }, { cx: x + w / 2, cz: z, len: d, horiz: false },
    { cx: x, cz: z + d / 2, len: w, horiz: true }, { cx: x - w / 2, cz: z, len: d, horiz: false },
  ];
  walls.forEach((wl, i) => {
    const broken = i === door || r.chance(0.3);
    const gap = broken ? r.float(1.4, 2.4) : 0;
    const segs = gap ? [[-wl.len / 2, -gap / 2], [gap / 2, wl.len / 2]] : [[-wl.len / 2, wl.len / 2]];
    for (const [a0, a1] of segs) {
      const sl = a1 - a0; if (sl < 0.3) continue;
      const mid = (a0 + a1) / 2, hh = h * (broken ? r.float(0.4, 1) : r.float(0.75, 1));
      const px = wl.horiz ? wl.cx + mid : wl.cx, pz = wl.horiz ? wl.cz : wl.cz + mid;
      gb.add('boxb', { x: px, y, z: pz, sx: wl.horiz ? sl : t, sy: hh, sz: wl.horiz ? t : sl }, c, 0.06);
      if (b.snow) gb.add('boxb', { x: px, y: y + hh, z: pz, sx: wl.horiz ? sl : t + 0.05, sy: 0.1, sz: wl.horiz ? t + 0.05 : sl }, C.snow);
      col.push({ t: 'b', x: px, z: pz, hw: wl.horiz ? sl / 2 : t / 2 + 0.05, hd: wl.horiz ? t / 2 + 0.05 : sl / 2 });
    }
  });
  gb.add('plane', { x, y: y + 0.04, z, sx: w - 0.3, sz: d - 0.3 }, C.woodDark, 0.1);
  if (roof && r.chance(0.6)) {
    const half = r.chance(0.5);
    gb.add('box', { x: half ? x - w / 4 : x, y: y + h, z, sx: half ? w / 2 + 0.3 : w + 0.3, sy: 0.18, sz: d + 0.3, rz: r.float(-0.08, 0.08) }, 0x4a3a32, 0.08);
  }
  for (let i = 0; i < r.int(1, 4); i++) gb.add('box', { x: x + r.float(-w / 3, w / 3), y: y + 0.2, z: z + r.float(-d / 3, d / 3), s: r.float(0.3, 0.7), ry: r.float(0, 3) }, r.pick([C.woodDark, C.concreteDark, C.rust]), 0.1);
}

// Footprint radius used to keep props from overlapping and away from roads.
export const PROP_SIZE = {
  house: 5, cabin: 4, shack: 3.5, tower: 7.5, mesa: 6, bus: 5, container: 4, tank: 3, chimney: 1.6, crane: 2, pipe: 5,
  ruinWall: 3.5, car: 2.5, pylon: 1.5, scrapPile: 2, hive: 2, giantMushroom: 2.5, vineTree: 2, swampTree: 1.5,
};
export const BIG_PROPS = new Set(['house', 'cabin', 'shack', 'tower', 'mesa', 'bus', 'container', 'tank', 'chimney', 'crane']);
