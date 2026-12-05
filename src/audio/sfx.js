// Procedural Web Audio sound effects. No sample files.
export class Audio {
  constructor(settings) {
    this.settings = settings; this.ctx = null; this.last = {}; this.ready = false;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = 0.9;
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 4;
    this.master.connect(this.comp).connect(c.destination);
    this.sfx = c.createGain(); this.sfx.connect(this.master);
    this.music = c.createGain(); this.music.connect(this.master);
    this.amb = c.createGain(); this.amb.connect(this.master);
    // shared reverb for atmosphere
    this.verb = c.createConvolver(); this.verb.buffer = this.impulse(2.6, 2.2);
    this.verbGain = c.createGain(); this.verbGain.gain.value = 0.25;
    this.verb.connect(this.verbGain).connect(this.master);
    const len = c.sampleRate * 2; this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes();
    this.ready = true;
    if (this.onReady) this.onReady();
  }
  applyVolumes() {
    if (!this.ctx) return;
    const s = this.settings;
    this.sfx.gain.value = (s.sfxVol ?? 0.8);
    this.music.gain.value = (s.musicVol ?? 0.6) * 0.5;
    this.amb.gain.value = (s.sfxVol ?? 0.8) * 0.8;
  }
  impulse(sec, decay) {
    const c = this.ctx, len = c.sampleRate * sec, b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return b;
  }
  throttle(key, ms) { const t = performance.now(); if (this.last[key] && t - this.last[key] < ms) return false; this.last[key] = t; return true; }

  // primitive voices
  noiseHit({ t = 0, dur = 0.15, vol = 0.5, type = 'lowpass', f0 = 3000, f1 = 300, q = 0.8, out = this.sfx, verb = 0.2, pan = 0 } = {}) {
    const c = this.ctx, now = c.currentTime + t;
    const src = c.createBufferSource(); src.buffer = this.noise; src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, now); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(vol, now + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    let node = src.connect(f).connect(g);
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; node = node.connect(p); }
    node.connect(out);
    if (verb) { const vg = c.createGain(); vg.gain.value = verb; node.connect(vg).connect(this.verb); }
    src.start(now, Math.random() * 1.5); src.stop(now + dur + 0.05);
  }
  tone({ t = 0, dur = 0.2, vol = 0.3, type = 'sine', f0 = 200, f1 = 60, out = this.sfx, verb = 0.1, attack = 0.004 } = {}) {
    const c = this.ctx, now = c.currentTime + t;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, now); o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), now + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(vol, now + attack); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g).connect(out);
    if (verb) { const vg = c.createGain(); vg.gain.value = verb; g.connect(vg).connect(this.verb); }
    o.start(now); o.stop(now + dur + 0.05);
  }

  play(name, opt = {}) {
    if (!this.ready || this.settings.mute) return;
    const fn = SOUNDS[name];
    if (!fn) return;
    if (!this.throttle(name, fn.gap ?? 25)) return;
    try { fn.call(this, opt); } catch (e) { /* ignore audio errors */ }
  }
}

const SOUNDS = {
  pistol() { this.noiseHit({ dur: 0.16, vol: 0.5, f0: 4000, f1: 400 }); this.tone({ dur: 0.08, vol: 0.35, f0: 180, f1: 60 }); },
  revolver() { this.noiseHit({ dur: 0.3, vol: 0.65, f0: 3000, f1: 200, verb: 0.4 }); this.tone({ dur: 0.15, vol: 0.5, f0: 140, f1: 40 }); },
  smg() { this.noiseHit({ dur: 0.09, vol: 0.35, f0: 5000, f1: 800 }); this.tone({ dur: 0.05, vol: 0.2, f0: 200, f1: 80 }); },
  rifle() { this.noiseHit({ dur: 0.18, vol: 0.5, f0: 5000, f1: 500, verb: 0.3 }); this.tone({ dur: 0.08, vol: 0.35, f0: 160, f1: 50 }); },
  sniper() { this.noiseHit({ dur: 0.5, vol: 0.7, f0: 6000, f1: 150, verb: 0.6 }); this.tone({ dur: 0.25, vol: 0.55, f0: 120, f1: 30 }); },
  amr() { this.noiseHit({ dur: 0.7, vol: 0.85, f0: 4000, f1: 80, verb: 0.8 }); this.tone({ dur: 0.4, vol: 0.7, f0: 90, f1: 25 }); },
  bow() { this.tone({ dur: 0.12, vol: 0.3, type: 'triangle', f0: 300, f1: 90 }); this.noiseHit({ dur: 0.1, vol: 0.2, type: 'highpass', f0: 2000, f1: 1500 }); },
  laser() { this.tone({ dur: 0.18, vol: 0.25, type: 'sawtooth', f0: 1800, f1: 300, verb: 0.3 }); },
  rail() { this.tone({ dur: 0.5, vol: 0.35, type: 'sawtooth', f0: 3000, f1: 80, verb: 0.5 }); this.noiseHit({ dur: 0.4, vol: 0.5, f0: 8000, f1: 300 }); },
  shotgun() { this.noiseHit({ dur: 0.35, vol: 0.75, f0: 2500, f1: 150, verb: 0.4 }); this.tone({ dur: 0.18, vol: 0.6, f0: 110, f1: 35 }); },
  flame: Object.assign(function () { this.noiseHit({ dur: 0.18, vol: 0.18, type: 'bandpass', f0: 900, f1: 500, q: 0.6, verb: 0 }); }, { gap: 60 }),
  thump() { this.tone({ dur: 0.2, vol: 0.5, f0: 160, f1: 50 }); this.noiseHit({ dur: 0.1, vol: 0.25, f0: 1200, f1: 300 }); },
  rocket() { this.noiseHit({ dur: 0.6, vol: 0.5, type: 'bandpass', f0: 600, f1: 2000, q: 0.5 }); this.tone({ dur: 0.2, vol: 0.4, f0: 100, f1: 40 }); },
  zap() { for (let i = 0; i < 3; i++) this.tone({ t: i * 0.03, dur: 0.06, vol: 0.18, type: 'square', f0: 800 + Math.random() * 1500, f1: 200 }); },
  swing() { this.noiseHit({ dur: 0.18, vol: 0.3, type: 'bandpass', f0: 600, f1: 2200, q: 1.5, verb: 0 }); },
  slash() { this.noiseHit({ dur: 0.14, vol: 0.3, type: 'bandpass', f0: 1500, f1: 4000, q: 2, verb: 0 }); },
  heavy() { this.noiseHit({ dur: 0.28, vol: 0.35, type: 'bandpass', f0: 300, f1: 900, q: 1, verb: 0 }); },
  saw: Object.assign(function () { this.tone({ dur: 0.1, vol: 0.12, type: 'sawtooth', f0: 110, f1: 95, verb: 0 }); }, { gap: 80 }),
  hit: Object.assign(function ({ metal } = {}) { if (metal) this.tone({ dur: 0.08, vol: 0.18, type: 'square', f0: 1400 + Math.random() * 600, f1: 900, verb: 0 }); else this.noiseHit({ dur: 0.07, vol: 0.28, f0: 1500, f1: 300, verb: 0 }); }, { gap: 35 }),
  crit: Object.assign(function () { this.tone({ dur: 0.1, vol: 0.2, type: 'triangle', f0: 1800, f1: 1200, verb: 0.1 }); }, { gap: 60 }),
  meleeHit: Object.assign(function () { this.noiseHit({ dur: 0.12, vol: 0.45, f0: 900, f1: 120, verb: 0.05 }); this.tone({ dur: 0.1, vol: 0.35, f0: 120, f1: 50 }); }, { gap: 40 }),
  die: Object.assign(function ({ kind } = {}) {
    if (kind === 'metal') { this.noiseHit({ dur: 0.3, vol: 0.4, type: 'bandpass', f0: 2500, f1: 400, q: 2 }); this.tone({ dur: 0.25, vol: 0.2, type: 'square', f0: 600, f1: 60 }); }
    else { this.tone({ dur: 0.3, vol: 0.25, type: 'sawtooth', f0: 220 + Math.random() * 120, f1: 50, verb: 0.2 }); this.noiseHit({ dur: 0.2, vol: 0.25, f0: 800, f1: 100 }); }
  }, { gap: 50 }),
  boom({ size = 1 } = {}) { this.noiseHit({ dur: 0.9 * size, vol: 0.9, f0: 1800, f1: 40, verb: 0.8 }); this.tone({ dur: 0.6 * size, vol: 0.8, f0: 90, f1: 20 }); },
  hurt: Object.assign(function () { this.tone({ dur: 0.18, vol: 0.35, type: 'square', f0: 220, f1: 90, verb: 0 }); this.noiseHit({ dur: 0.12, vol: 0.3, f0: 1200, f1: 200, verb: 0 }); }, { gap: 120 }),
  dash() { this.noiseHit({ dur: 0.25, vol: 0.3, type: 'bandpass', f0: 400, f1: 2500, q: 1, verb: 0.1 }); },
  pickup: Object.assign(function () { this.tone({ dur: 0.08, vol: 0.12, type: 'triangle', f0: 900 + Math.random() * 300, f1: 1400, verb: 0.1 }); }, { gap: 40 }),
  item() { this.tone({ dur: 0.15, vol: 0.2, type: 'triangle', f0: 600, f1: 900 }); this.tone({ t: 0.08, dur: 0.2, vol: 0.2, type: 'triangle', f0: 900, f1: 1300 }); },
  rare() { [523, 659, 784, 1047].forEach((f, i) => this.tone({ t: i * 0.07, dur: 0.4, vol: 0.18, type: 'triangle', f0: f, f1: f, verb: 0.5 })); },
  levelup() { [392, 523, 659, 784].forEach((f, i) => this.tone({ t: i * 0.09, dur: 0.6, vol: 0.22, type: 'triangle', f0: f, f1: f * 1.01, verb: 0.6 })); },
  reload: Object.assign(function () { this.tone({ dur: 0.05, vol: 0.15, type: 'square', f0: 1200, f1: 1000, verb: 0 }); this.tone({ t: 0.12, dur: 0.05, vol: 0.15, type: 'square', f0: 800, f1: 700, verb: 0 }); }, { gap: 200 }),
  empty: Object.assign(function () { this.tone({ dur: 0.04, vol: 0.12, type: 'square', f0: 1500, f1: 1400, verb: 0 }); }, { gap: 300 }),
  geiger: Object.assign(function ({ vol = 0.2 } = {}) { this.noiseHit({ dur: 0.012, vol, type: 'highpass', f0: 3000, f1: 2500, verb: 0 }); }, { gap: 8 }),
  ui() { this.tone({ dur: 0.06, vol: 0.12, type: 'triangle', f0: 700, f1: 600, verb: 0 }); },
  windup: Object.assign(function () { this.tone({ dur: 0.4, vol: 0.12, type: 'sawtooth', f0: 200, f1: 600, verb: 0.1 }); }, { gap: 100 }),
  enemyShot: Object.assign(function () { this.noiseHit({ dur: 0.12, vol: 0.22, f0: 2500, f1: 400, verb: 0.3 }); }, { gap: 50 }),
  spit: Object.assign(function () { this.noiseHit({ dur: 0.2, vol: 0.2, type: 'bandpass', f0: 400, f1: 200, q: 2 }); }, { gap: 80 }),
  growl: Object.assign(function () { this.tone({ dur: 0.5, vol: 0.18, type: 'sawtooth', f0: 90, f1: 60, verb: 0.3 }); }, { gap: 400 }),
  bossRoar() { this.tone({ dur: 1.6, vol: 0.5, type: 'sawtooth', f0: 70, f1: 40, verb: 0.8, attack: 0.2 }); this.noiseHit({ dur: 1.4, vol: 0.4, type: 'bandpass', f0: 300, f1: 120, q: 1, verb: 0.8 }); },
  death() { this.tone({ dur: 2.5, vol: 0.4, type: 'sawtooth', f0: 200, f1: 30, verb: 0.9, attack: 0.05 }); this.noiseHit({ dur: 2, vol: 0.3, f0: 600, f1: 60, verb: 1 }); },
  heal() { this.tone({ dur: 0.4, vol: 0.18, type: 'sine', f0: 400, f1: 800, verb: 0.4 }); },
  deny() { this.tone({ dur: 0.12, vol: 0.15, type: 'square', f0: 200, f1: 150, verb: 0 }); },
};
