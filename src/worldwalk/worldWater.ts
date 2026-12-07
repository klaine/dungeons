import { Camera, Material, Mesh, Scene, Vector3 } from 'three';
import { Hour, SKIES } from '../core/site';
import { alongWay, RIVER_EDGE, Way } from '../core/way';
import { Atmosphere } from '../render/post';
import { Water } from '../render/water';

/**
 * The world's lakes and rivers, drawn as the game draws a place's still and running water (`Water`): each lake a level sheet out to
 * its shore at its level (the world's land under it is its bed, left lower than its level where the squares are made, `worldTile`);
 * each river near the walker a ribbon down its course at its water's surface, over the bed cut for it into the squares (`river.ts`),
 * its ripples running downstream and white where it falls steeply. Mirroring the sky, not the scene: a second drawing of the scene
 * for every lake was not to be had. None of the world's water is drawn inside a place standing in the world, which draws its own.
 *
 * Rivers are laid within `REACH` of the walker, where the land at a metre is (beyond it the far land, a metre lower and coarser,
 * would leave the water standing over it), and laid again when the walker has gone `MOVE` from where they were laid, or a place has
 * come or gone.
 */
const REACH = 1100, MOVE = 350;
/** How far past the edge of its bed a river's water is drawn: to where its banks have risen out of it (`RIVER_EDGE`). */
const OVER = RIVER_EDGE;

export interface WorldLake { x: number; z: number; level: number; outline: [number, number][] }

export class WorldWater {
  private water: Water | null = null;
  private at = new Vector3(Infinity, 0, Infinity);
  private dirty = true;
  /** How many lakes and stretches of river are drawn. */
  shown = { lakes: 0, rivers: 0, points: 0 };

  constructor(private readonly o: {
    scene: Scene; atmosphere: Atmosphere; hour: Hour; lakes: WorldLake[]; rivers: Way[];
    /** Whether a point lies inside a place standing in the world, or within `by` of its edge. */
    inside: (x: number, z: number, by: number) => boolean;
  }) {}

  /** A place has come or gone: laid again, without the water inside it. */
  stale(): void { this.dirty = true; }

  /** Each frame: laid again if the walker has gone far or a place has come or gone; its ripples moved on. */
  update(me: Vector3, time: number, camera: Camera, viewHeight: number): void {
    if (this.dirty || Math.hypot(me.x - this.at.x, me.z - this.at.z) > MOVE) this.lay(me);
    this.water?.update(time, camera, viewHeight);
  }

  private lay(me: Vector3): void {
    this.dirty = false; this.at.copy(me);
    if (this.water) {
      const materials = new Set<Material>();
      for (const m of this.water.meshes) { this.o.scene.remove(m); m.geometry.dispose(); for (const q of [m.material].flat()) materials.add(q); }
      for (const q of materials) q.dispose();
      this.water = null;
    }
    const inside = this.o.inside;
    // (A lake reaching into a place standing is the place's to draw, or none of it is: its sheet would lie through the place's land.)
    const pools = this.o.lakes.filter((l) => !inside(l.x, l.z, 40) && !l.outline.some(([x, z]) => inside(x, z, 40))).map((l) => ({
      x: l.x, z: l.z, level: l.level, r: Math.max(...l.outline.map(([x, z]) => Math.hypot(x - l.x, z - l.z))), outline: l.outline.flat(),
    }));
    const streams: { line: number[]; width: number; banks: number[] }[] = [];
    let points = 0;
    for (const r of this.o.rivers) {
      const s = r.surface;
      if (!s) continue;
      let line: number[] = [], banks: number[] = [];
      const flush = () => { if (line.length >= 9) { streams.push({ line, width: 2 * (r.half + OVER), banks }); points += line.length / 3; } line = []; banks = []; };
      r.points.forEach(([x, z], k) => {
        if (Math.hypot(x - me.x, z - me.z) > REACH || inside(x, z, 6)) { flush(); return; }
        const half = alongWay(r, 'halves', k, r.half) + OVER;
        line.push(x, s[k], z); banks.push(half, half);
      });
      flush();
    }
    this.shown = { lakes: pools.length, rivers: streams.length, points };
    if (!pools.length && !streams.length) return;
    // (Coloured by the sky of the hour, as a place's water standing in the world is: `WorldPlaces`.)
    const S = SKIES[this.o.hour], mean = (c: number) => 0.55 * S.zenith[c] + 0.45 * S.horizon[c];
    this.water = new Water(pools, streams, {
      mirror: 0, zenith: S.zenith, horizon: S.horizon, land: S.ground.map((v) => v * 0.45),
      foam: [0, 1, 2].map((c) => 0.6 * S.horizon[c] + 0.12 * S.colour[c] * S.intensity),
      deep: [mean(0) * 0.06 + 0.002, mean(1) * 0.17 + 0.003, mean(2) * 0.11 + 0.003],
    });
    this.water.mirrorSky(this.o.atmosphere);
    for (const m of this.water.meshes as Mesh[]) this.o.scene.add(m);
  }
}
