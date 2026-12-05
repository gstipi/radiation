// Immediate-mode InstancedMesh pool: begin(), push(...) per instance, end().
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

export class InstPool {
  constructor(parent, geometry, material, cap = 64, { shadow = false, order = 0 } = {}) {
    this.parent = parent; this.geometry = geometry; this.material = material; this.cap = cap; this.shadow = shadow; this.order = order;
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
    this.parent.add(this.mesh);
  }
  begin() { this.n = 0; }
  push(x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, r = 1, g = 1, b = 1, rx = 0, rz = 0) {
    if (this.n >= this.cap) { const old = this.mesh; const oldCap = this.cap; this.make(oldCap * 2); this.mesh.instanceMatrix.array.set(old.instanceMatrix.array); this.mesh.instanceColor.array.set(old.instanceColor.array); }
    _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s);
    this.mesh.setMatrixAt(this.n, _m);
    const a = this.mesh.instanceColor.array, i = this.n * 3; a[i] = r; a[i + 1] = g; a[i + 2] = b;
    this.n++;
  }
  end() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}
