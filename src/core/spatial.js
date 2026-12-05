// Uniform-grid spatial hash for dynamic entities, rebuilt each frame.
export class SpatialHash {
  constructor(cell = 4) { this.cell = cell; this.map = new Map(); this.pool = []; }
  key(ix, iz) { return (ix + 32768) * 65536 + (iz + 32768); }
  clear() { for (const arr of this.map.values()) { arr.length = 0; this.pool.push(arr); } this.map.clear(); }
  insert(e) {
    const ix = Math.floor(e.x / this.cell), iz = Math.floor(e.z / this.cell), k = this.key(ix, iz);
    let arr = this.map.get(k);
    if (!arr) { arr = this.pool.pop() || []; this.map.set(k, arr); }
    arr.push(e);
  }
  query(x, z, r, out) {
    out.length = 0;
    const c = this.cell, x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c), z0 = Math.floor((z - r) / c), z1 = Math.floor((z + r) / c);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const arr = this.map.get(this.key(ix, iz));
      if (arr) for (let i = 0; i < arr.length; i++) out.push(arr[i]);
    }
    return out;
  }
}
