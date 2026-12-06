// Generative score (ambience lives in ambience.js). Layers: dark pad progression,
// combat pulse (bass + percussion) and boss layer, crossfaded by intensity.
const SCALES = { minor: [0, 2, 3, 5, 7, 8, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10] };
const PROGS = [[0, 5, 3, 4], [0, 3, 5, 4], [0, 6, 5, 4], [0, 5, 6, 3]];
const AMB = {
  wind: { f: 500, q: 0.6, g: 0.5, lfo: 0.08 }, forest: { f: 380, q: 0.8, g: 0.45, lfo: 0.06, chirp: 0.15 }, city: { f: 280, q: 1, g: 0.5, lfo: 0.05, clank: 0.12 },
  swamp: { f: 220, q: 1.2, g: 0.45, lfo: 0.1, bubble: 0.6 }, desert: { f: 700, q: 0.5, g: 0.6, lfo: 0.12 }, industrial: { f: 260, q: 2, g: 0.45, lfo: 0.04, clank: 0.3, hum: 55 },
  tundra: { f: 900, q: 1.5, g: 0.6, lfo: 0.15 }, jungle: { f: 420, q: 0.7, g: 0.4, lfo: 0.07, chirp: 0.6 }, crater: { f: 160, q: 3, g: 0.5, lfo: 0.03, hum: 41 }, bunker: { f: 120, q: 2, g: 0.35, lfo: 0.02, hum: 50, drip: 0.4 },
};
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class Music {
  constructor(audio) { this.a = audio; this.on = false; this.intensity = 0; this.target = 0; this.boss = 0; this.night = 0; }

  start() {
    const A = this.a; if (!A.ready || this.on) return;
    const c = A.ctx; this.on = true;
    // music buses
    this.padBus = c.createGain(); this.padBus.gain.value = 0.5; this.padBus.connect(A.music);
    const pv = c.createGain(); pv.gain.value = 0.6; this.padBus.connect(pv).connect(A.verb);
    this.combatBus = c.createGain(); this.combatBus.gain.value = 0; this.combatBus.connect(A.music);
    this.bossBus = c.createGain(); this.bossBus.gain.value = 0; this.bossBus.connect(A.music);
    this.root = 45; this.scale = SCALES.minor; this.prog = PROGS[0]; this.bar = 0; this.step = 0;
    this.nextT = c.currentTime + 0.5; this.tempo = 72;
    this.timer = setInterval(() => this.schedule(), 100);
  }
  stop() { if (!this.on) return; clearInterval(this.timer); this.on = false; }

  setBiome(id) {
    if (!this.on || this.biome === id) return;
    this.biome = id;
    this.scale = id === 'crater' || id === 'bunker' ? SCALES.phrygian : id === 'jungle' || id === 'forest' ? SCALES.dorian : SCALES.minor;
  }

  setState({ intensity = 0, boss = false, night = 0, weather = 0 }) {
    if (!this.on) return;
    const c = this.a.ctx, t = c.currentTime;
    this.target = intensity; this.bossOn = boss;
    this.intensity += (this.target - this.intensity) * 0.05;
    this.combatBus.gain.setTargetAtTime(Math.min(1, this.intensity) * 0.55, t, 0.8);
    this.bossBus.gain.setTargetAtTime(boss ? 0.6 : 0, t, 1);
    this.padBus.gain.setTargetAtTime(0.5 - Math.min(0.25, this.intensity * 0.2), t, 2);
    this.tempo = boss ? 112 : 72 + Math.min(1, this.intensity) * 24;
  }

  schedule() {
    const A = this.a, c = A.ctx;
    if (!this.on || this.a.settings.mute) return;
    while (this.nextT < c.currentTime + 0.25) {
      const spb = 60 / this.tempo / 2; // eighth notes
      this.play(this.nextT, this.step);
      this.nextT += spb; this.step++;
      if (this.step % 16 === 0) { this.bar++; if (this.bar % 8 === 0) { this.prog = PROGS[Math.floor(Math.random() * PROGS.length)]; if (Math.random() < 0.3) this.root = [40, 43, 45, 47][Math.floor(Math.random() * 4)]; } }
    }
  }

  note(deg, oct = 0) { const s = this.scale, n = s.length; const o = Math.floor(deg / n); return this.root + s[((deg % n) + n) % n] + 12 * (o + oct); }

  play(t, step) {
    const A = this.a, c = A.ctx;
    const chordDeg = this.prog[Math.floor(this.bar / 2) % this.prog.length];
    // pad: new chord every 2 bars
    if (step % 32 === 0) {
      const dur = (60 / this.tempo) * 8;
      for (const d of [0, 2, 4]) this.voice(t, mtof(this.note(chordDeg + d, 0)), dur, 0.06, 'sawtooth', this.padBus, 900, 1.8);
      this.voice(t, mtof(this.note(chordDeg, -1)), dur, 0.08, 'triangle', this.padBus, 400, 2.5);
    }
    // sparse melancholic melody
    if (step % 8 === 4 && Math.random() < 0.22) this.voice(t, mtof(this.note(chordDeg + [0, 2, 4, 6, 7][Math.floor(Math.random() * 5)], 1)), 1.8, 0.04, 'sine', this.padBus, 2400, 0.05);
    // combat layer: pulsing bass + kick/hat
    if (this.intensity > 0.05) {
      if (step % 2 === 0) this.voice(t, mtof(this.note(chordDeg, -2)), 0.22, 0.16, 'sawtooth', this.combatBus, 300 + this.intensity * 400, 0.005);
      if (step % 4 === 0) this.kick(t, this.combatBus, 0.5);
      if (step % 4 === 2 && this.intensity > 0.4) this.hat(t, this.combatBus, 0.12);
      if (step % 8 === 6 && this.intensity > 0.7) this.snare(t, this.combatBus, 0.25);
    }
    // boss layer: driving low ostinato + toms
    if (this.bossOn) {
      this.voice(t, mtof(this.note(chordDeg + (step % 3 === 0 ? 1 : 0), -2)), 0.18, 0.18, 'square', this.bossBus, 500, 0.005);
      if (step % 2 === 0) this.kick(t, this.bossBus, 0.6);
      if (step % 8 === 4) this.snare(t, this.bossBus, 0.4);
      if (step % 16 === 14) this.voice(t, mtof(this.note(chordDeg + 7, 0)), 0.6, 0.08, 'sawtooth', this.bossBus, 1600, 0.01);
    }
  }

  voice(t, f, dur, vol, type, out, cutoff, attack) {
    const c = this.a.ctx;
    const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = (Math.random() - 0.5) * 12;
    const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = cutoff; fl.Q.value = 0.7;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.setTargetAtTime(0.0001, t + Math.max(attack, dur * 0.6), dur * 0.25);
    o.connect(fl).connect(g).connect(out); o.start(t); o.stop(t + dur + 1);
  }
  kick(t, out, vol) { const c = this.a.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25); o.connect(g).connect(out); o.start(t); o.stop(t + 0.3); }
  hat(t, out, vol) { const c = this.a.ctx, s = c.createBufferSource(); s.buffer = this.a.noise; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + 0.06); }
  snare(t, out, vol) { const c = this.a.ctx, s = c.createBufferSource(); s.buffer = this.a.noise; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + 0.2); }
}
const BIOME_AMB = { suburbs: 'wind', forest: 'forest', city: 'city', swamp: 'swamp', desert: 'desert', industrial: 'industrial', tundra: 'tundra', jungle: 'jungle', crater: 'crater', bunker: 'bunker' };
