// The
// census-against-the-model grid's legend drawn on the clip's frame, upper left inside the safe area (the source band
// stays at the foot), on every step that shows the layer. The scale with its unit: the model's gap to the census per
// 1 km cell, saturated at -80 % and +80 % (modules/recensamant), and the grey of the cells under 100 people.
import { heightLegendLayout, sizeLegendLayout } from '../core/step-legend';
import { strokeLeader } from './leader';
import type { Format } from '../core/series-cards';
import { safeInsets } from '../core/series-cards';
import type { Lang } from '../core/types';
import type { CardColors } from './draw-cards';
import { NONE, OVER, UNDER } from '../core/gap-colours';
import { drawCompactLegend, isCompactLegend } from './compact-legend';
import { bistroLegendFits, drawBistroLegend } from './clip-overlay/bistro';
import { SWATCH_TREE_PX, thumbAspect, thumbRect, treeThumb } from '../core/tree-thumbs';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const GAP_LEGEND: Record<Lang, { title: string; under: string; over: string; ticks: [string, string, string]; none: string }> = {
  en: { title: 'Model against census, per 1 km cell', under: 'model under census', over: 'model over census', ticks: ['-80% or less', '0', '+80% or more'], none: 'under 100 people at the census' },
  ro: { title: 'Modelul față de recensământ, pe celule de 1 km', under: 'model sub recensământ', over: 'model peste recensământ', ticks: ['-80% sau mai puțin', '0', '+80% sau mai mult'], none: 'sub 100 de locuitori la recensământ' },
};

/** The legend's box on a w x h frame: upper left at the safe insets; its unit `u` as the corner tag's. Pure. */
// While a chapter title stands at the top of the frame, the top-left legends start under it (px; 0 = the safe inset)
let legendTop = 0, legendScale = 1;
// The bottom-left legend blocks note their drawn rectangle, so the cue box keeps clear of the MEASURED legend
export type LegendRect = { x: number; y: number; w: number; h: number };
let noted: LegendRect[] = [];
export function noteLegendRect(r: LegendRect) { noted.push(r); }
export function takeLegendRects(): LegendRect[] { const v = noted; noted = []; return v; }
/** 17:50: the top-left legend's rectangle on the frame drawn last, so the labels keep clear of it. */
let topRect: LegendRect | null = null;
export function noteTopLegendRect(r: LegendRect | null) { topRect = r; }
export const topLegendRectNow = () => topRect;
/** The X cut's legends x1.5 (cutClips.x.legendScale), set per frame */
export function setLegendScale(k: number | undefined) { legendScale = k && k > 0 ? k : 1; }
export function setLegendTop(px: number) { legendTop = Number.isFinite(px) && px > 0 ? px : 0; }
export const legendTopNow = () => legendTop;
export function gapLegendBox(w: number, h: number, format: Format) {
  const k = format === '4x5' ? 0.78 : format === '1x1' ? 0.7 : format === '9x16' ? 0.52 : 1;
  const u = (h / 100) * k, s = safeInsets(format);
  const size = Math.max(1.5 * u, 14) * legendScale, pad = 0.9 * u * legendScale, row = size * 1.45;
  const bw = Math.min(w * (1 - s.left - s.right), 34 * size);
  const bh = 2 * pad + row /* title */ + size * 1.1 /* bar */ + 2 * row /* ticks, ends */ + row /* grey */;
  return { x: s.left * w, y: Math.max(s.top * h, legendTop), w: bw, h: bh, size, pad, row, u };
}

export function drawGapLegend(g: Ctx, w: number, h: number, format: Format, lang: Lang, c: CardColors, alpha: number, paper = '#f3ead6') {
  if (alpha <= 0) return;
  const t = GAP_LEGEND[lang], b = gapLegendBox(w, h, format), { size, pad, row } = b;
  const L = b.x + pad, R = b.x + b.w - pad;
  g.save();
  g.globalAlpha = 0.9 * alpha;
  g.fillStyle = c.panel; g.fillRect(b.x, b.y, b.w, b.h);
  g.globalAlpha = alpha;
  g.textBaseline = 'top';
  let y = b.y + pad;
  g.fillStyle = c.text; g.font = `600 ${size}px ${c.ui}`; g.textAlign = 'left'; g.fillText(t.title, L, y, R - L);
  y += row;
  // The bar: blue (the model under) to the paper (no gap) to red (over), as the layer interpolates it.
  const barH = size * 0.9, grad = g.createLinearGradient(L, 0, R, 0);
  grad.addColorStop(0, UNDER); grad.addColorStop(0.5, paper); grad.addColorStop(1, OVER);
  g.fillStyle = grad; g.fillRect(L, y, R - L, barH);
  g.strokeStyle = c.text; g.lineWidth = Math.max(1, size * 0.06); g.strokeRect(L, y, R - L, barH);
  y += size * 1.1;
  g.font = `500 ${size * 0.9}px ${c.mono}`; g.fillStyle = c.text;
  g.textAlign = 'left'; g.fillText(t.ticks[0], L, y);
  g.textAlign = 'center'; g.fillText(t.ticks[1], (L + R) / 2, y);
  g.textAlign = 'right'; g.fillText(t.ticks[2], R, y);
  y += row;
  g.font = `500 ${size}px ${c.ui}`;
  g.textAlign = 'left'; g.fillText(t.under, L, y);
  g.textAlign = 'right'; g.fillText(t.over, R, y);
  y += row;
  g.textAlign = 'left';
  g.fillStyle = NONE; g.fillRect(L, y + size * 0.1, size * 0.9, size * 0.9);
  g.strokeRect(L, y + size * 0.1, size * 0.9, size * 0.9);
  g.fillStyle = c.text; g.fillText(t.none, L + size * 1.4, y, R - L - size * 1.4);
  g.restore();
}

export const PEOPLE_LEGEND: Record<Lang, { title: string; none: string }> = {
  en: { title: 'People per 1 km cell (census 2021, model 2025)', none: 'under 100 people: not filled' },
  ro: { title: 'Oameni pe celulă de 1 km (recensământ 2021, model 2025)', none: 'sub 100 de oameni: necolorat' },
};

/** While the grid shows people per cell (census, then the model wiping in), the same box with the ramp's
 *  stops (core/census-wipe.ts RAMP, one scale for both) and their numbers in the clip's language. */
export function drawPeopleLegend(g: Ctx, w: number, h: number, format: Format, lang: Lang, c: CardColors, alpha: number, ramp: [number, string][]) {
  if (alpha <= 0) return;
  const t = PEOPLE_LEGEND[lang], b = gapLegendBox(w, h, format), { size, pad, row } = b;
  const L = b.x + pad, R = b.x + b.w - pad, loc = lang === 'ro' ? 'ro-RO' : 'en-US';
  const bh = 2 * pad + row + size * 1.1 + 2 * row;
  g.save();
  g.globalAlpha = 0.9 * alpha; g.fillStyle = c.panel; g.fillRect(b.x, b.y, b.w, bh);
  g.globalAlpha = alpha; g.textBaseline = 'top';
  let y = b.y + pad;
  g.fillStyle = c.text; g.font = `600 ${size}px ${c.ui}`; g.textAlign = 'left'; g.fillText(t.title, L, y, R - L);
  y += row;
  // Equal steps per stop (the ramp is by stops, not linear in people).
  const n = ramp.length, sw = (R - L) / n, barH = size * 0.9;
  ramp.forEach(([, col], i) => { g.fillStyle = col; g.fillRect(L + i * sw, y, sw, barH); });
  g.strokeStyle = c.text; g.lineWidth = Math.max(1, size * 0.06); g.strokeRect(L, y, R - L, barH);
  y += size * 1.1;
  g.font = `500 ${size * 0.9}px ${c.mono}`; g.fillStyle = c.text; g.textAlign = 'center';
  ramp.forEach(([v], i) => g.fillText(`${v.toLocaleString(loc)}${i === n - 1 ? '+' : ''}`, L + (i + 0.5) * sw, y));
  y += row;
  g.textAlign = 'left'; g.font = `500 ${size}px ${c.ui}`; g.fillText(t.none, L, y, R - L);
  g.restore();
}

/** A module's legend items (label, colour, fill or line) in the same box, upper
 *  left in the safe area, with a title; for the GHS-SMOD layer ("urban cluster (model, JRC GHS-SMOD)"). */
export function drawSwatchLegend(g: Ctx, w: number, h: number, format: Format, title: string, items: { label: string; color: string; kind?: string; edge?: string; model?: string }[], c: CardColors, alpha: number, bistro = false) {
  if (alpha <= 0 || !items.length) return;
  // The spice-jar label (clip-overlay/bistro.ts)
  if (bistro && bistroLegendFits(items)) { const gb = gapLegendBox(w, h, format), r = drawBistroLegend(g, gb, () => ({ x: gb.x, y: gb.y }), title, items, alpha, h); if (r) { noteLegendRect(r); noteTopLegendRect(r); } return; }
  // The ramp and the tree models together: the compact legend (ramp on one row, the models in two columns)
  if (isCompactLegend(items)) { drawCompactLegend(g, w, h, format, title, items, c, alpha); return; }
  const b0 = gapLegendBox(w, h, format), { size, pad, row } = b0;
  // The box is as wide as its words, a note (a row without a
  // symbol) is a small line and takes less than a row.
  // A note is wrapped, never squeezed to the box, at 18 px at 1080p or the legend's size, in full strength
  const small = Math.max(size, 18 * (h / 1080));
  g.save();
  g.font = `600 ${size}px ${c.ui}`; let need = g.measureText(title).width;
  const hasNote = items.some((it) => it.kind === 'text');
  // A tree row shows the model's own picture (core/tree-thumbs.ts) SWATCH_TREE_PX tall at 1080p, its row as tall
  // as the picture, the names after the widest picture; without a picture, the drawn icon in a plain row
  const treePx = SWATCH_TREE_PX * (h / 1080), thumbOf = (it: typeof items[number]) => (it.kind === 'tree' ? treeThumb(it.model) : undefined);
  const symW = Math.max(size * 1.4, ...items.map((it) => { const t = thumbOf(it); return t ? thumbAspect(t) * treePx + size * 0.5 : 0; }));
  const rowOf = (it: typeof items[number]) => (thumbOf(it) ? Math.max(row, treePx + size * 0.35) : row);
  for (const it of items) if (it.kind !== 'text') { g.font = `500 ${size}px ${c.ui}`; need = Math.max(need, g.measureText(it.label).width + symW); }
  const b = { ...b0, w: hasNote ? b0.w : Math.min(b0.w, need + 2 * pad) };
  const L = b.x + pad, R = b.x + b.w - pad;
  const noteLines = new Map<typeof items[number], string[]>();
  g.font = `500 ${small}px ${c.ui}`;
  for (const it of items) if (it.kind === 'text') { const out: string[] = []; let cur = ''; for (const word of it.label.split(' ')) { const next = cur ? `${cur} ${word}` : word; if (cur && g.measureText(next).width > R - L) { out.push(cur); cur = word; } else cur = next; } if (cur) out.push(cur); noteLines.set(it, out); }
  const noteH = (it: typeof items[number]) => (noteLines.get(it)?.length ?? 0) * small * 1.3 + small * 0.3;
  const bh = 2 * pad + row + items.reduce((a2, it) => a2 + (it.kind === 'text' ? noteH(it) : rowOf(it)), 0);
  noteLegendRect({ x: b.x, y: b.y, w: b.w, h: bh });
  g.globalAlpha = 0.9 * alpha; g.fillStyle = c.panel; g.fillRect(b.x, b.y, b.w, bh);
  noteTopLegendRect({ x: b.x, y: b.y, w: b.w, h: bh });
  g.globalAlpha = alpha; g.textBaseline = 'top'; g.textAlign = 'left';
  g.fillStyle = c.text; g.font = `600 ${size}px ${c.ui}`; g.fillText(title, L, b.y + pad, R - L);
  g.font = `500 ${size}px ${c.ui}`; g.strokeStyle = c.text; g.lineWidth = Math.max(1, size * 0.06);
  let y = b.y + pad + row;
  for (const it of items) {
    if (it.kind === 'text') { g.font = `500 ${small}px ${c.ui}`; g.fillStyle = c.text; noteLines.get(it)!.forEach((t, k) => g.fillText(t, L, y + k * small * 1.3)); g.font = `500 ${size}px ${c.ui}`; y += noteH(it); continue; }
    const s = size * 0.9, thumb = thumbOf(it);
    if (thumb) {
      // the model's picture, its foot on the row's bottom, the name beside its middle
      const rh = rowOf(it), r = thumbRect(thumb, L + thumbAspect(thumb) * treePx / 2, y + rh - size * 0.15, treePx);
      g.drawImage(thumb.img, r.x, r.y, r.w, r.h);
      g.fillStyle = c.text; g.textBaseline = 'middle'; g.fillText(it.label, L + symW, y + rh - size * 0.15 - treePx / 2, R - L - symW); g.textBaseline = 'top';
      y += rh; continue;
    }
    if (it.kind === 'line') { g.strokeStyle = it.color; g.lineWidth = Math.max(2, size * 0.15); g.beginPath(); g.moveTo(L, y + s / 2 + size * 0.1); g.lineTo(L + s, y + s / 2 + size * 0.1); g.stroke(); g.strokeStyle = c.text; g.lineWidth = Math.max(1, size * 0.06); }
    // A cased line as the map draws it: the dark edge, the light color dashed over it
    else if (it.kind === 'cased') { const yy = y + s / 2 + size * 0.1; g.strokeStyle = it.edge ?? c.text; g.lineWidth = Math.max(4, size * 0.3); g.beginPath(); g.moveTo(L, yy); g.lineTo(L + s, yy); g.stroke(); g.strokeStyle = it.color; g.lineWidth = Math.max(2, size * 0.17); g.setLineDash([size * 0.27, size * 0.17]); g.beginPath(); g.moveTo(L, yy); g.lineTo(L + s, yy); g.stroke(); g.setLineDash([]); g.strokeStyle = c.text; g.lineWidth = Math.max(1, size * 0.06); }
    else if (it.kind === 'point') { g.fillStyle = it.color; g.beginPath(); g.arc(L + s / 2, y + s / 2 + size * 0.1, s * 0.42, 0, Math.PI * 2); g.fill(); g.stroke(); }
    else if (it.kind === 'dashed') { g.strokeStyle = it.color; g.lineWidth = Math.max(2, size * 0.15); g.setLineDash([size * 0.3, size * 0.2]); g.beginPath(); g.moveTo(L, y + s / 2 + size * 0.1); g.lineTo(L + s, y + s / 2 + size * 0.1); g.stroke(); g.setLineDash([]); g.strokeStyle = c.text; g.lineWidth = Math.max(1, size * 0.06); }
    else if (it.kind === 'hex') { g.fillStyle = it.color; g.beginPath(); for (let k = 0; k < 6; k++) { const an = (Math.PI / 3) * k, px = L + s / 2 + (s * 0.5) * Math.cos(an), py = y + s / 2 + size * 0.1 + (s * 0.5) * Math.sin(an); k ? g.lineTo(px, py) : g.moveTo(px, py); } g.closePath(); g.fill(); g.stroke(); }
    // A small tree (trunk and crown) in one neutral ink, so a species reads as a shape and never as a data color
    else if (it.kind === 'tree') { const cx = L + s / 2, base = y + s + size * 0.1, cr = s * 0.36; g.fillStyle = '#5c4a3a'; g.fillRect(cx - s * 0.05, base - s * 0.42, s * 0.1, s * 0.42); g.fillStyle = '#4f6b4a'; g.beginPath(); g.arc(cx, base - s * 0.42 - cr * 0.8, cr, 0, Math.PI * 2); g.fill(); g.stroke(); }
    else if (it.kind === 'poly') { g.fillStyle = it.color; g.beginPath(); [[0.05, 0.75], [0.2, 0.15], [0.7, 0.05], [0.95, 0.55], [0.55, 0.95]].forEach(([fx, fy], k) => { const px = L + s * fx, py = y + size * 0.1 + s * fy; k ? g.lineTo(px, py) : g.moveTo(px, py); }); g.closePath(); g.fill(); g.stroke(); }
    else if (it.kind === 'size') { g.fillStyle = c.text; g.globalAlpha *= 0.5; for (const [k, r] of [[0.2, 0.14], [0.55, 0.26], [1, 0.42]] as const) { g.beginPath(); g.arc(L + s * k * 0.9, y + s / 2 + size * 0.1, s * r, 0, Math.PI * 2); g.fill(); } g.globalAlpha /= 0.5; }
    else if (it.color) { g.fillStyle = it.color; g.fillRect(L, y + size * 0.1, s, s); g.strokeRect(L, y + size * 0.1, s, s); }
    g.fillStyle = c.text; g.fillText(it.label, L + symW, y, R - L - symW);
    y += row;
  }
  g.restore();
}

/** The SIZE legend as its own block, bottom left over the source row. `foot` is the y of the block's bottom edge. */
export function drawSizeLegend(g: Ctx, w: number, h: number, format: Format, row: { label: string; color: string; circles?: { r: number; value: number; text: string }[]; unit?: string; scale?: number }, c: CardColors, alpha: number, foot: number, opts: { right?: boolean } = {}) {
  if (alpha <= 0 || !row.circles?.length) return;
  const b = gapLegendBox(w, h, format), { size, pad } = b, S = row.scale ?? h / 1080;
  const lay = sizeLegendLayout(row.circles, S, size * 1.4);
  if (!lay.kept.length) return;
  const rMax = Math.max(...lay.kept.map((k) => k.r)), lineW = Math.max(1.2, 1.3 * S), x2off = rMax + Math.max(8, size * 0.6);
  g.save();
  g.font = `600 ${size}px ${c.ui}`; const titleW = g.measureText(row.label).width;
  g.font = `500 ${size}px ${c.ui}`;
  const texts = lay.kept.map((k) => `${row.circles!.find((q) => q.value === k.value)!.text}${k.unit && row.unit ? ` ${row.unit}` : ''}`);
  const labelW = Math.max(...texts.map((t) => g.measureText(t).width));
  const innerW = Math.max(titleW, rMax + x2off + size * 0.4 + labelW), bw = innerW + 2 * pad, topPad = size * 0.7;
  const bh = 2 * pad + size * 1.45 + topPad + lay.height + size * 0.6;
  // Bottom right when the pack leaves no room bottom left
  const x = opts.right ? w - safeInsets(format).right * w - bw : b.x, y = foot - bh;
  noteLegendRect({ x, y, w: bw, h: bh });
  g.globalAlpha = 0.9 * alpha; g.fillStyle = c.panel; g.fillRect(x, y, bw, bh);
  g.globalAlpha = alpha; g.textBaseline = 'top'; g.textAlign = 'left'; g.fillStyle = c.text; g.font = `600 ${size}px ${c.ui}`; g.fillText(row.label, x + pad, y + pad, innerW);
  const cx = x + pad + rMax, base = y + pad + size * 1.45 + topPad + 2 * rMax;
  g.font = `500 ${size}px ${c.ui}`;
  lay.kept.forEach((k, i) => {
    const cy = base - k.r, top = base - 2 * k.r;
    g.beginPath(); g.arc(cx, cy, k.r, 0, Math.PI * 2); g.globalAlpha = alpha; g.strokeStyle = c.text; g.lineWidth = Math.max(1, 1.3 * S); g.stroke();
    // A dotted line from the circle's top to the right, past the largest circle, the value after its end, centred on
    // the line
    g.setLineDash([lineW * 2, lineW * 2]); g.lineWidth = lineW; g.strokeStyle = c.text; g.beginPath(); g.moveTo(cx, top); g.lineTo(cx + x2off, top); g.stroke(); g.setLineDash([]);
    g.fillStyle = c.text; g.textBaseline = 'middle'; g.fillText(texts[i], cx + x2off + size * 0.3, top); g.textBaseline = 'top';
  });
  g.restore();
}

/** The HEIGHT legend, the same block as the size legend, bottom left over the source row.
 *  Small hexagonal prisms on one base, the tallest first, drawn as the map is seen (their heights are the map's own function at the step's
 *  zoom and pitch, core/kit-layers.ts hexHeightM + heightPx; the footprint is a small icon, not the map's scale), a dotted line from each top to
 *  its value on the right, the unit once, no two values closer than a row. */
export function drawHeightLegend(g: Ctx, w: number, h: number, format: Format, row: { label: string; unit?: string; scale?: number; prisms?: { h: number; value: number; color: string; text: string }[] }, c: CardColors, alpha: number, foot: number) {
  if (alpha <= 0 || !row.prisms?.length) return;
  const b = gapLegendBox(w, h, format), { size, pad } = b, S = row.scale ?? h / 1080;
  const lay = heightLegendLayout(row.prisms, S, size * 1.4);
  if (!lay.kept.length) return;
  const pw = size * 1.5, gap = size * 0.35, squash = 0.5, lineW = Math.max(1.2, 1.3 * S);   // a prism's footprint: width, gap, the hexagon seen at the map's tilt
  g.save();
  g.font = `600 ${size}px ${c.ui}`; const titleW = g.measureText(row.label).width;
  g.font = `500 ${size}px ${c.ui}`;
  const texts = lay.kept.map((k) => `${row.prisms!.find((q) => q.value === k.value)!.text}${k.unit && row.unit ? ` ${row.unit}` : ''}`);
  const labelW = Math.max(...texts.map((t) => g.measureText(t).width));
  const iconsW = lay.kept.length * (pw + gap), x2 = iconsW + Math.max(8, size * 0.6), innerW = Math.max(titleW, x2 + size * 0.4 + labelW), bw = innerW + 2 * pad, topPad = size * 0.7;
  const bh = 2 * pad + size * 1.45 + topPad + lay.height + pw * squash + size * 0.6, x = b.x, y = foot - bh;
  noteLegendRect({ x, y, w: bw, h: bh });
  g.globalAlpha = 0.9 * alpha; g.fillStyle = c.panel; g.fillRect(x, y, bw, bh);
  g.globalAlpha = alpha; g.textBaseline = 'top'; g.textAlign = 'left'; g.fillStyle = c.text; g.font = `600 ${size}px ${c.ui}`; g.fillText(row.label, x + pad, y + pad, innerW);
  const base = y + pad + size * 1.45 + topPad + lay.height + pw * squash * 0.5;
  const hexPath = (cx: number, cy: number) => { g.beginPath(); for (let k = 0; k < 6; k++) { const a = (Math.PI / 3) * k; const px = cx + (pw / 2) * Math.cos(a), py = cy + (pw / 2) * squash * Math.sin(a); k ? g.lineTo(px, py) : g.moveTo(px, py); } g.closePath(); };
  g.font = `500 ${size}px ${c.ui}`;
  lay.kept.forEach((k, i) => {
    const cx = x + pad + pw / 2 + i * (pw + gap), color = row.prisms!.find((q) => q.value === k.value)!.color;
    g.fillStyle = color; g.strokeStyle = c.text; g.lineWidth = Math.max(1, size * 0.05);
    g.beginPath(); g.rect(cx - pw / 2, base - k.h, pw, k.h); g.fill();
    hexPath(cx, base); g.fill();
    g.globalAlpha = alpha * 0.55; g.fillStyle = '#ffffff'; hexPath(cx, base - k.h); g.fill(); g.globalAlpha = alpha;
    g.beginPath(); g.moveTo(cx - pw / 2, base); g.lineTo(cx - pw / 2, base - k.h); g.moveTo(cx + pw / 2, base); g.lineTo(cx + pw / 2, base - k.h); g.stroke();
    hexPath(cx, base - k.h); g.stroke();
    // the same dotted line as the size legend: from the top, to the right past the last prism, the value after its end, centred on the line
    g.setLineDash([lineW * 2, lineW * 2]); g.lineWidth = lineW; g.beginPath(); g.moveTo(cx, base - k.h); g.lineTo(x + pad + x2, base - k.h); g.stroke(); g.setLineDash([]);
    g.fillStyle = c.text; g.textBaseline = 'middle'; g.fillText(texts[i], x + pad + x2 + size * 0.3, base - k.h); g.textBaseline = 'top';
  });
  g.restore();
}

/** A small mark on the map for the largest object of a proportional legend ("195 species", "12,316 signatures"), a fine line from the object to its label, in
 *  the notes' style, so the reader sees that the legend's largest value is that very object. `at` is the object (the top of the hexagon, the circle's centre) in frame pixels. */
/** 17:50: the rectangle a maximum's mark takes (its text), so the labels on the map keep clear of it; null off the frame. */
export function maxMarkBox(g: Ctx, w: number, h: number, at0: [number, number], text: string, c: CardColors, opts: { lift?: number; rise?: number } = {}): LegendRect | null {
  if (at0[0] < 0 || at0[1] < 0 || at0[0] > w || at0[1] > h) return null;
  const size = Math.max(14 * (h / 1080), gapLegendBox(w, h, '16x9').size * 0.9), dx = size * 2.4, dy = -size * (opts.rise ?? 1.8);
  const ax = at0[0], ay = at0[1] - (opts.lift ?? 0), left = ax > w * 0.7, ex = ax + (left ? -dx : dx), ey = ay + dy;
  g.save(); g.font = `600 ${size}px ${c.ui}`; const tw = g.measureText(text).width; g.restore();
  const x0 = left ? ex - size * 0.3 - tw : ex + size * 0.3;
  return { x: Math.min(x0, ax) - size * 0.2, y: ey - size * 0.7, w: Math.abs(x0 - ax) + tw + size * 0.4, h: Math.max(size * 1.4, ay - ey + size * 0.7) };
}
export function drawMaxMark(g: Ctx, w: number, h: number, at0: [number, number], text: string, c: CardColors, alpha: number, opts: { lift?: number; rise?: number } = {}) {
  if (alpha <= 0 || at0[0] < 0 || at0[1] < 0 || at0[0] > w || at0[1] > h) return;
  const size = Math.max(14 * (h / 1080), gapLegendBox(w, h, '16x9').size * 0.9), dx = size * 2.4, dy = -size * (opts.rise ?? 1.8);
  // The pin may leave the object's top edge (`lift`, a circle's radius) and rise higher (`rise`, in text sizes), to a free zone
  const at: [number, number] = [at0[0], at0[1] - (opts.lift ?? 0)];
  const left = at[0] > w * 0.7, ex = at[0] + (left ? -dx : dx), ey = at[1] + dy;
  g.save(); g.globalAlpha = alpha; g.strokeStyle = c.text; g.lineWidth = Math.max(1, size * 0.07);
  // The leader vertical then horizontal, one right-angle bend, never a diagonal (ui/leader.ts, the app's one pin)
  strokeLeader(g, at, [ex, ey]);
  g.font = `600 ${size}px ${c.ui}`; g.textBaseline = 'middle'; g.textAlign = left ? 'right' : 'left';
  g.lineJoin = 'round'; g.lineWidth = size * 0.3; g.strokeStyle = c.panel; g.strokeText(text, ex + (left ? -size * 0.3 : size * 0.3), ey);
  g.fillStyle = c.text; g.fillText(text, ex + (left ? -size * 0.3 : size * 0.3), ey);
  g.restore();
}
