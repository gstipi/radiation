// Inventory logic + UI: equipment slots, backpack, item cards, scrapping, crafting.
import { RARITY, LEGENDARY, itemPower, scrapValue, weaponRuntime, itemMods, upgradeCost, upgradeItem } from './loot.js';
import { WEAPONS, FAMILIES, AMMO } from './weapons.js';
import { fmtStat, STAT_LABELS } from './stats.js';
import { MAX_MEDS, MAX_ANTIRAD } from './player.js';
import { MUT_BY_ID } from './mutations.js';
import { ic, rich } from '../ui/glyphs.js';

// terminal title bar shared by the inventory and trader screens
export const termBar = (what) => `<div class="termbar"><span>WASTELINK OS v0.77 · ${what}</span><span class="cur"></span></div>`;

export const SLOT_NAMES = { r1: 'Main gun', r2: 'Off-hand gun', m1: 'Main melee', m2: 'Off-hand melee', armor: 'Armor', helmet: 'Helmet', trinket1: 'Trinket I', trinket2: 'Trinket II' };
const SLOT_ICON = { r1: ic('gun'), r2: ic('gun'), m1: ic('swords'), m2: ic('swords'), armor: ic('armor'), helmet: ic('helmet'), trinket1: ic('gem'), trinket2: ic('gem') };
const WSLOT = { r1: 0, r2: 1, m1: 2, m2: 3 };
const isWeaponSlot = (s) => s in WSLOT;
const isMeleeItem = (it) => WEAPONS[it.base].family === 'melee';
const handsOf = (it) => WEAPONS[it.base].hands;
const KIND_ICON = { weapon: ic('gun'), armor: ic('armor'), helmet: ic('helmet'), trinket: ic('gem') };

// auto-scrap levels: highest rarity index that may be scrapped automatically (epic/legendary never)
export const AUTO_SCRAP = [['off', 'Off', -1], ['common', 'Commons', 0], ['uncommon', '≤ Uncommon', 1], ['rare', '≤ Rare', 2]];

export const RECIPES = [
  { id: 'med', name: 'Medkit', cost: 14, give: (P) => P.meds++, ok: (P) => P.meds < MAX_MEDS },
  { id: 'antirad', name: 'Rad-X', cost: 12, give: (P) => P.antirad++, ok: (P) => P.antirad < MAX_ANTIRAD },
  { id: 'ammo', name: 'Ammo for equipped weapons', short: 'Ammo', cost: 8, give: (P) => { for (const w of P.wr) if (w && w.ammo) P.addAmmo(w.ammo, Math.round(AMMO[w.ammo].drop[1] * 1.5)); } },
  { id: 'grenade', name: 'Grenade', cost: 10, give: (P) => P.grenades < P.grenadeMax + 2 && P.grenades++ },
];

export class Inventory {
  constructor(game) { this.g = game; this.sel = null; }

  slotItem(slot) { const P = this.g.player; return isWeaponSlot(slot) ? P.weapons[WSLOT[slot]] : P.equip[slot]; }
  setSlot(slot, it) {
    const P = this.g.player;
    if (isWeaponSlot(slot)) return P.setWeapon(WSLOT[slot], it);
    const old = P.equip[slot]; P.equip[slot] = it; P.recalc(); return old;
  }
  slotsFor(it) {
    if (it.kind === 'weapon') { const m = isMeleeItem(it); return handsOf(it) === 2 ? [m ? 'm1' : 'r1'] : m ? ['m1', 'm2'] : ['r1', 'r2']; }
    return it.kind === 'trinket' ? ['trinket1', 'trinket2'] : [it.kind];
  }
  // off-hand slot locked by a two-handed main weapon?
  lockedBy(slot) { const P = this.g.player; return (slot === 'r2' && P.isTwoHanded(0)) || (slot === 'm2' && P.isTwoHanded(2)); }
  equipLabel(it, s) {
    const m = s[0] === 'm' ? 'Melee' : 'Gun';
    return handsOf(it) === 2 ? `${m} · both hands` : `${m} · ${s.endsWith('1') ? 'main hand' : 'off hand'}`;
  }
  // Equip from the backpack (index bpIdx) into slot; anything displaced goes back to the backpack.
  equip(slot, it, bpIdx = -1) {
    const g = this.g, P = g.player;
    const displaced = [];
    if (this.slotItem(slot)) displaced.push(slot);
    if (isWeaponSlot(slot)) {
      const off = slot === 'r1' ? 'r2' : slot === 'm1' ? 'm2' : null, main = slot === 'r2' ? 'r1' : slot === 'm2' ? 'm1' : null;
      if (off && handsOf(it) === 2 && this.slotItem(off)) displaced.push(off);            // two-handed clears the off hand
      if (main && this.slotItem(main) && handsOf(this.slotItem(main)) === 2) displaced.push(main); // off hand next to a 2H main
    }
    const free = P.backpackMax - P.backpack.length + (bpIdx >= 0 ? 1 : 0);
    if (displaced.length > free) { g.hud.toast('Not enough backpack space to swap', '#ff8060'); g.audio.play('deny'); return false; }
    if (bpIdx >= 0) P.backpack.splice(bpIdx, 1);
    const olds = displaced.map((s) => this.slotItem(s));
    for (const s of displaced) this.setSlot(s, null);
    this.setSlot(slot, it);
    P.backpack.push(...olds);
    return true;
  }

  // would this item improve on anything it can be equipped in?
  isUpgrade(it) {
    return this.slotsFor(it).some((s) => { if (this.lockedBy(s)) return false; const cur = this.slotItem(s); return !cur || itemPower(it) > itemPower(cur); });
  }
  scrapLimit() { const lv = AUTO_SCRAP.find((a) => a[0] === this.g.settings.autoScrap); return lv ? lv[2] : -1; }
  isJunk(it, limit = this.scrapLimit()) { return it.rarity <= limit && it.rarity <= 2 && !it.legendary && !this.isUpgrade(it); }
  scrapItem(it) {
    const g = this.g, v = scrapValue(it);
    g.player.scrap += v;
    // one updating toast for a burst of scrapping
    const now = performance.now(), A = this._agg;
    if (A && now - A.t < 2500 && A.el.isConnected) { A.n++; A.v += v; A.t = now; rich(A.el, `Auto-scrapped ${A.n} items (+${A.v}:gear:)`); }
    else this._agg = { n: 1, v, t: now, el: g.hud.toast(`Auto-scrapped ${it.name} (+${v}:gear:)`, '#a09880', 2.5) };
    g.audio.play('pickup');
  }

  pickup(it) {
    const g = this.g, P = g.player;
    g.icons?.warm(it);
    // auto-equip into an empty slot
    for (const s of this.slotsFor(it)) if (!this.slotItem(s) && !this.lockedBy(s)) { this.setSlot(s, it); this.announce(it, 'Equipped'); this.fresh = true; return true; }
    if (this.isJunk(it)) { this.scrapItem(it); return true; }
    if (P.backpack.length >= P.backpackMax) {
      if (!this._fullWarn || performance.now() - this._fullWarn > 3000) { g.hud.toast('Backpack full — scrap something', '#ff8060'); this._fullWarn = performance.now(); }
      return false;
    }
    P.backpack.push(it); this.announce(it, 'Found'); this.fresh = true;
    return true;
  }
  announce(it, verb) {
    const g = this.g, r = RARITY[it.rarity];
    let better = '';
    if (verb === 'Found') { const cur = this.slotsFor(it).map((s) => this.slotItem(s)).filter(Boolean); if (cur.length && cur.some((c) => itemPower(it) > itemPower(c) * 1.05)) better = ' :up:'; }
    g.hud.toast(`${verb}: ${it.name}${better}`, r.color);
    g.audio.play(it.rarity >= 3 ? 'rare' : 'item');
  }

  // ---------- UI ----------
  open() {
    const g = this.g; this.sel = null; this.fresh = false;
    g.screens.show('inventory', this.render(), 'term');
    this.bind();
  }
  refresh() { const p = document.querySelector('#scr-inventory'); if (!p) return; p.innerHTML = this.render(); this.bind(); }

  // One tile style for every slot. Empty equipment slots show a faint slot icon + name.
  itemTile(it, id, slotName) {
    const sel = this.sel === id ? ' sel' : '';
    if (!it && this.lockedBy(id)) return `<div class="tile empty locked" data-id="${id}"><span class="ico">${ic('close')}</span><span class="lbl">2-handed</span></div>`;
    if (!it) return `<div class="tile empty${sel}" data-id="${id}"><span class="ico">${slotName ? SLOT_ICON[id] || '' : ''}</span>${slotName ? `<span class="lbl">${slotName}</span>` : ''}</div>`;
    const r = RARITY[it.rarity];
    const better = id.startsWith('b') && this.slotsFor(it).some((s) => !this.slotItem(s) || itemPower(it) > itemPower(this.slotItem(s)) * 1.05);
    const P = this.g.player, active = (P.mode === 'ranged' && (id === 'r1' || id === 'r2')) || (P.mode === 'melee' && (id === 'm1' || id === 'm2'));
    return `<div class="tile r${it.rarity}${sel}${active ? ' active' : ''}" data-id="${id}" style="--rc:${r.color}">${this.icon(it)}<span class="lv">${it.ilvl}</span>${better ? `<span class="up">${ic('up')}</span>` : ''}<span class="lbl">${slotName || it.name}</span></div>`;
  }
  // 3D-rendered icon (cached per base), with the old glyph as a fallback
  icon(it, big = false) {
    const c = this.g.icons?.cls(it);
    if (c) return `<i class="ic ${c}${big ? ' big' : ''}"></i>`;
    return `<span class="ico${big ? ' big' : ''}">${it.kind === 'weapon' && isMeleeItem(it) ? ic('swords') : KIND_ICON[it.kind]}</span>`;
  }

  render() {
    const P = this.g.player;
    const slots = ['r1', 'r2', 'm1', 'm2', 'armor', 'helmet', 'trinket1', 'trinket2'];
    let h = `<div class="crt"></div><div class="inv">${termBar('Personal inventory')}<div class="invhead"><div class="ttl">&gt; Inventory<span>Lv ${P.level}</span></div><div class="res">${ic('gear')} ${P.scrap} <em>scrap</em> · ¢ ${P.caps} <em>caps</em></div><button class="btn close" data-act="close" aria-label="Close">${ic('close')}</button></div>`;
    h += `<div class="invbody"><div class="invleft">`;
    h += `<div class="sect">Equipped</div><div class="grid equip">${slots.map((s) => this.itemTile(this.slotItem(s), s, this.slotItem(s) ? null : SLOT_NAMES[s])).join('')}</div>`;
    const lim = this.scrapLimit(), junk = lim >= 0 ? P.backpack.filter((b) => this.isJunk(b, lim)).length : 0;
    const lvl = AUTO_SCRAP.find((a) => a[0] === this.g.settings.autoScrap) || AUTO_SCRAP[0];
    h += `<div class="sect">Backpack <span>${P.backpack.length} / ${P.backpackMax}</span></div>`;
    h += `<div class="scraprow"><button class="btn small" data-act="autoscrap">Auto-scrap: <b>${lvl[1]}</b></button><button class="btn small" data-act="scrapjunk" ${junk ? '' : 'disabled'}>Scrap junk${junk ? ` (${junk})` : ''}</button></div>`;
    h += `<div class="grid">${Array.from({ length: P.backpackMax }, (_, i) => this.itemTile(P.backpack[i], 'b' + i)).join('')}</div>`;
    h += `</div><div class="detail">${this.sel ? this.detail(this.sel) : this.summary()}</div></div></div>`;
    return h;
  }

  summary() {
    const P = this.g.player, S = P.S;
    const red = Math.round(Math.min(0.75, S.armor / (S.armor + 50 + P.level * 5)) * 100);
    const lines = [
      ['Health', `${Math.ceil(P.hp)} / ${P.maxHp}`], ['Armor', `${Math.round(S.armor)} · −${red}%`],
      ['Regen', S.regen.toFixed(1) + ' /s'], ['Crit', `${Math.round(S.critChance * 100)}% · ×${(1.5 + S.critDmg).toFixed(2)}`],
      ['Speed', `+${Math.round(S.speedPct * 100)}%`], ['Rad', `${Math.round(P.rad)} · ${Math.round(Math.min(0.9, S.radResist) * 100)}% res`],
    ];
    let h = `<div class="sect">Stats</div><div class="kv">${lines.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>`;
    const ammo = Object.keys(AMMO).filter((k) => P.ammo[k] > 0 || P.wr.some((w) => w && w.ammo === k));
    h += `<div class="sect">Ammo</div><div class="chips">${ammo.map((k) => `<span class="chip" title="${AMMO[k].name}">${AMMO[k].icon} ${AMMO[k].name} <b>${P.ammo[k]}</b></span>`).join('')}</div>`;
    h += `<div class="sect">Supplies</div><div class="btnrow"><button class="btn" data-act="medkit" ${P.meds <= 0 || P.hp >= P.maxHp ? 'disabled' : ''}>${ic('plus')} Medkit <b>${P.meds}</b></button><button class="btn" data-act="antirad" ${P.antirad <= 0 || P.rad <= 0 ? 'disabled' : ''}>${ic('rad')} Rad-X <b>${P.antirad}</b></button></div>`;
    h += `<div class="sect">Workbench <span>${ic('gear')} ${P.scrap}</span></div><div class="btnrow">${RECIPES.map((r) => `<button class="btn" data-act="craft" data-r="${r.id}" ${P.scrap < r.cost || (r.ok && !r.ok(P)) ? 'disabled' : ''}>${r.short || r.name} <b>${r.cost}${ic('gear')}</b></button>`).join('')}</div>`;
    const perks = Object.entries(P.perks);
    if (P.muts?.length) h += `<div class="sect">Mutations</div><div class="chips">${P.muts.map((id) => { const m = MUT_BY_ID[id]; return `<span class="chip mut" title="${m.up} / ${m.down}">${m.name}</span>`; }).join('')}</div>`;
    if (perks.length) h += `<div class="sect">Perks</div><div class="chips">${perks.map(([id, r]) => `<span class="chip">${this.g.perkName(id)}${r > 1 ? ` <b>${r}</b>` : ''}</span>`).join('')}</div>`;
    return h;
  }

  describe(it) {
    const r = RARITY[it.rarity];
    let h = `<div class="ihead r${it.rarity}" style="--rc:${r.color}">${this.icon(it, true)}<div><div class="iname" style="color:${r.color}">${it.name}</div><div class="isub">${r.name} ${it.kind === 'weapon' ? FAMILIES[WEAPONS[it.base].family].name + ' · ' + (handsOf(it) === 2 ? 'two-handed' : 'one-handed') : it.kind} · item level ${it.ilvl}</div></div></div>`;
    if (it.kind === 'weapon') {
      const w = weaponRuntime(it, this.g.player.S), b = WEAPONS[it.base];
      const dps = w.dmg * w.pellets * w.projectiles * w.rate * (1 + w.crit * (w.critDmg - 1));
      h += `<div class="wstats"><span>DMG <b>${Math.round(w.dmg)}${w.pellets > 1 ? '×' + w.pellets : ''}</b></span><span>RATE <b>${w.rate.toFixed(1)}/s</b></span><span>DPS <b>${Math.round(dps)}</b></span>`;
      h += w.melee ? `<span>REACH <b>${w.reach.toFixed(1)}m</b></span>` : `<span>RANGE <b>${Math.round(w.range)}m</b></span><span>MAG <b>${w.mag}</b></span><span>AMMO <b>${AMMO[b.ammo].name}</b></span>`;
      if (w.blast) h += `<span>BLAST <b>${w.blast.toFixed(1)}m</b></span>`;
      if (w.pierce > 0 && !w.melee) h += `<span>PIERCE <b>${w.pierce > 50 ? '∞' : w.pierce}</b></span>`;
      h += `</div>`;
    } else {
      const m = itemMods({ ...it, affixes: [], legendary: null });
      h += `<div class="aff base">${Object.entries(m).map(([k, v]) => fmtStat(k, v)).join('<br>')}</div>`;
    }
    if (it.affixes.length) h += `<div class="aff">${it.affixes.map((a) => fmtStat(a.stat, a.value)).join('<br>')}</div>`;
    if (it.legendary) { const L = (LEGENDARY[it.kind] || []).find((l) => l.id === it.legendary); if (L) h += `<div class="leg">${ic('star')} ${L.desc}</div>`; }
    return h;
  }

  detail(id) {
    const P = this.g.player;
    const it = id.startsWith('b') ? P.backpack[+id.slice(1)] : this.slotItem(id);
    if (!it) return this.summary();
    let h = `<div class="cards2"><div class="card">${this.describe(it)}</div>`;
    const upC = upgradeCost(it), upOk = it.ilvl < P.level && P.scrap >= upC;
    const upBtn = `<button class="btn" data-act="upgrade" ${upOk ? '' : 'disabled'} title="${it.ilvl >= P.level ? 'Item level cannot exceed your level' : ''}">Upgrade iLvl ${it.ilvl}→${it.ilvl + 1} <b>${upC}${ic('gear')}</b></button>`;
    if (id.startsWith('b')) {
      const slots = this.slotsFor(it);
      for (const s of slots) { const cur = this.slotItem(s); if (cur) h += `<div class="card cmp"><div class="cmpttl">${SLOT_NAMES[s]} · equipped</div>${this.describe(cur)}</div>`; }
      h += `</div><div class="btnrow">${slots.map((s) => `<button class="btn primary" data-act="equip" data-slot="${s}">${it.kind === 'weapon' ? this.equipLabel(it, s) : 'Equip · ' + SLOT_NAMES[s]}</button>`).join('')}</div>`;
      h += `<div class="btnrow">${upBtn}<button class="btn warn" data-act="scrap">Scrap <b>+${scrapValue(it)}${ic('gear')}</b></button><button class="btn ghost" data-act="drop">Drop</button></div>`;
    } else {
      h += `</div><div class="btnrow"><button class="btn" data-act="unequip">Unequip</button>${upBtn}<button class="btn warn" data-act="scrap">Scrap <b>+${scrapValue(it)}${ic('gear')}</b></button></div>`;
    }
    return h;
  }

  bind() {
    const root = document.querySelector('#scr-inventory'), g = this.g, P = g.player;
    root.querySelectorAll('.tile').forEach((t) => t.addEventListener('click', () => {
      const id = t.dataset.id;
      if (t.classList.contains('locked')) return;
      const it = id.startsWith('b') ? P.backpack[+id.slice(1)] : this.slotItem(id);
      this.sel = it && this.sel !== id ? id : null; g.audio.play('ui'); this.refresh();
    }));
    root.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
      const act = b.dataset.act, id = this.sel;
      const fromBp = id && id.startsWith('b'), idx = fromBp ? +id.slice(1) : -1;
      const it = id ? (fromBp ? P.backpack[idx] : this.slotItem(id)) : null;
      g.audio.play('ui');
      switch (act) {
        case 'close': g.closeInventory(); return;
        case 'equip': { if (this.equip(b.dataset.slot, it, idx)) this.sel = null; break; }
        case 'unequip': { if (P.backpack.length >= P.backpackMax) { g.hud.toast('Backpack full', '#ff8060'); break; } if (isWeaponSlot(id) && P.weapons.filter(Boolean).length <= 1) { g.hud.toast('Keep at least one weapon', '#ff8060'); break; } P.backpack.push(it); this.setSlot(id, null); this.sel = null; break; }
        case 'scrap': { if (!fromBp && isWeaponSlot(id) && P.weapons.filter(Boolean).length <= 1) { g.hud.toast('Keep at least one weapon', '#ff8060'); break; } P.scrap += scrapValue(it); if (fromBp) P.backpack.splice(idx, 1); else this.setSlot(id, null); this.sel = null; break; }
        case 'autoscrap': { const i = AUTO_SCRAP.findIndex((a) => a[0] === g.settings.autoScrap); g.settings.autoScrap = AUTO_SCRAP[(i + 1) % AUTO_SCRAP.length][0]; g.saveSettings(); break; }
        case 'scrapjunk': { const lim = this.scrapLimit(); let n = 0, v = 0; for (let k = P.backpack.length - 1; k >= 0; k--) if (this.isJunk(P.backpack[k], lim)) { v += scrapValue(P.backpack[k]); P.backpack.splice(k, 1); n++; } P.scrap += v; if (n) g.hud.toast(`Scrapped ${n} items (+${v}:gear:)`, '#a09880'); this.sel = null; break; }
        case 'upgrade': { const c = upgradeCost(it); if (it.ilvl < P.level && P.scrap >= c) { P.scrap -= c; upgradeItem(it); P.recalc(); g.audio.play('item'); } break; }
        case 'drop': { P.backpack.splice(idx, 1); g.pickups.add('item', P.x + 1.2, P.z + 1.2, 1, { item: it, t: -2 }); this.sel = null; break; }
        case 'antirad': P.useAntirad(); break;
        case 'medkit': P.useMedkit(); break;
        case 'craft': { const r = RECIPES.find((x) => x.id === b.dataset.r); if (P.scrap >= r.cost && (!r.ok || r.ok(P))) { P.scrap -= r.cost; r.give(P); g.audio.play('item'); } break; }
      }
      this.refresh();
    }));
  }
}
