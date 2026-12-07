import { metreLand } from './route';
import { evenly, Way, WAY } from './way';
import type { River, World } from './world';

/**
 * The world's rivers on the land at a metre: each one's bed cut into the squares as a way's is (`withWay`, alike in every square it
 * passes through, so that squares still meet), and its water's surface along it, which the walk page draws (`worldWater.ts`).
 *
 * A river runs where the world's water runs on its lattice (`traceRivers` in `world.ts`), from where enough water has gathered to
 * the sea, a lake or a greater river. Its water's surface is the land at a metre under its line, drawn out smooth along it and never
 * rising as it goes down (the lowest so far), a lake's level where it crosses one, and never under the sea; its bed some way under
 * that, as deep as the river is broad (a burn a quarter of a metre, a river at its mouth nearly one). Where it crosses a lake or comes
 * to the sea it is not cut: the lake's bed and the sea's floor are left as they are, and their water drawn over them.
 */

/** How deep a river's water is over its bed, and half its breadth at its bed, from its breadth on the world's map (some four metres for a burn, twenty at a river's mouth). */
export const riverDepth = (width: number) => Math.min(0.95, 0.25 + 0.035 * width);
export const riverHalf = (width: number) => Math.max(1.2, 0.3 * width);

/** A river's beds, graded on the land at a metre: one for each stretch of it between lakes and the sea. */
export function gradeRiver(w: World, r: River): Way[] {
  const line = evenly(r.points, WAY.step), f = w.field;
  // (Its breadth at each point, from the map's, by how far along it is.)
  const along = (pts: [number, number][]) => { const a = [0]; for (let k = 1; k < pts.length; k++) a.push(a[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1])); return a; };
  const mapAlong = along(r.points), lineAlong = along(line), mapTotal = mapAlong[mapAlong.length - 1] || 1, lineTotal = lineAlong[lineAlong.length - 1] || 1;
  const widths = lineAlong.map((s) => {
    const want = (s / lineTotal) * mapTotal;
    let k = 1;
    while (k < mapAlong.length - 1 && mapAlong[k] < want) k++;
    const t = Math.min(1, Math.max(0, (want - mapAlong[k - 1]) / ((mapAlong[k] - mapAlong[k - 1]) || 1)));
    return r.width[k - 1] + (r.width[k] - r.width[k - 1]) * t;
  });
  const cell = (x: number, z: number) => { const i = Math.round((x - f.x0) / f.cell), j = Math.round((z - f.z0) / f.cell); return i >= 0 && j >= 0 && i < f.nx && j < f.nz ? j * f.nx + i : -1; };
  const lakeAt = (x: number, z: number) => { const c = cell(x, z); return c < 0 ? 0 : w.lake[c]; };
  const seaAt = (x: number, z: number) => { const c = cell(x, z); return c < 0 || w.sea[c] > 0; };
  const land = metreLand(w, line);
  const raw = line.map(([x, z]) => { const level = lakeAt(x, z); return level > 0 ? level : land(x, z); });
  // (Drawn out over some twenty metres either side, twice over; then its lowest so far, going down.)
  let h = raw;
  for (let pass = 0; pass < 2; pass++) {
    const next = h.slice(), R = 5;
    for (let k = 0; k < h.length; k++) { let s = 0, c = 0; for (let d = -R; d <= R; d++) { s += h[Math.min(h.length - 1, Math.max(0, k + d))]; c++; } next[k] = s / c; }
    h = next;
  }
  let low = Infinity;
  const surface = h.map((v, k) => { low = Math.min(low, v, raw[k] + 0.2); return Math.max(0.05, low - 0.25); });
  // Cut into stretches between lakes and the sea, each its own bed.
  const out: Way[] = [];
  let run: number[] = [];
  const flush = () => {
    if (run.length >= 3) {
      const round = (v: number) => Math.round(v * 1000) / 1000;
      const halves = run.map((k) => round(riverHalf(widths[k])));
      out.push({ points: run.map((k) => line[k]), heights: run.map((k) => round(surface[k] - riverDepth(widths[k]))), surface: run.map((k) => round(surface[k])), half: Math.max(...halves), halves });
    }
    run = [];
  };
  for (let k = 0; k < line.length; k++) {
    const [x, z] = line[k];
    if (lakeAt(x, z) > 0 || seaAt(x, z)) flush(); else run.push(k);
  }
  flush();
  return out;
}

/** Every river of a world graded (`gradeRiver`): the tiles they cross are made, which the ways have mostly made already. */
export function gradeRivers(w: World): Way[] { return w.rivers.flatMap((r) => gradeRiver(w, r)); }
