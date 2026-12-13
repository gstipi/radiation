// Survivor camps: safe zones with traders (buy/sell/services), bounties, and lore radio.
import * as THREE from 'three';
import { RNG, hash2, fx as R } from '../core/rng.js';
import { InstPool } from '../render/instancer.js';
import { buildEnemyGeometry } from '../render/models.js';
import { patchSurface } from '../render/textures.js';
import { CHUNK } from './world.js';
import { randomItem, itemValue, RARITY, reforgeCost, reforgeItem } from '../game/loot.js';
import { AMMO } from '../game/weapons.js';
import { fmtDist } from '../core/math.js';
import { RADIO } from '../game/lore.js';
import { MAX_MEDS, MAX_ANTIRAD } from '../game/player.js';
import { termBar } from '../game/inventory.js';
import { JOBS } from '../game/contracts.js';

const REG = 330, SAFE_R = 19;
const NAMES = ['Last Light', 'Rustwater', 'Hope\'s End', 'Cinder Post', 'Dustbowl', 'Ironhold', 'Greenglass', 'The Hollow', 'Saint Jude\'s', 'Black Creek', 'Signal Hill', 'Mercy'];
const FACTIONS = { mutant: 'mutants', raider: 'raiders', machine: 'machines', ghoul: 'ghouls' };

export class Camps {
  constructor(game) {
    this.g = game; this.name = 'camps';
    this.cache = new Map();
    const geo = buildEnemyGeometry('scav', { a: 0x4a5a6a });
    const npcMat = new THREE.MeshLambertMaterial({ vertexColors: true }); npcMat.onBeforeCompile = patchSurface;
    this.npcPool = new InstPool(game.renderer.scene, geo, npcMat, 8, { shadow: true });
    this.fireLight = new THREE.PointLight(0xff9040, 0, 16, 1.5); game.renderer.scene.add(this.fireLight);
    this.reset();
  }
  reset() { this.visited = new Set(); this.bounty = null; this.radioIdx = 0; this.bountiesDone = 0; this.backpackBuys = 0; this.cache.clear(); }
  save() { return { visited: [...this.visited], bounty: this.bounty, radioIdx: this.radioIdx, bountiesDone: this.bountiesDone, backpackBuys: this.backpackBuys }; }
  load(d) { if (!d) return; this.visited = new Set(d.visited); this.bounty = d.bounty; this.radioIdx = d.radioIdx; this.bountiesDone = d.bountiesDone || 0; this.backpackBuys = d.backpackBuys || 0; }
  attachWorld(world) { this.cache.clear(); world.extraBuilders.push((chunk, rng, gb, glow, cols, placed) => this.build(chunk, gb, glow, cols, placed)); }

  camp(rx, rz) {
    const k = rx * 10007 + rz;
    if (this.cache.has(k)) return this.cache.get(k);
    const gen = this.g.gen, r = new RNG(hash2(gen.seed ^ 0xca3b, rx, rz));
    let C = null;
    if (rx === 0 && rz === 0) { // guaranteed starter camp
      const a = r.float(0, 6.28); C = { x: Math.sin(a) * 70, z: Math.cos(a) * 70 };
    } else if (r.chance(0.42) && !this.g.conds?.ironman) { // Ironman: only Last Light
      C = { x: (rx + 0.2 + r.float(0, 0.6)) * REG, z: (rz + 0.2 + r.float(0, 0.6)) * REG };
      if (gen.distToEpicenter(C.x, C.z) < 450 || gen.biome(C.x, C.z) === 'crater') C = null;
    }
    if (C) {
      C.id = `K${rx},${rz}`; C.name = rx === 0 && rz === 0 ? 'Last Light' : NAMES[Math.floor(r.next() * NAMES.length)];
      C.lvl = gen.areaLevel(C.x, C.z); C.seed = r.int(0, 1e9);
      // keep clear of lairs
      if (this.g.pois && this.g.pois.lairsNear(C.x, C.z, 40).length) C = null;
    }
    this.cache.set(k, C);
    return C;
  }
  near(x, z, rad) {
    const out = [];
    const ax = Math.floor((x - rad) / REG), bx = Math.floor((x + rad) / REG), az = Math.floor((z - rad) / REG), bz = Math.floor((z + rad) / REG);
    for (let i = ax; i <= bx; i++) for (let j = az; j <= bz; j++) { if (i === 0 && j === 0) continue; const C = this.camp(i, j); if (C && Math.abs(C.x - x) < rad && Math.abs(C.z - z) < rad) out.push(C); }
    const S = this.camp(0, 0); // the starter camp may lie outside its own region cell
    if (S && Math.abs(S.x - x) < rad && Math.abs(S.z - z) < rad) out.push(S);
    return out;
  }
  isSafeAt(x, z) { for (const C of this.near(x, z, SAFE_R + 2)) if (Math.hypot(C.x - x, C.z - z) < SAFE_R + 6) return true; return false; }

  build(chunk, gb, glow, cols, placed) {
    const x0 = chunk.x0, z0 = chunk.z0, cx = x0 + CHUNK / 2, cz = z0 + CHUNK / 2, gen = this.g.gen;
    for (const C of this.near(cx, cz, CHUNK / 2 + SAFE_R)) {
      placed.push({ x: C.x, z: C.z, s: SAFE_R - 3 });
      if (!(C.x >= x0 && C.x < x0 + CHUNK && C.z >= z0 && C.z < z0 + CHUNK)) continue;
      const r = new RNG(C.seed), y = (x, z) => gen.height(x, z);
      // scrap palisade
      for (let i = 0; i < 24; i++) {
        if (i % 6 === 0 || i % 6 === 1) continue;
        const a = (i / 24) * 6.283, rr = 15, x = C.x + Math.sin(a) * rr, z = C.z + Math.cos(a) * rr;
        gb.add('boxb', { x, y: y(x, z), z, sx: 4, sy: r.float(1.6, 2.4), sz: 0.25, ry: a + Math.PI / 2 }, r.pick([0x7a4a2a, 0x6a6a6a, 0x5a4a3a, 0x8a5a30]), 0.1);
        cols.push({ t: 'c', x, z, r: 1.3 });
      }
      // tents
      for (let i = 0; i < 3; i++) {
        const a = 1 + i * 1.6 + r.float(-0.3, 0.3), x = C.x + Math.sin(a) * 9, z = C.z + Math.cos(a) * 9;
        gb.add('cone4', { x, y: y(x, z), z, sx: 3.4, sy: 2.4, sz: 3.4, ry: a }, r.pick([0x6a6a4a, 0x5a5a6a, 0x7a5a3a]), 0.08);
        cols.push({ t: 'c', x, z, r: 1.4 });
      }
      // campfire
      const fy = y(C.x, C.z);
      for (let i = 0; i < 6; i++) { const a = i; gb.add('box', { x: C.x + Math.sin(a) * 0.6, y: fy + 0.1, z: C.z + Math.cos(a) * 0.6, sx: 0.3, sy: 0.2, sz: 0.3 }, 0x5a5650); }
      glow.add('cone4', { x: C.x, y: fy, z: C.z, sx: 0.7, sy: 0.9, sz: 0.7 }, 0xff8020); glow.add('cone4', { x: C.x, y: fy, z: C.z, sx: 0.4, sy: 1.2, sz: 0.4, ry: 0.7 }, 0xffd040);
      cols.push({ t: 'c', x: C.x, z: C.z, r: 0.7 });
      // trader stall
      const tx = C.x + 4.5, tz = C.z - 3;
      gb.add('boxb', { x: tx, y: y(tx, tz), z: tz, sx: 3, sy: 1, sz: 0.8 }, 0x6a5238, 0.06);
      gb.add('box', { x: tx, y: y(tx, tz) + 2.4, z: tz - 0.6, sx: 3.4, sy: 0.1, sz: 2.2, rx: 0.15 }, 0x8a3a2a);
      for (const ox of [-1.6, 1.6]) gb.add('boxb', { x: tx + ox, y: y(tx, tz), z: tz - 1.4, sx: 0.12, sy: 2.4, sz: 0.12 }, 0x4a3828);
      for (let i = 0; i < 5; i++) gb.add('box', { x: tx + r.float(-1.2, 1.2), y: y(tx, tz) + 1.1, z: tz + r.float(-0.2, 0.2), s: r.float(0.2, 0.35) }, r.pick([0xc8a040, 0xe04040, 0x4a6a3a, 0x8a8a8a]));
      cols.push({ t: 'b', x: tx, z: tz, hw: 1.5, hd: 0.4 });
      C.trader = { x: tx, z: tz - 1.0 };
      // lamp posts
      for (const a of [0.4, 3.5]) { const x = C.x + Math.sin(a) * 12, z = C.z + Math.cos(a) * 12; gb.add('cyl6', { x, y: y(x, z), z, sx: 0.15, sy: 3.2, sz: 0.15 }, 0x3a3a3a); glow.add('box', { x, y: y(x, z) + 3.2, z, s: 0.35 }, 0xffd080); }
      // radio antenna
      const ax = C.x - 6, az = C.z + 5;
      gb.add('cyl6', { x: ax, y: y(ax, az), z: az, sx: 0.12, sy: 8, sz: 0.12 }, 0x6a6a6a); glow.add('box', { x: ax, y: y(ax, az) + 8, z: az, s: 0.25 }, 0xff3020);
      cols.push({ t: 'c', x: ax, z: az, r: 0.3 });
    }
  }

  update(dt) {
    const g = this.g, P = g.player;
    if (g.inDungeon || P.dead) { this.fireLight.intensity = 0; return; }
    let inCamp = null;
    for (const C of this.near(P.x, P.z, 60)) {
      const d = Math.hypot(C.x - P.x, C.z - P.z);
      if (d < SAFE_R) inCamp = C;
      // fire light
      if (d < 50) { this.fireLight.position.set(C.x, g.gen.height(C.x, C.z) + 1.5, C.z); this.fireLight.intensity = (4 + 10 * g.env.nightAmt) * (0.85 + Math.random() * 0.3); if (R.next() < dt * 8) g.fx.particle(C.x + R.float(-0.3, 0.3), g.gen.height(C.x, C.z) + 0.8, C.z + R.float(-0.3, 0.3), R.float(-0.3, 0.3), 2, R.float(-0.3, 0.3), 0.8, 0.12, 0xffa040, { g: -1, glow: true }); }
      // keep monsters out
      for (const e of g.enemies.hash.query(C.x, C.z, SAFE_R + 2, [])) {
        if (!e.alive || e.boss || e.alpha) continue;
        const ed = Math.hypot(e.x - C.x, e.z - C.z);
        if (ed < SAFE_R + 1) { e.x = C.x + (e.x - C.x) / ed * (SAFE_R + 1); e.z = C.z + (e.z - C.z) / ed * (SAFE_R + 1); e.aggro = false; e.homeX = e.x + (e.x - C.x) / ed * 15; e.homeZ = e.z + (e.z - C.z) / ed * 15; }
      }
      if (C.trader && Math.hypot(C.trader.x - P.x, C.trader.z - P.z) < 3) g.interactable = { label: `Trade — ${C.name}`, action: () => this.openTrade(C) };
    }
    g.safeZone = !!inCamp;
    if (inCamp && !this.visited.has(inCamp.id)) {
      this.visited.add(inCamp.id);
      g.hud.toast(`${inCamp.name} — a survivor outpost. You are safe here.`, '#ffd890', 5);
    }
    if (inCamp && P.hp < P.maxHp) P.heal(P.maxHp * 0.04 * dt, true);
    // radio voice
    const d0 = g.gen.prog(P.x, P.z);
    while (this.radioIdx < RADIO.length && d0 >= RADIO[this.radioIdx].dist) { g.hud.toast('📻 ' + RADIO[this.radioIdx].text, '#b0e0a0', 8); g.audio.play('geiger', { vol: 0.3 }); this.radioIdx++; }
  }

  onKill(e) {
    const B = this.bounty, g = this.g;
    if (!B || B.done || e.def.faction !== B.faction) return;
    B.count++;
    if (B.count % 5 === 0 && B.count < B.need) g.hud.toast(`Bounty: ${B.count}/${B.need} ${FACTIONS[B.faction]}`, '#e0c060', 2);
    if (B.count >= B.need) {
      B.done = true;
      const P = g.player;
      P.caps += B.caps;
      const it = randomItem(g.lootRng, B.lvl + 1, 1, { minRarity: 2 });
      g.pickups.add('item', P.x, P.z, 1, { item: it });
      g.hud.toast(`Bounty complete! +${B.caps} caps and a reward`, '#ffd040', 5);
      g.audio.play('rare');
      this.bountiesDone++; this.bounty = null;
    }
  }

  // ---------- trading UI ----------
  stock(C) {
    const g = this.g, day = Math.floor(g.time / 660);
    if (C.stockDay === day && C.items) return C;
    const r = new RNG(C.seed + day * 7919);
    C.stockDay = day;
    C.items = Array.from({ length: 6 }, (_, i) => randomItem(r, C.lvl + 1, 0.8, i === 0 ? { minRarity: 2 } : {}));
    const kinds = ['mutant', 'raider', 'machine', 'ghoul'];
    const f = r.pick(kinds);
    C.offer = { faction: f, need: 15 + C.lvl * 2, count: 0, caps: Math.round(40 * (1 + C.lvl * 0.25)), lvl: C.lvl };
    return C;
  }
  price(C, base) { return Math.round(base * (1 + C.lvl * 0.12) * (this.g.runMeta?.barter ?? 1) * (this.g.conds?.scarce ? 1.5 : 1)); } // Haggler upgrade, Scarcity

  openTrade(C) {
    const g = this.g;
    this.stock(C);
    g.state = 'trade'; g.input.endJoy();
    this.C = C; this.tab = this.tab || 'buy'; this.sel = null;
    g.screens.show('trade', this.tradeHtml(), 'term');
    this.bind();
  }
  refresh() { const el = document.querySelector('#scr-trade'); if (!el) return; el.innerHTML = this.tradeHtml(); this.bind(); }

  tradeHtml() {
    const g = this.g, P = g.player, C = this.C, inv = g.inventory;
    const tabs = ['buy', 'sell', 'services', 'jobs'];
    let h = `<div class="crt"></div><div class="inv">${termBar('Trade link')}<div class="invhead"><div class="ttl">&gt; ${C.name}<span>Trader</span></div><div class="res">¢ ${P.caps} <em>caps</em> · ⚙ ${P.scrap}</div><button class="btn close" data-act="close" aria-label="Close">✕</button></div>`;
    h += `<div class="tabs">${tabs.map((t) => `<button class="btn ${this.tab === t ? 'on' : ''}" data-tab="${t}">${t}</button>`).join('')}</div>`;
    if (this.tab === 'buy') {
      h += `<div class="sect">For sale</div><div class="grid">${C.items.map((it, i) => inv.itemTile(it, 's' + i)).join('')}</div>`;
      const it = this.sel?.startsWith('s') ? C.items[+this.sel.slice(1)] : null;
      if (it) {
        const cost = this.price(C, itemValue(it) * 2.5);
        h += `<div class="detail"><div class="card">${inv.describe(it)}</div><div class="btnrow"><button class="btn primary" data-act="buy" ${P.caps < cost || P.backpack.length >= P.backpackMax ? 'disabled' : ''}>Buy <b>${cost}¢</b></button></div></div>`;
      } else h += `<div class="detail"><div class="hint">The trader eyes you. "Fresh stock every day. Caps only."</div></div>`;
    } else if (this.tab === 'sell') {
      h += `<div class="sect">Backpack <span>${P.backpack.length} / ${P.backpackMax}</span></div><div class="grid">${Array.from({ length: P.backpackMax }, (_, i) => inv.itemTile(P.backpack[i], 'b' + i)).join('')}</div>`;
      const it = this.sel?.startsWith('b') ? P.backpack[+this.sel.slice(1)] : null;
      if (it) { const rc = this.price(C, reforgeCost(it)); h += `<div class="detail"><div class="card">${inv.describe(it)}</div><div class="btnrow"><button class="btn primary" data-act="sell">Sell <b>${itemValue(it)}¢</b></button><button class="btn" data-act="reforge" ${!it.affixes.length || P.caps < rc ? 'disabled' : ''} title="Reroll the item's bonuses">Reforge <b>${rc}¢</b></button></div></div>`; }
      else h += `<div class="detail"><div class="hint">Tap an item in your backpack to sell it or reforge its bonuses.</div><div class="btnrow"><button class="btn" data-act="sellall">Sell all common & uncommon</button></div></div>`;
    } else if (this.tab === 'services') {
      const S = [
        ['med', '✚ Medkit', 25], ['antirad', '☢ Rad-X', 20], ['grenade', '✹ Grenade', 15], ['rest', '☾ Rest & heal', 18],
        ['bag', `▦ Backpack +4`, 120 * (this.backpackBuys + 1)],
        ...Object.keys(AMMO).map((k) => ['ammo:' + k, `${AMMO[k].icon} ${{ light: 'Light', heavy: 'Heavy', shell: 'Shells', explosive: 'Explosives', fuel: 'Fuel', cell: 'Cells' }[k]} ×${AMMO[k].drop[1] * 2}`, Math.round(AMMO[k].drop[1] * 2 * ({ light: 0.4, heavy: 1.5, shell: 1, explosive: 5, fuel: 0.3, cell: 0.8 }[k]))]),
      ];
      h += `<div class="detail"><div class="btnrow svc">${S.map(([id, name, base]) => { const c = id === 'bag' ? base : this.price(C, base); const dis = P.caps < c || (id === 'bag' && P.backpackMax >= 32) || (id === 'med' && P.meds >= MAX_MEDS) || (id === 'antirad' && P.antirad >= MAX_ANTIRAD); return `<button class="btn" data-act="svc" data-id="${id}" data-cost="${c}" ${dis ? 'disabled' : ''} title="${id === 'rest' ? 'Full heal and -400 radiation' : ''}"><span>${name}</span><b>${c}¢</b></button>`; }).join('')}</div><div class="hint">Rest restores full health and clears 400 rads.</div></div>`;
    } else {
      const B = this.bounty, O = C.offer, CT = this.g.contracts, jobs = CT.campJobs(C), full = CT.active().length >= 3;
      h += `<div class="sect">Contracts <span>${CT.active().length} / 3 active</span></div>`;
      h += jobs.length ? jobs.map((j, i) => `<div class="detail"><div class="card"><div class="iname">${j.type === 'vault' ? 'Salvage ' + j.bname : JOBS[j.type].name}</div><div>${JOBS[j.type].desc}</div><div class="isub">${fmtDist(Math.hypot(j.x - C.x, j.z - C.z))} from here · Reward: isotopes, caps and a rare item</div></div><div class="btnrow">${j.taken ? '<button class="btn" disabled>Accepted</button>' : `<button class="btn primary" data-act="takejob" data-i="${i}" ${full ? 'disabled' : ''}>${full ? 'Too many contracts' : 'Accept contract'}</button>`}</div></div>`).join('') : '<div class="detail"><div class="hint">No contracts today.</div></div>';
      h += `<div class="sect">Bounty board</div>`;
      if (B) h += `<div class="detail"><div class="card"><div class="iname">Active bounty</div><div>Kill ${B.need} ${FACTIONS[B.faction]} — ${B.count}/${B.need}</div><div class="isub">Reward: ${B.caps} caps + a rare item</div></div><div class="btnrow"><button class="btn ghost" data-act="dropbounty">Abandon bounty</button></div></div>`;
      else if (O && !O.taken) h += `<div class="detail"><div class="card"><div class="iname">Bounty board</div><div>"${FACTIONS[O.faction][0].toUpperCase() + FACTIONS[O.faction].slice(1)} have been raiding the supply lines. Thin them out."</div><div class="isub">Kill ${O.need} ${FACTIONS[O.faction]} · Reward: ${O.caps} caps + a rare item</div></div><div class="btnrow"><button class="btn primary" data-act="takebounty">Accept bounty</button></div></div>`;
      else h += `<div class="detail"><div class="hint">No more work here today.</div></div>`;
    }
    return h + '</div>';
  }

  bind() {
    const g = this.g, P = g.player, C = this.C, root = document.querySelector('#scr-trade');
    root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { this.tab = b.dataset.tab; this.sel = null; g.audio.play('ui'); this.refresh(); }));
    root.querySelectorAll('.tile').forEach((t) => t.addEventListener('click', () => { const id = t.dataset.id; if (!id) return; this.sel = this.sel === id ? null : id; g.audio.play('ui'); this.refresh(); }));
    root.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
      const act = b.dataset.act;
      switch (act) {
        case 'close': g.resume(); return;
        case 'buy': { const i = +this.sel.slice(1), it = C.items[i], cost = this.price(C, itemValue(it) * 2.5); if (P.caps >= cost && P.backpack.length < P.backpackMax) { P.caps -= cost; P.backpack.push(it); C.items[i] = null; this.sel = null; g.audio.play('item'); } break; }
        case 'sell': { const i = +this.sel.slice(1), it = P.backpack[i]; P.caps += itemValue(it); P.backpack.splice(i, 1); this.sel = null; g.audio.play('pickup'); break; }
        case 'reforge': { const it = P.backpack[+this.sel.slice(1)], c = this.price(C, reforgeCost(it)); if (it && it.affixes.length && P.caps >= c) { P.caps -= c; reforgeItem(g.lootRng, it); g.audio.play('item'); } break; }
        case 'sellall': { for (let i = P.backpack.length - 1; i >= 0; i--) if (P.backpack[i].rarity <= 1) { P.caps += itemValue(P.backpack[i]); P.backpack.splice(i, 1); } g.audio.play('pickup'); break; }
        case 'svc': {
          const id = b.dataset.id, cost = +b.dataset.cost; if (P.caps < cost) break;
          P.caps -= cost; g.audio.play('item');
          if (id === 'med') P.meds++; else if (id === 'antirad') P.antirad++; else if (id === 'grenade') P.grenades++;
          else if (id === 'rest') { P.rad = Math.max(0, P.rad - 400); P.hp = P.maxHp; g.audio.play('heal'); }
          else if (id === 'bag') { P.backpackMax += 4; this.backpackBuys++; }
          else if (id.startsWith('ammo:')) { const k = id.slice(5); P.addAmmo(k, AMMO[k].drop[1] * 2); }
          break;
        }
        case 'takebounty': { const O = C.offer; O.taken = true; this.bounty = { faction: O.faction, need: O.need, count: 0, caps: O.caps, lvl: O.lvl }; g.hud.toast(`Bounty accepted: kill ${O.need} ${FACTIONS[O.faction]}`, '#e0c060', 4); break; }
        case 'dropbounty': this.bounty = null; break;
        case 'takejob': { if (g.contracts.takeJob(C, +b.dataset.i)) { g.audio.play('item'); g.hud.toast('Contract accepted. Marked on your radar.', '#ffc890', 3); } break; }
      }
      this.refresh();
    }));
  }

  render(time) {
    const g = this.g, P = g.player;
    this.npcPool.begin();
    if (!g.inDungeon) for (const C of this.near(P.x, P.z, 70)) {
      if (!C.trader) continue;
      const y = g.gen.height(C.trader.x, C.trader.z);
      const yaw = Math.atan2(P.x - C.trader.x, P.z - C.trader.z);
      this.npcPool.push(C.trader.x, y + Math.abs(Math.sin(time * 1.5)) * 0.03, C.trader.z, Math.hypot(P.x - C.trader.x, P.z - C.trader.z) < 10 ? yaw : Math.PI, 1, 1, 1);
      g.fx.shadow(C.trader.x, y, C.trader.z, 0.4);
    }
    this.npcPool.end();
  }

  markers() {
    const g = this.g, P = g.player, out = [];
    if (g.inDungeon) return out;
    for (const C of this.near(P.x, P.z, 180)) { const d = Math.hypot(C.x - P.x, C.z - P.z); if (d > SAFE_R && (this.visited.has(C.id) || d < 110)) out.push({ x: C.x, y: 3, z: C.z, label: '⌂ ' + C.name, dist: fmtDist(d), color: '#ffd890' }); }
    return out;
  }
  mapMarkers() { const g = this.g, P = g.player; if (g.inDungeon) return []; return this.near(P.x, P.z, 120).map((C) => ({ x: C.x, z: C.z, icon: '⌂', color: '#ffd890' })); }
}
