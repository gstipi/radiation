# RADIATION

**Play:** https://gstipi.github.io/radiation/

A mobile-first, single-page, isometric post-apocalyptic action RPG. Auto-shooter combat, procedural open world, sandbox survival, permadeath. A full run, from your shelter to the Epicenter, takes about 1–2 hours.

Everything is procedural: low-poly meshes, terrain, biomes, enemies, loot, sound effects, music and the UI's metal, rust and hazard-tape textures. The only asset is one embedded font. The build outputs one self-contained `index.html`.

## Play
- **Move:** drag anywhere on the left side of the screen (floating joystick), or use WASD / arrow keys.
- **Aim and fire:** automatic. Your survivor targets the nearest visible enemy.
- **Dash** (`Space`): short invulnerable dodge. **Grenade** (`Q`), **Medkit** (`E`) and, once you're irradiated, **Rad-X** (`R`) are on the right.
- **Weapons:** carry a ranged set (one two-handed gun or two one-handed guns, dual-wielded) and a melee set (one weapon or two one-handed blades). The survivor switches sets automatically: melee when enemies are in reach and the blades are worth it (or the guns are empty or reloading), ranged otherwise. Leave the melee slots empty to always shoot.
- **Inventory:** tap the BAG tab under the level badge, the badge itself or the weapon panel (`Tab` / `I`). A green dot on BAG means you picked up something new. **Interact:** the prompt button (`F`).
- Follow the green ☢ arrow to the **Epicenter**, about 2.8 km away. Danger grows with distance.
- New players get a short tip the first time something matters (radiation, contracts, vaults...). The **Field guide** on the title and pause screens has them all.
- **Save backup:** Settings → Save data writes everything (run, Shelter, Hall) to a file and reads it back, also on another device.

## Features
- 9 biomes: Dusty Suburbs, Dead Forest, Ruined City, Toxic Swamp, Salt Flats, Scrapyard, Ash Tundra, Mutant Overgrowth, The Crater.
- 30 enemy types in 4 factions (Mutants, Raiders, Machines, Ghouls), elites with affixes, and roaming Alphas. Among them: crawling ghouls, rad wasp swarms, flamethrower Pyros that set you on fire, minigun Juggernauts, Shriekers that send nearby enemies into a frenzy, and Mortar Bots that shell you from range.
- 7 bosses with phased attack patterns: boss lairs, plus THE RADIANT at the Epicenter. Endless mode after victory.
- 36 weapons in 4 playstyles (Gunslinger, Marksman, Brawler, Demolitionist/Engineer), one- and two-handed, with dual wielding and automatic melee/ranged switching; 51 perks including Akimbo, Gun Kata, Twin Blades and Quick Draw.
- ARPG loot: rarities, affixes, legendaries, armor/helmet/trinkets, scrapping and crafting; spend scrap to upgrade an item's level (up to your own) and caps at traders to reforge its bonuses.
- Light survival: radiation, medkits, Rad-X and ammo types. Supplies are generous near the start and tighten with distance; radiation builds up in the far hot zones.
- Day/night cycle (16 h of daylight, 8 h of night), with glowing eyes, working street lamps, campfires, radioactive pools and vault lights that bloom in the dark and weather: dust storms, acid rain, blizzards, rad storms.
- Heavy gore: hit sprays, gibs on overkills and explosions, bleeding corpses and wounded enemies leaving trails. Weapons kick: animated recoil and muzzle flip sized to the gun, ejected casings, enemy flinch and a brief hit-stop on heavy kills.
- Survivor camps with traders and bounties, bunker mini-dungeons with Wardens and vaults, and drivable buggies and motorbikes.
- Generative music that intensifies in combat and boss fights, plus biome ambience.
- Permadeath with suspend-save, the Hall of the Dead, and unlockable starting kits.
- Difficulties: Survivor, Wastelander, Hardcore and, after your first win, Nightmare (double isotopes, meant for a well-stocked Shelter). Two modes: the full run (2.8 km, 1–2 h) or a 20–30 minute **Expedition** (900 m, danger ramps up faster).
- **Conditions:** optional run modifiers (Long Night, Acid Season, Scarcity, Horde, Glass Cannon, Ironman, Hot Zone, Elite Hunt) that each raise the isotope payout. Every run shows a **seed code** you can share; entering one replays the same world, mode and conditions.
- **Mutations:** radiation is also a resource. Crossing 300, 550 and 800 rads mutates you: pick one of three mutations, each with an upside and a drawback (Second Heart, Glow Skin, Bone Blades, Rad Gills and 12 more), or resist. The Shelter's Mutagen Lab adds a fourth choice and a reroll.
- **The wasteland remembers:** every survivor has a name. Fallen survivors leave graves in later runs, near where they fell, with their Polaroid and their best item. Whatever killed you becomes your **nemesis**: a named hunter that finds you in later runs, grows stronger each time it kills you, and pays an isotope bounty when you finally put it down.
- **Three ways to win:** reach the Epicenter and kill the Radiant, call in an **evac chopper** and hold the landing zone until it arrives, or break into **Vault Zero** and shut down the Overseer. Pick the objective in Run options; seed codes carry it.
- **Contracts:** the radio and camp traders hand out side jobs: burn a hive, rescue a captive, repair a relay tower and hold it while it reboots, grab a supply drop before raiders do, salvage a vault, or cull a faction (kill a number of them anywhere, no detour needed). Each pays isotopes, caps and a rare item.
- **Daily expedition:** the same wasteland, kit and two conditions for everyone each day, Shelter upgrades off. Your best score for the day is kept, and you can share it.
- **The Shelter:** every run, win or lose, recovers isotopes. Spend them on permanent upgrades across five branches (Vitals, Arsenal, Survival, Trade, Recon): more health and armor, better starting weapons and gear, cheaper traders, free perks at the start, and more.
- Scrap-metal HUD: segmented health bar with a damage trail, an analog Geiger dosimeter, magazine pips, a radar minimap and duct-tape notices. **Settings → Reduce screen effects** (also on when the system asks for reduced motion) stops HUD motion and camera shake. The inventory and traders run on an amber terminal, with item icons rendered from the actual 3D models. Every death leaves a Polaroid of its last moment, stamped DECEASED and pinned in the Hall of the Dead.

## Credits
Libraries: [three.js](https://threejs.org) and [simplex-noise](https://github.com/jwagner/simplex-noise.js), both MIT. All licence texts ship with the game (`public/licenses.txt`, linked from Settings → Credits).

Display font: [Black Ops One](https://github.com/SorkinType/Black-Ops) by James Grieshaber and Eben Sorkin (Sorkin Type), SIL Open Font License 1.1 (`src/ui/fonts/OFL.txt`).

## Develop
```bash
npm install
npm run dev      # dev server (open on your phone via the LAN address)
npm run build    # → dist/index.html (single self-contained file) + PWA files
npm run preview
npm test         # build + all tests in headless Chromium (first: npx playwright install chromium)
```

Source layout: see [DESIGN.md](DESIGN.md).

## Deploy
`.github/workflows/pages.yml` builds and deploys to GitHub Pages. Enable it under
**Settings → Pages → Source: GitHub Actions**. The site installs as a PWA and works offline.
