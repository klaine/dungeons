/**
 * Plans of dungeons as `src/core/dungeon.ts` grows them, drawn as one page of pictures without a browser: for each size (small, medium,
 * large), dungeons of several layouts and themes, each from a seed of its own, their levels whatever the seed gives.
 *
 *   npx tsx tools/dungeonPlans.ts <out.html> [samples per size, 3] [seed]
 *
 * Each plan is the dungeon's lattice of three-metre squares, the gate at the top where the tunnel comes in: rooms shaded by their level
 * (the gate's lightest, each level down darker), corridors paler, stairs hatched across their way down with the arrow pointing down
 * them, doorways marked by what hangs in them (an arch a gap in the wall's line, a door a brown bar, a portcullis a dark grille), the
 * chest gold in the last room, and each room's kind written in it.
 */
import { writeFileSync } from 'node:fs';
import { DROP, layDungeon, type Layout, type Tags, tagsFor, WAYS } from '../src/core/dungeon';
import { Rng } from '../src/core/rng';

const out = process.argv[2] ?? 'dungeon-plans.html';
const per = Math.max(1, Number(process.argv[3] ?? 3));
const seed = process.argv[4] ?? 'plans';

/** For each size, the layouts and themes asked for in turn, so that every one of each is seen across the page. */
const ASKS: Record<Tags['size'], [Tags['layout'], Tags['theme']][]> = {
  small: [['ordered', 'tomb'], ['winding', 'prison'], ['compact', 'vault'], ['chaotic', 'temple']],
  medium: [['chaotic', 'temple'], ['ordered', 'vault'], ['winding', 'tomb'], ['compact', 'prison']],
  large: [['compact', 'prison'], ['chaotic', 'tomb'], ['ordered', 'temple'], ['winding', 'vault']],
};

const PX = 22;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function plan(l: Layout): string {
  const { cols, rows, cells, floor, down, rooms, doors } = l, W = cols * PX, H = rows * PX + 18;
  const level = (k: number) => Math.round(-Math.min(floor[k], l.low[k]) / DROP);
  const parts: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`, `<rect width="${W}" height="${H}" fill="var(--rock)"/>`];
  const at = (c: number, r: number) => [c * PX, r * PX + 18];
  // The way in from the tunnel, over the entry column.
  const [ex] = at(l.entry, 0);
  parts.push(`<path d="M${ex + PX / 2} 2 v12 M${ex + PX / 2 - 5} 9 l5 5 l5 -5" stroke="var(--ink)" stroke-width="1.6" fill="none"/>`);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const k = r * cols + c;
    if (!cells[k]) continue;
    const [x, y] = at(c, r), lv = Math.min(2, level(k)), fill = cells[k] === 2 ? `var(--room${lv})` : `var(--hall${lv})`;
    parts.push(`<rect x="${x}" y="${y}" width="${PX}" height="${PX}" fill="${fill}"/>`);
    if (down[k] >= 0) {
      // (A stair: treads across its way down, and an arrow down it.)
      const [dc, dr] = WAYS[down[k]];
      for (let s = 1; s < 6; s++) {
        const u = s / 6;
        parts.push(dc ? `<line x1="${x + u * PX}" y1="${y + 3}" x2="${x + u * PX}" y2="${y + PX - 3}" stroke="var(--ink)" stroke-width="0.7"/>` : `<line x1="${x + 3}" y1="${y + u * PX}" x2="${x + PX - 3}" y2="${y + u * PX}" stroke="var(--ink)" stroke-width="0.7"/>`);
      }
      const cx = x + PX / 2, cy = y + PX / 2;
      parts.push(`<path d="M${cx - dc * 7} ${cy - dr * 7} L${cx + dc * 7} ${cy + dr * 7} M${cx + dc * 7 - dr * 4 - dc * 4} ${cy + dr * 7 + dc * 4 - dr * 4} L${cx + dc * 7} ${cy + dr * 7} L${cx + dc * 7 + dr * 4 - dc * 4} ${cy + dr * 7 - dc * 4 - dr * 4}" stroke="var(--ink)" stroke-width="1.4" fill="none"/>`);
    }
  }
  // The walls: every edge between an open square and rock (or the lattice's edge), and between squares on floors of different heights.
  const open = (c: number, r: number) => c >= 0 && r >= 0 && c < cols && r < rows && cells[r * cols + c] > 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (!open(c, r)) continue;
    const [x, y] = at(c, r);
    for (const [dc, dr] of WAYS) {
      if (open(c + dc, r + dr) || (c === l.entry && r === 0 && dr === -1)) continue;
      const x1 = x + (dc > 0 ? PX : 0), y1 = y + (dr > 0 ? PX : 0), x2 = dc ? x1 : x1 + PX, y2 = dr ? y1 : y1 + PX;
      parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--wall)" stroke-width="2.2" stroke-linecap="square"/>`);
    }
  }
  // The doorways, on the edge between a corridor's end and the room it opens into.
  for (const d of doors) {
    const [x, y] = at(d.c, d.r), mx = x + PX / 2 + (d.dc * PX) / 2, my = y + PX / 2 + (d.dr * PX) / 2, along = d.dc ? 'v' : 'h', w = PX * 0.7;
    const [x1, y1, x2, y2] = along === 'v' ? [mx, my - w / 2, mx, my + w / 2] : [mx - w / 2, my, mx + w / 2, my];
    if (d.kind === 'door') parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--door)" stroke-width="4"/>`);
    else if (d.kind === 'portcullis') parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--iron)" stroke-width="3.5" stroke-dasharray="2 1.6"/>`);
    else parts.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="var(--arch)" stroke-width="1.4" stroke-dasharray="1 3"/>`);
  }
  // Each room's kind in its middle; the chest in the last.
  rooms.forEach((q) => {
    const [x, y] = at(q.c0, q.r0), cx = x + (q.w * PX) / 2, cy = y + (q.h * PX) / 2;
    const last = ['tomb', 'sanctum', 'warden', 'hoard'].includes(q.kind);
    if (last) parts.push(`<rect x="${cx - 5}" y="${cy + 3}" width="10" height="7" rx="1" fill="var(--gold)" stroke="var(--ink)" stroke-width="0.8"/>`);
    const label = q.w * q.h <= 1 ? q.kind.slice(0, 4) : q.kind;
    parts.push(`<text x="${cx}" y="${cy - (last ? 2 : -3)}" text-anchor="middle" font-size="${q.w >= 2 ? 9 : 7}" fill="var(--ink)">${esc(label)}</text>`);
  });
  parts.push('</svg>');
  return parts.join('');
}

const sections: string[] = [];
for (const size of ['small', 'medium', 'large'] as const) {
  const cards: string[] = [];
  for (let i = 0; i < per; i++) {
    const [layout, theme] = ASKS[size][i % ASKS[size].length];
    const rng = new Rng(`dungeon ${seed} ${size} ${i}`);
    const l = layDungeon(rng.fork('layout'), tagsFor(rng.fork('tags'), [size, layout, theme]));
    const stairs = l.rooms.length ? -Math.min(0, ...l.rooms.map((r) => r.level)) : 0;
    cards.push(`<figure><figcaption><b>${esc(l.name)}</b><span>${esc(Object.values(l.tags).join(' · '))}</span><span>${l.rooms.length} rooms, ${stairs + 1} level${stairs ? 's' : ''}, ${l.doors.length} doorways</span></figcaption>${plan(l)}<ol>${l.rooms.map((q) => `<li>${esc(q.note)}</li>`).join('')}</ol></figure>`);
  }
  sections.push(`<section><h2>${size}</h2><div class="row">${cards.join('')}</div></section>`);
}

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Dungeon plans</title>
<style>
:root { --bg: #f4efe6; --text: #2a2420; --muted: #6d6258; --rock: #3a3430; --ink: #2a2420; --wall: #1d1916; --room0: #eadfc8; --room1: #cdb88e; --room2: #a88f66;
  --hall0: #d6cbb6; --hall1: #b8a37c; --hall2: #957c57; --door: #8a5a2b; --iron: #2c2c30; --arch: #6d6258; --gold: #e3b23c; }
body { margin: 0; padding: 20px 16px 40px; background: var(--bg); color: var(--text); font: 14px/1.45 system-ui, sans-serif; }
h1 { font-size: 20px; margin: 0 0 4px; } p.lead { margin: 0 0 18px; color: var(--muted); max-width: 70ch; }
h2 { text-transform: capitalize; font-size: 16px; margin: 22px 0 10px; border-bottom: 1px solid #d8cdbb; padding-bottom: 4px; }
.row { display: flex; flex-wrap: wrap; gap: 18px; align-items: flex-start; }
figure { margin: 0; background: #fffaf2; border: 1px solid #e0d5c3; border-radius: 6px; padding: 10px; max-width: 100%; }
figcaption { display: flex; flex-direction: column; margin-bottom: 8px; } figcaption span { color: var(--muted); font-size: 12px; }
svg { display: block; max-width: 100%; height: auto; border-radius: 3px; }
ol { margin: 8px 0 0; padding-left: 20px; font-size: 12px; color: var(--muted); max-width: 440px; }
.key { display: flex; flex-wrap: wrap; gap: 14px; font-size: 12px; color: var(--muted); margin-bottom: 8px; } .key i { display: inline-block; width: 14px; height: 10px; vertical-align: -1px; margin-right: 4px; border: 1px solid #0003; }
</style></head><body>
<h1>Dungeon plans</h1>
<p class="lead">Dungeons as <code>src/core/dungeon.ts</code> grows them, from the tags small, medium and large, each with a layout and theme asked for and its levels as its seed gives. Squares are three metres; the way in from the cave's tunnel is the arrow at the top. Made by <code>npx tsx tools/dungeonPlans.ts</code>.</p>
<div class="key"><span><i style="background:var(--room0)"></i>room</span><span><i style="background:var(--hall0)"></i>corridor</span><span><i style="background:var(--room1)"></i>a level down</span><span><i style="background:var(--room2)"></i>two levels down</span><span>▤ stair (arrow down)</span><span><i style="background:var(--door)"></i>door</span><span><i style="background:var(--iron)"></i>portcullis</span><span>┄ arch</span><span><i style="background:var(--gold)"></i>chest</span></div>
${sections.join('\n')}
</body></html>`;
writeFileSync(out, html);
console.log(`wrote ${out}`);
