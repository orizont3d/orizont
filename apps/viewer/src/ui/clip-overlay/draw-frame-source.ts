import { labelText, softInks, softLabels } from './soft-text';
import { type Ctx } from './step-at-time';
import { type Format } from '../../core/series-cards';
import { type ClipFrame } from './record-cards';
import { cardsAt } from '../../core/video-timeline';
import { drawCards } from '../draw-cards';
import { compactFor, sourceAt } from '../clip-source';
import { drawBrand } from './brand';
import { safeInsets } from '../../core/series-cards';

import { type CardColors } from '../draw-cards';
import { brandBox, brandsDay, sourceRow } from '../clip-layout';
import { leaderDots, placeLeaders } from '../../core/leader-labels';
import { type CanalProfile } from '../../core/section-block';

/** The concept vehicle's label: one short line in a small panel, bottom right, its foot at `above` (the source row's
 *  top), the timecode's face and size (ui/draw-cards.ts drawTimecode) so it reads at every format. */
/** The smallest type of a note on a frame whose short side is 1080 px. */
export const NOTE_MIN_PX = 18;
export function drawIllustrativeLabel(g: Ctx, w: number, h: number, format: Format, text: string, c: CardColors, alpha: number, above: number, left = false) {
  const k = format === '4x5' ? 0.78 : format === '1x1' ? 0.7 : format === '9x16' ? 0.52 : 1;
  const u = (h / 100) * k, s = safeInsets(format);
  const size = Math.max(1.5 * u, NOTE_MIN_PX * (Math.min(w, h) / 1080)), pad = 0.8 * u;
  g.save();
  g.textBaseline = 'top';
  // A theme with soft labels (ui.label-soft): its UI face, the muted ink, a soft dark halo and no box
  const soft = softLabels();
  g.font = `${soft ? 400 : 500} ${size}px ${soft ? c.ui : c.mono}`;
  const tw = g.measureText(text).width;
  // `left` (the illustrative vehicle's line) bottom left, over the source row; bottom right it ran under the corner's
  // round control. The frame notes stay bottom right.
  const x = left ? s.left * w + pad : w - s.right * w - tw - 2 * pad, y = above - size - 2 * pad;
  g.globalAlpha = 0.85 * alpha;
  if (!soft) { g.fillStyle = c.panel; g.fillRect(x, y, tw + 2 * pad, size + 2 * pad); }
  g.globalAlpha = alpha;
  g.fillStyle = soft ? softInks().detail : c.text; labelText(g, text, x + pad, y + pad, size, soft);
  g.restore();
}

/** A small tag in the frame's upper left, inside the safe area. */
export function drawCornerTag(g: Ctx, w: number, h: number, format: Format, text: string, c: CardColors, alpha: number, row = 0) {
  const k = format === '4x5' ? 0.78 : format === '1x1' ? 0.7 : format === '9x16' ? 0.52 : 1;
  const u = (h / 100) * k, s = safeInsets(format);
  const size = Math.max(1.8 * u, 16), pad = 0.8 * u;
  g.save();
  g.textBaseline = 'top';
  g.font = `500 ${size}px ${c.mono}`;
  const tw = g.measureText(text).width;
  const x = s.left * w, y = s.top * h + row * (size + 2 * pad + 0.4 * u);
  g.globalAlpha = 0.85 * alpha;
  g.fillStyle = c.panel; g.fillRect(x, y, tw + 2 * pad, size + 2 * pad);
  g.globalAlpha = alpha;
  g.fillStyle = c.text; g.fillText(text, x + pad, y + pad);
  g.restore();
}

/** The zoom rail (core/scale.ts railOf): a vertical ruler at the frame's right, its foot `bottom` px from the top
 *  (over the step's small note), a tick a zoom level, the named levels to its left, the marker at the camera's zoom
 *  with the stretch below it filled (it moves with the zoom, frame by frame). */
export function drawZoomRail(g: Ctx, w: number, h: number, format: Format, rail: { top: number; marks: { z: number; label: string; major: boolean; below?: boolean }[]; z: number }, scale: string, c: CardColors, alpha: number, bottom: number) {
  const k = format === '4x5' ? 0.78 : format === '1x1' ? 0.7 : format === '9x16' ? 0.52 : 1;
  const u = (h / 100) * k, s = safeInsets(format);
  const size = Math.max(1.3 * u, 12), pad = 0.6 * u;
  const x = w - s.right * w - 1.2 * u, y1 = bottom - 1.2 * u, y0 = Math.max(s.top * h + 2 * u, y1 - 0.42 * h);
  const yAt = (z: number) => y1 - ((y1 - y0) * z) / rail.top;
  g.save();
  g.globalAlpha = alpha;
  // No panel; each label on its own small semi-transparent ground
  g.font = `500 ${size}px ${c.mono}`;
  const lw = Math.max(...rail.marks.map((m) => g.measureText(m.label).width));
  const px = x - 1.6 * u - lw - 2 * pad;
  const tag = (text: string, right: number, y: number) => { const tw = g.measureText(text).width; g.globalAlpha = 0.62 * alpha; g.fillStyle = c.panel; g.fillRect(right - tw - pad, y - size / 2 - 0.45 * pad, tw + 2 * pad, size + 0.9 * pad); g.globalAlpha = alpha; };
  // the rail's own line on a thin ground, so it reads over any map
  g.globalAlpha = 0.5 * alpha; g.fillStyle = c.panel; g.fillRect(x - 0.9 * u, y0 - 0.4 * u, 1.3 * u, y1 - y0 + 0.8 * u); g.globalAlpha = alpha;
  // the rail, its ticks, the filled stretch
  g.strokeStyle = c.secondary; g.lineWidth = Math.max(1, 0.12 * u);
  g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke();
  for (let z = 0; z <= Math.floor(rail.top); z++) { const y = yAt(z); g.beginPath(); g.moveTo(x - 0.5 * u, y); g.lineTo(x, y); g.stroke(); }
  g.strokeStyle = c.accent; g.lineWidth = Math.max(2, 0.45 * u);
  g.beginPath(); g.moveTo(x, y1); g.lineTo(x, yAt(rail.z)); g.stroke();
  // the named levels
  g.textBaseline = 'middle'; g.textAlign = 'right';
  for (const m of rail.marks) {
    const y = yAt(m.z) + (m.below ? size * 1.35 : 0), passed = rail.z >= m.z - 1e-3;
    g.strokeStyle = c.text; g.lineWidth = Math.max(1, 0.15 * u); g.beginPath(); g.moveTo(x - 1 * u, y); g.lineTo(x, y); g.stroke();
    tag(m.label, x - 1.6 * u, y); g.fillStyle = passed ? c.text : c.secondary; g.fillText(m.label, x - 1.6 * u, y);
  }
  // the marker and the scale beside it
  const ym = yAt(rail.z);
  g.fillStyle = c.accent; g.beginPath(); g.arc(x, ym, 0.75 * u, 0, Math.PI * 2); g.fill();
  g.strokeStyle = c.panel; g.lineWidth = Math.max(1, 0.2 * u); g.stroke();
  // No scale beside the marker where a level names it already (1:1 at the top, twice before)
  if (scale && !rail.marks.some((m) => m.label === scale && Math.abs(m.z - rail.z) < 0.3)) {
    g.font = `600 ${size}px ${c.mono}`; const tw = g.measureText(scale).width;
    g.globalAlpha = 0.92 * alpha; g.fillStyle = c.panel; g.fillRect(px - tw - 2.2 * pad, ym - size / 2 - pad, tw + 2 * pad, size + 2 * pad);
    g.globalAlpha = alpha; g.fillStyle = c.text; g.fillText(scale, px - 1.2 * pad, ym);
  }
  g.restore();
}

/** The scale bar at the frame's lower left (core/scale.ts scaleBarAt), its foot `foot` px from the top: a bar in two
 *  halves (black and white, as on a printed map) with its length over it, on a small panel. `pxScale`: the frame's px
 *  per CSS px of the map. */
/** The scale bar's panel (where drawScaleBar puts it), for the labels that must keep clear of it (the cities' labels,
 * 4:5). */
export function scaleBarBox(g: Ctx, w: number, h: number, format: Format, bar: { px: number; label: string }, mono: string, foot: number, pxScale = 1, avoid: { x: number; y: number; w: number; h: number } | null = null) {
  const k = format === '4x5' ? 0.78 : format === '1x1' ? 0.7 : format === '9x16' ? 0.52 : 1;
  const u = (h / 100) * k, s = safeInsets(format);
  const size = Math.max(1.3 * u, sourceRow(w, h, format).size), pad = 0.7 * u, bh = 0.6 * u, L = bar.px * pxScale;
  g.save(); g.font = `500 ${size}px ${mono}`;
  const tw = g.measureText(bar.label).width; g.restore();
  const bw = Math.max(L, tw) + 2 * pad, ph = size + bh + 3 * pad;
  const x = s.left * w, y0 = foot - ph;
  const y = avoid && x < avoid.x + avoid.w && avoid.x < x + bw && y0 < avoid.y + avoid.h && avoid.y < foot ? avoid.y - Math.max(8, 0.8 * u) - ph : y0;
  return { x, y, w: bw, h: ph, size, pad, bh, L, u };
}

export function drawScaleBar(g: Ctx, w: number, h: number, format: Format, bar: { px: number; label: string }, c: CardColors, alpha: number, foot: number, pxScale = 1, avoid: { x: number; y: number; w: number; h: number } | null = null) {
  const { x, y, w: bw, h: ph, size, pad, bh, L, u } = scaleBarBox(g, w, h, format, bar, c.mono, foot, pxScale, avoid);
  g.save();
  g.font = `500 ${size}px ${c.mono}`; g.textBaseline = 'top';
  g.globalAlpha = 0.85 * alpha; g.fillStyle = c.panel; g.fillRect(x, y, bw, ph);
  g.globalAlpha = alpha; g.fillStyle = c.text; g.fillText(bar.label, x + pad, y + pad);
  const by = y + 2 * pad + size;
  g.fillStyle = c.text; g.fillRect(x + pad, by, L / 2, bh);
  g.fillStyle = c.panel; g.fillRect(x + pad + L / 2, by, L / 2, bh);
  g.strokeStyle = c.text; g.lineWidth = Math.max(1, 0.12 * u); g.strokeRect(x + pad, by, L, bh);
  g.restore();
}

/** The walk scale standing on the meter bar's box (core/scale.ts walkScaleAt): a bar of three alternating 5-minute
 *  parts, their ends labeled "5", "10", "15 min", in the meter bar's own type and panel. `box`: the meter bar's box
 *  (scaleBarBox); the walk scale sits directly above it, so the two read as one double scale. */
export function walkScaleBox(g: Ctx, box: ReturnType<typeof scaleBarBox>, walk: { px: number[]; labels: string[] }, mono: string, pxScale = 1) {
  const { size, pad, bh } = box, L = walk.px[walk.px.length - 1] * pxScale;
  g.save(); g.font = `500 ${size}px ${mono}`;
  const last = g.measureText(walk.labels[walk.labels.length - 1]).width; g.restore();
  const bw = Math.max(box.w, L + last / 2 + 2 * pad), ph = size + bh + 3 * pad;
  return { x: box.x, y: box.y - ph, w: bw, h: ph, L };
}
export function drawWalkScale(g: Ctx, box: ReturnType<typeof scaleBarBox>, walk: { px: number[]; labels: string[] }, c: CardColors, alpha: number, pxScale = 1) {
  const { size, pad, bh, u } = box, b = walkScaleBox(g, box, walk, c.mono, pxScale);
  g.save();
  g.font = `500 ${size}px ${c.mono}`; g.textBaseline = 'top';
  g.globalAlpha = 0.85 * alpha; g.fillStyle = c.panel; g.fillRect(b.x, b.y, b.w, b.h);
  g.globalAlpha = alpha;
  const x0 = b.x + pad, by = b.y + 2 * pad + size;
  let from = 0;
  walk.px.forEach((px, i) => { const to = px * pxScale; g.fillStyle = i % 2 === 0 ? c.text : c.panel; g.fillRect(x0 + from, by, to - from, bh); from = to; });
  g.strokeStyle = c.text; g.lineWidth = Math.max(1, 0.12 * u); g.strokeRect(x0, by, b.L, bh);
  g.fillStyle = c.text; g.textAlign = 'center';
  walk.labels.forEach((t, i) => g.fillText(t, x0 + walk.px[i] * pxScale, b.y + pad));
  g.restore();
}

/** Boxed labels with dotted leader lines: a small panel with one line of text offset from its point on the map, a
 *  dotted line from the box to the point (dark under light, so it reads over any map), a small dot on the point. `at`:
 *  the point as shares of the frame (the map's projection), null when the map does not show it; `dx`, `dy`: % of the
 *  frame's height. The boxes stay inside the format's safe area and above `foot` (the source row's top), off each
 *  other; one with no room is left out. `alpha` of a label: its own share of the frame's (the block's labels go with
 *  the block). */
export function drawLeaderLabels(g: Ctx, w: number, h: number, format: Format, labels: { at: [number, number] | null; text: string; dx: number; dy: number; alpha?: number }[], c: CardColors, alpha0: number, foot: number, lake = false) {
  if (!labels.length || alpha0 <= 0) return;
  if (lake) return drawLakeLeaders(g, w, h, format, labels, alpha0, foot);
  const k = format === '4x5' ? 0.78 : format === '1x1' ? 0.7 : format === '9x16' ? 0.52 : 1;
  const u = (h / 100) * k, s = safeInsets(format);
  const size = Math.max(1.5 * u, 13), pad = 0.8 * u;
  g.save();
  g.textBaseline = 'top'; g.textAlign = 'left';
  g.font = `500 ${size}px ${c.mono}`;
  const safe = { x: s.left * w, y: s.top * h, w: w - (s.left + s.right) * w, h: Math.min(foot, h - s.bottom * h) - s.top * h };
  const placed = placeLeaders(labels.map((l) => ({ anchor: l.at ? [l.at[0] * w, l.at[1] * h] : null, w: g.measureText(l.text).width + 2 * pad, h: size + 2 * pad, dx: (l.dx / 100) * h, dy: (l.dy / 100) * h })), { x: 0, y: 0, w, h }, safe, 0.6 * u);
  g.lineCap = 'round';
  for (const p of placed) {
    const alpha = alpha0 * (labels[p.i].alpha ?? 1), [ax, ay] = p.anchor, [fx, fy] = p.from, dots = leaderDots(Math.hypot(ax - fx, ay - fy), 1.1 * u);
    if (dots) for (const [color, width, a] of [[c.panel, 0.62 * u, 0.9], [c.text, 0.3 * u, 1]] as [string, number, number][]) {
      g.globalAlpha = a * alpha; g.strokeStyle = color; g.lineWidth = Math.max(width, a < 1 ? 3 : 1.5); g.setLineDash(dots.dash);
      g.beginPath(); g.moveTo(fx, fy); g.lineTo(ax, ay); g.stroke();
    }
    g.setLineDash([]);
    g.globalAlpha = alpha; g.fillStyle = c.text; g.beginPath(); g.arc(ax, ay, Math.max(0.42 * u, 3), 0, Math.PI * 2); g.fill();
    g.strokeStyle = c.panel; g.lineWidth = Math.max(0.2 * u, 1.5); g.stroke();
  }
  for (const p of placed) {
    const alpha = alpha0 * (labels[p.i].alpha ?? 1);
    g.globalAlpha = 0.85 * alpha; g.fillStyle = c.panel; g.fillRect(p.box.x, p.box.y, p.box.w, p.box.h);
    g.globalAlpha = alpha; g.fillStyle = c.text; g.fillText(labels[p.i].text, p.box.x + pad, p.box.y + pad);
  }
  g.restore();
}

/** The flat profile the canal's schematic dissolves into (core/section-block.ts canalProfile): one sloping line from
 *  the intake to the outfall on a small panel, bottom left, its foot at `foot`, the two heights at its ends, the drop
 *  and the mapped length under it, and the note that it is schematic, not to scale. Every figure is the manifest's; the
 *  slope is a sign of the direction, not a measure. */
export function drawCanalProfile(g: Ctx, w: number, h: number, format: Format, p: CanalProfile, c: CardColors, alpha: number, foot: number) {
  if (alpha <= 0) return;
  const k = format === '4x5' ? 0.78 : format === '1x1' ? 0.7 : format === '9x16' ? 0.52 : 1;
  const u = (h / 100) * k, s = safeInsets(format);
  const size = Math.max(1.5 * u, 13), small = Math.max(1.3 * u, 12), pad = 1 * u;
  g.save();
  g.textBaseline = 'top';
  g.font = `500 ${size}px ${c.mono}`;
  const lw = g.measureText(p.left).width, rw = g.measureText(p.right).width;
  g.font = `500 ${small}px ${c.mono}`;
  const under = [p.drop, p.length].filter((t): t is string => !!t).join(' \u00b7 ');
  const room = w - (s.left + s.right) * w, pw = Math.min(room, Math.max(lw + rw + 6 * u, g.measureText(under).width, g.measureText(p.note).width, 34 * u) + 2 * pad);
  const lineH = 5 * u, ph = size + lineH + (under ? small + 0.6 * u : 0) + small + 3.2 * pad;
  const x = s.left * w, y = foot - ph;
  g.globalAlpha = 0.85 * alpha; g.fillStyle = c.panel; g.fillRect(x, y, pw, ph);
  g.globalAlpha = alpha;
  g.font = `500 ${size}px ${c.mono}`; g.fillStyle = c.text;
  g.textAlign = 'left'; g.fillText(p.left, x + pad, y + pad);
  g.textAlign = 'right'; g.fillText(p.right, x + pw - pad, y + pad);
  // the line: from the intake's end (higher) down to the outfall's, west to east as the map, a dot at each end
  const x0 = x + pad + 0.6 * u, x1 = x + pw - pad - 0.6 * u, y0 = y + pad + size + 1.2 * u, y1 = y0 + lineH - 2.2 * u;
  g.strokeStyle = c.secondary; g.lineWidth = Math.max(1, 0.12 * u); g.setLineDash([0.5 * u, 0.5 * u]);
  g.beginPath(); g.moveTo(x0, y1); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]);
  g.strokeStyle = c.accent; g.lineWidth = Math.max(2, 0.4 * u); g.lineCap = 'round';
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  g.fillStyle = c.text; for (const [px, py] of [[x0, y0], [x1, y1]]) { g.beginPath(); g.arc(px, py, Math.max(0.42 * u, 3), 0, Math.PI * 2); g.fill(); }
  g.font = `500 ${small}px ${c.mono}`; g.textAlign = 'left';
  let ty = y + pad + size + lineH + 0.6 * pad;
  if (under) { g.fillStyle = c.text; g.fillText(under, x + pad, ty); ty += small + 0.6 * u; }
  g.fillStyle = c.secondary; g.fillText(p.note, x + pad, ty);
  g.restore();
}

/** The frame's source line alone (a cover still, ui/cover-draw.ts): the datasets of that moment, at the foot. */
export function drawFrameSource(g: Ctx, w: number, h: number, format: Format, f: Pick<ClipFrame, 'clip' | 'time' | 'cards' | 'colors' | 'lang' | 'stepCards'>) {
  const vis = Object.fromEntries(Object.keys(cardsAt(0, 1, [])).map((k) => [k, 0])) as ReturnType<typeof cardsAt>;
  vis.source = 1;
  const rows = f.stepCards?.rows ?? 1, brand = brandsDay(f.clip.day) ? brandBox(w, h, format, false, rows) : null;
  drawCards(g, w, h, format, { ...f.cards, source: sourceAt(f.clip, f.time, false, f.lang) ?? f.cards.source }, vis, f.colors, f.lang, { sourceRows: rows, brandW: brand ? brand.w + brand.gap : 0, compact: compactFor(f.clip, f.lang) });
  // The brand on the cover too.
  if (brand) drawBrand(g, brand, f.colors);
}

/** The card the highlight is on `u` s into the step (from `at`, `each` s a card, -1 before and after the last). */
export const cycleCard = (u: number, c: { at: number; each: number }, n: number) => { const k = Math.floor((u - c.at) / c.each); return k >= 0 && k < n ? k : -1; };

/** How many of a dumbbell's `n` rows are shown at `u` s after its chart appears (none before `at`, one more each `each`
 *  s), -1 once all are (the full image). Pure. */
export const rowsShown = (u: number, c: { at: number; each: number }, n: number) => { if (u < c.at) return 0; const k = Math.floor((u - c.at) / c.each) + 1; return k >= n ? -1 : k; };

function drawLakeLeaders(g: Ctx, w: number, h: number, format: Format, labels: { at: [number, number] | null; text: string; dx: number; dy: number; alpha?: number }[], alpha0: number, foot: number) {
  const k = (format === '16x9' ? h : Math.min(w, h)) / 1440, s = safeInsets(format);
  const size = Math.max(30 * k, 13), pad = 6 * k, u = h / 100;
  g.save();
  g.textBaseline = 'top'; g.textAlign = 'left';
  g.font = `500 ${size}px Inter, system-ui, sans-serif`;
  const safe = { x: s.left * w, y: s.top * h, w: w - (s.left + s.right) * w, h: Math.min(foot, h - s.bottom * h) - s.top * h };
  const placed = placeLeaders(labels.map((l) => ({ anchor: l.at ? [l.at[0] * w, l.at[1] * h] : null, w: g.measureText(l.text).width + 2 * pad, h: size + 2 * pad, dx: (l.dx / 100) * h, dy: (l.dy / 100) * h })), { x: 0, y: 0, w, h }, safe, 0.6 * u);
  g.lineCap = 'round';
  for (const p of placed) {
    const alpha = alpha0 * (labels[p.i].alpha ?? 1), [ax, ay] = p.anchor, [fx, fy] = p.from;
    g.globalAlpha = alpha;
    for (const [color, width] of [['rgba(10, 16, 22, 0.7)', 4.4], ['rgba(255, 255, 255, 0.9)', 1.4]] as [string, number][]) {
      g.strokeStyle = color; g.lineWidth = Math.max(width * k, width / 2); g.beginPath(); g.moveTo(fx, fy); g.lineTo(ax, ay); g.stroke();
    }
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(ax, ay, Math.max(5 * k, 2.5), 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(10, 16, 22, 0.75)'; g.lineWidth = Math.max(2 * k, 1); g.stroke();
  }
  for (const p of placed) {
    const alpha = alpha0 * (labels[p.i].alpha ?? 1);
    g.globalAlpha = alpha; g.fillStyle = '#ffffff';
    for (const [color, blur, dy] of [['rgba(0,0,0,0.35)', 18, 0], ['rgba(0,0,0,0.55)', 2, 1]] as [string, number, number][]) {
      g.shadowColor = color; g.shadowBlur = blur * k; g.shadowOffsetY = dy * k;
      g.fillText(labels[p.i].text, p.box.x + pad, p.box.y + pad);
    }
    g.shadowColor = 'transparent';
  }
  g.restore();
}
