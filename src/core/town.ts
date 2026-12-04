import { fbm2, Rng } from './rng';
import { BrickWork, Building, CityOptions, Place, Site, Tower, Town } from './site';
import { coastHeight, coastland, findTowns, townFrame, TownNeed, TownSpot } from './coastland';
import { landAt as worldLandAt, makeTilesNear, toSite, worldLand, WORLD_REACH } from './worldLand';
import { clearOfWays, GivenWay, GrowLand, GrowOptions, growWays, lineWays, Lot, Pt, splitWay } from './grown';
import { areaOf, centroidOf, chainSegments, clipAway, clipHalf, convexHull, cutAlleys, cutByBand, depthFrom, insetPoly, insideConvex, keyOf, leastWay, parted, Poly, relax, segmentIn, segmentOut, spiralSeeds, splitPoly, thicknessOf, voronoi, wound } from './city';
import { HeightField, landDetail, leastPath, smoothLine, wornLattice } from './terrain';
import { classicalArch, classicalVariations, CLOSE, dealChapel, dealDress, floorOf, footprintOf, freeAtEnds, groundOf, insetRing, offPart, partCorners, planClassical, planTimber, timberFloor, wingFrame } from './building';
import { brickCountry, dealBrickHouse, dealChurch, planBrick } from './brick';
import { Castle, castleOff, castleOfPlan, CastlePlan, CastleTower, soundWall } from './castle';
import { canalEaves, dealCanalHouse, planCanal } from './canal';

/**
 * A harbour town, laid out on a coast that was found (`coastland.ts`). The land comes first: a
 * stretch of country between the sea and the mountains, made and worn; in it, a bay with low
 * ground behind its shore. Only then is the town laid on it, and the land made over where the
 * town needs it: the square and the waterfront levelled, the streets graded, the ground under
 * each building made level, the harbour dug out and its quay and moles built, and everything
 * else left as the weather left it. Where the land was steep at the sea, the sea has cut it back
 * to cliffs.
 *
 * Everything is in the site's measures: x east, z south, the sea to the south. The house stands
 * at the head of the square on its own level ground (the forecourt is a terrace over the square),
 * and the square opens at its foot onto the waterfront and the quay. Streets run square to the
 * square, along the shore and up from it, and the blocks between them are built up: with
 * classical buildings nearest the square and the harbour, timber houses beyond, and on the edges
 * of the town, along the shore and up the slopes, shacks. Outside, fields; then woods; then hills.
 */

const smooth = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };
const round = (v: number) => Math.round(v * 10) / 10;
type Rect = { x0: number; x1: number; z0: number; z1: number };
/** How far a point is outside a rectangle, or nothing inside it. */
export const outsideRect = (r: Rect, x: number, z: number) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));
/** How far a point is outside a block of the town, or nothing inside it: a four-sided block by its corners, or else its rectangle. */
export function outsideBlock(b: Rect & { corners?: [number, number][] }, x: number, z: number): number {
  const c = b.corners;
  if (!c) return outsideRect(b, x, z);
  if (outsideRect(b, x, z) > 0) return outsideRect(b, x, z);
  let inside = true, best = Infinity;
  for (let k = 0; k < c.length; k++) {
    const [ax, az] = c[k], [bx, bz] = c[(k + 1) % c.length], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    // (The corners go round south-west, south-east, north-east, north-west, which with z southward keeps the inside where this is
    // less than nothing.)
    if (dx * (z - az) - dz * (x - ax) > 0) inside = false;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l2));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return inside ? 0 : best;
}

/** The shapes a town's square may have (see `layOutTown`): an oblong, an oval piazza, a funnel, or an irregular place. */
export type SquareShape = 'oblong' | 'oval' | 'funnel' | 'irregular';

/** Whether a point is in a polygon, by the crossings of a ray from it. */
function inRing(ring: [number, number][], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[j], [bx, bz] = ring[i];
    if ((bz > z) !== (az > z) && x < ((ax - bx) * (z - bz)) / (az - bz || 1e-9) + bx) inside = !inside;
  }
  return inside;
}

/** How far a point is outside a town's square, or nothing inside it: its outline where it has one, else its box. */
export function offSquare(t: Pick<Town, 'square'>, x: number, z: number): number {
  const s = t.square, o = s.outline;
  if (!o) return outsideRect(s, x, z);
  if (outsideRect(s, x, z) > 0) return outsideRect(s, x, z);
  if (inRing(o, x, z)) return 0;
  let best = Infinity;
  for (let k = 0; k < o.length; k++) {
    const [ax, az] = o[k], [bx, bz] = o[(k + 1) % o.length], dx = bx - ax, dz = bz - az, f = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * f, z - az - dz * f));
  }
  return best;
}
/** How far a point is inside a town's square from its edge, or less than nothing by as much as it is outside. */
export function squareDepth(t: Pick<Town, 'square'>, x: number, z: number): number {
  const s = t.square;
  if (!s.outline) return x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 ? Math.min(x - s.x0, s.x1 - x, z - s.z0, s.z1 - z) : -outsideRect(s, x, z);
  const off = offSquare(t, x, z);
  if (off > 0) return -off;
  let best = Infinity;
  const o = s.outline;
  for (let k = 0; k < o.length; k++) {
    const [ax, az] = o[k], [bx, bz] = o[(k + 1) % o.length], dx = bx - ax, dz = bz - az, f = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * f, z - az - dz * f));
  }
  return best;
}
/** Whether a point is in a town's square. */
export const inSquare = (t: Pick<Town, 'square'>, x: number, z: number) => offSquare(t, x, z) === 0;
/** A town's square as a ring of points: its outline, or the corners of its box, going round from its north-west corner. */
export const squareRing = (t: Pick<Town, 'square'>): [number, number][] => t.square.outline ?? [[t.square.x0, t.square.z0], [t.square.x1, t.square.z0], [t.square.x1, t.square.z1], [t.square.x0, t.square.z1]];

/**
 * The outline of a square of the shape given, within its box: its north side always the box's whole breadth, against the house's
 * terrace and the lanes beside it, and the rest as the shape has it, coming down to the box's south side at the stair's middle
 * (`mid`), where the way out of it goes on south. Going round from the north-west corner, east first.
 */
function squareOutline(shape: SquareShape, b: Rect, mid: number, rng: Rng): [number, number][] | undefined {
  const W = b.x1 - b.x0, D = b.z1 - b.z0, r = (v: number) => Math.round(v * 10) / 10;
  const out: [number, number][] = [[b.x0, b.z0], [b.x1, b.z0]];
  if (shape === 'oblong') return undefined;
  if (shape === 'oval') {
    // (A piazza: half an ellipse below the terrace, as broad as the box and as deep.)
    const cx = (b.x0 + b.x1) / 2;
    for (let k = 1; k < 24; k++) { const a = (Math.PI * k) / 24; out.push([cx + (W / 2) * Math.cos(a), b.z0 + D * Math.sin(a)]); }
  } else if (shape === 'funnel') {
    // (Narrowing towards the sea, to half the breadth or so, or widening to it from a north side only so broad as the terrace and its lanes need.)
    if (rng.chance(0.5)) { const w = W * rng.range(0.38, 0.6); out.push([Math.min(b.x1, mid + w / 2), b.z1], [Math.max(b.x0, mid - w / 2), b.z1]); }
    else { const pinch = W * rng.range(0.12, 0.2); out.push([b.x1 - pinch, b.z0 + D * rng.range(0.25, 0.4)], [b.x1, b.z1], [b.x0, b.z1], [b.x0 + pinch, b.z0 + D * rng.range(0.25, 0.4)]); }
  } else {
    // (Irregular: down the east side, along the south and up the west, each corner pulled in by its own amount, a corner or two left out.)
    const j = () => rng.range(0, 0.22);
    const pts: [number, number][] = [
      [b.x1 - W * j() * 0.5, b.z0 + D * rng.range(0.3, 0.55)],
      [b.x1 - W * j(), b.z1 - D * j()],
      [mid + rng.range(-3, 3), b.z1],
      [b.x0 + W * j(), b.z1 - D * j()],
      [b.x0 + W * j() * 0.5, b.z0 + D * rng.range(0.3, 0.55)],
    ];
    out.push(...pts.filter((_, k) => k === 2 || !rng.chance(0.25)));
  }
  return out.map(([x, z]) => [r(x), r(z)]);
}

/** The nearest point of a line of points `[x, z, y]` to a point: how far off it, and the line's height there. */
export function nearLine(line: [number, number, number][], x: number, z: number): { off: number; y: number } {
  let off = Infinity, y = 0;
  for (let k = 0; k + 1 < line.length; k++) {
    const [ax, az, ay] = line[k], [bx, bz, by] = line[k + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l2)), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < off) { off = d; y = ay + (by - ay) * t; }
  }
  return { off, y };
}

/** A point of a building in its own measures: `u` across its front from its middle (to the right as one faces it), `v` back from its front. */
export function inBuilding(b: Building, x: number, z: number): { u: number; v: number } {
  const t = b.turn ?? (b.faces === 'w' ? Math.PI : 0), fx = Math.cos(t), fz = Math.sin(t), dx = x - b.x, dz = z - b.z;
  // (Its front faces (fx, fz); the right hand of one who stands before it, facing it, is (fz, -fx).)
  return { u: dx * fz - dz * fx, v: b.d / 2 - (dx * fx + dz * fz) };
}

/** How far a point is outside a building's walls, wings and all, or nothing within them. */
export function outsideBuilt(b: Building, x: number, z: number): number {
  const { u, v } = inBuilding(b, x, z);
  let best = Infinity;
  for (const r of footprintOf(b)) best = Math.min(best, offPart(r, u, v));
  return best;
}

/** Where a point of a building's own measures is in the site. */
export function fromBuilding(b: Building, u: number, v: number): [number, number] {
  const t = b.turn ?? (b.faces === 'w' ? Math.PI : 0), fx = Math.cos(t), fz = Math.sin(t), out = b.d / 2 - v;
  return [b.x + fx * out + fz * u, b.z + fz * out - fx * u];
}

// ---- the land

/** The height of the frame's land at a point of the site, before anything is done to it here. */
export function frameAt(t: Town, floor: number, x: number, z: number, out = 0): number {
  const r = t.terrain, [u, v] = townFrame(r, (t.quay.x0 + t.quay.x1) / 2, t.quay.z, x, z);
  // (In a world, the world's land, whose sea is at nought as the frame's is: its tiles of five metres near, its lattice beyond.)
  if (r.world) return worldLandAt(worldLand(r.world), u, v) - r.base + floor;
  return coastHeight(coastland(r.seed), u, v, out) - r.base + floor;
}

/**
 * Where a town stands in a world (`?world=w2&place=town&n=2`): at the world's `n`th coastal town, found there on the world's lattice
 * of eight metres for a house of middling size (`findCoastalTowns` in `world.ts`). Its tiles of five metres made first, if this is
 * where the world was made; then looked for again on them, within a few hundred metres, for this house; the best spot there nearest
 * the world's is taken, or failing any, the world's own.
 */
function inWorldSpot(inWorld: { seed: string; n: number }, need: TownNeed, rng: Rng, strict = false): { seed: number; spot: TownSpot; world: string } | null {
  const land = worldLand(inWorld.seed), q = land.places.find((o) => o.kind === 'coast' && o.n === inWorld.n);
  if (!q?.town) throw new Error(`world ${inWorld.seed} has no coastal town ${inWorld.n}`);
  for (const _ of makeTilesNear(land, q.x, q.z, WORLD_REACH)) { /* (each a second or two) */ }
  // (A lattice of five metres about it, as far as the search reaches round a spot it judges, and three hundred metres more each way.)
  const cell = 5, M = 120, half = M * cell + 300, n = Math.round((2 * half) / cell) + 1;
  const f = new HeightField(q.x - half, q.z - half, cell, n, n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) f.data[j * n + i] = worldLandAt(land, f.x0 + i * cell, f.z0 + j * cell);
  const spots = findTowns({ inner: f }, need, rng, undefined, { margin: M });
  const near = spots.filter((s) => Math.hypot(s.u - q.x, s.v - q.z) < 300).sort((a, b) => Math.hypot(a.u - q.x, a.v - q.z) - Math.hypot(b.u - q.x, b.v - q.z) || b.score - a.score);
  if (strict && !near.length) return null;
  return { seed: 0, spot: near[0] ?? q.town, world: inWorld.seed };
}

/** How the town's own land is made fine and worn again. */
export const TOWN_WEAR = {
  detail: 1.7, spare: 0.45,
  wear: {
    cut: 6, fill: 3,
    water: { drops: 1.1, life: 60, inertia: 0.1, capacity: 0.6, erode: 0.12, deposit: 0.2, evaporate: 0.015, gravity: 4, radius: 2, most: 0.5 },
    frost: { passes: 2, repose: 1.4, rate: 0.35 },
  },
};

const NATURAL = new WeakMap<Town, { sig: number[]; field: HeightField }>();
/**
 * The town's land as the weather left it: the frame's land made fine and worn again, and then cut back by the sea. The sea eats into
 * the land along the coast by a few metres to twenty or more, more in some stretches than others; where the land rose steeply from
 * the water that leaves a cliff, where it was low a strip of shore is lost and nothing else. Not along the harbour's stretch, where
 * the town has kept the shore.
 */
export function naturalLand(t: Town, floor: number): HeightField {
  const r = t.terrain, had = NATURAL.get(t), sig = [floor, r.seed, r.u, r.v, r.turn, r.base, r.cell, t.land.x0, t.land.z0, t.quay.x0, t.quay.x1];
  if (had && had.sig.every((v, k) => v === sig[k])) return had.field;
  const cell = r.cell, L = t.land, nx = Math.round((L.x1 - L.x0) / cell) + 1, nz = Math.round((L.z1 - L.z0) / cell) + 1, W = TOWN_WEAR;
  const keep = (x: number, z: number) => (frameAt(t, floor, x, z) < t.sea - 1 ? 1 : W.spare);
  const shape = (x: number, z: number) => { const y = frameAt(t, floor, x, z); return y + W.detail * landDetail(x, z, 110, r.seed) * smooth((y - t.sea + 1) / 3); };
  const f = wornLattice(L.x0, L.z0, cell, nx, nz, shape, new Rng(`town-land/${r.seed}/${r.u}/${r.v}`), W.wear, keep, 8);
  // The sea's cut: how far each point lies from open water, by two sweeps of the lattice.
  const D = new Float32Array(nx * nz), d1 = cell, d2 = cell * Math.SQRT2;
  for (let k = 0; k < nx * nz; k++) D[k] = f.data[k] < t.sea - 0.2 ? 0 : 1e6;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (!D[k]) continue; let m = D[k]; if (i > 0) m = Math.min(m, D[k - 1] + d1); if (j > 0) { m = Math.min(m, D[k - nx] + d1); if (i > 0) m = Math.min(m, D[k - nx - 1] + d2); if (i < nx - 1) m = Math.min(m, D[k - nx + 1] + d2); } D[k] = m; }
  for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; if (!D[k]) continue; let m = D[k]; if (i < nx - 1) m = Math.min(m, D[k + 1] + d1); if (j < nz - 1) { m = Math.min(m, D[k + nx] + d1); if (i < nx - 1) m = Math.min(m, D[k + nx + 1] + d2); if (i > 0) m = Math.min(m, D[k + nx - 1] + d2); } D[k] = m; }
  const qx = (t.quay.x0 + t.quay.x1) / 2, half = (t.quay.x1 - t.quay.x0) / 2;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, x = L.x0 + i * cell, z = L.z0 + j * cell;
    if (D[k] > 40) continue;
    // (How far the sea has eaten in here: by stretches some tens of metres long; nothing along the harbour, and nothing near the
    // lattice's edge, where the land meets the frame's.)
    const edge = Math.min(x - L.x0, L.x1 - x, z - L.z0, L.z1 - z);
    const eat = (5 + 24 * smooth((fbm2(x / 70 + 3.3, z / 70, 3, r.seed % 997) - 0.35) / 0.3)) * smooth((Math.abs(x - qx) - half - 50) / 70) * smooth((edge - 20) / 40);
    if (D[k] < eat) f.data[k] = Math.min(f.data[k], t.sea - 0.9 - (eat - D[k]) * 0.3 + (fbm2(x / 4, z / 4, 2, 5) - 0.5) * 0.8);
  }
  NATURAL.set(t, { sig, field: f });
  return f;
}

const MADE = new WeakMap<Town, { sig: number[]; field: HeightField }>();
/** The town's land with what has been made on it: the land as found, graded, levelled and dug where the town needed it (`makeLand`). */
export function townLand(t: Town, floor: number): HeightField {
  const had = MADE.get(t), sig = [floor, t.terrain.seed, t.terrain.u, t.buildings.length, t.streets.length, t.shacks.length, t.storehouses.length, t.level.x0, t.level.z0];
  if (had && had.sig.every((v, k) => v === sig[k])) return had.field;
  const field = makeLand(t, floor, t.level);
  MADE.set(t, { sig, field });
  return field;
}

/** The height of the ground at a point of the site: the town's land where it was made, the frame's beyond. */
export function townGround(t: Town, floor: number, x: number, z: number): number {
  const f = townLand(t, floor);
  if (!f.holds(x, z)) return frameAt(t, floor, x, z);
  return terraceGround(t, floor, f, x, z) ?? f.smoothAt(x, z);
}

/**
 * How far from the house's terrace's walled edges the ground is made sharp, metres: past where the land's smooth reading of its
 * lattice (two cells either way, three metres) and the house's ease outside its edge (0.8 metres) reach.
 */
const SHARP = 4;

/**
 * The ground at the house's terrace's walled edges, made sharp: its floor inside, and outside the land carried straight in from
 * `SHARP` out, as it slopes there, to the edge. (The land is a lattice of a metre and a half read smoothly, and the ground under the
 * terrace's wall fell to the square over three metres about its edge: in front of the wall's foot it stood up to two thirds of a
 * metre over the square, and behind the balustrade up to a metre under the floor.) Nothing where the point is not near such an edge.
 */
function terraceGround(t: Town, floor: number, f: HeightField, x: number, z: number): number | null {
  const lv = t.level;
  if (x < lv.x0 - SHARP || x > lv.x1 + SHARP || z < lv.z0 || z > lv.z1 + SHARP) return null;
  const w = terraceWalls(t, floor);
  // (Carried in along the edge's normal from `SHARP` and a cell further, by no more than half a metre either way.)
  const carried = (ex: number, ez: number, dx: number, dz: number, u: number) => {
    const a = f.smoothAt(ex + dx * SHARP, ez + dz * SHARP), b = f.smoothAt(ex + dx * (SHARP + f.cell), ez + dz * (SHARP + f.cell));
    return a + Math.max(-0.5, Math.min(0.5, ((a - b) * (SHARP - u)) / f.cell));
  };
  if (z > lv.z1) return carried(x, lv.z1, 0, 1, z - lv.z1);
  if (x < lv.x0) return z >= w.west ? carried(lv.x0, z, -1, 0, lv.x0 - x) : null;
  if (x > lv.x1) return z >= w.east ? carried(lv.x1, z, 1, 0, x - lv.x1) : null;
  return lv.z1 - z < SHARP || (z >= w.west && x - lv.x0 < SHARP) || (z >= w.east && lv.x1 - x < SHARP) ? floor : null;
}

const WALLS = new WeakMap<Town, { field: HeightField; walls: { west: number; east: number } }>();
/**
 * Where the house's terrace is walled: all along its front, and down each side from the front back to `west` and `east` (z), as
 * far as the land beside it lies lower than its floor by a third of a metre, a metre and a fifth out (where a side has no wall, its z
 * lies past the front). The town's builder stands its walls there, and the ground is made sharp there (`terraceGround`). (Kept with
 * the land it was read from, which is made again when the town changes.)
 */
export function terraceWalls(t: Town, floor: number): { west: number; east: number } {
  const lv = t.level, f = townLand(t, floor), had = WALLS.get(t);
  if (had && had.field === f) return had.walls;
  const back = (side: number) => {
    const x = side < 0 ? lv.x0 : lv.x1;
    // (The land beside read as `terraceGround` reads it there, carried in from `SHARP` out.)
    const beside = (z: number) => { const a = f.smoothAt(x + side * SHARP, z), b = f.smoothAt(x + side * (SHARP + f.cell), z); return a + Math.max(-0.5, Math.min(0.5, ((a - b) * (SHARP - 1.2)) / f.cell)); };
    let z1 = lv.z1;
    while (z1 > lv.z0 + 1 && floor - beside(z1 - 1) > 0.3) z1 -= 1;
    return lv.z1 - z1 < 1 ? lv.z1 + 1 : z1;
  };
  const walls = { west: back(-1), east: back(1) };
  WALLS.set(t, { field: f, walls });
  return walls;
}

/** The ground of the square at a point: falling from its north side to its south. */
export const squareY = (t: Town, z: number) => { const s = t.square; return s.yN + (s.yS - s.yN) * Math.min(1, Math.max(0, (z - s.z0) / (s.z1 - s.z0))); };
/** The waterfront's ground: from the quay's top at its edge, rising to the square's foot (or the street's) at its back. */
const apronY = (t: Town, back: number, z: number) => t.quay.y + (back - t.quay.y) * smooth((t.quay.z - z) / t.quay.apron);

/** Whether a point is in the harbour's water, inside the moles and before the quay. */
export function inHarbour(t: Town, x: number, z: number): boolean {
  if (t.harbour) {
    // (Within its outline: the quay's edge, the moles and the mouths between their heads.)
    if (z < t.quay.z) return false;
    let inside = false;
    const h = t.harbour;
    for (let a = 0, c = h.length - 1; a < h.length; c = a++) { const [xa, za] = h[a], [xc, zc] = h[c]; if ((za > z) !== (zc > z) && x < ((xc - xa) * (z - za)) / (zc - za) + xa) inside = !inside; }
    return inside;
  }
  if (z < t.quay.z || x < t.quay.x0 - 2 || x > t.quay.x1 + 2) return false;
  // (Between the two moles' lines, which run out from the quay's ends and turn in towards each other.)
  const [w, e] = t.moles;
  const reach = (m: Town['moles'][number]) => m.line[m.line.length - 1][1];
  return z < Math.max(reach(w), reach(e)) + 1 && x > lineX(w.line, z) && x < lineX(e.line, z);
}
/**
 * Where a point is beside the town's river, if it has one: how far from its middle line, half its breadth there, its water's level
 * there, whether it runs between walls there, and how far along its line (the index of the stretch, and the share of it).
 */
export function riverAt(t: Town, x: number, z: number): { off: number; half: number; y: number; walled: boolean; k: number; along: number } {
  const r = t.river;
  if (!r) return { off: Infinity, half: 0, y: 0, walled: false, k: 0, along: 0 };
  let off = Infinity, best = 0, share = 0;
  for (let k = 0; k + 1 < r.line.length; k++) {
    const [ax, az] = r.line[k], [bx, bz] = r.line[k + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const tt = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l2)), d = Math.hypot(x - ax - dx * tt, z - az - dz * tt);
    if (d < off) { off = d; best = k; share = tt; }
  }
  const k = best, k1 = Math.min(r.line.length - 1, k + 1);
  return { off, half: (r.width[k] * (1 - share) + r.width[k1] * share) / 2, y: r.line[k][2] * (1 - share) + r.line[k1][2] * share, walled: r.walled[k] && r.walled[k1], k, along: share };
}

/** Where a mole's line crosses a given z (its x there, or its nearest end's). */
function lineX(line: [number, number][], z: number): number {
  for (let k = 0; k + 1 < line.length; k++) {
    const [ax, az] = line[k], [bx, bz] = line[k + 1];
    if ((z - az) * (z - bz) <= 0 && Math.abs(bz - az) > 0.5) return ax + ((bx - ax) * (z - az)) / (bz - az);
  }
  return line[0][0];
}

/**
 * The land made: the land as found (`naturalLand`), and over it what the town did. Inside the town the ground is graded: the land
 * smoothed over a few tens of metres, so that streets climb evenly, and never lower than a little over the quay. The square is
 * laid level across and falling gently to the sea; the waterfront falls from it to the quay's top; the house's ground is level at
 * the forecourt's floor; each building stands on ground made level under it; the streets are at their own levels; the harbour is
 * dug out before the quay; tracks and paths are cut and made up to their lines.
 */
function makeLand(t: Town, floor: number, house: Rect): HeightField {
  const N = naturalLand(t, floor), cell = N.cell, nx = N.nx, nz = N.nz;
  const M = new HeightField(N.x0, N.z0, cell, nx, nz);
  M.data.set(N.data);
  // The grade: the land smoothed by a box some twenty-five metres across, twice.
  const G = N.data.slice(), tmp = new Float32Array(G.length), R = Math.round(12 / cell);
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < nz; j++) { let s = 0; for (let i = -R; i <= R; i++) s += G[j * nx + Math.min(nx - 1, Math.max(0, i))]; for (let i = 0; i < nx; i++) { tmp[j * nx + i] = s / (2 * R + 1); s += G[j * nx + Math.min(nx - 1, i + R + 1)] - G[j * nx + Math.max(0, i - R)]; } }
    for (let i = 0; i < nx; i++) { let s = 0; for (let j = -R; j <= R; j++) s += tmp[Math.min(nz - 1, Math.max(0, j)) * nx + i]; for (let j = 0; j < nz; j++) { G[j * nx + i] = s / (2 * R + 1); s += tmp[Math.min(nz - 1, j + R + 1) * nx + i] - tmp[Math.max(0, j - R) * nx + i]; } }
  }
  const low = t.quay.y + 0.25;
  // What the town covers, and how near: its blocks, its streets, its square and waterfront, with a margin eased into the land.
  const sq = t.square, ap = { x0: t.quay.x0, x1: t.quay.x1, z0: t.quay.z - t.quay.apron, z1: t.quay.z };
  // (How near the town each point is, laid item by item over the points about each, so that each point is not asked of every street.)
  const W = new Float32Array(nx * nz);
  const over = (r: Rect, pad: number, d: (x: number, z: number) => number) => {
    const i0 = Math.max(0, Math.floor((r.x0 - pad - N.x0) / cell)), i1 = Math.min(nx - 1, Math.ceil((r.x1 + pad - N.x0) / cell));
    const j0 = Math.max(0, Math.floor((r.z0 - pad - N.z0) / cell)), j1 = Math.min(nz - 1, Math.ceil((r.z1 + pad - N.z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * nx + i; if (W[k] < 1) W[k] = Math.max(W[k], 1 - smooth((d(N.x0 + i * cell, N.z0 + j * cell) - 2) / 12)); }
  };
  for (const r of [...t.blocks, ap]) over(r, 16, (x, z) => outsideBlock(r, x, z));
  // (In a grown town the low ground behind the waterfront is made up to the quay's level all along it, as the grid's front blocks
  // have it made up: between its houses it lay at the water's edge, and was drawn as a beach behind the quay.)
  if (t.plan === 'grown' || t.plan === 'city') { const back = { x0: ap.x0, x1: ap.x1, z0: ap.z0 - 24, z1: ap.z0 }; over(back, 16, (x, z) => outsideRect(back, x, z)); }
  over(sq, 16, (x, z) => offSquare(t, x, z));
  for (const s of t.streets) if (s.kind === 'street' || s.kind === 'lane') for (let k = 0; k + 1 < s.line.length; k++) {
    const seg = [s.line[k], s.line[k + 1]], half = s.width / 2;
    over({ x0: Math.min(seg[0][0], seg[1][0]), x1: Math.max(seg[0][0], seg[1][0]), z0: Math.min(seg[0][1], seg[1][1]), z1: Math.max(seg[0][1], seg[1][1]) }, half + 16, (x, z) => nearLine(seg, x, z).off - half);
  }
  for (let k = 0; k < nx * nz; k++) if (W[k] > 0) M.data[k] = N.data[k] + (Math.max(low, G[k]) - N.data[k]) * W[k];
  // (Read from here on through a function of the point, so that each thing made below is laid over what is made before it.)
  const ease = (k: number, to: number, w: number) => { M.data[k] += (to - M.data[k]) * Math.min(1, Math.max(0, w)); };
  const each = (r: Rect, pad: number, fn: (k: number, x: number, z: number) => void) => {
    const i0 = Math.max(0, Math.floor((r.x0 - pad - N.x0) / cell)), i1 = Math.min(nx - 1, Math.ceil((r.x1 + pad - N.x0) / cell));
    const j0 = Math.max(0, Math.floor((r.z0 - pad - N.z0) / cell)), j1 = Math.min(nz - 1, Math.ceil((r.z1 + pad - N.z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * nx + i, N.x0 + i * cell, N.z0 + j * cell);
  };
  const boxOf = (line: [number, number, number][] | [number, number][]): Rect => ({ x0: Math.min(...line.map((p) => p[0])), x1: Math.max(...line.map((p) => p[0])), z0: Math.min(...line.map((p) => p[1])), z1: Math.max(...line.map((p) => p[1])) });
  // Tracks and paths, cut and made up to their own line across their breadth, and eased into the land beside.
  for (const s of t.streets) if (s.kind === 'track' || s.kind === 'path') each(boxOf(s.line), s.width + 6, (k, x, z) => { const n = nearLine(s.line, x, z); ease(k, n.y, 1 - smooth((n.off - s.width / 2 - 0.4) / 4.5)); });
  // Streets and lanes, at their own levels.
  for (const s of t.streets) if (s.kind === 'street' || s.kind === 'lane') each(boxOf(s.line), s.width + 4, (k, x, z) => { const n = nearLine(s.line, x, z); ease(k, n.y, 1 - smooth((n.off - s.width / 2 - 0.3) / 3)); });
  // A city's citadel: its bailey levelled at its floor, and the land about the foot of its curtain eased to it over eight metres.
  if (t.citadel) {
    const c = t.citadel.castle, fl = t.citadel.floor;
    each(boxOf(c.wall), 12, (k, x, z) => { const off = castleOff(c, x, z); ease(k, fl - 0.03, off <= 0 ? 1 : 1 - smooth((off - 1) / 8)); });
  }
  // The waterfront and the square.
  each(ap, 4, (k, x, z) => { const d = outsideRect(ap, x, z); const back = x > sq.x0 && x < sq.x1 && sq.z1 > ap.z0 - 0.5 ? sq.yS : Math.max(low, G[k]); ease(k, apronY(t, back, Math.max(ap.z0, Math.min(ap.z1, z))), 1 - smooth(d / 3)); });
  each(sq, 4, (k, x, z) => ease(k, squareY(t, z), 1 - smooth(offSquare(t, x, z) / 2.5)));
  // The house's level ground, at the forecourt's floor; the square comes up to the terrace's wall.
  // (Its wall stands along its front and down its sides as far as the lanes beside it are lower: the land is not eased into them.)
  each(house, 6, (k, x, z) => ease(k, floor, 1 - smooth((outsideRect(house, x, z) - (z > house.z1 || x < house.x0 || x > house.x1 ? 0 : 1)) / (z > house.z1 || x < house.x0 || x > house.x1 ? 0.8 : 5))));
  // The ground under each building, made level, with a margin; and under each shack that does not stand on posts.
  for (const b of t.buildings) {
    const y = b.y ?? floor, pad = Math.max(b.w, b.d + Math.max(0, ...(b.wings ?? []).map((g) => g.length)));
    // (Falling along its front as its dress says, where a classical building stands on a street that falls.)
    each({ x0: b.x - pad, x1: b.x + pad, z0: b.z - pad, z1: b.z + pad }, 2, (k, x, z) => { const p = b.dress?.fall ? inBuilding(b, x, z) : null; ease(k, y + (p ? groundOf(b, p.v, p.u) : 0), 1 - smooth((outsideBuilt(b, x, z) - 0.4) / 1.6)); });
    // (Behind a carriage way the yard comes up or down to its floor over a few strides.)
    const arch = b.arch ? classicalArch(b) : null;
    if (arch) each({ x0: b.x - pad - 8, x1: b.x + pad + 8, z0: b.z - pad - 8, z1: b.z + pad + 8 }, 0, (k, x, z) => {
      const { u, v } = inBuilding(b, x, z);
      if (v > b.d - 0.5 && v < b.d + 9) ease(k, y, (1 - smooth((v - b.d - 2.5) / 5)) * (1 - smooth((Math.abs(u - arch.u) - arch.w / 2 - 0.6) / 1.8)));
    });
  }
  for (const s of t.shacks) if (!s.stilts) each({ x0: s.x - s.w, x1: s.x + s.w, z0: s.z - s.w, z1: s.z + s.w }, 3, (k, x, z) => ease(k, s.y, 1 - smooth((Math.hypot(x - s.x, z - s.z) - Math.max(s.w, s.d) * 0.6) / 2)));
  // The storehouses' quays: the ground behind the line made up to its top, and before it dug out to the water. (Not beyond the line's
  // ends: there the side of its last stretch that the sea is on says nothing of where the water is, and the dig reached in under a
  // house of the town six metres from the wharf's end and left it standing in the sea.)
  for (const w of t.wharves) {
    each(boxOf(w.line), 14, (k, x, z) => {
      let best = Infinity, sea2 = false, past = false;
      for (let i = 0; i + 1 < w.line.length; i++) {
        const [ax, az] = w.line[i], [bx, bz] = w.line[i + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, along = ((x - ax) * dx + (z - az) * dz) / l2, f = Math.min(1, Math.max(0, along));
        const d = Math.hypot(x - ax - dx * f, z - az - dz * f);
        if (d < best) { best = d; sea2 = dx * (z - az) - dz * (x - ax) > 0; past = (i === 0 && along < 0) || (i + 2 === w.line.length && along > 1); }
      }
      if (sea2 && !past && best > 0.2 && best < 9) M.data[k] = Math.min(M.data[k], t.sea - 1.8);
      else if (!sea2 && best < 4) ease(k, w.y, 1 - smooth((best - 2.5) / 1.5));
    });
  }
  for (const s of t.storehouses) {
    const fx = Math.cos(s.turn), fz = Math.sin(s.turn);
    each({ x0: s.x - s.d, x1: s.x + s.d, z0: s.z - s.d, z1: s.z + s.d }, 3, (k, x, z) => {
      const dx = x - s.x, dz = z - s.z, f = dx * fx + dz * fz, a = -dx * fz + dz * fx;
      // (Its own ground, and the deck before it to the quay's edge.)
      const out = Math.hypot(Math.max(Math.abs(a) - s.w / 2 - 0.4, 0), Math.max(-f - s.d / 2 - 0.4, 0, f - s.d / 2 - 2.6));
      ease(k, s.y, 1 - smooth((out - 0.2) / 1.8));
    });
  }
  // The outlook: level ground on the headland.
  if (t.outlook) { const o = t.outlook; each({ x0: o.x - 8, x1: o.x + 8, z0: o.z - 8, z1: o.z + 8 }, 4, (k, x, z) => ease(k, o.y, 1 - smooth((Math.hypot(x - o.x, z - o.z) - 5.5) / 4))); }
  // The river: its bed cut under its water, deep between walls in the town and shallower in the hills, where banks of earth slope
  // down to it; under every bridge too (the way was laid across above, and the bridge carries it over).
  if (t.river) {
    const rv = t.river, reach = Math.max(...rv.width) / 2 + 8;
    each(boxOf(rv.line), reach, (k, x, z) => {
      const r = riverAt(t, x, z);
      if (r.off > r.half + 7) return;
      const bed = r.y - (r.walled ? 1.7 : 0.9) - 0.3 * smooth(1 - r.off / Math.max(1, r.half));
      if (r.off < r.half + (r.walled ? 0.4 : 0)) M.data[k] = Math.min(M.data[k], bed);
      else if (!r.walled) M.data[k] = Math.min(M.data[k], r.y + 0.3 + (M.data[k] - r.y - 0.3) * smooth((r.off - r.half) / 6));
    });
  }
  // The harbour, dug out to a depth that ships can lie in, before the quay's edge and inside the moles.
  const hb = t.harbour ?? t.moles.flatMap((m) => m.line);
  each({ x0: Math.min(t.quay.x0, ...hb.map((p) => p[0])) - 4, x1: Math.max(t.quay.x1, ...hb.map((p) => p[0])) + 4, z0: t.quay.z - 1, z1: Math.max(...hb.map((p) => p[1])) + 6 }, 0, (k, x, z) => {
    if (inHarbour(t, x, z)) M.data[k] = Math.min(M.data[k], t.sea - 3.6 + (fbm2(x / 9, z / 9, 2, 3) - 0.5) * 0.6);
  });
  return M;
}

// ---- the layout

/** A classical building of the town's kind, as wide as its bays make it: `bays` across, its storeys and look from `rng`. */
function classical(rng: Rng, bays: number, d: number, colour: [number, number, number]): Omit<Building, 'x' | 'z' | 'faces'> {
  const storeys = rng.pick([2, 3, 3, 3, 4, 4, 5]), tall = rng.fork('heights');
  const heights = [round(tall.range(3.4, 4.2)), round(tall.range(3.8, 4.8)), ...Array.from({ length: storeys - 2 }, (_, n) => round(tall.range(2.9, 3.4) - n * 0.1))];
  // (About one in three is of bare brick, half of those with their dressings in stucco; from a stream of its own, so that nothing else changes.)
  const bk = rng.fork('brick'), brick = bk.chance(0.32) ? (bk.chance(0.5) ? 'stucco' as const : 'bare' as const) : undefined;
  return { style: 'imperial', w: round(bays * 2.55 + 1.6), d: round(d), storeys, heights, bays, colour, portico: bays >= 7 || (bays === 5 && rng.chance(0.4)), ...(brick ? { brick } : {}) };
}
/** How high a building's walls rise over the ground before its door: to its eaves. */
function eavesOf(b: Building): number {
  return b.style === 'imperial' ? floorOf(b, b.storeys) : b.style === 'timber' ? timberFloor(b, b.storeys) : b.style === 'canal' ? canalEaves(b) : (b.basement ?? 1.1) + b.heights.reduce((sum, h) => sum + h, 0);
}

/**
 * How high a building stands over its own ground, to the top of its roof, reckoned generously: its eaves, and over them a roof as
 * steep as its kind's are (a gable is about as high as half its breadth, a classical roof lower), and any tower on its corners.
 * A cathedral is made higher than the highest of these about the square (`cathedral.ts`).
 */
export function buildingHeight(b: Building): number {
  const eaves = eavesOf(b), span = Math.min(b.w, b.d), storey = b.heights.length ? b.heights.reduce((s, h) => s + h, 0) / b.heights.length : 3.5;
  const roof = span / 2 * (b.style === 'imperial' || b.style === 'wooden' ? 0.6 : 1.1);
  const tower = Math.max(0, ...(b.towers ?? []).map((t) => t.extra * storey + t.size * 0.7));
  return Math.max(eaves + roof, eaves + tower);
}

/** A timber house of the town's kind: narrow to the street, gable or eaves to it, two to four storeys. */
function timber(rng: Rng, w: number, d: number, colour: [number, number, number]): Omit<Building, 'x' | 'z' | 'faces'> {
  const storeys = rng.pick([2, 2, 3, 3, 3, 4]), tall = rng.fork('heights');
  const heights = [round(tall.range(2.6, 3.3)), ...Array.from({ length: storeys - 1 }, (_, n) => round(tall.range(2.35, 2.9) - n * 0.1))];
  return { style: 'timber', w: round(w), d: round(d), storeys, heights, bays: w > 7.4 ? 3 : 2, colour, jetty: round(rng.range(0.3, 0.45)), gable: rng.chance(0.65) };
}
/** A classical house of wood: one storey, now and then two, on a basement of granite, with an attic lit by dormers. */
function wooden(rng: Rng, w: number, d: number): Omit<Building, 'x' | 'z' | 'faces'> {
  const storeys = rng.chance(0.25) ? 2 : 1, tall = rng.fork('heights');
  const heights = storeys === 1 ? [round(tall.range(3.1, 3.6))] : [round(tall.range(3.0, 3.4)), round(tall.range(2.8, 3.2))];
  return {
    style: 'wooden', w: round(w), d: round(d), storeys, heights, bays: Math.max(3, Math.round((w - 2) / 2.2)), colour: rng.pick(BOARDS),
    basement: round(rng.range(0.8, 1.5)), endDoor: rng.chance(0.5) ? -1 : 1, dormers: rng.int(0, w > 14 ? 3 : 2),
  };
}
/** The paint of weatherboards: ochre, red ochre, yellow, a grey-green, grey, a faded pink. */
const BOARDS: [number, number, number][] = [[0.8, 0.55, 0.18], [0.78, 0.52, 0.2], [0.55, 0.2, 0.12], [0.86, 0.72, 0.36], [0.62, 0.68, 0.58], [0.72, 0.74, 0.72], [0.85, 0.6, 0.52]];
const WASHES: [number, number, number][] = [[0.86, 0.8, 0.66], [0.82, 0.62, 0.3], [0.78, 0.5, 0.44], [0.55, 0.66, 0.74], [0.6, 0.68, 0.5], [0.88, 0.87, 0.82], [0.74, 0.36, 0.26]];
const STUCCO: [number, number, number][] = [[0.9, 0.76, 0.42], [0.86, 0.62, 0.56], [0.62, 0.74, 0.62], [0.6, 0.68, 0.78], [0.88, 0.84, 0.72], [0.92, 0.82, 0.6]];

/**
 * Lays out a town round a house whose forecourt is `meadow` and whose door is at `doorX` in the forecourt's north side. Fills in the
 * site's `town`, `grounds`, `track` and `paths`. A town is always laid on land that was found: when only the house is being judged
 * (`worn` false), nothing is laid but the box the town would have.
 */
export function layOutTown(site: Site, meadow: Place, doorX: number, rng: Rng, worn = false, inWorld?: { seed: string; n: number }, planAsked?: NonNullable<Town['plan']>, cityAsked?: Partial<CityOptions>): void {
  const T = site.wallThickness, F = meadow.floor;
  const others = site.places.filter((q) => q !== meadow);
  site.stands = 'free';
  const house = { x0: Math.min(...others.map((q) => q.x0)) - T, x1: Math.max(...others.map((q) => q.x1)) + T, z0: Math.min(...others.map((q) => q.z0)) - T, z1: meadow.z1 };
  const level = { x0: round(Math.min(house.x0, meadow.x0) - 3), x1: round(Math.max(house.x1, meadow.x1) + 3), z0: round(house.z0 - 4), z1: meadow.z1 };
  // The square, as broad as the house's ground and a lane either side; the stair from the forecourt into it; the waterfront.
  const dims = rng.fork('dims');
  const Wsq = round(Math.max(dims.range(50, 66), level.x1 - level.x0 + 12)), Dsq = round(dims.range(38, 52)), apron = round(dims.range(10, 13));
  let run = round(dims.range(6.5, 9.5));
  // Or, two towns in five, `city`, laid out as watabou's cities are: wards cut from the land about the square, the streets between
  // them, the main ones from where the roads come in, and the wards' blocks cut by alleys (`layOutCity`, below). A town may still be
  // asked to grow as a village does (`grown`, `layOutGrown`), which harbour towns did before; villages are grown so. (From a stream
  // of its own, so that the others' plans are as they were.)
  type PlanKind = NonNullable<Town['plan']>;
  const pq = rng.fork('plan');
  const gridKind: PlanKind = pq.pick(['planned', 'shore', 'shore', 'fan', 'fan', 'old', 'old'] as PlanKind[]);
  const planKind: PlanKind = planAsked ?? (rng.fork('grown plan').chance(0.4) ? 'city' : gridKind);
  // A city's settings, as watabou's generator offers them: those asked for, and the rest dealt (from a stream of their own). Small,
  // unless a larger one is asked for: a city of more is heavier to draw than any place has been.
  const city: CityOptions | null = (() => {
    if (planKind !== 'city') return null;
    const cq0 = rng.fork('city options'), a = cityAsked ?? {};
    const walls = cq0.chance(0.35), citadel = cq0.chance(0.3), urbanCastle = cq0.chance(0.3), greens = cq0.chance(0.35), shantytown = cq0.chance(0.5);
    return {
      size: a.size ?? 'small', walls: a.walls ?? walls, citadel: a.citadel ?? (a.urbanCastle || citadel), urbanCastle: a.urbanCastle ?? urbanCastle,
      river: false, greens: a.greens ?? greens, shantytown: a.shantytown ?? shantytown, gates: a.gates ?? -1, temple: true, plaza: true, coast: true,
    };
  })();
  // Where the square stands, and what shape it is. A planned town's square opens onto the waterfront straight below the house, as it
  // always has. A grown town's need not: as watabou's villages put their square where the place is thickest by its main way, and
  // shape it to the land, a grown town's square may stand back up the slope from the harbour, a main street coming up to it from the
  // waterfront (`away`, metres between them), and off to one side of the quay (`aside`, metres the square's middle stands east of the
  // quay's); and it may be an oblong, an oval piazza before the house, a funnel narrowing or widening towards the sea, or an
  // irregular place of five to eight sides. The coast is looked for with the square where it is to stand; where none is found
  // with room for it so, it stands as a planned town's does. (From a stream of its own.)
  const sp0 = rng.fork('square place'), grownSq = planKind === 'grown' || planKind === 'city';
  let away = grownSq && !sp0.chance(0.35) ? round(sp0.range(14, 60)) : 0;
  let aside = grownSq && sp0.chance(0.6) ? round(sp0.range(8, 30) * (sp0.chance(0.5) ? -1 : 1)) : 0;
  const shape: SquareShape = grownSq ? sp0.pick(['oblong', 'oval', 'oval', 'funnel', 'irregular', 'irregular'] as SquareShape[]) : 'oblong';
  let qx = 0, qz = 0, box = { x0: 0, x1: 0, z0: 0, z1: 0 };
  const placeQuay = () => {
    qx = round((level.x0 + level.x1) / 2 - aside); qz = round(meadow.z1 + Dsq + away + apron);
    box = { x0: qx - 470, x1: qx + 470, z0: qz - 360, z1: qz + 190 };
  };
  placeQuay();
  if (!worn) { site.grounds = { x0: box.x0 + 12, x1: box.x1 - 12, z0: box.z0 + 12, z1: box.z1 - 12 }; return; }

  // ---- the land: a coast found with room for all of this
  // (The coasts are drawn from a pool, as islands' seas are, so that one made serves many sites.)
  const COASTS = 13, tr = rng.fork('terrain'), first = tr.int(0, COASTS - 1), stride = 1 + tr.int(0, 5);
  let found: { seed: number; spot: TownSpot; world?: string } | null = null;
  for (const moved of away || aside ? [true, false] : [false]) {
    if (!moved) { away = 0; aside = 0; placeQuay(); }
    const need: TownNeed = { square: { x0: aside - Wsq / 2, x1: aside + Wsq / 2, z0: -(Dsq + away + apron), z1: -(away + apron) }, house: { x0: level.x0 - qx, x1: level.x1 - qx, z0: level.z0 - qz, z1: level.z1 - qz }, half: 190, deep: 230 };
    // (In a world, a square moved from the harbour takes only a spot found for it near the world's; the world's own was found for one at the harbour.)
    if (inWorld) found = inWorldSpot(inWorld, need, tr.fork(moved ? 'world moved' : 'world'), moved);
    else for (let tries = 0; tries < 9 && !found; tries++) {
      const seed = 9001 + ((first + tries * stride) % COASTS) * 131, spots = findTowns(coastland(seed), need, tr.fork(`spot${tries}${moved ? ' moved' : ''}`));
      if (spots.length) found = { seed, spot: spots[Math.min(spots.length - 1, tr.int(0, 2))] };
    }
    if (found) break;
  }
  if (!found) throw new Error(`no coast found has room for a town (seed ${site.seed})`);
  const sp = found.spot, sea = round(F - sp.base);
  const quayY = round(sea + dims.range(1.7, 2.1));
  const t: Town = {
    terrain: { seed: found.seed, u: sp.u, v: sp.v, turn: sp.turn, base: sp.base, cell: 1.5, ...(found.world ? { world: found.world } : {}) },
    sea, land: box, level,
    quay: { x0: qx - 60, x1: qx + 60, z: qz, y: quayY, apron },
    square: { x0: round(qx - Wsq / 2), x1: round(qx + Wsq / 2), z0: meadow.z1, z1: round(meadow.z1 + Dsq), yN: F - 1, yS: quayY + 0.3 },
    stair: { x0: 0, x1: 0, z0: meadow.z1, z1: meadow.z1 + run },
    moles: [], streets: [], blocks: [], buildings: [], shacks: [], storehouses: [], wharves: [], stalls: [], boats: [], fields: [], walls: [],
  };
  const nat = (x: number, z: number) => { const f = naturalLand(t, F); return f.holds(x, z) ? f.at(x, z) : frameAt(t, F, x, z); };
  const slopeAt = (x: number, z: number, r = 4) => Math.hypot(nat(x + r, z) - nat(x - r, z), nat(x, z + r) - nat(x, z - r)) / (2 * r);

  // ---- the quay and the harbour: the quay as long as the shore keeps near its line, the moles from its ends
  {
    const q = rng.fork('harbour');
    for (const side of [-1, 1]) {
      let reach = Wsq / 2 + 30;
      for (let x = reach; x <= Wsq / 2 + q.range(70, 100); x += 5) {
        const px = qx + side * x;
        // (The quay ends where the land behind it stands high, or where there is no land behind it at all.)
        if (nat(px, qz - 6) > sea + 6 || nat(px, qz - 14) < sea - 1.5) break;
        reach = x;
      }
      if (side < 0) t.quay.x0 = round(qx - reach); else t.quay.x1 = round(qx + reach);
    }
    // How the coast lies either side of the quay: how far the land stands out to sea, beyond each end of it, within three hundred metres.
    const standsOut = (side: -1 | 1) => {
      let most = -30;
      for (let u = (side < 0 ? qx - t.quay.x0 : t.quay.x1 - qx) + 20; u < 320; u += 8) {
        const x = qx + side * u;
        let z = qz - 30;
        while (z < qz + 220 && nat(x, z) >= sea) z += 3;
        most = Math.max(most, z - qz);
      }
      return most;
    };
    const outW = standsOut(-1), outE = standsOut(1), bay = outW > 40 && outE > 40, lee: 0 | -1 | 1 = !bay && Math.max(outW, outE) > 40 ? (outW > outE ? -1 : 1) : 0;
    // The harbour's form, from that. In a bay, which shelters it already, short piers or short arms. Where a headland stands on one
    // hand, one long breakwater from the other, the open side, curving or bent across the harbour's front, and a short pier from the
    // headland's end. On an open coast, any of these, or a breakwater standing off in the sea with two mouths and a short pier from
    // each end of the quay. (Every harbour had been the same two arms curving towards each other.)
    type Form = 'arms' | 'breakwater' | 'piers' | 'detached' | 'dogleg';
    // (Nearly every coast found is a bay, since bays are sought; so every form comes in a bay too, piers a little oftener.)
    const form: Form = bay ? q.pick(['piers', 'piers', 'arms', 'breakwater', 'dogleg', 'detached'] as Form[]) : lee ? q.pick(['breakwater', 'breakwater', 'dogleg', 'arms', 'detached', 'piers'] as Form[]) : q.pick(['arms', 'breakwater', 'detached', 'detached', 'dogleg'] as Form[]);
    const open: -1 | 1 = lee ? (-lee as -1 | 1) : q.chance(0.5) ? -1 : 1;
    t.harbourForm = form;
    const width = round(q.range(6.5, 8.5)), top = round(quayY + q.range(0.4, 0.7)), span = t.quay.x1 - t.quay.x0, mouth = q.range(26, 38);
    const xs = (side: -1 | 1) => (side < 0 ? t.quay.x0 : t.quay.x1);
    // (An arm: out from the quay's end leaning a little away from the harbour, then sweeping round in a curve towards the other side,
    // in a dozen straight lengths, as moles are built.)
    const arm = (x0: number, inwardDir: -1 | 1, out: number, inward: number): [number, number][] => {
      const lean = q.range(0.05, 0.25) * out, pts: [number, number][] = [[x0, qz - 1]];
      for (let k = 1; k <= 12; k++) {
        const a = (k / 12) * (Math.PI / 2), x = x0 + inwardDir * (-lean * Math.sin(a * 2) * 0.5 + (inward + lean * 0.3) * (1 - Math.cos(a))), z = qz + out * Math.sin(a);
        pts.push([round(x), round(z)]);
      }
      return pts;
    };
    // (A straight run of mole from one point to another, in lengths of about eight metres.)
    const straight = (pts: [number, number][]): [number, number][] => {
      const out: [number, number][] = [pts[0]];
      for (let k = 1; k < pts.length; k++) {
        const [ax, az] = pts[k - 1], [bx, bz] = pts[k], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 8));
        for (let m = 1; m <= n; m++) out.push([round(ax + ((bx - ax) * m) / n), round(az + ((bz - az) * m) / n)]);
      }
      return out;
    };
    let lightOn = 0;
    if (form === 'arms') {
      const long = q.chance(0.5) ? -1 : 1, oW = round(q.range(55, 95) + (long < 0 ? 25 : 0)), oE = round(q.range(55, 95) + (long > 0 ? 25 : 0));
      const inW = round(Math.max(10, (span - mouth) * (long < 0 ? q.range(0.5, 0.65) : q.range(0.25, 0.4)))), inE = round(Math.max(10, span - mouth - inW));
      t.moles = [{ line: arm(t.quay.x0, 1, oW, inW), width, y: top }, { line: arm(t.quay.x1, -1, oE, inE), width, y: top }];
      lightOn = long < 0 ? 0 : 1;
    } else if (form === 'breakwater') {
      // One long arm from the open side's end across most of the harbour's front; a short pier from the other end.
      const out = round(q.range(75, 115)), stubOut = round(q.range(18, 34)), stubIn = round(q.range(3, 9)), across = round(Math.max(20, span - mouth - stubIn));
      const longArm = arm(xs(open), (-open) as -1 | 1, out, across), stub = straight([[xs((-open) as -1 | 1), qz - 1], [xs((-open) as -1 | 1) + open * stubIn, qz + stubOut]]);
      t.moles = open < 0 ? [{ line: longArm, width, y: top }, { line: stub, width, y: top }] : [{ line: stub, width, y: top }, { line: longArm, width, y: top }];
      lightOn = open < 0 ? 0 : 1;
    } else if (form === 'dogleg') {
      // Straight out from the open side's end, then turned square to run along before the harbour; a short pier from the other end.
      const out = round(q.range(60, 95)), stubOut = round(q.range(18, 30)), along = round(Math.max(25, span - mouth - q.range(4, 12))), x0 = xs(open), lean = q.range(-6, 6);
      const longArm = straight([[x0, qz - 1], [x0 + lean, qz + out], [x0 + lean - open * along, qz + out + q.range(-8, 8)]]);
      const stub = straight([[xs((-open) as -1 | 1), qz - 1], [xs((-open) as -1 | 1) + open * q.range(2, 8), qz + stubOut]]);
      t.moles = open < 0 ? [{ line: longArm, width, y: top }, { line: stub, width, y: top }] : [{ line: stub, width, y: top }, { line: longArm, width, y: top }];
      lightOn = open < 0 ? 0 : 1;
    } else if (form === 'piers') {
      // Two piers, straight out from the quay's ends and leaning in, the mouth between their heads broad: the bay keeps off the sea.
      // (Leaning in towards each other, or now and then straight out side by side.)
      const outP = round(q.range(45, 75)), inP = q.chance(0.35) ? q.range(0, 6) : Math.max(6, (span - q.range(50, 80)) / 2);
      const w = straight([[t.quay.x0, qz - 1], [t.quay.x0 + inP, qz + outP + q.range(-8, 8)]]), e = straight([[t.quay.x1, qz - 1], [t.quay.x1 - inP, qz + outP + q.range(-8, 8)]]);
      t.moles = [{ line: w, width, y: top }, { line: e, width, y: top }];
      lightOn = q.chance(0.5) ? 0 : 1;
    } else {
      // A breakwater standing off before the harbour, parallel to the quay, a mouth between each of its ends and a pier from that end of
      // the quay. (The light is on the longer pier, whose head is where one arrives: the breakwater cannot be walked to.)
      const off = round(q.range(70, 100)), stubW = round(q.range(26, 40)), stubE = round(q.range(26, 40)), gap = q.range(24, 34);
      const w = straight([[t.quay.x0, qz - 1], [t.quay.x0 + q.range(4, 12), qz + stubW]]), e = straight([[t.quay.x1, qz - 1], [t.quay.x1 - q.range(4, 12), qz + stubE]]);
      const bw = straight([[w[w.length - 1][0] - gap * 0.4, qz + off + q.range(-6, 6)], [e[e.length - 1][0] + gap * 0.4, qz + off + q.range(-6, 6)]]);
      t.moles = [{ line: w, width, y: top }, { line: e, width, y: top }, { line: bw, width: round(width * 1.1), y: top }];
      lightOn = stubW > stubE ? 0 : 1;
    }
    // The harbour's water: the quay's edge, out along the first mole, across the mouth (or over the breakwater, between its two
    // mouths), back along the second.
    const [mw, me] = t.moles, bwl = t.moles[2]?.line;
    t.harbour = [[t.quay.x0, qz], ...mw.line.slice(1), ...(bwl ?? []), ...me.line.slice(1).reverse(), [t.quay.x1, qz]].map(([x, z]) => [round(x), round(z)] as [number, number]);
    // The harbour light, at the head of the mole it stands on.
    const m = t.moles[lightOn], [hx, hz] = m.line[m.line.length - 1], [px, pz] = m.line[m.line.length - 2];
    const along = Math.atan2(hz - pz, hx - px);
    t.light = { x: round(hx - Math.cos(along) * 3), z: round(hz - Math.sin(along) * 3), y: top, r: round(q.range(2.2, 2.8)), height: round(q.range(9, 13)), door: along + Math.PI };
  }

  // ---- the square and the stair: the square's ground from the land, eased so that its fall is gentle and the stair can climb from it
  {
    const s = t.square;
    // (Where it stands back from the harbour, its south side may stand as high over the waterfront as the main street can climb.)
    const sxm = (s.x0 + s.x1) / 2;
    s.yS = round(Math.max(quayY + 0.3, Math.min(nat(sxm, s.z1 - 4), quayY + 2.5 + away * 0.1)));
    let yN = Math.min(Math.max(nat(sxm, s.z0 + 4), s.yS), s.yS + Dsq * 0.075);
    // (The forecourt stands at least a short flight over the square, and no higher than its stair can climb at one in two.)
    if (F - yN < 0.9) yN = F - 0.9;
    if (F - yN > run * 0.55) run = round(Math.min(Dsq * 0.4, (F - yN) / 0.55));
    if (F - yN > run * 0.55) yN = F - run * 0.55;
    s.yN = round(yN); s.yS = round(Math.min(s.yS, s.yN));
    const sw = round(Math.min(meadow.x1 - meadow.x0 - 4, dims.range(9, 16)));
    const sx = Math.min(meadow.x1 - 2 - sw / 2, Math.max(meadow.x0 + 2 + sw / 2, doorX));
    t.stair = { x0: round(sx - sw / 2), x1: round(sx + sw / 2), z0: meadow.z1, z1: round(meadow.z1 + run) };
  }
  // The square's outline, if it is not an oblong (see `squareOutline`).
  {
    const o = squareOutline(shape, t.square, (t.stair.x0 + t.stair.x1) / 2, sp0.fork('outline'));
    if (o) { t.square.outline = o; t.square.shape = shape as Exclude<SquareShape, 'oblong'>; }
  }

  // ---- the river: in some towns a river comes down out of the hills, through the open ground behind the house, and bending round
  // the back of the house's terrace runs straight down beside the square, between stone embankments with quays along their tops, into
  // the harbour. That side's blocks stand back across the far quay. (Its course, levels and bridges are laid below, once the streets are.)
  // (Where the square stands off to one side of the quay, only if the river would still come out into the harbour.)
  const squareEdge = (side: number) => (side < 0 ? t.square.x0 : t.square.x1);
  const rq = rng.fork('river'), riverDealt = rq.chance(0.45), riverWanted = city ? cityAsked?.river ?? riverDealt : riverDealt, riverSide: -1 | 1 = rq.chance(0.5) ? -1 : 1;
  const riverW = round(rq.range(9, 13.5)), riverQuay = round(rq.range(4.5, 6.5)), riverAt0 = squareEdge(riverSide) + (riverSide * (riverW + 2 * riverQuay)) / 2;
  const hasRiver = riverWanted && (!aside || (riverAt0 > t.quay.x0 + 8 && riverAt0 < t.quay.x1 - 8));
  if (city) { city.river = hasRiver; t.city = city; }
  const corridor = hasRiver ? riverW + 2 * riverQuay : 0;
  const riverX = squareEdge(riverSide) + (riverSide * corridor) / 2;

  // ---- the plan: blocks either side of the square and back from the waterfront, between streets; but not every town's on a strict
  // grid. The streets are lines through points, a line of them along the shore at every row and up from it at every column, and
  // each town has a plan of its own kind that moves those points: `planned`, square and straight as a town laid out at one stroke;
  // `shore`, its rows following the coast beyond the quay, so that the town bends with its bay; `fan`, its streets spreading as
  // they climb from the harbour; or `old`, crooked, every street a little off the line of the next and every corner a little out,
  // as a town grows that was never planned. The blocks are the four-sided spaces between the streets. Its square, its waterfront
  // and the house's ground stay as they are; how large its blocks are, how broad its streets, how far its classical quarter and its
  // timber one reach, are its own too. (Every town had been the same grid, five columns of blocks either side of the square and
  // six rows back from the water, and towns told apart only by which blocks the land refused.)
  t.plan = planKind;
  /** Where a city's main streets leave it, and where the road goes on to: tracks are laid between them (below). */
  const cityExits: [Pt, Pt][] = [];

  // The ground the streets are graded to: the land smoothed, as the made land has it (`makeLand`); for laying out, read off a lattice of its own.
  const gradeAt = (() => {
    const C = 4, gx0 = box.x0, gz0 = box.z0, gnx = Math.round((box.x1 - box.x0) / C) + 1, gnz = Math.round((box.z1 - box.z0) / C) + 1, raw = new Float32Array(gnx * gnz);
    for (let j = 0; j < gnz; j++) for (let i = 0; i < gnx; i++) raw[j * gnx + i] = nat(gx0 + i * C, gz0 + j * C);
    const out = new Float32Array(raw.length), R = 3;
    for (let j = 0; j < gnz; j++) for (let i = 0; i < gnx; i++) {
      let s = 0, n = 0;
      for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) { const ii = i + di, jj = j + dj; if (ii >= 0 && jj >= 0 && ii < gnx && jj < gnz) { s += raw[jj * gnx + ii]; n++; } }
      out[j * gnx + i] = Math.max(quayY + 0.25, s / n);
    }
    return (x: number, z: number) => {
      const fx = Math.min(gnx - 1.001, Math.max(0, (x - gx0) / C)), fz = Math.min(gnz - 1.001, Math.max(0, (z - gz0) / C)), i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j, k = j * gnx + i;
      return out[k] * (1 - a) * (1 - b) + out[k + 1] * a * (1 - b) + out[k + gnx] * (1 - a) * b + out[k + gnx + 1] * a * b;
    };
  })();
  /** The ground of the town at a point, as it is laid out: the square's, the waterfront's, or the grade. */
  const townY = (x: number, z: number) => {
    if (inSquare(t, x, z)) return squareY(t, z);
    if (z > qz - apron && x > t.quay.x0 && x < t.quay.x1) return apronY(t, !away && x > t.square.x0 && x < t.square.x1 ? t.square.yS : gradeAt(x, qz - apron), z);
    return gradeAt(x, z);
  };
  /** A way's line through points, each step of four metres at the town's ground, graded. */
  const lineAt = (pts: [number, number][]): [number, number, number][] => {
    const out: [number, number, number][] = [];
    for (let k = 0; k + 1 < pts.length; k++) {
      const [ax, az] = pts[k], [bx, bz] = pts[k + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 4));
      for (let s = 0; s < n; s++) { const x = ax + ((bx - ax) * s) / n, z = az + ((bz - az) * s) / n; out.push([round(x), round(z), round(townY(x, z) * 100) / 100]); }
    }
    const [lx, lz] = pts[pts.length - 1];
    out.push([round(lx), round(lz), round(townY(lx, lz) * 100) / 100]);
    // (No steeper than a street can be: where the land it is graded to jumps, as it does beside the house's terrace, the street
    // ramps instead, from both ends towards the middle.)
    const GRADE = 0.14;
    for (const dir of [1, -1]) for (let k = dir > 0 ? 1 : out.length - 2; k >= 0 && k < out.length; k += dir) {
      const p0 = out[k - dir], run = Math.hypot(out[k][0] - p0[0], out[k][1] - p0[1]);
      out[k][2] = Math.round(Math.min(p0[2] + run * GRADE, Math.max(p0[2] - run * GRADE, out[k][2])) * 100) / 100;
    }
    return out;
  };


  /** Whether a classical building can have a carriage way through its end: two bays free of the middle, and no wing behind them. */
  const archable = (b: Building) => b.style === 'imperial' && !b.wings?.length && freeAtEnds(b) >= 2;
  /**
   * How much lower the street stands before the right end of a building's front than before its left (as one stands before it), to
   * a tenth of a metre, and nothing where that is under a quarter: a classical building stands level on a base that shows the more
   * as the street falls away along it.
   */
  const fallAlong = (b: Building) => {
    const [lx, lz] = fromBuilding(b, -b.w / 2, -1.5), [rx, rz] = fromBuilding(b, b.w / 2, -1.5), f = townY(lx, lz) - townY(rx, rz);
    return Math.abs(f) < 0.25 ? 0 : Math.round(f * 10) / 10;
  };
  /** Whether a block stands beside the square, fronting it. */
  // (Across the river from it, where there is one: such a block fronts the river and the square beyond it.)
  const blocksBySquare = (r: Rect) => (Math.abs(r.x0 - t.square.x1 - (riverSide > 0 ? corridor : 0)) < 0.2 || Math.abs(r.x1 - t.square.x0 + (riverSide < 0 ? corridor : 0)) < 0.2) && r.z1 > t.square.z0 && r.z0 < t.square.z1;
  // ---- the buildings of the blocks: along every side of a block that fronts a street or the square, close together, their
  // fronts on the block's edge. The long sides first, corner to corner; the short sides between them.
  // Along the river's quays they are canal houses, as on the canals of Amsterdam: narrow, tall and deep, wall against wall, whatever
  // the quarter behind them. And two towns in five are Dutch, as the harbours of the Zuiderzee are: canal houses along the waterfront,
  // and on every side of the blocks of the classical quarter but the one that faces the square, which keeps its classical front.
  const dutch = rng.fork('canal houses').chance(0.4), country = brickCountry(site.setting.stone);
  /** Whether a side of a block, the middle of its edge at (`x`, `z`) and facing `turn`, fronts the river's quay or (in a Dutch town) the waterfront. */
  const canalSide = (x: number, z: number, turn: number) =>
    (corridor > 0 && Math.abs(x - riverX) < corridor / 2 + 1.5 && Math.cos(turn) * (riverX - x) > 0 && z > Math.min(level.z0 - 14, t.square.z0 - 20)) ||
    (dutch && Math.sin(turn) > 0.9 && z > qz - apron - 1.5);

  /**
   * Buildings side by side along a front of a block, from `a` to `c` along it (`edge` the point of the front at a distance along it),
   * facing `turn`, `depth` deep: classical ones, or timber ones with now and then a classical house of wood among them, or canal
   * houses; each dealt from a stream of `q`'s. `keep`, if given, says whether one may stand where it would be put.
   */
  const fillFront = (q: Rng, classic: boolean, edge: (s: number) => [number, number], a: number, c: number, turn: number, depth: number, canal = false, keep?: (b: Building) => boolean, brick?: { kind?: BrickWork['kind'] }) => {
    const wash = (r: Rng) => (classic ? r.pick(STUCCO) : r.pick(WASHES));
    let s = a, miss = 0;
    while (c - s > (canal ? 2.4 : classic ? 9.3 : 5.6)) {
      const r = q.fork(miss ? `b${t.buildings.length}~${miss}` : `b${t.buildings.length}`);
      let spec: Omit<Building, 'x' | 'z' | 'faces'>;
      if (brick) {
        // (A house of brick of the Baltic towns, or the kind asked, as deep as the lot; the first of three dealt that fits what is left.)
        let deal: Omit<Building, 'x' | 'z' | 'faces'> | null = null;
        for (let k = 0; k < 3 && !deal; k++) { const d0 = dealBrickHouse(r.fork(`brick${k}`), depth, brick.kind, country); if (d0.w <= c - s) deal = d0; }
        if (!deal) break;
        spec = { ...deal, d: Math.min(deal.d, depth) };
      } else if (canal) {
        // (As much of the front as is left, if a house of one window is all that fits; otherwise any breadth that fits.)
        const deal = dealCanalHouse(r.fork('canal'), { deep: depth, room: c - s, country });
        if (!deal) break;
        spec = { ...deal, d: depth };
      } else if (classic) {
        let bays = Math.floor((c - s - 1.6) / 2.55);
        if (bays > 13) bays = r.pick([5, 7, 7, 9, 9, 11]);
        if (bays % 2 === 0) bays--;
        if (bays < 3) break;
        spec = classical(r, bays, depth, wash(r));
      } else if (c - s > 14 && r.fork('wooden').chance(0.28) && (() => {
        // (Now and then, among the timber-framed houses, a classical house of wood, long and low; its door is in an end wall, and
        // the steps up to it want room beside it. It is deeper than the timber houses are, so it keeps away from the block's corners,
        // where it would reach into the first house of the side street.)
        const wW = Math.min(c - s - 3, r.range(11, 18)), dW = Math.max(depth, r.range(8, 9.5));
        return dW <= depth || (s - a > depth + 3.5 && c - s - wW > depth + 3.5);
      })()) {
        spec = wooden(r.fork('wooden house'), Math.min(c - s - 3, r.range(11, 18)), Math.max(depth, r.range(8, 9.5)));
        if (spec.endDoor! < 0) s += 3;
        if (spec.d > depth && (s - a < depth + 0.5 || c - s - spec.w < depth + 0.5)) spec.d = depth;
      } else {
        const w = Math.min(c - s, r.range(6, 8.8));
        if (w < 5.6) break;
        spec = timber(r, w, depth, wash(r));
      }
      const mid = s + spec.w / 2, [ex, ez] = edge(mid);
      const b: Building = { ...spec, x: round(ex - Math.cos(turn) * spec.d / 2), z: round(ez - Math.sin(turn) * spec.d / 2), faces: 'w', turn };
      // (Its ground: the street's or the square's, just before its front.)
      b.y = round(townY(ex + Math.cos(turn) * 1.5, ez + Math.sin(turn) * 1.5) * 100) / 100;
      // (One that may not stand there is passed over, and the next looked for a little further along.)
      if (keep && !keep(b)) { s += 1.5; miss++; continue; }
      miss = 0;
      if (b.style === 'imperial') {
        classicalVariations(b, r.fork('variations'));
        // (Now and then a carriage way through it into the block's yard: see below for the one every closed block has.)
        if (archable(b) && r.fork('arch').chance(0.25)) b.arch = { side: r.fork('arch side').chance(0.5) ? -1 : 1 };
        // (Dressed from a stream of its own: nothing standing forward of the street's line, its plinth raised over the fall of the
        // street along it, a basement under it where that is a metre or more.)
        dealDress(b, r.fork('dress'), { raise: 1.3, fall: fallAlong(b), forward: false, fit: true });
        b.plan = planClassical(b, r.fork('plan'));
      }
      else if (b.style === 'timber') { b.door = r.pick([0.24, 0.76]); b.plan = planTimber(b); }
      // (A canal house is planned once its depth is the lot's; one whose stair would not fit in it stays shut.)
      else if (b.style === 'canal') { const p = planCanal(b); if (p) b.plan = p; }
      // (A house of brick is planned once its depth is the lot's; one whose stair would not fit in it stays shut.)
      else if (b.style === 'brick') { const p = planBrick(b); if (p) b.plan = p; }
      t.buildings.push(b);
      s += spec.w + (brick ? (r.chance(0.15) ? r.range(2.6, 4) : 0.02) : canal ? 0.02 : classic ? r.range(0, 0.4) : spec.endDoor! > 0 ? 3 : r.chance(0.15) ? r.range(1.4, 2.6) : r.range(0, 0.25));
    }
  };

  /**
   * A town laid out as watabou's cities are (`city.ts`), on the land this coast gave and with the roads that come to it. The square,
   * the house's terrace, the waterfront and the river are there first. The ground about them is cut into wards, cells about points on a
   * spiral out from the square, small near it and larger outward; what was there first is cut out of them, so that the wards beside
   * the square and the waterfront front them with straight sides, and the river runs between wards. The wards that are least effort to
   * reach from the square and the harbour, over the land, are the city, as many as its size allows: steep ground, crags and the sea
   * are left out, so that the city takes the shape of its coast. The main streets come in from where the roads do (the world's ways,
   * where the town is in a world) by the easiest edges to the square or the harbour; every other edge between wards is a street. Each
   * ward is drawn in from its streets, and cut by alleys while it is large; then its blocks are built up along every front, classical
   * buildings in the wards nearest the square and the harbour, timber houses beyond, canal houses along the river's quays. Along the
   * roads beyond the city, houses here and there. A wall, a citadel and parks as its settings have them (`CityOptions`).
   */
  function layOutCity(): void {
    const boxOf = (c: Pt[]): Rect => ({ x0: round(Math.min(...c.map((q) => q[0]))), x1: round(Math.max(...c.map((q) => q[0]))), z0: round(Math.min(...c.map((q) => q[1]))), z1: round(Math.max(...c.map((q) => q[1]))) });
    const o = city!, cq = rng.fork('city'), sq = t.square, zTop = Math.min(level.z0 - 14, sq.z0 - 20), front0 = qz - apron;
    const heart: Pt = [(sq.x0 + sq.x1) / 2, (sq.z0 + sq.z1) / 2];
    // Its measures: how much of it there is, how broad its streets, how crooked its alleys, how far its classical quarter reaches.
    // (Its size in houses: about so many, and never more than the most.)
    const SIZE = { small: [300, 380, 210], medium: [540, 660, 340], large: [800, 950, 480] }[o.size];
    const budget = cq.range(SIZE[0], SIZE[1]), MOST = SIZE[2], SHEDS = { small: 30, medium: 45, large: 60 }[o.size];
    const ART = round(cq.range(7, 8.5)), STREET = round(cq.range(5, 6.2)), ALLEY = round(cq.range(3.4, 4.2));
    const chaos = cq.range(0.2, 0.7), classicShare = cq.range(0.25, 0.4), mostClassic = cq.range(2200, 3000), mostTimber = cq.range(1400, 2100);
    const WALL = { height: round(cq.range(6.5, 8.5)), thick: round(cq.range(2, 2.6)) };
    // (The low ground along the waterfront is made up to the quay's level, as the grid's front blocks are.)
    const dry = (x: number, z: number) => nat(x, z) > sea + 1 || (z > front0 - 12 && z < qz && x > t.quay.x0 && x < t.quay.x1);
    // (In the river, or on its quays where it runs between walls.)
    const wetRiver = (x: number, z: number, m: number) => { if (!t.river) return false; const r = riverAt(t, x, z); return r.off < r.half + (r.walled ? t.river.quay : 0) + m; };

    // ---- what is there first: the square, the house's terrace with the lanes beside it, the main street (if the square stands
    // back from the harbour), the waterfront, the river
    const WATER = -2, SQUARE = -3, HEAD = -4, MAIN = -5, QUAY = -6, RIVER = -7, EDGE = -1;
    const sqHull = convexHull(squareRing(t));
    const head: Pt[] = wound([[sq.x0, sq.z0 + 0.05], [sq.x1, sq.z0 + 0.05], [sq.x1, level.z0 - 4], [sq.x0, level.z0 - 4]]);
    const mainMid = (t.stair.x0 + t.stair.x1) / 2, MAINW = 7;
    const main: Pt[] | null = away ? wound([[mainMid - MAINW / 2, front0 + 0.05], [mainMid + MAINW / 2, front0 + 0.05], [mainMid + MAINW / 2, sq.z1 - 1], [mainMid - MAINW / 2, sq.z1 - 1]]) : null;
    const obstacles: [Pt[], number][] = [[sqHull, SQUARE], [head, HEAD], ...(main ? [[main, MAIN] as [Pt[], number]] : [])];
    const laneW = (side: number) => (side < 0 ? level.x0 - sq.x0 : sq.x1 - level.x1);
    // The river's course first, held within the city's reach, since the wards are cut along it.
    if (corridor) layCourse(Math.min(zTop, front0 - 260), heart[0] - 170, heart[0] + 170);
    const rl: Pt[] = t.river ? t.river.line.map(([x, z]) => [x, z] as Pt) : [];
    const bandHalf = (k: number) => (t.river!.line[k][1] >= zTop - 1 ? corridor / 2 : t.river!.width[k] / 2 + 3);

    // ---- the wards: cells about points on a spiral, eased, those in what is there first or in the sea left out
    const vbox = { x0: box.x0 + 30, x1: box.x1 - 30, z0: box.z0 + 30, z1: qz + 20 };
    let seeds = spiralSeeds(heart, cq.range(2.1, 2.6), 430, cq.fork('seeds'), 12);
    const s0 = seeds;
    seeds = relax(seeds, vbox, 2, (k) => Math.hypot(s0[k][0] - heart[0], s0[k][1] - heart[1]) < 280);
    seeds = seeds.filter(([x, z]) => x > vbox.x0 + 5 && x < vbox.x1 - 5 && z > vbox.z0 + 5 && z < front0 - 6 && dry(x, z) && !obstacles.some(([ob]) => insideConvex(ob, x, z, -4)));
    const cells = voronoi(seeds, vbox);
    // The edges between wards, each once, by the pair of cells it parts.
    const edgeOf = new Map<string, number>(), edges: { i: number; j: number; a: Pt; b: Pt }[] = [];
    cells.forEach((c, i) => c.tags.forEach((j, k) => {
      if (j <= i) return;
      edgeOf.set(`${i},${j}`, edges.length);
      edges.push({ i, j, a: c.pts[k], b: c.pts[(k + 1) % c.pts.length] });
    }));
    type Piece = { cell: number; poly: Poly; c: Pt; area: number; slope: number; rank: number; kind: 'city' | 'outskirt' | null; classic: boolean; green: boolean; citadel: boolean; brick: boolean; church: boolean };
    const pieces: Piece[] = [];
    // (How much of a piece is ground a ward can stand on: dry, not too steep, not the harbour's water nor the river's.)
    const judge = (p: Pt[]) => {
      let n = 0, good = 0, sl = 0;
      const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]);
      for (let z = Math.min(...zs) + 2; z < Math.max(...zs); z += 4) for (let x = Math.min(...xs) + 2; x < Math.max(...xs); x += 4) {
        if (!insideConvex(p, x, z)) continue;
        const sx = slopeAt(x, z);
        n++; sl += sx;
        if (dry(x, z) && sx < 0.42 && !inHarbour(t, x, z) && !wetRiver(x, z, 1)) good++;
      }
      return { ok: n > 3 && good / n >= 0.75, slope: n ? sl / n : 1 };
    };
    cells.forEach((c, cell) => {
      let p: Poly = { pts: c.pts, tags: c.tags.map((j) => (j < 0 ? EDGE : edgeOf.get(cell < j ? `${cell},${j}` : `${j},${cell}`) ?? EDGE)) };
      p = clipHalf(p, [0, 1], front0, WATER);
      for (const [ob, tag] of obstacles) if (p.pts.length >= 3) p = clipAway(p, ob, tag);
      if (p.pts.length < 3) return;
      const parts = rl.length ? cutByBand(p, rl, bandHalf, RIVER) : [p];
      for (const q of parts) {
        // (A side along the river's straight course, between its walls, fronts its quay.)
        q.tags = q.tags.map((g, k) => { const a = q.pts[k], b = q.pts[(k + 1) % q.pts.length]; return g === RIVER && Math.min(a[1], b[1]) > zTop - 1 && Math.abs((a[0] + b[0]) / 2 - riverX) < corridor ? QUAY : g; });
        const area = areaOf(q.pts), cen = centroidOf(q.pts);
        if (area < 250 || cen[0] < box.x0 + 60 || cen[0] > box.x1 - 60 || cen[1] < box.z0 + 60) continue;
        const j = judge(q.pts);
        if (!j.ok) continue;
        pieces.push({ cell, poly: q, c: cen, area, slope: j.slope, rank: Infinity, kind: null, classic: false, green: false, citadel: false, brick: false, church: false });
      }
    });

    // ---- which are the city: the least effort to reach from the square and the harbour, over the land, as many as its size allows
    const byTag = new Map<number, number[]>();
    pieces.forEach((p, k) => p.poly.tags.forEach((g) => { if (g >= 0) (byTag.get(g) ?? byTag.set(g, []).get(g)!).push(k); }));
    const sideMid = (p: Poly, k: number): Pt => { const a = p.pts[k], b = p.pts[(k + 1) % p.pts.length]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
    const onQuayFront = (p: Poly) => p.tags.some((g, k) => g === WATER && sideMid(p, k)[0] > t.quay.x0 + 2 && sideMid(p, k)[0] < t.quay.x1 - 2);
    const touches = (p: Poly, g: number) => p.tags.includes(g);
    {
      const P = pieces.length, eff = new Float64Array(P).fill(Infinity), done = new Uint8Array(P);
      pieces.forEach((p, k) => { if (touches(p.poly, SQUARE) || touches(p.poly, MAIN) || touches(p.poly, HEAD) || touches(p.poly, QUAY) || onQuayFront(p.poly)) eff[k] = Math.hypot(p.c[0] - heart[0], p.c[1] - heart[1]) * 0.5 + 40 * p.slope; });
      for (;;) {
        let u = -1;
        for (let k = 0; k < P; k++) if (!done[k] && eff[k] < Infinity && (u < 0 || eff[k] < eff[u])) u = k;
        if (u < 0) break;
        done[u] = 1;
        const pu = pieces[u], near = new Set<number>();
        for (const g of pu.poly.tags) if (g >= 0) for (const m of byTag.get(g)!) if (m !== u) near.add(m);
        pieces.forEach((q, m) => { if (m !== u && q.cell === pu.cell) near.add(m); });
        for (const m of near) {
          const q = pieces[m], d = Math.hypot(q.c[0] - pu.c[0], q.c[1] - pu.c[1]) || 1, grade = Math.abs(nat(q.c[0], q.c[1]) - nat(pu.c[0], pu.c[1])) / d;
          const cost = d * (1 + 12 * grade * grade) + 60 * q.slope + (q.cell === pu.cell ? 40 : 0);
          if (eff[u] + cost < eff[m]) eff[m] = eff[u] + cost;
        }
      }
      // (About how many houses a ward will have: along those of its sides that front a way, and the alleys that will cut it.)
      const houses = (p: Piece, most: number) => {
        let len = 0;
        p.poly.pts.forEach((q, k) => { const g = p.poly.tags[k], n = p.poly.pts[(k + 1) % p.poly.pts.length]; if (g >= 0 || g === SQUARE || g === MAIN || g === QUAY || (g === WATER && onQuayFront({ pts: [q, n, q], tags: [g, g, g] }))) len += Math.hypot(n[0] - q[0], n[1] - q[1]); });
        return (len * 0.8 + Math.max(0, p.area / most - 1) * 2 * Math.sqrt(most)) / 8.5;
      };
      const order = pieces.map((_, k) => k).filter((k) => eff[k] < Infinity).sort((a, b) => eff[a] - eff[b]);
      let spent = 0, n = 0;
      for (const k of order) {
        const p = pieces[k], f = houses(p, mostTimber);
        if (spent > 0 && spent + f > budget) break;
        spent += f; p.kind = 'city'; p.rank = n++;
      }
      const inCity = pieces.filter((p) => p.kind === 'city');
      for (const p of inCity) p.classic = p.rank < classicShare * inCity.length || touches(p.poly, SQUARE) || ((onQuayFront(p.poly) || touches(p.poly, QUAY)) && p.rank < 0.6 * inCity.length);
    }
    // (Ground the city closes round, not reached from the country without passing through it, is the city's too, as a town fills
    // in: wards that can be built on are taken in, and walls stand only where the country comes up to it.)
    const nbOf = new Map<number, number[]>();
    edges.forEach((e) => { (nbOf.get(e.i) ?? nbOf.set(e.i, []).get(e.i)!).push(e.j); (nbOf.get(e.j) ?? nbOf.set(e.j, []).get(e.j)!).push(e.i); });
    const countryCells = new Set<number>(), inTown = new Set(pieces.filter((p) => p.kind === 'city').map((p) => p.cell));
    {
      const stack = cells.map((c, k) => (c.tags.includes(-1) && !inTown.has(k) ? k : -1)).filter((k) => k >= 0);
      for (const k of stack) countryCells.add(k);
      while (stack.length) for (const n of nbOf.get(stack.pop()!) ?? []) if (!countryCells.has(n) && !inTown.has(n)) { countryCells.add(n); stack.push(n); }
      let n = Math.max(-1, ...pieces.map((p) => (p.kind === 'city' ? p.rank : -1))) + 1;
      for (const p of pieces) if (!p.kind && !countryCells.has(p.cell)) { p.kind = 'city'; p.rank = n++; }
    }
    const cityCells = new Set(pieces.filter((p) => p.kind === 'city').map((p) => p.cell));
    const okCells = new Set(pieces.map((p) => p.cell));
    // The city's edge: the edges between a cell of the city and one outside it (where the walls would stand).
    const boundary = new Set(edges.map((e, k) => (cityCells.has(e.i) !== cityCells.has(e.j) ? k : -1)).filter((k) => k >= 0));
    // (Where the walls may stand: the city's edge against the country, not against a hole in it the land would not let be built on.)
    const facesCountry = (e: number) => countryCells.has(cityCells.has(edges[e].i) ? edges[e].j : edges[e].i);

    // ---- the roads in, and the main streets from them to the square or the harbour
    const verts: Pt[] = [], vAt = new Map<string, number>(), vEdges: { j: number; e: number }[][] = [];
    const vOf = (p: Pt) => { const k = keyOf(p); let v = vAt.get(k); if (v === undefined) { v = verts.length; vAt.set(k, v); verts.push(p); vEdges.push([]); } return v; };
    edges.forEach((e, k) => { const a = vOf(e.a), b = vOf(e.b); vEdges[a].push({ j: b, e: k }); vEdges[b].push({ j: a, e: k }); });
    const inObstacle = (p: Pt, m: number) => obstacles.some(([ob]) => insideConvex(ob, p[0], p[1], -m));
    // (The square, the main street, or the waterfront along the quay: not the house's terrace, which only its lanes reach.)
    const target = (v: number) => { const [x, z] = verts[v]; return obstacles.some(([ob, g]) => (g !== HEAD || z > (level.z0 + level.z1) / 2) && insideConvex(ob, x, z, -2)) || (z > front0 - 2 && x > t.quay.x0 + 4 && x < t.quay.x1 - 4); };
    const edgeCost = (e: number) => {
      const E = edges[e], a = E.a, b = E.b, l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!okCells.has(E.i) && !okCells.has(E.j)) return Infinity;
      if ((inObstacle(a, 2) && inObstacle(b, 2)) || (a[1] > front0 - 1 && b[1] > front0 - 1)) return Infinity;
      const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (!dry(m[0], m[1]) && !inObstacle(m, 2)) return Infinity;
      const grade = Math.abs(nat(a[0], a[1]) - nat(b[0], b[1])) / (l || 1);
      // (Along the city's edge only at great cost, where a wall may stand: a road goes through a wall, not along it.)
      return l * (1 + 20 * grade * grade) * (boundary.has(e) ? 5 : 1) + (wetRiver(m[0], m[1], 0) ? 30 : 0);
    };
    const cityR = Math.max(60, ...pieces.filter((p) => p.kind === 'city').map((p) => Math.hypot(p.c[0] - heart[0], p.c[1] - heart[1]))) + 25;
    const clampIn = (p: Pt): Pt => [Math.min(box.x1 - 45, Math.max(box.x0 + 45, p[0])), Math.min(qz - 10, Math.max(box.z0 + 45, p[1]))];
    // Where the roads come in: the world's ways where they cross the city's reach; or else inland and along the shore either way.
    const exits: { gate: Pt; far: Pt }[] = [];
    if (o.gates !== 0) {
      if (found!.world) {
        // (A coastal town is joined to the world's ways by a leg of its own, and has its way to the nearest valley head (`route.ts`);
        // both are laid over the whole world, which a place built in the game has not. So its roads leave towards where they go: the
        // nearest point of the world's roads and tracks, and its nearest valley head; each a main street in, unless the two go nearly
        // the same way.)
        const land = worldLand(found!.world), hx = (t.quay.x0 + t.quay.x1) / 2, hz = t.quay.z, frame = { u: sp.u, v: sp.v, turn: sp.turn };
        const towards: Pt[] = [];
        let best: Pt | null = null, bd = Infinity;
        for (const w of land.ways ?? []) if (w.kind === 'road' || w.kind === 'track') for (const [x, z] of w.points) { const d = Math.hypot(x - sp.u, z - sp.v); if (d < bd) { bd = d; best = [x, z]; } }
        if (best) towards.push(best);
        let vb: Pt | null = null, vd = Infinity;
        for (const q of land.places) if (q.kind === 'valley') { const d = Math.hypot(q.x - sp.u, q.z - sp.v); if (d < vd) { vd = d; vb = [q.x, q.z]; } }
        if (vb) towards.push(vb);
        for (const [x, z] of towards) {
          const [sx, sz] = toSite(frame, hx, hz, x, z), l = Math.hypot(sx - heart[0], sz - heart[1]);
          if (l < 1) continue;
          // (Inland: a way that would leave over the sea leaves along the shore instead.)
          const dir: Pt = [(sx - heart[0]) / l, Math.min(-0.2, (sz - heart[1]) / l)], dl = Math.hypot(dir[0], dir[1]);
          const gate: Pt = [heart[0] + (dir[0] / dl) * cityR, heart[1] + (dir[1] / dl) * cityR];
          if (exits.some((x0) => Math.abs(Math.atan2(x0.gate[1] - heart[1], x0.gate[0] - heart[0]) - Math.atan2(dir[1], dir[0])) < 0.6)) continue;
          exits.push({ gate, far: clampIn([heart[0] + (dir[0] / dl) * (cityR + 140), heart[1] + (dir[1] / dl) * (cityR + 140)]) });
        }
      }
      const eq = cq.fork('exits'), dirs: Pt[] = [[0, -1], [-1, -0.2], [1, -0.2]];
      const wanted = o.gates > 0 ? o.gates : exits.length ? exits.length : 2 + (eq.chance(0.5) ? 1 : 0);
      exits.splice(wanted);
      for (let k = 0; exits.length < wanted && k < 8; k++) {
        const dir = k < 3 ? dirs[k] : ([Math.cos(eq.range(-Math.PI, 0)), Math.sin(eq.range(-Math.PI, 0))] as Pt), l = Math.hypot(dir[0], dir[1]);
        const gate: Pt = [heart[0] + (dir[0] / l) * cityR, heart[1] + (dir[1] / l) * cityR];
        if (k >= 1 && k < 3 && !eq.chance(0.8) && o.gates < 0) continue;
        if (!exits.some((x) => Math.hypot(x.gate[0] - gate[0], x.gate[1] - gate[1]) < 70)) exits.push({ gate, far: clampIn([heart[0] + (dir[0] / l) * (cityR + 140), heart[1] + (dir[1] / l) * (cityR + 140)]) });
      }
    }
    const artery = new Set<number>(), gateAt = new Map<number, Pt>();
    const add = (way: number[]) => { for (let k = 0; k + 1 < way.length; k++) artery.add(vEdges[way[k]].find((q) => q.j === way[k + 1])!.e); };
    const cellsAt = (v: number) => new Set(vEdges[v].flatMap((n) => [edges[n.e].i, edges[n.e].j]));
    const outside = (v: number) => ![...cellsAt(v)].some((c) => cityCells.has(c));
    const onEdge = (v: number) => vEdges[v].some((n) => boundary.has(n.e));
    for (const x of exits) {
      // (From the corner of a ward nearest where the road comes in, that a way can leave; outside the city where it has walls.)
      let start = -1, sd = Infinity;
      verts.forEach((p, v) => { const d = Math.hypot(p[0] - x.gate[0], p[1] - x.gate[1]); if (d < sd && vEdges[v].some((n) => edgeCost(n.e) < Infinity) && !target(v) && (!o.walls || outside(v) || onEdge(v))) { sd = d; start = v; } });
      if (start < 0 || sd > 150) continue;
      const next = (cost: (e: number) => number) => (v: number) => vEdges[v].map((n) => ({ j: n.j, cost: cost(n.e) }));
      if (!o.walls) {
        const way = leastWay(verts.length, next(edgeCost), start, target);
        if (!way) continue;
        add(way); cityExits.push([verts[start], x.far]);
        continue;
      }
      // With walls, as watabou's: the road outside the city to a corner of its edge, which is its gate; and from there in. Where no
      // edge between wards goes on in from the gate (the corner is one ward's and two outside it), that ward is cut from the gate to
      // its corner nearest the square, and the main street goes in along the cut.
      const way1 = onEdge(start) ? [start] : leastWay(verts.length, next((e) => (cityCells.has(edges[e].i) || cityCells.has(edges[e].j) ? Infinity : edgeCost(e))), start, onEdge);
      if (!way1) continue;
      const V = way1[way1.length - 1], at = verts[V], mine = [...cellsAt(V)].filter((c) => cityCells.has(c));
      // (Within the walls: between wards of the city, or a ward of it and what is there first.)
      const within = (e: number) => !boundary.has(e) && (cityCells.has(edges[e].i) || cityCells.has(edges[e].j));
      const inward = (F: number) => (target(F) ? [F] : leastWay(verts.length, next((e) => (within(e) ? edgeCost(e) : Infinity)), F, target));
      let way2: number[] | null = null;
      if (mine.length !== 1) way2 = inward(V);
      else {
        // (Cut from the gate across the ward, towards the square or as near that as reaches somewhere, to whatever its far side fronts:
        // an edge between wards, which the main street follows to its nearer end and goes on in from; or the square, the main street,
        // the waterfront, or the lanes beside the house, where it ends.)
        const k = pieces.findIndex((p) => p.cell === mine[0] && p.kind === 'city' && p.poly.pts.some((q) => Math.hypot(q[0] - at[0], q[1] - at[1]) < 0.5));
        const pc = k >= 0 ? pieces[k] : null, a0 = Math.atan2(heart[1] - at[1], heart[0] - at[0]);
        for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) {
          if (!pc) break;
          const ux = Math.cos(a0 + turn), uz = Math.sin(a0 + turn), cut = segmentIn(pc.poly.pts, [at[0] - ux, at[1] - uz], [at[0] + ux * 400, at[1] + uz * 400]);
          if (!cut || Math.hypot(cut[1][0] - at[0], cut[1][1] - at[1]) < 12) continue;
          const P = cut[1], N = pc.poly.pts.length;
          let g = EDGE, gd = Infinity;
          for (let m = 0; m < N; m++) { const A = pc.poly.pts[m], B = pc.poly.pts[(m + 1) % N], d = nearLine([[A[0], A[1], 0], [B[0], B[1], 0]], P[0], P[1]).off; if (d < gd) { gd = d; g = pc.poly.tags[m]; } }
          let rest: number[] | null = null;
          if (g >= 0 && !boundary.has(g)) {
            const ga = vOf(edges[g].a), gb = vOf(edges[g].b);
            rest = [ga, gb].map(inward).filter((w): w is number[] => !!w).sort((w1, w2) => w1.length - w2.length)[0] ?? null;
            if (rest) artery.add(g);
          } else if (g === SQUARE || g === MAIN || g === WATER || g === QUAY || (g === HEAD && P[1] > (level.z0 + level.z1) / 2)) rest = [];
          if (!rest) continue;
          const e = edges.push({ i: pc.cell, j: pc.cell, a: at, b: P }) - 1, halves = splitPoly(pc.poly, at, P, 0, e);
          if (halves.length < 2) { edges.pop(); continue; }
          artery.add(e);
          pieces.splice(k, 1, ...halves.map((h) => ({ ...pc, poly: h, c: centroidOf(h.pts), area: areaOf(h.pts) })));
          way2 = rest;
          break;
        }
      }
      if (!way2) continue;
      add(way1); add(way2);
      gateAt.set(V, way1.length > 1 ? verts[way1[way1.length - 2]] : x.gate);
      cityExits.push([verts[start], x.far]);
    }
    // The citadel: a ward of high ground at the city's edge, or within it (an inner castle); square enough to wall round. (Chosen once
    // the main streets are, so that none is cut through it.)
    const inCity = pieces.filter((p) => p.kind === 'city');
    if (o.citadel) {
      const free = (p: Piece) => !touches(p.poly, SQUARE) && !touches(p.poly, MAIN) && !touches(p.poly, HEAD) && !touches(p.poly, QUAY) && !onQuayFront(p.poly) && p.area > 1300 && thicknessOf(p.poly.pts) > 28
        // (Not one a main street was cut through from a gate.)
        && !p.poly.tags.some((g) => g >= 0 && edges[g].i === edges[g].j);
      // (Within the city or at its edge as asked; where no ward there will do, any that will.)
      let can = inCity.filter((p) => free(p) && (o.urbanCastle ? p.rank < 0.6 * inCity.length && p.rank > 0 : p.rank >= 0.55 * inCity.length));
      if (!can.length) can = inCity.filter(free);
      const pick = can.sort((a, b) => nat(b.c[0], b.c[1]) - 0.05 * b.area / 100 - (nat(a.c[0], a.c[1]) - 0.05 * a.area / 100))[0];
      if (pick) { pick.citadel = true; pick.classic = true; }
    }
    // Parks: a ward in eight or so, among the middle of the city, built on by nothing.
    if (o.greens) {
      const can = inCity.filter((p) => !p.citadel && !touches(p.poly, SQUARE) && !touches(p.poly, QUAY) && !onQuayFront(p.poly) && p.rank > 0.25 * inCity.length);
      const gq = cq.fork('greens'), want = Math.max(1, Math.round(inCity.length / 8));
      for (let k = 0; k < want && can.length; k++) can.splice(gq.int(0, can.length - 1), 1)[0].green = true;
    }
    // Brick, as the Baltic towns are built: merchants' houses with their gables to the street, broader houses with their eaves to it,
    // and warehouses on the water. A city in four is of brick all through but for its classical quarter; one in two has some wards of
    // it, those next to the classical quarter; one in four has none. (Of the country's clay: `brickCountry`.)
    {
      const bq = cq.fork('brick wards'), mode = bq.pick(['none', 'some', 'some', 'all'] as const);
      const can = inCity.filter((p) => !p.classic && !p.green && !p.citadel).sort((a, b) => a.rank - b.rank);
      const n = mode === 'all' ? can.length : mode === 'some' ? Math.max(1, Math.round(can.length * bq.range(0.2, 0.4))) : 0;
      for (const p of can.slice(0, n)) p.brick = true;
    }
    // A parish church of brick, in a ward of its own, standing back from its best street behind a yard: now and then one in a small
    // city, one in a medium, two in a large, not near each other.
    {
      const chq = cq.fork('churches'), want = o.size === 'large' ? 2 : o.size === 'medium' ? 1 : chq.chance(0.5) ? 1 : 0;
      const can = inCity.filter((p) => !p.green && !p.citadel && !touches(p.poly, SQUARE) && !touches(p.poly, QUAY) && p.rank > 0.2 * inCity.length && thicknessOf(p.poly.pts) > 30 && p.area > 1500 && !p.poly.tags.some((g) => g >= 0 && edges[g].i === edges[g].j));
      let made = 0;
      while (made < want && can.length) {
        const p = can.splice(chq.int(0, can.length - 1), 1)[0];
        if (inCity.some((o2) => o2.church && Math.hypot(o2.c[0] - p.c[0], o2.c[1] - p.c[1]) < 90)) continue;
        p.church = true; made++;
      }
    }
    // Along the roads beyond the city, houses here and there: the wards they pass through, near the city.
    for (const p of pieces) if (!p.kind && p.poly.tags.some((g) => g >= 0 && artery.has(g)) && Math.hypot(p.c[0] - heart[0], p.c[1] - heart[1]) < cityR + 140) p.kind = 'outskirt';
    const cityTags = new Set<number>();
    for (const p of pieces) if (p.kind === 'city') for (const g of p.poly.tags) if (g >= 0) cityTags.add(g);

    // ---- the walls: along the city's edge, from the shore round to the shore, a gate where each road comes in
    const wallEdges = new Set<number>();
    if (o.walls) {
      const segs: [Pt, Pt][] = [];
      for (const e of boundary) {
        if (!facesCountry(e)) continue;
        const E = edges[e];
        // (Not along the waterfront nor out over the sea; not through what is there first.)
        for (const [a, b] of clipFront([E.a, E.b], front0 - 1).flatMap(([a, b]) => obstacles.reduce<[Pt, Pt][]>((acc, [ob]) => acc.flatMap(([p, q]) => segmentOut(ob, p, q)), [[a, b]]))) segs.push([a, b]);
        wallEdges.add(e);
      }
      for (const line of chainSegments(segs)) {
        // (Cut where it would stand in the water or the river: a gap there, its ends towers.)
        for (const run of dryRuns(line, (x, z) => !dry(x, z) || inHarbour(t, x, z) || wetRiver(x, z, 1.5))) {
          if (run.length < 2) continue;
          const len = run.reduce((s, p, k) => (k ? s + Math.hypot(p[0] - run[k - 1][0], p[1] - run[k - 1][1]) : 0), 0);
          if (len < 12) continue;
          const wq = cq.fork(`wall${t.cityWalls?.length ?? 0}`);
          const gates: { x: number; z: number; out: number; w: number }[] = [], towers: { x: number; z: number; r: number }[] = [];
          for (const [v, outer] of gateAt) {
            const p = verts[v];
            if (!run.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.1)) continue;
            gates.push({ x: round(p[0]), z: round(p[1]), out: Math.round(Math.atan2(outer[1] - p[1], outer[0] - p[0]) * 1000) / 1000, w: round(ART + 1) });
          }
          // (A tower at every corner, and between where a length is long; none in a gate.)
          const r = round(wq.range(2.6, 3.4));
          const tower = (x: number, z: number) => { if (!gates.some((g) => Math.hypot(g.x - x, g.z - z) < g.w / 2 + r + 4) && !towers.some((q) => Math.hypot(q.x - x, q.z - z) < 14)) towers.push({ x: round(x), z: round(z), r }); };
          run.forEach((p, k) => {
            tower(p[0], p[1]);
            if (k + 1 < run.length) { const q = run[k + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.floor(l / 38); for (let m = 1; m <= n; m++) tower(p[0] + ((q[0] - p[0]) * m) / (n + 1), p[1] + ((q[1] - p[1]) * m) / (n + 1)); }
          });
          (t.cityWalls ??= []).push({ line: run.map(([x, z]) => [round(x), round(z)] as [number, number]), closed: false, towers, gates, height: WALL.height, thick: WALL.thick });
        }
      }
    }

    // ---- the streets' breadths, and each ward drawn in from them to its block, and cut by alleys
    const isStreet = (e: number) => !wallEdges.has(e) && (artery.has(e) || cityTags.has(e));
    const widthOf = (e: number) => (artery.has(e) ? ART : STREET);
    const inset = (g: number) => (g >= 0 ? (wallEdges.has(g) ? WALL.thick / 2 + 3 : isStreet(g) ? widthOf(g) / 2 : 1) : g === SQUARE || g === HEAD || g === MAIN ? 0.3 : g === EDGE ? 1 : 0);
    const alleys: { a: Pt; b: Pt; classic: boolean }[] = [];
    const ALLEY0 = -100;
    type Sub = { poly: Poly; piece: Piece };
    const subs: Sub[] = [];
    const wards = pieces.filter((p) => p.kind).sort((a, b) => (a.kind === b.kind ? a.rank - b.rank : a.kind === 'city' ? -1 : 1));
    for (const p of wards) {
      const blk = insetPoly(p.poly, inset);
      if (blk.pts.length < 3 || areaOf(blk.pts) < 150) continue;
      if (p.kind === 'outskirt' || p.green || p.citadel || p.church) { subs.push({ poly: blk, piece: p }); continue; }
      const parts = cutAlleys(blk, { most: p.classic ? mostClassic : mostTimber, chaos, sizeChaos: 0.4, gap: ALLEY, thinnest: p.classic ? 25 : 17 }, cq.fork(`alleys${p.cell}.${Math.round(p.c[0])}`), (a, b) => { alleys.push({ a, b, classic: p.classic }); return ALLEY0 - (alleys.length - 1); });
      for (const q of parts) if (areaOf(q.pts) >= 150 && thicknessOf(q.pts) >= 8) subs.push({ poly: q, piece: p });
    }

    // ---- the buildings: along every front of every block, the square's, the waterfront's, the quay's and the main streets' first
    const kept: { x: number; z: number; r: number; rings: Pt[][] }[] = [];
    const ringOf = (x: number, z: number, w: number, d: number, th: number, grow: number): Pt[] => {
      const c = Math.cos(th), sn = Math.sin(th), hw2 = w / 2 + grow, hd = d / 2 + grow;
      return [[-hw2, -hd], [hw2, -hd], [hw2, hd], [-hw2, hd]].map(([u, v]) => [x + u * sn + v * c, z - u * c + v * sn] as Pt);
    };
    // (A ring drawn in a little towards its middle, so that buildings wall to wall do not count as standing in each other.)
    const shrink = (ring: Pt[], by: number): Pt[] => { const [cx, cz] = centroidOf(ring); return ring.map(([x, z]) => { const l = Math.hypot(x - cx, z - cz) || 1; return [x + ((cx - x) / l) * by, z + ((cz - z) / l) * by] as Pt; }); };
    let sheds = 0;
    /**
     * Whether a building may stand where it has been put, and keeps it if so: within its block (`within`), on dry ground not too steep
     * and not banked more than five metres, clear of every other. A church, a chapel or a building with wings by every part of it.
     */
    const fits = (b: Building, within: Pt[], margin = -0.25) => {
      const whole = b.style === 'chapel' || b.brickwork?.kind === 'church' || !!b.wings?.length;
      const rings: Pt[][] = whole ? (outlineOf(b) as Pt[][]) : [ringOf(b.x, b.z, b.w, b.d, b.turn!, 0)];
      if (rings.some((ring) => ring.some(([x, z]) => !insideConvex(within, x, z, margin)))) return false;
      for (const [x, z] of [...rings.flat(), [b.x, b.z] as Pt]) if (!dry(x, z) || inHarbour(t, x, z) || wetRiver(x, z, 1.5)) return false;
      if (slopeAt(b.x, b.z) > 0.42) return false;
      if (Math.max(...rings.flat().map(([x, z]) => nat(x, z))) - (b.y ?? 0) > 5) return false;
      const shrunk = rings.map((ring) => shrink(ring, 0.05)), rad = Math.max(...rings.flat().map(([x, z]) => Math.hypot(x - b.x, z - b.z)));
      for (const o2 of kept) if (Math.hypot(o2.x - b.x, o2.z - b.z) < o2.r + rad && shrunk.some((r1) => o2.rings.some((r2) => !parted(r1, r2)))) return false;
      // (Sheds are not counted among the city's houses: they are light, and in yards.)
      if (b.style === 'shed' ? sheds >= SHEDS : t.buildings.length - sheds >= MOST) return false;
      kept.push({ x: b.x, z: b.z, r: rad, rings: shrunk });
      return true;
    };
    const facingOf = (p: Pt[], k: number): Pt => { const a = p[k], b = p[(k + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
    // (What each side of a block fronts, and how first it is built along: nothing, where it fronts nothing.)
    const priority = (g: number, outskirt: boolean, mid: Pt, facing: Pt): number => {
      if (outskirt) return g >= 0 && artery.has(g) ? 1 : -1;
      if (g === SQUARE || g === QUAY) return 0;
      if (g === WATER) return mid[0] > t.quay.x0 + 2 && mid[0] < t.quay.x1 - 2 ? 0 : -1;
      if (g === MAIN) return 1;
      if (g >= 0) return wallEdges.has(g) ? -1 : artery.has(g) ? 1 : 2;
      if (g === HEAD) return Math.abs(facing[0]) > 0.8 && laneW(facing[0] > 0 ? -1 : 1) >= 3 ? 3 : -1;
      if (g <= ALLEY0) return 4;
      return -1;
    };
    const bq0 = cq.fork('buildings'), wantChapel = cq.fork('chapel').chance(0.75);
    let chapelMade = false;
    subs.forEach(({ poly, piece }, n) => {
      const q = bq0.fork(`block${n}`), pts = poly.pts, N = pts.length, from = t.buildings.length;
      if (piece.green) { t.blocks.push({ ...boxOf(pts), kind: 'green', corners: pts.map(([x, z]) => [round(x), round(z)] as [number, number]) }); return; }
      // (A citadel that cannot be built where it was put leaves its ward to be built up as the classical quarter is.)
      if (piece.citadel && layCitadel(poly, piece, q)) return;
      const deepC = q.range(9.6, 11.8), deepT = q.range(6.4, 8.6), deepB = q.range(10, 13), outskirt = piece.kind === 'outskirt';
      const cornerCos = (k: number) => { const [px, pz] = pts[(k + N - 1) % N], [cx, cz] = pts[k], [nx, nz] = pts[(k + 1) % N], ax = px - cx, az = pz - cz, bx = nx - cx, bz = nz - cz; return (ax * bx + az * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz) || 1); };
      let sides = pts.map((a, k) => {
        const b = pts[(k + 1) % N], len = Math.hypot(b[0] - a[0], b[1] - a[1]), facing = facingOf(pts, k);
        return { k, a, len, dx: (b[0] - a[0]) / (len || 1), dz: (b[1] - a[1]) / (len || 1), tag: poly.tags[k], pri: priority(poly.tags[k], outskirt, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], facing) };
      }).filter((S) => S.pri >= 0 && S.len > 6).sort((a, b) => a.pri - b.pri || b.len - a.len);
      const done = new Map<number, number>();
      const edgeOfSide = (S: (typeof sides)[number]) => (u: number): [number, number] => [S.a[0] + S.dx * u, S.a[1] + S.dz * u];
      /** A building standing back from the middle of a side behind a yard `yard` deep, facing out over it; kept if it fits. */
      const standBack = (S: (typeof sides)[number], spec: Omit<Building, 'x' | 'z' | 'faces'>, yard: number): Building | null => {
        const turn = Math.atan2(S.dx, -S.dz), fx = Math.cos(turn), fz = Math.sin(turn), [ex, ez] = edgeOfSide(S)(S.len / 2);
        const b: Building = { ...spec, x: round(ex - fx * (yard + spec.d / 2)), z: round(ez - fz * (yard + spec.d / 2)), faces: 'w', turn: Math.round(turn * 1000) / 1000 };
        b.y = round(townY(ex + fx * 1.5, ez + fz * 1.5) * 100) / 100;
        return fits(b, pts, 0) ? b : null;
      };
      // A parish church of brick, in its own ward: along the ward's best street, behind a yard, the largest that fits.
      if (piece.church) {
        // (Along the longest side that fronts a street; as long as that side allows, up to the largest a town builds.)
        const S = sides.filter((S0) => S0.pri <= 2 && S0.len > 30).sort((a, b) => b.len - a.len)[0], cq2 = q.fork('church');
        if (S) for (const room of [48, 40, 33, 28].map((r) => Math.min(r, Math.floor(S.len - 4))).filter((r, k, all) => r >= 26 && all.indexOf(r) === k)) {
          const spec = dealChurch(cq2.fork(`deal${room}`), room, country);
          const b = spec ? standBack(S, spec, round(cq2.range(4, 8))) : null;
          if (!b) continue;
          const pl = planBrick(b);
          if (pl) b.plan = pl;
          t.buildings.push(b);
          sides = sides.filter((S0) => S0 !== S);
          done.set(S.k, b.d + 6);
          break;
        }
      }
      // A chapel by a road beyond the city: the first ward along a road with a side long enough, its long side to the road, its tower at
      // one end (`dealChapel`, as a village's church is dealt).
      if (outskirt && wantChapel && !chapelMade) {
        const { W, D, H, before, chapel } = dealChapel(q.fork('chapel'));
        const S = sides.find((S0) => S0.len > W + 12);
        const b = S ? standBack(S, { style: 'chapel', w: W, d: D, storeys: 1, heights: [H], bays: 1, colour: [0.9, 0.88, 0.82], chapel: { end: q.fork('chapel end').chance(0.5) ? -1 : 1, ...chapel } }, round(before + 1)) : null;
        if (b && S) { t.buildings.push(b); chapelMade = true; done.set(S.k, D + before); }
      }
      for (const S of sides) {
        const room = depthFrom(pts, S.k) / 2 - 0.4;
        let classic = piece.classic && !outskirt, depth = Math.min(classic ? deepC : deepT, room);
        if (classic && depth < 8.6) { classic = false; depth = Math.min(deepT, room); }
        // (A ward of brick builds deeper lots, as merchants' houses run back from the street; where its lot is shallow, timber.)
        const brick = piece.brick && !outskirt && !classic && room >= 8.5;
        if (brick) depth = Math.min(deepB, room);
        if (depth < 5) continue;
        const trim = (cos: number, nb: number) => { const sin = Math.sqrt(Math.max(0.05, 1 - cos * cos)), own = cos > 0 ? (depth * cos) / sin + 0.3 : 0; return done.has(nb) ? Math.max(own, (done.get(nb)! * (1 + Math.max(0, cos))) / sin + 0.3) : own; };
        const ta = trim(cornerCos(S.k), (S.k + N - 1) % N), tb = trim(cornerCos((S.k + 1) % N), (S.k + 1) % N);
        // (Brick wards keep warehouses on the water, the waterfront's and the river's quays; elsewhere canal houses stand there.)
        const canal = !brick && (S.tag === QUAY || (dutch && S.tag === WATER) || (dutch && classic && S.tag !== SQUARE));
        const turn = Math.atan2(S.dx, -S.dz);
        fillFront(q, classic, edgeOfSide(S), ta, S.len - tb, turn, depth, canal, (b) => (outskirt && !q.fork(`gap${t.buildings.length}`).chance(0.55) ? false : fits(b, pts)), brick ? { kind: S.tag === WATER || S.tag === QUAY ? 'store' : undefined } : undefined);
        done.set(S.k, depth);
      }
      // Sheds of boards in the yards, behind a third of the timber houses and the houses of brick: for wood, tools, a goat or a cart.
      for (const b of t.buildings.slice(from)) {
        if (!(b.style === 'timber' || (b.style === 'brick' && b.brickwork?.kind !== 'church'))) continue;
        const sq2 = q.fork(`shed${t.buildings.indexOf(b)}`);
        if (!sq2.chance(0.33)) continue;
        const th = b.turn!, fx = Math.cos(th), fz = Math.sin(th), sw = round(sq2.range(2.4, 3.4)), sd = round(sq2.range(2, 2.8)), hand = sq2.chance(0.5) ? 1 : -1;
        const back = b.d / 2 + 1.2 + sd / 2, across = hand * Math.max(0, b.w / 2 - sw / 2 - 0.4), ux = Math.sin(th), uz = -Math.cos(th);
        const shed: Building = { style: 'shed', w: sw, d: sd, storeys: 1, heights: [round(sq2.range(2.2, 2.6))], bays: 1, colour: sq2.pick([[0.42, 0.33, 0.24], [0.36, 0.28, 0.2], [0.5, 0.4, 0.3], [0.32, 0.3, 0.28]] as [number, number, number][]), x: round(b.x - fx * back + ux * across), z: round(b.z - fz * back + uz * across), faces: 'w', turn: th, y: b.y };
        if (fits(shed, pts, 0)) { t.buildings.push(shed); sheds++; }
      }
      const mine = t.buildings.slice(from);
      if (!mine.length) return;
      // (A closed block of classical buildings is entered through a carriage way under one of them, as the grid's are.)
      const classical0 = mine.filter((b) => b.style === 'imperial');
      if (piece.classic && classical0.length >= 3 && !classical0.some((b) => b.arch)) {
        const pick = classical0.filter((b) => archable(b) && !b.dress?.pavilions).sort((p0, p1) => p1.w - p0.w)[0];
        if (pick) { const r = q.fork('arch'); pick.arch = { side: r.chance(0.5) ? -1 : 1 }; pick.plan = planClassical(pick, r.fork('plan')); }
      }
      // (Beyond the city, each house's lot, the house and a yard behind it, is a block, as in a grown town; within it, the block.)
      if (outskirt) for (const b of mine) {
        if (b.style === 'shed') continue;
        const fx = Math.cos(b.turn!), fz = Math.sin(b.turn!), yard = 5, corners = ringOf(b.x - (fx * yard) / 2, b.z - (fz * yard) / 2, b.w, b.d + yard, b.turn!, 0).map(([x, z]) => [round(x), round(z)] as [number, number]);
        t.blocks.push({ ...boxOf(corners), kind: 'timber', corners: wound(corners) });
      }
      else t.blocks.push({ ...boxOf(pts), kind: piece.classic ? 'classical' : 'timber', corners: pts.map(([x, z]) => [round(x), round(z)] as [number, number]) });
    });

    /**
     * The citadel, built as a valley's castle is (`castle.ts`): its curtain a metre and a half within its ward's block, towers of
     * several kinds at the sharpest of its corners, its gate in the length that fronts its best street; its bailey levelled at the
     * level of that street, within a metre or so; its keep at the back, furthest from the gate, a tower that can be gone into and
     * climbed; a great classical building in the court facing the gate where there is room for one; and the stair to the walk, ranges
     * against the curtain and a well, laid out about them as a castle's bailey is.
     */
    function layCitadel(poly: Poly, piece: Piece, q: Rng): boolean {
      const inner = insetPoly(poly, () => 1.5);
      if (inner.pts.length < 3) return false;
      // (Corners nearer each other than five metres made one, so that no length of curtain is a stub.)
      const P = inner.pts.map((p, k) => ({ p, tag: inner.tags[k] }));
      for (let changed = true; changed && P.length > 3;) {
        changed = false;
        for (let k = 0; k < P.length; k++) { const a = P[k].p, b = P[(k + 1) % P.length].p; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 5) { P.splice((k + 1) % P.length, 1); changed = true; break; } }
      }
      const ring = P.map((e) => [round(e.p[0]), round(e.p[1])] as [number, number]), N = ring.length;
      if (!soundWall(ring)) return false;
      // The gate in the length that fronts the best street: a main street before any, then the square or the main street, the longer.
      let gk = -1, best = -Infinity;
      for (let k = 0; k < N; k++) {
        const g = P[k].tag, a = ring[k], b = ring[(k + 1) % N], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const score = (g >= 0 && artery.has(g) ? 100 : g >= 0 && isStreet(g) ? 50 : g === SQUARE || g === MAIN ? 80 : 0) + len;
        if (len > 14 && score > best) { best = score; gk = k; }
      }
      if (gk < 0) return false;
      const ga = ring[gk], gb = ring[(gk + 1) % N], gx = (ga[0] + gb[0]) / 2, gz = (ga[1] + gb[1]) / 2, out = facingOf(ring, gk);
      // Its towers: at the sharpest corners, not hard by the gate, three to five of them, each its own kind.
      const turnAt = (k: number) => { const [px, pz] = ring[(k + N - 1) % N], [cx, cz] = ring[k], [nx, nz] = ring[(k + 1) % N]; return Math.abs(Math.atan2((nx - cx) * (pz - cz) - (nz - cz) * (px - cx), (nx - cx) * (px - cx) + (nz - cz) * (pz - cz))); };
      const kinds: CastleTower['kind'][] = ['round', 'half', 'square', 'round'], want = q.int(3, 5), towerAt = new Map<number, Pick<CastleTower, 'kind' | 'r' | 'over' | 'roof'>>();
      for (const k of ring.map((_, k) => k).filter((k) => Math.hypot(ring[k][0] - gx, ring[k][1] - gz) > 9).sort((a, b) => turnAt(a) - turnAt(b))) {
        if (towerAt.size >= want) break;
        const kind = kinds[(towerAt.size + q.int(0, 3)) % 4];
        towerAt.set(k, { kind, r: round(kind === 'square' ? q.range(3, 3.8) : q.range(3.3, 4.4)), over: round(q.range(4.5, 8)), roof: kind === 'square' ? (q.chance(0.5) ? 'cone' : 'battlement') : q.chance(0.6) ? 'cone' : 'battlement' });
      }
      // Its bailey's level: the land's within it, kept within a metre below and a metre and a half above the street before the gate.
      const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
      let sum = 0, n = 0;
      for (let z = Math.min(...zs); z < Math.max(...zs); z += 3) for (let x = Math.min(...xs); x < Math.max(...xs); x += 3) if (insideConvex(ring, x, z)) { sum += nat(x, z); n++; }
      const road = townY(gx + out[0] * 5, gz + out[1] * 5), floor = round(Math.min(road + 1.5, Math.max(road - 1, n ? sum / n : road)));
      // The keep: at the back, furthest from the gate, a few paces in from the curtain; its door towards the bailey's middle.
      const [cx, cz] = centroidOf(ring), half = round(q.range(3.2, 3.7)), H2 = 2.4 / 2;
      let keep: Tower | null = null;
      for (const [p, inset] of ring.slice().sort((a, b) => Math.hypot(b[0] - gx, b[1] - gz) - Math.hypot(a[0] - gx, a[1] - gz)).flatMap((p) => [8, 11, 14, 18].map((d) => [p, d] as [Pt, number]))) {
        const dx = cx - p[0], dz = cz - p[1], l = Math.hypot(dx, dz) || 1;
        if (inset > l - half) continue;
        const kx = round(p[0] + (dx / l) * inset), kz = round(p[1] + (dz / l) * inset), sqr: Pt[] = [[kx - half, kz - half], [kx + half, kz - half], [kx + half, kz + half], [kx - half, kz + half]];
        if (!sqr.every(([x, z]) => insideConvex(ring, x, z, H2 + 1))) continue;
        keep = { x: kx, z: kz, half, storeys: q.int(7, 8), door: kx < cx ? 'e' : 'w', castle: true };
        kept.push({ x: kx, z: kz, r: half * 1.5 + 1, rings: [shrink(sqr, -0.9)] });
        break;
      }
      if (!keep) return false;
      // The great building, facing the gate: near it, or in the middle of the court; the broadest that fits, with wings if they fit.
      const court = insetPoly({ pts: ring, tags: ring.map(() => EDGE) }, () => H2 + 4);
      let palace: Building | null = null;
      if (court.pts.length >= 3) {
        const turn = Math.atan2(out[1], out[0]), [mx, mz] = centroidOf(court.pts);
        for (const bays of [13, 11, 9, 7, 5]) {
          if (palace) break;
          const r1 = q.fork(`palace${bays}`), deep = r1.range(10, 12), spec = classical(r1, bays, deep, r1.pick(STUCCO));
          for (const [px, pz] of [[gx - out[0] * (H2 + 9 + deep / 2), gz - out[1] * (H2 + 9 + deep / 2)], [mx, mz]] as Pt[]) {
            for (const wings of [true, false]) {
              const bld: Building = { ...spec, x: round(px), z: round(pz), faces: 'w', turn, y: floor };
              if (wings) { const width = round(r1.range(6, Math.min(8.8, bld.w / 2 - 4))); bld.wings = [-1, 1].map((side) => ({ side: side as -1 | 1, width, length: round(r1.range(8, 12)) })); }
              if (!fits(bld, court.pts, 0)) continue;
              classicalVariations(bld, r1.fork('variations'));
              dealDress(bld, r1.fork('dress'), { raise: 1.8, fall: 0, columns: true, fit: true });
              bld.plan = planClassical(bld, r1.fork('plan'));
              t.buildings.push(bld); palace = bld;
              break;
            }
            if (palace) break;
          }
        }
      }
      // The castle: the curtain through the corners, the gate in the middle of its length, the bailey laid out about the keep and the
      // great building and the way from its door to the gate.
      const plan: CastlePlan = { corners: ring.map(([x, z], k) => ({ x, z, ...(towerAt.has(k) ? { tower: towerAt.get(k)! } : {}) })), gate: { i: gk, t: 0.5 }, height: round(q.range(9, 11)), thick: 2.4 };
      const pr = palace ? outlineOf(palace).flat() : null;
      const about = { keep, ...(pr && palace ? { house: { x0: Math.min(...pr.map((p) => p[0])), x1: Math.max(...pr.map((p) => p[0])), z0: Math.min(...pr.map((p) => p[1])), z1: Math.max(...pr.map((p) => p[1])) }, door: [palace.x + Math.cos(palace.turn!) * (palace.d / 2 + 1), palace.z + Math.sin(palace.turn!) * (palace.d / 2 + 1)] as [number, number] } : {}) };
      const castle = castleOfPlan(plan, { gate: { x: gx, z: gz, out: 0, w: 3.8 }, rise: 0 } as Castle, q.fork('bailey'), about);
      t.citadel = { castle, floor, keep };
      t.blocks.push({ ...boxOf(ring), kind: 'classical', corners: ring });
      return true;
    }

    // ---- the streets: the waterfront, the main street, the lanes beside the house, the river's quays; the edges between wards; the alleys
    t.streets.push({ line: lineAt([[t.quay.x0 + 2, qz - apron / 2], [t.quay.x1 - 2, qz - apron / 2]]), width: apron, kind: 'street' });
    if (away) t.streets.push({ line: lineAt([[mainMid, front0], [mainMid, sq.z1 - 0.5]]), width: MAINW, kind: 'street', surface: 'setts' });
    for (const side of [-1, 1]) {
      const x = side < 0 ? (sq.x0 + level.x0) / 2 : (sq.x1 + level.x1) / 2, w = laneW(side);
      // (Ending two metres short of the back of the terrace's ground, which the houses behind the house front.)
      if (w >= 3) t.streets.push({ line: lineAt([[x, sq.z0 + 1], [x, level.z0 - 2]]), width: round(Math.min(6, w)), kind: 'lane' });
    }
    if (corridor) for (const bank of [-1, 1]) {
      const x = riverX + bank * (riverW / 2 + riverQuay / 2);
      t.streets.push({ line: lineAt([[x, front0 + 0.5], [x, zTop]]), width: riverQuay, kind: 'street', surface: 'setts' });
    }
    const classicCells = new Set(pieces.filter((p) => p.kind === 'city' && p.classic).map((p) => p.cell)), wardPolys = subs.map((q) => q.poly.pts);
    const byKind = new Map<string, [Pt, Pt][]>();
    edges.forEach((E, e) => {
      if (!isStreet(e)) return;
      const inside = cityCells.has(E.i) || cityCells.has(E.j);
      const surface = !inside ? 'gravel' : classicCells.has(E.i) || classicCells.has(E.j) ? (artery.has(e) ? 'setts' : 'flags') : artery.has(e) ? 'setts' : 'setts';
      const key = `${artery.has(e) ? ART : STREET}|${surface}`;
      let parts = clipFront([E.a, E.b], front0 + 0.5);
      for (const [ob] of obstacles) parts = parts.flatMap(([a, b]) => segmentOut(ob, a, b));
      // (Nor through a block, nor nearer one than half its breadth: an edge between two wards lies along both their blocks, half its
      // breadth from each, but a ward may have been cut back from it by what is there first, and the edge then runs where nothing
      // drew a block in from it.)
      const half = (artery.has(e) ? ART : STREET) / 2 - 1, inWard = (x: number, z: number) => wardPolys.some((w) => insideConvex(w, x, z, -half));
      for (const [a, b] of parts) for (const run of dryRuns(sampled([a, b], 1), (x, z) => (!dry(x, z) && !(z > front0 - 1)) || inHarbour(t, x, z) || inWard(x, z), (x, z) => (wetRiver(x, z, 1) ? riverAt(t, x, z).half : -1))) {
        if (run.length < 2) continue;
        (byKind.get(key) ?? byKind.set(key, []).get(key)!).push([run[0], run[run.length - 1]]);
      }
    });
    for (const [key, segs] of byKind) {
      const [w, surface] = key.split('|');
      for (const line of chainSegments(segs)) {
        const len = line.reduce((s, p, k) => (k ? s + Math.hypot(p[0] - line[k - 1][0], p[1] - line[k - 1][1]) : 0), 0);
        if (len > 3) t.streets.push({ line: lineAt(line), width: Number(w), kind: 'street', surface: surface as 'setts' | 'flags' | 'gravel' });
      }
    }
    for (const al of alleys) {
      const l = Math.hypot(al.b[0] - al.a[0], al.b[1] - al.a[1]) || 1, ux = (al.b[0] - al.a[0]) / l, uz = (al.b[1] - al.a[1]) / l;
      t.streets.push({ line: lineAt([[al.a[0] - ux * 0.6, al.a[1] - uz * 0.6], [al.b[0] + ux * 0.6, al.b[1] + uz * 0.6]]), width: ALLEY, kind: 'lane', surface: al.classic ? 'setts' : 'dirt' });
    }
  }

  /**
   * A town grown rather than planned (`grown.ts`), as watabou's villages grow, on the land this coast gave: the waterfront along the
   * quay, the square under the house and (where there is one) the river's far quay are there first; lanes grow out from them over the
   * land, along the slope where it is steep and up it where it is gentle, branching where they have gone far enough and joining what
   * they come up to, and thinning into tracks to a farmstead at the town's edge. Then houses line every way, fronts to it: classical
   * buildings where the town is thickest, about the square and the harbour; canal houses along the river's quay (and the waterfront,
   * in a Dutch town); timber houses beyond. Each house's lot, the house and a yard behind it, is a block of the town.
   */
  function layOutGrown(): void {
    const gq = rng.fork('grown'), sq = t.square, zTop = Math.min(level.z0 - 14, sq.z0 - 20);
    const heart = { x: qx, z: qz - apron };
    const reach = gq.range(140, 210), classicCut = gq.range(0.6, 0.72);
    const inRect = (r: Rect, x: number, z: number, m: number) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;
    // (The river's straight course beside the square, and its quays: kept clear. Its course above that is laid later, and what it
    // runs through then is taken away.)
    const inRiver = (x: number, z: number, m: number) => corridor > 0 && z > zTop - 6 && z < qz && Math.abs(x - riverX) < corridor / 2 + m;
    // (The low ground along the waterfront is made up to the quay's level, as the grid's front blocks are.)
    const dry = (x: number, z: number) => nat(x, z) > sea + 1 || (z > qz - apron - 12 && z < qz && x > t.quay.x0 && x < t.quay.x1);
    const offQuay = (x: number) => Math.max(0, t.quay.x0 - x, x - t.quay.x1);
    const land: GrowLand = {
      open: (x, z) => inRect(box, x, z, -40) && z < qz - 0.5 && offSquare(t, x, z) > 1 && !inRect(level, x, z, 2.5) && !inRiver(x, z, 0.5) && dry(x, z) && !inHarbour(t, x, z) && slopeAt(x, z) < 0.42,
      density: (x, z) => {
        if (!inRect(box, x, z, -40) || !dry(x, z)) return 0;
        // (Thickest about the square and along the harbour, thinning inland and along the shore beyond the quay.)
        const core = Math.min(Math.hypot(x - heart.x, z - heart.z), Math.hypot(offQuay(x), (qz - apron - z) * 1.4) + 10);
        const steep = 1 - smooth((slopeAt(x, z) - 0.24) / 0.2);
        return (1 - smooth((core - 30) / reach)) * steep;
      },
      height: nat,
    };
    // The ways there first: the waterfront, the square's two sides (or across the river, its far quay), the river's quays, and the
    // lanes either side of the house's terrace.
    const wf: Pt[] = [[t.quay.x0 + 2, qz - apron / 2], [t.quay.x1 - 2, qz - apron / 2]];
    t.streets.push({ line: lineAt(wf), width: apron, kind: 'street' });
    const given: GivenWay[] = [{ points: wf, clear: apron / 2 + 0.1, setback: apron / 2 + 0.3, span: [0, t.quay.x1 - t.quay.x0 - 4], ends: true, spread: 1.35, tight: true }];
    let farQuay = -1, nearQuay = -1;
    for (const side of [-1, 1]) {
      if (corridor && side === riverSide) {
        const x = riverX + side * (riverW / 2 + riverQuay / 2);
        given.push({ points: [[x, qz - apron + 0.5], [x, zTop]], clear: riverQuay / 2 + 0.1, setback: riverQuay / 2 + 0.3, span: [0, qz - apron + 0.5 - zTop], spread: 1.35, tight: true });
        farQuay = given.length - 1;
        // (And the near quay, between the river and the square: where the square's edge stands back from the river, as an oval's or
        // an irregular square's does, houses face the river from there too.)
        const xn = riverX - side * (riverW / 2 + riverQuay / 2);
        given.push({ points: [[xn, qz - apron + 0.5], [xn, zTop]], clear: riverQuay / 2 + 0.1, setback: riverQuay / 2 + 0.3, span: [0, qz - apron + 0.5 - zTop], spread: 1.35, tight: true });
        nearQuay = given.length - 1;
      }
    }
    // (The square's edge but its north side, against the house's terrace: from its north-east corner round by the south to its
    // north-west, as a way that houses face from outside it and lanes leave.)
    {
      const ring = squareRing(t), edge: Pt[] = [...ring.slice(1), ring[0]];
      let len = 0;
      for (let k = 1; k < edge.length; k++) len += Math.hypot(edge[k][0] - edge[k - 1][0], edge[k][1] - edge[k - 1][1]);
      given.push({ points: edge, clear: 0.1, setback: 0.3, span: [0, len], spread: 1.35, tight: true });
    }
    // The main street, where the square stands back from the harbour: from the middle of its south side straight down to the
    // waterfront, the way the player comes up from the harbour; a way houses line and lanes leave, as the waterfront is.
    if (away) {
      const mid = (t.stair.x0 + t.stair.x1) / 2, W = 7, pts: Pt[] = [[mid, qz - apron], [mid, sq.z1 - 0.5]];
      t.streets.push({ line: lineAt(pts), width: W, kind: 'street', surface: 'setts' });
      given.push({ points: pts, clear: W / 2 + 0.2, setback: W / 2 + 0.5, span: [0, qz - apron - sq.z1 + 0.5], spread: 1.35, tight: true });
    }
    if (corridor) for (const bank of [-1, 1]) {
      const x = riverX + bank * (riverW / 2 + riverQuay / 2);
      t.streets.push({ line: lineAt([[x, qz - apron + 0.5], [x, zTop]]), width: riverQuay, kind: 'street', surface: 'setts' });
    }
    for (const side of [-1, 1]) {
      const x = side < 0 ? (sq.x0 + level.x0) / 2 : (sq.x1 + level.x1) / 2, w = Math.abs(side < 0 ? level.x0 - sq.x0 : sq.x1 - level.x1);
      if (w < 3) continue;
      const pts: Pt[] = [[x, sq.z0 + 1], [x, level.z0 - 2]];
      t.streets.push({ line: lineAt(pts), width: round(Math.min(6, w)), kind: 'lane' });
      given.push({ points: pts, clear: Math.min(6, w) / 2 + 0.3, setback: 3 });
    }
    const LANE = round(gq.range(4.8, 6.2));
    const opts: GrowOptions = {
      step: 4, block: gq.range(20, 30), rigid: gq.range(0.1, 0.22), laneClear: LANE / 2 + 0.2, laneSetback: LANE / 2 + 0.6,
      longest: gq.range(110, 180), most: gq.int(30, 46), trail: [14, 36], houses: gq.int(170, 230), apart: LANE + gq.range(14, 18),
    };
    const ways = growWays(given, land, opts, gq.fork('ways'));

    // The houses, and each one's lot.
    type Spec = Omit<Building, 'x' | 'z' | 'faces'>;
    // (Each kept ring with the building it is the ground of, and each building's lot, so that one can give way to another.)
    const kept: [number, number][][] = [], keptBy: Building[] = [], lotOf = new Map<Building, (typeof t.blocks)[number]>();
    const evict = (o: Building) => {
      t.buildings.splice(t.buildings.indexOf(o), 1);
      const blk = lotOf.get(o);
      if (blk) t.blocks.splice(t.blocks.indexOf(blk), 1);
      for (let k = kept.length - 1; k >= 0; k--) if (keptBy[k] === o) { kept.splice(k, 1); keptBy.splice(k, 1); }
    };
    const ringOf = (x: number, z: number, w: number, d: number, th: number, grow: number): [number, number][] => {
      const c = Math.cos(th), sn = Math.sin(th), hw2 = w / 2 + grow, hd = d / 2 + grow;
      return [[-hw2, -hd], [hw2, -hd], [hw2, hd], [-hw2, hd]].map(([u, v]) => [x + u * sn + v * c, z - u * c + v * sn]);
    };
    const parted = (a: [number, number][], b: [number, number][]) => {
      for (const poly of [a, b]) for (let i = 0; i < poly.length; i++) {
        const [x0, z0] = poly[i], [x1, z1] = poly[(i + 1) % poly.length], nx = z1 - z0, nz = x0 - x1;
        const pa = a.map(([x, z]) => x * nx + z * nz), pb = b.map(([x, z]) => x * nx + z * nz);
        if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return true;
      }
      return false;
    };
    let dealt = 0;
    const deal = (_: number, d: number, way: number): Spec => {
      const r = gq.fork(`house${dealt++}`);
      const canal = way === farQuay || way === nearQuay || (dutch && way === 0);
      if (canal) { const c = dealCanalHouse(r.fork('canal'), { deep: r.range(10, 12), room: r.range(5, 9), country }); if (c) return { ...c, d: r.range(10, 12) }; }
      // (Classical buildings face the waterfront, the square and the river's quay, where the town is thick, as the grid's classical
      // quarter does; on a lane only now and then in the heart of the town, where it is straight enough to take one.)
      if (d > classicCut && (way < given.length || (d > 0.85 && r.chance(0.3)))) return classical(r, r.pick([5, 5, 7, 7, 9]), r.range(9.6, 11.8), r.pick(STUCCO));
      return timber(r, r.range(6, 8.8), r.range(6.4, 8.6), r.pick(WASHES));
    };
    /**
     * A classical building whose end looks toward the river's quay is given a wing that fronts the river: where its end stands close
     * by the quay, one back along it, turned to run with the river; where it stands further off, across the ground between, one out
     * from its back corner square to the river, its far end standing on the quay. Either way an L that opens wider or narrower than a
     * right angle however the building stands (`lean`, see `wingFrame`). It returns the wing's ground on the site, if it has room there.
     */
    const lanes = () => ways.filter((_, k) => k !== farQuay && k !== nearQuay);
    // (Canal houses on the quay give way to what fronts the river, `most` of them at the most: the river is the point of it. Nothing else
    // does. Those in the way of a ring of ground, or null where something else is.)
    const giving = (ring: [number, number][], most: number) => {
      const inWay = [...new Set(kept.flatMap((o, k) => (parted(ring, o) ? [] : [keptBy[k]])))];
      return inWay.length > most || inWay.some((o) => o.style !== 'canal') ? null : inWay;
    };
    const onGround = (pts: [number, number][]) => !pts.some(([x, z]) => !inRect(box, x, z, -40) || offSquare(t, x, z) < 0.1 || inRect(level, x, z, 1.5) || inRiver(x, z, 0.2) || z > qz - apron + 0.1 || !dry(x, z) || inHarbour(t, x, z));
    const withMids = (core: [number, number][]) => [...core, ...core.map((p, k) => [(p[0] + core[(k + 1) % core.length][0]) / 2, (p[1] + core[(k + 1) % core.length][1]) / 2] as [number, number])];
    /**
     * A wedge (`wedge`) carrying the building's end on along its front and its back to the river's quay, so that its end stands along
     * the quay, slanting as the river runs; where that is no more than 34 metres, and the end slants no more than 65 degrees from square.
     * Kept clear of the way the building fronts as its front is, and of every other.
     */
    const riverWedge = (b: Building, side: -1 | 1, own: number, edge: number): [number, number][] | null => {
      const fx = Math.cos(b.turn!), fz = Math.sin(b.turn!), rate = side * fz, target = edge - Math.sign(riverX - b.x) * 0.5;
      if (Math.abs(rate) < 0.4) return null;
      const e = (side * b.w) / 2, [x0] = fromBuilding(b, e, 0), [x1] = fromBuilding(b, e, b.d);
      const front = round((target - x0) / rate), back = round((target - x1) / rate);
      if (front < 0 || back < 0 || Math.max(front, back) < 2 || Math.max(front, back) > 34 || Math.abs(front - back) > b.d * Math.tan((65 * Math.PI) / 180)) return null;
      const local: [number, number][] = [[e, 0], [e + side * front, 0], [e + side * back, b.d], [e, b.d]];
      const core = local.map(([u, v]) => fromBuilding(b, u, v)), ring = insetRing(local, local.map(() => -0.3)).map(([u, v]) => fromBuilding(b, u, v));
      if (!onGround(withMids(core))) return null;
      // (Its front no nearer the way it fronts than the building's own front stands.)
      const ownWay = ways[own], ownClear = own < given.length ? given[own].clear : opts.laneClear;
      if ([core[1], [(core[0][0] + core[1][0]) / 2, (core[0][1] + core[1][1]) / 2] as [number, number]].some(([x, z]) => nearLine(ownWay.points.map(([px, pz]) => [px, pz, 0] as [number, number, number]), x, z).off < ownClear - 0.05)) return null;
      const reach = Math.max(front, back), [mx, mz] = fromBuilding(b, e + (side * reach) / 2, b.d / 2);
      if (!ways.every((w, k) => k === own || k === farQuay || k === nearQuay || clearOfWays([w], mx, mz, reach, b.d, b.turn!, k < given.length ? given[k].clear : LANE / 2 + 0.3))) return null;
      const inWay = giving(ring, 6);
      if (!inWay || Math.max(...ring.map(([x, z]) => nat(x, z))) - (b.y ?? 0) > 5) return null;
      for (const o of inWay) evict(o);
      b.wedge = { side, front, back };
      return ring;
    };
    const riverWing = (b: Building, own: number): [number, number][] | null => {
      if (!corridor) return null;
      const fx = Math.cos(b.turn!), fz = Math.sin(b.turn!), wq = gq.fork(`river wing${t.buildings.length}`);
      const edge = riverX - Math.sign(riverX - b.x) * (corridor / 2);
      for (const side of [-1, 1] as const) {
        const [cx, cz] = fromBuilding(b, (side * b.w) / 2, b.d), [ox] = fromBuilding(b, side * (b.w / 2 + 1), b.d), off = Math.abs(edge - cx);
        // (The end facing the river, its back corner between the square and the harbour's apron.)
        if (Math.sign(ox - cx) !== Math.sign(edge - cx) || cz < zTop || cz > qz - apron || off > 30) continue;
        // A wedge out to the quay first; or, where the end's back corner stands close by the quay, as often a wing along it.
        if (!(off < 6 && wq.chance(0.5))) { const ring = riverWedge(b, side, own, edge); if (ring) return ring; }
        // The ways the wing may run, in the site: along the river, the way that leads back from the building's front; or straight out
        // to it. Each as the building's own measures, how far it turns from square to the back, and how long it is.
        const options: { ax: number; az: number; lengths: number[] }[] = [];
        if (off < 6) options.push({ ax: 0, az: fz < 0 ? 1 : -1, lengths: [round(wq.range(12, 22)), 14, 10] });
        if (off > 7 && off < 26) options.push({ ax: Math.sign(edge - cx), az: 0, lengths: [round(off - 0.4)] });
        for (const { ax, az, lengths } of options) {
          const du = ax * fz - az * fx, dv = -(ax * fx + az * fz), lean = Math.round((Math.atan2(side * du, dv) * 180) / Math.PI);
          if (lean < -35 || lean > 55) continue;
          // (As broad as the back allows: a wing that leans covers more of it than its breadth.)
          const cos = Math.cos((lean * Math.PI) / 180), most = Math.min(8.8, (b.w / 2 - 1.5) * cos);
          if (most < 4.8) continue;
          const width = round(wq.range(4.8, most));
          for (const length of lengths) {
            const g = { side, width, length, ...(lean ? { lean } : {}) }, wf = wingFrame(b, g);
            const part = { u0: side > 0 ? b.w / 2 - width : -b.w / 2, u1: side > 0 ? b.w / 2 : -b.w / 2 + width, v0: b.d + wf.foot, v1: b.d + length, turned: { to: wf.to, from: wf.from } };
            const ring = partCorners(part, -0.3).map(([u, v]) => fromBuilding(b, u, v)), core = partCorners(part).map(([u, v]) => fromBuilding(b, u, v));
            const pts = [...core, ...core.map((p, k) => [(p[0] + core[(k + 1) % 4][0]) / 2, (p[1] + core[(k + 1) % 4][1]) / 2] as [number, number])];
            if (!onGround(pts)) continue;
            const inWay = giving(ring, 3);
            if (!inWay || Math.max(...ring.map(([x, z]) => nat(x, z))) - (b.y ?? 0) > 5) continue;
            // (Clear of the lanes, as the houses along them are; the quays are kept clear by the river's corridor.)
            const mx = core.reduce((sum, p) => sum + p[0], 0) / 4, mz = core.reduce((sum, p) => sum + p[1], 0) / 4;
            if (!clearOfWays(lanes(), mx, mz, width, length - wf.foot, Math.atan2(az, ax), LANE / 2 + 0.3)) continue;
            for (const o of inWay) evict(o);
            b.wings = [g];
            return ring;
          }
        }
      }
      return null;
    };
    const place = (lot: Lot<Spec>): boolean => {
      const s = lot.house, b: Building = { ...s, x: round(lot.x), z: round(lot.z), faces: 'w', turn: lot.turn };
      const ring = ringOf(b.x, b.z, b.w, b.d, lot.turn, 0.3);
      for (const [x, z] of [...ringOf(b.x, b.z, b.w, b.d, lot.turn, 0), [b.x, b.z] as [number, number]]) {
        if (!inRect(box, x, z, -40) || offSquare(t, x, z) < 0.1 || inRect(level, x, z, 1.5) || inRiver(x, z, 0.2) || z > qz - apron + 0.1 || !dry(x, z) || inHarbour(t, x, z)) return false;
      }
      if (slopeAt(b.x, b.z) > 0.42 || !kept.every((o) => parted(ring, o))) return false;
      // (Its ground, the street's before its front; the land under it no more than five metres over that at the back, where the made
      // ground is banked against it.)
      const fx = Math.cos(lot.turn), fz = Math.sin(lot.turn), [ex, ez] = [b.x + fx * (b.d / 2 + 1.5), b.z + fz * (b.d / 2 + 1.5)];
      b.y = round(townY(ex, ez) * 100) / 100;
      if (Math.max(...ring.map(([x, z]) => nat(x, z))) - b.y > 5) return false;
      const wingRing = b.style === 'imperial' ? riverWing(b, lot.way) : null;
      if (wingRing) { kept.push(wingRing); keptBy.push(b); }
      if (b.style === 'imperial') {
        classicalVariations(b, gq.fork(`variations${t.buildings.length}`));
        dealDress(b, gq.fork(`dress${t.buildings.length}`), { raise: 1.3, fall: fallAlong(b), forward: false, fit: true });
        // (A wedge's end carries on the front: no pavilion there, nor a tower or a carriage way at that end.)
        if (b.wedge) {
          if (b.dress?.pavilions) b.dress.pavilions = 0;
          if (b.towers) { b.towers = b.towers.filter((tw) => tw.corner === 'wing' || tw.side !== b.wedge!.side); if (!b.towers.length) delete b.towers; }
          if (b.arch?.side === b.wedge.side) delete b.arch;
        }
        b.plan = planClassical(b, gq.fork(`plan${t.buildings.length}`));
      } else if (b.style === 'timber') { b.door = gq.fork(`door${t.buildings.length}`).pick([0.24, 0.76]); b.plan = planTimber(b); }
      else if (b.style === 'canal') { const p = planCanal(b); if (p) b.plan = p; }
      t.buildings.push(b);
      kept.push(ring); keptBy.push(b);
      // (Its lot: the house and a yard behind it, as deep as there is room for, clear of every way.)
      for (const yard of [7, 4, 1.5]) {
        const deep = b.d + yard, cx = b.x - fx * yard / 2, cz = b.z - fz * yard / 2;
        if (!clearOfWays(ways, cx, cz, b.w, deep, lot.turn, 1)) continue;
        const corners = ringOf(cx, cz, b.w, deep, lot.turn, 0).map(([x, z]) => [round(x), round(z)] as [number, number]);
        const blk = { x0: Math.min(...corners.map((p) => p[0])), x1: Math.max(...corners.map((p) => p[0])), z0: Math.min(...corners.map((p) => p[1])), z1: Math.max(...corners.map((p) => p[1])), kind: (b.style === 'imperial' ? 'classical' : 'timber') as 'classical' | 'timber', corners };
        // (Wound as a block's corners are, the inside on the hand `outsideBlock` takes it to be.)
        if (outsideBlock(blk, cx, cz) > 0) corners.reverse();
        t.blocks.push(blk); lotOf.set(b, blk);
        break;
      }
      return true;
    };
    lineWays(ways, given, land, opts, gq.fork('houses'), deal, place);
    // The lanes as the town's streets, graded; laid with flags beside classical buildings, setts where the town is thick, and beaten
    // earth further out; and where a lane went on as a trail, a track.
    for (const w of ways.slice(given.length)) {
      const { lane, trail } = splitWay(w);
      if (lane.length > 1) {
        const mid = lane[Math.floor(lane.length / 2)], d = land.density(mid[0], mid[1]);
        const classicBeside = t.buildings.some((b) => b.style === 'imperial' && nearLine(lane.map(([x, z]) => [x, z, 0] as [number, number, number]), b.x, b.z).off < b.d / 2 + LANE);
        t.streets.push({ line: lineAt(lane), width: LANE, kind: 'street', surface: classicBeside ? 'flags' : d > 0.45 ? 'setts' : 'dirt' });
      }
      if (trail.length > 1) t.streets.push({ line: lineAt(trail), width: 3, kind: 'track' });
    }
  }

  if (planKind !== 'grown' && planKind !== 'city') {
    const bw0 = pq.chance(0.25) ? pq.range(42, 54) : pq.range(27, 40), bd0 = pq.chance(0.2) ? pq.range(40, 50) : pq.range(26, 38), sw0 = pq.range(5.5, 8.2);
    const cw = planKind === 'old' ? pq.int(1, 2) : pq.int(1, 3), cr = planKind === 'old' ? pq.int(1, 2) : pq.int(1, 3);
    const ti = Math.max(cw, pq.int(2, bw0 > 41 ? 3 : 4)), tj = Math.max(cr, pq.int(3, bd0 > 39 ? 4 : 5)), cutCorner = pq.chance(0.6);
    const nC = ti + 2, nR = tj + 2;
    const fan = planKind === 'fan' ? pq.range(3.5, 6) : planKind === 'old' ? pq.range(0, 1.5) : 0, bow = planKind === 'fan' ? pq.range(0.0008, 0.0018) : 0;
    const shoreFollow = planKind === 'shore' ? 1 : planKind === 'old' ? pq.range(0.3, 0.9) : planKind === 'fan' && pq.chance(0.4) ? 0.6 : 0;
    const jitter = planKind === 'old' ? pq.range(2.5, 4) : planKind === 'planned' ? 0 : pq.range(0.6, 1.4);
    const tilt = planKind === 'old' ? pq.range(4, 7) : planKind === 'shore' ? 1.5 : 0;
    const deg = Math.PI / 180;
    // Where the lines lie before they are moved: across the shore, out from the square's edge (`uL`); and inland, back from the quay's
    // edge (`vL`); with the half breadth of the street on each (none on the square's edge, nor on the waterfront's back, which are edges).
    const uL: Record<number, number[]> = {}, uH: Record<number, number[]> = {}, vL: number[] = [apron], vH: number[] = [0];
    for (const side of [-1, 1]) {
      uL[side] = [Wsq / 2 + (side === riverSide ? corridor : 0)]; uH[side] = [0];
      for (let k = 1; k <= nC; k++) { const hw = round(pq.range(sw0 - 0.8, sw0 + 0.8)) / 2, w = bw0 * pq.range(0.85, 1.18); uL[side].push(uL[side][k - 1] + uH[side][k - 1] + w + hw); uH[side].push(hw); }
    }
    for (let k = 1; k <= nR; k++) { const hw = round(pq.range(sw0 - 0.8, sw0 + 0.8)) / 2, d = bd0 * pq.range(0.85, 1.18); vL.push(vL[k - 1] + vH[k - 1] + d + hw); vH.push(hw); }
    // The shore beyond the quay, as an offset from the quay's line: where the land meets the water, smoothed over a long stretch,
    // its slope held to one in three, and nothing of it within the quay's reach.
    const shoreDz = (() => {
      const S = 4, u0 = -520, n = 261, raw = new Float32Array(n), out = new Float32Array(n);
      for (let k = 0; k < n; k++) {
        const x = qx + u0 + k * S;
        let z = qz - 30;
        while (z < qz + 160 && nat(x, z) >= sea) z += 2;
        raw[k] = Math.max(-60, Math.min(45, z - qz));
      }
      for (let k = 0; k < n; k++) { let sum = 0, cnt = 0; for (let d = -10; d <= 10; d++) { const kk = k + d; if (kk >= 0 && kk < n) { sum += raw[kk]; cnt++; } } out[k] = sum / cnt; }
      const mid = Math.round(-u0 / S);
      for (const dir of [1, -1]) for (let k = mid + dir; k >= 0 && k < n; k += dir) out[k] = Math.min(out[k - dir] + S / 3, Math.max(out[k - dir] - S / 3, out[k]));
      return (u: number) => {
        const reach = u < 0 ? qx - t.quay.x0 : t.quay.x1 - qx, f = Math.min(n - 1.001, Math.max(0, (u - u0) / S)), i = Math.floor(f), a = f - i;
        return (out[i] * (1 - a) + out[i + 1] * a - out[mid]) * smooth((Math.abs(u) - reach - 10) / 40);
      };
    })();
    // The crossing points of the lines, moved as the plan has them. (The square's edge stays straight, and the waterfront along the quay;
    // and nothing near the square is jittered.)
    const vCore = qz - level.z0 + 4, colTilt: Record<number, number[]> = {}, rowTilt: Record<number, number[]> = {};
    for (const side of [-1, 1]) {
      colTilt[side] = Array.from({ length: nC + 1 }, (_, i) => (i >= 2 ? pq.range(-tilt, tilt) * deg : 0));
      rowTilt[side] = Array.from({ length: nR + 1 }, (_, j) => (j >= 2 ? pq.range(-tilt, tilt) * deg : 0));
    }
    // (The crossings about the classical quarter's blocks are left where they fall, neither tilted nor jittered: classical buildings
    // stand along straight streets, laid out at a stroke, whatever the plan of the rest.)
    const classicAt = (i: number, j: number) => (i === 0 && j < cr) || (j === 0 && i < cw);
    const trueNode = (i: number, j: number) => [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]].some(([a, c]) => a >= 0 && c >= 0 && classicAt(a, c));
    const nodes: Record<number, [number, number][][]> = {};
    for (const side of [-1, 1]) {
      nodes[side] = [];
      for (let i = 0; i <= nC; i++) {
        nodes[side].push([]);
        for (let j = 0; j <= nR; j++) {
          const u = uL[side][i], v = vL[j], jq = pq.fork(`node${side}.${i}.${j}`);
          let x = qx + side * u, z = qz - v;
          // (The columns beside the square spread only behind the house's ground; the others from the waterfront. And the rows of a
          // fanned town bow back from the water towards their ends, as an amphitheatre does about its stage.)
          x += side * Math.max(0, v - (i <= 1 ? vCore : vL[0])) * Math.tan(fan * i * deg);
          if (i > 0 && !(j === 0 && u < (side < 0 ? qx - t.quay.x0 : t.quay.x1 - qx) + 5)) z -= bow * (u - uL[side][0]) ** 2;
          const straight = trueNode(i, j);
          if (!straight) {
            x += side * (v - vL[0]) * Math.tan(colTilt[side][i]);
            z += (u - uL[side][0]) * Math.tan(rowTilt[side][j]);
          }
          z += shoreFollow * shoreDz(side * u);
          const reach = side < 0 ? qx - t.quay.x0 : t.quay.x1 - qx, still = i === 0 || (j === 0 && u < reach + 5) || straight;
          if (!still) { const amount = i <= 1 && j <= 1 ? 0.2 : 1; x += jq.range(-jitter, jitter) * amount; z += jq.range(-jitter, jitter) * amount; }
          nodes[side][i].push([x, z]);
        }
      }
    }
    const hw = (side: number, axis: 'u' | 'v', k: number) => (axis === 'u' ? uH[side][k] : vH[k]);
    // A block's corners: each side of it is its street's centre line moved in by half the street's breadth, and each corner where two
    // such sides meet. In order round it: south-west, south-east, north-east, north-west (south being towards the sea).
    const cross = (p: [number, number], d: [number, number], q: [number, number], e: [number, number]): [number, number] | null => {
      const den = d[0] * e[1] - d[1] * e[0];
      if (Math.abs(den) < 1e-6) return null;
      const tt = ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / den;
      return [p[0] + d[0] * tt, p[1] + d[1] * tt];
    };
    const cellOf = (side: number, i: number, j: number): [number, number][] | null => {
      const N = nodes[side], a = N[i][j], b = N[i + 1][j], c = N[i + 1][j + 1], d = N[i][j + 1];
      const mid: [number, number] = [(a[0] + b[0] + c[0] + d[0]) / 4, (a[1] + b[1] + c[1] + d[1]) / 4];
      // (Each side as a point and a direction, moved in towards the middle by its street's half breadth.)
      const inward = (p: [number, number], q: [number, number], h: number): [[number, number], [number, number]] => {
        const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1;
        let nx = -dz / l, nz = dx / l;
        if ((mid[0] - p[0]) * nx + (mid[1] - p[1]) * nz < 0) { nx = -nx; nz = -nz; }
        return [[p[0] + nx * h, p[1] + nz * h], [dx, dz]];
      };
      const inner = inward(a, d, hw(side, 'u', i)), outer = inward(b, c, hw(side, 'u', i + 1)), back = inward(d, c, hw(side, 'v', j + 1));
      let front = inward(a, b, hw(side, 'v', j));
      // (On the front row, a block whose front runs out from within the quay's length towards a shore that stands further out is drawn
      // back, keeping its slant, until it is clear of the waterfront to the quay's end. Its front went straight from the waterfront's
      // back to the shore beyond, across the waterfront's end, and a classical house stood in the street.)
      if (j === 0) {
        const reach = side < 0 ? qx - t.quay.x0 : t.quay.x1 - qx, c0 = cross(...inner, ...front), c1 = cross(...outer, ...front);
        if (c0 && c1 && side * (c0[0] - qx) < reach) {
          const u0 = side * (c0[0] - qx), u1 = side * (c1[0] - qx), f = (Math.min(reach, u1) - u0) / (u1 - u0 || 1), over = c0[1] + (c1[1] - c0[1]) * f - (qz - apron);
          if (over > 0.01) front = [[front[0][0], front[0][1] - over], front[1]];
        }
      }
      const pts = [cross(...inner, ...front), cross(...outer, ...front), cross(...outer, ...back), cross(...inner, ...back)];
      if (pts.some((q0) => !q0)) return null;
      const [p0, p1, p2, p3] = pts as [number, number][];
      // (West first: on the west side of the square the square's edge is the block's east side.)
      const quad: [number, number][] = side < 0 ? [p1, p0, p3, p2] : [p0, p1, p2, p3];
      // Sound: going round, the inside always on the same hand, every corner between 62 and 118 degrees, every side 16 metres or more.
      for (let k = 0; k < 4; k++) {
        const [px, pz] = quad[(k + 3) % 4], [cx, cz] = quad[k], [nx, nz] = quad[(k + 1) % 4];
        const ax = px - cx, az = pz - cz, bx = nx - cx, bz = nz - cz, la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
        if (la < 16 || lb < 16) return null;
        const cos = (ax * bx + az * bz) / (la * lb), turn = bx * az - bz * ax;
        if (turn > 0 || Math.abs(cos) > Math.cos(62 * deg)) return null;
      }
      return quad.map(([x, z]) => [round(x), round(z)] as [number, number]);
    };
    const boxOf = (c: [number, number][]): Rect => ({ x0: Math.min(...c.map((q0) => q0[0])), x1: Math.max(...c.map((q0) => q0[0])), z0: Math.min(...c.map((q0) => q0[1])), z1: Math.max(...c.map((q0) => q0[1])) });
    // Which blocks are built, and with what: the land under each must be dry, even enough and not crag; classical nearest the square
    // and the harbour, timber beyond, and none further out (the shacks are there).
    // (The low ground along the shore is made up to the quay's level, as the waterfront is, so it is judged as it will be made.)
    const blockOk = (r: Rect & { corners: [number, number][] }) => {
      let lo = Infinity, hi = -Infinity;
      for (let z = r.z0; z <= r.z1; z += 4) for (let x = r.x0; x <= r.x1; x += 4) {
        if (outsideBlock(r, x, z) > 0) continue;
        const y = nat(x, z); lo = Math.min(lo, y); hi = Math.max(hi, Math.max(y, quayY)); if (slopeAt(x, z) > 0.42) return false;
      }
      return lo > (r.z1 > qz - apron - 1 ? sea - 1.5 : sea + 1) && hi - Math.max(lo, quayY) < 9;
    };
    const near = (r: Rect, m: number) => outsideRect(level, (r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2) < m;
    const cells: { side: number; i: number; j: number; corners: [number, number][]; built: boolean }[] = [];
    const builtAt = new Set<string>(), want: { cell: (typeof cells)[number]; kind: 'classical' | 'timber'; rank: number; around: number }[] = [];
    for (const side of [-1, 1]) for (let i = 0; i < nC; i++) for (let j = 0; j < nR; j++) {
      const corners = cellOf(side, i, j);
      if (!corners) continue;
      const r = { ...boxOf(corners), corners };
      const kind = classicAt(i, j) ? 'classical' : i < ti && j < tj && !(cutCorner && i === ti - 1 && j === tj - 1) ? 'timber' : null;
      const cell = { side, i, j, corners, built: false };
      cells.push(cell);
      if (kind && !near(r, 0) && blockOk(r)) want.push({ cell, kind, rank: (kind === 'classical' ? 0 : 10) + i + j + pq.fork(`rank${side}.${i}.${j}`).range(0, 0.9), around: corners.reduce((sum, q0, k) => sum + Math.hypot(corners[(k + 1) % 4][0] - q0[0], corners[(k + 1) % 4][1] - q0[1]), 0) });
    }
    // (No more than so much frontage in all, nearest the square first: small blocks are many houses, and a town of three hundred and
    // more was heavier than any place had been.)
    let frontage = 0;
    for (const w of want.sort((p0, o) => p0.rank - o.rank)) {
      if (frontage + w.around > 2500 && w.kind === 'timber') continue;
      frontage += w.around;
      w.cell.built = true;
      t.blocks.push({ ...boxOf(w.cell.corners), corners: w.cell.corners, kind: w.kind });
      builtAt.add(`${w.cell.side},${w.cell.i},${w.cell.j}`);
    }


    // ---- the streets: the waterfront; between the rows, between the columns; lanes beside the house; only where there are blocks
    {
      const span = (blocks: Rect[], along: 'x' | 'z'): [number, number] | null => {
        if (!blocks.length) return null;
        return along === 'x' ? [Math.min(...blocks.map((b) => b.x0)), Math.max(...blocks.map((b) => b.x1))] : [Math.min(...blocks.map((b) => b.z0)), Math.max(...blocks.map((b) => b.z1))];
      };
      // The waterfront, the length of the quay.
      t.streets.push({ line: lineAt([[t.quay.x0 + 2, qz - apron / 2], [t.quay.x1 - 2, qz - apron / 2]]), width: apron, kind: 'street' });
      // Along the rows and up the columns: each line's crossing points, over the stretches that have a block beside them.
      const has = (side: number, i: number, j: number) => builtAt.has(`${side},${i},${j}`);
      // What each stretch is laid with: flags beside the classical quarter; elsewhere, setts or beaten earth, the line's own (more
      // earth further out, and in an old town most of all). (A town's streets were all setts.)
      const kindAt = (side: number, i: number, j: number) => (has(side, i, j) ? (classicAt(i, j) ? 'classical' : 'timber') : null);
      const earthy = planKind === 'old' ? 0.55 : planKind === 'planned' ? 0.15 : 0.3;
      const lineSurface = (side: number, axis: 'u' | 'v', k: number): 'setts' | 'dirt' => (pq.fork(`surface${side}.${axis}.${k}`).chance(Math.min(0.9, earthy + (k >= 3 ? 0.3 : k >= 2 ? 0.12 : 0))) ? 'dirt' : 'setts');
      /** A line's runs, each cut where what it is laid with changes, as streets. */
      const lay = (pts: [number, number][], along: (string | null)[], width: number) => {
        let cur: [number, number][] = [], kind: string | null = null;
        const flush = () => { if (cur.length > 1) t.streets.push({ line: lineAt(cur), width, kind: 'street', surface: kind as 'flags' | 'setts' | 'dirt' }); cur = []; };
        along.forEach((surf, k) => {
          if (surf !== kind) { flush(); kind = surf; if (surf) cur.push(pts[k]); }
          if (surf) cur.push(pts[k + 1]);
        });
        flush();
      };
      let behind: number | null = null;
      for (const side of [-1, 1]) {
        // Between the rows: out from the square's edge (or from beside the house, where the row reaches the house's ground: then it
        // runs on to the lane beside it).
        for (let j = 1; j <= nR; j++) {
          const pts = Array.from({ length: nC + 1 }, (_, i) => nodes[side][i][j]);
          const own = lineSurface(side, 'v', j);
          const along = Array.from({ length: nC }, (_, i) => { const a = kindAt(side, i, j - 1), c = kindAt(side, i, j); return a === 'classical' || c === 'classical' ? 'flags' : a || c ? own : null; });
          const [x0, z0] = pts[0];
          // (Out from the square's edge; or from beside the house, where the row reaches the house's ground: then it runs on to the lane.)
          if (along[0]) {
            if (z0 > level.z0 - 3 && z0 < level.z1 + 3) { pts.unshift([side < 0 ? level.x0 - 3 : level.x1 + 3, z0]); along.unshift(along[0]); }
            // (Across the river, by a bridge, to the square's edge, where the row meets the square.)
            else if (corridor && side === riverSide && z0 > t.square.z0 && z0 < t.square.z1) { pts.unshift([squareEdge(side), z0]); along.unshift(along[0]); }
            else if (z0 < level.z0 && (behind === null || z0 > behind)) behind = z0;
          }
          lay(pts, along, round(hw(side, 'v', j) * 2));
        }
        // Up the columns: from the waterfront, where the column reaches it, up to the last block.
        for (let i = 1; i <= nC; i++) {
          const pts = nodes[side][i].slice(), own = lineSurface(side, 'u', i);
          const along = Array.from({ length: nR }, (_, j) => { const a = kindAt(side, i - 1, j), c = kindAt(side, i, j); return a === 'classical' || c === 'classical' ? 'flags' : a || c ? own : null; });
          // (From the waterfront, where the column reaches it.)
          const [x0, z0] = pts[0];
          if (along[0] && Math.abs(z0 - (qz - apron)) < 0.5 && x0 > t.quay.x0 && x0 < t.quay.x1) { pts.unshift([x0, qz - apron + 0.5]); along.unshift(along[0]); }
          lay(pts, along, round(hw(side, 'u', i) * 2));
        }
      }
      // The quays along the river, on each bank, from the waterfront up to where the river bends away behind the house.
      if (corridor) {
        const zTop = Math.min(level.z0 - 14, t.square.z0 - 20), classicBeside = t.blocks.some((b) => b.kind === 'classical' && outsideRect(b, riverX + riverSide * (corridor / 2 + 2), (b.z0 + b.z1) / 2) < 3);
        for (const bank of [-1, 1]) {
          const x = riverX + bank * (riverW / 2 + riverQuay / 2);
          t.streets.push({ line: lineAt([[x, qz - apron + 0.5], [x, zTop]]), width: riverQuay, kind: 'street', surface: classicBeside ? 'flags' : 'setts' });
        }
      }
      // Lanes either side of the house, from the square up to the street behind it, if any.
      for (const side of [-1, 1]) {
        const x = side < 0 ? (t.square.x0 + level.x0) / 2 : (t.square.x1 + level.x1) / 2, w = Math.abs(side < 0 ? level.x0 - t.square.x0 : t.square.x1 - level.x1);
        if (w < 3) continue;
        t.streets.push({ line: lineAt([[x, t.square.z0 + 1], [x, behind ?? level.z0 - 2]]), width: round(Math.min(6, w)), kind: 'lane' });
      }
    }


    {
      const b0 = rng.fork('buildings');
      let n = 0;
      for (const blk of t.blocks) {
        const q = b0.fork(`block${n++}`), classic = blk.kind === 'classical';
        const deep = classic ? q.range(9.6, 11.8) : q.range(6.4, 8.6);
        const wash = (r: Rng) => (classic ? r.pick(STUCCO) : r.pick(WASHES));
        const front = (edge: (s: number) => [number, number], a: number, c: number, turn: number, depth: number, canal = false) => fillFront(q, classic, edge, a, c, turn, depth, canal);
        // The block's four fronts: each the line of its edge, the run along it, and the bearing it faces. Two opposite fronts run the
        // block's whole length, corner to corner; the other two run between them.
        // (Of a block's corners, south-west, south-east, north-east, north-west: each side from one to the next, facing out from it, and
        // how square the corner at each end of it is.)
        const C: [number, number][] = blk.corners ?? [[blk.x0, blk.z1], [blk.x1, blk.z1], [blk.x1, blk.z0], [blk.x0, blk.z0]];
        const cornerCos = (k: number) => {
          const [px, pz] = C[(k + 3) % 4], [cx, cz] = C[k], [nx, nz] = C[(k + 1) % 4], ax = px - cx, az = pz - cz, bx = nx - cx, bz = nz - cz;
          return (ax * bx + az * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz));
        };
        const sideFrom = (k: number) => {
          const [ax, az] = C[k], [bx, bz] = C[(k + 1) % 4], len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len;
          return { edge: (s: number): [number, number] => [ax + dx * s, az + dz * s], run: [0, len] as [number, number], turn: Math.atan2(dx, -dz), cosA: cornerCos(k), cosB: cornerCos((k + 1) % 4), len };
        };
        const sides = { s: sideFrom(0), e: sideFrom(1), n: sideFrom(2), w: sideFrom(3) };
        type Side = keyof typeof sides;
        const square = [0, 1, 2, 3].every((k) => Math.abs(cornerCos(k)) < 0.07);
        // A classical block next to the square fronts it; any other, the street to the south. Half the time its chief front is one
        // building, as broad as the block allows, with wings back along the side streets about a court: a U, or now and then an L.
        const chief = (classic && blocksBySquare(blk) ? (blk.x0 >= t.square.x1 - 0.1 ? 'w' : 'e') : 's') as Side;
        const across: Side = ({ s: 'n', n: 's', e: 'w', w: 'e' } as const)[chief];
        const ends: Side[] = chief === 's' || chief === 'n' ? ['e', 'w'] : ['n', 's'];
        const full = (k: Side) => k === chief || k === across;
        // (Where the corner at an end of a side is not square, the houses along the two sides would meet in it: a full side keeps out of an
        // acute corner by as much as the other side's houses stand in it, and an end side keeps further off as the corner closes.)
        const trimFull = (cos: number) => (cos > 0 ? (deep * cos) / Math.sqrt(1 - cos * cos) + 0.3 : 0);
        const trimEnd = (cos: number) => (deep * (1 + Math.max(0, cos))) / Math.sqrt(1 - cos * cos) + (Math.abs(cos) > 0.02 ? 0.3 : 0);
        const span = (k: Side): [number, number] => {
          const { run: [a, c], cosA, cosB } = sides[k];
          return full(k) ? [a + trimFull(cosA), c - trimFull(cosB)] : [a + trimEnd(cosA), c - trimEnd(cosB)];
        };
        const winged = new Set<Side>();
        const bySquare = classic && blocksBySquare(blk);
        const isCanal = (k: Side) => { const S0 = sides[k], [mx, mz] = S0.edge(S0.len / 2); return canalSide(mx, mz, S0.turn) || (dutch && classic && !(bySquare && k === chief)); };
        if (classic && square && !isCanal(chief) && q.fork('u').chance(0.5)) {
          const r = q.fork('chief'), [a, c] = span(chief);
          let bays = Math.min(15, Math.floor((c - a - 0.6 - 1.6) / 2.55));
          if (bays % 2 === 0) bays--;
          const length = Math.min(...ends.map((e) => sides[e].len)) - 2 * deep - 1.2;
          if (bays >= 7 && length >= 6) {
            const spec = classical(r, bays, deep, wash(r)), mid = (a + c) / 2, [ex, ez] = sides[chief].edge(mid), turn = sides[chief].turn;
            const b: Building = { ...spec, x: round(ex - Math.cos(turn) * deep / 2), z: round(ez - Math.sin(turn) * deep / 2), faces: 'w', turn };
            const width = round(r.range(5.4, Math.min(8.8, b.w / 2 - 4))), both = r.chance(0.75), one: -1 | 1 = r.chance(0.5) ? -1 : 1;
            b.wings = (both ? [-1, 1] as const : [one]).map((side) => ({ side, width, length: round(length) }));
            // (The side a wing stands on: the right hand of one who faces the front is (fz, -fx); the block's side that faces most that way.)
            for (const g of b.wings) {
              const rx = Math.sin(turn) * g.side, rz = -Math.cos(turn) * g.side;
              winged.add((Object.keys(sides) as Side[]).reduce((m, k0) => (Math.cos(sides[k0].turn) * rx + Math.sin(sides[k0].turn) * rz > Math.cos(sides[m].turn) * rx + Math.sin(sides[m].turn) * rz ? k0 : m), 's' as Side));
            }
            b.y = round(townY(ex + Math.cos(turn) * 1.5, ez + Math.sin(turn) * 1.5) * 100) / 100;
            classicalVariations(b, r.fork('variations'));
            // (The chief building of the block on the square may be grander: columns, pavilions, a higher base.)
            dealDress(b, r.fork('dress'), { raise: 1.8, fall: fallAlong(b), columns: true, fit: true });
            b.plan = planClassical(b, r.fork('plan'));
            t.buildings.push(b);
          }
        }
        // A timber block may have on a corner of its south front a classical house of wood built as an L: its front on the street to the
        // south, its wing down the side street; its door in its other end. The runs of the two fronts it stands on are shortened for it.
        const trim: Partial<Record<Side, [number, number]>> = {};
        if (!classic && square && q.fork('corner').chance(0.45)) {
          const r = q.fork('corner house'), side: -1 | 1 = r.chance(0.5) ? -1 : 1, spec = wooden(r, r.range(11, 15), r.range(8.5, 10));
          const width = round(r.range(7, Math.min(8.6, spec.w - 3))), length = round(Math.min(r.range(6, 10), Math.min(sides.e.len, sides.w.len) - spec.d - deep - 2));
          if (length >= 5) {
            const S = sides.s, [ex, ez] = S.edge(side > 0 ? S.len - spec.w / 2 : spec.w / 2), fx = Math.cos(S.turn), fz = Math.sin(S.turn);
            const b: Building = { ...spec, x: round(ex - fx * spec.d / 2), z: round(ez - fz * spec.d / 2), faces: 'w', turn: S.turn, endDoor: side > 0 ? -1 : 1, wings: [{ side, width, length }] };
            b.y = round(townY(ex + fx * 1.5, ez + fz * 1.5) * 100) / 100;
            t.buildings.push(b);
            trim.s = side > 0 ? [0, spec.w + 3] : [spec.w + 3, 0];
            // (The side street's run, counted from the south for the west front and from the north for the east one.)
            if (side > 0) trim.e = [spec.d + length + 0.6 - deep, 0]; else trim.w = [0, spec.d + length + 0.6 - deep];
          }
        }
        const from = t.buildings.length;
        for (const k of [chief, across, ...ends]) {
          if (winged.has(k) || (k === chief && t.buildings.some((b) => b.wings && b.style === 'imperial' && outsideBlock(blk, b.x, b.z) === 0))) continue;
          const [a0, c0] = span(k), [ta, tc] = trim[k] ?? [0, 0];
          front(sides[k].edge, a0 + ta, c0 - tc, sides[k].turn, full(k) ? deep : Math.min(deep, Math.min(sides[chief].len, sides[across].len) / 2 - 1), isCanal(k));
        }
        // A closed block of classical buildings is entered from the street: through a carriage way under an arch in one of them, at least,
        // into the yard within. (If none was given one, the broadest that can take one is.)
        const mine = t.buildings.slice(from).filter((b) => b.style === 'imperial');
        if (classic && !mine.some((b) => b.arch)) {
          const pick = mine.filter((b) => archable(b) && !b.dress?.pavilions).sort((p, o) => o.w - p.w)[0];
          if (pick) { const r = q.fork('arch'); pick.arch = { side: r.chance(0.5) ? -1 : 1 }; pick.plan = planClassical(pick, r.fork('plan')); }
        }
      }
    }
  } else if (planKind === 'grown') layOutGrown();
  else layOutCity();

  // ---- what stands close about each building: its neighbours' ground, in its own measures, and how high their walls rise over its
  // ground, so that no window is made that would look into a wall a stride or two off (`near`, `blinded`)
  {
    const reach = (b: Building) => Math.hypot(b.w / 2, b.d + Math.max(0, ...(b.wings ?? []).map((g) => g.length)));
    const wallTop = (b: Building) => (b.y ?? 0) + eavesOf(b);
    const tenth = (x: number) => Math.round(x * 10) / 10;
    for (const b of t.buildings) {
      const own = footprintOf(b).flatMap(partCorners), m = CLOSE + 0.8;
      const u0 = Math.min(...own.map((p) => p[0])) - m, u1 = Math.max(...own.map((p) => p[0])) + m, v0 = Math.min(...own.map((p) => p[1])) - m, v1 = Math.max(...own.map((p) => p[1])) + m;
      const near: NonNullable<Building['near']> = [];
      for (const o of t.buildings) {
        if (o === b || Math.hypot(o.x - b.x, o.z - b.z) > reach(o) + reach(b) + m) continue;
        for (const r of footprintOf(o)) {
          const at = partCorners(r).map(([u, v]): [number, number] => { const [x, z] = fromBuilding(o, u, v), p = inBuilding(b, x, z); return [tenth(p.u), tenth(p.v)]; });
          if (at.every(([u]) => u < u0) || at.every(([u]) => u > u1) || at.every(([, v]) => v < v0) || at.every(([, v]) => v > v1)) continue;
          near.push({ at, top: tenth(wallTop(o) - (b.y ?? 0)) });
        }
      }
      if (near.length) b.near = near;
    }
  }

  // ---- the market: stalls in two rows either side of the way down the middle from the stair to the quay, and the fountain
  {
    const s = t.square, q = rng.fork('market'), mid = (t.stair.x0 + t.stair.x1) / 2;
    t.fountain = { x: round(mid), z: round(s.z0 + run + (s.z1 - s.z0 - run) * q.range(0.4, 0.55)), r: round(q.range(2.8, 4)) };
    // (In a square narrower to the south than its box, the fountain comes north until it has room about it.)
    while (offSquare(t, t.fountain.x, t.fountain.z + t.fountain.r + 3) > 0 && t.fountain.z > s.z0 + run + t.fountain.r + 2) t.fountain.z = round(t.fountain.z - 1);
    const goods = ['fish', 'fruit', 'cloth', 'pots', 'bread'] as const;
    for (const side of [-1, 1]) {
      const x = side < 0 ? (s.x0 + mid - 5) / 2 : (s.x1 + mid + 5) / 2;
      for (let z = s.z0 + run + 4; z < s.z1 - 3; z += q.range(4.5, 6)) {
        if (Math.hypot(x - t.fountain.x, z - t.fountain.z) < t.fountain.r + 4 || q.chance(0.25)) continue;
        for (const face of [-1, 1]) {
          if (q.chance(0.3)) continue;
          // (Only well within the square, whatever its shape.)
          if ([[-2.5, -1.6], [2.5, -1.6], [-2.5, 1.6], [2.5, 1.6]].some(([du, dv]) => !inSquare(t, x + face * 2.7 + du, z + dv))) continue;
          t.stalls.push({ x: round(x + face * q.range(2.2, 3.2)), z: round(z), w: round(q.range(2.4, 3.4)), d: round(q.range(1.6, 2.1)), turn: face < 0 ? 0 : Math.PI, awning: q.pick([[0.62, 0.12, 0.08], [0.15, 0.3, 0.5], [0.75, 0.6, 0.2], [0.2, 0.42, 0.25], [0.85, 0.82, 0.74]] as [number, number, number][]), goods: q.pick([...goods]) });
        }
      }
    }
  }

  // The river's course: straight down beside the square from behind the house to the harbour, between its embankments; above that,
  // bending into the open ground behind the house and on up into the hills, each step taking the lowest of a few ways north, swinging
  // slowly from side to side, and held between the two sides' blocks while it is among them.
  // (A city's is laid before its wards, which are cut along it: `layOutCity`.)
  if (corridor && !t.river) layCourse(Math.min(...t.blocks.map((b) => b.z0)) - 10, squareEdge(-1) - (riverSide < 0 ? corridor : 0) + riverW, squareEdge(1) + (riverSide > 0 ? corridor : 0) - riverW);
  /** The river's course, held between `lo` and `hi` while it is below `townTop`, among the town. */
  function layCourse(townTop: number, lo: number, hi: number): void {
    const zTop = Math.min(level.z0 - 14, t.square.z0 - 20);
    const down: [number, number][] = [];
    for (let z = qz + 6; z > zTop; z -= 6) down.push([riverX, z]);
    down.push([riverX, zTop]);
    let x = riverX, z = zTop, phase = rq.range(0, 6.28), swing = rq.range(8, 20);
    const up: [number, number][] = [];
    while (z > box.z0 + 45) {
      z -= 8;
      phase += rq.range(0.12, 0.3);
      const among = z > townTop, a = among ? lo : qx - 260, b = among ? hi : qx + 260, aim = x + Math.sin(phase) * swing * 0.25;
      let best = x, cost = Infinity;
      for (const d of [-6, -3, 0, 3, 6]) {
        const cx = Math.min(b, Math.max(a, x + d)), c = nat(cx, z) + 0.06 * Math.abs(cx - aim) + (up.length < 4 ? 0.1 * Math.abs(cx - riverX) : 0);
        if (c < cost) { cost = c; best = cx; }
      }
      x = best;
      up.push([x, z]);
    }
    // (Smoothed, so that it bends and does not zigzag; then from the hills down to the sea, as it flows.)
    const sm = up.map((p0, k) => { let sx = 0, n = 0; for (let d = -2; d <= 2; d++) { const q0 = up[k + d]; if (q0) { sx += q0[0]; n++; } } return [sx / n, p0[1]] as [number, number]; });
    const course = [...sm.reverse(), ...down.reverse()];
    // Its breadth: the full breadth from where it reaches the town down to the sea, narrowing up into the hills. Walled where the town is.
    const n = course.length, width = course.map(([, cz]) => round(cz >= townTop ? riverW : riverW * (0.45 + 0.55 * smooth((cz - (box.z0 + 45)) / Math.max(1, townTop - box.z0 - 45))))), walled = course.map(([, cz]) => cz >= zTop - 30);
    // Its levels: from the sea upward, as high as its banks allow (under the quays by nearly two metres in town, by about one in the
    // hills), never falling as it goes up; where the banks rise faster than it can, a weir or a fall.
    const ys = new Array<number>(n);
    let y = sea;
    for (let k = n - 1; k >= 0; k--) {
      const [cx, cz] = course[k], half = width[k] / 2, step = k < n - 1 ? Math.hypot(course[k + 1][0] - cx, course[k + 1][1] - cz) : 0;
      const bank = walled[k] ? Math.min(townY(cx - half - 1.5, cz), townY(cx + half + 1.5, cz)) : Math.min(nat(cx - half - 2.5, cz), nat(cx + half + 2.5, cz));
      const want = bank - (walled[k] ? 1.9 : 1.1);
      y = want - y > 0.9 ? Math.max(y, want - rq.range(0, 0.25)) : Math.max(y, Math.min(want, y + 0.003 * step));
      ys[k] = round(Math.max(sea, k >= n - 2 ? sea : y) * 100) / 100;
    }
    t.river = { line: course.map(([cx, cz], k) => [round(cx), round(cz), ys[k]] as [number, number, number]), width, walled, quay: riverQuay, side: riverSide, bridges: [] };
  }
  /** Whether a point is in the river or on its banks, within a margin. */
  const nearRiver = (x: number, z: number, m: number) => !!t.river && riverAt(t, x, z).off < riverAt(t, x, z).half + m;
  // (In a grown town the river's course above the square is laid after the houses, among them: those it runs through, or so near it
  // that its banks would be against their walls, are taken away, with their lots.)
  if ((planKind === 'grown' || planKind === 'city') && t.river) {
    const wet = (b: Building) => outlineOf(b).some((ring) => ring.some(([x, z]) => nearRiver(x, z, 2.5))) || nearRiver(b.x, b.z, 2.5 + b.d / 2);
    const gone = new Set(t.buildings.filter(wet));
    t.buildings = t.buildings.filter((b) => !gone.has(b));
    t.blocks = t.blocks.filter((blk) => ![...gone].some((b) => outsideBlock(blk, b.x, b.z) === 0));
  }

  // ---- shacks: along the shore beyond the quay's ends, facing the water, some on posts at its edge; and on the fringes of the town
  {
    const q = rng.fork('shacks');
    const clear = (x: number, z: number, r: number) => !t.blocks.some((b) => outsideBlock(b, x, z) < r) && !t.buildings.some((b) => outsideBuilt(b, x, z) < r) && !t.streets.some((s) => nearLine(s.line, x, z).off < s.width / 2 + r) && outsideRect(level, x, z) > r + 4 && !t.shacks.some((s) => Math.hypot(s.x - x, s.z - z) < Math.max(s.w, s.d) * 0.7 + r) && outsideRect(t.square, x, z) > r;
    const tints: [number, number, number][] = [[0.42, 0.33, 0.24], [0.3, 0.26, 0.22], [0.5, 0.4, 0.3], [0.26, 0.3, 0.32], [0.45, 0.2, 0.15], [0.3, 0.38, 0.3]];
    const shack = (x: number, z: number, turn: number, stilts: number) => {
      const w = round(q.range(3.2, 5.2)), d = round(q.range(3.6, 5.6)), y = round(stilts ? sea + q.range(1.5, 2) : nat(x, z) + 0.05);
      t.shacks.push({ x: round(x), z: round(z), y, w, d, turn, roof: q.pick(['boards', 'boards', 'tin', 'tin', 'turf'] as const), lean: q.chance(0.45), stilts: stilts ? round(y - nat(x, z)) : 0, colour: q.pick(tints) });
    };
    // Along the shore beyond one end of the quay, or both, where the land is low a good way along: a row of storehouses, their gables to
    // the water, on a quay of stone with a deck of planks before them.
    const rowOf = (side: -1 | 1) => {
      const pts: [number, number][] = [];
      for (let x = side < 0 ? t.quay.x0 - 12 : t.quay.x1 + 12; Math.abs(x - qx) < 360; x += side * 2) {
        let z = qz + 60;
        while (z > qz - 60 && nat(x, z) < sea + 0.6) z -= 0.5;
        if (z <= qz - 60 || z >= qz + 60 || nat(x, z - 14) > sea + 6 || slopeAt(x, z - 6, 5) > 0.3) break;
        if (t.moles.some((m) => m.line.some(([mx, mz]) => Math.hypot(mx - x, mz - z) < m.width + 6))) { if (pts.length) break; continue; }
        pts.push([x, z]);
      }
      return pts;
    };
    const rows2 = ([-1, 1] as const).map((side) => ({ side, pts: rowOf(side) })).filter((r) => r.pts.length * 2 > 30).sort((p0, p1) => p1.pts.length - p0.pts.length);
    for (const [n, row] of rows2.entries()) {
      if (n && !q.chance(0.5)) break;
      const side = row.side;
      // (The quay's line: the shore made smooth, a little out into the water; the storehouses along it, gable after gable.)
      const sm = row.pts.map(([x], k) => { let s0 = 0, c0 = 0; for (let d = -4; d <= 4; d++) { const p0 = row.pts[k + d]; if (p0) { s0 += p0[1]; c0++; } } return [x, s0 / c0 + 1.2] as [number, number]; });
      const y = round(quayY - 0.1), stores: Town['storehouses'] = [];
      let at = 0;
      const lineAt = (s0: number): { x: number; z: number; tx: number; tz: number } => {
        const i = Math.min(sm.length - 2, Math.max(0, Math.floor(s0 / 2))), [ax, az] = sm[i], [bx, bz] = sm[i + 1], l = Math.hypot(bx - ax, bz - az) || 1, f = s0 / 2 - i;
        return { x: ax + (bx - ax) * f, z: az + (bz - az) * f, tx: (bx - ax) / l, tz: (bz - az) / l };
      };
      const length = (sm.length - 1) * 2, tint = q.fork('falu');
      while (at < length - 6 && stores.length < 12) {
        const w = round(tint.range(4.6, 7.2)), d = round(tint.range(7, 11.5)), deck = tint.range(1.4, 2.4), s0 = at + w / 2;
        if (s0 + w / 2 > length) break;
        const p0 = lineAt(s0);
        // (Facing out over the water: square to the line, the sea's side. The line runs along x, the sea to the south.)
        let nx = -p0.tz * side, nz = p0.tx * side;
        if (nz < 0) { nx = -nx; nz = -nz; }
        const cx = p0.x - nx * (deck + d / 2), cz = p0.z - nz * (deck + d / 2);
        const two = tint.chance(0.4), colour: [number, number, number] = tint.chance(0.85) ? [round(0.46 + tint.range(-0.05, 0.06)), round(0.13 + tint.range(-0.02, 0.03)), round(0.08 + tint.range(-0.01, 0.02))] : tint.pick([[0.62, 0.45, 0.22], [0.36, 0.28, 0.22]] as [number, number, number][]);
        if (clear(cx, cz, 1)) stores.push({ x: round(cx), z: round(cz), y, w, d, turn: Math.round(Math.atan2(nz, nx) * 100) / 100, height: round(two ? tint.range(4.8, 6) : tint.range(3.2, 3.9)), colour, logs: tint.chance(0.15) });
        at += w + tint.range(0.25, 1.4);
      }
      if (stores.length < 3) continue;
      t.storehouses.push(...stores);
      const used = sm.filter(([x]) => Math.abs(x - qx) <= Math.max(...stores.map((st) => Math.abs(st.x - qx))) + 6);
      t.wharves.push({ line: (side < 0 ? [...used].reverse() : used).map(([x, z]) => [round(x), round(z)] as [number, number]), y });
      // Boats tied up along it.
      for (const st of stores) if (q.chance(0.35)) t.boats.push({ x: round(st.x + Math.cos(st.turn) * (st.d / 2 + 4.5)), z: round(st.z + Math.sin(st.turn) * (st.d / 2 + 4.5)), heading: st.turn + Math.PI / 2, length: round(q.range(4.5, 7)), afloat: true });
    }
    // Along the shore elsewhere: from each end of the quay outward, where the land comes down low to the water, and no storehouses stand.
    for (const side of [-1, 1]) {
      if (t.wharves.some((w) => Math.sign(w.line[0][0] - qx) === side)) continue;
      let made = 0;
      for (let x = side < 0 ? t.quay.x0 - 14 : t.quay.x1 + 14; Math.abs(x - qx) < 330 && made < 9; x += side * q.range(8, 14)) {
        // (The shore here: coming in from the sea, the first ground a little over the water.)
        let z = qz + 70;
        while (z > qz - 80 && nat(x, z) < sea + 0.9) z -= 1;
        if (z <= qz - 80 || z >= qz + 70) continue;
        // (Not under a cliff, nor on ground that climbs steeply from the shore.)
        if (nat(x, z - 10) > sea + 5 || slopeAt(x, z - 3) > 0.3) continue;
        const onPosts = q.chance(0.3), sz = onPosts ? z + 1.5 : z - q.range(3, 6);
        if (!clear(x, sz, 2.5) || t.moles.some((m) => m.line.some(([mx, mz]) => Math.hypot(mx - x, mz - sz) < 14))) continue;
        shack(x, sz, Math.PI / 2 + q.range(-0.35, 0.35), onPosts ? 1 : 0);
        made++;
        // A boat drawn up on the shore before it, now and then.
        if (q.chance(0.5) && !onPosts) t.boats.push({ x: round(x + q.range(-3, 3)), z: round(z + q.range(0.5, 2.5)), heading: q.range(1.2, 1.9), length: round(q.range(3.8, 5.4)), afloat: false });
      }
    }
    // On the fringes: lanes of beaten earth or gravel wandering out from the outer ends of the town's streets, each step taking the
    // way that climbs least, so that they follow the lie of the land and not the grid; and shacks along them, on either hand, facing
    // the lane. (Shacks had stood about in the empty blocks of the grid, each turned to the nearest street.)
    {
      const lq = rng.fork('lanes'), centre = { x: qx, z: qz - apron - 60 };
      const starts: { x: number; z: number; a: number }[] = [];
      for (const st of t.streets) {
        if (st.kind !== 'street' || st.line.length < 2 || Math.abs(st.width - apron) < 0.01) continue;
        for (const [end, prev] of [[st.line[0], st.line[1]], [st.line[st.line.length - 1], st.line[st.line.length - 2]]]) {
          const other = end === st.line[0] ? st.line[st.line.length - 1] : st.line[0];
          if (Math.hypot(end[0] - centre.x, end[1] - centre.z) - Math.hypot(other[0] - centre.x, other[1] - centre.z) < 10) continue;
          starts.push({ x: end[0], z: end[1], a: Math.atan2(end[1] - prev[1], end[0] - prev[0]) });
        }
      }
      for (let k = starts.length - 1; k > 0; k--) { const m = lq.int(0, k); [starts[k], starts[m]] = [starts[m], starts[k]]; }
      const open = (x: number, z: number) => x > box.x0 + 40 && x < box.x1 - 40 && z > box.z0 + 40 && nat(x, z) > sea + 1.5 && !inHarbour(t, x, z)
        && Math.hypot(x - centre.x, z - centre.z) < 380 && !t.blocks.some((b) => outsideBlock(b, x, z) < 3) && !t.buildings.some((b) => outsideBuilt(b, x, z) < 3)
        && outsideRect(level, x, z) > 5 && offSquare(t, x, z) > 3 && !t.storehouses.some((o) => Math.hypot(o.x - x, o.z - z) < 12) && !nearRiver(x, z, 5)
        && !(t.cityWalls ?? []).some((w) => nearLine(w.line.map(([a, c]) => [a, c, 0] as [number, number, number]), x, z).off < w.thick / 2 + 3)
        && !(t.citadel && castleOff(t.citadel.castle, x, z) < 6);
      let lanes = 0;
      // (A city has its shanty town or none, as its settings say: lanes enough for one, and shacks thick along them.)
      const want = city ? (city.shantytown ? lq.int(5, 8) : 0) : lq.int(3, 6);
      for (const st of starts) {
        if (lanes >= want) break;
        const pts: [number, number][] = [[st.x, st.z]];
        let x = st.x, z = st.z, dir = st.a;
        const long = lq.range(50, 140);
        for (let walked = 0; walked < long; walked += 4) {
          let best: [number, number, number] | null = null, cost = Infinity;
          for (const turn of [-0.55, -0.28, 0, 0.28, 0.55]) {
            const a2 = dir + turn + lq.range(-0.12, 0.12), nx = x + Math.cos(a2) * 4, nz = z + Math.sin(a2) * 4;
            if (!open(nx, nz) || (walked > 6 && t.streets.some((o) => nearLine(o.line, nx, nz).off < o.width / 2 + 2))) continue;
            const grade = Math.abs(nat(nx, nz) - nat(x, z)) / 4, c = grade * 12 + Math.abs(turn) * 0.5 + lq.next() * 0.35;
            if (grade < 0.22 && c < cost) { cost = c; best = [nx, nz, a2]; }
          }
          if (!best) break;
          [x, z, dir] = best;
          pts.push([x, z]);
        }
        if (pts.length < 10) continue;
        // (Its level: the land's, smoothed along it and held to one in five.)
        const ys = pts.map(([px, pz]) => nat(px, pz)), even = ys.map((_, k) => { let sum = 0, n = 0; for (let d = -2; d <= 2; d++) { const v = ys[k + d]; if (v !== undefined) { sum += v; n++; } } return sum / n; });
        for (let k = 1; k < even.length; k++) even[k] = Math.min(even[k - 1] + 0.8, Math.max(even[k - 1] - 0.8, even[k]));
        const width = round(lq.range(3.2, 4.2));
        t.streets.push({ line: pts.map(([px, pz], k) => [round(px), round(pz), Math.round(Math.max(sea + 0.6, even[k]) * 100) / 100]), width, kind: 'track', surface: lq.chance(0.4) ? 'gravel' : 'dirt' });
        lanes++;
        // The shacks: every two or three steps along it, on one hand or the other, set back a stride from its edge, facing it.
        for (let k = 3; k < pts.length - 1; k += city ? lq.int(1, 2) : lq.int(2, 3)) {
          const [ax, az] = pts[k - 1], [bx, bz] = pts[k], l = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l, nz = (bx - ax) / l, hand = lq.chance(0.5) ? -1 : 1;
          const off = width / 2 + 3.6, sx = bx + nx * hand * off, sz = bz + nz * hand * off;
          if (nat(sx, sz) < sea + 1.2 || slopeAt(sx, sz) > 0.3 || !clear(sx, sz, 2.4) || t.shacks.some((o) => Math.hypot(o.x - sx, o.z - sz) < 6.5)) continue;
          shack(sx, sz, Math.round(Math.atan2(-nz * hand, -nx * hand) * 100) / 100, 0);
        }
      }
    }
  }

  // ---- boats in the harbour, moored along the quay and the moles' inner sides
  {
    const q = rng.fork('boats');
    // A schooner lying along the quay, and two or three smacks, each decked and with a mast; then the open boats in the gaps.
    // (Nothing moors across the river's mouth.)
    const taken: [number, number][] = t.river ? [[riverX - riverW / 2 - 3, riverX + riverW / 2 + 3]] : [], vq = rng.fork('vessels');
    const moor = (length: number, masts: number) => {
      for (let tries = 0; tries < 20; tries++) {
        const x = vq.range(t.quay.x0 + length / 2 + 5, t.quay.x1 - length / 2 - 5);
        if (taken.some(([a, b]) => x + length / 2 > a - 2 && x - length / 2 < b + 2)) continue;
        taken.push([x - length / 2, x + length / 2]);
        t.boats.push({ x: round(x), z: round(qz + length * 0.13 + 0.9), heading: vq.chance(0.5) ? 0 : Math.PI, length: round(length), afloat: true, masts });
        return;
      }
    };
    if (t.quay.x1 - t.quay.x0 > 90) moor(vq.range(20, 25), 2);
    for (let k = vq.int(2, 3); k > 0; k--) moor(vq.range(9, 13), 1);
    for (let x = t.quay.x0 + 8; x < t.quay.x1 - 8; x += q.range(7, 13)) {
      if (q.chance(0.35) || taken.some(([a, b]) => x > a - 5 && x < b + 5)) continue;
      t.boats.push({ x: round(x), z: round(qz + q.range(2.6, 3.4)), heading: q.chance(0.5) ? 0 : Math.PI, length: round(q.range(4.5, 7.5)), afloat: true });
    }
    for (let k = 0; k < 3; k++) {
      const x = q.range(t.quay.x0 + 25, t.quay.x1 - 25), z = qz + q.range(20, 45);
      if (inHarbour(t, x, z)) t.boats.push({ x: round(x), z: round(z), heading: q.range(0, Math.PI * 2), length: round(q.range(5, 9)), afloat: true });
    }
  }

  // ---- the outlook: on the headland, the highest ground near the cliff's edge with level room about it
  let outlookFrom: [number, number] | null = null;
  if (sp.head) {
    const q = rng.fork('outlook');
    let best: { x: number; z: number; y: number; facing: number; score: number } | null = null;
    const hx = qx + sp.head.x;
    for (let x = hx - 90; x <= hx + 90; x += 4) for (let z = qz - 110; z <= qz + 60; z += 4) {
      if (x < box.x0 + 40 || x > box.x1 - 40 || z < box.z0 + 40 || z > box.z1 - 40) continue;
      const y = nat(x, z);
      if (y < sea + 14) continue;
      // (The sea under it: towards the south, or out along the headland, within a short way.)
      let facing = NaN, drop = 0;
      for (let a = 0; a < 16; a++) {
        const an = (a / 16) * Math.PI * 2, d = nat(x + Math.cos(an) * 18, z + Math.sin(an) * 18);
        if (d < sea && y - d > drop) { drop = y - d; facing = an; }
      }
      if (!Number.isFinite(facing)) continue;
      let lo = Infinity, hi = -Infinity;
      for (let a = 0; a < 8; a++) { const v = nat(x + Math.cos(a * 0.785) * 5, z + Math.sin(a * 0.785) * 5); lo = Math.min(lo, v); hi = Math.max(hi, v); }
      if (hi - lo > 4 || t.blocks.some((b) => outsideBlock(b, x, z) < 30)) continue;
      const score = y - sea - (hi - lo) * 2 + q.range(0, 3);
      if (!best || score > best.score) best = { x, z, y, facing, score };
    }
    if (best) t.outlook = { x: round(best.x), z: round(best.z), y: round(best.y + 0.1), facing: Math.round(best.facing * 100) / 100 };
  }

  // ---- fields outside the town: parcels on a grid of their own, square to the town's, on gentle dry ground clear of it
  {
    const q = rng.fork('fields'), crops = ['wheat', 'wheat', 'barley', 'oats', 'fallow', 'pasture', 'pasture', 'roots', 'orchard', 'vines'] as const;
    const townBox = { x0: Math.min(...t.blocks.map((b) => b.x0), t.square.x0) - 14, x1: Math.max(...t.blocks.map((b) => b.x1), t.square.x1) + 14, z0: Math.min(...t.blocks.map((b) => b.z0), level.z0) - 14, z1: qz + 8 };
    const fx = q.range(46, 62), fz = q.range(38, 54);
    for (let z = box.z0 + 50; z < qz; z += fz) for (let x = box.x0 + 50; x < box.x1 - 50; x += fx) {
      const c: [number, number][] = [[x, z], [x + fx, z], [x + fx, z + fz], [x, z + fz]].map(([a, b]) => [round(a + q.range(-4, 4)), round(b + q.range(-4, 4))]);
      const mx = x + fx / 2, mz = z + fz / 2;
      if (outsideRect(townBox, mx, mz) < Math.max(fx, fz) * 0.55 || t.shacks.some((s) => Math.hypot(s.x - mx, s.z - mz) < fx * 0.6)) continue;
      // (Nor across a lane through the shacks.)
      if (t.streets.some((s) => s.kind === 'track' && [...c, [mx, mz] as [number, number]].some(([px, pz]) => nearLine(s.line, px, pz).off < s.width / 2 + 4) || s.kind === 'track' && s.line.some(([px, pz]) => px > Math.min(...c.map((p0) => p0[0])) && px < Math.max(...c.map((p0) => p0[0])) && pz > Math.min(...c.map((p0) => p0[1])) && pz < Math.max(...c.map((p0) => p0[1]))))) continue;
      if (t.outlook && Math.hypot(t.outlook.x - mx, t.outlook.z - mz) < 60) continue;
      if ([...c, [mx, mz] as [number, number]].some(([px, pz]) => nearRiver(px, pz, 8))) continue;
      let ok = true;
      for (const [px, pz] of [...c, [mx, mz] as [number, number]]) if (nat(px, pz) < sea + 2 || slopeAt(px, pz, 6) > 0.17) ok = false;
      if (!ok || q.chance(0.12)) continue;
      // (Neighbours often grow the same: a crop is kept from the field to the west half the time.)
      const prev = t.fields[t.fields.length - 1];
      const crop = prev && q.chance(0.4) && Math.abs(prev.corners[0][1] - c[0][1]) < 6 ? prev.crop : q.pick([...crops]);
      t.fields.push({ corners: c, crop });
    }
    // Walls of dry stone along some of the fields' north and west sides, with a gap in each: about the fields nearer the town, where they
    // are walked past and seen close. (A wall is some sixteen thousand faces of stone: a hundred of them were a third of a town's.)
    for (const f of t.fields) for (const [a, b] of [[0, 1], [3, 0]] as const) {
      const fx = f.corners.reduce((sum, c) => sum + c[0], 0) / 4, fz = f.corners.reduce((sum, c) => sum + c[1], 0) / 4;
      if (Math.hypot(fx - qx, fz - (qz - 60)) > 260 || !q.chance(0.5)) continue;
      const [ax, az] = f.corners[a], [bx, bz] = f.corners[b], len = Math.hypot(bx - ax, bz - az), g = q.range(0.2, 0.8);
      const gaps: [number, number][] = [[round(g * len - 2), round(g * len + 2)]];
      const fallen: [number, number][] = q.chance(0.25) ? [[round(q.range(0, len - 6)), 0]] : [];
      if (fallen.length) fallen[0][1] = round(fallen[0][0] + q.range(2, 5));
      t.walls.push({ line: [[ax, az], [bx, bz]], gaps, fallen, height: round(q.range(0.9, 1.25)) });
    }
  }

  // ---- the great hall in the rock: under the headland, its windows through the sea cliff, where the land stands high enough over
  // the water; otherwise deep in the highest hill, without windows. Its stair comes down from a portal in the open ground.
  layHall(t, F, rng.fork('hall'), nat, level);

  // ---- tracks out of the town: along the shore either way from the waterfront's ends, and up from the town's top to the fields
  // above it; and the path to the outlook. Routed over the land by least effort, as tracks are worn.
  {
    const C = 4, gx0 = box.x0 + 30, gz0 = box.z0 + 30, gnx = Math.round((box.x1 - box.x0 - 60) / C) + 1, gnz = Math.round((box.z1 - box.z0 - 60) / C) + 1;
    const hgt = new Float32Array(gnx * gnz), wet = new Uint8Array(gnx * gnz), built = new Uint8Array(gnx * gnz);
    for (let j = 0; j < gnz; j++) for (let i = 0; i < gnx; i++) {
      const x = gx0 + i * C, z = gz0 + j * C, k = j * gnx + i;
      hgt[k] = nat(x, z); wet[k] = hgt[k] < sea + 0.8 || inHarbour(t, x, z) ? 1 : 0;
      built[k] = t.buildings.some((b) => outsideBuilt(b, x, z) < 2) || t.shacks.some((s) => Math.hypot(s.x - x, s.z - z) < Math.max(s.w, s.d)) || outsideRect(level, x, z) < 2 ? 1 : 0;
    }
    const cost = (a: number, b: number) => {
      if (wet[b] || built[b]) return Infinity;
      const run = Math.hypot((a % gnx) - (b % gnx), Math.floor(a / gnx) - Math.floor(b / gnx)) * C, grade = Math.abs(hgt[b] - hgt[a]) / run;
      return grade > 0.5 ? Infinity : run * (1 + 30 * grade * grade);
    };
    const route = (from: [number, number], to: [number, number], width: number, kind: 'track' | 'path') => {
      const p = leastPath(gx0, gz0, C, gnx, gnz, from, to, cost);
      if (!p || p.length < 3) return;
      const line = smoothLine(p, 2).filter((_, k, all) => k % 2 === 0 || k === all.length - 1);
      // (Its level: the land's, smoothed along it so that it climbs evenly.)
      const ys = line.map(([x, z]) => nat(x, z));
      const even = ys.map((_, k) => { let s = 0, n = 0; for (let d = -3; d <= 3; d++) { const v = ys[k + d]; if (v !== undefined) { s += v; n++; } } return s / n; });
      // (And never steeper than a path can be, where smoothing has left a short steep stretch.)
      for (let k = 1; k < even.length; k++) { const run = Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]); even[k] = Math.min(even[k - 1] + run * 0.45, Math.max(even[k - 1] - run * 0.45, even[k])); }
      t.streets.push({ line: line.map(([x, z], k) => [round(x), round(z), Math.round(Math.max(sea + 0.6, even[k]) * 100) / 100]), width, kind });
    };
    // Along the shore, from each end of the waterfront, as far as the land goes (but where a city's road already goes that way).
    for (const side of [-1, 1]) {
      if (cityExits.some(([g, far]) => (far[0] - g[0]) * side > 1.5 * Math.abs(far[1] - g[1]))) continue;
      const sx = side < 0 ? t.quay.x0 - 3 : t.quay.x1 + 3, sz = qz - apron / 2;
      let ex = qx + side * 400, ez = qz - 60;
      for (let z = qz - 140; z < qz - 20; z += 10) if (nat(ex, z) > sea + 2 && nat(ex, z) < sea + 40 && slopeAt(ex, z) < 0.2) { ez = z; break; }
      route([sx, sz], [ex, ez], 3.6, 'track');
    }
    // A city's roads on from where its main streets leave it.
    for (const [from, to] of cityExits) route(from, to, 3.6, 'track');
    // Up from the top of the town (a city's roads go where they go).
    if (!cityExits.length) {
    const topStreet = t.streets.filter((s) => s.kind === 'street').reduce((m, s) => (Math.min(...s.line.map((p) => p[1])) < Math.min(...m.line.map((p) => p[1])) ? s : m), t.streets[0]);
    const top = topStreet.line.reduce((m, p) => (p[1] < m[1] ? p : m));
    route([top[0], top[1]], [top[0] + rng.fork('up').range(-80, 80), box.z0 + 60], 3.4, 'track');
    }
    // To the hall's portal, from the nearest end of a street or track.
    if (t.hall) {
      const [px, pz] = t.hall.stair[0];
      let from: [number, number] = [qx, qz - apron / 2], fd = Infinity;
      for (const s of t.streets) for (const p of [s.line[0], s.line[s.line.length - 1]]) { const d = Math.hypot(p[0] - px, p[1] - pz); if (d < fd) { fd = d; from = [p[0], p[1]]; } }
      route(from, [px, pz], 2, 'path');
    }
    // To the outlook, from the nearest end of a street or track.
    if (t.outlook) {
      let from: [number, number] = [qx, qz - apron / 2], fd = Infinity;
      for (const s of t.streets) for (const p of [s.line[0], s.line[s.line.length - 1]]) { const d = Math.hypot(p[0] - t.outlook.x, p[1] - t.outlook.z); if (d < fd) { fd = d; from = [p[0], p[1]]; } }
      outlookFrom = from;
      route(from, [t.outlook.x, t.outlook.z], 1.8, 'path');
    }
  }
  void outlookFrom;

  // ---- what the rest of the program reads: the walkable box, the way from the door to where the player arrives, the paths
  site.town = t;
  site.grounds = { x0: box.x0 + 30, x1: box.x1 - 30, z0: box.z0 + 30, z1: box.z1 - 30 };
  // ---- bridges: wherever a street, a track or a path crosses the river, at the way's own level: of stone for a street or a lane, of
  // timber for a track or a path.
  if (t.river) {
    const rl = t.river.line;
    for (const st of t.streets) for (let k = 0; k + 1 < st.line.length; k++) {
      const [ax, az, ay] = st.line[k], [bx, bz, by] = st.line[k + 1];
      for (let r = 0; r + 1 < rl.length; r++) {
        const [cx, cz] = rl[r], [dx, dz] = rl[r + 1], den = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx);
        if (Math.abs(den) < 1e-9) continue;
        const u = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / den, v = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / den;
        if (u < 0 || u > 1 || v < 0 || v > 1) continue;
        const x = ax + (bx - ax) * u, z = az + (bz - az) * u, w = t.river.width[r], stone = st.kind === 'street' || st.kind === 'lane';
        if (t.river.bridges.some((o) => Math.hypot(o.x - x, o.z - z) < 4)) continue;
        t.river.bridges.push({ x: round(x), z: round(z), y: Math.round(Math.max(ay + (by - ay) * u, rl[r][2] + 1.4) * 100) / 100, heading: Math.round(Math.atan2(bz - az, bx - ax) * 1000) / 1000, span: round(w + (t.river.walled[r] ? 0.6 : 4)), width: round(Math.max(3, st.width)), kind: stone ? 'stone' : 'timber' });
      }
    }
  }
  const lm = t.light ? t.moles.reduce((m, q) => (Math.hypot(q.line[q.line.length - 1][0] - t.light!.x, q.line[q.line.length - 1][1] - t.light!.z) < Math.hypot(m.line[m.line.length - 1][0] - t.light!.x, m.line[m.line.length - 1][1] - t.light!.z) ? q : m)) : t.moles[0];
  // From the door: down the stair, across the square, out along the quay to the root of the mole, and along it to its head.
  const mid = (t.stair.x0 + t.stair.x1) / 2;
  site.track = [[doorX, meadow.z0], [mid, meadow.z1 - 2], [mid, t.square.z1], [mid, qz - apron / 2], [lm.line[0][0], qz - apron / 2], ...lm.line.slice(1).map(([x, z]) => [x, z] as [number, number])].map(([x, z]) => [round(x), round(z)] as [number, number]);
  site.paths = t.streets.filter((s) => s.kind === 'path').map((s) => ({ points: s.line.map(([x, z]) => [x, z] as [number, number]), to: t.hall && Math.hypot(s.line[s.line.length - 1][0] - t.hall.stair[0][0], s.line[s.line.length - 1][1] - t.hall.stair[0][1]) < 3 ? 'gallery' as const : 'summit' as const }));
}


// ---- for a city's lines (`layOutCity`)

/** The part of a segment north of `lim` (where z is no more than it). */
function clipFront([a, b]: [Pt, Pt], lim: number): [Pt, Pt][] {
  if (a[1] > lim && b[1] > lim) return [];
  if (a[1] <= lim && b[1] <= lim) return [[a, b]];
  const f = (lim - a[1]) / (b[1] - a[1]), m: Pt = [a[0] + (b[0] - a[0]) * f, lim];
  return [a[1] <= lim ? [a, m] : [m, b]];
}

/** Points along a segment, `step` apart or a little less, its ends among them. */
function sampled([a, b]: [Pt, Pt], step: number): Pt[] {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
  return Array.from({ length: n + 1 }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n] as Pt);
}

/**
 * A line of points cut where it runs over ground it may not (`bad`), into the runs between, each keeping the line's own corners; and,
 * if `river` is given, where it runs along the river rather than across it (more of it in the river than a crossing square to it,
 * leaning by as much as fifty degrees, would have): a way crosses a river by a bridge, but does not run down it.
 */
function dryRuns(line: Pt[], bad: (x: number, z: number) => boolean, river?: (x: number, z: number) => number): Pt[][] {
  // (The line at a metre, each point marked as a corner of the line or not.)
  const pts: { p: Pt; corner: boolean }[] = [];
  for (let k = 0; k + 1 < line.length; k++) {
    const s = sampled([line[k], line[k + 1]], 1);
    s.forEach((p, m) => { if (m < s.length - 1 || k === line.length - 2) pts.push({ p, corner: m === 0 || m === s.length - 1 }); });
  }
  const no = pts.map(({ p }) => bad(p[0], p[1]));
  if (river) {
    for (let k = 0; k < pts.length;) {
      if (!(river(pts[k].p[0], pts[k].p[1]) > 0)) { k++; continue; }
      let e = k;
      while (e + 1 < pts.length && river(pts[e + 1].p[0], pts[e + 1].p[1]) > 0) e++;
      const mid = pts[(k + e) >> 1].p, half = river(mid[0], mid[1]);
      if (e - k > (2 * half + 2) * 1.6) for (let m = Math.max(0, k - 1); m <= Math.min(pts.length - 1, e + 1); m++) no[m] = true;
      k = e + 1;
    }
  }
  const runs: Pt[][] = [];
  let cur: Pt[] = [];
  pts.forEach(({ p, corner }, k) => {
    if (no[k]) { if (cur.length > 1) runs.push(cur); cur = []; return; }
    if (!cur.length || corner || k === pts.length - 1 || no[k + 1]) cur.push(p);
  });
  if (cur.length > 1) runs.push(cur);
  return runs;
}

// ---- for maps

/** The part of a town worth drawing on a map: its blocks, square, harbour, waterfront, storehouses and outlook, with a margin. */
export function townBounds(t: Town, margin = 40): Rect {
  const pts: [number, number][] = [[t.square.x0, t.square.z0], [t.square.x1, t.square.z1], [t.level.x0, t.level.z0], [t.level.x1, t.level.z1], ...t.blocks.flatMap((b): [number, number][] => [[b.x0, b.z0], [b.x1, b.z1]]), ...t.moles.flatMap((m) => m.line), ...t.storehouses.map((s): [number, number] => [s.x, s.z])];
  if (t.outlook) pts.push([t.outlook.x, t.outlook.z]);
  return { x0: Math.min(...pts.map((p) => p[0])) - margin, x1: Math.max(...pts.map((p) => p[0])) + margin, z0: Math.min(...pts.map((p) => p[1])) - margin, z1: Math.max(...pts.map((p) => p[1])) + margin };
}

/**
 * The coast as a map draws it: for each `step` of x from `x0` to `x1`, where the land meets the sea, coming in from the south (the
 * sea lies south of every town). Bays that run in behind a headland are drawn as if the headland were not there; at this scale it is
 * near enough.
 */
export function coastLine(t: Town, floor: number, x0: number, x1: number, z0: number, z1: number, step = 3): [number, number][] {
  const out: [number, number][] = [];
  for (let x = x0; x <= x1 + 1e-6; x += step) {
    let z = z1;
    while (z > z0 && townGround(t, floor, x, z) < t.sea) z -= 1;
    out.push([x, z]);
  }
  return out;
}

/** A building's outline on the ground, wings and all, as polygons of the site's points. */
export function outlineOf(b: Building): [number, number][][] {
  return footprintOf(b).map((r) => partCorners(r).map(([u, v]) => fromBuilding(b, u, v)));
}

/**
 * A great hall in the rock outside the town, laid out as a mountain top's is (`layHall` in `mountain.ts`), but found otherwise: first
 * where the sea has cut a cliff high enough into a headland that a hall's vault can stand behind its face with rock over it, its
 * windows cut through the face over the water; failing that, deep under the highest hill in the town's country, with no windows. Its
 * stair comes down from a portal in the open ground, away from the town, at no more than one in two.
 */
function layHall(t: Town, F: number, rng: Rng, nat: (x: number, z: number) => number, level: Rect): void {
  // (As large a hall as the rock will hold: the largest first, down to one just tall enough for its gallery.)
  for (const [wide, high, long] of [[20, 21, 50], [18, 19, 42], [16, 17, 34]]) {
    if (layHallOf(t, F, rng.fork(`hall${long}`), nat, level, round(wide + rng.range(-1, 1)), round(high + rng.range(0, 1)), round(long + rng.range(-4, 4)))) return;
  }
}
function layHallOf(t: Town, F: number, rng: Rng, nat: (x: number, z: number) => number, level: Rect, WIDE: number, HIGH: number, LONG: number): boolean {
  const L = t.land, sea = t.sea, ground = (x: number, z: number) => nat(x, z), SLOPE = 0.48;
  void F;
  const away = (x: number, z: number, m: number) => !t.blocks.some((b) => outsideBlock(b, x, z) < m) && outsideRect(level, x, z) > m && !t.buildings.some((b) => outsideBuilt(b, x, z) < m) && !t.storehouses.some((q) => Math.hypot(q.x - x, q.z - z) < m + 6) && !t.shacks.some((q) => Math.hypot(q.x - x, q.z - z) < m);
  const inLand = (x: number, z: number, m: number) => x > L.x0 + m && x < L.x1 - m && z > L.z0 + m && z < L.z1 - m;
  type Try = { ox: number; oz: number; a: number; floor: number; windows: boolean; score: number };
  const tries: Try[] = [];
  // Rock enough over the hall and its side halls, for a hall whose window end is at (ox, oz), running in along bearing `a`.
  const covered = (ox: number, oz: number, a: number, floor: number, long: number) => {
    const ux = Math.cos(a), uz = Math.sin(a), at = (u: number, v: number): [number, number] => [ox + ux * u - uz * v, oz + uz * u + ux * v];
    for (let u = 2; u <= long; u += 4) for (const v of [-WIDE / 2 - 2, 0, WIDE / 2 + 2]) { const [x, z] = at(u, v); if (!inLand(x, z, 30) || ground(x, z) < floor + HIGH + 3 || !away(x, z, 12)) return false; }
    for (const side of [-1, 1]) for (let d = 0; d <= 14; d += 3.5) { const [x, z] = at(long * 0.5, side * (WIDE / 2 + d)); if (ground(x, z) < floor + 10) return false; }
    return true;
  };
  // In a headland: along the coast, wherever the cliff stands high, a hall running in from its face.
  for (let x = L.x0 + 60; x < L.x1 - 60; x += 6) {
    let z = L.z1 - 40;
    while (z > L.z0 + 40 && ground(x, z) < sea) z -= 1;
    if (z <= L.z0 + 40 || ground(x, z - 8) < sea + HIGH + 4) continue;
    if (inHarbour(t, x, z + 4) || Math.abs(x - (t.quay.x0 + t.quay.x1) / 2) < (t.quay.x1 - t.quay.x0) / 2 + 40) continue;
    // (In along the land's rise from the face.)
    const gx = ground(x + 6, z - 8) - ground(x - 6, z - 8), gz = ground(x, z - 2) - ground(x, z - 14);
    const a = Math.atan2(-Math.abs(gz) - 0.3, gx * 0.6);
    const floor = round(sea + rng.range(3.5, 6)), ox = x + Math.cos(a) * 1.5, oz = z + Math.sin(a) * 1.5;
    // (The windows look out over the water, or at least over ground well below them.)
    if (ground(ox - Math.cos(a) * 6, oz - Math.sin(a) * 6) > floor + 0.5) continue;
    if (covered(ox, oz, a, floor, LONG)) tries.push({ ox, oz, a, floor, windows: true, score: ground(x, z - 8) - sea + rng.range(0, 6) });
  }
  // In a hill: under the highest ground in the country, with no windows, its floor deep enough.
  if (!tries.length) for (let k = 0; k < 400; k++) {
    const ox = rng.range(L.x0 + 80, L.x1 - 80), oz = rng.range(L.z0 + 80, L.z1 - 80), a = rng.range(0, Math.PI * 2);
    const ux = Math.cos(a), uz = Math.sin(a);
    let low = Infinity;
    for (let u = 0; u <= LONG; u += 8) for (const v of [-WIDE / 2 - 2, WIDE / 2 + 2]) low = Math.min(low, ground(ox + ux * u - uz * v, oz + uz * u + ux * v));
    const floor = round(low - HIGH - 5);
    if (floor < sea + 2) continue;
    if (covered(ox, oz, a, floor, LONG)) tries.push({ ox, oz, a, floor, windows: false, score: -floor * 0.1 + rng.range(0, 4) });
  }
  for (const best of tries.sort((p, q) => q.score - p.score).slice(0, 12)) {
    const { ox, oz, a, floor } = best, ux = Math.cos(a), uz = Math.sin(a), at = (u: number, v: number): [number, number] => [ox + ux * u - uz * v, oz + uz * u + ux * v];
    const [ix, iz] = at(LONG, 0);
    // (Its chasm no deeper than to a metre over the sea: below that the sea's own face would show in it.)
    const chasm = { at: round(LONG * rng.range(0.44, 0.54)), width: LONG < 40 ? 6 : 7, depth: round(Math.max(3, Math.min(14, floor - t.sea - 1))) };
    const first: -1 | 1 = rng.chance(0.5) ? 1 : -1;
    const sides: NonNullable<Town['hall']>['sides'] = [
      { at: round(chasm.at * 0.45), side: first, long: round(rng.range(10, 14)), wide: round(Math.min(LONG * 0.22, rng.range(9, 11))) },
      { at: round(chasm.at + (LONG - chasm.at) * 0.5), side: first === 1 ? -1 : 1, long: round(rng.range(10, 14)), wide: round(Math.min(LONG * 0.22, rng.range(9, 11))) },
    ];
    // A shaft of daylight down into a side hall, where open ground lies over it.
    for (const sh of sides) { const [x, z] = at(sh.at, sh.side * (WIDE / 2 + sh.long / 2)); if (away(x, z, 14) && (!t.outlook || Math.hypot(t.outlook.x - x, t.outlook.z - z) > 14)) { sh.shaft = 2.2; break; } }
    // The stair: from open ground, down to a turn beside the hall's near end, and from there in to it.
    let done = false;
    for (const turn of [-1, 1]) {
      if (done) break;
      const [tx, tz] = at(LONG + 6, turn * (WIDE / 2 + 6));
      const options: { x: number; z: number; y: number; score: number }[] = [];
      for (let k = 0; k < 24; k++) {
        const b2 = a + ((k / 24) * 2 - 1) * (Math.PI / 1.6);
        for (const run of [40, 50, 62, 76]) {
          const sx = tx + Math.cos(b2) * run, sz = tz + Math.sin(b2) * run, sy = ground(sx, sz), total = run + Math.hypot(tx - ix, tz - iz);
          if (!inLand(sx, sz, 40) || sy < sea + 2 || (sy - floor) / total > SLOPE || !away(sx, sz, 10)) continue;
          if (Math.abs(ground(sx + Math.cos(b2) * 4, sz + Math.sin(b2) * 4) - sy) > 1.6) continue;
          options.push({ x: sx, z: sz, y: sy, score: -run - Math.abs(k - 11.5) * 0.6 + rng.next() * 4 });
        }
      }
      for (const o of options.sort((p, q) => q.score - p.score)) {
        const legs: [number, number][] = [[o.x, o.z], [tx, tz], [ix, iz]];
        const total = Math.hypot(tx - o.x, tz - o.z) + Math.hypot(ix - tx, iz - tz), stair: [number, number, number][] = [];
        let walked = 0;
        for (let leg = 0; leg < 2; leg++) {
          const [ax, az] = legs[leg], [bx, bz] = legs[leg + 1], l = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.round(l / 2));
          for (let i = leg ? 1 : 0; i <= n; i++) { const s = i / n, d = walked + l * s; stair.push([round(ax + (bx - ax) * s), round(az + (bz - az) * s), round(o.y + (floor - o.y) * (d / total))]); }
          walked += l;
        }
        // (Never out of the ground on the way down, once it is under it; nor under anything built near the surface.)
        if (stair.some(([x, z, y]) => !away(x, z, 3) && ground(x, z) - y < 8)) continue;
        let under = false, bad = false;
        for (const [x, z, y] of stair) { const cover = ground(x, z) - y; if (cover > 4) under = true; else if (under && cover < 3.2) bad = true; }
        if (bad) continue;
        t.hall = { out: [round(ox), round(oz)], in: [round(ix), round(iz)], floor, wide: WIDE, high: HIGH, long: LONG, stair, windows: best.windows ? [-WIDE * 0.32, 0, WIDE * 0.32].map(round) : [], chasm, sides, gallery: { side: first } };
        done = true;
        break;
      }
    }
    if (done) return true;
  }
  return false;
}

/**
 * A city's settings as asked for by name, watabou's names (`size`, `citadel`, `urban_castle`, `walls`, `river`, `greens`,
 * `shantytown`, `gates`; `temple`, `plaza` and `coast` a harbour town always has): from the page's address, or from the environment
 * of a tool (`CITY='size=medium walls=1'`). What is not asked is dealt.
 */
export function cityAsked(get: (name: string) => string | null | undefined): Partial<CityOptions> {
  const out: Partial<CityOptions> = {}, flag = (name: string) => { const v = get(name); return v === null || v === undefined || v === '' ? undefined : v !== '0' && v !== 'false'; };
  const size = get('size');
  if (size === 'small' || size === 'medium' || size === 'large') out.size = size;
  for (const [name, key] of [['citadel', 'citadel'], ['urban_castle', 'urbanCastle'], ['walls', 'walls'], ['river', 'river'], ['greens', 'greens'], ['shantytown', 'shantytown']] as const) { const v = flag(name); if (v !== undefined) out[key] = v; }
  const gates = get('gates');
  if (gates !== null && gates !== undefined && gates !== '' && Number.isFinite(Number(gates))) out.gates = Math.round(Number(gates));
  return out;
}
/** The same from words such as `size=medium walls=1 gates=3`. */
export const cityAskedFromWords = (words = ''): Partial<CityOptions> => {
  const m = new Map(words.split(/[\s,&]+/).filter(Boolean).map((w) => { const [k, v] = w.split('='); return [k, v ?? '1'] as [string, string]; }));
  return cityAsked((n) => m.get(n));
};
