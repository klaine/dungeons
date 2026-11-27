import { cutDeepDoor, DUNGEON, layDungeon, type Layout, tagsFor } from './dungeon';
import { Rng } from './rng';
import type { Way } from './way';

/**
 * A cave in the world's land, and the dungeon it leads into (asked: "Fetch the dungeon and depts generator from horsemountain repo and
 * adapt for this ... it could be a good fit for this main game world"). Brought from the downhill game (klaine/horsemountain,
 * `game/slopeDungeon.ts`), where a cave halfway down a ski run leads into a dungeon; here one stands in a hillside beside the world's
 * ways, a small camp before its mouth.
 *
 * Where: first looked for roughly (`caveSpots`), on the world's lattice, beside its ways, where the land rises from beside a way steeply
 * enough for a tunnel to be under it within a few metres and the ground beside the way is level enough to camp on; then, once the land at
 * a metre has come in about such a spot, laid there exactly (`findCaveSite`, on the land as it is drawn). There the camp is levelled
 * (`withCave`, laid into the squares at a metre after the houses' grounds), and a hole is cut through the land behind the mouth where the
 * tunnel is too near the surface to lie under it (`inCaveHole`: the squares' triangles there are not drawn, and the body is not held by
 * them): the land is a lattice of heights, which can have no overhang, so the rock over the tunnel's first metres is a mound of its own,
 * built over the hole with a face of rock across its front and the mouth in it (`render/cave.ts`). Further in, the tunnel runs down under
 * the land at a walker's slope to a gate in a wall of dressed stone, and the dungeon behind it (`dungeon.ts`) lies deep enough under the
 * land that none of it comes through.
 *
 * Everything here is in the world's coordinates, its heights the world's own.
 */

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth = (t: number) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };

/** The cave's measures, in metres. */
export const CAVE = {
  /** How far the camp reaches from its middle, levelled; and over how much further the land comes back to its own. */
  campR: 7.5, campBlend: 3.5,
  /** The tunnel: half its breadth at the floor, how high its crown is, how far its rock stands out from that at the most (rough). */
  hw: 2.3, tall: 4.4, rough: 0.7,
  /** How steeply its floor falls (rise over run), and how far it runs level at the mouth and before the gate. */
  grade: 0.3, levelIn: 3, levelOut: 3.5,
  /** How much land at the least lies over any roof of the dungeon, and over the tunnel's where it runs under the land. */
  cover: 2.4, tunnelCover: 2.4,
  /** How far behind the mouth the hole in the land begins. */
  holeFrom: 1.6,
  /** How much deeper than its mouth the dungeon may lie (a longer tunnel than this was a walk of a minute down a dark slope). */
  deepest: 22,
};
/** How far out the hole in the land reaches either side of the tunnel's line; and the mound over it, beyond that. */
export const HOLE_HALF = CAVE.hw + CAVE.rough + 0.7, MOUND_HALF = HOLE_HALF + 3;

/** Where a cave is: its mouth, the way in, the camp before it, how far down its tunnel goes, and the hole cut for it. */
export interface CaveSite {
  /** Its number in the world (from 1), and the seed its dungeon is laid from. */
  n: number; seed: string;
  /** The middle of the mouth, on its floor; the way in (level, of length one). */
  mouth: { x: number; z: number }; ax: number; az: number;
  /** The floor's height at the mouth (the camp's, levelled), and in the dungeon. */
  y0: number; deep: number;
  /** The camp's middle. */
  camp: { x: number; z: number };
  /** How long the tunnel is, from the mouth to the gate; and how far in the hole in the land reaches. */
  length: number; holeTo: number;
}

/** A point `t` in along the cave's way from its mouth and `lat` to the left of its line. */
export const sitePoint = (c: { mouth: { x: number; z: number }; ax: number; az: number }, t: number, lat: number) => ({ x: c.mouth.x + c.ax * t + c.az * lat, z: c.mouth.z + c.az * t - c.ax * lat });
/** How far in along the cave's way a point is, and how far to the left of its line. */
export const siteLocal = (c: { mouth: { x: number; z: number }; ax: number; az: number }, x: number, z: number): [number, number] => {
  const rx = x - c.mouth.x, rz = z - c.mouth.z;
  return [rx * c.ax + rz * c.az, rx * c.az - rz * c.ax];
};
/** The tunnel's floor `t` in from the mouth: level at the mouth, down at the grade, level before the gate (and on in the dungeon). */
export const floorAt = (c: CaveSite, t: number) => {
  const a = CAVE.levelIn, b = c.length - CAVE.levelOut, drop = c.y0 - c.deep;
  if (t <= a) return c.y0;
  if (t >= b) return c.deep;
  // (The slope eased in and out over a metre and a half at either end, as a path is worn.)
  const u = (t - a) / (b - a), e = Math.min(0.4, 1.5 / (b - a)), w = 2 * e * (1 - e);
  const k = u < e ? (u * u) / w : u > 1 - e ? 1 - (1 - u) ** 2 / w : (u - e / 2) / (1 - e);
  return c.y0 - drop * clamp(k, 0, 1);
};

/** A height of the land at a point; and whether a point may be had by a cave (off the ways and the places, out of the water). */
export type HeightAt = (x: number, z: number) => number;
export type OpenAt = (x: number, z: number) => boolean;

/**
 * Whether a cave will go at `site` (its mouth and its way in given) over the land `H`: the camp before the mouth and the land about the
 * mouth on ground it may have (`open`), the tunnel under the land a few metres in and all the way after, and the dungeon not too deep,
 * nor under anything else; its camp's height, how deep the dungeon is and how far in the hole reaches, set on it. Gives back how well
 * it goes (more, better), or none. The cheapest look first, as most places tried will not do.
 */
export function trySite(site: CaveSite, H: HeightAt, open: OpenAt): number | null {
  const P = (t: number, lat: number) => sitePoint(site, t, lat), Hs = (t: number, lat: number) => { const p = P(t, lat); return H(p.x, p.z); };
  // (The land must rise into the hill from the mouth: the tunnel's roof, at the mouth some five metres over its floor, comes under it
  // within a dozen metres or never.)
  if (Hs(12, 0) - Hs(0, 0) < 3.5) return null;
  const c = P(-(CAVE.campR - 0.5), 0);
  site.camp = { x: c.x, z: c.z };
  // (The camp and the land about the mouth on ground a cave may have.)
  let sum = 0;
  const heights: number[] = [];
  for (let u = -CAVE.campR - 3; u <= CAVE.campR + 3; u += 1.5) for (let v = -CAVE.campR - 3; v <= CAVE.campR + 3; v += 1.5) {
    const x = c.x + u, z = c.z + v;
    if (u * u + v * v <= CAVE.campR * CAVE.campR) heights.push(H(x, z));
  }
  heights.sort((p, q) => p - q);
  site.y0 = heights[heights.length >> 1];
  for (const h of heights) sum += Math.abs(h - site.y0);
  const levelling = sum / heights.length;
  // (A camp that would be cut or filled by more than a metre on the whole stands in a bank of its own making.)
  if (levelling > 1.2) return null;
  for (let u = -CAVE.campR - 3; u <= CAVE.campR + 3; u += 3) for (let v = -CAVE.campR - 3; v <= CAVE.campR + 3; v += 3) if (!open(c.x + u, c.z + v)) return null;
  // (The hole, the mound over it and its border on open ground: looked at next, being quickest.)
  for (let t = -2; t <= 10; t += 2) for (let lat = -MOUND_HALF - 2; lat <= MOUND_HALF + 2; lat += 2) { const p = P(t, lat); if (!open(p.x, p.z)) return null; }
  // (How deep the dungeon lies, and so how long the tunnel down to it is: found again as the tunnel's length moves the dungeon. Under the
  // broadest and longest dungeon there is, whichever this one turns out to be.)
  const W = (DUNGEON.cols * DUNGEON.cell) / 2, L = DUNGEON.rows * DUNGEON.cell;
  site.length = 20;
  for (let k = 0; k < 5; k++) {
    let least = Infinity;
    for (let t = site.length; t <= site.length + L; t += 3) for (let lat = -W; lat <= W; lat += 3) least = Math.min(least, Hs(t, lat));
    site.deep = Math.min(site.y0 - 2.5, least - DUNGEON.room - CAVE.cover);
    site.length = CAVE.levelIn + (site.y0 - site.deep) / CAVE.grade + CAVE.levelOut;
  }
  if (site.y0 - site.deep > CAVE.deepest) return null;
  // (How far in the tunnel comes under the land, with some clear over its roof: from there on all the way.)
  const clear = (t: number) => {
    const roof = floorAt(site, t) + CAVE.tall + CAVE.rough + CAVE.tunnelCover;
    for (const lat of [-HOLE_HALF - 1, -HOLE_HALF / 2, 0, HOLE_HALF / 2, HOLE_HALF + 1]) if (Hs(t, lat) < roof) return false;
    return true;
  };
  let holeTo = site.length;
  for (let t = site.length; t >= CAVE.holeFrom; t -= 0.5) { if (!clear(t)) break; holeTo = t; }
  if (holeTo >= site.length - 1 || holeTo > 16) return null;
  site.holeTo = Math.max(CAVE.holeFrom + 1, holeTo + 1);
  for (let t = 10; t <= site.holeTo + 4; t += 2) for (let lat = -MOUND_HALF - 2; lat <= MOUND_HALF + 2; lat += 2) { const p = P(t, lat); if (!open(p.x, p.z)) return null; }
  // (Nothing over the tunnel or the dungeon either: a way's bed cut into the land over it would come down through its roof.)
  for (let t = site.holeTo; t <= site.length + L; t += 4) for (let lat = t > site.length ? -W : -HOLE_HALF, l1 = -lat; lat <= l1; lat += 4) { const p = P(t, lat); if (!open(p.x, p.z)) return null; }
  // (The land either side of the mouth up to the face's height or near it: where it falls away, the face of rock stands out from the
  // hillside beside the mouth, a wall with nothing behind it.)
  let exposed = 0;
  for (const lat of [-MOUND_HALF, -HOLE_HALF - 1, HOLE_HALF + 1, MOUND_HALF]) exposed += Math.max(0, site.y0 + 0.3 - Hs(0.5, lat));
  if (exposed > 4) return null;
  return -3 * levelling - 0.8 * site.holeTo - 0.25 * (site.y0 - site.deep) - 1.5 * exposed;
}

/**
 * A spot found roughly for a cave (`caveSpots`): where its mouth would be, and its way in; and the spot of the cave it is paired with,
 * if it is (its number in the list), whose dungeon its own is joined to by the deeps (`deeps.ts`).
 */
export interface CaveSpot { x: number; z: number; ax: number; az: number; score: number; pair?: number }

/**
 * Spots for caves, found roughly on the land `height` (the world's lattice): beside each of `ways`, every thirty metres along it, on
 * either side, a mouth some twenty-five metres off it facing it (the camp before it between the two, clear of the way's bed), the way in square to the way or turned some way from it, where `trySite`
 * says a cave would go; the best of those by how well it goes, kept apart from one another by `apart` metres, up to `most` of them.
 * And to each, where there is one, a second cave a short way off (`PAIR`), in another stretch of a way, its dungeon joined to the
 * first's by the deeps: the best of the spots found that far from it and clear of every other cave kept. (On the downhill run the two
 * caves of a run that parts were a hundred to three hundred metres apart; the world's caves, seven hundred and more, would have had the
 * deeps run under valleys and laid a hundred metres down for them.)
 */
export function caveSpots(height: HeightAt, ways: Way[], open: OpenAt, most = 8, apart = 700): CaveSpot[] {
  const found: CaveSpot[] = [];
  const site: CaveSite = { n: 0, seed: '', mouth: { x: 0, z: 0 }, ax: 0, az: 1, y0: 0, deep: 0, camp: { x: 0, z: 0 }, length: 20, holeTo: 0 };
  for (const way of ways) {
    const pts = way.points;
    if (pts.length < 12) continue;
    // (Each stretch of a way gives one spot at the most, its best: some twenty points of it, eighty metres.)
    for (let s = 4; s < pts.length - 4; s += 20) {
      let best: CaveSpot | null = null;
      for (let k = s; k < Math.min(pts.length - 4, s + 20); k += 6) {
        const [ax0, az0] = pts[k - 2], [bx, bz] = pts[k + 2], l = Math.hypot(bx - ax0, bz - az0) || 1, dx = (bx - ax0) / l, dz = (bz - az0) / l;
        for (const side of [1, -1]) for (const off of [22, 27]) for (const turn of [-25, 0, 25]) {
          // (The way in: away from the way, into the land beside it, turned; the mouth so far off the way that the camp before it is.)
          const nx = -dz * side, nz = dx * side, a = (turn * Math.PI) / 180, ax = nx * Math.cos(a) - nz * Math.sin(a), az = nx * Math.sin(a) + nz * Math.cos(a);
          site.mouth = { x: pts[k][0] + nx * off, z: pts[k][1] + nz * off }; site.ax = ax; site.az = az;
          const score = trySite(site, height, open);
          if (score !== null && (!best || score > best.score)) best = { x: site.mouth.x, z: site.mouth.z, ax, az, score };
        }
      }
      if (best) found.push(best);
    }
  }
  found.sort((a, b) => b.score - a.score);
  const kept: CaveSpot[] = [];
  for (const f of found) if (kept.length < most && kept.every((k) => Math.hypot(k.x - f.x, k.z - f.z) > apart)) kept.push(f);
  // (Each kept spot's partner, the best spot found within reach of it and out of reach of every other.)
  const out: CaveSpot[] = [];
  for (const k of kept) {
    const at = out.length;
    out.push({ ...k });
    const d = (a: CaveSpot, b: CaveSpot) => Math.hypot(a.x - b.x, a.z - b.z);
    const mate = found.find((f) => d(f, k) >= PAIR.near && d(f, k) <= PAIR.far && kept.every((q) => q === k || d(q, f) > apart) && out.every((q) => q === out[at] || d(q, f) > apart));
    if (mate) { out[at].pair = at + 1; out.push({ ...mate, pair: at }); }
  }
  return out;
}
/** How near and how far a cave's partner may be: far enough that their dungeons do not meet (each reaches some seventy metres in from its mouth, and two may face each other), near enough that the deeps between are a walk. */
export const PAIR = { near: 170, far: 380 };

/**
 * The cave at `spot`, laid exactly on the land as it is drawn (`H`, the land at a metre): of mouths a few metres either way about the
 * spot's, and ways in turned up to twenty degrees from its, the one that goes best (`trySite`). None if none will do.
 */
export function findCaveSite(spot: CaveSpot, H: HeightAt, open: OpenAt, n: number, seed: string): CaveSite | null {
  let best: { site: CaveSite; score: number } | null = null;
  const a0 = Math.atan2(spot.az, spot.ax);
  for (const turn of [0, -10, 10, -20, 20]) {
    const a = a0 + (turn * Math.PI) / 180, ax = Math.cos(a), az = Math.sin(a);
    for (let along = -4; along <= 4; along += 2) for (let across = -6; across <= 6; across += 2) {
      const site: CaveSite = { n, seed, mouth: { x: spot.x + ax * along + az * across, z: spot.z + az * along - ax * across }, ax, az, y0: 0, deep: 0, camp: { x: 0, z: 0 }, length: 20, holeTo: 0 };
      const score = trySite(site, H, open);
      if (score !== null && (!best || score - 0.02 * Math.abs(turn) > best.score)) best = { site, score: score - 0.02 * Math.abs(turn) };
    }
  }
  return best?.site ?? null;
}

/**
 * The dungeon a cave leads into, laid from its seed; given where the cave it is paired with is (`toward`, its mouth), with a way out to
 * the deeps cut toward it (`cutDeepDoor`), from the lattice's middle.
 */
export function dungeonOf(site: CaveSite, asked: string[] = [], toward?: { x: number; z: number }): Layout {
  const rng = new Rng(`dungeon ${site.seed}`), layout = layDungeon(rng.fork('layout'), tagsFor(rng.fork('tags'), asked));
  if (toward) { const [t, lat] = siteLocal(site, toward.x, toward.z); cutDeepDoor(layout, [lat, t - (site.length + (layout.rows * DUNGEON.cell) / 2)]); }
  return layout;
}

/**
 * Where the deeps begin from a dungeon (its way out cut, `dungeonOf` with `toward`): the doorway in its lattice's outer wall, its floor,
 * and the way out of it, in the world; none where no way out fitted.
 */
export function deepDoorOf(site: CaveSite, layout: Layout): { x: number; y: number; z: number; dx: number; dz: number } | null {
  const ex = layout.exit;
  if (!ex) return null;
  const half = DUNGEON.cell / 2, lat = (ex.c - (layout.cols - 1) / 2) * DUNGEON.cell, t = site.length + (ex.r + 0.5) * DUNGEON.cell;
  const p = sitePoint(site, t + ex.dr * half, lat + ex.dc * half);
  return { x: p.x, y: site.deep + layout.floor[ex.r * layout.cols + ex.c], z: p.z, dx: site.ax * ex.dr + site.az * ex.dc, dz: site.az * ex.dr - site.ax * ex.dc };
}

/**
 * How much of a point's land a cave levels, 0 to 1: all of the camp, and under the mouth and the tunnel's first metres (the apron); back
 * to the land's own over a few metres more.
 */
function levelOf(c: CaveSite, x: number, z: number): number {
  const [t, lat] = siteLocal(c, x, z), dc = Math.hypot(x - c.camp.x, z - c.camp.z);
  const camp = 1 - smooth((dc - CAVE.campR) / CAVE.campBlend);
  const out = Math.max(t - (CAVE.holeFrom + 0.6), -t - CAVE.campR, Math.abs(lat) - (HOLE_HALF - 0.2));
  return Math.max(camp, 1 - smooth(out / 2.5));
}

/** How far a cave's levelling and its hole reach from the camp's middle, at the most. */
const reachOf = (c: CaveSite) => CAVE.campR + CAVE.campBlend + 2 + c.holeTo + MOUND_HALF + 4;
/** Whether a point may be touched by a cave's levelling or its hole (a quick look, before `withCave`). */
export const nearCave = (c: CaveSite, x: number, z: number, by = 0) => Math.abs(x - c.camp.x) < reachOf(c) + by && Math.abs(z - c.camp.z) < reachOf(c) + by;

/**
 * The land at a point with the cave's camp levelled (`levelOf`): a function of where the point lies and of the land there alone, so
 * squares still meet. Laid after the houses' grounds, as one of them.
 */
export function withCave(c: CaveSite, x: number, z: number, natural: number): number {
  if (!nearCave(c, x, z)) return natural;
  return natural + (c.y0 - natural) * levelOf(c, x, z);
}

/** How much of the land's own small unevenness is left at a point near a cave, 0 to 1: none on its camp (`refineSquare`). */
export const caveOpen = (c: CaveSite, x: number, z: number) => (nearCave(c, x, z) ? 1 - levelOf(c, x, z) : 1);

/** Whether a point is in the hole cut in the land for the tunnel's first metres, or within `by` of it: no land drawn there. */
export function inCaveHole(c: CaveSite, x: number, z: number, by = 0): boolean {
  if (!nearCave(c, x, z)) return false;
  const [t, lat] = siteLocal(c, x, z);
  return t >= CAVE.holeFrom - by && t <= c.holeTo + by && Math.abs(lat) <= HOLE_HALF + by;
}

/** Whether a point is under the mound or in the camp: nothing grows there, and no tree stands within `by` of it. */
export function inCaveGround(c: CaveSite, x: number, z: number, by = 0): boolean {
  if (!nearCave(c, x, z, by)) return false;
  const [t, lat] = siteLocal(c, x, z);
  if (t >= -1 - by && t <= c.holeTo + 3 + by && Math.abs(lat) <= MOUND_HALF + by) return true;
  return Math.hypot(x - c.camp.x, z - c.camp.z) < CAVE.campR + by;
}

/** The ground a cave changes, as a box in the world (its levelled camp, its hole and its mound), for making that land again. */
export function caveBox(c: CaveSite): [number, number, number, number] {
  const r = reachOf(c);
  return [c.camp.x - r, c.camp.z - r, c.camp.x + r, c.camp.z + r];
}
