import './style.css';
import { Game } from './game/game.js';
import { surfaceTextures } from './render/textures.js';

const root = document.getElementById('app');
// keep the page from scrolling / zooming on mobile
document.addEventListener('touchmove', (e) => { if (!e.target.closest('.scroll, .inv, .hall, .settings')) e.preventDefault(); }, { passive: false });
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => e.preventDefault());

const game = new Game(root);
// build the procedural surface textures while the title screen is up (cached; ~0.25 s)
setTimeout(() => surfaceTextures(), 400);
window.__game = game; // debug handle
game.start();
document.getElementById('boot')?.remove();

if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !location.hostname.match(/^(localhost|127\.)/)) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
