// 2D canvas overlay: damage numbers, floating text, enemy health bars, off-screen markers.
import { drawIcon } from './glyphs.js';

export class Overlay {
  constructor(game, root) {
    this.g = game;
    this.c = document.createElement('canvas'); this.c.className = 'overlay';
    root.appendChild(this.c);
    this.ctx = this.c.getContext('2d');
    this.items = []; this.markers = [];
    this.resize(); window.addEventListener('resize', () => this.resize());
    this._p = {};
  }
  resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.c.width = window.innerWidth * this.dpr; this.c.height = window.innerHeight * this.dpr;
    this.c.style.width = window.innerWidth + 'px'; this.c.style.height = window.innerHeight + 'px';
  }
  number(x, y, z, v, crit, kind) {
    if (!this.g.settings.dmgNumbers && kind !== 'player') return;
    if (this.items.length > 80) this.items.shift();
    const col = kind === 'player' ? '#ff4040' : kind === 'burn' ? '#ff9a40' : kind === 'shock' ? '#80d0ff' : kind === 'bleed' ? '#d04040' : crit ? '#ffd040' : '#f0ece0';
    this.items.push({ x: x + (Math.random() - 0.5) * 0.6, y, z, text: String(Math.round(v)), col, size: crit ? 22 : kind === 'player' ? 18 : 14, t: 0, life: crit ? 0.9 : 0.7, dx: (Math.random() - 0.5) * 30 });
  }
  text(x, y, z, text, col = '#fff', size = 15, life = 1.4) {
    if (this.items.length > 80) this.items.shift();
    this.items.push({ x, y, z, text, col, size, t: 0, life, dx: 0, label: true });
  }
  draw(dt) {
    const g = this.g, ctx = this.ctx, d = this.dpr;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, this.c.width, this.c.height);
    if (g.state === 'title') return;
    const P = this._p, R = g.renderer;
    // health bars
    ctx.lineWidth = 1;
    for (const e of g.enemies.list) {
      if (!e.alive || e.hidden || e.boss) continue;
      if (e.hp >= e.maxHp && !e.elite) continue;
      R.project(e.x, e.y + (e.def.flying || 0) + 2.0 * e.scale, e.z, P);
      if (P.x < -50 || P.x > R.w + 50 || P.y < -50 || P.y > R.h + 50) continue;
      const w = e.elite ? 54 : 30, h = e.elite ? 5 : 3, k = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(P.x - w / 2 - 1, P.y - 1, w + 2, h + 2);
      ctx.fillStyle = e.elite ? '#ffb030' : '#d04030'; ctx.fillRect(P.x - w / 2, P.y, w * k, h);
      if (e.elite) { ctx.font = '600 11px ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffcf70'; ctx.fillText(e.name, P.x, P.y - 4); }
    }
    // floating numbers & text
    ctx.textAlign = 'center';
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i]; it.t += dt;
      if (it.t >= it.life) { this.items.splice(i, 1); continue; }
      R.project(it.x, it.y, it.z, P);
      const k = it.t / it.life, rise = it.label ? k * 40 : k * 34 + Math.sin(k * Math.PI) * 6;
      ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      const pop = it.label ? 1 : 1 + Math.max(0, 0.4 - it.t * 3);
      ctx.font = `800 ${Math.round(it.size * pop)}px ui-monospace, Menlo, monospace`;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      const x = P.x + it.dx * k, y = P.y - rise;
      ctx.strokeText(it.text, x, y); ctx.fillStyle = it.col; ctx.fillText(it.text, x, y);
    }
    ctx.globalAlpha = 1;
    // off-screen markers (bosses, lairs, POIs)
    for (const m of g.markers()) {
      R.project(m.x, m.y || 0, m.z, P);
      // edge arrows stay inside a frame that keeps clear of the HUD (top cluster, action buttons)
      const pad = 26, top = Math.min(R.h * 0.46, g.activeBoss ? 240 : 188), bot = Math.min(R.h * 0.3, 190);
      const on = P.x > pad && P.x < R.w - pad && P.y > top && P.y < R.h - bot;
      if (on && !m.always) continue;
      const cx = R.w / 2, cy = (top + R.h - bot) / 2;
      let dx = P.x - cx, dy = P.y - cy;
      const sx = (R.w / 2 - pad) / Math.abs(dx || 1e-3), sy = (dy < 0 ? cy - top : R.h - bot - cy) / Math.abs(dy || 1e-3), s = Math.min(sx, sy, 1);
      const px = on ? P.x : cx + dx * s, py = on ? P.y - 30 : cy + dy * s;
      const a = Math.atan2(dy, dx);
      ctx.save(); ctx.translate(px, py);
      if (!on) { ctx.rotate(a); ctx.fillStyle = m.color; ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-6, -8); ctx.lineTo(-6, 8); ctx.closePath(); ctx.fill(); ctx.rotate(-a); }
      ctx.font = '700 11px ui-monospace, monospace'; ctx.fillStyle = m.color; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 3;
      const label = m.label + (m.dist ? ' ' + m.dist : '');
      const iw = m.icon ? 15 : 0, hw = (ctx.measureText(label).width + iw) / 2, lx = Math.max(8 + hw, Math.min(R.w - 8 - hw, px)) - px; // keep the text on screen
      const ly = on ? 0 : 20;
      ctx.strokeText(label, lx + iw / 2, ly); ctx.fillText(label, lx + iw / 2, ly);
      if (iw) drawIcon(ctx, m.icon, lx - hw + 6, ly - 4, 12, m.color, 1.5);
      ctx.restore();
    }
  }
}
