// Fast low-poly geometry builder: accumulates transformed primitive "templates"
// (non-indexed, flat normals) with per-piece vertex colors into one BufferGeometry.
// Optional extras: limb tags for vertex-shader animation, baked ambient occlusion,
// organic vertex displacement and UVs.
import * as THREE from 'three';
import { TEX, TEX_SCALE, patchSurface } from './textures.js';

const templates = {};
function makeTemplate(geo, smooth = false) {
  // smooth templates keep three's own (shared) vertex normals through toNonIndexed
  if (smooth && !geo.attributes.normal) geo.computeVertexNormals();
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position.array, n = new Float32Array(p.length);
  if (smooth) {
    n.set(g.attributes.normal.array);
  } else {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < p.length; i += 9) {
      a.set(p[i], p[i + 1], p[i + 2]); b.set(p[i + 3], p[i + 4], p[i + 5]); c.set(p[i + 6], p[i + 7], p[i + 8]);
      b.sub(a); c.sub(a); b.cross(c).normalize();
      for (let k = 0; k < 9; k += 3) { n[k + i] = b.x; n[k + i + 1] = b.y; n[k + i + 2] = b.z; }
    }
  }
  const uv = g.attributes.uv ? g.attributes.uv.array : new Float32Array((p.length / 3) * 2);
  return { pos: p, nrm: n, uv };
}

export const CAM_DIR = new THREE.Vector3(1, 1.15, 1).normalize();

function T(name) {
  if (templates[name]) return templates[name];
  let g, smooth = false;
  const base = (geo) => { geo.translate(0, 0.5, 0); return geo; };
  switch (name) {
    case 'box': g = new THREE.BoxGeometry(1, 1, 1); break;
    case 'boxb': g = base(new THREE.BoxGeometry(1, 1, 1)); break;
    case 'cyl6': g = base(new THREE.CylinderGeometry(0.5, 0.5, 1, 6)); break;
    case 'cyl8': g = base(new THREE.CylinderGeometry(0.5, 0.5, 1, 8)); break;
    case 'cyl12': g = base(new THREE.CylinderGeometry(0.5, 0.5, 1, 12)); break;
    case 'cyl16': g = base(new THREE.CylinderGeometry(0.5, 0.5, 1, 16)); break;
    case 'trunk': g = base(new THREE.CylinderGeometry(0.32, 0.5, 1, 6, 1, true)); break; // open-ended // tapered upward
    case 'taper': g = base(new THREE.CylinderGeometry(0.5, 0.38, 1, 8)); break; // wide top (torso)
    case 'taperUp': g = base(new THREE.CylinderGeometry(0.36, 0.5, 1, 8)); break; // narrow top
    case 'cone4': g = base(new THREE.ConeGeometry(0.5, 1, 4)); break;
    case 'cone6': g = base(new THREE.ConeGeometry(0.5, 1, 6)); break;
    case 'cone8': g = base(new THREE.ConeGeometry(0.5, 1, 8)); break;
    case 'cone10': g = base(new THREE.ConeGeometry(0.5, 1, 10)); break;
    case 'ico': g = new THREE.IcosahedronGeometry(0.5, 0); break;
    case 'ico1': g = new THREE.IcosahedronGeometry(0.5, 1); break;
    case 'ico2': g = new THREE.IcosahedronGeometry(0.5, 2); smooth = true; break;
    case 'blob': g = new THREE.IcosahedronGeometry(0.5, 1); smooth = true; break;
    case 'dode': g = new THREE.DodecahedronGeometry(0.5, 0); break;
    case 'octa': g = new THREE.OctahedronGeometry(0.5, 0); break;
    case 'tetra': g = new THREE.TetrahedronGeometry(0.5, 0); break;
    case 'sphere': g = new THREE.SphereGeometry(0.5, 8, 6); break;
    case 'sphere12': g = new THREE.SphereGeometry(0.5, 10, 6); smooth = true; break;
    case 'hemi': g = new THREE.SphereGeometry(0.5, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2); smooth = true; break;
    case 'capsule': g = new THREE.CapsuleGeometry(0.5, 1, 2, 6); g.translate(0, 1, 0); smooth = true; break; // base at 0, height 2
    case 'torus': g = new THREE.TorusGeometry(0.4, 0.1, 5, 12); break;
    case 'tyre': g = new THREE.TorusGeometry(0.4, 0.1, 4, 9); break; // 72 tris
    case 'plane': g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); break;
    case 'disc': g = new THREE.CircleGeometry(0.5, 12); g.rotateX(-Math.PI / 2); break;
    case 'blade': { // thin tapered grass blade (two triangles)
      g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0, 1, 0, 0.5, 0, 0, -0.5, 0, 0, 0, 1, 0], 3));
      break;
    }
    case 'billboard': { // quad facing the isometric camera
      g = new THREE.PlaneGeometry(1, 1);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), CAM_DIR));
      break;
    }
    default: throw new Error('no template ' + name);
  }
  return (templates[name] = makeTemplate(g, smooth));
}

const _tq = new Float64Array(9);
const _hc = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _nm = new THREE.Matrix3(), _pv = new THREE.Vector3();

// deterministic hash → [-1,1] so shared vertices displace identically (no cracks)
function h3(x, y, z, k) {
  let h = Math.imul(Math.round(x * 997) | 0, 0x27d4eb2d) ^ Math.imul(Math.round(y * 991) | 0, 0x165667b1) ^ Math.imul(Math.round(z * 983) | 0, 0x9e3779b1) ^ Math.imul(k, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 13;
  return ((h >>> 0) / 4294967296) * 2 - 1;
}

// Growable float buffer backed by pooled Float32Arrays. Chunk building used to grow plain JS arrays
// (boxed doubles, megabytes of garbage per chunk); these buffers are reused across builds.
const _pool = new Map(); // size -> free arrays
function takeBuf(n) { const l = _pool.get(n); return l && l.length ? l.pop() : new Float32Array(n); }
function giveBuf(a) { if (a.length < 1024) return; let l = _pool.get(a.length); if (!l) _pool.set(a.length, (l = [])); if (l.length < 6) l.push(a); }
class FBuf {
  constructor() { this.a = null; this.length = 0; }
  grow(n) { let c = this.a ? this.a.length * 2 : 4096; while (c < n) c *= 2; const b = takeBuf(c); if (this.a) { b.set(this.a.subarray(0, this.length)); giveBuf(this.a); } this.a = b; }
  // push 1, 2, 3 or 9 values
  push(a, b, c, d, e, f, g, h, i) {
    const n = arguments.length, L = this.length;
    if (!this.a || L + n > this.a.length) this.grow(L + n);
    const A = this.a; A[L] = a;
    if (n > 1) { A[L + 1] = b; if (n > 2) { A[L + 2] = c; if (n > 3) { A[L + 3] = d; A[L + 4] = e; A[L + 5] = f; A[L + 6] = g; A[L + 7] = h; A[L + 8] = i; } } }
    this.length = L + n;
  }
  out() { return this.a ? this.a.slice(0, this.length) : new Float32Array(0); } // exact-size copy for the GPU
  release() { if (this.a) giveBuf(this.a); this.a = null; this.length = 0; }
}

export class GeoBuilder {
  constructor(opts = {}) {
    this.pos = new FBuf(); this.nrm = new FBuf(); this.col = new FBuf(); this.uvs = new FBuf(); this.lim = new FBuf(); this.piv = new FBuf(); this.count = 0;
    this.anim = !!opts.anim; this.withUv = !!opts.uv;
    // surface texture coords (aTx = u, v, layer): projected along the primitive's own axes, per face
    this.withTex = !!opts.tex; this.texOf = opts.texOf || null; this.texDefault = opts.texDefault ?? 0; this.txs = new FBuf();
    this.aoBase = opts.aoBase; this.aoH = opts.aoH ?? 1.2; this.aoMin = opts.aoMin ?? 0.55;
  }
  // add(template, {x,y,z, sx,sy,sz, rx,ry,rz, parent, limb, px,py,pz, warp}, color, jitter, emissive)
  add(name, t, color, jitter = 0, emissive = 0) {
    const tp = T(name);
    _e.set(t.rx || 0, t.ry || 0, t.rz || 0);
    _q.setFromEuler(_e);
    _v.set(t.x || 0, t.y || 0, t.z || 0);
    _s.set(t.sx ?? t.s ?? 1, t.sy ?? t.s ?? 1, t.sz ?? t.s ?? 1);
    _m.compose(_v, _q, _s);
    if (t.parent) _m.premultiply(t.parent);
    _nm.getNormalMatrix(_m);
    let r, g, b;
    if (Array.isArray(color)) [r, g, b] = color; else { r = ((color >> 16) & 255) / 255; g = ((color >> 8) & 255) / 255; b = (color & 255) / 255; }
    if (jitter) { const j = 1 + (Math.random() * 2 - 1) * jitter; r *= j; g *= j; b *= j; }
    if (emissive) { r *= emissive; g *= emissive; b *= emissive; }
    // halo spots: glow builders (haloAll) record every piece, others only emissive ones
    if (this.halos && (this.haloAll || emissive >= 1.2) && !t.noHalo && !Array.isArray(color)) {
      _hc.set(0, /^(cyl|cone|boxb)/.test(name) ? 0.5 : 0, 0).applyMatrix4(_m);
      this.halos.push(_hc.x, _hc.y, _hc.z, color, Math.max(_s.x, _s.y, _s.z));
    }
    const limb = t.limb || 0;
    if (this.anim) { _pv.set(t.px ?? t.x ?? 0, t.py ?? t.y ?? 0, t.pz ?? t.z ?? 0); if (t.parent) _pv.applyMatrix4(t.parent); }
    const ao = this.aoBase !== undefined && !emissive, warp = t.warp || 0;
    const e = _m.elements, ne = _nm.elements, P = tp.pos, N = tp.nrm, UV = tp.uv;
    const p0 = this.pos.length;
    for (let i = 0, j = 0; i < P.length; i += 3, j += 2) {
      const x = P[i], y = P[i + 1], z = P[i + 2];
      let wx = e[0] * x + e[4] * y + e[8] * z + e[12], wy = e[1] * x + e[5] * y + e[9] * z + e[13], wz = e[2] * x + e[6] * y + e[10] * z + e[14];
      if (warp) { const ox = wx, oy = wy, oz = wz; wx += h3(ox, oy, oz, 1) * warp; wy += h3(ox, oy, oz, 2) * warp * 0.6; wz += h3(ox, oy, oz, 3) * warp; }
      this.pos.push(wx, wy, wz);
      const nx = N[i], ny = N[i + 1], nz = N[i + 2];
      const ox = ne[0] * nx + ne[3] * ny + ne[6] * nz, oy = ne[1] * nx + ne[4] * ny + ne[7] * nz, oz = ne[2] * nx + ne[5] * ny + ne[8] * nz;
      const l = Math.hypot(ox, oy, oz) || 1;
      this.nrm.push(ox / l, oy / l, oz / l);
      let k = 1;
      if (ao) { const hgt = (wy - this.aoBase) / this.aoH; k = this.aoMin + (1 - this.aoMin) * (hgt <= 0 ? 0 : hgt >= 1 ? 1 : hgt * hgt * (3 - 2 * hgt)); }
      this.col.push(r * k, g * k, b * k);
      if (this.withUv) this.uvs.push(UV[j], UV[j + 1]);
      if (this.anim) { this.lim.push(limb); this.piv.push(_pv.x, _pv.y, _pv.z); }
    }
    if (this.withTex) this._tex(e, p0, t.tex ?? (emissive ? TEX.flat : this.layerFor(color)));
    this.count++;
    return this;
  }
  layerFor(color) {
    if (!this.texOf || Array.isArray(color)) return this.texDefault;
    const l = this.texOf(color); return l < 0 ? this.texDefault : l;
  }
  // Per face: express the world vertices in the primitive's rotated frame, pick the
  // axis the face normal is closest to and project onto the other two (v = up on walls). Each
  // face is shifted by a whole number of tiles to keep the numbers small for mediump GPUs.
  _tex(e, p0, layer) {
    const sc = TEX_SCALE[layer] ?? 0.5, W = this.pos.a, end = this.pos.length, txs = this.txs;
    const l0 = Math.hypot(e[0], e[1], e[2]) || 1, l1 = Math.hypot(e[4], e[5], e[6]) || 1, l2 = Math.hypot(e[8], e[9], e[10]) || 1;
    const a0 = e[0] / l0, a1 = e[1] / l0, a2 = e[2] / l0, b0 = e[4] / l1, b1 = e[5] / l1, b2 = e[6] / l1, c0 = e[8] / l2, c1 = e[9] / l2, c2 = e[10] / l2;
    const q = _tq;
    for (let i = p0; i < end; i += 9) {
      for (let k = 0; k < 9; k += 3) {
        const wx = W[i + k], wy = W[i + k + 1], wz = W[i + k + 2];
        q[k] = wx * a0 + wy * a1 + wz * a2; q[k + 1] = wx * b0 + wy * b1 + wz * b2; q[k + 2] = wx * c0 + wy * c1 + wz * c2;
      }
      const ux = q[3] - q[0], uy = q[4] - q[1], uz = q[5] - q[2], vx = q[6] - q[0], vy = q[7] - q[1], vz = q[8] - q[2];
      const nx = Math.abs(uy * vz - uz * vy), ny = Math.abs(uz * vx - ux * vz), nz = Math.abs(ux * vy - uy * vx);
      const xd = nx >= ny && nx >= nz, a = xd ? 2 : 0, b = xd || nz >= ny ? 1 : 2; // (u, v) components
      const u0 = Math.floor(q[a] * sc), v0 = Math.floor(q[b] * sc);
      txs.push(q[a] * sc - u0, q[b] * sc - v0, layer, q[3 + a] * sc - u0, q[3 + b] * sc - v0, layer, q[6 + a] * sc - u0, q[6 + b] * sc - v0, layer);
    }
  }
  // add raw triangles (positions array, flat color); optional planar uv scale
  addTris(positions, color, uvScale = 0) {
    const [r, g, b] = Array.isArray(color) ? color : [((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255];
    for (let i = 0; i < positions.length; i += 9) {
      const ax = positions[i], ay = positions[i + 1], az = positions[i + 2];
      const ux = positions[i + 3] - ax, uy = positions[i + 4] - ay, uz = positions[i + 5] - az;
      const vx = positions[i + 6] - ax, vy = positions[i + 7] - ay, vz = positions[i + 8] - az;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      for (let k = 0; k < 9; k += 3) {
        this.pos.push(positions[i + k], positions[i + k + 1], positions[i + k + 2]); this.nrm.push(nx, ny, nz); this.col.push(r, g, b);
        if (this.withUv) this.uvs.push(positions[i + k] * uvScale, positions[i + k + 2] * uvScale);
        if (this.withTex) { const sc = TEX_SCALE[this.texDefault] ?? 0.5; this.txs.push(positions[i + k] * sc - Math.floor(positions[i] * sc), positions[i + k + 2] * sc - Math.floor(positions[i + 2] * sc), this.texDefault); }
        if (this.anim) { this.lim.push(0); this.piv.push(0, 0, 0); }
      }
    }
  }
  empty() { return this.pos.length === 0; }
  build() {
    const g = new THREE.BufferGeometry();
    const A = (b, n) => new THREE.BufferAttribute(b.out(), n);
    g.setAttribute('position', A(this.pos, 3));
    g.setAttribute('normal', A(this.nrm, 3));
    g.setAttribute('color', A(this.col, 3));
    if (this.withUv) g.setAttribute('uv', A(this.uvs, 2));
    if (this.withTex) g.setAttribute('aTx', A(this.txs, 3));
    if (this.anim) { g.setAttribute('aLimb', A(this.lim, 1)); g.setAttribute('aPivot', A(this.piv, 3)); }
    g.computeBoundingSphere();
    for (const b of [this.pos, this.nrm, this.col, this.uvs, this.lim, this.piv, this.txs]) b.release(); // buffers go back to the pool
    return g;
  }
}

// Vertex-shader limb animation for instanced creatures.
// Per-instance attribute iAnim = (walk phase, move amount 0..1, attack 0..1).
// Limb tags: 1/2 legs (opposite phase), 3/4 arms (counter-swing + attack raise),
// 5 tail/body sway (around Y), 6 head nod, 7 rotor spin, 8 wing flap (around Z).
export function applyLimbAnimation(material, surface = false) {
  material.onBeforeCompile = (sh) => {
    if (surface) patchSurface(sh); // before the limb patch rewrites <begin_vertex>
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aLimb; attribute vec3 aPivot; attribute vec3 iAnim;
mat3 rX(float a){ float c = cos(a), s = sin(a); return mat3(1.0,0.0,0.0, 0.0,c,s, 0.0,-s,c); }
mat3 rY(float a){ float c = cos(a), s = sin(a); return mat3(c,0.0,-s, 0.0,1.0,0.0, s,0.0,c); }
mat3 rZ(float a){ float c = cos(a), s = sin(a); return mat3(c,s,0.0, -s,c,0.0, 0.0,0.0,1.0); }
mat3 limbRot() {
  float ph = iAnim.x, amt = iAnim.y, atk = iAnim.z;
  float sw = sin(ph);
  if (aLimb < 0.5) return mat3(1.0);
  if (aLimb < 1.5) return rX(sw * 0.65 * amt);
  if (aLimb < 2.5) return rX(-sw * 0.65 * amt);
  if (aLimb < 3.5) return rX(-sw * 0.5 * amt - atk * 1.7);
  if (aLimb < 4.5) return rX(sw * 0.5 * amt - atk * 1.7);
  if (aLimb < 5.5) return rY(sin(ph * 0.5 + aPivot.z * 2.2) * 0.32 * (0.35 + amt));
  if (aLimb < 6.5) return rX(sin(ph * 2.0) * 0.07 * amt - atk * 0.25);
  if (aLimb < 7.5) return rY(ph * 7.0);
  return rZ(sin(ph * 3.0) * 0.3 * (aPivot.x > 0.0 ? 1.0 : -1.0));
}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nmat3 lR = limbRot();\nobjectNormal = lR * objectNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = lR * (transformed - aPivot) + aPivot;');
  };
  material.customProgramCacheKey = () => 'limbAnim';
  return material;
}
