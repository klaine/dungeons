import { BufferAttribute, InstancedMesh, Material, Mesh, PerspectiveCamera, RingGeometry, Scene, Vector2, Vector3 } from 'three';
import { MeshStandardNodeMaterial, WebGPURenderer } from 'three/webgpu';
import { QUALITY, qualityChosen, textureRoom } from '../render/air';
import { Hour, Site, SKIES } from '../core/site';
import { alongWay, trackField, Way, WAY_REACH, WayIndex } from '../core/way';
import { siteFrame, toWorld } from '../core/worldLand';
import { FINE, FineSquare, holeAt, insideSquares, SQUARE, squareCount, squareOrigin, TileData, TileGrid, tilesFor, wayThroughHoles } from '../core/stream';
import { HeightField } from '../core/terrain';
import { COVER, WORLD_SIZE, WorldPlace } from '../core/world';
import { MeshBuilder } from '../render/geom/meshBuilder';
import { layTerrain } from '../render/landscape';
import { squareBuilders, STEEP_REACH } from '../render/streamMesh';
import { cullCards, treeGrownMap, treeLevels, vegetationUniforms } from '../render/vegetation';
import { cardsOf, farCoverOf, farLook, farTrees, groundLook, growLow, growTrees, makeLight, makeMaterials, meshOf, Season, setFarCover, treesIn, woodDepth } from './dress';
import { farUniforms, groundUniforms, nearEyeUniforms, setPaving, snowUniforms } from '../render/siteMaterial';
import { worldMapOf, WorldData as HandedWorld } from '../worldmap/worldData';
import { Player } from '../app/player';
import { WorldColliders } from './body';
import { lightLamps, PlaceState, WorldPlaces } from './places';
import type { GameUi } from '../app/game';
import { SEA_RING, WorldSea } from './worldSea';
import { WorldWater } from './worldWater';
import { SunPicture } from '../render/sunShadow';
import { RouteReply, RouteWalk } from './routeMode';
import { intoSite } from '../render/placePack';
import { playthrough } from '../app/playthrough';
import { WalkTouch } from './touch';
import { Ferry, PlacePlan, Rider, WalkMap } from './travel';
import { Sound, Surface } from '../app/sound';
import { caveSpots, inCaveHole, nearCave } from '../core/cave';
import { CaveProgress, UNDER_LAYER, WorldCaves } from './caves';

/**
 * A walk over a world's land at a metre, streamed in (`docs/06-world.md`), drawn as the game draws:
 * its ground and rock materials, its grass, flowers and trees, its sky, sun and haze (`dress.ts`).
 * To judge the land as it will look before anything is built on it. The world is made in a worker;
 * squares of 256 metres are made in a few more, nearest first, as one walks; each is meshed true to
 * within a distance that grows with how far off it lies, and meshed again as one comes nearer or goes
 * away; beyond them the world's own lattice. Grass and flowers are grown about the walker, trees whole
 * near by and as painted cards beyond.
 *
 * `?world=<seed>`, `?size=6x10`, `?at=valley1` (or `island2`, `mountain3`, or `x,z`); `?radius=` how
 * far squares are made (700 metres unless asked); `?hour=` and `?season=`, `?haze=` (0 to 1), `?tex=`
 * (texture size); `?webgl` as in the game. The world may be named after a `#` too (`#w3`), since a page
 * shown inside another, as an artifact is, keeps a plain name there and nothing else; and the page's two
 * menus choose the world and the place.
 *
 * Its box "Half-metre ground" (or `?fine`, `?fine=0`) splits the squares near the walker into four
 * at half a metre (`refineSquare`), with tussocks, stones and rills a metre at the most at it; it is
 * remembered in the browser. With touch, a thumb stick on the left, looking by dragging on the right,
 * and buttons to fly, rise, sink and go on (`touch.ts`).
 *
 * The same page is the route page (`lab/route.html`, its body marked `data-walk="route"`): one way from a coastal town to a valley
 * head walked in a corridor about it (`routeMode.ts`); `?from=coast1&to=valley1` (else the shortest town's way), `?broad=` the
 * corridor's breadth (300 metres), `?beyond=` how far past its edge squares are made (200).
 */

const params = new URLSearchParams(location.search);
// (Settings may follow a `#` too, `#world=w2&at=valley1`, as the world page's links give them; a plain `#w2` names the world alone.)
if (location.hash.includes('=')) for (const [k, v] of new URLSearchParams(location.hash.slice(1))) params.set(k, v);
const hud = document.getElementById('hud')!;
const canvas = document.getElementById('view') as HTMLCanvasElement;
const NEAR = Number(params.get('radius')) || 700, DROP = NEAR + 300;
/** The distances a square may be meshed to, finest first: one is chosen by how far off it lies. */
const LEVELS = [0.02, 0.05, 0.1, 0.2, 0.4, 0.8, 1.6];
const levelFor = (d: number) => { const want = Math.max(0.02, d * 0.0016); const k = LEVELS.findIndex((e) => e >= want); return k < 0 ? LEVELS.length - 1 : k; };
/** How near the walker squares are split into four at half a metre, and how far off they are let go of again. */
const FINE_NEAR = 150, FINE_DROP = 230;
// Where the near ground, walked on, gives way to the far land, seen from afar (`nearEyeUniforms`): whole far land from this many metres
// off (`?nearfar=`), passing into the near ground over the band inside that. (Never so near that a square drawn at half a metre reaches it.)
// (The game's own near ground is brighter than its far land, as there, so the band is broad and its patches large: a ring about the
// walker is seen from any height.)
const NEAR_FAR = Math.max(FINE_DROP + 250, Number(params.get('nearfar')) || 520), NEAR_BAND = 220;
/**
 * How far about the walker grass grows (in blocks of `LOW`), and painted trees stand (in blocks of a square). Trees are drawn three ways
 * (whole, grown more simply with a trunk, its main limbs and fewer, larger sprays, and as one painted card), each tree giving way from
 * one to the next at a distance of its own within the bands `treeLevels` sets (`vegetation.ts`): 110 to 150 metres from whole to simple,
 * 300 to 360 from simple to painted. So the blocks of each way are grown out a little past where it can be seen, and both ways stand
 * in a block within a band, the shader drawing each tree one way or the other (`WHOLE`, `SIMPLE_FROM`, `MID`: how near a block must
 * lie to be grown whole, and how far from and how near to be grown simply). (Each block had changed whole at once, at 120 and 320
 * metres, and painted squares were painted again whenever a block changed: the more detailed trees came in a block a frame, where one
 * could see them come.)
 */
const LOW = 32, GRASS = 90, FAR_TREES = 1800, BEYOND = 6;
const WHOLE = treeLevels.uNear.value.y + treeLevels.uSoft.value + BEYOND, SIMPLE_FROM = treeLevels.uNear.value.x - treeLevels.uSoft.value - BEYOND, MID = treeLevels.uFar.value.y + treeLevels.uSoft.value + BEYOND;
/** The route page, one way walked in a corridor (`lab/route.html`), rather than the world as the game. */
const routePage = document.body.dataset.walk === 'route';
/**
 * The air as chosen on the page's own menu (`#weatherMenu`): the hour, the season and the weather, kept in the browser for every
 * world (`dungeons.air`), and read wherever the address does not say. (Not on the route page, which keeps to what its address says.)
 */
const AIR = 'dungeons.air';
const keptAir: Record<string, string> = routePage ? {} : (() => { try { const k = JSON.parse(localStorage.getItem(AIR) ?? '{}'); return k && typeof k === 'object' ? k : {}; } catch { return {}; } })();
const air = (key: string): string | null => params.get(key) ?? keptAir[key] ?? null;
const keepAir = (key: string, value: string | null) => {
  if (value === null) delete keptAir[key]; else keptAir[key] = value;
  try { localStorage.setItem(AIR, JSON.stringify(keptAir)); } catch { /* (not kept: a private window, or a page shown inside another) */ }
};
const hour: Hour = (air('hour') as Hour) in SKIES ? (air('hour') as Hour) : 'morning';
const season: Season = (['spring', 'summer', 'autumn'] as const).find((s) => s === air('season')) ?? 'summer';

interface WorldData { plan: { seed: string; n: number; hx: number; hz: number }; name: string; places: WorldPlace[]; field: HeightField; cover: Uint8Array; sea: Uint8Array; grid: TileGrid }
interface Sq {
  i: number; j: number; x0: number; z0: number; heights: Float32Array; errors: Float32Array; meshes: Mesh[] | null; level: number; triangles: number;
  /** Its four quarters at half a metre, once made; whether they are what is drawn (and walked on) in its place; and whether they are wanted. */
  fine: Part[] | null; fineShown: boolean; fineWanted: boolean;
  /** Drawn as far land too, where it reaches past the band's inner edge, at the distance its own calls for; and whether each is wanted. */
  farMesh: Mesh | null; farLevel: number; farTriangles: number; nearWanted: boolean; farWanted: boolean;
}
interface Part extends FineSquare { meshes: Mesh[] | null; level: number; triangles: number }
/** The worlds offered on the page's menus. */
const WORLDS = ['w0', 'w1', 'w2', 'w3', 'w4', 'w5'];
const readFine = (): boolean => {
  if (params.has('fine')) return params.get('fine') !== '0';
  try { return localStorage.getItem('walk.fine') === '1'; } catch { return false; }
};

async function start(): Promise<void> {
  // (Drawn as the game is drawn, at the level of detail chosen in the game, `QUALITY`; any one setting overridden in the address.)
  const quality = QUALITY[qualityChosen(params)], num = (key: string, fallback: number) => (params.has(key) ? Number(params.get(key)) : fallback);
  const room = await textureRoom(params.has('webgl'));
  const renderer = new WebGPURenderer({
    canvas, antialias: false, powerPreference: 'high-performance', forceWebGL: params.has('webgl'),
    ...(room > 16 ? { requiredLimits: { maxSampledTexturesPerShaderStage: Math.min(room, 32) } } : {}),
  });
  await renderer.init();
  // (The street lamps' light, if they are lit at this hour: settled before anything is drawn. See `lightLamps`.)
  lightLamps(hour, room);
  // (And a town's paving laid by its streets, as the game lays it: whether the ground's program reads a frame is settled when it is first
  // made, and the towns come later, so it is made reading one, empty until a town stands (`setPaving`, below), where the card has room.)
  setPaving({ x0: 1e7, z0: 1e7, cell: 1, nx: 1, nz: 1, data: new Float32Array(4) }, room >= 20 && num('paveframe', 1) > 0);
  // The picture's resolution follows how fast frames come, as the game's does (`?adapt=0` keeps it fixed): see the end of `frame`.
  const fullRatio = Math.min(devicePixelRatio, num('dpr', quality.dpr)), leastRatio = Math.min(fullRatio, Math.max(0.75, fullRatio * 0.6)), adapt = params.get('adapt') !== '0';
  renderer.setPixelRatio(fullRatio);
  renderer.setSize(innerWidth, innerHeight);
  const scene = new Scene(), camera = new PerspectiveCamera(62, innerWidth / innerHeight, 0.08, 14000);
  camera.layers.enable(1);
  /** What the camera draws out in the world (as against shut in under it, `WorldCaves.buried`). */
  const surfaceLayers = camera.layers.mask;
  window.addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

  // ---- the world, from its worker; and meanwhile the surfaces painted
  const named = /^[A-Za-z0-9-]{1,24}$/.test(location.hash.slice(1)) ? location.hash.slice(1) : '';
  // (The route page's own world, where its body names one: the world with the shortest way from a town to a valley head found.)
  const seed = named || params.get('world') || document.body.dataset.world || 'w2', sz = (params.get('size') ?? '').split('x').map(Number);
  const size = sz.length === 2 && sz.every((v) => v >= 2 && v <= 20) ? { x: sz[0] * 1000, z: sz[1] * 1000 } : undefined;
  // ---- the opening card (`#intro`): which world, where the walker stands in it, how to move, how much detail. Up from the first moment,
  // the world coming in behind it as it is made and the first place built; Begin (or a click on the world behind it) takes it away.
  // Not on the route page, nor with `?nointro`.
  // (Nor when the page was begun again for a new hour or season, where one stood: `#weatherMenu`, below.)
  const again = (() => { try { const k = sessionStorage.getItem('dungeons.again') === '1'; sessionStorage.removeItem('dungeons.again'); return k; } catch { return false; } })();
  const intro = !routePage && !params.has('nointro') && !again ? document.getElementById('intro') : null;
  const introState = document.getElementById('introState'), beginButton = document.getElementById('begin') as HTMLButtonElement | null;
  const introUp = () => !!intro && !intro.hidden;
  if (intro) {
    intro.hidden = false; document.body.classList.add('intro');
    if (beginButton) beginButton.disabled = true;
    const menu = document.getElementById('introWorld') as HTMLSelectElement | null;
    if (menu) {
      const list = WORLDS.includes(seed) ? WORLDS : [seed, ...WORLDS];
      menu.innerHTML = list.map((s) => `<option value="${s}"${s === seed ? ' selected' : ''}>${s}</option>`).join('');
      menu.addEventListener('change', () => { location.hash = menu.value; location.reload(); });
    }
    // (The level of detail, as the game keeps it, `dungeons.quality`: the page made again with it.)
    const detail = document.getElementById('quality') as HTMLSelectElement | null;
    if (detail) {
      detail.value = qualityChosen(params);
      detail.addEventListener('change', () => {
        try { localStorage.setItem('dungeons.quality', detail.value); } catch { /* (for this visit only) */ }
        const next = new URLSearchParams(location.search);
        for (const k of ['quality', 'dpr', 'tex', 'clouds', 'ao', 'bloom']) next.delete(k);
        if (next.toString() !== location.search.slice(1)) location.search = next.toString(); else location.reload();
      });
    }
  }
  const worldWorker = new Worker(new URL('./worldWorker.ts', import.meta.url), { type: 'module' });
  const t0 = performance.now();
  const coming: Promise<WorldData> = new Promise((resolve) => {
    worldWorker.onmessage = (e) => {
      if (e.data.type === 'progress') { hud.textContent = `${e.data.text}…`; if (introState) introState.textContent = `Making the world: ${String(e.data.text).toLowerCase()}…`; return; }
      const d = e.data.world, f = new HeightField(d.field.x0, d.field.z0, d.field.cell, d.field.nx, d.field.nz);
      f.data.set(d.field.data);
      resolve({ ...d, field: f });
    };
    worldWorker.postMessage({ type: 'world', seed, size });
  });
  // Which blocks of trees are grown, whole and simply, for the shader (`treeGrownMap`): made before any material that draws trees.
  const grownMap = treeGrownMap((size ?? WORLD_SIZE).x / 2, (size ?? WORLD_SIZE).z / 2, LOW);
  const materials: Record<string, Material> = makeMaterials(num('tex', quality.tex));
  const W = await coming;
  const worldMs = performance.now() - t0, { field, grid } = W, [SX, SZ] = squareCount(grid);
  // (The world's weather, as a place's is given: fair, the sky some four tenths cloud, heaped, unless the address says otherwise.)
  const clamp01 = (v: number) => Math.min(1, Math.max(0, v || 0));
  // (The haze as the game's by default, a half; and each place's own weather about it, unless the address asks for some: `easeLook`.)
  const airNum = (key: string, fallback: number) => { const v = air(key); return v === null ? fallback : Number(v); };
  const weather = { cloud: clamp01(airNum('cloud', 0.4)), layered: air('layered') === '1', mist: clamp01(airNum('mist', 0)), haze: clamp01(airNum('haze', 0.5)), rain: clamp01(airNum('rain', 0)) };
  // (Asked for in the address, or chosen on the menu and kept: the same everywhere, rather than each place's own about it.)
  let weatherAsked = ['cloud', 'layered', 'mist', 'haze', 'rain'].some((k) => air(k) !== null);
  // (The height over which it is winter on the world, metres, and how many metres over it winter comes in, patchy at first: see
  // `snowUniforms` below. How far into winter a height is, 0 to 1, for what grows: `winterAt`.)
  const snowLine = num('snowline', 500), SNOW_BAND = 60;
  const winterAt = (y: number) => { const t = Math.min(1, Math.max(0, (y - snowLine) / SNOW_BAND)); return t * t * (3 - 2 * t); };
  const light = makeLight(renderer, scene, camera, hour, {
    weather, clouds: Math.round(num('clouds', quality.clouds)), occlusion: num('ao', quality.ao) > 0, temporal: num('taa', 1) > 0, bloom: num('bloom', quality.bloom) > 0,
    nearShadow: room > 17 && num('nearshadow', 1) > 0, middleShadow: num('midshadow', 1) > 0, box: { min: new Vector3(-grid.hx, -150, -grid.hz), max: new Vector3(grid.hx, 900, grid.hz) }, seed, thin: num('thin', 1),
  });
  // (The houses' grounds, fitted to the land: made on it in every square they reach.)
  const grounds = W.places.flatMap((q) => (q.ground ? [q.ground] : []));
  const coverAt = (x: number, z: number) => W.cover[Math.min(field.nz - 1, Math.max(0, Math.round((z - field.z0) / field.cell))) * field.nx + Math.min(field.nx - 1, Math.max(0, Math.round((x - field.x0) / field.cell)))];
  // (On the route page, the way's track: how far to one side of its middle, which the ground's material draws as ruts and bare earth.)
  let trackAt: ((x: number, z: number) => number) | null = null;
  const plainLook = groundLook(coverAt, W.plan.n % 997);
  const look: typeof plainLook = { ...plainLook, turf: (x, z, y, slope) => { const c = plainLook.turf(x, z, y, slope); if (trackAt) c[3] = trackAt(x, z); return c; } };
  // (What grows reads what lies at a point through these: on the route page, nothing grows on the way, nor trees close beside it.)
  let growCover = coverAt, treeCover = coverAt;
  // (And nothing of the world's grows inside a place standing in it, which has its own: `placesBuilt`, below.)
  // (Nor on a cave's camp or its mound, nor trees close about them: `caves`, below, once the ways are laid.)
  let caves: WorldCaves | null = null;
  const growHere = (x: number, z: number) => (placesBuilt.inside(x, z) || caves?.ground(x, z, 0.5) ? COVER.shore : growCover(x, z));
  const treesHere = (x: number, z: number) => (placesBuilt.inside(x, z) || caves?.ground(x, z, 4) ? COVER.shore : treeCover(x, z));
  // The sea far off: one sheet at its level, out beyond the world's edge, smooth enough to show the sky; a little under the game's own
  // sea, which is drawn about the walker (`WorldSea`, below) out to three and a half kilometres, and only beyond it: a ring about the
  // game's sea's middle, which `WorldSea` moves with it. (A whole sheet under it showed through where the swell's troughs, 0.8 metres
  // deep, went below it, in ovals ringed with foam; and the game's sea, drawn as seen into, saw the dark sheet 0.6 metres under it
  // everywhere instead of its bed.)
  const water = new MeshStandardNodeMaterial({ color: 0x0b2430, roughness: 0.07, metalness: 0 });
  const sea = new Mesh(new RingGeometry(SEA_RING, Math.hypot(grid.hx, grid.hz) + 24000, 256, 1), water);
  sea.rotation.x = -Math.PI / 2; sea.position.y = -0.6; sea.receiveShadow = true;
  scene.add(sea);
  const drop = (meshes: (Mesh | InstancedMesh)[]) => { for (const m of meshes) { scene.remove(m); m.geometry.dispose(); } };
  /** A square's land, which also throws its shadow into the finer picture from the sun about the walker (`SunPicture`). */
  const landMesh = (b: MeshBuilder, material: Material) => { const m = meshOf(b, material, hour); m.layers.enable(SunPicture.LAYER); return m; };
  // (That picture is drawn again when the walker has gone a hundred metres, and when land or a place has come or gone within its
  // reach, then no oftener than every three seconds: squares come in a few a frame, and each drawing costs about a frame.)
  let middleDirty = true, middleDrawn = -Infinity;
  /** Whether the eye is shut in under the land, in a cave or the deeps, where nothing of the world above is drawn (`WorldCaves.buried`). */
  let buried = false;

  // ---- tiles and squares, from the workers
  const tiles = new Map<string, TileData>(), tileWait = new Map<string, Promise<TileData>>(), tileResolve = new Map<string, (t: TileData) => void>();
  let routeReply: ((m: RouteReply) => void) | null = null;
  worldWorker.onmessage = (e) => {
    if (e.data.type === 'tile') { const t = e.data.tile as TileData, key = `${t.i},${t.j}`; tiles.set(key, t); tileResolve.get(key)?.(t); }
    else if (e.data.type === 'route') routeReply?.(e.data as RouteReply);
    else if (e.data.type === 'ways') netReply?.(e.data as NetReply);
    else if (e.data.type === 'leg') onLeg?.(e.data as { to: string; way: Way | null });
  };
  // The world's ways joining its places (`networkLines` in `route.ts`), every one graded on the land at a metre in the world's worker,
  // before any square is asked for, since each is made with the beds it crosses: its roads, tracks and paths, and a leg from each
  // coastal town; a castle's valley's leg once it is laid out (`onSite`, below). (`?ways=0` lays none.)
  interface NetReply { lines: { kind: string; to?: string }[]; ways: Way[]; rivers?: Way[] }
  let netReply: ((m: NetReply) => void) | null = null, onLeg: ((m: { to: string; way: Way | null }) => void) | null = null;
  // The route page: the way to walk, laid and graded in the world's worker, before any square is asked for, since each is made with its bed.
  const game = document.querySelector<HTMLMetaElement>('meta[name="dungeons-game"]')?.content || './place.html';
  const reply = routePage
    ? await new Promise<RouteReply>((resolve) => { routeReply = resolve; hud.textContent = 'Laying the way…'; worldWorker.postMessage({ type: 'route', from: params.get('from'), to: params.get('to') }); })
    : null;
  const route = reply?.route && reply.way
    ? new RouteWalk({ ...reply, route: reply.route, way: reply.way }, { seed, grid, broad: Math.max(40, Number(params.get('broad')) || 300), beyond: params.has('beyond') ? Math.max(0, Number(params.get('beyond'))) : 200, game, size })
    : null;
  if (reply && !route) hud.textContent = 'This world has no way from a town to a valley head to walk.';
  const net = !route && !reply && params.get('ways') !== '0'
    ? await new Promise<NetReply>((resolve) => { netReply = resolve; hud.textContent = 'Laying the ways…'; worldWorker.postMessage({ type: 'ways', rivers: params.get('rivers') !== '0' }); })
    : null;
  /** A way as it was graded on the world's land, what place's leg it is if any, and the ground it reaches. */
  interface Laid { way: Way; to?: string; box: [number, number, number, number] }
  const boxOf = (way: Way): Laid['box'] => { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const [x, z] of way.points) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return [x0 - WAY_REACH, z0 - WAY_REACH, x1 + WAY_REACH, z1 + WAY_REACH]; };
  const laid: Laid[] = route ? [{ way: route.way, box: boxOf(route.way) }] : (net?.ways ?? []).map((way, k) => ({ way, to: net!.lines[k].to, box: boxOf(way) }));
  // (The ways as drawn: graded again where places stand, so that each comes through the band about a place as a way (`wayThroughHoles`).)
  let ways: Way[] = laid.map((l) => l.way), wayIxs = ways.map((w) => new WayIndex(w));
  /** Whether a stretch of ground is within reach of a way. */
  const waysAbout = (x0: number, z0: number, x1: number, z1: number) => ways.filter((_, k) => { const b = laid[k].box; return b[0] < x1 && b[2] > x0 && b[1] < z1 && b[3] > z0; });
  // The world's rivers (`river.ts`): their beds cut into the squares as the ways' are, after the ways (`withRivers`: cut first, a road
  // beside a river filled its channel; where a way crosses one, it goes through by a ford), and their water drawn (`WorldWater`,
  // below). A cave's camp, levelled after both, is kept clear of their water. (`?rivers=0` lays none.)
  const rivers = (net?.rivers ?? []).map((way) => { const ix = new WayIndex(way), b = boxOf(way), r = ix.reach - WAY_REACH; return { way, ix, box: [b[0] - r, b[1] - r, b[2] + r, b[3] + r] as Laid['box'] }; });
  const riversAbout = (x0: number, z0: number, x1: number, z1: number) => rivers.filter((r) => r.box[0] < x1 && r.box[2] > x0 && r.box[1] < z1 && r.box[3] > z0).map((r) => r.way);
  /** Whether a point is in a river's water or on its banks, within `by` of its bed's edge. */
  const inRiver = (x: number, z: number, by: number) => { for (const r of rivers) { if (x < r.box[0] || x > r.box[2] || z < r.box[1] || z > r.box[3]) continue; const n = r.ix.near(x, z); if (n && n.d < alongWay(r.way, 'halves', n.at, r.way.half) + by) return true; } return false; };
  if (net) {
    // Their tracks and footpaths drawn by the ground's material; nothing growing on them, nor trees close beside them, as on the route page.
    trackAt = (x, z) => trackField(wayIxs, x, z);
    const clearOf = (clear: number) => (x: number, z: number) => { for (const ix of wayIxs) { const n = ix.near(x, z); if (n && n.d < ix.way.half + clear) return COVER.shore; } return inRiver(x, z, clear) ? COVER.shore : coverAt(x, z); };
    growCover = clearOf(0.8); treeCover = clearOf(4);
  }
  if (route) {
    trackAt = (x, z) => route.track(x, z); growCover = route.coverFor(coverAt, 0.8); treeCover = route.coverFor(coverAt, 4);
    // (The ink map of the stretch the way crosses: from what the world's worker handed over, which is all the ink map needs.)
    route.setWorld(worldMapOf(W as unknown as HandedWorld));
    document.getElementById('mapbutton')?.addEventListener('click', (e) => { e.preventDefault(); route.toggleInk(); (e.currentTarget as HTMLElement).blur(); });
    document.getElementById('inkpanel')?.addEventListener('click', () => route.toggleInk(false));
  }
  const tile = (i: number, j: number): Promise<TileData> => {
    const key = `${i},${j}`;
    if (tiles.has(key)) return Promise.resolve(tiles.get(key)!);
    let p = tileWait.get(key);
    if (!p) { p = new Promise((r) => tileResolve.set(key, r)); tileWait.set(key, p); worldWorker.postMessage({ type: 'tile', i, j }); }
    return p;
  };
  const cores = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
  const pool = Array.from({ length: cores }, () => ({ w: new Worker(new URL('./squareWorker.ts', import.meta.url), { type: 'module' }), busy: false, has: new Set<string>() }));
  const squares = new Map<string, Sq>(), pending = new Set<string>(), squareMs: number[] = [];
  /** How many caves had been laid when each square pending was asked for: one that comes back made without a cave laid since is asked for again. */
  const askedWith = new Map<string, number>();
  const cavesNear = (x0: number, z0: number, size: number) => (caves?.sites ?? []).filter((c) => nearCave(c, x0 + size / 2, z0 + size / 2, size / 2));
  const finePending = new Set<string>(), fineMs: number[] = [];
  // (Not on the route page: the tussocks and rills of the half metre would be laid on the way's bed too.)
  let fineOn = !route && readFine();
  for (const p of pool) p.w.onmessage = (e) => {
    const m = e.data, key = `${m.i},${m.j}`;
    p.busy = false;
    if (m.type === 'fine') {
      finePending.delete(key); fineMs.push(m.ms);
      const sq = squares.get(key);
      if (sq && fineOn) sq.fine = (m.quarters as FineSquare[]).map((q) => ({ ...q, meshes: null, level: -1, triangles: 0 }));
      return;
    }
    pending.delete(key); squareMs.push(m.ms);
    if ((askedWith.get(key) ?? 0) < (caves?.sites.length ?? 0) && cavesNear(m.x0, m.z0, SQUARE.size).some((c) => caves!.sites.indexOf(c) >= (askedWith.get(key) ?? 0))) return;
    if (colliders.covers(m.x0, m.z0, m.x0 + SQUARE.size, m.z0 + SQUARE.size)) landVersion++;
    squares.set(key, { i: m.i, j: m.j, x0: m.x0, z0: m.z0, heights: m.heights, errors: m.errors, meshes: null, level: -1, triangles: 0, fine: null, fineShown: false, fineWanted: false, farMesh: null, farLevel: -1, farTriangles: 0, nearWanted: true, farWanted: false });
  };
  const request = async (i: number, j: number) => {
    const key = `${i},${j}`, worker = pool.find((p) => !p.busy);
    if (!worker || pending.has(key) || squares.has(key)) return;
    worker.busy = true; pending.add(key);
    const need = tilesFor(grid, i, j), data = await Promise.all(need.map(([a, b]) => tile(a, b)));
    const send = data.filter((t) => !worker.has.has(`${t.i},${t.j}`));
    for (const t of send) worker.has.add(`${t.i},${t.j}`);
    // (Only the places near enough to reach into it, as `makeSquare` reckons: a mountain top's hole is a lattice of some megabytes.)
    const [x0, z0] = squareOrigin(grid, i, j), mx = x0 + SQUARE.size / 2, mz = z0 + SQUARE.size / 2;
    const holes = placesBuilt.holes().filter((h) => { const r = Math.hypot(h.hx, h.hz) + 600 + SQUARE.size; return Math.abs(mx - h.cx) < r && Math.abs(mz - h.cz) < r; });
    askedWith.set(key, caves?.sites.length ?? 0);
    worker.w.postMessage({ i, j, seed: W.plan.n, grid, need, tiles: send, grounds, ways: [...riversAbout(x0, z0, x0 + SQUARE.size, z0 + SQUARE.size), ...waysAbout(x0, z0, x0 + SQUARE.size, z0 + SQUARE.size)], holes, caves: cavesNear(x0, z0, SQUARE.size) });
  };
  /** Asks a worker to split a square into four at half a metre, from its own heights. */
  const requestFine = (sq: Sq) => {
    const key = `${sq.i},${sq.j}`, worker = pool.find((p) => !p.busy);
    if (!worker || finePending.has(key)) return;
    worker.busy = true; finePending.add(key);
    const heights = sq.heights.slice();
    worker.w.postMessage({ type: 'fine', i: sq.i, j: sq.j, x0: sq.x0, z0: sq.z0, heights, seed: W.plan.n, grounds, caves: cavesNear(sq.x0, sq.z0, SQUARE.size) }, [heights.buffer]);
  };
  const squareAt = (x: number, z: number) => squares.get(`${Math.floor((x + grid.hx) / SQUARE.size)},${Math.floor((z + grid.hz) / SQUARE.size)}`);
  /** A height from a square's lattice, at a point given in its points from its north-west corner. */
  const sample = (h: Float32Array, fx: number, fz: number): number => {
    const n = SQUARE.n, cx = Math.min(n - 1.001, Math.max(0, fx)), cz = Math.min(n - 1.001, Math.max(0, fz)), a = Math.floor(cx), b = Math.floor(cz), tx = cx - a, tz = cz - b;
    return h[b * n + a] * (1 - tx) * (1 - tz) + h[b * n + a + 1] * tx * (1 - tz) + h[(b + 1) * n + a] * (1 - tx) * tz + h[(b + 1) * n + a + 1] * tx * tz;
  };
  /** The height of the ground at a point: from what is drawn there, its square or the square's quarter at half a metre, else from the world's lattice. */
  const heightAt = (x: number, z: number): number => {
    const s = squareAt(x, z);
    if (!s) return field.smoothAt(x, z);
    if (s.fineShown && s.fine) {
      const q = s.fine[(x - s.x0 >= FINE.size ? 1 : 0) + (z - s.z0 >= FINE.size ? 2 : 0)];
      return sample(q.heights, (x - q.x0) / FINE.cell, (z - q.z0) / FINE.cell);
    }
    return sample(s.heights, x - s.x0, z - s.z0);
  };
  /**
   * Whether every square under a stretch of ground is in, at the fineness it is wanted at: what grows
   * there is grown on the ground as it will be drawn.
   */
  const squaresUnder = (x0: number, z0: number, s: number) => [[x0, z0], [x0 + s - 0.01, z0], [x0, z0 + s - 0.01], [x0 + s - 0.01, z0 + s - 0.01]].every(([x, z]) => { const q = squareAt(x, z); return q && q.fineWanted === q.fineShown; });

  // ---- the far land: the world's own lattice, read every 32 metres, in blocks of four squares by four, with holes where squares lie
  const BLOCK = 4, FAR = 32, farMeshes = new Map<string, Mesh[]>(), farDirty = new Set<string>();
  const blockOf = (i: number, j: number) => `${Math.floor(i / BLOCK)},${Math.floor(j / BLOCK)}`;
  for (let bj = 0; bj < Math.ceil(SZ / BLOCK); bj++) for (let bi = 0; bi < Math.ceil(SX / BLOCK); bi++) farDirty.add(`${bi},${bj}`);
  let landDrawn = false;
  const buildFar = (key: string) => {
    const [bi, bj] = key.split(',').map(Number), turf = new MeshBuilder(), rock = new MeshBuilder();
    // (A metre low, so that where a square lies beside it the square's own ground is what shows.)
    const low = (x: number, z: number) => field.smoothAt(x, z) - 1;
    for (let j = bj * BLOCK; j < Math.min(SZ, (bj + 1) * BLOCK); j++) for (let i = bi * BLOCK; i < Math.min(SX, (bi + 1) * BLOCK); i++) {
      const sq = squares.get(`${i},${j}`);
      if (sq && (sq.meshes || sq.fineShown || sq.farMesh)) continue;
      const [x0, z0] = squareOrigin(grid, i, j);
      // (As the game's far land, all of it one sheet that the material makes rock of where it is steep: `bare` of nothing lays no rock.)
      layTerrain(turf, rock, low, {
        area: { x0, x1: x0 + SQUARE.size, z0, z1: z0 + SQUARE.size }, cell: FAR, skip: (c) => placesBuilt.inside((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2), seed: 7, stone: [0.6, 0.58, 0.56], turfScale: 2.3, rockScale: 0.4, bare: 0,
        colour: (x, z) => distantLook.turf(x, z, field.smoothAt(x, z), 0),
        rock: () => [0, 0, 0],
      });
    }
    drop(farMeshes.get(key) ?? []);
    farMeshes.delete(key);
    const made = turf.triangleCount ? [meshOf(turf, materials.far, hour)] : [];
    for (const m of made) { m.castShadow = false; scene.add(m); }
    farMeshes.set(key, made);
  };

  // ---- what grows: about the walker, grass, flowers and whole trees; further, trees grown simply; beyond, painted trees
  const lows = new Map<string, InstancedMesh[]>(), nears = new Map<string, (Mesh | InstancedMesh)[]>(), mids = new Map<string, (Mesh | InstancedMesh)[]>(), fars = new Map<string, { at: Vector3; meshes: InstancedMesh[] }>();
  // How far inside the world's woods each point lies: a wood is close in its heart and thins to its edge, with single trees past it
  // and bramble, bushes and young trees along it (`treesIn`, `growTrees`).
  const depthAt = woodDepth(W.cover, field.nx, field.nz, field.x0, field.z0, field.cell);
  // The world's land far off, as the game's far land: what covers it and how it lies, for its material (`farLook`).
  const distantLook = farLook(coverAt, depthAt, (x, z) => field.smoothAt(x, z), 'greystone', snowLine, SNOW_BAND);
  setFarCover(season);
  let counts = { tufts: 0, trees: 0, farTrees: 0 };
  const lowBlock = (bx: number, bz: number) => {
    const x0 = bx * LOW, z0 = bz * LOW, sets = growLow(x0, z0, LOW, heightAt, growHere, W.plan.n % 997, season, winterAt), meshes = cardsOf(sets);
    for (const m of meshes) scene.add(m);
    lows.set(`${bx},${bz}`, meshes);
    counts.tufts += sets.reduce((s, q) => s + q.matrices.length / 16, 0);
  };
  /** A block's trees grown whole (with the bramble, bushes and young trees of any wood's edge in it), or simply. */
  const treeBlock = (bx: number, bz: number, simply = false) => {
    const key = `${bx},${bz}`, x0 = bx * LOW, z0 = bz * LOW, trees = treesIn(x0, z0, LOW, treesHere, heightAt, W.plan.n, depthAt), out: (Mesh | InstancedMesh)[] = [];
    const level = simply ? 'simple' : 'whole';
    const { wood, sets, owners } = growTrees(trees, heightAt, season, simply, simply ? undefined : { x0, z0, size: LOW, coverAt: treesHere, depthAt, seed: W.plan.n }, winterAt);
    for (const [name, b] of wood) {
      if (!b.triangleCount) continue;
      // (Each point of wood says which tree it is, for the level it is drawn at: `aTree`.)
      const m = meshOf(b, materials[`${name}:${level}`], hour);
      m.geometry.setAttribute('aTree', new BufferAttribute(owners.get(name)!, 4));
      out.push(m);
    }
    out.push(...cardsOf(sets, level));
    // (Those grown simply are beyond the sun's shadows about the walker, and cast none.)
    // (Whole trees cast their shadows in the sun's finer picture too, so that past the near map their crowns still shade themselves.)
    for (const m of out) { if (simply) m.castShadow = false; else if (m.castShadow) m.layers.enable(SunPicture.LAYER); scene.add(m); }
    if (!simply) { counts.trees += trees.length; nears.set(key, out); light.redraw(); middleDirty = true; } else mids.set(key, out);
    rising.set(`${level}:${key}`, { bi: bx, bj: bz, level, t0: performance.now() });
  };
  /** Blocks of trees just grown, coming in over `RISE` milliseconds (`treeGrownMap`); and one let go of, gone at once. */
  const RISE = 600, rising = new Map<string, { bi: number; bj: number; level: 'whole' | 'simple'; t0: number }>();
  const letGo = (bi: number, bj: number, level: 'whole' | 'simple') => { rising.delete(`${level}:${bi},${bj}`); grownMap.set(bi, bj, level, 0); };
  /** Painted trees in a square's ground: all of them, each drawn so only beyond where it is drawn simply (`treeShare`). Made once. */
  const farTreeBlock = (i: number, j: number) => {
    const [x0, z0] = squareOrigin(grid, i, j), key = `${i},${j}`, at = me.clone();
    const trees = treesIn(x0, z0, SQUARE.size, treesHere, heightAt, W.plan.n, depthAt);
    const meshes = cardsOf(farTrees(trees, heightAt, season, winterAt), 'painted');
    for (const m of meshes) { m.castShadow = false; scene.add(m); }
    fars.set(key, { at, meshes });
  };

  // ---- where one stands, and walking
  const place = (spec: string): Vector3 => {
    const m = spec.match(/^(valley|island|mountain|coast)(\d)$/), q = m ? W.places.find((p) => p.kind === m[1] && p.n === Number(m[2])) : undefined;
    if (q) return new Vector3(q.x, 0, q.z);
    const xz = spec.split(',').map(Number);
    return xz.length === 2 && xz.every(Number.isFinite) ? new Vector3(xz[0], 0, xz[1]) : new Vector3(W.places[0]?.x ?? 0, 0, W.places[0]?.z ?? 0);
  };
  // ---- what is kept of this world in the browser (`dungeons.world.<seed>`): where the walker stood and which way it faced, the places
  // reached, each place's game as it stands, and the caves been to and their chests opened. Written every two seconds and as the page is
  // left, read here, so that a reload, or coming back another day, finds the world as it was left. `?fresh` forgets it first. (Not on
  // the route page, which walks its way afresh every time.)
  interface Kept { at?: number[]; inside?: boolean; reached?: string[]; places?: Record<string, PlaceState>; caves?: CaveProgress }
  const keptKey = `dungeons.world.${seed}${size ? `.${size.x}x${size.z}` : ''}`, keeping = !routePage;
  if (keeping && params.has('fresh')) try { localStorage.removeItem(keptKey); } catch { /* (nothing kept) */ }
  const kept: Kept = keeping ? (() => { try { const k = JSON.parse(localStorage.getItem(keptKey) ?? '{}'); return k && typeof k === 'object' ? k : {}; } catch { return {}; } })() : {};
  const keptAt = !params.has('at') && Array.isArray(kept.at) && kept.at.length === 5 && kept.at.every(Number.isFinite) ? kept.at : null;
  // Where one stands first, unless the address or what was kept says: on the quay of the first harbour town, some steps in from its
  // edge, facing the town with the sea at one's back. (In a town's frame the sea lies to +z; the frame is turned by `turn` into the world's.)
  const quay = W.places.find((q) => q.kind === 'coast' && q.town);
  const onQuay = quay?.town ? { x: quay.x + Math.sin(quay.town.turn) * 6, z: quay.z - Math.cos(quay.town.turn) * 6, yaw: -quay.town.turn } : null;
  const startAt = params.has('at') ? place(params.get('at')!) : keptAt ? new Vector3(keptAt[0], keptAt[1], keptAt[2]) : onQuay ? new Vector3(onQuay.x, 0, onQuay.z) : place(W.places.find((q) => q.kind === 'valley') ? 'valley1' : `${W.places[0]?.kind ?? 'valley'}1`);
  const startYaw = keptAt ? keptAt[3] : !params.has('at') && onQuay ? onQuay.yaw : 0, startPitch = keptAt ? keptAt[4] : -0.05;
  /** The height the walker stood at when it was kept in a place: stood on again when the place is built (an upper floor, a quay). */
  let standOn: { x: number; z: number; y: number } | null = keptAt && kept.inside ? { x: keptAt[0], z: keptAt[2], y: keptAt[1] } : null;
  /** The place nearest a point, and how far off it is. */
  const nearestPlace = (x: number, z: number) => W.places.reduce<{ q: WorldPlace | null; d: number }>((best, q) => { const d = Math.hypot(q.x - x, q.z - z); return d < best.d ? { q, d } : best; }, { q: null, d: Infinity });
  // The game's own body (`Player`): its pace, its weight, the steps it climbs and its jump, walking on the land as it is drawn and stopped
  // by the trunks of trees (`WorldColliders`: a patch of ground about it, made again as it goes). The first step of the world becoming
  // the game (`docs/06-world.md`, *The world as the game*); the walk had been a camera slid over the ground.
  let landVersion = 0;
  const colliders = new WorldColliders(heightAt, (x0, z0, x1) => treesIn(x0, z0, x1 - x0, treesHere, heightAt, W.plan.n, depthAt).map((t) => ({ x: t.x, z: t.z, r: Math.max(0.2, t.girth * 1.1) })), (x, z) => placesBuilt.inside(x, z, 0.5) || !!caves?.inHole(x, z));
  // Places built into the world as one comes to them (`WorldPlaces`, step 2): every kind. `?places=0` builds none.
  // The places' games speak through a line low in the view, as the game's own does (its `toast`), and the keys held are in the panel.
  const toastLine = document.createElement('div');
  Object.assign(toastLine.style, { position: 'fixed', left: '50%', bottom: '22%', transform: 'translateX(-50%)', maxWidth: 'min(80vw, 34em)', textAlign: 'center', padding: '8px 16px', borderRadius: '4px', background: 'rgba(11, 10, 9, .62)', color: '#ece6da', font: '15px/1.4 ui-serif, Georgia, serif', pointerEvents: 'none', opacity: '0', transition: 'opacity .35s', zIndex: '4' });
  toastLine.setAttribute('role', 'status');
  document.body.appendChild(toastLine);
  let toastTimer = 0;
  const toast = (message: string) => { toastLine.textContent = message; toastLine.style.opacity = '1'; clearTimeout(toastTimer); toastTimer = window.setTimeout(() => { toastLine.style.opacity = '0'; }, 4200); };
  const keysHeld = new Map<string, string[]>();
  // The game's own sound (`Sound`): wind and leaves out of doors, a room's tone under a roof, footsteps by what is underfoot, the sea on
  // the shore, sheep and goats, and the places' doors, keys and levers. Started at the first click or key, as browsers ask; `N` mutes it.
  const sound = new Sound();
  window.addEventListener('pointerdown', () => sound.start(), { once: true });
  window.addEventListener('keydown', () => sound.start(), { once: true });
  const gameUi = (name: string): GameUi => ({
    toast, sound: (event) => sound.play(event),
    keysChanged: (keys) => keysHeld.set(name, keys),
    won: (seconds) => toast(`You reached the heart of ${name} in ${seconds >= 60 ? `${Math.floor(seconds / 60)} min ` : ''}${Math.round(seconds % 60)} s.`),
  });
  // ---- the air and the tones of the land, as the game draws them at the place the walker is at (`PlaceLook`): its weather, on its own
  // ground; the colours its far land, its distant grass and its bare ground take (a mountain top's are browner and stonier); and its
  // town's paving, laid by its streets. The world's own between places: fair weather on the sea's level, the season's far colours.
  // Eased in from some eight hundred metres out from a place's land, whole within a hundred and fifty of it; where two are near, shared.
  const worldLook = { ...farCoverOf(season), sward: [0.225, 0.3, 0.066], bare: [1, 1, 1, 0] };
  // Winter on the world's heights, as the game draws its winter mountains: over the snow line (`?snowline=`, five hundred metres) its
  // materials lay snow on all but the steep faces, fill the rock's hollows and tread it on the tracks, coming in over sixty metres,
  // patchy at first; what grows there is winter's (`winterAt`); the far land is the game's winter range (`farLook`); and a mountain
  // top whose house stands over the line is built as the game builds one in winter (`winterAbove`). Below it, the season's.
  snowUniforms.uSnow.value = 0; snowUniforms.uSnowLine.value.set(0, 0); snowUniforms.uSnowWinter.value.set(snowLine, SNOW_BAND);
  let lookAt = -1e9, paved: string | null = null;
  const easeLook = (now: number) => {
    if (now - lookAt < 300) return;
    lookAt = now;
    let total = 0, nearest: { spec: string; out: number } | null = null;
    const parts = placesBuilt.looks().map((p) => {
      const out = holeAt(p.hole, me.x, me.z).out, t = Math.min(1, Math.max(0, (out - 150) / 650)), w = 1 - t * t * (3 - 2 * t);
      if (p.look.paving && out < 300 && (!nearest || out < nearest.out)) nearest = { spec: p.spec, out };
      total += w;
      return { ...p, w };
    }).filter((p) => p.w > 0.001);
    const k = total > 1 ? 1 / total : 1, world = 1 - Math.min(1, total);
    const mixed = (own: number, of: (p: (typeof parts)[number]) => number) => world * own + parts.reduce((sum, p) => sum + p.w * k * of(p), 0);
    if (!weatherAsked) {
      const ew = (p: (typeof parts)[number]) => p.look.weather;
      light.setWeather({
        cloud: mixed(weather.cloud, (p) => ew(p).cloud), mist: mixed(weather.mist, (p) => ew(p).mist), haze: mixed(weather.haze, (p) => ew(p).haze), rain: weather.rain,
        layered: mixed(weather.layered ? 1 : 0, (p) => (ew(p).layered ? 1 : 0)) > 0.5,
      }, mixed(0, (p) => ew(p).floor));
    }
    const col = (own: number[], of: (p: (typeof parts)[number]) => number[] | undefined) => own.map((v, c) => mixed(v, (p) => (of(p) ?? own)[c]));
    farUniforms.uFarWood.value.set(...(col(worldLook.wood, (p) => p.look.far?.wood) as [number, number, number]));
    farUniforms.uFarGrass.value.set(...(col(worldLook.grass, (p) => p.look.far?.grass) as [number, number, number]));
    groundUniforms.uSward.value.set(...(col(worldLook.sward, (p) => p.look.far?.sward) as [number, number, number]));
    groundUniforms.uBare.value.set(...(col(worldLook.bare, (p) => p.look.far?.bare) as [number, number, number, number]));
    // A town's paving frame: the nearest town's, while the walker is in it or near; one at a time, as the ground's program reads one.
    const town = (nearest as { spec: string; out: number } | null)?.spec ?? null;
    if (town !== paved) {
      const p = town ? placesBuilt.looks().find((q) => q.spec === town) : undefined;
      setPaving(p?.look.paving ?? { x0: 1e7, z0: 1e7, cell: 1, nx: 1, nz: 1, data: new Float32Array(4) }, room >= 20 && num('paveframe', 1) > 0, p ? { u: p.frame.u, v: p.frame.v, hx: p.frame.hx, hz: p.frame.hz, turn: p.frame.turn } : undefined);
      paved = town;
    }
  };
  // (On a smaller machine, or at the lowest detail, one place standing at a time, the one before let go of as the next is built: some
  // places are five to eight million triangles. `?most=` says how many.)
  const small = ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4 || qualityChosen(params) === 'low' || matchMedia('(pointer: coarse)').matches;
  const placesBuilt = new WorldPlaces({ seed, size, most: Math.max(1, num('most', small ? 1 : 2)), scene, renderer, lamps: room >= 20, keep: params.get('keep') === '1', ui: gameUi, colliders, places: params.get('places') === '0' ? [] : W.places, hour, season, texSize: num('tex', quality.tex), winterAbove: snowLine, turf: materials.placeTurf, turfs: { island: materials.islandTurf, mountain: materials.mountainTurf }, sunDir: light.sunDir, atmosphere: light.atmosphere });
  /** Where a square's triangles are left out, under a place standing in the world: only for a square that reaches into one. */
  const underPlace = (x0: number, z0: number, size: number) => {
    const near = placesBuilt.holes().some((h) => Math.hypot(Math.max(0, x0 - h.cx, h.cx - x0 - size), Math.max(0, z0 - h.cz, h.cz - z0 - size)) < Math.hypot(h.hx, h.hz));
    // (And over a cave's hole, the tunnel's first metres, which the cave's mound covers.)
    const holes = cavesNear(x0, z0, size);
    if (holes.length) return (x: number, z: number) => (near && placesBuilt.inside(x, z, 2.5)) || holes.some((c) => inCaveHole(c, x, z));
    return near ? (x: number, z: number) => placesBuilt.inside(x, z, 2.5) : undefined;
  };
  const drawn = new Vector2();
  // The game's own sea, about the walker, or a standing place's own (`WorldSea`).
  const worldSea = new WorldSea({ scene, atmosphere: light.atmosphere, field, hour, sheet: sea });
  placesBuilt.onSea = (d) => worldSea.override(d);
  // The world's lakes, and its rivers near the walker (`WorldWater`).
  const worldWater = new WorldWater({ scene, atmosphere: light.atmosphere, hour, lakes: (W as unknown as HandedWorld).lakes ?? [], rivers: rivers.map((r) => r.way), inside: (x, z, by) => placesBuilt.inside(x, z, -by) });
  /** The level of a lake at a point (on the world's lattice), or nothing where there is none. */
  const lakeAt = (x: number, z: number) => { const i = Math.round((x - field.x0) / field.cell), j = Math.round((z - field.z0) / field.cell), lake = (W as unknown as HandedWorld).lake; return lake && i >= 0 && j >= 0 && i < field.nx && j < field.nz ? lake[j * field.nx + i] : 0; };
  if (kept.places) placesBuilt.restore(kept.places);
  /** The ways as drawn, graded again on the land as the places standing leave it (`wayThroughHoles`): those near a place, the rest as laid. */
  const regrade = () => {
    const holes = placesBuilt.holes();
    ways = laid.map((l) => { const near = holes.filter((h) => { const r = Math.hypot(h.hx, h.hz) + 200; return l.box[0] < h.cx + r && l.box[2] > h.cx - r && l.box[1] < h.cz + r && l.box[3] > h.cz - r; }); return near.length ? wayThroughHoles(l.way, near) : l.way; });
    wayIxs = ways.map((w) => new WayIndex(w));
  };
  /** Makes again all that was made on a stretch of ground: its squares, what grows on it, the far land about it, the body's ground. */
  const remakeAbout = (x0: number, z0: number, x1: number, z1: number) => {
    const near = (bx: number, bz: number, sz: number) => bx < x1 && bx + sz > x0 && bz < z1 && bz + sz > z0;
    for (const [k, sq] of squares) if (near(sq.x0, sq.z0, SQUARE.size)) {
      drop(sq.meshes ?? []); for (const q of sq.fine ?? []) drop(q.meshes ?? []); if (sq.farMesh) drop([sq.farMesh]);
      squares.delete(k); farDirty.add(blockOf(sq.i, sq.j));
    }
    for (const [k, meshes] of [...lows, ...nears, ...mids]) {
      const [i, j] = k.split(',').map(Number);
      if (!near(i * LOW, j * LOW, LOW)) continue;
      drop(meshes); lows.delete(k); if (nears.delete(k)) grownMap.set(i, j, 'whole', 0); if (mids.delete(k)) grownMap.set(i, j, 'simple', 0);
    }
    for (const [k, f] of fars) { const [i, j] = k.split(',').map(Number), [fx, fz] = squareOrigin(grid, i, j); if (near(fx, fz, SQUARE.size)) { drop(f.meshes); fars.delete(k); } }
    middleDirty = true; light.redraw(); landVersion++;
  };
  // ---- The caves in the hillsides (`caves.ts`): spots for them found roughly beside the ways, on the world's lattice, away from the
  // places, the water and the ways' beds; each laid exactly once the land at a metre is in about it, and the land it changes made again.
  if (net && params.get('caves') !== '0') {
    const t0 = performance.now();
    const offWays = (x: number, z: number, by: number) => { for (const ix of wayIxs) { const n = ix.near(x, z); if (n && n.d < ix.way.half + by) return false; } return true; };
    const dry = (x: number, z: number) => { const c = coverAt(x, z); return c !== COVER.sea && c !== COVER.lake && field.smoothAt(x, z) > 3; };
    // (Clear of where any place may stand, whose land fills a square of up to a kilometre and a half: a cave under a place's hole would
    // be cut off by it.)
    const offPlaces = (x: number, z: number) => W.places.every((q) => Math.hypot(x - q.x, z - q.z) > (q.kind === 'valley' || q.kind === 'coast' ? 1100 : 800));
    // (And well inside the squares at a metre: one found past their edge, beside a way that ran to it, had no camp levelled before its
    // mouth nor hole cut behind it, and could not be walked into.)
    const spots = caveSpots((x, z) => field.smoothAt(x, z), ways, (x, z) => dry(x, z) && offPlaces(x, z) && offWays(x, z, 2.5) && !inRiver(x, z, 8) && insideSquares(grid, x, z, 150), Math.max(0, num('caves', 8)));
    const spotMs = performance.now() - t0;
    const squareKey = (x: number, z: number) => `${Math.floor((x + grid.hx) / SQUARE.size)},${Math.floor((z + grid.hz) / SQUARE.size)}`;
    const landIn = (x0: number, z0: number, x1: number, z1: number) => {
      for (let z = z0; z < z1 + SQUARE.size; z += SQUARE.size) for (let x = x0; x < x1 + SQUARE.size; x += SQUARE.size) if (!squares.has(squareKey(Math.min(x, x1), Math.min(z, z1)))) return false;
      return true;
    };
    caves = new WorldCaves(spots, {
      scene, colliders, heightAt, landIn, seed: W.plan.seed, cover: worldLook.sward as [number, number, number], lattice: (x, z) => field.smoothAt(x, z),
      asked: (params.get('dungeon') ?? '').split(',').filter(Boolean),
      deepsSeed: params.get('deeps') ?? undefined,
      open: (x, z) => dry(x, z) && !placesBuilt.inside(x, z, 30) && offWays(x, z, 2.5) && !inRiver(x, z, 6),
    });
    if (kept.caves) caves.restore(kept.caves);
    caves.onLaid = (_site, b) => remakeAbout(b[0], b[1], b[2], b[3]);
    caves.onBuilt = () => { light.redraw(); middleDirty = true; };
    console.log(`caves: ${spots.length} spots found beside the ways in ${spotMs.toFixed(0)} ms`);
  }
  // A castle's valley's leg, once it is laid out: from where its own road begins (the last point of its `track`, where the player
  // arrives) to the nearest way, laid and graded in the world's worker; and the ground it crosses made again with its bed.
  if (net) {
    placesBuilt.onSite = (kind, n, site) => {
      // (A mountain top's from where its own way down the ridge ends, a footpath.)
      const s = site as Site, f = siteFrame(s), t = kind === 'mountain' ? s.mountain?.way : s.track;
      if ((kind !== 'valley' && kind !== 'mountain') || !f || !t?.length) return;
      const [x, z] = toWorld(f, t[t.length - 1][0], t[t.length - 1][1]);
      worldWorker.postMessage({ type: 'leg', to: `${kind}${n}`, x, z, path: kind === 'mountain' });
    };
    onLeg = (m) => {
      const k = laid.findIndex((l) => l.to === m.to), was = k >= 0 ? laid[k] : null;
      if (was) laid.splice(k, 1);
      if (m.way) laid.push({ way: m.way, to: m.to, box: boxOf(m.way) });
      regrade();
      for (const b of [was?.box, m.way ? boxOf(m.way) : undefined]) if (b) remakeAbout(b[0], b[1], b[2], b[3]);
    };
  }
  // When a place comes into the world or goes from it, what was made about it is made again: the land (brought to meet the place's, or
  // let be), the far land, what grows (none inside a place), and the body's ground.
  placesBuilt.onHoles = (h) => {
    // (The sun's shadow drawn again, near and in the finer picture, with the place in or out: drawn before it came, the near map kept
    // the shadow of what stood there then, a dark blot on a gable where nothing threw one.)
    middleDirty = true; light.redraw();
    // (And the world's water laid again without what lies inside a place standing, or with it, the place gone.)
    worldWater.stale();
    const r = Math.hypot(h.hx, h.hz) + 160, cx = h.cx, cz = h.cz, near = (x0: number, z0: number, s: number) => Math.hypot(Math.max(0, x0 - cx, cx - x0 - s), Math.max(0, z0 - cz, cz - z0 - s)) < r;
    for (const [k, sq] of squares) if (near(sq.x0, sq.z0, SQUARE.size)) {
      drop(sq.meshes ?? []); for (const q of sq.fine ?? []) drop(q.meshes ?? []); if (sq.farMesh) drop([sq.farMesh]);
      squares.delete(k); farDirty.add(blockOf(sq.i, sq.j));
    }
    for (const [k, meshes] of [...lows, ...nears, ...mids]) {
      const [i, j] = k.split(',').map(Number);
      if (!near(i * LOW, j * LOW, LOW)) continue;
      drop(meshes); lows.delete(k); if (nears.delete(k)) grownMap.set(i, j, 'whole', 0); if (mids.delete(k)) grownMap.set(i, j, 'simple', 0);
    }
    for (const [k, f] of fars) { const [i, j] = k.split(',').map(Number), [x0, z0] = squareOrigin(grid, i, j); if (near(x0, z0, SQUARE.size)) { drop(f.meshes); fars.delete(k); } }
    for (let bj = 0; bj < Math.ceil(SZ / BLOCK); bj++) for (let bi = 0; bi < Math.ceil(SX / BLOCK); bi++) { const [x0, z0] = squareOrigin(grid, bi * BLOCK, bj * BLOCK); if (near(x0, z0, SQUARE.size * BLOCK)) farDirty.add(`${bi},${bj}`); }
    // (The ways graded again on the land as the places now leave it, so that each comes through the band about one as a way.)
    regrade();
    landVersion++;
    // (A place come to stand where the walker is: stood on its ground, if that is over their feet, as on a town's quay.)
    // (Or, coming back to where it was kept, on the floor it stood on then: the place was not there when the page began.)
    if (!player.flying && placesBuilt.inside(me.x, me.z)) {
      const was = standOn && Math.hypot(me.x - standOn.x, me.z - standOn.z) < 1.5 ? standOn.y : null, floor = was === null ? null : placesBuilt.groundAt(me.x, me.z, was + 1);
      if (floor !== null && was !== null && Math.abs(floor - was) < 1.5) { me.y = floor + 0.02; standOn = null; }
      else { const g = placesBuilt.groundAt(me.x, me.z, me.y + 3); if (g !== null && g > me.y - 0.3) me.y = g + 0.02; }
    }
  };
  const player = new Player(camera, canvas, colliders);
  // (The places' games stop the body at their shut doors: see `WorldPlaces.playing`.)
  placesBuilt.player = player;
  player.flySpeed = [40, 160];
  player.fallTo = -1e4;
  const EYE = 1.68, me = player.position, caveAhead = new Vector3();
  // ---- getting about (step 4): the world's ink map (`M`), a place clicked on gone to; the plan of the place one is in, in the corner;
  // riding the ways (`R`); and the ferry, the game's boat from a harbour to an island (`R` on the shore at either end).
  const reached = new Set<string>(Array.isArray(kept.reached) ? kept.reached : []);
  const inkWorld = worldMapOf(W as unknown as HandedWorld);
  const walkMap = !route && inkWorld ? new WalkMap(inkWorld, {
    places: W.places, reached: () => reached,
    // (To where its way begins, for a castle's valley whose leg is laid: where the game puts its player; else the place itself.)
    go: (spec) => {
      const leg = laid.find((l) => l.to === spec), menu = document.getElementById('where') as HTMLSelectElement | null;
      if (leg && !spec.startsWith('coast')) { const [x, z] = leg.way.points[0]; teleport(x, z); return; }
      if (menu && W.places.some((q) => `${q.kind}${q.n}` === spec)) { menu.value = spec; menu.dispatchEvent(new Event('change')); } else { const to = place(spec); teleport(to.x, to.z); }
    },
  }) : null;
  const plan = new PlacePlan(), rider = new Rider();
  const ferry = new Ferry(((W as unknown as HandedWorld).ways ?? []).filter((x) => x.kind === 'ferry').map((x) => x.points), scene, () => placesBuilt.surfaces);
  placesBuilt.onBleat = (near, goat) => sound.bleat(near, goat);
  let shiftDown = false, shoreFall = 0, shoreAt = -1e9;
  const lastStep = { x: 0, z: 0 };
  /** Dry land near a point of the sea, for setting one ashore: the nearest of a few rings about it standing a metre over the water. */
  const dryNear = (x: number, z: number): [number, number] => {
    for (let r = 4; r <= 120; r += 4) for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (heightAt(px, pz) > 1) return [px, pz]; }
    return [x, z];
  };
  /** Puts the walker at a point, on the ground there (or, flying, so high over it). */
  const teleport = (x: number, z: number, yawTo = player.yaw, pitchTo = player.pitch, lift = player.flying ? 20 : EYE) => {
    colliders.follow(x, z, landVersion);
    // (Inside a place standing in the world, on its own ground, or whatever of it is highest there: the world's land there is only a
    // stand-in under it, and at a town's quay that was the harbour's floor.)
    const ground = (placesBuilt.inside(x, z) ? placesBuilt.groundAt(x, z, 5000) : null) ?? heightAt(x, z);
    player.place(new Vector3(x, Math.max(ground, player.flying ? 0 : -1e9) + lift, z), yawTo, pitchTo);
    // (Dry where it is put: turned back from the sea, the walker would go to where it last stood dry before, at this height.)
    dryX = x; dryZ = z;
  };
  // Where the walker may be: within the world; within the way's corridor on the route page; not out in the sea, which stops one at the
  // depth of a knee (flying, over it, but not under the water); and never under the ground, where land that has come in finer than it
  // was walked on could leave one.
  let dryX = startAt.x, dryZ = startAt.z;
  player.constrain = (p) => {
    p.x = Math.max(-grid.hx, Math.min(grid.hx, p.x)); p.z = Math.max(-grid.hz, Math.min(grid.hz, p.z));
    // (In a cave or the deeps, under the land: held there by them, carried by a lift, put back on the ways if fallen; and not lifted
    // onto the land over them, nor held to the way's corridor or the sea's edge.)
    if (!player.flying && caves?.hold(p, player.velocity)) return;
    // (Inside a place standing in the world its own ground and walls hold the body, and the way's corridor gives way to the place.)
    // (Its sea stops one as the world's does, at the depth of a knee, where it is open to the sky: off a quay, the body walked out along
    // the harbour's floor. Not in a cave under the sea's level, which has rock over it.)
    // (What the feet stand on is looked for about the foot's middle: a jetty's blocks have joints, through which the sea's floor is seen.)
    if (placesBuilt.inside(p.x, p.z)) {
      const sea = player.flying ? null : placesBuilt.seaAt(p.x, p.z), own = sea === null ? null : placesBuilt.floorUnder(p.x, p.z, p.y) ?? placesBuilt.groundAt(p.x, p.z, p.y + 1);
      const open = own !== null && Math.abs((placesBuilt.groundAt(p.x, p.z, 5000) ?? own) - own) < 0.05;
      if (sea !== null && own !== null && open && own < sea - 0.5) { p.x = dryX; p.z = dryZ; } else { dryX = p.x; dryZ = p.z; }
      return;
    }
    if (route) route.keepIn(p);
    const ground = heightAt(p.x, p.z);
    if (player.flying) { p.y = Math.max(p.y, Math.max(ground, 0) + 0.3); return; }
    // (A lake stops one alike: its bed goes down under its level, as the sea's floor does.)
    // (Not where the body stands on what a place has built out over the water beyond its land, the far end of an island's jetty, its
    // floor above the depth of a knee.)
    const lake = lakeAt(p.x, p.z), wet = ground < -0.5 || (lake > 0 && ground < lake - 0.5);
    const deck = wet ? placesBuilt.floorUnder(p.x, p.z, p.y) : null;
    if (wet && !(deck !== null && deck > Math.max(0, lake) - 0.5)) { p.x = dryX; p.z = dryZ; } else { dryX = p.x; dryZ = p.z; }
    // (The body's round foot stands at or over the ground on any slope; thirty centimetres under it, it has sunk.)
    const under = heightAt(p.x, p.z);
    if (p.y < under - 0.3 && !caves?.under(p.x, p.y, p.z)) p.y = under;
  };
  // The menus: which world (the page made again for it), and which of its places to go to.
  {
    const worlds = document.getElementById('worlds') as HTMLSelectElement | null, where = document.getElementById('where') as HTMLSelectElement | null;
    if (worlds) {
      const list = WORLDS.includes(seed) ? WORLDS : [seed, ...WORLDS];
      worlds.innerHTML = list.map((s) => `<option value="${s}"${s === seed ? ' selected' : ''}>World ${s}</option>`).join('');
      worlds.addEventListener('change', () => { location.hash = worlds.value; location.reload(); });
    }
    // The game, built on the place chosen: where it is, as the page's head says (`<meta name="dungeons-game">`), or the usual file.
    const play = document.getElementById('play') as HTMLAnchorElement | null;
    const playAt = (spec: string) => {
      const m = spec.match(/^(valley|island|mountain|coast)(\d)$/);
      if (play) play.hidden = !m;
      if (play && m) play.href = `${game}#${new URLSearchParams({ world: seed, place: m[1] === 'coast' ? 'town' : m[1], n: m[2] })}`;
    };
    if (route) route.wire();
    else if (where) {
      const KIND: Record<string, string> = { island: 'island', valley: 'valley head', mountain: 'mountain top', coast: 'coastal town' };
      where.innerHTML = W.places.map((q) => `<option value="${q.kind}${q.n}">${q.name}, ${KIND[q.kind]}</option>`).join('');
      const near = nearestPlace(startAt.x, startAt.z).q;
      if (near) where.value = `${near.kind}${near.n}`;
      where.addEventListener('change', () => { const to = place(where.value); teleport(to.x, to.z); playAt(where.value); where.blur(); });
      playAt(where.value);
    } else playAt('');
  }
  // (An address that asked for a place to stand at, or to begin afresh, asks it once: taken out of it now, so that a reload finds the
  // walker where it was kept, not back at the place, nor everything forgotten again.)
  if (!routePage && ['at', 'fresh'].some((k) => params.has(k))) {
    const strip = (q: string) => { const u = new URLSearchParams(q); u.delete('at'); u.delete('fresh'); return u.toString(); };
    const search = strip(location.search.slice(1)), hash = location.hash.includes('=') ? strip(location.hash.slice(1)) : location.hash.slice(1);
    history.replaceState(null, '', `${location.pathname}${search ? `?${search}` : ''}${hash ? `#${hash}` : ''}`);
  }
  // The weather and the hour (`#weatherMenu`), as the game's own menu has them. The weather changes as one watches and is kept in the
  // browser for every world (`dungeons.air`): the same everywhere once changed, until each place is given its own again, as at first
  // (`easeLook`); rain and wind always the same everywhere. A new hour or season makes the world again: the page is begun again where
  // the walker stands (kept, as it always is), without its card.
  {
    const panel = document.getElementById('weatherMenu'), button = document.getElementById('weather');
    if (panel && button && !route) {
      const field = (id: string) => document.getElementById(id) as HTMLInputElement, pick = (id: string) => document.getElementById(id) as HTMLSelectElement;
      const own = field('wOwn'), wind = airNum('wind', 1);
      vegetationUniforms.uWind.value = wind;
      const fill = () => {
        field('wCloud').value = String(weather.cloud); field('wMist').value = String(weather.mist); field('wHaze').value = String(weather.haze); field('wRain').value = String(weather.rain);
        field('wWind').value = String(vegetationUniforms.uWind.value); pick('wForm').value = weather.layered ? 'layered' : 'heaped'; own.checked = !weatherAsked;
        for (const id of ['wCloud', 'wMist', 'wHaze', 'wRain', 'wWind']) (panel.querySelector(`output[for=${id}]`) as HTMLOutputElement).value = Number(field(id).value).toFixed(2);
      };
      pick('wHour').value = hour; pick('wSeason').value = season;
      fill();
      const keepWeather = () => {
        for (const k of ['cloud', 'mist', 'haze'] as const) keepAir(k, weatherAsked ? weather[k].toFixed(2) : null);
        keepAir('layered', weatherAsked ? (weather.layered ? '1' : '0') : null);
        keepAir('rain', weather.rain > 0 ? weather.rain.toFixed(2) : null);
        keepAir('wind', vegetationUniforms.uWind.value !== 1 ? vegetationUniforms.uWind.value.toFixed(2) : null);
      };
      const change = (e: Event) => {
        const id = (e.target as HTMLElement).id;
        if (id === 'wOwn' && own.checked) Object.assign(weather, { cloud: 0.4, layered: false, mist: 0, haze: 0.5 });
        else if (['wCloud', 'wMist', 'wHaze', 'wForm'].includes(id)) {
          weather.cloud = Number(field('wCloud').value); weather.mist = Number(field('wMist').value); weather.haze = Number(field('wHaze').value); weather.layered = pick('wForm').value === 'layered';
          own.checked = false;
        }
        weather.rain = Number(field('wRain').value); vegetationUniforms.uWind.value = Number(field('wWind').value);
        weatherAsked = !own.checked;
        // (Each place's own eased in again from the next look about, `easeLook`; or this weather everywhere, now.)
        if (weatherAsked) light.setWeather({ ...weather }, 0); else lookAt = -1e9;
        keepWeather(); fill();
      };
      for (const id of ['wCloud', 'wMist', 'wHaze', 'wRain', 'wWind', 'wForm', 'wOwn']) document.getElementById(id)!.addEventListener('input', change);
      const remake = (key: 'hour' | 'season', value: string) => {
        keepAir(key, value);
        markOpen(); keepNow();
        try { sessionStorage.setItem('dungeons.again', '1'); } catch { /* (the card shown again) */ }
        // (Without the hour or season in the address, which would win over what is kept.)
        const strip = (q: string) => { const u = new URLSearchParams(q); u.delete('hour'); u.delete('season'); return u.toString(); };
        const search = strip(location.search.slice(1)), hash = location.hash.includes('=') ? strip(location.hash.slice(1)) : location.hash.slice(1);
        history.replaceState(null, '', `${location.pathname}${search ? `?${search}` : ''}${hash ? `#${hash}` : ''}`);
        location.reload();
      };
      pick('wHour').addEventListener('change', () => remake('hour', pick('wHour').value));
      pick('wSeason').addEventListener('change', () => remake('season', pick('wSeason').value));
      // (Under the menus, however many rows they have wrapped into.)
      button.addEventListener('click', () => { panel.hidden = !panel.hidden; panel.style.top = `${Math.round((document.getElementById('menus')?.getBoundingClientRect().bottom ?? 48) + 6)}px`; button.blur(); });
    }
  }
  // The opening card, now that the world is made: its name, where one stands in it, and Begin.
  if (intro) {
    const count = (kind: WorldPlace['kind'], one: string, many: string) => { const n = W.places.filter((q) => q.kind === kind).length; return n ? `${n === 1 ? 'one' : n} ${n === 1 ? one : many}` : ''; };
    const holds = [count('coast', 'harbour town', 'harbour towns'), count('valley', 'house at the head of a glen', 'houses at the heads of glens'), count('island', 'house on an island', 'houses on islands'), count('mountain', 'hospice on a mountain top', 'hospices on mountain tops')].filter(Boolean);
    const country = `The country has ${holds.length > 1 ? `${holds.slice(0, -1).join(', ')} and ${holds[holds.length - 1]}` : holds[0] ?? 'no places yet'}, and caves in its hills.`;
    const { q: near, d } = nearestPlace(startAt.x, startAt.z), KIND: Record<string, string> = { island: 'an island', valley: 'a valley head', mountain: 'a mountain top', coast: 'a harbour town' };
    const where = !near ? '' : d < 400 ? `at ${near.name}, ${KIND[near.kind]}` : `${(d / 1000).toFixed(1)} kilometres from ${near.name}, ${KIND[near.kind]}`;
    const text = keptAt ? `You are back where you left off, ${where}. You have reached ${reached.size} of the country's ${W.places.length} places.`
      : !params.has('at') && onQuay && quay ? `You stand on the quay of ${quay.name}, a harbour town, the sea at your back. ${country}`
      : `You stand ${where}. ${country}`;
    document.getElementById('introName')!.textContent = `The Country of ${W.name}`;
    document.getElementById('introText')!.textContent = text;
    const close = () => { if (!introUp()) return; intro.hidden = true; document.body.classList.remove('intro'); sound.start(); };
    beginButton?.addEventListener('click', () => { close(); if (!matchMedia('(pointer: coarse)').matches) canvas.requestPointerLock?.(); });
    // (A click on the world behind the card begins too: it takes the pointer, as clicking to look about does.)
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement === canvas) close(); });
    // (And what was kept may be forgotten, to begin again on the quay.)
    const afresh = document.getElementById('afresh');
    if (afresh && (keptAt || reached.size)) {
      afresh.hidden = false;
      afresh.addEventListener('click', (e) => { e.preventDefault(); keepingOn = false; try { localStorage.removeItem(keptKey); } catch { /* (nothing kept) */ } location.hash = seed; location.reload(); });
    }
    if (beginButton) { beginButton.disabled = false; beginButton.focus(); }
  }
  // Keeping (see `Kept`, above): where the walker stands, out on the land or in a place, not in a cave or the deeps (where it is kept
  // standing at the last spot it stood in the open), nor aboard the ferry; on the ground under it if flying.
  let keepingOn = keeping, keptWhen = 0, openAt: number[] | null = keptAt, openInside = !!standOn;
  const keepNow = () => {
    if (!keepingOn) return;
    const rec: Kept = { at: openAt ?? undefined, inside: openInside, reached: [...reached], places: placesBuilt.states(), caves: caves?.progress() };
    try { localStorage.setItem(keptKey, JSON.stringify(rec)); } catch { /* (not kept: a private window, or the browser's room full) */ }
  };
  const markOpen = () => {
    if (buried || ferry.sailing || caves?.under(me.x, me.y, me.z)) return;
    if (standOn) { if (Math.hypot(me.x - standOn.x, me.z - standOn.z) < 1.5) return; standOn = null; }
    openAt = [me.x, player.flying ? heightAt(me.x, me.z) : me.y, me.z, player.yaw, player.pitch].map((v) => Math.round(v * 100) / 100);
    openInside = !player.flying && placesBuilt.inside(me.x, me.z);
  };
  addEventListener('pagehide', () => { markOpen(); keepNow(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { markOpen(); keepNow(); } });
  let placeIndex = 0;
  if (params.has('fly')) player.fly(true);
  if (route) { const at = route.start(); dryX = at.x; dryZ = at.z; teleport(at.x, at.z, at.yaw, -0.05); } else teleport(startAt.x, startAt.z, startYaw, startPitch);
  const nextPlace = () => {
    // (On the route page there is only the way: no going on to other places.)
    if (!W.places.length || route) return;
    const q = W.places[placeIndex++ % W.places.length], menu = document.getElementById('where') as HTMLSelectElement | null;
    // (By the menu, where there is one, so that it and the link to the game follow.)
    if (menu) { menu.value = `${q.kind}${q.n}`; menu.dispatchEvent(new Event('change')); } else teleport(q.x, q.z);
  };
  // (Touch drives the same body: the stick its pace, dragging its look, the buttons its flying.)
  const touch = new WalkTouch(canvas, { look: (a, b) => player.look(a, b), next: nextPlace, fly: () => { player.fly(!player.flying); return player.flying; } });
  touch.flying(player.flying);
  // The box for ground at half a metre: what grows is grown again on the ground as it will now be.
  const setFine = (on: boolean) => {
    if (on === fineOn) return;
    fineOn = on;
    try { localStorage.setItem('walk.fine', on ? '1' : '0'); } catch { /* (not kept: a private window, or a page shown inside another) */ }
    for (const meshes of [...lows.values(), ...nears.values(), ...mids.values()]) drop(meshes);
    for (const f of fars.values()) drop(f.meshes);
    lows.clear(); nears.clear(); mids.clear(); fars.clear(); rising.clear(); grownMap.clear();
    counts = { tufts: 0, trees: 0, farTrees: 0 };
  };
  {
    const box = document.getElementById('fine') as HTMLInputElement | null;
    if (box) { box.checked = fineOn; box.addEventListener('change', () => { setFine(box.checked); box.blur(); }); }
  }
  const wireframe = (on: boolean) => { for (const k of ['turf', 'rock']) (materials[k] as MeshStandardNodeMaterial).wireframe = on; };
  // (Walking, running, jumping and flying, `V`, are the body's own keys; these are the page's.)
  window.addEventListener('keydown', (e: KeyboardEvent) => {
    // (M is the ink map, the world's or on the route page its stretch's; T the triangles; N the sound on or off.)
    if (e.code === 'KeyT' && !e.repeat) wireframe(!(materials.turf as MeshStandardNodeMaterial).wireframe);
    if (route && e.code === 'KeyM' && !e.repeat) route.toggleInk();
    if (!route && e.code === 'KeyM' && !e.repeat) walkMap?.toggle();
    if (e.code === 'Escape') { route?.toggleInk(false); walkMap?.toggle(false); }
    if (e.code === 'KeyN' && !e.repeat) sound.toggleMute();
    shiftDown = e.shiftKey;
    // R: on a ferry's shore, aboard her; on a way, riding along it the way one faces; again, or walking, gets one down.
    if (e.code === 'KeyR' && !e.repeat && !player.flying && !ferry.sailing) {
      if (rider.riding) { rider.stop(); toast('You get down.'); }
      else if (ferry.near(me) && ferry.board(me)) toast('You take the ferry across.');
      else if (rider.toggle(ways, me, player.yaw)) toast('You ride along the way, looking about as you like: R or a step to get down, Shift for a gallop.');
      else toast('No way here to ride: stand on a track or a path.');
    }
    if (rider.riding && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) { rider.stop(); toast('You get down.'); }
    // (Numbers for valley heads, with Shift for islands; P for the next place of any kind. Ctrl with a number changes the browser's tab.)
    const digit = /^Digit([1-4])$/.exec(e.code);
    if (digit && !e.ctrlKey && !e.metaKey && !e.altKey && !route) {
      const spec = `${e.shiftKey ? 'island' : 'valley'}${digit[1]}`, menu = document.getElementById('where') as HTMLSelectElement | null;
      if (menu && W.places.some((q) => `${q.kind}${q.n}` === spec)) { menu.value = spec; menu.dispatchEvent(new Event('change')); } else { const to = place(spec); teleport(to.x, to.z); }
      e.preventDefault();
    }
    if (e.code === 'KeyP' && !e.repeat) nextPlace();
  });
  window.addEventListener('keyup', (e: KeyboardEvent) => { shiftDown = e.shiftKey; });

  // ---- the loop
  const frames: number[] = [];
  let last = performance.now(), rebuilt = 0, shown = 0, tick = 0, metering = false, exposure = -1, exposureTarget = 0.5, layingAhead = false;
  let ratio = fullRatio, spellAt = last, spellFrames = 0, quick = 0, timing = false;
  const begun = last;
  /** The squares within reach of where one stands. */
  function* squaresWanted(): Generator<string> {
    const ci = Math.floor((me.x + grid.hx) / SQUARE.size), cj = Math.floor((me.z + grid.hz) / SQUARE.size), r = Math.ceil(NEAR / SQUARE.size) + 1;
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) if (i >= 0 && j >= 0 && i < SX && j < SZ && distTo(i, j) < NEAR && (!route || route.wantsSquare(i, j))) yield `${i},${j}`;
  }
  /** How far the nearest point of a stretch of ground lies from where one stands, on the level; and of a square. */
  const distRect = (x0: number, z0: number, s: number) => Math.hypot(Math.max(0, x0 - me.x, me.x - x0 - s), Math.max(0, z0 - me.z, me.z - z0 - s));
  const distTo = (i: number, j: number) => { const [x0, z0] = squareOrigin(grid, i, j); return distRect(x0, z0, SQUARE.size); };
  /** The blocks of `LOW` metres within `r` of where one stands, nearest first. */
  const blocksNear = (r: number): [number, number, number][] => {
    const out: [number, number, number][] = [], c = Math.ceil(r / LOW) + 1, bx = Math.floor(me.x / LOW), bz = Math.floor(me.z / LOW);
    for (let j = bz - c; j <= bz + c; j++) for (let i = bx - c; i <= bx + c; i++) {
      const d = Math.hypot(Math.max(0, i * LOW - me.x, me.x - (i + 1) * LOW), Math.max(0, j * LOW - me.z, me.z - (j + 1) * LOW));
      if (d < r && Math.abs(i * LOW) < grid.hx + LOW && Math.abs(j * LOW) < grid.hz + LOW) out.push([i, j, d]);
    }
    return out.sort((a, b) => a[2] - b[2]);
  };
  const stats = () => {
    let tris = 0;
    const levels = LEVELS.map(() => 0);
    let fine = 0, fineTriangles = 0;
    for (const s of squares.values()) {
      if (s.meshes) { tris += s.triangles; levels[s.level]++; }
      tris += s.farTriangles;
      if (s.fineShown && s.fine) { fine++; for (const p of s.fine) fineTriangles += p.triangles; }
    }
    const ms = frames.length ? frames.reduce((a, b) => a + b, 0) / frames.length : 0, sorted = [...squareMs].sort((a, b) => a - b), fineSorted = [...fineMs].sort((a, b) => a - b);
    let farCount = 0;
    for (const f of fars.values()) for (const m of f.meshes) farCount += m.count;
    return { frameMs: ms, squares: squares.size, pending: pending.size, tiles: tiles.size, squareTriangles: tris + fineTriangles, fineOn, fine, finePending: finePending.size, fineTriangles, fineMsMiddle: fineSorted[Math.floor(fineSorted.length / 2)] ?? 0, drawnTriangles: renderer.info.render.triangles, levels, squareMsMiddle: sorted[Math.floor(sorted.length / 2)] ?? 0, worldMs, rebuilt, x: me.x, z: me.z, y: camera.position.y, yaw: player.yaw, pitch: player.pitch, flying: player.flying, grounded: player.grounded, patches: colliders.made, patchMs: colliders.lastMs, lowBlocks: lows.size, treeBlocks: nears.size, midBlocks: mids.size, farTreeCards: farCount, ...counts };
  };
  const wantedLow = () => blocksNear(GRASS).filter(([i, j]) => squaresUnder(i * LOW, j * LOW, LOW));
  /** How far the furthest corner of a block lies from where one stands, on the level. */
  const blockFar = (i: number, j: number) => Math.hypot(Math.max(Math.abs(i * LOW - me.x), Math.abs((i + 1) * LOW - me.x)), Math.max(Math.abs(j * LOW - me.z), Math.abs((j + 1) * LOW - me.z)));
  const wantedTrees = () => blocksNear(WHOLE).filter(([i, j]) => squaresUnder(i * LOW, j * LOW, LOW));
  const wantedMids = () => blocksNear(MID).filter(([i, j]) => blockFar(i, j) > SIMPLE_FROM && squaresUnder(i * LOW, j * LOW, LOW));
  /** The squares that want painted trees, and have none yet. */
  const paintedMissing = () => {
    const out: [number, number][] = [], ci = Math.floor((me.x + grid.hx) / SQUARE.size), cj = Math.floor((me.z + grid.hz) / SQUARE.size), r = Math.ceil(FAR_TREES / SQUARE.size);
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) if (i >= 0 && j >= 0 && i < SX && j < SZ && distTo(i, j) <= FAR_TREES && !fars.has(`${i},${j}`)) out.push([i, j]);
    // (Nearest first: they stand in for nearer ways not yet grown, so the near ones are wanted first. Made in the order of the map,
    // from its north-west corner, the woods about the walker were bare ground for as long as the far squares took.)
    return out.sort((a, b) => distTo(a[0], a[1]) - distTo(b[0], b[1]));
  };
  (window as unknown as { __walk: unknown }).__walk = {
    stats, wireframe,
    /** The scene, the eye, the renderer, the places standing (with how many let go of have been collected, `WorldPlaces.collected`), the body and what holds it, for looking into from the browser's console. */
    three: { scene, camera, renderer, placesBuilt, WorldPlaces, player, colliders },
    /** The world's ferries: each one's ends, harbour first. */
    ferries: () => ((W as unknown as HandedWorld).ways ?? []).filter((x) => x.kind === 'ferry').map((x) => [x.points[0], x.points[x.points.length - 1]]),
    /** The sound: whether it is muted, and whether the browser has let it start. */
    sound: () => ({ muted: sound.muted, state: (sound as unknown as { ctx: AudioContext | null }).ctx?.state ?? 'not started' }),
    /** Whether one is riding a way or aboard the ferry. */
    carried: () => ({ riding: rider.riding, sailing: ferry.sailing }),
    /** The ways drawn: what place's leg each is, if any, how broad, and its points (as graded through the places standing). */
    ways: () => ways.map((w, k) => ({ to: laid[k]?.to, half: w.half, points: w.points, heights: w.heights })),
    /** The world's water drawn: how many lakes, stretches of river and points along them; and the rivers' beds laid. */
    water: () => {
      // (And the nearest point of a river to the walker: where it is, its water's surface and its bed.)
      let near: { x: number; z: number; surface: number; bed: number; d: number } | null = null;
      for (const r of rivers) r.way.points.forEach(([x, z], k) => { const d = Math.hypot(x - me.x, z - me.z); if (!near || d < near.d) near = { x, z, surface: r.way.surface![k], bed: r.way.heights[k], d }; });
      const lakes = (W as unknown as HandedWorld).lakes ?? [], lake = lakes.reduce<(typeof lakes)[number] | null>((b, l) => (!b || Math.hypot(l.x - me.x, l.z - me.z) < Math.hypot(b.x - me.x, b.z - me.z) ? l : b), null);
      return { shown: worldWater.shown, beds: rivers.length, bedPoints: rivers.reduce((n, r) => n + r.way.points.length, 0), near, lake: lake && { x: lake.x, z: lake.z, level: lake.level, d: Math.hypot(lake.x - me.x, lake.z - me.z) } };
    },
    /** The places standing in the world, and how they came in. */
    places: () => ({ status: placesBuilt.status, built: placesBuilt.report() }),
    /** On the route page: opens or closes the ink map of the stretch. */
    ink: (open?: boolean) => route?.toggleInk(open),
    /** On the route page: how far along the way, its length, whether arrived, and how the places ahead are being laid out. */
    route: () => (route ? { s: route.s, length: route.length, off: route.off, arrived: route.arrived, ahead: route.ahead, ready: [...route.ready], squares: route.squaresInReach, from: route.from, to: route.to, way: route.way } : null),
    /** Ground at half a metre near the walker, or not. */
    fine: (on: boolean) => { setFine(on); const box = document.getElementById('fine') as HTMLInputElement | null; if (box) box.checked = on; },
    /** The caves: each one's spot, whether it has been laid (and how deep it goes), whether built, what its dungeon is, and the cave it is paired with; and each pair's deeps. */
    caves: () => caves?.report() ?? null,
    /** The way through the deeps of cave `n`'s pair, from its door to the other's, as points (once built). */
    deepsWay: (n: number) => caves?.deepsWay(n) ?? null,
    /** The world's land far and wide (its lattice), as the deeps are laid under it. */
    lattice: (x: number, z: number) => field.smoothAt(x, z),
    /** The deeps of cave `n`'s pair themselves (`render/deeps.ts`), once built, for looking into. */
    deeps: (n: number) => caves?.deepsOf(n) ?? null,
    /** Goes to cave `n` (from 1): its camp, facing the mouth; or once it is built, inside its gate, before its chest (`tomb`), in a
     *  room (`room`, its number), at the head of a stair (`stair`), or inside its way out to the deeps (`exit`). */
    goCave: (n: number, where: 'camp' | 'gate' | 'tomb' | 'room' | 'stair' | 'exit' = 'camp', room = 0) => {
      const at = caves?.spot(n, where, room);
      if (!at) return false;
      if (player.flying) { player.fly(false); touch.flying(false); }
      colliders.follow(at.x, at.z, landVersion);
      // (Inside, on the cave's own floor, which is under the land's height there.)
      const floor = where === 'camp' ? heightAt(at.x, at.z) : (caves!.floorAt(at.x, at.z) ?? heightAt(at.x, at.z));
      player.place(new Vector3(at.x, floor + EYE, at.z), at.heading + Math.PI, 0);
      return true;
    },
    /** The way from cave `n`'s camp to its chest, as points, once it is built. */
    caveWay: (n: number) => caves?.wayToChest(n) ?? null,
    /** Whether place `spec` stands in the world with its game, to be played. */
    playable: (spec: string) => !!placesBuilt.playOf(spec),
    /**
     * Plays place `spec` through where it stands in the world, as the game's own check plays one alone (`playthrough`): from where its
     * player arrives, along its track, then room by room to its heart, with the walker's body on the world's land and the place's own.
     */
    playthrough: (spec: string) => {
      const p = placesBuilt.playOf(spec);
      if (!p) return { won: false, log: [`${spec} does not stand in the world with its game`] };
      const f = p.frame, first = p.site.places[p.site.start];
      if (player.flying) { player.fly(false); touch.flying(false); }
      if (rider.riding) rider.stop();
      const s = p.arrival.spawn, [sx, sz] = toWorld(f, s ? s[0] : (first.x0 + first.x1) / 2, s ? s[2] : (first.z0 + first.z1) / 2);
      colliders.follow(sx, sz, landVersion);
      // (At the eye the game's player arrives at, as the game puts it there: an island's at the far end of its jetty, out over the sea
      // beyond the place's land, where the place's ground is not looked for and the world's is the sea's floor.)
      const eye = s ? s[1] + p.dy : (placesBuilt.groundAt(sx, sz, first.floor + p.dy + 2) ?? heightAt(sx, sz)) + EYE;
      player.place(new Vector3(sx, eye, sz), player.yaw, 0);
      // (Dry where it arrives: put back, it would go to wherever the walker last stood dry before.)
      dryX = sx; dryZ = sz;
      let clock = performance.now() / 1000;
      return playthrough({
        site: p.site, game: p.game, anchors: p.anchors,
        at: () => { const [x, z] = intoSite(f, me.x, me.z); return { x, y: me.y - p.dy, z }; },
        step: (tx, tz, side) => {
          const [wx, wz] = toWorld(f, tx, tz);
          player.yaw = Math.atan2(-(wx - me.x), -(wz - me.z));
          player.analog.set(side, side ? -0.3 : -1);
          colliders.follow(me.x, me.z, landVersion);
          player.update(1 / 60);
          p.rules(me, 1 / 60, (clock += 1 / 60));
        },
        rules: () => p.rules(me, 1 / 60, (clock += 1 / 60)),
        stop: () => player.analog.set(0, 0),
      }, p.arrival.track);
    },
    /** Goes to a place by its kind and number: `valley1`, `island2`, `mountain3`. */
    to: (spec: string) => { const p = place(spec); teleport(p.x, p.z); },
    /** Puts the walker at `x`, `z`, the eye `y` over the ground there (as tall as one stands, unless given), facing `yaw` and looking `pitch`, flying or not. */
    goto: (x: number, z: number, y?: number, yawTo?: number, pitchTo?: number, fly?: boolean) => {
      if (fly !== undefined && fly !== player.flying) { player.fly(fly); touch.flying(fly); }
      teleport(x, z, yawTo ?? player.yaw, pitchTo ?? player.pitch, y ?? (player.flying ? 20 : EYE));
    },
    /** What is not yet in, of what `settled` waits for (for scripts that find it waiting). */
    unsettled: () => ({ pending: pending.size, finePending: finePending.size, squares: [...squaresWanted()].filter((k) => { const q = squares.get(k); return !(q && (q.fineWanted ? q.fineShown : !!q.meshes || !q.nearWanted) && (!q.farWanted || !!q.farMesh)); }).length, grass: wantedLow().filter(([i, j]) => !lows.has(`${i},${j}`)).length, trees: wantedTrees().filter(([i, j]) => !nears.has(`${i},${j}`)).length, simpler: wantedMids().filter(([i, j]) => !mids.has(`${i},${j}`)).length, painted: paintedMissing().length, far: farDirty.size }),
    /** Draws `n` frames back to back, each waited for on the graphics card, and says what they took: the middle, the mean and the
     *  worst, in milliseconds. The page's own frame time is the time between the browser's frames, which a screen's rate caps. */
    time: async (n = 60) => {
      renderer.setAnimationLoop(null);
      // (WebGPU's queue says when what was sent is done; under WebGL 2 reading a point back waits for the drawing.)
      const device = (renderer.backend as unknown as { device?: GPUDevice }).device;
      const done = device ? () => device.queue.onSubmittedWorkDone() : async () => { const gl = (renderer.backend as unknown as { gl: WebGL2RenderingContext }).gl; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); };
      // (What is drawn once a frame, the scene's own pass and the shadows among it, is drawn again only when the frame's count goes on,
      // which three's loop does before calling ours; without it only the last picture of the steps was drawn again, in a millisecond.)
      const nodeFrame = (renderer as unknown as { _nodes: { nodeFrame: { update(): void; frameId: number } } })._nodes.nodeFrame;
      const took: number[] = [];
      timing = true;
      try {
        await done();
        for (let i = 0; i < n; i++) { const t = performance.now(); nodeFrame.update(); (renderer.info as { frame: number }).frame = nodeFrame.frameId; frame(t); await done(); took.push(performance.now() - t); }
      } finally {
        // (Its frames are not the browser's: left in the page's own average they made it look three times as fast as it was.)
        frames.length = 0; last = performance.now(); timing = false; spellAt = last; spellFrames = 0; renderer.setAnimationLoop(loop);
      }
      const sorted = [...took].sort((a, b) => a - b);
      return { middle: sorted[Math.floor(n / 2)], mean: took.reduce((a, b) => a + b, 0) / n, worst: sorted[n - 1], webgpu: !!device, size: [canvas.width, canvas.height] };
    },
    settled: () => pending.size === 0 && finePending.size === 0 && [...squaresWanted()].every((k) => { const s = squares.get(k); return s && (s.fineWanted ? s.fineShown : !!s.meshes || !s.nearWanted) && (!s.farWanted || !!s.farMesh); }) && wantedLow().every(([i, j]) => lows.has(`${i},${j}`)) && wantedTrees().every(([i, j]) => nears.has(`${i},${j}`)) && wantedMids().every(([i, j]) => mids.has(`${i},${j}`)) && paintedMissing().length === 0 && farDirty.size === 0,
  };
  const frame = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now; frames.push(dt * 1000); if (frames.length > 90) frames.shift();
    // Moving: the game's body, on the ground about it (made again as it goes), or flying; where it may be is `player.constrain`.
    player.analog.set(touch.move.x, touch.move.y); player.analogRun = touch.move.run; player.analogRise = touch.move.rise;
    // (Not while flying: at a hundred and sixty metres a second the patch would be made again several times a second for nothing.
    // Coming down, `constrain` stands the body on the ground, and the next frame makes the patch there.)
    // Carried by the ferry or along a way, or walking (or flying) as the body does.
    const sailing = ferry.step(dt, now / 1000, shiftDown), riding = sailing ? null : rider.step(dt, ways, shiftDown);
    if (sailing) {
      player.place(new Vector3(sailing.x, sailing.y + 1.15, sailing.z), player.yaw, player.pitch);
      if (sailing.landed) {
        // (At an island's own landing, where the world has one near, not on whatever dry ground is nearest: an island has sea cliffs.)
        const isle = W.places.find((q) => q.kind === 'island' && q.landing && Math.hypot(q.landing.x - sailing.x, q.landing.z - sailing.z) < 500);
        const [x, z] = isle?.landing ? [isle.landing.x, isle.landing.z] : dryNear(sailing.x, sailing.z);
        teleport(x, z); toast(isle ? `You step ashore on ${isle.name}.` : 'You step ashore.');
      }
    } else if (riding) {
      // (Up to a place's land, then on foot: inside it the way is the place's own.)
      if (placesBuilt.inside(riding.x, riding.z, 2)) { rider.stop(); toast('You come to a place, and get down.'); }
      else player.place(new Vector3(riding.x, heightAt(riding.x, riding.z) + EYE, riding.z), player.yaw, player.pitch);
    } else {
      if (!player.flying) colliders.follow(me.x, me.z, landVersion);
      player.update(dt);
    }
    if (touch.shownFlying !== player.flying) touch.flying(player.flying);
    // (The two places laid out for the game ahead, once the squares about the start are in, or after twenty seconds: not before, so
    // that the worker that does it, making the world again, does not slow the first squares.)
    if (route && !layingAhead && (now - begun > 20000 || (squares.size >= 6 && pending.size === 0))) { layingAhead = true; route.layOutAhead(placesBuilt); }
    placesBuilt.update(me, now, camera, renderer.getDrawingBufferSize(drawn).y);
    if (caves) {
      // (The caves laid, built and let go of; the one the walker is at stepped, its lantern carried a little ahead of the walker.)
      camera.getWorldDirection(caveAhead).setY(0).normalize();
      const said = caves.update(me, camera.position, caveAhead, now / 1000, dt).said;
      if (said) toast(said);
      // (Shut in under the land, the caves and the deeps drawn alone: nothing of the world above can be seen from there.)
      buried = caves.buried(camera.position);
      camera.layers.mask = buried ? 1 << UNDER_LAYER : surfaceLayers;
      // (Nor the world's air: its haze and its mist, reckoned by how far off a point is and how high, were laid over the deeps as over a
      // valley, the halls pale and misty from end to end. The deeps have their own haze, over what lies far under the eye.)
      light.atmosphere.uniforms.uEnabled.value = buried ? 0 : 1;
    }
    {
      // The sound: out of doors or under a roof; what is underfoot (the sea, a room's floor, a way's earth, grass); the sea heard along the
      // shore, as near as it is (looked for a few times a second); no steps while carried.
      const roofed = placesBuilt.roofed(me.x, me.y, me.z), lake = lakeAt(me.x, me.z);
      const wading = !player.flying && !placesBuilt.inside(me.x, me.z) && (me.y < Math.max(0, lake) + 0.3 || inRiver(me.x, me.z, 0));
      if (now - shoreAt > 500) {
        shoreAt = now;
        let d = Infinity;
        for (let r = 10; r <= 90 && d === Infinity; r += 20) for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; if (coverAt(me.x + Math.cos(a) * r, me.z + Math.sin(a) * r) === COVER.sea) { d = r; break; } }
        shoreFall = d === Infinity ? 0 : 0.3 / (1 + (d / 30) ** 2);
      }
      const surface: Surface = wading ? 'water' : roofed ? 'stone' : trackAt && trackAt(me.x, me.z) ? 'earth' : 'grass';
      const moved = sailing || riding ? 0 : Math.hypot(me.x - lastStep.x, me.z - lastStep.z);
      lastStep.x = me.x; lastStep.z = me.z;
      sound.rain = weather.rain;
      sound.update(dt, now / 1000, roofed ? 0 : 1, moved < 1 ? moved : 0, player.grounded, player.running, surface, { brook: 0, fall: player.flying ? 0 : shoreFall });
    }
    if (tick % 6 === 0) {
      // The place one is in (and so has reached), its plan in the corner as its game stands; the world's map, if open.
      const at = placesBuilt.here(me.x, me.z);
      if (at) reached.add(at.spec);
      const g = at?.game;
      plan.update(now, at ? { site: at.site, frame: at.frame, ...(g ? { game: { visited: g.visited, shut: new Set(g.doors.filter((d) => !d.open).map((d) => d.desc.way)), items: g.things.filter((k) => !k.taken).map((k) => k.item), levers: g.levers.filter((l) => !l.thrown).map((l) => l.lever) } } : {}) } : null, me, player.yaw, caves?.planAt(me, player.yaw));
      walkMap?.update(now, me, player.yaw, ways, placesBuilt.looks().map((l) => l.spec), caves?.marks());
    }
    nearEyeUniforms.uNearEye.value.set(camera.position.x, camera.position.z, NEAR_FAR, NEAR_BAND);
    easeLook(now);
    worldSea.update(me, now / 1000);
    worldWater.update(me, now / 1000, camera, renderer.getDrawingBufferSize(drawn).y);
    const groundY = heightAt(me.x, me.z);
    // Streaming: ask for what is near and missing, nearest first; let go of what is far.
    const wanted = [...squaresWanted()].map((k) => { const [i, j] = k.split(',').map(Number); return { k, i, j, d: distTo(i, j) }; }).sort((a, b) => a.d - b.d);
    // (Near squares are split into four at half a metre when that is asked for, once they are in; nearest first, among the rest.)
    for (const q of wanted) {
      const sq = squares.get(q.k);
      if (!sq) { if (!pending.has(q.k)) void request(q.i, q.j); continue; }
      sq.fineWanted = fineOn && q.d < (sq.fine || sq.fineShown || finePending.has(q.k) ? FINE_DROP : FINE_NEAR);
      if (sq.fineWanted && !sq.fine) requestFine(sq);
    }
    for (const [k, sq] of squares) if (distTo(sq.i, sq.j) > DROP) {
      drop(sq.meshes ?? []); if (sq.farMesh) drop([sq.farMesh]);
      for (const p of sq.fine ?? []) drop(p.meshes ?? []);
      squares.delete(k); farDirty.add(blockOf(sq.i, sq.j));
    }
    // Meshing: each square to the distance its own distance calls for; a few a frame, nearest first, so no frame waits long.
    let budget = 2;
    for (const q of wanted) {
      if (budget <= 0) break;
      const sq = squares.get(q.k);
      if (!sq) continue;
      // Near ground where it reaches inside the band's outer edge, far land where it reaches past its inner, both across the band;
      // each made with some metres to spare, so that it is in before the walker brings the band to it.
      const [sx0, sz0] = squareOrigin(grid, sq.i, sq.j), farthest = Math.hypot(Math.max(me.x - sx0, sx0 + SQUARE.size - me.x), Math.max(me.z - sz0, sz0 + SQUARE.size - me.z));
      sq.nearWanted = q.d < NEAR_FAR + 60; sq.farWanted = farthest > NEAR_FAR - NEAR_BAND - 60;
      if (sq.farWanted && (sq.farLevel !== levelFor(q.d) || !sq.farMesh)) {
        const level = levelFor(q.d), m = squareBuilders(sq.x0, sq.z0, sq.heights, sq.errors, LEVELS[level], distantLook, 0, 1, underPlace(sq.x0, sq.z0, SQUARE.size));
        const mesh = landMesh(m.turf, materials.far);
        // (A little under the near ground, so that where both are drawn at a patch's edge the near ground is what shows; and casting no
        // shadow of its own near the walker, where the near ground does.)
        mesh.castShadow = false; mesh.position.y = -0.3; mesh.updateMatrix();
        const was = !!(sq.meshes || sq.fineShown || sq.farMesh);
        if (sq.farMesh) drop([sq.farMesh]);
        sq.farMesh = mesh; sq.farLevel = level; sq.farTriangles = m.triangles; scene.add(mesh);
        if (!was) farDirty.add(blockOf(sq.i, sq.j));
        if (q.d < 600) middleDirty = true;
        budget--; rebuilt++;
      } else if (!sq.farWanted && sq.farMesh) { drop([sq.farMesh]); sq.farMesh = null; sq.farLevel = -1; sq.farTriangles = 0; }
      if (!sq.nearWanted && !sq.fineShown) {
        if (sq.meshes) { drop(sq.meshes); sq.meshes = null; sq.level = -1; sq.triangles = 0; if (!sq.farMesh) farDirty.add(blockOf(sq.i, sq.j)); }
        continue;
      }
      if (budget <= 0) break;
      if (sq.fineWanted && sq.fine) {
        // Its four quarters at half a metre, each to its own distance; drawn in its place once all four are made.
        for (const p of sq.fine) {
          const level = levelFor(distRect(p.x0, p.z0, FINE.size));
          if (level === p.level || budget <= 0) continue;
          const m = squareBuilders(p.x0, p.z0, p.heights, p.errors, LEVELS[level], look, 0.72, FINE.cell, underPlace(p.x0, p.z0, FINE.size));
          const meshes = [landMesh(m.turf, materials.turf), landMesh(m.rock, materials.rock)];
          drop(p.meshes ?? []);
          if (sq.fineShown) for (const mesh of meshes) scene.add(mesh);
          p.meshes = meshes; p.level = level; p.triangles = m.triangles;
          budget--; rebuilt++;
          if (sq.fineShown && q.d < 200) light.redraw();
        }
        if (!sq.fineShown && sq.fine.every((p) => p.meshes)) {
          for (const p of sq.fine) for (const mesh of p.meshes!) scene.add(mesh);
          if (sq.meshes) drop(sq.meshes); else if (!sq.farMesh) farDirty.add(blockOf(sq.i, sq.j));
          sq.meshes = null; sq.level = -1; sq.fineShown = true;
          if (colliders.covers(sq.x0, sq.z0, sq.x0 + SQUARE.size, sq.z0 + SQUARE.size)) landVersion++;
          light.redraw();
        }
        continue;
      }
      // At a metre: made again when it is wanted at another distance, or back from half a metre.
      const level = levelFor(q.d);
      if (level !== sq.level || !sq.meshes) {
        const m = squareBuilders(sq.x0, sq.z0, sq.heights, sq.errors, LEVELS[level], look, 0.72, 1, underPlace(sq.x0, sq.z0, SQUARE.size));
        if (sq.meshes) drop(sq.meshes); else if (!sq.fineShown && !sq.farMesh) farDirty.add(blockOf(sq.i, sq.j));
        sq.meshes = [landMesh(m.turf, materials.turf), landMesh(m.rock, materials.rock)];
        if (q.d < 600) middleDirty = true;
        for (const mesh of sq.meshes) scene.add(mesh);
        sq.level = level; sq.triangles = m.triangles;
        budget--; rebuilt++;
        if (q.d < 200) light.redraw();
      }
      // (Its quarters let go of only once it is drawn at a metre again, so that no hole shows between.)
      if (sq.fine) { for (const p of sq.fine) drop(p.meshes ?? []); if (sq.fineShown && colliders.covers(sq.x0, sq.z0, sq.x0 + SQUARE.size, sq.z0 + SQUARE.size)) landVersion++; sq.fine = null; sq.fineShown = false; }
    }
    // The far land: a block or two a frame, where squares have come or gone; and the air's maps of it, once it is all in.
    let farBudget = 2;
    for (const key of farDirty) { if (farBudget-- <= 0) break; farDirty.delete(key); buildFar(key); }
    if (!landDrawn && farDirty.size === 0) { landDrawn = true; light.land([...farMeshes.values()].flat(), new Vector3(-grid.hx, -150, -grid.hz), new Vector3(grid.hx, 900, grid.hz)); }
    // What grows: a block of grass and one of trees a frame, nearest first; painted trees a square or two; what is far let go.
    for (const [i, j] of wantedLow()) if (!lows.has(`${i},${j}`)) { lowBlock(i, j); break; }
    for (const [i, j] of wantedTrees()) if (!nears.has(`${i},${j}`)) { treeBlock(i, j); break; }
    {
      let midBudget = 2;
      for (const [i, j] of wantedMids()) if (!mids.has(`${i},${j}`)) { treeBlock(i, j, true); if (--midBudget <= 0) break; }
    }
    for (const [k, meshes] of lows) { const [i, j] = k.split(',').map(Number); if (Math.hypot((i + 0.5) * LOW - me.x, (j + 0.5) * LOW - me.z) > GRASS + 60) { drop(meshes); lows.delete(k); } }
    // Trees: each level let go of well past where it is drawn, and, while kept, not drawn at all where every tree in the block is
    // drawn the other way (the shader would draw it into nothing, at the cost of its points).
    const blockNear = (i: number, j: number) => Math.hypot(Math.max(0, i * LOW - me.x, me.x - (i + 1) * LOW), Math.max(0, j * LOW - me.z, me.z - (j + 1) * LOW));
    for (const [k, meshes] of nears) {
      const [i, j] = k.split(',').map(Number), d = blockNear(i, j);
      if (d > WHOLE + 40) { drop(meshes); nears.delete(k); letGo(i, j, 'whole'); continue; }
      for (const m of meshes) m.visible = d < WHOLE - BEYOND;
    }
    for (const [k, meshes] of mids) {
      const [i, j] = k.split(',').map(Number), d = blockNear(i, j), far = blockFar(i, j);
      if (d > MID + 50 || far < SIMPLE_FROM - 20) { drop(meshes); mids.delete(k); letGo(i, j, 'simple'); continue; }
      for (const m of meshes) m.visible = far > SIMPLE_FROM + BEYOND && d < MID - BEYOND;
    }
    {
      let farTreeBudget = 2;
      for (const [i, j] of paintedMissing()) { farTreeBlock(i, j); if (--farTreeBudget <= 0) break; }
      // (Painted trees are drawn however near, where no nearer way is grown yet: see `treeGrownMap`.)
      for (const [k, f] of fars) { const [i, j] = k.split(',').map(Number); if (distTo(i, j) > FAR_TREES + 300) { drop(f.meshes); fars.delete(k); } }
    }
    // Blocks of trees just grown come in, and the shader is told.
    for (const [k, r] of rising) { const t = (now - r.t0) / RISE; grownMap.set(r.bi, r.bj, r.level, t); if (t >= 1) rising.delete(k); }
    grownMap.flush();
    vegetationUniforms.uTime.value = now / 1000;
    const cards = [...[...lows.values()].flat(), ...[...nears.values(), ...mids.values()].flat().filter((m): m is InstancedMesh => (m as InstancedMesh).isInstancedMesh)];
    cullCards([...cards, ...placesBuilt.cards()], camera.position);
    light.follow(me, groundY, now / 1000, dt);
    // (Not while shut in under the land, where none of it is seen: a million triangles every few seconds as the land about changed.)
    if (light.middle && !buried && (Math.hypot(me.x - light.middle.at.x, me.z - light.middle.at.z) > 100 || (middleDirty && now - middleDrawn > 3000))) {
      light.drawMiddle(new Vector3(me.x, groundY, me.z));
      middleDirty = false; middleDrawn = now;
    }
    light.atmosphere.update();
    light.pipeline.render();
    // The eye adjusts to the picture, as in the game.
    if (tick++ % 6 === 0 && !metering) {
      metering = true;
      light.atmosphere.measure().then((lum) => { exposureTarget = Math.min(light.eyes, Math.max(0.3, 0.36 * Math.pow(lum, -0.43))); metering = false; }, () => { metering = false; });
    }
    exposure = exposure < 0 ? exposureTarget : exposure + (exposureTarget - exposure) * (1 - Math.exp(-dt * (exposureTarget < exposure ? 3.5 : 1.1)));
    renderer.toneMappingExposure = exposure;
    // The resolution, as the game sets it: lowered a tenth at a time while frames come slower than forty a second (averaged over a second
    // and a half), down to some three fifths of the chosen and never under three quarters; raised again after three spells at fifty-eight.
    // (Not while frames are being timed, `time`, which draws them back to back.)
    if (adapt && !timing && document.visibilityState === 'visible') {
      spellFrames++;
      if (now - spellAt > 1500) {
        const each = (now - spellAt) / spellFrames;
        if (each < 250) {
          if (each > 25 && ratio > leastRatio + 0.01) { ratio = Math.max(leastRatio, Math.round((ratio - 0.1) * 100) / 100); quick = 0; renderer.setPixelRatio(ratio); }
          else if (each < 17.2 && ratio < fullRatio - 0.01 && ++quick >= 3) { ratio = Math.min(fullRatio, Math.round((ratio + 0.1) * 100) / 100); quick = 0; renderer.setPixelRatio(ratio); }
          else if (each >= 17.2) quick = 0;
        }
        spellAt = now; spellFrames = 0;
      }
    }
    if (keepingOn && now - keptWhen > 2000) { keptWhen = now; markOpen(); keepNow(); }
    if (now - shown > 250) {
      shown = now;
      const st = stats();
      // (The card's line: how the first place is coming, or the land.)
      if (introUp() && introState) introState.textContent = placesBuilt.status || (st.pending || !st.squares ? `The land coming in: ${st.squares} squares…` : 'The land is in.');
      if (route) { route.drawMap(me, player.yaw); route.markArrival(); route.drawInkWalker(me, player.yaw); }
      hud.textContent = (route ? `${route.lines().join('\n')}\n` : '') + (placesBuilt.status ? `${placesBuilt.status}\n` : '') + (route ? '\n' : '') + `${W.name}: world made in ${(worldMs / 1000).toFixed(0)} s · ${hour}, ${season}\n` +
        `frame ${st.frameMs.toFixed(1)} ms${ratio < fullRatio - 0.01 ? ` at ${ratio.toFixed(2)}×` : ''} · drawn ${st.drawnTriangles.toLocaleString()} triangles\n` +
        `squares ${st.squares} (${st.pending} coming), ${st.squareTriangles.toLocaleString()} triangles; a square ${st.squareMsMiddle.toFixed(0)} ms in a worker (${cores} at work)\n` +
        (fineOn ? `at half a metre ${st.fine} (${st.finePending} coming), ${st.fineTriangles.toLocaleString()} triangles; four ${st.fineMsMiddle.toFixed(0)} ms\n` : '') +
        `grass in ${st.lowBlocks} blocks · ${st.treeBlocks} blocks of whole trees, ${st.midBlocks} of simpler · ${st.farTreeCards.toLocaleString()} painted trees\n` +
        `at ${me.x.toFixed(0)}, ${me.z.toFixed(0)}, ground ${groundY.toFixed(1)} m${player.flying ? ', flying' : ''}` +
        [...keysHeld].filter(([, k]) => k.length).map(([name, k]) => `\n${name}: ${k.map((key) => `the ${key} key`).join(', ')}`).join('');
    }
  };
  const loop = (now: number) => { try { frame(now); } catch (e) { hud.textContent = `Fault: ${(e as Error).message}`; console.error(e); } };
  renderer.setAnimationLoop(loop);
}

start().catch((e) => { hud.textContent = `Could not start: ${(e as Error).message}`; console.error(e); });
