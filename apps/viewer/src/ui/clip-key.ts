// The step's own key, a small card at the right above the short lines: a title, a colour ramp and its two ends. It
// changes visibly where the clip changes its metric (the places' density, then the people's kinds of service within
// 10 minutes): no morph between the two, the new key fading in over KEY_FADE where the step's key differs from the
// one before.
import { safeInsets, type Format } from '../core/series-cards';
import { fillMarked, type Manifest } from '@orizont3d/data/manifest';
import type { Lang } from '../core/types';
import type { KeyShape, StepKey } from '../core/story-card-types';
import type { CardColors } from './draw-cards';
import { shortRoom } from './clip-short';
import { MIN_TEXT } from './clip-layout';
import { legendTopNow } from './gap-legend';
import { BISTRO_RING, bistroLegendFits, bistroPyramid, bistroShort, drawBistroLegend, isBistro } from './clip-overlay/bistro';
import { ACCESS_KEY_SHAPES, drawAccessSwatch, type AccessKeyShape } from './access-swatch';
import { drawBoardSwatch, isBoardShape, type BoardShape } from './hex-board-swatch';
import { text } from '../i18n';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** The swatch as the map draws the symbol: a filled dot, concentric rings, a line (dashed: an outline), a diagonal hatch, a dot
 *  screen, a wind rose's wedge with its even-wind ring, a proportional circle (three nested sizes), a ring around a circle. */
/** The access marks (ui/access-swatch.ts). The hex board's own symbols (a top face, a hatched hexagon, a prism's side,
 *  a tree, a house), drawn by ui/hex-board-swatch.ts. */
export type { KeyShape, StepKey };
/** The access and hex board marks stay inside the model's KeyShape (core/story-card-types.ts): a new mark there fails here. */
export const KEY_SHAPES_COVERED: [AccessKeyShape | BoardShape] extends [KeyShape] ? true : never = true;

/** Draws one swatch in the square (x, y, s). Pure canvas, the same in Play and in the export. */
/** `ground`: the board shapes' second color as the map draws it: a hexagon's rim (the cells' ground outline), the
 *  ground under a hatch (the market's opaque paper); absent = the board's neutral. */
export function drawSwatch(g: Ctx, shape: KeyShape | undefined, color: string, x: number, y: number, s: number, u: number, ink: string, ground?: string) {
  if (isBoardShape(shape)) return drawBoardSwatch(g, shape, color, x, y, s, u, ink, ground);
  const cx = x + s / 2, cy = y + s / 2, lw = Math.max(1, 1.6 * u);
  g.save();
  g.fillStyle = color; g.strokeStyle = color; g.lineWidth = lw; g.lineCap = 'round';
  const circle = (r: number, fill = false) => { g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); if (fill) g.fill(); else g.stroke(); };
  // A square with a `ground` is outlined in it, as the surface of taste outlines each class in the ink
  if (!shape) { g.beginPath(); g.roundRect(x, y, s, s, 3 * u); g.fill(); if (ground) { g.strokeStyle = ground; g.lineWidth = Math.max(1, 1.4 * u); g.stroke(); } }
  else if (shape === 'dot') { circle(s * 0.3, true); g.strokeStyle = ink; g.lineWidth = Math.max(1, u); circle(s * 0.3); }
  else if (shape === 'rings') { circle(s * 0.14, true); circle(s * 0.3); circle(s * 0.46); }
  else if (shape === 'line' || shape === 'dashed') {
    if (shape === 'dashed') g.setLineDash([3 * u, 3 * u]);
    g.beginPath(); g.moveTo(x, cy + s * 0.18); g.bezierCurveTo(x + s * 0.3, cy - s * 0.5, x + s * 0.7, cy + s * 0.5, x + s, cy - s * 0.18); g.stroke();
  } else if (shape === 'hatch') {
    g.beginPath(); g.rect(x, y, s, s); g.clip(); g.lineWidth = Math.max(1, 1.2 * u);
    for (let k = -s; k < s; k += s / 4) { g.beginPath(); g.moveTo(x + k, y + s); g.lineTo(x + k + s, y); g.stroke(); }
    g.strokeRect(x, y, s, s);
  } else if (shape === 'tone') {
    g.globalAlpha *= 0.34; g.fillRect(x, y, s, s); g.globalAlpha /= 0.34;
    const n = 4, d = s / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.beginPath(); g.arc(x + d * (i + 0.5), y + d * (j + 0.5), d * 0.2, 0, Math.PI * 2); g.fill(); }
  } else if (shape === 'wedge') {
    // the wedge points where the wind comes from; the dashed ring is an even wind
    g.beginPath(); g.moveTo(cx, cy + s * 0.3); g.arc(cx, cy + s * 0.3, s * 0.8, -Math.PI / 2 - 0.42, -Math.PI / 2 + 0.42); g.closePath(); g.fill();
    g.strokeStyle = ink; g.lineWidth = Math.max(1, u); g.setLineDash([2 * u, 2 * u]); g.beginPath(); g.arc(cx, cy + s * 0.3, s * 0.42, Math.PI, Math.PI * 2); g.stroke();
  } else if (shape === 'circle') {
    // proportional: three nested sizes on one baseline
    g.globalAlpha *= 0.6; for (const r of [0.48, 0.32, 0.17]) { g.beginPath(); g.arc(cx, y + s - s * r, s * r, 0, Math.PI * 2); g.globalAlpha /= 0.6; g.stroke(); g.globalAlpha *= 0.6; }
    g.beginPath(); g.arc(cx, y + s - s * 0.17, s * 0.17, 0, Math.PI * 2); g.fill();
  } else if (shape === 'ring') {
    g.globalAlpha *= 0.6; circle(s * 0.28, true); g.globalAlpha /= 0.6; g.strokeStyle = ink; g.lineWidth = Math.max(1, 1.4 * u); circle(s * 0.44);
  } else if ((ACCESS_KEY_SHAPES as readonly string[]).includes(shape)) drawAccessSwatch(g, shape as AccessKeyShape, x, y, s, u);
  g.restore();
}

export const KEY_FADE = 0.5;

/** A key's title, labels and note may carry manifest figures (`{layer.key}`),
 *  filled in the clip's language as the step's lines are; a figure the manifest lacks reads "-" (null over wrong). */
export function fillKey(key: StepKey, manifest: Manifest | null | undefined, lang: Lang): StepKey {
  const f = (r?: Record<Lang, string>) => (r ? ({ ...r, [lang]: fillMarked(r[lang] ?? '', manifest ?? null, lang) } as Record<Lang, string>) : r);
  return { ...key, title: f(key.title)!, low: f(key.low), high: f(key.high), note: f(key.note), items: key.items?.map((it) => ({ ...it, label: f(it.label)! })) };
}

/** The key's opacity `u` s into step `i`: faded in where the step before had another key (or none). */
export function keyAlpha(steps: { key?: StepKey }[], i: number, u: number, fade = true): number {
  const k = steps[i]?.key;
  if (!k) return 0;
  if (k.at && u < k.at) return 0;
  if (k.at) return fade ? Math.min(1, (u - k.at) / KEY_FADE) : 1;
  const same = i > 0 && JSON.stringify(steps[i - 1].key) === JSON.stringify(k);
  return same || !fade ? 1 : Math.min(1, Math.max(0, u / KEY_FADE));
}

export function keyBox(w: number, h: number, format: Format, rows: number) {
  const s = safeInsets(format), u = Math.min(w, h) / 1080;
  const fs = Math.round(22 * u), pad = 14 * u, bw = 300 * u, bh = 16 * u;
  const boxW = bw + 2 * pad, boxH = pad + fs * 1.3 + 6 * u + bh + 6 * u + fs * 1.3 + pad;
  return { x: w * (1 - s.right) - boxW, y: shortRoom(w, h, format, rows).bottom - boxH, boxW, boxH, fs, pad, bw, bh, u };
}

/** The walk's small clock at the left above the lines, counting with the route's drawing. */
export function walkClockText(k: number | null | undefined, minutes: number | null | undefined): string | null {
  // Nothing before the route starts drawing (the flight in, the step before's line still on).
  if (!(minutes! > 0) || k === null || k === undefined || k <= 0) return null;
  return k >= 1 ? `~${minutes} min` : `${Math.round(Math.max(0, k) * minutes!)} min`;
}

export function drawWalkClock(g: Ctx, w: number, h: number, format: Format, text: string, c: CardColors, alpha: number, rows: number) {
  if (alpha <= 0) return;
  const { y, boxH, pad, u } = keyBox(w, h, format, rows), s = safeInsets(format), fs = Math.round(40 * u);
  g.save();
  g.globalAlpha = alpha;
  g.font = `600 ${fs}px ${c.mono}`;
  const tw = g.measureText('~00 min').width, bw = tw + 2 * pad, x = s.left * w;
  g.fillStyle = c.panel; g.beginPath(); g.roundRect(x, y + boxH - fs * 1.6, bw, fs * 1.6, 10 * u); g.fill();
  g.fillStyle = c.accent; g.textBaseline = 'middle'; g.textAlign = 'center';
  g.fillText(text, x + bw / 2, y + boxH - fs * 0.8);
  g.restore();
}

/** The categorical key's layout: one swatch per row under the title and the note, every text wrapped to the box's width
 *  (a label squeezed sideways to fit one line is never drawn; it goes on the next line), the
 *  box as wide as the frame allows (520 px at 1080): in 16:9 its bottom where the ramp key's is (above the short lines); in
 *  9:16 and 4:5 at the top of the safe frame (low in a tall frame it covered the knot the step is about).
 *  `lines` = the lines of the title, the note and each item, already wrapped. */
/** The key's panel opacity; its text keeps AA over the darkest map (a dark panel). */
export const PANEL_ALPHA = 0.68;
/** A colour without its alpha: rgba(r, g, b, a) -> rgb(r, g, b); a hex with alpha loses it; anything else as it is. */
export function solidOf(c: string): string {
  const m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i.exec(c);
  if (m) return `rgb(${m[1]}, ${m[2]}, ${m[3]})`;
  return /^#[0-9a-f]{8}$/i.test(c) ? c.slice(0, 7) : /^#[0-9a-f]{4}$/i.test(c) ? c.slice(0, 4) : c;
}

export function itemsBox(w: number, h: number, format: Format, rows: number, lines: { title: number; note: number; items: number[] }, contentW?: number, opts: { scale?: number; corner?: 'top-left' | 'top-right' } = {}) {
  const s = safeInsets(format), u0 = Math.min(w, h) / 1080, k = Math.max(MIN_TEXT / 22, Math.min(1, opts.scale ?? 1)), u = u0 * k;
  // Tighter rows and padding; with `contentW` the box is as wide as its longest line (plus the padding), never under
  // 160 px at 1080 nor over the frame's room
  const fs = Math.round(22 * u), pad = 11 * u, lh = fs * 1.22, gap = fs * 0.25;
  const maxW = Math.min(520 * u, w * (1 - s.left - s.right));
  const boxW = contentW === undefined ? maxW : Math.min(maxW, Math.max(160 * u, contentW + 2 * pad));
  const boxH = pad + lines.title * lh + lines.note * lh + 8 * u + lines.items.reduce((a, n) => a + n * lh + gap, 0) + pad;
  // Top left: under the chapter title and the step's label when they stand there (gap-legend's legendTop).
  if (opts.corner === 'top-left') return { x: s.left * w, y: Math.max(s.top * h, legendTopNow()), boxW, boxH, fs, pad, lh, gap, u };
  // The key in the top right in every format, 16:9 too
  if (opts.corner === 'top-right') return { x: w * (1 - s.right) - boxW, y: s.top * h, boxW, boxH, fs, pad, lh, gap, u };
  const tall = format === '9x16' || format === '4x5';
  return { x: w * (1 - s.right) - boxW, y: tall ? s.top * h : shortRoom(w, h, format, rows).bottom - boxH, boxW, boxH, fs, pad, lh, gap, u };
}

/** Greedy word wrap at `max` px, at most `lines` lines (the last one keeps the rest). */
export function wrapWords(measure: (t: string) => number, text: string, max: number, lines = 2): string[] {
  const out: string[] = [];
  let cur = '';
  for (const word of text.split(/\s+/)) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && measure(next) > max && out.length < lines - 1) { out.push(cur); cur = word; } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}

/** Two columns of swatches while every label keeps at least `squeeze` of its
 *  width in a half column, else one a row. Kept as a helper: the key itself draws one swatch a row with wrapped labels since
 *  Which never squeezes a label (the same aim, met on every key). */
export function keyColumns(labelWidths: number[], inner: number, swatch: number, squeeze = 0.8): 1 | 2 {
  const room = inner / 2 - swatch;
  return labelWidths.every((lw) => lw * squeeze <= room) ? 2 : 1;
}

/** The categorical key's measured layout (its wrapped title, note and labels, its box), shared by the drawing and stepKeyRect. */
function itemsLayout(g: Ctx, w: number, h: number, format: Format, key: StepKey, lang: Lang, c: CardColors, rows: number, fill: (t: string) => string) {
  const items = key.items!;
  const opts = { scale: key.scale, corner: cornerOf(key, format) };
  const probe = itemsBox(w, h, format, rows, { title: 1, note: 0, items: [] }, undefined, opts);
  const sw = probe.fs * 0.8, inner = probe.boxW - 2 * probe.pad, itemW = inner - sw - 8 * probe.u;
  g.font = `600 ${probe.fs}px ${c.mono}`;
  const title = wrapWords((t) => g.measureText(t).width, fill(key.title[lang]).toUpperCase(), inner, 9);
  g.font = `500 ${probe.fs}px ${c.ui}`;
  const noteText = (key.noteFor?.[format] ?? key.note);
  const note = noteText ? wrapWords((t) => g.measureText(t).width, fill(noteText[lang]), inner, 9) : [];
  const labels = items.map((it) => [...wrapWords((t) => g.measureText(t).width, fill(it.label[lang]), itemW, 9), ...((it as { value?: string }).value ? [''] : [])]);   // A bar row takes one line more
  // the widest line drawn: the title (mono), the note, a swatch and its label
  g.font = `600 ${probe.fs}px ${c.mono}`;
  let contentW = Math.max(0, ...title.map((t) => g.measureText(t).width));
  g.font = `500 ${probe.fs}px ${c.ui}`;
  contentW = Math.max(contentW, ...note.map((t) => g.measureText(t).width), ...labels.flat().map((t) => sw + 8 * probe.u + g.measureText(t).width));
  const box = itemsBox(w, h, format, rows, { title: title.length, note: note.length, items: labels.map((l) => l.length) }, contentW, opts);
  return { items, title, note, labels, sw, box };
}

/** Where the step's key stands on the frame (nothing painted), so that a note beside it keeps
 *  clear; null without a key. Measured on the key's own layout (one swatch a row). */
export function stepKeyRect(g: Ctx, w: number, h: number, format: Format, key: StepKey | undefined, lang: Lang, c: CardColors, rows: number, fill: (t: string) => string = (t) => t): { x: number; y: number; w: number; h: number } | null {
  if (!key) return null;
  if (key.items?.length) { const font = g.font, b = itemsLayout(g, w, h, format, key, lang, c, rows, fill).box; g.font = font; return { x: b.x, y: b.y, w: b.boxW, h: b.boxH }; }
  if (!key.colors?.length || !key.low || !key.high) return null;
  const b = keyBox(w, h, format, rows);
  return { x: b.x, y: b.y, w: b.boxW, h: b.boxH };
}

function drawItemsKey(g: Ctx, w: number, h: number, format: Format, key: StepKey, lang: Lang, c: CardColors, rows: number, fill: (t: string) => string, t?: number) {
  const { items, title, note, labels, sw, box } = itemsLayout(g, w, h, format, key, lang, c, rows, fill);
  const { x, y, boxW, boxH, fs, pad, lh, gap, u } = box;
  // The panel half see-through (the map reads behind it), the text at full strength over it
  // the panel's own colour without its alpha (a theme's panel is often rgba already: 0.68 of 0.6 left no panel)
  const a0 = g.globalAlpha; g.globalAlpha = a0 * PANEL_ALPHA;
  g.fillStyle = solidOf(c.panel); g.beginPath(); g.roundRect(x, y, boxW, boxH, 10 * u); g.fill();
  g.globalAlpha = a0;
  // A thin light edge, so a dark see-through panel
  // still reads as a panel over a map as dark as itself
  g.strokeStyle = 'rgba(255, 255, 255, 0.16)'; g.lineWidth = Math.max(1, 1.2 * u); g.beginPath(); g.roundRect(x, y, boxW, boxH, 10 * u); g.stroke();
  g.textBaseline = 'top'; g.textAlign = 'left';
  g.font = `600 ${fs}px ${c.mono}`; g.fillStyle = c.secondary;
  title.forEach((t, i) => g.fillText(t, x + pad, y + pad + i * lh));
  g.font = `500 ${fs}px ${c.ui}`; g.fillStyle = c.text;
  note.forEach((t, i) => g.fillText(t, x + pad, y + pad + lh * (title.length + i)));
  let cy = y + pad + lh * (title.length + note.length) + 8 * u;
  // The rows with a value carry a bar that grows from the row's own moment, the figure after it
  const num = (s: string) => Number(s.replace(/[^\d.,\s]/g, '').replace(/[\s,](?=\d{3}\b)/g, '').replace(',', '.').trim()) || 0;
  const vals = items.map((it) => ((it as { value?: string }).value ? num(fill((it as { value?: string }).value!)) : 0)), vmax = Math.max(1, ...vals);
  items.forEach((it, i) => {
    drawSwatch(g, it.shape, it.color, x + pad, cy + (fs - sw) / 2, sw, u, c.text, it.ground);
    const v = (it as { value?: string; growAt?: number }).value;
    const lines = v ? labels[i].slice(0, -1) : labels[i];
    g.fillStyle = c.text; lines.forEach((s, k) => g.fillText(s, x + pad + sw + 8 * u, cy + k * lh));
    if (v) {
      const grow = t === undefined ? 1 : Math.min(1, Math.max(0, (t - ((it as { growAt?: number }).growAt ?? 0)) / Math.max(0.01, key.barSeconds ?? 1)));
      const label = fill(v), bx = x + pad + sw + 8 * u, by = cy + lines.length * lh + lh * 0.2;
      const tw = g.measureText(label).width, full = Math.max(0, boxW - 2 * pad - sw - 8 * u - tw - 8 * u);
      const bw = full * (vals[i] / vmax) * grow;
      if (grow > 0) {
        const a0 = g.globalAlpha;
        g.fillStyle = it.color; g.fillRect(bx, by, Math.max(1.5 * u, bw), lh * 0.5);
        g.globalAlpha = a0 * Math.min(1, grow * 2); g.fillStyle = c.text; g.fillText(label, bx + bw + 8 * u, cy + lines.length * lh);
        g.globalAlpha = a0;
      }
    }
    cy += labels[i].length * lh + gap;
  });
}

/** `fill` puts the manifest's numbers in the texts ({layer.key}), as every drawn text gets them. */
/** The key as a spice-jar label (clip-overlay/bistro.ts), in the key's own place; the swatches with a shape (the dot,
 *  the ring) are drawn by drawSwatch, the others as beads or leaves. A key with no data swatch draws nothing. */
/** The spices key's items when a step's key is that key (five "Kind: spice" rows), for the short form that follows it. */
export const isSpicesKey = (key: { items?: { label: Record<Lang, string> }[] } | undefined) => !!key?.items && key.items.length === 5 && key.items.every((it) => it.label.en.includes(': '));

/** The label's geometry: its size, padding and the top-left corner every format shares. */
function bistroKeyBox(w: number, h: number, format: Format, scale?: number) {
  const s = safeInsets(format), u0 = Math.min(w, h) / 1080, k = Math.max(MIN_TEXT / 22, Math.min(1, scale ?? 1)), u = u0 * k;
  const tall = format !== '16x9', ku = tall ? 1.15 : 1, size = Math.round(22 * u * ku), maxW = tall ? w * (1 - s.left - s.right) : Math.min(450 * u, w * (1 - s.left - s.right));
  return { s, u, size, maxW, b: { w: maxW, size, pad: 14 * u * ku, row: size * 1.5 }, at: () => ({ x: s.left * w, y: Math.max((tall ? s.top * 0.7 : s.top) * h, legendTopNow()) }) };
}
/** The height of the short spice block (five rows), for what stands under it in the tall formats (the history card). */
export function bistroShortHeight(w: number, h: number, format: Format) {
  const g = bistroKeyBox(w, h, format);
  return 2 * g.b.pad * 1.25 + 5 * g.size * 1.4 + 0;
}

/** The key as a spice-jar label (clip-overlay/bistro.ts), top left; the swatches with a shape (the dot, the ring) are
 *  drawn by drawSwatch, the others as beads or leaves. A key with no data swatch draws nothing. The spices step's five
 *  rows become a small pyramid by kind (the manifest's shares); a later key (the cabbage's) carries the short spice
 *  rows above it as one block. */
function drawBistroKey(g: Ctx, w: number, h: number, format: Format, key: StepKey, lang: Lang, rows: number, fill: (t: string) => string, bodyAlpha: number, pyr?: { manifest: unknown; landed: number; lead?: { key: StepKey; alpha: number } }) {
  void rows;
  const { u, b, at } = bistroKeyBox(w, h, format, key.scale);
  const items = [...(key.note ? [{ label: fill(key.note[lang]), color: '', kind: 'text' }] : []), ...(key.items ?? []).map((it) => ({ label: fill(it.label[lang]), color: it.color, shape: it.shape, ground: it.ground, ring: it.ring }))];
  const sub = fill(text(lang, 'clipDraw.dishShare'));
  const data = items.filter((it) => (it as { kind?: string }).kind !== 'text');
  const pyramid = pyr && isSpicesKey(key) ? bistroPyramid(data, pyr.manifest, lang, sub, pyr.landed) : null;
  const lead = pyr?.lead && !pyramid ? bistroShort(pyr.lead.key.items!.map((it) => ({ label: fill(it.label[lang]), color: it.color, ring: it.ring })), pyr.manifest, lang, pyr.lead.alpha) : null;
  drawBistroLegend(g, b, at, key.items?.length ? fill(key.title[lang]) : '', pyramid ? items.filter((it) => (it as { kind?: string }).kind === 'text') : items, bodyAlpha, h,
    (it, x, y, sz) => { if (!it.shape) return false; drawSwatch(g, it.shape as KeyShape, it.color, x, y, sz, u, it.ring ?? BISTRO_RING, it.ground); return true; }, pyramid, lead, format !== '16x9' && !pyramid ? 2 : 1);
}
/** Where the short spice block stands (its rectangle), measured on a context that only measures text: nothing is painted. */
export function bistroShortRect(g: Ctx, w: number, h: number, format: Format, spicesKey: StepKey, lang: Lang, manifest: unknown, fill: (t: string) => string = (t) => t, note?: string) {
  const state: Record<string | symbol, unknown> = {};
  const dry = new Proxy(state, {
    get: (t, k) => (k === 'measureText' ? (txt: string) => { g.font = String(t.font ?? g.font); return g.measureText(txt); } : k in t ? t[k] : () => undefined),
    set: (t, k, v) => { t[k] = v; return true; },
  }) as unknown as Ctx;
  return drawBistroShortBlock(dry, w, h, format, spicesKey, lang, manifest, 1, fill, note);
}
/** The short spice block alone (the steps after the spices that have no key of their own), top left. */
export function drawBistroShortBlock(g: Ctx, w: number, h: number, format: Format, spicesKey: StepKey, lang: Lang, manifest: unknown, alpha: number, fill: (t: string) => string = (t) => t, note?: string) {
  const lead = bistroShort(spicesKey.items!.map((it) => ({ label: fill(it.label[lang]), color: it.color, ring: it.ring })), manifest, lang, alpha);
  if (!lead || alpha <= 0) return null;
  const { b, at } = bistroKeyBox(w, h, format, spicesKey.scale);
  return drawBistroLegend(g, b, at, '', note ? [{ label: note, color: '', kind: 'text' }] : [], note ? 0 : 0, h, undefined, null, lead);
}

export function drawStepKey(g: Ctx, w: number, h: number, format: Format, key: StepKey, lang: Lang, c: CardColors, alpha: number, rows: number, fill: (t: string) => string = (t) => t, story?: { theme?: string } | null, pyr?: { manifest: unknown; landed: number; lead?: { key: StepKey; alpha: number } }, t?: number) {
  if (alpha <= 0 && !(pyr?.lead && pyr.lead.alpha > 0)) return;
  // a key of a note alone is a row of the spice block when one stands, else nothing
  if (isBistro(story) && !key.items?.length && key.note) { if (pyr?.lead) { g.save(); drawBistroKey(g, w, h, format, key, lang, rows, fill, alpha, pyr); g.restore(); } return; }
  if (isBistro(story) && key.items?.length && bistroLegendFits(key.items.map(() => ({})))) {
    g.save(); drawBistroKey(g, w, h, format, key, lang, rows, fill, alpha, pyr); g.restore();
    return;
  }
  if (key.items?.length) {
    g.save(); g.globalAlpha = alpha; drawItemsKey(g, w, h, format, key, lang, c, rows, fill, t); g.restore();
    return;
  }
  const { colors, low, high } = key;
  if (!colors?.length || !low || !high) return;
  const box = keyBox(w, h, format, rows);
  const { fs, pad, bh, u } = box;
  g.save();
  g.globalAlpha = alpha;
  // 
  // the title is wrapped to at most 0.6 of the frame and the box grows to hold it (leftwards and upwards: its right and bottom edges stay).
  g.font = `600 ${fs}px ${c.mono}`;
  const title = wrapWords((s) => g.measureText(s).width, fill(key.title[lang]).toUpperCase(), Math.max(box.bw, w * 0.6 - 2 * pad), 3);
  const bw = Math.max(box.bw, ...title.map((s) => g.measureText(s).width));
  const boxW = bw + 2 * pad, extra = (title.length - 1) * fs * 1.3, boxH = box.boxH + extra;
  const corner = cornerOf(key, format);
  const top = corner === 'top-right' || corner === 'top-left';
  const x = corner === 'top-left' ? w * (safeInsets(format).left ?? 0.05) : box.x - (boxW - box.boxW), y = top ? h * (safeInsets(format).top ?? 0.05) + 12 * u : box.y - extra;
  if (top && key.scale && key.scale !== 1) { g.translate(x, y); g.scale(key.scale, key.scale); g.translate(-x, -y); }
  g.fillStyle = c.panel; g.beginPath(); g.roundRect(x, y, boxW, boxH, 10 * u); g.fill();
  g.textBaseline = 'top'; g.fillStyle = c.secondary; g.textAlign = 'left';
  title.forEach((s, i) => g.fillText(s, x + pad, y + pad + i * fs * 1.3));
  const by = y + pad + title.length * fs * 1.3 + 6 * u;
  const grad = g.createLinearGradient(x + pad, 0, x + pad + bw, 0);
  colors.forEach((col, i) => grad.addColorStop(colors.length > 1 ? i / (colors.length - 1) : 0, col));
  g.fillStyle = grad; g.fillRect(x + pad, by, bw, bh);
  g.font = `500 ${fs}px ${c.ui}`; g.fillStyle = c.text;
  const ly = by + bh + 6 * u;
  g.fillText(fill(low[lang]), x + pad, ly);
  g.textAlign = 'right'; g.fillText(fill(high[lang]), x + pad + bw, ly);
  g.restore();
}

/** The key's corner on this format: `cornerFor[format]` when given (null = the template's place), else `corner`. */
export function cornerOf(key: StepKey, format: Format): 'top-left' | 'top-right' | undefined {
  const f = key.cornerFor;
  if (f && Object.prototype.hasOwnProperty.call(f, format)) return f[format] ?? undefined;
  return key.corner;
}
