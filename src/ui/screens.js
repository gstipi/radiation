// Full-screen panels: title, difficulty, level-up, pause, settings, death, victory, hall of the dead.
import { DIFFICULTY } from '../game/enemyTypes.js';
import { fmtDist, fmtTime } from '../core/math.js';
import { termBar } from '../game/inventory.js';
import { Meta, UPGRADES, BRANCHES } from '../game/meta.js';
import { CONDITIONS, condMult, condNames, decodeSeed, daily, Daily, shareText } from '../game/conditions.js';
import { KITS } from '../core/save.js';
import { MUT_BY_ID } from '../game/mutations.js';
import { ENDINGS } from '../game/endings.js';
import { TOPICS, TOPIC_EXTRA, TOUCH } from './guide.js';
import { ic, iconize, pips } from './glyphs.js';
import { makeBackup, readBackup, restoreBackup } from '../core/backup.js';

// radiation trefoil for the title logo (an SVG, so it never turns into a colour emoji)
const TREFOIL = `<svg class="trefoil" viewBox="-50 -50 100 100" aria-hidden="true"><circle r="48" fill="#e0b040" stroke="#1a1408" stroke-width="4"/>${[60, 180, 300].map((a) => `<path d="M0 0 L${(40 * Math.sin((a - 30) * Math.PI / 180)).toFixed(1)} ${(-40 * Math.cos((a - 30) * Math.PI / 180)).toFixed(1)} A40 40 0 0 1 ${(40 * Math.sin((a + 30) * Math.PI / 180)).toFixed(1)} ${(-40 * Math.cos((a + 30) * Math.PI / 180)).toFixed(1)} Z" fill="#1a1408"/>`).join('')}<circle r="13" fill="#e0b040"/><circle r="8" fill="#1a1408"/></svg>`;

// isotope icon (an SVG atom, so phones don't swap in a colour emoji)
export const ISO = '<svg class="isoic" viewBox="-12 -12 24 24" aria-label="isotopes"><circle r="2.8" fill="currentColor"/>' + [0, 60, 120].map((a) => `<ellipse rx="10" ry="3.7" transform="rotate(${a})" fill="none" stroke="currentColor" stroke-width="1.6"/>`).join('') + '</svg>';

export class Screens {
  constructor(game, root) {
    this.g = game; this.root = document.createElement('div'); this.root.id = 'screens'; root.appendChild(this.root);
    this.cur = null;
  }
  show(id, html, cls = '') {
    this.root.innerHTML = `<div class="screen ${cls}" id="scr-${id}">${html}</div>`;
    this.cur = id;
    this.root.classList.add('on');
    return this.root.firstChild;
  }
  // keyboard in menus: Escape/P go back or close, I/Tab close the inventory. Returns true when used.
  menuKey(code) {
    if (!this.cur) return false;
    const inv = this.cur === 'inventory';
    if (!(code === 'Escape' || (code === 'KeyP' && this.cur === 'pause') || (inv && (code === 'KeyI' || code === 'Tab')))) return false;
    const b = this.root.querySelector('[data-act=close], [data-a=resume], [data-a=back], [data-a=done]');
    if (b) b.click();
    return !!b;
  }
  hide() { this.root.innerHTML = ''; this.cur = null; this.root.classList.remove('on'); }
  on(sel, fn) { this.root.querySelectorAll(sel).forEach((b) => b.addEventListener('click', (e) => { this.g.audio.init(); this.g.audio.play('ui'); fn(e, b); })); }

  title() {
    const g = this.g, save = g.save.hasRun();
    this.show('title', `
      <div class="title"><div class="logo">${TREFOIL}<h1>RADIATION</h1></div><div class="tag">the wasteland remembers</div></div>
      <div class="menu">
        ${save ? '<button class="btn big" data-a="continue">Continue run</button>' : ''}
        <button class="btn big" data-a="new">New run</button>
        <button class="btn dailybtn" data-a="daily">Daily expedition <span>#${daily().num}${Daily.get(daily().key).best ? ' · best ' + Daily.get(daily().key).best : ''}</span></button>
        <button class="btn shelterbtn" data-a="shelter">Shelter <span>${ISO} ${Meta.load().iso}</span></button>
        <button class="btn" data-a="hall">Hall of the Dead</button>
        <div class="pair"><button class="btn" data-a="guide">Field guide</button><button class="btn" data-a="settings">Settings</button></div>
      </div>
      <div class="foot">${TOUCH ? 'Move with the left thumb' : 'Move with WASD'} · Aim and fire are automatic · Find the Epicenter</div>`, 'center');
    this.on('[data-a=guide]', () => this.guide(() => this.title()));
    this.on('[data-a=new]', () => this.difficulty());
    this.on('[data-a=continue]', () => g.continueRun());
    this.on('[data-a=hall]', () => this.hall());
    this.on('[data-a=shelter]', () => this.shelter());
    this.on('[data-a=daily]', () => this.daily());
    this.on('[data-a=settings]', () => this.settings(() => this.title()));
  }

  // run setup: difficulty plates and personnel-file kit dossiers
  difficulty() {
    const g = this.g, kits = g.unlocks.kits();
    const skulls = { survivor: 1, wastelander: 2, hardcore: 3, nightmare: 4 }, open = (id) => g.unlocks.diff(id);
    const st = this.setup || (this.setup = { conds: [], seed: null, code: '' });
    const kitIcons = (k) => (Array.isArray(k.weapons) ? k.weapons : [null, null]).map((b) => {
      const c = b && g.icons.cls({ kind: 'weapon', base: b });
      return c ? `<i class="ic ${c}"></i>` : '<i class="ic unknown">?</i>';
    }).join('');
    this.show('diff', `
      <h2>Choose your fate</h2>
      <div class="modesel">
        <button class="card mode" data-m="full"><b>Full run</b><span>2.8 km to the Epicenter · 1–2 h</span></button>
        <button class="card mode" data-m="expedition"><b>Expedition</b><span>900 m · 20–30 min · faster danger · half isotopes</span></button>
      </div>
      <div class="diffsel">${Object.entries(DIFFICULTY).map(([id, d]) => `<button class="card diff ${open(id) ? '' : 'locked'}" data-d="${id}" ${open(id) ? '' : 'disabled'}><b>${d.name}</b><span class="skulls">${ic('skull').repeat(skulls[id] || 2)}</span><span>${open(id) ? `${d.desc} ${d.iso === 1 ? '' : `Isotopes ×${d.iso}.`}` : `Locked: ${d.unlock.toLowerCase()}`}</span></button>`).join('')}</div>
      <h3>Personnel file · starting kit</h3>
      <div class="dossiers">${kits.map((k, i) => `<button class="card kit dossier ${k.locked ? 'locked' : ''}" data-k="${k.id}" ${k.locked ? 'disabled' : ''} style="--rot:${((i * 37) % 5 - 2) * 0.6}deg">
        <span class="ftab">FILE ${String(i + 1).padStart(2, '0')}</span><span class="clip"></span>
        <b>${k.name}</b><span class="loadout">${kitIcons(k)}</span><span class="desc">${k.locked ? k.unlock : k.desc}</span>
        ${k.locked ? '<span class="stamp lock">LOCKED</span>' : '<span class="stamp ok">ASSIGNED</span>'}</button>`).join('')}</div>
      <div class="menu row setupbar"><button class="btn" data-a="back">Back</button><button class="btn condbtn" data-a="conds">Options${st.conds.length || st.seed != null || (st.ending && st.ending !== 'epicenter') ? ` <span>${st.ending && st.ending !== 'epicenter' ? ic(ENDINGS[st.ending].icon) + ' ' : ''}×${condMult(st.conds).toFixed(2)}${st.seed != null ? ' · seed' : ''}</span>` : ''}</button><button class="btn big go" data-a="go">Explore</button></div>`, 'center');
    let diff = st.diff || g.settings.lastDiff || 'wastelander', kit = st.kit || g.settings.lastKit || 'scav', mode = st.mode || g.settings.lastMode || 'full';
    if (!kits.find((k) => k.id === kit && !k.locked)) kit = 'scav';
    if (!DIFFICULTY[diff] || !open(diff)) diff = 'wastelander';
    const sync = () => { this.root.querySelectorAll('[data-m]').forEach((b) => b.classList.toggle('sel', b.dataset.m === mode)); this.root.querySelectorAll('[data-d]').forEach((b) => b.classList.toggle('sel', b.dataset.d === diff)); this.root.querySelectorAll('[data-k]').forEach((b) => b.classList.toggle('sel', b.dataset.k === kit)); };
    sync();
    this.on('[data-m]', (e, b) => { mode = b.dataset.m; if (st.seed != null) { st.seed = null; st.code = ''; } sync(); });
    this.on('[data-d]', (e, b) => { diff = b.dataset.d; sync(); });
    this.on('[data-k]', (e, b) => { kit = b.dataset.k; sync(); });
    this.on('[data-a=conds]', () => { Object.assign(st, { diff, kit, mode }); this.conditions(); });
    this.on('[data-a=back]', () => { this.setup = null; this.title(); });
    this.on('[data-a=go]', () => { g.settings.lastDiff = diff; g.settings.lastKit = kit; g.settings.lastMode = mode; g.saveSettings(); const o = { conds: st.conds, seed: st.seed ?? undefined, ending: st.ending || 'epicenter' }; this.guardSave(() => { this.setup = null; g.newRun(diff, kit, mode, o); }, () => { Object.assign(st, { diff, kit, mode }); this.difficulty(); }); });
  }

  // run conditions (isotope multipliers) and an optional seed code, opened from run setup
  conditions() {
    const st = this.setup;
    this.show('conds', `
      <div class="hazard-head"><h2>Run options</h2></div>
      <h3 class="optsect">Objective</h3>
      <div class="endsel">${Object.entries(ENDINGS).map(([id, E]) => `<button class="card ending ${(st.ending || 'epicenter') === id ? 'sel' : ''}" data-e="${id}" style="--ec:${E.color}"><b>${ic(E.icon)} ${E.name}</b><span>${E.desc}</span></button>`).join('')}</div>
      <h3 class="optsect">Conditions</h3>
      <div class="isobank plate">${ISO} Isotopes <b>×${condMult(st.conds).toFixed(2)}</b> <small>· harder wastes, bigger payout</small></div>
      <div class="condlist">${CONDITIONS.map((c) => `<button class="cond plate ${st.conds.includes(c.id) ? 'on' : ''}" data-c="${c.id}"><span class="ctick"></span><span class="cinfo"><b>${c.name}</b><span>${c.desc}</span></span><span class="cbonus">+${Math.round(c.bonus * 100)}%</span></button>`).join('')}</div>
      <div class="seedrow plate"><label for="seedin">Seed code</label><input id="seedin" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="11" placeholder="XXX-XXX-XXX" value="${st.code}"><span class="seedhint">${st.seed != null ? 'Seed set: same world, mode and conditions as the code.' : 'Optional: play a world someone shared with you.'}</span></div>
      <div class="menu row setupbar"><button class="btn" data-a="clear">Clear</button><button class="btn big" data-a="done">Done</button></div>`, 'center dim');
    this.on('[data-e]', (e, b) => { st.ending = b.dataset.e; if (st.seed != null) { st.seed = null; st.code = ''; } this.conditions(); });
    this.on('[data-c]', (e, b) => { const id = b.dataset.c, i = st.conds.indexOf(id); if (i >= 0) st.conds.splice(i, 1); else st.conds.push(id); this.conditions(); });
    // decode while typing and update in place (re-rendering on blur would eat the tap on Done)
    const inp = this.root.querySelector('#seedin');
    const sync = () => {
      this.root.querySelectorAll('[data-c]').forEach((b) => b.classList.toggle('on', st.conds.includes(b.dataset.c)));
      this.root.querySelectorAll('[data-e]').forEach((b) => b.classList.toggle('sel', (st.ending || 'epicenter') === b.dataset.e));
      this.root.querySelector('.isobank b').textContent = '×' + condMult(st.conds).toFixed(2);
      this.root.querySelector('.seedhint').textContent = st.seed != null ? 'Seed set: same world, mode and conditions as the code.' : 'Optional: play a world someone shared with you.';
    };
    const apply = () => {
      const v = inp.value.trim(), d = decodeSeed(v);
      if (d) { st.seed = d.seed; st.mode = d.mode; st.conds = d.conds; st.ending = d.ending; st.code = v.toUpperCase(); }
      else if (st.seed != null) { st.seed = null; st.code = ''; }
      inp.classList.toggle('bad', !d && v.replace(/[^0-9a-z]/gi, '').length >= 9);
      sync();
    };
    inp.addEventListener('input', apply);
    this.on('[data-a=clear]', () => { st.conds = []; st.seed = null; st.code = ''; st.ending = 'epicenter'; this.conditions(); });
    this.on('[data-a=done]', () => { apply(); this.difficulty(); });
  }

  // share text through the phone's share sheet, or copy it
  share(text, btn) {
    const done = (msg) => { if (btn) { const t = btn.textContent; btn.textContent = msg; setTimeout(() => (btn.textContent = t), 1500); } };
    if (navigator.share) navigator.share({ text }).catch(() => {});
    else navigator.clipboard?.writeText(text).then(() => done('Copied'), () => done('Copy failed'));
  }

  // daily expedition briefing: same seed, kit and conditions for everyone today, no Shelter upgrades
  daily() {
    const g = this.g, D = daily(), e = Daily.get(D.key), kit = KITS.find((k) => k.id === D.kit);
    const icons = (Array.isArray(kit.weapons) ? kit.weapons : [null, null]).map((b) => { const c = b && g.icons.cls({ kind: 'weapon', base: b }); return c ? `<i class="ic ${c}"></i>` : '<i class="ic unknown">?</i>'; }).join('');
    const date = new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
    this.show('daily', `
      <div class="hazard-head"><h2>Daily expedition</h2></div>
      <div class="card dossier dbrief"><span class="ftab">ORDERS #${D.num}</span><span class="clip"></span>
        <b>${date} · Expedition</b><span class="desc">Everyone gets the same wasteland today. Shelter upgrades are off; isotopes pay as usual.</span>
        <span class="dkit"><span class="loadout">${icons}</span><span><b>${kit.name}</b><span class="desc">${kit.weapons === 'rare' ? 'A random rare gun and melee weapon' : kit.desc}</span></span></span>
        ${D.conds.map((id) => { const c = CONDITIONS.find((x) => x.id === id); return `<span class="dcond"><b>${c.name}</b> +${Math.round(c.bonus * 100)}%<br><span class="desc">${c.desc}</span></span>`; }).join('')}
        <span class="dbest">${e.attempts ? `Your best today: <b>${e.best}</b> · ${e.attempts} attempt${e.attempts > 1 ? 's' : ''}` : 'No attempt yet today'}</span>
        ${e.best ? '<span class="stamp ok" style="opacity:.85;transform:none">LOGGED</span>' : ''}
      </div>
      <div class="menu row setupbar"><button class="btn" data-a="back">Back</button>${e.best ? '<button class="btn" data-a="share">Share</button>' : ''}<button class="btn big" data-a="go">Explore</button></div>`, 'center dim');
    this.on('[data-a=back]', () => this.title());
    this.on('[data-a=share]', (ev, b) => this.share(shareText(D, Daily.get(D.key)), b));
    this.on('[data-a=go]', () => this.guardSave(() => g.newRun(D.diff, D.kit, D.mode, { seed: D.seed, conds: D.conds, daily: D.key }), () => this.daily()));
  }

  // starting a run replaces the saved one: ask first, and retire that survivor properly
  guardSave(start, back) {
    const g = this.g, s = g.savedRecord();
    if (!s) return start();
    const r = s.rec;
    this.show('replace', `
      <div class="hazard-head"><h2>Leave them behind?</h2></div>
      <div class="plate replace"><p>You have a run in progress. Starting a new one ends it.</p>
        <b>${r.name}</b><span>Level ${r.level} · ${fmtDist(r.maxDist)} · ${r.kills} kills · ${fmtTime(r.time)}</span><span>${r.daily ? 'Daily expedition' : r.mode === 'expedition' ? 'Expedition' : 'Full run'} · ${r.diffName}</span>
        <span class="rpay">${ISO} +${s.pay} isotopes go to the Shelter</span></div>
      <div class="menu"><button class="btn big" data-a="keep">Continue that run</button><button class="btn warn" data-a="start">End it and start new</button><button class="btn ghost" data-a="back">Back</button></div>`, 'center dim');
    this.on('[data-a=keep]', () => { this.setup = null; g.continueRun(); });
    this.on('[data-a=start]', () => { g.retireSaved(); start(); });
    this.on('[data-a=back]', () => back());
  }

  // seed code, conditions and the daily score on the death / victory screen
  runExtras(rec) {
    let h = this.mutTags(rec.muts);
    if (rec.contracts) h += `<div class="legline">${rec.contracts} contract${rec.contracts > 1 ? 's' : ''} completed</div>`;
    if (rec.nemesis) h += `<div class="nemline">${rec.nemesis.rank > 1 ? `<b>${rec.nemesis.name}</b> grows stronger (rank ${rec.nemesis.rank}). It will find you again.` : `<b>${rec.nemesis.name}</b> remembers you. It will hunt your next survivor.`}</div>`;
    if (rec.legacy) h += `<div class="legline">${rec.name || 'This survivor'} rests with their ${rec.legacy.name}. A later survivor may find the grave.</div>`;
    if (rec.conds?.length) h += `<div class="condtags">${rec.conds.map((id) => `<span>${CONDITIONS.find((c) => c.id === id)?.name}</span>`).join('')}</div>`;
    if (rec.daily) h += `<div class="dailyscore">Daily score <b>${rec.score}</b>${rec.newBest ? ' · new best!' : ` · best ${rec.best}`}</div>`;
    if (rec.code && !rec.daily) h += `<div class="seedline">Seed <b>${rec.code}</b> <button class="btn tiny" data-a="seed">Copy</button></div>`;
    return h;
  }
  bindExtras(rec) {
    this.on('[data-a=seed]', (e, b) => { navigator.clipboard?.writeText(rec.code).then(() => { b.textContent = 'Copied'; }, () => {}); });
    this.on('[data-a=sharedaily]', (e, b) => { const D = daily(new Date(rec.date)); this.share(shareText({ ...D, key: rec.daily }, Daily.get(rec.daily)), b); });
  }

  // mutation: a bio-scan terminal offers mutations (upside + drawback); resist to skip
  mutation(offers, rerolls, onPick, reroll) {
    const g = this.g, P = g.player;
    this.show('mut', `<div class="crt"></div><div class="manual">
      ${termBar('Bio-scan')}
      <h2 class="lvlup">&gt; Cellular mutation detected</h2>
      <div class="sub">Radiation ${Math.round(P.rad)} rads. Your body is changing. Accept one mutation:</div>
      <div class="cards perks">${offers.map((m, i) => `<button class="card perk mutcard" data-i="${i}"><div class="phead"><span class="psec">M-${String(i + 1).padStart(2, '0')}</span><b>${m.name}</b></div><span class="pdesc mup">${ic('up')} ${m.up}</span><span class="pdesc mdown">${ic('down')} ${m.down}</span></button>`).join('')}</div>
      <div class="btnrow">${rerolls > 0 ? `<button class="btn" data-a="reroll">Reroll (${rerolls})</button>` : ''}<button class="btn ghost" data-a="resist">Resist the change</button></div></div>`, 'center term mut');
    const cards = this.root.querySelectorAll('.perk');
    cards.forEach((c) => (c.disabled = true));
    setTimeout(() => cards.forEach((c) => (c.disabled = false)), 450);
    this.on('.perk', (e, b) => onPick(offers[+b.dataset.i]));
    this.on('[data-a=resist]', () => onPick(null));
    this.on('[data-a=reroll]', () => this.mutation(reroll(), rerolls - 1, onPick, reroll));
  }
  mutTags(ids) { return ids?.length ? `<div class="condtags muttags">${ids.map((id) => `<span>${MUT_BY_ID[id]?.name || id}</span>`).join('')}</div>` : ''; }

  // level-up: pick a training entry from the field manual (terminal)
  levelUp(perks, onPick) {
    const g = this.g, lvl = g.player.level - g.player.pendingLevels + 1;
    const SEC = { general: 1, gun: 2, sniper: 3, melee: 4, demo: 5, engineer: 6 };
    const page = (id) => { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 997; return String(h % 48 + 1).padStart(2, '0'); };
    this.show('level', `<div class="crt"></div><div class="manual">
      ${termBar('Field manual')}
      <h2 class="lvlup">&gt; ${lvl <= 1 ? 'Head start training' : `Level ${lvl} reached`}</h2>
      <div class="sub">Training available. Select one entry:</div>
      <div class="cards perks">${perks.map((p, i) => {
        const r = g.player.perks[p.id] || 0, tag = p.tags.find((t) => t !== 'general') || 'general';
        return `<button class="card perk" data-i="${i}"><div class="phead"><span class="psec">§${SEC[tag] || 1}.${page(p.id)}</span><b>${p.name}</b><div class="ptags">${p.tags.filter((t) => t !== 'general').map((t) => `<i class="t-${t}">${t}</i>`).join('')}</div></div><span class="pdesc">${p.desc}</span><div class="rank">RANK ${pips(r, r + 1 <= p.max ? 1 : 0, Math.max(0, p.max - r - 1))} <small>${r + 1}/${p.max}</small></div></button>`;
      }).join('')}</div></div>`, 'center term');
    // short delay prevents accidental taps from the joystick thumb
    const cards = this.root.querySelectorAll('.perk');
    cards.forEach((c) => (c.disabled = true));
    setTimeout(() => cards.forEach((c) => (c.disabled = false)), 450);
    this.on('.perk', (e, b) => onPick(perks[+b.dataset.i]));
  }

  pause() {
    const g = this.g;
    this.show('pause', `
      <div class="hazard-head"><h2>Paused</h2></div>
      <div class="plate runinfo">${g.runInfoHtml()}</div>
      ${g.conds && Object.keys(g.conds).length ? `<div class="condtags">${CONDITIONS.filter((c) => g.conds[c.id]).map((c) => `<span>${c.name}</span>`).join('')}</div>` : ''}
      ${this.mutTags(g.player.muts)}
      ${g.contracts?.active().length ? `<div class="plate jobs">${g.contracts.active().map((c) => `<div class="job"><b>${ic('diamond')} ${g.contracts.title(c)}</b><span>${g.contracts.status(c)}</span><button class="btn tiny ghost" data-ab="${c.id}">Abandon</button></div>`).join('')}</div>` : ''}
      <div class="menu">
        <button class="btn big" data-a="resume">Resume</button>
        <button class="btn" data-a="inv">Inventory</button>
        <div class="pair"><button class="btn" data-a="guide">Field guide</button><button class="btn" data-a="settings">Settings</button></div>
        <button class="btn warn" data-a="quit">Save & quit to title</button>
        ${g.won ? '<button class="btn ghost" data-a="retire">End run (you won)</button>' : '<button class="btn ghost" data-a="abandon">Abandon run</button>'}
      </div>`, 'center dim');
    this.on('[data-a=resume]', () => g.resume());
    this.on('[data-ab]', (e, b) => { g.contracts.abandon(+b.dataset.ab); this.pause(); });
    this.on('[data-a=inv]', () => g.openInventory());
    this.on('[data-a=settings]', () => this.settings(() => this.pause()));
    this.on('[data-a=quit]', () => g.quitToTitle());
    this.on('[data-a=retire]', () => g.endVictorious());
    this.on('[data-a=guide]', () => this.guide(() => this.pause()));
    this.on('[data-a=abandon]', (e, b) => { if (b.dataset.confirm) g.abandon(); else { b.dataset.confirm = 1; b.textContent = 'Tap again — this kills your survivor'; } });
  }

  settings(back) {
    const g = this.g, s = g.settings, sys = g.theme.systemReduce;
    const range = (k, label, min, max, step) => `<label><span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}" data-s="${k}" value="${s[k]}"></label>`;
    const sel = (k, label, opts) => `<label><span>${label}</span><select data-s="${k}">${opts.map(([v, n]) => `<option value="${v}" ${s[k] === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
    const chk = (k, label, on = s[k], dis = false) => `<label class="chk"><span>${label}</span><input type="checkbox" data-s="${k}" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}></label>`;
    this.show('settings', `
      <div class="hazard-head"><h2>Settings</h2></div>
      <div class="settings">
        <fieldset class="plate"><legend>Audio</legend>${range('sfxVol', 'Sound effects', 0, 1, 0.05)}${range('musicVol', 'Music', 0, 1, 0.05)}</fieldset>
        <fieldset class="plate"><legend>Display</legend>${range('zoom', 'Zoom', 0.7, 1.4, 0.05)}${sel('quality', 'Graphics', ['auto', 'low', 'medium', 'high'].map((q) => [q, q[0].toUpperCase() + q.slice(1)]))}${chk('fps', 'Show FPS')}</fieldset>
        <fieldset class="plate"><legend>Gameplay</legend>${sel('autoScrap', 'Auto-scrap junk', [['off', 'Off'], ['common', 'Commons'], ['uncommon', 'Up to uncommon'], ['rare', 'Up to rare']])}${chk('dmgNumbers', 'Damage numbers')}${chk('tips', 'Tips while playing')}<button class="btn small" data-a="again">Show all tips again</button></fieldset>
        <fieldset class="plate"><legend>Comfort</legend>${chk('shake', 'Screen shake')}${chk('reduceFx', 'Reduce screen effects' + (sys ? ' <em>(system)</em>' : ''), s.reduceFx || sys, sys)}</fieldset>
        <fieldset class="plate"><legend>Save data</legend><p>Your run, Shelter and Hall live in this browser only. Keep a backup, or move them to another device.</p>
          <div class="pair"><button class="btn small" data-a="backup">Back up</button><button class="btn small" data-a="restore" ${g.state === 'title' ? '' : 'disabled'}>Restore…</button></div>
          ${g.state === 'title' ? '' : '<p>Restore from the title screen.</p>'}<input type="file" id="bakfile" accept=".json,application/json,text/plain" hidden><p class="bakmsg" role="status"></p></fieldset>
      </div>
      <div class="menu"><button class="btn big" data-a="back">Back</button><button class="btn ghost" data-a="credits">Credits and licences</button></div>`, 'center dim');
    this.bindBackup();
    this.on('[data-a=again]', (e, b) => { g.guide.again(); b.textContent = 'Tips will show again'; const c = this.root.querySelector('[data-s=tips]'); if (c) c.checked = true; });
    this.on('[data-a=credits]', () => { g.saveSettings(); this.credits(() => this.settings(back)); });
    this.root.querySelectorAll('[data-s]').forEach((el) => el.addEventListener('input', () => {
      const k = el.dataset.s;
      s[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
      g.applySettings(k);
    }));
    this.on('[data-a=back]', () => { g.saveSettings(); back(); });
  }

  // ---------- save backup ----------
  bindBackup() {
    const g = this.g, msg = this.root.querySelector('.bakmsg'), say = (t) => { msg.textContent = t; }, file = this.root.querySelector('#bakfile');
    this.on('[data-a=backup]', async () => {
      g.saveSettings(); g.persist();
      const d = new Date(), name = `radiation-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
      const f = new File([makeBackup()], name, { type: 'application/json' });
      if (TOUCH && navigator.canShare?.({ files: [f] })) { // phones: the share sheet offers Files, mail, AirDrop...
        try { await navigator.share({ files: [f] }); say('Backup shared.'); return; } catch (err) { if (err.name === 'AbortError') return; }
      }
      const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      say(`Saved as ${name}.`);
    });
    this.on('[data-a=restore]', () => file.click());
    file.addEventListener('change', async () => {
      const f = file.files[0]; file.value = ''; if (!f) return;
      try { this.confirmRestore(readBackup(await f.text())); } catch (err) { say(err.message); }
    });
  }
  confirmRestore({ data, summary: s }) {
    const g = this.g, m = Meta.load(), now = [`${m.iso} isotopes`, `${Object.values(m.up).reduce((a, b) => a + b, 0)} upgrades`, `${g.save.hall().length} in the Hall`, g.save.hasRun() ? 'a run in progress' : 'no run in progress'];
    this.show('replace', `
      <div class="hazard-head"><h2>Restore backup?</h2></div>
      <div class="plate replace"><p>This replaces everything on this device.</p>
        <b>Backup${s.date ? ' of ' + s.date.toLocaleDateString() : ''}</b><span>${s.iso} isotopes · ${s.upgrades} upgrades · ${s.hall} in the Hall</span><span>${s.run ? `Run in progress, level ${s.run.level}` : 'No run in progress'}</span>
        <span>On this device now: ${now.join(' · ')}</span></div>
      <div class="menu"><button class="btn big" data-a="back">Keep what I have</button><button class="btn warn" data-a="do">Replace with the backup</button></div>`, 'center dim');
    this.on('[data-a=back]', () => this.settings(() => this.title()));
    this.on('[data-a=do]', () => {
      g.noSave = true; // nothing may write over the restored data before the reload
      if (restoreBackup(data)) { location.reload(); return; }
      g.noSave = false; this.settings(() => this.title()); this.root.querySelector('.bakmsg').textContent = 'This browser has no room for the backup. Nothing was changed.';
    });
  }
  badSave() {
    const g = this.g;
    this.show('replace', `
      <div class="hazard-head"><h2>This save won’t open</h2></div>
      <div class="plate replace"><p>The saved run is damaged or was made by another version of the game. Your Shelter and the Hall are fine.</p></div>
      <div class="menu"><button class="btn big" data-a="back">Back</button><button class="btn warn" data-a="del">Delete the saved run</button></div>`, 'center dim');
    this.on('[data-a=back]', () => this.title());
    this.on('[data-a=del]', () => { g.save.clearRun(); this.title(); });
  }

  // every tip as a reference, plus the controls
  guide(back) {
    const keys = [['WASD / arrows', 'Move'], ['Space', 'Dash'], ['Q', 'Grenade'], ['E', 'Medkit'], ['R', 'Rad-X'], ['F', 'Interact'], ['I / Tab', 'Inventory'], ['Esc / P', 'Pause, back']];
    this.show('guide', `
      <div class="hazard-head"><h2>Field guide</h2></div>
      <div class="guide">${[...TOPICS, ...TOPIC_EXTRA].map((t) => `<section class="plate"><h3>${t.name}</h3><p>${iconize(t.text())}</p></section>`).join('')}
        ${TOUCH ? '' : `<section class="plate"><h3>Keys</h3><dl>${keys.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></section>`}</div>
      <div class="menu setupbar"><button class="btn big" data-a="back">Back</button></div>`, 'center dim');
    this.on('[data-a=back]', () => back());
  }

  credits(back) {
    this.show('credits', `
      <div class="hazard-head"><h2>Credits</h2></div>
      <div class="guide">
        <section class="plate"><h3>RADIATION</h3><p>Free software under the GNU General Public License v3. Source code: <a href="https://github.com/gstipi/radiation" target="_blank" rel="noopener">github.com/gstipi/radiation</a></p></section>
        <section class="plate"><h3>Built with</h3><p>three.js, © 2010–2026 three.js authors, MIT licence.<br>simplex-noise, © 2018 Jonas Wagner, MIT licence.<br>Black Ops One by James Grieshaber and Eben Sorkin (Sorkin Type), SIL Open Font License 1.1.</p><p><a href="./licenses.txt" target="_blank" rel="noopener">Full licence texts</a></p></section>
      </div>
      <div class="menu setupbar"><button class="btn big" data-a="back">Back</button></div>`, 'center dim');
    this.on('[data-a=back]', () => back());
  }

  isoLine(rec) { return rec.iso != null ? `<div class="isoline">${ISO} +${rec.iso} isotopes recovered <em>· ${rec.isoBank} in the Shelter</em></div>` : ''; }

  // Shelter: spend isotopes on permanent upgrades (applied when the next run starts)
  shelter() {
    const g = this.g, m = Meta.load(), tab = this.shelterTab || 'vitals';
    const rows = UPGRADES.filter((u) => u.branch === tab).map((u) => {
      const r = Meta.rank(m, u.id), max = u.costs.length, cost = Meta.nextCost(m, u.id);
      return `<div class="upg plate"><div class="uinfo"><b>${u.name}</b><span class="upips">${pips(r, 0, max - r)}</span>
        <span class="unow">${r ? u.desc(r) : 'Not installed'}</span>${cost != null ? `<span class="unext">Next: ${u.desc(r + 1)}</span>` : ''}</div>
        ${cost != null ? `<button class="btn buy" data-u="${u.id}" ${m.iso < cost ? 'disabled' : ''}>${ISO} ${cost}</button>` : '<span class="umax">MAX</span>'}</div>`;
    }).join('');
    this.show('shelter', `
      <div class="hazard-head"><h2>Shelter</h2></div>
      <div class="isobank plate">${ISO} <b>${m.iso}</b> isotopes <small>· upgrades apply from your next run</small></div>
      <div class="btabs">${BRANCHES.map(([id, n]) => `<button class="btn ${id === tab ? 'on' : ''}" data-b="${id}">${n}</button>`).join('')}</div>
      <div class="upgs">${rows}</div>
      <div class="menu setupbar"><button class="btn big" data-a="back">Back</button></div>`, 'center dim');
    this.on('[data-b]', (e, b) => { this.shelterTab = b.dataset.b; this.shelter(); });
    this.on('[data-u]', (e, b) => { if (Meta.buy(m, b.dataset.u)) g.audio.play('rare'); this.shelter(); });
    this.on('[data-a=back]', () => this.title());
  }

  // a fallen survivor's grave: their Polaroid, how they died, and the item they carried
  grave(rec, onTake) {
    const g = this.g, it = rec.legacy;
    this.show('grave', `
      <div class="obit">
        <div class="polaroid">
          <div class="photo ${rec.thumb ? '' : 'none'}" ${rec.thumb ? `style="background-image:url(${rec.thumb})"` : ''}>${rec.thumb ? '' : 'NO PHOTO'}</div>
          <div class="pcap"><b>${rec.name || 'A survivor'}</b><br>${rec.date ? new Date(rec.date).toLocaleDateString() : ''}</div>
        </div>
        <div class="obit-info">
          <h2 class="gravehead">Here lies ${rec.name || 'a survivor'}</h2>
          <div class="cause">${rec.level ? `Level ${rec.level} · killed by ${rec.cause}` : ''}</div>
          ${rec.epitaph ? `<div class="epitaph">${rec.epitaph}</div>` : ''}
          ${it ? `<div class="legacy term-card"><div class="ihead r${it.rarity}">${g.inventory.icon(it, true)}<div><div class="iname">${it.name}</div><div class="isub">Left in the grave</div></div></div></div>` : '<div class="cause">The grave holds nothing but bones.</div>'}
          <div class="menu row"><button class="btn big" data-a="take">${it ? 'Take it' : 'Pay respects'}</button></div>
        </div>
      </div>`, 'center dim');
    this.on('[data-a=take]', () => onTake());
  }

  // instant-film print of the run's last moment with a rubber stamp
  polaroid(rec, stamp) {
    const photo = rec.photo || rec.thumb;
    return `<div class="polaroid">
      <div class="photo ${photo ? '' : 'none'}" ${photo ? `style="background-image:url(${photo})"` : ''}>${photo ? '' : 'NO PHOTO'}</div>
      <div class="pcap">${rec.name ? `<b>${rec.name}</b><br>` : ''}Lv ${rec.level} · ${fmtDist(rec.maxDist)} · ${fmtTime(rec.time)}</div>
      ${stamp ? `<div class="stamp ${rec.won ? 'won' : 'dead'}">${stamp}</div>` : ''}</div>`;
  }

  death(rec) {
    const g = this.g;
    this.show('death', `<div class="obit">
      ${this.polaroid({ ...rec, won: false }, 'DECEASED')}
      <div class="obit-info">
        <h1 class="dead">YOU DIED</h1>
        <div class="cause">Killed by ${rec.cause}</div>
        <div class="runinfo">${g.recordHtml(rec)}</div>
        ${rec.unlocked?.length ? `<div class="unlock">Unlocked: ${rec.unlocked.join(', ')}</div>` : ''}
        ${this.isoLine(rec)}${this.runExtras(rec)}
        <div class="epitaph">${rec.epitaph}</div>
      </div></div>
      <div class="menu row setupbar"><button class="btn" data-a="shelter">Shelter</button>${rec.daily ? '<button class="btn" data-a="sharedaily">Share</button>' : ''}<button class="btn big" data-a="title">Return</button></div>`, 'center dim red');
    const b = this.root.querySelector('[data-a=title]'); b.disabled = true; setTimeout(() => (b.disabled = false), 1200);
    this.on('[data-a=title]', () => g.toTitle());
    this.on('[data-a=shelter]', () => { g.toTitle(); this.shelter(); });
    this.bindExtras(rec);
  }

  victory(rec) {
    const g = this.g;
    this.show('victory', `<div class="obit">
      ${this.polaroid(rec, 'SURVIVED')}
      <div class="obit-info">
        <h1 class="win">${(ENDINGS[rec.ending] || ENDINGS.epicenter).title}</h1>
        <div class="cause">${(ENDINGS[rec.ending] || ENDINGS.epicenter).text}</div>
        <div class="runinfo">${g.recordHtml(rec)}</div>
        ${rec.unlocked?.length ? `<div class="unlock">Unlocked: ${rec.unlocked.join(', ')}</div>` : ''}
        ${this.isoLine(rec)}${this.runExtras(rec)}
      </div></div>
      <div class="menu row setupbar"><button class="btn" data-a="end">End run</button><button class="btn big" data-a="cont">Keep wandering</button></div>`, 'center dim');
    this.on('[data-a=cont]', () => g.keepWandering());
    this.on('[data-a=end]', () => g.endVictorious());
    this.bindExtras(rec);
  }

  // memorial wall: one pinned Polaroid per run
  hall() {
    const g = this.g, recs = g.save.hall();
    this.show('hall', `
      <h2>Hall of the Dead</h2>
      <div class="hall">${recs.length ? recs.map((r, i) => `<div class="memo ${r.won ? 'won' : ''}" style="--rot:${((i * 53) % 7 - 3) * 0.7}deg"><span class="pin"></span>
        <div class="photo ${r.thumb ? '' : 'none'}" ${r.thumb ? `style="background-image:url(${r.thumb})"` : ''}>${r.thumb ? '' : 'NO PHOTO'}</div>
        <b>${ic(r.won ? 'star' : 'grave')} ${r.name ? r.name + ' · ' : ''}Lv ${r.level} · ${fmtDist(r.maxDist)}</b><span>${r.won ? (ENDINGS[r.ending] || ENDINGS.epicenter).won + (r.fell ? ' · fell later' : '') : 'Killed by ' + r.cause}</span><em>${r.kills} kills · ${fmtTime(r.time)} · ${r.diffName}${r.mode === 'expedition' ? ' · Expedition' : ''}${r.daily ? ' · Daily' : ''}${r.conds?.length ? ' · ' + condNames(r.conds) : ''}<br>${new Date(r.date).toLocaleDateString()}</em></div>`).join('') : '<div class="empty">No one has walked into the wastes yet.</div>'}</div>
      <div class="menu"><button class="btn big" data-a="back">Back</button></div>`, 'center');
    this.on('[data-a=back]', () => this.title());
  }

  intro(onDone) {
    const lines = [
      'Forty years since the sky turned white.',
      'The radio on your belt crackles every night with the same broadcast:',
      '"...if anyone can hear this... the source is still active... the Epicenter... end it..."',
      'Your shelter\'s filters failed this morning. There is nothing left to lose.',
    ];
    this.show('intro', `<div class="intro">${lines.map((l, i) => `<p style="animation-delay:${i * 1.6}s">${l}</p>`).join('')}</div><div class="menu"><button class="btn big" data-a="go" style="animation-delay:${lines.length * 1.6}s">Step outside</button></div>`, 'center black');
    this.on('[data-a=go]', () => onDone());
  }
}
