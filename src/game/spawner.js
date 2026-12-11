// Ambient spawner: keeps a population of enemy packs around the player, off-screen.
import { fx as R } from '../core/rng.js';
import { ENEMIES } from './enemyTypes.js';
import { BIOMES } from '../world/biomes.js';

export class Spawner {
  constructor(game) { this.g = game; this.t = 3; this.elapsed = 0; }
  reset() { this.t = 3; this.elapsed = 0; }

  targetPop(level) {
    const g = this.g;
    let n = 6 + level * 0.8 + Math.min(8, this.elapsed / 90);
    n *= (g.env?.dangerMul ?? 1) * (g.conds?.horde ? 1.6 : 1);
    if (this.elapsed < 25) n *= 0.4;
    return Math.min(48, n);
  }

  update(dt) {
    const g = this.g, P = g.player;
    this.elapsed += dt;
    this.t -= dt;
    if (this.t > 0 || P.dead || g.safeZone || g.inDungeon) return;
    const lvl = g.world.gen.areaLevel(P.x, P.z);
    const pop = g.enemies.list.filter((e) => !e.lair && !e.boss).length;
    const target = this.targetPop(lvl);
    this.t = pop < target * 0.5 ? 0.8 : R.float(1.6, 3.2);
    if (pop >= target) return;
    // find an off-screen spawn point
    for (let tries = 0; tries < 10; tries++) {
      const a = R.float(0, Math.PI * 2), d = R.float(26, 38);
      const x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d;
      if (!g.world.isLoaded(x, z) || g.world.pointBlocked(x, z, 1)) continue;
      const sp = g.renderer.project(x, 0, z, {});
      if (sp.x > -60 && sp.x < g.renderer.w + 60 && sp.y > -60 && sp.y < g.renderer.h + 60) continue;
      if (g.isSafeAt?.(x, z)) continue;
      this.spawnPack(x, z, lvl);
      return;
    }
  }

  pickType(biomeId, lvl, rng = R) {
    const B = BIOMES[biomeId];
    const faction = rng.weighted(Object.keys(B.factions), (f) => B.factions[f]);
    let pool = Object.entries(ENEMIES).filter(([id, d]) => d.faction === faction && d.minLvl <= lvl + 1 && (!d.biomes || d.biomes.includes(biomeId)));
    if (!pool.length) pool = Object.entries(ENEMIES).filter(([id, d]) => d.minLvl <= lvl + 1);
    // newer (higher minLvl) types get more common as level rises
    const [id] = rng.weighted(pool, ([id, d]) => 1 + Math.min(3, (lvl - d.minLvl) * 0.15) * (d.minLvl > 3 ? 1 : 0.6) - (d.minLvl === 1 && lvl > 12 ? 0.5 : 0));
    return id;
  }

  spawnPack(x, z, lvl, opts = {}) {
    const g = this.g;
    const biome = g.world.gen.biome(x, z);
    const id = opts.type || this.pickType(biome, lvl);
    const def = ENEMIES[id];
    let n = Math.max(1, Math.round(R.int(def.pack[0], def.pack[1]) * Math.min(1, 0.55 + lvl * 0.07)));
    if (lvl > 8) n = Math.round(n * (1 + Math.min(0.8, (lvl - 8) * 0.03)));
    const eliteChance = (0.035 + lvl * 0.003) * g.diff.elite * (g.conds?.elite ? 3 : 1);
    const eliteIdx = R.next() < eliteChance ? R.int(0, n - 1) : -1;
    const out = [];
    for (let i = 0; i < n; i++) {
      const sp = g.world.findFree(x + R.float(-2.5, 2.5), z + R.float(-2.5, 2.5), def.r, 8, 3);
      if (!sp) continue;
      const e = g.enemies.spawn(id, sp.x, sp.z, Math.max(1, lvl + R.int(-1, 0)), { elite: i === eliteIdx, ...opts.enemyOpts });
      if (e) out.push(e);
    }
    // mixed packs: occasional support unit
    if (!opts.type && lvl > 4 && R.next() < 0.3) {
      const id2 = this.pickType(biome, lvl);
      const sp = g.world.findFree(x + R.float(-3, 3), z + R.float(-3, 3), 0.6, 8, 3);
      if (sp) { const e = g.enemies.spawn(id2, sp.x, sp.z, lvl, opts.enemyOpts); if (e) out.push(e); }
    }
    return out;
  }
}
