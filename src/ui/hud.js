// DOM HUD: bars, buttons, weapon panel, minimap, boss bar, toasts.
import { BIOMES } from '../world/biomes.js';
import { AMMO } from '../game/weapons.js';
import { RARITY } from '../game/loot.js';
import { xpForLevel } from '../game/player.js';
import { fmtDist, fmtTime } from '../core/math.js';

const $ = (sel, root = document) => root.querySelector(sel);

export class HUD {
  constructor(game, root) {
    this.g = game;
    root.insertAdjacentHTML('beforeend', `
<div id="hud" class="hidden">
  <div class="xpbar"><div class="xpfill"></div></div>
  <div class="topleft">
    <div class="lvl hud-interactive" id="btnInv"><span id="lvlNum">1</span></div>
    <div class="bars">
      <div class="hpbar"><div class="hpfill"></div><div class="radfill"></div><div class="hptext"></div></div>
      <div class="subline"><span id="radTxt" class="rad"></span><span id="statusTxt"></span></div>
    </div>
  </div>
  <div class="topright">
    <canvas id="minimap" width="200" height="200"></canvas>
    <div class="maplabel"><div id="biomeName"></div><div id="epiDist"></div></div>
  </div>
  <button class="btn pause hud-interactive" id="btnPause" aria-label="Pause">❚❚</button>
  <div class="bossbar hidden"><div class="bossname"></div><div class="bosstrack"><div class="bossfill"></div></div></div>
  <div class="toasts"></div>
  <div class="weaponpanel hud-interactive" id="btnSwap">
    <div class="wmode"></div>
    <div class="whand" id="wh0"><div class="wname"></div><div class="wammo"></div><div class="wreload"><div></div></div></div>
    <div class="whand" id="wh1"><div class="wname"></div><div class="wammo"></div><div class="wreload"><div></div></div></div>
    <div class="wnext"></div>
  </div>
  <div class="actions">
    <button class="btn act med hud-interactive" id="btnMed"><span class="ico">✚</span><span class="cnt"></span></button>
    <button class="btn act nade hud-interactive" id="btnNade"><span class="ico">✹</span><span class="cnt"></span><div class="cd"></div></button>
    <button class="btn act dash hud-interactive" id="btnDash"><span class="ico">»</span><span class="cnt"></span><div class="cd"></div></button>
  </div>
  <div class="vignette"></div><div class="hurt"></div><div class="radfx"></div>
  <div class="interact hidden hud-interactive" id="btnInteract"></div>
</div>`);
    this.el = $('#hud');
    const tap = (id, fn) => { const b = $(id); b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.g.audio.init(); fn(); }); };
    tap('#btnDash', () => game.input.press('dash'));
    tap('#btnNade', () => game.input.press('grenade'));
    tap('#btnMed', () => game.input.press('medkit'));
    tap('#btnSwap', () => game.input.press('inventory'));
    tap('#btnPause', () => game.input.press('pause'));
    tap('#btnInv', () => game.input.press('inventory'));
    tap('#btnInteract', () => game.input.press('interact'));
    this.mm = $('#minimap'); this.mctx = this.mm.getContext('2d');
    this.mapCache = document.createElement('canvas'); this.mapCache.width = this.mapCache.height = 48;
    this.mapT = 0; this.mapCx = 1e9; this.mapCz = 1e9;
    this.cache = {};
  }
  show(v) { this.el.classList.toggle('hidden', !v); }

  set(key, el, val, prop = 'textContent') { if (this.cache[key] !== val) { this.cache[key] = val; el[prop] = val; } }

  toast(text, color = '#e8e0d0', dur = 3) {
    const t = document.createElement('div'); t.className = 'toast'; t.style.color = color; t.textContent = text;
    $('.toasts', this.el).appendChild(t);
    setTimeout(() => t.classList.add('out'), dur * 1000); setTimeout(() => t.remove(), dur * 1000 + 600);
    const all = $('.toasts', this.el).children; if (all.length > 4) all[0].remove();
    return t;
  }

  update(dt) {
    const g = this.g, P = g.player, el = this.el;
    // HP / rad
    const max = P.maxHp, base = P.baseMaxHp;
    $('.hpfill', el).style.width = (P.hp / base * 100).toFixed(1) + '%';
    $('.radfill', el).style.width = ((base - max) / base * 100).toFixed(1) + '%';
    this.set('hpt', $('.hptext', el), `${Math.ceil(P.hp)} / ${max}`);
    const rr = Math.max(0, P.radRate - 0.35);
    this.set('rad', $('#radTxt', el), P.rad > 1 || rr > 0.05 ? `☢ ${Math.round(P.rad)}${rr > 0.05 ? ' ▲' + rr.toFixed(1) + '/s' : ''}` : '');
    const st = []; if (g.vehicle) st.push(`⛟ ${Math.round(g.vehicle.hp / g.vehicle.def.hp * 100)}% · ⛽ ${Math.round(g.vehicle.fuel)}`); if (P.frenzyStacks) st.push(`FRENZY x${P.frenzyStacks}`); if (P.healHot > 0) st.push('HEALING');
    this.set('st', $('#statusTxt', el), st.join(' · '));
    // XP
    $('.xpfill', el).style.width = (P.xp / xpForLevel(P.level) * 100).toFixed(1) + '%';
    this.set('lvl', $('#lvlNum', el), String(P.level));
    // weapon panel: active set (one row per hand) + the standby set
    const melee = P.mode === 'melee', act = melee ? [2, 3] : [0, 1], other = melee ? [0, 1] : [2, 3];
    const hands = act.filter((i) => P.weapons[i]);
    this.set('wm', $('.wmode', el), melee ? '⚔ MELEE' : (P.dualR ? '⌐⌐ DUAL' : '⌐ RANGED'));
    for (let k = 0; k < 2; k++) {
      const row = $('#wh' + k, el), i = hands[k];
      row.style.display = k === 0 || i !== undefined ? '' : 'none';
      const it = i !== undefined ? P.weapons[i] : null, w = it ? P.wr[i] : P.fistsR;
      this.set('wn' + k, $('.wname', row), w.name);
      $('.wname', row).style.color = it ? RARITY[it.rarity].color : '#b8b4a8';
      this.set('wa' + k, $('.wammo', row), it && !w.melee ? `${it.magAmmo} / ${P.ammo[w.ammo]} ${AMMO[w.ammo].icon}` : '');
      $('.wreload div', row).style.width = (it && it.reloadT > 0 ? (1 - it.reloadT / w.reload) * 100 : 0) + '%';
    }
    const stand = other.filter((i) => P.weapons[i]).map((i) => P.weapons[i].name);
    this.set('wx', $('.wnext', el), stand.length ? (melee ? '⌐ ' : '⚔ ') + stand.join(' + ') : '');
    // buttons
    this.set('med', $('#btnMed .cnt', el), String(P.meds));
    this.set('nade', $('#btnNade .cnt', el), String(P.grenades));
    $('#btnNade .cd', el).style.height = P.grenades < P.grenadeMax ? (Math.max(0, P.grenadeT) / 9 * 100) + '%' : '0%';
    this.set('dash', $('#btnDash .cnt', el), P.dashMax > 1 ? String(P.dashCharges) : '');
    $('#btnDash .cd', el).style.height = P.dashCharges < P.dashMax ? (Math.max(0, P.dashCd) / 2.4 * 100) + '%' : '0%';
    $('#btnDash', el).classList.toggle('empty', P.dashCharges <= 0);
    // effects
    $('.hurt', el).style.opacity = (P.hurtFlash * 0.8 + (P.hp / P.maxHp < 0.25 ? 0.25 + 0.15 * Math.sin(performance.now() / 200) : 0)).toFixed(2);
    $('.radfx', el).style.opacity = Math.min(0.6, P.radRate / 8 + P.rad / 2500).toFixed(2);
    // location
    const gen = g.world.gen, b = gen.biome(P.x, P.z);
    this.set('bn', $('#biomeName', el), `${g.inDungeon ? g.dungeon.name : BIOMES[b].name} · Lv ${gen.areaLevel(P.x, P.z)} · ${g.env.clockStr()}`);
    const de = gen.distToEpicenter(P.x, P.z);
    this.set('ed', $('#epiDist', el), g.won ? `☢ ${fmtDist(Math.hypot(P.x, P.z))} from home` : `☢ Epicenter ${fmtDist(de)}`);
    // boss bar
    const boss = g.activeBoss;
    const bb = $('.bossbar', el);
    bb.classList.toggle('hidden', !boss);
    if (boss) { this.set('bossn', $('.bossname', el), boss.name + (boss.phaseName ? ' — ' + boss.phaseName : '')); $('.bossfill', el).style.width = Math.max(0, boss.hp / boss.maxHp * 100) + '%'; }
    // interact prompt
    const ia = g.interactable;
    const ib = $('#btnInteract', el);
    ib.classList.toggle('hidden', !ia);
    if (ia) this.set('ia', ib, ia.label);
    this.mapT -= dt;
    if (this.mapT <= 0) { this.mapT = 0.1; this.drawMinimap(); }
  }

  drawMinimap() {
    const g = this.g, P = g.player, ctx = this.mctx, S = 200, R = 70; // meters radius shown
    const gen = g.world.gen;
    // rebuild biome cache when moved
    if (Math.hypot(P.x - this.mapCx, P.z - this.mapCz) > 8) {
      this.mapCx = P.x; this.mapCz = P.z;
      const mc = this.mapCache.getContext('2d'), N = 48, img = mc.createImageData(N, N);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        // map is rotated 45° so screen-up matches the isometric camera's up
        const u = (i / (N - 1) - 0.5) * 2 * R, v = (j / (N - 1) - 0.5) * 2 * R;
        const wx = P.x + (u + v) * Math.SQRT1_2, wz = P.z + (v - u) * Math.SQRT1_2;
        const bid = gen.biome(wx, wz), B = BIOMES[bid];
        let col = B.ground[0];
        const rd = gen.road(wx, wz, bid); if (rd > 0.5) col = 0x2a2a2a;
        if (gen.pool(wx, wz, bid) > 0.5) col = 0x6aa030;
        const k = (j * N + i) * 4;
        img.data[k] = ((col >> 16) & 255) * 0.75; img.data[k + 1] = ((col >> 8) & 255) * 0.75; img.data[k + 2] = (col & 255) * 0.75; img.data[k + 3] = 255;
      }
      mc.putImageData(img, 0, 0);
    }
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); ctx.clip();
    // offset cache by movement since rebuild
    const toMap = (wx, wz) => { const dx = wx - P.x, dz = wz - P.z; const u = (dx - dz) * Math.SQRT1_2, v = (dx + dz) * Math.SQRT1_2; return [S / 2 + (u / R) * (S / 2), S / 2 + (v / R) * (S / 2)]; };
    const [ox, oy] = toMap(this.mapCx, this.mapCz);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.mapCache, ox - S / 2, oy - S / 2, S, S);
    // fog-of-war vignette
    const grd = ctx.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S / 2);
    grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,0.55)'); ctx.fillStyle = grd; ctx.fillRect(0, 0, S, S);
    // POIs
    for (const m of g.mapMarkers()) {
      const [mx, my] = toMap(m.x, m.z);
      const cx = Math.max(10, Math.min(S - 10, mx)), cy = Math.max(10, Math.min(S - 10, my));
      ctx.fillStyle = m.color; ctx.font = '700 18px ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(m.icon, cx, cy);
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
    if (!g.won) {
      const [ex, ey] = toMap(gen.epicenter.x, gen.epicenter.z);
      const a = Math.atan2(ey - S / 2, ex - S / 2), inside = Math.hypot(ex - S / 2, ey - S / 2) < S / 2 - 10;
      ctx.save(); ctx.translate(inside ? ex : S / 2 + Math.cos(a) * (S / 2 - 12), inside ? ey : S / 2 + Math.sin(a) * (S / 2 - 12)); ctx.rotate(a);
      ctx.fillStyle = '#9aff40'; ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-7, -9); ctx.lineTo(-7, 9); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    // player
    ctx.fillStyle = '#ffe080'; ctx.beginPath(); ctx.arc(S / 2, S / 2, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,224,128,0.6)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2); ctx.stroke();
  }
}
