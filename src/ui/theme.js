// UI theme: procedural scrap-metal textures (generated once, exposed as CSS variables) and the
// "reduce screen effects" switch (setting or the OS reduced-motion preference).
import { RNG } from '../core/rng.js';

const tile = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
const url = (c) => `url(${c.toDataURL('image/png')})`;

// draw fn at (x, y) and at its wrapped copies so the tile repeats seamlessly
const wrap = (w, h, x, y, r, fn) => { for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) if (x + ox > -r && x + ox < w + r && y + oy > -r && y + oy < h + r) fn(x + ox, y + oy); };

// transparent wear layer (speckle, rust blooms, scratches) to lay over any panel colour
function grain(R) {
  return tile(128, 128, (c, w, h) => {
    const img = c.createImageData(w, h);
    for (let i = 0; i < w * h; i++) { const v = R.next(); const k = i * 4; if (v < 0.5) { img.data[k + 3] = 26 * (0.5 - v); } else { img.data[k] = img.data[k + 1] = img.data[k + 2] = 255; img.data[k + 3] = 18 * (v - 0.5); } }
    c.putImageData(img, 0, 0);
    for (let i = 0; i < 9; i++) {
      const x = R.next() * w, y = R.next() * h, r = 6 + R.next() * 22;
      wrap(w, h, x, y, r, (px, py) => { const g = c.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, `rgba(${120 + R.int(0, 40)},${52 + R.int(0, 20)},18,${0.18 + R.next() * 0.16})`); g.addColorStop(1, 'rgba(90,40,10,0)'); c.fillStyle = g; c.fillRect(px - r, py - r, r * 2, r * 2); });
    }
    c.lineCap = 'round';
    for (let i = 0; i < 16; i++) {
      const x = R.next() * w, y = R.next() * h, a = R.next() * Math.PI, l = 6 + R.next() * 30, dx = Math.cos(a) * l, dy = Math.sin(a) * l;
      c.strokeStyle = `rgba(255,245,225,${0.05 + R.next() * 0.08})`; c.lineWidth = 0.6 + R.next() * 0.6;
      wrap(w, h, x, y, l, (px, py) => { c.beginPath(); c.moveTo(px, py); c.lineTo(px + dx, py + dy); c.stroke(); });
    }
  });
}

function rivet() {
  return tile(16, 16, (c) => {
    c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.arc(8.6, 9, 5.6, 0, Math.PI * 2); c.fill();
    const g = c.createRadialGradient(6.4, 6.2, 0.5, 8, 8, 5.2); g.addColorStop(0, '#d8d0bc'); g.addColorStop(0.45, '#8a8270'); g.addColorStop(1, '#3a352c');
    c.fillStyle = g; c.beginPath(); c.arc(8, 8, 4.6, 0, Math.PI * 2); c.fill();
  });
}

function hazard(R) {
  return tile(32, 32, (c, w, h) => {
    const img = c.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4, on = (x + y) % 32 < 16, n = (R.next() - 0.5) * 30, worn = R.next() < 0.06;
      const col = worn ? [70, 62, 50] : on ? [214, 164, 40] : [26, 24, 20];
      img.data[k] = col[0] + n; img.data[k + 1] = col[1] + n; img.data[k + 2] = col[2] + n * 0.5; img.data[k + 3] = 255;
    }
    c.putImageData(img, 0, 0);
  });
}

// duct tape strip (tiles horizontally)
function tape(R) {
  return tile(128, 32, (c, w, h) => {
    c.fillStyle = '#2e2d29'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) { c.fillStyle = `rgba(255,255,255,${0.015 + R.next() * 0.025})`; c.fillRect(0, y, w, 1); }
    for (let x = 0; x < w; x += 3) { c.fillStyle = `rgba(0,0,0,${R.next() * 0.12})`; c.fillRect(x, 0, 1, h); }
    for (let i = 0; i < 5; i++) { const x = R.next() * w, r = 10 + R.next() * 16; wrap(w, 0.01, x, h / 2, r, (px) => { const g = c.createRadialGradient(px, h / 2, 0, px, h / 2, r); g.addColorStop(0, 'rgba(255,240,210,0.06)'); g.addColorStop(1, 'rgba(255,240,210,0)'); c.fillStyle = g; c.fillRect(px - r, 0, r * 2, h); }); }
    const e = c.createLinearGradient(0, 0, 0, h); e.addColorStop(0, 'rgba(255,255,255,0.08)'); e.addColorStop(0.15, 'rgba(255,255,255,0)'); e.addColorStop(0.85, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(0,0,0,0.3)');
    c.fillStyle = e; c.fillRect(0, 0, w, h);
  });
}

// cracked visor glass radiating from the top-left corner (the bottom-right copy is rotated in CSS)
function cracks(R) {
  return tile(384, 384, (c) => {
    const ox = 34, oy = 30, segs = [];
    const walk = (x, y, a, len, wdt, depth) => {
      let l = 0;
      while (l < len) {
        const s = 10 + R.next() * 22, na = a + (R.next() - 0.5) * 0.55, nx = x + Math.cos(na) * s, ny = y + Math.sin(na) * s;
        segs.push([x, y, nx, ny, wdt * (1 - l / len * 0.7)]);
        if (depth < 2 && R.next() < 0.16) walk(nx, ny, na + (R.next() < 0.5 ? -1 : 1) * (0.5 + R.next() * 0.6), len * 0.35, wdt * 0.6, depth + 1);
        x = nx; y = ny; a = na; l += s;
      }
    };
    for (let i = 0; i < 9; i++) walk(ox, oy, -0.25 + (i / 8) * (Math.PI / 2 + 0.5) + (R.next() - 0.5) * 0.15, 120 + R.next() * 250, 2.2, 0);
    // concentric fracture rings around the impact
    for (const rr of [18, 34, 58]) for (let a = -0.3; a < Math.PI / 2 + 0.3; a += 0.18 + R.next() * 0.2) {
      const a2 = a + 0.1 + R.next() * 0.12; segs.push([ox + Math.cos(a) * rr, oy + Math.sin(a) * rr, ox + Math.cos(a2) * (rr + (R.next() - 0.5) * 6), oy + Math.sin(a2) * (rr + (R.next() - 0.5) * 6), 1.2]);
    }
    c.lineCap = 'round';
    for (const pass of [0, 1]) for (const [x0, y0, x1, y1, wd] of segs) {
      c.strokeStyle = pass ? 'rgba(235,240,245,0.62)' : 'rgba(0,0,0,0.45)'; c.lineWidth = pass ? wd : wd + 1.6;
      c.beginPath(); c.moveTo(x0 + (pass ? 0 : 1), y0 + (pass ? 0 : 1)); c.lineTo(x1 + (pass ? 0 : 1), y1 + (pass ? 0 : 1)); c.stroke();
    }
    const g = c.createRadialGradient(ox, oy, 0, ox, oy, 60); g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 120, 120);
  });
}

// manila file-folder paper (tiles)
function paper(R) {
  return tile(128, 128, (c, w, h) => {
    const img = c.createImageData(w, h);
    for (let i = 0; i < w * h; i++) { const n = (R.next() - 0.5) * 14, k = i * 4; img.data[k] = 214 + n; img.data[k + 1] = 190 + n; img.data[k + 2] = 140 + n * 0.8; img.data[k + 3] = 255; }
    c.putImageData(img, 0, 0);
    for (let i = 0; i < 60; i++) { // fibres
      const x = R.next() * w, y = R.next() * h, a = R.next() * Math.PI, l = 3 + R.next() * 8;
      c.strokeStyle = `rgba(120,90,40,${0.08 + R.next() * 0.1})`; c.lineWidth = 0.6;
      wrap(w, h, x, y, l, (px, py) => { c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); c.stroke(); });
    }
    for (let i = 0; i < 5; i++) { // stains
      const x = R.next() * w, y = R.next() * h, r = 10 + R.next() * 26;
      wrap(w, h, x, y, r, (px, py) => { const g = c.createRadialGradient(px, py, r * 0.6, px, py, r); g.addColorStop(0, 'rgba(150,110,50,0.05)'); g.addColorStop(0.85, 'rgba(130,90,40,0.12)'); g.addColorStop(1, 'rgba(130,90,40,0)'); c.fillStyle = g; c.fillRect(px - r, py - r, r * 2, r * 2); });
    }
  });
}

// worn rubber-stamp ink: opaque with speckled gaps (used as a mask)
function stampMask(R) {
  return tile(128, 64, (c, w, h) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 420; i++) { c.fillStyle = `rgba(0,0,0,${0.4 + R.next() * 0.6})`; c.beginPath(); c.arc(R.next() * w, R.next() * h, 0.4 + R.next() * 1.6, 0, Math.PI * 2); c.fill(); }
    for (let i = 0; i < 6; i++) { c.strokeStyle = `rgba(0,0,0,${0.3 + R.next() * 0.4})`; c.lineWidth = 1 + R.next() * 2; c.beginPath(); const y = R.next() * h; c.moveTo(0, y); c.lineTo(w, y + (R.next() - 0.5) * 20); c.stroke(); }
  });
}

// analog dosimeter face (the needle is a DOM element rotated with a transform)
export const DOSE = { a0: -2.3, a1: 0.75 }; // needle angle (rad from straight up) at zero / full scale
function doseFace() {
  return tile(128, 128, (c) => {
    const cx = 64, cy = 66;
    const bz = c.createRadialGradient(50, 44, 10, 64, 64, 64); bz.addColorStop(0, '#6a665c'); bz.addColorStop(0.85, '#2a2722'); bz.addColorStop(1, '#141210');
    c.fillStyle = bz; c.beginPath(); c.arc(64, 64, 63, 0, Math.PI * 2); c.fill();
    const fc = c.createRadialGradient(54, 50, 6, 64, 64, 54); fc.addColorStop(0, '#e2d8b0'); fc.addColorStop(1, '#a89c72');
    c.fillStyle = fc; c.beginPath(); c.arc(64, 64, 53, 0, Math.PI * 2); c.fill();
    const ang = (f) => DOSE.a0 + (DOSE.a1 - DOSE.a0) * f - Math.PI / 2;
    // coloured danger band
    for (const [f0, f1, col] of [[0, 0.35, '#4a8a2a'], [0.35, 0.68, '#d0a020'], [0.68, 1, '#b02818']]) {
      c.strokeStyle = col; c.lineWidth = 7; c.beginPath(); c.arc(cx, cy, 41, ang(f0), ang(f1)); c.stroke();
    }
    c.strokeStyle = '#1a1814';
    for (let i = 0; i <= 20; i++) {
      const a = ang(i / 20), big = i % 5 === 0, r0 = big ? 31 : 35;
      c.lineWidth = big ? 2.4 : 1.2; c.beginPath(); c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); c.lineTo(cx + Math.cos(a) * 46, cy + Math.sin(a) * 46); c.stroke();
    }
    // trefoil
    c.fillStyle = '#1a1814';
    for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + k * 2 * Math.PI / 3 + Math.PI / 3; c.beginPath(); c.moveTo(cx, cy + 26); c.arc(cx, cy + 26, 11, a - 0.5, a + 0.5); c.closePath(); c.fill(); }
    c.fillStyle = '#c8bc90'; c.beginPath(); c.arc(cx, cy + 26, 3.4, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#1a1814'; c.beginPath(); c.arc(cx, cy + 26, 2.2, 0, Math.PI * 2); c.fill();
    // glass glare
    const gl = c.createLinearGradient(30, 20, 80, 90); gl.addColorStop(0, 'rgba(255,255,255,0.28)'); gl.addColorStop(0.45, 'rgba(255,255,255,0)');
    c.fillStyle = gl; c.beginPath(); c.arc(64, 64, 53, 0, Math.PI * 2); c.fill();
  });
}

export class Theme {
  constructor(settings) {
    this.settings = settings;
    const R = new RNG(1977), root = document.documentElement.style;
    root.setProperty('--grain', url(grain(R)));
    root.setProperty('--rivet', url(rivet()));
    root.setProperty('--hazard', url(hazard(R)));
    root.setProperty('--tape', url(tape(R)));
    root.setProperty('--cracks', url(cracks(R)));
    root.setProperty('--doseface', url(doseFace()));
    root.setProperty('--paper', url(paper(R)));
    root.setProperty('--stampmask', url(stampMask(R)));
    this.mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    this.mq?.addEventListener?.('change', () => this.apply());
    this.apply();
  }
  get systemReduce() { return !!this.mq?.matches; }
  apply() { this.reduceFx = !!this.settings.reduceFx || this.systemReduce; document.documentElement.classList.toggle('reduce-fx', this.reduceFx); }
}
