// Inventory logic + UI: equipment slots, backpack, item cards, scrapping, crafting.
import { RARITY, LEGENDARY, itemPower, scrapValue, weaponRuntime, itemMods } from './loot.js';
import { WEAPONS, FAMILIES, AMMO } from './weapons.js';
import { fmtStat, STAT_LABELS } from './stats.js';
import { MAX_MEDS, MAX_ANTIRAD } from './player.js';

export const SLOT_NAMES = { w0: 'Weapon I', w1: 'Weapon II', armor: 'Armor', helmet: 'Helmet', trinket1: 'Trinket I', trinket2: 'Trinket II' };
const SLOT_ICON = { w0: '⌐', w1: '⌐', armor: '▣', helmet: '◓', trinket1: '✦', trinket2: '✦' };
const KIND_ICON = { weapon: '⌐', armor: '▣', helmet: '◓', trinket: '✦' };

export const RECIPES = [
  { id: 'med', name: 'Medkit', cost: 14, give: (P) => P.meds++, ok: (P) => P.meds < MAX_MEDS },
  { id: 'antirad', name: 'Rad-X', cost: 12, give: (P) => P.antirad++, ok: (P) => P.antirad < MAX_ANTIRAD },
  { id: 'ammo', name: 'Ammo for equipped weapons', short: 'Ammo', cost: 8, give: (P) => { for (const w of P.wr) if (w && w.ammo) P.addAmmo(w.ammo, Math.round(AMMO[w.ammo].drop[1] * 1.5)); } },
  { id: 'grenade', name: 'Grenade', cost: 10, give: (P) => P.grenades < P.grenadeMax + 2 && P.grenades++ },
];

export class Inventory {
  constructor(game) { this.g = game; this.sel = null; }

  slotItem(slot) { const P = this.g.player; return slot === 'w0' ? P.weapons[0] : slot === 'w1' ? P.weapons[1] : P.equip[slot]; }
  setSlot(slot, it) {
    const P = this.g.player;
    if (slot === 'w0' || slot === 'w1') return P.setWeapon(slot === 'w0' ? 0 : 1, it);
    const old = P.equip[slot]; P.equip[slot] = it; P.recalc(); return old;
  }
  slotsFor(it) { return it.kind === 'weapon' ? ['w0', 'w1'] : it.kind === 'trinket' ? ['trinket1', 'trinket2'] : [it.kind]; }

  pickup(it) {
    const g = this.g, P = g.player;
    // auto-equip into an empty slot
    for (const s of this.slotsFor(it)) if (!this.slotItem(s)) { this.setSlot(s, it); this.announce(it, 'Equipped'); return true; }
    if (P.backpack.length >= P.backpackMax) {
      if (!this._fullWarn || performance.now() - this._fullWarn > 3000) { g.hud.toast('Backpack full — scrap something', '#ff8060'); this._fullWarn = performance.now(); }
      return false;
    }
    P.backpack.push(it); this.announce(it, 'Found');
    return true;
  }
  announce(it, verb) {
    const g = this.g, r = RARITY[it.rarity];
    let better = '';
    if (verb === 'Found') { const cur = this.slotsFor(it).map((s) => this.slotItem(s)).filter(Boolean); if (cur.length && cur.some((c) => itemPower(it) > itemPower(c) * 1.05)) better = ' ▲'; }
    g.hud.toast(`${verb}: ${it.name}${better}`, r.color);
    g.audio.play(it.rarity >= 3 ? 'rare' : 'item');
  }

  // ---------- UI ----------
  open() {
    const g = this.g; this.sel = null;
    g.screens.show('inventory', this.render());
    this.bind();
  }
  refresh() { const p = document.querySelector('#scr-inventory'); if (!p) return; p.innerHTML = this.render(); this.bind(); }

  // One tile style for every slot. Empty equipment slots show a faint slot icon + name.
  itemTile(it, id, slotName) {
    const sel = this.sel === id ? ' sel' : '';
    if (!it) return `<div class="tile empty${sel}" data-id="${id}"><span class="ico">${slotName ? SLOT_ICON[id] || '' : ''}</span>${slotName ? `<span class="lbl">${slotName}</span>` : ''}</div>`;
    const r = RARITY[it.rarity];
    const better = id.startsWith('b') && this.slotsFor(it).some((s) => !this.slotItem(s) || itemPower(it) > itemPower(this.slotItem(s)) * 1.05);
    const active = (id === 'w0' && this.g.player.active === 0) || (id === 'w1' && this.g.player.active === 1);
    return `<div class="tile${sel}${active ? ' active' : ''}" data-id="${id}" style="--rc:${r.color}"><span class="ico">${KIND_ICON[it.kind]}</span><span class="lv">${it.ilvl}</span>${better ? '<span class="up">▲</span>' : ''}<span class="lbl">${slotName || it.name}</span></div>`;
  }

  render() {
    const P = this.g.player;
    const slots = ['w0', 'w1', 'armor', 'helmet', 'trinket1', 'trinket2'];
    let h = `<div class="inv"><div class="invhead"><div class="ttl">Inventory <span>Lv ${P.level}</span></div><div class="res">⚙ ${P.scrap} <em>scrap</em> · ¢ ${P.caps} <em>caps</em></div><button class="btn close" data-act="close" aria-label="Close">✕</button></div>`;
    h += `<div class="invbody"><div class="invleft">`;
    h += `<div class="sect">Equipped</div><div class="grid equip">${slots.map((s) => this.itemTile(this.slotItem(s), s, this.slotItem(s) ? null : SLOT_NAMES[s])).join('')}</div>`;
    h += `<div class="sect">Backpack <span>${P.backpack.length} / ${P.backpackMax}</span></div>`;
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
    h += `<div class="sect">Supplies</div><div class="btnrow"><button class="btn" data-act="medkit" ${P.meds <= 0 || P.hp >= P.maxHp ? 'disabled' : ''}>✚ Medkit <b>${P.meds}</b></button><button class="btn" data-act="antirad" ${P.antirad <= 0 || P.rad <= 0 ? 'disabled' : ''}>☢ Rad-X <b>${P.antirad}</b></button></div>`;
    h += `<div class="sect">Workbench <span>⚙ ${P.scrap}</span></div><div class="btnrow">${RECIPES.map((r) => `<button class="btn" data-act="craft" data-r="${r.id}" ${P.scrap < r.cost || (r.ok && !r.ok(P)) ? 'disabled' : ''}>${r.short || r.name} <b>${r.cost}⚙</b></button>`).join('')}</div>`;
    const perks = Object.entries(P.perks);
    if (perks.length) h += `<div class="sect">Perks</div><div class="chips">${perks.map(([id, r]) => `<span class="chip">${this.g.perkName(id)}${r > 1 ? ` <b>${r}</b>` : ''}</span>`).join('')}</div>`;
    return h;
  }

  describe(it) {
    const r = RARITY[it.rarity];
    let h = `<div class="iname" style="color:${r.color}">${it.name}</div><div class="isub">${r.name} ${it.kind === 'weapon' ? FAMILIES[WEAPONS[it.base].family].name + ' weapon' : it.kind} · item level ${it.ilvl}</div>`;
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
    if (it.legendary) { const L = (LEGENDARY[it.kind] || []).find((l) => l.id === it.legendary); if (L) h += `<div class="leg">★ ${L.desc}</div>`; }
    return h;
  }

  detail(id) {
    const P = this.g.player;
    const it = id.startsWith('b') ? P.backpack[+id.slice(1)] : this.slotItem(id);
    if (!it) return this.summary();
    let h = `<div class="cards2"><div class="card">${this.describe(it)}</div>`;
    if (id.startsWith('b')) {
      const slots = this.slotsFor(it);
      for (const s of slots) { const cur = this.slotItem(s); if (cur) h += `<div class="card cmp"><div class="cmpttl">${SLOT_NAMES[s]} · equipped</div>${this.describe(cur)}</div>`; }
      h += `</div><div class="btnrow">${slots.map((s) => `<button class="btn primary" data-act="equip" data-slot="${s}">Equip · ${SLOT_NAMES[s]}</button>`).join('')}</div>`;
      h += `<div class="btnrow"><button class="btn warn" data-act="scrap">Scrap <b>+${scrapValue(it)}⚙</b></button><button class="btn ghost" data-act="drop">Drop</button></div>`;
    } else {
      h += `</div><div class="btnrow"><button class="btn" data-act="unequip">Unequip</button><button class="btn warn" data-act="scrap">Scrap <b>+${scrapValue(it)}⚙</b></button></div>`;
    }
    return h;
  }

  bind() {
    const root = document.querySelector('#scr-inventory'), g = this.g, P = g.player;
    root.querySelectorAll('.tile').forEach((t) => t.addEventListener('click', () => {
      const id = t.dataset.id;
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
        case 'equip': { P.backpack.splice(idx, 1); const old = this.setSlot(b.dataset.slot, it); if (old) P.backpack.splice(idx, 0, old); this.sel = null; break; }
        case 'unequip': { if (P.backpack.length >= P.backpackMax) { g.hud.toast('Backpack full', '#ff8060'); break; } if ((id === 'w0' || id === 'w1') && !P.weapons[id === 'w0' ? 1 : 0]) { g.hud.toast('Keep at least one weapon', '#ff8060'); break; } P.backpack.push(it); this.setSlot(id, null); if (!P.weapons[P.active]) P.active = 1 - P.active; this.sel = null; break; }
        case 'scrap': { if (!fromBp && (id === 'w0' || id === 'w1') && !P.weapons[id === 'w0' ? 1 : 0]) { g.hud.toast('Keep at least one weapon', '#ff8060'); break; } P.scrap += scrapValue(it); if (fromBp) P.backpack.splice(idx, 1); else { this.setSlot(id, null); if (!P.weapons[P.active]) P.active = 1 - P.active; } this.sel = null; break; }
        case 'drop': { P.backpack.splice(idx, 1); g.pickups.add('item', P.x + 1.2, P.z + 1.2, 1, { item: it, t: -2 }); this.sel = null; break; }
        case 'antirad': P.useAntirad(); break;
        case 'medkit': P.useMedkit(); break;
        case 'craft': { const r = RECIPES.find((x) => x.id === b.dataset.r); if (P.scrap >= r.cost && (!r.ok || r.ok(P))) { P.scrap -= r.cost; r.give(P); g.audio.play('item'); } break; }
      }
      this.refresh();
    }));
  }
}
