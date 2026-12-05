// Fast low-poly geometry builder: accumulates transformed primitive "templates"
// (non-indexed, flat normals) with per-piece vertex colors into one BufferGeometry.
import * as THREE from 'three';

const templates = {};
function makeTemplate(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  // flat normals: recompute per-face
  const p = g.attributes.position.array, n = new Float32Array(p.length);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.length; i += 9) {
    a.set(p[i], p[i + 1], p[i + 2]); b.set(p[i + 3], p[i + 4], p[i + 5]); c.set(p[i + 6], p[i + 7], p[i + 8]);
    b.sub(a); c.sub(a); b.cross(c).normalize();
    for (let k = 0; k < 9; k += 3) { n[i + k] = b.x; n[i + k + 1] = b.y; n[i + k + 2] = b.z; }
  }
  return { pos: p, nrm: n };
}
function T(name) {
  if (templates[name]) return templates[name];
  let g;
  switch (name) {
    case 'box': g = new THREE.BoxGeometry(1, 1, 1); break;
    case 'boxb': g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0); break; // base at y=0
    case 'cyl6': g = new THREE.CylinderGeometry(0.5, 0.5, 1, 6); g.translate(0, 0.5, 0); break;
    case 'cyl8': g = new THREE.CylinderGeometry(0.5, 0.5, 1, 8); g.translate(0, 0.5, 0); break;
    case 'cyl12': g = new THREE.CylinderGeometry(0.5, 0.5, 1, 12); g.translate(0, 0.5, 0); break;
    case 'cone6': g = new THREE.ConeGeometry(0.5, 1, 6); g.translate(0, 0.5, 0); break;
    case 'cone4': g = new THREE.ConeGeometry(0.5, 1, 4); g.translate(0, 0.5, 0); break;
    case 'cone8': g = new THREE.ConeGeometry(0.5, 1, 8); g.translate(0, 0.5, 0); break;
    case 'ico': g = new THREE.IcosahedronGeometry(0.5, 0); break;
    case 'ico1': g = new THREE.IcosahedronGeometry(0.5, 1); break;
    case 'dode': g = new THREE.DodecahedronGeometry(0.5, 0); break;
    case 'octa': g = new THREE.OctahedronGeometry(0.5, 0); break;
    case 'tetra': g = new THREE.TetrahedronGeometry(0.5, 0); break;
    case 'sphere': g = new THREE.SphereGeometry(0.5, 8, 6); break;
    case 'torus': g = new THREE.TorusGeometry(0.4, 0.1, 4, 10); break;
    case 'plane': g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); break;
    case 'disc': g = new THREE.CircleGeometry(0.5, 10); g.rotateX(-Math.PI / 2); break;
    default: throw new Error('no template ' + name);
  }
  return (templates[name] = makeTemplate(g));
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _nm = new THREE.Matrix3();

export class GeoBuilder {
  constructor() { this.pos = []; this.nrm = []; this.col = []; this.count = 0; }
  // add(template, {x,y,z, sx,sy,sz, rx,ry,rz}, color(hex or [r,g,b]), jitter)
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
    const e = _m.elements, ne = _nm.elements, P = tp.pos, N = tp.nrm;
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2];
      this.pos.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      const nx = N[i], ny = N[i + 1], nz = N[i + 2];
      let ox = ne[0] * nx + ne[3] * ny + ne[6] * nz, oy = ne[1] * nx + ne[4] * ny + ne[7] * nz, oz = ne[2] * nx + ne[5] * ny + ne[8] * nz;
      const l = Math.hypot(ox, oy, oz) || 1;
      this.nrm.push(ox / l, oy / l, oz / l);
      this.col.push(r, g, b);
    }
    this.count++;
    return this;
  }
  // add raw triangles (positions array, flat color)
  addTris(positions, color) {
    const [r, g, b] = Array.isArray(color) ? color : [((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255];
    for (let i = 0; i < positions.length; i += 9) {
      const ax = positions[i], ay = positions[i + 1], az = positions[i + 2];
      const ux = positions[i + 3] - ax, uy = positions[i + 4] - ay, uz = positions[i + 5] - az;
      const vx = positions[i + 6] - ax, vy = positions[i + 7] - ay, vz = positions[i + 8] - az;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      for (let k = 0; k < 9; k += 3) { this.pos.push(positions[i + k], positions[i + k + 1], positions[i + k + 2]); this.nrm.push(nx, ny, nz); this.col.push(r, g, b); }
    }
  }
  empty() { return this.pos.length === 0; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
}
