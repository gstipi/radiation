// Flow-field pathfinding toward the player.
// A grid of 1 m cells marks every cell whose centre lies within PAD of a static collider. A breadth-first search
// from the player's cell (every 0.2 s, or when they step into another cell) gives each free cell its walking
// distance to the player. An enemy with no clear line to the player steps to the neighbouring cell that is
// closest (Enemies.moveToward). Vaults get one grid over the whole layout, built on entry; outdoors a 96 m grid
// follows the player, rebuilt when they move 12 m from its centre and every 3 s as chunks stream in.
// Colliders are rasterised straight into the grid (no per-cell queries, no allocations after the first build).

const PAD = 0.45, CELL = 8, OUT = 96, INF = 65535;
const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

function makeGrid(W, H) { const n = W * H; return { x0: 0, z0: 0, W, H, blocked: new Uint8Array(n), dist: new Uint16Array(n).fill(INF), q: new Int32Array(n), ready: false }; }

export class Nav {
  constructor(game) { this.g = game; this.name = 'nav'; this.out = makeGrid(OUT, OUT); this.reset(); }
  reset() { this.world = null; this.grid = null; this.bfsT = 0; this.buildT = 0; this.pcell = -1; this.out.ready = false; }

  update(dt) {
    const g = this.g, w = g.world, P = g.player;
    if (!w || !P) return;
    if (w !== this.world) { // entered or left a vault, or a new run
      this.world = w; this.pcell = -1;
      if (w.layout) { const n = w.layout.W * 2; this.grid = makeGrid(n, n); this.grid.x0 = 200000; this.grid.z0 = 200000; this.raster(this.grid, w.layout); }
      else { this.grid = this.out; this.grid.ready = false; this.buildT = 0; }
    }
    const G = this.grid;
    if (!w.layout) { // outdoors: keep the grid centred near the player
      this.buildT -= dt;
      const cx = G.x0 + G.W / 2, cz = G.z0 + G.H / 2;
      if (!G.ready || this.buildT <= 0 || Math.abs(P.x - cx) > 12 || Math.abs(P.z - cz) > 12) {
        this.buildT = 3; G.x0 = Math.floor(P.x) - G.W / 2; G.z0 = Math.floor(P.z) - G.H / 2; this.raster(G, null); this.pcell = -1;
      }
    }
    // re-flood from the player's cell
    this.bfsT -= dt;
    const px = Math.floor(P.x - G.x0), pz = Math.floor(P.z - G.z0), pc = px >= 0 && pz >= 0 && px < G.W && pz < G.H ? pz * G.W + px : -1;
    if (pc < 0) { G.ready = false; return; }
    if (pc !== this.pcell || this.bfsT <= 0) { this.bfsT = 0.2; this.pcell = pc; this.flood(G, pc); G.ready = true; }
  }

  // mark the cells blocked by static colliders (and, in a vault, every cell outside the floor tiles)
  raster(G, layout) {
    const w = this.world, B = G.blocked, W = G.W, H = G.H;
    if (layout) { const LW = layout.W; for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) B[z * W + x] = layout.tiles[(z >> 1) * LW + (x >> 1)] ? 0 : 1; }
    else B.fill(0);
    const ax = Math.floor((G.x0 - 1) / CELL), bx = Math.floor((G.x0 + W + 1) / CELL), az = Math.floor((G.z0 - 1) / CELL), bz = Math.floor((G.z0 + H + 1) / CELL);
    for (let ix = ax; ix <= bx; ix++) for (let iz = az; iz <= bz; iz++) {
      const arr = w.cells.get((ix + 32768) * 65536 + (iz + 32768));
      if (!arr) continue;
      for (let i = 0; i < arr.length; i++) {
        const c = arr[i], circ = c.t === 'c', hx = (circ ? c.r : c.hw) + PAD, hz = (circ ? c.r : c.hd) + PAD;
        const x0 = Math.max(0, Math.ceil(c.x - hx - G.x0 - 0.5)), x1 = Math.min(W - 1, Math.floor(c.x + hx - G.x0 - 0.5));
        const z0 = Math.max(0, Math.ceil(c.z - hz - G.z0 - 0.5)), z1 = Math.min(H - 1, Math.floor(c.z + hz - G.z0 - 0.5));
        for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
          if (circ) { const dx = G.x0 + x + 0.5 - c.x, dz = G.z0 + z + 0.5 - c.z; if (dx * dx + dz * dz >= hx * hx) continue; }
          B[z * W + x] = 1;
        }
      }
    }
    G.ready = false;
  }

  flood(G, start) {
    const { W, H, blocked, dist, q } = G;
    dist.fill(INF);
    dist[start] = 0; q[0] = start; let head = 0, tail = 1;
    while (head < tail) {
      const c = q[head++], cx = c % W, cz = (c - cx) / W, nd = dist[c] + 1;
      if (cx > 0 && !blocked[c - 1] && dist[c - 1] === INF) { dist[c - 1] = nd; q[tail++] = c - 1; }
      if (cx < W - 1 && !blocked[c + 1] && dist[c + 1] === INF) { dist[c + 1] = nd; q[tail++] = c + 1; }
      if (cz > 0 && !blocked[c - W] && dist[c - W] === INF) { dist[c - W] = nd; q[tail++] = c - W; }
      if (cz < H - 1 && !blocked[c + W] && dist[c + W] === INF) { dist[c + W] = nd; q[tail++] = c + W; }
    }
  }

  // Direction (unit vector into out.x/out.z) from (x, z) one cell down the flow toward the player, or false if
  // the grid can't help (outside it, unreachable, or already in the player's cell).
  flow(x, z, out) {
    const G = this.grid;
    if (!G || !G.ready) return false;
    const cx = Math.floor(x - G.x0), cz = Math.floor(z - G.z0), W = G.W, H = G.H;
    if (cx < 0 || cz < 0 || cx >= W || cz >= H) return false;
    const i = cz * W + cx, D = G.dist, B = G.blocked;
    let best = D[i], bi = -1;
    for (let k = 0; k < 8; k++) {
      const nx = cx + NB[k][0], nz = cz + NB[k][1];
      if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      const j = nz * W + nx;
      if (D[j] >= best) continue;
      if (k >= 4 && !B[i] && (B[cz * W + nx] || B[nz * W + cx])) continue; // no cutting corners past a wall
      best = D[j]; bi = j;
    }
    if (bi < 0 || best === INF) return false;
    const tx = G.x0 + (bi % W) + 0.5, tz = G.z0 + Math.floor(bi / W) + 0.5, dx = tx - x, dz = tz - z, l = Math.hypot(dx, dz) || 1;
    out.x = dx / l; out.z = dz / l;
    return true;
  }
}
