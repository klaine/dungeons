import type { Vector3 } from 'three';
import { roundStair, Site, stairEnds, stairPath } from '../core/site';
import { solve } from '../core/mission';
import { placeAt } from '../maps/plan';
import type { Game } from './game';

/**
 * What a place is played through with (`playthrough`): its plan and its rules, the body that walks it, all in the place's own ways.
 * The game (`src/app/main.ts`) gives its own; the world (`src/worldwalk/main.ts`) gives a place standing in it, its points turned
 * between the place's frame and the world's, the body walking on the world's land and the place's own.
 */
export interface PlayHost {
  site: Pick<Site, 'places' | 'ways' | 'items' | 'levers' | 'start' | 'goal' | 'secret' | 'wallThickness'>;
  game: Game;
  /** Where what is kept in a room stands (its key, the goal), by room. */
  anchors?: Map<number, Vector3>;
  /** Where the body stands, in the place's own ways: its feet. */
  at(): { x: number; y: number; z: number };
  /** One step of a sixtieth of a second: the body turned toward a point and walking at it, or with `side` (1 or -1) stepping aside that way while edging on; and the place's rules played. */
  step(tx: number, tz: number, side: number): void;
  /** The rules alone played for a step, the body still (a gate rising). */
  rules(): void;
  /** The body stopped. */
  stop(): void;
}

/**
 * Plays a place through to its heart as a player would, with the player's own body (the browser checks, `tools/browser/play.cjs` and
 * `worldplay.cjs`): along its arrival track, then by the solver's moves (`solve`) from room to room, through each doorway and up each
 * stair, to each key, lever and the goal; stepping round what is in the way. Says whether it was won, the keys held, and the rooms
 * reached, or where it stuck.
 */
export function playthrough(h: PlayHost, track: [number, number][]): { won: boolean; keys?: string[]; log: string[] } {
  const site = h.site as Site, game = h.game, pos = () => h.at();
  const log: string[] = [];
  const walkTo = (tx: number, tz: number, reach: number): boolean => {
    let lastX = pos().x, lastZ = pos().z, sidestep = 0, turn = 1, tries = 0;
    // (Time enough to go round what is in the way, and more for a long way: a town's waterfront runs for a hundred metres and more
    // between two points of its track, which at a walk takes longer than the rest allows.)
    const budget = 2600 + Math.ceil(Math.hypot(tx - lastX, tz - lastZ) * 25);
    for (let i = 0; i < budget; i++) {
      if (Math.hypot(tx - pos().x, tz - pos().z) < reach) { h.stop(); return true; }
      h.step(tx, tz, sidestep > 0 ? turn : 0);
      sidestep--;
      if (i % 45 === 44) {
        // Not getting anywhere: something is in the way, so step round it.
        if (Math.hypot(pos().x - lastX, pos().z - lastZ) < 0.25) {
          tries++;
          if (tries % 3 === 0) turn = -turn;
          sidestep = 30 + 25 * (tries % 3);
        }
        lastX = pos().x; lastZ = pos().z;
      }
    }
    h.stop();
    return false;
  };
  /**
   * To something in the room the body is in: straight, or round by one corner of the room or two, as one goes round what stands in
   * the middle of it (the spire on a tower's top, a stair's well).
   */
  const reachIn = (here: number, tx: number, tz: number, reach: number): boolean => {
    if (walkTo(tx, tz, reach)) return true;
    const p = site.places[here], cs = [[p.x0 + 0.7, p.z0 + 0.7], [p.x1 - 0.7, p.z0 + 0.7], [p.x1 - 0.7, p.z1 - 0.7], [p.x0 + 0.7, p.z1 - 0.7]];
    const near = cs.map((c, k) => ({ c, k, d: Math.hypot(c[0] - pos().x, c[1] - pos().z) })).sort((a, b) => a.d - b.d);
    for (const { c, k } of near) {
      if (!walkTo(c[0], c[1], 0.5)) continue;
      if (walkTo(tx, tz, reach)) return true;
      // (Each way round from that corner, back at it first: the walk that failed has left the body wherever it was stopped, and from
      // there the next corner may be no better reached than the thing itself. On a town's tower top, with the well of its stair on one
      // side of the spire and the walk past it too narrow, the head of the stair is reached only round the other side.)
      for (const step of [1, 3]) { const n = cs[(k + step) % 4]; if (walkTo(c[0], c[1], 0.5) && walkTo(n[0], n[1], 0.5) && walkTo(tx, tz, reach)) return true; }
    }
    return false;
  };
  // Up the track from where the player arrives to the meadow.
  for (const [tx, tz] of track) {
    if (!walkTo(tx, tz, 1.2)) { log.push(`stuck on the track at (${pos().x.toFixed(1)}, ${pos().z.toFixed(1)})`); return { won: false, log }; }
  }
  let at = site.start;
  for (const m of solve(site).moves) {
    const w = site.ways[m.way];
    const a = site.places[w.a];
    if (w.kind === 'stair') {
      const path = at === w.a ? stairPath(site, w) : [...stairPath(site, w)].reverse(), far = path[path.length - 1];
      // (To its first point round whatever stands in the room, a spire on a tower's top; then along it.)
      if (!path.every(([x, z], i) => (i === 0 ? reachIn(at, x, z, 0.3) : walkTo(x, z, 0.3)))) { log.push(`stuck on the stair from ${site.places[at].name} to ${site.places[m.to].name}`); return { won: false, log }; }
      // Off the end of the stair and onto the floor beside it, as anyone would, before going on: otherwise whoever
      // has just come up makes for the next door across the well and goes straight back down it.
      // (Away from the wall the flight ends against: for a stair round the walls, its last leg's going up, its first's coming down.)
      const legs = w.round ? roundStair(site, w).legs : [], endSide = !w.round ? w.side : at === w.a ? legs[legs.length - 1].side : legs[0].side;
      const off = { n: [0, 1.5], s: [0, -1.5], e: [-1.5, 0], w: [1.5, 0] }[endSide];
      walkTo(far[0] + off[0], far[1] + off[1], 0.4);
      at = m.to;
      const kept = h.anchors?.get(at);
      if (kept && game.things.some((k) => !k.taken && k.item.place === at) && !reachIn(at, kept.x, kept.z, 1.0)) { log.push(`could not reach what is kept in the ${site.places[at].name}`); return { won: false, log }; }
      log.push(`${site.places[at].name}${m.events.length ? ` (${m.events.join(', ')})` : ''}`);
      continue;
    }
    const n = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[w.side];
    const alongX = w.side === 'n' || w.side === 's';
    const wallA = w.side === 'n' ? a.z0 : w.side === 's' ? a.z1 : w.side === 'e' ? a.x1 : a.x0;
    const inA = wallA - (alongX ? n[1] : n[0]) * 0.8;
    const inB = wallA + (alongX ? n[1] : n[0]) * (site.wallThickness + 0.8);
    const [near, far] = at === w.a ? [inA, inB] : [inB, inA];
    const point = (v: number) => (alongX ? [w.at, v] : [v, w.at]);
    // Straight to the doorway if that works; if something stands in the way (a stair against
    // the wall, as a rule), by way of the middle of the room, or of a point a stride in from the door.
    const here = site.places[at], inward = point(near + (near - far) * 0.7);
    const toDoor = () => walkTo(point(near)[0], point(near)[1], 0.3);
    // (Then by each corner of the room in turn, nearest way round first: a room with tables
    // down the middle is walked round, not through.)
    const corners = [[here.x0 + 1.1, here.z0 + 1.1], [here.x1 - 1.1, here.z0 + 1.1], [here.x0 + 1.1, here.z1 - 1.1], [here.x1 - 1.1, here.z1 - 1.1]]
      .map(([x, z]) => ({ x, z, round: Math.hypot(x - pos().x, z - pos().z) + Math.hypot(x - point(near)[0], z - point(near)[1]) }))
      .sort((p, q) => p.round - q.round);
    const attempt = () => (toDoor() || (walkTo((here.x0 + here.x1) / 2, (here.z0 + here.z1) / 2, 0.8) && toDoor()) || (walkTo(inward[0], inward[1], 0.6) && toDoor())
      || corners.some((c) => walkTo(c.x, c.z, 0.7) && toDoor())) && walkTo(point(far)[0], point(far)[1], 0.3);
    let ok = attempt();
    if (!ok) {
      // Found on another storey than the one being walked (down a stairwell, say): back by the stair, and once more.
      const now = placeAt(site, pos().x, pos().z, pos().y);
      const stair = now && now.id !== at ? site.ways.find((q) => q.kind === 'stair' && ((q.a === now.id && q.b === at) || (q.b === now.id && q.a === at))) : undefined;
      if (stair) {
        const ends = stairEnds(site, stair), [from, to] = stair.a === now!.id ? [ends.foot, ends.head] : [ends.head, ends.foot];
        ok = walkTo(from[0], from[1], 0.3) && walkTo(to[0], to[1], 0.3) && attempt();
      }
    }
    if (!ok) { log.push(`stuck going from ${site.places[at].name} to ${site.places[m.to].name}`); return { won: false, log }; }
    at = m.to;
    for (const l of game.levers) {
      if (!l.thrown && l.lever.place === at && !reachIn(at, l.at.x, l.at.z, 0.9)) { log.push(`could not reach the lever in the ${site.places[at].name}`); return { won: false, log }; }
    }
    // Give a rising gate time to clear before walking on.
    for (let i = 0; i < 100; i++) h.rules();
    const anchor = h.anchors?.get(at);
    if (anchor && (at === site.goal || game.things.some((k) => !k.taken && k.item.place === at))) {
      if (!reachIn(at, anchor.x, anchor.z, 1.0)) { log.push(`could not reach what is kept in the ${site.places[at].name}`); return { won: false, log }; }
    }
    log.push(`${site.places[at].name}${m.events.length ? ` (${m.events.join(', ')})` : ''}`);
  }
  return { won: game.won, keys: [...game.keys], log };
}
