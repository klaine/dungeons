/**
 * A cave in the world's land, drawn, and the dungeon it leads into (`core/cave.ts`, `core/dungeon.ts`): its mound and rock face over the
 * hole cut in the land behind its mouth, the camp before it, the tunnel and the dungeon, with its torches, what stands in it and the
 * chest in its last room. Brought from the downhill game (klaine/horsemountain, `game/slopeDungeon.ts`, the `Cave` there), less what was
 * the skiing's: the ski rack, the horse left at it, the orcs' ways, the snow on the mound.
 *
 * The cave and the dungeon are lit by their torches, worked out once for each point of the walls, floors and roofs (`bake`) and
 * flickering, and by the day coming in at the mouth, not by the sun or the sky: only the light carried in (`lantern`) and the campfire's
 * fall on them besides. The body walks it as it walks anything else (`solid`, one mesh in the world's coordinates for `WorldColliders`).
 *
 * Inside, its own frame (`frame`): across the way in to its left (x), up, and in (z); its heights the world's.
 */
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DodecahedronGeometry, DoubleSide,
  DataTexture, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, NearestFilter, type Object3D, PlaneGeometry, PointLight, Quaternion, RepeatWrapping, RGBAFormat,
  SphereGeometry, SRGBColorSpace, Texture, Vector3,
} from 'three';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import { attribute, float, lights, mix, normalWorld, positionWorld, select, sin, texture, time, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Rng, valueNoise2 } from '../core/rng';
import { CAVE, type CaveSite, dungeonOf, floorAt, type HeightAt, HOLE_HALF, MOUND_HALF, sitePoint, siteLocal } from '../core/cave';
import { DROP, DUNGEON, type Layout, WAYS } from '../core/dungeon';
import type { DungeonPlanOf } from '../maps/underPlan';
import { type PropKind, Props, type Stuff } from './dungeonProps';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smooth = (t: number) => { const u = clamp(t, 0, 1); return u * u * (3 - 2 * u); };
const UP = new Vector3(0, 1, 0);

// ------------------------------------------------------------------------------------------------------------------ what it is made of

/** Smooth noise that repeats every `period` squares either way, for pictures that tile. */
function tileNoise(x: number, y: number, period: number, seed: number): number {
  const h = (i: number, j: number) => { let n = (((i % period) + period) % period) * 374761393 + (((j % period) + period) % period) * 668265263 + seed * 2246822519; n = (n ^ (n >>> 13)) * 1274126177; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const xi = Math.floor(x), yi = Math.floor(y), u = smooth(x - xi), v = smooth(y - yi);
  return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v;
}
const fbm = (x: number, y: number, period: number, seed: number, octaves = 4) => {
  let s = 0, a = 0.5, f = 1, w = 0;
  for (let o = 0; o < octaves; o++) { s += a * tileNoise(x * f, y * f, period * f, seed + o * 17); w += a; a *= 0.5; f *= 2; }
  return s / w;
};

interface Paint { map: Texture; normal: Texture }
/** A picture of `size` points square, from what each point's colour (0 to 1) and height are: its colours, and its normals from its heights. */
function painted(size: number, point: (x: number, y: number) => [number, number, number, number], bump: number): Paint {
  const colour = document.createElement('canvas'), normal = document.createElement('canvas');
  colour.width = colour.height = normal.width = normal.height = size;
  const ci = new ImageData(size, size), ni = new ImageData(size, size), heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [r, g, b, h] = point(x, y), k = (y * size + x) * 4;
    ci.data[k] = 255 * clamp(r, 0, 1); ci.data[k + 1] = 255 * clamp(g, 0, 1); ci.data[k + 2] = 255 * clamp(b, 0, 1); ci.data[k + 3] = 255;
    heights[y * size + x] = h;
  }
  const H = (x: number, y: number) => heights[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * bump, dy = (H(x, y + 1) - H(x, y - 1)) * bump, l = Math.hypot(dx, dy, 1), k = (y * size + x) * 4;
    ni.data[k] = 255 * (0.5 - (0.5 * dx) / l); ni.data[k + 1] = 255 * (0.5 + (0.5 * dy) / l); ni.data[k + 2] = 255 * (0.5 + 0.5 / l); ni.data[k + 3] = 255;
  }
  colour.getContext('2d')!.putImageData(ci, 0, 0);
  normal.getContext('2d')!.putImageData(ni, 0, 0);
  const tex = (c: HTMLCanvasElement, srgb: boolean) => { const t = new CanvasTexture(c); t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = SRGBColorSpace; return t; };
  return { map: tex(colour, true), normal: tex(normal, false) };
}

/**
 * Stone in courses, `rows` to the picture, each course of blocks of their own lengths (a share of the picture between `short` and
 * `long`), each block a little its own colour about `tone`, bevelled into mortar; worn and pitted all over.
 */
function masonry(size: number, rows: number, short: number, long: number, tone: [number, number, number], rng: Rng): Paint {
  const courses = Array.from({ length: rows }, () => {
    const lengths: number[] = [];
    let sum = 0;
    while (sum < 1 - short) { const l = rng.range(short, long); lengths.push(l); sum += l; }
    const cuts = [0];
    lengths.forEach((l) => cuts.push(cuts[cuts.length - 1] + l / sum));
    return { cuts, shift: rng.range(0, 1), tones: lengths.map(() => [rng.range(0.82, 1.15), rng.range(-0.04, 0.04)] as [number, number]) };
  });
  const seed = rng.int(0, 9999), mortar = 0.012 * rows, bevel = 0.05 * rows;
  return painted(size, (px, py) => {
    const u = px / size, v = py / size, row = Math.min(rows - 1, Math.floor(v * rows)), c = courses[row];
    const x = (u + c.shift) % 1, b = c.cuts.findIndex((cut, i) => x >= cut && x < c.cuts[i + 1]), k = Math.max(0, b);
    const inRow = v * rows - row, edge = Math.min(inRow, 1 - inRow, ((x - c.cuts[k]) * rows) / 1.2, ((c.cuts[k + 1] - x) * rows) / 1.2);
    const n = fbm(u * 16, v * 16, 16, seed), pit = fbm(u * 64, v * 64, 64, seed + 5, 2);
    if (edge < mortar) { const m = 0.32 + 0.1 * n; return [m, m * 0.97, m * 0.93, 0]; }
    const [lit, warm] = c.tones[k], s = lit * (0.78 + 0.35 * n) * (0.88 + 0.12 * smooth((edge - mortar) / bevel)) * (pit < 0.22 ? 0.93 : 1);
    return [tone[0] * s + warm, tone[1] * s, tone[2] * s - warm, 0.35 + 0.65 * smooth((edge - mortar) / bevel) + 0.25 * n - (pit < 0.22 ? 0.1 : 0)];
  }, 3.2);
}

/** Bare rock: grey-brown, banded and cracked. */
function rockPaint(size: number, tone: [number, number, number], seed: number): Paint {
  return painted(size, (px, py) => {
    const u = px / size, v = py / size, n = fbm(u * 6, v * 6, 6, seed, 5), crack = Math.abs(fbm(u * 10, v * 10, 10, seed + 3, 3) - 0.5);
    const band = 0.06 * Math.sin((v + 0.3 * n) * Math.PI * 10), fine = fbm(u * 24, v * 24, 24, seed + 4, 3), s = (0.74 + 0.3 * n + 0.18 * fine + band) * (crack < 0.012 ? 0.72 : 1);
    return [tone[0] * s, tone[1] * s, tone[2] * s, n + 0.5 * fine + (crack < 0.012 ? -0.2 : 0)];
  }, 5);
}

/** Packed earth and grit, a cave's floor. */
function earthPaint(size: number, seed: number): Paint {
  return painted(size, (px, py) => {
    const u = px / size, v = py / size, n = fbm(u * 8, v * 8, 8, seed, 4), grit = tileNoise(u * 120, v * 120, 120, seed + 1);
    const s = 0.62 + 0.4 * n + (grit > 0.8 ? 0.18 : grit < 0.12 ? -0.12 : 0);
    return [0.36 * s, 0.31 * s, 0.26 * s, n + (grit > 0.8 ? 0.3 : 0)];
  }, 3);
}

/** Wood, its grain along the picture's height. */
function woodPaint(size: number, tone: [number, number, number], seed: number): Paint {
  return painted(size, (px, py) => {
    const u = px / size, v = py / size, grain = fbm(u * 24, v * 3, 24, seed, 3), ring = 0.5 + 0.5 * Math.sin((u * 24 + grain * 6) * Math.PI);
    const s = 0.75 + 0.25 * ring + 0.15 * (grain - 0.5);
    return [tone[0] * s, tone[1] * s, tone[2] * s, ring * 0.6 + grain * 0.4];
  }, 2);
}

/** A tongue of flame, white at its root to orange and gone at its tip: for fire drawn added to what lies behind it. */
function flamePicture(): Texture {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d')!;
  const img = g.createImageData(64, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) {
    const u = (x - 31.5) / 32, v = 1 - y / 127, w = 0.95 * (1 - v) ** 0.6 * Math.min(1, v * 5 + 0.2), d = Math.abs(u) / Math.max(0.02, w);
    const a = clamp(1 - d, 0, 1) ** 1.4 * clamp(1.2 - v, 0, 1), heat = a * (1 - 0.6 * v), k = (y * 64 + x) * 4;
    img.data[k] = 255 * clamp(heat * 1.4, 0, 1); img.data[k + 1] = 255 * clamp(heat * heat * 1.1, 0, 1); img.data[k + 2] = 255 * clamp(heat ** 3 * 0.8, 0, 1); img.data[k + 3] = 255 * a;
  }
  g.putImageData(img, 0, 0);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** A soft round puff, for smoke and glow. */
function puffPicture(): Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!, grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.5, 'rgba(255,255,255,0.45)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

let paints: { wall: Paint; floor: Paint; rock: Paint; earth: Paint; wood: Paint; bark: Paint; flame: Texture; puff: Texture } | null = null;
/** The pictures everything here is painted with, made once (when the first cave is made) and kept for every cave after. */
export const paintsOf = () => {
  if (paints) return paints;
  // (Without a page, as when a tool walks the caves in Node (`tools/caves.ts`), there is nothing to paint on and nothing is drawn:
  // blank pictures, so that the rest is made as on the page.)
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    const blank = (): Paint => ({ map: new Texture(), normal: new Texture() });
    return (paints = { wall: blank(), floor: blank(), rock: blank(), earth: blank(), wood: blank(), bark: blank(), flame: new Texture(), puff: new Texture() });
  }
  const rng = new Rng('dungeon paints');
  paints = {
    wall: masonry(512, 5, 0.13, 0.3, [0.52, 0.49, 0.45], rng.fork('wall')),
    floor: masonry(512, 3, 0.2, 0.45, [0.46, 0.44, 0.41], rng.fork('floor')),
    rock: rockPaint(512, [0.5, 0.47, 0.44], 11), earth: earthPaint(256, 5),
    wood: woodPaint(256, [0.5, 0.33, 0.19], 3), bark: woodPaint(128, [0.3, 0.22, 0.15], 8),
    flame: flamePicture(), puff: puffPicture(),
  };
  return paints;
};

/** What each stuff a prop is made of is painted with, and how it takes the light. */
export const STUFF_PAINT: Partial<Record<Stuff, 'wood' | 'wall' | 'rock' | 'earth'>> = { wood: 'wood', stone: 'wall', straw: 'earth', clay: 'rock' };
export const STUFF_LOOK: Record<Stuff, { color?: number; roughness: number; metalness?: number; side?: typeof DoubleSide }> = {
  wood: { roughness: 0.85 }, iron: { color: 0x55555c, roughness: 0.45, metalness: 0.7 }, stone: { color: 0xd0c8bc, roughness: 0.9 },
  bone: { color: 0xd8cfb8, roughness: 0.7 }, gold: { color: 0xffc040, roughness: 0.3, metalness: 1 }, cloth: { color: 0xf0f0f0, roughness: 0.95, side: DoubleSide },
  wax: { color: 0xeee2c4, roughness: 0.6 }, straw: { color: 0xffe0a0, roughness: 1 }, clay: { color: 0xd09070, roughness: 0.8 }, coal: { color: 0x201812, roughness: 1 },
  fungus: { color: 0xc8f0e0, roughness: 0.55 },
};

// ------------------------------------------------------------------------------------------------------------------------ shapes

/** A shape put together a triangle at a time: where each point is, which way it faces, where it is on its picture, its light. */
export class Shape {
  readonly pos: number[] = []; readonly nor: number[] = []; readonly uv: number[] = []; readonly light: number[] = []; readonly snow: number[] = []; readonly index: number[] = [];
  /** The floor each point stands over (`floor`, as it is laid): what the view from above cuts away a height over (`CUT`). */
  readonly ground: number[] = [];
  floor = 0;
  /** How far each point is of a second stone rather than the first (`mixed`, as it is laid): the deeps' natural rock and dressed stone. */
  readonly mix: number[] = [];
  mixed = 0;
  get count() { return this.pos.length / 3; }
  point(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, snow = 0): number {
    this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.uv.push(u, v); this.light.push(0, 0, 0); this.snow.push(snow); this.ground.push(this.floor); this.mix.push(this.mixed);
    return this.count - 1;
  }
  tri(a: number, b: number, c: number) { this.index.push(a, b, c); }
  /**
   * A flat piece from `o`, `nu` steps along `du` and `nv` along `dv` (each a whole side's length), facing `n`; its picture laid
   * `scale` metres to a repeat, from where it begins along it (`u0`, `v0`).
   */
  panel(o: Vector3, du: Vector3, dv: Vector3, n: Vector3, nu: number, nv: number, scale: number, u0 = 0, v0 = 0) {
    const first = this.count, lu = du.length(), lv = dv.length();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const p = o.clone().addScaledVector(du, i / nu).addScaledVector(dv, j / nv);
      this.point(p.x, p.y, p.z, n.x, n.y, n.z, (u0 + (lu * i) / nu) / scale, (v0 + (lv * j) / nv) / scale);
    }
    const flip = new Vector3().crossVectors(du, dv).dot(n) < 0;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = first + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      if (flip) { this.tri(a, c, b); this.tri(b, c, d); } else { this.tri(a, b, c); this.tri(b, d, c); }
    }
  }
  geometry(withLight: boolean, withSnow = false): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    if (withLight) { g.setAttribute('aLight', new BufferAttribute(new Float32Array(this.light), 3)); g.setAttribute('aFloor', new BufferAttribute(new Float32Array(this.ground), 1)); }
    if (withSnow) g.setAttribute('aSnow', new BufferAttribute(new Float32Array(this.snow), 1));
    if (withLight) g.setAttribute('aMix', new BufferAttribute(new Float32Array(this.mix), 1));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    return g;
  }
  /** Its normals found again from its triangles (where they were not laid by hand). */
  smoothNormals() {
    const n = new Float32Array(this.pos.length), p = this.pos, a = new Vector3(), b = new Vector3(), c = new Vector3();
    for (let i = 0; i < this.index.length; i += 3) {
      const [i0, i1, i2] = [this.index[i], this.index[i + 1], this.index[i + 2]];
      a.set(p[i0 * 3], p[i0 * 3 + 1], p[i0 * 3 + 2]); b.set(p[i1 * 3], p[i1 * 3 + 1], p[i1 * 3 + 2]); c.set(p[i2 * 3], p[i2 * 3 + 1], p[i2 * 3 + 2]);
      const f = b.sub(a).cross(c.sub(a));
      for (const k of [i0, i1, i2]) { n[k * 3] += f.x; n[k * 3 + 1] += f.y; n[k * 3 + 2] += f.z; }
    }
    for (let k = 0; k < n.length; k += 3) { const l = Math.hypot(n[k], n[k + 1], n[k + 2]) || 1; this.nor[k] = n[k] / l; this.nor[k + 1] = n[k + 1] / l; this.nor[k + 2] = n[k + 2] / l; }
  }
}

/** A torch on a wall: where its flame is (in the cave's own frame), and which way the wall faces. */
interface Torch { at: Vector3; facing: Vector3; kind: 'wall' | 'post' | 'candle' | 'brazier'; power: number }
/** Something in the way of one on foot, round, in the cave's own frame (across, along). */
interface Post { lat: number; t: number; r: number; horse?: boolean }

/** How far the body must keep from rock and from what stands about: its own half-breadth and a little over. */
const BODY = 0.3;
/**
 * A room's floor as the body can walk it, on a grid of a fifth of a metre (`Cave.floorOf`): each point free where the body keeps clear
 * of the rock about the room and of every post stood in it (a post's six-sided stone reaches a sixth past its radius at its corners).
 * Its ways in, and the spots it is to keep (where the chest is opened from), are to stay joined to one another as they were.
 */
class RoomFloor {
  static readonly G = 0.2;
  private readonly goals: number[] = [];
  /** The part of the floor each goal was in when it was kept (the goal it was reached from first), or -1. */
  private base: number[] = [];
  constructor(private readonly x0: number, private readonly t0: number, private readonly nx: number, private readonly nt: number, private readonly free: Uint8Array) {}
  cellOf(x: number, t: number): number {
    const i = Math.floor((x - this.x0) / RoomFloor.G), j = Math.floor((t - this.t0) / RoomFloor.G);
    return i >= 0 && j >= 0 && i < this.nx && j < this.nt ? j * this.nx + i : -1;
  }
  private carve(free: Uint8Array, p: Post) {
    const G = RoomFloor.G, R = p.r * 1.16 + BODY, i0 = Math.max(0, Math.floor((p.lat - R - this.x0) / G)), i1 = Math.min(this.nx - 1, Math.floor((p.lat + R - this.x0) / G));
    const j0 = Math.max(0, Math.floor((p.t - R - this.t0) / G)), j1 = Math.min(this.nt - 1, Math.floor((p.t + R - this.t0) / G));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (Math.hypot(this.x0 + (i + 0.5) * G - p.lat, this.t0 + (j + 0.5) * G - p.t) < R) free[j * this.nx + i] = 0;
  }
  /** Which part of the floor each of `cells` is in, on the floor `free`: the first of them it is joined to, or -1 where it is not free. */
  private parts(free: Uint8Array, cells: number[]): number[] {
    const label = new Int32Array(this.nx * this.nt).fill(-1), queue: number[] = [];
    for (const g of cells) {
      if (!free[g] || label[g] >= 0) continue;
      label[g] = g; queue.length = 0; queue.push(g);
      for (let q = 0; q < queue.length; q++) {
        const k = queue[q], i = k % this.nx, j = (k / this.nx) | 0;
        for (const m of [i > 0 ? k - 1 : -1, i < this.nx - 1 ? k + 1 : -1, j > 0 ? k - this.nx : -1, j < this.nt - 1 ? k + this.nx : -1]) if (m >= 0 && free[m] && label[m] < 0) { label[m] = g; queue.push(m); }
      }
    }
    return cells.map((g) => label[g]);
  }
  /** A post stood: the floor about it no longer free. */
  add(p: Post): void { this.carve(this.free, p); }
  /** A spot to be kept within reach of the ways in, if it is in the room and free. */
  keep(x: number, t: number): void {
    const k = this.cellOf(x, t);
    if (k < 0 || !this.free[k]) return;
    this.goals.push(k);
    this.base = this.parts(this.free, this.goals);
  }
  /** Whether `posts` stood would leave every way in and kept spot joined to those it was joined to, and the spots `also` (those in the room) joined to the first. */
  fits(posts: Post[], also: [number, number][] = []): boolean {
    const free = this.free.slice();
    for (const p of posts) this.carve(free, p);
    const extra = also.map(([x, t]) => this.cellOf(x, t)).filter((k) => k >= 0), now = this.parts(free, [...this.goals, ...extra]);
    for (let i = 0; i < this.goals.length; i++) {
      if (this.base[i] < 0) continue;
      const j = this.base.indexOf(this.base[i]);
      if (now[i] < 0 || now[i] !== now[j]) return false;
    }
    for (let e = 0; e < extra.length; e++) if (now[this.goals.length + e] < 0 || (this.goals.length && now[this.goals.length + e] !== now[0])) return false;
    return true;
  }
}

/** The tunnel's cross-section `phi` of the way round (0 to pi) from the foot of its right wall over its crown to the foot of its left. */
const arch = (phi: number): [number, number] => [-CAVE.hw * Math.cos(phi), CAVE.tall * Math.pow(Math.sin(phi), 0.5)];
/** Where along the cross-section each of its `k + 1` points lies, alike in length round it (as phi). */
const archSteps = (k: number): number[] => {
  const fine = 400, len = [0];
  for (let i = 1; i <= fine; i++) { const [a, b] = arch((Math.PI * (i - 1)) / fine), [c, d] = arch((Math.PI * i) / fine); len.push(len[i - 1] + Math.hypot(c - a, d - b)); }
  return Array.from({ length: k + 1 }, (_, j) => { const want = (len[fine] * j) / k; let i = 1; while (i < fine && len[i] < want) i++; const f = (want - len[i - 1]) / (len[i] - len[i - 1] || 1); return (Math.PI * (i - 1 + f)) / fine; });
};

/** The light the torches give, the day's at the mouth, and what is about everywhere in the dark. */
export const TORCH_LIGHT = new Color(1.0, 0.66, 0.38), DAYLIGHT = new Color(0.78, 0.84, 0.95), DARK = new Color(0.022, 0.024, 0.03);
export const TORCH_REACH = 15;
/**
 * Seen from above on foot (`Cave.overhead`), how high over its own floor the stone is cut away (its roofs and its walls' tops), as a
 * dungeon is drawn seen from above; and how far the dark caps laid over the cut walls reach into the rock.
 */
export const CUT = 3, CAP = 0.7;
const addScaled = (into: Color, c: Color, k: number) => { into.r += c.r * k; into.g += c.g * k; into.b += c.b * k; };
type N = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * A material for what is inside: lit by the torches (worked into it) and the lights given it alone, and not by the sky's picture of the
 * world about it (`scene.environment`, which the world's pages set and a standard material otherwise takes its light from wherever it
 * is): under the land, that lit the stone grey-blue as if it stood in the open.
 */
export class CaveMaterial extends MeshStandardNodeMaterial {
  override setupEnvironment(): null { return null; }
}


/**
 * The cave, made: its mound and rock face, the camp, the tunnel and the dungeon (`group`, to go in the scene), and what the game asks
 * of it, in the world's frame: what is solid (`solid`), how high its floor is, how deep in a point is, which room it is in. Inside, its
 * own frame (`frame`): across the way in to its left (x), up, and in (z).
 */
export class Cave {
  readonly group = new Group();
  /**
   * The light carried in by one on foot, and the campfire's: the only lights the cave's own stone takes. Given by the page, the same
   * two for every cave, set where this cave wants them as it is stepped (`sharedLights`): a light's own number is part of what each lit
   * thing's shaders are made for, and each cave's own pair, coming and going, had its shaders made again each time (found on the downhill
   * game). Made here, only when none are given.
   */
  readonly lantern: PointLight;
  readonly fireLight: PointLight;
  private readonly sharedLights: boolean;
  /** Where the fire's light and the lantern stand in the cave's own frame, set into the land as it is stepped when the lights are shared. */
  private readonly fireLocal = new Vector3();
  private readonly lanternLocal = new Vector3();
  /** The chest's place in the land, and how far open it is. */
  readonly chest = { at: new Vector3(), open: 0, opened: false };
  private readonly frame = new Group();
  private readonly inner = new Group();
  private readonly layout: Layout;
  private readonly torches: Torch[] = [];
  private readonly posts: Post[] = [];
  private readonly flicker = uniform(1);
  /** Seen from above (`overhead`): how high over each stone's own floor it is cut away, and the height over which what stands about is (none, far off). */
  /**
   * What of the dungeon has been seen (asked: "can we have darkness/fog of uncovered halls and rooms in the dungeons and a dungeon minimap
   * and inkmap that updates accordingly?"): each square of its lattice, seen or not, kept as a picture of the lattice for its stone and
   * all in it to look up (`fog`), unseen not drawn, the dark under the snow showing in its stead; and whether that is so now (only on foot
   * inside, seen from above: from outside none of it is seen anyway). The scene's frame taken to the cave's own, for the look-up.
   */
  private readonly seen: Uint8Array;
  private readonly fogMap: DataTexture;
  private readonly fogOn = uniform(0);
  private readonly toFrame = uniform(new Matrix4());
  /** When the squares in sight were last looked over, and from which. */
  private lookedAt = -1;
  private lookedFrom = '';
  private readonly cutOver = uniform(1e5);
  private readonly cutAt = uniform(1e5);
  /** The dark caps over the cut stone, and the mound and rock face over it all: shown or hidden as it is seen from above. */
  private readonly caps = new Shape();
  private capMesh!: Mesh;
  private readonly outside: Mesh[] = [];
  private readonly flames: InstancedMesh;
  private readonly fire: InstancedMesh;
  private readonly smoke: InstancedMesh;
  private readonly smokeFade: InstancedBufferAttribute;
  private readonly lid = new Group();
  private readonly glow: Mesh;
  private readonly fireAt: Vector3;
  private readonly puffs: { age: number; life: number; x: number; z: number; drift: number }[] = [];
  private readonly rng: Rng;
  private readonly m4 = new Matrix4();
  private chestTurn = 0;
  /** The stone of the cave's walls, floors and roofs, and the mound and its face, kept for `solid`. */
  private readonly shapes: { inner: Shape[]; outer: Shape[] } = { inner: [], outer: [] };
  readonly seed: string;

  /**
   * `base`: the land's height as it is drawn (the camp levelled); `cover`, the colour of the turf on the mound where it faces up;
   * `asked`, any of the dungeon's tags (`TAGS`); `toward`, the mouth of the cave its dungeon is joined to by the deeps.
   */
  constructor(readonly site: CaveSite, private readonly base: HeightAt, cover: [number, number, number], asked: string[] = [], shared?: { lantern: PointLight; fire: PointLight }, toward?: { x: number; z: number }) {
    this.seed = site.seed;
    this.sharedLights = !!shared;
    this.lantern = shared?.lantern ?? new PointLight(0xffc690, 0, 20, 1.6);
    this.fireLight = shared?.fire ?? new PointLight(0xff9440, 0, 24, 2);
    const P = paintsOf();
    this.rng = new Rng(`dungeon ${site.seed}`);
    // (With a way out to the deeps toward the cave it is paired with, if it is.)
    this.layout = dungeonOf(site, asked, toward);
    this.seen = new Uint8Array(this.layout.cols * this.layout.rows);
    this.fogMap = new DataTexture(new Uint8Array(this.layout.cols * this.layout.rows * 4), this.layout.cols, this.layout.rows, RGBAFormat);
    this.fogMap.magFilter = this.fogMap.minFilter = NearestFilter;
    this.fogMap.needsUpdate = true;
    this.frame.position.set(site.mouth.x, 0, site.mouth.z);
    this.frame.rotation.y = Math.atan2(site.ax, site.az);
    this.group.add(this.frame);
    this.frame.add(this.inner);
    this.group.name = 'cave';

    // ---- Laid out first, every torch and candle with it, so that the light of each falls on all: the tunnel and the dungeon, the camp
    // (`tc` along the way in: its fire, and a torch either side of the mouth), and what stands about inside, and the chest.
    const walls = new Shape(), floors = new Shape(), rock = new Shape(), earth = new Shape();
    this.layTunnel(rock, earth, walls);
    this.layDungeon(walls, floors);
    const tc = -(CAVE.campR - 0.5);
    this.fireAt = new Vector3(2.7, 0, tc + 0.8);
    this.fireAt.y = this.groundAt(this.fireAt.x, this.fireAt.z);
    this.layCamp(tc);
    this.glow = this.layThings();

    // ---- The cave's own stone, lit by its torches (worked out here, `bake`) and the day at the mouth, and by nothing in the scene but
    // the light carried in and the campfire.
    const stone = (paint: Paint, roughness = 0.92) => {
      const m = new CaveMaterial({ map: paint.map, normalMap: paint.normal, roughness, metalness: 0 });
      m.emissiveNode = (texture(paint.map, uv()).rgb as N).mul(attribute('aLight', 'vec3')).mul(this.flicker);
      m.lightsNode = lights([this.lantern, this.fireLight]);
      // (Seen from above, gone over the height it is cut at: its roof and the tops of its walls.)
      m.opacityNode = select(positionWorld.y.greaterThan((attribute('aFloor', 'float') as N).add(this.cutOver)), float(0), float(1)).mul(this.fog());
      m.alphaTestNode = float(0.5);
      return m;
    };
    for (const s of [walls, floors, rock, earth]) this.bake(s);
    this.shapes.inner.push(walls, floors, rock, earth);
    for (const [s, m] of [[walls, stone(P.wall)], [floors, stone(P.floor, 0.85)], [rock, stone(P.rock, 0.95)], [earth, stone(P.earth, 0.97)]] as const) {
      const mesh = new Mesh(s.geometry(true), m);
      mesh.receiveShadow = true;
      this.inner.add(mesh);
    }
    // (The caps: the rock's cut face, dark, seen only from above.)
    const capPaint = new MeshBasicNodeMaterial();
    capPaint.colorNode = (texture(P.rock.map, uv()).rgb as N).mul(0.07);
    capPaint.opacityNode = this.fog();
    capPaint.alphaTestNode = float(0.5);
    this.capMesh = new Mesh(this.caps.geometry(false), capPaint);
    this.capMesh.visible = false;
    this.inner.add(this.capMesh);

    // ---- Outside: the mound over the hole and the face of rock with the mouth in it, turfed where they face up (`cover`, the land's
    // own colour there, a little darker with moss); lit as the land is. (On the downhill run, snow where they faced up: `aSnow` is how
    // much of the cover a point has.)
    // (Its shadow cast from both its sides: a material drawn from its front alone casts from its back faces alone, and the mound, whose
    // faces look up at the sun, cast none; the face of rock cast its own outline, the mouth a hole of light in it.)
    const outside = new MeshStandardNodeMaterial({ map: P.rock.map, normalMap: P.rock.normal, roughness: 0.93, shadowSide: DoubleSide });
    // (The rock's picture, painted for torchlight, is pale for the open day: darkened and warmed toward the world's own rock.)
    outside.colorNode = mix((texture(P.rock.map, uv()).rgb as N).mul(vec3(0.6, 0.56, 0.5)), (texture(P.earth.map, uv()).rgb as N).mul(vec3(...cover).mul(2.4)), attribute('aSnow', 'float'));
    const mound = new Shape(), face = new Shape();
    this.layMound(mound, face);
    this.shapes.outer.push(mound, face);
    for (const s of [mound, face]) {
      const mesh = new Mesh(s.geometry(false, true), outside);
      mesh.castShadow = mesh.receiveShadow = true;
      this.frame.add(mesh);
      this.outside.push(mesh);
    }

    // ---- The torches: each a stick in an iron cup on its bracket, its flame drawn as a tongue of fire turned to the eye. (A candle's
    // a small one.)
    const held = this.torches.filter((t) => t.kind === 'wall'), stick = new CylinderGeometry(0.03, 0.022, 0.5, 6).translate(0, 0.25, 0);
    const handles = new InstancedMesh(stick, this.lit(new CaveMaterial({ color: 0x2a1d14, roughness: 0.8 }), stick, held.map((t) => t.at)), held.length);
    held.forEach((t, i) => {
      const lean = new Quaternion().setFromUnitVectors(UP, UP.clone().multiplyScalar(0.9).addScaledVector(t.facing, 0.45).normalize());
      handles.setMatrixAt(i, this.m4.compose(t.at.clone().addScaledVector(UP, -0.52).addScaledVector(t.facing, -0.24), lean, new Vector3(1, 1, 1)));
    });
    this.inner.add(handles);
    const flamePaint = new MeshBasicNodeMaterial({ map: P.flame, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
    flamePaint.colorNode = (texture(P.flame, uv()).rgb as N).mul(vec3(2.2, 1.6, 1.1));
    this.flames = new InstancedMesh(new PlaneGeometry(1, 1).translate(0, 0.38, 0), flamePaint, this.torches.length);
    this.flames.frustumCulled = false;
    this.frame.add(this.flames);

    // ---- The campfire's flames and smoke, and its light; the light carried in.
    const firePaint = new MeshBasicNodeMaterial({ map: P.flame, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
    firePaint.colorNode = (texture(P.flame, uv()).rgb as N).mul(vec3(2.6, 1.7, 1.0));
    this.fire = new InstancedMesh(new PlaneGeometry(1, 1).translate(0, 0.42, 0), firePaint, 6);
    this.fire.frustumCulled = false;
    this.frame.add(this.fire);
    const smokeShape = new PlaneGeometry(1, 1);
    this.smokeFade = new InstancedBufferAttribute(new Float32Array(14), 1);
    smokeShape.setAttribute('aFade', this.smokeFade);
    const smokePaint = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    smokePaint.colorNode = vec3(0.62, 0.62, 0.64);
    smokePaint.opacityNode = (texture(P.puff, uv()).a as N).mul(attribute('aFade', 'float')).mul(0.42);
    this.smoke = new InstancedMesh(smokeShape, smokePaint, 14);
    this.smoke.frustumCulled = false;
    this.frame.add(this.smoke);
    this.fireLocal.copy(this.fireAt).addScaledVector(UP, 0.9);
    if (!this.sharedLights) { this.fireLight.position.copy(this.fireLocal); this.frame.add(this.fireLight, this.lantern); }
    for (let i = 0; i < 14; i++) this.puffs.push({ age: this.rng.range(0, 4), life: this.rng.range(3, 4.5), x: 0, z: 0, drift: this.rng.range(-1, 1) });
    // (Nothing inside casts the sun's shadow: it lies under the land, which the sun's light does not come through, and the sun does not
    // light it. What is outside, the mound, the face and the camp, does.)
    this.inner.traverse((o: Object3D) => { o.castShadow = false; });
    this.frame.updateMatrixWorld(true);
  }

  /**
   * What is solid of the cave, as one mesh in the world's coordinates, for the body to walk on and be stopped by (`WorldColliders`): its
   * stone, the mound and its face, and each thing standing about that one would walk round (the fire, the benches, the pillars, the
   * doorways' jambs, what stands in the rooms) as a post of six sides from its floor to a little over a head.
   */
  solid(): BufferGeometry {
    const pos: number[] = [], index: number[] = [];
    const put = (lat: number, y: number, t: number) => { const p = sitePoint(this.site, t, lat); pos.push(p.x, y, p.z); return pos.length / 3 - 1; };
    for (const s of [...this.shapes.inner, ...this.shapes.outer]) {
      const first = pos.length / 3;
      for (let i = 0; i < s.count; i++) put(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]);
      for (const k of s.index) index.push(first + k);
    }
    const SIDES = 6;
    for (const p of this.posts) {
      const y = this.floorIn0(p.lat, p.t), out = p.r / Math.cos(Math.PI / SIDES), first = pos.length / 3;
      for (let k = 0; k < SIDES; k++) { const a = (k / SIDES) * Math.PI * 2; put(p.lat + Math.cos(a) * out, y - 0.3, p.t + Math.sin(a) * out); }
      for (let k = 0; k < SIDES; k++) { const a = (k / SIDES) * Math.PI * 2; put(p.lat + Math.cos(a) * out, y + 2.2, p.t + Math.sin(a) * out); }
      for (let k = 0; k < SIDES; k++) { const a = first + k, b = first + ((k + 1) % SIDES), c = a + SIDES, d = b + SIDES; index.push(a, b, c, b, d, c); }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(index);
    return g;
  }
  /** The floor's height at a point of the cave's own frame: the camp's land outside the mouth, the tunnel's, or the dungeon's. */
  private floorIn0(lat: number, t: number): number {
    if (t < 0) return this.groundAt(lat, t);
    return t <= this.site.length ? floorAt(this.site, t) : this.site.deep + this.floorIn(lat, t);
  }

  /**
   * Where the way under the mountain from this dungeon begins (`slopeDeeps.ts`): the doorway its way out to the deeps goes through, its
   * floor, and the way out of it, in the land's frame; none where it was not given one (`toward`), or none fitted.
   */
  deepDoor(): { x: number; y: number; z: number; dx: number; dz: number } | null {
    const ex = this.layout.exit;
    if (!ex) return null;
    // (The doorway in the lattice's outer wall, its floor; and out from it, the way across and the way in turned into the land's.)
    const half = DUNGEON.cell / 2, p = sitePoint(this.site, this.tOf(ex.r) + ex.dr * half, this.latOf(ex.c) + ex.dc * half);
    return { x: p.x, y: this.site.deep + this.layout.floor[ex.r * this.layout.cols + ex.c], z: p.z, dx: this.site.ax * ex.dr + this.site.az * ex.dc, dz: this.site.az * ex.dr - this.site.ax * ex.dc };
  }

  // ------------------------------------------------------------------------------------------------------------- building it

  /** A point of the cave's own frame in the land. */
  private toLand(lat: number, y: number, t: number): Vector3 { const p = sitePoint(this.site, t, lat); return new Vector3(p.x, y, p.z); }
  /** The land's height (as it was before the hole) under a point of the cave's own frame. */
  private groundAt(lat: number, t: number): number { const p = sitePoint(this.site, t, lat); return this.base(p.x, p.z); }
  /** Across the way in, the middle of the dungeon's square `c`; along it, of row `r`. */
  private latOf(c: number) { return (c - (this.layout.cols - 1) / 2) * DUNGEON.cell; }
  private tOf(r: number) { return this.site.length + (r + 0.5) * DUNGEON.cell; }
  private open(c: number, r: number) { return c >= 0 && r >= 0 && c < this.layout.cols && r < this.layout.rows && this.layout.cells[r * this.layout.cols + c] > 0; }
  /** The square a point of the cave's own frame is in, or none outside the lattice. */
  private cellAt(lat: number, t: number): [number, number] | null {
    const c = Math.floor(lat / DUNGEON.cell + this.layout.cols / 2), r = Math.floor((t - this.site.length) / DUNGEON.cell);
    return c < 0 || r < 0 || c >= this.layout.cols || r >= this.layout.rows ? null : [c, r];
  }
  /** Whether a point of the cave's own frame has been seen (or is short of the lattice, in the tunnel). */
  private seenAt(lat: number, t: number): boolean { const k = this.cellAt(lat, t); return t < this.site.length || (!!k && this.seen[k[1] * this.layout.cols + k[0]] > 0); }
  private openAt(lat: number, t: number) { const k = this.cellAt(lat, t); return !!k && this.open(k[0], k[1]); }
  /** Open, in the dungeon, or through the gate's doorway into the tunnel's end. */
  private passAt(lat: number, t: number) { return t > this.site.length ? this.openAt(lat, t) || this.outExit(lat, t) : t > this.site.length - 2 && Math.abs(lat) < DUNGEON.cell / 2; }
  /** Whether a point of the land is out through the way to the deeps, past its doorway by more than half a metre: the deeps' now. */
  throughExit(x: number, z: number): boolean {
    const ex = this.layout.exit;
    if (!ex) return false;
    const [t, lat] = siteLocal(this.site, x, z), along = (lat - this.latOf(ex.c)) * ex.dc + (t - this.tOf(ex.r)) * ex.dr;
    return this.outExit(lat, t) && along > DUNGEON.cell / 2 + 0.5;
  }
  /** Where one comes back in from the deeps: a metre inside the way out's doorway, in the land, and its floor. */
  insideExit(): { x: number; y: number; z: number } | null {
    const ex = this.layout.exit;
    if (!ex) return null;
    const p = sitePoint(this.site, this.tOf(ex.r) + ex.dr * (DUNGEON.cell / 2 - 1), this.latOf(ex.c) + ex.dc * (DUNGEON.cell / 2 - 1));
    return { x: p.x, y: this.site.deep + this.layout.floor[ex.r * this.layout.cols + ex.c], z: p.z };
  }
  /** Whether a point is out through the way to the deeps, within two and a half metres of its doorway: where the deeps take one over. */
  private outExit(lat: number, t: number): boolean {
    const ex = this.layout.exit;
    if (!ex) return false;
    const ox = this.latOf(ex.c), ot = this.tOf(ex.r), along = (lat - ox) * ex.dc + (t - ot) * ex.dr, across = Math.abs((lat - ox) * ex.dr - (t - ot) * ex.dc);
    return along > 0 && along < DUNGEON.cell / 2 + 2.5 && across < DUNGEON.cell / 2;
  }

  /** How much the tunnel's rock stands out from its line `t` in, at `j` of the way round. */
  private rough(t: number, j: number): number {
    const ramp = smooth(t / 2.2) * (1 - 0.6 * smooth((t - this.site.length + 1.2) / 1.2));
    return CAVE.rough * ramp * (0.3 + 0.7 * valueNoise2(t * 0.55, j * 0.42, 7) * (0.6 + 0.4 * valueNoise2(t * 2.1, j * 1.3, 9)));
  }

  /** The tunnel: its rock round it, its floor of trodden earth; and the wall of the dungeon's gate at its end, with two torches. */
  private layTunnel(rock: Shape, earth: Shape, walls: Shape) {
    const L = this.site.length, K = 28, phis = archSteps(K), rows = Math.ceil(L / 0.5), ring = K + 3;
    for (let i = 0; i <= rows; i++) {
      const t = (L * i) / rows, y = floorAt(this.site, t);
      rock.floor = y;
      // (Its sides capped where the view from above cuts them, from the cut outward into the rock.)
      if (i < rows) for (const sgn of [-1, 1]) { this.caps.floor = y; const t1 = (L * (i + 1)) / rows; this.caps.panel(new Vector3(sgn * 1.7, Math.max(y, floorAt(this.site, t1)) + CUT + 0.01, t), new Vector3(sgn * (CAVE.hw + CAVE.rough + 1.2 - 1.7), 0, 0), new Vector3(0, 0, t1 - t), UP, 1, 1, 2); }
      for (let j = -1; j <= K + 1; j++) {
        const k = clamp(j, 0, K), [lat, h] = arch(phis[k]), out = new Vector3(lat, h - 0.38 * CAVE.tall, 0).normalize(), r = this.rough(t, k);
        if (k === 0 || k === K) out.set(Math.sign(lat), 0, 0);
        const under = j < 0 || j > K;
        rock.point(lat + out.x * (r + (under ? 0.15 : 0)), y + (under ? -0.3 : h + out.y * r), t, 0, 0, 0, ((k / K) * 11) / 2.5, t / 2.5);
      }
    }
    for (let i = 0; i < rows; i++) for (let j = 0; j < ring - 1; j++) { const a = i * ring + j, b = a + 1, c = a + ring, d = c + 1; rock.tri(a, b, c); rock.tri(b, d, c); }
    rock.smoothNormals();
    const across = 8, wide = CAVE.hw + 0.9;
    for (let i = -1; i <= rows; i++) {
      const t = i < 0 ? -0.45 : (L * i) / rows, y = floorAt(this.site, Math.max(0, t));
      earth.floor = y;
      for (let k = 0; k <= across; k++) { const lat = -wide + (2 * wide * k) / across; earth.point(lat, y + 0.02 + 0.03 * valueNoise2(lat * 2, t * 2, 3), t, 0, 1, 0, lat / 2.5, t / 2.5); }
    }
    for (let i = 0; i <= rows; i++) for (let k = 0; k < across; k++) { const a = i * (across + 1) + k, b = a + 1, c = a + across + 1, d = c + 1; earth.tri(a, c, b); earth.tri(b, c, d); }
    earth.smoothNormals();
    // The gate: a wall of dressed stone across the tunnel's end, a doorway in it as broad and high as the corridor behind.
    const deep = this.site.deep, W = CAVE.hw + CAVE.rough + 1, top = CAVE.tall + CAVE.rough + 1, half = DUNGEON.cell / 2, n = new Vector3(0, 0, -1);
    walls.floor = this.caps.floor = deep;
    for (const sgn of [-1, 1]) this.caps.panel(new Vector3(sgn * half, deep + CUT + 0.01, L - 0.3), new Vector3(sgn * (W - half), 0, 0), new Vector3(0, 0, CAP + 0.3), UP, 1, 1, 2);
    walls.panel(new Vector3(half, deep - 0.4, L), new Vector3(W - half, 0, 0), new Vector3(0, top + 0.4, 0), n, 3, 6, 2, half, -0.4);
    walls.panel(new Vector3(-W, deep - 0.4, L), new Vector3(W - half, 0, 0), new Vector3(0, top + 0.4, 0), n, 3, 6, 2, -W, -0.4);
    walls.panel(new Vector3(-half, deep + DUNGEON.corridor, L), new Vector3(2 * half, 0, 0), new Vector3(0, top - DUNGEON.corridor, 0), n, 3, 2, 2, -half, DUNGEON.corridor);
    for (const side of [-1, 1]) this.torches.push({ at: new Vector3(side * (half + 0.75), deep + 2.45, L - 0.3), facing: n.clone(), kind: 'wall', power: 1 });
    if (L > 18) this.torches.push({ at: new Vector3(-CAVE.hw + 0.3, floorAt(this.site, L / 2) + 2.4, L / 2), facing: new Vector3(1, 0, 0), kind: 'wall', power: 1 });
  }

  /** The dungeon's floors (stairs going down step by step), roofs and walls, square by square; doorways; pillars; torches. */
  private layDungeon(walls: Shape, floors: Shape) {
    const { cells, rooms, floor, low, down, top } = this.layout, deep = this.site.deep, half = DUNGEON.cell / 2;
    /** One wall of square (c, r) toward (dc, dr), from `y0` to `y1` over the gate's floor. */
    const wall = (c: number, r: number, dc: number, dr: number, y0: number, y1: number) => {
      const x = this.latOf(c), t = this.tOf(r), along = new Vector3(-dr, 0, dc), n = new Vector3(-dc, 0, -dr);
      const o = new Vector3(x + dc * half - along.x * half, deep + y0, t + dr * half - along.z * half);
      walls.panel(o, along.clone().multiplyScalar(DUNGEON.cell), new Vector3(0, y1 - y0, 0), n, 3, Math.max(1, Math.ceil(y1 - y0)), 2, dc ? o.z * dc : -o.x * dr, y0);
    };
    for (let r = 0; r < this.layout.rows; r++) for (let c = 0; c < this.layout.cols; c++) {
      const k = r * this.layout.cols + c;
      if (!cells[k]) continue;
      const x = this.latOf(c), t = this.tOf(r);
      walls.floor = floors.floor = this.caps.floor = deep + floor[k];
      if (down[k] < 0) floors.panel(new Vector3(x - half, deep + floor[k], t - half), new Vector3(DUNGEON.cell, 0, 0), new Vector3(0, 0, DUNGEON.cell), UP, 3, 3, 3, x - half, t - half);
      else {
        // (A stair: six steps down its way, each a tread and the riser before it, facing down the stair, as it is seen from below.)
        const [dc, dr] = WAYS[down[k]], go = new Vector3(dc, 0, dr), side = new Vector3(-dr, 0, dc), steps = 6, rise = (floor[k] - low[k]) / steps;
        const tread = (s: number) => (s < 0 ? floor[k] : s >= steps ? low[k] : floor[k] - rise * (s + 0.5));
        for (let s = 0; s <= steps; s++) {
          const o = new Vector3(x, 0, t).addScaledVector(go, (s / steps - 0.5) * DUNGEON.cell).addScaledVector(side, -half);
          if (s < steps) floors.panel(o.clone().setY(deep + tread(s)), go.clone().multiplyScalar(DUNGEON.cell / steps), side.clone().multiplyScalar(DUNGEON.cell), UP, 1, 3, 3, 0, 0);
          walls.panel(o.clone().setY(deep + tread(s)), side.clone().multiplyScalar(DUNGEON.cell), new Vector3(0, tread(s - 1) - tread(s), 0), go.clone(), 3, 1, 2, 0, tread(s));
        }
      }
      walls.panel(new Vector3(x - half, deep + top[k], t - half), new Vector3(DUNGEON.cell, 0, 0), new Vector3(0, 0, DUNGEON.cell), new Vector3(0, -1, 0), 3, 3, 2, x - half, t - half);
      for (const [dc, dr] of WAYS) {
        if (c === this.layout.entry && r === 0 && dr === -1) continue;
        // (The way out to the deeps: open.)
        const ex = this.layout.exit;
        if (ex && c === ex.c && r === ex.r && dc === ex.dc && dr === ex.dr) continue;
        const mine = this.edgeFloor(c, r, dc, dr);
        if (!this.open(c + dc, r + dr)) { wall(c, r, dc, dr, Math.min(floor[k], low[k]), top[k]); this.capWall(c, r, dc, dr); continue; }
        const n = (r + dr) * this.layout.cols + c + dc, theirs = this.edgeFloor(c + dc, r + dr, -dc, -dr);
        if (theirs > mine + 0.01) wall(c, r, dc, dr, mine, theirs);
        if (top[n] < top[k] - 0.01) wall(c, r, dc, dr, Math.max(top[n], mine), top[k]);
      }
    }
    // Torches: along each side of a room two squares long or more, one or two; one to every fourth square of corridor.
    const torchOn = (c: number, r: number, dc: number, dr: number) => {
      this.torches.push({ at: new Vector3(this.latOf(c) + dc * (half - 0.3), deep + floor[r * this.layout.cols + c] + 2.45, this.tOf(r) + dr * (half - 0.3)), facing: new Vector3(-dc, 0, -dr), kind: 'wall', power: 1 });
    };
    const doorAt = (c: number, r: number, dc: number, dr: number) => this.layout.doors.some((d) => (d.c + d.dc === c && d.r + d.dr === r && d.dc === -dc && d.dr === -dr));
    for (const room of rooms) {
      const lines: [number, number, number, number][][] = [[], [], [], []];
      for (let j = room.r0; j < room.r0 + room.h; j++) { if (!this.open(room.c0 - 1, j)) lines[0].push([room.c0, j, -1, 0]); if (!this.open(room.c0 + room.w, j)) lines[1].push([room.c0 + room.w - 1, j, 1, 0]); }
      for (let i = room.c0; i < room.c0 + room.w; i++) { if (!this.open(i, room.r0 - 1)) lines[2].push([i, room.r0, 0, -1]); if (!this.open(i, room.r0 + room.h)) lines[3].push([i, room.r0 + room.h - 1, 0, 1]); }
      for (const line of lines) {
        if (line.length < 2) continue;
        const marks = line.length >= 4 ? [0.25, 0.75] : [0.5];
        for (const m of marks) { const [c, r, dc, dr] = line[Math.min(line.length - 1, Math.floor(m * line.length))]; if (!doorAt(c, r, dc, dr)) torchOn(c, r, dc, dr); }
      }
    }
    for (let r = 0; r < this.layout.rows; r++) for (let c = 0; c < this.layout.cols; c++) {
      const k = r * this.layout.cols + c;
      if (cells[k] !== 1 || this.layout.far[k] % 4 !== 2 || down[k] >= 0) continue;
      const along = this.open(c, r - 1) || this.open(c, r + 1);
      const [dc, dr] = along ? (this.open(c - 1, r) ? [1, 0] : [-1, 0]) : (this.open(c, r - 1) ? [0, 1] : [0, -1]);
      if (!this.open(c + dc, r + dr)) torchOn(c, r, dc, dr);
    }
    // The doorways: a frame of dressed stone, jambs and a lintel, standing in the corridor's end where it opens into a room.
    for (const d of this.layout.doors) {
      const k = d.r * this.layout.cols + d.c, x = this.latOf(d.c), t = this.tOf(d.r), go = new Vector3(d.dc, 0, d.dr), side = new Vector3(-d.dr, 0, d.dc);
      const f = this.edgeFloor(d.c, d.r, d.dc, d.dr), roof = top[k], edge = new Vector3(x, 0, t).addScaledVector(go, half - 0.22);
      walls.floor = this.caps.floor = deep + f;
      for (const s of [-1, 1]) {
        const at = edge.clone().addScaledVector(side, s * (half - 0.24));
        this.block(walls, at.setY(deep + f + (roof - f) / 2), side, 0.48, roof - f, 0.44);
        const p = edge.clone().addScaledVector(side, s * (half - 0.24));
        this.posts.push({ lat: p.x, t: p.z, r: 0.32 });
      }
      this.block(walls, edge.clone().setY(deep + roof - 0.3), side, DUNGEON.cell - 0.96, 0.6, 0.44);
    }
    // The hall's pillars, standing at the corners of its squares a square in from its walls: a shaft on a plinth, under a capital.
    for (const room of rooms) {
      if (room.kind !== 'hall') continue;
      const f = room.level * DROP;
      walls.floor = this.caps.floor = deep + f;
      for (const i of [1, room.w - 1]) for (const j of [1, room.h - 1]) {
        const x = this.latOf(room.c0) - half + i * DUNGEON.cell, t = this.tOf(room.r0) - half + j * DUNGEON.cell, X = new Vector3(1, 0, 0);
        this.block(walls, new Vector3(x, deep + f + 0.22, t), X, 1.24, 0.44, 1.24);
        this.block(walls, new Vector3(x, deep + f + DUNGEON.room / 2, t), X, 0.9, DUNGEON.room - 0.9, 0.9);
        this.block(walls, new Vector3(x, deep + f + DUNGEON.room - 0.22, t), X, 1.24, 0.44, 1.24);
        this.posts.push({ lat: x, t, r: 0.68 });
      }
    }
  }
  /**
   * Room `ri`'s floor as the body can walk it (`RoomFloor`), with what stands in it already (its doorways' jambs, a hall's pillars), and
   * its ways in kept: half a metre in from the middle of each side of its squares that opens onto a corridor, the tunnel from the gate, or
   * the way out to the deeps.
   */
  private floorOf(ri: number): RoomFloor {
    const room = this.layout.rooms[ri], half = DUNGEON.cell / 2, G = RoomFloor.G, x0 = this.latOf(room.c0) - half, t0 = this.tOf(room.r0) - half;
    const nx = Math.round((room.w * DUNGEON.cell) / G), nt = Math.round((room.h * DUNGEON.cell) / G), free = new Uint8Array(nx * nt);
    for (let j = 0; j < nt; j++) for (let i = 0; i < nx; i++) {
      const x = x0 + (i + 0.5) * G, t = t0 + (j + 0.5) * G;
      free[j * nx + i] = this.openAt(x - BODY, t) && this.openAt(x + BODY, t) && this.openAt(x, t - BODY) && this.openAt(x, t + BODY) ? 1 : 0;
    }
    const floor = new RoomFloor(x0, t0, nx, nt, free), ex = this.layout.exit;
    for (const p of this.posts) floor.add(p);
    for (let j = room.r0; j < room.r0 + room.h; j++) for (let i = room.c0; i < room.c0 + room.w; i++) for (const [dc, dr] of WAYS) {
      const a = i + dc, b = j + dr, inside = a >= room.c0 && a < room.c0 + room.w && b >= room.r0 && b < room.r0 + room.h;
      const gate = i === this.layout.entry && j === 0 && dr === -1, exit = !!ex && ex.c === i && ex.r === j && ex.dc === dc && ex.dr === dr;
      if (!inside && (this.open(a, b) || gate || exit)) floor.keep(this.latOf(i) + dc * (half - 0.5), this.tOf(j) + dr * (half - 0.5));
    }
    return floor;
  }
  /** A block of stone about `mid`, `w` broad along `side` (level), `h` high, `d` deep: its four sides, its top and its foot. */
  private block(s: Shape, mid: Vector3, side: Vector3, w: number, h: number, d: number) {
    const go = new Vector3(side.z, 0, -side.x), up = new Vector3(0, h, 0), foot = mid.clone().addScaledVector(UP, -h / 2);
    for (const [n, along, out, across] of [[go, side, d, w], [go.clone().negate(), side, d, w], [side, go, w, d], [side.clone().negate(), go, w, d]] as [Vector3, Vector3, number, number][]) {
      s.panel(foot.clone().addScaledVector(n, out / 2).addScaledVector(along, -across / 2), along.clone().multiplyScalar(across), up, n, 1, Math.max(1, Math.ceil(h / 1.2)), 2, 0, 0);
    }
    for (const [y, n] of [[h / 2, UP], [-h / 2, new Vector3(0, -1, 0)]] as [number, Vector3][]) s.panel(mid.clone().addScaledVector(UP, y).addScaledVector(side, -w / 2).addScaledVector(go, -d / 2), side.clone().multiplyScalar(w), go.clone().multiplyScalar(d), n, 1, 1, 2);
    // (Cut across where the view from above cuts it, its cut face dark.)
    const cut = s.floor + CUT;
    if (mid.y - h / 2 < cut && mid.y + h / 2 > cut) this.caps.panel(mid.clone().setY(cut + 0.01).addScaledVector(side, -w / 2).addScaledVector(go, -d / 2), side.clone().multiplyScalar(w), go.clone().multiplyScalar(d), UP, 1, 1, 2);
  }
  /** The dark cap over a wall of square (c, r) toward (dc, dr) where the view from above cuts it: from the wall back into the rock. */
  private capWall(c: number, r: number, dc: number, dr: number) {
    const half = DUNGEON.cell / 2, x = this.latOf(c), t = this.tOf(r), along = new Vector3(-dr, 0, dc), out = new Vector3(dc, 0, dr);
    const o = new Vector3(x + dc * half - along.x * (half + CAP), this.caps.floor + CUT + 0.01, t + dr * half - along.z * (half + CAP));
    this.caps.panel(o, along.clone().multiplyScalar(DUNGEON.cell + 2 * CAP), out.clone().multiplyScalar(CAP), UP, 1, 1, 2);
  }
  /** How high the floor of square (c, r) is at its edge toward (dc, dr), over the gate's: a stair's high end, or its low end. */
  private edgeFloor(c: number, r: number, dc: number, dr: number): number {
    const k = r * this.layout.cols + c, d = this.layout.down[k];
    if (d < 0) return this.layout.floor[k];
    const [a, b] = WAYS[d];
    return a === dc && b === dr ? this.layout.low[k] : a === -dc && b === -dr ? this.layout.floor[k] : Math.min(this.layout.floor[k], this.layout.low[k]);
  }
  /** How high the floor is at a point of the dungeon (in its own frame), over the gate's: down a stair, as far down it as the point is. */
  private floorIn(lat: number, t: number): number {
    const at = this.cellAt(lat, t), ex = this.layout.exit;
    if (!at && ex && this.outExit(lat, t)) return this.layout.floor[ex.r * this.layout.cols + ex.c];
    if (!at) return 0;
    const k = at[1] * this.layout.cols + at[0], d = this.layout.down[k];
    if (d < 0) return this.layout.floor[k];
    const [dc, dr] = WAYS[d], u = (lat - this.latOf(at[0])) / DUNGEON.cell, v = (t - this.tOf(at[1])) / DUNGEON.cell, s = clamp((dc ? dc * u : dr * v) + 0.5, 0, 1);
    return this.layout.floor[k] + (this.layout.low[k] - this.layout.floor[k]) * s;
  }

  /** Whether the light from `a` reaches `b` (both in the cave's own frame), across the plan: none of the solid stone between. */
  private sees(a: Vector3, b: Vector3): boolean {
    const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / 0.35), L = this.site.length;
    for (let i = 1; i < n; i++) {
      const lat = a.x + ((b.x - a.x) * i) / n, t = a.z + ((b.z - a.z) * i) / n;
      if (t < -0.3) continue;
      if (t <= L ? Math.abs(lat) > CAVE.hw + CAVE.rough : !this.openAt(lat, t)) return false;
    }
    return true;
  }
  /** The light at a point of the cave's own frame facing `n`: the torches' that reach it, the day's from the mouth, and the dark's. */
  private lightAt(p: Vector3, n: Vector3, into: Color, round = false) {
    into.copy(DARK);
    if (p.z < 14) addScaled(into, DAYLIGHT, 1.25 * Math.exp(-Math.max(0, p.z) / 3) * (0.5 + 0.5 * Math.max(0, -n.z)));
    const from = p.clone().addScaledVector(n, 0.2);
    for (const torch of this.torches) {
      const d = torch.at.distanceTo(p);
      if (d > TORCH_REACH) continue;
      const dir = torch.at.clone().sub(p).divideScalar(Math.max(d, 1e-3)), face = round ? 0.75 : clamp(n.dot(dir) * 0.8 + 0.2, 0, 1);
      if (face <= 0 || !this.sees(torch.at, from)) continue;
      addScaled(into, TORCH_LIGHT, torch.power * Math.min(2.2, 1.9 / (1 + (d / 1.1) ** 2)) * smooth((TORCH_REACH - d) / 4) * face);
    }
    return into;
  }
  private bake(s: Shape) {
    const p = new Vector3(), n = new Vector3(), c = new Color();
    for (let i = 0; i < s.count; i++) {
      p.fromArray(s.pos, i * 3); n.fromArray(s.nor, i * 3);
      this.lightAt(p, n, c);
      s.light[i * 3] = c.r; s.light[i * 3 + 1] = c.g; s.light[i * 3 + 2] = c.b;
    }
  }
  /** A material for a prop's parts of one stuff (tinted each part its own colour), not yet lit (`lit`). */
  private stuffOf(stuff: Stuff): MeshStandardNodeMaterial {
    const P = paintsOf(), paint = STUFF_PAINT[stuff], m = new CaveMaterial({ vertexColors: true, ...STUFF_LOOK[stuff] });
    if (paint) { m.map = P[paint].map; m.normalMap = P[paint].normal; }
    // (The coals in a brazier glow of themselves.)
    if (stuff === 'coal') m.userData.glow = vec3(1.6, 0.5, 0.12).mul(sin(time.mul(3.1)).mul(0.15).add(0.85));
    // (The fungi glow of themselves too, cold, slowly brighter and back.)
    if (stuff === 'fungus') m.userData.glow = attribute('color', 'vec3').mul(sin(time.mul(0.9)).mul(0.2).add(0.75));
    return m;
  }
  /** A material for things in the dungeon, lit as its stone is: each at its own place (`at`, one to each of the shape's copies). */
  private lit(m: MeshStandardNodeMaterial, shape: BufferGeometry, at: Vector3[], paint?: Texture, tinted = false): MeshStandardNodeMaterial {
    const light = new Float32Array(at.length * 3), c = new Color();
    // (Each lit as a thing standing in the room is, from all round, at a metre up; and never as bright as a wall right by a torch, which
    // a thing holding its own flame would otherwise be.)
    at.forEach((p, i) => { this.lightAt(p.clone().addScaledVector(UP, 1), UP, c, true); const k = Math.min(1, 1.3 / Math.max(c.r, c.g, c.b, 1e-3)); light.set([c.r * k, c.g * k, c.b * k], i * 3); });
    shape.setAttribute('aThing', new InstancedBufferAttribute(light, 3));
    const plain = paint ? (texture(paint, uv()).rgb as N).mul(m.color) : vec3(m.color.r, m.color.g, m.color.b), albedo = tinted ? (plain as N).mul(attribute('color', 'vec3')) : plain;
    m.emissiveNode = (albedo as N).mul(attribute('aThing', 'vec3')).mul(this.flicker).add(m.userData.glow ?? vec3(0, 0, 0));
    m.lightsNode = lights([this.lantern]);
    this.cutAway(m);
    return m;
  }

  /**
   * How high the mound stands `t` in and `lat` across: over the tunnel, its rock and some over it, rounded; elsewhere a little over
   * the land, and at its edges sunk under it; lumpy.
   */
  private moundAt(t: number, lat: number): number {
    const b = this.groundAt(lat, t);
    const edge = clamp(Math.max((Math.abs(lat) - (HOLE_HALF + 0.8)) / (MOUND_HALF - HOLE_HALF - 0.8), (t - this.site.holeTo - 0.5) / 2.5), 0, 1);
    const w = HOLE_HALF + 1.4, dome = t <= this.site.length && Math.abs(lat) < w ? floorAt(this.site, t) + (CAVE.tall + CAVE.rough + 0.8) * Math.sqrt(1 - (lat / w) ** 2) : -Infinity;
    const lump = 0.45 * (valueNoise2(t * 0.6, lat * 0.6, 21) - 0.4) * (1 - smooth(edge));
    return Math.max(b + 0.3 - 0.95 * smooth(edge), dome) + lump;
  }
  /** The mound over the hole, and the face of rock across its front with the mouth in it, lofted from the mouth out to the mound. */
  private layMound(mound: Shape, face: Shape) {
    const y0 = this.site.y0, K = 28, phis = archSteps(K), MH = MOUND_HALF, top = Array.from({ length: 21 }, (_, i) => -MH + (2 * MH * i) / 20);
    const foot = (lat: number) => Math.min(y0 - 1.4, this.moundAt(0, lat) - 0.6);
    const inner: [number, number][] = [[-CAVE.hw, y0 - 1.4], ...phis.map((phi) => { const [lat, h] = arch(phi); return [lat, y0 + h] as [number, number]; }), [CAVE.hw, y0 - 1.4]];
    const outer: [number, number][] = [];
    for (let i = 0; i < 5; i++) { const lat = -MH, y = foot(lat) + ((this.moundAt(0, lat) - foot(lat)) * i) / 5; outer.push([lat, y]); }
    for (const lat of top) outer.push([lat, this.moundAt(0, lat)]);
    for (let i = 4; i >= 0; i--) { const lat = MH, y = foot(lat) + ((this.moundAt(0, lat) - foot(lat)) * (i + 1)) / 6; outer.push([lat, i === 4 ? y : y]); }
    outer.length = inner.length;
    const J = 7;
    for (let j = 0; j <= J; j++) for (let i = 0; i < inner.length; i++) {
      const s = (j / J) ** 1.15, lat = inner[i][0] + (outer[i][0] - inner[i][0]) * s, y = inner[i][1] + (outer[i][1] - inner[i][1]) * s;
      const bulge = 0.6 * Math.sin(Math.PI * s) * (0.35 + 0.65 * valueNoise2(i * 0.35, j * 0.6, 4));
      face.point(lat, y, -bulge, 0, 0, -1, lat / 3, y / 3);
    }
    const n = inner.length;
    for (let j = 0; j < J; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; face.tri(a, c, b); face.tri(b, c, d); }
    face.smoothNormals();
    for (let i = 0; i < face.count; i++) face.snow[i] = smooth((face.nor[i * 3 + 1] - 0.45) / 0.3);
    const rows = Math.ceil((this.site.holeTo + 3) / 0.6);
    for (let k = 0; k <= rows; k++) { const t = ((this.site.holeTo + 3) * k) / rows; for (const lat of top) mound.point(lat, this.moundAt(t, lat), t, 0, 1, 0, lat / 3, t / 3); }
    const w = top.length;
    for (let k = 0; k < rows; k++) for (let i = 0; i < w - 1; i++) { const a = k * w + i, b = a + 1, c = a + w, d = c + 1; mound.tri(a, c, b); mound.tri(b, c, d); }
    mound.smoothNormals();
    for (let i = 0; i < mound.count; i++) mound.snow[i] = smooth((mound.nor[i * 3 + 1] - 0.55) / 0.25) * (0.75 + 0.25 * valueNoise2(mound.pos[i * 3] * 0.8, mound.pos[i * 3 + 2] * 0.8, 2));
  }

  /** The camp, `tc` along the way in: the fire, logs to sit on, wood stacked, torches at the mouth. */
  private layCamp(tc: number) {
    const P = paintsOf(), f = this.fireAt;
    const barkPaint = new MeshStandardNodeMaterial({ map: P.bark.map, normalMap: P.bark.normal, roughness: 0.9 });
    const charred = new MeshStandardNodeMaterial({ map: P.bark.map, color: 0x6a5446, roughness: 0.95 });
    const stonePaint = new MeshStandardNodeMaterial({ map: P.rock.map, normalMap: P.rock.normal, color: 0x8c857c, roughness: 0.9 });
    const put = (m: Mesh, x: number, z: number, up = 0, yaw = 0, roll = 0) => { m.position.set(x, this.groundAt(x, z) + up, z); m.rotation.set(0, yaw, roll); m.castShadow = m.receiveShadow = true; this.frame.add(m); return m; };
    const stones = new InstancedMesh(new DodecahedronGeometry(0.17, 0), stonePaint, 11);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2, x = f.x + 0.62 * Math.cos(a), z = f.z + 0.62 * Math.sin(a);
      stones.setMatrixAt(i, this.m4.compose(new Vector3(x, this.groundAt(x, z) + 0.05, z), new Quaternion().setFromAxisAngle(UP, a * 3), new Vector3(1, 0.7, 1).multiplyScalar(this.rng.range(0.8, 1.2))));
    }
    stones.castShadow = stones.receiveShadow = true;
    this.frame.add(stones);
    const log = new CylinderGeometry(0.05, 0.065, 0.62, 7);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, m = new Mesh(log, charred); m.position.set(f.x + 0.2 * Math.cos(a), f.y + 0.16, f.z + 0.2 * Math.sin(a)); m.lookAt(f.x, f.y + 0.75, f.z); m.rotateX(Math.PI / 2); m.castShadow = true; this.frame.add(m); }
    // (Logs to sit on, on the far side of the fire from the way in to the mouth.)
    const bench = new CylinderGeometry(0.19, 0.2, 1.9, 9).rotateZ(Math.PI / 2);
    put(new Mesh(bench, barkPaint), f.x + 1.75, f.z - 0.4, 0.17, Math.PI / 2 + 0.25);
    put(new Mesh(bench, barkPaint), f.x + 0.4, f.z - 1.8, 0.17, 0.15);
    this.posts.push({ lat: f.x, t: f.z, r: 0.95 }, { lat: f.x + 1.75, t: f.z - 0.4, r: 0.55 }, { lat: f.x + 1.75, t: f.z + 0.5, r: 0.45 }, { lat: f.x + 0.4, t: f.z - 1.8, r: 0.55 }, { lat: f.x - 0.5, t: f.z - 1.8, r: 0.45 });
    // (Wood stacked across the way in from the fire, where the downhill game's camp had its ski rack.)
    const rx = -3.4, rt = tc + 1.2;
    const billet = new CylinderGeometry(0.08, 0.09, 0.75, 7).rotateX(Math.PI / 2);
    for (let i = 0; i < 6; i++) { const row = i < 3 ? 0 : 1, k = i < 3 ? i : i - 3; put(new Mesh(billet, barkPaint), rx - 0.9 + 0.17 * k + 0.08 * row, rt - 1.9, 0.09 + 0.15 * row, this.rng.range(-0.1, 0.1)); }
    this.posts.push({ lat: rx - 0.75, t: rt - 1.9, r: 0.45 });
    // (A torch on a post either side of the mouth.)
    const pole = new CylinderGeometry(0.045, 0.06, 2.1, 6).translate(0, 1.05, 0);
    for (const side of [-1, 1]) {
      const x = side * (CAVE.hw + 0.7), z = -0.9;
      put(new Mesh(pole, barkPaint), x, z);
      this.torches.push({ at: new Vector3(x, this.groundAt(x, z) + 2.22, z), facing: new Vector3(0, 0, -1), kind: 'post', power: 1 });
      this.posts.push({ lat: x, t: z, r: 0.3 });
    }
  }

  /**
   * What stands about the dungeon, room by room, as its kind has it, of the props made for it (`slopeProps.ts`): barrels, crates and sacks
   * in a store's corners; stone coffins in a crypt, urns, the dead; skulls and bones along an ossuary's walls; an altar in a shrine, its
   * candles, a candelabrum, a statue; bookcases round a library, a table with books, a scroll and a candle, stools; in a cell a bedroll,
   * a bucket, shackles on the wall and whoever was left there; in a guardroom a table and stools, a rack of spears, crates; crates and
   * gold in a vault; banners and braziers in a hall; cobwebs in the corners of the oldest rooms; rubble here and there. And the last
   * room's: a great coffin on its dais (a tomb), an altar on its dais (a sanctum), a desk (the warden's), heaps of gold (a hoard), and
   * before it the chest. Gives back the treasure's glow.
   */
  private layThings(): Mesh {
    const P = paintsOf(), rng = this.rng.fork('things'), deep = this.site.deep, half = DUNGEON.cell / 2, props = new Props();
    const at = (x: number, y: number, t: number) => new Vector3(x, y, t);
    /** The floor of the room being furnished, as the body can walk it (`floorOf`); none in the corridors. */
    let here: RoomFloor | null = null;
    /** Posts stood where they leave the ways through the room open (`RoomFloor.fits`); false, and none stood, where they would not. */
    const stand = (posts: Post[], also: [number, number][] = []): boolean => {
      if (here && !here.fits(posts, also)) return false;
      for (const p of posts) { this.posts.push(p); here?.add(p); }
      return true;
    };
    /**
     * A prop laid with its foot at (x, y, t), turned `turn`; in the way of one walking as far as it reaches, unless `free`. Not laid where
     * it would stand in the way between the room's doorways (a shrine's altar stood against its back wall, where the doorway down a stair
     * was, shut it): gives back whether it was.
     */
    const put = (k: PropKind, x: number, y: number, t: number, turn = 0, scale: number | [number, number, number] = 1, free = false): boolean => {
      const r = props.reach(k, scale);
      if (r > 0 && !free && !stand([{ lat: x, t, r }])) return false;
      props.put(k, at(x, y, t), turn, scale);
      return true;
    };
    /** Not laid, for what stands on something that was not (books on a table): its arguments still worked out, so that the choices drawn for them are drawn, and every later one is drawn as it was. */
    const none = (..._: unknown[]) => false;
    const onFloor = (x: number, t: number, f: number) => this.openAt(x, t) && Math.abs(this.floorIn(x, t) - f) < 0.01;
    /** `n` small things of kind `k` strewn about (`x`, `t`), `r` either way, on the floor `f` (not in the way). */
    const strew = (k: PropKind, x: number, t: number, n: number, r: number, f: number, scale: () => number = () => 1) => {
      for (let i = 0; i < n; i++) { const px = x + rng.range(-r, r), pt = t + rng.range(-r, r); if (onFloor(px, pt, f)) put(k, px, deep + f, pt, rng.range(0, 6.3), scale(), true); }
    };
    /** Each square of a room's walls with rock behind it (not a way in): where its middle is against the wall, and which way it faces in. */
    const walls_ = (x0: number, t0: number, x1: number, t1: number): [number, number, Vector3][] => {
      const out: [number, number, Vector3][] = [];
      for (let x = x0 + half; x < x1; x += DUNGEON.cell) { if (!this.openAt(x, t0 - 0.5)) out.push([x, t0, new Vector3(0, 0, 1)]); if (!this.openAt(x, t1 + 0.5)) out.push([x, t1, new Vector3(0, 0, -1)]); }
      for (let t = t0 + half; t < t1; t += DUNGEON.cell) { if (!this.openAt(x0 - 0.5, t)) out.push([x0, t, new Vector3(1, 0, 0)]); if (!this.openAt(x1 + 0.5, t)) out.push([x1, t, new Vector3(-1, 0, 0)]); }
      return out;
    };
    /** Facing `n` (level): the turn about the upright that brings a prop's front (+z) round to it. */
    const facing = (n: { x: number; z: number }) => Math.atan2(n.x, n.z);
    /** Against a wall square: something of kind `k` with its back to it, `off` out from it. */
    const onWall = (k: PropKind, [x, t, n]: [number, number, Vector3], y: number, off: number, free = false) => put(k, x + n.x * off, y, t + n.z * off, facing(n), 1, free);
    /** A wall square no torch hangs on (a bookcase or a banner there would hide it, and stand dark in front of its light). */
    const bare = ([x, t]: [number, number, Vector3]) => !this.torches.some((q) => q.kind === 'wall' && Math.hypot(q.at.x - x, q.at.z - t) < 0.8);
    // (Which way into each room its doorway leads, from the corridor: the room's far side is the way on from there.)
    const into = (i: number): [number, number] => { const d = this.layout.doors.find((q) => this.layout.roomAt[(q.r + q.dr) * this.layout.cols + q.c + q.dc] === i); return d ? [d.dc, d.dr] : [0, 1]; };
    const theme = this.layout.tags.theme;
    this.layout.rooms.forEach((room, ri) => {
      const f = room.level * DROP, y = deep + f, x0 = this.latOf(room.c0) - half, t0 = this.tOf(room.r0) - half, x1 = x0 + room.w * DUNGEON.cell, t1 = t0 + room.h * DUNGEON.cell;
      const cx = (x0 + x1) / 2, ct = (t0 + t1) / 2, small = Math.min(x1 - x0, t1 - t0) / 2, [dc, dr] = into(ri), roof = y + DUNGEON.room;
      // (Its corners, those with wall on both sides, clear of the ways in; its walls; the side across from the way in, a little in from it.)
      const corners = ([[x0, t0, 1, 1], [x1, t0, -1, 1], [x0, t1, 1, -1], [x1, t1, -1, -1]] as const).filter(([x, t, sx, st]) => !this.openAt(x - sx * 0.5, t + st * 1) && !this.openAt(x + sx * 1, t - st * 0.5));
      const sides = walls_(x0, t0, x1, t1), back = (inset: number, [wc, wr]: [number, number] = [dc, dr]) => [cx + wc * ((x1 - x0) / 2 - inset), ct + wr * ((t1 - t0) / 2 - inset)] as [number, number];
      const toward = Math.atan2(-dc, -dr), side = new Vector3(-dr, 0, dc);
      const fl = (here = this.floorOf(ri));
      /**
       * The room's side to set its great piece against: across from the way in, as it was, unless what would stand there (`posts`) shuts
       * a way through the room (a doorway in that wall), or leaves the spots `also` out of reach; then either side of it, then the side of
       * the way in. None where no side will do.
       */
      const sideFor = (posts: (w: [number, number]) => Post[], also: (w: [number, number]) => [number, number][] = () => []): [number, number] | null => {
        for (const w of [[dc, dr], [-dr, dc], [dr, -dc], [-dc, -dr]] as [number, number][]) if (fl.fits(posts(w), also(w))) return w;
        return null;
      };
      const cobwebs = (n: number) => { for (const [x, t, sx, st] of corners.slice(0, n)) put('cobweb', x + sx * 0.3, roof - 0.35, t + st * 0.3, Math.atan2(sx, st) + Math.PI, 1, true); };
      switch (room.kind) {
        case 'store':
          for (const [x, t, sx, st] of corners.slice(0, 3)) for (let i = 0; i < 4; i++) {
            const px = x + sx * (0.5 + (i % 2) * 0.8), pt = t + st * (0.5 + (i >> 1) * 0.8), pick = rng.next();
            if (pick < 0.4) put('barrel', px, y, pt, rng.range(0, 6.3));
            else if (pick < 0.8) { const laid = put('crate', px, y, pt, rng.range(-0.3, 0.3)); if (rng.chance(0.4)) (laid ? put : none)('crate', px, y + 0.7, pt, rng.range(-0.6, 0.6), 0.8, true); }
            else put('sack', px, y, pt, rng.range(0, 6.3));
          }
          strew('rubble', cx, ct, 3, small - 0.6, f);
          cobwebs(1);
          break;
        case 'crypt': {
          const along = room.w >= room.h, n = Math.max(1, Math.min(3, Math.floor((along ? room.w : room.h) * 0.8)));
          for (let i = 0; i < n; i++) {
            const k = (i + 0.5) / n, px = along ? x0 + (x1 - x0) * k : cx, pt = along ? ct : t0 + (t1 - t0) * k, turn = along ? 0 : Math.PI / 2;
            if (stand([-0.6, 0.6].map((s) => ({ lat: px + (along ? 0 : s), t: pt + (along ? s : 0), r: 0.6 })))) put('sarcophagus', px, y, pt, turn, 1, true);
          }
          for (const [x, t, sx, st] of corners.slice(0, 2)) put('urn', x + sx * 0.45, y, t + st * 0.45, rng.range(0, 6.3));
          if (rng.chance(0.5)) strew('skeleton', cx, ct, 1, small - 1.2, f);
          strew('bones', cx, ct, 5, small - 0.4, f);
          strew('skull', cx, ct, 3, small - 0.4, f);
          cobwebs(3);
          break;
        }
        case 'ossuary':
          // (Along every wall, a heap: skulls in rows over bones.)
          for (const w of sides) for (const s of [-1.05, -0.35, 0.35, 1.05]) {
            const [x, t, n] = w, along = new Vector3(-n.z, 0, n.x), px = x + n.x * 0.3 + along.x * s, pt = t + n.z * 0.3 + along.z * s;
            const lay = stand([{ lat: px, t: pt, r: 0.3 }]) ? put : none;
            lay('bones', px, y, pt, facing(n) + rng.range(-0.3, 0.3), 1, true);
            lay('skull', px, y + 0.08, pt, facing(n) + rng.range(-0.4, 0.4), 1, true);
            if (rng.chance(0.6)) lay('skull', px + n.x * 0.05, y + 0.27, pt + n.z * 0.05, facing(n) + rng.range(-0.4, 0.4), 1, true);
          }
          strew('skeleton', cx, ct, 1, small - 1.4, f);
          strew('bones', cx, ct, 4, small - 0.8, f);
          cobwebs(4);
          break;
        case 'shrine': {
          const w = sideFor((w) => { const [ax, at_] = back(0.9, w); return [{ lat: ax, t: at_, r: props.reach('altar') }]; });
          if (w) {
            const [ax, at_] = back(0.9, w), toward = Math.atan2(-w[0], -w[1]), side = new Vector3(-w[1], 0, w[0]);
            put('altar', ax, y, at_, toward);
            for (let i = 0; i < 4; i++) put('candlestick', ax + side.x * (i - 1.5) * 0.4, y + 0.98, at_ + side.z * (i - 1.5) * 0.4, 0, 1, true);
            for (const s of [-1, 1]) put('candelabrum', ax + side.x * s * 1.5, y, at_ + side.z * s * 1.5 - w[1] * 0.2, toward);
          }
          if (corners.length) { const [x, t, sx, st] = corners[0]; put('statue', x + sx * 0.9, y, t + st * 0.9, Math.atan2(sx, st)); }
          strew('rubble', cx, ct, 2, small - 0.8, f);
          break;
        }
        case 'library':
          for (const w of sides.filter(bare)) onWall('bookcase', w, y, 0.22);
          if (small >= 2.5) {
            const on = put('table', cx, y, ct, rng.range(-0.15, 0.15)) ? put : none;
            on('books', cx - 0.4, y + 0.82, ct + 0.1, rng.range(0, 6.3), 1, true);
            on('scroll', cx + 0.2, y + 0.82, ct - 0.1, rng.range(0, 6.3), 1, true);
            on('candlestick', cx + 0.6, y + 0.82, ct + 0.2, 0, 1, true);
            for (const s of [-1, 1]) put('stool', cx + s * 0.4, y, ct + s * 0.75, rng.range(0, 6.3));
          }
          strew('books', cx, ct, 2, small - 1, f);
          cobwebs(2);
          break;
        case 'cell': {
          const w = sides[rng.int(0, Math.max(0, sides.length - 1))];
          if (w) { const [x, t, n] = w; put('bedroll', x + n.x * 0.55, y, t + n.z * 0.55, facing(n) + Math.PI / 2); }
          if (sides.length > 1) onWall('shackles', sides[(sides.indexOf(w) + 1) % sides.length], y, 0.02, true);
          put('bucket', x0 + 0.45, y, t0 + 0.45, rng.range(0, 6.3));
          if (rng.chance(0.4)) strew('skeleton', cx, ct, 1, 0.3, f); else strew('bones', cx, ct, 2, small - 0.5, f);
          cobwebs(1);
          break;
        }
        case 'guard':
          (put('table', cx, y, ct, rng.range(-0.2, 0.2)) ? put : none)('candlestick', cx + 0.5, y + 0.82, ct, 0, 1, true);
          for (const s of [-1, 1]) put('stool', cx + s * 1.25, y, ct + rng.range(-0.3, 0.3), rng.range(0, 6.3));
          if (sides.length) onWall('weaponRack', sides[0], y, 0.2);
          for (const [x, t, sx, st] of corners.slice(0, 1)) for (let i = 0; i < 2; i++) put(i ? 'barrel' : 'crate', x + sx * (0.5 + i * 0.85), y, t + st * 0.5, rng.range(-0.3, 0.3));
          break;
        case 'vault':
          for (const [x, t, sx, st] of corners.slice(0, 3)) for (let i = 0; i < 3; i++) put(i === 2 ? 'sack' : 'crate', x + sx * (0.5 + (i % 2) * 0.8), y, t + st * (0.5 + (i >> 1) * 0.8), rng.range(-0.2, 0.2));
          strew('coins', cx, ct, 6, small - 0.7, f);
          if (small >= 2.5) put('goldHeap', cx, y, ct, rng.range(0, 6.3), 0.6);
          break;
        case 'hall':
          // (Banners down its walls, in a temple or a tomb; a brazier burning either side of its middle.)
          if (theme === 'temple' || theme === 'tomb') for (const w of sides.filter(bare).filter((_, i) => i % 2 === 0)) onWall('banner', w, y, 0.02, true);
          for (const s of [-1, 1]) put('brazier', cx + side.x * s * 1.5 + rng.range(-0.1, 0.1), y, ct + side.z * s * 1.5, 0);
          strew('rubble', cx, ct, 4, small - 0.4, f);
          cobwebs(2);
          break;
        case 'gate':
          for (const [x, t, sx, st] of corners.slice(0, 2)) put(theme === 'tomb' || theme === 'temple' ? 'urn' : 'barrel', x + sx * 0.45, y, t + st * 0.45, rng.range(0, 6.3));
          break;
        default: {
          // The last room: across from the way in, what it is for; and the chest before it. Against another side where that one would
          // shut a way through the room or keep the chest from being come to (`sideFor`); the chest alone where no side has room for
          // both; and where none has room even for it, as it was.
          const great = room.kind === 'tomb' || room.kind === 'sanctum', inset = great ? 1.6 : 1.2, ahead = great ? 2.9 : room.kind === 'warden' ? 1.9 : 1.4;
          const pieces = (w: [number, number], whole: boolean): Post[] => {
            const [bx, bt] = back(inset, w), out: Post[] = [{ lat: bx - w[0] * ahead, t: bt - w[1] * ahead, r: 0.72 }];
            if (whole && great) for (const s of [-1.1, 0, 1.1]) out.push({ lat: bx + w[0] * s, t: bt + w[1] * s, r: 1.3 });
            if (whole && room.kind === 'warden') out.push({ lat: bx, t: bt, r: props.reach('desk') });
            return out;
          };
          // (Where the chest is opened from: a step before it, and the spot a script walks to first, `spot('tomb')`.)
          const before = (w: [number, number]): [number, number][] => { const [bx, bt] = back(inset, w); return [1.3, 2.4].map((d) => [bx - w[0] * (ahead + d), bt - w[1] * (ahead + d)]); };
          const both = sideFor((w) => pieces(w, true), before), whole = !!both, w = both ?? sideFor((w) => pieces(w, false), before) ?? [dc, dr];
          const [wc, wr] = w, [bx, bt] = back(inset, w), toward = Math.atan2(-wc, -wr), side = new Vector3(-wr, 0, wc), lay = whole ? put : none;
          // (The chest and the great piece first, so that nothing laid after stands between them and the way in.)
          const cx2 = bx - wc * ahead, ct2 = bt - wr * ahead;
          this.chest.at.copy(this.toLand(cx2, y, ct2));
          this.chestTurn = Math.atan2(wc, wr);
          for (const p of pieces(w, whole)) { this.posts.push(p); fl.add(p); }
          for (const [x, t] of before(w)) fl.keep(x, t);
          if (great) {
            lay('dais', bx, y, bt, toward, room.kind === 'tomb' ? 1 : [1, 1, 0.8], true);
            if (room.kind === 'tomb') lay('sarcophagus', bx, y + 0.34, bt, toward, 1.2, true);
            else {
              lay('altar', bx, y + 0.34, bt, toward, 1, true);
              for (let i = 0; i < 5; i++) lay('candlestick', bx + side.x * (i - 2) * 0.35, y + 1.32, bt + side.z * (i - 2) * 0.35, 0, 1, true);
              for (const s of sides.filter(bare).filter(([x, t]) => Math.hypot(x - bx, t - bt) < 2.5)) lay('banner', s[0] + s[2].x * 0.02, y, s[1] + s[2].z * 0.02, facing(s[2]), 1, true);
            }
            if ((wc ? t1 - t0 : x1 - x0) >= 6) for (const s of [-1, 1]) lay('statue', bx + side.x * s * 2.2, y, bt + side.z * s * 2.2, toward);
            for (const s of [-1, 1]) lay('brazier', bx - wc * 2.6 + side.x * s * 1.7, y, bt - wr * 2.6 + side.z * s * 1.7, 0);
            for (const [x, t, sx, st] of corners.slice(0, 2)) put('urn', x + sx * 0.45, y, t + st * 0.45, rng.range(0, 6.3));
          } else if (room.kind === 'warden') {
            // (The desk's post stood with the chest's.)
            lay('desk', bx, y, bt, toward, 1, true);
            lay('stool', bx + wc * 0.9, y, bt + wr * 0.9, 0);
            lay('candlestick', bx + side.x * 0.6, y + 0.84, bt + side.z * 0.6, 0, 1, true);
            lay('books', bx - side.x * 0.5, y + 0.84, bt - side.z * 0.5, rng.range(0, 6.3), 1, true);
            for (const w of sides.filter((_, i) => i % 3 === 1)) onWall('shackles', w, y, 0.02, true);
            for (const [x, t, sx, st] of corners.slice(0, 2)) put('barrel', x + sx * 0.55, y, t + st * 0.55, 0);
          } else {
            for (const [x, t, sx, st] of corners) put('goldHeap', x + sx * 0.8, y, t + st * 0.8, rng.range(0, 6.3), rng.range(0.8, 1.2));
            for (const [x, t, sx, st] of corners.slice(0, 2)) put('crate', x + sx * 0.5 + (sx > 0 ? 1.3 : -1.3), y, t + st * 0.5, rng.range(-0.3, 0.3));
          }
          for (let i = 0; i < (room.kind === 'hoard' ? 14 : 7); i++) {
            const a = rng.range(0, 6.3), d = 0.75 + rng.range(0, room.kind === 'hoard' ? 1.5 : 1.0) ** 2, px = cx2 + Math.sin(a) * d, pt = ct2 + Math.cos(a) * d;
            if (onFloor(px, pt, f) && Math.hypot(px - bx, pt - bt) > 1.4) put('coins', px, y, pt, rng.range(0, 6.3), 1, true);
          }
          strew('skeleton', cx - wc * 1.5, ct - wr * 1.5, room.kind === 'hoard' ? 0 : 1, 1, f);
          strew('bones', cx, ct, 4, small - 0.6, f);
          cobwebs(2);
        }
      }
    });
    here = null;
    // (Here and there in the corridors, rubble fallen from the roof.)
    for (let r = 0; r < this.layout.rows; r++) for (let c = 0; c < this.layout.cols; c++) {
      const k = r * this.layout.cols + c;
      if (this.layout.cells[k] === 1 && this.layout.down[k] < 0 && rng.chance(0.18)) strew('rubble', this.latOf(c), this.tOf(r), 2, 1.1, this.layout.floor[k]);
    }
    // The flames the props hold (candles, braziers), each a little light; then the props drawn, lit by every light there is.
    for (const flame of props.flames()) this.torches.push({ at: flame.at, facing: UP.clone(), kind: flame.power > 0.5 ? 'brazier' : 'candle', power: flame.power });
    for (const { stuff, shape, at: list } of props.parts()) {
      const mesh = new InstancedMesh(shape, this.lit(this.stuffOf(stuff), shape, list.map((x) => new Vector3().setFromMatrixPosition(x)), STUFF_PAINT[stuff] ? P[STUFF_PAINT[stuff]!].map : undefined, true), list.length);
      list.forEach((x, i) => mesh.setMatrixAt(i, x));
      mesh.receiveShadow = true;
      mesh.castShadow = stuff !== 'cloth';
      this.inner.add(mesh);
    }
    const woodM = () => this.stuffOf('wood');
    const goldM = new CaveMaterial({ color: 0xffc040, roughness: 0.3, metalness: 1 });
    // The doors left standing open against the walls, and the portcullises drawn up into their lintels.
    const iron = new CaveMaterial({ color: 0x3a3a3e, roughness: 0.5, metalness: 0.8 }), plank = woodM();
    for (const d of this.layout.doors) {
      if (d.kind === 'arch') continue;
      const x = this.latOf(d.c), t = this.tOf(d.r), go = new Vector3(d.dc, 0, d.dr), side = new Vector3(-d.dr, 0, d.dc), f = this.edgeFloor(d.c, d.r, d.dc, d.dr), roof = this.layout.top[d.r * this.layout.cols + d.c];
      const edge = new Vector3(x, deep + f, t).addScaledVector(go, half - 0.22), c = new Color();
      this.lightAt(edge.clone().addScaledVector(UP, 1.5), UP, c);
      if (d.kind === 'door') {
        const leaf = new Mesh(new BoxGeometry(DUNGEON.cell - 1.0, roof - f - 0.62, 0.08).translate((DUNGEON.cell - 1.0) / 2, (roof - f - 0.62) / 2, 0), this.glowing(plank, c, P.wood.map));
        const s = rng.chance(0.5) ? 1 : -1;
        leaf.position.copy(edge).addScaledVector(side, s * (half - 0.48)).addScaledVector(go, 0.28);
        leaf.rotation.y = Math.atan2(side.x * s, side.z * s) - Math.PI / 2 + s * 0.25;
        leaf.castShadow = true;
        this.inner.add(leaf);
      } else {
        const bars: BufferGeometry[] = [], w = DUNGEON.cell - 0.96, hgt = roof - f - 0.62 - 2.7;
        for (let i = 0; i <= 10; i++) bars.push(new CylinderGeometry(0.025, 0.025, hgt + 0.5, 5).translate(-w / 2 + (w * i) / 10, 2.7 + (hgt + 0.5) / 2, 0));
        for (const y of [2.82, 2.7 + hgt]) bars.push(new BoxGeometry(w, 0.05, 0.05).translate(0, y, 0));
        const grate = new Mesh(mergeGeometries(bars), this.glowing(iron, c));
        grate.position.copy(edge);
        grate.rotation.y = Math.atan2(side.x, side.z) - Math.PI / 2;
        this.inner.add(grate);
      }
    }
    // The chest: a box of planks bound with iron, its lid on a hinge along its back.
    const chest = new Group(), wood = woodM(), local = new Vector3(...this.localOf(this.chest.at)), c = new Color();
    this.lightAt(local.clone().setY(this.chest.at.y + 0.8), UP, c);
    const body = new Mesh(new BoxGeometry(1.1, 0.6, 0.7).translate(0, 0.3, 0), this.glowing(wood, c, P.wood.map)), ironC = this.glowing(iron.clone() as MeshStandardNodeMaterial, c);
    const band = new BoxGeometry(0.06, 0.62, 0.72).translate(0, 0.31, 0);
    for (const bx of [-0.42, 0.42]) { const b = new Mesh(band, ironC); b.position.x = bx; chest.add(b); }
    const lid = new Mesh(new CylinderGeometry(0.35, 0.35, 1.1, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(0, 0, -0.35), this.glowing(woodM(), c, P.wood.map));
    this.lid.position.set(0, 0.6, 0.35);
    this.lid.add(lid);
    const gold = new Mesh(new SphereGeometry(0.42, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.15, 0.45, 0.72).translate(0, 0.42, 0), this.glowing(goldM.clone() as MeshStandardNodeMaterial, c.clone().multiplyScalar(1.5)));
    chest.add(body, this.lid, gold);
    chest.position.set(local.x, this.chest.at.y, local.z);
    chest.rotation.y = this.chestTurn;
    chest.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
    this.inner.add(chest);
    const glowPaint = new MeshBasicNodeMaterial({ map: P.puff, transparent: true, depthWrite: false, blending: AdditiveBlending });
    glowPaint.colorNode = vec3(1, 0.7, 0.25).mul(texture(P.puff, uv()).a).mul(0.8).mul(sin(time.mul(2.3)).mul(0.15).add(0.85));
    const glow = new Mesh(new PlaneGeometry(2.4, 2.4), glowPaint);
    glow.position.set(local.x, this.chest.at.y + 0.9, local.z);
    glow.visible = false;
    this.inner.add(glow);
    return glow;
  }
  /** A material lit as the dungeon's stone is, by the light `c` where its one thing stands. */
  private glowing(m: MeshStandardNodeMaterial, c: Color, paint?: Texture): MeshStandardNodeMaterial {
    const albedo = paint ? (texture(paint, uv()).rgb as N).mul(m.color) : vec3(m.color.r, m.color.g, m.color.b);
    m.emissiveNode = (albedo as N).mul(vec3(c.r, c.g, c.b)).mul(0.8).mul(this.flicker);
    m.lightsNode = lights([this.lantern]);
    this.cutAway(m);
    return m;
  }

  // ---------------------------------------------------------------------------------------------------------- what it is asked

  /** A point of the land in the cave's own frame: across, in, and up as it is. */
  localOf(p: { x: number; z: number; y?: number }): [number, number, number] { const [t, lat] = siteLocal(this.site, p.x, p.z); return [lat, p.y ?? 0, t]; }
  /**
   * Whether an eye at a point of the land is in the dungeon or the tunnel and cannot see the mouth from there, across the plan: the world
   * outside cannot be seen from it, and need not be drawn (`WorldCaves.buried`).
   */
  shutIn(eye: Vector3): boolean {
    if (!this.inside(eye.x, eye.z)) return false;
    const [lat, , t] = this.localOf(eye);
    return t > 2 && !this.sees(new Vector3(lat, 0, t), new Vector3(0, 0, -0.5));
  }
  /** Whether a point is in the camp (as the way in to the mouth, before it). */
  inCamp(x: number, z: number, more = 0): boolean {
    const [t, lat] = siteLocal(this.site, x, z);
    return Math.hypot(x - this.site.camp.x, z - this.site.camp.z) < CAVE.campR + more || (t < 0.5 && t > -CAVE.campR && Math.abs(lat) < CAVE.hw + more);
  }
  /**
   * Whether a point is inside, in the tunnel or the dungeon (past the mouth), or in the doorway of the way out to the deeps, where one
   * may walk (`passAt`): left out, the half metre of it before the deeps take one over was taken for out of the cave (on the downhill
   * game, which put one's skis back on there).
   */
  inside(x: number, z: number): boolean {
    const [t, lat] = siteLocal(this.site, x, z);
    return t > 0 && (t <= this.site.length ? Math.abs(lat) < CAVE.hw + CAVE.rough : this.openAt(lat, t) || this.outExit(lat, t));
  }
  /**
   * Whether a point inside is still near the mouth: in the tunnel where it runs under the hole cut in the land for it, which only the
   * mound covers (`holeTo`), and not yet where the land lies over it. There, seen from above, the land about may still be drawn.
   */
  shallow(x: number, z: number): boolean {
    const [t] = siteLocal(this.site, x, z);
    return this.inside(x, z) && t <= this.site.holeTo;
  }
  /** How far into the dark a point is: none outside, all of it some metres down the tunnel and in the dungeon. */
  darkness(p: Vector3): number {
    // (Only within the cave's own hollow, between its floor and its roof: not on the snow over it, nor anywhere else about it.)
    const [t, lat] = siteLocal(this.site, p.x, p.z), L = this.site.length;
    if (t <= 0) return 0;
    if (t <= L) {
      const floor = floorAt(this.site, t);
      return Math.abs(lat) < CAVE.hw + CAVE.rough && p.y > floor - 0.5 && p.y < floor + CAVE.tall + CAVE.rough ? smooth((t - 0.8) / 7) : 0;
    }
    const k = this.cellAt(lat, t);
    if (!k || !this.open(k[0], k[1])) return 0;
    const floor = this.site.deep + this.floorIn(lat, t), roof = this.site.deep + this.layout.top[k[1] * this.layout.cols + k[0]];
    return p.y > floor - 0.5 && p.y < roof + 0.5 ? smooth((t - 0.8) / 7) : 0;
  }
  /** The floor's height under one on foot inside; none outside (the snow's, then). */
  floorUnder(x: number, z: number): number | null {
    const [t, lat] = siteLocal(this.site, x, z);
    if (t < 0) return null;
    return t <= this.site.length ? floorAt(this.site, t) : this.site.deep + this.floorIn(lat, t);
  }
  /** How many torches burn in it, and rooms it has (for a script). */
  get counts() { return { seed: this.seed, tags: Object.values(this.layout.tags).join(','), name: this.layout.name, torches: this.torches.length, rooms: this.layout.rooms.map((r) => `${r.kind}${r.level < 0 ? ' (below)' : ''}`), doors: this.layout.doors.map((d) => d.kind), length: +this.site.length.toFixed(1), deep: +(this.site.y0 - this.site.deep).toFixed(1) }; }
  /** Where the camp's fire is, in the land. */
  get fireSpot(): Vector3 { return this.toLand(this.fireAt.x, this.fireAt.y, this.fireAt.z); }

  /** The dungeon's name, and what kind of place it is (as One Page Dungeon names its own). */
  get title(): { name: string; about: string } { return { name: this.layout.name, about: this.layout.about }; }
  /**
   * What its plan in the corner is drawn from (`drawDungeonPlan`): its lattice, what of it has been seen, its chest, and where on the
   * lattice the walker at `x`, `z` stands and which way it faces, `yaw` (columns across the lattice, rows in from the gate).
   */
  planOf(x: number, z: number, yaw: number): DungeonPlanOf {
    const S = this.site, L = this.layout, onLattice = (px: number, pz: number) => { const [t, lat] = siteLocal(S, px, pz); return { c: lat / DUNGEON.cell + L.cols / 2, r: (t - S.length) / DUNGEON.cell }; };
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    return {
      layout: L, seen: this.seen, name: L.name,
      walker: { ...onLattice(x, z), dc: fx * S.az - fz * S.ax, dr: fx * S.ax + fz * S.az },
      chest: { ...onLattice(this.chest.at.x, this.chest.at.z), opened: this.chest.opened },
    };
  }
  /** The room a point of the land is in, if it is in one: which, and what is said of it. */
  roomAt(x: number, z: number): { i: number; note: string; kind: string } | null {
    const [t, lat] = siteLocal(this.site, x, z), k = t > this.site.length ? this.cellAt(lat, t) : null;
    const i = k ? this.layout.roomAt[k[1] * this.layout.cols + k[0]] : -1;
    return i < 0 ? null : { i, note: this.layout.rooms[i].note, kind: this.layout.rooms[i].kind };
  }
  /** Where to stand (in the land) and which way to face, for a script: in the camp facing the mouth, inside the gate, before the chest, or in room `room`. */
  spot(where: 'camp' | 'gate' | 'tomb' | 'room' | 'stair', room = 0): { x: number; z: number; heading: number } {
    const turn = Math.atan2(this.site.ax, this.site.az);
    if (where === 'stair') {
      // (At the head of the first stair down, looking down it; or, room 1, at its foot looking up.)
      const k = this.layout.down.findIndex((d, i) => d >= 0 && this.layout.down[i] >= 0), c = k % this.layout.cols, r = (k / this.layout.cols) | 0;
      if (k < 0) return this.spot('gate');
      const [dc, dr] = WAYS[this.layout.down[k]], up = room === 1, back = up ? 3.3 * DUNGEON.cell / 2 + 1.5 : 1.5 + DUNGEON.cell / 2;
      const lat = this.latOf(c) + (up ? dc : -dc) * back, t = this.tOf(r) + (up ? dr : -dr) * back;
      return { ...sitePoint(this.site, t, lat), heading: Math.atan2(up ? -dc : dc, up ? -dr : dr) + turn };
    }
    if (where === 'room') {
      // (Just inside its doorway, looking in.)
      const r = this.layout.rooms[Math.min(room, this.layout.rooms.length - 1)], i = this.layout.rooms.indexOf(r), half = DUNGEON.cell / 2;
      const d = this.layout.doors.find((q) => this.layout.roomAt[(q.r + q.dr) * this.layout.cols + q.c + q.dc] === i);
      const lat = d ? this.latOf(d.c) + d.dc * (half + 0.8) : this.latOf(r.c0 + (r.w >> 1)), t = d ? this.tOf(d.r) + d.dr * (half + 0.8) : this.tOf(r.r0 + (r.h >> 1));
      return { ...sitePoint(this.site, t, lat), heading: (d ? Math.atan2(d.dc, d.dr) : 0) + turn };
    }
    if (where === 'camp') return { ...this.site.camp, heading: turn };
    if (where === 'gate') return { ...sitePoint(this.site, this.site.length + 1.5, 0), heading: turn };
    const [lat, , t] = this.localOf(this.chest.at), a = this.chestTurn, p = sitePoint(this.site, t - 2.4 * Math.cos(a), lat - 2.4 * Math.sin(a));
    return { ...p, heading: a + turn };
  }
  /** What stands about cut away, seen from above, over the height of the floor the one on foot is on (`overhead`). */
  private cutAway(m: MeshStandardNodeMaterial) {
    m.opacityNode = select(positionWorld.y.greaterThan(this.cutAt), float(0), float(1)).mul(this.fog());
    m.alphaTestNode = float(0.5);
  }
  /**
   * Whether a point drawn is in a square seen (1) or not (0), while the fog is on: the point taken a hand along its surface's normal,
   * so that a wall, which stands on the line between two squares, is the open square's it faces, and the top of a wall the rock's beside
   * it (which is seen as the open squares beside it are). The tunnel and the camp, short of the lattice, always seen.
   */
  private fog(): N {
    const L = this.layout, p = (this.toFrame as N).mul(vec4((positionWorld as N).add((normalWorld as N).mul(0.35)), 1)).xyz;
    const c = p.x.div(DUNGEON.cell).add(L.cols / 2).floor(), r = p.z.sub(this.site.length).div(DUNGEON.cell).floor();
    const seen = (texture(this.fogMap, vec2(c.add(0.5).div(L.cols), r.add(0.5).div(L.rows))) as N).r;
    return select(r.lessThan(0), float(1), mix(float(1), seen, this.fogOn));
  }
  /** A square seen, and the rock about it with it (its walls' tops, its caps), the picture of what is seen made again. */
  private see(c: number, r: number): boolean {
    const L = this.layout;
    let more = false;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const cc = c + dc, rr = r + dr;
      if (cc < 0 || rr < 0 || cc >= L.cols || rr >= L.rows) continue;
      const k = rr * L.cols + cc;
      if (this.seen[k] || ((dc || dr) && L.cells[k] > 0)) continue;
      this.seen[k] = 1; more = true;
      (this.fogMap.image.data as Uint8Array).set([255, 255, 255, 255], k * 4);
    }
    return more;
  }
  /**
   * What the one on foot at `at` (in the land) sees of the lattice, seen from now on: every open square within eighteen metres that a line
   * from it reaches across the plan (`sees`), and the one it stands in. Looked over a few times a second, and only as it moves.
   */
  private lookAbout(at: Vector3, seconds: number): void {
    const [lat, , t] = this.localOf(at), here = this.cellAt(lat, t), key = here ? `${here[0]},${here[1]},${Math.round(lat)},${Math.round(t)}` : '';
    if (!here || (key === this.lookedFrom && seconds - this.lookedAt < 1)) return;
    if (seconds - this.lookedAt < 0.15) return;
    this.lookedAt = seconds; this.lookedFrom = key;
    const L = this.layout, from = new Vector3(lat, 0, t), R = 6;
    let more = this.see(here[0], here[1]);
    for (let r = here[1] - R; r <= here[1] + R; r++) for (let c = here[0] - R; c <= here[0] + R; c++) {
      if (!this.open(c, r) || this.seen[r * L.cols + c]) continue;
      const to = new Vector3(this.latOf(c), 0, this.tOf(r));
      if (Math.hypot(to.x - lat, to.z - t) > 18) continue;
      // (Any of its middle and its corners in sight: a doorway seen through shows the near side of the room beyond.)
      const h = DUNGEON.cell * 0.42;
      if ([[0, 0], [-h, -h], [h, -h], [-h, h], [h, h]].some(([dx, dz]) => this.sees(from, to.clone().add(new Vector3(dx, 0, dz))))) more = this.see(c, r) || more;
    }
    if (more) this.fogMap.needsUpdate = true;
  }
  /** Whether a point of the land in the dungeon is in sight of the one on foot at `from` now: near enough, and nothing solid between. */
  inSight(from: Vector3, p: Vector3): boolean {
    const [la, , ta] = this.localOf(from), [lb, , tb] = this.localOf(p);
    return Math.hypot(lb - la, tb - ta) < 22 && this.sees(new Vector3(la, 0, ta), new Vector3(lb, 0, tb));
  }
  /**
   * The dungeon's plan as it has been seen, for a map: its lattice's size, what each square is (0 rock, 1 hall, 2 room, 3 stair), which
   * room, and whether seen; its rooms (kind and what is said of each); the square a point of the land is in, and where in it; and the way
   * the lattice lies in the land (radians, from the land's +z to the cave's way in).
   */
  plan(): { cols: number; rows: number; kind: Uint8Array; room: Int16Array; seen: Uint8Array; rooms: { kind: string; note: string }[]; name: string; turn: number } {
    const L = this.layout, kind = new Uint8Array(L.cols * L.rows);
    for (let k = 0; k < kind.length; k++) kind[k] = L.cells[k] === 1 && L.down[k] >= 0 ? 3 : L.cells[k];
    return { cols: L.cols, rows: L.rows, kind, room: L.roomAt, seen: this.seen, rooms: L.rooms.map((r) => ({ kind: r.kind, note: r.note })), name: L.name, turn: Math.atan2(this.site.ax, this.site.az) };
  }
  /** Where a point of the land lies on the plan: in squares, across (`c`) and in (`r`), as fractions; none outside the lattice. */
  onPlan(x: number, z: number): { c: number; r: number } | null {
    const [lat, , t] = this.localOf({ x, z }), c = lat / DUNGEON.cell + this.layout.cols / 2, r = (t - this.site.length) / DUNGEON.cell;
    return r < 0 || c < 0 || c >= this.layout.cols || r >= this.layout.rows ? null : { c, r };
  }
  /**
   * Seen from above on foot (asked: "Lets have the view top down / isometric like minecraft dungeons or diablo 4 etc. ... adapting the
   * view / camera / drawing to properly work for this way"), and inside (`under`): the cave's stone cut away over a height above its own
   * floor, its roofs and the tops of its walls, the cut faces capped dark; what stands about cut over that height above `floor`, the floor
   * the one on foot stands on; the mound and the rock face over it all not drawn. Else drawn whole.
   */
  overhead(on: boolean, under: boolean, floor: number): void {
    const cut = on && under;
    this.cutOver.value = cut ? CUT : 1e5;
    this.cutAt.value = cut ? floor + CUT + 0.6 : 1e5;
    this.capMesh.visible = cut;
    for (const m of this.outside) m.visible = !cut;
    this.seenFromAbove = cut;
  }
  private seenFromAbove = false;
  /** Drawn whole however far off the eye is, for a picture of all of it (`__slope.cutaway`): the dungeon, no plug in the mouth, nothing cut away. */
  drawWhole(): void { this.overhead(false, false, 0); this.inner.visible = true; }
  /** Let go of with its land: what is its own and not in the land's group, the map of what has been seen (a picture the land's letting go never reaches, as it is in no mesh's paint but only read by one). */
  dispose(): void { this.fogMap.dispose(); }
  /**
   * The way from the camp to the chest, as points in the world (for a script to walk the body along, and to check that it gets there):
   * out of the camp to the mouth, down the tunnel to the gate; then across the dungeon on a grid a quarter of a metre across, round the
   * rock and whatever stands in it (kept off by more than the body's breadth where it can be, by its breadth where it cannot), by the
   * fewest steps the grid has through its corridors, doorways and stairs, pulled straight, to a step before the chest. (From square middle
   * to square middle it walked into what stood in the middle of a room, a sarcophagus.) None past the gate where the grid has no way.
   */
  wayToChest(): { x: number; z: number }[] {
    const out: { x: number; z: number }[] = [];
    const at = (t: number, lat: number) => out.push(sitePoint(this.site, t, lat));
    at(-CAVE.campR + 1, 0); at(-1, 0); at(this.site.length - 1, 0);
    const L = this.layout, half = DUNGEON.cell / 2, G = 0.25, x0 = this.latOf(0) - half, t0 = this.site.length;
    const nx = Math.round((L.cols * DUNGEON.cell) / G), nt = Math.round((L.rows * DUNGEON.cell) / G), n = nx * nt;
    const xOf = (k: number) => x0 + ((k % nx) + 0.5) * G, tOf = (k: number) => t0 + (((k / nx) | 0) + 0.5) * G;
    const cellOf = (x: number, t: number) => { const i = Math.floor((x - x0) / G), j = Math.floor((t - t0) / G); return i >= 0 && j >= 0 && i < nx && j < nt ? j * nx + i : -1; };
    const [cl, , ct] = this.localOf(this.chest.at), turn = this.chestTurn, goal = [cl - 1.3 * Math.sin(turn), ct - 1.3 * Math.cos(turn)] as const;
    for (const keep of [0.45, BODY]) {
      // (Free where the body, kept `keep` off them, clears the rock and every post; a step between neighbours no higher than a stair's.)
      const free = new Uint8Array(n), floor = new Float32Array(n);
      for (let k = 0; k < n; k++) {
        const x = xOf(k), t = tOf(k);
        if (!this.openAt(x, t) || !this.passAt(x - keep, t) || !this.passAt(x + keep, t) || !this.passAt(x, t - keep) || !this.passAt(x, t + keep)) continue;
        floor[k] = this.floorIn(x, t); free[k] = 1;
      }
      for (const p of this.posts) {
        const R = p.r * 1.16 + keep;
        for (let t = p.t - R; t <= p.t + R; t += G) for (let x = p.lat - R; x <= p.lat + R; x += G) { const k = cellOf(x, t); if (k >= 0 && Math.hypot(xOf(k) - p.lat, tOf(k) - p.t) < R) free[k] = 0; }
      }
      const step = (k: number, m: number) => free[m] && Math.abs(floor[m] - floor[k]) < 0.35;
      // (From the gate's middle, half a metre in; to the free point nearest the spot before the chest, within a metre and a half of the
      // chest, near enough to open it.)
      const start = cellOf(0, t0 + 0.5);
      let end = -1;
      for (let dj = -8, best = Infinity; dj <= 8; dj++) for (let di = -8; di <= 8; di++) {
        const x = goal[0] + di * G, t = goal[1] + dj * G, k = cellOf(x, t), e = Math.hypot(di, dj);
        if (k >= 0 && free[k] && e < best && Math.hypot(x - cl, t - ct) < 1.5) { best = e; end = k; }
      }
      if (start < 0 || !free[start] || end < 0) continue;
      const from = new Int32Array(n).fill(-1), queue = [start];
      from[start] = start;
      for (let q = 0; q < queue.length && from[end] < 0; q++) {
        const k = queue[q], i = k % nx, j = (k / nx) | 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const a = i + di, b = j + dj, m = b * nx + a;
          if ((!di && !dj) || a < 0 || b < 0 || a >= nx || b >= nt || from[m] >= 0 || !step(k, m)) continue;
          // (Across a corner only where both squares beside it are free.)
          if (di && dj && (!step(k, j * nx + a) || !step(k, b * nx + i))) continue;
          from[m] = k; queue.push(m);
        }
      }
      if (from[end] < 0) continue;
      const path: number[] = [];
      for (let k = end; k !== start; k = from[k]) path.push(k);
      path.push(start); path.reverse();
      // (Pulled straight: from each point kept, on to the furthest of the path in a clear straight line from it.)
      const clear = (k: number, m: number) => {
        const x = xOf(k), t = tOf(k), d = Math.hypot(xOf(m) - x, tOf(m) - t), s = Math.max(1, Math.ceil(d / (G / 2)));
        let last = k;
        for (let i = 1; i <= s; i++) { const c = cellOf(x + ((xOf(m) - x) * i) / s, t + ((tOf(m) - t) * i) / s); if (c < 0 || (c !== last && !step(last, c))) return false; last = c; }
        return true;
      };
      for (let i = 0; i < path.length - 1; ) {
        let j = path.length - 1;
        while (j > i + 1 && !clear(path[i], path[j])) j--;
        at(tOf(path[j]), xOf(path[j]));
        i = j;
      }
      return out;
    }
    return out;
  }
  /** The chest opened: its lid thrown back, its gold shining. */
  openChest(): void { this.chest.opened = true; this.glow.visible = true; }
  /** The chest shut again, its gold within: a run begun again. */
  shutChest(): void { this.chest.opened = false; this.chest.open = 0; this.lid.rotation.x = 0; this.glow.visible = false; }

  /**
   * A moment on: the torches and the fire flickering, their flames turned to the eye, the campfire's smoke rising; the light carried
   * in (`carried`, 0 to 1) about `player`; the dungeon drawn only when the eye is near enough to see into it; the snow under it all
   * from far off. `eye` and `player` in the land.
   */
  update(dt: number, seconds: number, eye: Vector3, player: Vector3 | null, carried: number, ahead?: Vector3): void {
    const flick = (k: number) => 0.9 + 0.06 * Math.sin(seconds * 7.3 + k * 1.7) + 0.04 * Math.sin(seconds * 17.9 + k * 3.1);
    this.flicker.value = flick(0);
    const [lat, , t] = this.localOf(eye), far = Math.hypot(lat, t);
    this.inner.visible = far < 90 || this.inside(eye.x, eye.z) || this.seenFromAbove;
    // (The fog over what has not been seen, only on foot inside, seen from above; what is in sight of the one on foot seen.)
    this.inner.updateMatrixWorld();
    (this.toFrame.value as Matrix4).copy(this.inner.matrixWorld).invert();
    this.fogOn.value = this.seenFromAbove && player ? 1 : 0;
    if (player && this.inside(player.x, player.z)) this.lookAbout(player, seconds);
    // (Each flame turned about the upright to face the eye, tall and narrow, flickering.)
    const local = new Vector3(lat, eye.y, t), q = new Quaternion(), s = new Vector3(), p = new Vector3();
    const face = (at: Vector3) => q.setFromAxisAngle(UP, Math.atan2(local.x - at.x, local.z - at.z));
    if (this.inner.visible || far < 140) {
      this.torches.forEach((torch, i) => {
        const f = flick(i + 1);
        const k = torch.kind === 'candle' ? 0.22 : torch.kind === 'brazier' ? 1.5 : 1;
        // (Not where it has not been seen, under the fog: a flame there would have shone out of the dark.)
        const hid = this.fogOn.value > 0 && !this.seenAt(torch.at.x + torch.facing.x * 0.5, torch.at.z + torch.facing.z * 0.5);
        this.flames.setMatrixAt(i, this.m4.compose(p.copy(torch.at).addScaledVector(UP, -0.1 * k), face(torch.at), hid ? s.set(0, 0, 0) : s.set(0.26 * (2 - f) * k, 0.5 * f * k, 1)));
      });
      this.flames.count = this.torches.length;
      this.flames.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 6; i++) {
        const a = i * 2.1 + seconds * 0.7, f = flick(i + 30), o = i < 3 ? 0.06 : 0.2;
        this.fire.setMatrixAt(i, this.m4.compose(p.set(this.fireAt.x + o * Math.cos(a), this.fireAt.y + 0.08, this.fireAt.z + o * Math.sin(a)), face(this.fireAt), s.set((i < 3 ? 0.75 : 0.45) * (2 - f), (i < 3 ? 1.15 : 0.7) * f * (0.85 + 0.15 * Math.sin(seconds * 3 + i)), 1)));
      }
      this.fire.instanceMatrix.needsUpdate = true;
      this.puffs.forEach((pf, i) => {
        pf.age += dt;
        if (pf.age > pf.life) { pf.age = 0; pf.x = this.rng.range(-0.15, 0.15); pf.z = this.rng.range(-0.15, 0.15); pf.drift = this.rng.range(-1, 1); }
        const k = pf.age / pf.life, rise = 1.1 + 4.5 * k, size = 0.5 + 1.8 * k;
        this.smoke.setMatrixAt(i, this.m4.compose(p.set(this.fireAt.x + pf.x + pf.drift * 0.8 * k + 0.6 * k, this.fireAt.y + rise, this.fireAt.z + pf.z + 0.4 * k), face(this.fireAt), s.set(size, size, 1)));
        this.smokeFade.array[i] = smooth(k / 0.15) * (1 - smooth((k - 0.4) / 0.6));
      });
      this.smoke.instanceMatrix.needsUpdate = true;
      this.smokeFade.needsUpdate = true;
    }
    this.fireLight.intensity = 9 * flick(50) * (0.85 + 0.15 * Math.sin(seconds * 11.3));
    // (Held up a little ahead of whoever carries it, the way it looks: what comes at it out of the dark is lit as it comes.)
    if (player) { const at = ahead ? player.clone().addScaledVector(ahead, 1.4) : player; this.lanternLocal.set(...this.localOf(at)).setY(player.y + 2.5); }
    this.lantern.intensity = 5 * carried * flick(60);
    // (Shared, in the scene itself: set where they stand in the land, as this cave lies in it now.)
    if (this.sharedLights) {
      this.frame.updateWorldMatrix(true, false);
      this.fireLight.position.copy(this.fireLocal).applyMatrix4(this.frame.matrixWorld);
      this.lantern.position.copy(this.lanternLocal).applyMatrix4(this.frame.matrixWorld);
    } else this.lantern.position.copy(this.lanternLocal);
    // (The chest's lid thrown back over a second, once opened.)
    if (this.chest.opened && this.chest.open < 1) { this.chest.open = Math.min(1, this.chest.open + dt * 0.9); this.lid.rotation.x = -1.85 * smooth(this.chest.open); }
    this.glow.rotation.y = Math.atan2(local.x - this.glow.position.x, local.z - this.glow.position.z);
  }
}
