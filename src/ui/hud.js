// DOM HUD: bars, buttons, weapon panel, minimap, boss bar, toasts.
import { BIOMES } from '../world/biomes.js';
import { AMMO } from '../game/weapons.js';
import { RARITY } from '../game/loot.js';
import { xpForLevel } from '../game/player.js';
import { fmtDist, fmtTime } from '../core/math.js';
import { DOSE } from './theme.js';
import { ic, rich, drawIcon } from './glyphs.js';
import { MUT_AT } from '../game/mutations.js';

const $ = (sel, root = document) => root.querySelector(sel);

const MAP_N = 50, MAP_C = 3; // radar ground cells: 150 m across, a bit more than the 140 m shown

export class HUD {
  constructor(game, root) {
    this.g = game;
    const ICON = {
      med: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="14" rx="2.5"/><rect x="8.5" y="3" width="7" height="4" rx="1" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10.4 9.5h3.2v2.7h2.7v3.2h-2.7v2.7h-3.2v-2.7H7.7v-3.2h2.7z" fill="#1a1612"/></svg>',
      nade: '<svg viewBox="0 0 24 24"><ellipse cx="11" cy="15" rx="6.5" ry="7.2"/><rect x="8.6" y="5.2" width="5" height="3.4" rx="0.8"/><path d="M13.4 6.2l5.4-2.4 0.8 1.7-5.2 2.6z"/><circle cx="17.6" cy="8.6" r="2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M5.5 13.2h11M5.5 16.8h11M9 8.8v13M13 8.8v13" stroke="#1a1612" stroke-width="1.2" opacity="0.6"/></svg>',
      radx: '<svg viewBox="0 0 24 24"><g transform="rotate(45 12 12)"><rect x="7.4" y="2.5" width="9.2" height="19" rx="4.6"/><rect x="8.9" y="12.6" width="6.2" height="7.4" rx="3.1" fill="#1a1612" opacity="0.6"/></g></svg>',
      dash: '<svg viewBox="0 0 24 24"><path d="M3 5h4.5l6 7-6 7H3l6-7z"/><path d="M11 5h4.5l6 7-6 7H11l6-7z" opacity="0.65"/></svg>',
      bag: '<svg viewBox="0 0 24 24"><path d="M9 4.5a3 3 0 0 1 6 0V6h-1.8V4.6a1.2 1.2 0 0 0-2.4 0V6H9z"/><rect x="5" y="6" width="14" height="15" rx="3.5"/><rect x="8" y="13" width="8" height="5" rx="1" fill="#1a1612" opacity="0.55"/><rect x="7" y="9.5" width="10" height="1.6" rx="0.8" fill="#1a1612" opacity="0.55"/></svg>',
      pause: '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4.2" height="14" rx="0.6"/><rect x="13.8" y="5" width="4.2" height="14" rx="0.6"/></svg>',
    };
    root.insertAdjacentHTML('beforeend', `
<div id="hud" class="hidden">
  <div class="cracks"></div>
  <div class="xpbar"><div class="xpfill"></div></div>
  <div class="topleft">
    <div class="lvl hud-interactive" id="btnInv"><small>LV</small><span id="lvlNum">1</span></div>
    <div class="bars">
      <div class="hpbar"><div class="hpghost"></div><div class="hpfill"></div><div class="radfill"></div><div class="hpseg"></div><div class="hptext"></div></div>
      <div class="subline"><span id="radTxt" class="rad"></span><span id="statusTxt"></span></div>
    </div>
  </div>
  <button class="btn bagbtn hud-interactive" id="btnBag" aria-label="Inventory">${ICON.bag}<span>BAG</span></button>
  <div class="dosimeter" aria-hidden="true"><div class="needle"></div><div class="dosecap"></div></div>
  <div class="topright">
    <div class="radar"><canvas id="minimap" width="200" height="200"></canvas><div class="sweep"></div></div>
    <div class="maplabel"><div id="biomeName"></div><div id="epiDist"></div></div>
  </div>
  <button class="btn pause hud-interactive" id="btnPause" aria-label="Pause">${ICON.pause}</button>
  <div class="bossbar hidden"><div class="bossname"></div><div class="bosstrack"><div class="bossfill"></div></div></div>
  <div class="toasts"></div>
  <div class="weaponpanel hud-interactive" id="btnSwap">
    <div class="wmode"></div>
    <div class="whand" id="wh0"><div class="wname"></div><div class="wammo"><span></span><i></i></div><div class="wpips"><i></i></div><div class="wreload"><div></div></div></div>
    <div class="whand" id="wh1"><div class="wname"></div><div class="wammo"><span></span><i></i></div><div class="wpips"><i></i></div><div class="wreload"><div></div></div></div>
    <div class="wnext"></div>
  </div>
  <div class="actions">
    <button class="btn act med hud-interactive" id="btnMed" aria-label="Medkit"><span class="ico">${ICON.med}</span><span class="cnt"></span></button>
    <button class="btn act radx hud-interactive" id="btnRadx" aria-label="Rad-X"><span class="ico">${ICON.radx}</span><span class="cnt"></span></button>
    <button class="btn act nade hud-interactive" id="btnNade" aria-label="Grenade"><span class="ico">${ICON.nade}</span><span class="cnt"></span><div class="cd"></div></button>
    <button class="btn act dash hud-interactive" id="btnDash" aria-label="Dash"><span class="ico">${ICON.dash}</span><span class="cnt"></span><div class="cd"></div></button>
  </div>
  <div class="vignette"></div><div class="hurt"></div><div class="radfx"></div>
  <div class="interact hidden hud-interactive" id="btnInteract"></div>
</div>`);
    this.el = $('#hud');
    const tap = (id, fn) => { const b = $(id); b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.g.audio.init(); fn(); }); };
    tap('#btnDash', () => game.input.press('dash'));
    tap('#btnNade', () => game.input.press('grenade'));
    tap('#btnMed', () => game.input.press('medkit'));
    tap('#btnRadx', () => game.input.press('antirad'));
    tap('#btnSwap', () => game.input.press('inventory'));
    tap('#btnPause', () => game.input.press('pause'));
    tap('#btnInv', () => game.input.press('inventory'));
    tap('#btnBag', () => game.input.press('inventory'));
    tap('#btnInteract', () => game.input.press('interact'));
    this.mm = $('#minimap'); this.mctx = this.mm.getContext('2d');
    this.mapCache = document.createElement('canvas'); this.mapCache.width = this.mapCache.height = MAP_N;
    this.mapT = 0; this.map = null;
    this.cache = {};
    // element refs (update() runs every frame)
    const el = this.el, q = (s) => $(s, el);
    this.q = {
      hpfill: q('.hpfill'), hpghost: q('.hpghost'), radfill: q('.radfill'), hptext: q('.hptext'), hpbar: q('.hpbar'), rad: q('#radTxt'), st: q('#statusTxt'),
      xp: q('.xpfill'), lvl: q('#lvlNum'), wmode: q('.wmode'), wnext: q('.wnext'), needle: q('.needle'), cracks: q('.cracks'),
      rows: [0, 1].map((k) => { const r = q('#wh' + k); return { row: r, name: $('.wname', r), ammo: $('.wammo span', r), ammoic: $('.wammo i', r), pips: $('.wpips', r), pipf: $('.wpips i', r), rl: $('.wreload div', r) }; }),
      medc: q('#btnMed .cnt'), radx: q('#btnRadx'), radxc: q('#btnRadx .cnt'), nadec: q('#btnNade .cnt'), nadecd: q('#btnNade .cd'), dashc: q('#btnDash .cnt'), dashcd: q('#btnDash .cd'), dash: q('#btnDash'),
      bag: q('#btnBag'), hurt: q('.hurt'), radfx: q('.radfx'), bn: q('#biomeName'), ed: q('#epiDist'), boss: q('.bossbar'), bossn: q('.bossname'), bossf: q('.bossfill'), ia: q('#btnInteract'), toasts: q('.toasts'),
    };
    this.ghost = 1; this.ghostHold = 0; this.lastHpF = 1;
    this.dose = 0; this.doseV = 0; this.toastN = 0;
  }
  // a Geiger click kicks the dosimeter needle
  geigerTick() { if (!this.g.theme.reduceFx) this.doseV += 0.6 + Math.random() * 1.4; }
  show(v) { this.el.classList.toggle('hidden', !v); }

  set(key, el, val, prop = 'textContent') {
    if (this.cache[key] === val) return;
    this.cache[key] = val;
    if (prop.startsWith('--')) el.setProperty(prop, val); else el[prop] = val;
  }

  toast(text, color = '#e8e0d0', dur = 3) {
    const t = document.createElement('div'); t.className = 'toast'; t.style.color = color; rich(t, text); // with icons, see glyphs.js
    t.style.rotate = ((this.toastN++ % 3) - 1) * 0.5 + 'deg';
    this.q.toasts.appendChild(t);
    setTimeout(() => t.classList.add('out'), dur * 1000); setTimeout(() => t.remove(), dur * 1000 + 600);
    const all = this.q.toasts.querySelectorAll('.toast'); if (all.length > 3) all[0].remove(); // at most three strips
    return t;
  }

  update(dt) {
    const g = this.g, P = g.player, Q = this.q, calm = g.theme.reduceFx;
    // HP (segmented, with a trailing damage ghost) / rad
    const max = P.maxHp, base = P.baseMaxHp, f = Math.max(0, Math.min(1, P.hp / base));
    if (f < this.ghost) {
      if (f < this.lastHpF - 1e-4) this.ghostHold = 0.5;
      this.ghostHold -= dt; if (this.ghostHold <= 0) this.ghost = Math.max(f, this.ghost - dt * 0.45);
    } else this.ghost = f;
    this.lastHpF = f;
    this.set('hpf', Q.hpfill.style, `scaleX(${f.toFixed(3)})`, 'transform');
    this.set('hpg', Q.hpghost.style, `scaleX(${this.ghost.toFixed(3)})`, 'transform');
    this.set('radf', Q.radfill.style, `scaleX(${((base - max) / base).toFixed(3)})`, 'transform');
    this.set('hpt', Q.hptext, `${Math.ceil(P.hp)} / ${max}`);
    const low = P.hp / P.maxHp < 0.25;
    this.set('low', Q.hpbar, low ? 'hpbar low' : 'hpbar', 'className');
    const rr = Math.abs(P.radNet) < 0.05 ? '' : ` ${ic(P.radNet > 0 ? 'up' : 'down')}${Math.abs(P.radNet).toFixed(1)}/s`; // rising or fading
    const nextMut = MUT_AT[P.mutTier]; // next mutation threshold
    this.set('rad', Q.rad, P.rad > 1 || P.radNet >= 0.05 ? `${ic('rad')} ${Math.round(P.rad)}${nextMut ? '/' + nextMut : ''}${rr}` : '', 'innerHTML');
    const st = []; if (g.vehicle) st.push(`${ic('car')} ${Math.round(g.vehicle.hp / g.vehicle.def.hp * 100)}% · ${ic('pump')} ${Math.round(g.vehicle.fuel)}`); if (P.frenzyStacks) st.push(`FRENZY x${P.frenzyStacks}`); if (P.healHot > 0) st.push('HEALING');
    this.set('st', Q.st, st.join(' · '), 'innerHTML');
    // dosimeter: log-scale exposure rate, a spring needle kicked by the Geiger clicks
    const target = Math.min(1, Math.log10(1 + Math.max(0, P.radRate) * 2) / Math.log10(61));
    this.doseV += ((target - this.dose) * 40 - this.doseV * 7) * Math.min(dt, 0.05);
    if (calm) { this.doseV = 0; this.dose += (target - this.dose) * Math.min(1, dt * 4); } else this.dose += this.doseV * Math.min(dt, 0.05);
    this.dose = Math.max(-0.02, Math.min(1.04, this.dose));
    this.set('dose', Q.needle.style, `rotate(${(DOSE.a0 + (DOSE.a1 - DOSE.a0) * this.dose).toFixed(3)}rad)`, 'transform');
    // XP
    this.set('xp', Q.xp.style, `scaleX(${Math.min(1, P.xp / xpForLevel(P.level)).toFixed(3)})`, 'transform');
    this.set('lvl', Q.lvl, String(P.level));
    this.set('bag', Q.bag, g.inventory?.fresh ? 'btn bagbtn hud-interactive fresh' : 'btn bagbtn hud-interactive', 'className');
    // weapon panel: active set (one row per hand) + the standby set
    const melee = P.mode === 'melee', act = melee ? [2, 3] : [0, 1], other = melee ? [0, 1] : [2, 3];
    const hands = act.filter((i) => P.weapons[i]);
    this.set('wm', Q.wmode, melee ? 'Melee' : (P.dualR ? 'Dual wield' : 'Ranged'));
    for (let k = 0; k < 2; k++) {
      const R = Q.rows[k], i = hands[k];
      this.set('wd' + k, R.row.style, k === 0 || i !== undefined ? '' : 'none', 'display');
      const it = i !== undefined ? P.weapons[i] : null, w = it ? P.wr[i] : P.fistsR, gun = !!it && !w.melee;
      this.set('wn' + k, R.name, w.name);
      this.set('wc' + k, R.name.style, it ? RARITY[it.rarity].color : '#b8b4a8', 'color');
      this.set('wa' + k, R.ammo, gun ? `${it.magAmmo}/${P.ammo[w.ammo]}` : '');
      this.set('wai' + k, R.ammoic, gun ? AMMO[w.ammo].icon : '', 'innerHTML'); // apart from the count: only changes with the weapon
      this.set('wpd' + k, R.pips.style, gun ? '' : 'none', 'display');
      if (gun) {
        const n = w.mag <= 40 ? w.mag : 20;
        this.set('wpn' + k, R.pips.style, String(n), '--n');
        this.set('wpf' + k, R.pipf.style, `inset(0 ${(100 - Math.min(1, it.magAmmo / w.mag) * 100).toFixed(1)}% 0 0)`, 'clipPath');
      }
      this.set('wr' + k, R.rl.style, `scaleX(${it && it.reloadT > 0 ? (1 - it.reloadT / w.reload).toFixed(3) : 0})`, 'transform');
    }
    const stand = other.filter((i) => P.weapons[i]).map((i) => P.weapons[i].name);
    this.set('wx', Q.wnext, stand.length ? ic(melee ? 'gun' : 'swords') + ' ' + stand.join(' + ') : '', 'innerHTML');
    // buttons
    this.set('med', Q.medc, String(P.meds));
    this.set('radxe', Q.radx, P.antirad > 0 && P.rad >= 1 ? 'btn act radx hud-interactive' : 'btn act radx hud-interactive empty', 'className'); // always there, dimmed when it can't help
    this.set('radx', Q.radxc, String(P.antirad));
    this.set('nade', Q.nadec, String(P.grenades));
    this.set('nadecd', Q.nadecd.style, `scaleY(${P.grenades < P.grenadeMax ? Math.min(1, Math.max(0, P.grenadeT) / 9).toFixed(3) : 0})`, 'transform');
    this.set('dash', Q.dashc, P.dashMax > 1 ? String(P.dashCharges) : '');
    this.set('dashcd', Q.dashcd.style, `scaleY(${P.dashCharges < P.dashMax ? Math.min(1, Math.max(0, P.dashCd) / 2.4).toFixed(3) : 0})`, 'transform');
    this.set('dashe', Q.dash, P.dashCharges <= 0 ? 'btn act dash hud-interactive empty' : 'btn act dash hud-interactive', 'className');
    // effects
    const pulse = low ? (calm ? 0.3 : 0.25 + 0.15 * Math.sin(performance.now() / 200)) : 0;
    this.set('hurt', Q.hurt.style, (P.hurtFlash * 0.8 + pulse).toFixed(2), 'opacity');
    this.set('radfx', Q.radfx.style, Math.min(0.6, P.radRate / 8 + P.rad / 2500).toFixed(2), 'opacity');
    this.set('cracks', Q.cracks.style, Math.max(0, Math.min(1, (0.4 - P.hp / P.maxHp) / 0.25)).toFixed(2), 'opacity');
    // location
    const gen = g.world.gen, b = gen.biome(P.x, P.z);
    this.set('bn', Q.bn, g.inDungeon ? g.dungeon.name : BIOMES[b].name);
    const G = g.goal || { x: gen.epicenter.x, z: gen.epicenter.z, icon: 'rad' }, here = g.inDungeon ? g.dungeon.E : P, de = Math.hypot(G.x - here.x, G.z - here.z);
    this.set('ed', Q.ed, `<span>Lv ${gen.areaLevel(P.x, P.z)} · ${g.env.clockStr()}</span><br>` + (g.won ? `${ic('rad')} ${fmtDist(Math.hypot(here.x, here.z))} home` : `${ic(G.icon)} ${fmtDist(de)}`), 'innerHTML');
    // boss bar
    const boss = g.activeBoss || g.objectiveBar; // objectiveBar: e.g. the evac countdown
    this.set('bossv', Q.boss, boss ? 'bossbar' : 'bossbar hidden', 'className');
    if (this.cache.bossh !== !!boss) { this.cache.bossh = !!boss; this.el.classList.toggle('boss', !!boss); }
    if (boss) { this.set('bossn', Q.bossn, boss.name + (boss.phaseName ? ' — ' + boss.phaseName : '')); this.set('bossf', Q.bossf.style, `scaleX(${Math.max(0, boss.hp / boss.maxHp).toFixed(3)})`, 'transform'); }
    // interact prompt
    const ia = g.interactable;
    const ib = Q.ia;
    this.set('iav', ib, ia ? 'interact hud-interactive' : 'interact hidden hud-interactive', 'className');
    if (ia) this.set('ia', ib, ia.label);
    this.mapT -= dt;
    if (this.mapT <= 0) { this.mapT = 0.1; this.drawMinimap(); }
  }

  // Radar ground: MAP_N x MAP_N cells of MAP_C metres anchored to the world. Moving shifts the image and only the
  // cells that came into view are computed (biome + road + pool noise), at most 160 per redraw, nearest rows first.
  mapCells(gen, uP, vP) {
    const N = MAP_N, gu = Math.floor(uP / MAP_C) - (N >> 1), gv = Math.floor(vP / MAP_C) - (N >> 1);
    let M = this.map;
    if (!M || M.gen !== gen) { const img = M?.img || new ImageData(N, N); M = this.map = { gen, gu, gv, img, px: new Uint32Array(img.data.buffer), tmp: M?.tmp || new Uint32Array(N * N), todo: N * N }; M.px.fill(0); }
    let dirty = false;
    const du = gu - M.gu, dv = gv - M.gv;
    if (du || dv) {
      M.tmp.set(M.px); M.px.fill(0); M.todo = 0; dirty = true;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = i + du, b = j + dv, c = a >= 0 && b >= 0 && a < N && b < N ? M.tmp[b * N + a] : 0; if (c) M.px[j * N + i] = c; else M.todo++; }
      M.gu = gu; M.gv = gv;
    }
    let budget = 160;
    if (M.todo > 0) dirty = true;
    for (let r = 0; r < N && M.todo > 0 && budget > 0; r++) {
      const j = (N >> 1) + (r & 1 ? -((r + 1) >> 1) : r >> 1); if (j < 0 || j >= N) continue; // rows from the middle outward
      for (let i = 0; i < N && budget > 0; i++) {
        const k = j * N + i; if (M.px[k]) continue;
        const u = (gu + i + 0.5) * MAP_C, v = (gv + j + 0.5) * MAP_C, wx = (u + v) * Math.SQRT1_2, wz = (v - u) * Math.SQRT1_2;
        const bid = gen.biome(wx, wz);
        const col = gen.pool(wx, wz, bid) > 0.5 ? 0x6aa030 : gen.road(wx, wz, bid) > 0.5 ? 0x2a2a2a : BIOMES[bid].ground[0];
        M.px[k] = 0xff000000 | (((col & 255) * 0.75) << 16) | ((((col >> 8) & 255) * 0.75) << 8) | (((col >> 16) & 255) * 0.75); // ABGR
        M.todo--; budget--;
      }
    }
    if (dirty) this.mapCache.getContext('2d').putImageData(M.img, 0, 0);
  }

  drawMinimap() {
    const g = this.g, P = g.player, ctx = this.mctx, S = 200, R = 70; // meters radius shown
    const gen = g.world.gen;
    const uP = (P.x - P.z) * Math.SQRT1_2, vP = (P.x + P.z) * Math.SQRT1_2; // map axes: rotated 45° so screen-up matches the camera's up
    this.mapCells(gen, uP, vP);
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); ctx.clip();
    const toMap = (wx, wz) => { const dx = wx - P.x, dz = wz - P.z; const u = (dx - dz) * Math.SQRT1_2, v = (dx + dz) * Math.SQRT1_2; return [S / 2 + (u / R) * (S / 2), S / 2 + (v / R) * (S / 2)]; };
    ctx.imageSmoothingEnabled = true;
    const px = S / 2 / R, M = this.map;
    ctx.drawImage(this.mapCache, S / 2 + (M.gu * MAP_C - uP) * px, S / 2 + (M.gv * MAP_C - vP) * px, MAP_N * MAP_C * px, MAP_N * MAP_C * px);
    // fog-of-war vignette
    const grd = ctx.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S / 2);
    grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,0.55)'); ctx.fillStyle = grd; ctx.fillRect(0, 0, S, S);
    // radar range rings + crosshair
    ctx.strokeStyle = 'rgba(154,255,64,0.17)'; ctx.lineWidth = 1.5; ctx.beginPath();
    ctx.arc(S / 2, S / 2, S / 6, 0, Math.PI * 2); ctx.moveTo(S / 2 + S / 3, S / 2); ctx.arc(S / 2, S / 2, S / 3, 0, Math.PI * 2);
    ctx.moveTo(S / 2, 0); ctx.lineTo(S / 2, S); ctx.moveTo(0, S / 2); ctx.lineTo(S, S / 2); ctx.stroke();
    // POIs
    for (const m of g.mapMarkers()) {
      const [mx, my] = toMap(m.x, m.z);
      const cx = Math.max(10, Math.min(S - 10, mx)), cy = Math.max(10, Math.min(S - 10, my));
      drawIcon(ctx, m.icon, cx, cy, m.size || 17, m.color, 1);
    }
    // enemies
    for (const e of g.enemies.list) {
      if (!e.alive || e.hidden) continue;
      const [ex, ey] = toMap(e.x, e.z);
      ctx.fillStyle = e.boss ? '#ff3030' : e.elite ? '#ffb030' : '#d05040';
      ctx.fillRect(ex - (e.boss ? 4 : 2), ey - (e.boss ? 4 : 2), e.boss ? 8 : 4, e.boss ? 8 : 4);
    }
    ctx.restore();
    // epicenter arrow on the rim
    if (!g.won && !g.inDungeon) {
      const G = g.goal || gen.epicenter, [ex, ey] = toMap(G.x, G.z);
      const a = Math.atan2(ey - S / 2, ex - S / 2), inside = Math.hypot(ex - S / 2, ey - S / 2) < S / 2 - 10;
      ctx.save(); ctx.translate(inside ? ex : S / 2 + Math.cos(a) * (S / 2 - 12), inside ? ey : S / 2 + Math.sin(a) * (S / 2 - 12)); ctx.rotate(a);
      ctx.fillStyle = g.goal?.color || '#9aff40'; ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-7, -9); ctx.lineTo(-7, 9); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    // player
    ctx.fillStyle = '#ffe080'; ctx.beginPath(); ctx.arc(S / 2, S / 2, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); ctx.stroke();
  }
}
