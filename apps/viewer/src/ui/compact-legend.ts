// 17:01: the top-left legend of a step that shows the
// observations' ramp AND the tree models, made compact: the title; the hexagons' ramp on ONE row (a bar of its four steps, each
// step's value in it); the models in TWO columns (each its rendered picture, core/tree-thumbs.ts, and its name), with any other
// symbol of the legend (the protected area's dashed line) in the same grid; each note on its own line (wrapped only when it
// cannot fit, never squeezed under the legibility minimum). Inside the safe area, under a chapter title (gapLegendBox().y).
// The layout is pure (compactLegendLayout, tested); drawCompactLegend draws it.
import type { Format } from '../core/series-cards';
import { safeInsets } from '../core/series-cards';
import { KIT_RAMP, RAMP_STOPS } from '../core/kit-colors';
import { SWATCH_TREE_PX, thumbAspect, thumbRect, treeThumb } from '../core/tree-thumbs';
import type { CardColors } from './draw-cards';
import { gapLegendBox, noteTopLegendRect } from './gap-legend';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export interface LegendItem { label: string; color: string; kind?: string; edge?: string; model?: string }

/** The ramp's items: the legend's 'fill' items whose colors are the kit's ramp, in its order (else none). */
export function rampItems(items: LegendItem[]): LegendItem[] {
  const fills = items.filter((i) => i.kind === 'fill');
  return fills.length === KIT_RAMP.length && fills.every((f, k) => f.color.toLowerCase() === KIT_RAMP[k].toLowerCase()) ? fills : [];
}
/** A step's legend is drawn compact when it holds the whole ramp (17:50: the ramp on one row even without the tree
 *  models, which are now named on the map, ui/clip-overlay/tree-labels-draw.ts). */
export const isCompactLegend = (items: LegendItem[]) => rampItems(items).length > 0;
/** The values written in the ramp's steps: the layer's stops, the last one open ("80+"). */
export const rampTexts = () => RAMP_STOPS.map((v, k) => (k === RAMP_STOPS.length - 1 ? `${v}+` : `${v}`));

export interface CompactMetrics { size: number; row: number; pad: number; small: number; treePx: number; maxW: number; /** a note may widen the box to this (the safe width), to stay on one line */ noteW?: number }
export interface CompactLayout {
  w: number; h: number;
  /** Rows of the legend as read: the title, the ramp, the grid's rows, the notes' lines. */
  lines: number;
  rampY: number; rampH: number; segW: number;
  cells: { item: LegendItem; x: number; y: number; h: number; symW: number }[];
  notes: { y: number; lines: string[] }[];
}

/** Where everything stands, from the box's top left. `measure(text, font)` is the canvas' width of a text in the title, item or
 *  note font; `symW(item)` the width of its symbol (a picture's width, or the icon's). */
export function compactLegendLayout(title: string, items: LegendItem[], m: CompactMetrics, measure: (t: string, font: 'title' | 'item' | 'note') => number, symW: (i: LegendItem) => number, cellH: (i: LegendItem) => number): CompactLayout {
  const { size, row, pad, small, maxW } = m;
  const ramp = rampItems(items), gridItems = items.filter((i) => !ramp.includes(i) && i.kind !== 'text' && i.kind !== 'trees' && (i.label || i.color));
  const notes = items.filter((i) => i.kind === 'text');
  const gap = size * 0.4, colGap = size * 1.1;
  const cellW = (i: LegendItem) => symW(i) + gap + measure(i.label, 'item');
  const colW = [0, 1].map((c) => Math.max(0, ...gridItems.filter((_, k) => k % 2 === c).map(cellW)));
  const segW = Math.max(size * 2.4, ...rampTexts().map((t) => measure(t, 'item') + size * 0.8));
  let w = Math.max(measure(title, 'title'), segW * ramp.length, colW[0] + (colW[1] ? colGap + colW[1] : 0));
  w = Math.min(w, maxW - 2 * pad);
  for (const n of notes) w = Math.max(w, Math.min((m.noteW ?? maxW) - 2 * pad, measure(n.label, 'note')));
  let y = pad + row;
  const rampY = y, rampH = row * 0.9;
  y += row;
  const cells: CompactLayout['cells'] = [];
  for (let k = 0; k < gridItems.length; k += 2) {
    const pair = gridItems.slice(k, k + 2), hh = Math.max(row, ...pair.map(cellH));
    pair.forEach((it, c) => cells.push({ item: it, x: pad + (c ? colW[0] + colGap : 0), y, h: hh, symW: symW(it) }));
    y += hh;
  }
  const out: CompactLayout['notes'] = [];
  let lines = 2 + Math.ceil(gridItems.length / 2);
  for (const n of notes) {
    const ls: string[] = []; let cur = '';
    for (const word of n.label.split(' ')) { const next = cur ? `${cur} ${word}` : word; if (cur && measure(next, 'note') > w) { ls.push(cur); cur = word; } else cur = next; }
    if (cur) ls.push(cur);
    out.push({ y: y + small * 0.15, lines: ls }); y += ls.length * small * 1.3 + small * 0.15; lines += ls.length;
  }
  return { w: w + 2 * pad, h: y + pad, lines, rampY, rampH, segW, cells, notes: out };
}

const lum = (hex: string) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };

/** The metrics on a frame: the legend box's, the note's legible size, the species pictures' height. */
export function compactMetrics(w: number, h: number, format: Format): CompactMetrics & { x: number; y: number } {
  const b = gapLegendBox(w, h, format), s = safeInsets(format);
  return { size: b.size, row: b.row, pad: b.pad, small: Math.max(b.size, 18 * (h / 1080)), treePx: SWATCH_TREE_PX * (h / 1080), maxW: Math.min(w * (1 - s.left - s.right), 44 * b.size), noteW: w * (1 - s.left - s.right), x: b.x, y: b.y };
}

export function drawCompactLegend(g: Ctx, w: number, h: number, format: Format, title: string, items: LegendItem[], c: CardColors, alpha: number): CompactLayout | null {
  if (alpha <= 0) return null;
  const M = compactMetrics(w, h, format), { size, small, treePx } = M;
  g.save();
  const fonts = { title: `600 ${size}px ${c.ui}`, item: `500 ${size}px ${c.ui}`, note: `500 ${small}px ${c.ui}` };
  const measure = (t: string, f: keyof typeof fonts) => { g.font = fonts[f]; return g.measureText(t).width; };
  const symW = (i: LegendItem) => { const t = i.kind === 'tree' ? treeThumb(i.model) : undefined; return t ? thumbAspect(t) * treePx : size * 0.95; };
  const cellH = (i: LegendItem) => (i.kind === 'tree' && treeThumb(i.model) ? treePx + size * 0.12 : M.row);
  const lay = compactLegendLayout(title, items, M, measure, symW, cellH);
  const X = M.x, Y = M.y, L = X + M.pad;
  noteTopLegendRect({ x: X, y: Y, w: lay.w, h: lay.h });
  g.globalAlpha = 0.9 * alpha; g.fillStyle = c.panel; g.fillRect(X, Y, lay.w, lay.h);
  g.globalAlpha = alpha; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillStyle = c.text; g.font = fonts.title; g.fillText(title, L, Y + M.pad, lay.w - 2 * M.pad);
  // the ramp: one bar, its steps side by side, each step's value in it (dark on the light steps, white on the dark)
  const ramp = rampItems(items), texts = rampTexts();
  g.font = fonts.item; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = Math.max(1, size * 0.06);
  ramp.forEach((it, k) => {
    const sx = L + k * lay.segW, sy = Y + lay.rampY;
    g.fillStyle = it.color; g.fillRect(sx, sy, lay.segW, lay.rampH);
    g.fillStyle = lum(it.color) < 0.35 ? '#ffffff' : '#111111'; g.fillText(texts[k], sx + lay.segW / 2, sy + lay.rampH / 2);
  });
  g.strokeStyle = c.text; g.strokeRect(L, Y + lay.rampY, lay.segW * ramp.length, lay.rampH);
  g.textAlign = 'left';
  for (const cell of lay.cells) {
    const it = cell.item, x0 = X + cell.x, cy = Y + cell.y + cell.h / 2, s = size * 0.9, t = it.kind === 'tree' ? treeThumb(it.model) : undefined;
    if (t) { const r = thumbRect(t, x0 + cell.symW / 2, Y + cell.y + cell.h - size * 0.06, treePx); g.drawImage(t.img, r.x, r.y, r.w, r.h); }
    else if (it.kind === 'tree') { g.fillStyle = '#5c4a3a'; g.fillRect(x0 + s / 2 - s * 0.05, cy, s * 0.1, s * 0.45); g.fillStyle = it.color || '#4f6b4a'; g.beginPath(); g.arc(x0 + s / 2, cy - s * 0.1, s * 0.34, 0, Math.PI * 2); g.fill(); g.strokeStyle = c.text; g.stroke(); }
    else if (it.kind === 'dashed' || it.kind === 'line') { g.strokeStyle = it.color; g.lineWidth = Math.max(2, size * 0.15); if (it.kind === 'dashed') g.setLineDash([size * 0.3, size * 0.2]); g.beginPath(); g.moveTo(x0, cy); g.lineTo(x0 + s, cy); g.stroke(); g.setLineDash([]); }
    else if (it.kind === 'point') { g.fillStyle = it.color; g.beginPath(); g.arc(x0 + s / 2, cy, s * 0.42, 0, Math.PI * 2); g.fill(); }
    else if (it.color) { g.fillStyle = it.color; g.fillRect(x0, cy - s / 2, s, s); g.strokeStyle = c.text; g.lineWidth = Math.max(1, size * 0.06); g.strokeRect(x0, cy - s / 2, s, s); }
    g.fillStyle = c.text; g.font = fonts.item; g.textBaseline = 'middle'; g.fillText(it.label, x0 + cell.symW + size * 0.4, cy);
  }
  g.font = fonts.note; g.textBaseline = 'top'; g.fillStyle = c.text;
  for (const n of lay.notes) n.lines.forEach((t, k) => g.fillText(t, L, Y + n.y + k * small * 1.3));
  g.restore();
  return lay;
}
