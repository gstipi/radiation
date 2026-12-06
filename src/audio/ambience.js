// Living soundscape: layered wind with gusts, biome beds, random distant events (thunder, far-off
// gunfire, howls, crows, creaking metal, radio static, insects...), and a combat layer that reacts
// to danger — wind ducks, a tension drone swells with nearby enemies, a heartbeat at low health
// and a faint tinnitus near death.
const BED = {
  // wind: band centre / Q / level; whistle: high resonant wind through ruins; rumble: low bed; hum: machinery
  suburbs: { wind: 520, q: 0.7, lvl: 0.5, whistle: 0.15, rumble: 0.25 },
  forest: { wind: 380, q: 0.8, lvl: 0.42, whistle: 0.05, rumble: 0.2 },
  city: { wind: 300, q: 1.0, lvl: 0.45, whistle: 0.35, rumble: 0.35 },
  swamp: { wind: 240, q: 1.1, lvl: 0.35, whistle: 0, rumble: 0.3 },
  desert: { wind: 700, q: 0.5, lvl: 0.6, whistle: 0.25, rumble: 0.2 },
  industrial: { wind: 280, q: 1.4, lvl: 0.4, whistle: 0.3, rumble: 0.4, hum: 55 },
  tundra: { wind: 900, q: 1.4, lvl: 0.62, whistle: 0.5, rumble: 0.25 },
  jungle: { wind: 420, q: 0.7, lvl: 0.32, whistle: 0, rumble: 0.25 },
  crater: { wind: 180, q: 2.5, lvl: 0.45, whistle: 0.2, rumble: 0.55, hum: 41 },
  bunker: { wind: 130, q: 2, lvl: 0.12, whistle: 0, rumble: 0.45, hum: 50 },
};
// distant event weights per biome (night-only / day-only events are filtered below)
const EVENTS = {
  suburbs: { thunder: 1, shots: 2, howl: 2, crow: 3, creak: 2, debris: 2, radio: 0.5, insects: 1 },
  forest: { thunder: 1, shots: 1, howl: 3, crow: 4, creak: 2, debris: 1, insects: 2 },
  city: { thunder: 1, shots: 3, howl: 1, creak: 3, debris: 3, radio: 2, clank: 2 },
  swamp: { thunder: 1, howl: 1, insects: 4, bubbles: 4, creak: 1 },
  desert: { thunder: 1, shots: 2, howl: 2, debris: 1, clank: 1 },
  industrial: { thunder: 1, shots: 2, creak: 3, clank: 4, radio: 2, debris: 2 },
  tundra: { thunder: 1, howl: 4, creak: 2, debris: 1 },
  jungle: { thunder: 2, insects: 5, roar: 2, crow: 1, bubbles: 1 },
  crater: { thunder: 3, roar: 3, clank: 1, debris: 2, radio: 1 },
  bunker: { drip: 6, clank: 2, creak: 2, debris: 1 },
};
const NIGHT_ONLY = new Set(['howl', 'insects']), DAY_ONLY = new Set(['crow']);

export class Ambience {
  constructor(audio) { this.a = audio; this.on = false; this.biome = null; this.st = { intensity: 0, night: 0, weather: 0, hp: 1, boss: false, dead: false }; this.int = 0; }

  loop(buf, rate = 1) { const c = this.a.ctx, s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * 1.5); return s; }

  start() {
    const A = this.a; if (!A.ready || this.on) return;
    const c = A.ctx, out = A.amb; this.on = true;
    const filt = (type, f, q) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    const gain = (v) => { const g = c.createGain(); g.gain.value = v; return g; };
    // low rumble bed
    this.rumbleG = gain(0); this.loop(A.brown, 0.5).connect(filt('lowpass', 140, 0.7)).connect(this.rumbleG).connect(out);
    // main wind: brown noise through a moving band, slowly panning
    this.windF = filt('bandpass', 500, 0.7); this.windG = gain(0); this.windP = c.createStereoPanner ? c.createStereoPanner() : gain(1);
    this.loop(A.brown).connect(this.windF).connect(this.windG).connect(this.windP).connect(out);
    // second wind layer (opposite side) for width
    this.wind2F = filt('bandpass', 700, 0.9); this.wind2G = gain(0); this.wind2P = c.createStereoPanner ? c.createStereoPanner() : gain(1);
    this.loop(A.noise, 0.7).connect(this.wind2F).connect(this.wind2G).connect(this.wind2P).connect(out);
    // whistle through ruins: narrow resonant band that wanders
    this.whF = filt('bandpass', 1400, 14); this.whG = gain(0); this.loop(A.noise).connect(this.whF).connect(this.whG).connect(out);
    // machinery hum
    this.hum = c.createOscillator(); this.hum.type = 'sawtooth'; this.hum.frequency.value = 55; this.humG = gain(0);
    this.hum.connect(filt('lowpass', 160, 1)).connect(this.humG).connect(out); this.hum.start();
    // combat tension: detuned low drone + noise, opening up with danger
    this.tenF = filt('lowpass', 160, 3); this.tenG = gain(0); this.tenF.connect(this.tenG).connect(out);
    const tv = gain(0.35); this.tenG.connect(tv).connect(A.verb);
    this.tenOsc = [49, 51.9, 73.4].map((f) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const g = gain(0.33); o.connect(g).connect(this.tenF); o.start(); return o; });
    this.loop(A.brown, 0.8).connect(gain(0.5)).connect(this.tenF);
    // tinnitus near death
    this.tin = c.createOscillator(); this.tin.frequency.value = 6100; this.tinG = gain(0); this.tin.connect(this.tinG).connect(out); this.tin.start();
    this.nextGust = 0; this.nextEvent = c.currentTime + 2; this.nextBeat = 0;
    this.timer = setInterval(() => this.tick(), 100);
    this.setBiome(this.pendingBiome || 'suburbs');
  }

  setBiome(id) {
    if (!this.on) { this.pendingBiome = id; return; }
    if (this.biome === id) return;
    this.biome = id; this.bed = BED[id] || BED.suburbs;
    const t = this.a.ctx.currentTime, b = this.bed;
    this.windF.frequency.setTargetAtTime(b.wind, t, 2); this.windF.Q.setTargetAtTime(b.q, t, 2);
    this.wind2F.frequency.setTargetAtTime(b.wind * 1.6, t, 2);
    this.humG.gain.setTargetAtTime(b.hum ? 0.045 : 0, t, 3); if (b.hum) this.hum.frequency.setTargetAtTime(b.hum, t, 1);
    this.levels(1.5);
  }

  setState(s) { Object.assign(this.st, s); }

  // continuous levels, recomputed every tick
  levels(tc = 0.6) {
    const t = this.a.ctx.currentTime, b = this.bed, st = this.st;
    this.int += (Math.min(1.2, st.intensity + (st.boss ? 0.6 : 0)) - this.int) * 0.08;
    const k = Math.min(1, this.int), duck = 1 - 0.55 * k;
    const storm = 1 + st.weather * 0.9, night = 1 - st.night * 0.25;
    const gust = this.gust || 1;
    this.windG.gain.setTargetAtTime(b.lvl * 0.3 * duck * storm * night * gust, t, tc);
    this.wind2G.gain.setTargetAtTime(b.lvl * 0.12 * duck * storm * gust, t, tc);
    this.whG.gain.setTargetAtTime(b.whistle * 0.06 * duck * storm * gust * gust, t, tc);
    this.rumbleG.gain.setTargetAtTime(b.rumble * 0.35 * (0.8 + k * 0.5), t, tc);
    this.tenG.gain.setTargetAtTime(st.dead ? 0 : 0.11 * Math.pow(k, 1.3), t, 0.8);
    this.tenF.frequency.setTargetAtTime(150 + 750 * k, t, 0.8);
    this.tinG.gain.setTargetAtTime(!st.dead && st.hp < 0.2 ? ((0.2 - st.hp) / 0.2) * 0.012 : 0, t, 0.5);
  }

  tick() {
    const A = this.a, c = A.ctx, now = c.currentTime;
    if (!this.on || A.settings.mute) return;
    const st = this.st;
    // gusts: swell the wind every few seconds, harder in storms
    if (now > this.nextGust) {
      this.gust = 1 + Math.random() * (0.9 + st.weather);
      this.nextGust = now + 2 + Math.random() * 3;
      setTimeout(() => { this.gust = 0.85 + Math.random() * 0.25; }, 1200 + Math.random() * 1800);
      this.windF.frequency.setTargetAtTime(this.bed.wind * (0.8 + Math.random() * 0.5), now, 1.5);
      this.whF.frequency.setTargetAtTime(900 + Math.random() * 1400, now, 1.2);
      if (this.windP.pan) { this.windP.pan.setTargetAtTime(Math.random() * 1.2 - 0.6, now, 2); this.wind2P.pan.setTargetAtTime(Math.random() * 1.2 - 0.6, now, 2); }
    }
    this.levels();
    // heartbeat at low health (faster the closer to death)
    if (!st.dead && st.hp < 0.35 && now > this.nextBeat) {
      const bpm = 70 + 70 * (1 - st.hp / 0.35);
      this.beat(0); this.beat(0.16);
      this.nextBeat = now + 60 / bpm;
    }
    // distant events
    if (now > this.nextEvent) {
      const calm = 1 - Math.min(1, this.int);
      this.nextEvent = now + (3 + Math.random() * 7) * (1 + this.int);
      if (Math.random() < 0.35 + calm * 0.5) this.event();
    }
  }

  beat(t) { this.a.tone({ t, dur: 0.18, vol: 0.32, f0: 62, f1: 38, out: this.a.amb, verb: 0, attack: 0.01 }); }

  event() {
    const A = this.a, st = this.st, table = EVENTS[this.biome] || EVENTS.suburbs;
    const entries = Object.entries(table).filter(([k]) => !(NIGHT_ONLY.has(k) && st.night < 0.5) && !(DAY_ONLY.has(k) && st.night > 0.5));
    if (st.weather > 0.3) entries.push(['thunder', 3]);
    let tot = 0; for (const [, w] of entries) tot += w;
    let r = Math.random() * tot, kind = entries[0][0];
    for (const [k, w] of entries) { r -= w; if (r <= 0) { kind = k; break; } }
    const pan = Math.random() * 1.6 - 0.8, out = A.amb;
    switch (kind) {
      case 'thunder': A.noiseHit({ dur: 3.2, vol: 0.28, type: 'lowpass', f0: 260, f1: 50, src: 'brown', attack: 0.5, verb: 0.7, out, pan }); A.noiseHit({ t: 0.3, dur: 1.8, vol: 0.12, type: 'lowpass', f0: 160, src: 'brown', attack: 0.2, verb: 0.6, out, pan: -pan }); break;
      case 'shots': { const n = 2 + Math.floor(Math.random() * 4); let t = 0; for (let i = 0; i < n; i++) { t += 0.12 + Math.random() * 0.5; setTimeout(() => A.gun({ body: 900, bodyDur: 0.08, thump: 100, thumpDur: 0.1, tail: 0.8, vol: 0.5, pan, dist: 0.18 + Math.random() * 0.08, slap: 1 }), t * 1000); } break; }
      case 'howl': A.vocal({ dur: 2.2, vol: 0.05, f: 520 + Math.random() * 120, f2: 1100, q: 14, flutter: 5, glide: 0.72, pan, verb: 0.9 }); break;
      case 'crow': for (let i = 0; i < 2 + Math.floor(Math.random() * 2); i++) A.vocal({ t: i * 0.38, dur: 0.22, vol: 0.05, f: 900, f2: 2100, q: 7, flutter: 70, glide: 0.85, pan, verb: 0.5, src: 'white' }); break;
      case 'creak': { let t = 0; const f = 900 + Math.random() * 900; for (let i = 0; i < 14; i++) { t += 0.05 - i * 0.002; A.noiseHit({ t, dur: 0.01, vol: 0.03, type: 'bandpass', f0: f + i * 25, q: 12, verb: 0.4, out, pan }); } break; }
      case 'clank': A.ping({ f: 260 + Math.random() * 300, dur: 0.9, vol: 0.04, pan, verb: 0.9 }); break;
      case 'debris': for (let i = 0; i < 5; i++) A.noiseHit({ t: Math.random() * 0.6, dur: 0.02, vol: 0.04, type: 'lowpass', f0: 1800, verb: 0.4, out, pan }); A.noiseHit({ t: 0.55, dur: 0.2, vol: 0.06, type: 'lowpass', f0: 300, src: 'brown', verb: 0.5, out, pan }); break;
      case 'radio': for (let i = 0; i < 7; i++) A.noiseHit({ t: i * 0.09 + Math.random() * 0.05, dur: 0.05 + Math.random() * 0.08, vol: 0.035, type: 'bandpass', f0: 1700 + Math.random() * 900, q: 1.5, verb: 0.2, out, pan }); break;
      case 'insects': for (let i = 0; i < 10; i++) A.tone({ t: i * 0.11 + Math.random() * 0.03, dur: 0.04, vol: 0.012, f0: 4200 + Math.random() * 600, out, verb: 0.2, pan }); break;
      case 'bubbles': for (let i = 0; i < 3; i++) A.tone({ t: i * 0.15 + Math.random() * 0.1, dur: 0.1, vol: 0.035, f0: 180 + Math.random() * 150, f1: 480, out, verb: 0.2, pan }); break;
      case 'roar': A.vocal({ dur: 2.0, vol: 0.06, f: 95, f2: 260, q: 4, flutter: 14, glide: 0.75, pan, verb: 0.9 }); break;
      case 'drip': A.tone({ dur: 0.08, vol: 0.04, f0: 1900 + Math.random() * 500, f1: 900, out, verb: 0.9, pan }); break;
    }
  }
}
