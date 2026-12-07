/**
 * Walks a world's caves, their dungeons and the deeps between them without a browser, with the walk page's own code for them
 * (`WorldCaves`, `src/worldwalk/caves.ts`), which lays, builds and holds them here as it does there; their pictures are blank
 * (`paintsOf`), for nothing is drawn. For each cave the body is put at its spot, the cave laid on the land at a metre, the land made
 * again about it, and the cave built; then the body walks from its camp in at its gate to its chest (`wayToChest`). For each pair whose
 * deeps are planned, it is put inside the first cave's way out (`spot(n, 'exit')`) and walks the deeps' way through (`deepsWay`), riding
 * any lift, to the other cave's door. Reports whether each got there, where it was stopped, how often it fell and was put back on the
 * ways, how long the building took, and the most of it done in any one frame.
 *
 *   npx tsx tools/caves.ts [world seed] [most caves]
 */
// (The body listens to the page for keys and the mouse; here there is no page.)
(globalThis as Record<string, unknown>).document = { addEventListener() {}, body: { classList: { toggle() {} } } };
(globalThis as Record<string, unknown>).window = { addEventListener() {} };
import { DoubleSide, PerspectiveCamera, Ray, Scene, Vector3 } from 'three';
import { Player } from '../src/app/player';
import { caveSpots, nearCave, siteLocal, sitePoint, withCave } from '../src/core/cave';
import { gradeRivers } from '../src/core/river';
import { gradeNetwork, networkLines } from '../src/core/route';
import { insideSquares, makeSquare, type Square, SQUARE, squareCount, squareOrigin, type TileData, type TileGrid, tilesFor } from '../src/core/stream';
import { alongWay, WayIndex } from '../src/core/way';
import { COVER, TILE, world, worldTile } from '../src/core/world';
import { WorldColliders } from '../src/worldwalk/body';
import { WorldCaves } from '../src/worldwalk/caves';

const seed = process.argv[2] ?? 'w2', most = Number(process.argv[3] ?? 8);
const began = performance.now();
const w = world(seed), p = w.plan, f = w.field, grid: TileGrid = { stride: TILE.stride, over: TILE.over, hx: p.hx, hz: p.hz };
// The ways as the walk page lays and grades them, and where caves may go beside them, as it asks (`main.ts`).
const ways = gradeNetwork(w, networkLines(w)), wayIxs = ways.map((x) => new WayIndex(x));
// (And the rivers, whose beds the squares are cut with after the ways', and which caves are kept clear of.)
const rivers = gradeRivers(w), riverIxs = rivers.map((x) => { const xs = x.points.map((q) => q[0]), zs = x.points.map((q) => q[1]), r = x.half + 40; return { ix: new WayIndex(x), box: [Math.min(...xs) - r, Math.min(...zs) - r, Math.max(...xs) + r, Math.max(...zs) + r] }; });
const inRiver = (x: number, z: number, by: number) => riverIxs.some(({ ix, box }) => { if (x < box[0] || x > box[2] || z < box[1] || z > box[3]) return false; const n = ix.near(x, z); return !!n && n.d < alongWay(ix.way, 'halves', n.at, ix.way.half) + by; });
const grounds = w.places.flatMap((q) => (q.ground ? [q.ground] : []));
const coverAt = (x: number, z: number) => w.cover[Math.min(f.nz - 1, Math.max(0, Math.round((z - f.z0) / f.cell))) * f.nx + Math.min(f.nx - 1, Math.max(0, Math.round((x - f.x0) / f.cell)))];
const offWays = (x: number, z: number, by: number) => { for (const ix of wayIxs) { const n = ix.near(x, z); if (n && n.d < ix.way.half + by) return false; } return true; };
const dry = (x: number, z: number) => { const c = coverAt(x, z); return c !== COVER.sea && c !== COVER.lake && f.smoothAt(x, z) > 3; };
const offPlaces = (x: number, z: number) => w.places.every((q) => Math.hypot(x - q.x, z - q.z) > (q.kind === 'valley' || q.kind === 'coast' ? 1100 : 800));
const spots = caveSpots((x, z) => f.smoothAt(x, z), ways, (x, z) => dry(x, z) && offPlaces(x, z) && offWays(x, z, 2.5) && !inRiver(x, z, 8) && insideSquares(grid, x, z, 150), most);
console.log(`${seed}: ${spots.length} cave spots, ${spots.filter((s) => s.pair !== undefined).length / 2} pairs; the world and its ${ways.length} ways in ${((performance.now() - began) / 1000).toFixed(0)} s`);
// (Spots nearer one another than a cave is built from: the page steps only the first of them, `WorldCaves.update`.)
if (process.env.DEBUG) spots.forEach((a, i) => spots.forEach((b, j) => { if (j > i && Math.hypot(a.x - b.x, a.z - b.z) < 480) console.log(`    caves ${i + 1} and ${j + 1} are ${Math.hypot(a.x - b.x, a.z - b.z).toFixed(0)} m apart`); }));

// The squares at a metre, made as they are wanted with the ways' beds and the caves near them, as the page's workers make them; let go
// of where a cave has been laid, to be made again with it.
const tileData = new Map<string, TileData>(), squares = new Map<string, Square>();
const tile = (i: number, j: number): TileData => {
  const key = `${i},${j}`;
  let t = tileData.get(key);
  // (The world's tiles, made here as wanted, which the page's worker makes: their time counted with the squares', away from the caves'.)
  if (!t) { const t0 = performance.now(), w5 = worldTile(w, i, j), fl = w5.field; t = { i, j, ox: w5.ox, oz: w5.oz, x0: fl.x0, z0: fl.z0, cell: fl.cell, nx: fl.nx, nz: fl.nz, data: fl.data }; tileData.set(key, t); squareMs += performance.now() - t0; }
  return t;
};
const [SX, SZ] = squareCount(grid), S = SQUARE.size;
let caves: WorldCaves | null = null, landVersion = 0, squareMs = 0;
const squareAt = (x: number, z: number): Square | null => {
  const i = Math.floor((x + grid.hx) / S), j = Math.floor((z + grid.hz) / S), key = `${i},${j}`;
  if (i < 0 || j < 0 || i >= SX || j >= SZ) return null;
  let s = squares.get(key);
  if (!s) {
    const [x0, z0] = squareOrigin(grid, i, j), near = (caves?.sites ?? []).filter((c) => nearCave(c, x0 + S / 2, z0 + S / 2, S / 2));
    s = makeSquare(grid, tilesFor(grid, i, j).map(([a, b]) => tile(a, b)), i, j, p.n, grounds, [...rivers, ...ways], [], near);
    squares.set(key, s); squareMs += s.ms;
  }
  return s;
};
const heightAt = (x: number, z: number): number => {
  const s = squareAt(x, z);
  if (!s) return f.smoothAt(x, z);
  const n = SQUARE.n, fx = Math.min(n - 1.001, Math.max(0, x - s.x0)), fz = Math.min(n - 1.001, Math.max(0, z - s.z0)), a = Math.floor(fx), b = Math.floor(fz), tx = fx - a, tz = fz - b, h = s.heights;
  return h[b * n + a] * (1 - tx) * (1 - tz) + h[b * n + a + 1] * tx * (1 - tz) + h[(b + 1) * n + a] * (1 - tx) * tz + h[(b + 1) * n + a + 1] * tx * tz;
};
/** Here the land is in wherever it is asked for: made then and there. */
const landIn = (x0: number, z0: number, x1: number, z1: number) => { for (let z = z0; z <= z1 + S; z += S) for (let x = x0; x <= x1 + S; x += S) squareAt(Math.min(x, x1), Math.min(z, z1)); return true; };

const colliders = new WorldColliders(heightAt, () => [], (x, z) => !!caves?.inHole(x, z));
caves = new WorldCaves(spots, {
  scene: new Scene(), colliders, heightAt, landIn, seed: p.seed, cover: [0.4, 0.5, 0.3], lattice: (x, z) => f.smoothAt(x, z),
  open: (x, z) => dry(x, z) && offWays(x, z, 2.5) && !inRiver(x, z, 6),
});
caves.onLaid = (_site, b) => {
  for (const [k, s] of squares) if (s.x0 < b[2] && s.x0 + S > b[0] && s.z0 < b[3] && s.z0 + S > b[1]) squares.delete(k);
  landVersion++;
};
const C = caves;


const player = new Player(new PerspectiveCamera(), { addEventListener() {} } as unknown as HTMLElement, colliders);
player.fallTo = -1e4;
// Kept as the walk page keeps it (`player.constrain`): held by a cave or the deeps under the land, carried by a lift, put back on the
// ways if fallen; else stood on the land. A rise of more than two metres in a frame while held is a fall put back.
let putBack = 0;
player.constrain = (at) => {
  const y0 = at.y;
  if (C.hold(at, player.velocity)) { if (at.y > y0 + 2) putBack++; return; }
  const under = heightAt(at.x, at.z);
  if (at.y < under - 0.3 && !C.under(at.x, at.y, at.z)) at.y = under;
};
const dt = 1 / 60, ahead = new Vector3();
let clock = 0, worstFrame = 0;
const said: string[] = [];
/** One frame of the walk page: the body moved, then the caves stepped about it (laid, built, made a little at a time, held). */
const frame = () => {
  clock += dt;
  colliders.follow(player.position.x, player.position.z, landVersion);
  player.update(dt);
  ahead.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  // (Less the land made here on the spot, which the page's workers make away from its thread.)
  const before = process.env.DEBUG ? JSON.stringify(C.report()) : '';
  const t0 = performance.now(), m0 = squareMs, s = C.update(player.position, player.position, ahead, clock, dt).said, took = performance.now() - t0 - (squareMs - m0);
  worstFrame = Math.max(worstFrame, took);
  // (A long frame, and what changed in it: a cave laid or built, deeps planned or made.)
  if (process.env.DEBUG && took > 100) {
    const a = JSON.parse(before), b = C.report();
    const what = [...b.caves.filter((c, i) => c.state !== a.caves[i].state || c.built !== a.caves[i].built).map((c) => `cave ${c.n} ${c.state}${c.built ? ' built' : ''}`), ...b.deeps.filter((d, i) => d.state !== a.deeps[i].state || d.built !== a.deeps[i].built).map((d) => `deeps ${d.caves.join('-')} ${d.state}${d.built ? ' made' : ''}`)];
    console.log(`    a frame of ${took.toFixed(0)} ms: ${what.join(', ') || 'nothing laid or built'}`);
  }
  if (s) said.push(s);
};
/** The body stood at (x, z) on `floor` (the land if none is given); `Player.place` is given the eye, which is 1.68 over the feet. */
const place = (x: number, z: number, heading: number, floor?: number) => { player.place(new Vector3(x, (floor ?? heightAt(x, z)) + 1.68, z), heading + Math.PI, 0); player.velocity.set(0, 0, 0); };

/**
 * Walks to each point in turn, steering for the first not yet come within `reach` of, to the last; waits on a lift where the way rides
 * one. Gives back whether it got to the last point. (Done once near the one before the last, it stopped short of chests.)
 */
const walk = (pts: { x: number; z: number; y?: number; lift?: boolean }[], reach: number): { ok: boolean; secs: number; stoppedAt?: string } => {
  let k = 0, frames = 0, best = 0, lastProgress = 0, stoppedAt: string | undefined;
  // (The body's `position` is at its feet.)
  const feet = () => player.position.y;
  // (The last point come right up to: it is where something is done, as a chest opened from a step before it.)
  const near = (q: { x: number; z: number; y?: number }, last: boolean) => Math.hypot(q.x - player.position.x, q.z - player.position.z) < (last ? Math.min(reach, 0.3) : reach) && (q.y === undefined || Math.abs(q.y - feet()) < 2.5);
  while (k < pts.length && frames < 60 * 60 * 15) {
    while (k < pts.length && near(pts[k], k === pts.length - 1)) k++;
    if (k >= pts.length) break;
    const t = pts[k];
    goingFor = t;
    // (At a lift's well: stood still on its platform until it has carried the body to the next point's height.)
    if (t.lift && Math.hypot(t.x - player.position.x, t.z - player.position.z) < 1.2 && t.y !== undefined && Math.abs(t.y - feet()) > 1.5) player.analog.set(0, 0);
    else { player.yaw = Math.atan2(-(t.x - player.position.x), -(t.z - player.position.z)); player.analog.set(0, -1); }
    player.analogRun = false;
    frame(); frames++;
    if (k > best) { best = k; lastProgress = frames; }
    if (frames - lastProgress > 60 * 25) {
      const here = C.floorAt(player.position.x, player.position.z), there = C.floorAt(t.x, t.z);
      stoppedAt = `${player.position.x.toFixed(1)}, ${feet().toFixed(1)}, ${player.position.z.toFixed(1)} (floor ${here?.toFixed(2) ?? 'none'}), going for point ${k} of ${pts.length} at ${t.x.toFixed(1)}, ${t.z.toFixed(1)}, ${Math.hypot(t.x - player.position.x, t.z - player.position.z).toFixed(1)} m off (floor ${t.y?.toFixed(2) ?? there?.toFixed(2) ?? 'none'})`;
      break;
    }
  }
  // (A few frames more, stood still, for what is done on arriving: a chest opened.)
  player.analog.set(0, 0);
  for (let i = 0; i < 10; i++) frame();
  return { ok: k >= pts.length, secs: frames / 60, stoppedAt };
};

/** What the body meets toward the point it was going for, at its shins, waist and head: how far, and which way what it meets faces. */
let goingFor = { x: 0, z: 0 };
const blocked = () => {
  const d = new Vector3(goingFor.x - player.position.x, 0, goingFor.z - player.position.z).normalize(), left = new Vector3(-d.z, 0, d.x);
  // (From the body's middle at four heights, and from either side of it at its shins: what is beside it holds it too.)
  for (const [up, side] of [[0.15, 0], [0.4, 0], [1, 0], [1.7, 0], [0.4, 0.26], [0.4, -0.26]]) {
    const ray = new Ray(player.position.clone().add(new Vector3(0, up, 0)).addScaledVector(left, side), d);
    let best: { distance: number; face?: { normal: Vector3 } | null; point: Vector3 } | null = null;
    let whose = '';
    for (const b of colliders.others) {
      const h = b.raycastFirst(ray, DoubleSide);
      if (!h || (best && h.distance >= best.distance)) continue;
      best = h;
      // (Whose solid it is: a cave's, the deeps', or a lift's.)
      const own = C as unknown as { list: { n: number; bvh?: unknown }[]; pairs: { caves?: number[]; a?: number; bvh?: unknown }[] };
      const cave = own.list.find((e) => e.bvh === b), pair = own.pairs.find((q) => q.bvh === b);
      whose = cave ? `cave ${cave.n}'s` : pair ? 'the deeps\'' : 'another\'s';
      if (pair && h.faceIndex !== undefined && h.faceIndex !== null) {
        const g = b.geometry, ix = g.index!, ps = g.getAttribute('position');
        whose += ` (${[0, 1, 2].map((j) => { const v = ix.getX(h.faceIndex! * 3 + j); return `${ps.getX(v).toFixed(2)},${ps.getY(v).toFixed(2)},${ps.getZ(v).toFixed(2)}`; }).join(' / ')})`;
      }
      if (cave && h.faceIndex !== undefined && h.faceIndex !== null) {
        // (The face's corners, from the tree's own copy of the solid, in the cave's frame (across, up, in); and which of the cave's
        // shapes has a point at each.)
        const cv = C.caveOf(cave.n)! as unknown as { site: Parameters<typeof siteLocal>[0]; shapes: { inner: { pos: number[] }[]; outer: { pos: number[] }[] } };
        const g = b.geometry, ix = g.index!, ps = g.getAttribute('position'), names = ['walls', 'floors', 'rock', 'earth', 'mound', 'face'], all = [...cv.shapes.inner, ...cv.shapes.outer];
        const corners = [0, 1, 2].map((j) => { const v = ix.getX(h.faceIndex! * 3 + j), [t, lat] = siteLocal(cv.site, ps.getX(v), ps.getZ(v)); return [lat, ps.getY(v), t]; });
        const inShape = (q: number[]) => names.find((_, i) => { const P = all[i]?.pos ?? []; for (let k = 0; k < P.length; k += 3) if (Math.abs(P[k] - q[0]) < 0.02 && Math.abs(P[k + 1] - q[1]) < 0.02 && Math.abs(P[k + 2] - q[2]) < 0.02) return true; return false; }) ?? 'a post';
        whose += ` (${corners.map((q) => `${q.map((v) => v.toFixed(2)).join(',')} ${inShape(q)}`).join(' / ')})`;
      }
    }
    console.log(`     at ${up} m up${side ? (side > 0 ? ', on the left' : ', on the right') : ''}: ${best ? `${best.distance.toFixed(2)} m to ${whose} face facing ${best.face?.normal.toArray().map((v) => v.toFixed(2)).join(',')}, at ${best.point.toArray().map((v) => v.toFixed(2)).join(',')}` : 'nothing'}`);
  }
};
/**
 * The deeps' way, each point stood off what stands on it as one walking would step round it (a cart on its rails, down the middle of an
 * old working): out to the side away from it, the same side for every point about it, as far as its stone and the body's breadth need.
 */
const around = (way: { x: number; y: number; z: number; lift?: boolean }[], P: { posts: { x: number; z: number; r: number; y0: number; y1: number }[] }) => {
  const sides = new Map<number, number>();
  return way.map((q, i) => {
    const a = way[Math.max(0, i - 1)], b = way[Math.min(way.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, dx = (b.x - a.x) / l, dz = (b.z - a.z) / l;
    let x = q.x, z = q.z;
    P.posts.forEach((p, j) => {
      if (p.y0 > q.y + 1.5 || p.y1 < q.y + 0.2) return;
      const need = p.r * 1.16 + 0.45;
      if (Math.hypot(x - p.x, z - p.z) >= need) return;
      // (Which side to pass it on, settled the first time it is met: away from where it stands off the line.)
      if (!sides.has(j)) sides.set(j, (p.x - q.x) * -dz + (p.z - q.z) * dx > 0 ? -1 : 1);
      const along = (x - p.x) * dx + (z - p.z) * dz, lat = sides.get(j)! * Math.sqrt(Math.max(0, need * need - along * along));
      x = p.x + dx * along - dz * lat; z = p.z + dz * along + dx * lat;
    });
    return { ...q, x, z };
  });
};
let failed = 0;
const report = () => C.report();
for (const c of report().caves) {
  const at = C.spot(c.n, 'camp')!;
  place(at.x, at.z, at.heading);
  // (Stood at its spot until it is laid and built, as the page does while its land comes in.)
  for (let i = 0; i < 600 && !report().caves[c.n - 1].built && report().caves[c.n - 1].state !== 'none'; i++) frame();
  const r = report().caves[c.n - 1];
  if (!r.built) { console.log(`  cave ${c.n}: ${r.state === 'none' ? 'no place for it found by its spot' : 'NOT built'}`); if (r.state !== 'none') failed++; continue; }
  const camp = C.spot(c.n, 'camp')!;
  place(camp.x, camp.z, camp.heading);
  said.length = 0;
  const way = C.wayToChest(c.n) ?? [];
  // (Near enough each point to turn there without cutting the corner it was set at.)
  const got = walk(way, 0.5);
  const opened = said.some((s) => s.startsWith('You open the chest'));
  if (!opened && process.env.DEBUG) {
    // (The lattice about where it stopped: each square's floor, how it opens (1 a passage, 2 a room), and its stair down, if any.)
    const cave = C.caveOf(c.n)!, q = cave.planOf(player.position.x, player.position.z, player.yaw), L = q.layout, wc = Math.floor(q.walker.c), wr = Math.floor(q.walker.r);
    console.log(`    stopped on square ${wc},${wr} facing ${q.walker.dc.toFixed(2)},${q.walker.dr.toFixed(2)}; the squares about it (floor/cells/down):`);
    for (let r = wr - 2; r <= wr + 2; r++) console.log('     ' + [-2, -1, 0, 1, 2].map((dc) => { const cc = wc + dc; if (cc < 0 || r < 0 || cc >= L.cols || r >= L.rows) return '      --      '; const k = r * L.cols + cc; return `${L.floor[k].toFixed(2).padStart(6)}/${L.cells[k]}/${L.down[k] >= 0 ? L.down[k] : '-'}${cc === wc && r === wr ? '*' : ' '}`.padEnd(14); }).join(' '));
    console.log(`    doors near: ${L.doors.filter((d) => Math.abs(d.c - wc) <= 2 && Math.abs(d.r - wr) <= 2).map((d) => `${d.c},${d.r}>${d.dc},${d.dr} ${d.kind}`).join('; ')}`);
    const chest = cave.chest.at;
    if (C.floorAt(player.position.x, player.position.z) === null) {
      // (Stopped outside: the land along the cave's line from its camp in past its mouth, against the camp's levelled floor.)
      const st = cave.site;
      console.log(`    outside, the camp's floor ${st.y0.toFixed(2)}, the hole ${st.holeTo.toFixed(1)} m in; the land along the line (in, height, in the hole):`);
      console.log('     ' + [-8, -6, -4, -3, -2, -1, -0.5, 0, 0.5, 1, 2, 3, 4, 6].map((t) => { const q = sitePoint(st, t, 0); return `${t}: ${heightAt(q.x, q.z).toFixed(2)}${C.inHole(q.x, q.z) ? ' h' : ''}`; }).join('  '));
      console.log('     levelled by: ' + [-8, -6, -4, -2, -1, 0, 1].map((t) => { const q = sitePoint(st, t, 0); return `${t}: ${(withCave(st, q.x, q.z, 0) / st.y0).toFixed(2)}`; }).join('  ') + `; squares about it made with it: ${[...squares.values()].filter((sq) => sq.x0 <= sitePoint(st, -2, 0).x && sq.x0 + S > sitePoint(st, -2, 0).x && sq.z0 <= sitePoint(st, -2, 0).z && sq.z0 + S > sitePoint(st, -2, 0).z).map((sq) => (sq as unknown as { caves?: unknown[] }).caves?.length ?? '?').join(',')}; sites known ${C.sites.length}, this one among them ${C.sites.includes(st)}`);
      const [tt, ll] = siteLocal(st, player.position.x, player.position.z);
      console.log(`     the body ${tt.toFixed(2)} in, ${ll.toFixed(2)} across`);
    }
    console.log(`    on the lattice at ${q.walker.c.toFixed(2)},${q.walker.r.toFixed(2)}; the chest at ${q.chest.c.toFixed(2)},${q.chest.r.toFixed(2)}, ${Math.hypot(chest.x - player.position.x, chest.z - player.position.z).toFixed(2)} m off, ${(chest.y - player.position.y).toFixed(2)} m up; the way ${way.length} points, its last ${Math.hypot(way[way.length - 1].x - chest.x, way[way.length - 1].z - chest.z).toFixed(2)} m from the chest; what stands toward the next point:`);
    blocked();
  }
  if (!opened) failed++;
  console.log(`  cave ${c.n} (${r.dungeon?.name}; ${r.dungeon?.rooms.length} rooms, ${r.site?.deep} m down a tunnel of ${r.site?.length} m; built in ${r.ms} ms): camp to chest ${opened ? 'walked, the chest opened' : 'NOT walked'} in ${got.secs.toFixed(0)} s${got.stoppedAt ? `; stopped at ${got.stoppedAt}` : ''}`);
}
for (const d of report().deeps) {
  const [a, b] = d.caves;
  if (d.state !== 'planned') { console.log(`  deeps ${a}-${b}: none (${d.state === 'none' ? 'no doors to be had, or a cave without a place' : d.state})`); continue; }
  // (Their caves built and the deeps made, from inside the first's way out.)
  const exit = C.spot(a, 'exit');
  const start = C.spot(a, 'camp')!;
  place(start.x, start.z, start.heading);
  for (let i = 0; i < 2000 && !(report().deeps.find((q) => q.caves[0] === a)?.built && report().caves[a - 1].built); i++) frame();
  const e = C.spot(a, 'exit') ?? exit;
  const way = C.deepsWay(a);
  if (!e || !way) { console.log(`  deeps ${a}-${b}: NOT built`); failed++; continue; }
  place(e.x, e.z, e.heading, C.floorAt(e.x, e.z) ?? undefined);
  putBack = 0;
  const got = walk(around(way, C.deepsOf(a)!.plan), 1.2);
  const r = report().deeps.find((q) => q.caves[0] === a)!;
  if (!got.ok) failed++;
  if (!got.ok && process.env.DEBUG) {
    const dp = C.deepsOf(a)!, P = dp.plan, s = dp.nearest(player.position.x, player.position.z, player.position.y).s;
    console.log(`    stopped nearest metre ${s} (feet ${player.position.y.toFixed(2)}); metres about it (floor, walk breadth, piece):`);
    blocked();
    const ar = around(way, P);
    console.log(`     the way's points about it, stood off what stands on it: ${ar.slice(Math.max(0, s - 3), s + 4).map((q, i) => `${s - 3 + i}: ${q.x.toFixed(2)},${q.z.toFixed(2)} (line ${way[Math.max(0, s - 3) + i].x.toFixed(2)},${way[Math.max(0, s - 3) + i].z.toFixed(2)})`).join('; ')}`);
    console.log(`     posts within 6 m: ${P.posts.filter((q) => Math.hypot(q.x - player.position.x, q.z - player.position.z) < 6).map((q) => `${q.kind} at ${q.x.toFixed(2)},${q.z.toFixed(2)} r ${q.r.toFixed(2)} ${q.y0.toFixed(1)}..${q.y1.toFixed(1)}`).join('; ') || 'none'}`);
    for (let k = Math.max(0, s - 6); k < Math.min(P.pts.length, s + 8); k++) console.log(`     ${k}: ${P.floor[k].toFixed(2)} ${P.walk[k].toFixed(2)} ${dp.pieceAt(k)?.kind ?? 'way'}${dp.pieceAt(k)?.name ? ` (${dp.pieceAt(k)!.name})` : ''}`);
  }
  console.log(`  deeps ${a}-${b} (${r.metres} m, ${r.lifts} lifts, ${r.depth} m down; made in ${r.ms?.build} ms over ${r.ms?.frames} frames, ${r.ms?.last} in the last): walked ${got.ok ? 'through' : 'NOT through'} in ${got.secs.toFixed(0)} s, put back on the ways ${putBack} times${got.stoppedAt ? `; stopped at ${got.stoppedAt}` : ''}`);
}
console.log(`  the most the caves took of any frame: ${worstFrame.toFixed(0)} ms; ${squares.size} squares made (${(squareMs / 1000).toFixed(0)} s); ${((performance.now() - began) / 1000).toFixed(0)} s in all`);
process.exit(failed ? 1 : 0);
