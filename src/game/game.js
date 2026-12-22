// Game orchestrator: state machine, run lifecycle, main update/render, atmosphere, persistence.
import * as THREE from 'three';
import { Renderer } from '../render/renderer.js';
import { FX } from '../render/fx.js';
import { World } from '../world/world.js';
import { WorldGen, EXPEDITION_DIST, EPICENTER_DIST } from '../world/worldgen.js';
import { Meta, runMeta, isotopesFor } from './meta.js';
import { condSet, condIds, condNames, encodeSeed, Daily, dailyScore } from './conditions.js';
import { rollMutations, MUT_BY_ID } from './mutations.js';
import { Memory, survivorName, legacyItem } from './memory.js';
import { Endings, goalFor } from './endings.js';
import { Contracts } from './contracts.js';
import { Nav } from './nav.js';
import { Guide } from '../ui/guide.js';
import { BIOMES } from '../world/biomes.js';
import { Input } from '../core/input.js';
import { RNG, fx as R, hash2 } from '../core/rng.js';
import { Save, KITS, BAD_DIST } from '../core/save.js';
import { fmtDist, fmtTime } from '../core/math.js';
import { Audio } from '../audio/sfx.js';
import { Player, xpForLevel } from './player.js';
import { Enemies } from './enemies.js';
import { Combat } from './combat.js';
import { Pickups } from './pickups.js';
import { Spawner } from './spawner.js';
import { Inventory } from './inventory.js';
import { DIFFICULTY } from './enemyTypes.js';
import { rollPerks, PERK_BY_ID } from './perks.js';
import { makeWeapon, setUid, nextUid, randomItem, itemPower } from './loot.js';
import { WEAPONS, AMMO } from './weapons.js';
import { HUD } from '../ui/hud.js';
import { Theme } from '../ui/theme.js';
import { ItemIcons } from '../render/icons.js';
import { snapshot } from '../ui/photo.js';
import { Bosses } from './bosses.js';
import { POIs } from '../world/pois.js';
import { Environment } from './environment.js';
import { Camps } from '../world/camps.js';
import { Bunkers } from '../world/dungeon.js';
import { Vehicles } from './vehicles.js';
import { Music } from '../audio/music.js';
import { Ambience } from '../audio/ambience.js';
import { Overlay } from '../ui/overlay.js';
import { Screens } from '../ui/screens.js';

const EPITAPHS = [
  'The wasteland keeps what it takes.', 'Another name the wind will forget.', 'The Geiger counter clicks on, for no one.',
  'Somewhere, a radio still calls for help.', 'Dust to dust. Glowing dust.', 'They will find your boots, eventually.',
];

// run modes: the full 2.8 km run, or a 900 m expedition that ramps up 3x faster (more XP and loot per kill to keep pace)
export const MODES = { full: { name: 'Full run', xp: 1, loot: 1, supply: 1 }, expedition: { name: 'Expedition', xp: 2.6, loot: 2.6, supply: 1.5 } }; // expedition: about the full run's rewards per metre

export class Game {
  constructor(root) {
    this.root = root;
    this.settings = Save.settings();
    this.save = Save;
    this.theme = new Theme(this.settings);
    this.renderer = new Renderer(root, this.settings);
    this.renderer.theme = this.theme;
    this.icons = new ItemIcons(this.renderer.r);
    this.audio = new Audio(this.settings);
    this.input = new Input(root);
    this.fx = new FX(this.renderer.scene, this.renderer.q);
    this.overlay = new Overlay(this, root);
    this.hud = new HUD(this, root);
    this.screens = new Screens(this, root);
    this.diff = DIFFICULTY.wastelander;
    this.state = 'title';
    this.time = 0; this.clock = 0;
    this.systems = []; // optional extra systems (POIs, bosses, weather...) with update(dt)/reset()/render()
    this.dayNight = null;
    this.unlocks = { kits: () => { const l = Save.life(); return KITS.map((k) => ({ ...k, locked: !k.test(l) })); }, diff: (id) => !DIFFICULTY[id].unlock || Save.life().wins >= 1 };
    this.debug = { makeWeapon, randomItem, RNG, rollPerks, itemPower, rollMutations };
    this.bosses = this.addSystem(new Bosses(this));
    this.pois = this.addSystem(new POIs(this));
    this.env = this.addSystem(new Environment(this));
    this.camps = this.addSystem(new Camps(this));
    this.bunkers = this.addSystem(new Bunkers(this));
    this.memory = this.addSystem(new Memory(this));
    this.endings = this.addSystem(new Endings(this));
    this.contracts = this.addSystem(new Contracts(this));
    this.nav = this.addSystem(new Nav(this));
    this.vehicles = this.addSystem(new Vehicles(this));
    this.guide = this.addSystem(new Guide(this));
    this.isSafeAt = (x, z) => this.camps.isSafeAt(x, z);
    this.music = new Music(this.audio);
    this.ambience = new Ambience(this.audio);
    this.audio.onReady = () => { this.music.start(); this.ambience.start(); };
    this.fpsEl = document.createElement('div'); this.fpsEl.className = 'fps'; root.appendChild(this.fpsEl);
    document.addEventListener('visibilitychange', () => { this.audio.background(document.hidden); if (document.hidden) { this.persist(); if (this.state === 'play') this.pause(); } });
    this.input.menuKey = (code) => this.screens.menuKey(code); this.input.inMenu = () => !!this.screens.cur;
    window.addEventListener('pagehide', () => this.persist());
    const unlockAudio = () => { this.audio.init(); };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio);
    this.atm = { fog: new THREE.Color(), sky: new THREE.Color(), ground: new THREE.Color(), sun: new THREE.Color(), sunI: 2, hemiI: 1.4, fogDensity: 1 };
    this._tmpC = new THREE.Color();
  }

  addSystem(s) { this.systems.push(s); return s; }
  perkName(id) { return PERK_BY_ID[id]?.name || id; }

  // ---------- run lifecycle ----------
  buildWorld(seed, mode = 'full') {
    if (this.inDungeon) this.bunkers.exit(true);
    if (this.world) this.world.dispose();
    this.gen = new WorldGen(seed, { epiDist: mode === 'expedition' ? EXPEDITION_DIST : undefined });
    this.world = new World(this.renderer.scene, this.gen, this.renderer.q);
    this.lootRng = new RNG(hash2(seed, 77, 99));
    this.rng = new RNG(hash2(seed, 1, 2));
    for (const s of this.systems) s.attachWorld?.(this.world);
  }

  initRunSystems() {
    if (!this.player) {
      this.player = new Player(this);
      this.enemies = new Enemies(this);
      this.combat = new Combat(this);
      this.pickups = new Pickups(this);
      this.spawner = new Spawner(this);
      this.inventory = new Inventory(this);
    }
    this.enemies.reset(); this.combat.reset(); this.pickups.reset(); this.spawner.reset(); this.fx.clear();
    this.player.reset();
    for (const s of this.systems) s.reset?.();
    this.time = 0; this.maxDist = 0; this.won = false; this.activeBoss = null; this.bossesKilled = 0; this.pendingPerkShown = false;
    this.runTok = {}; this.safeUntil = 0; this.winDate = null; this.winPending = false; // a fresh token per run: late timers check it
    this.lifeKills = 0; this.lifeBosses = 0; // what this run has already added to the lifetime stats
  }

  setMode(mode) { this.mode = mode === 'expedition' ? 'expedition' : 'full'; this.modeDef = MODES[this.mode]; }

  // opts: seed (from a seed code or the daily), conds (condition ids), daily (date key: Shelter upgrades off)
  newRun(diffId, kitId, mode = 'full', opts = {}) {
    const seed = opts.seed ?? ((Math.random() * 2 ** 32) >>> 0);
    this.seed = seed; this.diffId = diffId; this.diff = DIFFICULTY[diffId]; this.kitId = kitId;
    this.setMode(mode);
    this.conds = condSet(opts.conds); this.daily = opts.daily || null;
    if (this.daily) Daily.start(this.daily);
    this.runMeta = runMeta(this.daily ? { up: {} } : Meta.load()); this.isoPaid = 0; // the Shelter as it is when the run starts (daily: standard issue)
    this.survivor = survivorName(seed); this.ending = opts.ending || 'epicenter';
    this.buildWorld(seed, this.mode);
    this.goal = goalFor(this.gen, this.ending);
    this.initRunSystems();
    this.memory.start();
    const P = this.player, kit = KITS.find((k) => k.id === kitId) || KITS[0];
    const rng = new RNG(seed ^ 0x5eed);
    const pool = (melee) => Object.values(WEAPONS).filter((w) => w.minLvl <= 4 && !w.hidden && (w.family === 'melee') === melee);
    const ws = kit.weapons === 'rare' ? [rng.pick(pool(false)).id, rng.pick(pool(true)).id] : kit.weapons;
    const M = this.runMeta;
    this.placeWeapons(ws.map((id) => makeWeapon(rng, id, 1, Math.max(kit.weapons === 'rare' ? 2 : 0, M.rarity))));
    if (kit.perks) Object.assign(P.perks, kit.perks);
    // Shelter upgrades: starting gear and supplies
    if (M.gear >= 1) this.inventory.setSlot('armor', randomItem(rng, 1, 0, { kind: 'armor', minRarity: M.gear >= 3 ? 2 : 1 }));
    if (M.gear >= 2) this.inventory.setSlot('helmet', randomItem(rng, 1, 0, { kind: 'helmet', minRarity: M.gear >= 3 ? 2 : 1 }));
    P.meds += M.meds; P.grenades += M.grenades; P.caps += M.caps; P.scrap += M.scrap; P.backpackMax += M.bag; P.pendingLevels += M.perks;
    for (const k in AMMO) P.ammo[k] = Math.min(AMMO[k].max, Math.round(AMMO[k].start * M.ammo * (P.wr.some((w) => w && w.ammo === k) ? 1 : 0.15)));
    P.recalc(true);
    const life = Save.life(); life.runs++; Save.saveLife(life);
    if (!/firefox/i.test(navigator.userAgent)) navigator.storage?.persist?.().catch(() => {}); // ask the browser not to clear saves (Firefox would show a prompt)
    this.world.ensureAround(0, 0);
    this.renderer.snap(0, 0, 0);
    this.player.rig.root.visible = true;
    this.warmIcons();
    const go = () => { this.screens.hide(); this.hud.show(true); this.state = 'play'; this.hud.toast((this.mode === 'expedition' ? 'Expedition: ' : '') + this.goal.start, this.goal.color, 5); const cn = condNames(condIds(this.conds)); if (cn) this.hud.toast('Conditions: ' + cn, '#ff9a60', 6); this.persist(); };
    if (!this.settings.seenIntro) { this.settings.seenIntro = true; this.saveSettings(); this.state = 'intro'; this.screens.intro(go); }
    else go();
  }

  // Put weapons into the first fitting slot of the right set (ranged/melee, one/two-handed); extras go to the backpack.
  placeWeapons(items) {
    const inv = this.inventory, P = this.player;
    for (const it of items) {
      if (!it) continue;
      const s = inv.slotsFor(it).find((sl) => !inv.slotItem(sl) && !inv.lockedBy(sl));
      if (s) inv.setSlot(s, it); else P.backpack.push(it);
    }
  }

  // a save that can't be opened (damaged, or from a future version) must not leave a frozen screen
  continueRun() {
    const d = Save.run();
    if (!d) return this.screens.title();
    try { this.openRun(d); } catch (err) { console.error(err); this.state = 'title'; this.toTitle(); this.screens.badSave(); }
  }
  openRun(d) {
    this.seed = d.seed; this.diffId = d.diff; this.diff = DIFFICULTY[d.diff]; this.kitId = d.kit;
    this.setMode(d.mode); this.runMeta = d.meta || runMeta({ up: {} }); this.isoPaid = d.isoPaid || 0;
    this.conds = condSet(d.conds); this.daily = d.daily || null; this.survivor = survivorName(d.seed); this.ending = d.ending || 'epicenter';
    this.buildWorld(d.seed, this.mode);
    this.goal = goalFor(this.gen, this.ending);
    this.initRunSystems();
    const P = this.player;
    setUid(d.uid || 1);
    Object.assign(P, { x: d.p.x, z: d.p.z, level: d.p.level, xp: d.p.xp, perks: d.p.perks, backpackMax: d.p.bag || P.backpackMax, muts: d.p.muts || [], mutTier: d.p.mutTier || 0, pendingLevels: d.p.pendingLevels || 0, pendingMuts: d.p.pendingMuts || 0, revived: !!d.p.revived, rad: d.p.rad, meds: d.p.meds, antirad: d.p.antirad, scrap: d.p.scrap, caps: d.p.caps, grenades: d.p.grenades, kills: d.p.kills });
    P.ammo = { ...P.ammo, ...d.p.ammo };
    P.equip = d.p.equip; P.backpack = d.p.backpack;
    if (d.p.weapons.length === 4) P.weapons = d.p.weapons;
    else { P.weapons = [null, null, null, null]; this.placeWeapons(d.p.weapons); } // migrate 2-slot saves
    for (const w of P.weapons) if (w) w.reloadT = 0;
    P.recalc(true);
    P.hp = Math.min(P.maxHp, d.p.hp);
    this.time = d.time; this.maxDist = d.maxDist > BAD_DIST ? Math.hypot(d.p.x, d.p.z) : d.maxDist; // repair saves hit by the vault-distance bug
    this.won = !!d.won; this.bossesKilled = d.bossesKilled || 0; this.winDate = d.winDate || null; this.winPending = !!d.winPending;
    this.lifeKills = d.lifeKills ?? (d.won ? d.p.kills : 0); this.lifeBosses = d.lifeBosses ?? (d.won ? this.bossesKilled : 0);
    for (const s of this.systems) s.load?.(d.sys?.[s.name]);
    this.pickups.load(d.ground);
    this.world.ensureAround(P.x, P.z);
    this.renderer.snap(P.x, P.y, P.z);
    this.player.rig.root.visible = true;
    this.warmIcons();
    this.screens.hide(); this.hud.show(true); this.state = 'play';
    // the app was closed before the victory screen was answered: show it again
    const win = this.winPending && Save.hall().find((r) => r.date === this.winDate);
    if (win) { this.victoryRec = win; this.state = 'victory'; this.screens.victory(win); return; }
    this.hud.toast('Welcome back, survivor.', '#e0c060');
  }

  persist() {
    if (this.noSave || !this.player || this.player.dead || !['play', 'pause', 'inventory', 'levelup', 'mutation', 'trade', 'grave', 'victory'].includes(this.state)) return;
    const P = this.player;
    const strip = (it) => (it ? { ...it, reloadT: 0 } : null);
    const stored = Save.saveRun({
      v: 1, seed: this.seed, diff: this.diffId, kit: this.kitId, mode: this.mode, meta: this.runMeta, isoPaid: this.isoPaid || 0, conds: condIds(this.conds), daily: this.daily, ending: this.ending, time: this.time, maxDist: this.maxDist, won: this.won, winDate: this.winDate, winPending: this.winPending, lifeKills: this.lifeKills, lifeBosses: this.lifeBosses, bossesKilled: this.bossesKilled, uid: nextUid(),
      p: { x: this.inDungeon ? this.dungeon.E.x : P.x, z: this.inDungeon ? this.dungeon.E.z + 2.5 : P.z, hp: P.hp, bag: P.backpackMax, muts: P.muts, mutTier: P.mutTier, pendingMuts: P.pendingMuts, pendingLevels: P.pendingLevels, revived: P.revived, level: P.level, xp: P.xp, perks: P.perks, rad: P.rad, meds: P.meds, antirad: P.antirad, scrap: P.scrap, caps: P.caps, grenades: P.grenades, kills: P.kills, ammo: P.ammo, weapons: P.weapons.map(strip), equip: { armor: P.equip.armor, helmet: P.equip.helmet, trinket1: P.equip.trinket1, trinket2: P.equip.trinket2 }, backpack: P.backpack },
      sys: Object.fromEntries(this.systems.filter((s) => s.save).map((s) => [s.name, s.save()])), ground: this.pickups.save(),
    });
    if (!stored && !(performance.now() - this.saveWarnT < 120000)) { this.saveWarnT = performance.now(); this.hud.toast('Can’t save: this browser’s storage is full or blocked.', '#ff6040', 8); }
  }

  pause() { if (this.state !== 'play') return; this.state = 'pause'; this.screens.pause(); this.input.endJoy(); }
  resume() { this.screens.hide(); this.state = 'play'; this.input.clearPressed(); this.lastT = performance.now(); }
  openInventory() { if (!['play', 'pause'].includes(this.state)) return; this.state = 'inventory'; this.input.endJoy(); this.inventory.open(); }
  closeInventory() { this.resume(); }
  // render the carried items' inventory icons in idle time
  warmIcons() { const P = this.player; for (const it of [...P.weapons, ...Object.values(P.equip), ...P.backpack]) if (it) this.icons.warm(it); }
  quitToTitle() { this.persist(); this.toTitle(); }
  abandon() { this.player.revived = true; this.player.die('their own hand'); } // no Second Heart for giving up
  toTitle() {
    this.hud.show(false); this.state = 'title'; this.player && (this.player.rig.root.visible = false);
    this.enemies?.reset(); this.pickups?.reset(); this.combat?.reset(); this.fx.clear();
    for (const s of this.systems) s.reset?.();
    this.titleWorld();
    this.screens.title();
  }
  titleWorld() {
    const seed = (Math.random() * 2 ** 32) >>> 0;
    this.buildWorld(seed);
    this.titleAng = Math.random() * 6; this.titleR = 40;
    const x = Math.sin(this.titleAng) * this.titleR, z = Math.cos(this.titleAng) * this.titleR;
    this.world.ensureAround(x, z);
    this.renderer.snap(x, 0, z);
  }

  onKill(e, o) {
    const P = this.player;
    this.pickups.dropXp(e.x, e.z, e.xp * (o.selfDestruct ? 0.5 : 1));
    if (!o.selfDestruct || e.elite) this.pickups.dropFromEnemy(e);
    P.onKill(e);
    if (e.elite && !e.boss) this.hud.toast(`${e.name} slain`, '#ffb030');
    for (const s of this.systems) s.onKill?.(e, o);
  }

  onPlayerDeath(cause) {
    const P = this.player;
    this.audio.play('death');
    this.input.endJoy();
    Save.clearRun();
    const rec = this.makeRecord(cause, this.won); // dying in endless mode doesn't undo a win
    if (this.won) rec.fell = true;
    rec.unlocked = this.applyLifetime(rec);
    this.payIsotopes(rec); this.scoreDaily(rec);
    if (!this.daily) rec.legacy = legacyItem(P); // left in this survivor's grave for later runs
    const nem = this.memory.onPlayerDeath(P.killer); if (nem) rec.nemesis = { name: nem.name, rank: nem.rank, type: nem.type };
    const hadWin = this.winDate; if (hadWin) rec.date = hadWin; // same run, same Hall entry (its victory photo stays)
    if (hadWin) Save.updateHall(hadWin, rec); else Save.addHall(rec);
    this.takePhoto(0.45, (p) => { rec.photo = p.full; if (!hadWin) Save.setHallPhoto(rec.date, p.thumb); });
    this.state = 'dying';
    setTimeout(() => { this.state = 'dead'; this.hud.show(false); this.screens.death(rec); }, 2200);
  }

  onVictory() {
    this.won = true;
    const rec = this.makeRecord('', true);
    rec.unlocked = this.applyLifetime(rec, true);
    this.payIsotopes(rec); this.scoreDaily(rec);
    this.victoryRec = rec;
    this.winDate = rec.date; this.winPending = true; this.safeUntil = this.time + 4; // nothing can kill you before the victory screen
    Save.addHall(rec); // on the wall right away: closing the app or dying later can't lose the win
    this.persist(); // save the win now: leaving from the victory screen must not bring the final boss back
    this.takePhoto(0.6, (p) => { rec.photo = p.full; rec.thumb = p.thumb; Save.setHallPhoto(rec.date, p.thumb); });
    const tok = this.runTok;
    setTimeout(() => {
      if (this.runTok !== tok || this.player.dead || this.state === 'title') return; // left meanwhile: Continue shows it
      this.state = 'victory'; this.input.endJoy(); this.screens.victory(rec);
    }, 3500);
  }
  keepWandering() { this.winPending = false; this.resume(); this.persist(); }
  // retire a won run (victory screen, or later from the pause menu): final numbers go on its Hall entry
  endVictorious() {
    const rec = this.makeRecord('', true);
    this.applyLifetime(rec); this.payIsotopes(rec); this.scoreDaily(rec);
    if (this.winDate) Save.updateHall(this.winDate, rec); else Save.addHall(rec);
    Save.clearRun(); this.toTitle();
  }

  // The saved run as a finished record, for when a new run replaces it (same terms as "Abandon run").
  savedRecord() {
    const d = Save.run(); if (!d?.p) return null;
    const dist = d.maxDist > BAD_DIST ? Math.hypot(d.p.x, d.p.z) : d.maxDist || 0, conds = d.conds || [], mode = d.mode || 'full', ending = d.ending || 'epicenter';
    const rec = { name: survivorName(d.seed), cause: 'their own hand', won: !!d.won, fell: !!d.won, level: d.p.level, kills: d.p.kills || 0, maxDist: dist, prog: dist * (mode === 'expedition' ? EPICENTER_DIST / EXPEDITION_DIST : 1), time: d.time || 0, diff: d.diff, diffName: DIFFICULTY[d.diff]?.name || '', mode, vaults: d.sys?.bunkers?.cleared?.length || 0, contracts: d.sys?.contracts?.done || 0, muts: d.p.muts || [], conds, daily: d.daily || null, ending, code: encodeSeed(d.seed, mode, conds, ending), date: d.winDate || Date.now(), epitaph: R.pick(EPITAPHS), bosses: d.bossesKilled || 0 };
    return { d, rec, pay: Math.max(0, isotopesFor(rec) - (d.isoPaid || 0)) };
  }
  // put the saved run on the wall and pay it out before a new run overwrites it
  retireSaved() {
    const s = this.savedRecord(); if (!s) return;
    const { d, rec } = s;
    this.isoPaid = d.isoPaid || 0; this.lifeKills = d.lifeKills ?? (d.won ? rec.kills : 0); this.lifeBosses = d.lifeBosses ?? (d.won ? rec.bosses : 0);
    this.applyLifetime(rec); this.payIsotopes(rec); this.scoreDaily(rec);
    if (!rec.daily) try { rec.legacy = legacyItem({ weapons: d.p.weapons || [], equip: d.p.equip || {} }); } catch { /* a damaged save: no heirloom */ }
    if (d.winDate) Save.updateHall(d.winDate, rec); else Save.addHall(rec);
    Save.clearRun();
  }

  // take an instant photo of the game view `delay` seconds from now (captured right after a render)
  takePhoto(delay, cb) { setTimeout(() => { this.snapCb = cb; }, delay * 1000); }

  // isotopes for the run so far (a run that wins and then dies in endless mode is paid the difference)
  // daily expedition: score the run and keep the day's best
  scoreDaily(rec) { if (!rec.daily) return; rec.score = dailyScore(rec); rec.newBest = Daily.submit(rec.daily, rec.score, rec); rec.best = Daily.get(rec.daily).best; }

  payIsotopes(rec) {
    const total = isotopesFor(rec), pay = Math.max(0, total - (this.isoPaid || 0));
    this.isoPaid = total;
    const m = Meta.load(); Meta.add(m, pay);
    rec.iso = pay; rec.isoBank = m.iso;
  }

  makeRecord(cause, won) {
    const P = this.player;
    return { name: this.survivor, cause, won, level: P.level, kills: P.kills, maxDist: this.maxDist, prog: this.maxDist * (this.gen.span || 1), time: this.time, diff: this.diffId, diffName: this.diff.name, mode: this.mode || 'full', vaults: this.bunkers.cleared?.size || 0, contracts: this.contracts?.done || 0, muts: [...P.muts], conds: condIds(this.conds), daily: this.daily, ending: this.ending || 'epicenter', code: encodeSeed(this.seed, this.mode, condIds(this.conds), this.ending), date: Date.now(), epitaph: R.pick(EPITAPHS), bosses: this.bossesKilled };
  }
  applyLifetime(rec, win = false) {
    const before = this.unlocks.kits().filter((k) => !k.locked).map((k) => k.id);
    const l = Save.life();
    l.totalKills += Math.max(0, rec.kills - this.lifeKills); this.lifeKills = rec.kills; // only what this run hasn't added yet (it can report twice: win, then endless)
    l.bestDist = Math.max(l.bestDist, rec.maxDist); l.bestLevel = Math.max(l.bestLevel, rec.level);
    l.bosses += Math.max(0, rec.bosses - this.lifeBosses); this.lifeBosses = rec.bosses;
    if (win) l.wins++;
    Save.saveLife(l);
    return this.unlocks.kits().filter((k) => !k.locked && !before.includes(k.id)).map((k) => k.name);
  }
  recordHtml(r) {
    return `<div><b>Level</b> ${r.level}</div><div><b>Furthest</b> ${fmtDist(r.maxDist)}</div><div><b>Kills</b> ${r.kills}</div><div><b>Bosses</b> ${r.bosses || 0}</div><div><b>Time</b> ${fmtTime(r.time)}</div><div><b>Difficulty</b> ${r.diffName}</div>`;
  }
  runInfoHtml() { return this.recordHtml(this.makeRecord('', false)); }

  // ---------- settings ----------
  saveSettings() { Save.saveSettings(this.settings); }
  applySettings(k) {
    if (k === 'sfxVol' || k === 'musicVol') this.audio.applyVolumes();
    if (k === 'zoom') this.renderer.setZoom(this.settings.zoom);
    if (k === 'reduceFx') this.theme.apply();
    if (k === 'quality' && (this.settings.quality === 'medium' || this.settings.quality === 'high')) this.settings.noAA = false; // an explicit choice re-enables antialiasing (next launch)
    if (k === 'quality') { const q = this.settings.quality === 'auto' ? 'medium' : this.settings.quality; this.setQuality(q); this.aq = null; }
  }

  // change quality mid-run: renderer, view distance and particle amounts
  setQuality(name) {
    this.renderer.setQuality(name);
    const q = this.renderer.q; this.fx.qmul = q.particles; if (this.world && !this.inDungeon) this.world.loadRadius = q.chunkRadius;
    if (this.inDungeon && this.bunkers.overWorld) this.bunkers.overWorld.loadRadius = q.chunkRadius;
  }

  // ---------- markers for overlay / minimap ----------
  markers() { const out = []; for (const s of this.systems) if (s.markers) out.push(...s.markers()); return out; }
  mapMarkers() { const out = []; for (const s of this.systems) if (s.mapMarkers) out.push(...s.mapMarkers()); return out; }

  // ---------- main loop ----------
  start() {
    this.titleWorld();
    this.screens.title();
    this.lastT = performance.now();
    const loop = (t) => { requestAnimationFrame(loop); this.frame(t); };
    requestAnimationFrame(loop);
  }

  frame(t) {
    let dt = (t - this.lastT) / 1000; this.lastT = t;
    const realDt = dt;
    if (!(dt > 0)) dt = 0.016;
    dt = Math.min(dt, 0.05);
    this.clock += dt;
    this.frameDt = this.state === 'play' || this.state === 'dying' ? dt : 0;
    if (this.world?.liquidU) this.world.liquidU.uTime.value = this.clock;
    const R_ = this.renderer;
    if (this.simMode) return;
    // hit-stop: briefly run the simulation at 12% speed (real time keeps counting down)
    if (this.hitStop > 0) { this.hitStop -= dt; dt *= 0.12; this.frameDt = this.state === 'play' || this.state === 'dying' ? dt : 0; }
    if (this.state === 'play' || this.state === 'dying') this.update(dt);
    else if (this.state !== 'levelup' && this.state !== 'mutation') this.calmMusic();
    else if (this.state === 'title' || this.state === 'intro') {
      this.titleAng += dt * 0.02;
      const x = Math.sin(this.titleAng) * this.titleR, z = Math.cos(this.titleAng) * this.titleR;
      this.world.update(x, z, 3);
      R_.follow(x, 0, z, dt);
      this.updateAtmosphere(x, z, dt);
    }
    if (this.player && this.state !== 'title' && this.state !== 'intro') {
      this.enemies.render(this.clock); this.pickups.render(this.clock); this.combat.render();
      if (!this.player.dead) this.fx.shadow(this.player.x, this.player.y, this.player.z, 0.45);
      for (const s of this.systems) s.render?.(this.clock);
    }
    // light halos on lamps, fires, crystals, pools and vault strips (around the player or the title camera)
    if (this.world) {
      const live = this.player && this.state !== 'title' && this.state !== 'intro';
      const hx = live ? this.player.x : Math.sin(this.titleAng || 0) * (this.titleR || 0), hz = live ? this.player.z : Math.cos(this.titleAng || 0) * (this.titleR || 0);
      this.world.pushHalos?.(this.fx, hx, hz, this.inDungeon ? 0.8 : this.env?.nightAmt ?? 0, this.clock);
    }
    // always flush per-frame effect lists (paused states advance with dt = 0, so nothing piles up)
    this.fx.update(this.state === 'title' || this.state === 'intro' ? dt : this.frameDt);
    R_.render();
    if (this.snapCb) { const cb = this.snapCb; this.snapCb = null; try { cb(snapshot(R_.r.domElement)); } catch (e) { console.warn('snapshot failed', e); } }
    this.overlay.draw(this.state === 'play' || this.state === 'dying' ? dt : 0);
    if (realDt > 0 && realDt < 0.5 && R_.trackFps(realDt)) { // real time: the simulation's dt is clamped and slowed by hit-stops
      if (this.settings.fps) this.fpsEl.textContent = `${Math.round(R_.fps)} fps · ${R_.qName} · ${R_.r.info.render.calls} dc · ${this.enemies?.list.length ?? 0} en`;
      this.fpsEl.style.display = this.settings.fps ? 'block' : 'none';
      this.autoQuality();
    }
  }

  // Once a second while playing. Three slow seconds in a row drop one step. The step is then judged: if it
  // bought no speed, the device is capped (iOS Low Power Mode runs everything at 30 fps) and the old quality
  // comes back for good. Low quality is given one chance to go up again; a second drop settles it.
  autoQuality() {
    if (this.settings.quality !== 'auto' || this.state !== 'play') return;
    const R_ = this.renderer, A = this.aq || (this.aq = { t: 0, slow: 0, sum: 0, n: 0, trial: null, capped: 0, ups: 0 });
    if (++A.t < 4) return; // skip the first seconds after a change: shaders compile
    if (A.capped) { // stays put unless it gets clearly slower than the cap
      A.slow = R_.fps < A.capped * 0.75 ? A.slow + 1 : 0;
      if (A.slow >= 5) { A.capped = 0; A.slow = 0; }
      return;
    }
    if (A.trial) {
      A.sum += R_.fps; if (++A.n < 4) return;
      const { from, fps } = A.trial, now = A.sum / A.n; A.trial = null; A.t = A.slow = 0;
      if (now < fps * 1.12) { A.capped = fps; this.setQuality(from); }
      else if (R_.qName === 'low' && !this.settings.noAA) { this.settings.noAA = true; this.saveSettings(); } // antialiasing off from the next launch
      return;
    }
    A.slow = R_.fps < 42 ? A.slow + 1 : 0;
    if (A.slow >= 3 && R_.qName !== 'low') {
      A.trial = { from: R_.qName, fps: R_.fps }; A.sum = A.n = A.t = A.slow = 0;
      this.setQuality(R_.qName === 'high' ? 'medium' : 'low');
    } else if (R_.fps > 58 && R_.qName === 'low' && A.t > 30 && A.ups < 1) { A.ups++; A.t = A.slow = 0; this.setQuality('medium'); }
  }

  update(dt) {
    const P = this.player, input = this.input;
    this.time += dt;
    input.update();
    if (this.state === 'play') {
      if (input.consume('pause')) { this.pause(); return; }
      if (input.consume('inventory')) { this.openInventory(); return; }
    }
    P.update(dt, input);
    this.world.update(P.x, P.z, 4);
    this.world.setPlayerPos(P.x, P.y, P.z);
    this.spawner.update(dt);
    this.enemies.update(dt);
    this.combat.update(dt);
    this.pickups.update(dt);
    this.interactable = null; this.objectiveBar = null; // systems set both again every frame they apply
    for (const s of this.systems) s.update?.(dt);
    if (this.interactable && input.consume('interact')) this.interactable.action();
    else input.consume('interact');
    const d = Math.hypot(P.x, P.z);
    if (!this.inDungeon && d > this.maxDist) this.maxDist = d; // vault interiors sit ~200 km out (dungeon ORIGIN): never count them
    if (this.mode === 'expedition') this.gen.levelCap = Math.floor(1 + this.time / 60 * 1.1); // rushing can't outrun your build
    // level-ups
    if (P.pendingLevels > 0 && this.state === 'play' && !P.dead) this.levelUp();
    else if (P.pendingMuts > 0 && this.state === 'play' && !P.dead) this.mutate();
    this.updateAtmosphere(P.x, P.z, dt);
    this.renderer.follow(P.x, P.y, P.z, dt);
    this.updateMusic();
    // geiger counter
    const rr = P.radRate;
    if (rr > 0.05 && R.next() < Math.min(0.9, rr * dt * 4)) { this.audio.play('geiger', { vol: Math.min(0.4, 0.1 + rr * 0.04) }); this.hud.geigerTick(); }
    this.hud.update(dt);
    this.saveT = (this.saveT || 0) + dt;
    if (this.saveT > 20) { this.saveT = 0; this.persist(); }
  }

  updateMusic() {
    const P = this.player;
    let n = 0;
    for (const e of this.enemies.hash.query(P.x, P.z, 18, [])) if (e.alive && e.aggro) n += e.elite ? 3 : 1;
    const biome = this.inDungeon ? 'bunker' : this.gen.biome(P.x, P.z), intensity = P.dead ? 0 : Math.min(1.2, n / 7), boss = !!this.activeBoss && !P.dead;
    this.music.setBiome(biome);
    this.music.setState({ intensity, boss, night: this.env.nightAmt, weather: this.env.wAmt });
    this.ambience.setBiome(biome);
    this.ambience.setState({ intensity, boss, night: this.env.nightAmt, weather: this.env.wAmt, hp: P.hp / Math.max(1, P.maxHp), dead: P.dead });
    this.audio.listener.x = P.x; this.audio.listener.z = P.z;
  }

  // menus, title, death: the fight is over for the ears too
  calmMusic() {
    this.music.setState({ intensity: 0, boss: false, night: 0, weather: 0 });
    this.ambience.setState({ intensity: 0, boss: false, hp: 1, dead: false });
  }

  levelUp() {
    const P = this.player;
    const fam = {};
    P.wr.forEach((w, i) => { if (w) fam[w.family] = (fam[w.family] || 0) + ((i < 2) === (P.mode === 'ranged') ? 1.2 : 0.8); });
    if (P.dualR) fam.dual = 1.2;
    if (P.dualM) fam.dualmelee = 1.2;
    const offers = rollPerks(this.rng, P.perks, P.level, fam);
    if (!offers.length) { P.pendingLevels = 0; return; }
    this.state = 'levelup'; this.input.endJoy();
    this.audio.play('levelup');
    this.fx.burst(P.x, P.y + 1, P.z, 24, 0xffe080, { glow: true, speed: 5, up: 6, life: 0.9 });
    this.screens.levelUp(offers, (perk) => {
      P.perks[perk.id] = (P.perks[perk.id] || 0) + 1;
      P.pendingLevels--;
      P.recalc();
      P.heal(P.maxHp * 0.25, true);
      this.resume();
    });
  }

  // radiation threshold crossed: choose a mutation (or resist it)
  mutate() {
    const P = this.player, M = this.runMeta || {};
    const offers = rollMutations(this.rng, P.muts, M.mutChoices || 3);
    if (!offers.length) { P.pendingMuts = 0; return; }
    this.state = 'mutation'; this.input.endJoy();
    this.audio.play('rare');
    this.fx.burst(P.x, P.y + 1, P.z, 26, 0x9aff40, { glow: true, speed: 4, up: 5, life: 1 });
    this.screens.mutation(offers, M.mutRerolls || 0, (m) => {
      P.pendingMuts--;
      if (m) { P.muts.push(m.id); P.recalc(); this.hud.toast(`Mutation: ${m.name}`, '#9aff40', 4); }
      this.resume();
    }, () => rollMutations(this.rng, P.muts, M.mutChoices || 3));
  }

  updateAtmosphere(x, z, dt) {
    const b = this.gen.biomeAt(x, z), A = BIOMES[b.a], B = BIOMES[b.b], t = b.t;
    const a = this.atm, c = this._tmpC;
    a.fog.setHex(A.fog).lerp(c.setHex(B.fog), t);
    a.sky.setHex(A.ambientSky).lerp(c.setHex(B.ambientSky), t);
    a.ground.setHex(A.ambientGround).lerp(c.setHex(B.ambientGround), t);
    a.sun.setHex(A.sun).lerp(c.setHex(B.sun), t);
    a.sunI = (A.sunI * (1 - t) + B.sunI * t) * 1.0; a.hemiI = 0.8; a.fogDensity = 1;
    for (const s of this.systems) s.atmosphere?.(a, dt);
    this.renderer.blendAtmosphere(a, this.state === 'title' ? dt : dt);
  }
}
