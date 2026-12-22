// localStorage persistence: settings, suspend-save for the current run, Hall of the Dead, lifetime stats.
// no real run gets this far; larger values came from the vault-distance bug
export const BAD_DIST = 50000;
const K = { settings: 'rad.settings', run: 'rad.run', hall: 'rad.hall', life: 'rad.life' };
const get = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
// Returns false if the value couldn't be stored. When storage is full, Hall photos are given up first.
const put = (k, s) => { try { localStorage.setItem(k, s); return true; } catch { return false; } };
const set = (k, v) => {
  const s = JSON.stringify(v);
  if (put(k, s)) return true;
  if (k !== K.hall) { const h = get(K.hall, []); if (h.some((r) => r.thumb)) { for (const r of h) delete r.thumb; if (put(K.hall, JSON.stringify(h)) && put(k, s)) return true; } }
  return false;
};

export const DEFAULT_SETTINGS = { autoScrap: 'off', sfxVol: 0.8, musicVol: 0.6, zoom: 1, quality: 'auto', dmgNumbers: true, shake: true, reduceFx: false, noAA: false, fps: false, tips: true, lastDiff: 'wastelander', lastKit: 'scav', seenIntro: false };

export const Save = {
  settings() { return { ...DEFAULT_SETTINGS, ...get(K.settings, {}) }; },
  saveSettings(s) { set(K.settings, s); },
  hasRun() { return !!get(K.run, null); },
  run() { return get(K.run, null); },
  saveRun(data) { return set(K.run, data); },
  clearRun() { try { localStorage.removeItem(K.run); } catch { /* ignore */ } },
  // records written while vaults counted toward the furthest distance (~283 km) can't be recovered: show them as unknown
  hall() { const h = get(K.hall, []); let fix = false; for (const r of h) if (r.maxDist > BAD_DIST) { r.maxDist = null; r.prog = null; fix = true; } if (fix) set(K.hall, h); return h; },
  addHall(rec) { const { photo, ...r } = rec; const h = get(K.hall, []); h.unshift(r); set(K.hall, h.slice(0, 30)); },
  // a won run is recorded when it wins; later (endless mode) the same entry gets the final numbers, keeping its photo
  updateHall(date, rec) { const { photo, ...r } = rec; const h = get(K.hall, []), i = h.findIndex((x) => x.date === date); if (i < 0) return this.addHall({ ...r, date }); h[i] = { ...h[i], ...r, date, thumb: h[i].thumb }; set(K.hall, h); },
  markLooted(date) { const h = get(K.hall, []), r = h.find((x) => x.date === date); if (r) { r.looted = true; set(K.hall, h); } },
  // attach a Polaroid thumbnail to a hall record; only the 20 newest keep theirs (localStorage space)
  setHallPhoto(date, thumb) { const h = get(K.hall, []), r = h.find((x) => x.date === date); if (!r) return; r.thumb = thumb; h.forEach((x, i) => { if (i >= 20) delete x.thumb; }); set(K.hall, h); },
  life() {
    const l = { totalKills: 0, bestDist: 0, bestLevel: 0, bosses: 0, wins: 0, runs: 0, ...get(K.life, {}) };
    if (l.bestDist > BAD_DIST) { l.bestDist = Math.max(0, ...this.hall().map((r) => r.maxDist || 0)); set(K.life, l); }
    return l;
  },
  saveLife(l) { set(K.life, l); },
};

export const KITS = [
  { id: 'scav', name: 'Scavenger', desc: 'Pipe Pistol + Lead Pipe', weapons: ['pipePistol', 'leadPipe'], test: () => true },
  { id: 'hunter', name: 'Hunter', desc: 'Hunting Rifle + Machete', weapons: ['huntingRifle', 'machete'], unlock: 'Travel 500 m from home', test: (l) => l.bestDist >= 500 },
  { id: 'bruiser', name: 'Bruiser', desc: 'Spiked Bat + Sawed-off, +20 health', weapons: ['spikedBat', 'sawedOff'], perks: { tough: 1 }, unlock: 'Kill 750 creatures (lifetime)', test: (l) => l.totalKills >= 750 },
  { id: 'sapper', name: 'Sapper', desc: 'Dual Sawed-off + Hand Flamer, Hatchet, Auto-Turret perk', weapons: ['sawedOff', 'handFlamer', 'hatchet'], perks: { turret: 1 }, unlock: 'Reach level 10', test: (l) => l.bestLevel >= 10 },
  { id: 'gunslinger', name: 'Gunslinger', desc: 'Dual Revolver + Rattler SMG, Combat Knife', weapons: ['revolver', 'smg', 'combatKnife'], unlock: 'Defeat a boss', test: (l) => l.bosses >= 1 },
  { id: 'veteran', name: 'Veteran', desc: 'A random rare gun and melee weapon', weapons: 'rare', unlock: 'Win a run', test: (l) => l.wins >= 1 },
];
