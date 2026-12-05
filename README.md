# RADIATION

**Play:** https://gstipi.github.io/radiation/

A mobile-first, single-page, isometric post-apocalyptic action RPG. Auto-shooter combat, procedural open world, sandbox survival, permadeath. A full run, from your shelter to the Epicenter, takes about 1–2 hours.

Everything is procedural: low-poly meshes, terrain, biomes, enemies, loot, sound effects and music. There are no asset files. The build outputs one self-contained `index.html`.

## Play
- **Move:** drag anywhere on the left side of the screen (floating joystick), or use WASD / arrow keys.
- **Aim and fire:** automatic. Your survivor targets the nearest visible enemy.
- **Dash** (`Space`): short invulnerable dodge. **Grenade** (`Q`) and **Medkit** (`E`) are on the right.
- **Swap weapon:** tap the weapon panel (`R`). **Inventory:** tap the level badge (`Tab` / `I`). **Interact:** the prompt button (`F`).
- Follow the green ☢ arrow to the **Epicenter**, about 2.8 km away. Danger grows with distance.

## Features
- 9 biomes: Dusty Suburbs, Dead Forest, Ruined City, Toxic Swamp, Salt Flats, Scrapyard, Ash Tundra, Mutant Overgrowth, The Crater.
- 24 enemy types in 4 factions (Mutants, Raiders, Machines, Ghouls), elites with affixes, and roaming Alphas.
- 7 bosses with phased attack patterns: boss lairs, plus THE RADIANT at the Epicenter. Endless mode after victory.
- 29 weapons in 4 playstyles (Gunslinger, Marksman, Brawler, Demolitionist/Engineer), plus 47 perks.
- ARPG loot: rarities, affixes, legendaries, armor/helmet/trinkets, scrapping and crafting.
- Light survival: radiation, medkits, Rad-X and ammo types.
- Day/night cycle and weather: dust storms, acid rain, blizzards, rad storms.
- Survivor camps with traders and bounties, bunker mini-dungeons with Wardens and vaults, and drivable buggies and motorbikes.
- Generative music that intensifies in combat and boss fights, plus biome ambience.
- Permadeath with suspend-save, the Hall of the Dead, and unlockable starting kits.
- Difficulties: Survivor, Wastelander and Hardcore.

## Develop
```bash
npm install
npm run dev      # dev server (open on your phone via the LAN address)
npm run build    # → dist/index.html (single self-contained file) + PWA files
npm run preview
```

Source layout: see [DESIGN.md](DESIGN.md).

## Deploy
`.github/workflows/pages.yml` builds and deploys to GitHub Pages. Enable it under
**Settings → Pages → Source: GitHub Actions**. The site installs as a PWA and works offline.
