/**
 * The world's rivers on the land at a metre (`src/core/river.ts`), without a browser: grades every river of a world as the walk page's
 * worker does, then makes the squares about a few points along them with their beds cut in (as the walk page makes them: rivers first,
 * then the ways) and reports
 *   - whether neighbouring squares still meet exactly (to the millimetre), as `tools/stream.ts` checks without rivers;
 *   - how deep the water is over the land at a metre at each river's middle (its bed: never under nothing, near its depth);
 *   - how often the land beside it, at the edge of its water as drawn, lies under its surface (water drawn over dry land beside it).
 *
 *   npx tsx tools/rivers.ts [world seed] [how many points along the rivers to make squares about]
 */
import { TILE, world, worldTile } from '../src/core/world';
import { makeSquare, Square, SQUARE, squareCount, squareOrigin, TileData, TileGrid, tilesFor } from '../src/core/stream';
import { gradeRivers } from '../src/core/river';
import { gradeNetwork, networkLines } from '../src/core/route';
import { alongWay, RIVER_EDGE, Way, WayIndex } from '../src/core/way';

const seed = process.argv[2] ?? 'w2', count = Number(process.argv[3] ?? 6);
const w = world(seed), p = w.plan, grid: TileGrid = { stride: TILE.stride, over: TILE.over, hx: p.hx, hz: p.hz };
const t0 = performance.now();
const ways = gradeNetwork(w, networkLines(w)), t1 = performance.now();
const rivers = gradeRivers(w), t2 = performance.now();
const length = rivers.reduce((s, r) => s + r.points.length * 4, 0);
console.log(`${seed}: ${w.rivers.length} rivers, ${rivers.length} stretches between lakes and the sea, ${(length / 1000).toFixed(1)} km; ways graded in ${((t1 - t0) / 1000).toFixed(1)} s, rivers then in ${((t2 - t1) / 1000).toFixed(1)} s`);
const tileData = new Map<string, TileData>();
const tile = (i: number, j: number): TileData => {
  const key = `${i},${j}`;
  let t = tileData.get(key);
  if (!t) { const w5 = worldTile(w, i, j), f = w5.field; t = { i, j, ox: w5.ox, oz: w5.oz, x0: f.x0, z0: f.z0, cell: f.cell, nx: f.nx, nz: f.nz, data: f.data }; tileData.set(key, t); }
  return t;
};
// Points spread along the rivers, the longest stretches first.
const byLength = [...rivers].sort((a, b) => b.points.length - a.points.length), picks: [number, number][] = [];
for (let k = 0; picks.length < count && k < byLength.length * 3; k++) { const r = byLength[k % byLength.length], at = r.points[Math.floor(((k / byLength.length) * 0.37 + 0.31) % 1 * r.points.length)]; picks.push(at); }
const [cx, cz] = squareCount(grid), made = new Map<string, Square>(), grounds = w.places.flatMap((q) => (q.ground ? [q.ground] : []));
const boxOf = (r: Way) => { const xs = r.points.map((q) => q[0]), zs = r.points.map((q) => q[1]); return [Math.min(...xs) - 60, Math.min(...zs) - 60, Math.max(...xs) + 60, Math.max(...zs) + 60]; };
const riverBoxes = rivers.map(boxOf), wayBoxes = ways.map(boxOf);
for (const [x, z] of picks) {
  const ci = Math.floor((x + p.hx) / SQUARE.size), cj = Math.floor((z + p.hz) / SQUARE.size);
  for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
    if (i < 0 || j < 0 || i >= cx || j >= cz || made.has(`${i},${j}`)) continue;
    const [x0, z0] = squareOrigin(grid, i, j), x1 = x0 + SQUARE.size, z1 = z0 + SQUARE.size, over = (b: number[]) => b[0] < x1 && b[2] > x0 && b[1] < z1 && b[3] > z0;
    made.set(`${i},${j}`, makeSquare(grid, tilesFor(grid, i, j).map(([a, b]) => tile(a, b)), i, j, p.n, grounds, [...rivers.filter((_, k) => over(riverBoxes[k])), ...ways.filter((_, k) => over(wayBoxes[k]))]));
  }
}
// Neighbours meet: the last column of one and the first of the next, and so for rows.
let worst = 0, edges = 0;
for (const [key, s] of made) {
  const [i, j] = key.split(',').map(Number), n = SQUARE.n;
  const e = made.get(`${i + 1},${j}`), sth = made.get(`${i},${j + 1}`);
  if (e) { edges++; for (let k = 0; k < n; k++) worst = Math.max(worst, Math.abs(s.heights[k * n + n - 1] - e.heights[k * n])); }
  if (sth) { edges++; for (let k = 0; k < n; k++) worst = Math.max(worst, Math.abs(s.heights[(n - 1) * n + k] - sth.heights[k])); }
}
console.log(`${made.size} squares about ${picks.length} points along the rivers; ${edges} edges shared, worst step across one ${(worst * 1000).toFixed(1)} mm${worst > 0.001 ? ' CRACKED' : ''}`);
// Along each river, in the squares made: the water over its middle, and the land at the edge of its water against its surface.
const heightAt = (x: number, z: number) => {
  // (Between the four points about it, as the mesh lies: rounded to the nearest point, the edge of the water fell on the bank's slope.)
  const i = Math.floor((x + p.hx) / SQUARE.size), j = Math.floor((z + p.hz) / SQUARE.size), s = made.get(`${i},${j}`);
  if (!s) return null;
  const [x0, z0] = squareOrigin(grid, i, j), fx = x - x0, fz = z - z0, a = Math.floor(fx), b = Math.floor(fz), tx = fx - a, tz = fz - b, n = SQUARE.n;
  if (a < 0 || b < 0 || a + 1 >= n || b + 1 >= n) return null;
  const h = s.heights;
  return (h[b * n + a] * (1 - tx) + h[b * n + a + 1] * tx) * (1 - tz) + (h[(b + 1) * n + a] * (1 - tx) + h[(b + 1) * n + a + 1] * tx) * tz;
};
const deep: number[] = [], all = rivers.map((r) => new WayIndex(r));
let sides = 0, dry = 0;
for (const r of rivers) {
  const ix = new WayIndex(r);
  r.points.forEach(([x, z], k) => {
    const y = heightAt(x, z);
    if (y === null || k === 0 || k === r.points.length - 1) return;
    const n = ix.near(x, z);
    if (!n) return;
    deep.push(r.surface![k] - y);
    // (The two edges of the water as drawn, `RIVER_EDGE` past the bed: the land there should stand over the surface, or the water spills.)
    const [px, pz] = r.points[k - 1], dx = x - px, dz = z - pz, l = Math.hypot(dx, dz) || 1, half = alongWay(r, 'halves', k, r.half) + RIVER_EDGE;
    // (Not where the point beside is nearer to another stretch of water, in a bend or where two rivers meet: there it is in that water.)
    for (const sgn of [-1, 1]) {
      const ex = x - (dz / l) * half * sgn, ez = z + (dx / l) * half * sgn, e = heightAt(ex, ez);
      if (e === null || all.some((o) => { const m = o.near(ex, ez); return !!m && m.d < alongWay(o.way, 'halves', m.at, o.way.half) + RIVER_EDGE - 0.05; })) continue;
      sides++;
      if (e < r.surface![k] - 0.05) dry++;
    }
  });
}
deep.sort((a, b) => a - b);
const q = (f: number) => deep[Math.min(deep.length - 1, Math.floor(f * deep.length))]?.toFixed(2);
console.log(`water over the middle at ${deep.length} points: least ${q(0)}, a tenth ${q(0.1)}, middle ${q(0.5)}, nine tenths ${q(0.9)}, most ${q(1)} m`);
console.log(`at the edges of the water as drawn: ${sides} points, ${dry} (${((100 * dry) / Math.max(1, sides)).toFixed(1)}%) with the land under the surface`);
