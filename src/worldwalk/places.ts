import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, InstancedMesh, InterleavedBuffer, InterleavedBufferAttribute, Material, Mesh, Object3D, Ray, Scene, Vector3 } from 'three';
import { Game, GameUi } from '../app/game';
import type { BlockerFrame, Player } from '../app/player';
import type { Site } from '../core/site';
import type { DoorDesc, SceneDescription } from '../render/scene';
import { MeshBVH } from 'three-mesh-bvh';
import type { WebGPURenderer } from 'three/webgpu';
import { worldShelf, WorldShelf } from '../app/worldStore';
import { Hour, SKIES } from '../core/site';
import { Hole, holeAt } from '../core/stream';
import { WorldPlace } from '../core/world';
import { bake } from '../render/bake/bake';
import type { Atmosphere } from '../render/post';
import { intoSite, type PackedMesh, type PlaceGame, type PlaceLook, type PlacePack } from '../render/placePack';
import type { SiteFrame } from '../core/worldLand';
import { Birds } from '../render/birds';
import { Beacon } from '../render/beacon';
import { Flocks } from '../render/creatures';
import { Fireflies } from '../render/fireflies';
import { gatherTorches, Torch } from '../render/torch';
import type { SeaDesc } from '../render/scene';
import { makePaneMaterial, makePropMaterial, makeRockMaterial, makeSiteMaterial, makeStainedMaterial, setLamps, windowUniforms } from '../render/siteMaterial';
import { generateTextureSet } from '../render/textures';
import { BUILT_SURFACES, builtSurfaceSize, makeBuiltMaterials, makeWindowFor, type BuiltSurface } from '../render/builtMaterials';
import { Water } from '../render/water';
import { SunPicture } from '../render/sunShadow';
import placesWorker from '../worldmap/placesWorker?worker&url';
import { WorldColliders } from './body';
import { placeAt } from '../maps/plan';
import { cardsOf } from './dress';

/**
 * Places built into the world as the walker comes to them: step 2 of the world becoming the game (`docs/06-world.md`, *The world as
 * the game*). A place within `NEAR` of the walker is laid out and built in a worker of its own (`placesWorker.ts`, `packPlace`: the
 * world made there once, then the place meshed as the game meshes it, its far land left out, and turned into the world's coordinates);
 * here its meshes are made with the game's materials, a few a frame so that the picture does not stall, lit as the game lights what it
 * does not bake, and then its house baked as the game bakes it (`bake`, in workers). The world's land is cut away under the square the
 * place was laid over and brought to meet the place's at its edge (`Hole`, given to the squares' workers); nothing of the world grows
 * inside it; the body walks on and is stopped by the place's solid part (its tree of bounds made in the worker). Let go of again past
 * `FAR`. Layouts are kept in the browser as the world page keeps them (`worldStore.ts`), so that the game, entering the place, does
 * not lay it out again.
 *
 * Every kind: a valley head, a harbour town, an island and a mountain top. What a place has beyond the square of land it was laid over
 * is left out (a mountain top's far cairns stood on peaks the world has otherwise); an island's or a town's own sea is drawn in place of
 * the world's while it stands (`onSea`).
 */

/** How near a place must be to be built, and how far off it is let go of, metres from where it was found. */
const NEAR = 1500, FAR = 2300;
/**
 * How many places stand in the world at once, at most. (Three came within reach together on the route page's first world, two towns and a
 * valley head, sixteen million triangles: more than a modest machine holds. A nearer one wanted takes the place of the furthest, once
 * that one is in and is well further off than it, `YIELD` metres, so that walking between two the two are not built by turns.)
 */
const MOST = 2, YIELD = 300;
/**
 * Where under the body's foot a floor is looked for (`floorUnder`): its middle and four points six centimetres about it. Enough to
 * bridge the joints between a stone jetty's blocks, some seven centimetres, one of which runs down its middle wherever a course is two
 * blocks across, as the way along it does; and too little for the body to slip off a quay's edge (its foot's radius is 0.28) before
 * the sea's rule turns it back, as one looking further out let it, into the quay's stone, to fall through it.
 */
const FOOT: [number, number][] = [[0, 0], [0.06, 0], [-0.06, 0], [0, 0.06], [0, -0.06]];

/**
 * How a place's game stands: the keys held, the rooms found, the doors opened (by the way they stand in), the keys and finds taken, the
 * levers thrown, the hidden relic found, and whether its heart was reached. Plain lists, to be kept in the browser as they are.
 */
export interface PlaceState { keys: string[]; visited: number[]; open: number[]; taken: string[]; thrown: number[]; won: boolean; found?: number[]; secret?: boolean }
const stateOf = (g: Game): PlaceState => ({
  keys: [...g.keys], visited: [...g.visited], open: g.doors.filter((d) => d.open).map((d) => d.desc.way), taken: g.things.filter((t) => t.taken).map((t) => t.item.key),
  thrown: g.levers.filter((l) => l.thrown).map((l) => l.lever.opens), won: g.won, found: g.finds.flatMap((f, k) => (f.taken ? [k] : [])), secret: g.foundSecret,
});
/** The kinds of place built into the world. (A mountain top's sea of cloud under it is not drawn: in a world it would lie over all of it.) */
const KINDS: WorldPlace['kind'][] = ['valley', 'coast', 'island', 'mountain'];
/** How light each kind of surface is on the whole, for the bake (as the game has it). */
const MEAN_ALBEDO: Record<string, number> = { brick: 0.3, castle: 0.58, stone: 0.6, ashlar: 0.6, floor: 0.6, slate: 0.6, wood: 0.25, rock: 0.6, rockSheet: 0.6, scree: 0.45, bark: 0.3, barkAsh: 0.35, barkPine: 0.35, barkFir: 0.3, turf: 0.12, leaf: 0.1, redBrick: 0.3, buffBrick: 0.45 };

/** How bright the lamps and lit windows are at an hour, as the game has it (none by day). */
export const lampsAt = (hour: Hour) => (hour === 'night' ? 0.5 : hour === 'dusk' ? 0.55 : hour === 'sunset' ? 0.4 : 0);

/**
 * The street lamps' light on what is about them, switched on before anything is drawn when they are lit at the hour: whether a material
 * reads them is settled when it is first drawn (`setLamps`), and the places with lamps come later. Where they lie is given as places
 * come and go (`WorldPlaces`); until then, one lamp far off. Only where the card can read one more texture, as in the game.
 */
export function lightLamps(hour: Hour, room: number): void {
  if (lampsAt(hour) && room >= 20) setLamps([[1e7, 0, 1e7]], lampsAt(hour) * 16, true);
}

/** What lives and burns in a place standing in the world, made from its pack (`PlaceLife`): moved each frame, let go of with it. */
interface Living { birds: Birds | null; flocks: Flocks | null; torches: Torch[]; flames: Object3D | null; beacon: Beacon | null; fireflies: Fireflies | null }

/** A place's game as it is played in the world (`playing`): the rules, the group they are drawn in, and who stands in for the walker. */
interface Playing { game: Game; group: Group; proxy: { position: Vector3; blockers: Player['blockers'] }; frame: BlockerFrame }

interface Built {
  spec: string; place: WorldPlace; pack: PlacePack;
  meshes: (Mesh | InstancedMesh)[]; cards: InstancedMesh[]; water: Water | null; bvh: MeshBVH; life: Living | null; play: Playing | null;
  /** The meshes still to be made and put in, a few a frame; and how the bake goes. */
  todo: PackedMesh[]; baked: 'waiting' | 'baking' | 'done' | 'failed';
}

export class WorldPlaces {
  /** How many places let go of have been collected, for checking that none is held on to (`letGo`). */
  static collected = 0;
  private static readonly gone = new FinalizationRegistry<string>(() => { WorldPlaces.collected++; });
  private worker: Worker | null = null;
  private queue: { build?: string[]; only?: string[] }[] = [];
  private busy = false;
  private built = new Map<string, Built>();
  private asked = new Set<string>();
  private materials: Record<string, Material> | null = null;
  private painting: Promise<void> | null = null;
  private shelf: Promise<WorldShelf | null>;
  private keeping: Promise<unknown> = Promise.resolve();
  /** What is being done, for the page's panel. */
  status = '';
  /** The walker's body, whose position the places' games read and whose blocks their shut doors are (`playing`). */
  player: Player | null = null;
  /** Called with each place's layout as it comes, whether built or only laid out (for the route page's ink map and links). */
  onSite: ((kind: string, n: number, site: unknown) => void) | null = null;
  /** Called when the holes change: the page makes again the squares and what grows about them. */
  onHoles: ((changed: Hole) => void) | null = null;
  /** A sheep or a goat of a place's bleating, as near as it is (0 to 1): for the sound. */
  onBleat: ((near: number, goat: boolean) => void) | null = null;
  /** What the places are made of, once painted: for the ferry's boat. */
  get surfaces(): Record<string, Material> | null { return this.materials; }
  /** Called with a place's own sea when one with a sea stands, and with nothing when it goes. */
  onSea: ((sea: SeaDesc | null) => void) | null = null;
  private t0 = performance.now();

  constructor(private readonly o: { seed: string; size?: { x: number; z: number }; most?: number; scene: Scene; renderer: WebGPURenderer; lamps?: boolean; keep?: boolean; ui?: (place: string) => GameUi; colliders: WorldColliders; places: WorldPlace[]; hour: Hour; season: string; winterAbove?: number; texSize: number; turf: Material; turfs?: Partial<Record<WorldPlace['kind'], Material>>; sunDir: Vector3; atmosphere: Atmosphere }) {
    this.shelf = worldShelf(o.seed);
  }

  /** The holes of the places standing in the world now. */
  holes(): Hole[] { return [...this.built.values()].filter((b) => b.todo.length === 0).map((b) => b.pack.hole); }
  /** Whether a point lies inside a place standing in the world (so that its own land, not the world's, is under it). */
  inside(x: number, z: number, by = 0): boolean { for (const b of this.built.values()) if (b.todo.length === 0 && holeAt(b.pack.hole, x, z).out < -by) return true; return false; }
  /** How each place's game stood when the place was last let go of (or as it was kept in the browser, `restore`), by place. */
  private readonly games = new Map<string, PlaceState>();
  /**
   * How every place's game stands: those let go of as they were left, those standing as they are now. For the page to keep in the
   * browser, so that a reload, or coming back another day, finds the doors as they were opened and the keys still held.
   */
  states(): Record<string, PlaceState> {
    const out: Record<string, PlaceState> = Object.fromEntries(this.games);
    for (const [spec, b] of this.built) if (b.play) out[spec] = stateOf(b.play.game);
    return out;
  }
  /**
   * For a script playing a place through (`playthrough`): its game, its plan, what is kept in its rooms, its arrival, and its frame;
   * and a step of its rules with the walker where it is now. Nothing until it stands with its game.
   */
  playOf(spec: string): { game: Game; site: PlaceGame['site']; anchors: Map<number, Vector3>; arrival: PlaceGame['arrival']; frame: SiteFrame; dy: number; rules(me: Vector3, dt: number, t: number): void } | null {
    const b = this.built.get(spec), play = b?.play;
    // (Not until it stands whole: its game comes before the last of its meshes, and till then nothing of it holds the body, which falls.)
    if (!b || !play || b.todo.length) return null;
    const g = b.pack.game, f = b.pack.life.frame;
    return {
      game: play.game, site: g.site, anchors: new Map(g.anchors.map(([id, x, y, z]) => [id, new Vector3(x, y, z)])), arrival: g.arrival, frame: f, dy: play.frame.dy,
      rules: (me, dt, t) => { const [sx, sz] = intoSite(f, me.x, me.z); play.proxy.position.set(sx, me.y - play.frame.dy, sz); play.game.update(dt, t); },
    };
  }
  /** Games as they were kept: each place's goes on from there when it is built (`playing`). */
  restore(states: Record<string, PlaceState>): void { for (const [spec, st] of Object.entries(states)) if (st && Array.isArray(st.keys)) this.games.set(spec, st); }
  /** The sites laid out, by place (`valley1`): for the plan of the place one is in. */
  readonly sites = new Map<string, Site>();
  /** The place standing whose land a point is in: which it is, its site and frame, and its game, if it has one. */
  here(x: number, z: number): { spec: string; site: Site; frame: SiteFrame; game: Game | null } | null {
    for (const [spec, b] of this.built) {
      if (b.todo.length || holeAt(b.pack.hole, x, z).out >= 0) continue;
      const site = this.sites.get(spec);
      if (site) return { spec, site, frame: b.pack.life.frame, game: b.play?.game ?? null };
    }
    return null;
  }
  /** Whether a point stands in one of a place's rooms under a roof (not its court, nor out of doors): for the sound, which is a room's there. */
  roofed(x: number, y: number, z: number): boolean {
    for (const b of this.built.values()) {
      if (b.todo.length || holeAt(b.pack.hole, x, z).out >= 0) continue;
      const f = b.pack.life.frame, [sx, sz] = intoSite(f, x, z), q = placeAt(b.pack.game.site as Site, sx, sz, y - (f.base - f.floor));
      return !!q && q.role !== 'approach' && q.roof !== 'sky';
    }
    return false;
  }
  /** The height of a place's ground under a point, looking down from `from`: for a walker a place has come to stand under. */
  groundAt(x: number, z: number, from: number): number | null {
    const ray = new Ray(new Vector3(x, from, z), new Vector3(0, -1, 0));
    for (const b of this.built.values()) if (b.todo.length === 0 && holeAt(b.pack.hole, x, z).out < 0) { const hit = b.bvh.raycastFirst(ray, DoubleSide); if (hit) return hit.point.y; }
    return null;
  }
  /**
   * The floor of what a place standing has built that the body stands on at a point, within a step under its feet (`feet`), wherever
   * it lies: inside the place's land, or out over the water beyond it, as the far end of an island's jetty is, where the world's own
   * ground is the sea's floor. Looked for about the middle of the body's foot, not under its middle alone: a jetty is laid in blocks
   * with joints between them, through which a single ray sees the sea's floor while the foot stands on the blocks (`FOOT`). Or none.
   */
  floorUnder(x: number, z: number, feet: number): number | null {
    let best: number | null = null;
    for (const [dx, dz] of FOOT) {
      const ray = new Ray(new Vector3(x + dx, feet + 0.6, z + dz), new Vector3(0, -1, 0));
      for (const b of this.built.values()) if (b.todo.length === 0) { const hit = b.bvh.raycastFirst(ray, DoubleSide); if (hit && hit.point.y > feet - 1.2 && (best === null || hit.point.y > best)) best = hit.point.y; }
    }
    return best;
  }
  /** The level of the sea of a place standing at a point (a town's, an island's), or none. */
  seaAt(x: number, z: number): number | null {
    for (const b of this.built.values()) if (b.todo.length === 0 && b.pack.sea && holeAt(b.pack.hole, x, z).out < 0) return b.pack.sea.level;
    return null;
  }
  /** The cards of the places standing, for the page's culling (grass and leaves drawn two ways near the eye). */
  cards(): InstancedMesh[] { return [...this.built.values()].flatMap((b) => b.cards); }
  /** How each place standing is drawn by the game (`PlaceLook`), with its hole (how far a point lies outside its land) and its frame, for the page to ease into as the walker comes. */
  looks(): { spec: string; kind: WorldPlace['kind']; look: PlaceLook; hole: Hole; frame: SiteFrame }[] {
    return [...this.built.values()].filter((b) => !b.todo.length).map((b) => ({ spec: b.spec, kind: b.place.kind, look: b.pack.look, hole: b.pack.hole, frame: b.pack.life.frame }));
  }

  /** Lays out places for the game only, keeping them (the route page's two ends). */
  layOut(specs: string[]): void { this.send({ only: specs.filter((s) => !this.asked.has(s)) }); }

  private send(msg: { build?: string[]; only?: string[] }): void {
    if (!(msg.build ?? msg.only)?.length) return;
    this.queue.push(msg);
    this.next();
  }

  private next(): void {
    if (this.busy || !this.queue.length) return;
    this.busy = true;
    if (!this.worker) {
      this.worker = new Worker(placesWorker, { type: 'module' });
      this.worker.onmessage = (e) => this.heard(e.data);
      this.worker.onerror = (e) => { this.status = `The places could not be built: ${e.message}`; this.busy = false; };
    }
    this.worker.postMessage({ seed: this.o.seed, size: this.o.size, season: this.o.season, winterAbove: this.o.winterAbove, hour: this.o.hour, ...this.queue.shift()! });
  }

  private keep(what: string, value: unknown): void { this.keeping = this.keeping.then(async () => (await this.shelf)?.set(what, value)); }

  private heard(m: { type: string; [k: string]: unknown }): void {
    const secs = () => Math.round((performance.now() - this.t0) / 1000);
    if (m.type === 'progress') { this.status = `${m.text}… ${secs()} s`; return; }
    if (m.type === 'world') { this.keep('world', m.world); return; }
    if (m.type === 'tile') { const t = m.tile as { i: number; j: number }; this.keep(`${t.i},${t.j}`, t); return; }
    if (m.type === 'site') { this.keep(`site:${m.kind}${m.n}`, { seed: m.seed, site: m.site }); if (m.site) { this.sites.set(`${m.kind}${m.n}`, m.site as Site); this.onSite?.(m.kind as string, m.n as number, m.site); } return; }
    if (m.type === 'pack') {
      const spec = `${m.kind}${m.n}`, place = this.o.places.find((q) => `${q.kind}${q.n}` === spec), pack = m.pack as PlacePack | null;
      if (!pack || !place) { this.status = `${place?.name ?? spec} could not be built: ${m.why ?? ''}`; return; }
      this.status = `${place.name} built in the worker (meshed in ${(pack.ms.mesh / 1000).toFixed(0)} s, ${(pack.triangles / 1e6).toFixed(1)} million triangles); putting it in…`;
      void this.stand(spec, place, pack);
      return;
    }
    if (m.type === 'done') { this.busy = false; this.next(); }
  }

  /** Each frame: what to build and let go of, the meshes of a place coming in, its water. */
  update(me: Vector3, now: number, camera: Parameters<Water['update']>[1], viewHeight: number): void {
    this.updateBody(me, now, camera, viewHeight);
    this.lastLife = now / 1000;
  }
  /** When the living things were last moved, seconds. */
  private lastLife = 0;

  private updateBody(me: Vector3, now: number, camera: Parameters<Water['update']>[1], viewHeight: number): void {
    // The nearest place not built within reach, one at a time.
    let want: WorldPlace | null = null, best = NEAR;
    for (const q of this.o.places) {
      const spec = `${q.kind}${q.n}`, d = Math.hypot(q.x - me.x, q.z - me.z);
      if (!KINDS.includes(q.kind) || this.asked.has(spec)) continue;
      if (d < best) { best = d; want = q; }
    }
    if (want && this.asked.size >= (this.o.most ?? MOST)) {
      let far: [string, Built] | null = null, farOff = -1;
      for (const [spec, b] of this.built) { const d = Math.hypot(b.place.x - me.x, b.place.z - me.z); if (d > farOff) { farOff = d; far = [spec, b]; } }
      if (far && this.built.size >= this.asked.size && far[1].todo.length === 0 && farOff > best + YIELD) this.letGo(far[0], far[1]);
      else want = null;
    }
    if (want && ![...this.built.values()].some((b) => b.todo.length)) {
      const spec = `${want.kind}${want.n}`;
      this.asked.add(spec);
      this.t0 = performance.now();
      this.send({ build: [spec] });
      // (The materials painted meanwhile, while the worker builds: a surface a frame or so.)
      void this.paint();
    }
    for (const [spec, b] of this.built) {
      if (Math.hypot(b.place.x - me.x, b.place.z - me.z) > FAR) { this.letGo(spec, b); continue; }
      // A few meshes a frame, so that no frame waits long on them: then the cards and the water, then the bake.
      if (b.todo.length && this.materials) {
        // (Some six milliseconds' worth a frame: the land and trees about the place come cut into tiles of 64 metres, some hundreds.)
        const t = performance.now();
        do this.make(b, b.todo.shift()!); while (b.todo.length && performance.now() - t < 6);
        if (!b.todo.length) this.finish(spec, b);
      }
      b.water?.update(now / 1000, camera, viewHeight);
      const l = b.life, t = now / 1000;
      if (b.play) {
        // (The walker taken into the place's own ways, where its rules are played.)
        const [sx, sz] = intoSite(b.pack.life.frame, me.x, me.z);
        b.play.proxy.position.set(sx, me.y - b.play.frame.dy, sz);
        b.play.game.update(Math.min(0.1, Math.max(0, t - this.lastLife)), t);
      }
      if (l) {
        l.birds?.update(t); l.beacon?.update(t);
        l.flocks?.update(Math.min(0.1, Math.max(0, t - this.lastLife)), t, me);
        for (const torch of l.torches) torch.update(t);
        l.fireflies?.update(t, camera as unknown as Parameters<Fireflies['update']>[1], true, Math.min(0.1, Math.max(0, t - this.lastLife)));
      }
    }
  }

  /** The surfaces a place is built of that the walk does not paint itself, painted once, one at a time with a frame between. */
  private paint(): Promise<void> {
    if (this.painting) return this.painting;
    const frame = () => new Promise<void>((r) => setTimeout(r, 16)), size = this.o.texSize;
    this.painting = (async () => {
      const set: Record<string, ReturnType<typeof generateTextureSet>> = {};
      // (What is built is painted from the seeds and at the sizes the game and the building lab paint it: `builtMaterials.ts`.)
      for (const name of Object.keys(BUILT_SURFACES) as BuiltSurface[]) {
        set[name] = generateTextureSet(name, builtSurfaceSize(name, size), BUILT_SURFACES[name].seed);
        await frame();
      }
      for (const [name, seed] of [['rock', 13], ['scree', 23], ['talus', 71], ['bark', 29], ['barkAsh', 59], ['barkPine', 61], ['barkFir', 67]] as [Parameters<typeof generateTextureSet>[0], number][]) {
        set[name] = generateTextureSet(name, size, seed);
        await frame();
      }
      const moss = set.moss, hour = this.o.hour;
      const lamps = lampsAt(hour);
      windowUniforms.uLit.value = lamps;
      // (As the game makes them, `src/app/main.ts`: what is built by the same code, the rest as it makes them.)
      const m: Record<string, Material> = {
        ...makeBuiltMaterials({ stone: set.stone, wood: set.wood, moss, plaster: set.plaster, tile: set.tile, thatch: set.thatch, redBrick: set.redBrick, buffBrick: set.buffBrick, brick: set.brick, castle: set.castle, ashlar: set.ashlar }, { weathered: true }),
        rock: makeRockMaterial(set.rock, moss),
        rockSheet: makeRockMaterial(set.rock, moss, { relief: true }),
        scree: makeSiteMaterial(set.scree, moss, { normalScale: 1.6, matt: true, fades: 'near' }),
        // (On a mountain top what lies loose is rock split by frost, cornered and flat-faced: `make` draws a mountain's scree with it.)
        talus: makeSiteMaterial(set.talus, moss, { normalScale: 1.6, matt: true, fades: 'near' }),
        bark: makeSiteMaterial(set.bark, moss, { normalScale: 2.2, mossScale: 2.5, matt: true, deep: 0.06 }),
        barkAsh: makeSiteMaterial(set.barkAsh, moss, { normalScale: 1.6, mossScale: 2.5, matt: true, deep: 0.02, hollow: 0.5 }),
        barkPine: makeSiteMaterial(set.barkPine, moss, { normalScale: 2, mossScale: 2.5, matt: true, deep: 0.04, hollow: 0.35 }),
        barkFir: makeSiteMaterial(set.barkFir, moss, { normalScale: 2, mossScale: 2.5, matt: true, deep: 0.03, hollow: 0.6 }),
        turf: this.o.turf,
        leaf: makeSiteMaterial(moss, moss, { normalScale: 2.4 }),
        pane: makePaneMaterial(),
        lamp: makePropMaterial({ color: new Color(0.95, 0.9, 0.75), roughness: 0.15, metalness: 0, emissive: new Color(1, 0.82, 0.5), emissiveIntensity: 0.4 }),
        stained: makeStainedMaterial(),
      };
      m.window = makeWindowFor(lamps, { plaster: set.plaster, moss });
      m.paneLit = lamps ? makePaneMaterial(true) : m.pane;
      this.materials = m;
    })();
    return this.painting;
  }

  /** A place built: kept until its meshes are made, a few a frame (`update`). */
  private async stand(spec: string, place: WorldPlace, pack: PlacePack): Promise<void> {
    await this.paint();
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pack.solid.position, 3));
    geo.setIndex(new BufferAttribute(pack.solid.index, 1));
    const bvh = MeshBVH.deserialize(pack.solid.bvh, geo, { setIndex: true });
    this.built.set(spec, { spec, place, pack, meshes: [], cards: [], water: null, bvh, life: null, play: null, todo: [...pack.meshes], baked: 'waiting' });
  }

  /** One mesh of a place, made and put in, lit as the game lights what it does not bake (the house's light baked afterwards). */
  private make(b: Built, p: PackedMesh): void {
    const n = p.position.length / 3, g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(p.position, 3));
    g.setAttribute('normal', new BufferAttribute(p.normal, 3));
    g.setAttribute('uv', new BufferAttribute(p.uv, 2));
    g.setAttribute('color', new BufferAttribute(p.color, 3));
    g.setAttribute('aField', new BufferAttribute(p.field, 4));
    const light = new InterleavedBuffer(new Float32Array(n * 14), 14);
    g.setAttribute('aSHr', new InterleavedBufferAttribute(light, 4, 0));
    g.setAttribute('aSHg', new InterleavedBufferAttribute(light, 4, 4));
    g.setAttribute('aSHb', new InterleavedBufferAttribute(light, 4, 8));
    g.setAttribute('aBake', new InterleavedBufferAttribute(light, 2, 12));
    g.setAttribute('aEdge', new BufferAttribute(p.edge, 4, true));
    g.setIndex(new BufferAttribute(p.index, 1));
    g.computeBoundingBox(); g.computeBoundingSphere();
    // The light of what is not baked (as the game's main program reckons it for what stands about a place): the sky's, and the light
    // thrown up from sunlit ground, by each point's share of the sky; indoors a dim light from the windows; under the hill, its own.
    const S = SKIES[this.o.hour], L = [0, 1, 2].map((c) => 0.55 * S.zenith[c] + 0.45 * S.horizon[c]), up = Math.max(0, this.o.sunDir.y);
    const G = [0, 1, 2].map((c) => (0.2 * (0.6 * S.intensity * S.colour[c] * up + Math.PI * 0.9 * L[c])) / Math.PI), a = light.array as Float32Array;
    for (let i = 0; i < n; i++) {
      const o = i * 14;
      if (p.own) { for (let c = 0; c < 3; c++) for (let q = 0; q < 4; q++) a[o + c * 4 + q] = p.own[i * 13 + c * 4 + q]; a[o + 12] = 0; a[o + 13] = 0.6 + 0.4 * p.own[i * 13 + 12]; continue; }
      if (p.open[i] < 0) { for (let c = 0; c < 3; c++) a[o + c * 4] = 0.22 * (Math.PI / 2) * (0.6 * L[c] + 1.4 * G[c]); a[o + 12] = 0.05; a[o + 13] = 0.6; continue; }
      const open = 0.3 + 0.7 * p.open[i];
      for (let c = 0; c < 3; c++) { a[o + c * 4] = (Math.PI / 2) * (L[c] + G[c]) * open; a[o + c * 4 + 2] = (Math.PI / 2) * (L[c] * 0.8 - G[c]) * open; }
      a[o + 12] = open; a[o + 13] = 0.6;
    }
    // (Its ground as the game draws its kind's: an island's bare ground sand, a mountain top's loose stone split by frost.)
    const own = p.material === 'turf' ? this.o.turfs?.[b.place.kind] : undefined;
    const mesh = new Mesh(g, own ?? this.materials![b.place.kind === 'mountain' && p.material === 'scree' ? 'talus' : p.material] ?? this.materials!.stone);
    mesh.name = `place:${p.key}`;
    mesh.castShadow = !['pane', 'paneLit', 'glass', 'window'].includes(p.material);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    // (And into the finer picture from the sun about the walker, so that it throws its shadow beyond the near square too.)
    if (mesh.castShadow) mesh.layers.enable(SunPicture.LAYER);
    this.o.scene.add(mesh);
    b.meshes.push(mesh);
    // (What the bake reads is kept until it is done; the rest goes to the card now, its light being all it will have.)
    if (p.baked) mesh.userData.packed = p; else this.toCard(mesh);
  }

  /**
   * Sends a mesh's points to the card now, as drawing it first would, and lets the page's copies of them go. Kept in the page once the
   * card had them, a place's points (some 124 bytes each, with their light, and about two to a triangle) came to a gigabyte and a half
   * for a harbour town, and two places standing filled the page's heap to within a tenth of its limit. Each array is left as an empty
   * one of its kind, which is all three reads of it from then on (the kind gives the format the card reads it in). The index is kept:
   * the view of the triangles makes its edges from it. (Three's WebGPU renderer does nothing with `onUpload`; the call is the one its
   * drawing makes, `Attributes.update`, which sends a buffer the first time and again whenever its version has gone on.)
   */
  private toCard(mesh: Mesh): void {
    // (`?keep=1` keeps them, for looking into a place's meshes from the console.)
    if (this.o.keep) return;
    const sent = (this.o.renderer as unknown as { _attributes: { update(buffer: BufferAttribute | InterleavedBuffer, type: number): void } })._attributes;
    const seen = new Set<BufferAttribute | InterleavedBuffer>();
    for (const a of Object.values(mesh.geometry.attributes)) {
      const buffer = (a as InterleavedBufferAttribute).isInterleavedBufferAttribute ? (a as InterleavedBufferAttribute).data : (a as BufferAttribute);
      if (seen.has(buffer) || !buffer.array.length) continue;
      seen.add(buffer);
      sent.update(buffer, 1 /* AttributeType.VERTEX */);
      buffer.array = new (buffer.array.constructor as new (n: number) => typeof buffer.array)(0);
    }
  }

  /** Its meshes all in: its cards, its water, its solid part for the body, its hole in the world's land; then its house's light baked. */
  private finish(spec: string, b: Built): void {
    // (Its leaves that cast shadows cast them in the sun's finer picture about the walker too, as they do over the whole place in the
    // game: without them every tree past the near map stood in full sun inside its own crown, pale and flecked with white.)
    for (const c of cardsOf(b.pack.cards)) { if (c.castShadow) c.layers.enable(SunPicture.LAYER); this.o.scene.add(c); b.cards.push(c); b.meshes.push(c); }
    // (The pack's own lists of them let go of: the meshes and cards hold what they need.)
    b.pack.meshes = []; b.pack.cards = [];
    const S = SKIES[this.o.hour], life = b.pack.life;
    if (b.pack.water?.length || b.pack.streams?.length || life.smokes.length) {
      b.water = new Water(b.pack.water ?? [], b.pack.streams ?? [], {
        mirror: 0, zenith: S.zenith, horizon: S.horizon, falls: b.pack.falls, smokes: life.smokes,
        land: S.ground.map((v) => v * 0.45),
        foam: [0, 1, 2].map((c) => 0.6 * S.horizon[c] + 0.12 * S.colour[c] * S.intensity),
        deep: [(0.55 * S.zenith[0] + 0.45 * S.horizon[0]) * 0.06 + 0.002, (0.55 * S.zenith[1] + 0.45 * S.horizon[1]) * 0.17 + 0.003, (0.55 * S.zenith[2] + 0.45 * S.horizon[2]) * 0.11 + 0.003],
      });
      // (Mirroring the sky and the cloud as the game's water does: given its program before it comes into the scene.)
      b.water.mirrorSky(this.o.atmosphere);
      for (const m of b.water.meshes) { this.o.scene.add(m); b.meshes.push(m); }
    }
    b.life = this.living(b);
    b.play = this.playing(b);
    this.o.colliders.others.push(b.bvh);
    this.onHoles?.(b.pack.hole);
    this.lamps();
    if (b.pack.sea) this.onSea?.(b.pack.sea);
    this.status = `${b.place.name} stands in the world (${(b.pack.triangles / 1e6).toFixed(1)} million triangles); its light being baked…`;
    this.bakeHouse(b);
  }

  /**
   * A place's game, played in the world as the game plays it (`Game`): its doors that open, are locked, barred or hidden, its keys to
   * pick up, its levers, the goal at its heart, its hidden relic and what lies about to be found. The rules are the game's own and run
   * in the site's own ways: they are drawn in a group set in the place's frame, the walker taken into those ways each frame for them
   * (a stand-in with the walker's position there), and the doors' blocks handed to the walker's body with the frame they lie in.
   */
  private playing(b: Built): Playing | null {
    const player = this.player, g = b.pack.game, materials = this.materials;
    if (!player || !g || !materials) return null;
    const f = b.pack.life.frame, frame: BlockerFrame = { u: f.u, v: f.v, hx: f.hx, hz: f.hz, turn: f.turn, dy: f.base - f.floor };
    // (The group's own turn and offset are the frame's: a point of the site, turned about the frame's point and set down at its place.)
    const group = new Group(), c = Math.cos(f.turn), sn = Math.sin(f.turn);
    group.rotation.y = -f.turn;
    group.position.set(f.u - (c * f.hx - sn * f.hz), frame.dy, f.v - (sn * f.hx + c * f.hz));
    this.o.scene.add(group);
    const V = (q: [number, number, number]) => new Vector3(q[0], q[1], q[2]);
    const doors: DoorDesc[] = g.doors.map((o) => ({
      way: o.way, hinge: V(o.hinge), yaw: o.yaw, swing: o.swing, halfWidth: o.halfWidth, spring: o.spring, thickness: o.thickness, material: o.material,
      blocker: { min: V(o.blocker.min), max: V(o.blocker.max) }, centre: V(o.centre), barSide: o.barSide,
      leaf: o.leaf ? ({ build: () => this.leafGeometry(o.leaf!) } as unknown as DoorDesc['leaf']) : null,
    }));
    const desc = { doors, anchors: new Map(g.anchors.map(([id, x, y, z]) => [id, new Vector3(x, y, z)])), finds: g.finds.map((q) => ({ at: V(q.at), what: q.what })) } as unknown as SceneDescription;
    const proxy = { position: new Vector3(), blockers: [] as Player['blockers'] };
    const ui = this.o.ui?.(b.place.name) ?? { toast: () => undefined, keysChanged: () => undefined, won: () => undefined };
    const game = new Game(g.site as Site, desc, group as unknown as Scene, materials, proxy as unknown as Player, ui);
    for (const k of proxy.blockers) { k.frame = frame; player.blockers.push(k); }
    // (As it stood when it was last let go of, if it was: a place's game goes on where it was left, not from its start.)
    const was = this.games.get(b.spec);
    if (was) {
      for (const k of was.keys) game.keys.add(k as typeof game.keys extends Set<infer K> ? K : never);
      for (const v of was.visited) game.visited.add(v);
      for (const d of game.doors) if (was.open.includes(d.desc.way)) { d.open = true; d.blocker.active = false; d.angle = 1; if (d.gate) d.group.position.y = d.desc.hinge.y + d.desc.spring + d.desc.halfWidth + 0.15; else d.group.rotation.y = d.desc.yaw + d.desc.swing; }
      for (const t of game.things) if (was.taken.includes(t.item.key)) { t.taken = true; t.group.visible = false; }
      for (const l of game.levers) if (was.thrown.includes(l.lever.opens)) { l.thrown = true; l.swing = 1; l.handle.rotation.z = -0.55; }
      for (const k of was.found ?? []) { const f = game.finds[k]; if (f) { f.taken = true; f.group.visible = false; } }
      if (was.secret) game.secretFound();
      game.won = was.won;
      if (was.keys.length) ui.keysChanged([...game.keys]);
    }
    return { game, group, proxy, frame };
  }

  /** A door's leaf from its arrays, lit as what is indoors is lit in the world (`make`): it is never baked. */
  private leafGeometry(l: NonNullable<PlaceGame['doors'][number]['leaf']>): BufferGeometry {
    const g = new BufferGeometry(), n = l.position.length / 3;
    g.setAttribute('position', new BufferAttribute(l.position, 3));
    g.setAttribute('normal', new BufferAttribute(l.normal, 3));
    g.setAttribute('uv', new BufferAttribute(l.uv, 2));
    g.setAttribute('color', new BufferAttribute(l.color, 3));
    g.setAttribute('aField', new BufferAttribute(l.field, 4));
    g.setAttribute('aEdge', new BufferAttribute(l.edge, 4, true));
    const S = SKIES[this.o.hour], L = [0, 1, 2].map((c) => 0.55 * S.zenith[c] + 0.45 * S.horizon[c]), up = Math.max(0, this.o.sunDir.y);
    const G = [0, 1, 2].map((c) => (0.2 * (0.6 * S.intensity * S.colour[c] * up + Math.PI * 0.9 * L[c])) / Math.PI);
    const light = new InterleavedBuffer(new Float32Array(n * 14), 14), a = light.array as Float32Array;
    for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) a[i * 14 + c * 4] = 0.22 * (Math.PI / 2) * (0.6 * L[c] + 1.4 * G[c]); a[i * 14 + 12] = 0.05; a[i * 14 + 13] = 0.6; }
    g.setAttribute('aSHr', new InterleavedBufferAttribute(light, 4, 0));
    g.setAttribute('aSHg', new InterleavedBufferAttribute(light, 4, 4));
    g.setAttribute('aSHb', new InterleavedBufferAttribute(light, 4, 8));
    g.setAttribute('aBake', new InterleavedBufferAttribute(light, 2, 12));
    g.setIndex(new BufferAttribute(l.index, 1));
    return g;
  }

  /**
   * What lives and burns in a place, as the game makes it (`src/app/main.ts`): its smoke is drawn with its water (`finish`); here its
   * birds, gulls off a coast's cliffs or choughs off a mountain's precipices; its sheep or goats, stood on the place's solid part and
   * kept out of its rooms, its ponds and its sea; its torches, candles and fires, their flames flickering (their light is baked in, as
   * none is lit here); and at dusk and by night its lighthouse's beam and, on a warm evening, its fireflies.
   */
  private living(b: Built): Living {
    const l = b.pack.life, S = SKIES[this.o.hour], scene = this.o.scene, seed = `${this.o.seed}/${b.spec}`;
    const birds = l.birds.length ? new Birds(l.birds, seed, S.intensity * 0.55 + 0.4, l.birdKind) : null;
    if (birds) scene.add(birds.mesh);
    let flocks: Flocks | null = null;
    if (l.flocks.length) {
      const down = new Ray(new Vector3(), new Vector3(0, -1, 0));
      const groundAt = (x: number, z: number) => { down.origin.set(x, 5000, z); return b.bvh.raycastFirst(down, DoubleSide)?.point.y ?? -1000; };
      const rooms = l.rooms.map(([x0, x1, z0, z1]) => [x0 - 2, x1 + 2, z0 - 2, z1 + 2]), water = b.pack.water ?? [], sea = b.pack.sea?.level;
      const free = (x: number, z: number) => {
        const [sx, sz] = intoSite(l.frame, x, z);
        if (rooms.some((r) => sx > r[0] && sx < r[1] && sz > r[2] && sz < r[3])) return false;
        if (water.some((w) => Math.hypot(x - w.x, z - w.z) < w.r + 1.5)) return false;
        return sea === undefined || groundAt(x, z) > sea + 0.8;
      };
      flocks = new Flocks(l.flocks, seed, groundAt, free, l.flockKind);
      // (Their bleats heard, as the game's are: `onBleat`.)
      flocks.onBleat = (near) => this.onBleat?.(near, l.flockKind === 'goat');
      scene.add(flocks.group);
    }
    const torches = l.torches.map((t, i) => new Torch(new Vector3(...t.position), new Vector3(...t.out), i * 0.37 + 0.1, t.fire, t.flames?.map((q) => new Vector3(...q))));
    const flames = torches.length ? gatherTorches(torches) : null;
    if (flames) scene.add(flames);
    const lit = this.o.hour === 'night' ? 0.22 : this.o.hour === 'dusk' ? 0.1 : this.o.hour === 'sunset' ? 0.035 : 0;
    const beacon = l.beacon && lit ? new Beacon(l.beacon, lit) : null;
    if (beacon) scene.add(beacon.group);
    const warm = (this.o.hour === 'dusk' || this.o.hour === 'night') && (this.o.season === 'spring' || this.o.season === 'summer');
    const fireflies = warm && l.fireflies.length ? new Fireflies(l.fireflies, seed, this.o.hour === 'night' ? 1.6 : 2.4) : null;
    if (fireflies) scene.add(fireflies.mesh);
    return { birds, flocks, torches, flames, beacon, fireflies };
  }

  /** The street lamps of every place standing, for their light on what is about them (`lightLamps`), when they are lit. */
  private lamps(): void {
    const level = lampsAt(this.o.hour);
    if (!level || !this.o.lamps) return;
    const all = [...this.built.values()].filter((b) => b.life).flatMap((b) => b.pack.life.lamps);
    setLamps(all.length ? all : [[1e7, 0, 1e7]], level * 16, true);
  }

  /** The house's light, baked as the game bakes it: in workers, the place's own lamps and fires baked in, since none is lit here. */
  private bakeHouse(b: Built): void {
    const parts = b.meshes.filter((m): m is Mesh => (m as Mesh).isMesh && !!(m.userData.packed as PackedMesh | undefined)?.baked);
    let vertices = 0, indices = 0;
    for (const m of parts) { vertices += m.geometry.getAttribute('position').count; indices += m.geometry.getIndex()!.count; }
    if (!vertices) { b.baked = 'done'; return; }
    const positions = new Float32Array(vertices * 3), normals = new Float32Array(vertices * 3), albedo = new Float32Array(vertices * 3), index = new Uint32Array(indices);
    const source = new Int32Array(vertices), scale = new Float32Array(vertices), offsets: number[] = [];
    let vo = 0, io = 0;
    for (const m of parts) {
      const p = m.userData.packed as PackedMesh, n = p.position.length / 3;
      offsets.push(vo);
      positions.set(p.position, vo * 3); normals.set(p.normal, vo * 3);
      const k = MEAN_ALBEDO[p.material] ?? 0.5;
      for (let i = 0; i < n; i++) {
        for (let c = 0; c < 3; c++) albedo[(vo + i) * 3 + c] = Math.min(0.95, p.color[i * 3 + c] * k);
        source[vo + i] = (p.source ? p.source[i] : i) + vo; scale[vo + i] = p.scale ? p.scale[i] : 1;
      }
      for (let i = 0; i < p.index.length; i++) index[io++] = p.index[i] + vo;
      vo += n;
    }
    const S = SKIES[this.o.hour], d = this.o.sunDir;
    const apply = (r: { sh: Float32Array; skyVis: Float32Array; sunVis: Float32Array }) => {
      parts.forEach((m, k) => {
        const light = (m.geometry.getAttribute('aSHr') as InterleavedBufferAttribute).data, a = light.array as Float32Array, o = offsets[k], n = m.geometry.getAttribute('position').count;
        for (let i = 0; i < n; i++) { a.set(r.sh.subarray((o + i) * 12, (o + i) * 12 + 12), i * 14); a[i * 14 + 12] = r.skyVis[o + i]; a[i * 14 + 13] = r.sunVis[o + i]; }
        light.needsUpdate = true;
      });
    };
    b.baked = 'baking';
    const started = performance.now();
    bake(
      { positions, normals, albedo, index, source, scale, masses: b.pack.masses, rays: 16, bounces: 2, workers: Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 4) - 2)),
        lights: { sunDir: [d.x, d.y, d.z], sunE: [S.colour[0] * S.intensity, S.colour[1] * S.intensity, S.colour[2] * S.intensity], sky: { zenith: S.zenith, horizon: S.horizon, ground: S.ground }, points: b.pack.lights } },
      (label, f) => { this.status = `${b.place.name}: ${label.toLowerCase()} ${Math.round(f * 100)}%`; },
      apply,
    ).then((r) => {
      apply(r);
      // The doors' leaves their share of the baked light, as the game gives it (`applyBake`): the light at the nearest baked point a step
      // in front of each face, the site's point taken into the world.
      const play = b.play, f = b.pack.life.frame, c = Math.cos(f.turn), sn = Math.sin(f.turn), dy = f.base - f.floor, n = positions.length / 3;
      play?.game.applyBake((at) => {
        const wx = f.u + c * (at.x - f.hx) - sn * (at.z - f.hz), wy = at.y + dy, wz = f.v + sn * (at.x - f.hx) + c * (at.z - f.hz);
        let best = 0, bestD = Infinity;
        for (let i = 0; i < n; i++) { const ex = positions[i * 3] - wx, ey = positions[i * 3 + 1] - wy, ez = positions[i * 3 + 2] - wz, dd = ex * ex + ey * ey + ez * ez; if (dd < bestD) { bestD = dd; best = i; } }
        const e = [0, 1, 2].map((k) => { const o = best * 12 + k * 4; return r.sh[o] + 0.5 * Math.hypot(r.sh[o + 1], r.sh[o + 2], r.sh[o + 3]); }) as [number, number, number];
        return { e, sky: r.skyVis[best], sun: r.sunVis[best] };
      });
      b.baked = 'done'; this.status = `${b.place.name} stands in the world, its light baked in ${((performance.now() - started) / 1000).toFixed(0)} s.`; })
      .catch((e) => { console.error(e); b.baked = 'failed'; this.status = `${b.place.name} stands in the world; its light could not be baked.`; })
      // (Its light final, the house's meshes go to the card as the rest went, unless the place was let go of meanwhile.)
      .finally(() => { if (this.built.get(b.spec) !== b) return; for (const m of parts) { delete m.userData.packed; this.toCard(m); } });
  }

  /** Lets a place go: its meshes, its solid part, its hole. (It is built again if one comes back.) */
  private letGo(spec: string, b: Built): void {
    for (const m of b.meshes) { this.o.scene.remove(m); (m as Mesh).geometry?.dispose(); }
    if (b.life) for (const o of [b.life.birds?.mesh, b.life.flocks?.group, b.life.flames, b.life.beacon?.group, b.life.fireflies?.mesh]) if (o) this.o.scene.remove(o);
    if (b.play) {
      // (How its game stood, for when it is built again: its keys, the rooms found, the doors opened, the keys taken, the levers thrown.)
      this.games.set(spec, stateOf(b.play.game));
      this.o.scene.remove(b.play.group);
      const blockers = this.player?.blockers;
      if (blockers) for (const k of b.play.proxy.blockers) { const i = blockers.indexOf(k); if (i >= 0) blockers.splice(i, 1); }
    }
    const k = this.o.colliders.others.indexOf(b.bvh);
    if (k >= 0) this.o.colliders.others.splice(k, 1);
    this.built.delete(spec);
    this.asked.delete(spec);
    WorldPlaces.gone.register(b.pack, spec);
    this.lamps();
    this.onHoles?.(b.pack.hole);
    // (Its sea goes with it; another standing place's, if there is one, is drawn instead.)
    if (b.pack.sea) this.onSea?.([...this.built.values()].find((o) => o.pack.sea && o.todo.length === 0)?.pack.sea ?? null);
  }

  /** For scripts: what stands, and how. */
  report(): { spec: string; name: string; meshes: number; todo: number; baked: string; triangles: number; hole: { cx: number; cz: number; hx: number; hz: number } }[] {
    return [...this.built.values()].map((b) => ({ spec: b.spec, name: b.place.name, meshes: b.meshes.length, todo: b.todo.length, baked: b.baked, triangles: b.pack.triangles, hole: { cx: b.pack.hole.cx, cz: b.pack.hole.cz, hx: b.pack.hole.hx, hz: b.pack.hole.hz } }));
  }
}
