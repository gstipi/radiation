// Procedural Web Audio sound effects — no sample files. Sounds are built from layered physical
// components (transient crack, filtered body, low thump, reverb/echo tail) with per-play variation,
// and can be positioned in the world (stereo pan + distance attenuation relative to the player).
export class Audio {
  constructor(settings) {
    this.settings = settings; this.ctx = null; this.last = {}; this.ready = false;
    this.listener = { x: 0, z: 0 }; this.voices = 0;
  }
  init() {
    if (this.ctx) { if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume().catch(() => {}); return; } // 'suspended', or 'interrupted' after a call on iOS
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = 0.9;
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -16; this.comp.ratio.value = 4; this.comp.attack.value = 0.003; this.comp.release.value = 0.2;
    this.master.connect(this.comp).connect(c.destination);
    this.sfx = c.createGain(); this.sfx.connect(this.master);
    this.music = c.createGain(); this.music.connect(this.master);
    this.amb = c.createGain(); this.amb.connect(this.master);
    // large outdoor reverb
    this.verb = c.createConvolver(); this.verb.buffer = this.impulse(2.8, 2.6);
    this.verbGain = c.createGain(); this.verbGain.gain.value = 0.28;
    this.verb.connect(this.verbGain).connect(this.master);
    // slap-back echo off distant ruins for gunshots and explosions
    this.slap = c.createDelay(1); this.slap.delayTime.value = 0.21;
    const fb = c.createGain(); fb.gain.value = 0.28; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
    this.slapOut = c.createGain(); this.slapOut.gain.value = 0.35;
    this.slap.connect(lp).connect(fb).connect(this.slap); lp.connect(this.slapOut).connect(this.master);
    // noise sources: white and brown (deeper, for booms, thuds and wind)
    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate); this.brown = c.createBuffer(1, len, c.sampleRate);
    const w = this.noise.getChannelData(0), b = this.brown.getChannelData(0); let last = 0;
    for (let i = 0; i < len; i++) { w[i] = Math.random() * 2 - 1; last = (last + 0.02 * w[i]) / 1.02; b[i] = last * 3.5; }
    this.applyVolumes();
    this.ready = true;
    if (this.onReady) this.onReady();
  }
  // the app went to the background / came back
  background(hidden) { if (!this.ctx) return; (hidden ? this.ctx.suspend() : this.ctx.resume()).catch(() => {}); }
  applyVolumes() {
    if (!this.ctx) return;
    const s = this.settings;
    this.sfx.gain.value = (s.sfxVol ?? 0.8);
    this.music.gain.value = (s.musicVol ?? 0.6) * 0.5;
    this.amb.gain.value = (s.sfxVol ?? 0.8) * 0.9;
  }
  impulse(sec, decay) {
    const c = this.ctx, len = c.sampleRate * sec, b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay) * (i < c.sampleRate * 0.012 ? 0.3 : 1); }
    return b;
  }
  throttle(key, ms) { const t = performance.now(); if (this.last[key] && t - this.last[key] < ms) return false; this.last[key] = t; return true; }

  // world position → { gain, pan }: screen-right in world space is (1, 0, -1)/sqrt(2)
  spatial(at) {
    if (!at) return { gain: 1, pan: 0 };
    const dx = at.x - this.listener.x, dz = at.z - this.listener.z, d = Math.hypot(dx, dz);
    return { gain: 1 / (1 + Math.max(0, d - 3) / 9), pan: Math.max(-0.85, Math.min(0.85, ((dx - dz) * Math.SQRT1_2) / 14)), d };
  }
  // route a voice: optional pan, then to bus, reverb and slap echo
  route(node, { out = this.sfx, verb = 0, slap = 0, pan = 0 } = {}) {
    const c = this.ctx;
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; node = node.connect(p); }
    node.connect(out);
    if (verb) { const vg = c.createGain(); vg.gain.value = verb; node.connect(vg).connect(this.verb); }
    if (slap) { const sg = c.createGain(); sg.gain.value = slap; node.connect(sg).connect(this.slap); }
  }
  // filtered noise burst. src: 'white' | 'brown'; sweep f0→f1; attack/decay envelope.
  noiseHit({ t = 0, dur = 0.15, vol = 0.5, type = 'lowpass', f0 = 3000, f1 = 0, q = 0.8, out, verb = 0.15, slap = 0, pan = 0, src = 'white', attack = 0.003, rate = 1 } = {}) {
    const c = this.ctx, now = c.currentTime + t;
    const s = c.createBufferSource(); s.buffer = src === 'brown' ? this.brown : this.noise; s.playbackRate.value = rate * (0.9 + Math.random() * 0.2);
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, now); if (f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), now + attack); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    this.route(s.connect(f).connect(g), { out: out || this.sfx, verb, slap, pan });
    s.start(now, Math.random() * 1.5); s.stop(now + dur + 0.05);
    this.track(dur);
  }
  tone({ t = 0, dur = 0.2, vol = 0.3, type = 'sine', f0 = 200, f1 = 0, out, verb = 0.1, slap = 0, pan = 0, attack = 0.004 } = {}) {
    const c = this.ctx, now = c.currentTime + t;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, now); if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), now + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), now + attack); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    this.route(o.connect(g), { out: out || this.sfx, verb, slap, pan });
    o.start(now); o.stop(now + dur + 0.05);
    this.track(dur);
  }
  // struck metal: inharmonic partials with fast decay
  ping({ t = 0, f = 1200, dur = 0.12, vol = 0.12, pan = 0, verb = 0.15 } = {}) {
    for (const [r, a] of [[1, 1], [2.76, 0.5], [5.4, 0.25]]) this.tone({ t, dur: dur / r ** 0.3, vol: vol * a, f0: f * r, pan, verb });
  }
  // voiced growl / groan / shout: noise through formant bandpasses with amplitude flutter
  vocal({ t = 0, dur = 0.6, vol = 0.2, f = 220, f2 = 0, q = 5, flutter = 25, glide = 0.85, pan = 0, verb = 0.3, src = 'brown' } = {}) {
    const c = this.ctx, now = c.currentTime + t;
    const s = c.createBufferSource(); s.buffer = src === 'brown' ? this.brown : this.noise;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(vol, now + dur * 0.2); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    const am = c.createGain(); am.gain.value = 0.6; const lfo = c.createOscillator(); lfo.frequency.value = flutter * (0.8 + Math.random() * 0.4); const lg = c.createGain(); lg.gain.value = 0.4; lfo.connect(lg).connect(am.gain);
    const mix = c.createGain();
    for (const [fr, gain] of [[f, 1], [f2 || f * 2.6, 0.45]]) {
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
      bp.frequency.setValueAtTime(fr, now); bp.frequency.exponentialRampToValueAtTime(fr * glide, now + dur);
      const bg = c.createGain(); bg.gain.value = gain * 3; s.connect(bp).connect(bg).connect(mix);
    }
    this.route(mix.connect(am).connect(g), { verb, pan });
    s.start(now, Math.random()); s.stop(now + dur + 0.05); lfo.start(now); lfo.stop(now + dur + 0.05);
    this.track(dur);
  }
  // gunshot: crack + body + thump + tail
  gun({ crack = 0.012, body = 1100, bodyDur = 0.08, thump = 120, thumpDur = 0.12, tail = 0.4, vol = 0.6, pan = 0, dist = 1, slap = 0.5 } = {}) {
    const v = vol * dist, j = 0.92 + Math.random() * 0.16, far = dist < 0.6;
    if (!far) this.noiseHit({ dur: crack, vol: v * 0.9, type: 'highpass', f0: 3500 * j, q: 0.7, verb: 0, pan });
    this.noiseHit({ dur: bodyDur, vol: v * 0.8, type: 'bandpass', f0: body * j * (far ? 0.6 : 1), f1: body * 0.5, q: 0.8, verb: 0.15, slap: slap * 0.6, pan });
    this.tone({ dur: thumpDur, vol: v * 0.55, f0: thump * j, f1: thump * 0.4, verb: 0.05, pan });
    this.noiseHit({ t: 0.01, dur: tail, vol: v * 0.22, type: 'lowpass', f0: 1100, f1: 180, src: 'brown', attack: 0.02, verb: 0.4, slap, pan });
  }
  track(dur) { this.voices++; setTimeout(() => this.voices--, (dur + 0.1) * 1000); }

  play(name, opt = {}) {
    if (!this.ready || this.settings.mute) return;
    const fn = SOUNDS[name];
    if (!fn) return;
    if (this.voices > 90 && !fn.important) return; // keep mobile CPUs happy in big fights
    if (!this.throttle(opt.key || name, fn.gap ?? 25)) return;
    const sp = this.spatial(opt.at);
    if (sp.gain < 0.08) return;
    try { fn.call(this, { ...opt, pan: sp.pan, dist: sp.gain }); } catch (e) { /* ignore audio errors */ }
  }
}

const S = (fn, gap, important) => Object.assign(fn, { gap, important });
const vary = (a = 0.1) => 1 + (Math.random() * 2 - 1) * a;

const SOUNDS = {
  // ---------- firearms ----------
  pistol: S(function (o) { this.gun({ crack: 0.01, body: 1300, bodyDur: 0.07, thump: 150, thumpDur: 0.09, tail: 0.35, vol: 0.55, pan: o.pan }); }, 40),
  revolver: S(function (o) { this.gun({ crack: 0.014, body: 950, bodyDur: 0.11, thump: 110, thumpDur: 0.16, tail: 0.7, vol: 0.7, pan: o.pan, slap: 0.8 }); }, 60),
  smg: S(function (o) { this.gun({ crack: 0.008, body: 1500, bodyDur: 0.05, thump: 160, thumpDur: 0.06, tail: 0.22, vol: 0.42, pan: o.pan, slap: 0.25 }); }, 30),
  rifle: S(function (o) { this.gun({ crack: 0.014, body: 1150, bodyDur: 0.08, thump: 105, thumpDur: 0.12, tail: 0.5, vol: 0.58, pan: o.pan, slap: 0.5 }); }, 35),
  sniper: S(function (o) { this.gun({ crack: 0.02, body: 760, bodyDur: 0.14, thump: 85, thumpDur: 0.28, tail: 1.2, vol: 0.8, pan: o.pan, slap: 1 }); }, 80),
  amr: S(function (o) { this.gun({ crack: 0.024, body: 600, bodyDur: 0.18, thump: 70, thumpDur: 0.4, tail: 1.6, vol: 0.95, pan: o.pan, slap: 1.2 }); this.noiseHit({ t: 0.03, dur: 0.5, vol: 0.2, type: 'lowpass', f0: 300, src: 'brown', verb: 0.5 }); }, 100),
  shotgun: S(function (o) { this.gun({ crack: 0.016, body: 620, bodyDur: 0.16, thump: 90, thumpDur: 0.24, tail: 0.9, vol: 0.85, pan: o.pan, slap: 0.9 }); this.noiseHit({ t: 0.01, dur: 0.05, vol: 0.25, type: 'bandpass', f0: 2600, q: 1.5, verb: 0 }); }, 60),
  bow: S(function (o) { this.tone({ dur: 0.09, vol: 0.18, type: 'triangle', f0: 150 * vary(), f1: 110, verb: 0.05, pan: o.pan }); this.noiseHit({ dur: 0.06, vol: 0.15, type: 'bandpass', f0: 1800, q: 1.2, verb: 0, pan: o.pan }); this.noiseHit({ t: 0.02, dur: 0.12, vol: 0.06, type: 'highpass', f0: 3000, f1: 1500, verb: 0.1 }); }, 60),
  laser: S(function (o) { for (let i = 0; i < 5; i++) this.noiseHit({ t: i * 0.012, dur: 0.012, vol: 0.18, type: 'highpass', f0: 4500, verb: 0, pan: o.pan }); this.tone({ dur: 0.12, vol: 0.04, f0: 5200 * vary(0.05), f1: 3800, verb: 0.1 }); this.tone({ dur: 0.08, vol: 0.18, f0: 160, f1: 60, verb: 0.05 }); }, 50),
  rail: S(function (o) { this.gun({ crack: 0.02, body: 900, bodyDur: 0.1, thump: 75, thumpDur: 0.3, tail: 1.0, vol: 0.75, pan: o.pan, slap: 1 }); this.tone({ dur: 0.35, vol: 0.05, f0: 6000, f1: 2500, verb: 0.3 }); for (let i = 0; i < 6; i++) this.noiseHit({ t: 0.02 + i * 0.02, dur: 0.01, vol: 0.12, type: 'highpass', f0: 5000, verb: 0 }); }, 100),
  zap: S(function (o) { for (let i = 0; i < 7; i++) this.noiseHit({ t: Math.random() * 0.08, dur: 0.008 + Math.random() * 0.01, vol: 0.2, type: 'highpass', f0: 3000 + Math.random() * 3000, verb: 0.05, pan: o.pan }); this.tone({ dur: 0.1, vol: 0.05, type: 'triangle', f0: 120, f1: 100 }); }, 50),
  flame: S(function (o) { this.noiseHit({ dur: 0.28, vol: 0.22, type: 'bandpass', f0: 520 * vary(), f1: 380, q: 0.6, src: 'brown', attack: 0.04, verb: 0.05, pan: o.pan }); if (Math.random() < 0.5) this.noiseHit({ t: Math.random() * 0.15, dur: 0.01, vol: 0.12, type: 'highpass', f0: 2500, verb: 0 }); }, 70),
  thump: S(function (o) { this.tone({ dur: 0.14, vol: 0.45, f0: 170 * vary(), f1: 70, verb: 0.1, pan: o.pan }); this.noiseHit({ dur: 0.1, vol: 0.25, type: 'bandpass', f0: 420, q: 1.5, src: 'brown', verb: 0.1 }); this.noiseHit({ t: 0.03, dur: 0.3, vol: 0.06, type: 'highpass', f0: 2000, f1: 900, verb: 0.2 }); }, 60),
  rocket: S(function (o) { this.noiseHit({ dur: 0.9, vol: 0.32, type: 'bandpass', f0: 1600, f1: 500, q: 0.7, attack: 0.03, verb: 0.3, slap: 0.4, pan: o.pan }); this.tone({ dur: 0.18, vol: 0.4, f0: 110, f1: 45, verb: 0.1 }); }, 100),
  // ---------- melee ----------
  swing: S(function (o) { this.noiseHit({ dur: 0.17, vol: 0.14, type: 'bandpass', f0: 500 * vary(), f1: 1500, q: 1.6, attack: 0.05, verb: 0, pan: o.pan }); }, 40),
  slash: S(function (o) { this.noiseHit({ dur: 0.13, vol: 0.13, type: 'bandpass', f0: 1200 * vary(), f1: 3200, q: 2, attack: 0.03, verb: 0, pan: o.pan }); }, 40),
  heavy: S(function (o) { this.noiseHit({ dur: 0.26, vol: 0.2, type: 'bandpass', f0: 260 * vary(), f1: 700, q: 1.2, attack: 0.08, src: 'brown', verb: 0, pan: o.pan }); }, 60),
  saw: S(function (o) { for (const f of [52, 55.5]) this.tone({ dur: 0.14, vol: 0.06, type: 'sawtooth', f0: f * vary(0.03), verb: 0, attack: 0.02, pan: o.pan }); this.noiseHit({ dur: 0.12, vol: 0.05, type: 'bandpass', f0: 900, q: 1, verb: 0 }); }, 90),
  // ---------- impacts ----------
  hit: S(function (o) {
    const p = o.pan;
    if (o.metal) this.ping({ f: 900 + Math.random() * 900, dur: 0.1, vol: 0.06 * o.dist, pan: p });
    else { this.noiseHit({ dur: 0.07, vol: 0.2 * o.dist, type: 'lowpass', f0: 650 * vary(), src: 'brown', verb: 0, pan: p }); this.tone({ dur: 0.05, vol: 0.12 * o.dist, f0: 95 * vary(), f1: 55, verb: 0, pan: p }); }
  }, 30),
  crit: S(function (o) { this.noiseHit({ dur: 0.025, vol: 0.18 * o.dist, type: 'bandpass', f0: 2400, q: 2, verb: 0, pan: o.pan }); this.noiseHit({ dur: 0.09, vol: 0.22 * o.dist, type: 'lowpass', f0: 500, src: 'brown', verb: 0.05, pan: o.pan }); }, 60),
  meleeHit: S(function (o) { this.noiseHit({ dur: 0.13, vol: 0.4, type: 'lowpass', f0: 380 * vary(), src: 'brown', verb: 0.05, pan: o.pan }); this.tone({ dur: 0.1, vol: 0.3, f0: 75, f1: 42, verb: 0 }); this.noiseHit({ dur: 0.04, vol: 0.12, type: 'bandpass', f0: 1500, q: 2, verb: 0 }); }, 40),
  die: S(function (o) {
    const p = o.pan, v = o.dist;
    if (o.kind === 'metal') { for (let i = 0; i < 4; i++) this.ping({ t: Math.random() * 0.25, f: 500 + Math.random() * 1400, dur: 0.15, vol: 0.06 * v, pan: p }); this.noiseHit({ dur: 0.3, vol: 0.12 * v, type: 'bandpass', f0: 2200, f1: 600, q: 1.5, verb: 0.2, pan: p }); }
    else {
      this.vocal({ dur: 0.35 + Math.random() * 0.25, vol: 0.14 * v, f: 260 * vary(0.25), q: 4, flutter: 18, glide: 0.6, pan: p });
      this.noiseHit({ t: 0.18, dur: 0.18, vol: 0.18 * v, type: 'lowpass', f0: 260, src: 'brown', verb: 0.1, pan: p });          // body falls
    }
  }, 45),
  boom: S(function (o) {
    const sz = o.size || 1, v = o.dist, p = o.pan;
    this.noiseHit({ dur: 0.05, vol: 0.6 * v, type: 'highpass', f0: 1800, verb: 0, pan: p });
    this.tone({ dur: 1.1 * sz, vol: 0.7 * v, f0: 62, f1: 24, attack: 0.01, verb: 0.2, pan: p });
    this.noiseHit({ dur: 1.4 * sz, vol: 0.75 * v, type: 'lowpass', f0: 1300, f1: 110, src: 'brown', attack: 0.008, verb: 0.6, slap: 0.9, pan: p });
    for (let i = 0; i < 8; i++) this.noiseHit({ t: 0.15 + Math.random() * 1.1 * sz, dur: 0.012, vol: 0.08 * v, type: 'highpass', f0: 2500, verb: 0.2, pan: p + (Math.random() - 0.5) * 0.4 }); // crackle & debris
  }, 70, true),
  // ---------- player ----------
  hurt: S(function () { this.vocal({ dur: 0.18, vol: 0.2, f: 520 * vary(0.1), f2: 1500, q: 6, flutter: 40, glide: 0.8, verb: 0.02 }); this.noiseHit({ dur: 0.08, vol: 0.25, type: 'lowpass', f0: 420, src: 'brown', verb: 0 }); }, 140),
  dash: S(function () { this.noiseHit({ dur: 0.22, vol: 0.16, type: 'bandpass', f0: 700, f1: 1800, q: 0.9, attack: 0.04, verb: 0 }); this.noiseHit({ t: 0.12, dur: 0.06, vol: 0.12, type: 'bandpass', f0: 2600, q: 1, verb: 0 }); }, 150),
  step: S(function (o) {
    if (o.surface === 'snow') this.noiseHit({ dur: 0.07, vol: 0.05, type: 'lowpass', f0: 1100 * vary(), src: 'brown', attack: 0.01, verb: 0 });
    else if (o.surface === 'hard') this.noiseHit({ dur: 0.03, vol: 0.05, type: 'bandpass', f0: 1600 * vary(), q: 1.4, verb: 0.02 });
    else { this.noiseHit({ dur: 0.05, vol: 0.045, type: 'bandpass', f0: 2600 * vary(0.2), q: 0.9, verb: 0 }); this.noiseHit({ dur: 0.04, vol: 0.05, type: 'lowpass', f0: 240, src: 'brown', verb: 0 }); }
  }, 120),
  reload: S(function () {
    this.noiseHit({ dur: 0.012, vol: 0.12, type: 'bandpass', f0: 2600, q: 8, verb: 0 });                                        // mag release
    this.noiseHit({ t: 0.05, dur: 0.07, vol: 0.05, type: 'bandpass', f0: 1400, f1: 900, q: 2, verb: 0 });                       // slide out
    this.noiseHit({ t: 0.17, dur: 0.016, vol: 0.16, type: 'bandpass', f0: 2100, q: 7, verb: 0.02 });                           // mag seated
    this.noiseHit({ t: 0.26, dur: 0.012, vol: 0.12, type: 'bandpass', f0: 3000, q: 9, verb: 0.02 });                           // bolt
  }, 220),
  empty: S(function () { this.noiseHit({ dur: 0.008, vol: 0.12, type: 'bandpass', f0: 3200, q: 10, verb: 0 }); }, 300),
  pickup: S(function () { this.noiseHit({ dur: 0.012, vol: 0.05, type: 'bandpass', f0: 3600 * vary(), q: 3, verb: 0.02 }); }, 45),
  item: S(function () { this.noiseHit({ dur: 0.2, vol: 0.09, type: 'bandpass', f0: 1900, q: 0.8, attack: 0.03, verb: 0.02 }); this.ping({ t: 0.08, f: 1400 * vary(), dur: 0.08, vol: 0.04 }); }, 80),
  rare: S(function () { this.noiseHit({ dur: 0.25, vol: 0.09, type: 'bandpass', f0: 1800, q: 0.8, attack: 0.03, verb: 0.05 }); for (const [f, t] of [[220, 0], [330, 0.05]]) this.tone({ t, dur: 1.4, vol: 0.06, type: 'triangle', f0: f, attack: 0.35, verb: 0.6 }); }, 300),
  levelup: S(function () { this.noiseHit({ dur: 1.2, vol: 0.05, type: 'bandpass', f0: 1500, f1: 3500, q: 2, attack: 0.4, verb: 0.4 }); for (const [f, t] of [[110, 0], [165, 0.08], [220, 0.16]]) this.tone({ t, dur: 2.0, vol: 0.08, type: 'triangle', f0: f, attack: 0.5, verb: 0.7 }); }, 500, true),
  heal: S(function () { this.noiseHit({ dur: 0.3, vol: 0.09, type: 'highpass', f0: 4500, attack: 0.02, verb: 0.05 }); this.noiseHit({ t: 0.3, dur: 0.45, vol: 0.05, type: 'bandpass', f0: 700, q: 1.2, attack: 0.15, verb: 0.1 }); }, 200),
  death: S(function () { this.noiseHit({ dur: 0.3, vol: 0.35, type: 'lowpass', f0: 280, src: 'brown', verb: 0.3 }); this.vocal({ t: 0.05, dur: 1.2, vol: 0.12, f: 300, f2: 900, q: 5, flutter: 8, glide: 0.5, verb: 0.6 }); this.noiseHit({ t: 0.4, dur: 3.5, vol: 0.12, type: 'lowpass', f0: 500, f1: 120, src: 'brown', attack: 1.2, verb: 0.8 }); }, 2000, true),
  geiger: S(function ({ vol = 0.2 } = {}) { this.noiseHit({ dur: 0.012, vol, type: 'highpass', f0: 3000, verb: 0 }); }, 8),
  ui: S(function () { this.noiseHit({ dur: 0.006, vol: 0.08, type: 'bandpass', f0: 2200, q: 5, verb: 0 }); }, 40),
  deny: S(function () { this.noiseHit({ dur: 0.01, vol: 0.09, type: 'bandpass', f0: 900, q: 6, verb: 0 }); this.noiseHit({ t: 0.07, dur: 0.01, vol: 0.07, type: 'bandpass', f0: 800, q: 6, verb: 0 }); }, 150),
  // ---------- enemies (positioned) ----------
  windup: S(function (o) { this.noiseHit({ dur: 0.4, vol: 0.12 * o.dist, type: 'bandpass', f0: 300, f1: 900, q: 3, src: 'brown', attack: 0.3, verb: 0.1, pan: o.pan }); }, 120),
  enemyShot: S(function (o) { this.gun({ crack: 0.01, body: 1000, bodyDur: 0.08, thump: 110, thumpDur: 0.1, tail: 0.6, vol: 0.45, pan: o.pan, dist: o.dist * 0.9, slap: 0.7 }); }, 55),
  spit: S(function (o) { this.noiseHit({ dur: 0.18, vol: 0.18 * o.dist, type: 'lowpass', f0: 700, src: 'brown', verb: 0.05, pan: o.pan }); this.noiseHit({ t: 0.03, dur: 0.12, vol: 0.08 * o.dist, type: 'bandpass', f0: 380, q: 4, verb: 0, pan: o.pan }); }, 90),
  growl: S(function (o) { this.vocal({ dur: 0.5, vol: 0.16 * o.dist, f: 180 * vary(0.2), q: 5, flutter: 28, glide: 0.8, pan: o.pan }); }, 350),
  // enemy vocalisations by voice type
  voice: S(function (o) {
    const p = o.pan, v = o.dist;
    switch (o.kind) {
      case 'snarl': this.vocal({ dur: 0.4 + Math.random() * 0.3, vol: 0.13 * v, f: 420 * vary(0.2), q: 6, flutter: 45, glide: 0.75, pan: p }); break;
      case 'squeal': this.vocal({ dur: 0.18, vol: 0.08 * v, f: 1800 * vary(0.2), f2: 3200, q: 10, flutter: 60, glide: 1.2, pan: p, src: 'white' }); break;
      case 'roar': this.vocal({ dur: 0.9, vol: 0.2 * v, f: 110 * vary(0.15), f2: 300, q: 4, flutter: 20, glide: 0.75, pan: p, verb: 0.5 }); break;
      case 'moan': this.vocal({ dur: 1.1 + Math.random() * 0.5, vol: 0.1 * v, f: 330 * vary(0.2), f2: 850, q: 7, flutter: 6, glide: 0.7, pan: p, verb: 0.5 }); break;
      case 'shout': this.vocal({ dur: 0.35 + Math.random() * 0.3, vol: 0.11 * v, f: 600 * vary(0.15), f2: 1700, q: 5, flutter: 12, glide: 0.9, pan: p, verb: 0.35, src: 'white' }); if (Math.random() < 0.5) this.vocal({ t: 0.45, dur: 0.3, vol: 0.09 * v, f: 520, f2: 1500, q: 5, flutter: 12, glide: 0.85, pan: p, verb: 0.35, src: 'white' }); break;
      case 'servo': this.tone({ dur: 0.35, vol: 0.05 * v, type: 'sawtooth', f0: 220 * vary(0.2), f1: 380, verb: 0.1, pan: p }); this.noiseHit({ dur: 0.3, vol: 0.04 * v, type: 'bandpass', f0: 1800, q: 3, verb: 0, pan: p }); this.ping({ t: 0.32, f: 2200, dur: 0.05, vol: 0.03 * v, pan: p }); break;
      case 'chitter': for (let i = 0; i < 5; i++) this.noiseHit({ t: i * 0.04 + Math.random() * 0.02, dur: 0.015, vol: 0.06 * v, type: 'bandpass', f0: 3500 * vary(0.2), q: 6, verb: 0.05, pan: p }); break;
    }
  }, 260),
  bossRoar: S(function () { this.vocal({ dur: 1.8, vol: 0.32, f: 85, f2: 210, q: 3, flutter: 16, glide: 0.7, verb: 0.7 }); this.tone({ dur: 1.6, vol: 0.3, f0: 48, f1: 32, attack: 0.3, verb: 0.3 }); }, 1500, true),
};
