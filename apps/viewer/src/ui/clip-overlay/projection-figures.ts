// Two small figure cards, every number from a manifest key, none typed. Each in its own card in a top corner, in the
// safe zone, never over the city.
// - `fx.areaSquares`: the city's true area against the web map's, as two squares whose AREAS are in proportion (a
//   comparison of areas, not of lengths, so not bars), the factor between them.
// - `fx.northDiagram`: the north diagram of a topographic sheet: true north (ink) and the Stereo 70 grid north (sienna)
//   from one point, the angle between them drawn exaggerated and said so ("not to scale"), as the sheets do.
// Both fade in and out over 0.35 s between `at` and `to` (s into the step). Pure of time: the same second, the same frame.
import type { Format } from '../../core/series-cards';
import { safeInsets } from '../../core/series-cards';
import { fillNumbers, statOf, type Manifest } from '@orizont3d/data/manifest';
import type { Lang } from '../../core/types';
import type { Ctx } from './step-at-time';

type T = Record<Lang, string>;
/** A manifest key as `layer.key`. */
type Key = string;
export interface AreaSquaresFx { enabled?: boolean; small: Key; big: Key; factor: Key; headline: T; dek: T; smallLabel: T; bigLabel: T; at?: number; to?: number;
  /** The city's own limit (a GeoJSON, read by./cluj-slide.ts) in place of the squares: the limit twice at one drawing
   *  scale, on the Earth (solid) and on the web map (dashed), the second enlarged by the square root of the factor so
   *  its drawn AREA is the factor times the first's. A small card on 4:5 and 9:16. */
  outline?: string }
/** The limit as rings of local metres (x east, y north), as ./cluj-slide.ts reads it. */
export type AreaOutline = { rings: [number, number][][] };
/** The card with the two outlines on 4:5 and 9:16: at most these shares of the frame (the template's small chart). */
export const SMALL_FIGURE = { w: 0.4, h: 0.35 } as const;
/** The larger figures on 4:5 and 9:16 (the Stereo 70 schema, the convergence field, the north diagram) take at most
 *  this share of the frame's width, their text 14 px or more at 1080. */
export const TALL_FIGURE_W = 0.6;
/** The two outlines on one baseline: the px of a metre for the first, the enlargement of the second (sqrt of the
 *  factor), each one's width and height, fit to `maxW` (both and the gap) and `maxH` (the larger one). */
export function outlinePair(o: AreaOutline, factor: number, maxW: number, maxH: number, gap: number) {
  const all = o.rings.flat(), x0 = Math.min(...all.map((p) => p[0])), x1 = Math.max(...all.map((p) => p[0])), y0 = Math.min(...all.map((p) => p[1])), y1 = Math.max(...all.map((p) => p[1]));
  const k = Math.sqrt(factor), W = x1 - x0, H = y1 - y0, s = Math.min((maxW - gap) / (W * (1 + k)), maxH / (H * k));
  return { s, k, x0, y0, w0: W * s, h0: H * s, w1: W * s * k, h1: H * s * k };
}
export interface NorthDiagramFx { enabled?: boolean; angle: Key; exaggerate?: number; trueLabel: T; gridLabel: T; note: T; at?: number; to?: number }
export interface FigureColors { ui: string; text: string; secondary: string; accent: string; panel?: string }

const PAPER = '#fbf6ea', INK = '#2b2420', INK2 = '#4a3f35', SIENNA = '#a0522d';
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
export const figureAlpha = (u: number, duration: number, at = 0.6, to?: number) => smooth((u - at) / 0.35) * smooth(((to ?? duration - 0.4) - u) / 0.35);

/** A manifest value as a number (null when the key is missing: nothing is drawn rather than a wrong figure). */
export function numberOf(manifest: Manifest | null, key: Key): number | null {
  // (a key may carry its print rounding, `-d1` or `-r5`; the value itself is the manifest's)
  const [layer, k] = key.replace(/-[dr]\d+$/, '').split('.');
  const v = statOf((manifest?.[layer] as { stats?: Record<string, unknown> } | undefined)?.stats, k);
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}
const fig = (manifest: Manifest | null, key: Key, lang: Lang) => fillNumbers(`{${key}}`, manifest, lang, null as never);

/** The two squares' sides for areas a (small) and b (big), the big one `side` px: areas in proportion. */
export const squareSides = (a: number, b: number, side: number): [number, number] => [side * Math.sqrt(a / b), side];

/** The card's box: top right, inside the safe zone, under `top` px (the chapter title's room) when given. */
function cardBox(w: number, h: number, format: Format, cw: number, ch: number, top?: number) {
  const s = safeInsets(format);
  return { x: w * (1 - s.right) - cw, y: Math.max(h * s.top, top ?? 0), w: cw, h: ch };
}
function panel(g: Ctx, x: number, y: number, cw: number, ch: number, unit: number) {
  g.fillStyle = PAPER; g.globalAlpha *= 0.96; g.fillRect(x, y, cw, ch); g.globalAlpha /= 0.96;
  g.strokeStyle = INK2; g.lineWidth = Math.max(1, unit); g.strokeRect(x + 0.5, y + 0.5, cw - 1, ch - 1);
}
/** Text cut to a width, by words, in at most `lines` lines. */
function wrap(g: Ctx, text: string, width: number, lines: number): string[] {
  const out: string[] = []; let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width <= width || !line) line = next; else { out.push(line); line = word; }
  }
  if (line) out.push(line);
  return out.slice(0, lines);
}

export function drawAreaSquares(g: Ctx, w: number, h: number, format: Format, fx: AreaSquaresFx, u: number, duration: number, manifest: Manifest | null, lang: Lang, colors: FigureColors, top?: number, outline?: AreaOutline | null) {
  const a = numberOf(manifest, fx.small), b = numberOf(manifest, fx.big);
  const alpha = figureAlpha(u, duration, fx.at, fx.to);
  if (a === null || b === null || !(b > 0) || alpha <= 0.002) return null;
  if (fx.outline) return outline?.rings.length ? drawAreaOutlines(g, w, h, format, fx, alpha, manifest, lang, colors, outline, top) : null; // the limit not read: nothing, not a stand-in
  const unit = Math.min(w, h) / 1080, tall = format !== '16x9';
  const cw = (tall ? 0.62 * w : 0.3 * w), pad = 16 * unit, side = (tall ? 0.2 : 0.11) * Math.min(w, h) * (tall ? 1.5 : 1.6);
  const hs = (tall ? 30 : 24) * unit, ds = (tall ? 19 : 15) * unit, ls = (tall ? 21 : 16) * unit;
  g.save(); g.globalAlpha = alpha;
  g.font = `600 ${hs}px ${colors.ui}`; const head = wrap(g, fillNumbers(fx.headline[lang], manifest, lang), cw - 2 * pad, 2);
  g.font = `400 ${ds}px ${colors.ui}`; const dek = wrap(g, fillNumbers(fx.dek[lang], manifest, lang), cw - 2 * pad, 2);
  const [s0, s1] = squareSides(a, b, side);
  const ch = pad + head.length * hs * 1.2 + 4 * unit + dek.length * ds * 1.3 + 12 * unit + s1 + 10 * unit + 2 * ls * 1.25 + pad;
  const box = cardBox(w, h, format, cw, ch, top);
  panel(g, box.x, box.y, cw, ch, unit);
  g.textBaseline = 'top'; g.textAlign = 'left';
  let y = box.y + pad;
  g.fillStyle = INK; g.font = `600 ${hs}px ${colors.ui}`; for (const l of head) { g.fillText(l, box.x + pad, y); y += hs * 1.2; }
  y += 4 * unit; g.fillStyle = INK2; g.font = `400 ${ds}px ${colors.ui}`; for (const l of dek) { g.fillText(l, box.x + pad, y); y += ds * 1.3; }
  y += 12 * unit;
  // the two squares on one baseline, the factor between them
  const gap = 0.16 * cw, total = s0 + gap + s1, x0 = box.x + (cw - total) / 2, base = y + s1;
  g.fillStyle = colors.accent; g.globalAlpha = alpha * 0.85; g.fillRect(x0, base - s0, s0, s0);
  g.globalAlpha = alpha; g.strokeStyle = INK; g.lineWidth = Math.max(1, 1.2 * unit); g.strokeRect(x0, base - s0, s0, s0);
  g.setLineDash([5 * unit, 4 * unit]); g.strokeStyle = INK2; g.strokeRect(x0 + s0 + gap, base - s1, s1, s1); g.setLineDash([]);
  g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${ls * 1.15}px ${colors.ui}`;
  g.fillText(`×${fig(manifest, fx.factor, lang)}`, x0 + s0 + gap / 2, base - s0 / 2);
  // under each square: its figure, then what it is
  g.textBaseline = 'top';
  const lab = (cx: number, key: Key, t: T) => { g.fillStyle = INK; g.font = `600 ${ls}px ${colors.ui}`; g.fillText(`${fig(manifest, key, lang)} km²`, cx, base + 10 * unit); g.fillStyle = INK2; g.font = `400 ${ls * 0.9}px ${colors.ui}`; g.fillText(t[lang], cx, base + 10 * unit + ls * 1.25); };
  lab(x0 + s0 / 2, fx.small, fx.smallLabel); lab(x0 + s0 + gap + s1 / 2, fx.big, fx.bigLabel);
  g.restore();
  return box;
}

/** The two outlines (fx.areaSquares with `outline`): the same words and figures as the squares' card. */
function drawAreaOutlines(g: Ctx, w: number, h: number, format: Format, fx: AreaSquaresFx, alpha: number, manifest: Manifest | null, lang: Lang, colors: FigureColors, outline: AreaOutline, top?: number) {
  const factor = numberOf(manifest, fx.factor);
  if (factor === null || !(factor > 0)) return null;
  const unit = Math.min(w, h) / 1080, tall = format !== '16x9';
  const cw = (tall ? SMALL_FIGURE.w : 0.3) * w, pad = 16 * unit, hs = 22 * unit, ds = 15 * unit, ls = 16 * unit, gap = 0.2 * cw;
  g.save(); g.globalAlpha = alpha;
  g.font = `600 ${hs}px ${colors.ui}`; const head = wrap(g, fillNumbers(fx.headline[lang], manifest, lang), cw - 2 * pad, 3);
  g.font = `400 ${ds}px ${colors.ui}`; const dek = wrap(g, fillNumbers(fx.dek[lang], manifest, lang), cw - 2 * pad, 3);
  const textH = pad + head.length * hs * 1.2 + 4 * unit + dek.length * ds * 1.3 + 12 * unit + 10 * unit + 2 * ls * 1.25 + pad;
  const P = outlinePair(outline, factor, cw - 2 * pad, Math.max(40 * unit, (tall ? SMALL_FIGURE.h * h : 0.5 * h) - textH), gap);
  const ch = textH + P.h1, box = cardBox(w, h, format, cw, ch, top);
  panel(g, box.x, box.y, cw, ch, unit);
  g.textBaseline = 'top'; g.textAlign = 'left';
  let y = box.y + pad;
  g.fillStyle = INK; g.font = `600 ${hs}px ${colors.ui}`; for (const l of head) { g.fillText(l, box.x + pad, y); y += hs * 1.2; }
  y += 4 * unit; g.fillStyle = INK2; g.font = `400 ${ds}px ${colors.ui}`; for (const l of dek) { g.fillText(l, box.x + pad, y); y += ds * 1.3; }
  y += 12 * unit;
  const total = P.w0 + gap + P.w1, xa = box.x + (cw - total) / 2, xb = xa + P.w0 + gap, base = y + P.h1;
  const trace = (x: number, k: number) => { g.beginPath(); for (const r of outline.rings) { r.forEach(([px, py], i) => { const X = x + (px - P.x0) * P.s * k, Y = base - (py - P.y0) * P.s * k; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }); g.closePath(); } };
  g.lineJoin = 'round';
  // on the Earth: solid, filled
  trace(xa, 1); g.fillStyle = colors.accent; g.globalAlpha = alpha * 0.85; g.fill('evenodd'); g.globalAlpha = alpha; g.strokeStyle = INK; g.lineWidth = Math.max(1, 1.2 * unit); g.stroke();
  // on the web map: the same limit, larger, dashed, a lighter shade
  trace(xb, P.k); g.fillStyle = colors.accent; g.globalAlpha = alpha * 0.22; g.fill('evenodd'); g.globalAlpha = alpha; g.setLineDash([5 * unit, 4 * unit]); g.strokeStyle = INK2; g.lineWidth = Math.max(1, 1.2 * unit); g.stroke(); g.setLineDash([]);
  g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${ls * 1.15}px ${colors.ui}`;
  g.fillText(`×${fig(manifest, fx.factor, lang)}`, xa + P.w0 + gap / 2, base - P.h0 / 2);
  g.textBaseline = 'top';
  const lab = (cx: number, key: Key, t: T) => { g.fillStyle = INK; g.font = `600 ${ls}px ${colors.ui}`; g.fillText(`${fig(manifest, key, lang)} km²`, cx, base + 10 * unit); g.fillStyle = INK2; g.font = `400 ${Math.max(14 * unit, ls * 0.9)}px ${colors.ui}`; g.fillText(t[lang], cx, base + 10 * unit + ls * 1.25); };
  lab(xa + P.w0 / 2, fx.small, fx.smallLabel); lab(xb + P.w1 / 2, fx.big, fx.bigLabel);
  g.restore();
  return box;
}

export function drawNorthDiagram(g: Ctx, w: number, h: number, format: Format, fx: NorthDiagramFx, u: number, duration: number, manifest: Manifest | null, lang: Lang, colors: FigureColors, top?: number) {
  const deg = numberOf(manifest, fx.angle);
  const alpha = figureAlpha(u, duration, fx.at, fx.to);
  if (deg === null || alpha <= 0.002) return null;
  const unit = Math.min(w, h) / 1080, tall = format !== '16x9';
  const len = (tall ? 150 : 120) * unit, ls = (tall ? 20 : 16) * unit, pad = 16 * unit;
  const cw = (tall ? 0.5 : 0.2) * w, ch = pad + 14 * unit + len + 12 * unit + 4 * ls * 1.35 + pad;
  const box = cardBox(w, h, format, cw, ch, top);
  g.save(); g.globalAlpha = alpha;
  panel(g, box.x, box.y, cw, ch, unit);
  const ox = box.x + cw / 2, oy = box.y + pad + 14 * unit + len;
  // + = grid north east of true north (pipeline/sources/grid_stereo70.py); drawn exaggerated, and said so
  const a = (deg * (fx.exaggerate ?? 8) * Math.PI) / 180;
  const arrow = (ang: number, color: string, dash: boolean) => {
    const tx = ox + Math.sin(ang) * len, ty = oy - Math.cos(ang) * len, hx = Math.sin(ang), hy = -Math.cos(ang), k = 10 * unit;
    g.strokeStyle = color; g.fillStyle = color; g.lineWidth = Math.max(1, 1.6 * unit); g.setLineDash(dash ? [6 * unit, 4 * unit] : []);
    g.beginPath(); g.moveTo(ox, oy); g.lineTo(tx, ty); g.stroke(); g.setLineDash([]);
    g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx - hx * k * 1.6 + hy * k * 0.6, ty - hy * k * 1.6 - hx * k * 0.6); g.lineTo(tx - hx * k * 1.6 - hy * k * 0.6, ty - hy * k * 1.6 + hx * k * 0.6); g.closePath(); g.fill();
  };
  arrow(0, INK, false);
  arrow(a, SIENNA, true);
  g.strokeStyle = INK2; g.lineWidth = Math.max(1, unit); g.beginPath(); g.arc(ox, oy, len * 0.55, -Math.PI / 2, -Math.PI / 2 + a, a < 0); g.stroke();
  // the key under the diagram: the two norths, the angle (from its key), "not to scale"
  g.textBaseline = 'top'; g.textAlign = 'left';
  let y = oy + 12 * unit;
  const row = (color: string, dash: boolean, text: string) => {
    g.strokeStyle = color; g.lineWidth = Math.max(1, 1.6 * unit); g.setLineDash(dash ? [6 * unit, 4 * unit] : []);
    g.beginPath(); g.moveTo(box.x + pad, y + ls * 0.55); g.lineTo(box.x + pad + 26 * unit, y + ls * 0.55); g.stroke(); g.setLineDash([]);
    g.fillStyle = color; g.font = `600 ${ls}px ${colors.ui}`; g.fillText(text, box.x + pad + 34 * unit, y); y += ls * 1.35;
  };
  row(INK, false, fx.trueLabel[lang]);
  row(SIENNA, true, fx.gridLabel[lang]);
  g.fillStyle = INK; g.font = `600 ${ls}px ${colors.ui}`; g.fillText(`${fig(manifest, fx.angle.replace(/convergence_deg$/, 'convergence_abs_deg'), lang)}°`, box.x + pad, y); y += ls * 1.35;
  g.fillStyle = INK2; g.font = `italic 400 ${ls * 0.9}px ${colors.ui}`; g.fillText(fx.note[lang], box.x + pad, y);
  g.restore();
  return box;
}
