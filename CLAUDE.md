# CLAUDE.md

## Git workflow
- **Always commit and push directly to `main`. Never create or push to other branches.**
- Every push to `main` deploys to GitHub Pages: https://gstipi.github.io/radiation/

## Project
RADIATION is a mobile-first isometric post-apocalyptic action RPG built with Three.js. All meshes and audio are procedural; there are no asset files.
`npm run build` writes one self-contained `dist/index.html` (via `vite-plugin-singlefile`), plus the PWA files from `public/`.
See `DESIGN.md` for the design decisions and the architecture, and `README.md` for controls and features.

## Commands
```bash
npm install
npm run dev       # dev server
npm run build     # production build → dist/
npm run preview   # serve dist/ on port 4173
```

## Code map
- `src/game/game.js`: orchestrator (state machine, run lifecycle, update/render loop, persistence). Extra systems register with `addSystem()` and can implement `update`, `render`, `reset`, `save`/`load`, `markers`/`mapMarkers`, `atmosphere`, `attachWorld` and `onKill`.
- `src/world/`: deterministic world gen (`worldgen.js`), chunk streaming and collision (`world.js`), props, POIs/lairs, camps, bunkers (`dungeon.js` swaps in a `DungeonWorld`).
- `src/game/`: player, enemies plus `enemyTypes.js` (roster, scaling, difficulty), combat, bosses, weapons, loot, perks, pickups, spawner, vehicles, environment (day/night, weather).
- `src/render/`: renderer and iso camera, `geo.js` (GeoBuilder for merged low-poly geometry), `instancer.js` (InstPool), models, fx.
- `src/ui/`: HUD, canvas overlay, screens. `src/audio/`: `sfx.js` (layered procedural SFX, positional via `play(name, { at: {x, z} })`), `ambience.js` (wind/gust beds, distant events, combat tension drone, heartbeat), `music.js` (generative score).

## Conventions
- Everything procedural derives from the run seed (`core/rng.js`). Cosmetic randomness uses the unseeded `fx` RNG.
- Draw many similar objects with `InstPool` (one draw call per type). Static chunk geometry goes through `GeoBuilder`.
- Creature models tag parts with limb codes (`limb`, pivot `px/py/pz`); `applyLimbAnimation` animates them in the vertex shader from the per-instance `iAnim` (walk phase, move amount, attack). `GeoBuilder` also bakes ground AO (`aoBase`) and organic displacement (`warp`).
- Effects go through `FX`: `burst/particle` (`glow`, `smoke`, `stain` options), `decal` (atlas variants 0–2 splatter, 3 scorch; `grow`), `glow()` for one-frame halos, `flash`, `ring`, `beam`.
- Player weapons: `weapons[R1, R2, M1, M2]` (ranged main/off hand, melee main/off hand). `WEAPONS[id].hands` is 1 or 2; a two-handed main weapon locks its set's off hand (`Inventory.equip` enforces it and moves displaced items to the backpack). `Player.updateMode` switches sets automatically (range, hysteresis, `meleeWorthIt` damage check); `tryShoot`/`tryMelee` alternate hands with per-hand cooldowns. Saves from the old 2-slot format migrate in `Game.continueRun`.
- Supply balance (tuned with the bot, see Testing): medkit/ammo drops taper to about half by area 26 (`Pickups.dropFromEnemy`); ammo drops thin out while every equipped type is at least 75% full; Rad-X drops are need-based (rise with accumulated rads); caps are 5 medkits, 3 Rad-X and ammo maxes in `AMMO`. Radiation clears at 0.35/s near the start, slowing to 0.2/s far out. Sinks: `upgradeItem` (+1 ilvl for scrap, capped at the player level) and trader `reforgeItem` (reroll affixes for caps).
- Vaults (bunkers) have no day/night: `Environment.nightAmt` is 0 while `g.inDungeon` (lighting, night loot buff, danger, music, ambience) and `atmosphere()` skips night tint and weather there; `outNight` keeps the outdoor value and the clock keeps running. Buff changes caused by entering or leaving are silent.
- Day/night: `Environment.hour` (dayT 0 = 06:00); daylight 05:00-21:00 with ~1.5 h twilight (`dayAmt`), cycle `DAY_LEN` 660 s.
- Gore: `FX.gore` (gibs, bone shards, mist, radial spray, pools), `FX.spray` (entry + exit spray per hit), `FX.gib` (InstPool, capped at 100). Kills gib on blasts (50%), overkills above half max HP (35%), crits (12%) or 5% at random (`Enemies.kill` gets `over`/`blast`); otherwise corpses spurt briefly and pool (max 30, 5 s). Enemies below 40% HP drip a sparse trail. Decals cap at 200.
- Weapon feel: `Player.shotFeel` scales per-shot effects by punch = dmg x pellets / 30 (camera `renderer.kick`, shake, muzzle climb, shove back, flash, smoke, casings); enemies `flinch` on hits; `g.hitStop` slows the simulation briefly on heavy/crit/melee kills.
- Newer enemies: crawler, wasp (flying), pyro (flame shots ignite the player: `Player.ignite`), juggernaut, shrieker (behaviour `shriek`: hastes allies for 5 s via `hasteT`), mortar (lobbed shells with a landing ring).
- Auto-scrap: `settings.autoScrap` (off/common/uncommon/rare); `Inventory.isJunk` = at or below that rarity and not an upgrade for any slot it fits (`isUpgrade`). Epic/legendary are never auto-scrapped.
- Surface textures: `render/textures.js` generates 24 tileable layers into one `DataArrayTexture`: prop surfaces (grime, brick, wood, concrete, metal, bark, rock, leaf), biome grounds, and creature/gear layers (flat, skin, fur, cloth, leather, chitin, gear, flesh; these get extra contrast). `patchSurface(sh)` adds the sampling to a Lambert shader, and `applyLimbAnimation(mat, true)` applies it before the limb patch. Creature builders tag parts with `tex` (humanoid cloth/skin/leather, quad fur, insect chitin), `creatureTex` classifies the rest by colour, and emissive parts get `flat`. Each layer is a colour multiplier (128 = x1), so vertex colours keep the palette. `GeoBuilder({ tex: true, texOf })` writes `aTx` (u, v, layer) per face, projected along the primitive's own axes. The layer comes from `t.tex`, else `texLayer(color)` (nearest palette match in props.js), else `texDefault`. Terrain blends two biome ground layers per triangle (`aTx` + `aTw`, `GROUND_TEX` in world.js).
- Player look: `buildPlayer()` returns a rig whose meshes `rig.setLook({ armor, helmet, accA, accH })` rebuilds from `ARMOR_LOOK` (per armor base) and `playerHead` (per helmet base); `Player.updateLook()` calls it from `recalc`, which only rebuilds when the outfit key changes. Rare+ gear adds an accent in its rarity colour. The player x-ray silhouette uses the stencil buffer (player meshes write 1; the silhouette draws only where they didn't).
- Prop builders put small details (frames, furniture, litter, twigs, moss) in `gb.detail`: the chunk's scatter mesh, which casts no shadows. Only silhouettes go in `gb` itself.
- Street furniture comes from `World.dressRoads` using the `ROADSIDE` builders (`ry` points local +x away from the road). Country roads and highways are scanned at 2 m, with distances in metres = field / gradient; city sidewalks and junction corners follow the 56 m grid.
- Toxic pools: `gen.poolN(x, z)` is a signed shoreline field (0 = shore, > 0 = liquid). It fades toward biomes without pools and keeps clear of roads. `World.buildPools` lays a 1 m overlay with `poolMaterial` (shore, mud rim, scum, ripples, bubbles, emissive glow). `gen.pool()` is the 0–1 mask for gameplay.
- Wall collision for shots uses `World.segmentHit` (exact swept test against circle/box colliders; `lineBlocked` wraps it). Projectiles test each substep's path, the first one starting at the shooter's body (the muzzle sits 0.85 m ahead and can poke through a wall); beams test body→muzzle then the beam; arc weapons and chain hops need line of sight. Don't go back to point sampling: walls are only 0.42 m thick.
- Pickups never stay out of reach: the pop hop stops at colliders, and `Pickups.place` runs once a pickup lands (and for loot carried out of a vault). If no player-sized spot is free there, it moves the pickup to the nearest free spot, preferring a clear line back to its drop point.
- Roads are a per-chunk overlay mesh (`World.buildRoads`) carrying signed distances to every road network (`WorldGen.roadFields`); the road shader picks the nearest per pixel, so edges, markings and intersections stay clean. Use `gen.road()` / `gen.roadInfo()` for gameplay checks.
- Graphics budget: about 100–150k triangles and ~60–75 draw calls in a 40-enemy fight. Benchmark changes against that; shadows refresh every other frame, and auto quality drops them when fps falls below 42.
- Keep mobile performance in mind: about 60 fps on a mid-range phone, few draw calls, no per-frame allocations in hot loops.
- Chunk streaming is time-sliced: `World.chunkSteps` is a generator that yields whenever `sliceOver()` says the frame's budget (`update(..., budgetMs = 3)`) is spent. Keep long loops in it (and in `buildRoads`/`buildPools`/`dressRoads`, also generators) checking `sliceOver()`. `buildChunk` drains a job synchronously, for teleports and the player's own 3x3 ring. GeoBuilder writes into pooled `Float32Array` buffers that it releases after `build()`.
- Rendering pitfalls three.js hides: a transparent `DoubleSide` material renders in two passes and re-checks its program every frame (use `forceSinglePass: true` where order doesn't matter, e.g. additive). One material shared by instanced and non-instanced meshes flips programs, so shadow-casting `InstPool`s use their own `customDepthMaterial`. Empty `InstPool`s set `visible = false`.
- UI look: `ui/theme.js` paints the UI textures once at startup (`--grain` wear, `--rivet`, `--hazard`, `--tape`, `--cracks`, `--doseface`) as CSS variables; the stencil font `--stencil` (Black Ops One, OFL, inlined) is for headings and labels, monospace for numbers. HUD `update()` writes only through `set()` (cached; `--x` props use `setProperty`) and animates with `transform`/`opacity`, never width. `g.theme.reduceFx` (setting `reduceFx` or `prefers-reduced-motion`, class `reduce-fx` on `<html>`) stops HUD motion, the needle twitch and camera shake.
- Inventory and trader are an amber terminal (`termBar()`, `.crt` scanline overlay; styles scoped to `#scr-inventory`/`#scr-trade`). Item icons are 3D renders: `render/icons.js` (`g.icons`) draws each item base once with the game's models (`buildWeaponMesh`, `buildItemGeometry` in models.js: armor on a headless mannequin, helmet on a head, trinket models) into a render target through the main renderer, reads it back and registers a CSS class `.ic-<kind>-<base>`; `Inventory.icon(it)` falls back to the old glyph. `warm()` renders in idle time (pickups, run start); a cold render is ~4 ms. GeoBuilder templates `cyl*`, `cone*` and `boxb` grow up from their base; `box`, `sphere` and `torus` are centred.
- Enemy models are prebuilt in idle time (`Enemies.prewarm`, every 3 s, `requestIdleCallback`) for the types that can spawn around the player.

## Testing
- No unit tests. Verify with headless Playwright against `npm run preview`. Chromium is preinstalled; launch it with `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`.
- Debug handle `window.__game`: `godMode`, `simMode` (stops the rAF update so a script can step `g.update(dt)` itself), `debug.{makeWeapon, randomItem, RNG, rollPerks, itemPower}`.
- Mobile profiling: throttle the CPU with CDP `Emulation.setCPUThrottlingRate` (4x is roughly a mid-range phone) at a small viewport (SwiftShader rasterisation otherwise dominates), and record per-frame JS time per system, `world.update` cost, long frames and heap churn (`performance.memory` with `--enable-precise-memory-info`).
- Balance was tuned with an autopilot bot that steps the game loop at accelerated speed. Target: a full run (2.8 km to the Epicenter) takes 1–2 hours.
