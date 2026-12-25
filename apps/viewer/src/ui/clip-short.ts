// The clip's short text (core/short-lines.ts) on the frame: one line, small and low, centred above the source band, on
// the cards' glass; and the small cartouche of one mapped feature's own attributes (a step's `featureCard`), standing
// above the frame's centre where the camera has put it, a thin leader down to it. The same drawing for the export and
// the Play preview; loaded with them, never by the entry.
import { drawMotionLines } from './motion-text-draw';
import { focusFilter } from './text-focus';
import { safeInsets, type Format } from '../core/series-cards';
import type { Lang } from '../core/types';
import { blurUnder, type CardColors } from './draw-cards';
import { drawMarked, measureMarked, wrapMarked } from './marked-text';
import { hasMarks } from '@orizont3d/data/text-marks';
import { BISTRO_BODY, BISTRO_CAPS, BISTRO_CARD, drawBistroCue } from './clip-overlay/bistro';
import { TASTE_INK } from '../core/taste-palette';
import { brandBox, compassBox, isSheet, isTop, minPx, sourceRow, TOP_TYPE, unitOf, wrapText, type Measure, type Rect, type Room } from './clip-layout';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** The clip's own scale of the short line (`clip.lineScale`, 1 by default), set by drawClipLine per frame. */
let lineScale = 1, lineScaleTall = 1;
/** 17:45: a second scale for 4:5 and 9:16 (`clip.lineScaleTall`), the 16:9 one unchanged. */
export const setLineScale = (k: number | undefined, kt?: number) => { lineScale = k && k > 0 ? k : 1; lineScaleTall = kt && kt > 0 ? kt : lineScale; };
/** A factor per format on top of `clip.lineScale` (`clip.lineScaleFor`, e.g. { '4x5': 0.8 }). */
export const lineScaleOf = (cc: { lineScale?: number; lineScaleFor?: Partial<Record<Format, number>> } | undefined, format: Format): number | undefined => {
  const per = cc?.lineScaleFor?.[format];
  return per && per > 0 ? (cc?.lineScale && cc.lineScale > 0 ? cc.lineScale : 1) * per : cc?.lineScale;
};

/** The y (px) the line's box hangs from on this frame, in place of its foot above the source row; null (the default,
 *  every other step): at the foot. Set and cleared by the frame. */
let lineTop: number | null = null;
/** The line keeps 8 px clear of the brand mark in 4:5 and 9:16. Set per clip by draw-clip-frame.ts. */
let brandClear = false;
export const setBrandClear = (on: boolean) => { brandClear = on; };
export const setLineTop = (y: number | null) => { lineTop = y !== null && Number.isFinite(y) ? y : null; };

/** The line's text size and the widest it may run (px), by format: 2.6 % of a 16:9 frame's height, 4.2 % of the 1:1's
 *  width, in 9:16 and 4:5 the top card's title size (TOP_TYPE) times PHONE_LINE (1.18, at least 40 px at 1080 wide), never under the clip's 14 px at
 *  1080p. */
export const PHONE_LINE = 1.18;
export function lineFont(w: number, h: number, format: Format) {
  const s = safeInsets(format);
  // A story's `clip.lineScale`
  const k = format === '16x9' ? lineScale : lineScaleTall, size = Math.max(minPx(w, h), k * (format === '16x9' ? 0.026 * h : (isTop(format) ? TOP_TYPE.title * PHONE_LINE : 0.042) * w));
  const max = format === '16x9' ? (k < 1 ? 0.7 : 0.62) * w : w * (1 - s.left - s.right) - (k < 1 ? 0.8 : 1.6) * size;
  return { size, max };
}

/** Where the line's block ends (its lower edge, px): above the source band at the foot of the safe area (`rows`: the
 *  rows the clip's source line takes, ui/clip-source.ts). */
export function lineBottom(w: number, h: number, format: Format, rows = 1) {
  return sourceRow(w, h, format, false, rows).above + 0.4 * unitOf(h, format);
}

/** What the other cards and the chart keep to while the clip speaks in short lines: the frame's left edge, and above
 *  the line's place (a two-line line at most). */
export function shortRoom(w: number, h: number, format: Format, rows = 1): Room {
  const s = safeInsets(format), { size } = lineFont(w, h, format);
  return { left: s.left * w, bottom: lineBottom(w, h, format, rows) - 2 * size * 1.3 - 1.6 * size - 1.6 * unitOf(h, format), sheet: isSheet(format) };
}

/** Where a legend at the bottom left stands its foot. 16:9: on the source row (the line
 *  keeps right of it, `leftClear`); 4:5 and 9:16, where the line spans the frame: above a line of up to three rows. */
export function legendFoot(w: number, h: number, format: Format, captions = false, rows = 1) {
  const src = sourceRow(w, h, format, captions, rows).above;
  if (format === '16x9') return src;
  return Math.min(src, shortRoom(w, h, format, rows).bottom - 1.3 * lineFont(w, h, format).size);
}

/** The line set on the frame: its rows, its box, its size. Centred low, just above the source row; in 9:16 and 4:5
 *  centred between the safe area's sides (the platform's buttons on the right). */
/** `leftClear` (the legend bottom left covered the line): in 16:9 the line keeps right of
 *  this x (px; a legend's right edge), set in the room between it and the safe area's right, wrapped narrower. */
export function shortLineLayout(w: number, h: number, format: Format, text: string, ui: string, measure: Measure, rows = 1, leftClear = 0) {
  const lf = lineFont(w, h, format), size = lf.size;
  const room = !isTop(format) && leftClear > 0 ? w * (1 - safeInsets(format).right) - leftClear - size : Infinity;
  let max = Math.min(lf.max, room - 1.6 * size);
  // The box keeps clear of the north indicator's slot at the bottom right (clip-layout.ts compassBox): narrowed
  // by the overlap on both sides (it is centred) until it does; the same for the whole step, whether the indicator shows
  const cb = compassBox(w, h, format, sourceRow(w, h, format, false, rows).above);
  // In 4:5 and 9:16 the box also keeps 8 px (at 1080) clear of the brand mark at the bottom right (clip-layout.ts
  // brandBox), the same way: narrowed until it does.
  const bb = format === '16x9' || !brandClear ? null : brandBox(w, h, format, false, rows), bgap = 8 * (h / 1080);
  for (let k = 0; k < 8; k++) {
    const a = setLine(w, h, format, text, ui, measure, rows, size, max, room, leftClear);
    const overC = a.r.y >= cb.y + cb.h || a.r.y + a.r.h <= cb.y ? 0 : a.r.x + a.r.w - (cb.x - cb.gap);
    const overB = !bb || a.r.y >= bb.y + bb.h + bgap || a.r.y + a.r.h + bgap <= bb.y ? 0 : a.r.x + a.r.w - (bb.x - bgap);
    const over = Math.max(overC, overB);
    if (over <= 0) return a;
    max -= 2 * over + 1;
  }
  return setLine(w, h, format, text, ui, measure, rows, size, max, room, leftClear);
}

function setLine(w: number, h: number, format: Format, text: string, ui: string, measure: Measure, rows: number, size: number, max: number, room: number, leftClear: number) {
  const font = `500 ${size}px ${ui}`;
  const lines = hasMarks(text) ? wrapMarked(text, font, max, measure) : wrapText(text, font, max, measure);
  const lh = size * 1.3, padX = size * 0.8, padY = size * 0.45;
  const bw = Math.min(w, Math.max(...lines.map((l) => measureMarked(l, font, measure))) + 2 * padX), bh = lines.length * lh + 2 * padY;
  const s = safeInsets(format), L = isTop(format) ? s.left * w : Number.isFinite(room) ? leftClear + size : 0, R = isTop(format) || Number.isFinite(room) ? w - s.right * w : w;
  const r: Rect = { x: Number.isFinite(room) ? Math.max(L + (R - L - bw) / 2, Math.min((w - bw) / 2, R - bw)) : L + (R - L - bw) / 2, y: lineTop !== null ? lineTop : lineBottom(w, h, format, rows) - bh, w: bw, h: bh };
  return { r, lines, font, size, lh, padX, padY, top: false };
}

/** The line at `alpha`; `blur` the map behind its glass (the export). */
/** `soft`, the line's own blur in px while it comes into focus (ui/text-focus.ts lineFocus); 0 = sharp. */
/** 17:50: the cue box drawn on this frame (null: none yet). */
let cueRect: Rect | null = null;
export const clearCueRect = () => { cueRect = null; };
export const cueRectNow = () => cueRect;
/** A square plaque of paper with a ruled edge (a thin rule, a hair inside it), as the cartouches of the printed maps. */
function plaque(g: Ctx, x: number, y: number, w: number, h: number, fill: string, ink: string, size: number) {
  const u = Math.max(1, size / 22);
  g.fillStyle = fill; g.fillRect(x, y, w, h); g.strokeStyle = ink; g.lineWidth = 1.4 * u; g.strokeRect(x, y, w, h); g.lineWidth = 0.7 * u; g.strokeRect(x + 3.5 * u, y + 3.5 * u, w - 7 * u, h - 7 * u);
}

/** How long the line on screen has been up (seconds), set by the caller: marks that come with the line (the sheet's underline) wait for it. */
let lineAge = 9;
export const setLineAge = (a: number) => { lineAge = a; };

export function drawShortLine(g: Ctx, w: number, h: number, format: Format, text: string, c: CardColors, alpha: number, blur = false, rows = 1, soft = 0, eyebrow?: string, leftClear = 0, bistro = false) {
  if (alpha <= 0 || !text) return;
  // The cue as a menu card in EB Garamond (clip-overlay/bistro.ts); the layout is measured in that face
  if (bistro) c = { ...c, ui: BISTRO_BODY, mono: BISTRO_CAPS };
  const measure = (t: string, f: string) => { g.font = f; return g.measureText(t).width; };
  const { r, lines, font, size, lh, padX, padY, top } = shortLineLayout(w, h, format, text, c.ui, measure, rows, leftClear);
  cueRect = r;
  if (blur) blurUnder(g, r, size * 0.6, size * 0.5);
  g.save();
  if (soft > 0.05 && 'filter' in g) g.filter = focusFilter(soft);
  g.globalAlpha = Math.min(1, alpha);
  const paintText = (dy: number) => { g.textAlign = top ? 'left' : 'center'; g.textBaseline = 'top'; g.font = font; g.fillStyle = bistro ? TASTE_INK : c.text;
    lines.forEach((l, i) => drawMarked(g, l, top ? r.x + padX : r.x + r.w / 2, r.y + dy + padY + i * lh + (lh - size) / 2, top ? 'left' : 'center', font, bistro ? BISTRO_CARD : c.panel, c.warm)); };
  if (bistro) { const k = drawBistroCue(g, r, size, eyebrow, 1, paintText, minPx(w, h)); cueRect = k; g.restore(); return; }
  if (c.sheet) plaque(g, r.x, r.y, r.w, r.h, c.panel, c.text, size);
  else { g.fillStyle = c.panel; g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, size * 0.5); g.fill(); }
  g.textAlign = top ? 'left' : 'center'; g.textBaseline = 'top'; g.font = font; g.fillStyle = c.text;
  // fx.motion.text (ui/motion-text-draw.ts): the line entering unit by unit; at rest it is drawn as always (paintText)
  const lineAt = (i: number): [number, number] => [top ? r.x + padX : r.x + r.w / 2, r.y + padY + i * lh + (lh - size) / 2];
  if (!drawMotionLines(g, lines, lineAt, top ? 'left' : 'center', font, c.panel, c.warm)) paintText(0);
  // On the sheet, the figure of the delegates is underlined by hand, a ruled wave a nib might leave
  if (c.sheet) lines.forEach((l, i) => {
    const m = /1[\u00a0 ,]228/.exec(l); if (!m) return;
    g.font = font; const x0 = (top ? r.x + padX : r.x + r.w / 2 - g.measureText(l).width / 2) + g.measureText(l.slice(0, m.index)).width, x1 = x0 + g.measureText(m[0]).width, y = r.y + padY + i * lh + (lh - size) / 2 + size * 1.12, u = Math.max(1, size / 22);
    const up = Math.min(1, Math.max(0, (lineAge - 0.8) / 0.9));   // The underline comes after its words, drawn from left to right
    if (up <= 0) return;
    g.save(); g.strokeStyle = c.text; g.lineCap = 'round'; g.lineWidth = 1.7 * u; g.beginPath();
    for (let k = 0; k <= 24 * up; k++) { const t = k / 24, x = x0 + (x1 - x0) * t, yy = y + Math.sin(t * Math.PI * 3.2) * 1.4 * u + t * 1.2 * u; if (k) g.lineTo(x, yy); else g.moveTo(x, yy); }
    g.stroke(); g.restore();
  });
  if (eyebrow) {
    // A small mono tag over the line's box, its left edge on the box's.
    const e = eyebrowBox(r, size, eyebrow, c.mono, measure);
    // A label wider than the room to the right of the box's left edge (a chapter's question) stays in the safe area
    { const s = safeInsets(format); e.x = Math.max(Math.min(e.x, w * s.left), Math.min(e.x, w * (1 - s.right) - e.w)); }
    if (c.sheet) plaque(g, e.x, e.y, e.w, e.h, c.panel, c.text, e.size * 0.7); else { g.fillStyle = c.panel; g.beginPath(); g.roundRect(e.x, e.y, e.w, e.h, e.size * 0.4); g.fill(); }
    g.textAlign = 'left'; g.font = e.font; g.fillStyle = c.text; g.fillText(eyebrow, e.x + e.pad, e.y + e.pad);
  }
  g.restore();
}

/** The eyebrow's box over the short line's box `r` (the line's font size `size`): 0.62 of the size, at least 14 px. */
export function eyebrowBox(r: Rect, size: number, text: string, mono: string, measure: Measure) {
  const es = Math.max(14, size * 0.62), pad = es * 0.35, font = `500 ${es}px ${mono}`;
  const ew = measure(text, font) + 2 * pad, eh = es + 2 * pad;
  return { x: r.x, y: r.y - eh - size * 0.2, w: ew, h: eh, size: es, pad, font };
}

/** A mapped tree's attributes as the data has them (modules/copaci: id, species, common, dbh): what is not recorded
 *  says so ("Species: unknown"), nothing is guessed. */
export function featureLines(props: Record<string, unknown>, lang: Lang): { head: string; tag: string; rows: string[] } {
  const id = String(props.id ?? '');
  const m = /^([nwr])\/(\d+)$/.exec(id);
  const kind = { n: { en: 'node', ro: 'nodul' }, w: { en: 'way', ro: 'calea' }, r: { en: 'relation', ro: 'relația' } }[(m?.[1] ?? 'n') as 'n' | 'w' | 'r'][lang];
  const species = typeof props.species === 'string' && props.species.trim() ? props.species.trim() : null;
  const common = typeof props.common === 'string' && props.common.trim() ? props.common.trim() : null;
  const dbh = typeof props.dbh === 'number' && props.dbh > 0 ? props.dbh : null;
  const T = lang === 'ro'
    ? { species: 'Specia', unknownF: 'necunoscută', trunk: 'Trunchiul', unknownM: 'necunoscut' }
    : { species: 'Species', unknownF: 'unknown', trunk: 'Trunk', unknownM: 'unknown' };
  return {
    head: `OpenStreetMap · ${kind} ${m?.[2] ?? id}`,
    tag: 'natural = tree',
    rows: [
      `${T.species}: ${species ? (common ? `${species} (${common})` : species) : T.unknownF}`,
      `${T.trunk}: ${dbh ? `${dbh} cm` : T.unknownM}`,
    ],
  };
}

/** The cartouche above the frame's centre (the feature the camera stands on), at `alpha`. */
export function drawFeatureCard(g: Ctx, w: number, h: number, format: Format, card: ReturnType<typeof featureLines>, c: CardColors, alpha: number, blur = false) {
  if (alpha <= 0) return;
  const s = safeInsets(format), u = unitOf(h, format);
  const size = Math.max(minPx(w, h), format === '16x9' ? 0.019 * h : 0.032 * w), small = Math.max(minPx(w, h), size * 0.8);
  const fHead = `500 ${small}px ${c.mono}`, fTag = `400 ${small}px ${c.mono}`, fRow = `500 ${size}px ${c.ui}`;
  const width = (t: string, f: string) => { g.font = f; return g.measureText(t).width; };
  const pad = size * 0.8, lh = size * 1.35;
  const inner = Math.max(width(card.head, fHead), width(card.tag, fTag), ...card.rows.map((r) => width(r, fRow)));
  const bw = Math.min(w * (1 - s.left - s.right), inner + 2 * pad), bh = 2 * pad + small * 1.4 * 2 + 0.4 * size + card.rows.length * lh;
  // Above the centre, a leader's length up; kept inside the safe area.
  const cx = w / 2, cy = h / 2, lead = 6 * u;
  const x = Math.min(w * (1 - s.right) - bw, Math.max(s.left * w, cx - bw / 2)), y = Math.max(s.top * h, cy - lead - bh);
  if (blur) blurUnder(g, { x, y, w: bw, h: bh }, size * 0.6, size * 0.4);
  g.save();
  g.globalAlpha = Math.min(1, alpha);
  g.strokeStyle = c.accent; g.lineWidth = Math.max(1, size * 0.08);
  g.beginPath(); g.moveTo(cx, y + bh); g.lineTo(cx, cy - 1.2 * u); g.stroke();
  g.fillStyle = c.panel; g.beginPath(); g.roundRect(x, y, bw, bh, size * 0.4); g.fill();
  g.strokeStyle = c.border; g.lineWidth = Math.max(1, size * 0.06); g.beginPath(); g.roundRect(x, y, bw, bh, size * 0.4); g.stroke();
  g.textBaseline = 'top';
  let ty = y + pad;
  g.font = fHead; g.fillStyle = c.accent; g.fillText(card.head, x + pad, ty, bw - 2 * pad); ty += small * 1.4;
  g.font = fTag; g.fillStyle = c.secondary; g.fillText(card.tag, x + pad, ty, bw - 2 * pad); ty += small * 1.4 + 0.4 * size;
  g.font = fRow; g.fillStyle = c.text;
  for (const r of card.rows) { g.fillText(r, x + pad, ty + (lh - size) / 2, bw - 2 * pad); ty += lh; }
  g.restore();
}
