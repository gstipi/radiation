// Full-screen panels: title, difficulty, level-up, pause, settings, death, victory, hall of the dead.
import { DIFFICULTY } from '../game/enemyTypes.js';
import { fmtDist, fmtTime } from '../core/math.js';

// radiation trefoil for the title logo (an SVG, so it never turns into a colour emoji)
const TREFOIL = `<svg class="trefoil" viewBox="-50 -50 100 100" aria-hidden="true"><circle r="48" fill="#e0b040" stroke="#1a1408" stroke-width="4"/>${[60, 180, 300].map((a) => `<path d="M0 0 L${(40 * Math.sin((a - 30) * Math.PI / 180)).toFixed(1)} ${(-40 * Math.cos((a - 30) * Math.PI / 180)).toFixed(1)} A40 40 0 0 1 ${(40 * Math.sin((a + 30) * Math.PI / 180)).toFixed(1)} ${(-40 * Math.cos((a + 30) * Math.PI / 180)).toFixed(1)} Z" fill="#1a1408"/>`).join('')}<circle r="13" fill="#e0b040"/><circle r="8" fill="#1a1408"/></svg>`;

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
        <button class="btn" data-a="hall">Hall of the Dead</button>
        <button class="btn" data-a="settings">Settings</button>
      </div>
      <div class="foot">Move with the left thumb · Aim and fire are automatic · Find the Epicenter</div>`, 'center');
    this.on('[data-a=new]', () => this.difficulty());
    this.on('[data-a=continue]', () => g.continueRun());
    this.on('[data-a=hall]', () => this.hall());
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
      <div class="diffsel">${Object.entries(DIFFICULTY).map(([id, d]) => `<button class="card diff" data-d="${id}"><b>${d.name}</b><span class="skulls">${'☠'.repeat(skulls[id] || 2)}</span><span>${d.desc}</span></button>`).join('')}</div>
      <h3>Personnel file · starting kit</h3>
      <div class="dossiers">${kits.map((k, i) => `<button class="card kit dossier ${k.locked ? 'locked' : ''}" data-k="${k.id}" ${k.locked ? 'disabled' : ''} style="--rot:${((i * 37) % 5 - 2) * 0.6}deg">
        <span class="ftab">FILE ${String(i + 1).padStart(2, '0')}</span><span class="clip"></span>
        <b>${k.name}</b><span class="loadout">${kitIcons(k)}</span><span class="desc">${k.locked ? k.unlock : k.desc}</span>
        ${k.locked ? '<span class="stamp lock">LOCKED</span>' : '<span class="stamp ok">ASSIGNED</span>'}</button>`).join('')}</div>
      <div class="menu row"><button class="btn" data-a="back">Back</button><button class="btn big go" data-a="go">Descend</button></div>`, 'center');
    let diff = g.settings.lastDiff || 'wastelander', kit = g.settings.lastKit || 'scav';
    if (!kits.find((k) => k.id === kit && !k.locked)) kit = 'scav';
    const sync = () => { this.root.querySelectorAll('[data-d]').forEach((b) => b.classList.toggle('sel', b.dataset.d === diff)); this.root.querySelectorAll('[data-k]').forEach((b) => b.classList.toggle('sel', b.dataset.k === kit)); };
    sync();
    this.on('[data-d]', (e, b) => { diff = b.dataset.d; sync(); });
    this.on('[data-k]', (e, b) => { kit = b.dataset.k; sync(); });
    this.on('[data-a=back]', () => this.title());
    this.on('[data-a=go]', () => { g.settings.lastDiff = diff; g.settings.lastKit = kit; g.saveSettings(); g.newRun(diff, kit); });
  }

  levelUp(perks, onPick) {
    const g = this.g;
    this.show('level', `
      <h2 class="lvlup">LEVEL ${g.player.level - g.player.pendingLevels + 1}</h2>
      <div class="sub">Choose a perk</div>
      <div class="cards perks">${perks.map((p, i) => {
        const r = g.player.perks[p.id] || 0;
        return `<button class="card perk" data-i="${i}"><div class="ptags">${p.tags.filter((t) => t !== 'general').map((t) => `<i class="t-${t}">${t}</i>`).join('')}</div><b>${p.name}</b><span>${p.desc}</span><div class="rank">${'◆'.repeat(r)}<em>${'◇'.repeat(p.max - r)}</em></div></button>`;
      }).join('')}</div>`, 'center dim');
    // short delay prevents accidental taps from the joystick thumb
    const cards = this.root.querySelectorAll('.perk');
    cards.forEach((c) => (c.disabled = true));
    setTimeout(() => cards.forEach((c) => (c.disabled = false)), 450);
    this.on('.perk', (e, b) => onPick(perks[+b.dataset.i]));
  }

  pause() {
    const g = this.g;
    this.show('pause', `
      <h2>Paused</h2>
      <div class="runinfo">${g.runInfoHtml()}</div>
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
    const g = this.g, s = g.settings;
    this.show('settings', `
      <h2>Settings</h2>
      <div class="settings">
        <label>Sound effects <input type="range" min="0" max="1" step="0.05" data-s="sfxVol" value="${s.sfxVol}"></label>
        <label>Music <input type="range" min="0" max="1" step="0.05" data-s="musicVol" value="${s.musicVol}"></label>
        <label>Zoom <input type="range" min="0.7" max="1.4" step="0.05" data-s="zoom" value="${s.zoom}"></label>
        <label>Auto-scrap junk <select data-s="autoScrap">${[['off', 'Off'], ['common', 'Commons'], ['uncommon', 'Up to uncommon'], ['rare', 'Up to rare']].map(([v, n]) => `<option value="${v}" ${s.autoScrap === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label>Graphics <select data-s="quality">${['auto', 'low', 'medium', 'high'].map((q) => `<option ${s.quality === q ? 'selected' : ''}>${q}</option>`).join('')}</select></label>
        <label class="chk"><input type="checkbox" data-s="dmgNumbers" ${s.dmgNumbers ? 'checked' : ''}> Damage numbers</label>
        <label class="chk"><input type="checkbox" data-s="shake" ${s.shake ? 'checked' : ''}> Screen shake</label>
        <label class="chk"><input type="checkbox" data-s="reduceFx" ${s.reduceFx || g.theme.systemReduce ? 'checked' : ''} ${g.theme.systemReduce ? 'disabled' : ''}> Reduce screen effects${g.theme.systemReduce ? ' (system setting)' : ''}</label>
        <label class="chk"><input type="checkbox" data-s="fps" ${s.fps ? 'checked' : ''}> Show FPS</label>
      </div>
      <div class="menu"><button class="btn big" data-a="back">Back</button></div>`, 'center dim');
    this.root.querySelectorAll('[data-s]').forEach((el) => el.addEventListener('input', () => {
      const k = el.dataset.s;
      s[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
      g.applySettings(k);
    }));
    this.on('[data-a=back]', () => { g.saveSettings(); back(); });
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
        <div class="epitaph">${rec.epitaph}</div>
        <div class="menu"><button class="btn big" data-a="title">Return</button></div>
      </div></div>`, 'center dim red');
    const b = this.root.querySelector('[data-a=title]'); b.disabled = true; setTimeout(() => (b.disabled = false), 1200);
    this.on('[data-a=title]', () => g.toTitle());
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
        <b>${r.won ? '★' : '†'} Lv ${r.level} · ${fmtDist(r.maxDist)}</b><span>${r.won ? 'Defeated the Radiant' : 'Killed by ' + r.cause}</span><em>${r.kills} kills · ${fmtTime(r.time)} · ${r.diffName}<br>${new Date(r.date).toLocaleDateString()}</em></div>`).join('') : '<div class="empty">No one has walked into the wastes yet.</div>'}</div>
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
