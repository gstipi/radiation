// Renderer, isometric orthographic camera, lights, fog and adaptive quality.
import * as THREE from 'three';

export const CAM_DIR = new THREE.Vector3(1, 1.15, 1).normalize();
const CAM_DIST = 60;

export const QUALITY = {
  low: { pr: 1, shadows: false, shadowSize: 0, chunkRadius: 2, particles: 0.5 },
  medium: { pr: 1.5, shadows: true, shadowSize: 1024, chunkRadius: 2, particles: 0.8 },
  high: { pr: 2, shadows: true, shadowSize: 2048, chunkRadius: 3, particles: 1 },
};

export class Renderer {
  constructor(container, settings) {
    this.settings = settings;
    this.q = QUALITY[settings.quality === 'auto' ? 'medium' : settings.quality] || QUALITY.medium;
    this.qName = settings.quality === 'auto' ? 'medium' : settings.quality;
    // 4x MSAA: cheap on phones' tile-based GPUs. It can only be chosen when the context is created, so
    // low quality (picked, or forced by auto quality on a slow device: settings.noAA) turns it off next launch.
    this.aa = settings.quality !== 'low' && !settings.noAA;
    this.r = new THREE.WebGLRenderer({ antialias: this.aa, powerPreference: 'high-performance', stencil: true }); // stencil: player x-ray
    this.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.q.pr));
    this.r.shadowMap.enabled = this.q.shadows;
    this.r.shadowMap.type = THREE.PCFShadowMap;
    this.r.shadowMap.autoUpdate = false; // refreshed every other frame in follow()
    this.frameN = 0;
    this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.r.toneMapping = THREE.ACESFilmicToneMapping;
    this.r.toneMappingExposure = 0.9;
    container.appendChild(this.r.domElement);
    this.canvas = this.r.domElement;

    this.scene = new THREE.Scene();
    this.bg = new THREE.Color(0xb8a68a);
    this.scene.background = this.bg;
    this.scene.fog = new THREE.Fog(this.bg.getHex(), CAM_DIST - 8, CAM_DIST + 40);

    this.zoom = this.zoomTarget = settings.zoom || 1;
    this.camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 1, 220);
    this.target = new THREE.Vector3();
    this.shake = 0; this.kickX = 0; this.kickZ = 0;

    this.hemi = new THREE.HemisphereLight(0xd8c8a8, 0x4a3f30, 1.4);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffe0b0, 2.4);
    this.sun.position.set(-20, 40, 12);
    this.sun.castShadow = this.q.shadows;
    { // set up even when shadows start off: quality can change later
      this.sun.shadow.mapSize.set(this.q.shadowSize || 1024, this.q.shadowSize || 1024);
      const s = 26; Object.assign(this.sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 90 });
      this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.04;
    }
    this.scene.add(this.sun); this.scene.add(this.sun.target);

    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 200));

    // fps tracking for auto quality
    this.fpsAcc = 0; this.fpsFrames = 0; this.fps = 60; this.autoT = 0;
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.r.setSize(w, h);
    this.w = w; this.h = h;
    this.updateFrustum();
    const far = Math.max(this.camera.top, this.camera.right);
    this.scene.fog.near = CAM_DIST - 4; this.scene.fog.far = CAM_DIST + far * 2.4;
  }

  // camera frustum for the current zoom (cheap; safe to call every frame during zoom transitions)
  updateFrustum() {
    const aspect = this.w / this.h;
    // world units visible along the shorter screen axis
    const half = 10 / this.zoom * (aspect < 1 ? 1 : 1.05);
    if (aspect < 1) { this.camera.left = -half; this.camera.right = half; this.camera.top = half / aspect; this.camera.bottom = -half / aspect; }
    else { this.camera.top = half; this.camera.bottom = -half; this.camera.left = -half * aspect; this.camera.right = half * aspect; }
    // cap the long axis so portrait phones don't see absurdly far
    const maxLong = 26 / this.zoom;
    if (this.camera.top > maxLong) { this.camera.top = maxLong; this.camera.bottom = -maxLong; }
    if (this.camera.right > maxLong * 1.2) { this.camera.right = maxLong * 1.2; this.camera.left = -maxLong * 1.2; }
    this.camera.updateProjectionMatrix();
  }

  // instant zoom (settings, run start) vs. eased zoom (entering/leaving vehicles)
  setZoom(z) { this.zoom = this.zoomTarget = z; this.resize(); }
  easeZoom(z) { this.zoomTarget = z; }

  setAtmosphere(fogHex, skyHex, groundHex, sunHex, sunI, hemiI = 1.4, fogMul = 1) {
    this.bg.setHex(fogHex); this.scene.fog.color.setHex(fogHex);
    this.hemi.color.setHex(skyHex); this.hemi.groundColor.setHex(groundHex); this.hemi.intensity = hemiI;
    this.sun.color.setHex(sunHex); this.sun.intensity = sunI;
  }
  // Smooth atmospheric blending using THREE.Color lerps
  blendAtmosphere(a, dt) {
    const k = 1 - Math.exp(-dt * 1.2);
    this.bg.lerp(a.fog, k); this.scene.fog.color.copy(this.bg);
    this.hemi.color.lerp(a.sky, k); this.hemi.groundColor.lerp(a.ground, k);
    this.sun.color.lerp(a.sun, k);
    this.sun.intensity += (a.sunI - this.sun.intensity) * k;
    this.hemi.intensity += (a.hemiI - this.hemi.intensity) * k;
    const f = this.scene.fog, far = Math.max(this.camera.top, this.camera.right);
    const tn = CAM_DIST - 4 - (a.fogDensity - 1) * 30, tf = CAM_DIST + far * 2.4 / a.fogDensity;
    f.near += (tn - f.near) * k; f.far += (tf - f.far) * k;
  }

  follow(x, y, z, dt) {
    if (Math.abs(this.zoomTarget - this.zoom) > 0.0005) { this.zoom += (this.zoomTarget - this.zoom) * (1 - Math.exp(-dt * 5)); this.updateFrustum(); }
    const k = 1 - Math.exp(-dt * 8);
    this.target.x += (x - this.target.x) * k; this.target.y += (y - this.target.y) * k; this.target.z += (z - this.target.z) * k;
    let sx = 0, sz = 0;
    if (this.shake > 0) { sx = (Math.random() - 0.5) * this.shake; sz = (Math.random() - 0.5) * this.shake; this.shake = Math.max(0, this.shake - dt * 3.5); }
    // recoil kick: a quick camera shove opposite the shot that springs back
    if (this.kickX || this.kickZ) { const d = Math.exp(-dt * 16); this.kickX *= d; this.kickZ *= d; if (Math.abs(this.kickX) + Math.abs(this.kickZ) < 0.002) this.kickX = this.kickZ = 0; sx += this.kickX; sz += this.kickZ; }
    const t = this.target;
    this.camera.position.set(t.x + CAM_DIR.x * CAM_DIST + sx, t.y + CAM_DIR.y * CAM_DIST, t.z + CAM_DIR.z * CAM_DIST + sz);
    this.camera.lookAt(t.x + sx, t.y, t.z + sz);
    // snap the shadow camera to its texel grid (no shimmering) and refresh shadows every other frame
    const sc = this.sun.shadow.camera, texel = (sc.right - sc.left) / (this.q.shadowSize || 1024);
    const sx_ = Math.round(t.x / texel) * texel, sz_ = Math.round(t.z / texel) * texel;
    this.sun.position.set(sx_ - 20, t.y + 40, sz_ + 12);
    this.sun.target.position.set(sx_, t.y, sz_);
    if (this.q.shadows && (this.frameN++ & 1) === 0) this.r.shadowMap.needsUpdate = true;
  }
  snap(x, y, z) { this.target.set(x, y, z); this.follow(x, y, z, 1); }
  kick(dx, dz, amt) { if (this.settings.shake === false || this.theme?.reduceFx) return; this.kickX = Math.max(-0.4, Math.min(0.4, this.kickX - dx * amt)); this.kickZ = Math.max(-0.4, Math.min(0.4, this.kickZ - dz * amt)); }
  addShake(v) { if (this.settings.shake !== false && !this.theme?.reduceFx) this.shake = Math.min(1.2, this.shake + v); }

  // world → screen pixels
  project(x, y, z, out) {
    const v = _v.set(x, y, z).project(this.camera);
    out.x = (v.x * 0.5 + 0.5) * this.w; out.y = (-v.y * 0.5 + 0.5) * this.h; out.z = v.z;
    return out;
  }
  // screen-space joystick vector → world XZ direction
  screenToWorldDir(sx, sy, out) {
    // camera right = (1,0,-1)/sqrt(2), screen-up on ground = (-1,0,-1)/sqrt(2)
    const r = Math.SQRT1_2;
    out.x = sx * r - sy * r; out.z = -sx * r - sy * r;
    return out;
  }

  trackFps(dt) {
    this.fpsAcc += dt; this.fpsFrames++;
    if (this.fpsAcc >= 1) { this.fps = this.fpsFrames / this.fpsAcc; this.fpsAcc = 0; this.fpsFrames = 0; return true; }
    return false;
  }

  setQuality(name) {
    this.qName = name; this.q = QUALITY[name];
    this.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.q.pr));
    this.r.shadowMap.enabled = this.q.shadows; this.sun.castShadow = this.q.shadows;
    if (this.q.shadows) { this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.sun.shadow.mapSize.set(this.q.shadowSize, this.q.shadowSize); }
    this.scene.traverse((o) => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach((m) => (m.needsUpdate = true)); } });
    this.resize();
  }

  render() { this.r.render(this.scene, this.camera); }
}
const _v = new THREE.Vector3();
