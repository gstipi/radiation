// Instant-film snapshots of the game view (death and victory Polaroids).
// Call right after the WebGL frame is rendered, in the same task, so the drawing buffer is still valid.
import { fx as R } from '../core/rng.js';

// crop a square around the screen centre (the camera follows the player) and age it like a print
export function snapshot(glCanvas, size = 320) {
  const W = glCanvas.width, H = glCanvas.height, side = Math.min(W, H) * 0.62;
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(glCanvas, (W - side) / 2, (H - side) / 2 - side * 0.04, side, side, 0, 0, size, size);
  const img = x.getImageData(0, 0, size, size), d = img.data, h = size / 2;
  for (let j = 0, k = 0; j < size; j++) for (let i = 0; i < size; i++, k += 4) {
    let r = d[k], g = d[k + 1], b = d[k + 2];
    const l = r * 0.3 + g * 0.59 + b * 0.11;
    r = r * 0.72 + l * 0.28; g = g * 0.72 + l * 0.28; b = b * 0.72 + l * 0.28;   // faded dyes
    r = 22 + r * 0.86 * 1.06; g = 18 + g * 0.86; b = 14 + b * 0.86 * 0.84;          // lifted blacks, warm cast
    const dx = (i - h) / h, dy = (j - h) / h, v = 1 - Math.max(0, dx * dx + dy * dy - 0.35) * 0.45; // vignette
    const n = (R.next() - 0.5) * 16;                                                 // film grain
    d[k] = r * v + n; d[k + 1] = g * v + n; d[k + 2] = b * v + n;
  }
  x.putImageData(img, 0, 0);
  // light leak from one edge
  x.globalCompositeOperation = 'screen';
  const lx = R.next() < 0.5 ? 0 : size, lk = x.createRadialGradient(lx, size * 0.15, 0, lx, size * 0.15, size * 0.6);
  lk.addColorStop(0, 'rgba(255,140,60,0.35)'); lk.addColorStop(1, 'rgba(255,140,60,0)');
  x.fillStyle = lk; x.fillRect(0, 0, size, size);
  x.globalCompositeOperation = 'source-over';
  const t = document.createElement('canvas'); t.width = t.height = 128;
  t.getContext('2d').drawImage(c, 0, 0, 128, 128);
  return { full: c.toDataURL('image/jpeg', 0.85), thumb: t.toDataURL('image/jpeg', 0.7) };
}
