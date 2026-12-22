import './style.css';
import { Game } from './game/game.js';
import { surfaceTextures } from './render/textures.js';

const root = document.getElementById('app');
// keep the page from scrolling / zooming on mobile
// (menus are `.screen` elements and must stay scrollable by touch)
document.addEventListener('touchmove', (e) => { if (!e.target.closest?.('.screen')) e.preventDefault(); }, { passive: false });
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => e.preventDefault());

// a game that can't start says why instead of showing "loading" forever
function bootFailed(err) {
  console.error(err);
  const gl = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
  const el = document.getElementById('boot'); if (!el) return;
  el.classList.add('failed'); el.setAttribute('role', 'alert');
  el.innerHTML = `RADIATION<p>${gl ? 'The game could not start.' : 'This browser can’t show 3D graphics (WebGL 2 is off or not supported).'}</p>
    <small>${gl ? 'Reload to try again. Your saved run and Shelter are safe.' : 'Update your browser, turn on hardware acceleration, or try another device. Your saved run and Shelter are safe.'}</small>
    <button class="btn" type="button">Try again</button>`;
  el.querySelector('button').addEventListener('click', () => location.reload());
}

try {
  const game = new Game(root);
  // build the procedural surface textures while the title screen is up (cached; ~0.25 s)
  setTimeout(() => surfaceTextures(), 400);
  window.__game = game; // debug handle
  game.start();
  document.getElementById('boot')?.remove();
} catch (err) { bootFailed(err); }

if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !location.hostname.match(/^(localhost|127\.)/)) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
