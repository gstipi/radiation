// Inventory icons: each item base is rendered once with the game's own models into an offscreen
// target, read back, and registered as a CSS class (.ic-<kind>-<base>) holding a PNG data URL.
// Tiles then only carry a class name, so inventory refreshes stay cheap.
import * as THREE from 'three';
import { buildItemGeometry, buildWeaponMesh } from './models.js';
import { patchSurface } from './textures.js';
import { WEAPONS } from '../game/weapons.js';

const RT = 256, OUT = 128;
// view per kind: Euler (XZY: turn, then tilt, then look down a little)
const VIEW = { weapon: [0.32, Math.PI / 2, 0.6], armor: [0.14, -0.55, 0], helmet: [0.16, -0.6, 0], trinket: [0.3, -0.35, 0] };

export class ItemIcons {
  constructor(renderer) {
    this.R = renderer; this.done = new Set(); this.queue = []; this.ok = true;
    this.style = document.createElement('style'); document.head.appendChild(this.style);
  }
  key(it) { return `${it.kind}-${it.base}`; }
  cls(it) { const k = this.key(it); if (!this.done.has(k)) this.render(it); return this.done.has(k) ? 'ic-' + k : ''; }
  // render in idle time (after pickups) so opening the inventory rarely has to wait
  warm(it) {
    if (!it || this.done.has(this.key(it)) || this.queue.some((q) => this.key(q) === this.key(it))) return;
    this.queue.push(it);
    if (this.queue.length === 1) this.pump();
  }
  pump() {
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 200));
    idle(() => { const it = this.queue.shift(); if (it) this.render(it); if (this.queue.length) this.pump(); }, { timeout: 2000 });
  }

  setup() {
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight(0xfff2dc, 0x3a3024, 1.7));
    const key = new THREE.DirectionalLight(0xffe6c0, 2.6); key.position.set(2, 3, 4); this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x9ac0ff, 1.6); rim.position.set(-3, 1.5, -3); this.scene.add(rim);
    this.cam = new THREE.PerspectiveCamera(24, 1, 0.05, 100);
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true }); this.mat.onBeforeCompile = patchSurface;
    this.rt = new THREE.WebGLRenderTarget(RT, RT); this.rt.texture.colorSpace = THREE.SRGBColorSpace;
    this.px = new Uint8Array(RT * RT * 4);
    this.c1 = document.createElement('canvas'); this.c1.width = this.c1.height = RT;
    this.c2 = document.createElement('canvas'); this.c2.width = this.c2.height = OUT;
    this.root = new THREE.Group(); this.scene.add(this.root);
  }

  render(it) {
    const k = this.key(it);
    if (this.done.has(k) || !this.ok) return;
    try {
      if (!this.scene) this.setup();
      let mesh;
      if (it.kind === 'weapon') mesh = buildWeaponMesh(WEAPONS[it.base], this.mat);
      else mesh = new THREE.Mesh(buildItemGeometry(it).build(), this.mat);
      mesh.scale.setScalar(1);
      const v = VIEW[it.kind] || VIEW.trinket;
      this.root.rotation.set(v[0], v[1], v[2], 'XZY');
      this.root.add(mesh);
      // centre and frame the object
      this.root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(mesh), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
      const half = Math.max(sz.x, sz.y) / 2 * 1.12, d = half / Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2)) + sz.z / 2;
      this.cam.position.set(c.x, c.y, c.z + d); this.cam.lookAt(c); this.cam.near = d * 0.3; this.cam.far = d * 3; this.cam.updateProjectionMatrix();
      const r = this.R, prev = r.getRenderTarget(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
      r.setRenderTarget(this.rt); r.setClearColor(0x000000, 0); r.clear(); r.render(this.scene, this.cam);
      r.readRenderTargetPixels(this.rt, 0, 0, RT, RT, this.px);
      r.setRenderTarget(prev); r.setClearColor(cc, ca);
      this.root.remove(mesh); mesh.geometry.dispose();
      // flip rows into a canvas, then downsample 2:1 with a soft drop shadow
      const x1 = this.c1.getContext('2d'), img = x1.createImageData(RT, RT), row = RT * 4;
      for (let y = 0; y < RT; y++) img.data.set(this.px.subarray((RT - 1 - y) * row, (RT - y) * row), y * row);
      x1.putImageData(img, 0, 0);
      const x2 = this.c2.getContext('2d'); x2.clearRect(0, 0, OUT, OUT);
      x2.shadowColor = 'rgba(0,0,0,0.6)'; x2.shadowBlur = 4; x2.shadowOffsetX = 2; x2.shadowOffsetY = 3;
      x2.imageSmoothingQuality = 'high'; x2.drawImage(this.c1, 0, 0, OUT, OUT);
      this.style.sheet.insertRule(`.ic-${k}{background-image:url(${this.c2.toDataURL('image/png')})}`, this.style.sheet.cssRules.length);
      this.done.add(k);
    } catch (e) { console.warn('icon render failed', e); this.ok = false; }
  }
}
