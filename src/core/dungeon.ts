import type { Rng } from './rng';

/**
 * A dungeon laid on a lattice of squares, grown room by room as watabou's One Page Dungeon grows one, by tags: how big it is, how its
 * rooms are laid out, whether it goes down a level, and what kind of place it is (a tomb, a temple, a prison, a vault). Its rooms named
 * by what they are and given a line to be said as they are come into; the last room, furthest from the gate, with a chest in it.
 *
 * Brought from the downhill game (klaine/horsemountain, `game/slopeDungeon.ts`, where a cave halfway down a run leads into one; asked
 * here: "Fetch the dungeon and depts generator from horsemountain repo and adapt for this ... it could be a good fit for this main game
 * world"). The plan alone is here, numbers and no drawing; the cave in the world's land that leads into it is `cave.ts`, and its stone,
 * torches and what stands in it are drawn by `render/cave.ts`.
 */

/** The dungeon's lattice: how broad each square is; at the most, how many across the way in and along it; how high its corridors and rooms are. */
export const DUNGEON = { cell: 3, cols: 19, rows: 17, corridor: 3.8, room: 5.4 };

export type RoomKind = 'gate' | 'hall' | 'store' | 'crypt' | 'ossuary' | 'shrine' | 'tomb' | 'library' | 'sanctum' | 'cell' | 'guard' | 'warden' | 'vault' | 'hoard';
export type DoorKind = 'arch' | 'door' | 'portcullis';
/** A room: its squares, what it is, which level it is on (0 the gate's, -1 the one below), and what is said of it as it is come into. */
export interface Room { c0: number; r0: number; w: number; h: number; kind: RoomKind; level: number; note: string }
/** A doorway, at the end of corridor square (c, r) where it opens toward (dc, dr) into a room. */
export interface Door { c: number; r: number; dc: number; dr: number; kind: DoorKind }
/**
 * The dungeon on its lattice of `cols` by `rows` squares (`entry` the column the corridor from the gate comes in at): each square
 * solid (0), corridor (1) or room (2); its floor's height over the gate's (a stair's at its high and its low end, and which way it goes
 * down, `down`, -1 where none); how high its roof is over the gate's floor; its rooms and doorways; how far each square is from the
 * gate; the tags it was made by; and the dungeon's name, and what kind of place it is.
 */
export interface Layout {
  cols: number; rows: number; entry: number; tags: Tags;
  cells: Uint8Array; rooms: Room[]; roomAt: Int16Array; far: Int16Array;
  floor: Float32Array; low: Float32Array; down: Int8Array; top: Float32Array;
  doors: Door[]; name: string; about: string;
  /** The way out to the deeps (the deeps, in horsemountain's `game/slopeDeeps.ts`, not yet brought here), where it has one: the square at the lattice's edge it goes out of, and which way. */
  exit?: { c: number; r: number; dc: number; dr: number };
}
/** How far each level below lies under the one above; and the ways out of a square, by number (as `Layout.down`). */
export const DROP = 2.6, WAYS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * The tags a dungeon is made by, as One Page Dungeon's are (watabou's generator; asked: "the dungeon generator uses the tags similar to
 * the inspiration source? can we create different kind of layouts with tags?"): how big it is; how its rooms are laid out; whether it
 * goes down a level; and what kind of place it is.
 */
export const TAGS = {
  size: ['small', 'medium', 'large'],
  layout: ['ordered', 'winding', 'chaotic', 'compact'],
  levels: ['flat', 'multi-level'],
  theme: ['tomb', 'temple', 'prison', 'vault'],
} as const;
export type Tags = { [K in keyof typeof TAGS]: (typeof TAGS)[K][number] };
/**
 * A dungeon's tags: those asked for (any of `TAGS`, in any order), and for the rest one each by chance (`rng`), in the world medium
 * more often than small or large (on the downhill run small was most often had, a dungeon there being a stop on the way down: asked
 * there, "I think for these within slope dungeons the tag small is best fit"; in the world a dungeon is a place gone to), and two levels
 * more often than one.
 */
export function tagsFor(rng: Rng, asked: string[] = []): Tags {
  const odds: { [K in keyof Tags]: number[] } = { size: [0.3, 0.45, 0.25], layout: [1, 1, 1, 1], levels: [0.35, 0.65], theme: [1, 1, 1, 1] };
  const pick = <K extends keyof Tags>(k: K): Tags[K] => {
    const all = TAGS[k] as readonly string[], chosen = asked.find((a) => all.includes(a));
    if (chosen) return chosen as Tags[K];
    const w = odds[k], sum = w.reduce((a, b) => a + b, 0), r = rng.fork(k).next() * sum;
    let i = 0, acc = w[0];
    while (r > acc && i < all.length - 1) acc += w[++i];
    return all[i] as Tags[K];
  };
  return { size: pick('size'), layout: pick('layout'), levels: pick('levels'), theme: pick('theme') };
}

/** Each size: the lattice it is laid on (the largest is what the cave is dug deep enough for, `DUNGEON`), how many rooms, how many stairs down. */
const SIZES: Record<Tags['size'], { cols: number; rows: number; rooms: [number, number]; stairs: number }> = {
  small: { cols: 15, rows: 13, rooms: [5, 7], stairs: 1 },
  medium: { cols: 17, rows: 15, rooms: [8, 10], stairs: 1 },
  large: { cols: DUNGEON.cols, rows: DUNGEON.rows, rooms: [11, 13], stairs: 2 },
};
/**
 * Each layout: its rooms' sizes (squares across and along, by chance among them); how often a room is set off the last one laid rather
 * than any; how often it goes on the way its parent was come into, and is set square on the corridor's end (ordered); how long its
 * corridors are; and how many more corridors are cut between rooms that face each other, for ways round.
 */
const LAYOUTS: Record<Tags['layout'], { sizes: [number, number][]; last: number; straight: number; square: boolean; len: [number, number]; loops: number }> = {
  ordered: { sizes: [[3, 3], [3, 2], [2, 3], [4, 3], [3, 4]], last: 0.7, straight: 0.65, square: true, len: [1, 2], loops: 1 },
  winding: { sizes: [[2, 2], [2, 3], [3, 2], [3, 3]], last: 0.9, straight: 0.25, square: false, len: [3, 5], loops: 0 },
  chaotic: { sizes: [[2, 2], [2, 4], [4, 2], [3, 5], [5, 3], [2, 3], [4, 4], [3, 2]], last: 0.3, straight: 0, square: false, len: [1, 4], loops: 3 },
  compact: { sizes: [[2, 2], [3, 3], [2, 3], [3, 2], [4, 3]], last: 0.5, straight: 0, square: false, len: [1, 1], loops: 2 },
};
/**
 * Each theme: what it is called, and what its places are called; what its rooms are (dealt in turn), its last room (the furthest from
 * the gate, where the chest is), and whether its largest room is a pillared hall; how often a doorway is an arch, a door, a portcullis;
 * and the small rooms it would rather have (a prison's cells).
 */
const THEMES: Record<Tags['theme'], { noun: string; places: string[]; kinds: RoomKind[]; last: RoomKind; hall: boolean; doors: [number, number, number]; small: number }> = {
  tomb: { noun: 'tomb', places: ['Barrow', 'Tomb', 'Crypt', 'Catacombs'], kinds: ['crypt', 'ossuary', 'shrine', 'store', 'crypt'], last: 'tomb', hall: true, doors: [0.45, 0.4, 0.15], small: 0 },
  temple: { noun: 'temple', places: ['Temple', 'Sanctuary', 'Undercroft', 'Shrine'], kinds: ['shrine', 'library', 'crypt', 'store', 'library', 'shrine'], last: 'sanctum', hall: true, doors: [0.6, 0.35, 0.05], small: 0 },
  prison: { noun: 'prison', places: ['Gaol', 'Dungeons', 'Oubliette', 'Prison'], kinds: ['guard', 'store', 'ossuary', 'guard'], last: 'warden', hall: false, doors: [0.2, 0.3, 0.5], small: 0.6 },
  vault: { noun: 'vault', places: ['Vault', 'Treasury', 'Strongroom', 'Hoard'], kinds: ['vault', 'store', 'guard', 'vault', 'store'], last: 'hoard', hall: true, doors: [0.25, 0.35, 0.4], small: 0 },
};
/** What is said of each kind of room as it is come into. */
const LINES: Record<RoomKind, string[]> = {
  gate: ['An antechamber, cut square; the air still and cold', 'An antechamber; old soot on its roof from torches long burnt'],
  hall: ['A hall of pillars, their capitals worn smooth', 'A pillared hall, frost on its flagstones'],
  store: ['A storeroom: barrels and crates, long rotted', 'Stores stacked in a cold room'],
  crypt: ['A crypt: stone coffins, their lids cracked', 'A crypt, its dead laid out in rows'],
  ossuary: ['An ossuary: bones heaped along the walls', 'Bones and skulls, sorted and stacked'],
  shrine: ['A shrine: candles burning on its altar, lit by no one', 'A shrine, and a statue watching its altar'],
  library: ['A library: shelves of books swollen with damp', 'Scrolls and books, and a reading table'],
  cell: ['A cell, barely wide enough to lie down in', 'A cell; scratches on the wall, counting days'],
  guard: ['A guardroom: a table, and stores for a watch long gone', 'Where the guards kept their watch'],
  vault: ['A vault: chests and crates, coins spilled from one', 'A strongroom, gold glinting on its floor'],
  tomb: ['The tomb of WHO: a great coffin, and a chest before it'],
  sanctum: ['The sanctum of WHO: an altar, and a chest of offerings before it'],
  warden: ["The warden's room: WHO's desk, and the chest of what was taken"],
  hoard: ['The hoard of WHO: gold heaped about a chest'],
};
const NAMES = ['Aldric', 'Morwen', 'Hrothgar', 'Isolde', 'Cenric', 'Edda', 'Thorvald', 'Brannoc', 'Wulfhild', 'Osric', 'Sigrun', 'Eadmund'];
const EPITHETS = ['the Pale', 'the Unbowed', 'Frostborn', 'the Silent', 'the Grey', 'the Hollow-Eyed', 'the Last', 'Oathbreaker', 'of the Long Winter'];

/**
 * The dungeon's rooms and corridors (`rng`), grown as One Page Dungeon grows one, by its tags (`tagsFor`): from an antechamber inside
 * the gate, room after room set off an earlier one (as the layout has it, most often the last), down a straight corridor from a
 * doorway in one of its sides, wherever it and its corridor fit in solid rock with a square of rock about them, so that no room or
 * corridor runs into another; as many rooms as its size has, a tree of them as the generator's are, with as many corridors cut after
 * between rooms that face each other as the layout has loops. A multi-level one goes down by a stair, from the deepest level yet, to a
 * level below (twice, if large); every room beyond a stair is on its level. Each doorway an arch, a door standing open, or a portcullis
 * drawn up, as the theme has them; the last room, the furthest from the gate, behind a portcullis, with the chest; of the rest, the
 * largest a hall of pillars (if the theme has one), the others what the theme deals, a prison's small rooms cells. The place named, and
 * each room given a line to say of it. (Grown again, from the next of its random numbers, until it has as many stairs as asked and some
 * rooms besides the antechamber.)
 */
export function layDungeon(rng: Rng, tags: Tags): Layout {
  const want = tags.levels === 'flat' ? 0 : SIZES[tags.size].stairs;
  let laid = growDungeon(rng.fork('try 0'), tags);
  for (let i = 1; i < 60 && (stairsOf(laid) < want || laid.rooms.length < 4); i++) laid = growDungeon(rng.fork(`try ${i}`), tags);
  return laid;
}
const stairsOf = (l: Layout) => -Math.min(0, ...l.rooms.map((r) => r.level));
/**
 * A way out of a dungeon to the deeps (the deeps, in horsemountain's `game/slopeDeeps.ts`, not yet brought here), cut after it is grown: a straight corridor from a side of a room on its lowest
 * level (or, none fitting there, the next up) out to the lattice's edge, through solid rock with rock either side of it, never out of
 * its front, where the gate is; of those, the one pointing most nearly `toward` (across, along: the way to the other dungeon), and of
 * those the shortest. None if none fits.
 */
export function cutDeepDoor(l: Layout, toward: [number, number]) {
  const { cols, rows, cells } = l, at = (c: number, r: number) => r * cols + c, solid = (c: number, r: number) => c < 0 || r < 0 || c >= cols || r >= rows || !cells[at(c, r)];
  const tl = Math.hypot(toward[0], toward[1]) || 1, levels = [...new Set(l.rooms.map((q) => q.level))].sort((a, b) => a - b);
  for (const level of levels) {
    let best: { hall: [number, number][]; room: Room; dc: number; dr: number; score: number } | null = null;
    for (const room of l.rooms) {
      if (room.level !== level || room.kind === 'gate') continue;
      for (const [dc, dr] of WAYS) {
        if (dr === -1) continue;
        const c = dc ? (dc > 0 ? room.c0 + room.w : room.c0 - 1) : room.c0 + (room.w >> 1), r = dr ? room.r0 + room.h : room.r0 + (room.h >> 1), hall: [number, number][] = [];
        for (let i = c, j = r; i >= 0 && j >= 0 && i < cols && j < rows; i += dc, j += dr) hall.push([i, j]);
        if (!hall.length || !hall.every(([i, j]) => solid(i, j) && solid(i + dr, j + dc) && solid(i - dr, j - dc))) continue;
        const score = ((dc * toward[0] + dr * toward[1]) / tl) * 10 - hall.length;
        if (!best || score > best.score) best = { hall, room, dc, dr, score };
      }
    }
    if (!best) continue;
    const y = best.room.level * DROP;
    for (const [i, j] of best.hall) { const k = at(i, j); cells[k] = 1; l.floor[k] = l.low[k] = y; l.top[k] = y + DUNGEON.corridor; }
    const [c0, r0] = best.hall[0], [c1, r1] = best.hall[best.hall.length - 1];
    l.doors.push({ c: c0, r: r0, dc: -best.dc, dr: -best.dr, kind: 'arch' });
    l.exit = { c: c1, r: r1, dc: best.dc, dr: best.dr };
    return;
  }
}
function growDungeon(rng: Rng, tags: Tags): Layout {
  const size = SIZES[tags.size], plan = LAYOUTS[tags.layout], theme = THEMES[tags.theme], COLS = size.cols, ROWS = size.rows, ENTRY = COLS >> 1;
  const n = COLS * ROWS, cells = new Uint8Array(n), roomAt = new Int16Array(n).fill(-1), floor = new Float32Array(n), low = new Float32Array(n), down = new Int8Array(n).fill(-1);
  const rooms: Room[] = [], doors: Door[] = [], cameFrom: number[] = [];
  const at = (c: number, r: number) => r * COLS + c, inside = (c: number, r: number) => c >= 1 && r >= 1 && c < COLS - 1 && r < ROWS - 1;
  const solid = (c: number, r: number) => c < 0 || r < 0 || c >= COLS || r >= ROWS || !cells[at(c, r)];
  const add = (room: Room) => { rooms.push(room); for (let j = room.r0; j < room.r0 + room.h; j++) for (let i = room.c0; i < room.c0 + room.w; i++) { cells[at(i, j)] = 2; roomAt[at(i, j)] = rooms.length - 1; floor[at(i, j)] = low[at(i, j)] = room.level * DROP; } };
  const doorKind = (): DoorKind => { const [a, d] = theme.doors, r = rng.next(); return r < a ? 'arch' : r < a + d ? 'door' : 'portcullis'; };
  add({ c0: ENTRY - 1, r0: 2, w: 3, h: 2, kind: 'gate', level: 0, note: '' });
  cameFrom.push(2);
  for (let j = 0; j < 2; j++) cells[at(ENTRY, j)] = 1;
  const wantRooms = rng.int(size.rooms[0], size.rooms[1]), wantStairs = tags.levels === 'flat' ? 0 : size.stairs;
  let stairs = 0;
  for (let tries = 0; tries < 3000 && rooms.length < wantRooms; tries++) {
    const pi = rng.chance(plan.last) ? rooms.length - 1 : rng.int(0, rooms.length - 1), parent = rooms[pi];
    const way = rng.chance(plan.straight) ? cameFrom[pi] : rng.int(0, 3), [dc, dr] = WAYS[way];
    // (No room off the antechamber's front, where the corridor comes in from the gate.)
    if (pi === 0 && dr === -1) continue;
    // (A stair down from the deepest level yet, once a few rooms are laid on it.)
    const goDown: boolean = stairs < wantStairs && parent.level === -stairs && rooms.length >= 2 + 2 * stairs && rng.chance(0.45);
    const len = Math.max(goDown ? 2 : 1, rng.int(plan.len[0], plan.len[1]));
    const [w, h] = theme.small && rng.chance(theme.small) ? rng.pick([[1, 2], [2, 1], [2, 2], [1, 1]] as [number, number][]) : rng.pick(plan.sizes);
    // (Its corridor out from a square along the parent's side, and the room where it ends, the corridor coming into it at one of its
    // squares; ordered, both from the middle.)
    const across = dc ? (plan.square ? parent.r0 + (parent.h >> 1) : rng.int(parent.r0, parent.r0 + parent.h - 1)) : plan.square ? parent.c0 + (parent.w >> 1) : rng.int(parent.c0, parent.c0 + parent.w - 1);
    const sc = dc ? (dc > 0 ? parent.c0 + parent.w : parent.c0 - 1) : across, sr = dr ? (dr > 0 ? parent.r0 + parent.h : parent.r0 - 1) : across;
    const ec = sc + dc * len, er = sr + dr * len;
    const c0 = dc ? (dc > 0 ? ec : ec - w + 1) : ec - (plan.square ? w >> 1 : rng.int(0, w - 1)), r0 = dr ? (dr > 0 ? er : er - h + 1) : er - (plan.square ? h >> 1 : rng.int(0, h - 1));
    const hall: [number, number][] = Array.from({ length: len }, (_, i) => [sc + dc * i, sr + dr * i]);
    let fits = hall.every(([c, r]) => inside(c, r) && solid(c, r) && solid(c + dr, r + dc) && solid(c - dr, r - dc));
    for (let j = r0 - 1; j <= r0 + h && fits; j++) for (let i = c0 - 1; i <= c0 + w && fits; i++) if (!solid(i, j) || ((i >= c0 && i < c0 + w && j >= r0 && j < r0 + h) && !inside(i, j))) fits = false;
    if (!fits) continue;
    const level = parent.level - (goDown ? 1 : 0);
    hall.forEach(([c, r], i) => {
      const k = at(c, r);
      cells[k] = 1;
      // (The stair: the corridor's last two squares, half the drop each.)
      const step = goDown ? i - (len - 2) : -1;
      floor[k] = parent.level * DROP - (step >= 0 ? (step * DROP) / 2 : 0);
      low[k] = step >= 0 ? floor[k] - DROP / 2 : floor[k];
      if (step >= 0) down[k] = way;
    });
    if (goDown) stairs++;
    add({ c0, r0, w, h, kind: 'store', level, note: '' });
    cameFrom.push(way);
    doors.push({ c: ec - dc, r: er - dr, dc, dr, kind: doorKind() });
    if (len > 1 || rng.chance(0.5)) doors.push({ c: sc, r: sr, dc: -dc, dr: -dr, kind: doorKind() });
  }
  // Ways round: corridors cut straight between rooms on one level that face each other across rock.
  for (let loops = 0, tries = 0; loops < plan.loops && tries < 200; tries++) {
    const a = rooms[rng.int(1, rooms.length - 1)], b = rooms[rng.int(1, rooms.length - 1)];
    if (a === b || a.level !== b.level) continue;
    const [dc, dr] = a.c0 + a.w < b.c0 ? [1, 0] : b.c0 + b.w < a.c0 ? [-1, 0] : a.r0 + a.h < b.r0 ? [0, 1] : b.r0 + b.h < a.r0 ? [0, -1] : [0, 0];
    if (!dc && !dr) continue;
    // (Along a row, or a column, that both rooms share.)
    const lo = dc ? Math.max(a.r0, b.r0) : Math.max(a.c0, b.c0), hi = dc ? Math.min(a.r0 + a.h, b.r0 + b.h) - 1 : Math.min(a.c0 + a.w, b.c0 + b.w) - 1;
    if (hi < lo) continue;
    const line = rng.int(lo, hi), from = dc ? (dc > 0 ? a.c0 + a.w : a.c0 - 1) : dr > 0 ? a.r0 + a.h : a.r0 - 1, to = dc ? (dc > 0 ? b.c0 - 1 : b.c0 + b.w) : dr > 0 ? b.r0 - 1 : b.r0 + b.h;
    const hall: [number, number][] = [];
    for (let k = from; dc + dr > 0 ? k <= to : k >= to; k += dc + dr) hall.push(dc ? [k, line] : [line, k]);
    if (!hall.length || hall.length > 5 || !hall.every(([c, r]) => solid(c, r) && solid(c + dr, r + dc) && solid(c - dr, r - dc))) continue;
    for (const [c, r] of hall) { cells[at(c, r)] = 1; floor[at(c, r)] = low[at(c, r)] = a.level * DROP; }
    const [c1, r1] = hall[hall.length - 1];
    doors.push({ c: c1, r: r1, dc, dr, kind: doorKind() }, { c: hall[0][0], r: hall[0][1], dc: -dc, dr: -dr, kind: doorKind() });
    loops++;
  }
  // How far each square is from the gate, through the open ones.
  const far = new Int16Array(n).fill(-1), queue = [ENTRY];
  far[ENTRY] = 0;
  while (queue.length) {
    const k = queue.shift()!, c = k % COLS, r = (k / COLS) | 0;
    for (const [dc, dr] of WAYS) { const i = c + dc, j = r + dr; if (solid(i, j) || far[at(i, j)] >= 0) continue; far[at(i, j)] = far[k] + 1; queue.push(at(i, j)); }
  }
  // The last room (the deepest, and the furthest from the gate there), behind a portcullis; the hall; the rest as the theme deals them.
  const reach = (r: Room) => far[at(r.c0 + (r.w >> 1), r.r0 + (r.h >> 1))] - 40 * r.level;
  let last = 1;
  rooms.forEach((r, i) => { if (i > 0 && r.w * r.h >= 4 && reach(r) > reach(rooms[last])) last = i; });
  rooms[last].kind = theme.last;
  for (const d of doors) if (roomAt[at(d.c + d.dc, d.r + d.dr)] === last) d.kind = 'portcullis';
  let hall = -1;
  if (theme.hall) rooms.forEach((r, i) => { if (i > 0 && i !== last && r.w >= 3 && r.h >= 3 && (hall < 0 || r.w * r.h > rooms[hall].w * rooms[hall].h)) hall = i; });
  if (hall >= 0) rooms[hall].kind = 'hall';
  let next = rng.int(0, theme.kinds.length - 1);
  for (const r of rooms) if (r.kind === 'store') r.kind = tags.theme === 'prison' && r.w * r.h <= 4 ? 'cell' : theme.kinds[next++ % theme.kinds.length];
  const top = new Float32Array(n);
  for (let k = 0; k < n; k++) if (cells[k]) top[k] = floor[k] + (cells[k] === 2 ? DUNGEON.room : DUNGEON.corridor);
  // The place named, and each room given its line.
  const who = rng.chance(0.6) ? `${rng.pick(NAMES)} ${rng.pick(EPITHETS)}` : `the ${rng.pick(['Frost', 'Winter', 'Mountain', 'Old', 'Iron'])} ${rng.pick(['King', 'Queen', 'Jarl', 'Witch', 'Warden'])}`;
  const name = `The ${rng.pick(theme.places)} of ${who}`, levels = -Math.min(0, ...rooms.map((r) => r.level));
  for (const r of rooms) r.note = `${r.level < 0 ? `${r.level < -1 ? 'Deeper still' : 'Below'}: ` : ''}${rng.pick(LINES[r.kind]).replace('WHO', who)}`;
  const about = `a ${tags.size} ${theme.noun}, ${tags.layout}${levels ? `, on ${levels + 1} levels` : ''}, ${rooms.length} rooms`;
  return { cols: COLS, rows: ROWS, entry: ENTRY, tags, cells, rooms, roomAt, far, floor, low, down, top, doors, name, about };
}
