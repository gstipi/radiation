// Immediate-mode InstancedMesh pool: begin(), push(...) per instance, end().
import * as THREE from 'three';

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
    this.mesh.renderOrder = this.order;
    this.mesh.count = 0;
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
  setExtra(...v) { const k = this.extra.size, i = (this.n - 1) * k, A = this.ex.array; for (let j = 0; j < k; j++) A[i + j] = v[j]; }
  end() {
    if (this.anim) this.anim.needsUpdate = true;
    if (this.ex) this.ex.needsUpdate = true;
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}
