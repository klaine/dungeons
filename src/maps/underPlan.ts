import { DROP, type Layout, WAYS } from '../core/dungeon';

/**
 * The plans of what lies under the land, drawn in the corner while one is there, as the place's plan is drawn in a place: a cave's
 * dungeon on its lattice, as much of it as has been seen, the way in at the top (`drawDungeonPlan`); and the deeps between two caves,
 * the metres of them come near, in the world's own axes, north up (`drawDeepsPlan`). Both on the paper and in the ink of the other maps.
 */

const PAPER = '#ece4d2', INK = '#1d1a17', RED = '#9a2a1c', GOLD = '#c89b2e';
/** Squares of rooms and of passages, by how many levels down they lie (the first, one below, two or more). */
const ROOM = ['#f7f2e6', '#e4d9c1', '#d1c2a4'], HALL = ['#efe7d6', '#dbcfb5', '#c8b896'];

/** What a dungeon's plan is drawn from: its lattice, what of it has been seen, its chest, and where the walker stands on the lattice and faces. */
export interface DungeonPlanOf {
  layout: Layout; seen: Uint8Array; name: string;
  /** Columns along the lattice's breadth, rows in from the gate (less than nothing in the tunnel); the way faced in the same. */
  walker: { c: number; r: number; dc: number; dr: number };
  chest: { c: number; r: number; opened: boolean };
}

/** What the deeps' plan is drawn from: their metres, which are joined, what each is, which have been come near, and the walker. */
export interface DeepsPlanOf {
  pts: [number, number][]; links: [number, number][]; kind: Uint8Array; seen: Uint8Array; doors: number[]; chests: { x: number; z: number; opened: boolean }[];
  walker: { x: number; z: number; yaw: number };
}

function heading(g: CanvasRenderingContext2D, title: string, size: number, head: number) {
  g.fillStyle = PAPER; g.fillRect(0, 0, size, size);
  g.fillStyle = INK; g.font = `italic ${Math.round(head * 0.48)}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(title, size / 2, head * 0.55, size - 16);
}

function arrow(g: CanvasRenderingContext2D, x: number, y: number, dx: number, dy: number, r: number) {
  const l = Math.hypot(dx, dy) || 1, fx = dx / l, fy = dy / l;
  g.beginPath(); g.arc(x, y, r * 1.35, 0, Math.PI * 2); g.fillStyle = 'rgba(236, 228, 210, 0.85)'; g.fill();
  g.beginPath();
  g.moveTo(x + fx * r, y + fy * r); g.lineTo(x - fx * r * 0.6 + fy * r * 0.6, y - fy * r * 0.6 - fx * r * 0.6);
  g.lineTo(x - fx * r * 0.25, y - fy * r * 0.25); g.lineTo(x - fx * r * 0.6 - fy * r * 0.6, y - fy * r * 0.6 + fx * r * 0.6);
  g.closePath(); g.fillStyle = RED; g.fill();
}

/** A dungeon's plan as far as it has been seen: the tunnel at the top, the rooms and passages shaded by how deep they lie, walls, doors, stairs, the chest, the way out to the deeps, and the walker. */
export function drawDungeonPlan(canvas: HTMLCanvasElement, d: DungeonPlanOf, pixels: number): void {
  const L = d.layout, { cols, rows } = L, size = pixels, head = Math.round(size * 0.1);
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  heading(g, d.name, size, head);
  // (A row's room above the lattice for the tunnel, whose end is the gate.)
  const px = Math.floor(Math.min((size - 16) / cols, (size - head - 12) / (rows + 1))), ox = Math.round((size - cols * px) / 2), oy = head + px;
  const X = (c: number) => ox + c * px, Y = (r: number) => oy + r * px;
  const k = (c: number, r: number) => r * cols + c;
  const open = (c: number, r: number) => c >= 0 && r >= 0 && c < cols && r < rows && L.cells[k(c, r)] > 0;
  const seen = (c: number, r: number) => open(c, r) && d.seen[k(c, r)] > 0;
  const level = (i: number) => Math.max(0, Math.round(-Math.min(L.floor[i], L.low[i]) / DROP));
  g.fillStyle = HALL[0]; g.fillRect(X(L.entry) + px * 0.2, Y(-1), px * 0.6, px);
  g.strokeStyle = INK; g.lineWidth = Math.max(1, px * 0.08);
  g.beginPath(); g.moveTo(X(L.entry) + px * 0.2, Y(-1)); g.lineTo(X(L.entry) + px * 0.2, Y(0)); g.moveTo(X(L.entry) + px * 0.8, Y(-1)); g.lineTo(X(L.entry) + px * 0.8, Y(0)); g.stroke();
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (!seen(c, r)) continue;
    const i = k(c, r), lv = Math.min(2, level(i));
    g.fillStyle = L.cells[i] === 2 ? ROOM[lv] : HALL[lv];
    g.fillRect(X(c), Y(r), px + 0.5, px + 0.5);
    if (L.down[i] >= 0) {
      // (A stair: treads across its way down.)
      const [dc] = WAYS[L.down[i]];
      g.strokeStyle = INK; g.lineWidth = Math.max(0.6, px * 0.04); g.beginPath();
      for (let s = 1; s < 5; s++) { const u = s / 5; if (dc) { g.moveTo(X(c) + u * px, Y(r) + px * 0.15); g.lineTo(X(c) + u * px, Y(r) + px * 0.85); } else { g.moveTo(X(c) + px * 0.15, Y(r) + u * px); g.lineTo(X(c) + px * 0.85, Y(r) + u * px); } }
      g.stroke();
    }
  }
  // The walls: every edge of a square seen that meets the rock, but the gate's, which opens into the tunnel.
  g.strokeStyle = INK; g.lineWidth = Math.max(1.2, px * 0.14); g.lineCap = 'square'; g.beginPath();
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (!seen(c, r)) continue;
    for (const [dc, dr] of WAYS) {
      if (open(c + dc, r + dr) || (c === L.entry && r === 0 && dr === -1) || (L.exit && L.exit.c === c && L.exit.r === r && L.exit.dc === dc && L.exit.dr === dr)) continue;
      const x1 = X(c) + (dc > 0 ? px : 0), y1 = Y(r) + (dr > 0 ? px : 0);
      g.moveTo(x1, y1); g.lineTo(dc ? x1 : x1 + px, dr ? y1 : y1 + px);
    }
  }
  g.stroke();
  // The doors, where either side has been seen: a door solid, a portcullis barred, an arch dotted.
  for (const q of L.doors) {
    if (!seen(q.c, q.r) && !seen(q.c + q.dc, q.r + q.dr)) continue;
    const mx = X(q.c) + px / 2 + (q.dc * px) / 2, my = Y(q.r) + px / 2 + (q.dr * px) / 2, h = px * 0.35;
    g.beginPath();
    if (q.dc) { g.moveTo(mx, my - h); g.lineTo(mx, my + h); } else { g.moveTo(mx - h, my); g.lineTo(mx + h, my); }
    g.setLineDash(q.kind === 'portcullis' ? [px * 0.08, px * 0.08] : q.kind === 'arch' ? [px * 0.04, px * 0.14] : []);
    g.strokeStyle = q.kind === 'door' ? '#6b4a2b' : INK; g.lineWidth = q.kind === 'arch' ? Math.max(1, px * 0.06) : Math.max(2, px * 0.2); g.stroke();
  }
  g.setLineDash([]);
  // The way out to the deeps, once seen: a dashed line out of the lattice.
  if (L.exit && seen(L.exit.c, L.exit.r)) {
    const e = L.exit, cx = X(e.c) + px / 2, cy = Y(e.r) + px / 2;
    g.beginPath(); g.moveTo(cx + (e.dc * px) / 2, cy + (e.dr * px) / 2); g.lineTo(cx + e.dc * px * 1.6, cy + e.dr * px * 1.6);
    g.setLineDash([px * 0.18, px * 0.14]); g.strokeStyle = RED; g.lineWidth = Math.max(1.5, px * 0.16); g.stroke(); g.setLineDash([]);
  }
  // The chest, once its square is seen; gold until it is opened.
  const cc = Math.floor(d.chest.c), cr = Math.floor(d.chest.r);
  if (seen(cc, cr)) {
    const s = px * 0.42;
    g.fillStyle = d.chest.opened ? PAPER : GOLD; g.strokeStyle = INK; g.lineWidth = Math.max(1, px * 0.07);
    g.fillRect(ox + d.chest.c * px - s / 2, oy + d.chest.r * px - s / 2, s, s); g.strokeRect(ox + d.chest.c * px - s / 2, oy + d.chest.r * px - s / 2, s, s);
  }
  arrow(g, ox + d.walker.c * px, oy + Math.max(-0.9, d.walker.r) * px, d.walker.dc, d.walker.dr, Math.max(5, px * 0.55));
}

/** The deeps as far as they have been come near, north up: passages as lines, chambers and landings broader, ways up and down dotted, the doors to the caves, chests, and the walker. */
export function drawDeepsPlan(canvas: HTMLCanvasElement, d: DeepsPlanOf, pixels: number): void {
  const size = pixels, head = Math.round(size * 0.1);
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  heading(g, 'The deeps', size, head);
  // (Scaled to the whole of them, so that the plan does not grow and shift as more is seen.)
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of d.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const m = Math.min((size - 24) / Math.max(1, x1 - x0), (size - head - 18) / Math.max(1, z1 - z0));
  const ox = (size - (x1 - x0) * m) / 2, oz = head + (size - head - (z1 - z0) * m) / 2;
  const X = (x: number) => ox + (x - x0) * m, Z = (z: number) => oz + (z - z0) * m;
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const pass of [0, 1]) {
    for (const [a, b] of d.links) {
      if (!d.seen[a] || !d.seen[b]) continue;
      const kind = Math.max(d.kind[a], d.kind[b]);
      g.beginPath(); g.moveTo(X(d.pts[a][0]), Z(d.pts[a][1])); g.lineTo(X(d.pts[b][0]), Z(d.pts[b][1]));
      // (Ink under, paper over: a passage drawn as a way between two lines; a chamber broader; a way up or down dotted through.)
      const w = (kind === 1 ? 4.2 : 2.2) * m;
      g.setLineDash(pass && kind === 2 ? [m * 0.6, m * 0.9] : []);
      g.strokeStyle = pass ? (kind === 2 ? HALL[1] : ROOM[0]) : INK; g.lineWidth = Math.max(pass ? 2 : 3.5, pass ? w : w + 2.4);
      g.stroke();
    }
  }
  g.setLineDash([]);
  for (const s of d.doors) {
    if (!d.seen[s]) continue;
    g.beginPath(); g.arc(X(d.pts[s][0]), Z(d.pts[s][1]), Math.max(3, 2.2 * m), 0, Math.PI * 2); g.fillStyle = RED; g.fill();
  }
  for (const c of d.chests) {
    const s = Math.max(4, 1.6 * m);
    g.fillStyle = c.opened ? PAPER : GOLD; g.strokeStyle = INK; g.lineWidth = 1;
    g.fillRect(X(c.x) - s / 2, Z(c.z) - s / 2, s, s); g.strokeRect(X(c.x) - s / 2, Z(c.z) - s / 2, s, s);
  }
  arrow(g, X(d.walker.x), Z(d.walker.z), -Math.sin(d.walker.yaw), -Math.cos(d.walker.yaw), Math.max(5, size * 0.018));
}
