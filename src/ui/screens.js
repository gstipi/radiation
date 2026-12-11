// Full-screen panels: title, difficulty, level-up, pause, settings, death, victory, hall of the dead.
import { DIFFICULTY } from '../game/enemyTypes.js';
import { fmtDist, fmtTime } from '../core/math.js';
import { termBar } from '../game/inventory.js';
import { Meta, UPGRADES, BRANCHES } from '../game/meta.js';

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
  hide() { this.root.innerHTML = ''; this.cur = null; this.root.classList.remove('on'); }
  on(sel, fn) { this.root.querySelectorAll(sel).forEach((b) => b.addEventListener('click', (e) => { this.g.audio.init(); this.g.audio.play('ui'); fn(e, b); })); }

  title() {
    const g = this.g, save = g.save.hasRun();
    this.show('title', `
      <div class="title"><div class="logo">${TREFOIL}<h1>RADIATION</h1></div><div class="tag">the wasteland remembers</div></div>
      <div class="menu">
        ${save ? '<button class="btn big" data-a="continue">Continue run</button>' : ''}
        <button class="btn big" data-a="new">New run</button>
        <button class="btn shelterbtn" data-a="shelter">Shelter <span>${ISO} ${Meta.load().iso}</span></button>
        <button class="btn" data-a="hall">Hall of the Dead</button>
        <button class="btn" data-a="settings">Settings</button>
      </div>
      <div class="foot">Move with the left thumb · Aim and fire are automatic · Find the Epicenter</div>`, 'center');
    this.on('[data-a=new]', () => this.difficulty());
    this.on('[data-a=continue]', () => g.continueRun());
    this.on('[data-a=hall]', () => this.hall());
    this.on('[data-a=shelter]', () => this.shelter());
    this.on('[data-a=settings]', () => this.settings(() => this.title()));
  }

  // run setup: difficulty plates and personnel-file kit dossiers
  difficulty() {
    const g = this.g, kits = g.unlocks.kits();
    const skulls = { survivor: 1, wastelander: 2, hardcore: 3 };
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
      <div class="diffsel">${Object.entries(DIFFICULTY).map(([id, d]) => `<button class="card diff" data-d="${id}"><b>${d.name}</b><span class="skulls">${'☠'.repeat(skulls[id] || 2)}</span><span>${d.desc}</span></button>`).join('')}</div>
      <h3>Personnel file · starting kit</h3>
      <div class="dossiers">${kits.map((k, i) => `<button class="card kit dossier ${k.locked ? 'locked' : ''}" data-k="${k.id}" ${k.locked ? 'disabled' : ''} style="--rot:${((i * 37) % 5 - 2) * 0.6}deg">
        <span class="ftab">FILE ${String(i + 1).padStart(2, '0')}</span><span class="clip"></span>
        <b>${k.name}</b><span class="loadout">${kitIcons(k)}</span><span class="desc">${k.locked ? k.unlock : k.desc}</span>
        ${k.locked ? '<span class="stamp lock">LOCKED</span>' : '<span class="stamp ok">ASSIGNED</span>'}</button>`).join('')}</div>
      <div class="menu row setupbar"><button class="btn" data-a="back">Back</button><button class="btn big go" data-a="go">Explore</button></div>`, 'center');
    let diff = g.settings.lastDiff || 'wastelander', kit = g.settings.lastKit || 'scav', mode = g.settings.lastMode || 'full';
    if (!kits.find((k) => k.id === kit && !k.locked)) kit = 'scav';
    const sync = () => { this.root.querySelectorAll('[data-m]').forEach((b) => b.classList.toggle('sel', b.dataset.m === mode)); this.root.querySelectorAll('[data-d]').forEach((b) => b.classList.toggle('sel', b.dataset.d === diff)); this.root.querySelectorAll('[data-k]').forEach((b) => b.classList.toggle('sel', b.dataset.k === kit)); };
    sync();
    this.on('[data-m]', (e, b) => { mode = b.dataset.m; sync(); });
    this.on('[data-d]', (e, b) => { diff = b.dataset.d; sync(); });
    this.on('[data-k]', (e, b) => { kit = b.dataset.k; sync(); });
    this.on('[data-a=back]', () => this.title());
    this.on('[data-a=go]', () => { g.settings.lastDiff = diff; g.settings.lastKit = kit; g.settings.lastMode = mode; g.saveSettings(); g.newRun(diff, kit, mode); });
  }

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
        return `<button class="card perk" data-i="${i}"><div class="phead"><span class="psec">§${SEC[tag] || 1}.${page(p.id)}</span><b>${p.name}</b><div class="ptags">${p.tags.filter((t) => t !== 'general').map((t) => `<i class="t-${t}">${t}</i>`).join('')}</div></div><span class="pdesc">${p.desc}</span><div class="rank">RANK ${'■'.repeat(r)}<em>${'■'.repeat(r + 1 <= p.max ? 1 : 0)}</em><u>${'□'.repeat(Math.max(0, p.max - r - 1))}</u> <small>${r + 1}/${p.max}</small></div></button>`;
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
      <div class="menu">
        <button class="btn big" data-a="resume">Resume</button>
        <button class="btn" data-a="inv">Inventory</button>
        <button class="btn" data-a="settings">Settings</button>
        <button class="btn warn" data-a="quit">Save & quit to title</button>
        <button class="btn ghost" data-a="abandon">Abandon run</button>
      </div>`, 'center dim');
    this.on('[data-a=resume]', () => g.resume());
    this.on('[data-a=inv]', () => g.openInventory());
    this.on('[data-a=settings]', () => this.settings(() => this.pause()));
    this.on('[data-a=quit]', () => g.quitToTitle());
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
        <fieldset class="plate"><legend>Gameplay</legend>${sel('autoScrap', 'Auto-scrap junk', [['off', 'Off'], ['common', 'Commons'], ['uncommon', 'Up to uncommon'], ['rare', 'Up to rare']])}${chk('dmgNumbers', 'Damage numbers')}</fieldset>
        <fieldset class="plate"><legend>Comfort</legend>${chk('shake', 'Screen shake')}${chk('reduceFx', 'Reduce screen effects' + (sys ? ' <em>(system)</em>' : ''), s.reduceFx || sys, sys)}</fieldset>
      </div>
      <div class="menu"><button class="btn big" data-a="back">Back</button></div>`, 'center dim');
    this.root.querySelectorAll('[data-s]').forEach((el) => el.addEventListener('input', () => {
      const k = el.dataset.s;
      s[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
      g.applySettings(k);
    }));
    this.on('[data-a=back]', () => { g.saveSettings(); back(); });
  }

  isoLine(rec) { return rec.iso != null ? `<div class="isoline">${ISO} +${rec.iso} isotopes recovered <em>· ${rec.isoBank} in the Shelter</em></div>` : ''; }

  // Shelter: spend isotopes on permanent upgrades (applied when the next run starts)
  shelter() {
    const g = this.g, m = Meta.load(), tab = this.shelterTab || 'vitals';
    const rows = UPGRADES.filter((u) => u.branch === tab).map((u) => {
      const r = Meta.rank(m, u.id), max = u.costs.length, cost = Meta.nextCost(m, u.id);
      return `<div class="upg plate"><div class="uinfo"><b>${u.name}</b><span class="upips">${'■'.repeat(r)}<i>${'□'.repeat(max - r)}</i></span>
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

  // instant-film print of the run's last moment with a rubber stamp
  polaroid(rec, stamp) {
    const photo = rec.photo || rec.thumb;
    return `<div class="polaroid">
      <div class="photo ${photo ? '' : 'none'}" ${photo ? `style="background-image:url(${photo})"` : ''}>${photo ? '' : 'NO PHOTO'}</div>
      <div class="pcap">Lv ${rec.level} · ${fmtDist(rec.maxDist)} · ${fmtTime(rec.time)}</div>
      ${stamp ? `<div class="stamp ${rec.won ? 'won' : 'dead'}">${stamp}</div>` : ''}</div>`;
  }

  death(rec) {
    const g = this.g;
    this.show('death', `<div class="obit">
      ${this.polaroid(rec, 'DECEASED')}
      <div class="obit-info">
        <h1 class="dead">YOU DIED</h1>
        <div class="cause">Killed by ${rec.cause}</div>
        <div class="runinfo">${g.recordHtml(rec)}</div>
        ${rec.unlocked?.length ? `<div class="unlock">Unlocked: ${rec.unlocked.join(', ')}</div>` : ''}
        ${this.isoLine(rec)}
        <div class="epitaph">${rec.epitaph}</div>
        <div class="menu row"><button class="btn" data-a="shelter">Shelter</button><button class="btn big" data-a="title">Return</button></div>
      </div></div>`, 'center dim red');
    const b = this.root.querySelector('[data-a=title]'); b.disabled = true; setTimeout(() => (b.disabled = false), 1200);
    this.on('[data-a=title]', () => g.toTitle());
    this.on('[data-a=shelter]', () => { g.toTitle(); this.shelter(); });
  }

  victory(rec) {
    const g = this.g;
    this.show('victory', `<div class="obit">
      ${this.polaroid(rec, 'SURVIVED')}
      <div class="obit-info">
        <h1 class="win">THE RADIANT FALLS</h1>
        <div class="cause">The Epicenter goes quiet. For the first time in decades, the Geiger counter stops screaming.</div>
        <div class="runinfo">${g.recordHtml(rec)}</div>
        ${rec.unlocked?.length ? `<div class="unlock">Unlocked: ${rec.unlocked.join(', ')}</div>` : ''}
        ${this.isoLine(rec)}
        <div class="menu"><button class="btn big" data-a="cont">Keep wandering (endless)</button><button class="btn" data-a="end">End run</button></div>
      </div></div>`, 'center dim');
    this.on('[data-a=cont]', () => g.resume());
    this.on('[data-a=end]', () => g.endVictorious());
  }

  // memorial wall: one pinned Polaroid per run
  hall() {
    const g = this.g, recs = g.save.hall();
    this.show('hall', `
      <h2>Hall of the Dead</h2>
      <div class="hall">${recs.length ? recs.map((r, i) => `<div class="memo ${r.won ? 'won' : ''}" style="--rot:${((i * 53) % 7 - 3) * 0.7}deg"><span class="pin"></span>
        <div class="photo ${r.thumb ? '' : 'none'}" ${r.thumb ? `style="background-image:url(${r.thumb})"` : ''}>${r.thumb ? '' : 'NO PHOTO'}</div>
        <b>${r.won ? '★' : '†'} Lv ${r.level} · ${fmtDist(r.maxDist)}</b><span>${r.won ? 'Defeated the Radiant' : 'Killed by ' + r.cause}</span><em>${r.kills} kills · ${fmtTime(r.time)} · ${r.diffName}${r.mode === 'expedition' ? ' · Expedition' : ''}<br>${new Date(r.date).toLocaleDateString()}</em></div>`).join('') : '<div class="empty">No one has walked into the wastes yet.</div>'}</div>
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
