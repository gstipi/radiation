// Field notes: short tips the first time something matters (never pausing), and the field guide that lists them all.
// Seen tips live in localStorage `rad.tips`; players who already know the game (3+ runs) start with all of them seen.
import { Save } from '../core/save.js';
import { rich } from './glyphs.js';

const KEY = 'rad.tips', GAP = 6, SHOW = 13; // seconds between tips / on screen
export const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const T = (touch, keys) => (TOUCH ? touch : keys);

// name + text fill the guide; tip = what the card says; when(g) = first time it matters; done(g) = the player got it.
// Order is priority. urgent tips may also show during a boss fight.
export const TOPICS = [
  { id: 'move', name: 'Moving', when: () => true, done: (g, s) => (s.n = (s.n || 0) + (Math.hypot(g.input.move.x, g.input.move.y) > 0.2 ? 1 : 0)) > 5,
    tip: () => T('Drag anywhere on the left side of the screen to move.', 'Move with WASD or the arrow keys.'),
    text: () => T('Drag anywhere on the left side of the screen. The joystick appears under your thumb.', 'WASD or the arrow keys. You can also drag with the mouse.') },
  { id: 'fight', name: 'Fighting', when: (g) => near(g, 14) > 0,
    tip: () => `You aim and fire on your own. Keep moving, and ${T('tap :dash:, the big button,', 'press Space')} to dash through attacks.`,
    text: () => `Aiming, firing, reloading and switching between guns and melee are automatic. Your job is position. Dash${T('', ' (Space)')}: you can’t be hurt while dashing. Grenade${T('', ' (Q)')}: lands on the thickest group and recharges.` },
  { id: 'med', urgent: true, name: 'Medkits', when: (g) => g.player.hp < g.player.maxHp * 0.5 && g.player.meds > 0, done: (g) => g.player.healHot > 0,
    tip: () => `You’re hurt. ${T('Tap the red medkit button', 'Press E')} to heal.`, text: () => `A medkit${T('', ' (E)')} heals over a few seconds. You carry up to five. Resting at a camp also heals you.` },
  { id: 'rad', name: 'Radiation', when: (g) => g.player.rad >= 35,
    tip: () => 'Radiation eats your health bar from the right: it lowers your maximum health. It fades slowly by itself.',
    text: () => 'Green pools, hot zones, rad storms and glowing creatures irradiate you. Rads lower your maximum health (the green end of the health bar) and fade slowly by themselves. The arrow next to your rads shows whether they are rising :up: or fading :down:, and how fast.' },
  { id: 'radx', name: 'Rad-X', when: (g) => g.player.rad >= 150 && g.player.antirad > 0, done: (g, s) => { const a = g.player.antirad, u = s.a !== undefined && a < s.a; s.a = a; return u; },
    tip: () => `Rad-X clears 350 rads. ${T('Tap the green pill button', 'Press R')} when your health bar gets too short.`, text: () => `Removes 350 rads${T('', ' (R)')}. The button is dimmed while you carry none or have no rads. You carry up to three.` },
  { id: 'mut', name: 'Mutations', when: (g) => g.player.rad >= 210 && g.player.mutTier === 0,
    tip: () => 'At 300 rads your body mutates. You choose one change, with an upside and a drawback, or resist.',
    text: () => 'Reaching 300, 550 and 800 rads for the first time in a run mutates you. Pick one of the offers, each with an upside and a drawback, or resist. Staying irradiated on purpose is a real strategy.' },
  { id: 'bag', name: 'Gear', when: (g) => g.player.backpack.length > 0, done: (g) => !g.inventory.fresh,
    tip: () => `Something new in your pack. ${T('Tap BAG', 'Press I')} to compare and equip it; :up: marks an upgrade.`,
    text: () => 'Empty slots fill themselves; everything else goes to your pack. :up: marks an upgrade. Scrap what you don’t need: scrap buys supplies at the workbench and raises an item’s level, up to your own.' },
  { id: 'goal', name: 'Your objective', when: (g) => g.time > 60 && !g.won && !g.inDungeon,
    tip: () => 'The arrow on the radar points to your objective. The farther you go, the deadlier the wastes and the better the loot.',
    text: () => 'The arrow on the radar and the distance under it point to your objective: the Epicenter, the evac pad or Vault Zero. Danger and loot grow with distance, so don’t rush past your build. Death ends the run, but isotopes and unlocks stay.' },
  { id: 'camp', name: 'Camps', when: (g) => g.safeZone,
    tip: () => 'Camps are safe. The trader buys and sells, patches you up, and has paid jobs.',
    text: () => 'Creatures stay out of camps (:house: on the radar) and you heal inside. Traders buy, sell, reforge bonuses, let you rest, and offer jobs.' },
  { id: 'contract', name: 'Contracts', when: (g) => g.contracts.active().length > 0,
    tip: () => 'A contract is an optional job: follow the orange :diamond:. It pays isotopes, caps and a rare item. The pause menu lists them.',
    text: () => 'Optional jobs from the radio and camp traders, marked with an orange :diamond:. They pay isotopes, caps, XP and a rare item. The pause menu lists them, and you can drop one there at no cost.' },
  { id: 'vault', name: 'Vaults', when: (g) => !g.inDungeon && g.bunkers.near(g.player.x, g.player.z, 28).length > 0,
    tip: () => 'A vault (:down:). Tight rooms, no weather, and a Warden guarding a rich chest. You can climb out whenever you like.',
    text: () => 'Underground rooms marked :down:. Kill the Warden to open the chest. The ladder in the first room takes you out at any time.' },
  { id: 'lair', name: 'Boss lairs', when: (g) => !g.inDungeon && !g.activeBoss && g.pois.lairsNear(g.player.x, g.player.z, 70).some((L) => !g.pois.cleared.has(L.id)),
    tip: () => 'A boss lair is close (:skull:). The boss wakes when you step inside the ring. Great loot, but you can walk around it.',
    text: () => 'Marked :skull:. The boss wakes when you enter the ring and drops the best loot. Bosses are optional, except the last one.' },
  { id: 'car', name: 'Vehicles', when: (g) => !g.inDungeon && !g.vehicle && g.vehicles.near(g.player.x, g.player.z, 9).length > 0,
    tip: () => 'You can drive that. Your weapons keep firing, ramming hurts, and Dash is a boost.',
    text: () => 'Buggies and motorbikes run on fuel and refill from your fuel ammo. You keep shooting while driving, ramming hurts, and Dash is a boost. A wreck explodes, so get out in time.' },
  { id: 'night', name: 'Night', when: (g) => g.env.nightAmt > 0.6 && !g.conds?.night,
    tip: () => 'At night more creatures roam, but loot and XP are better.', text: () => 'From about 21:00 to 05:00 more creatures roam, and you find better loot and gain more XP.' },
  { id: 'grave', name: 'Graves and the nemesis', when: (g) => !g.inDungeon && g.memory.graves.some((x) => x.placed && !x.looted && Math.hypot(x.x - g.player.x, x.z - g.player.z) < 30),
    tip: () => 'One of your earlier survivors lies here (:grave:). Search the grave to take back their best item.',
    text: () => 'Survivors who die leave a grave (:grave:) with their best item for a later run. Whatever killed them becomes your nemesis and hunts the next one: beat it for isotopes.' },
];
export const TOPIC_EXTRA = [{ name: 'The Shelter', text: () => 'Every run pays isotopes, win or lose. Spend them in the Shelter (title screen) on permanent upgrades.' }];

function near(g, r) { let n = 0; for (const e of g.enemies.hash.query(g.player.x, g.player.z, r, [])) if (e.alive && !e.hidden) n++; return n; }

export class Guide {
  constructor(game) {
    this.g = game; this.name = 'guide'; this.cur = null; this.cd = 1.5; this.t = 0;
    try { this.seen = JSON.parse(localStorage.getItem(KEY)); } catch { this.seen = null; }
    if (!this.seen || typeof this.seen !== 'object') { this.seen = {}; if (Save.life().runs >= 3) this.markAll(); }
    this.el = document.createElement('button'); this.el.type = 'button'; this.el.className = 'tip hud-interactive'; this.el.hidden = true;
    this.el.innerHTML = '<b></b><span></span><i>OK</i>';
    this.el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.close(); });
    game.hud.q.toasts.prepend(this.el);
  }
  store() { try { localStorage.setItem(KEY, JSON.stringify(this.seen)); } catch { /* full: the tip may show again */ } }
  markAll() { for (const t of TOPICS) this.seen[t.id] = 1; this.store(); }
  again() { this.seen = {}; this.store(); this.g.settings.tips = true; this.g.saveSettings(); }
  reset() { this.close(); this.cd = 1.5; this.t = 0; }

  open(t) {
    this.cur = t; this.left = SHOW; this.s = {}; this.seen[t.id] = 1; this.store();
    this.el.children[0].textContent = t.name; rich(this.el.children[1], t.tip()); this.el.hidden = false;
  }
  close() { if (!this.cur) return; this.cur = null; this.cd = GAP; this.el.hidden = true; }

  update(dt) {
    this.t -= dt; if (this.t > 0) return; // five times a second is plenty
    const g = this.g, step = 0.2 - this.t; this.t = 0.2;
    if (this.cur) { this.left -= step; if (this.left <= 0 || (this.left < SHOW - 1.5 && this.cur.done?.(g, this.s))) this.close(); return; }
    this.cd -= step;
    if (this.cd > 0 || g.settings.tips === false || g.player.dead) return;
    const busy = g.activeBoss || g.objectiveBar;
    for (const t of TOPICS) if (!this.seen[t.id] && (!busy || t.urgent) && t.when(g)) { this.open(t); return; }
  }
}
