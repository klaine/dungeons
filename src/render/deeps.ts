/**
 * The deeps drawn (`core/deeps.ts`): their stone (vaults along the line, the floors and stairs and bridges in them, the shafts and the
 * tall chambers, the vast caverns), what stands in them, their torches, their pools and their lifts; lit by the torches, the light
 * worked into the stone as the dungeons' is, and by the two lights every cave shares. Brought from the downhill game (klaine/horsemountain,
 * `game/slopeDeeps.ts`, the `Deeps` there), less what was its foes'. And what is solid of them for the game's own body (`solid`): not
 * the stone as it is drawn but a floor of the breadth that may be walked at each metre, railed where nothing else meets it, so that one
 * on foot keeps to the ways as the downhill game's `walk` kept them, and does not fall from a bridge into a chasm.
 */
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DodecahedronGeometry, DoubleSide, Euler, Group,
  IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, PlaneGeometry, type PointLight, Quaternion, SphereGeometry, type Texture, Vector3,
} from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { attribute, float, frontFacing, lights, mix, mx_fractal_noise_float, normalMap, positionWorld, select, sin, smoothstep as smoothNode, texture, time, uniform, uv, vec3 } from 'three/tsl';
import { Rng, valueNoise2 } from '../core/rng';
import { cavernGround, cavernPool, cavernWall, type DeepsPlan, emptyPlan, intoSpace, LIFT, type Piece, type PieceKind } from '../core/deeps';
import { CaveMaterial, DARK, paintsOf, Shape, STUFF_LOOK, STUFF_PAINT, TORCH_LIGHT, TORCH_REACH } from './cave';
import type { DeepsPlanOf } from '../maps/underPlan';
import { type PropKind, Props, type Stuff } from './dungeonProps';

/** How far up a table's (or a desk's, a bench's) top is, for what is laid on it. */
const TOPS: Partial<Record<PropKind, number>> = { table: 0.815, desk: 0.84, workbench: 0.91, alchemyTable: 0.84 };
/** Props laid small: on a table, or as litter on a floor. */
const SMALL: Partial<Record<PropKind, number>> = { pots: 0.45, bucket: 0.6, lantern: 0.7, candlestick: 0.8, books: 0.6, skull: 0.9, rubble: 0.3, firewood: 0.5, mushrooms: 0.6, orePile: 0.5, gemPile: 0.8, amphora: 0.5, shield: 0.8 };
/** Props that stand square to their wall (shelves, racks, hangings), not set down at a slant. */
const WALLED = new Set<PropKind>(['bookcase', 'jarShelf', 'wineRack', 'weaponRack', 'toolRack', 'tapestry', 'banner', 'shield', 'ladder', 'armorStand']);
/**
 * A room's dressing past its recipe: what lines its walls, and how much of them; what is laid on its tables and who sits at them; what
 * litters its floor, how thick (to each square metre); how likely a cobweb in each corner.
 */
interface Dress { line: PropKind[]; lining: number; rows: number; islands: PropKind[]; top: PropKind[]; seat: PropKind; litter: PropKind[]; litterPer: number; webs: number }
const DRESS_ANY: Dress = { line: ['barrel', 'crate', 'sack', 'urn', 'pots'], lining: 0.55, rows: 1, islands: [], top: ['candlestick', 'books', 'pots', 'scroll'], seat: 'stool', litter: ['bones', 'rubble', 'scroll', 'pots'], litterPer: 0.06, webs: 0.5 };
const DRESS_HALL: Partial<Dress> = { line: ['urn', 'brokenColumn', 'standingTorch', 'statue', 'rubble', 'banner'], lining: 0.2, islands: ['brokenColumn', 'rubble', 'statue'], litter: ['rubble', 'bones', 'skull', 'rubble'], litterPer: 0.015, webs: 0.3 };
const DRESS: Record<string, Partial<Dress>> = {
  'the Armoury': { rows: 2, islands: ['armorStand', 'weaponRack', 'crate'], line: ['weaponRack', 'shield', 'spearBundle', 'armorStand', 'crate', 'barrel'], lining: 0.7, litter: ['shield', 'pickaxe', 'rubble'] },
  'the Ossuary': { islands: ['skullPile', 'urn', 'sarcophagus'], line: ['skullPile', 'urn', 'bones', 'skull', 'candlestick'], lining: 0.75, litter: ['bones', 'skull', 'bones'], litterPer: 0.08, webs: 0.8 },
  'the Old Barracks': { rows: 2, islands: ['table', 'bedroll', 'cookingFire'], line: ['bedroll', 'barrel', 'crate', 'weaponRack', 'sack'], lining: 0.7, top: ['lantern', 'pots', 'coins', 'candlestick'], seat: 'bench', litter: ['bones', 'pots', 'coins', 'scroll'] },
  'the Storeroom': { rows: 2, islands: ['crate', 'barrel', 'sack', 'crate'], line: ['crate', 'barrel', 'sack', 'crate', 'amphora', 'jarShelf'], lining: 0.9, litter: ['pots', 'rubble', 'scroll'], litterPer: 0.03 },
  'the Wellhouse': { rows: 2, islands: ['trough', 'barrel', 'bucket', 'crate'], line: ['bucket', 'barrel', 'trough', 'moss', 'pots'], lining: 0.55, litter: ['bucket', 'moss', 'pots'] },
  'the Forge': { rows: 2, islands: ['anvil', 'workbench', 'grindstone'], line: ['firewood', 'orePile', 'toolRack', 'barrel', 'crate', 'shield'], lining: 0.7, top: ['pickaxe', 'lantern', 'shield', 'pots'], litter: ['orePile', 'rubble', 'pickaxe'] },
  'the Counting Room': { islands: ['desk', 'table', 'goldHeap'], line: ['crate', 'bookcase', 'goldHeap', 'candlestick', 'urn'], lining: 0.65, top: ['coins', 'scroll', 'books', 'candlestick', 'gemPile'], litter: ['coins', 'scroll', 'coins'], litterPer: 0.06 },
  "the Hermit's Cell": { islands: ['table', 'cookingFire'], line: ['pots', 'books', 'firewood', 'candlestick', 'mushrooms'], lining: 0.6, top: ['books', 'candlestick', 'skull', 'pots'], litter: ['bones', 'books', 'pots'] },
  'the Sunken Chapel': { islands: ['bench', 'bench', 'brokenColumn'], line: ['candelabrum', 'urn', 'brokenColumn', 'bench', 'candlestick'], lining: 0.55, litter: ['rubble', 'scroll', 'bones'], webs: 0.7 },
  'the Map Room': { islands: ['table', 'lectern'], line: ['bookcase', 'crate', 'candlestick', 'tapestry'], lining: 0.65, top: ['scroll', 'scroll', 'books', 'candlestick', 'lantern'], litter: ['scroll', 'books', 'scroll'], litterPer: 0.05 },
  'the Cold Larder': { rows: 2, islands: ['barrel', 'sack', 'crate'], line: ['sack', 'barrel', 'crate', 'amphora', 'pots', 'jarShelf'], lining: 0.85, litter: ['pots', 'bones', 'rubble'] },
  'the Bone Pit': { islands: ['skullPile', 'ribcage', 'skeleton'], line: ['skullPile', 'bones', 'skeleton', 'ribcage'], lining: 0.65, litter: ['bones', 'skull', 'bones'], litterPer: 0.12, webs: 0.8 },
  'the Smithy': { rows: 2, islands: ['anvil', 'workbench', 'grindstone'], line: ['firewood', 'orePile', 'toolRack', 'barrel', 'shield', 'spearBundle'], lining: 0.7, top: ['pickaxe', 'shield', 'lantern'], litter: ['orePile', 'rubble', 'pickaxe'] },
  'the Library': { rows: 2, islands: ['table', 'lectern', 'desk'], line: ['bookcase', 'bookcase', 'candelabrum', 'books', 'lectern'], lining: 0.9, top: ['books', 'scroll', 'candlestick', 'books', 'skull'], seat: 'stool', litter: ['books', 'scroll', 'books'], litterPer: 0.05 },
  "the Alchemist's Den": { rows: 2, islands: ['alchemyTable', 'table', 'alchemyTable', 'cauldron'], line: ['jarShelf', 'pots', 'amphora', 'bookcase', 'mushrooms', 'jarShelf'], lining: 0.75, top: ['pots', 'skull', 'books', 'candlestick', 'mushrooms'], litter: ['pots', 'mushrooms', 'skull', 'scroll'], litterPer: 0.05 },
  'the Throne Room': { islands: ['statue', 'standingTorch', 'brokenColumn'], line: ['standingTorch', 'statue', 'banner', 'urn', 'armorStand'], lining: 0.5, litter: ['coins', 'bones', 'rubble'], litterPer: 0.02 },
  'the Kitchen': { rows: 2, islands: ['table', 'cauldron', 'cookingFire'], line: ['sack', 'barrel', 'firewood', 'pots', 'jarShelf', 'crate', 'bucket'], lining: 0.8, top: ['pots', 'pots', 'bucket', 'candlestick', 'skull'], seat: 'bench', litter: ['bones', 'pots', 'firewood'], litterPer: 0.05 },
  'the Tomb': { islands: ['tombSlab', 'coffin', 'urn'], line: ['coffin', 'urn', 'candlestick', 'skullPile', 'tombSlab'], lining: 0.65, litter: ['bones', 'skull', 'rubble'], webs: 0.9 },
  'the Spider Nest': { islands: ['eggSacs', 'skeleton', 'hangingCage'], line: ['eggSacs', 'cobweb', 'skeleton', 'bones'], lining: 0.7, litter: ['bones', 'skull', 'eggSacs'], litterPer: 0.07, webs: 1 },
  'the Fungus Garden': { islands: ['mushrooms', 'mushrooms', 'moss'], line: ['mushrooms', 'moss', 'mushrooms', 'rubble'], lining: 0.85, litter: ['mushrooms', 'moss', 'moss'], litterPer: 0.08, webs: 0.2 },
  'the Mine Head': { rows: 2, islands: ['mineCart', 'orePile', 'crate'], line: ['orePile', 'crate', 'barrel', 'firewood', 'toolRack', 'ladder'], lining: 0.75, litter: ['orePile', 'rubble', 'pickaxe', 'rubble'], litterPer: 0.06 },
  'the Treasury': { rows: 2, islands: ['goldHeap', 'gemPile', 'crate'], line: ['goldHeap', 'crate', 'urn', 'gemPile', 'standingTorch', 'shield'], lining: 0.8, litter: ['coins', 'gemPile', 'coins'], litterPer: 0.08 },
  'the Cellar': { rows: 2, islands: ['barrel', 'barrel', 'crate'], line: ['wineRack', 'barrel', 'amphora', 'barrel', 'crate'], lining: 0.9, litter: ['amphora', 'pots', 'rubble'], webs: 0.9 },
  'the Guardroom': { islands: ['table', 'weaponRack'], line: ['weaponRack', 'barrel', 'crate', 'bedroll', 'shield'], lining: 0.65, top: ['lantern', 'coins', 'pots'], litter: ['bones', 'coins', 'pots'] },
  'the Shrine of Steps': { islands: ['runestone', 'urn'], line: ['candelabrum', 'urn', 'candlestick', 'runestone'], lining: 0.5, litter: ['rubble', 'scroll'] },
  'the Cistern': { islands: ['basin', 'barrel'], line: ['bucket', 'barrel', 'moss', 'pots'], lining: 0.5, litter: ['moss', 'bucket', 'rubble'] },
  'the Watch Post': { islands: ['barrel', 'crate'], line: ['barrel', 'crate', 'spearBundle', 'shield', 'sack'], lining: 0.65, top: ['lantern', 'coins'], litter: ['bones', 'rubble'] },
  'the Resting Hall': { rows: 2, islands: ['bedroll', 'table', 'cookingFire'], line: ['bedroll', 'sack', 'barrel', 'firewood', 'pots'], lining: 0.7, top: ['pots', 'lantern', 'candlestick'], seat: 'bench', litter: ['bones', 'pots', 'firewood'] },
};
// ---------------------------------------------------------------------------------------------------------------------------- made

type N = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const UP = new Vector3(0, 1, 0);
const smoothstep = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
/** The kinds of piece whose floor is laid in steps (three treads to the metre), not as a slope. */
const STEPPED = new Set<PieceKind>(['spiral', 'square', 'switchback', 'grand']);
/** How far round a vault's cross-section its points lie, and how many. */
const RING = 22;
/** The cold in the dark between the lights, as the eye sees it. */
const COLD = new Color(0.012, 0.02, 0.042);
/**
 * The deeps as a place of wonder (asked: "how could we have our depths to have more immersion like BG3 underworld ... a place of
 * wonder"): the dark between the lights not black but coloured, teal in some reaches and violet in others, as the low noise of where a
 * point is has it (`AMBIENT`); light rising from the floors of the chasms far below (`DEPTH_GLOW`); what lies far under the one on
 * foot fading into a violet haze (`HAZE`); and the living things of the deep glowing of themselves, each place in a colour of its own
 * (`GLOWS`).
 */
const AMBIENT = { teal: new Color(0.026, 0.07, 0.1), violet: new Color(0.07, 0.04, 0.115), scale: 0.016 };
const DEPTH_GLOW = { color: new Color(0.25, 0.55, 1), abyss: { power: 1.3, reach: 48, fall: 14 }, chasm: { power: 0.9, reach: 16, fall: 5, every: 6 } };
const HAZE = { color: [0.035, 0.04, 0.1] as const, from: 1.5, to: 24, most: 0.8 };
const GLOWS = [new Color(0.2, 0.9, 1), new Color(0.75, 0.42, 1), new Color(1, 0.55, 0.22), new Color(0.45, 1, 0.55)];
/**
 * How a passage is cut (asked: "shapes of the corridors, mix of materials"): its cross-section, from one foot of its wall over to the
 * other, across from -1 to 1 and up from 0 to 1 (`natural` is the rough arch, its own). Hewn: straight walls, the corners cut off, the
 * roof flat; vaulted: straight walls to over half its height and an arch over them, of masonry; a room: tall straight walls, a flat roof.
 */
type Cut = 'natural' | 'hewn' | 'vaulted' | 'room';
const CUTS: Cut[] = ['natural', 'hewn', 'vaulted', 'room'];
const OUTLINES: Record<Exclude<Cut, 'natural'>, [number, number][]> = {
  hewn: [[-1, 0], [-1, 0.78], [-0.72, 1], [0.72, 1], [1, 0.78], [1, 0]],
  vaulted: [[-1, 0], [-1, 0.55], ...Array.from({ length: 13 }, (_, a): [number, number] => { const t = Math.PI - (a / 12) * Math.PI; return [Math.cos(t), 0.55 + 0.45 * Math.sin(t)]; }), [1, 0.55], [1, 0]],
  room: [[-1, 0], [-1, 0.9], [-0.92, 1], [0.92, 1], [1, 0.9], [1, 0]],
};
/** A cut's outline at `t` of the way round it (0 at one foot, 1 at the other), by its length; the natural arch's by its angle. */
const outlineAt = (cut: Cut, t: number): [number, number] => {
  if (cut === 'natural') { const phi = Math.PI * t; return [-Math.cos(phi), Math.pow(Math.sin(phi), 0.55)]; }
  const o = OUTLINES[cut], lens = o.slice(1).map((p, i) => Math.hypot(p[0] - o[i][0], p[1] - o[i][1])), total = lens.reduce((a, b) => a + b, 0);
  let d = t * total;
  for (let i = 0; i < lens.length; i++) { if (d <= lens[i] || i === lens.length - 1) { const f = Math.min(1, d / lens[i]); return [o[i][0] + (o[i + 1][0] - o[i][0]) * f, o[i][1] + (o[i + 1][1] - o[i][1]) * f]; } d -= lens[i]; }
  return o[o.length - 1];
};
/**
 * A triangle of a shape, turned to face `want` (its points taken the other way round if its own face looks away from it): each of the
 * deeps' surfaces faces into the space it bounds, a floor up and a roof down, whichever way round its points were laid.
 */
const face = (s: Shape, a: number, b: number, c: number, wx: number, wy: number, wz: number) => {
  const p = s.pos, ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2], vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  if (nx * wx + ny * wy + nz * wz >= 0) s.tri(a, b, c); else s.tri(a, c, b);
};
/** A quad of a shape (`a`, `b` along one edge, `c`, `d` along the next) facing `want`, as two triangles. */
const quad = (s: Shape, a: number, b: number, c: number, d: number, wx: number, wy: number, wz: number) => { face(s, a, b, c, wx, wy, wz); face(s, b, d, c, wx, wy, wz); };
/** The middle of a shape's points `a` and `d`. */
const mid = (s: Shape, a: number, d: number): [number, number, number] => [(s.pos[a * 3] + s.pos[d * 3]) / 2, (s.pos[a * 3 + 1] + s.pos[d * 3 + 1]) / 2, (s.pos[a * 3 + 2] + s.pos[d * 3 + 2]) / 2];

/**
 * A doorway into a shaft or a tall chamber, where the line comes in or goes out: where it is, how far across, and from how low to how
 * high; the stone of the space's wall not laid there.
 */
interface Portal { x: number; z: number; half: number; y0: number; y1: number }

/**
 * The deeps made: their stone (vaults along the line, the floors and stairs and bridges in them, the shafts and the tall chambers), what
 * stands in them, their torches, and the lift; lit by the torches, the light worked into the stone as the dungeons' is, and by the two
 * lights every cave shares (`shared`). And what the game asks of them: whether a point is within them (`spaceAt`), where one on foot is
 * along them, and how high the floor is there.
 */
/**
 * Each instanced mesh under `root` (but those in `keep`, which are moved each frame) cut into as many as there are squares of `cell`
 * metres its copies stand in, each with only its own copies and their own numbers (the light worked out for each, its floor): an
 * instanced mesh's bounds take in every copy, and the rubble, the crystals and the props of the whole deeps, scattered from one end to
 * the other, were drawn wherever any of the deeps was in view, some two hundred and seventy thousand triangles of them.
 */
function splitInstances(root: Group, cell: number, keep: Set<InstancedMesh>) {
  const found: InstancedMesh[] = [];
  root.traverse((o) => { const m = o as InstancedMesh; if (m.isInstancedMesh && !keep.has(m) && m.frustumCulled && m.count > 1) found.push(m); });
  const at = new Vector3(), m4 = new Matrix4();
  for (const mesh of found) {
    const groups = new Map<string, number[]>();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m4); at.setFromMatrixPosition(m4).applyMatrix4(mesh.matrixWorld);
      const key = `${Math.floor(at.x / cell)},${Math.floor(at.z / cell)}`;
      let l = groups.get(key);
      if (!l) groups.set(key, (l = []));
      l.push(i);
    }
    if (groups.size <= 1) { mesh.computeBoundingSphere(); continue; }
    const g = mesh.geometry, parent = mesh.parent!;
    for (const list of groups.values()) {
      // (The shape shared; only the numbers each copy has of its own taken out for these copies.)
      const piece = new BufferGeometry();
      piece.setIndex(g.index);
      for (const [name, attr] of Object.entries(g.attributes)) {
        if (!(attr instanceof InstancedBufferAttribute)) { piece.setAttribute(name, attr); continue; }
        const size = attr.itemSize, src = attr.array as Float32Array, dst = new Float32Array(list.length * size);
        list.forEach((i, j) => { for (let k = 0; k < size; k++) dst[j * size + k] = src[i * size + k]; });
        piece.setAttribute(name, new InstancedBufferAttribute(dst, size));
      }
      const part = new InstancedMesh(piece, mesh.material, list.length);
      list.forEach((i, j) => { mesh.getMatrixAt(i, m4); part.setMatrixAt(j, m4); if (mesh.instanceColor) { const c = new Color(); mesh.getColorAt(i, c); part.setColorAt(j, c); } });
      part.castShadow = mesh.castShadow; part.receiveShadow = mesh.receiveShadow; part.name = mesh.name; part.layers.mask = mesh.layers.mask;
      part.position.copy(mesh.position); part.quaternion.copy(mesh.quaternion); part.scale.copy(mesh.scale);
      part.computeBoundingSphere();
      parent.add(part);
    }
    parent.remove(mesh);
  }
}

/**
 * A shape's triangles cut into pieces by the square of `cell` metres their middle lies in (level, across the world), each piece a shape
 * of its own with only its own points, every attribute kept: so that what is out of view is not drawn.
 */
function splitByCell(g: BufferGeometry, cell: number): BufferGeometry[] {
  const index = g.index!.array, pos = g.attributes.position.array, groups = new Map<string, number[]>();
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t], b = index[t + 1], c = index[t + 2];
    const x = (pos[a * 3] + pos[b * 3] + pos[c * 3]) / 3, z = (pos[a * 3 + 2] + pos[b * 3 + 2] + pos[c * 3 + 2]) / 3;
    const key = `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
    let l = groups.get(key);
    if (!l) groups.set(key, (l = []));
    l.push(a, b, c);
  }
  if (groups.size <= 1) return [g];
  const out: BufferGeometry[] = [];
  for (const tris of groups.values()) {
    const remap = new Map<number, number>(), order: number[] = [];
    const idx = tris.map((v) => { let n = remap.get(v); if (n === undefined) { n = order.length; remap.set(v, n); order.push(v); } return n; });
    const piece = new BufferGeometry();
    for (const [name, attr] of Object.entries(g.attributes)) {
      const size = attr.itemSize, src = attr.array as Float32Array, dst = new Float32Array(order.length * size);
      order.forEach((v, i) => { for (let k = 0; k < size; k++) dst[i * size + k] = src[v * size + k]; });
      piece.setAttribute(name, new BufferAttribute(dst, size));
    }
    piece.setIndex(idx);
    piece.computeBoundingSphere();
    out.push(piece);
  }
  g.dispose();
  return out;
}

/**
 * How far behind a wall's face a second layer of it lies (asked: "check that all walls and bridges etc have a bit of 3d depth /
 * thickness to not be just 2d paper thin surfaces"): the walls were one sheet, and where the stone is cut away to see into a room from
 * above, their top edge was a line, a wall of no thickness. With a second layer behind, drawn dark from behind as the first is, the cut
 * between the two reads as the wall's thickness. The layer behind is the rock within the wall (`backs` in the `Deeps` constructor), dark
 * from either side, and the gap between the two closed along the wall's foot and at its ends with the same: open, the cut was looked
 * down through, between the two, to whatever lay below (asked: "there are plenty of tunnel surfaces with transparency on top (like the
 * wall thickness here in screenshot, some wall ends etc)"), and the layer behind showed its face, lit, to the gap.
 */
const WALL_DEPTH = 0.8;

export class Deeps {
  readonly group = new Group();
  /** Seen from above on foot: stone cut away over its own floor by `cutOver`, and all of a floor higher than `under`'s by two metres. */
  readonly cutOver = uniform(1e5);
  readonly under = uniform(1e5);
  /** Whether the backs of the walls are drawn (1), dark, as the rock they are the face of; not (0) for a picture of all of them from outside. */
  readonly backs = uniform(1);
  private readonly flicker = uniform(1);
  /** Light added to every point of the stone, evenly, for a script looking at the geometry without its shadows (`__deeps.bright.value`); none as played. */
  readonly bright = uniform(0);
  /** The flames, made at the end of `steps`. */
  private flames!: InstancedMesh;
  private readonly flameAt: Vector3[] = [];
  private readonly grid = new Map<string, number[]>();
  private readonly kindAt: PieceKind[];
  /** How each metre is cut, as a share of each of `CUTS` (eased from one to the next over a few metres, so that no seam shows). */
  private readonly cuts: Float32Array[];
  /** For the map: what each metre of the line is (0 a passage, 1 a chamber or a landing, 2 a way up or down), and whether it has been come near. */
  readonly mapKind: Uint8Array;
  readonly seen: Uint8Array;
  private readonly portals: Portal[] = [];
  /** The lines (`DeepsPlan.lines`), which each metre is on, how many side ways each is from the way through, and the side ways leaving at each metre. */
  private readonly lines: DeepsPlan['lines'];
  private readonly lineOf: Int16Array;
  private readonly depth: number[];
  private readonly kids = new Map<number, number[]>();
  /** The way through's last metre, at the second door. */
  readonly mainEnd: number;
  /** The doors (`DeepsPlan.doors`): the metre at each, and which way is out through it. */
  readonly doors: DeepsPlan['doors'];
  /** Every pair of metres joined: one to the next along a line, and each side way's first to the metre it leaves from (for the maps). */
  readonly links: [number, number][] = [];
  /** The crystals' light (where, what colour, how strong and how far): worked into the stone with the torches'. */
  private readonly glows: { at: Vector3; color: Color; power: number; reach: number; fall?: number }[] = [];
  /** What is strewn and stands about (`planDressing`), placed before the light is worked into the stone and made after. */
  private dressing: { kind: 'rubble' | 'mite' | 'puddle' | 'crystal' | 'post' | 'beam' | 'stalk' | 'cap' | 'gill'; m: Matrix4; at: Vector3; floor: number; tint?: Color }[] = [];
  /** The passages propped with timbers (by their first metre): old workings, with their rails and carts. */
  private readonly propped = new Set<number>();
  /** Pools placed as the deeps are dressed (a vast cavern's), drawn with the plan's own. */
  private readonly morePools: DeepsPlan['pools'] = [];
  /** The embers over the braziers, the dust in the air about the one on foot, the mist in the deeps of the chasms. */
  private embers: { mesh: InstancedMesh; from: Vector3[] } | null = null;
  private motes: InstancedMesh | null = null;
  private readonly moteAt: Vector3[] = [];
  /** The lifts' platforms, and where each now is (0 at its foot, 1 at its top). */
  readonly platforms: { mesh: Group; at: number }[] = [];
  private readonly m4 = new Matrix4();

  constructor(readonly plan: DeepsPlan, readonly shared: { lantern: PointLight; fire: PointLight }) {
    const P = plan, N0 = P.pts.length;
    this.lines = P.lines?.length ? P.lines : [{ s0: 0, s1: N0, from: -1 }];
    this.lineOf = new Int16Array(N0);
    const meet = (at: number, k: number) => { this.links.push([at, k]); const l = this.kids.get(at); if (l) l.push(k); else this.kids.set(at, [k]); };
    this.lines.forEach((l, i) => { this.lineOf.fill(i, l.s0, l.s1); for (let k = l.s0; k < l.s1 - 1; k++) this.links.push([k, k + 1]); if (l.from >= 0) meet(l.from, l.s0); if (l.to !== undefined) meet(l.to, l.s1 - 1); });
    this.depth = this.lines.map(() => 0);
    this.lines.forEach((l, i) => { this.depth[i] = l.from < 0 ? 0 : this.depth[this.lineOf[l.from]] + 1; });
    this.mainEnd = this.lines[0].s1 - 1;
    this.doors = P.doors?.length ? P.doors : [{ s: 0, out: -1 }, { s: this.mainEnd, out: 1 }];
    this.kindAt = new Array<PieceKind>(N0).fill('way');
    for (const q of P.pieces) for (let k = q.s0; k < q.s1; k++) this.kindAt[k] = q.kind;
    this.cuts = this.cutsOf();
    this.mapKind = Uint8Array.from(this.kindAt, (k) => (k === 'way' ? 0 : ['spiral', 'square', 'switchback', 'grand', 'scree', 'ledge', 'lift'].includes(k) ? 2 : 1));
    this.seen = new Uint8Array(N0);
    // (The line in squares of eight metres, for finding what of it is near a point.)
    P.pts.forEach(([x, z], k) => { const key = `${Math.floor(x / 8)},${Math.floor(z / 8)}`; const l = this.grid.get(key); if (l) l.push(k); else this.grid.set(key, [k]); });
    this.findPortals();
    this.group.name = 'deeps';
    // (Where each flame burns, first: the stone is lit by them as it is laid.)
    for (const t of P.torches) this.flameAt.push(new Vector3(t.x, t.y + (t.kind === 'brazier' ? 0.25 : 0), t.z));
  }

  /** The deeps laid, lit and made into what is drawn, all at once. */
  static made(plan: DeepsPlan, shared: { lantern: PointLight; fire: PointLight }): Deeps {
    const d = new Deeps(plan, shared);
    for (const _ of d.steps());
    return d;
  }

  /**
   * The deeps made, a little at a time: their stone laid, the light worked into it, and all of it made into what is drawn. Each yield is
   * a moment's work (a piece laid, a hundred and twenty-eight of the stone's points lit, a kind of thing made), so that whoever makes them
   * can stop when a frame's share of time is spent and go on in the next. Lighting the stone is nine tenths of the work, a second and a
   * half on the walk page's own thread: done at once, it stopped the walker that long as it came near a pair of caves. Nothing of them is
   * to be drawn, walked or asked until the steps have run to their end.
   */
  *steps(): Generator<void, void, void> {
    const rock = new Shape(), floors = new Shape(), walls = new Shape(), backs = new Shape();
    this.layVaults(rock, floors, backs); yield;
    this.layDecks(floors, walls); yield;
    this.laySpaces(rock, floors, backs); yield;
    this.layPosts(walls, rock); yield;
    this.planDressing(); yield;
    for (const s of [rock, floors, walls]) yield* this.bake(s);
    yield* this.meshes(rock, floors, walls, backs);
  }

  /** What `steps` laid and lit, made into what is drawn: the stone's meshes, and the pools, lifts, chests, dressing and flames. */
  private *meshes(rock: Shape, floors: Shape, walls: Shape, backs: Shape): Generator<void, void, void> {
    const P = this.plan;
    const T = paintsOf();
    /**
     * Stone of two paints, each point of it as much of the second as it was laid (`aMix`): rock, and masonry or flagstones; lit by the
     * light worked into it, and by the lantern and the fire. Seen from above, cut away over a height; a wall's back drawn dark, as the
     * rock behind its face, so that a wall seen from outside is a mass and not a sheet.
     */
    const stone = (a: { map: N; normal: N }, b: { map: N; normal: N }, roughness: number, backed = false, both = false, inRock = false) => {
      // (`both`: drawn from either side, not dark behind: a floor, whose quads fold over one another on the inside of a bend, the folded
      // ones facing down and, drawn from one side only, gone: black wedges cut into the floor there.)
      const m = new CaveMaterial({ roughness, metalness: 0, ...(backed || both ? { side: DoubleSide } : {}) });
      const k = attribute('aMix', 'float') as N, albedo = mix(texture(a.map, uv()).rgb as N, texture(b.map, uv()).rgb as N, k);
      const dark = vec3(0.035, 0.031, 0.028);
      m.colorNode = (inRock ? dark : backed ? select(frontFacing, albedo, dark) : albedo) as N;
      m.normalNode = normalMap(mix(texture(a.normal, uv()) as N, texture(b.normal, uv()) as N, k));
      const lit = this.hazed((albedo as N).mul((attribute('aLight', 'vec3') as N).add(this.bright)).mul(this.flicker));
      m.emissiveNode = (inRock ? dark.mul(0.25) : backed ? select(frontFacing, lit, dark.mul(0.25)) : lit) as N;
      m.lightsNode = lights([this.shared.lantern, this.shared.fire]);
      const floor = attribute('aFloor', 'float') as N;
      // (Seen from above: gone over the height it is cut at over its own floor, and all of a floor above the one on foot's; a back, not
      // when the backs are not drawn.)
      const gone = positionWorld.y.greaterThan(floor.add(this.cutOver)).or(floor.greaterThan((this.under as N).add(2)));
      m.opacityNode = select(inRock ? gone.or((this.backs as N).lessThan(0.5)) : backed ? gone.or(frontFacing.not().and((this.backs as N).lessThan(0.5))) : gone, float(0), float(1));
      m.alphaTestNode = float(0.5);
      return m;
    };
    // (And the rock within the walls, `backs`: their layer behind and what closes the gap between the two, dark from either side.)
    for (const [s, m] of [[rock, stone(T.rock, T.wall, 0.95, true)], [floors, stone(T.rock, T.floor, 0.88, false, true)], [walls, stone(T.wall, T.wall, 0.9)], [backs, stone(T.rock, T.rock, 0.95, true, false, true)]] as const) {
      // (In pieces some fifty metres square, by where each triangle lies: whole, each of the four was drawn wherever the deeps were in
      // view at all, some hundred thousand triangles of it, though most lay behind the eye or round a corner.)
      for (const g of splitByCell(s.geometry(true), 48)) {
        const mesh = new Mesh(g, m);
        mesh.receiveShadow = true;
        this.group.add(mesh);
      }
      yield;
    }
    this.layPools(); this.layLifts(); this.layChests(); yield;
    this.layDressing(); yield;
    this.layFurniture(); yield;
    this.layAir(); yield;
    // The torches' and braziers' flames, each a tongue of fire turned to the eye; a brazier's bowl, and a torch's stick.
    const flamePaint = new MeshBasicNodeMaterial({ map: T.flame, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
    flamePaint.colorNode = (texture(T.flame, uv()).rgb as N).mul(vec3(2.2, 1.6, 1.1));
    this.flames = new InstancedMesh(new PlaneGeometry(1, 1).translate(0, 0.38, 0), flamePaint, Math.max(1, this.flameAt.length));
    this.flames.frustumCulled = false;
    this.group.add(this.flames);
    const iron = new CaveMaterial({ color: 0x2b2622, roughness: 0.6, metalness: 0.5 });
    iron.lightsNode = lights([this.shared.lantern]);
    iron.emissiveNode = vec3(0.08, 0.05, 0.03);
    const bowls = P.torches.filter((t) => t.kind === 'brazier'), sticks = P.torches.filter((t) => t.kind === 'wall');
    const bowl = new InstancedMesh(new CylinderGeometry(0.45, 0.22, 0.4, 10).translate(0, 0.9, 0), iron, Math.max(1, bowls.length));
    bowls.forEach((t, i) => bowl.setMatrixAt(i, this.m4.makeTranslation(t.x, t.y - 1.1, t.z)));
    const stick = new InstancedMesh(new CylinderGeometry(0.03, 0.022, 0.55, 6).translate(0, -0.3, 0), iron, Math.max(1, sticks.length));
    sticks.forEach((t, i) => stick.setMatrixAt(i, this.m4.makeTranslation(t.x, t.y, t.z)));
    bowl.count = bowls.length; stick.count = sticks.length;
    this.group.add(bowl, stick);
    // (What stands about, cut into pieces by where each copy stands, as the stone is; not what moves each frame.)
    splitInstances(this.group, 48, new Set([this.flames, this.embers?.mesh, this.motes].filter((m): m is InstancedMesh => !!m)));
  }

  // ------------------------------------------------------------------------------------------------------------- what is asked of them

  /** Whether metre `k` and the next are one line's, walked from one to the other. */
  joined(k: number): boolean { return k >= 0 && k + 1 < this.lineOf.length && this.lineOf[k] === this.lineOf[k + 1]; }
  /** Which line a metre is on: 0 the way through, else a side way. */
  lineAt(k: number): number { return this.lineOf[Math.max(0, Math.min(this.lineOf.length - 1, Math.round(k)))]; }
  /** How many metres it is from one metre to another, along the lines and through where a side way leaves. */
  apart(a: number, b: number): number {
    a = Math.max(0, Math.min(this.lineOf.length - 1, Math.round(a))); b = Math.max(0, Math.min(this.lineOf.length - 1, Math.round(b)));
    // (Out of a way round by either of its ends, whichever is the shorter.)
    const la = this.lines[this.lineOf[a]], lb = this.lines[this.lineOf[b]];
    let best = this.treeApart(a, b);
    if (la.to !== undefined && la !== lb) best = Math.min(best, la.s1 - a + this.treeApart(la.to, b));
    if (lb.to !== undefined && la !== lb) best = Math.min(best, lb.s1 - b + this.treeApart(a, lb.to));
    return best;
  }
  /** As `apart`, along the lines as they part from one another, not round the ways round. */
  private treeApart(a: number, b: number): number {
    let A = this.lineOf[a], B = this.lineOf[b], n = 0;
    while (A !== B) {
      if (this.depth[A] >= this.depth[B]) { n += a - this.lines[A].s0 + 1; a = this.lines[A].from; A = this.lineOf[a]; }
      else { n += b - this.lines[B].s0 + 1; b = this.lines[B].from; B = this.lineOf[b]; }
    }
    return n + Math.abs(a - b);
  }
  /** The metres next to one: before and after it on its line, the one its side way leaves from, and the first of each side way leaving it. */
  private nextTo(k: number): number[] {
    const l = this.lines[this.lineOf[k]], out: number[] = [];
    if (k > l.s0) out.push(k - 1);
    if (k < l.s1 - 1) out.push(k + 1);
    if (k === l.s0 && l.from >= 0) out.push(l.from);
    if (k === l.s1 - 1 && l.to !== undefined) out.push(l.to);
    const kids = this.kids.get(k);
    if (kids) out.push(...kids);
    return out;
  }
  /** The metres within `R` of `s`, along the lines either way and into and out of side ways. */
  around(s: number, R: number): number[] {
    const k0 = Math.max(0, Math.min(this.lineOf.length - 1, Math.round(s))), seen = new Map<number, number>([[k0, 0]]), todo = [k0];
    while (todo.length) { const k = todo.shift()!, d = seen.get(k)!; if (d >= R) continue; for (const n of this.nextTo(k)) if (!seen.has(n)) { seen.set(n, d + 1); todo.push(n); } }
    return [...seen.keys()];
  }
  /** The line's metres near a point (within a square of eight metres either way). */
  private near(x: number, z: number): number[] {
    const i = Math.floor(x / 8), j = Math.floor(z / 8), out: number[] = [];
    for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) { const l = this.grid.get(`${a},${b}`); if (l) out.push(...l); }
    return out;
  }
  /** Which way the line goes at its `k`th metre, and its left. */
  private dirAt(k: number): [number, number] {
    const P = this.plan.pts, line = this.lines[this.lineOf[k]], a = P[Math.max(line.s0, k - 1)], b = P[Math.min(line.s1 - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1e-6) { const t = this.plan.lifts.find((q) => q.top === k || q.foot === k)?.turn ?? 0; return [Math.cos(t), Math.sin(t)]; }
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  }
  /** How far a point lies inside a shaft or a tall chamber (more than nothing, in it). */
  private inSpace(x: number, z: number, pad = 0): number { return intoSpace(this.plan, x, z, pad); }
  /**
   * How far within a space's wall as it is drawn a point `y` high is (less than nothing, outside): a vast cavern's by its wall bulging
   * out, as much as four and a half metres past its round (`cavernWall`); any other's as `inSpace` has it. Judged by its round, as the
   * plan is, a passage's vault went on into a cavern short of its wall and stood in it, walls in the open cavern, and the doorway into
   * the passage was cut short of the wall, which stood across the way and was walked through (asked: "a wall that you can walk through
   * again, should be an opening").
   */
  private wallInto(x: number, z: number, y: number, only?: object): number {
    const P = this.plan;
    let most = -Infinity;
    for (const sh of P.shafts) {
      if (only && sh !== only) continue;
      if (sh.cavern) { const v = Math.max(0, Math.min(1, (y - sh.y0) / Math.max(1, sh.y1 - sh.y0))); most = Math.max(most, cavernWall(sh, Math.atan2(z - sh.z, x - sh.x), v) - Math.hypot(x - sh.x, z - sh.z)); }
      else most = Math.max(most, intoSpace({ ...P, shafts: [sh], halls: [] }, x, z, 0));
    }
    for (const h of P.halls) if (!only || h === only) most = Math.max(most, intoSpace({ ...P, shafts: [], halls: [h] }, x, z, 0));
    return most;
  }
  /** Whether a point is within the deeps' open space: a vault about the line, a shaft, a tall chamber. */
  spaceAt(x: number, y: number, z: number): boolean {
    const P = this.plan;
    for (const sh of P.shafts) if (y > sh.y0 - 0.2 && y < sh.y1 + 0.2 && (sh.square ? Math.max(...this.squareLocal(sh, x, z).map(Math.abs)) < sh.r : Math.hypot(x - sh.x, z - sh.z) < (sh.cavern ? cavernWall(sh, Math.atan2(z - sh.z, x - sh.x), (y - sh.y0) / Math.max(1, sh.y1 - sh.y0)) : sh.r))) return true;
    if (P.halls.some((h) => y > h.y0 - 0.2 && y < h.y1 + 0.2) && this.inSpace(x, z) > 0) for (const h of P.halls) if (y > h.y0 - 0.2 && y < h.y1 + 0.2 && intoSpace({ ...P, shafts: [], halls: [h] }, x, z, 0) > 0) return true;
    for (const k of this.near(x, z)) {
      const [dx, dz] = this.dirAt(k), [px, pz] = P.pts[k], along = (x - px) * dx + (z - pz) * dz;
      if (Math.abs(along) > 0.8) continue;
      const lat = -(x - px) * dz + (z - pz) * dx - P.shift[k];
      if (Math.abs(lat) < P.wide[k] && y > P.floor[k] - P.drop[k] - 0.3 && y < P.floor[k] + P.roof[k]) return true;
    }
    return false;
  }
  private squareLocal(sh: DeepsPlan['shafts'][number], x: number, z: number): [number, number] {
    const t = sh.square!.turn, c = Math.cos(t), s = Math.sin(t), dx = x - sh.x, dz = z - sh.z;
    return [dx * c + dz * s, -dx * s + dz * c];
  }

  // ------------------------------------------------------------------------------------------------------------------ building them

  /** The doorways into each shaft and tall chamber, where the line crosses into it from a passage and out again. */
  private findPortals() {
    const P = this.plan, spaces = [...P.shafts, ...P.halls];
    // (Where any line goes from in a space to out of it, or back: its first metre out, the doorway there. A great chasm is crossed by
    // more than one.)
    for (const sp of spaces) {
      const inside = (k: number) => this.wallInto(P.pts[k][0], P.pts[k][1], P.floor[k], sp) > 0;
      for (let k = 0; k + 1 < P.pts.length; k++) {
        if (!this.joined(k)) continue;
        const a = inside(k), b = inside(k + 1);
        if (a === b) continue;
        const o = a ? k + 1 : k;
        this.portals.push({ x: P.pts[o][0], z: P.pts[o][1], half: Math.max(1, P.wide[o] - 0.5), y0: P.floor[o] - 0.5, y1: P.floor[o] + Math.min(P.roof[o], 4.6) - 0.3 });
      }
    }
  }
  private inPortal(x: number, y: number, z: number): boolean { return this.portals.some((p) => y > p.y0 && y < p.y1 && Math.hypot(x - p.x, z - p.z) < p.half); }

  /** How much the rock stands out from a vault's line, `k` along and `j` of the way round. */
  private rough(k: number, j: number, big: number): number { return (0.25 + 0.06 * big) * (0.3 + 0.7 * valueNoise2(k * 0.4, j * 0.5, 17) * (0.6 + 0.4 * valueNoise2(k * 1.7, j * 1.9, 23))); }

  /**
   * How each metre is cut: the chambers that are caverns natural, the pillared halls vaulted, the rooms rooms, the stairs' passages hewn;
   * the passages between, each as the seed has it (most natural, some hewn, some vaulted), those to a door vaulted as the dungeon's
   * corridor is. Each metre's share of each eased over three metres either way along its line.
   */
  private cutsOf(): Float32Array[] {
    const P = this.plan, N0 = P.pts.length, raw = new Uint8Array(N0), R = new Rng(`deeps cut ${P.seed ?? N0}`);
    const of: Partial<Record<PieceKind, Cut>> = { hall: 'vaulted', landing: 'room', spiral: 'hewn', square: 'hewn', switchback: 'hewn', grand: 'vaulted', lift: 'hewn' };
    for (const q of P.pieces) {
      let cut: Cut = of[q.kind] ?? 'natural';
      if (q.kind === 'way') {
        const toDoor = this.doors.some((d) => Math.abs(d.s - q.s0) <= 1 || Math.abs(d.s - (q.s1 - 1)) <= 1), r = R.fork(`way ${q.s0}`).next();
        cut = toDoor ? 'vaulted' : r < 0.5 ? 'natural' : r < 0.8 ? 'hewn' : 'vaulted';
      }
      raw.fill(CUTS.indexOf(cut), q.s0, q.s1);
    }
    const out = CUTS.map(() => new Float32Array(N0));
    for (let k = 0; k < N0; k++) {
      let n = 0;
      for (let d = -3; d <= 3; d++) { const j = k + d; if (j < 0 || j >= N0 || this.lineOf[j] !== this.lineOf[k]) continue; out[raw[j]][k] += 1; n++; }
      for (const o of out) o[k] /= n;
    }
    return out;
  }
  /** How much broader a natural passage is to its left (`side` -1) or right (1) at a metre: its walls in and out as rock is, never in past where one walks. */
  private bulge(k: number, side: number): number {
    const w = this.cuts[0][k], s = side < 0 ? 41 : 47;
    return w * (0.32 * valueNoise2(k * 0.085, s * 0.13, s) + 0.14 * valueNoise2(k * 0.37, s * 0.29, s + 3));
  }
  /**
   * How far within the way a side way leaves a side way's metre lies (more than nothing, within its walls): its distance in from that
   * one's wall, across it about where it leaves. Nothing for the way through's own metres.
   */
  private inParent(k: number): number {
    const l = this.lines[this.lineOf[k]];
    if (l.from < 0) return 0;
    const at = k - l.s0 <= 24 ? l.from : l.to !== undefined && l.s1 - 1 - k <= 24 ? l.to : -1;
    if (at < 0) return 0;
    const P = this.plan, [x, z] = P.pts[k], line = this.lines[this.lineOf[at]];
    // (Leaving a tall chamber, a hall or a shaft: in it as far as its own wall has it, not as far as the breadth of its metres of the line
    // reaches, which is wider than it is where the line is near its wall: judged so, a side way had no vault of its own for as long as
    // that breadth reached, some metres outside the chamber, with no roof and no walls there.)
    if (this.wallInto(P.pts[at][0], P.pts[at][1], P.floor[at]) > 0) { const into = this.wallInto(x, z, P.floor[k]); return into > 0 ? Math.max(into, 0.31) : Math.min(0, into); }
    // (Within its wall as it bulges, a natural chamber's out by as much as half again its breadth, and the rock's roughness: judged by
    // its breadth alone, a side way's vault began out in the open chamber, short of its wall, and stood in it, a block of masonry walked
    // through (asked: "unfinished wall that player can walk through").)
    let most = -Infinity;
    for (let j = Math.max(line.s0, at - 10); j <= Math.min(line.s1 - 2, at + 10); j++) {
      if (!this.joined(j)) continue;
      const [ax, az] = P.pts[j], [bx, bz] = P.pts[j + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
      const px = ax + dx * t, pz = az + dz * t, L = Math.sqrt(L2), lat = ((x - px) * -dz + (z - pz) * dx) / L;
      most = Math.max(most, P.wide[j] * (1 + this.bulge(j, lat < 0 ? -1 : 1)) + 0.3 * this.cuts[0][j] - Math.hypot(x - px, z - pz));
    }
    return most;
  }
  /**
   * Where each side way goes out through the wall of the way it leaves: its first metre out of that one's breadth, which way it goes, how
   * far either side and how high; for that one's vault to be left open there (`holds`, about the metres `near` where it leaves).
   */
  private sideMouths(): { near(k: number): boolean; holds(x: number, y: number, z: number): boolean }[] {
    const P = this.plan;
    const ends: { at: number; k: number; out: 1 | -1 }[] = [];
    for (const l of this.lines.slice(1)) {
      let k = l.s0;
      while (k < l.s1 - 2 && this.inParent(k) > 0.3) k++;
      ends.push({ at: l.from, k, out: 1 });
      if (l.to === undefined) continue;
      k = l.s1 - 1;
      while (k > l.s0 + 1 && this.inParent(k) > 0.3) k--;
      ends.push({ at: l.to, k, out: -1 });
    }
    return ends.map(({ at, k, out }) => {
      const [ddx, ddz] = this.dirAt(k), dx = ddx * out, dz = ddz * out, [ox, oz] = P.pts[k], half = P.wide[k] - 0.15, y0 = P.floor[k] - 0.6, y1 = P.floor[k] + P.roof[k] - 0.15;
      // (The metres of the side way from where it leaves the one it comes out of to a few past its first metre out of its breadth, each as
      // far either side as the way is broad: the opening follows the way itself. The wall it goes through is further out than the
      // breadth the line is judged by where the rock bulges out or the chamber is broad, and a way leaving at a slant is long in that
      // wall: an opening a few metres either side of its first metre out left stone across the way a few metres before it, which had to
      // be walked "through".)
      const l = this.lines[this.lineOf[k]], run: number[] = [];
      const parent = this.lines[this.lineOf[at]];
      for (let j = out > 0 ? l.s0 : k - 3; j <= (out > 0 ? k + 3 : l.s1 - 2); j++) {
        if (j < l.s0 || j + 1 >= l.s1) continue;
        // (Not where it is still in the middle of the way it leaves, whose roof is not to be opened over it.)
        let clear = true;
        for (let q = Math.max(parent.s0, at - 30); q <= Math.min(parent.s1 - 1, at + 30) && clear; q++) if (Math.hypot(P.pts[j][0] - P.pts[q][0], P.pts[j][1] - P.pts[q][1]) < 0.7 * P.wide[q]) clear = false;
        if (clear) run.push(j);
      }
      return {
        near: (j: number) => Math.abs(j - at) <= 30 && this.lineOf[j] === this.lineOf[at],
        holds: (x: number, y: number, z: number) => {
          const along = (x - ox) * dx + (z - oz) * dz, lat = -(x - ox) * dz + (z - oz) * dx;
          if (along > -3 && along < 2.5 && Math.abs(lat) < half && y > y0 && y < y1) return true;
          for (const j of (globalThis as { __noTube?: boolean }).__noTube ? [] : run) {
            const [ax, az] = P.pts[j], [bx, bz] = P.pts[j + 1], ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2));
            if (Math.hypot(x - (ax + ex * t), z - (az + ez * t)) < P.wide[j] - 0.15 && y > P.floor[j] - 0.6 && y < P.floor[j] + P.roof[j] - 0.15) return true;
          }
          return false;
        },
      };
    });
  }
  /**
   * The vaults about the line, a ring of rock at each metre (out of the shafts and the tall chambers, which are their own): its cross-
   * section arched, as wide and high as the line has it there and its middle where it is, its foot as deep as the land falls away; and
   * the floor across it, where nothing falls away and no stair is laid (`layDecks`).
   */
  private layVaults(rock: Shape, floors: Shape, backs: Shape) {
    const P = this.plan, N0 = P.pts.length, ring: number[] = new Array(N0).fill(-1), outer: number[] = new Array(N0).fill(-1), axis: [number, number, number][] = new Array(N0);
    const mouths = this.sideMouths();
    for (let k = 0; k < N0; k++) {
      if (P.open[k]) continue;
      // (A side way's first metres, within the breadth of the way it leaves: no vault of its own there, that one's is about it; and its
      // floor only from a metre within that one's wall, a hair lower, so the two floors meet with no gap.)
      const inParent = this.inParent(k);
      if (inParent > 0.3) {
        // (Its floor laid all the way in, not only the last metre or so: the way's own floor ends at its wall, and where the rock bulges
        // out or the chamber is broad the wall is further out than the breadth `inParent` judges by, so that nothing lay between them.)
        {
          const [dx, dz] = this.dirAt(k), lx = -dz, lz = dx, [px, pz] = P.pts[k], W = P.wide[k], first = floors.count;
          floors.floor = P.floor[k];
          // (As many points across as the vault's own floor rows, so that the next joins on to it.)
          for (let i = 0; i <= 8; i++) { const lat = -W + (2 * W * i) / 8; floors.point(px + lx * lat, P.floor[k] - 0.015, pz + lz * lat, 0, 1, 0, lat / 3, k / 3); }
          if ((floors as N).lastK === k - 1 && this.joined(k - 1)) { const prev = (floors as N).lastRow as number; for (let i = 0; i < 8; i++) quad(floors, prev + i, prev + i + 1, first + i, first + i + 1, 0, 1, 0); }
          (floors as N).lastRow = first; (floors as N).lastK = k;
        }
        continue;
      }
      // (Into a shaft or a tall chamber the passage's vault goes on a metre and a half past its wall, through the doorway cut a little
      // smaller than it, so that no gap shows between them; further in, only its floor, out to where a stair or a ramp takes over.)
      const into = this.wallInto(P.pts[k][0], P.pts[k][1], P.floor[k]);
      const [dx, dz] = this.dirAt(k), lx = -dz, lz = dx, [px, pz] = P.pts[k], cx = px + lx * P.shift[k], cz = pz + lz * P.shift[k];
      if (into > 1.5) {
        if (STEPPED.has(this.kindAt[k])) continue;
        floors.floor = P.floor[k];
        const W = P.walk[k] + 0.6, first = floors.count;
        for (let i = 0; i <= 4; i++) { const lat = -W + (2 * W * i) / 4; floors.point(px + lx * lat, P.floor[k], pz + lz * lat, 0, 1, 0, lat / 3, k / 3); }
        if ((floors as N).lastInK === k - 1 && this.joined(k - 1)) { const prev = (floors as N).lastIn as number; for (let i = 0; i < 4; i++) quad(floors, prev + i, prev + i + 1, first + i, first + i + 1, 0, 1, 0); }
        (floors as N).lastIn = first; (floors as N).lastInK = k;
        continue;
      }
      const base = P.floor[k] - P.drop[k], H = P.roof[k] + P.drop[k], W = P.wide[k], big = Math.min(6, W / 3), share = this.cuts.map((c) => c[k]);
      // (Its walls as each cut it is a share of has them, the natural's bulging in and out; rough as rock is, the less so the more it is
      // dressed stone; the stone itself rock or masonry by as much.)
      const WL = W * (1 + this.bulge(k, -1)), WR = W * (1 + this.bulge(k, 1)), smooth = share[0] + 0.25 * (1 - share[0]);
      rock.floor = P.floor[k];
      rock.mixed = 0.35 * share[1] + share[2] + share[3];
      ring[k] = rock.count;
      axis[k] = [cx, base + H * 0.35, cz];
      // (And a second ring of points behind it, `WALL_DEPTH` further out, for the wall's depth: see `WALL_DEPTH`.)
      const outs: number[][] = [];
      // (Where the wall's foot is, to either side: the floor reaches it. The wall stands out from its line by the rock's roughness, and the
      // floor ended at the line, a slit of that breadth between them.)
      let footL = WL, footR = WR;
      // (Its paint laid round it by the distance round it, as it is along it, `k / 2.5`: by the count of its points, a wall's paint was
      // drawn out up it, and a room's tall walls were striped.)
      let round = 0, wasX = 0, wasY = 0, wasZ = 0;
      for (let j = 0; j <= RING; j++) {
        let lat = 0, up = 0;
        CUTS.forEach((c, i) => { if (share[i] <= 0) return; const [a, b] = outlineAt(c, j / RING); lat += share[i] * a; up += share[i] * b; });
        lat *= lat < 0 ? WL : WR;
        const h = H * up, r = this.rough(k, j, big) * smooth * (1 + 0.6 * share[0]);
        const ox = lat / Math.max(W, 1e-3), oy = (up - 0.35) * 0.8, ol = Math.hypot(ox, oy) || 1;
        const X = cx + lx * (lat + (ox / ol) * r), Y = base + h + (oy / ol) * r, Z = cz + lz * (lat + (ox / ol) * r);
        if (j > 0) round += Math.hypot(X - wasX, Y - wasY, Z - wasZ);
        wasX = X; wasY = Y; wasZ = Z;
        rock.point(X, Y, Z, 0, 0, 0, round / 2.5, k / 2.5);
        if (j === 0) footL = Math.max(WL, Math.abs(lat + (ox / ol) * r));
        if (j === RING) footR = Math.max(WR, Math.abs(lat + (ox / ol) * r));
        const rr = r + WALL_DEPTH;
        outs.push([cx + lx * (lat + (ox / ol) * rr), base + h + (oy / ol) * rr, cz + lz * (lat + (ox / ol) * rr), round / 2.5, k / 2.5]);
      }
      // (The layer behind in the rock within the wall, and after it the face's own points again there, for what closes the gap.)
      if (!(globalThis as { __noDepth?: boolean }).__noDepth) {
        backs.floor = P.floor[k];
        outer[k] = backs.count;
        for (const o of outs) backs.point(o[0], o[1], o[2], 0, 0, 0, o[3], o[4]);
        for (let j = 0; j <= RING; j++) { const q = ring[k] + j; backs.point(rock.pos[q * 3], rock.pos[q * 3 + 1], rock.pos[q * 3 + 2], 0, 0, 0, rock.uv[q * 2], rock.uv[q * 2 + 1]); }
      }
      // The floor across it, where it is not a bridge's or a ledge's over a drop, nor a stair's.
      if (P.drop[k] < 0.5 && !STEPPED.has(this.kindAt[k])) {
        floors.floor = P.floor[k];
        // (Rock where it is natural, uneven toward its walls, flagstones and tiles where it is dressed; out to its walls as they bulge.)
        floors.mixed = 0.45 * share[1] + share[2] + share[3];
        const across = 8, first = floors.count, rough = 0.03 + 0.16 * share[0];
        for (let i = 0; i <= across; i++) {
          const u = -1 + (2 * i) / across, lat = u * (u < 0 ? footL : footR), edge = Math.max(0, Math.abs(u) - 0.55) / 0.45;
          floors.point(cx + lx * lat, P.floor[k] + rough * (valueNoise2(lat * 0.7, k * 0.7, 3) - 0.3) * (0.4 + edge) + share[0] * 0.25 * edge * edge, cz + lz * lat, 0, 1, 0, lat / 3, k / 3);
        }
        if (k > 0 && (floors as N).lastRow !== undefined && (floors as N).lastK === k - 1 && this.joined(k - 1)) {
          const prev = (floors as N).lastRow as number;
          for (let i = 0; i < across; i++) { const a = prev + i, b = a + 1, c = first + i, d = c + 1; quad(floors, a, b, c, d, 0, 1, 0); }
        }
        (floors as N).lastRow = first; (floors as N).lastK = k;
      } else if (P.drop[k] >= 0.5) {
        // (The floor far below, rough, under a bridge or a ledge.)
        floors.floor = base;
        const across = 6, first = floors.count;
        for (let i = 0; i <= across; i++) { const lat = -W + (2 * W * i) / across; floors.point(cx + lx * lat, base + 0.6 * valueNoise2(lat * 0.5, k * 0.5, 5), cz + lz * lat, 0, 1, 0, lat / 3, k / 3); }
        if ((floors as N).lastDeepK === k - 1 && this.joined(k - 1)) { const prev = (floors as N).lastDeep as number; for (let i = 0; i < across; i++) { const a = prev + i, b = a + 1, c = first + i, d = c + 1; quad(floors, a, b, c, d, 0, 1, 0); } }
        (floors as N).lastDeep = first; (floors as N).lastDeepK = k;
      }
    }
    for (let k = 1; k < N0; k++) if (ring[k] >= 0 && ring[k - 1] >= 0 && this.joined(k - 1)) for (let j = 0; j < RING; j++) {
      const a = ring[k - 1] + j, b = a + 1, c = ring[k] + j, d = c + 1, [mx, my, mz] = mid(rock, a, d), [ox, oy, oz] = axis[k];
      // (Not where a side way goes out through this one's wall: its doorway.)
      if (mouths.some((m) => m.near(k) && m.holds(mx, my, mz))) continue;
      quad(rock, a, b, c, d, ox - mx, oy - my, oz - mz);
      // (The same cut for the layer behind: a doorway is through both.)
      if (outer[k - 1] >= 0 && outer[k] >= 0) quad(backs, outer[k - 1] + j, outer[k - 1] + j + 1, outer[k] + j, outer[k] + j + 1, ox - mx, oy - my, oz - mz);
    }
    // (The gap between the face and the layer behind closed: along both feet of the wall from one metre to the next, and across all of it
    // where the vault begins or ends, at a chamber's wall, a shaft's, a stair's foot or a way's walled-up end.)
    const own = (k: number, j: number) => outer[k] + RING + 1 + j;
    for (let k = 0; k < N0; k++) {
      if (outer[k] < 0) continue;
      const on = k > 0 && outer[k - 1] >= 0 && this.joined(k - 1), next = k + 1 < N0 && outer[k + 1] >= 0 && this.joined(k);
      const [ox, oy, oz] = axis[k];
      if (on) for (const j of [0, RING]) quad(backs, own(k - 1, j), outer[k - 1] + j, own(k, j), outer[k] + j, 0, 1, 0);
      if (!on || !next) for (let j = 0; j < RING; j++) quad(backs, own(k, j), own(k, j + 1), outer[k] + j, outer[k] + j + 1, ox - backs.pos[own(k, j) * 3], oy - backs.pos[own(k, j) * 3 + 1], oz - backs.pos[own(k, j) * 3 + 2]);
    }
    // (Each side way's far end walled up: a wall across its last metre, from its middle out to its vault.)
    for (const l of this.lines.slice(1)) {
      const k = l.s1 - 1;
      if (ring[k] < 0 || l.to !== undefined || this.doors.some((o) => o.s === k)) continue;
      const [dx, dz] = this.dirAt(k), [cx, cy, cz] = axis[k], lx = -dz, lz = dx, c = rock.count;
      rock.floor = P.floor[k];
      // (Its paint laid flat across it, across and up, from points of its own where it meets the vault. Drawn from the vault's own points,
      // every one of them the same distance along it, the paint was one row of the picture drawn out across the whole wall: streaks out
      // from its middle, and, where that row was the mortar between stones, a wall all dark, that looked like a hole.)
      rock.mixed = rock.mix[ring[k] + (RING >> 1)];
      rock.point(cx, cy, cz, -dx, 0, -dz, 0, cy / 2.5);
      for (let j = 0; j <= RING; j++) {
        const q = ring[k] + j, x = rock.pos[q * 3], y = rock.pos[q * 3 + 1], z = rock.pos[q * 3 + 2];
        rock.mixed = rock.mix[q];
        rock.point(x, y, z, -dx, 0, -dz, ((x - cx) * lx + (z - cz) * lz) / 2.5, y / 2.5);
      }
      for (let j = 0; j < RING; j++) face(rock, c, c + 1 + j, c + 2 + j, -dx, 0, -dz);
    }
    rock.smoothNormals();
    floors.smoothNormals();
  }

  /**
   * What is walked on where it is not the vault's own floor: a stair's treads and risers (three to the metre), a bridge, a ledge, a ramp,
   * each a slab with its underside and edges, and a parapet along an edge with nothing beyond it.
   */
  private layDecks(floors: Shape, walls: Shape) {
    const P = this.plan, N0 = P.pts.length, lifted = new Set<number>();
    // (Stairs and bridges are dressed stone.)
    floors.mixed = 1; walls.mixed = 1;
    for (const l of P.lifts) { lifted.add(l.top); lifted.add(l.foot); }
    const at = (t: number): { x: number; z: number; y: number; lx: number; lz: number; k: number } => {
      const k = Math.max(0, Math.min(N0 - 2, Math.floor(t))), f = t - k, [ax, az] = P.pts[k], [bx, bz] = P.pts[k + 1], [dx, dz] = this.dirAt(k);
      return { x: ax + (bx - ax) * f, z: az + (bz - az) * f, y: P.floor[k] + (P.floor[k + 1] - P.floor[k]) * f, lx: -dz, lz: dx, k };
    };
    const slab = (s: Shape, a: Vector3, b: Vector3, c: Vector3, d: Vector3, n: Vector3) => { const i = s.count; for (const p of [a, b, c, d]) s.point(p.x, p.y, p.z, n.x, n.y, n.z, p.x / 2.5 + p.y / 5, p.z / 2.5); quad(s, i, i + 1, i + 2, i + 3, n.x, n.y, n.z); };
    for (let k = 0; k < N0 - 1; k++) {
      // (A bridge, a ledge or a stair begins a metre early, in the last metre of the vault's own floor: that floor stops at its last row and the deck
      // had begun only at the next, so that a metre of nothing lay between them, a gap seen on an iPad crossing into the Chasm.)
      const stepped = STEPPED.has(this.kindAt[k]) || STEPPED.has(this.kindAt[k + 1]), over = P.drop[k] >= 0.5 || P.drop[k + 1] >= 0.5, open = P.open[k] || P.open[k + 1];
      if (!this.joined(k) || lifted.has(k) || lifted.has(k + 1) || (!stepped && !over && !open)) continue;
      const W = stepped && !open ? P.wide[k] : P.walk[k] + 0.3, side = Math.sign(P.shift[k]);
      // (Across a vast cavern, a causeway of the rock left standing: rock, no parapet, and deep under it.)
      const natural = this.kindAt[k] === 'cavern' || this.kindAt[k + 1] === 'cavern';
      floors.mixed = walls.mixed = natural ? 0 : 1;
      // (A ledge reaches from the wall it runs along to its open edge; a bridge and a stair in a shaft, as far either side as is walked.)
      const lo = over && side ? (side > 0 ? -(P.wide[k] - Math.abs(P.shift[k])) - 0.3 : -W) : -W, hi = over && side ? (side > 0 ? W : P.wide[k] - Math.abs(P.shift[k]) + 0.3) : W;
      const parts = stepped ? 3 : 1;
      for (let p = 0; p < parts; p++) {
        const A = at(k + p / parts), B = at(k + (p + 1) / parts), y = stepped ? Math.round(A.y / 0.18) * 0.18 : A.y, yB = stepped ? y : B.y;
        // (The floor each stands over, for the view from above to cut away over it: the walls' too, the sides, underside and parapet of a
        // bridge and a stair's risers, which had been laid over a floor of nothing and were cut away from above wherever the deeps were,
        // the deck alone left, a paper-thin strip (asked: "the bridge doesn't seem to have the thickness it should have? just 2d paper
        // thin like surface?").)
        floors.floor = walls.floor = P.floor[k];
        const v = (o: typeof A, lat: number, yy: number) => new Vector3(o.x + o.lx * lat, yy, o.z + o.lz * lat);
        slab(floors, v(A, lo, y), v(A, hi, y), v(B, lo, yB), v(B, hi, yB), UP);
        // The riser down to the next tread, and the slab's underside and its open edges, where there is a drop or open space under it.
        if (stepped) { const n = at(k + (p + 1) / parts), ny = Math.round(n.y / 0.18) * 0.18; if (Math.abs(ny - y) > 0.01) slab(walls, v(B, lo, y), v(B, hi, y), v(B, lo, ny), v(B, hi, ny), new Vector3(B.x - A.x, 0, B.z - A.z).normalize().negate()); }
        if (over || open) {
          // (Solid under it, as stone is: a flight of a stair a sloping mass a metre and a half deep under its treads, its underside
          // smooth and its sides closed from each tread's edge down to it; a bridge or a ledge a slab over a metre thick. Asked: "the
          // stairs have transparent sides, they should have some 3 dimensionality for immersiveness / slab depth".)
          const deep = stepped ? 1.5 : natural ? 2.6 : 1.1, sa = A.y - deep, sb = B.y - deep;
          slab(walls, v(A, lo, sa), v(B, lo, sb), v(A, hi, sa), v(B, hi, sb), UP.clone().negate());
          for (const e of [lo, hi]) {
            // (A parapet on an edge with nothing beyond it: not against a wall.)
            const againstWall = (over && side && ((side > 0 && e === lo) || (side < 0 && e === hi))) || (open && this.edgeAgainstWall(A, e));
            const out = new Vector3(A.lx, 0, A.lz).multiplyScalar(Math.sign(e));
            slab(walls, v(A, e, sa), v(B, e, sb), v(A, e, y), v(B, e, yB), out);
            if (!againstWall && !natural) { const w = e - Math.sign(e) * 0.25; slab(walls, v(A, w, y), v(B, w, yB), v(A, w, y + 0.45), v(B, w, yB + 0.45), out.clone().negate()); slab(walls, v(A, e, y), v(B, e, yB), v(A, e, y + 0.45), v(B, e, yB + 0.45), out); slab(walls, v(A, w, y + 0.45), v(A, e, y + 0.45), v(B, w, yB + 0.45), v(B, e, yB + 0.45), UP); }
          }
        }
      }
    }
  }
  /** Whether a deck's edge at `lat` across from `o` stands against a shaft's or a chamber's wall (the outer edge of a stair round it). */
  private edgeAgainstWall(o: { x: number; z: number; lx: number; lz: number }, lat: number): boolean {
    const x = o.x + o.lx * (lat + Math.sign(lat) * 1.2), z = o.z + o.lz * (lat + Math.sign(lat) * 1.2);
    return this.inSpace(x, z, 0) < 0.4;
  }

  /** The shafts (round or square) and the tall chambers: their walls rough, a doorway wherever the line comes in or goes out; floor and roof. */
  private laySpaces(rock: Shape, floors: Shape, backs: Shape) {
    const P = this.plan;
    const wall = (pt: (u: number, v: number) => Vector3, nu: number, nv: number, inward: (x: number, z: number) => [number, number], floorOf: (y: number) => number) => {
      const first = rock.count;
      // (Its paint laid round it by the distance round it, as it is up it: by the count of its columns, a broad hall's was drawn out round it.)
      const around = [0];
      for (let i = 1; i <= nu; i++) { const p0 = pt((i - 1) / nu, 0), p1 = pt(i / nu, 0); around.push(around[i - 1] + Math.hypot(p1.x - p0.x, p1.z - p0.z)); }
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = pt(i / nu, j / nv); rock.floor = floorOf(p.y); rock.point(p.x, p.y, p.z, 0, 0, 0, around[i] / 2.5, p.y / 2.5); }
      // (A second layer behind it, `WALL_DEPTH` out from the first, away from the middle of the chamber: in the rock within the wall,
      // `backs`, with the face's own top and foot again there, for what closes the gap between the two along them.)
      const behind = backs.count, at = (j: number, i: number) => j * (nu + 1) + i;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const p = pt(i / nu, j / nv), [wx, wz] = inward(p.x, p.z), l = Math.hypot(wx, wz) || 1;
        backs.floor = floorOf(p.y); backs.point(p.x - (wx / l) * WALL_DEPTH, p.y, p.z - (wz / l) * WALL_DEPTH, 0, 0, 0, around[i] / 2.5, p.y / 2.5);
      }
      const edges = backs.count;
      for (const j of [0, nv]) for (let i = 0; i <= nu; i++) { const q = first + at(j, i); backs.floor = rock.ground[q]; backs.point(rock.pos[q * 3], rock.pos[q * 3 + 1], rock.pos[q * 3 + 2], 0, 0, 0, rock.uv[q * 2], rock.uv[q * 2 + 1]); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = at(j, i), b = a + 1, c = a + nu + 1, d = c + 1, [mx, my, mz] = mid(rock, first + a, first + d);
        if (this.inPortal(mx, my, mz)) continue;
        const [wx, wz] = inward(mx, mz);
        quad(rock, first + a, first + b, first + c, first + d, wx, 0, wz);
        quad(backs, behind + a, behind + b, behind + c, behind + d, wx, 0, wz);
      }
      for (const [e, j] of [[0, 0], [1, nv]] as const) for (let i = 0; i < nu; i++) {
        const f = edges + e * (nu + 1) + i;
        quad(backs, f, f + 1, behind + at(j, i), behind + at(j, i + 1), 0, j ? 1 : -1, 0);
      }
    };
    const cap = (cx: number, cz: number, edge: (u: number) => [number, number], y: number, up: boolean) => {
      floors.floor = y;
      const c = floors.count, n = 40;
      floors.point(cx, y, cz, 0, up ? 1 : -1, 0, cx / 3, cz / 3);
      for (let i = 0; i <= n; i++) { const [x, z] = edge(i / n); floors.point(x, y + (up ? 0.1 : 0) * valueNoise2(x, z, 9), z, 0, up ? 1 : -1, 0, x / 3, z / 3); }
      for (let i = 0; i < n; i++) face(floors, c, c + 1 + i, c + 2 + i, 0, up ? 1 : -1, 0);
    };
    for (const sh of P.shafts) {
      const nv = Math.max(2, Math.round((sh.y1 - sh.y0) / 1.5)), floorOf = (y: number) => y - 1.6;
      // (A stair tower built, of masonry; a round shaft, a chasm, rock.)
      rock.mixed = sh.square ? 1 : 0; floors.mixed = sh.square ? 1 : 0;
      if (sh.square) {
        const t = sh.square.turn, c = Math.cos(t), s = Math.sin(t), r = sh.r, corner = (u: number): [number, number] => {
          const side = Math.min(3, Math.floor(u * 4)), f = u * 4 - side, loc: [number, number] = [[-r + 2 * r * f, -r], [r, -r + 2 * r * f], [r - 2 * r * f, r], [-r, r - 2 * r * f]][side] as [number, number];
          return [sh.x + loc[0] * c - loc[1] * s, sh.z + loc[0] * s + loc[1] * c];
        };
        wall((u, v) => { const [x, z] = corner(u), y = sh.y0 + (sh.y1 - sh.y0) * v, n = 0.12 * valueNoise2(u * 40, v * 9, 4); return new Vector3(x + n, y, z + n); }, 48, nv, (x, z) => [sh.x - x, sh.z - z], floorOf);
        cap(sh.x, sh.z, corner, sh.y0, true); cap(sh.x, sh.z, corner, sh.y1, false);
      } else if (sh.cavern) {
        // A vast cavern: its wall bulging out and in round it and drawn in toward its roof (`cavernWall`), cut away from above over the
        // causeway as a passage's is, so that it is looked down into; its floor not flat but rising toward the wall, lumpy, a pool sunk
        // in it (`cavernGround`).
        const by = P.floor[sh.s0], at = (a: number, v: number) => cavernWall(sh, a, v);
        wall((u, v) => { const a = u * 2 * Math.PI, rr = at(a, v), y = sh.y0 + (sh.y1 - sh.y0) * v; return new Vector3(sh.x + Math.cos(a) * rr, y, sh.z + Math.sin(a) * rr); }, 72, nv, (x, z) => [sh.x - x, sh.z - z], (y) => Math.min(y - 1.6, by));
        const NR = 14, NA = 72, first = floors.count;
        for (let i = 0; i <= NR; i++) for (let j = 0; j <= NA; j++) {
          const a = (j / NA) * 2 * Math.PI, f = i / NR, rr = at(a, 0) * f, x = sh.x + Math.cos(a) * rr, z = sh.z + Math.sin(a) * rr, y = cavernGround(sh, x, z, f);
          floors.floor = y; floors.point(x, y, z, 0, 1, 0, x / 3, z / 3);
        }
        for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) { const a = first + i * (NA + 1) + j; quad(floors, a, a + 1, a + NA + 1, a + NA + 2, 0, 1, 0); }
        cap(sh.x, sh.z, (u) => { const a = u * 2 * Math.PI, rr = at(a, 1); return [sh.x + Math.cos(a) * rr, sh.z + Math.sin(a) * rr]; }, sh.y1, false);
      } else {
        const ring = (u: number): [number, number] => { const a = u * 2 * Math.PI; return [sh.x + Math.cos(a) * sh.r, sh.z + Math.sin(a) * sh.r]; };
        wall((u, v) => { const a = u * 2 * Math.PI, rr = sh.r + 0.5 * valueNoise2(u * 18, v * 6, 11), y = sh.y0 + (sh.y1 - sh.y0) * v; return new Vector3(sh.x + Math.cos(a) * rr, y, sh.z + Math.sin(a) * rr); }, 56, nv, (x, z) => [sh.x - x, sh.z - z], floorOf);
        cap(sh.x, sh.z, ring, sh.y0, true); cap(sh.x, sh.z, ring, sh.y1, false);
      }
    }
    rock.mixed = 0; floors.mixed = 0;
    for (const h of P.halls) {
      const [[x0, z0], [x1, z1]] = h.axis, L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L, lx = -dz, lz = dx, nv = Math.max(2, Math.round((h.y1 - h.y0) / 1.5));
      // (Round about its axis, a stadium's shape: two straight sides and a half-round at each end.)
      const edge = (u: number): [number, number] => {
        const per = 2 * L + 2 * Math.PI * h.wide, d = u * per;
        if (d < L) return [x0 + dx * d + lx * h.wide, z0 + dz * d + lz * h.wide];
        if (d < L + Math.PI * h.wide) { const a = (d - L) / h.wide; return [x1 + (lx * Math.cos(a) + dx * Math.sin(a)) * h.wide, z1 + (lz * Math.cos(a) + dz * Math.sin(a)) * h.wide]; }
        if (d < 2 * L + Math.PI * h.wide) { const e = d - L - Math.PI * h.wide; return [x1 - dx * e - lx * h.wide, z1 - dz * e - lz * h.wide]; }
        const a = (d - 2 * L - Math.PI * h.wide) / h.wide; return [x0 + (-lx * Math.cos(a) - dx * Math.sin(a)) * h.wide, z0 + (-lz * Math.cos(a) - dz * Math.sin(a)) * h.wide];
      };
      // (Inward: toward the nearest point of its axis.)
      const toAxis = (x: number, z: number): [number, number] => { const t = Math.max(0, Math.min(L, (x - x0) * dx + (z - z0) * dz)); return [x0 + dx * t - x, z0 + dz * t - z]; };
      wall((u, v) => { const [x, z] = edge(u), y = h.y0 + (h.y1 - h.y0) * v, n = 0.6 * valueNoise2(u * 30, v * 7, 13); return new Vector3(x + lx * n * 0.3, y, z + lz * n * 0.3); }, 72, nv, toAxis, (y) => y - 1.6);
      cap((x0 + x1) / 2, (z0 + z1) / 2, edge, h.y0, true); cap((x0 + x1) / 2, (z0 + z1) / 2, edge, h.y1, false);
    }
    rock.smoothNormals();
  }

  /** The pillars, dressed stone from floor to roof, a broader foot and head; the stone fallen, rough. */
  private layPosts(walls: Shape, rock: Shape) {
    for (const p of this.plan.posts) {
      if (p.kind === 'pillar') {
        const s = walls, first = s.count, n = 12, rows = [[p.y0, p.r * 1.3], [p.y0 + 0.5, p.r * 1.3], [p.y0 + 0.7, p.r], [p.y1 - 1.2, p.r], [p.y1 - 0.8, p.r * 1.35], [p.y1, p.r * 1.35]];
        s.floor = p.y0;
        for (const [y, r] of rows) for (let i = 0; i <= n; i++) { const a = (i / n) * 2 * Math.PI; s.point(p.x + Math.cos(a) * r, y, p.z + Math.sin(a) * r, Math.cos(a), 0, Math.sin(a), i / n * 4, y / 2.5); }
        for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const a = first + j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; s.tri(a, c, b); s.tri(b, c, d); }
      } else {
        const g = new IcosahedronGeometry(1, 1), pos = g.getAttribute('position'), first = rock.count, h = p.y1 - p.y0;
        rock.floor = p.y0;
        for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), f = 0.75 + 0.5 * valueNoise2(x * 2 + p.x, z * 2 + y + p.z, 31); rock.point(p.x + x * p.r * f, p.y0 + (y + 1) * 0.5 * h * f, p.z + z * p.r * f, 0, 0, 0, x + y, z + y); }
        // (Its triangles a point each, three by three: the shape is laid without an index.)
        for (let i = 0; i + 2 < pos.count; i += 3) face(rock, first + i, first + i + 1, first + i + 2, pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2), pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2), pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2));
        g.dispose();
      }
    }
    walls.smoothNormals();
  }

  /** The pools: still water, dark, a little of the torchlight in it. */
  private layPools() {
    for (const q of [...this.plan.pools, ...this.morePools]) {
      const g = new BufferGeometry(), n = 32, pos = [q.x, q.y, q.z], idx: number[] = [];
      for (let i = 0; i <= n; i++) { const a = (i / n) * 2 * Math.PI, ex = Math.cos(a) * q.rx, ez = Math.sin(a) * q.rz; pos.push(q.x + ex * Math.cos(q.turn) - ez * Math.sin(q.turn), q.y, q.z + ex * Math.sin(q.turn) + ez * Math.cos(q.turn)); }
      for (let i = 1; i <= n; i++) idx.push(0, i + 1, i);
      g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.computeVertexNormals();
      const water = new CaveMaterial({ color: 0x0a161e, roughness: 0.08, metalness: 0.4 });
      water.lightsNode = lights([this.shared.lantern, this.shared.fire]);
      // (A vast cavern's pool glowing of itself, slowly brighter and dimmer.)
      water.emissiveNode = q.glow ? vec3(...q.glow).mul(sin(time.mul(0.4)).mul(0.15).add(1)) : vec3(0.03, 0.05, 0.07);
      this.group.add(new Mesh(g, water));
    }
  }

  // ------------------------------------------------------------------------------------------------------- dressed (asked: "way more immersive and atmospheric")

  /**
   * What is strewn about the deeps and stands in them, as the seed has it: rubble at the foot of natural walls, and now and then a pebble
   * in the way; stalagmites in the grottos, the clefts and the fallen halls, and here and there in a natural passage; water lying in the
   * hollows; crystals in the grottos and on a great chasm's wall, lighting the stone about them cold; old timber props, posts and a beam,
   * along some hewn passages. Placed here, before the light is worked into the stone, which the crystals add to.
   */
  private planDressing() {
    const P = this.plan, R = new Rng(`deeps dress ${P.seed ?? P.pts.length}`), hue = R.pick([new Color(0.3, 0.85, 1), new Color(0.7, 0.45, 1), new Color(0.4, 1, 0.65)]);
    const put = (kind: (typeof this.dressing)[number]['kind'], at: Vector3, floor: number, rot: Euler, scale: Vector3, tint?: Color) =>
      this.dressing.push({ kind, m: new Matrix4().compose(at, new Quaternion().setFromEuler(rot), scale), at: at.clone(), floor, tint });
    const crystal = (at: Vector3, floor: number, out: Vector3, r: Rng) => {
      const n = r.int(3, 6), up = out.clone().multiplyScalar(0.55).add(new Vector3(0, 1, 0)).normalize();
      for (let i = 0; i < n; i++) {
        const tilt = new Vector3(r.range(-0.5, 0.5), 0, r.range(-0.5, 0.5)).add(up).normalize(), q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), tilt), h = r.range(0.5, 1.5);
        const p = at.clone().add(new Vector3(r.range(-0.25, 0.25), 0, r.range(-0.25, 0.25)));
        this.dressing.push({ kind: 'crystal', m: new Matrix4().compose(p, q, new Vector3(r.range(0.1, 0.22), h, r.range(0.1, 0.22))), at: p, floor, tint: hue });
      }
      this.glows.push({ at: at.clone().add(new Vector3(0, 0.5, 0)).addScaledVector(out, 0.4), color: hue, power: 0.9, reach: 7 });
    };
    /**
     * Mushrooms of the deep, glowing (asked: a place of wonder): a cluster of one to three, the first the tallest, each a pale stalk, a
     * dark cap and gills under it that shine in `hue`, lighting the stone about them as the crystals do. Kept under the height the
     * view from above cuts the stone at (`CUT`), and their caps off the way where they are low enough to be walked into. `small`: a
     * clump of little ones at a wall's foot.
     */
    const shrooms = (base: Vector3, floor: number, hue: Color, r: Rng, away: number, small = false, giant = 0) => {
      const n = r.int(1, small ? 4 : 3);
      for (let i = 0; i < n; i++) {
        const spread = giant ? 1.8 : 0.45, p = base.clone().add(new Vector3(r.range(-spread, spread) * (i ? 1 : 0), 0, r.range(-spread, spread) * (i ? 1 : 0)));
        let h = small ? r.range(0.1, 0.32) : giant ? r.range(2.4, giant) * (i ? r.range(0.45, 0.8) : 1) : r.range(1.1, 2.6) * (i ? r.range(0.45, 0.8) : 1);
        let capR = small ? h * r.range(0.6, 0.9) : giant ? Math.min(3.2, h * r.range(0.38, 0.52)) : Math.min(1.5, h * r.range(0.35, 0.55) + 0.1);
        const capH = capR * r.range(0.35, 0.55);
        // (Under the height the view from above cuts at; a vast cavern's, under the causeway over them.)
        if (!giant) h = Math.min(h, 2.85 - capH);
        // (A cap low enough to walk into kept off the way.)
        if (!small && !giant && h - capH < 2.1) capR = Math.min(capR, Math.max(0.25, away + 0.15));
        const q = new Quaternion().setFromEuler(new Euler(r.range(-0.12, 0.12), r.range(0, 6), r.range(-0.12, 0.12))), stalk = small ? h * 0.18 : r.range(0.06, 0.1) * h + 0.05;
        this.dressing.push({ kind: 'stalk', m: new Matrix4().compose(p, q, new Vector3(stalk, h, stalk)), at: p, floor, tint: hue });
        const top = p.clone().add(new Vector3(0, h - capH * 0.15, 0).applyQuaternion(q));
        this.dressing.push({ kind: 'cap', m: new Matrix4().compose(top, q, new Vector3(capR, capH, capR)), at: top, floor, tint: hue });
        this.dressing.push({ kind: 'gill', m: new Matrix4().compose(top.clone().add(new Vector3(0, -0.01, 0)), q, new Vector3(capR * 0.95, 1, capR * 0.95)), at: top, floor, tint: hue });
        if (i === 0) this.glows.push(small ? { at: top.clone(), color: hue, power: 0.35, reach: 2.6, fall: 0.8 } : giant ? { at: top.clone().add(new Vector3(0, -capH * 0.6, 0)), color: hue, power: 0.4 + 0.08 * h, reach: 5 + 1.5 * h, fall: 1.1 + 0.35 * h } : { at: top.clone().add(new Vector3(0, -capH * 0.4, 0)), color: hue, power: 0.45 + 0.25 * h, reach: 4 + 1.6 * h, fall: 1.1 + 0.45 * h });
      }
    };
    // (Each place in a colour of its own; its little clumps in another, for the two to stand out against each other.)
    const hueOf = (k: number, second = false) => { const piece = this.pieceAt(k), first = R.fork(`hue ${piece?.s0 ?? 0}`).pick(GLOWS); return second ? R.fork(`hue2 ${piece?.s0 ?? 0}`).pick(GLOWS.filter((g) => g !== first)) : first; };
    // (Through the hewn passages that are propped: every so often a pair of posts and a beam over them.)
    const propped = this.propped;
    for (const q of P.pieces) if (q.kind === 'way' && R.fork(`props ${q.s0}`).chance(0.55)) propped.add(q.s0);
    let lastProp = -9;
    for (let k = 0; k < P.pts.length; k++) {
      if (P.open[k] || P.drop[k] >= 0.5 || STEPPED.has(this.kindAt[k]) || this.kindAt[k] === 'lift' || this.inParent(k) > 0.3 || this.liftPair(k)) continue;
      const [px, pz] = P.pts[k];
      if (this.inSpace(px, pz, 0.5) > 0) continue;
      const [dx, dz] = this.dirAt(k), lx = -dz, lz = dx, r = R.fork(`m ${k}`), y = P.floor[k], walk = P.walk[k], kind = this.kindAt[k], nat = this.cuts[0][k];
      const Wof = (side: number) => P.wide[k] * (1 + this.bulge(k, side));
      const at = (lat: number, along = 0) => new Vector3(px + lx * lat + dx * along, y, pz + lz * lat + dz * along);
      for (const side of [-1, 1]) {
        const W = Wof(side);
        // Rubble at the wall's foot, the more where it is natural.
        if (r.chance(0.12 + 0.55 * nat)) for (let i = r.int(1, 3); i > 0; i--) {
          const lat = side * (W - 0.2 - r.range(0, 0.7)), size = r.range(0.12, 0.45) * (0.6 + 0.6 * nat);
          if (Math.abs(lat) < walk + 0.15) continue;
          const p = at(lat, r.range(-0.5, 0.5)); p.y += size * 0.25;
          put('rubble', p, y, new Euler(r.range(0, 6), r.range(0, 6), r.range(0, 6)), new Vector3(size, size * r.range(0.5, 0.9), size * r.range(0.7, 1.1)));
        }
        // Stalagmites by the walls of the caverns, and now and then of a natural passage.
        const mites = kind === 'grotto' || kind === 'collapse' || kind === 'fissure' ? 0.3 : kind === 'way' ? 0.06 * nat : 0;
        if (r.chance(mites)) {
          const lat = side * (W - 0.45 - r.range(0, 0.7)), h = r.range(0.4, 1.9);
          if (Math.abs(lat) > walk + 0.3) for (let i = r.int(1, 3); i > 0; i--) { const hh = h * r.range(0.4, 1), w = r.range(0.09, 0.2) * (0.6 + hh / 2); put('mite', at(lat + r.range(-0.3, 0.3), r.range(-0.5, 0.5)), y, new Euler(r.range(-0.1, 0.1), r.range(0, 6), r.range(-0.1, 0.1)), new Vector3(w, hh, w)); }
        }
        // Crystals in the grottos and the clefts, by the wall.
        if (r.chance(kind === 'grotto' ? 0.14 : kind === 'fissure' ? 0.07 : kind === 'collapse' ? 0.05 : 0)) {
          const lat = side * (W - 0.35);
          crystal(at(lat), y, new Vector3(-lx * side, 0, -lz * side), r.fork('crystal'));
        }
      }
      // The mushrooms of the deep, glowing, by the walls of the caverns and now and then of a natural passage; a garden of them where
      // a room is named for them. A little clump at a natural wall's foot, here and there.
      const garden = this.pieceAt(k)?.name === 'the Fungus Garden';
      for (const side of [-1, 1]) {
        const W = Wof(side), room = W - walk;
        const big = garden ? 0.4 : kind === 'grotto' ? 0.3 : kind === 'collapse' ? 0.2 : kind === 'fissure' ? 0.1 : kind === 'way' ? 0.05 * nat : 0;
        if (room >= 0.9 && r.chance(big)) { const away = r.range(0.35, room - 0.55); shrooms(at(side * (walk + away), r.range(-0.4, 0.4)), y, hueOf(k), r.fork(`shroom ${side}`), away); }
        else if (room >= 0.4 && r.chance(0.12 * nat + (garden ? 0.3 : 0))) shrooms(at(side * (W - 0.3), r.range(-0.4, 0.4)), y, hueOf(k, true), r.fork(`clump ${side}`), 0, true);
      }
      // A pebble in the way, where it is natural; water lying in a hollow.
      if (r.chance(0.25 * nat)) { const s = r.range(0.04, 0.1), p = at(r.range(-walk, walk) * 0.8, r.range(-0.5, 0.5)); p.y += s * 0.3; put('rubble', p, y, new Euler(r.range(0, 6), r.range(0, 6), 0), new Vector3(s, s * 0.7, s)); }
      if (r.chance((kind === 'grotto' ? 0.07 : kind === 'way' ? 0.035 : 0) * nat)) put('puddle', at(r.range(-walk, walk) * 0.6).setY(y + 0.03), y, new Euler(0, r.range(0, 6), 0), new Vector3(r.range(0.35, 0.9), 1, r.range(0.22, 0.6)));
      // The props of a propped passage, every four and a half metres.
      const piece = this.pieceAt(k);
      if (piece && propped.has(piece.s0) && this.cuts[1][k] > 0.6 && k - lastProp >= 4.5) {
        lastProp = k;
        const W = P.wide[k] - 0.28, H = Math.min(P.roof[k] * 0.82, 3.4), yaw = Math.atan2(dx, dz);
        for (const side of [-1, 1]) put('post', at(side * W).setY(y + H / 2), y, new Euler(0, yaw, r.range(-0.04, 0.04)), new Vector3(0.2, H, 0.2));
        put('beam', at(0).setY(y + H + 0.1), y, new Euler(0, yaw, 0), new Vector3(2 * W + 0.4, 0.22, 0.24));
      }
    }
    // Round each great chasm's wall, crystals at its foot and on its wall, low down.
    for (const sh of P.shafts.filter((q) => q.abyss)) {
      const r = R.fork(`abyss ${sh.s0}`);
      for (let i = 0; i < 9; i++) {
        const a = r.range(0, Math.PI * 2), y = sh.y0 + r.range(1, (sh.y1 - sh.y0) * 0.45), out = new Vector3(-Math.cos(a), 0, -Math.sin(a));
        crystal(new Vector3(sh.x + Math.cos(a) * (sh.r - 0.3), y, sh.z + Math.sin(a) * (sh.r - 0.3)), y, out, r.fork(`c ${i}`));
      }
      // (And light rising from its floor far below, cold, up its walls and onto the bridge.)
      this.glows.push({ at: new Vector3(sh.x, sh.y0 + 2, sh.z), color: DEPTH_GLOW.color, ...DEPTH_GLOW.abyss });
    }
    // Along the floor of each chasm crossed on a bridge or a ledge, the same light, every few metres.
    for (const q of P.pieces.filter((x) => x.kind === 'chasm' || x.kind === 'ledge')) for (let k = q.s0; k < q.s1; k += DEPTH_GLOW.chasm.every) {
      if (P.drop[k] < 3) continue;
      const [cx, cz] = P.pts[k];
      this.glows.push({ at: new Vector3(cx, P.floor[k] - P.drop[k] + 0.8, cz), color: DEPTH_GLOW.color, power: DEPTH_GLOW.chasm.power, reach: DEPTH_GLOW.chasm.reach, fall: DEPTH_GLOW.chasm.fall });
    }
    // Each vast cavern, its floor a garden of the deep: giant mushrooms glowing, in its own colour and now and then another; little clumps
    // between them; stalagmites, and spires of rock up past the causeway; crystals on its wall; a pool glowing; and a broad light over the
    // whole of its floor, so that it is seen from the causeway as a place of its own far below.
    for (const sh of P.shafts.filter((q) => q.cavern)) {
      const r = R.fork(`cavern ${sh.s0}`), by = P.floor[sh.s0], tone = r.pick(GLOWS), other = r.pick(GLOWS.filter((g) => g !== tone));
      const ground = (x: number, z: number) => cavernGround(sh, x, z, Math.hypot(x - sh.x, z - sh.z) / sh.r);
      const spot = (lo: number, hi: number): [number, number] => { const a = r.range(0, Math.PI * 2), f = Math.sqrt(r.range(lo * lo, hi * hi)); return [sh.x + Math.cos(a) * sh.r * f, sh.z + Math.sin(a) * sh.r * f]; };
      const [px, pz, pr] = cavernPool(sh), dry = (x: number, z: number, m: number) => Math.hypot(x - px, z - pz) > pr + m;
      const fromWay = (x: number, z: number) => { let d = Infinity; for (let k = sh.s0; k < sh.s1; k++) d = Math.min(d, Math.hypot(x - P.pts[k][0], z - P.pts[k][1])); return d; };
      for (let i = r.int(16, 24); i > 0; i--) {
        const [x, z] = spot(0.12, 0.88), y = ground(x, z);
        if (dry(x, z, 1)) shrooms(new Vector3(x, y, z), by, r.chance(0.7) ? tone : other, r.fork(`giant ${i}`), 9, false, Math.max(2.6, Math.min(6.5, by - 1.4 - y)));
      }
      for (let i = r.int(26, 36); i > 0; i--) { const [x, z] = spot(0.1, 0.95); if (dry(x, z, 0.3)) shrooms(new Vector3(x, ground(x, z), z), by, r.chance(0.5) ? other : tone, r.fork(`clump ${i}`), 0, true); }
      for (let i = r.int(14, 22); i > 0; i--) {
        const [x, z] = spot(0.3, 0.97), hh = r.range(1.2, 4.5), w = r.range(0.25, 0.6) * (0.5 + hh / 4);
        if (dry(x, z, 0.5)) put('mite', new Vector3(x, ground(x, z) - 0.2, z), by, new Euler(r.range(-0.08, 0.08), r.range(0, 6), r.range(-0.08, 0.08)), new Vector3(w, hh, w));
      }
      for (let i = r.int(2, 4); i > 0; i--) {
        const [x, z] = spot(0.35, 0.82), w = r.range(1.1, 2);
        if (dry(x, z, 1.5) && fromWay(x, z) > w + 3) { const y = ground(x, z); put('mite', new Vector3(x, y - 0.3, z), by, new Euler(0, r.range(0, 6), 0), new Vector3(w, by + 6 - y, w)); }
      }
      for (let i = 0; i < 8; i++) {
        const a = r.range(0, Math.PI * 2), y = r.range(sh.y0 + 1.5, by - 1), rr = cavernWall(sh, a, (y - sh.y0) / (sh.y1 - sh.y0)) - 0.35;
        crystal(new Vector3(sh.x + Math.cos(a) * rr, y, sh.z + Math.sin(a) * rr), y, new Vector3(-Math.cos(a), 0, -Math.sin(a)), r.fork(`crystal ${i}`));
      }
      let water = Infinity;
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; water = Math.min(water, ground(px + Math.cos(a) * pr, pz + Math.sin(a) * pr)); }
      this.morePools.push({ x: px, z: pz, rx: pr, rz: pr * 0.85, turn: r.range(0, 3), y: water - 0.25, glow: [tone.r * 0.3, tone.g * 0.3, tone.b * 0.3] });
      this.glows.push({ at: new Vector3(px, water + 0.6, pz), color: tone, power: 0.9, reach: 12, fall: 3 });
      this.glows.push({ at: new Vector3(sh.x, sh.y0 + 3, sh.z), color: tone, power: 0.22, reach: sh.r * 1.6, fall: sh.r * 0.4 });
    }
  }

  /**
   * What is drawn at a point, faded into the deep's violet haze the further it lies under the one on foot (`under`): a chasm's floor
   * and what stands far down it seen through the dark between. None when the deeps are drawn whole, from outside (`under` far up).
   */
  private hazed(c: N): N {
    const below = (this.under as N).sub(positionWorld.y), on = select((this.under as N).lessThan(1e4), float(1), float(0));
    return mix(c, vec3(...HAZE.color), smoothNode(HAZE.from, HAZE.to, below).mul(HAZE.most).mul(on));
  }

  /**
   * A material for things that stand in the deeps, lit as their stone is: each copy by the light where it stands (`at`), worked out
   * once; cut away from above as the stone is, by the floor it stands on (`floor`).
   */
  private litAt(m: CaveMaterial, shape: BufferGeometry, at: Vector3[], floors: number[], paint?: Texture, tinted = false, glow?: N) {
    const light = new Float32Array(at.length * 3), base = new Float32Array(floors), c = new Color();
    at.forEach((p, i) => { this.lightAt(p.clone().add(new Vector3(0, 0.6, 0)), new Vector3(0, 1, 0), c); const k = Math.min(1, 1.4 / Math.max(c.r, c.g, c.b, 1e-3)); light.set([c.r * k, c.g * k, c.b * k], i * 3); });
    shape.setAttribute('aThing', new InstancedBufferAttribute(light, 3));
    shape.setAttribute('aBase', new InstancedBufferAttribute(base, 1));
    const plain = paint ? (texture(paint, uv()).rgb as N).mul(m.color) : vec3(m.color.r, m.color.g, m.color.b), albedo = tinted ? (plain as N).mul(attribute('color', 'vec3')) : plain;
    m.emissiveNode = this.hazed((albedo as N).mul(attribute('aThing', 'vec3')).mul(this.flicker).add(glow ?? vec3(0, 0, 0)));
    m.lightsNode = lights([this.shared.lantern, this.shared.fire]);
    const floor = attribute('aBase', 'float') as N;
    m.opacityNode = select(positionWorld.y.greaterThan(floor.add(this.cutOver)).or(floor.greaterThan((this.under as N).add(2))), float(0), float(1));
    m.alphaTestNode = float(0.5);
    return m;
  }
  /** One instanced shape of copies, lit where each stands. */
  private many(shape: BufferGeometry, m: CaveMaterial, list: { m: Matrix4; at: Vector3; floor: number }[], paint?: Texture, tinted = false, glow?: N, shadows = true) {
    if (!list.length) return;
    const mesh = new InstancedMesh(shape, this.litAt(m, shape, list.map((d) => d.at), list.map((d) => d.floor), paint, tinted, glow), list.length);
    list.forEach((d, i) => mesh.setMatrixAt(i, d.m));
    mesh.castShadow = shadows; mesh.receiveShadow = true;
    this.group.add(mesh);
  }
  /** What `planDressing` placed, made: each kind one instanced shape. */
  private layDressing() {
    const T = paintsOf(), of = (k: string) => this.dressing.filter((d) => d.kind === k);
    const rockM = () => new CaveMaterial({ color: 0x9a8f84, roughness: 0.95 });
    this.many(new DodecahedronGeometry(1, 0), rockM(), of('rubble'), T.rock.map);
    this.many(new ConeGeometry(1, 1, 9, 4).translate(0, 0.5, 0), new CaveMaterial({ color: 0xc8bcac, roughness: 0.7 }), of('mite'), T.rock.map);
    // (Water lying: the floor under it darker and smooth enough to shine where a light is, not a hole.)
    this.many(new CylinderGeometry(1, 1, 0.02, 20), new CaveMaterial({ color: 0x6a6660, roughness: 0.12, metalness: 0.15 }), of('puddle'), T.rock.map, false, undefined, false);
    const wood = new CaveMaterial({ color: 0x8a6a4a, roughness: 0.9 });
    this.many(new BoxGeometry(1, 1, 1), wood, of('post'), T.wood.map);
    this.many(new BoxGeometry(1, 1, 1), new CaveMaterial({ color: 0x7a5a3c, roughness: 0.9 }), of('beam'), T.wood.map);
    // (The mushrooms, a set of each colour: pale stalks with a little of their light in them, dark caps lit at the rim, and gills shining
    // under them, brighter and dimmer slowly.)
    for (const hue of GLOWS) {
      const mine = (k: string) => of(k).filter((d) => d.tint === hue), c = vec3(hue.r, hue.g, hue.b);
      if (!mine('stalk').length) continue;
      this.many(new CylinderGeometry(0.6, 1, 1, 9, 1).translate(0, 0.5, 0), new CaveMaterial({ color: 0x8c857c, roughness: 0.8 }), mine('stalk'), undefined, false, c.mul(0.1), false);
      this.many(new SphereGeometry(1, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2), new CaveMaterial({ color: 0x1c1622, roughness: 0.6 }), mine('cap'), undefined, false, c.mul(sin(time.mul(0.5)).mul(0.12).add(0.62)), false);
      this.many(new CircleGeometry(1, 16).rotateX(Math.PI / 2), new CaveMaterial({ color: hue, roughness: 0.5 }), mine('gill'), undefined, false, c.mul(sin(time.mul(0.6)).mul(0.3).add(1.9)), false);
    }
    // (The crystals glowing of themselves, as each's colour; brighter, slowly, and back.)
    const crystals = of('crystal');
    if (crystals.length) {
      const c = crystals[0].tint ?? new Color(0.3, 0.85, 1), glow = vec3(c.r, c.g, c.b).mul(sin(time.mul(0.7)).mul(0.35).add(2.2));
      this.many(new ConeGeometry(1, 1, 6, 1).translate(0, 0.5, 0), new CaveMaterial({ color: 0x9fdfff, roughness: 0.15, metalness: 0.1, transparent: false }), crystals, undefined, false, glow, false);
    }
  }

  /**
   * Each room furnished as its name has it (the storeroom with crates and barrels and sacks, the armoury with racks of weapons, the
   * ossuary with skulls and urns, the chapel with an altar and candles, and so on; the pillared halls with statues and banners), with
   * the dungeon's own props: along its walls, out of the way of the chest, the brazier and the way through it, each standing in the way
   * of one walking as it stands.
   */
  private layFurniture() {
    const P = this.plan, R = new Rng(`deeps furnish ${P.seed ?? P.pts.length}`), props = new Props();
    const RECIPES: Record<string, [PropKind, number, 'wall' | 'end' | 'free'][]> = {
      'the Armoury': [['weaponRack', 2, 'wall'], ['armorStand', 2, 'wall'], ['spearBundle', 1, 'wall'], ['shield', 2, 'wall'], ['crate', 1, 'wall'], ['banner', 1, 'end']],
      'the Ossuary': [['urn', 3, 'wall'], ['skullPile', 2, 'wall'], ['skull', 4, 'free'], ['bones', 4, 'free'], ['skeleton', 1, 'wall'], ['candlestick', 2, 'wall'], ['cobweb', 2, 'wall']],
      'the Old Barracks': [['bedroll', 4, 'wall'], ['table', 1, 'end'], ['stool', 2, 'free'], ['armorStand', 1, 'wall'], ['weaponRack', 1, 'wall'], ['lantern', 1, 'free'], ['rug', 1, 'free']],
      'the Storeroom': [['crate', 4, 'wall'], ['barrel', 3, 'wall'], ['sack', 3, 'wall'], ['jarShelf', 1, 'wall'], ['amphora', 2, 'wall'], ['pots', 1, 'wall']],
      'the Wellhouse': [['well', 1, 'end'], ['trough', 1, 'wall'], ['bucket', 2, 'free'], ['barrel', 1, 'wall']],
      'the Forge': [['anvil', 1, 'free'], ['brazier', 1, 'end'], ['grindstone', 1, 'wall'], ['workbench', 1, 'wall'], ['toolRack', 1, 'wall'], ['firewood', 1, 'wall'], ['barrel', 1, 'wall']],
      'the Counting Room': [['desk', 1, 'end'], ['gemPile', 1, 'free'], ['coins', 3, 'free'], ['goldHeap', 1, 'wall'], ['candlestick', 2, 'wall'], ['bookcase', 1, 'wall'], ['lectern', 1, 'wall']],
      "the Hermit's Cell": [['bedroll', 1, 'wall'], ['cookingFire', 1, 'free'], ['firewood', 1, 'wall'], ['candlestick', 2, 'wall'], ['books', 2, 'wall'], ['pots', 1, 'wall'], ['rug', 1, 'free'], ['lantern', 1, 'wall']],
      'the Sunken Chapel': [['altar', 1, 'end'], ['candelabrum', 2, 'end'], ['tapestry', 1, 'end'], ['statue', 1, 'wall'], ['bench', 2, 'free'], ['banner', 2, 'wall'], ['brokenColumn', 1, 'wall']],
      'the Map Room': [['table', 1, 'end'], ['scroll', 3, 'free'], ['bookcase', 2, 'wall'], ['lectern', 1, 'wall'], ['tapestry', 1, 'wall'], ['candlestick', 2, 'wall'], ['rug', 1, 'free']],
      'the Cold Larder': [['sack', 4, 'wall'], ['barrel', 2, 'wall'], ['crate', 2, 'wall'], ['pots', 2, 'wall'], ['amphora', 2, 'wall'], ['bucket', 1, 'free']],
      'the Bone Pit': [['bones', 6, 'free'], ['skullPile', 2, 'wall'], ['skull', 4, 'free'], ['ribcage', 1, 'free'], ['skeleton', 2, 'wall'], ['hangingCage', 1, 'free']],
      'the Smithy': [['anvil', 2, 'free'], ['grindstone', 1, 'wall'], ['workbench', 2, 'wall'], ['toolRack', 2, 'wall'], ['brazier', 1, 'end'], ['firewood', 1, 'wall'], ['shield', 1, 'wall']],
      'the Library': [['bookcase', 4, 'wall'], ['lectern', 1, 'end'], ['books', 3, 'free'], ['scroll', 2, 'free'], ['candelabrum', 2, 'wall'], ['rug', 1, 'free'], ['desk', 1, 'wall']],
      "the Alchemist's Den": [['alchemyTable', 1, 'end'], ['jarShelf', 2, 'wall'], ['cauldron', 1, 'free'], ['pots', 2, 'wall'], ['bookcase', 1, 'wall'], ['skull', 2, 'free'], ['mushrooms', 1, 'wall']],
      'the Throne Room': [['throne', 1, 'end'], ['rug', 1, 'free'], ['standingTorch', 2, 'end'], ['tapestry', 2, 'wall'], ['banner', 2, 'wall'], ['statue', 2, 'wall'], ['idol', 1, 'wall']],
      'the Kitchen': [['cookingFire', 1, 'free'], ['cauldron', 1, 'free'], ['table', 1, 'wall'], ['pots', 2, 'wall'], ['firewood', 1, 'wall'], ['sack', 2, 'wall'], ['barrel', 1, 'wall'], ['jarShelf', 1, 'wall']],
      'the Tomb': [['sarcophagus', 1, 'end'], ['tombSlab', 2, 'free'], ['coffin', 2, 'wall'], ['urn', 2, 'wall'], ['candlestick', 3, 'wall'], ['cobweb', 2, 'wall']],
      'the Spider Nest': [['eggSacs', 4, 'free'], ['cobweb', 5, 'wall'], ['skeleton', 1, 'wall'], ['bones', 3, 'free'], ['hangingCage', 1, 'free']],
      'the Fungus Garden': [['mushrooms', 7, 'free'], ['moss', 4, 'free'], ['bucket', 1, 'wall'], ['pots', 1, 'wall']],
      'the Mine Head': [['mineCart', 1, 'free'], ['orePile', 2, 'wall'], ['pickaxe', 2, 'free'], ['toolRack', 1, 'wall'], ['ladder', 1, 'wall'], ['scaffold', 1, 'end'], ['lantern', 2, 'free'], ['crate', 1, 'wall']],
      'the Treasury': [['goldHeap', 2, 'wall'], ['gemPile', 2, 'free'], ['coins', 4, 'free'], ['idol', 1, 'end'], ['crate', 2, 'wall'], ['standingTorch', 2, 'wall']],
      'the Cellar': [['wineRack', 3, 'wall'], ['barrel', 4, 'wall'], ['amphora', 3, 'wall'], ['cobweb', 2, 'wall'], ['lantern', 1, 'free']],
      'the Guardroom': [['table', 1, 'end'], ['stool', 2, 'free'], ['weaponRack', 1, 'wall'], ['armorStand', 1, 'wall'], ['barrel', 1, 'wall'], ['lantern', 1, 'free']],
      'the Shrine of Steps': [['altar', 1, 'end'], ['candelabrum', 2, 'wall'], ['runestone', 1, 'wall']],
      'the Cistern': [['basin', 1, 'free'], ['trough', 1, 'wall'], ['bucket', 2, 'free'], ['barrel', 1, 'wall']],
      'the Watch Post': [['banner', 2, 'wall'], ['standingTorch', 1, 'wall'], ['stool', 1, 'free'], ['barrel', 1, 'wall'], ['spearBundle', 1, 'wall']],
      'the Resting Hall': [['bedroll', 3, 'wall'], ['bench', 2, 'wall'], ['cookingFire', 1, 'free'], ['firewood', 1, 'wall'], ['rug', 1, 'free']],
    };
    const taken: { x: number; z: number; r: number }[] = [...P.chests.map((c) => ({ x: c.x, z: c.z, r: 1.2 })), ...P.torches.filter((t) => t.kind === 'brazier').map((t) => ({ x: t.x, z: t.z, r: 1.3 })), ...P.posts.map((p) => ({ x: p.x, z: p.z, r: p.r + 0.4 })), ...P.pools.map((p) => ({ x: p.x, z: p.z, r: Math.max(p.rx, p.rz) + 0.4 }))];
    const free = (x: number, z: number, r: number) => taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + r);
    const laidIn = new Map<Piece, { kind: PropKind; x: number; z: number; y: number; face: number; where: 'wall' | 'end' | 'free'; k: number }[]>();
    for (const q of P.pieces) {
      const recipe = q.kind === 'hall' ? ([['statue', 2, 'end'], ['banner', 3, 'wall'], ['tapestry', 1, 'wall'], ['standingTorch', 2, 'wall'], ['brokenColumn', 1, 'free']] as [PropKind, number, 'wall' | 'end' | 'free'][]) : RECIPES[q.name];
      if (!recipe) continue;
      const r = R.fork(`room ${q.s0}`), clear = this.clearIn(q, taken);
      for (const [kind, n, where] of recipe) for (let i = 0, tries = 0; i < n && tries < 24; tries++) {
        // (Along a wall, a little in from it; at its far end; or anywhere in it but its middle line, where one walks through.)
        const k = where === 'end' ? q.s1 - 2 - r.int(0, 1) : r.int(q.s0 + 2, Math.max(q.s0 + 2, q.s1 - 3));
        if (this.lineOf[k] !== this.lineOf[q.s0]) continue;
        const [px, pz] = P.pts[k], [dx, dz] = this.dirAt(k), lx = -dz, lz = dx, side = r.chance(0.5) ? 1 : -1, walk = P.walk[k];
        // (Against a wall: as far out as the room goes there, a little in from its face.)
        const lat = where === 'free' ? side * r.range(0.9, Math.max(1, walk - 0.6)) : where === 'end' ? r.range(-0.6, 0.6) * Math.max(0, walk - 1.5) : side * Math.max(0.8, P.wide[k] - 0.75);
        const x = px + lx * lat + (where === 'end' ? dx * 0.2 : 0), z = pz + lz * lat + (where === 'end' ? dz * 0.2 : 0);
        const big = ['table', 'desk', 'altar', 'bookcase', 'workbench', 'alchemyTable', 'throne', 'well', 'scaffold', 'mineCart', 'tombSlab', 'sarcophagus', 'rug', 'tent', 'ribcage'].includes(kind) ? 0.9
          : ['skull', 'coins', 'scroll', 'bones', 'cobweb', 'pickaxe', 'gemPile', 'moss', 'lantern', 'books'].includes(kind) ? 0.15 : 0.45;
        if (!free(x, z, big)) continue;
        // (What stands in the way kept off the way through the room, as the rest of its dressing is: two statues at the narrow end of a
        // hall the way goes on through, either side of its middle, shut it.)
        const stands = props.reach(kind, kind === 'statue' ? 1.15 : 1);
        if (stands > 0.2 && !clear(x, z, Math.max(big, stands * 0.85))) continue;
        // (Facing into the room: from a wall toward its middle; at its end, back along it.)
        const face = where === 'end' ? Math.atan2(-dx, -dz) : where === 'wall' ? Math.atan2(-lx * side, -lz * side) : r.range(0, Math.PI * 2);
        const at = new Vector3(x, P.floor[k] + (kind === 'cobweb' ? 2.2 : 0), z), reach = props.put(kind, at, face, kind === 'statue' ? 1.15 : 1);
        taken.push({ x, z, r: big });
        // (In the way of one walking, as far as it stands out.)
        if (reach > 0.2) P.posts.push({ x, z, r: reach * 0.85, y0: P.floor[k] - 0.3, y1: P.floor[k] + 1.6, kind: 'boulder' });
        if (!laidIn.has(q)) laidIn.set(q, []);
        laidIn.get(q)!.push({ kind, x, z, y: P.floor[k], face, where, k });
        i++;
      }
      this.dressRoom(props, q, r.fork('dress'), laidIn.get(q) ?? [], taken);
    }
    this.furnishWays(props, R.fork('ways'), taken);
    const T = paintsOf(), stuffOf = (stuff: Stuff) => {
      const paint = STUFF_PAINT[stuff], m = new CaveMaterial({ vertexColors: true, ...STUFF_LOOK[stuff] });
      if (paint) { m.map = T[paint].map; m.normalMap = T[paint].normal; }
      return m;
    };
    for (const { stuff, shape, at: list } of props.parts()) {
      const glow = stuff === 'coal' ? vec3(1.6, 0.5, 0.12).mul(sin(time.mul(3.1)).mul(0.15).add(0.85)) : stuff === 'wax' ? vec3(0.25, 0.2, 0.12) : stuff === 'fungus' ? (attribute('color', 'vec3') as N).mul(sin(time.mul(0.9)).mul(0.2).add(0.75)) : undefined;
      this.many(shape, stuffOf(stuff), list.map((m) => { const at = new Vector3().setFromMatrixPosition(m); return { m, at, floor: at.y }; }), STUFF_PAINT[stuff] ? T[STUFF_PAINT[stuff]!].map : undefined, true, glow, stuff !== 'cloth');
    }
    // (The flames the furnishings hold, candles and a forge's brazier, among the deeps' own: their light is not worked into the stone,
    // which is already lit, but they burn.)
    for (const f of props.flames()) this.flameAt.push(f.at.clone().add(new Vector3(0, -0.2, 0)));
  }

  /**
   * Where something of breadth `rr` may stand in room `q` without standing in the way (`dressRoom`, and what its recipe lays): out of
   * what is `taken`, off the way through it, out of the first metres of other ways that come into it and of the doorways at its ends.
   */
  private clearIn(q: Piece, taken: { x: number; z: number; r: number }[]): (x: number, z: number, rr: number) => boolean {
    // (Where other ways come into it or leave it, kept clear: their first few metres, wherever they are about the room.)
    const P = this.plan, line = this.lineOf[q.s0], k0 = q.s0, k1 = Math.min(q.s1, P.pts.length) - 1, [cx, cz] = P.pts[Math.floor((k0 + k1) / 2)], span = k1 - k0 + 12;
    const doors: [number, number][] = [];
    P.pts.forEach(([x, z], j) => { if (this.lineOf[j] !== line && Math.hypot(x - cx, z - cz) < span && Math.abs(P.floor[j] - P.floor[k0]) < 3) doors.push([x, z]); });
    // (And the doorways at its ends, as wide as the way that comes in there.)
    // (A strip as wide as that way, a metre or so deep into the room; none where the room is the way's end.)
    const ends: { x: number; z: number; dx: number; dz: number; half: number }[] = [];
    for (const [k, j] of [[k0, k0 - 1], [k1, k1 + 1]]) if (j >= 0 && j < P.pts.length && this.lineOf[j] === line) { const [dx, dz] = this.dirAt(k); ends.push({ x: P.pts[k][0], z: P.pts[k][1], dx, dz, half: P.walk[j] }); }
    // (The way through it, a metre either side of its middle line, kept for walking: nothing that stands in the way laid on it.)
    const onPath = (x: number, z: number, rr: number) => {
      for (let k = k0; k <= k1; k++) {
        if (this.lineOf[k] !== line) continue;
        const [px, pz] = P.pts[k], [dx, dz] = this.dirAt(k), a = (x - px) * dx + (z - pz) * dz;
        if (Math.abs(a) < 0.6 && Math.abs(-(x - px) * dz + (z - pz) * dx) < 1 + rr) return true;
      }
      return false;
    };
    return (x: number, z: number, rr: number) => (rr <= 0.2 || !onPath(x, z, rr)) && taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + rr) && doors.every(([dx, dz]) => Math.hypot(dx - x, dz - z) > 2.2 + rr) && ends.every((e) => { const a = (x - e.x) * e.dx + (z - e.z) * e.dz, l = -(x - e.x) * e.dz + (z - e.z) * e.dx; return Math.abs(a) > 1.2 + rr || Math.abs(l) > e.half + 0.3 + rr; });
  }
  /**
   * A room filled as one lived in, worked in or left would be, past the few pieces its recipe names (asked: "for the rooms to not feel
   * so empty"): about each table stools or benches and on it what was being done there; barrels and crates two and three together,
   * crates stacked; the rest of its walls lined with its own goods, by its size; litter about its floor; cobwebs in its corners. Out of
   * the way through it and of any way leading off it, as the recipe's pieces are.
   */
  private dressRoom(props: Props, q: Piece, r: Rng, laid: { kind: PropKind; x: number; z: number; y: number; face: number; where: 'wall' | 'end' | 'free'; k: number }[], taken: { x: number; z: number; r: number }[]) {
    const P = this.plan, line = this.lineOf[q.s0], hall = q.kind === 'hall';
    const theme = { ...DRESS_ANY, ...(hall ? DRESS_HALL : (DRESS[q.name] ?? {})) };
    const k0 = q.s0, k1 = Math.min(q.s1, P.pts.length) - 1, clear = this.clearIn(q, taken);
    const put = (kind: PropKind, x: number, y: number, z: number, face: number, rr: number, o: { scale?: number; block?: boolean; free?: boolean } = {}) => {
      if (o.free !== false && !clear(x, z, rr)) return false;
      const reach = props.put(kind, new Vector3(x, y, z), face, o.scale ?? 1);
      if (o.free !== false) taken.push({ x, z, r: rr });
      if (o.block !== false && reach > 0.2) P.posts.push({ x, z, r: reach * 0.85, y0: y - 0.3, y1: y + 1.6, kind: 'boulder' });
      return true;
    };
    // (A prop's own x and z (its front) turned as it stands.)
    const turned = (face: number, ax: number, az: number): [number, number] => [ax * Math.cos(face) + az * Math.sin(face), -ax * Math.sin(face) + az * Math.cos(face)];
    for (const it of laid) {
      // About a table: seats along its front (and its back, if it stands free), and on it what is used there.
      const top = TOPS[it.kind];
      if (top !== undefined) {
        const seat: PropKind = theme.seat, sides = it.where === 'free' ? [1, -1] : [1];
        for (const sd of sides) for (const ax of seat === 'bench' ? [0] : [-0.45, 0.45]) {
          if (it.kind === 'alchemyTable' || it.kind === 'workbench' || r.chance(0.25)) continue;
          const [ox, oz] = turned(it.face, ax + r.range(-0.08, 0.08), sd * (seat === 'bench' ? 0.75 : 0.72));
          put(seat, it.x + ox, it.y, it.z + oz, it.face + (sd > 0 ? Math.PI : 0) + r.range(-0.3, 0.3), seat === 'bench' ? 0.4 : 0.22, { free: false, block: seat === 'bench' });
        }
        for (let i = 0, n = r.int(2, 4); i < n; i++) {
          const kind = r.pick(theme.top), [ox, oz] = turned(it.face, r.range(-0.6, 0.6), r.range(-0.22, 0.22));
          put(kind, it.x + ox, it.y + top, it.z + oz, r.range(0, Math.PI * 2), 0, { scale: SMALL[kind] ?? 0.7, free: false, block: false });
        }
      }
      // Barrels, crates and sacks kept together: another beside, a crate on a crate.
      if (it.kind === 'barrel' || it.kind === 'crate' || it.kind === 'sack') {
        for (const sd of [-1, 1]) if (r.chance(0.55)) {
          const [ox, oz] = turned(it.face, sd * r.range(0.72, 0.85), r.range(-0.1, 0.1)), kind = r.chance(0.7) ? it.kind : r.pick(['barrel', 'crate', 'sack'] as PropKind[]);
          put(kind, it.x + ox, it.y, it.z + oz, it.face + r.range(-0.4, 0.4), 0.4);
        }
        if (it.kind === 'crate' && r.chance(0.45)) put(r.chance(0.7) ? 'crate' : 'sack', it.x, it.y + 0.7, it.z, it.face + r.range(-0.5, 0.5), 0, { scale: r.range(0.75, 0.9), free: false, block: false });
      }
    }
    // (The room at `t` metres along it, between its metres: where its middle is, which way it goes, how wide it is.)
    const at = (t: number) => {
      const i = Math.floor(t), j = Math.min(i + 1, k1), f = t - i, [ax, az] = P.pts[i], [bx, bz] = P.pts[j], [dx, dz] = this.dirAt(i);
      return { px: ax + (bx - ax) * f, pz: az + (bz - az) * f, dx, dz, wide: P.wide[i] + (P.wide[j] - P.wide[i]) * f, walk: P.walk[i] + (P.walk[j] - P.walk[i]) * f, y: P.floor[i] + (P.floor[j] - P.floor[i]) * f, roof: P.roof[i], k: i };
    };
    const ok = (k: number) => this.lineOf[k] === line && !P.open[k];
    const loose = theme.line.filter((kind) => !WALLED.has(kind));
    // A stack, a pile: what stands on the floor of a store laid out from where one piece is, about it.
    const heap = (kind: PropKind, x: number, y: number, z: number, face: number, n: number) => {
      // (Crates two by two, more on them; barrels three together; the rest of a store's goods about the one.)
      if (kind === 'crate') {
        for (const [ax, az] of [[0.8, 0], [0, 0.8], [0.8, 0.8]]) { const [ox, oz] = turned(face, ax, az); put('crate', x + ox, y, z + oz, face + r.range(-0.15, 0.15), 0.38); }
        for (const [ax, az] of [[0, 0], [0.8, 0.4], [0.4, 0.8]]) if (r.chance(0.6)) { const [ox, oz] = turned(face, ax, az); put(r.chance(0.8) ? 'crate' : 'sack', x + ox, y + 0.7, z + oz, face + r.range(-0.4, 0.4), 0, { scale: r.range(0.8, 0.95), free: false, block: false }); }
        return;
      }
      if (kind === 'barrel') {
        for (const a of [0, 2.1]) { const [ox, oz] = turned(face + a, 0.68, 0); put('barrel', x + ox, y, z + oz, r.range(0, 6), 0.35); }
        return;
      }
      for (let i = 0; i < n; i++) {
        const a = face + r.range(-2.2, 2.2), d = r.range(0.75, 0.95), kind = r.pick(loose.length ? loose : theme.line);
        put(kind, x + Math.sin(a) * d, y, z + Math.cos(a) * d, a + r.range(-0.4, 0.4), 0.38);
      }
    };
    // The walls lined, as far as the room goes, a piece to each step along them; some of it left bare. A second row out from the first,
    // where the room keeps goods.
    for (let t = k0 + 1; t < k1 - 0.5; t += r.range(0.75, 0.9)) {
      const w = at(t);
      if (!ok(w.k)) continue;
      const lx = -w.dz, lz = w.dx;
      for (const side of [-1, 1]) {
        if (!r.chance(theme.lining)) continue;
        const lat = side * Math.max(0.9, w.wide - 0.6), kind = r.pick(theme.line), x = w.px + lx * lat, z = w.pz + lz * lat;
        if (Math.abs(lat) < 1.4) continue;
        const face = Math.atan2(-lx * side, -lz * side) + (WALLED.has(kind) ? 0 : r.range(-0.5, 0.5)), deep = kind === 'bookcase' || kind === 'jarShelf' || kind === 'wineRack';
        if (put(kind, x, w.y + (kind === 'cobweb' ? Math.min(2.2, w.roof - 0.6) : 0), z, face, deep ? 0.55 : 0.4) && (kind === 'crate' || kind === 'sack') && r.chance(0.55))
          put(r.chance(0.7) ? 'crate' : 'sack', x, w.y + (kind === 'crate' ? 0.7 : 0.55), z, face + r.range(-0.5, 0.5), 0, { scale: r.range(0.75, 0.9), free: false, block: false });
        // (The second row, whether or not the wall behind it had room: a recipe's piece may stand there, a little further in than these.)
        const inner = Math.abs(lat) - 1.1;
        if (theme.rows > 1 && loose.length && inner > 1.6 && r.chance(0.75))
          put(r.pick(loose), w.px + lx * side * inner, w.y, w.pz + lz * side * inner, face + r.range(-0.6, 0.6), 0.4);
      }
    }
    // Its near wall, either side of the doorway in.
    if (ok(k0 + 1)) {
      const w = at(k0 + 1), lx = -w.dz, lz = w.dx, fore = Math.atan2(w.dx, w.dz);
      for (let lat = -w.wide + 1; lat <= w.wide - 1; lat += r.range(0.85, 1.05)) {
        if (!r.chance(theme.lining)) continue;
        const kind = r.pick(theme.line);
        put(kind, w.px + lx * lat - w.dx * 0.3, w.y + (kind === 'cobweb' ? Math.min(2.2, w.roof - 0.6) : 0), w.pz + lz * lat - w.dz * 0.3, fore + (WALLED.has(kind) ? 0 : r.range(-0.4, 0.4)), 0.4);
      }
    }
    // Its far wall lined too, across, but for the doorway out if the way goes on.
    if (ok(k1 - 1)) {
      const w = at(k1 - 1), lx = -w.dz, lz = w.dx, back = Math.atan2(-w.dx, -w.dz);
      for (let lat = -w.wide + 1; lat <= w.wide - 1; lat += r.range(0.85, 1.05)) {
        if (!r.chance(theme.lining)) continue;
        const kind = r.pick(theme.line);
        put(kind, w.px + lx * lat + w.dx * 0.4, w.y + (kind === 'cobweb' ? Math.min(2.2, w.roof - 0.6) : 0), w.pz + lz * lat + w.dz * 0.4, back + (WALLED.has(kind) ? 0 : r.range(-0.4, 0.4)), 0.4);
      }
    }
    // Out on its floor, clear of the way through: a piece or two of what the room is for, and about each what goes with it.
    for (let i = 0, n = Math.max(theme.islands.length ? 1 : 0, Math.round(((k1 - k0) * 2 * P.wide[Math.floor((k0 + k1) / 2)]) / 20)); i < n && theme.islands.length; i++) {
      const w = at(r.range(k0 + 2, Math.max(k0 + 2.1, k1 - 2)));
      if (!ok(w.k) || w.walk < 2.2) continue;
      const side = r.chance(0.5) ? 1 : -1, lat = side * r.range(1.5, Math.max(1.6, w.walk - 0.6)), x = w.px - w.dz * lat, z = w.pz + w.dx * lat;
      const kind = r.pick(theme.islands), face = Math.atan2(w.dx, w.dz) + (r.chance(0.5) ? 0 : Math.PI) + r.range(-0.3, 0.3);
      if (!put(kind, x, w.y, z, face, 0.6)) continue;
      const top = TOPS[kind];
      if (top !== undefined) {
        for (const sd of [1, -1]) for (const ax of [-0.45, 0.45]) if (r.chance(0.7)) { const [ox, oz] = turned(face, ax, sd * 0.72); put(theme.seat, x + ox, w.y, z + oz, face + (sd > 0 ? Math.PI : 0) + r.range(-0.3, 0.3), 0.22, { free: false, block: false }); }
        for (let j = 0, m = r.int(2, 4); j < m; j++) { const tk = r.pick(theme.top), [ox, oz] = turned(face, r.range(-0.6, 0.6), r.range(-0.22, 0.22)); put(tk, x + ox, w.y + top, z + oz, r.range(0, Math.PI * 2), 0, { scale: SMALL[tk] ?? 0.7, free: false, block: false }); }
      } else heap(kind, x, w.y, z, face, r.int(2, 4));
    }
    // Litter about the floor, the way through too: by the room's size.
    let area = 0;
    for (let k = k0; k <= k1; k++) if (this.lineOf[k] === line) area += 2 * P.walk[k];
    for (let i = 0, n = Math.round(area * theme.litterPer); i < n; i++) {
      const k = r.int(k0 + 1, Math.max(k0 + 1, k1 - 1));
      if (this.lineOf[k] !== line || P.open[k]) continue;
      const [px, pz] = P.pts[k], [dx, dz] = this.dirAt(k), lat = r.range(-1, 1) * Math.max(0.3, P.walk[k] - 0.3), kind = r.pick(theme.litter);
      put(kind, px - dz * lat, P.floor[k], pz + dx * lat, r.range(0, Math.PI * 2), 0.12, { scale: SMALL[kind] ?? 1, block: false });
    }
    // Cobwebs in its corners, high.
    for (const k of [k0 + 1, k1 - 1]) for (const side of [-1, 1]) {
      if (!r.chance(theme.webs) || this.lineOf[k] !== line) continue;
      const [px, pz] = P.pts[k], [dx, dz] = this.dirAt(k), lat = side * Math.max(0.9, P.wide[k] - 0.35);
      props.put('cobweb', new Vector3(px - dz * lat, P.floor[k] + Math.min(2.4, P.roof[k] - 0.5), pz + dx * lat), Math.atan2(dz * side, -dx * side) + (k === k0 + 1 ? -0.6 : 0.6) * side);
    }
  }

  /**
   * The passages and the caverns furnished as what they are: the propped passages old workings, rails down their middle and now and then
   * a cart on them, ore heaped and a pick left by a wall, a lantern on the ground; the grottos grown with glowing fungi and moss; the
   * fallen halls with a column broken or a giant's stone head lying; the narrows' floors mossed; and over a great chasm, cages and chains
   * hanging down into it beside the bridge. In the props `props` lays, out of the way of what is `taken`.
   */
  private furnishWays(props: Props, R: Rng, taken: { x: number; z: number; r: number }[]) {
    const P = this.plan, free = (x: number, z: number, r: number) => taken.every((t) => Math.hypot(t.x - x, t.z - z) > t.r + r);
    const lay = (kind: PropKind, x: number, y: number, z: number, yaw: number, r: number, block = true) => {
      if (!free(x, z, r)) return false;
      const reach = props.put(kind, new Vector3(x, y, z), yaw);
      taken.push({ x, z, r });
      if (block && reach > 0.2) P.posts.push({ x, z, r: reach * 0.85, y0: y - 0.3, y1: y + 1.6, kind: 'boulder' });
      return true;
    };
    let lastRail = -9;
    for (let k = 0; k < P.pts.length; k++) {
      if (P.open[k] || P.drop[k] >= 0.5 || STEPPED.has(this.kindAt[k]) || this.inParent(k) > 0.3 || this.liftPair(k)) continue;
      const [px, pz] = P.pts[k];
      if (this.inSpace(px, pz, 0.5) > 0) continue;
      const [dx, dz] = this.dirAt(k), lx = -dz, lz = dx, y = P.floor[k], walk = P.walk[k], kind = this.kindAt[k], piece = this.pieceAt(k), r = R.fork(`w ${k}`), yaw = Math.atan2(dx, dz);
      const side = r.chance(0.5) ? 1 : -1, wall = side * Math.max(0.6, P.wide[k] - 0.55);
      // Old workings.
      if (piece && this.propped.has(piece.s0) && this.cuts[1][k] > 0.6) {
        if (k - lastRail >= 2 && this.joined(k)) { lastRail = k; props.put('rails', new Vector3(px, y, pz), yaw); }
        // (A cart stands on the rails down the middle of the way: only where the way is broad enough here and either side to walk past it.)
        if (r.chance(0.03) && Math.min(walk, P.walk[Math.max(0, k - 1)], P.walk[Math.min(P.pts.length - 1, k + 1)]) >= 1.75) lay('mineCart', px, y, pz, yaw, 0.75);
        if (r.chance(0.05)) lay('orePile', px + lx * wall, y, pz + lz * wall, r.range(0, 6), 0.45, false);
        if (r.chance(0.03)) lay('pickaxe', px + lx * wall * 0.8, y, pz + lz * wall * 0.8, r.range(0, 6), 0.15, false);
        if (r.chance(0.025)) lay('lantern', px + lx * wall * 0.9, y, pz + lz * wall * 0.9, 0, 0.15, false);
        if (r.chance(0.02)) lay('firewood', px + lx * wall, y, pz + lz * wall, yaw, 0.45);
      }
      // Fungi and moss in the grottos and the clefts; moss in a natural passage now and then.
      if (kind === 'grotto' && r.chance(0.18)) lay('mushrooms', px + lx * side * r.range(1, Math.max(1.1, walk + 0.5)), y, pz + lz * side * r.range(1, Math.max(1.1, walk + 0.5)), r.range(0, 6), 0.35, false);
      if ((kind === 'grotto' || kind === 'fissure') && r.chance(0.12)) lay('moss', px + lx * r.range(-walk, walk), y, pz + lz * r.range(-walk, walk), r.range(0, 6), 0.2, false);
      if (kind === 'way' && this.cuts[0][k] > 0.8 && r.chance(0.02)) lay(r.chance(0.6) ? 'moss' : 'mushrooms', px + lx * wall, y, pz + lz * wall, r.range(0, 6), 0.3, false);
      // The ruins of a fallen hall; bones in a passage, now and then.
      if (kind === 'collapse' && r.chance(0.035)) lay(r.pick(['brokenColumn', 'stoneHead', 'ribcage'] as PropKind[]), px + lx * side * Math.max(1.5, walk - 1.2), y, pz + lz * side * Math.max(1.5, walk - 1.2), r.range(0, 6), 0.8);
      if (kind === 'way' && r.chance(0.012)) lay(r.pick(['bones', 'skull', 'skeleton'] as PropKind[]), px + lx * wall * 0.8, y, pz + lz * wall * 0.8, r.range(0, 6), 0.2, false);
    }
    // Over each great chasm, beside the bridge: cages and chains hanging down into it from its roof.
    for (const sh of P.shafts.filter((q) => q.abyss)) {
      const r = R.fork(`abyss ${sh.s0}`), y = P.floor[sh.s0];
      for (let i = 0; i < 7; i++) {
        const a = r.range(0, Math.PI * 2), d = r.range(4, sh.r - 2.5), x = sh.x + Math.cos(a) * d, z = sh.z + Math.sin(a) * d;
        // (Not over a bridge: out over the drop.)
        let clear = true;
        for (let k = sh.s0; k < sh.s1 && clear; k++) if (Math.hypot(P.pts[k][0] - x, P.pts[k][1] - z) < 2.2) clear = false;
        if (clear) props.put(r.chance(0.4) ? 'hangingCage' : 'chain', new Vector3(x, y - r.range(2, 9), z), r.range(0, 6));
      }
    }
  }

  /**
   * The air of the deeps: embers going up from each brazier and dying; dust hanging in the air about the one on foot, glinting where
   * the light is; and mist lying in the deeps of the chasms, under the bridges, drifting.
   */
  private layAir() {
    const P = this.plan, T = paintsOf();
    // Embers: eight to each brazier, each going up from it over a couple of seconds, turned to the eye (`update`).
    const from = P.torches.filter((t) => t.kind === 'brazier').map((t) => new Vector3(t.x, t.y + 0.35, t.z));
    if (from.length) {
      const spark = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
      spark.colorNode = (texture(T.puff, uv()).a as N).mul(vec3(2.4, 1.1, 0.35));
      const mesh = new InstancedMesh(new PlaneGeometry(1, 1), spark, from.length * 8);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.embers = { mesh, from };
    }
    // Dust: some two hundred motes in the air about the one on foot, wrapped round as it goes.
    const dust = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
    dust.colorNode = (texture(T.puff, uv()).a as N).mul(vec3(0.07, 0.15, 0.2));
    this.motes = new InstancedMesh(new PlaneGeometry(1, 1), dust, 220);
    this.motes.frustumCulled = false;
    const r = new Rng(`deeps dust ${P.seed ?? P.pts.length}`);
    for (let i = 0; i < 220; i++) this.moteAt.push(new Vector3(r.range(-14, 14), r.range(0, 5), r.range(-14, 14)));
    this.group.add(this.motes);
    // Mist: low in each great chasm, two layers turning slowly; and along each chasm crossed on a bridge, under it.
    const mist = (opacity: number) => {
      const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
      // (Wisps of it, drifting slowly over each other: noise in the world's own frame, its patches thin out to nothing.)
      const at = vec3((positionWorld.x as N).mul(0.11), (positionWorld.z as N).mul(0.11), time.mul(0.035)), n = mx_fractal_noise_float(at, 3, 2, 0.5, 1) as N;
      m.colorNode = smoothNode(0.0, 0.55, n).mul(vec3(0.32, 0.52, 0.9).mul(opacity * 1.2));
      return m;
    };
    for (const sh of P.shafts.filter((q) => q.abyss)) for (const [dy, o] of [[2.5, 0.35], [7, 0.2]] as const) {
      const plane = new Mesh(new PlaneGeometry(2 * sh.r, 2 * sh.r).rotateX(-Math.PI / 2), mist(o));
      plane.position.set(sh.x, sh.y0 + dy, sh.z);
      this.group.add(plane);
    }
    for (const q of P.pieces.filter((x) => x.kind === 'chasm')) {
      const a = P.pts[q.s0], b = P.pts[q.s1 - 1], mid = Math.floor((q.s0 + q.s1) / 2), long = Math.hypot(b[0] - a[0], b[1] - a[1]) + 4, W = P.wide[mid] * 2;
      const plane = new Mesh(new PlaneGeometry(long, W).rotateX(-Math.PI / 2).rotateY(-Math.atan2(b[1] - a[1], b[0] - a[0])), mist(0.3));
      plane.position.set((a[0] + b[0]) / 2, P.floor[mid] - P.drop[mid] + 3, (a[1] + b[1]) / 2);
      this.group.add(plane);
    }
  }

  /** The chests: iron-bound wood, a lid on hinges along its back, turned to face the path. */
  private layChests() {
    const wood = new CaveMaterial({ color: 0x5a3b22, roughness: 0.8 }), band = new CaveMaterial({ color: 0x3b3530, roughness: 0.45, metalness: 0.7 });
    for (const m of [wood, band]) { m.lightsNode = lights([this.shared.lantern, this.shared.fire]); m.emissiveNode = vec3(0.06, 0.04, 0.02); }
    const body = new CylinderGeometry(1, 1, 1, 4).rotateY(Math.PI / 4), lidShape = new CylinderGeometry(0.42, 0.42, 1.0, 8, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(0, 0, 0.3);
    for (const c of this.plan.chests) {
      const g = new Group(), y = this.floorAt(c.s);
      const box = new Mesh(body, wood); box.scale.set(0.72, 0.55, 0.42); box.position.y = 0.275; box.castShadow = true;
      const strap = new Mesh(body, band); strap.scale.set(0.74, 0.56, 0.44); strap.position.y = 0.275; strap.scale.x = 0.1;
      const lid = new Group(), top = new Mesh(lidShape, wood); top.castShadow = true; lid.add(top); lid.position.set(0, 0.55, -0.3);
      g.add(box, strap, lid);
      g.position.set(c.x, y, c.z);
      g.rotation.y = Math.PI / 2 - c.face;
      this.group.add(g);
      this.chests.push({ lid, opened: false, open: 0, since: -1, at: new Vector3(c.x, y, c.z) });
    }
  }
  /** Each old lift: a platform of planks hung on four chains from a beam over the well, at the foot of the well to begin with. */
  private layLifts() {
    const wood = new CaveMaterial({ color: 0x4a3423, roughness: 0.85 }), chain = new CaveMaterial({ color: 0x3a3836, roughness: 0.5, metalness: 0.6 });
    for (const m of [wood, chain]) { m.lightsNode = lights([this.shared.lantern, this.shared.fire]); m.emissiveNode = vec3(0.05, 0.035, 0.02); }
    for (const l of this.plan.lifts) {
      const g = new Group(), w = 2 * 2.2;
      const deck = new Mesh(new CylinderGeometry(1, 1, 1, 4).rotateY(Math.PI / 4).scale(w * 0.7, 0.18, w * 0.7), wood);
      deck.castShadow = true;
      g.add(deck);
      for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const c = new Mesh(new CylinderGeometry(0.03, 0.03, 1, 5).translate(0, 0.5, 0), chain); c.position.set(cx * 1.4, 0, cz * 1.4); c.name = 'chain'; g.add(c); }
      g.position.set(l.x, l.y0, l.z);
      g.rotation.y = -l.turn;
      g.userData.lift = l;
      this.group.add(g);
      // (Waiting at the end come to first from the first door, the run ridden's own cave's, where one comes into the deeps: the old lift
      // a hundred and eighty metres deep, its head eight metres in from that door, had waited at its foot, and was half a minute coming.)
      const at = l.top < l.foot ? 1 : 0;
      this.platforms.push({ mesh: g, at });
      this.setLift(this.platforms.length - 1, at);
    }
  }
  /** A lift's platform set `at` of the way up its well (0 at its foot, 1 at its top), its chains reaching up to the beam over the well. */
  setLift(i: number, at: number) {
    const p = this.platforms[i], l = p.mesh.userData.lift as DeepsPlan['lifts'][number], y = l.y0 + (l.y1 - l.y0) * at, top = l.y1 + 4.5;
    p.at = at;
    p.mesh.position.y = y;
    for (const c of p.mesh.children) if (c.name === 'chain') c.scale.y = top - y;
  }

  /**
   * The light at a point facing `n`: the torches' that reach it (not through the rock between, as the line of sight's points within the
   * deeps' open space tell), and the dark's.
   */
  private lightAt(p: Vector3, n: Vector3, into: Color) {
    // (In the dark between the lights, not black but a deep cold blue: the rock seen as the eye comes used to the dark.)
    into.copy(DARK).add(COLD);
    // (And the coloured dark: teal here, violet there, as the place is.)
    const hue = valueNoise2(p.x * AMBIENT.scale, p.z * AMBIENT.scale, 31);
    into.r += AMBIENT.teal.r + (AMBIENT.violet.r - AMBIENT.teal.r) * hue; into.g += AMBIENT.teal.g + (AMBIENT.violet.g - AMBIENT.teal.g) * hue; into.b += AMBIENT.teal.b + (AMBIENT.violet.b - AMBIENT.teal.b) * hue;
    const from = p.clone().addScaledVector(n, 0.3), q = new Vector3();
    for (let i = 0; i < this.flameAt.length; i++) {
      // (A brazier's fire burns brighter and further than a torch: the deeps' halls are far broader than a dungeon's rooms.)
      const t = this.flameAt[i], big = this.plan.torches[i]?.kind === 'brazier', reach = big ? 24 : TORCH_REACH, power = big ? 2.6 : 1, d = t.distanceTo(p);
      if (d > reach) continue;
      const dir = t.clone().sub(p).divideScalar(Math.max(d, 1e-3)), face = Math.max(0, Math.min(1, n.dot(dir) * 0.8 + 0.2));
      if (face <= 0) continue;
      let seen = true;
      for (let i = 1, m = Math.ceil(d / 1.2); i < m && seen; i++) { q.lerpVectors(from, t, i / m); seen = this.spaceAt(q.x, q.y, q.z); }
      if (!seen) continue;
      const k = power * Math.min(2.2, 1.9 / (1 + (d / (big ? 2.2 : 1.3)) ** 2)) * smoothstep((reach - d) / 4) * face;
      into.r += TORCH_LIGHT.r * k; into.g += TORCH_LIGHT.g * k; into.b += TORCH_LIGHT.b * k;
    }
    // (And the crystals' cold light, nearer and fainter.)
    for (const g of this.glows) {
      const d = g.at.distanceTo(p);
      if (d > g.reach) continue;
      const dir = g.at.clone().sub(p).divideScalar(Math.max(d, 1e-3)), face = Math.max(0, Math.min(1, n.dot(dir) * 0.8 + 0.2));
      // (One that reaches far, the light up from a chasm's floor, not through the rock into the passages about it, as a torch's.)
      if (g.reach > 10) { let seen = true; for (let i = 1, m = Math.ceil(d / 1.5); i < m && seen; i++) { q.lerpVectors(from, g.at, i / m); seen = this.spaceAt(q.x, q.y, q.z); } if (!seen) continue; }
      const k = g.power * face * smoothstep((g.reach - d) / 2) / (1 + (d / (g.fall ?? 1.6)) ** 2);
      into.r += g.color.r * k; into.g += g.color.g * k; into.b += g.color.b * k;
    }
    return into;
  }
  /** The light worked into each point of a shape, yielding every hundred and twenty-eight points (`steps`). */
  private *bake(s: Shape): Generator<void, void, void> {
    const p = new Vector3(), n = new Vector3(), c = new Color();
    for (let i = 0; i < s.count; i++) {
      p.fromArray(s.pos, i * 3); n.fromArray(s.nor, i * 3); this.lightAt(p, n, c); s.light[i * 3] = c.r; s.light[i * 3 + 1] = c.g; s.light[i * 3 + 2] = c.b;
      if ((i & 127) === 127) yield;
    }
  }

  // ------------------------------------------------------------------------------------------------------------------- walking them

  /** The floor at `s` along the line (a fraction of the way from one metre to the next): between them, as the line rises or falls. */
  floorAt(s: number): number {
    const P = this.plan, k = Math.max(0, Math.min(P.pts.length - 1, Math.floor(s))), f = s - k;
    if (!this.joined(k) || this.liftPair(k)) return P.floor[k];
    return P.floor[k] + (P.floor[k + 1] - P.floor[k]) * f;
  }
  /** The floor under a point near `s` along the line, `y` high (where it stands, for which turn of a stair it is over). */
  groundAt(x: number, z: number, y: number, s: number): number { const a = this.place(x, z, y, s); return this.floorAt(a.k + Math.max(0, Math.min(1, a.t))); }
  /** Whether the line's `k`th metre and the next are a lift's top and foot (one above the other: not walked from one to the other). */
  private liftPair(k: number): boolean { return this.plan.lifts.some((l) => Math.min(l.top, l.foot) === k); }
  /**
   * Where a point lies along the line, from about `hint` (twelve metres either way): the stretch it is nearest, judged by its height as
   * well (`y`, where it stands), so that on a stair round a shaft it is the turn it is on, not the one over or under it; how far along
   * that stretch (`t`, past its ends where it is beyond the line's), and how far to its left.
   */
  private place(x: number, z: number, y: number, hint: number): { k: number; t: number; lat: number } {
    const P = this.plan;
    let best = Infinity, out = { k: Math.max(0, Math.min(P.pts.length - 2, Math.round(hint))), t: 0, lat: 0 };
    for (const k of this.around(hint, 12)) {
      if (!this.joined(k) || this.liftPair(k)) continue;
      const [ax, az] = P.pts[k], [bx, bz] = P.pts[k + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      let t = ((x - ax) * dx + (z - az) * dz) / L2;
      const raw = t;
      t = Math.max(0, Math.min(1, t));
      const px = ax + dx * t, pz = az + dz * t, fy = P.floor[k] + (P.floor[k + 1] - P.floor[k]) * t, L = Math.sqrt(L2);
      const lat = (-(x - px) * dz + (z - pz) * dx) / L, d = Math.hypot(x - px, z - pz) + 1.5 * Math.abs(y - fy);
      if (d < best) { best = d; out = { k, t: this.doors.some((o) => (o.out < 0 && k === o.s && raw < 0) || (o.out > 0 && k === o.s - 1 && raw > 1)) ? raw : t, lat }; }
    }
    return out;
  }
  /**
   * A step on foot from (`x0`, `z0`) toward (`x1`, `z1`), `y` high, from about `s` along the line, its body `r` across: where it comes
   * to and how far along the line that is; kept within the breadth that may be walked there and out of the pillars and the fallen stone.
   * Past the line's first metre or its last, out of the deeps (`out`: 0 at the first door, 1 at the second), into the dungeon there.
   */
  walk(x0: number, z0: number, x1: number, z1: number, y: number, s: number, r: number): { x: number; z: number; s: number; out?: number } {
    const P = this.plan;
    // (On a lift that carries them, kept on it; not while it only comes to their floor, called from along the way.)
    if (this.carry?.with) { const l = P.lifts[this.carry.i]; return { x: l.x, z: l.z, s }; }
    // (Not onto its well while it is still coming: held at the edge, as one waiting for it.)
    if (this.carry) { const l = P.lifts[this.carry.i]; if (Math.hypot(x1 - l.x, z1 - l.z) < LIFT.well + 0.4 && Math.hypot(x1 - l.x, z1 - l.z) < Math.hypot(x0 - l.x, z0 - l.z)) return { x: x0, z: z0, s }; }
    // (What may be walked is every stretch of the line about this far along it, at this height, and as far either side of it as may be
    // walked there, its ends rounded: so a corner, a stair's landing, is walked round, not caught on. Of the stretches the step lands in,
    // the one whose line it is nearest; landing in none, put back to the edge of the nearest.)
    let inside: { k: number; t: number; score: number } | null = null, near: { k: number; t: number; px: number; pz: number; d: number; room: number; raw: number } | null = null;
    for (const k of this.around(s, 12)) {
      if (!this.joined(k) || this.liftPair(k)) continue;
      const [ax, az] = P.pts[k], [bx, bz] = P.pts[k + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, raw = ((x1 - ax) * dx + (z1 - az) * dz) / L2, t = Math.max(0, Math.min(1, raw));
      const fy = P.floor[k] + (P.floor[k + 1] - P.floor[k]) * t;
      if (Math.abs(y - fy) > 2.2) continue;
      const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x1 - px, z1 - pz);
      // (Past either end of the stretch, its rounding no broader than the line is as far on as it reaches: at a chamber's end, where it
      // narrows to a passage in a few metres, the last broad stretch's rounding had reached on over the narrowing, and the rock of the
      // chamber's end wall was walked through (asked: "unfinished wall that player can walk through").)
      let breadth = P.walk[k] + (P.walk[k + 1] - P.walk[k]) * t;
      const past = (raw - 1) * Math.sqrt(L2), before = -raw * Math.sqrt(L2);
      if (past > 0) for (let j = k + 2; j <= k + 1 + Math.ceil(past) && this.joined(j - 1); j++) breadth = Math.min(breadth, P.walk[j]);
      if (before > 0) for (let j = k - 1; j >= k - Math.ceil(before) && this.joined(j); j--) breadth = Math.min(breadth, P.walk[j]);
      const room = Math.max(0.25, breadth - r * 0.5);
      // (Of those it is in, the one whose line it is nearest: in a broad chamber it is in many, and taken as the one nearest where it was
      // along the line, it was never further along at all. The turns of a stair are told apart by their heights, above.)
      const score = d + 0.02 * (this.apart(k, s) + (this.lineAt(s) === this.lineOf[k] ? t : 0));
      if (d <= room && (!inside || score < inside.score)) inside = { k, t, score };
      if (!near || d - room < near.d - near.room) near = { k, t, px, pz, d, room, raw };
    }
    if (!near) return { x: x0, z: z0, s };
    // (Out past a door's metre: into the dungeon there, which door it is said.)
    if (!inside) for (let i = 0; i < this.doors.length; i++) {
      const o = this.doors[i];
      if ((o.out < 0 && near.k === o.s && near.raw < -0.3) || (o.out > 0 && near.k === o.s - 1 && near.raw > 1.3)) return { x: x1, z: z1, s: o.s, out: i };
    }
    let x = x1, z = z1, at = inside ? inside.k + inside.t : near.k + near.t;
    if (!inside) { const u = near.room / Math.max(near.d, 1e-6); x = near.px + (x1 - near.px) * u; z = near.pz + (z1 - near.pz) * u; }
    // (Out of what stands in the way: put back to its edge, along the line from its middle.)
    for (const p of P.posts) {
      if (y < p.y0 - 1 || y > p.y1) continue;
      const ox = x - p.x, oz = z - p.z, d = Math.hypot(ox, oz), need = p.r + r;
      if (d < need) { const u = d > 1e-3 ? need / d : 0; x = u ? p.x + ox * u : x0; z = u ? p.z + oz * u : z0; }
    }
    if (!inside && Math.hypot(x - x0, z - z0) < 1e-4) at = s;
    return { x, z, s: at };
  }

  /** The lift being ridden, if one is: which, from which end to which (0 its foot, 1 its top), and whether it carries one on foot. */
  private carry: { i: number; to: number; with: boolean } | null = null;
  private stood = 0;
  /**
   * The lift one was just carried by, not to carry them again until they have stepped off it: stood still on it once there, as one does
   * looking about, they were carried straight back.
   */
  private leaving = -1;
  /**
   * The lifts a moment on, `dt`, one on foot at `x`, `z`, `y` and `s` along the line (none, `null`): a lift comes to the level of one
   * coming to it, from `LIFT.call` metres along the way off (on its floor, and on the lift's side of it), and, stood on for a moment, carries them to its other end. Gives back where
   * the one carried now is (its floor, and how far along the line it will be once off), while it is carried; and what is said of it as it
   * begins to move. (Asked: "the lift to the depths should come towards the floor players is coming from already before player reaches
   * the lift": it had been called only from within three metres of its well, and was waited for there.)
   */
  stepLifts(dt: number, at: { x: number; z: number; y: number; s?: number } | null): { y: number; s: number; said?: string } | null {
    const P = this.plan;
    if (this.carry) {
      const c = this.carry, l = P.lifts[c.i], p = this.platforms[c.i], span = Math.max(1, l.y1 - l.y0), step = ((c.with ? LIFT.carried : LIFT.empty) * dt) / span;
      const next = c.to > p.at ? Math.min(c.to, p.at + step) : Math.max(c.to, p.at - step);
      this.setLift(c.i, next);
      const y = l.y0 + (l.y1 - l.y0) * next, s = c.to ? l.top : l.foot;
      if (next === c.to) { const was = c.with; this.carry = null; this.stood = 0; if (was) this.leaving = c.i; return was ? { y, s } : null; }
      return c.with ? { y, s } : null;
    }
    if (!at) return null;
    for (let i = 0; i < P.lifts.length; i++) {
      const l = P.lifts[i], d = Math.hypot(at.x - l.x, at.z - l.z), level = Math.abs(at.y - l.y1) < Math.abs(at.y - l.y0) ? 1 : 0, p = this.platforms[i];
      if (this.leaving === i) { if (d > 2.5) this.leaving = -1; else continue; }
      // (Coming to it along the way, on the floor of its top or its foot, or beside its well: not where one is, called to it.)
      // (Its side: before its top, coming down the way; past its foot, coming back up it. A side way off there is counted by its distance
      // along the lines, `apart`.)
      const end = level ? l.top : l.foot, coming = at.s !== undefined && this.apart(at.s, end) < LIFT.call && Math.abs(at.y - (level ? l.y1 : l.y0)) < 3;
      if (d > 3 && !coming) continue;
      if (Math.abs(p.at - level) > 1e-3) { this.carry = { i, to: level, with: false }; return null; }
      if (d > 3) continue;
      if (d < 1.2) { this.stood += dt; if (this.stood > 0.6) { this.carry = { i, to: 1 - level, with: true }; return { y: at.y, s: level ? l.top : l.foot, said: level ? 'The lift goes down' : 'The lift goes up' }; } }
      else this.stood = 0;
    }
    return null;
  }
  /** Whether one on foot is being carried by a lift now. */
  get carrying(): boolean { return !!this.carry?.with; }
  /** The metre of the line nearest a point (and, `y` given, at about its height), anywhere along it. */
  nearS(x: number, z: number, y?: number): number {
    const P = this.plan;
    let best = Infinity, at = 0;
    for (const k of this.near(x, z)) { const d = Math.hypot(x - P.pts[k][0], z - P.pts[k][1]) + (y === undefined ? 0 : 1.5 * Math.abs(y - P.floor[k])); if (d < best) { best = d; at = k; } }
    return at;
  }
  /** Whether a point is in sight of another: nothing but the deeps' open space between. */
  sees(a: Vector3, b: Vector3): boolean {
    const q = new Vector3(), n = Math.ceil(a.distanceTo(b) / 1.5);
    for (let i = 1; i < n; i++) { q.lerpVectors(a, b, i / n); if (!this.spaceAt(q.x, q.y, q.z)) return false; }
    return true;
  }
  /** The chests: each its body and its lid, and whether it is opened (and how far its lid is thrown back). */
  readonly chests: { lid: Group; opened: boolean; open: number; since: number; at: Vector3 }[] = [];
  /** A chest opened: its lid thrown back over a second (`update`). */
  openChest(i: number) { this.chests[i].opened = true; }
  /** As they were at first: the chests shut. */
  restock() {
    for (const c of this.chests) { c.opened = false; c.open = 0; c.since = -1; c.lid.rotation.x = 0; }
    this.seen.fill(0);
  }
  /** As far as it is seen from `s` along the line, either way: so far as the map has it. */
  see(s: number, far = 24) {
    // (Along the lines either way, and as far into a side way leaving near: its mouth seen, as it is passed.)
    for (const k of this.around(s, far)) this.seen[k] = 1;
  }
  /** What their plan in the corner is drawn from (`drawDeepsPlan`), with the walker at `x`, `z` facing `yaw`. */
  planOf(x: number, z: number, yaw: number): DeepsPlanOf {
    return {
      pts: this.plan.pts, links: this.links, kind: this.mapKind, seen: this.seen, doors: this.doors.map((d) => d.s),
      chests: this.chests.filter((c) => this.seen[this.nearS(c.at.x, c.at.z, c.at.y)]).map((c) => ({ x: c.at.x, z: c.at.z, opened: c.opened })),
      walker: { x, z, yaw },
    };
  }

  /** The piece at `s` along the line, and its name (none for a passage between). */
  pieceAt(s: number): Piece | undefined { return this.plan.pieces.find((q) => s >= q.s0 && s < q.s1); }

  // --------------------------------------------------------------------------------------------------------------------- each frame

  /** A frame on: the flames turned to the eye (`eye`, in the land's frame) and flickering. */
  update(seconds: number, eye: Vector3, at?: Vector3) {
    this.stepAir(seconds, eye, at);
    // (A chest's lid thrown back over most of a second from the frame it is opened in.)
    for (const c of this.chests) if (c.opened && c.open < 1) { if (c.since < 0) c.since = seconds; c.open = Math.min(1, (seconds - c.since) / 0.9); c.lid.rotation.x = -1.85 * smoothstep(c.open); }
    this.flicker.value = 0.92 + 0.08 * Math.sin(seconds * 9.1) * Math.sin(seconds * 3.7 + 1);
    const q = new Quaternion(), s = new Vector3();
    this.flameAt.forEach((f, i) => {
      q.setFromAxisAngle(UP, Math.atan2(eye.x - f.x, eye.z - f.z));
      const h = 0.55 + 0.12 * Math.sin(seconds * 13 + i * 2.3);
      s.set(0.32, h, 0.32);
      this.flames.setMatrixAt(i, this.m4.compose(f, q, s));
    });
    this.flames.count = this.flameAt.length;
    this.flames.instanceMatrix.needsUpdate = true;
  }

  /** The embers and the dust a moment on, each turned to the eye. */
  private stepAir(seconds: number, eye: Vector3, at?: Vector3) {
    const q = new Quaternion(), s = new Vector3(), p = new Vector3(), look = (x: number, z: number) => q.setFromAxisAngle(UP, Math.atan2(eye.x - x, eye.z - z));
    if (this.embers) {
      const { mesh, from } = this.embers;
      from.forEach((f, b) => {
        for (let i = 0; i < 8; i++) {
          const t = (seconds * 0.45 + i / 8 + b * 0.137) % 1, sway = Math.sin(seconds * 2.3 + i * 1.7 + b) * 0.25 * t;
          p.set(f.x + sway + Math.sin(i * 2.4) * 0.15, f.y + t * 2.6, f.z + Math.cos(seconds * 1.9 + i) * 0.2 * t);
          s.setScalar(0.07 * (1 - t));
          mesh.setMatrixAt(b * 8 + i, this.m4.compose(p, look(p.x, p.z), s));
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (this.motes && at) {
      this.moteAt.forEach((m, i) => {
        // (Hanging about the one on foot, wrapped round within fourteen metres of it, drifting.)
        const wrapTo = (v: number, c: number) => c + ((((v - c + 14) % 28) + 28) % 28) - 14;
        p.set(wrapTo(m.x + Math.sin(seconds * 0.1 + i) * 0.6, at.x), at.y + m.y + Math.sin(seconds * 0.23 + i * 0.7) * 0.3, wrapTo(m.z + Math.cos(seconds * 0.08 + i * 1.3) * 0.6, at.z));
        s.setScalar(0.05 + 0.03 * Math.sin(i * 3.1));
        this.motes!.setMatrixAt(i, this.m4.compose(p, look(p.x, p.z), s));
      });
      this.motes.instanceMatrix.needsUpdate = true;
      this.motes.visible = true;
    } else if (this.motes) this.motes.visible = false;
  }

  // ------------------------------------------------------------------------------------------------ what the game's body walks on

  /**
   * What is solid of the deeps for the game's own body, as one mesh in the world (for `WorldColliders`): not the stone as it is drawn,
   * which is open over the chasms and the shafts and has its seams, but the floor of each stretch of the line as broad as may be walked
   * there, sloping as it rises and falls, with a rail either side of it a little over a head high, as the downhill game's `walk` kept one
   * on foot within that breadth: so the body keeps to the ways, up and down the stairs and over the bridges, and does not fall into a
   * chasm. A rail is left out where another stretch may be walked just past it, at about its height: where a side way leaves, at the
   * inside of a bend, in a chamber whose stretches lie side by side. Each line's end is closed but at a door, where the dungeon's own
   * corridor goes on, and where a side way leaves from or comes back into another (it begins and ends inside that one's breadth). Not
   * from a lift's top to its foot: the lift carries one between them (`stepLifts`). And what stands in the way, a post of six sides.
   */
  solid(): BufferGeometry {
    const P = this.plan, pos: number[] = [], index: number[] = [], RAIL = 2.6;
    const put = (x: number, y: number, z: number) => { pos.push(x, y, z); return pos.length / 3 - 1; };
    const quad = (a: number, b: number, c: number, d: number) => index.push(a, b, c, b, d, c);
    // (Each metre's left, from the line about it: the strip's edges meet from one stretch to the next.)
    const left = (k: number): [number, number] => { const [dx, dz] = this.dirAt(k); return [-dz, dx]; };
    const edge = (k: number, side: number, w = P.walk[k]): [number, number] => { const [lx, lz] = left(k); return [P.pts[k][0] + lx * w * side, P.pts[k][1] + lz * w * side]; };
    /** Whether a point at height `y` lies within another stretch's breadth (not `k`'s own, nor its neighbours'). */
    const walkedPast = (x: number, z: number, y: number, k: number) => {
      for (const j of this.near(x, z)) {
        if (!this.joined(j) || this.liftPair(j) || (this.lineOf[j] === this.lineOf[k] && Math.abs(j - k) <= 2)) continue;
        const [ax, az] = P.pts[j], [bx, bz] = P.pts[j + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
        const fy = P.floor[j] + (P.floor[j + 1] - P.floor[j]) * t, w = P.walk[j] + (P.walk[j + 1] - P.walk[j]) * t;
        if (Math.abs(fy - y) < 1.6 && Math.hypot(x - (ax + dx * t), z - (az + dz * t)) < w - 0.05) return true;
      }
      return false;
    };
    for (let k = 0; k + 1 < P.pts.length; k++) {
      if (!this.joined(k) || this.liftPair(k)) continue;
      const fa = P.floor[k], fb = P.floor[k + 1], [lax, laz] = edge(k, 1), [rax, raz] = edge(k, -1), [lbx, lbz] = edge(k + 1, 1), [rbx, rbz] = edge(k + 1, -1);
      quad(put(lax, fa, laz), put(rax, fa, raz), put(lbx, fb, lbz), put(rbx, fb, rbz));
      for (const side of [1, -1]) {
        const [ax, az] = side > 0 ? [lax, laz] : [rax, raz], [bx, bz] = side > 0 ? [lbx, lbz] : [rbx, rbz], [lx, lz] = left(k);
        // (Looked for just outside the rail's middle: walked there too, no rail.)
        if (walkedPast((ax + bx) / 2 + lx * side * 0.35, (az + bz) / 2 + lz * side * 0.35, (fa + fb) / 2, k)) continue;
        quad(put(ax, fa - 0.3, az), put(bx, fb - 0.3, bz), put(ax, fa + RAIL, az), put(bx, fb + RAIL, bz));
      }
    }
    // The ends closed: across each line's first and last metre, but at a door, and where it leaves from or comes back into another.
    const doorAt = new Set(this.doors.map((d) => d.s));
    const cap = (k: number) => {
      const [ax, az] = edge(k, 1, P.walk[k] + 0.2), [bx, bz] = edge(k, -1, P.walk[k] + 0.2), f = P.floor[k];
      quad(put(ax, f - 0.3, az), put(bx, f - 0.3, bz), put(ax, f + RAIL, az), put(bx, f + RAIL, bz));
    };
    for (const l of this.lines) {
      if (!doorAt.has(l.s0) && l.from < 0) cap(l.s0);
      if (!doorAt.has(l.s1 - 1) && l.to === undefined) cap(l.s1 - 1);
    }
    // (About a lift's well at its top and its foot: walls on the three sides the way does not come from, the platform's breadth out from
    // the well's middle; the platform itself rides with the lift, `liftSolid`. A wall across the way's end, through the well's middle,
    // stood where the lift sets one down: put out of it into the well, they fell, were put back, and fell again.)
    for (const l of P.lifts) for (const k of [l.top, l.foot]) {
      const n = k === Math.min(l.top, l.foot) ? k - 1 : k + 1, [ox, oz] = [P.pts[n][0] - l.x, P.pts[n][1] - l.z], ol = Math.hypot(ox, oz) || 1, o = [ox / ol, oz / ol], sd = [-o[1], o[0]];
      const f = P.floor[k], W = LIFT.well;
      const wall = (ax: number, az: number, bx: number, bz: number) => quad(put(ax, f - 0.3, az), put(bx, f - 0.3, bz), put(ax, f + RAIL, az), put(bx, f + RAIL, bz));
      const at = (u: number, v: number): [number, number] => [l.x + o[0] * u + sd[0] * v, l.z + o[1] * u + sd[1] * v];
      wall(...at(-W, -W), ...at(-W, W));
      for (const v of [-W, W]) wall(...at(-W, v), ...at(W * 0.6, v));
    }
    const SIDES = 6;
    for (const q of P.posts) {
      if (q.y1 - q.y0 < 0.5) continue;
      const out = q.r / Math.cos(Math.PI / SIDES), first = pos.length / 3;
      for (const y of [q.y0, q.y1]) for (let i = 0; i < SIDES; i++) { const a = (i / SIDES) * Math.PI * 2; put(q.x + Math.cos(a) * out, y, q.z + Math.sin(a) * out); }
      for (let i = 0; i < SIDES; i++) { const a = first + i, b = first + ((i + 1) % SIDES); quad(a, b, a + SIDES, b + SIDES); }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(index);
    return g;
  }
  /** Whether a point is within the deeps, where one on foot may be: in their open space, or over a stretch's floor and under its roof. */
  holds(x: number, y: number, z: number): boolean {
    if (this.spaceAt(x, y + 0.5, z)) return true;
    const P = this.plan;
    for (const k of this.near(x, z)) if (Math.hypot(x - P.pts[k][0], z - P.pts[k][1]) < P.walk[k] + 1.5 && y > P.floor[k] - 3 && y < P.floor[k] + P.roof[k]) return true;
    return false;
  }
  /**
   * Where one on foot fallen from the ways (deeper than three metres under the floor of the stretch nearest them) is put back: on that
   * stretch's floor, on its line; none if they have not fallen. (The rails keep the body on the ways; this is for whatever slips past.)
   */
  rescue(x: number, y: number, z: number): Vector3 | null {
    // (The stretch nearest by its height too: at a lift its top and its foot are one point, and a stair round a shaft passes over itself;
    // judged by where it lies alone, one come down a lift to its foot was put back at its top.)
    const s = this.nearS(x, z, y), f = this.plan.floor[s];
    if (y > f - 3 || Math.hypot(x - this.plan.pts[s][0], z - this.plan.pts[s][1]) > 30) return null;
    return new Vector3(this.plan.pts[s][0], f + 0.05, this.plan.pts[s][1]);
  }
  /** A lift's platform as it now stands, for the body to stand on: its floor, the well's breadth less a little, in the world. */
  liftSolid(i: number): BufferGeometry {
    const l = this.plan.lifts[i], y = l.y0 + (l.y1 - l.y0) * this.platforms[i].at, w = LIFT.well - 0.15, pos: number[] = [];
    for (const [a, b] of [[-w, -w], [w, -w], [-w, w], [w, w]]) pos.push(l.x + a, y, l.z + b);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setIndex([0, 2, 1, 1, 2, 3]);
    return g;
  }
  /** Where each lift's platform now is (0 at its foot, 1 at its top). */
  get liftsAt(): number[] { return this.platforms.map((p) => p.at); }
  /** Where the lift that carries one now is (the middle of its platform, its floor), while it does. */
  get carried(): Vector3 | null {
    if (!this.carry?.with) return null;
    const l = this.plan.lifts[this.carry.i], p = this.platforms[this.carry.i];
    return new Vector3(l.x, l.y0 + (l.y1 - l.y0) * p.at, l.z);
  }
  /** One on foot stepping from `from` to `to` kept off a lift's well while the lift is still coming to them (as the downhill game's `walk` held them). */
  keepOff(to: Vector3, from: Vector3): void {
    if (!this.carry || this.carry.with) return;
    const l = this.plan.lifts[this.carry.i], d = Math.hypot(to.x - l.x, to.z - l.z);
    if (d < LIFT.well + 0.4 && d < Math.hypot(from.x - l.x, from.z - l.z)) { to.x = from.x; to.z = from.z; }
  }
  /** Where the line is nearest a point (and its floor there), for a script: the metre, and how far off. */
  nearest(x: number, z: number, y?: number): { s: number; d: number } {
    const s = this.nearS(x, z, y);
    return { s, d: Math.hypot(x - this.plan.pts[s][0], z - this.plan.pts[s][1]) };
  }

  /** Lets go of what it made. */
  dispose() {
    this.group.traverse((o) => { const m = o as Mesh; if (m.isMesh) { m.geometry.dispose(); for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.dispose(); } });
  }
}
