import { type Mesh, PointLight, type Scene, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { CAVE, type CaveSite, type CaveSpot, caveBox, deepDoorOf, dungeonOf, findCaveSite, type HeightAt, inCaveGround, inCaveHole, type OpenAt, sitePoint } from '../core/cave';
import { planDeeps } from '../core/deeps';
import { Cave } from '../render/cave';
import { Deeps } from '../render/deeps';
import type { DeepsPlanOf, DungeonPlanOf } from '../maps/underPlan';
import { SunPicture } from '../render/sunShadow';
import type { WorldColliders } from './body';

/**
 * The caves in the world's hillsides as the walk page has them (`core/cave.ts`, `render/cave.ts`): found roughly beside the ways when
 * they are laid (`caveSpots`), each laid exactly once the land at a metre has come in about its spot (`findCaveSite`), and its camp then
 * levelled into the land and the hole behind its mouth cut (the page makes that land again with it: `onLaid`); built once the land is
 * in again and the walker near, its stone added to what the body walks on (`WorldColliders.others`); let go of when the walker has gone
 * on, kept laid.
 *
 * And the deeps between a pair of them (`core/deeps.ts`, `render/deeps.ts`): two caves a short way apart, their dungeons each with a way
 * out cut toward the other, and the way under the land between those doors planned once both are laid, and built while the walker is
 * near either; walked by the body on a floor of its own (`Deeps.solid`), carried by their lifts, put back on the ways if it falls.
 */

/** How near a cave's spot the walker comes for it to be laid exactly; for it to be built; and how far off it is let go of again. */
const LAY = 500, BUILD = 240, LET_GO = 360;
/** How far about a spot the land at a metre must be in before it is laid on it. */
const AROUND = 90;
/**
 * The layer every cave and the deeps are drawn on as well as the first (`buried`): while the eye is shut in under the land, the camera
 * draws this layer alone, and nothing of the world above, which could not be seen from there and was more than a million triangles.
 */
export const UNDER_LAYER = 5;
/** How long a paired cave waits for its partner to be laid before it is built without a way to the deeps, milliseconds. */
const WAIT = 30000;
/** How long the deeps are made for in a frame, milliseconds, while the walker is not yet in either of their caves. */
const MAKING = 4;
/** How near the way out to the deeps in either cave the walker may come before what is left of them is made at once. */
const HURRY = 15;

interface Entry {
  spot: CaveSpot; n: number; state: 'spot' | 'laid' | 'none'; site?: CaveSite; cave?: Cave; bvh?: MeshBVH; room?: number; ms?: number; waiting?: number; alone?: boolean;
  /** Whether the walker has been to it (its camp or inside), and opened its chest: kept for the map, and the chest open again when it is built again. */
  visited?: boolean; opened?: boolean;
}
/** A pair's deeps: the two caves' numbers, the plan once laid (none if the two doors could not be had), and, built, the deeps and their body. */
interface Pair {
  a: Entry; b: Entry; state: 'waiting' | 'planned' | 'none'; deeps?: Deeps; bvh?: MeshBVH; plan?: ReturnType<typeof planDeeps>;
  /** The deeps being made, a step at a time (`Deeps.steps`), the time spent on them so far and over how many frames. */
  making?: { deeps: Deeps; steps: Generator<void, void, void>; ms: number; frames: number; hurried?: boolean };
  ms?: { plan?: number; build?: number; frames?: number; last?: number; hurried?: boolean }; piece?: string; lifts?: { bvh: MeshBVH; at: number }[];
  /** Whether the walker has been in them (drawn on the world's map from then), and which of their chests it opened (open again when they are made again). */
  walked?: boolean; opened?: Set<number>;
}

export interface CaveSay { said?: string }
/** What the walker has done in the caves, as kept in the browser (`WorldCaves.progress`). */
export interface CaveProgress { caves?: Record<string, { visited: boolean; opened: boolean }>; deeps?: Record<string, { walked: boolean; opened: number[] }> }

export class WorldCaves {
  /** The light carried in by the walker, and the campfire's: one pair for every cave, lighting only the caves' own stone. */
  readonly lantern = new PointLight(0xffc690, 0, 20, 1.6);
  readonly fire = new PointLight(0xff9440, 0, 24, 2);
  private readonly list: Entry[];
  private readonly pairs: Pair[] = [];
  /** The caves laid so far, in the world's coordinates, for the squares to level and cut. */
  readonly sites: CaveSite[] = [];
  /** Told when a cave is laid: the land it changes is to be made again (`caveBox`). */
  onLaid: (site: CaveSite, box: [number, number, number, number]) => void = () => {};
  /** Told when a cave is built or let go of: what casts the sun's shadow has changed. */
  onBuilt: () => void = () => {};
  private inside = false;
  private wasIn = -1;
  /** Where the body stood a step ago (for keeping it off a lift's well while the lift comes). */
  private last = new Vector3(Infinity, 0, 0);

  constructor(spots: CaveSpot[], private readonly o: {
    scene: Scene; colliders: WorldColliders; heightAt: HeightAt; open: OpenAt;
    /** The land's height far and wide, the same however much of the land at a metre is in: what the deeps keep under. */
    lattice: HeightAt;
    /** Whether all the land at a metre under a stretch of ground is in. */
    landIn: (x0: number, z0: number, x1: number, z1: number) => boolean;
    seed: string; cover: [number, number, number]; asked?: string[];
    /** Another seed for every pair's deeps than their own (`?deeps=`), to try others. */
    deepsSeed?: string;
  }) {
    this.list = spots.map((spot, k) => ({ spot, n: k + 1, state: 'spot' }));
    spots.forEach((s, k) => { if (s.pair !== undefined && s.pair > k) this.pairs.push({ a: this.list[k], b: this.list[s.pair], state: 'waiting' }); });
  }

  /** Whether a point is in a cave's hole, or within `by` of it: no land drawn there, and the body not held by it. */
  inHole(x: number, z: number, by = 0): boolean { for (const c of this.sites) if (inCaveHole(c, x, z, by)) return true; return false; }
  /** Whether a point is a cave's camp or under its mound: nothing grows there, and no tree stands within `by` of it. */
  ground(x: number, z: number, by = 0): boolean { for (const c of this.sites) if (inCaveGround(c, x, z, by)) return true; return false; }
  /** Whether a point is inside a cave built (in its tunnel or its dungeon) or in the deeps, under the land: the body there is under the land's height. */
  under(x: number, y: number, z: number): boolean {
    for (const e of this.list) if (e.cave && e.cave.inside(x, z)) { const f = e.cave.floorUnder(x, z); if (f !== null && y < f + 6) return true; }
    for (const p of this.pairs) if (p.deeps?.holds(x, y, z)) return true;
    return false;
  }
  /** The floor of a cave built under a point, if it is inside one. */
  floorAt(x: number, z: number): number | null { for (const e of this.list) if (e.cave && e.cave.inside(x, z)) return e.cave.floorUnder(x, z); return null; }
  /** How far into a cave's dark a point is, 0 to 1. */
  darkness(p: Vector3): number { let d = 0; for (const e of this.list) if (e.cave) d = Math.max(d, e.cave.darkness(p)); return d; }

  /**
   * The body at `p` a step on, before the page's own keeping of it (`Player.constrain`): carried by a lift of the deeps (on its platform,
   * still: the body's own fall and step undone), kept off a lift's well while the lift comes, or put back on the ways if it has fallen
   * from them. Gives back whether it is in the deeps or a cave, under the land, where the page is not to lift it onto the land.
   */
  hold(p: Vector3, velocity: Vector3): boolean {
    const from = this.last.x === Infinity ? p.clone() : this.last;
    let under = false;
    for (const pair of this.pairs) {
      const d = pair.deeps;
      if (!d) continue;
      const ride = d.carried;
      if (ride) { p.copy(ride); velocity.set(0, 0, 0); under = true; break; }
      if (!d.holds(p.x, p.y, p.z) && !d.holds(from.x, from.y, from.z)) continue;
      under = true;
      d.keepOff(p, from);
      const back = d.rescue(p.x, p.y, p.z);
      if (back) { p.copy(back); velocity.set(0, 0, 0); }
    }
    if (!under) under = this.under(p.x, p.y, p.z);
    this.last = p.clone();
    return under;
  }

  /**
   * A moment on, the walker at `me` (its feet), looking `ahead`: caves laid, built and let go of as it comes and goes, and the deeps
   * between pairs of them; the one it is in stepped (its flames, its smoke, the light carried in, the lifts); what is to be said, coming
   * to a cave's camp or into one of its rooms or the deeps' places, or to a chest.
   */
  update(me: Vector3, eye: Vector3, ahead: Vector3, seconds: number, dt: number): CaveSay {
    const say: CaveSay = {}, now = performance.now();
    const near = (e: Entry, r: number) => Math.hypot(me.x - e.spot.x, me.z - e.spot.z) < r;
    const partner = (e: Entry) => (e.spot.pair === undefined ? undefined : this.list[e.spot.pair]);
    // (One long piece of work to a frame: a cave laid, or built, or a pair's deeps planned. Two caves laid and their deeps planned in one
    // frame held it for a third of a second.)
    let spent = false;
    for (const e of this.list) {
      const d = Math.hypot(me.x - e.spot.x, me.z - e.spot.z), mate = partner(e);
      // (Laid when the walker comes near it, or near its partner, which waits for it.)
      if (e.state === 'spot' && !spent && (d < LAY || (mate && near(mate, LAY))) && this.o.landIn(e.spot.x - AROUND, e.spot.z - AROUND, e.spot.x + AROUND, e.spot.z + AROUND)) {
        // (Laid on the land as it is drawn, before its own levelling: the squares about it were made without it.)
        // (Its dungeon's seed from where it is: from its number alone, seeds alike but for their last letter gave dungeons alike.)
        const t0 = performance.now(), site = findCaveSite(e.spot, this.o.heightAt, this.o.open, e.n, `${this.o.seed} cave ${Math.round(e.spot.x)} ${Math.round(e.spot.z)}`);
        e.ms = performance.now() - t0;
        spent = true;
        if (!site) { e.state = 'none'; continue; }
        e.site = site; e.state = 'laid';
        this.sites.push(site);
        this.onLaid(site, caveBox(site));
        continue;
      }
      const site = e.site;
      if (e.state !== 'laid' || !site) continue;
      if (!e.cave && d < BUILD && !spent) {
        // (Once the land is in again, levelled: the camp at the mouth's height.)
        const b = caveBox(site);
        // (Looked for before the mouth as well as at the camp's middle, where the land's own height is about the camp's anyway: before the
        // mouth, cut into a slope, it is not.)
        const apron = sitePoint(site, -1, 0);
        if (!this.o.landIn(b[0], b[1], b[2], b[3]) || Math.abs(this.o.heightAt(site.camp.x, site.camp.z) - site.y0) > 0.05 || Math.abs(this.o.heightAt(apron.x, apron.z) - site.y0) > 0.05) continue;
        // (A paired cave's dungeon has its way out to the deeps cut toward its partner: so not built until that one is laid, or has
        // found no place; or, waited for too long, without it.)
        if (mate && mate.state === 'spot' && !e.alone) { e.waiting ??= now; if (now - e.waiting < WAIT) continue; e.alone = true; }
        const toward = mate?.state === 'laid' && !e.alone ? mate.site!.mouth : undefined;
        const t0 = performance.now();
        e.cave = new Cave(site, this.o.heightAt, this.o.cover, this.o.asked ?? [], { lantern: this.lantern, fire: this.fire }, toward);
        // (What of it casts the sun's shadow drawn into the finer picture from the sun about the walker too, as a place's is: else beyond
        // the near square the cave threw none.)
        e.cave.group.traverse((m) => { if ((m as Mesh).isMesh && m.castShadow) m.layers.enable(SunPicture.LAYER); });
        e.cave.group.traverse((m) => m.layers.enable(UNDER_LAYER));
        e.bvh = new MeshBVH(e.cave.solid());
        this.o.colliders.others.push(e.bvh);
        this.o.scene.add(e.cave.group);
        if (e.opened) e.cave.openChest();
        e.ms = performance.now() - t0;
        spent = true;
        this.onBuilt();
      } else if (e.cave && d > LET_GO && !this.inDeepsOf(e, me)) this.letGo(e);
    }
    for (const p of this.pairs) spent = this.stepPair(p, me, spent) || spent;
    // The cave the walker is at, stepped; the lights set where it wants them: the one it is in, or else the nearest built. (Caves may be
    // built two at a time, a pair the deeps join lying 180 metres apart; the first of them in the list was stepped, and in the other no
    // chest opened and no room was named.)
    let at = this.list.find((e) => e.cave?.inside(me.x, me.z));
    for (const e of at ? [] : this.list) if (e.cave && near(e, BUILD) && (!at || Math.hypot(me.x - e.spot.x, me.z - e.spot.z) < Math.hypot(me.x - at.spot.x, me.z - at.spot.z))) at = e;
    if (at?.cave) {
      const c = at.cave, dark = c.darkness(me.clone().setY(me.y + 1));
      c.update(dt, seconds, eye, me, smooth(dark * 1.4), ahead);
      const inCamp = c.inCamp(me.x, me.z);
      if (inCamp && !this.inside && this.wasIn !== at.n) { this.wasIn = at.n; say.said = `${c.title.name}: ${c.title.about}.`; }
      this.inside = inCamp || c.inside(me.x, me.z);
      if (this.inside) at.visited = true;
      const room = c.roomAt(me.x, me.z);
      if (room && room.i !== at.room) { at.room = room.i; say.said = `${room.note}.`; }
      if (!c.chest.opened && c.chest.at.distanceTo(me) < 1.8) { c.openChest(); at.opened = true; say.said = 'You open the chest: it is full of gold.'; }
    } else { this.inside = false; this.lantern.intensity = 0; this.fire.intensity = 0; }
    // The deeps the walker is in, or a cave of whose pair it is in: stepped, drawn, the light carried in; their lifts, their chests,
    // and the name of each place in them as it is come into.
    for (const p of this.pairs) {
      const d = p.deeps;
      if (!d) continue;
      const inDeeps = d.holds(me.x, me.y, me.z), inCave = [p.a, p.b].some((e) => e.cave?.inside(me.x, me.z));
      d.group.visible = inDeeps || inCave || !!d.carried;
      if (!d.group.visible) continue;
      d.update(seconds, eye, me);
      const s = d.nearest(me.x, me.z, me.y).s, lift = d.stepLifts(dt, inDeeps ? { x: me.x, y: me.y, z: me.z, s } : null);
      this.liftBodies(p);
      if (lift?.said) say.said = `${lift.said}.`;
      if (!inDeeps && !d.carried) continue;
      // (What of them is come near, for their plan in the corner; and that they have been walked, for the world's map.)
      p.walked = true;
      d.see(s);
      // (The lantern carried, held a little ahead, as in a cave.)
      this.lantern.position.copy(me).addScaledVector(ahead, 1.4).setY(me.y + 2.5);
      this.lantern.intensity = 5 * (0.92 + 0.08 * Math.sin(seconds * 9.1));
      const piece = d.pieceAt(s)?.name;
      if (piece && piece !== p.piece) { p.piece = piece; say.said = `${piece[0].toUpperCase()}${piece.slice(1)}.`; }
      d.chests.forEach((c, i) => { if (!c.opened && c.at.distanceTo(me) < 1.8) { d.openChest(i); (p.opened ??= new Set()).add(i); say.said = 'You open a chest: coins, and a little gold.'; } });
    }
    this.lantern.updateMatrixWorld(); this.fire.updateMatrixWorld();
    return say;
  }

  /** Each lift's platform among what the body stands on, made again where it has moved. */
  private liftBodies(p: Pair) {
    const d = p.deeps;
    if (!d) return;
    p.lifts ??= [];
    d.liftsAt.forEach((at, i) => {
      const was = p.lifts![i];
      if (was && Math.abs(was.at - at) < 1e-4) return;
      if (was) { const j = this.o.colliders.others.indexOf(was.bvh); if (j >= 0) this.o.colliders.others.splice(j, 1); }
      const bvh = new MeshBVH(d.liftSolid(i));
      this.o.colliders.others.push(bvh);
      p.lifts![i] = { bvh, at };
    });
  }
  /** Whether an eye at `eye` is shut in under the land, where nothing of the world above can be seen: in the deeps, or in a dungeon out of sight of its mouth. */
  buried(eye: Vector3): boolean {
    for (const p of this.pairs) if (p.deeps?.holds(eye.x, eye.y - 1.6, eye.z)) return true;
    for (const e of this.list) if (e.cave?.shutIn(eye)) return true;
    return false;
  }
  /** Whether the walker is in the deeps of a cave's pair (so that the cave, which they lead back into, is kept). */
  private inDeepsOf(e: Entry, me: Vector3): boolean { return this.pairs.some((p) => (p.a === e || p.b === e) && !!p.deeps?.holds(me.x, me.y, me.z)); }

  /**
   * A pair's deeps planned once both its caves are laid and their dungeons built with their ways out, built while the walker is near
   * either, let go of when it has gone. Planned only in a frame where nothing else long was done (`spent`); gives back whether they were.
   */
  private stepPair(p: Pair, me: Vector3, spent: boolean): boolean {
    const near = (e: Entry, r: number) => Math.hypot(me.x - e.spot.x, me.z - e.spot.z) < r;
    if (p.state === 'waiting') {
      if (p.a.state === 'none' || p.b.state === 'none' || p.a.alone || p.b.alone) { p.state = 'none'; return false; }
      if (spent || p.a.state !== 'laid' || p.b.state !== 'laid' || !(near(p.a, BUILD) || near(p.b, BUILD))) return false;
      // (The doors as the two dungeons are laid, each with its way out toward the other: the same as the caves built draw.)
      const asked = this.o.asked ?? [], da = deepDoorOf(p.a.site!, dungeonOf(p.a.site!, asked, p.b.site!.mouth)), db = deepDoorOf(p.b.site!, dungeonOf(p.b.site!, asked, p.a.site!.mouth));
      if (!da || !db) { p.state = 'none'; return true; }
      // (Under the world's lattice, less a little: the land at a metre stands a metre or two off it, and is not in everywhere the deeps go.)
      const t0 = performance.now();
      p.plan = planDeeps([da, db], (x, z) => this.o.lattice(x, z) - 3, this.o.deepsSeed ?? `${this.o.seed} deeps ${p.a.n} ${p.b.n}`);
      p.ms = { plan: performance.now() - t0 };
      p.state = 'planned';
      return true;
    }
    if (p.state !== 'planned' || !p.plan) return false;
    const want = near(p.a, BUILD) || near(p.b, BUILD) || !!p.deeps?.holds(me.x, me.y, me.z);
    if (want && !p.deeps) {
      // (Made a little each frame, `MAKING` milliseconds' worth, while the walker comes on through the cave: made at once, they stopped
      // it for a second and a half. Near the way out to them in either cave, where it could walk out into them before they are, made at
      // once: anywhere in the cave, one who walked straight in met a frame of a third of a second.)
      const t0 = performance.now();
      if (!p.making) { const deeps = new Deeps(p.plan, { lantern: this.lantern, fire: this.fire }); p.making = { deeps, steps: deeps.steps(), ms: 0, frames: 0 }; }
      const hurry = [p.a, p.b].some((e) => { const door = e.cave?.deepDoor(); return !!door && e.cave!.inside(me.x, me.z) && Math.hypot(me.x - door.x, me.z - door.z) < HURRY; });
      let done = false;
      while (!done && (hurry || performance.now() - t0 < MAKING)) done = !!p.making.steps.next().done;
      p.making.ms += performance.now() - t0; p.making.frames++;
      if (hurry) p.making.hurried = true;
      if (!done) return false;
      const t1 = performance.now();
      p.deeps = p.making.deeps;
      for (const i of p.opened ?? []) p.deeps.openChest(i);
      p.deeps.group.visible = false;
      p.deeps.group.traverse((m) => m.layers.enable(UNDER_LAYER));
      p.bvh = new MeshBVH(p.deeps.solid());
      this.o.colliders.others.push(p.bvh);
      this.o.scene.add(p.deeps.group);
      // (The time spent on them in all, and the most of it in any one frame: the last, which makes them what is drawn.)
      p.ms!.build = p.making.ms + performance.now() - t1; p.ms!.frames = p.making.frames; p.ms!.last = performance.now() - t0; p.ms!.hurried = p.making.hurried;
      p.making = undefined;
      this.liftBodies(p);
      return false;
    } else if (!want && p.making && !near(p.a, LET_GO) && !near(p.b, LET_GO)) {
      // (Gone on before they were made: what was laid is let go of, nothing of it yet on the card.)
      p.making = undefined;
    } else if (!want && p.deeps && !near(p.a, LET_GO) && !near(p.b, LET_GO)) {
      this.o.scene.remove(p.deeps.group);
      p.deeps.dispose();
      const k = this.o.colliders.others.indexOf(p.bvh!);
      if (k >= 0) this.o.colliders.others.splice(k, 1);
      for (const q of p.lifts ?? []) { const j = this.o.colliders.others.indexOf(q.bvh); if (j >= 0) this.o.colliders.others.splice(j, 1); }
      p.deeps = undefined; p.bvh = undefined; p.piece = undefined; p.lifts = undefined;
    }
    return false;
  }

  private letGo(e: Entry) {
    if (!e.cave) return;
    this.o.scene.remove(e.cave.group);
    e.cave.group.traverse((o) => {
      const m = o as unknown as { geometry?: { dispose(): void }; material?: { dispose(): void } | { dispose(): void }[] };
      m.geometry?.dispose();
      for (const x of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) x.dispose();
    });
    e.cave.dispose();
    const k = this.o.colliders.others.indexOf(e.bvh!);
    if (k >= 0) this.o.colliders.others.splice(k, 1);
    e.cave = undefined; e.bvh = undefined; e.room = undefined;
    this.onBuilt();
  }

  /**
   * The plan for the corner while the walker at `me`, facing `yaw`, is under the land: of the deeps it is in, or of the dungeon whose
   * camp or inside it is in; none elsewhere.
   */
  planAt(me: Vector3, yaw: number): { dungeon: DungeonPlanOf } | { deeps: DeepsPlanOf } | null {
    for (const p of this.pairs) if (p.deeps && (p.deeps.holds(me.x, me.y, me.z) || p.deeps.carried)) return { deeps: p.deeps.planOf(me.x, me.z, yaw) };
    for (const e of this.list) if (e.cave && (e.cave.inside(me.x, me.z) || e.cave.inCamp(me.x, me.z))) return { dungeon: e.cave.planOf(me.x, me.z, yaw) };
    return null;
  }
  /**
   * What the walker has done in them, for the page to keep in the browser: by each cave's spot (where it was found, to the metre, which
   * stays the same for a world), whether it was been to and its chest opened; by each pair, whether its deeps were walked and which of
   * their chests were opened.
   */
  progress(): CaveProgress {
    const key = (e: Entry) => `${Math.round(e.spot.x)},${Math.round(e.spot.z)}`;
    return {
      caves: Object.fromEntries(this.list.filter((e) => e.visited || e.opened).map((e) => [key(e), { visited: !!e.visited, opened: !!e.opened }])),
      deeps: Object.fromEntries(this.pairs.filter((p) => p.walked || p.opened?.size).map((p) => [`${key(p.a)}|${key(p.b)}`, { walked: !!p.walked, opened: [...(p.opened ?? [])] }])),
    };
  }
  /** What was kept: given before the caves are built, their chests are opened as they are built (`update`, `buildDeeps`). */
  restore(kept: CaveProgress): void {
    const key = (e: Entry) => `${Math.round(e.spot.x)},${Math.round(e.spot.z)}`;
    for (const e of this.list) { const k = kept.caves?.[key(e)]; if (k) { e.visited = !!k.visited; e.opened = !!k.opened; } }
    for (const p of this.pairs) { const k = kept.deeps?.[`${key(p.a)}|${key(p.b)}`]; if (k) { p.walked = !!k.walked; if (Array.isArray(k.opened) && k.opened.length) p.opened = new Set(k.opened); } }
  }

  /** What the world's map shows of them: every cave by its mouth (or its spot, not yet laid), whether visited and its chest opened; and the way through the deeps walked. */
  marks(): { caves: { x: number; z: number; visited: boolean; opened: boolean }[]; deeps: [number, number][][] } {
    return {
      caves: this.list.filter((e) => e.state !== 'none').map((e) => ({ x: e.site?.mouth.x ?? e.spot.x, z: e.site?.mouth.z ?? e.spot.z, visited: !!e.visited, opened: !!e.opened })),
      deeps: this.pairs.filter((p) => p.walked && p.plan).map((p) => p.plan!.pts.slice(0, p.plan!.lines?.[0]?.s1 ?? p.plan!.pts.length)),
    };
  }

  /** What there is of them, for a script: each spot, whether laid, and what its dungeon is; and each pair's deeps. */
  report() {
    return {
      caves: this.list.map((e) => ({
        n: e.n, state: e.state, pair: e.spot.pair === undefined ? undefined : e.spot.pair + 1, spot: { x: Math.round(e.spot.x), z: Math.round(e.spot.z) }, built: !!e.cave, ms: e.ms === undefined ? undefined : Math.round(e.ms),
        site: e.site && { y0: +e.site.y0.toFixed(2), deep: +(e.site.y0 - e.site.deep).toFixed(1), length: +e.site.length.toFixed(1), holeTo: +e.site.holeTo.toFixed(1) },
        dungeon: e.cave?.counts,
      })),
      deeps: this.pairs.map((p) => ({
        caves: [p.a.n, p.b.n], state: p.state, built: !!p.deeps, making: !!p.making, ms: p.ms && { plan: Math.round(p.ms.plan ?? 0), build: p.ms.build === undefined ? undefined : Math.round(p.ms.build), frames: p.ms.frames, last: p.ms.last === undefined ? undefined : Math.round(p.ms.last), hurried: p.ms.hurried },
        metres: p.plan?.pts.length, through: p.plan?.lines[0]?.s1, sides: p.plan ? p.plan.lines.length - 1 : undefined,
        pieces: p.plan?.pieces.filter((q) => q.name).map((q) => `${q.name} (${q.kind}${q.up ? ', up' : ''})`), lifts: p.plan?.lifts.length, chests: p.plan?.chests.length,
        depth: p.plan && +(Math.min(p.a.site!.y0, p.b.site!.y0) - Math.min(...p.plan.floor)).toFixed(1),
      })),
    };
  }
  /** Cave `n` itself (`render/cave.ts`), once built, for looking into from the console or a tool. */
  caveOf(n: number): Cave | null { return this.list.find((q) => q.n === n)?.cave ?? null; }
  /** The deeps of cave `n`'s pair, once built, for looking into from the console. */
  deepsOf(n: number): Deeps | null { return this.pairs.find((q) => q.a.n === n || q.b.n === n)?.deeps ?? null; }
  /** The way from cave `n`'s camp to its chest, once it is built (`Cave.wayToChest`). */
  wayToChest(n: number): { x: number; z: number }[] | null { return this.list.find((q) => q.n === n)?.cave?.wayToChest() ?? null; }
  /**
   * The way through the deeps of cave `n`'s pair, as points, from its door to the other's (the way through, metre by metre; at a lift, its
   * top and its foot), once they are built: for a script to walk the body along.
   */
  deepsWay(n: number): { x: number; y: number; z: number; lift?: boolean }[] | null {
    const p = this.pairs.find((q) => q.a.n === n || q.b.n === n);
    if (!p?.plan || !p.deeps) return null;
    const P = p.plan, lifted = new Set(P.lifts.flatMap((l) => [l.top, l.foot])), out: { x: number; y: number; z: number; lift?: boolean }[] = [];
    const flip = p.b.n === n;
    for (let k = 0; k < P.lines[0].s1; k++) out.push({ x: P.pts[k][0], y: P.floor[k], z: P.pts[k][1], ...(lifted.has(k) ? { lift: true } : {}) });
    return flip ? out.reverse() : out;
  }
  /** Where to stand in cave `n` and which way to face (`Cave.spot`); before it is built, at its spot, the camp before it. */
  spot(n: number, where: 'camp' | 'gate' | 'tomb' | 'room' | 'stair' | 'exit' = 'camp', room = 0): { x: number; z: number; heading: number } | null {
    const e = this.list.find((q) => q.n === n);
    if (!e) return null;
    if (e.cave && where === 'exit') { const x = e.cave.insideExit(), d = e.cave.deepDoor(); return x && d ? { x: x.x, z: x.z, heading: Math.atan2(d.dx, d.dz) } : null; }
    if (e.cave && where !== 'exit') return e.cave.spot(where, room);
    const back = CAVE.campR - 0.5;
    return { x: e.spot.x - e.spot.ax * back, z: e.spot.z - e.spot.az * back, heading: Math.atan2(e.spot.ax, e.spot.az) };
  }
}

const smooth = (t: number) => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };
