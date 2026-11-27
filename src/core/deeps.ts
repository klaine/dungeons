/**
 * The deeps (brought from the downhill game, klaine/horsemountain's `game/slopeDeeps.ts`, where they join the dungeons of the two caves
 * of a run that parts; asked there: "the caves could maybe connect?", then "there should be generated more dungeon content for the
 * passage, not just straight tunnel... maybe some kind of cavernous style with higher vertical spaces and overlaps / bridges?", "make
 * it generative in the way the dungeon generators are somehow, if we ever build new ones I want them to be unique", "can we have other
 * types of ascents and descents also possible than spiral stairs", "maybe an ancient elevator, other shaped stairs etc"; and here,
 * "Deeps next", after the caves and their dungeons came into the world, `cave.ts`): the way under the land from a door in one cave's
 * dungeon to a door in another's. The plan alone is here, numbers and no drawing; `render/deeps.ts` draws it.
 *
 * A dungeon is a lattice, one floor to each square of it; the deeps are a line instead, as a road is, with a floor, a breadth to walk
 * and a cavern about it at each metre: so the line may pass over itself, as a stair winding down a shaft does, each turn of it over the
 * one below, or ramps zigzagging down a chamber's wall, and still be walked.
 *
 * Laid from a seed, a chain of pieces: a way down from the first door (a stair winding down a round shaft, or round a square one in
 * flights and landings, ramps zigzagging down a tall chamber, a great stair, a slope of scree, a ledge along a cavern's wall over its
 * floor far below, or an old lift on its chains); then chambers, each of a kind and of its own size (a hall of pillars, a chasm crossed
 * by a bridge, a fissure, a grotto with a pool, a hall fallen in, a great chasm, a vast cavern), joined by passages that wind from one
 * to the next, set off each the way that keeps clear of what is laid already; and a way up to the second door, of any of those kinds
 * again, laid down from the door and turned about. Side ways off it to rooms, and ways round. And in them, as the seed has it, torches
 * and braziers, and chests. (The downhill game's foes wait in dens the plan still marks, `dens`; the world has no foes yet, and they are
 * not drawn.)
 *
 * Everything here is in the world's coordinates, its heights the world's.
 */
import { Rng, valueNoise2 } from './rng';

/** A door of a dungeon the deeps go from or to: where its doorway is (its floor), and which way it looks out into the rock. */
export interface DeepsDoor { x: number; y: number; z: number; dx: number; dz: number }

/** The ways down (and, turned about, up). */
export type Descent = 'spiral' | 'square' | 'switchback' | 'grand' | 'scree' | 'ledge' | 'lift';
export type Chamber = 'hall' | 'chasm' | 'fissure' | 'grotto' | 'collapse' | 'abyss' | 'cavern' | 'landing';
export type PieceKind = 'way' | Descent | Chamber;
/** A stretch of the line, by what it is (and, a way down turned about, that it goes up); and its name, as it is said on foot. */
export interface Piece { kind: PieceKind; up?: boolean; name: string; s0: number; s1: number }

/**
 * The deeps as they are laid: the line a metre at a time (`pts`), and at each metre how high its floor is, how far either side of it
 * one may walk, how far either side the cavern reaches and how high its roof is over the floor, how far its middle lies to the path's
 * left (a ledge runs along one wall), how far the land falls away beside the path (a chasm's, under a bridge; a ledge's, over the
 * cavern's floor), and whether the path there is open within a greater space (a shaft's, or a tall chamber's) and so drawn as a ledge, a
 * flight or a ramp in it, not a passage of its own. And what stands in it.
 */
export interface DeepsPlan {
  pts: [number, number][]; floor: number[]; walk: number[]; wide: number[]; roof: number[]; shift: number[]; drop: number[]; open: boolean[];
  pieces: Piece[];
  /** Pillars, and boulders fallen: round, in the way. */
  posts: { x: number; z: number; r: number; y0: number; y1: number; kind: 'pillar' | 'boulder' }[];
  /**
   * The shafts the stairs wind down, and the lifts' wells: their middle, their radius to the wall (a square one's half its side, turned
   * `turn`), from how deep to how high, and their stretch of the line.
   */
  shafts: { x: number; z: number; r: number; y0: number; y1: number; s0: number; s1: number; square?: { turn: number }; abyss?: boolean; twice?: boolean; cavern?: boolean }[];
  /** The tall chambers ramps zigzag down: along a line (`axis`, its two ends), how far either side, from how deep to how high. */
  halls: { axis: [[number, number], [number, number]]; wide: number; y0: number; y1: number; s0: number; s1: number }[];
  /** The old lifts: where the platform rises and falls, from how deep to how high; the line's metre on it at its top, and at its foot. */
  lifts: { x: number; z: number; y0: number; y1: number; top: number; foot: number; turn: number }[];
  /** Pools, oval, their water's height. */
  pools: { x: number; z: number; rx: number; rz: number; turn: number; y: number; glow?: [number, number, number] }[];
  torches: { x: number; y: number; z: number; kind: 'wall' | 'brazier' }[];
  /** Where foes wait, and how many; where a chest stands, facing the path. */
  dens: { x: number; z: number; s: number; size: number }[];
  chests: { x: number; z: number; s: number; face: number }[];
  /**
   * The lines `pts` is made of, one after another: the way through first, from door to door; then each side way off it (asked: "some
   * side paths and rooms as well to not be just spaced piped one after another"), its stretch of metres and the metre of the way through
   * it leaves from (its first metres within that one's breadth), a dead end in a room; or, a way round (`to`), the metre of the way
   * through its last metres come back into further on (asked: "the path through can include a bit of wayfinding through the network").
   */
  lines: { s0: number; s1: number; from: number; to?: number }[];
  /**
   * The doors, one to each dungeon the deeps join (asked: "dynamic in a way that it could serve possible three dungeon interconnect in
   * the future... or why not more than three exits"): the metre at each, and which way along its line is out through it (-1, back past
   * its first metre; 1, on past its last). The first two are the way through's ends; each other the end of a way of its own.
   */
  doors: { s: number; out: -1 | 1 }[];
  /** The seed they were laid from: what is chosen in making them (how each passage is cut, what stands about) is chosen from it too. */
  seed?: string;
}

/** Each chamber's and passage's measures: how long, how far one may walk either side, how wide the cavern and how high its roof. */
export const PIECES = {
  way: { long: [14, 26], walk: [1.6, 2.1], wide: [2.4, 3], roof: [3.6, 4.6] },
  hall: { long: [30, 44], walk: [10, 14], wide: [12, 16], roof: [12, 18] },
  chasm: { long: [22, 34], walk: [1.2, 1.4], wide: [13, 20], roof: [14, 20] },
  fissure: { long: [24, 38], walk: [1.1, 1.5], wide: [1.6, 2.2], roof: [8, 13] },
  grotto: { long: [18, 28], walk: [6, 8], wide: [9, 12], roof: [7, 10] },
  collapse: { long: [20, 30], walk: [8, 10], wide: [10, 13], roof: [9, 12] },
  // (A great chasm: round, as broad as `long`, crossed straight over on a bridge that `walk` and `wide` are; `roof` how far above.)
  abyss: { long: [28, 36], walk: [1.2, 1.3], wide: [1.6, 1.8], roof: [12, 18] },
  // (A vast cavern: round, as broad as `long`, its floor far down; crossed on a causeway of the rock as broad as `walk` and `wide`.)
  cavern: { long: [36, 46], walk: [1.7, 2.1], wide: [2.3, 2.7], roof: [12, 16] },
} as const;
/**
 * A vast cavern's measures (asked: "how could we have our depths to have more immersion like BG3 underworld ... a place of wonder"):
 * how far its floor lies under the causeway across it; how far its wall bulges out past its round, in and out round it and up it; how far
 * its floor rises toward its wall, and how rough it is.
 */
const CAVERN = { depth: [8, 13], bulge: 4.5, rim: 2.8, lumps: 1.8 } as const;
/** A great chasm's depth under the way across it, and how far over another way crosses it, above or below. */
const ABYSS = { depth: [30, 44], cross: [6, 8], chance: 0.85, twice: 0.5 } as const;
/**
 * The ways down: a round stair's radius and fall each turn; a square one's side and grade; a switchback's legs, how far each falls and
 * how far apart; the others' grade and measures; a lift's well.
 */
const SPIRAL = { r: [6.5, 8.5], perTurn: [8.5, 10.5], walk: 1.5 } as const;
const SQUARE = { side: [10, 13], grade: 0.5, walk: 1.4 } as const;
const SWITCHBACK = { leg: [16, 22], fall: [4, 5.5], apart: 4.2, walk: 1.5 } as const;
const GRAND = { grade: [0.4, 0.5], walk: [3, 4.5], wide: [5, 6.5], roof: [9, 12] } as const;
const SCREE = { grade: [0.22, 0.3], walk: [2.5, 3.5], wide: [4.5, 6], roof: [6, 9] } as const;
const LEDGE = { grade: [0.16, 0.22], walk: 1.3, wide: [12, 16], roof: [10, 14] } as const;
/**
 * A lift: its well's half breadth, the way onto it; how far along the way one on its top's floor or its foot's calls it, and how fast it
 * comes empty and carries one (metres a second). (Empty it comes as fast as five times what it carries: called by one coming to it from
 * the door eight metres off, the old lift a hundred and eighty metres deep had taken nearly two minutes to come up.)
 */
export const LIFT = { well: 2.4, walk: 1.6, call: 150, empty: 8, carried: 1.6 } as const;
/** How much rock is kept over the deeps' highest roof everywhere, metres; how far down the deeps lie under the lower door at the least. */
export const COVER = 4, UNDER = 12;
/** A dungeon's corridor at its door, half as broad and as high (`DUNGEON.cell` / 2 and `DUNGEON.corridor` in `dungeon.ts`). */
const DOOR = { half: 1.55, roof: 3.8 } as const;
/**
 * The side ways: how many, at least how far apart along the way through; each a passage of so many metres out of its wall, as broad and
 * as high, then a room of so many metres, as broad and as high; and how often a second passage and room beyond the first.
 */
const SIDE = { count: [2, 5], apart: 28, passage: [7, 14], room: [9, 13], roomWalk: [2.6, 3.8], roomRoof: [4.5, 6.5], more: 0.4, fork: 0.5, branch: 0.4, round: [0.75, 0.45], roundGap: [34, 70] } as const;

/** The side rooms' names; what may be in each is by its name (`sideRoom`). */
const SIDE_NAMES = [
  'the Armoury', 'the Ossuary', 'the Old Barracks', 'the Storeroom', 'the Wellhouse', 'the Forge', 'the Counting Room', "the Hermit's Cell", 'the Sunken Chapel', 'the Map Room', 'the Cold Larder', 'the Bone Pit',
  'the Smithy', 'the Library', "the Alchemist's Den", 'the Throne Room', 'the Kitchen', 'the Tomb', 'the Spider Nest', 'the Fungus Garden', 'the Mine Head', 'the Treasury', 'the Cellar',
];

/** Names for each piece, picked by the seed: the deeps' own. */
const NAMES: Record<Exclude<PieceKind, 'way'>, string[]> = {
  spiral: ['the Winding Stair', 'the Well of Steps', 'the Turning Stair'],
  square: ['the Stair Tower', 'the Square Stair', 'the Stair of Landings'],
  switchback: ['the Terraces', 'the Zigzag Stair', 'the Stepped Wall'],
  grand: ['the Great Stair', 'the Long Steps', 'the Broad Stair'],
  scree: ['the Scree', 'the Loose Slope', 'the Stone Slide'],
  ledge: ['the Ledge', 'the Wall Path', 'the Hanging Way'],
  lift: ['the Old Lift', 'the Chain Lift', 'the Hoist'],
  hall: ['the Pillared Hall', 'the Hall of Columns', 'the Echoing Hall', 'the Long Hall'],
  chasm: ['the Long Bridge', 'the Narrow Bridge', 'the Chasm'],
  fissure: ['the Cleft', 'the Narrows', 'the Split Rock'],
  grotto: ['the Still Pool', 'the Dripping Grotto', 'the Black Water'],
  collapse: ['the Fallen Hall', 'the Broken Hall', 'the Rubble Deep'],
  abyss: ['the Crossing', 'the Great Chasm', 'the Hanging Bridges', 'the Deep Crossing'],
  cavern: ['the Glimmering Hollow', 'the Fungal Deep', 'the Great Cavern', 'the Starlit Vault', 'the Drowned Garden', 'the Glowing Deep'],
  landing: ['the Guardroom', 'the Shrine of Steps', 'the Cistern', 'the Watch Post', 'the Resting Hall'],
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** A number drawn between a range's least and most. */
const span = (rng: Rng, [lo, hi]: readonly [number, number]) => rng.range(lo, hi);
export const emptyPlan = (): DeepsPlan => ({ pts: [], floor: [], walk: [], wide: [], roof: [], shift: [], drop: [], open: [], pieces: [], posts: [], shafts: [], halls: [], lifts: [], pools: [], torches: [], dens: [], chests: [], lines: [], doors: [] });

/** What lays the line: where it now is and which way it goes, how high its floor is; a metre at a time into its plan. */
class Turtle {
  constructor(public x: number, public z: number, public heading: number, public y: number, readonly P: DeepsPlan = emptyPlan()) {}
  get s() { return this.P.pts.length; }
  put(walk: number, wide: number, roof: number, o: { drop?: number; open?: boolean; shift?: number; floor?: number } = {}) {
    const P = this.P;
    P.pts.push([this.x, this.z]); P.floor.push(o.floor ?? this.y); P.walk.push(walk); P.wide.push(wide); P.roof.push(roof);
    P.shift.push(o.shift ?? 0); P.drop.push(o.drop ?? 0); P.open.push(o.open ?? false);
  }
  step(turn: number, long = 1) { this.heading += turn; this.x += Math.cos(this.heading) * long; this.z += Math.sin(this.heading) * long; }
  /** A point `d` metres to the side of the line's `k`th metre (`side` 1, its left; -1, its right). */
  beside(k: number, d: number, side: number): [number, number] {
    const P = this.P, [px, pz] = P.pts[k], [qx, qz] = P.pts[Math.min(k + 1, P.pts.length - 1)], h = k + 1 < P.pts.length && (qx !== px || qz !== pz) ? Math.atan2(qz - pz, qx - px) : this.heading;
    return [px - Math.sin(h) * d * side, pz + Math.cos(h) * d * side];
  }
  piece(kind: PieceKind, name: string, s0: number) { this.P.pieces.push({ kind, name, s0, s1: this.s }); }
}

/** A way down from where the turtle is to `to`, of `kind`: its stretch of line, and what it stands in and is lit by. */
function descend(T: Turtle, kind: Descent, to: number, rng: Rng) {
  const P = T.P, s0 = T.s, fall = T.y - to, from = T.y, name = rng.pick(NAMES[kind]), side = rng.chance(0.5) ? 1 : -1;
  if (kind === 'spiral') {
    const r = span(rng, SPIRAL.r), per = span(rng, SPIRAL.perTurn), turns = Math.max(0.75, fall / per), long = Math.round(turns * 2 * Math.PI * r);
    const cx = T.x - Math.sin(T.heading) * r * side, cz = T.z + Math.cos(T.heading) * r * side;
    for (let i = 0; i < long; i++) { T.put(SPIRAL.walk, SPIRAL.walk + 0.6, 4, { open: true, floor: from - (fall * i) / long }); T.step(side / r); }
    P.shafts.push({ x: cx, z: cz, r: r + SPIRAL.walk + 1.2, y0: to - 1, y1: from + 6, s0, s1: T.s });
    // (A torch on the shaft's wall every quarter turn, beside the stair: the wall away from the shaft's middle.)
    for (let k = s0 + Math.round(r); k < T.s; k += Math.round((Math.PI / 2) * r)) { const [px, pz] = T.beside(k, SPIRAL.walk + 1.1, -side); P.torches.push({ x: px, y: P.floor[k] + 2.2, z: pz, kind: 'wall' }); }
  } else if (kind === 'square') {
    // Round a square well, a flight along each wall and a landing in each corner, turned about on there.
    const S = span(rng, SQUARE.side), run = Math.round(S - 2 * (SQUARE.walk + 0.8) - 2), flights = Math.max(2, Math.ceil(fall / (run * SQUARE.grade))), per = fall / flights;
    const h0 = T.heading, cx = T.x + Math.cos(h0) * (run / 2 + 1) - Math.sin(h0) * side * (run / 2 + 1), cz = T.z + Math.sin(h0) * (run / 2 + 1) + Math.cos(h0) * side * (run / 2 + 1);
    let y = from;
    for (let f = 0; f < flights; f++) {
      for (let i = 0; i < run; i++) { T.put(SQUARE.walk, SQUARE.walk + 0.6, 4, { open: true, floor: y - (per * i) / run }); T.step(0); }
      y -= per;
      // (The landing: flat, turned a quarter round in a couple of metres.)
      for (let i = 0; i < 2; i++) { T.put(SQUARE.walk + 0.4, SQUARE.walk + 1, 4, { open: true, floor: y }); T.step((side * Math.PI) / 4); }
      if (f % 2 === 0) { const [px, pz] = T.beside(T.s - 1, SQUARE.walk + 1, -side); P.torches.push({ x: px, y: y + 2.2, z: pz, kind: 'wall' }); }
    }
    P.shafts.push({ x: cx, z: cz, r: S / 2, y0: to - 1, y1: from + 6, s0, s1: T.s, square: { turn: h0 } });
  } else if (kind === 'switchback') {
    // Ramps down a tall chamber's wall, to and fro, each leg falling as far and a little further out from the wall than the last; at
    // each end a landing turned about on.
    const leg = Math.round(span(rng, SWITCHBACK.leg)), per = span(rng, SWITCHBACK.fall), legs = Math.max(2, Math.ceil(fall / per));
    const ax = T.x, az = T.z, h0 = T.heading, R = SWITCHBACK.apart / 2, turn = Math.round(Math.PI * R), total = legs * leg + (legs - 1) * turn;
    let done = 0;
    for (let l = 0; l < legs; l++) {
      for (let i = 0; i < leg; i++, done++) { T.put(SWITCHBACK.walk, SWITCHBACK.walk + 0.6, 4, { open: true, floor: from - (fall * done) / total }); T.step(0); }
      if (l === legs - 1) break;
      const way = l % 2 ? -side : side;
      for (let i = 0; i < turn; i++, done++) { T.put(SWITCHBACK.walk + 0.6, SWITCHBACK.walk + 1, 4, { open: true, floor: from - (fall * done) / total }); T.step((way * Math.PI) / turn); }
    }
    const reach = ((legs - 1) * SWITCHBACK.apart) / 2, mx = -Math.sin(h0) * side * reach, mz = Math.cos(h0) * side * reach;
    P.halls.push({ axis: [[ax - Math.cos(h0) * 3 + mx, az - Math.sin(h0) * 3 + mz], [ax + Math.cos(h0) * (leg + 3) + mx, az + Math.sin(h0) * (leg + 3) + mz]], wide: reach + 4, y0: to - 1, y1: from + 7, s0, s1: T.s });
    for (let l = 0; l < legs; l += 2) { const k = s0 + l * (leg + turn) + Math.floor(leg / 2), [px, pz] = T.beside(Math.min(k, T.s - 1), SWITCHBACK.walk + 0.9, -side * (l % 2 ? -1 : 1)); P.torches.push({ x: px, y: P.floor[Math.min(k, T.s - 1)] + 2.2, z: pz, kind: 'wall' }); }
  } else if (kind === 'lift') {
    // A short way onto the platform; its place at the well's top, and the same place at its foot, one metre of the line to the next;
    // and out from there the way it came in.
    for (let i = 0; i < 4; i++) { T.put(LIFT.walk, 2.4, 3.8, { floor: from }); T.step(0); }
    const top = T.s;
    T.put(LIFT.well - 0.4, LIFT.well, 4.2, { open: true, floor: from });
    T.put(LIFT.well - 0.4, LIFT.well, 4.2, { open: true, floor: to });
    P.lifts.push({ x: T.x, z: T.z, y0: to, y1: from, top, foot: top + 1, turn: T.heading });
    P.shafts.push({ x: T.x, z: T.z, r: LIFT.well + 0.6, y0: to - 1, y1: from + 5, s0, s1: top + 2, square: { turn: T.heading } });
    for (const y of [from, to]) { const [px, pz] = T.beside(top, LIFT.well + 0.3, side); P.torches.push({ x: px, y: y + 2.2, z: pz, kind: 'wall' }); }
    T.step(0, 1);
    for (let i = 0; i < 4; i++) { T.put(LIFT.walk, 2.4, 3.8, { floor: to }); T.step(0); }
  } else {
    const m = kind === 'grand' ? GRAND : kind === 'scree' ? SCREE : LEDGE, grade = span(rng, m.grade), long = Math.max(12, Math.round(fall / grade));
    const walk = kind === 'ledge' ? LEDGE.walk : span(rng, (m as typeof GRAND).walk), wide = span(rng, m.wide), roof = span(rng, m.roof);
    const bend = kind === 'scree' ? rng.range(0.02, 0.05) : kind === 'ledge' ? rng.range(-0.012, 0.012) : 0, ph = rng.range(0, 6);
    for (let i = 0; i < long; i++) {
      const e = Math.min(1, i / 4, (long - 1 - i) / 4), y = from - (fall * i) / long;
      // (A ledge: the path along the cavern's wall, the cavern's middle out to the open side, its floor as deep as the way's foot and more.)
      if (kind === 'ledge') T.put(walk, lerp(2.4, wide, e), lerp(3.8, roof, e), { floor: y, shift: side * lerp(0, wide - walk - 1, e), drop: Math.max(0, y - (to - 3)) * e });
      else T.put(lerp(1.6, walk, e), lerp(2.4, wide, e), lerp(3.8, roof, e), { floor: y });
      T.step(kind === 'scree' ? Math.sin(i * 0.13 + ph) * bend : bend);
    }
    if (kind === 'grand') for (let k = s0 + 4; k < T.s - 2; k += 8) for (const sd of [-1, 1]) { const [px, pz] = T.beside(k, wide - 0.3, sd); P.torches.push({ x: px, y: P.floor[k] + 2.6, z: pz, kind: 'wall' }); }
    if (kind === 'scree') {
      const R = rng.fork('scree');
      for (let i = 0; i < Math.round(long / 3); i++) { const k = s0 + R.int(3, long - 3), sd = R.chance(0.5) ? 1 : -1, [px, pz] = T.beside(k, R.range(walk + 0.6, wide - 0.6), sd); P.posts.push({ x: px, z: pz, r: R.range(0.6, 1.6), y0: P.floor[k] - 0.3, y1: P.floor[k] + R.range(0.8, 2.2), kind: 'boulder' }); }
      for (let k = s0 + 8; k < T.s - 4; k += 18) { const [px, pz] = T.beside(k, wide - 0.2, k % 2 ? 1 : -1); P.torches.push({ x: px, y: P.floor[k] + 2.3, z: pz, kind: 'wall' }); }
    }
    if (kind === 'ledge') for (let k = s0 + 6; k < T.s - 4; k += 12) { const [px, pz] = T.beside(k, walk + 0.6, -side); P.torches.push({ x: px, y: P.floor[k] + 2.2, z: pz, kind: 'wall' }); }
  }
  T.y = to;
  T.piece(kind, name, s0);
}

/**
 * A long way down broken by rooms along it (asked: "long stairwell needs an interesting space or two maybe along it, side room or so"):
 * a fall of more than some twenty-seven metres laid in parts (each some eighteen), as like as the seed has them, a room off the way between each two (a
 * guardroom, a shrine, a cistern, a watch post), each with what the seed puts in it. A lift goes the whole way at once.
 */
function descendLong(T: Turtle, kind: Descent, to: number, rng: Rng, ground: (x: number, z: number) => number) {
  const parts = kind === 'lift' ? 1 : Math.max(1, Math.round((T.y - to) / 18));
  // (A way down that goes on straight, a great stair, scree, a ledge, set off, and turned a quarter at each landing, to the side where the
  // land stands high enough over all of the next of it; where none does, the rest of the way down one that keeps to one place, a stair
  // round a shaft, back and forth, a lift. Laid on and on the way it began, a hundred metres deep it had come out from under the
  // mountain, under a valley, and the deeps been laid deeper for it, and so longer, and further out.)
  const straight = (k: Descent) => k === 'grand' || k === 'scree' || k === 'ledge';
  const shape = (k: Descent) => (k === 'grand' ? { grade: 0.45, roof: 12 } : k === 'scree' ? { grade: 0.26, roof: 9 } : { grade: 0.19, roof: 14 });
  /** How far short of its cover the next part would come, set off turned by `turn`: the most, over all of it (none, or less than none, enough). */
  const short = (turn: number, fall: number) => {
    const { grade, roof } = shape(kind), far = fall / grade, h = T.heading + turn;
    let most = -Infinity;
    for (let d = 5; d <= far + 5; d += 5) most = Math.max(most, T.y - grade * Math.min(d, far) + roof + COVER - ground(T.x + Math.cos(h) * d, T.z + Math.sin(h) * d));
    return most;
  };
  const choose = (fall: number, turns: number[]) => {
    const by = turns.map((t) => ({ t, short: short(t, fall) })).sort((p, q) => p.short - q.short);
    // (Two sides as good as each other, either, as the seed has it.)
    const even = by.filter((b) => b.short < by[0].short + 2);
    return { turn: rng.pick(even).t, short: by[0].short };
  };
  for (let i = 0; i < parts; i++) {
    const fall = (T.y - to) / (parts - i);
    if (straight(kind)) {
      const q = 0.5 * Math.PI, c = choose(fall, i === 0 ? [0, -q, q] : [-q, q]);
      if (c.short > 0) kind = rng.pick(['spiral', 'square', 'switchback', 'lift'] as const);
      else if (c.turn && i === 0) {
        // (Set off another way than the door looks: a bend in the passage to it.)
        for (let j = 0; j < 8; j++) { T.put(1.6, 2.4, 3.8); T.step(c.turn / 8); }
      }
      if (i > 0) landing(T, rng.fork(`landing ${i - 1}`), straight(kind) ? c.turn : 0);
    } else if (i > 0) landing(T, rng.fork(`landing ${i - 1}`), 0);
    // (A lift goes all the way down at once.)
    if (kind === 'lift') { descend(T, kind, to, rng.fork(`part ${i}`)); break; }
    descend(T, kind, T.y - fall, rng.fork(`part ${i}`));
  }
}
/** A room on a way down, where it rests between two of its parts: on the way it goes, or turned through it by `turn`, a brazier in it, and as the seed has it, foes, a chest, a pool. */
function landing(T: Turtle, rng: Rng, turn = 0) {
  const P = T.P, name = rng.pick(NAMES.landing), long = Math.round(rng.range(10, 14)), walk = rng.range(3.5, 5), wide = walk + rng.range(1.5, 2.5), roof = rng.range(6, 9), s0 = T.s, y = T.y;
  for (let i = 0; i < long; i++) { const e = Math.min(1, i / 3, (long - 1 - i) / 3); T.put(lerp(1.6, walk, e), lerp(2.4, wide, e), lerp(3.8, roof, e)); T.step(i >= 2 && i < long - 2 ? turn / (long - 4) : 0); }
  T.piece('landing', name, s0);
  const mid = Math.floor((s0 + T.s) / 2), [bx, bz] = T.beside(mid, 0, 1);
  P.torches.push({ x: bx, y: y + 1.1, z: bz, kind: 'brazier' });
  for (const k of [s0 + 1, T.s - 2]) { const [px, pz] = T.beside(k, Math.min(P.wide[k], 2.4) - 0.2, k === s0 + 1 ? 1 : -1); P.torches.push({ x: px, y: y + 2.3, z: pz, kind: 'wall' }); }
  const side = rng.chance(0.5) ? 1 : -1;
  if (name === 'the Cistern') { const [px, pz] = T.beside(mid, walk + 0.8, side); P.pools.push({ x: px, z: pz, rx: rng.range(2.5, 3.5), rz: rng.range(1.5, 2.2), turn: T.heading, y: y - 0.4 }); }
  if (name === 'the Shrine of Steps') for (const sd of [-1, 1]) { const [px, pz] = T.beside(mid + 2, walk - 1, sd); P.posts.push({ x: px, z: pz, r: 0.7, y0: y - 0.3, y1: y + roof + 0.5, kind: 'pillar' }); }
  if (rng.chance(name === 'the Guardroom' ? 0.75 : 0.35)) P.dens.push({ x: bx, z: bz, s: mid, size: 1 + (rng.chance(0.4) ? 1 : 0) });
  if (rng.chance(name === 'the Guardroom' ? 0.6 : 0.3)) { const k = s0 + Math.round(long * 0.7), [px, pz] = T.beside(k, walk - 1, -side); P.chests.push({ x: px, z: pz, s: k, face: T.heading + (side > 0 ? Math.PI / 2 : -Math.PI / 2) }); }
}

/**
 * The deeps from door `a` to door `b`, from `seed`; `ground(x, z)`, the land's height over a point (the deeps keep under it by
 * `COVER`). Laid again deeper where the roof would come too near the land, and again from the seed's next fork where the line runs
 * into itself at the same depth: up to two dozen times, the one that comes nearest kept if none is clear.
 */
export function planDeeps(all: DeepsDoor[], ground: (x: number, z: number) => number, seed: string): DeepsPlan {
  const [a, b] = all, rng = new Rng(`deeps ${seed}`);
  let under = UNDER + rng.fork('depth').range(0, 8), best: DeepsPlan | null = null, fewest = Infinity;
  for (let tries = 0; tries < 24; tries++) {
    const plan = lay(a, b, rng.fork(`lay ${tries}`), Math.min(a.y, b.y) - under, ground);
    // (Only below the doors' own depth: about the doors, the deeps are as deep as the dungeons are, and the rock over them theirs; asked
    // of them too, the deeps were laid deeper and deeper for what no depth of theirs could mend, one lift five hundred metres long.)
    // (Nor a shaft's top or a lift's head where it is at the doors, for laying the rest deeper cannot lower it: asked so, the deeps had
    // gone down a few metres more on every try for a lift's head that stayed where it was, and been laid four hundred metres down.)
    let worst = 0;
    const doors = Math.min(a.y, b.y) - 3;
    plan.pts.forEach(([x, z], k) => { const top = plan.floor[k] + plan.roof[k]; if (plan.floor[k] < doors && top < doors) worst = Math.max(worst, top + COVER - ground(x, z)); });
    // (A great chasm's roof too, all round it.)
    for (const sh of plan.shafts) if (sh.abyss || sh.cavern) for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI * 2, r = i === 8 ? 0 : sh.r; worst = Math.max(worst, sh.y1 + COVER - ground(sh.x + Math.cos(a) * r, sh.z + Math.sin(a) * r)); }
    if (worst > 0 && under < UNDER + 90) { under = Math.min(UNDER + 90, under + worst + 2); continue; }
    const crossed = clashes(plan);
    if (crossed < fewest) { fewest = crossed; best = plan; }
    if (!crossed) break;
  }
  const plan = best ?? lay(a, b, rng.fork('lay last'), Math.min(a.y, b.y) - under, ground);
  plan.lines = [{ s0: 0, s1: plan.pts.length, from: -1 }];
  plan.seed = seed;
  plan.doors = [{ s: 0, out: -1 }, { s: plan.pts.length - 1, out: 1 }];
  // (Each door past the first two: a way of its own down from it, joined into the way through where it comes nearest.)
  all.slice(2).forEach((d, i) => addDoorWay(plan, d, rng.fork(`door ${i + 2}`), ground));
  addCrossings(plan, rng.fork('crossings'), ground);
  addSides(plan, rng.fork('sides'), ground);
  return plan;
}

/**
 * Over or under the way across each great chasm, another way across it, square to it (asked: "narrow bridges over a chasm crossing each
 * other"): out of the way through's wall some way before the chasm or after it, round and up or down to the chasm's side, straight across
 * its middle on a bridge of its own, and on to a room beyond, a dead end; as the seed has it, and only where it keeps clear.
 */
function addCrossings(P: DeepsPlan, rng: Rng, ground: (x: number, z: number) => number) {
  const kindAt = new Array<PieceKind>(P.pts.length).fill('way');
  for (const q of P.pieces) for (let k = q.s0; k < q.s1; k++) kindAt[k] = q.kind;
  const lifted = new Set(P.lifts.flatMap((l) => [l.top, l.foot])), named = new Set(P.pieces.map((q) => q.name));
  for (const sh of P.shafts.filter((q) => q.abyss && !q.twice)) {
    const R0 = rng.fork(`abyss ${sh.s0}`);
    if (!R0.chance(ABYSS.chance)) continue;
    const [ax, az] = P.pts[sh.s0], [bx, bz] = P.pts[sh.s1 - 1], h = Math.atan2(bz - az, bx - ax), yWay = P.floor[sh.s0];
    const near: number[] = [];
    for (let d = 14; d < 70; d++) for (const k of [sh.s0 - d, sh.s1 - 1 + d]) if (k > 0 && k < P.lines[0].s1 && levelAt(P, k, kindAt, lifted) && !P.lines.some((l) => l.from >= 0 && Math.abs(l.from - k) < SIDE.apart)) near.push(k);
    for (let t = 0; t < 12 && t < near.length; t++) {
      const R = R0.fork(`try ${t}`), j = near[t * 2 % Math.max(1, near.length)], side = R.chance(0.5) ? 1 : -1, dy = (R.chance(0.5) ? 1 : -1) * span(R, ABYSS.cross), yb = yWay + dy;
      if (yb - 3 < sh.y0 || yb + 4 > sh.y1) continue;
      // (Its side of the chasm, and the point a few metres out from it the way comes to, to go in square.)
      const nx = -Math.sin(h) * side, nz = Math.cos(h) * side, A: [number, number] = [sh.x + nx * (sh.r + 6), sh.z + nz * (sh.r + 6)];
      const [px, pz] = P.pts[j - 1], [qx, qz] = P.pts[j + 1], jh = Math.atan2(qz - pz, qx - px), out = Math.sign(Math.cos(jh) * (A[1] - P.pts[j][1]) - Math.sin(jh) * (A[0] - P.pts[j][0])) || 1;
      const T = new Turtle(P.pts[j][0], P.pts[j][1], jh + (out * Math.PI) / 2, P.floor[j]), m = sidePassage(R, P, j), leave = Math.ceil(P.wide[j]) + 3;
      for (let i = 0; i < leave; i++) { T.put(m.walk, m.wide, m.roof); T.step(0); }
      const x0 = T.x, z0 = T.z, h0 = T.heading, y0 = T.y, dist = Math.hypot(A[0] - x0, A[1] - z0), n = Math.max(10, Math.round(dist * 1.3)), k0 = dist * 1.2, inH = Math.atan2(-nz, -nx);
      if (Math.abs(yb - y0) / n > 0.22) continue;
      for (let i = 0; i < n; i++) {
        const u = i / n, h00 = 2 * u ** 3 - 3 * u ** 2 + 1, h10 = u ** 3 - 2 * u ** 2 + u, h01 = -2 * u ** 3 + 3 * u ** 2, h11 = u ** 3 - u ** 2;
        T.x = h00 * x0 + h10 * k0 * Math.cos(h0) + h01 * A[0] + h11 * k0 * Math.cos(inH);
        T.z = h00 * z0 + h10 * k0 * Math.sin(h0) + h01 * A[1] + h11 * k0 * Math.sin(inH);
        T.y = lerp(y0, yb, Math.min(1, u * 1.15));
        T.put(m.walk, m.wide, m.roof);
      }
      T.piece('way', '', 0);
      lightPassage(T, 0, T.s);
      // Straight across its middle, the bridge where it is over the drop, and on into the rock past its far wall.
      T.x = A[0]; T.z = A[1]; T.y = yb; T.heading = inH;
      const s0 = T.s, across = Math.round(2 * (sh.r + 6) + 4), bw = span(R, PIECES.abyss.walk), bwide = span(R, PIECES.abyss.wide);
      for (let i = 0; i < across; i++) {
        const inside = Math.hypot(T.x - sh.x, T.z - sh.z) < sh.r - 0.8;
        T.put(inside ? bw : m.walk, inside ? bwide : m.wide, inside ? 3.2 : m.roof, { open: inside, drop: inside ? yb - sh.y0 : 0 });
        T.step(0);
      }
      T.piece('abyss', dy > 0 ? 'the High Bridge' : 'the Low Bridge', s0);
      sideRoom(T, R.fork('room'), named, m);
      const Q = T.P;
      if (!clearOf(P, Q, j, ground, undefined, Infinity, sh.s0)) continue;
      joinSide(P, Q, j);
      for (const q of Q.pieces) if (q.name) named.add(q.name);
      break;
    }
  }
}

/** Where a side way may leave the way through: a level, walled passage or chamber, no stair, bridge, ledge, cleft, lift or shaft about it. */
function levelAt(P: DeepsPlan, k: number, kindAt: PieceKind[], lifted: Set<number>): boolean {
  const l = P.lines.find((q) => k >= q.s0 && k < q.s1) ?? { s0: 0, s1: P.pts.length };
  if (k < l.s0 + 16 || k > l.s1 - 17 || P.open[k] || P.drop[k] >= 0.5 || !['way', 'landing', 'grotto', 'hall', 'collapse'].includes(kindAt[k])) return false;
  for (let d = -3; d <= 3; d++) if (lifted.has(k + d) || P.open[k + d] || Math.abs(P.floor[k + d] - P.floor[k]) > 0.25) return false;
  return intoSpace(P, P.pts[k][0], P.pts[k][1], 3) <= 0;
}

/**
 * The way to another dungeon's door (`d`): laid down from the door as the way up to the second door is, and from a level metre of the
 * way through near where it comes down, out of that one's wall and round to its foot; tried a few times, a different metre or way down
 * each; none, if none keeps clear. Its door the last of its metres.
 */
function addDoorWay(P: DeepsPlan, d: DeepsDoor, rng: Rng, ground: (x: number, z: number) => number): boolean {
  const kindAt = new Array<PieceKind>(P.pts.length).fill('way');
  for (const q of P.pieces) for (let k = q.s0; k < q.s1; k++) kindAt[k] = q.kind;
  const lifted = new Set(P.lifts.flatMap((l) => [l.top, l.foot]));
  const near: number[] = [];
  // (Off the way through, or off the way to another door; not where another way already leaves: they would leave through one another.)
  for (const line of P.lines) for (let k = line.s0; k < line.s1; k++) if (levelAt(P, k, kindAt, lifted) && !P.lines.some((l) => l.from >= 0 && Math.abs(l.from - k) < SIDE.apart)) near.push(k);
  near.sort((p, q) => Math.hypot(P.pts[p][0] - d.x, P.pts[p][1] - d.z) - Math.hypot(P.pts[q][0] - d.x, P.pts[q][1] - d.z));
  const descents: Descent[] = ['spiral', 'square', 'switchback', 'grand', 'scree', 'ledge', 'lift'];
  // (The metres nearest the door first, every other one, a way down of the seed's choosing from each.)
  for (let t = 0; t < 16 && 2 * t < near.length; t++) {
    const R = rng.fork(`try ${t}`), j = near[2 * t];
    // Its way down from the door, to about the depth of the way through where it joins.
    const inH = Math.atan2(-d.dz, -d.dx), U = new Turtle(d.x - 6 * Math.cos(inH), d.z - 6 * Math.sin(inH), inH + Math.PI, d.y);
    descendLong(U, R.pick(descents), P.floor[j], R.fork('down'), ground);
    const footX = U.x, footZ = U.z, footH = U.heading + Math.PI;
    // Out of the way through's wall on the side the foot is, and round to the foot.
    const [ax, az] = P.pts[j - 1], [bx, bz] = P.pts[j + 1], mh = Math.atan2(bz - az, bx - ax), side = Math.sign((bx - ax) * (footZ - P.pts[j][1]) - (bz - az) * (footX - P.pts[j][0])) || 1;
    const T = new Turtle(P.pts[j][0], P.pts[j][1], mh + (side * Math.PI) / 2, P.floor[j]), m = sidePassage(R, P, j), leave = Math.ceil(P.wide[j]) + 3;
    for (let i = 0; i < leave; i++) { T.put(m.walk, m.wide, m.roof); T.step(0); }
    const x0 = T.x, z0 = T.z, h0 = T.heading, y0 = T.y, yF = U.y, dist = Math.hypot(footX - x0, footZ - z0), n = Math.max(8, Math.round(dist * 1.3)), k0 = dist * 1.2;
    for (let i = 0; i < n; i++) {
      const u = i / n, h00 = 2 * u ** 3 - 3 * u ** 2 + 1, h10 = u ** 3 - 2 * u ** 2 + u, h01 = -2 * u ** 3 + 3 * u ** 2, h11 = u ** 3 - u ** 2;
      T.x = h00 * x0 + h10 * k0 * Math.cos(h0) + h01 * footX + h11 * k0 * Math.cos(footH);
      T.z = h00 * z0 + h10 * k0 * Math.sin(h0) + h01 * footZ + h11 * k0 * Math.sin(footH);
      T.y = lerp(y0, yF, u);
      T.put(m.walk, m.wide, m.roof);
    }
    T.piece('way', '', 0);
    lightPassage(T, 0, T.s);
    appendTurned(T.P, U.P);
    doorPassage(T, d);
    const Q = T.P;
    if (!clearOf(P, Q, j, ground, undefined, d.y - 3)) continue;
    joinSide(P, Q, j);
    P.doors.push({ s: P.pts.length - 1, out: 1 });
    return true;
  }
  return false;
}

/**
 * A way laid from a door down (`Q`) joined on to the end of `P` turned about: its metres from its foot to the door, its sides changed
 * over (its left is now its right), and all in it with them; its stretches named as going up.
 */
function appendTurned(P: DeepsPlan, Q: DeepsPlan) {
  const sUp = P.pts.length, N = Q.pts.length, back = (s: number) => sUp + (N - 1 - s);
  for (let i = N - 1; i >= 0; i--) {
    P.pts.push(Q.pts[i]); P.floor.push(Q.floor[i]); P.walk.push(Q.walk[i]); P.wide.push(Q.wide[i]); P.roof.push(Q.roof[i]);
    P.shift.push(-Q.shift[i]); P.drop.push(Q.drop[i]); P.open.push(Q.open[i]);
  }
  for (const q of Q.pieces) P.pieces.push({ ...q, up: true, s0: back(q.s1 - 1), s1: back(q.s0) + 1 });
  for (const sh of Q.shafts) P.shafts.push({ ...sh, s0: back(sh.s1 - 1), s1: back(sh.s0) + 1 });
  for (const h of Q.halls) P.halls.push({ ...h, s0: back(h.s1 - 1), s1: back(h.s0) + 1 });
  for (const l of Q.lifts) P.lifts.push({ ...l, top: back(l.top), foot: back(l.foot), turn: l.turn + Math.PI });
  P.posts.push(...Q.posts); P.torches.push(...Q.torches); P.pools.push(...Q.pools);
  P.dens.push(...Q.dens.map((d) => ({ ...d, s: back(d.s) }))); P.chests.push(...Q.chests.map((c) => ({ ...c, s: back(c.s) })));
}

/** Torches along a long passage (`s0` to `s1` of the turtle's plan), every sixteen metres, on either wall in turn: no way left dark for long. */
function lightPassage(T: Turtle, s0: number, s1: number) {
  const P = T.P;
  for (let k = s0 + 8, n = 0; k < s1 - 4; k += 16, n++) { const [px, pz] = T.beside(k, Math.min(P.wide[k], 2.6) - 0.2, n % 2 ? 1 : -1); P.torches.push({ x: px, y: P.floor[k] + 2.3, z: pz, kind: 'wall' }); }
}

/** The last six metres to a door, from the passage's measures to the dungeon corridor's, as the first eight out of the first door are. */
function doorPassage(T: Turtle, d: DeepsDoor) {
  const inH = Math.atan2(-d.dz, -d.dx), s0 = T.s;
  for (let i = 0; i <= 6; i++) { const e = i / 6; T.x = lerp(d.x - 6 * Math.cos(inH), d.x, e); T.z = lerp(d.z - 6 * Math.sin(inH), d.z, e); T.y = d.y; T.put(lerp(1.6, 1.2, e), lerp(2.4, DOOR.half, e), lerp(3.8, DOOR.roof, e)); }
  T.piece('way', '', s0);
}

/**
 * Side ways off the way through, as many as fit: each out of the wall of a level passage or chamber, a passage and a room at its end,
 * sometimes a second beyond; kept under the land, out of the shafts and the tall chambers, and clear of every other way, as the way
 * through keeps clear of itself.
 */
function addSides(P: DeepsPlan, rng: Rng, ground: (x: number, z: number) => number) {
  if (!P.lines.length) P.lines = [{ s0: 0, s1: P.pts.length, from: -1 }];
  const N = P.lines[0].s1, kindAt = new Array<PieceKind>(P.pts.length).fill('way');
  for (const q of P.pieces) for (let k = q.s0; k < q.s1; k++) kindAt[k] = q.kind;
  const lifted = new Set(P.lifts.flatMap((l) => [l.top, l.foot]));
  // (Out of a wall where the way is level and walled: a passage, a resting room, a grotto, a hall, a fallen hall; not a stair, a bridge,
  // a ledge, a narrow cleft, nor within a shaft; and not where a way to another door leaves.)
  const fit = (k: number) => levelAt(P, k, kindAt, lifted) && !P.lines.some((l) => l.from >= 0 && Math.abs(l.from - k) < SIDE.apart);
  // (The names the crossings' rooms already have, kept to them: no two rooms of the deeps called the same.)
  const from: number[] = [], named = new Set(P.pieces.map((q) => q.name).filter((n) => n)), taken = (k: number) => from.some((f) => Math.abs(f - k) < SIDE.apart);
  const join = (Q: DeepsPlan, k: number, to?: number) => {
    joinSide(P, Q, k, to);
    from.push(k);
    if (to !== undefined) from.push(to);
    for (const q of Q.pieces) if (q.name) named.add(q.name);
  };
  // Ways round, first, as they need the most room: out of one wall of the way through and back into it further on, the same side, a
  // room on the way; either way leads on, the one longer.
  for (const chance of SIDE.round) {
    if (!rng.chance(chance)) continue;
    for (let tries = 0; tries < 40; tries++) {
      const k = rng.int(16, N - 17), to = k + rng.int(SIDE.roundGap[0], SIDE.roundGap[1]);
      if (to > N - 17 || !fit(k) || !fit(to) || taken(k) || taken(to)) continue;
      const Q = wayRound(P, k, to, rng.chance(0.5) ? 1 : -1, rng.fork(`round ${k}`), named);
      if (!Q || !clearOf(P, Q, k, ground, to)) continue;
      join(Q, k, to);
      break;
    }
  }
  // Then ways to a dead end: some out of the wall square, some at a slant as a fork in the way, so that which is the way on is not seen
  // at a glance; and some of those parting again, to a room of their own.
  const want = rng.int(SIDE.count[0], SIDE.count[1] + (N > 400 ? 1 : 0));
  for (let tries = 0, made = 0; tries < 80 && made < want; tries++) {
    const k = rng.int(16, N - 17);
    if (!fit(k) || taken(k)) continue;
    const Q = sideWay(P, k, rng.chance(0.5) ? 1 : -1, rng.fork(`side ${k}`), named);
    if (!clearOf(P, Q, k, ground)) continue;
    const line = P.lines.length;
    join(Q, k);
    made++;
    if (!rng.chance(SIDE.branch)) continue;
    // (Off its passage, before its room, a way of its own.)
    const L = P.lines[line], room = P.pieces.find((q) => q.s0 >= L.s0 && q.s1 <= L.s1 && q.kind === 'landing');
    const lo = L.s0 + Math.ceil(P.wide[k]) + 4, hi = (room?.s0 ?? L.s1) - 3;
    for (let t = 0; t < 8 && hi > lo; t++) {
      const j = rng.int(lo, hi);
      if (Math.abs(P.floor[j + 1] - P.floor[j - 1]) > 0.3) continue;
      const Q2 = sideWay(P, j, rng.chance(0.5) ? 1 : -1, rng.fork(`branch ${j}`), named);
      if (!clearOf(P, Q2, j, ground)) continue;
      join(Q2, j);
      break;
    }
  }
  clearOfPosts(P);
}

/** A side way's passage measures: as the way through's own passages are, so that a doorway does not say which is which; lower than the way it leaves. */
const sidePassage = (rng: Rng, P: DeepsPlan, k: number) => ({ walk: span(rng, PIECES.way.walk), wide: span(rng, PIECES.way.wide), roof: Math.min(span(rng, PIECES.way.roof), P.roof[k] - 0.4) });

/**
 * A side way laid out of the `k`th metre (of the way through, or of another side way) to its `side` (1, its left): its passage from the
 * middle of that one, out square or at a slant ahead as a fork, and its rooms.
 */
function sideWay(P: DeepsPlan, k: number, side: number, rng: Rng, named: Set<string>): DeepsPlan {
  const [ax, az] = P.pts[k - 1], [bx, bz] = P.pts[k + 1], fork = rng.chance(SIDE.fork);
  const h = Math.atan2(bz - az, bx - ax) + side * (fork ? rng.range(0.55, 0.9) : Math.PI / 2 + rng.range(-0.3, 0.3));
  const T = new Turtle(P.pts[k][0], P.pts[k][1], h, P.floor[k]), m = sidePassage(rng, P, k);
  const passage = (long: number, turn: number, slope: number, leave: number) => {
    const s0 = T.s;
    for (let i = 0; i < long; i++) {
      T.put(m.walk, m.wide, m.roof);
      T.step(i > leave ? turn : 0);
      // (Level out of the wall, then down or up a little, as the seed has it.)
      if (i > leave + 1) T.y += slope;
    }
    T.piece('way', '', s0);
  };
  // (Through the breadth of the way it leaves, further at a slant, and on.)
  const leave = Math.ceil(P.wide[k] / (fork ? 0.6 : 1)) + 1;
  passage(leave + Math.round(span(rng, SIDE.passage)), rng.range(-0.05, 0.05), rng.chance(0.5) ? rng.range(-0.12, 0.08) : 0, leave);
  sideRoom(T, rng.fork('room'), named, m);
  if (rng.chance(SIDE.more)) {
    passage(Math.round(rng.range(5, 9)), (rng.chance(0.5) ? 1 : -1) * rng.range(0.09, 0.16), rng.chance(0.4) ? rng.range(-0.1, 0.1) : 0, 0);
    sideRoom(T, rng.fork('room beyond'), named, m);
  }
  return T.P;
}

/**
 * A way round, out of the way through's `k`th metre to its `side` and back into its `to`th, the same side: out square, round in a curve
 * clear of the way through, a room on the way, and in square again; level where it leaves and comes back, between them rising or falling
 * as the way through does between those metres. None, if it would be steeper than a ramp.
 */
function wayRound(P: DeepsPlan, k: number, to: number, side: number, rng: Rng, named: Set<string>): DeepsPlan | null {
  const normal = (j: number): [number, number] => { const [ax, az] = P.pts[j - 1], [bx, bz] = P.pts[j + 1], l = Math.hypot(bx - ax, bz - az) || 1; return [-(bz - az) / l * side, (bx - ax) / l * side]; };
  const [n0x, n0z] = normal(k), [n1x, n1z] = normal(to), out0 = P.wide[k] + 7, out1 = P.wide[to] + 7;
  const A: [number, number] = [P.pts[k][0] + n0x * out0, P.pts[k][1] + n0z * out0], B: [number, number] = [P.pts[to][0] + n1x * out1, P.pts[to][1] + n1z * out1];
  // (The curve between: leaving A outward and coming to B inward, as a Hermite curve does, its tangents as long as the way between.)
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]) * 1.3, pts: [number, number][] = [];
  for (let i = 0; i <= out0; i++) pts.push([P.pts[k][0] + n0x * i, P.pts[k][1] + n0z * i]);
  let last = A, run = 0;
  for (let i = 1; i <= 400; i++) {
    const t = i / 400, h00 = 2 * t ** 3 - 3 * t ** 2 + 1, h10 = t ** 3 - 2 * t ** 2 + t, h01 = -2 * t ** 3 + 3 * t ** 2, h11 = t ** 3 - t ** 2;
    const p: [number, number] = [h00 * A[0] + h10 * L * n0x + h01 * B[0] - h11 * L * n1x, h00 * A[1] + h10 * L * n0z + h01 * B[1] - h11 * L * n1z];
    run += Math.hypot(p[0] - last[0], p[1] - last[1]); last = p;
    if (run >= 1) { pts.push(p); run -= 1; }
  }
  for (let i = Math.floor(out1); i >= 0; i--) pts.push([P.pts[to][0] + n1x * i, P.pts[to][1] + n1z * i]);
  const n = pts.length, y0 = P.floor[k], y1 = P.floor[to], level = Math.ceil(out0) + 2, levelEnd = Math.ceil(out1) + 2;
  if (Math.abs(y1 - y0) / Math.max(1, n - level - levelEnd) > 0.2) return null;
  const T = new Turtle(pts[0][0], pts[0][1], 0, y0), m = sidePassage(rng, P, k), mid = Math.floor(n / 2), half = Math.round(rng.range(5, 7));
  const free = SIDE_NAMES.filter((q) => !named.has(q)), name = rng.pick(free.length ? free : SIDE_NAMES), roomWalk = span(rng, SIDE.roomWalk), roomRoof = span(rng, SIDE.roomRoof);
  for (let i = 0; i < n; i++) {
    const e = Math.max(0, 1 - Math.max(0, Math.abs(i - mid) - half + 2.5) / 2.5), y = i < level ? y0 : i >= n - levelEnd ? y1 : lerp(y0, y1, (i - level) / Math.max(1, n - level - levelEnd));
    T.x = pts[i][0]; T.z = pts[i][1]; T.y = y;
    if (i + 1 < n) T.heading = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]);
    T.put(lerp(m.walk, roomWalk, e), lerp(m.wide, roomWalk + 1.6, e), lerp(m.roof, roomRoof, e));
  }
  T.piece('way', '', 0);
  // (The room on the way round: named, a brazier and torches, and what its name has in it; the way to it and from it lit.)
  const Q = T.P, r0 = mid - half, r1 = mid + half;
  lightPassage(T, 0, r0); lightPassage(T, r1, n);
  Q.pieces = [{ kind: 'way', name: '', s0: 0, s1: r0 }, { kind: 'landing', name, s0: r0, s1: r1 }, { kind: 'way', name: '', s0: r1, s1: n }];
  const [bx, bz] = T.beside(mid, 0, 1);
  Q.torches.push({ x: bx, y: Q.floor[mid] + 1.1, z: bz, kind: 'brazier' });
  for (const [at, sd] of [[r0 + 1, 1], [r1 - 2, -1]] as const) { const [px, pz] = T.beside(at, Math.min(Q.wide[at], 2.4) - 0.2, sd); Q.torches.push({ x: px, y: Q.floor[at] + 2.3, z: pz, kind: 'wall' }); }
  if (rng.chance(/Barracks|Ossuary|Bone/.test(name) ? 0.85 : 0.45)) Q.dens.push({ x: bx, z: bz, s: mid, size: 2 });
  if (rng.chance(0.35)) { const c = mid + 2, [px, pz] = T.beside(c, Math.max(0.6, Q.walk[c] - 0.9), 1); Q.chests.push({ x: px, z: pz, s: c, face: T.heading - Math.PI / 2 }); }
  return Q;
}

/**
 * A room at a side way's end, or on along it: broadening out of the passage, a brazier in its middle and torches by its door; and, as
 * its name has it, a chest more often in a storeroom, foes waiting more often in barracks and bone pits, pillars in a chapel, a pool
 * in a wellhouse. A chest is more often found off the way than on it: what is worth the going.
 */
function sideRoom(T: Turtle, rng: Rng, named: Set<string>, m: { walk: number; wide: number; roof: number }) {
  // (No two rooms of the deeps called the same; the first of them its own.)
  const free = SIDE_NAMES.filter((n) => !named.has(n) && !T.P.pieces.some((q) => q.name === n));
  const P = T.P, name = rng.pick(free.length ? free : SIDE_NAMES), long = Math.round(span(rng, SIDE.room)), walk = span(rng, SIDE.roomWalk), wide = walk + rng.range(1.2, 2), roof = span(rng, SIDE.roomRoof), s0 = T.s, y = T.y;
  for (let i = 0; i < long; i++) {
    // (Opening out over its first metres, and a little narrower again at its far wall.)
    const e = Math.min(1, i / 2.5), f = Math.min(1, 0.7 + 0.3 * ((long - 1 - i) / 2));
    T.put(lerp(m.walk, walk, e) * f, lerp(m.wide, wide, e) * f, lerp(m.roof, roof, e));
    T.step(0);
  }
  T.piece('landing', name, s0);
  const mid = Math.floor((s0 + T.s) / 2), [bx, bz] = T.beside(mid, 0, 1), side = rng.chance(0.5) ? 1 : -1;
  P.torches.push({ x: bx, y: y + 1.1, z: bz, kind: 'brazier' });
  for (const sd of [1, -1]) { const [px, pz] = T.beside(s0 + 2, Math.min(P.wide[s0 + 2], 2.4) - 0.2, sd); P.torches.push({ x: px, y: y + 2.3, z: pz, kind: 'wall' }); }
  const hoard = /Armoury|Storeroom|Counting|Vault|Larder|Treasury|Cellar|Alchemist/.test(name), host = /Barracks|Ossuary|Bone|Spider|Tomb|Guard/.test(name);
  if (/Chapel/.test(name)) for (const sd of [-1, 1]) for (const at of [0.35, 0.7]) { const [px, pz] = T.beside(s0 + Math.round(long * at), walk - 0.8, sd); P.posts.push({ x: px, z: pz, r: 0.5, y0: y - 0.3, y1: y + roof + 0.5, kind: 'pillar' }); }
  if (/Wellhouse/.test(name)) { const [px, pz] = T.beside(mid, walk * 0.5, side); P.pools.push({ x: px, z: pz, rx: 1.6, rz: 1.2, turn: T.heading, y: y - 0.4 }); }
  if (rng.chance(hoard ? 0.9 : 0.55)) { const k = T.s - 2, [px, pz] = T.beside(k, Math.max(0.6, P.walk[k] - 0.9), -side); P.chests.push({ x: px, z: pz, s: k, face: T.heading + (side > 0 ? Math.PI / 2 : -Math.PI / 2) }); }
  if (rng.chance(host ? 0.85 : 0.35)) P.dens.push({ x: bx, z: bz, s: mid, size: host ? 2 : 1 });
}

/**
 * Whether a side way (`Q`, laid from the way through's `k`th metre) keeps clear: under the land by the rock the deeps keep over them, out
 * of the shafts and the tall chambers, and away from every other way at about its height; its first metres, within and by the wall of
 * the way it leaves, excused that way's own metres about where it leaves.
 */
function clearOf(P: DeepsPlan, Q: DeepsPlan, k: number, ground: (x: number, z: number) => number, to?: number, coverBelow = Infinity, through?: number): boolean {
  // (Its first metres excused the metres it leaves from, a slanting fork's for longer; a way round's last, those it comes back into.)
  const leave = Math.ceil(P.wide[k] / 0.6) + 5, back = to === undefined ? -1 : Q.pts.length - Math.ceil(P.wide[to]) - 6;
  for (let i = 0; i < Q.pts.length; i++) {
    const [x, z] = Q.pts[i];
    if (Q.floor[i] < coverBelow && Q.floor[i] + Q.roof[i] < coverBelow && Q.floor[i] + Q.roof[i] + COVER > ground(x, z)) return false;
    if (i > leave - 4 && (back < 0 || i < back + 4) && intoSpace(P, x, z, Q.wide[i] + 1, through) > 0) return false;
    for (let j = 0; j < P.pts.length; j++) {
      if (i < leave && Math.abs(j - k) <= 16) continue;
      if (back >= 0 && i > back && to !== undefined && Math.abs(j - to) <= 16) continue;
      const [px, pz] = P.pts[j], room = P.wide[j] + Q.wide[i] + 1.5;
      if (Math.abs(px - x) > room || Math.abs(pz - z) > room) continue;
      if (Math.hypot(px - x, pz - z) < room && Math.abs(P.floor[j] - Q.floor[i]) < Math.max(P.roof[j], Q.roof[i]) + 2) return false;
    }
  }
  return true;
}

/** A side way joined on to the plan: its metres after all that is there, and what is in it with them. */
function joinSide(P: DeepsPlan, Q: DeepsPlan, k: number, to?: number) {
  const off = P.pts.length;
  // (What stands in the way of it across the chamber it leaves, a fallen boulder, a pillar, taken away: its way to the wall kept clear.)
  P.posts = P.posts.filter((p) => !Q.pts.some(([x, z], i) => Math.hypot(x - p.x, z - p.z) < p.r + Q.walk[i] + 0.5 && p.y0 < Q.floor[i] + 2 && p.y1 > Q.floor[i]));
  for (let i = 0; i < Q.pts.length; i++) {
    P.pts.push(Q.pts[i]); P.floor.push(Q.floor[i]); P.walk.push(Q.walk[i]); P.wide.push(Q.wide[i]); P.roof.push(Q.roof[i]);
    P.shift.push(Q.shift[i]); P.drop.push(Q.drop[i]); P.open.push(Q.open[i]);
  }
  P.pieces.push(...Q.pieces.map((q) => ({ ...q, s0: q.s0 + off, s1: q.s1 + off })));
  P.shafts.push(...Q.shafts.map((sh) => ({ ...sh, s0: sh.s0 + off, s1: sh.s1 + off })));
  P.halls.push(...Q.halls.map((h) => ({ ...h, s0: h.s0 + off, s1: h.s1 + off })));
  P.lifts.push(...Q.lifts.map((l) => ({ ...l, top: l.top + off, foot: l.foot + off })));
  P.torches.push(...Q.torches); P.posts.push(...Q.posts); P.pools.push(...Q.pools);
  P.dens.push(...Q.dens.map((d) => ({ ...d, s: d.s + off }))); P.chests.push(...Q.chests.map((c) => ({ ...c, s: c.s + off })));
  P.lines.push({ s0: off, s1: off + Q.pts.length, from: k, ...(to === undefined ? {} : { to }) });
}

/** How far a point lies inside a shaft or a tall chamber, by `pad` more (more than nothing, in it): none of `skip`'s own stretch. */
export function intoSpace(P: DeepsPlan, x: number, z: number, pad: number, skip?: number): number {
  let most = -Infinity;
  for (const sh of P.shafts) {
    if (sh.s0 === skip) continue;
    // (A square one by how far out from its middle across either of its sides: its corners reach further than a round one's wall.)
    if (sh.square) { const c = Math.cos(sh.square.turn), sn = Math.sin(sh.square.turn), dx = x - sh.x, dz = z - sh.z; most = Math.max(most, sh.r + pad - Math.max(Math.abs(dx * c + dz * sn), Math.abs(-dx * sn + dz * c))); }
    else most = Math.max(most, sh.r + pad - Math.hypot(x - sh.x, z - sh.z));
  }
  for (const h of P.halls) {
    if (h.s0 === skip) continue;
    const [[x0, z0], [x1, z1]] = h.axis, dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz), t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (L * L)));
    most = Math.max(most, h.wide + pad - Math.hypot(x - (x0 + dx * t), z - (z0 + dz * t)));
  }
  return most;
}

/**
 * How many metres of the line run into another stretch of it at the same depth (the caverns about them meeting, more than a short way
 * apart along it), or into a shaft or a tall chamber not their own. A way down passing over itself, within its own space, is not one;
 * nor the fifteen metres either side of it, the way into it and out (a passage leaving a stair round a shaft is clear of its wall in
 * some twelve). (Twenty, and a chamber come to just before the way up was let into its shaft.)
 */
export function clashes(p: DeepsPlan): number {
  let n = 0;
  const N = p.pts.length, spaces = [...p.shafts, ...p.halls], own = (i: number) => spaces.find((h) => i >= h.s0 - 15 && i < h.s1 + 15)?.s0;
  for (let i = 0; i < N; i += 2) {
    if (p.open[i]) continue;
    const [xi, zi] = p.pts[i];
    for (let j = i + 40; j < N; j += 2) {
      if (p.open[j]) continue;
      const [xj, zj] = p.pts[j], room = p.wide[i] + p.wide[j] + 3;
      if (Math.abs(xi - xj) < room && Math.abs(zi - zj) < room && Math.hypot(xi - xj, zi - zj) < room && Math.abs(p.floor[i] - p.floor[j]) < Math.max(p.roof[i], p.roof[j]) + 3) { n++; break; }
    }
    if (intoSpace(p, xi, zi, p.wide[i] + 1, own(i)) > 0) n++;
  }
  return n;
}

/**
 * A great chasm (asked: "in this kind of real network there could be things like narrow bridges over a chasm crossing each other"):
 * round, `R` from its middle to its wall, deep under the way and high over it, the way straight across its middle on a narrow bridge;
 * torches round its wall at the way's height and far down. Another way may cross it later, over or under this one (`addCrossings`).
 */
function abyss(T: Turtle, R: number, above: number, rng: Rng) {
  const P = T.P, s0 = T.s, y = T.y, h = T.heading, cx = T.x + Math.cos(h) * (R + 1), cz = T.z + Math.sin(h) * (R + 1), depth = span(rng, ABYSS.depth);
  const m = { walk: span(rng, PIECES.abyss.walk), wide: span(rng, PIECES.abyss.wide) }, name = rng.pick(NAMES.abyss);
  /** Straight on from where the turtle is, across the chasm's middle on a bridge where it is over the drop, to a few metres past its far wall. */
  const across = (y: number) => {
    for (let i = 0, past = 0; past < 2; i++) {
      const d = Math.hypot(T.x - cx, T.z - cz), inside = d < R - 0.8;
      if (i > R && d > R + 1) past++;
      T.put(inside ? m.walk : 1.6, inside ? m.wide : 2.4, inside ? 3.2 : 3.8, { open: inside, drop: inside ? y - (P.floor[s0] - depth) : 0, floor: y });
      T.step(0);
    }
  };
  across(y);
  T.piece('abyss', name, s0);
  // Sometimes the way across it twice (asked: "does the path through sometimes go over both?"): out past its far wall, round outside
  // it a quarter of the way, rising or falling some seven metres, and straight across its middle again, square to the first bridge,
  // over it or under it.
  const twice = rng.chance(ABYSS.twice);
  // (Where its stretch of the line ends: past the second bridge's far wall, before the way back to the first bridge's level.)
  let sEnd = T.s;
  if (twice) {
    const side = rng.chance(0.5) ? 1 : -1, dy = (rng.chance(0.5) ? 1 : -1) * span(rng, ABYSS.cross), s1 = T.s, yb = y + dy, wd = span(rng, PIECES.way.walk), wi = span(rng, PIECES.way.wide);
    const goal = h + (side * Math.PI) / 2, turn = () => { for (let k = 0; k < 6; k++) { put(); T.step((side * Math.PI) / 2 / 6); } };
    let i = 0;
    const put = () => { T.put(wd, wi, 3.8, { floor: lerp(y, yb, Math.min(1, i++ / 40)) }); };
    for (let k = 0; k < 4; k++) { put(); T.step(0); }
    turn();
    // (Round the chasm at about the same distance from its middle, to where it would turn in square to the first bridge.)
    for (let k = 0; k < 200; k++) {
      const a = Math.atan2(T.z - cz, T.x - cx), r = Math.hypot(T.x - cx, T.z - cz);
      if (Math.abs(wrap(goal - a)) < 4.2 / r) break;
      put(); T.step(side / r);
    }
    turn();
    T.heading = goal + Math.PI;
    while (i < 40) { put(); T.step(0); }
    T.piece('way', '', s1);
    lightPassage(T, s1, T.s);
    const s2 = T.s;
    across(yb);
    T.piece('abyss', dy > 0 ? 'the High Bridge' : 'the Low Bridge', s2);
    // And on from the far wall, back to the first bridge's level over as many metres as it was left over, as the way round did: the line
    // had gone on at that level from the second bridge's last metre, rising or falling the seven metres between them in one (asked:
    // "there's a huge drop from the tunnel to the bridge level, like all the drop comes suddenly, not over the course of the winding
    // tunnel").
    sEnd = T.s;
    const s3 = T.s, back = 40, ph = rng.range(0, 6);
    for (let k = 0; k < back; k++) { T.put(wd, wi, 3.8, { floor: lerp(yb, y, Math.min(1, (k + 1) / back)) }); T.step(Math.sin(k * 0.13 + ph) * 0.03); }
    T.piece('way', '', s3);
    lightPassage(T, s3, T.s);
  }
  P.shafts.push({ x: cx, z: cz, r: R, y0: y - depth, y1: y + above, s0, s1: sEnd, abyss: true, ...(twice ? { twice: true } : {}) });
  // (Round its wall, clear of where the way comes in and goes out: at the bridge's height, and lower down, the depth glowing.)
  for (let k = 0; k < 10; k++) {
    const a = h + ((k + 0.5) / 10) * Math.PI * 2;
    if (Math.abs(Math.sin(a - h)) < 0.3 || (twice && Math.abs(Math.cos(a - h)) < 0.3)) continue;
    for (const dy of [2.4, -depth * 0.4, -depth * 0.8]) P.torches.push({ x: cx + Math.cos(a) * (R - 0.4), y: y + dy, z: cz + Math.sin(a) * (R - 0.4), kind: 'wall' });
  }
}

/**
 * A vast cavern: round, `R` from its middle to its wall, its floor some ten metres under the way, its roof `above` over it; the way
 * across it on a causeway of the rock, winding a little, to a few metres past its far wall. What makes it is in `cavernWall`,
 * `cavernGround` and the dressing (`planDressing`).
 */
function cavern(T: Turtle, R: number, above: number, rng: Rng) {
  const P = T.P, s0 = T.s, y = T.y, h = T.heading, cx = T.x + Math.cos(h) * (R + 1), cz = T.z + Math.sin(h) * (R + 1), depth = span(rng, CAVERN.depth);
  const m = { walk: span(rng, PIECES.cavern.walk), wide: span(rng, PIECES.cavern.wide) }, name = rng.pick(NAMES.cavern), ph = rng.range(0, 6), sway = rng.range(0.015, 0.03);
  for (let i = 0, past = 0; past < 2 && i < 4 * R; i++) {
    const d = Math.hypot(T.x - cx, T.z - cz), inside = d < R - 0.8;
    if (i > R && d > R + 1) past++;
    T.put(inside ? m.walk : 1.6, inside ? m.wide : 2.4, inside ? 3.4 : 3.8, { open: inside, drop: inside ? depth : 0, floor: y });
    // (Winding a little over the depth, as a spine of rock left standing does, and straight again before the far wall.)
    T.step(inside && d < R - 4 ? Math.sin(i * 0.13 + ph) * sway : 0);
  }
  T.piece('cavern', name, s0);
  P.shafts.push({ x: cx, z: cz, r: R, y0: y - depth, y1: y + above, s0, s1: T.s, cavern: true });
}
/** How far a vast cavern's wall stands from its middle, `a` round it and `v` of the way up it: its round, bulging out by as much again as the rock has it, drawn in toward its roof. */
export const cavernWall = (sh: { x: number; z: number; r: number }, a: number, v: number) => {
  const c = Math.cos(a), s = Math.sin(a), out = valueNoise2(sh.x * 0.1 + c * 1.7 + v * 2.2, sh.z * 0.1 + s * 1.7, 41) * 0.75 + valueNoise2(c * 4.5 + v * 6, s * 4.5, 43) * 0.25;
  return sh.r + 0.4 + CAVERN.bulge * out - sh.r * 0.22 * Math.max(0, v - 0.55) / 0.45;
};
/** A vast cavern's floor at a point, `f` of the way out from its middle: rising toward its wall, lumpy, and sunk where its pool lies. */
export const cavernGround = (sh: { x: number; z: number; r: number; y0: number }, x: number, z: number, f: number) => {
  const [px, pz, pr] = cavernPool(sh), d = Math.hypot(x - px, z - pz) / pr;
  return sh.y0 + CAVERN.rim * Math.min(1, f) ** 2 + CAVERN.lumps * (valueNoise2(x * 0.11, z * 0.11, 45) - 0.5) + 0.5 * valueNoise2(x * 0.4, z * 0.4, 47) - 1.6 * Math.max(0, 1 - d) ** 1.5;
};
/** Where a vast cavern's pool lies, and how far across: off its middle, as its seat has it. */
export const cavernPool = (sh: { x: number; z: number; r: number }): [number, number, number] => {
  const a = valueNoise2(sh.x * 0.37, sh.z * 0.37, 53) * Math.PI * 4;
  return [sh.x + Math.cos(a) * sh.r * 0.42, sh.z + Math.sin(a) * sh.r * 0.42, sh.r * 0.24];
};

/** The line laid, the deeps' middle at `deep`. */
function lay(a: DeepsDoor, b: DeepsDoor, rng: Rng, deep: number, ground: (x: number, z: number) => number): DeepsPlan {
  const T = new Turtle(a.x, a.z, Math.atan2(a.dz, a.dx), a.y), P = T.P;
  const descents: Descent[] = ['spiral', 'square', 'switchback', 'grand', 'scree', 'ledge', 'lift'];

  // A passage out of the door, straight on a little, the way it looks; and the way down.
  // (As the dungeon's corridor is where it comes out of the door, a square and a half across and as high, and opening out from there to
  // the passage's measures over eight metres: from the one into the other with nothing to tell where the one ends.)
  const out0 = T.s;
  for (let i = 0; i < 8; i++) { const e = i / 7; T.put(lerp(1.2, 1.6, e), lerp(DOOR.half, 2.4, e), lerp(DOOR.roof, 3.8, e)); T.step(0); }
  T.piece('way', '', out0);
  descendLong(T, rng.pick(descents), deep, rng.fork('down'), ground);

  // The way up to the second door, laid now from the door down (and turned about when it is joined on), so that the chambers keep
  // clear of it, and the line can make for its foot.
  const inH = Math.atan2(-b.dz, -b.dx), U = new Turtle(b.x - 6 * Math.cos(inH), b.z - 6 * Math.sin(inH), inH + Math.PI, b.y);
  descendLong(U, rng.pick(descents), deep, rng.fork('up'), ground);
  const footX = U.x, footZ = U.z, footHeading = U.heading + Math.PI;
  /**
   * How many metres of the line, set off now turning towards `ang` over `turnIn` metres and on for `long` in all, `wide` either side
   * and `roof` high, would run into a shaft or a tall chamber, or into the line laid already (or the way up) at about this depth, or
   * come under land too low to keep its roof under (out over a valley, which had the whole of the deeps laid deeper for it, and the
   * ways down and up a hundred metres and more).
   */
  const blocked = (ang: number, turnIn: number, long: number, wide: number, roof = 5) => {
    let px = T.x, pz = T.z, h = T.heading, n = 0;
    for (let i = 0; i < long; i += 2) {
      if (i < turnIn) h += (wrap(ang - h) / Math.max(4, turnIn - i)) * 2;
      px += Math.cos(h) * 2; pz += Math.sin(h) * 2;
      if (ground(px, pz) < T.y + roof + COVER) { n++; continue; }
      if (intoSpace(P, px, pz, wide + 3) > 0 || intoSpace(U.P, px, pz, wide + 3) > 0) { n++; continue; }
      for (const L of [P, U.P]) {
        const upto = L === P ? L.pts.length - 30 : L.pts.length;
        let hit = false;
        for (let k = 0; k < upto; k += 3) if (!L.open[k] && Math.abs(L.floor[k] - T.y) < 14 && Math.hypot(px - L.pts[k][0], pz - L.pts[k][1]) < wide + L.wide[k] + 3) { hit = true; break; }
        if (hit) { n++; break; }
      }
    }
    return n;
  };

  // The chambers, as many as the way to the way up has room for, each set off the way that keeps clearest of what is laid already, and
  // of those the nearest to between the way to the way up and as far as the seed swings it.
  const kinds: Exclude<Chamber, 'landing'>[] = ['hall', 'chasm', 'fissure', 'grotto', 'collapse', 'abyss', 'cavern'];
  const order = kinds.slice().sort(() => rng.next() - 0.5);
  // (A vast cavern in every deeps, as early as the seed has it among the chambers there is room for: the place of wonder in them.)
  const cav = order.indexOf('cavern'), at = rng.int(0, 1);
  if (cav > at) { order.splice(cav, 1); order.splice(at, 0, 'cavern'); }
  const count = Math.max(2, Math.min(5, Math.round(Math.hypot(footX - T.x, footZ - T.z) / 45) + rng.int(1, 2)));
  /** A passage from where the line is, turning towards `want` over its length, winding as it goes. */
  const way = (want: number, long: number) => {
    const s0 = T.s, wd = span(rng, PIECES.way.walk), wi = span(rng, PIECES.way.wide), rf = span(rng, PIECES.way.roof), wob = rng.range(0.02, 0.06), ph = rng.range(0, 6), y0 = T.y;
    // (Its floor rising and falling a little, back to the level at either end: the next piece begins at the level, and the passage had
    // ended as much as four tenths of a metre off it, a step in one metre.)
    for (let i = 0; i < long; i++) { const e = Math.min(1, i / 6, (long - 1 - i) / 6); T.put(wd, wi, rf, { floor: y0 + Math.sin(i * 0.11 + ph) * 0.4 * e }); T.step(wrap(want - T.heading) / Math.max(4, long - i) + Math.sin(i * 0.2 + ph) * wob); }
    T.piece('way', '', s0);
  };
  for (let n = 0; n < count; n++) {
    const kind = order[n % order.length], m = PIECES[kind], toFoot = Math.atan2(footZ - T.z, footX - T.x), left = count - n;
    // (The fewer chambers left, the nearer to the way to the way up: early ones wander, the last ones make for it.)
    const bias = toFoot + rng.range(-1, 1) * (0.35 + 0.65 * Math.min(1, (left - 1) / 2)), wayLong = Math.round(span(rng, PIECES.way.long));
    const long = Math.round(span(rng, m.long)), walk = span(rng, m.walk), wide = Math.max(walk + 1, span(rng, m.wide)), roof = span(rng, m.roof);
    let want = bias, least = Infinity;
    // (A great chasm wants room all round it: as far either side as it is across.)
    const room = kind === 'abyss' || kind === 'cavern' ? long / 2 + 2 : wide;
    for (let c = -6; c <= 6; c++) { const ang = bias + c * 0.25, score = blocked(ang, wayLong, wayLong + long, room, roof) * 100 + Math.abs(c); if (score < least) { least = score; want = ang; } }
    way(want, wayLong);
    if (kind === 'abyss') { abyss(T, long / 2, roof, rng.fork(`abyss ${n}`)); continue; }
    if (kind === 'cavern') { cavern(T, long / 2, roof, rng.fork(`cavern ${n}`)); continue; }
    const s0 = T.s, y = T.y;
    const bend = kind === 'fissure' ? rng.range(0.03, 0.06) : 0, ph = rng.range(0, 6), drop = kind === 'chasm' ? rng.range(28, 48) : 0;
    for (let i = 0; i < long; i++) {
      // (Into a chamber and out of it over a few metres, from the passage's measures to its own and back.)
      // (A fissure's floor rising and falling, back to the level at its ends, where the passages either side are: as much as a metre and
      // a fifth off it there, it had been a step up or down in one metre.)
      const e = Math.min(1, i / 4, (long - 1 - i) / 4), lift = kind === 'fissure' ? Math.sin(i * 0.15 + ph) * 1.2 * e : 0;
      T.put(lerp(1.6, walk, kind === 'chasm' ? 1 : e), lerp(2.4, wide, e), lerp(3.8, roof, e), { floor: y + lift, drop: drop * Math.min(1, i / 3, (long - 1 - i) / 3) });
      T.step(kind === 'fissure' ? Math.sin(i * 0.17 + ph) * bend : 0);
    }
    T.piece(kind, rng.fork(`name ${n}`).pick(NAMES[kind]), s0);
    const mid = Math.floor((s0 + T.s) / 2), R = rng.fork(`things ${n}`);
    // (A torch either side of the way into a chamber and out of it, where the passage widens.)
    if (kind !== 'chasm' && kind !== 'fissure') for (const k of [s0 + 2, T.s - 3]) for (const side of [-1, 1]) { const [px, pz] = T.beside(k, Math.min(P.wide[k], 2.6) - 0.2, side); P.torches.push({ x: px, y: y + 2.3, z: pz, kind: 'wall' }); }
    if (kind === 'hall') {
      // Two rows of pillars, a brazier between each pair, roof to floor.
      const gap = R.range(7, 9), row = walk * 0.6;
      for (let d = 6; d < long - 4; d += gap) for (const side of [-1, 1]) { const [px, pz] = T.beside(s0 + Math.round(d), row, side); P.posts.push({ x: px, z: pz, r: R.range(1, 1.4), y0: y - 0.5, y1: y + roof + 1, kind: 'pillar' }); }
      for (let d = 6 + gap / 2; d < long - 4; d += gap) { const [px, pz] = T.beside(s0 + Math.round(d), 0, 1); P.torches.push({ x: px, y: y + 1.1, z: pz, kind: 'brazier' }); }
    } else if (kind === 'chasm') {
      for (const k of [s0 + 1, T.s - 2]) for (const side of [-1, 1]) { const [px, pz] = T.beside(k, 1.8, side); P.torches.push({ x: px, y: y + 1.6, z: pz, kind: 'brazier' }); }
    } else if (kind === 'collapse') {
      // Stone fallen from the roof, here and there, in the way but never all of it.
      for (let i = 0; i < Math.round(long / 2.5); i++) { const k = s0 + R.int(2, long - 3), side = R.chance(0.5) ? 1 : -1, [px, pz] = T.beside(k, R.range(2.2, walk - 0.5), side); P.posts.push({ x: px, z: pz, r: R.range(0.8, 2.2), y0: y - 0.3, y1: y + R.range(1, 3), kind: 'boulder' }); }
      const [px, pz] = T.beside(mid, 0, 1); P.torches.push({ x: px, y: y + 1.1, z: pz, kind: 'brazier' });
    } else if (kind === 'grotto') {
      const side = R.chance(0.5) ? 1 : -1, [px, pz] = T.beside(mid, walk + 2.5, side);
      P.pools.push({ x: px, z: pz, rx: R.range(3, 5), rz: R.range(2, 3.5), turn: T.heading, y: y - 0.5 });
      const [tx, tz] = T.beside(mid, walk - 0.5, -side); P.torches.push({ x: tx, y: y + 2.3, z: tz, kind: 'wall' });
    } else {
      for (let k = s0 + 6; k < T.s - 4; k += 14) { const [px, pz] = T.beside(k, wide - 0.2, k % 2 ? 1 : -1); P.torches.push({ x: px, y: P.floor[k] + 2.3, z: pz, kind: 'wall' }); }
    }
    // Foes in the larger chambers, as the seed has it; a chest off to one side in some.
    if ((kind === 'hall' || kind === 'collapse' || kind === 'grotto') && R.chance(kind === 'hall' ? 0.7 : 0.5)) { const [px, pz] = T.beside(mid, 0, 1); P.dens.push({ x: px, z: pz, s: mid, size: kind === 'hall' ? 3 : 2 }); }
    if (kind !== 'chasm' && kind !== 'fissure' && R.chance(0.45)) { const side = R.chance(0.5) ? 1 : -1, k = s0 + Math.round(long * R.range(0.6, 0.85)), [px, pz] = T.beside(k, walk - 1.2, side); P.chests.push({ x: px, z: pz, s: k, face: T.heading + (side > 0 ? -Math.PI / 2 : Math.PI / 2) }); }
  }

  // A passage to the way up's foot (Hermite's curve, from where the line is and the way it goes to the foot and the way it goes up).
  const s0w = T.s, dist = Math.hypot(footX - T.x, footZ - T.z), x0 = T.x, z0 = T.z, h0 = T.heading, n = Math.max(8, Math.round(dist * 1.3)), k0 = dist * 1.2;
  const wd = span(rng, PIECES.way.walk), wi = span(rng, PIECES.way.wide), rf = span(rng, PIECES.way.roof);
  for (let i = 0; i < n; i++) {
    const t = i / n, h00 = 2 * t ** 3 - 3 * t ** 2 + 1, h10 = t ** 3 - 2 * t ** 2 + t, h01 = -2 * t ** 3 + 3 * t ** 2, h11 = t ** 3 - t ** 2;
    T.x = h00 * x0 + h10 * k0 * Math.cos(h0) + h01 * footX + h11 * k0 * Math.cos(footHeading);
    T.z = h00 * z0 + h10 * k0 * Math.sin(h0) + h01 * footZ + h11 * k0 * Math.sin(footHeading);
    T.put(wd, wi, rf);
  }
  T.piece('way', '', s0w);
  lightPassage(T, s0w, T.s);

  // The way up joined on, turned about; and the last metres to the door.
  appendTurned(P, U.P);
  doorPassage(T, b);
  clearOfPosts(P);
  return P;
}

/**
 * Chests and dens moved out of what stands in the deeps (a chest had been left inside a boulder of a collapsed hall, where it could be
 * neither seen nor come to): across the line, or along it a few metres, as it is clear; else none there.
 */
function clearOfPosts(P: DeepsPlan) {
  const clear = (x: number, z: number, s: number) =>
    P.posts.every((q) => Math.hypot(x - q.x, z - q.z) > q.r + 0.9 || q.y1 < P.floor[s] || q.y0 > P.floor[s] + 2) &&
    P.pools.every((q) => Math.hypot(x - q.x, z - q.z) > Math.max(q.rx, q.rz) + 0.6);
  const place = <T extends { x: number; z: number; s: number; face?: number }>(o: T): T | null => {
    const [px, pz] = P.pts[o.s], ox = o.x - px, oz = o.z - pz, line = P.lines.find((l) => o.s >= l.s0 && o.s < l.s1) ?? { s0: 0, s1: P.pts.length };
    for (const ds of [0, 3, -3, 6, -6]) for (const side of [1, -1]) {
      const k = Math.max(line.s0, Math.min(line.s1 - 1, o.s + ds)), [qx, qz] = P.pts[k], x = qx + ox * side, z = qz + oz * side;
      if (clear(x, z, k)) return { ...o, x, z, s: k, ...(o.face === undefined ? {} : { face: side > 0 ? o.face : o.face + Math.PI }) };
    }
    return null;
  };
  P.chests = P.chests.map(place).filter((c): c is DeepsPlan['chests'][number] => !!c);
  P.dens = P.dens.map(place).filter((d): d is DeepsPlan['dens'][number] => !!d);
}
