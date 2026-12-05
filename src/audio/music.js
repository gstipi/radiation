// Generative score + biome ambience. Layers: ambient bed (wind/biome), dark pad progression,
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
    // --- ambient bed: looping noise through a resonant lowpass with slow LFO ---
    this.ambSrc = c.createBufferSource(); this.ambSrc.buffer = A.noise; this.ambSrc.loop = true;
    this.ambF = c.createBiquadFilter(); this.ambF.type = 'lowpass'; this.ambF.frequency.value = 500; this.ambF.Q.value = 0.6;
    this.ambG = c.createGain(); this.ambG.gain.value = 0;
    this.ambSrc.connect(this.ambF).connect(this.ambG).connect(A.amb);
    this.lfo = c.createOscillator(); this.lfo.frequency.value = 0.08; this.lfoG = c.createGain(); this.lfoG.gain.value = 250;
    this.lfo.connect(this.lfoG).connect(this.ambF.frequency); this.lfo.start(); this.ambSrc.start();
    // hum (industrial / crater)
    this.hum = c.createOscillator(); this.hum.type = 'sawtooth'; this.hum.frequency.value = 55;
    this.humF = c.createBiquadFilter(); this.humF.type = 'lowpass'; this.humF.frequency.value = 180;
    this.humG = c.createGain(); this.humG.gain.value = 0;
    this.hum.connect(this.humF).connect(this.humG).connect(A.amb); this.hum.start();
    // music buses
    this.padBus = c.createGain(); this.padBus.gain.value = 0.5; this.padBus.connect(A.music);
    const pv = c.createGain(); pv.gain.value = 0.6; this.padBus.connect(pv).connect(A.verb);
    this.combatBus = c.createGain(); this.combatBus.gain.value = 0; this.combatBus.connect(A.music);
    this.bossBus = c.createGain(); this.bossBus.gain.value = 0; this.bossBus.connect(A.music);
    this.root = 45; this.scale = SCALES.minor; this.prog = PROGS[0]; this.bar = 0; this.step = 0;
    this.nextT = c.currentTime + 0.5; this.tempo = 72;
    this.timer = setInterval(() => this.schedule(), 100);
  }
  stop() { if (!this.on) return; clearInterval(this.timer); this.on = false; try { this.ambSrc.stop(); this.lfo.stop(); this.hum.stop(); } catch { /* */ } }

  setBiome(id) {
    if (!this.on || this.biome === id) return;
    this.biome = id;
    const p = AMB[BIOME_AMB[id] || 'wind'], c = this.a.ctx, t = c.currentTime;
    this.ambF.frequency.setTargetAtTime(p.f, t, 2); this.ambF.Q.setTargetAtTime(p.q, t, 2);
    this.ambG.gain.setTargetAtTime(p.g * 0.35, t, 2); this.lfo.frequency.setTargetAtTime(p.lfo, t, 2);
    this.humG.gain.setTargetAtTime(p.hum ? 0.05 : 0, t, 3); if (p.hum) this.hum.frequency.setTargetAtTime(p.hum, t, 1);
    this.amb = p;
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
    if (this.amb) this.ambG.gain.setTargetAtTime(this.amb.g * (0.35 + night * 0.15 + weather * 0.5), t, 1.5);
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
    // ambience one-shots
    const p = this.amb;
    if (p && step % 2 === 0) {
      if (p.chirp && Math.random() < p.chirp * 0.08) for (let i = 0; i < 3; i++) A.tone({ t: t - c.currentTime + i * 0.07, dur: 0.05, vol: 0.03, type: 'sine', f0: 3000 + Math.random() * 2000, f1: 4000 + Math.random() * 1000, out: A.amb, verb: 0.3 });
      if (p.bubble && Math.random() < p.bubble * 0.08) A.tone({ t: t - c.currentTime, dur: 0.12, vol: 0.05, type: 'sine', f0: 150 + Math.random() * 200, f1: 500, out: A.amb, verb: 0.2 });
      if (p.clank && Math.random() < p.clank * 0.04) A.noiseHit({ t: t - c.currentTime, dur: 0.4, vol: 0.06, type: 'bandpass', f0: 1200 + Math.random() * 2000, f1: 800, q: 8, out: A.amb, verb: 0.9 });
      if (p.drip && Math.random() < p.drip * 0.06) A.tone({ t: t - c.currentTime, dur: 0.08, vol: 0.05, type: 'sine', f0: 1800, f1: 900, out: A.amb, verb: 0.9 });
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
