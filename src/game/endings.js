// Run endings: the Epicenter (kill the Radiant), the coastal Evacuation (hold the landing zone until the
// chopper lands) and Vault Zero (the deepest vault, guarded by the Overseer). `g.goal` is the ending's target;
// the HUD arrow, distance and markers follow it.
import * as THREE from 'three';
import { RNG, hash2, fx as R } from '../core/rng.js';
import { simpleGeo } from '../render/models.js';
import { patchSurface } from '../render/textures.js';
import { CHUNK } from '../world/world.js';
import { fmtDist } from '../core/math.js';

export const ENDINGS = {
  epicenter: { name: 'Epicenter', desc: 'Kill the Radiant at the heart of the crater.', icon: 'rad', color: '#9aff40', label: 'EPICENTER', won: 'Defeated the Radiant',
    title: 'THE RADIANT FALLS', text: 'The Epicenter goes quiet. For the first time in decades, the Geiger counter stops screaming.', start: 'Find the Epicenter. Follow the :rad: arrow.' },
  evac: { name: 'Evacuation', desc: 'Reach the coastal landing zone and hold it until the chopper comes.', icon: 'evac', color: '#60c8ff', label: 'EVAC POINT', won: 'Evacuated by chopper',
    title: 'EVACUATED', text: 'The chopper lifts off over the glowing wastes. Below, the creatures claw at an empty landing zone.', start: 'Reach the evac point and call the chopper. Follow the arrow.' },
  vault0: { name: 'Vault Zero', desc: 'Descend into the deepest vault and destroy the Overseer.', icon: 'vault', color: '#ffb040', label: 'VAULT ZERO', won: 'Sealed Vault Zero',
    title: 'VAULT ZERO SEALED', text: 'The Overseer’s lights die one by one. The blast doors grind shut on forty years of secrets.', start: 'Find Vault Zero and end the Overseer. Follow the arrow.' },
};

// where an ending's goal sits: the Epicenter, or off to one side of it at a similar distance
export function goalFor(gen, id) {
  const E = gen.epicenter, ea = Math.atan2(E.x, E.z), D = ENDINGS[id] || ENDINGS.epicenter;
  let x = E.x, z = E.z;
  if (id === 'evac') { const a = ea + 1.15, d = gen.epiDist * 0.9; x = Math.sin(a) * d; z = Math.cos(a) * d; }
  if (id === 'vault0') { const a = ea - 1.1, d = gen.epiDist * 0.92; x = Math.sin(a) * d; z = Math.cos(a) * d; }
  return { id: ENDINGS[id] ? id : 'epicenter', x, z, ...D };
}

const EVAC_T = { full: 120, expedition: 80 };
// expeditions cap the area level by time, so an early flare would be a cheap win: the chopper takes 20 s longer per minute before 18:00 (max +160 s)
const evacTime = (g) => (EVAC_T[g.mode] || EVAC_T.full) + (g.mode === 'expedition' ? Math.min(160, Math.max(0, 18 - g.time / 60) * 20) : 0);

export class Endings {
  constructor(game) {
    this.g = game; this.name = 'endings';
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true }); mat.onBeforeCompile = patchSurface;
    this.chopper = new THREE.Group();
    this.chopper.add(new THREE.Mesh(simpleGeo((g) => {
      g.add('sphere12', { y: 1.4, sx: 2.2, sy: 1.6, sz: 3.6 }, 0x4a5a3a);            // fuselage
      g.add('sphere12', { y: 1.55, z: 1.2, sx: 1.6, sy: 1.1, sz: 1.6 }, 0x2a3a48, 0, 1.2); // cockpit glass
      g.add('cyl8', { y: 1.6, z: -1.4, sx: 0.4, sy: 3.4, sz: 0.4, rx: -Math.PI / 2 }, 0x4a5a3a); // tail boom
      g.add('box', { y: 2.1, z: -4.6, sx: 0.12, sy: 1.1, sz: 0.7 }, 0x4a5a3a);
      for (const s of [-1, 1]) g.add('box', { x: s * 0.8, y: 0.15, sx: 0.12, sy: 0.12, sz: 3 }, 0x2a2a2a); // skids
      g.add('box', { x: 1.12, y: 1.3, z: 0.1, sx: 0.04, sy: 0.6, sz: 0.6 }, 0xe8e0d0);   // red-cross panel
      g.add('box', { x: 1.13, y: 1.3, z: 0.1, sx: 0.04, sy: 0.16, sz: 0.44 }, 0xc02818); g.add('box', { x: 1.13, y: 1.3, z: 0.1, sx: 0.04, sy: 0.44, sz: 0.16 }, 0xc02818);
      g.add('cyl8', { y: 2.2, sx: 0.3, sy: 0.4, sz: 0.3 }, 0x2a2a2a);
    }, { tex: true }), mat));
    this.rotor = new THREE.Mesh(simpleGeo((g) => { for (let i = 0; i < 4; i++) g.add('box', { y: 0, sx: 0.32, sy: 0.04, sz: 7.5, ry: i * Math.PI / 2 }, 0x1e1e1e); }), mat);
    this.rotor.position.y = 2.65; this.chopper.add(this.rotor);
    this.chopper.visible = false; game.renderer.scene.add(this.chopper);
    this.reset();
  }

  reset() { this.evac = { state: 'idle', t: 0, waveT: 0, alpha: false, warnT: 0 }; this.chopper.visible = false; this.g.objectiveBar = null; this.zeroBoss = null; }
  save() { return { evac: { state: this.evac.state === 'landed' || this.evac.state === 'inbound' ? 'landed' : this.evac.state, t: this.evac.t, T: this.evac.T } }; }
  load(d) { if (d?.evac) Object.assign(this.evac, d.evac); }
  attachWorld(world) { if (world.halos) return; world.extraBuilders.push((chunk, rng, gb, glow, cols, placed) => this.build(chunk, gb, glow, cols, placed)); }

  // the landing zone / Vault Zero entrance, built into the chunk that holds the goal
  build(chunk, gb, glow, cols, placed) {
    const G = this.g.goal, gen = this.g.gen;
    if (!G || G.id === 'epicenter') return;
    const dx = G.x - (chunk.x0 + CHUNK / 2), dz = G.z - (chunk.z0 + CHUNK / 2);
    if (Math.abs(dx) > CHUNK / 2 + 14 || Math.abs(dz) > CHUNK / 2 + 14) return;
    placed.push({ x: G.x, z: G.z, s: 12 });
    if (!(G.x >= chunk.x0 && G.x < chunk.x0 + CHUNK && G.z >= chunk.z0 && G.z < chunk.z0 + CHUNK)) return;
    const y = gen.height(G.x, G.z), x = G.x, z = G.z;
    if (G.id === 'evac') {
      gb.add('cyl16', { x, y: y - 0.25, z, sx: 10, sy: 0.45, sz: 10 }, 0x6a6862, 0.04);                  // pad
      gb.add('box', { x: x - 1.1, y: y + 0.21, z, sx: 0.5, sy: 0.02, sz: 3.2 }, 0xd8c860); gb.add('box', { x: x + 1.1, y: y + 0.21, z, sx: 0.5, sy: 0.02, sz: 3.2 }, 0xd8c860); gb.add('box', { x, y: y + 0.21, z, sx: 2.2, sy: 0.02, sz: 0.5 }, 0xd8c860);
      for (let i = 0; i < 14; i++) { if (i === 3 || i === 10) continue; const a = i / 14 * 6.283, sx = x + Math.sin(a) * 8.5, sz = z + Math.cos(a) * 8.5; gb.add('boxb', { x: sx, y: gen.height(sx, sz) - 0.05, z: sz, sx: 1.9, sy: 0.75, sz: 0.8, ry: a }, 0x8a7a58, 0.1); cols.push({ t: 'c', x: sx, z: sz, r: 0.8 }); }
      const mx = x + 6, mz = z - 6; gb.add('cyl6', { x: mx, y: gen.height(mx, mz), z: mz, sx: 0.2, sy: 7, sz: 0.2 }, 0x6a6a6a); glow.add('box', { x: mx, y: gen.height(mx, mz) + 7, z: mz, s: 0.3 }, 0xff3020); cols.push({ t: 'c', x: mx, z: mz, r: 0.3 });
      for (const [ox, oz] of [[-4, 4], [4, 4], [-4, -4], [4, -4]]) glow.add('cyl8', { x: x + ox, y: y + 0.2, z: z + oz, sx: 0.25, sy: 0.25, sz: 0.25 }, 0xff6030);
    } else {
      gb.add('boxb', { x, y: y - 0.4, z, sx: 12, sy: 1.4, sz: 9 }, 0x5a5852, 0.04);
      gb.add('boxb', { x, y: y + 1, z: z - 2.5, sx: 8, sy: 4.2, sz: 3 }, 0x4e4c46, 0.04);
      gb.add('cyl16', { x, y: y + 2.2, z: z - 0.95, sx: 4.6, sy: 0.4, sz: 4.6, rx: Math.PI / 2 }, 0x8a7a2a);  // round blast door
      gb.add('box', { x, y: y + 2.2, z: z - 0.5, sx: 2.4, sy: 0.3, sz: 0.1 }, 0x2a2a2a); gb.add('box', { x, y: y + 2.2, z: z - 0.5, sx: 0.3, sy: 2.4, sz: 0.1 }, 0x2a2a2a);
      gb.add('box', { x, y: y + 4.6, z: z - 1.05, sx: 4, sy: 0.7, sz: 0.1 }, 0x2a2622); // sign plate
      for (const s of [-1, 1]) { glow.add('box', { x: x + s * 3.2, y: y + 4.2, z: z - 0.95, s: 0.35 }, 0xffb030); gb.add('boxb', { x: x + s * 5, y: y + 0.3, z: z + 1.5, sx: 1.2, sy: 2.2, sz: 1.2 }, 0x6a6862); cols.push({ t: 'b', x: x + s * 5, z: z + 1.5, hw: 0.6, hd: 0.6 }); }
      cols.push({ t: 'b', x, z: z - 2.5, hw: 4, hd: 1.5 });
    }
  }

  update(dt) {
    const g = this.g, P = g.player, G = g.goal;
    if (!G || P.dead) return;
    if (G.id === 'vault0') {
      if (!g.inDungeon && !g.won && Math.hypot(P.x - G.x, P.z - (G.z + 0.6)) < 3.2) g.interactable = { label: 'Enter Vault Zero', action: () => this.enterZero() };
      const B = this.zeroBoss;
      if (g.inDungeon && B && B.alive && !g.activeBoss && Math.hypot(B.x - P.x, B.z - P.z) < 22) { g.activeBoss = B; B.aggro = true; g.hud.toast('THE OVERSEER WAKES', '#ffb040', 6); }
      return;
    }
    if (G.id !== 'evac' || g.inDungeon) return;
    const E = this.evac, d = Math.hypot(P.x - G.x, P.z - G.z), T = E.T || evacTime(g);
    if (E.state === 'idle' && !g.won && d < 5) g.interactable = { label: 'Fire the flare: call the evac chopper', action: () => { E.state = 'defend'; E.t = 0; E.waveT = 2; E.T = Math.round(evacTime(g)); g.hud.toast(`Flare up! Chopper ETA ${Math.floor(E.T / 60)}:${String(E.T % 60).padStart(2, '0')}. Hold the landing zone.`, '#60c8ff', 5); g.audio.play('bossRoar'); } };
    if (E.state === 'defend') {
      if (d < 26) E.t += dt; else { E.warnT -= dt; if (E.warnT <= 0) { E.warnT = 4; g.hud.toast('Get back to the landing zone!', '#ff8060', 3); } }
      E.waveT -= dt;
      if (E.waveT <= 0) {
        E.waveT = Math.max(3.5, 7 - E.t / T * 3);
        const a = R.float(0, 6.28), lvl = g.gen.areaLevel(G.x, G.z) + 1;
        g.spawner.spawnPack(G.x + Math.sin(a) * 26, G.z + Math.cos(a) * 26, lvl, { enemyOpts: { aggro: true } });
      }
      if (!E.alpha && E.t > T * 0.55) { E.alpha = true; g.bosses.spawnAlpha(); }
      if (g.time % 1 < dt) g.fx.particle(G.x + 4, g.gen.height(G.x, G.z) + 0.4, G.z + 4, R.float(-0.3, 0.3), 3, R.float(-0.3, 0.3), 2, 0.5, 0xff5030, { g: -1, smoke: true });
      g.objectiveBar = { name: 'EVAC CHOPPER INBOUND', phaseName: `${Math.ceil(T - E.t)} s`, hp: E.t, maxHp: T };
      if (E.t >= T) { E.state = 'inbound'; E.t = 0; g.objectiveBar = null; g.hud.toast('Chopper on approach!', '#60c8ff', 4); }
    }
    if (E.state === 'inbound') { E.t += dt; if (E.t >= 9) { E.state = 'landed'; g.hud.toast('The chopper is down. Get on board!', '#60c8ff', 5); } }
    if (E.state === 'landed' && d < 5) g.interactable = { label: 'Board the chopper', action: () => { E.state = 'gone'; E.t = 0; g.onVictory(); } };
    if (E.state === 'gone') E.t += dt;
  }

  enterZero() {
    const g = this.g, G = g.goal, gen = g.gen;
    const E = { id: 'V0', x: G.x, z: G.z + 1.2, lvl: Math.max(gen.areaLevel(G.x, G.z), g.mode === 'expedition' ? 4 : 26), seed: hash2(g.seed, 0x7e40, 9) >>> 0, name: 'Vault Zero', zero: true };
    g.bunkers.enter(E);
    if (g.inDungeon) this.zeroBoss = g.bunkers.warden;
  }

  render(time) {
    const g = this.g, G = g.goal, E = this.evac;
    const show = G?.id === 'evac' && !g.inDungeon && (E.state === 'inbound' || E.state === 'landed' || E.state === 'gone');
    this.chopper.visible = !!show;
    if (!show) return;
    const y0 = g.gen.height(G.x, G.z) + 0.2;
    let k = E.state === 'inbound' ? 1 - E.t / 9 : E.state === 'gone' ? -Math.min(1, E.t / 4) : 0;
    const up = Math.abs(k), dist = k > 0 ? k * 60 : 0;
    this.chopper.position.set(G.x + dist, y0 + up * 25, G.z - dist * 0.4);
    this.chopper.rotation.y = -1.2 + up * 0.3;
    this.rotor.rotation.y = time * 25;
    if (E.state === 'landed' || (E.state === 'inbound' && k < 0.3)) for (let i = 0; i < 2; i++) g.fx.particle(G.x + R.float(-4, 4), y0 + 0.1, G.z + R.float(-4, 4), R.float(-3, 3), 0.3, R.float(-3, 3), 0.8, 0.6, 0xb8a888, { smoke: true, drag: 2 });
  }

  markers() {
    const g = this.g, P = g.player, G = g.goal;
    if (!G || G.id === 'epicenter' || g.inDungeon || g.won) return [];
    const d = Math.hypot(G.x - P.x, G.z - P.z);
    return d < 500 && d > 8 ? [{ x: G.x, y: 3, z: G.z, icon: G.icon, label: G.label, dist: fmtDist(d), color: G.color }] : [];
  }
}
