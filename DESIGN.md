# RADIATION — Design Document

A mobile-first, single-page, isometric post-apocalyptic action RPG. Single player,
procedurally generated, sandbox survival, auto-shooter. Permadeath. A typical run
lasts 1–2 hours.

## Pillars
1. **Combat**: auto-aim and auto-fire. The player handles positioning, dodging,
   and when to use grenades and medkits.
2. **Exploration**: an endless world with points of interest, lairs, camps and
   bunkers. Danger and rewards grow with distance from the start.
3. **Progression**: XP (pick 1 of 3 perks per level) plus constant loot (ARPG
   rarities and affixes).
4. **Atmosphere**: bleak, quiet and lonely. Fog, wind, Geiger clicks, generative
   dark-synth score, a radio voice.

## Decisions (from clarifying round)
| Topic | Decision |
|---|---|
| Rendering | Three.js, low-poly 3D, fixed orthographic isometric camera |
| Art | 100% procedural meshes (vertex colors, flat shading) |
| Packaging | Vite modules → `vite-plugin-singlefile` → one self-contained `index.html`; GitHub Pages via Actions; PWA |
| Controls | Floating virtual joystick (left), Dash + Grenade + Medkit buttons (right); WASD / Space / Q / E / Tab on desktop |
| Orientation | Portrait-first, landscape supported |
| Playstyles | Gunslinger, Sniper, Brawler, Demolitionist/Engineer (one class, builds emerge from weapons + perks) |
| Survival | Light: radiation, medkits, ammo as a soft resource, scrap crafting of consumables |
| World | Seamless chunked open world (32 m chunks), biomes as organic noise/Voronoi regions |
| Difficulty | Area level scales with distance from start; some biomes only far out |
| Ending | The Epicenter is ~2.8 km from start in a random direction (Geiger compass). The final boss wins the run, then you can continue endlessly |
| Loot | Common/Uncommon/Rare/Epic/Legendary with random affixes; slots: 2 weapons, armor, helmet, 2 trinkets; backpack; scrap items |
| Leveling | Pick 1 of 3 perks per level, weighted toward the current build |
| Meta | Permadeath; light unlocks (starting kits) from achievements; Hall of the Dead |
| Biomes | Dusty Suburbs, Dead Forest, Ruined City, Toxic Swamp, Salt Flats, Ash Tundra, Scrapyard/Industrial, Mutant Overgrowth, The Crater |
| Factions | Mutants, Raiders, Machines, Ghouls/Anomalies |
| Audio | Procedural Web Audio SFX + generative music that intensifies in combat and boss fights |
| Extras | Day/night + weather, traders & NPC camps, vehicles, enterable bunkers (instanced mini-dungeons) |
| Bosses | Biome boss lairs (visible POIs) + roaming Alphas (~every 10 min) + final Epicenter boss |
| Difficulty modes | Survivor / Wastelander / Hardcore, all permadeath |
| Juice | Moderate: toggleable damage numbers, hit flash, light shake, muzzle flash, splats |
| Tone | Bleak, minimal story: intro text, notes and terminals, radio voice |
| Perf target | 60 fps on a ~3-year-old mid-range phone, with auto quality scaling |

## Scale & pacing
- 1 world unit = 1 m. Player walks 5 m/s; the Epicenter is ~2800 m away
  (≈9 min of walking in a straight line, 60–120 min of actual play).
- Area level ≈ `1 + distance / 95 m` (≈30 at the Epicenter).
- Enemy HP ×≈1.12 per level; player power keeps up via item level, rarity and perks.
- ~35 player levels in a full run.

## Milestones
- **M1**: engine, chunked world gen with biomes, player, joystick and dash,
  auto-shoot, several enemy types, XP and perks, death screen.
- **M2**: all four weapon families, loot and affixes, inventory, all biomes and
  factions, bosses, Epicenter.
- **M3**: audio and music, day/night and weather, traders, dungeons, vehicles,
  suspend-save, unlocks, PWA, balance and polish.

## Architecture
```
src/
  main.js            bootstrap + loop
  core/              rng, math, input, spatial hash, save
  render/            renderer/camera, mesh builders, instancing, particles
  world/             biomes, world gen, chunk streaming, props, POIs
  game/              player, enemies, weapons, projectiles, loot, perks, spawner, bosses
  ui/                HUD, joystick, screens, floating text, minimap, theme (UI textures, font)
  audio/             sfx synth, ambience, music
```
- Enemies, projectiles, pickups and particles are drawn with `InstancedMesh`
  (one draw call per type).
- Terrain and static props are merged into one or two meshes per chunk.
- Static colliders (circles and axis-aligned boxes) are stored per chunk. Dynamic
  entities use a per-frame spatial hash.
- Everything is deterministic from the run seed. Chunks regenerate identically,
  so a save stores only the seed and the player's state.

## Status
All three milestones are implemented. The balance was tuned with a headless autopilot bot that runs the
real game loop at accelerated speed. Typical bot runs reach the Crater (about 2.5 km) after 60–75 minutes.
Debug handle: `window.__game` (`godMode`, `simMode`, `debug.*`).
