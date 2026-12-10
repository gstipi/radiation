// Immediate-mode InstancedMesh pool: begin(), push(...) per instance, end().
import * as THREE from 'three';

// Shadow-casting instanced pools share their own depth material. Otherwise three's single default
// depth material flips between instanced and regular meshes in the shadow pass, forcing a program
// lookup (and garbage) on every switch.
const INST_DEPTH = new THREE.MeshDepthMaterial();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

export class InstPool {
  constructor(parent, geometry, material, cap = 64, { shadow = false, order = 0, anim = false, extra = null } = {}) {
    this.parent = parent; this.geometry = geometry; this.material = material; this.cap = cap; this.shadow = shadow; this.order = order;
    this.animAttr = anim; this.extra = extra; // extra: { name, size } custom per-instance attribute
    this.make(cap);
  }
  make(cap) {
    if (this.mesh) { this.parent.remove(this.mesh); this.mesh.dispose(); }
    this.cap = cap;
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.shadow;
    if (this.shadow) this.mesh.customDepthMaterial = INST_DEPTH;
    this.mesh.renderOrder = this.order;
    this.mesh.count = 0; this.mesh.visible = false;
    if (this.animAttr) this.geometry.setAttribute('iAnim', (this.anim = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3)));
    if (this.extra) this.geometry.setAttribute(this.extra.name, (this.ex = new THREE.InstancedBufferAttribute(new Float32Array(cap * this.extra.size), this.extra.size)));
    if (this.anim) this.anim.setUsage(THREE.DynamicDrawUsage);
    if (this.ex) this.ex.setUsage(THREE.DynamicDrawUsage);
    this.parent.add(this.mesh);
  }
  begin() { this.n = 0; }
  push(x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, r = 1, g = 1, b = 1, rx = 0, rz = 0) {
    if (this.n >= this.cap) {
      const old = this.mesh, oa = this.anim?.array, oe = this.ex?.array;
      this.make(this.cap * 2);
      this.mesh.instanceMatrix.array.set(old.instanceMatrix.array); this.mesh.instanceColor.array.set(old.instanceColor.array);
      if (oa) this.anim.array.set(oa); if (oe) this.ex.array.set(oe);
    }
    _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s);
    this.mesh.setMatrixAt(this.n, _m);
    const a = this.mesh.instanceColor.array, i = this.n * 3; a[i] = r; a[i + 1] = g; a[i + 2] = b;
    this.n++;
  }
  // per-instance animation (walk phase, move amount, attack) for the last pushed instance
  setAnim(a, b, c) { const i = (this.n - 1) * 3, A = this.anim.array; A[i] = a; A[i + 1] = b; A[i + 2] = c; }
  setExtra(a, b = 0, c = 0) { const k = this.extra.size, i = (this.n - 1) * k, A = this.ex.array; A[i] = a; if (k > 1) A[i + 1] = b; if (k > 2) A[i + 2] = c; }
  end() {
    // upload only the used part of each buffer (a pool that once grew large stays cheap)
    const n = this.n, up = (attr, size) => { attr.clearUpdateRanges(); attr.addUpdateRange(0, Math.max(1, n) * size); attr.needsUpdate = true; };
    up(this.mesh.instanceMatrix, 16); up(this.mesh.instanceColor, 3);
    if (this.anim) up(this.anim, 3);
    if (this.ex) up(this.ex, this.extra.size);
    this.mesh.count = n;
    this.mesh.visible = n > 0; // empty pools skip the render path entirely
  }
}
