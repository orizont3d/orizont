// The clip's own pieces of the style, all opt-in from the story's THEME (`civic-gust`), so no other day changes:
//  - the face: Fraunces (bundled, index.css) on the title card, the cover and the chapter labels, an exception to the
//  - the ornament: a basil leaf drawn as ONE continuous line (core/basil.ts) in the map's ink, at 56 px at 1080p, on the
//    title card, the cover and the cartouche;
//  - the cartouche: zone / subject / date / source from the story (core/story-cartouche.ts), a 1 px rule, square corners,
//    chart, the step key and the photo would make a fourth;
//  - the charts: the highlighted bar in the accent #6E1E3F, the others in a neutral gray outlined in the ink.
// Deterministic: no clock, no randomness.
import { BISTRO_THEME, isBistro } from '../../core/bistro-style';
import { BASIL_BOX, BASIL_CLIP_PX, BASIL_PATH, BASIL_STROKE } from '../../core/basil';
import type { Series } from '@orizont3d/data/manifest';
import { cartoucheRows, CARTOUCHE_LABELS, type CartoucheKey, type StoryCartoucheSpec } from '../../core/story-cartouche';
import { safeInsets, type Format } from '../../core/series-cards';
import { TASTE_ACCENT, TASTE_HEIGHT_SWATCH, TASTE_INK } from '../../core/taste-palette';
import type { Lang } from '../../core/types';
import type { Manifest } from '@orizont3d/data/manifest';
import type { CardColors } from '../draw-cards';
import { minPx } from '../clip-layout';
import type { HistoryRow, HistoryCard } from '../../core/story-card-types';
export type { HistoryRow, HistoryCard };

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export { BISTRO_THEME, isBistro };
/** The title face: Fraunces 600 (bundled), then a serif that ships everywhere. */
export const BISTRO_FACE = `'Fraunces', Georgia, 'Times New Roman', serif`;
/** The body of the menu-style cards (the cue, the legends' rows and notes, the history's label and ingredients, the
 * source line): EB Garamond (OFL, bundled, regular and italic, with ő ű ă ș ț); Fraunces stays for the headings. */
export const BISTRO_BODY = `'EB Garamond', Georgia, 'Times New Roman', serif`;
export const BISTRO_CAPS = `'Cormorant Garamond', 'Fraunces', Georgia, serif`;
/** The Atlas page's card and its second, finer rule. */
export const BISTRO_CARD = '#FBF6EA', BISTRO_RULE = '#D9CDB6', BISTRO_SOFT = '#6B635A';
/** The most text zones a frame carries (the video kit). */
export const MAX_TEXT_ZONES = 3;

/** The clip's colors for a story on the style: the title face and the ornament's ink added (the page's own otherwise). */
export function bistroColors(c: CardColors, story: { theme?: string } | null | undefined): CardColors {
  return isBistro(story) ? { ...c, display: BISTRO_FACE, ornament: { ink: TASTE_INK } } : c;
}
/** The colors a chapter label is drawn with: its face the title face (the eyebrow takes `mono`, the chapter title `ui`). */
export function chapterColors(c: CardColors, story: { theme?: string } | null | undefined, slot: 'mono' | 'ui'): CardColors {
  return isBistro(story) ? { ...c, [slot]: BISTRO_FACE } : c;
}

/** Loads the face for the canvas BEFORE anything is drawn (the canvas never waits for a font it has not been told to load; a
 *  @font-face is fetched on first use in the DOM): both subsets, Romanian letters included. Resolves with nothing to do on
 *  other days, or where there is no document (tests). */
export async function ensureBistroFonts(story: { theme?: string } | null | undefined): Promise<void> {
  if (!isBistro(story) || typeof document === 'undefined' || !document.fonts?.load) return;
  try { await Promise.all([document.fonts.load('600 24px Fraunces', 'Aa0'), document.fonts.load('600 24px Fraunces', 'ĂÂÎȘȚăâîșț·'), document.fonts.load("600 24px 'Cormorant Garamond'", 'ZONA'), document.fonts.load("600 24px 'Cormorant Garamond'", 'ĂÂÎȘȚ'), document.fonts.load('500 24px \'EB Garamond\'', 'Aa0őűăâîșț'), document.fonts.load('italic 500 24px \'EB Garamond\'', 'Aa0őűăâîșț')]); } catch { /* the serif fallback draws */ }
}

// ---- the ornament -------------------------------------------------------------------------------------------------------

let leaf: Path2D | null = null;
/** The basil leaf at (x, y), `size` px square, one stroke of `ink`, no fill (the same path as the Story's SVG). */
export function drawBasil(g: Ctx, x: number, y: number, size: number, ink: string = TASTE_INK, alpha = 1) {
  if (alpha <= 0 || size <= 0 || typeof Path2D === 'undefined') return;
  leaf ??= new Path2D(BASIL_PATH);
  const k = size / BASIL_BOX;
  g.save(); g.globalAlpha *= Math.min(1, alpha); g.translate(x, y); g.scale(k, k);
  g.strokeStyle = ink; g.lineWidth = BASIL_STROKE; g.lineCap = 'round'; g.lineJoin = 'round';
  g.stroke(leaf);
  g.restore();
}
/** The ornament's size on a w x h frame: 56 px at 1080p, with the frame's short side. */
export const basilSize = (w: number, h: number) => (BASIL_CLIP_PX * Math.min(w, h)) / 1080;

// ---- the text zones ---------------------------------------------------------------------------------------------------

/** How much of each text zone shows on a frame (0..1): the clip's title card, the step's cue (or card), the chart card, the
 *  step key (the legend panel) and the step's photo card. */
export interface ZoneAlphas { title: number; cue: number; chart: number; key: number; photo: number }
/** How many text zones show (the count of those past a hair of alpha). */
export const zoneCount = (z: ZoneAlphas) => (Object.values(z) as number[]).filter((a) => a > 0.02).length;
/** The cartouche's alpha: 1 while the other zones leave room for it in the three (their alphas summed under two), 0 where it
 *  would be the fourth, linear between so it fades with the zone that takes its place. The photo card (the same corner) and, in
 *  the tall formats, the title, the chart and the key (the same top band) put it out. Stateless: a frame is the same in Play and
 *  in the export, whatever frame came before. */
export function cartoucheAlpha(z: ZoneAlphas, format: Format): number {
  const others = z.title + z.cue + z.chart + z.key + z.photo;
  let a = Math.min(1, Math.max(0, MAX_TEXT_ZONES - others));
  a *= 1 - Math.min(1, Math.max(0, z.photo));
  if (format !== '16x9') a *= 1 - Math.min(1, Math.max(z.title, z.chart, z.key));
  return a;
}

// ---- the cartouche ------------------------------------------------------------------------------------------------------

export interface CartoucheLayout {
  x: number; y: number; w: number; h: number; pad: number; size: number; labelSize: number; rule: number;
  rows: { key: CartoucheKey; label: string; labelY: number; lines: string[]; y: number }[];
  ornament: { x: number; y: number; size: number };
}
type Measure = (text: string, font: string) => number;

const wrap = (text: string, font: string, max: number, measure: Measure): string[] => {
  const out: string[] = []; let cur = '';
  for (const word of text.split(' ')) { const next = cur ? `${cur} ${word}` : word; if (cur && measure(next, font) > max) { out.push(cur); cur = word; } else cur = next; }
  if (cur) out.push(cur);
  return out;
};

/** Where the cartouche stands and how its rows wrap. 16:9: at the top right of the safe area under `top` (the north rose's
 *  foot), 0.27 of the width; the tall formats: centered at the top of the safe area, 0.62 of the width. Text 17 px at 1080p
 *  (never under the clip's least size), labels a size smaller; the ornament in the top right corner, the first rows narrower
 *  beside it. Pure, with the width measure given. */
export function cartoucheLayout(w: number, h: number, format: Format, rows: { key: CartoucheKey; value: string }[], lang: Lang, ui: string, measure: Measure, top?: number): CartoucheLayout {
  const s = safeInsets(format), u = Math.min(w, h) / 1080;
  const size = Math.max(minPx(w, h), 17 * u), labelSize = Math.max(minPx(w, h), 13 * u), pad = 0.9 * size, orn = Math.max(basilSize(w, h), 0);
  const bw = Math.round(format === '16x9' ? 0.27 * w : 0.62 * w), inner = bw - 2 * pad;
  void ui; const vfont = `500 ${size}px ${BISTRO_FACE}`, lh = size * 1.3, gap = size * 0.55;
  const y0 = top ?? s.top * h;
  let y = y0 + pad;
  const laid = rows.map((r) => {
    // beside the ornament (its height and a gap from the box's top) the lines have its width less
    const labelY = y, valueTop = y + labelSize * 1.35;
    const narrow = valueTop - y0 < pad + orn + gap * 0.5;
    const lines = wrap(r.value, vfont, inner - (narrow ? orn + gap : 0), measure);
    const out = { key: r.key, label: CARTOUCHE_LABELS[lang][r.key], labelY, lines, y: valueTop };
    y = valueTop + lines.length * lh + gap;
    return out;
  });
  const h2 = y - gap + pad - y0;
  const x = format === '16x9' ? w * (1 - s.right) - bw : (w - bw) / 2;
  return { x, y: y0, w: bw, h: h2, pad, size, labelSize, rule: Math.max(1, u), rows: laid, ornament: { x: x + bw - pad - orn, y: y0 + pad * 0.8, size: orn } };
}

/** The cartouche on the frame: the page's color, a 1 px rule in the ink, square corners, the rows (the label small and muted
 *  over the value), the basil leaf in the corner. `alpha` 0 draws nothing. */
export function drawClipCartouche(g: Ctx, w: number, h: number, format: Format, spec: StoryCartoucheSpec, manifest: Manifest | null, lang: Lang, c: CardColors, alpha: number, top?: number) {
  if (alpha <= 0.002) return null;
  const measure: Measure = (t, f) => { g.font = f; return g.measureText(t).width; };
  const rows = cartoucheRows(spec, manifest, lang), L = cartoucheLayout(w, h, format, rows, lang, c.ui, measure, top);
  g.save(); g.globalAlpha *= Math.min(1, alpha);
  // the Atlas page's card: opaque, a double rule (the ink's, then a finer one in the rule color inside it), square corners
  g.fillStyle = BISTRO_CARD; g.fillRect(L.x, L.y, L.w, L.h);
  g.strokeStyle = TASTE_INK; g.lineWidth = L.rule; g.strokeRect(L.x + L.rule / 2, L.y + L.rule / 2, L.w - L.rule, L.h - L.rule);
  { const in2 = L.rule * 4, fine = Math.max(0.5, L.rule / 2); g.strokeStyle = BISTRO_RULE; g.lineWidth = fine; g.strokeRect(L.x + in2, L.y + in2, L.w - 2 * in2, L.h - 2 * in2); }
  g.textAlign = 'left'; g.textBaseline = 'top';
  const lh = L.size * 1.3;
  for (const r of L.rows) {
    // labels: spaced small capitals (Cormorant Garamond); the zone's value in the title face, the others in the kit's face
    g.font = `600 ${L.labelSize * 1.12}px ${BISTRO_CAPS}`; g.fillStyle = BISTRO_SOFT; (g as { letterSpacing?: string }).letterSpacing = `${(L.labelSize * 0.12).toFixed(2)}px`; g.fillText(r.label.toUpperCase(), L.x + L.pad, r.labelY); (g as { letterSpacing?: string }).letterSpacing = '0px';
    void c; g.font = `600 ${L.size}px ${BISTRO_FACE}`; g.fillStyle = TASTE_INK;
    r.lines.forEach((t, i) => g.fillText(t, L.x + L.pad, r.y + i * lh));
  }
  if (spec.ornament === 'basil') drawBasil(g, L.ornament.x, L.ornament.y, L.ornament.size, TASTE_INK);
  g.restore();
  return { x: L.x, y: L.y, w: L.w, h: L.h };
}



const setSpacing = (g: Ctx, px: number) => { (g as { letterSpacing?: string }).letterSpacing = `${px.toFixed(2)}px`; };
/** The Atlas page's double rule on a rect: the ink 1 px, then a hairline in the rule color inside it; `r` > 0 rounds both. */
function doubleRule(g: Ctx, x: number, y: number, w: number, h: number, rule: number, r = 0) {
  const path = (ix: number, iy: number, iw: number, ih: number, rr: number) => { g.beginPath(); if (rr > 0 && typeof g.roundRect === 'function') g.roundRect(ix, iy, iw, ih, rr); else g.rect(ix, iy, iw, ih); };
  g.fillStyle = BISTRO_CARD; path(x, y, w, h, r); g.fill();
  g.strokeStyle = TASTE_INK; g.lineWidth = rule; path(x + rule / 2, y + rule / 2, w - rule, h - rule, Math.max(0, r - rule / 2)); g.stroke();
  const in2 = rule * 4, fine = Math.max(0.5, rule / 2);
  g.strokeStyle = BISTRO_RULE; g.lineWidth = fine; path(x + in2, y + in2, w - 2 * in2, h - 2 * in2, Math.max(0, r - in2)); g.stroke();
}
/** A heading set INTO a horizontal rule at (cx, y): the card's color breaks the rules behind it, a short ink rule each side
 *  ("-- THE CABBAGE --", never a dash character). Returns nothing; `room` is the width the chip may take. */
function headingOnRule(g: Ctx, cx: number, y: number, text: string, size: number, room: number, color = TASTE_ACCENT) {
  const caps = text.toUpperCase();
  g.save(); g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = `600 ${size}px ${BISTRO_CAPS}`;
  let sp = size * 0.14; setSpacing(g, sp);
  let tw = g.measureText(caps).width;
  if (tw > room - size) { sp = 0; setSpacing(g, 0); tw = g.measureText(caps).width; }
  const gap = size * 0.5, len = Math.max(0, Math.min(size * 1.6, (room - tw - 2 * gap) / 2 - gap));
  const half = tw / 2 + gap + len + gap * 0.6;
  g.fillStyle = BISTRO_CARD; g.fillRect(cx - half, y - size * 0.8, 2 * half, size * 1.6);
  g.strokeStyle = TASTE_INK; g.lineWidth = Math.max(1, size / 18); g.lineCap = 'butt';
  if (len > 2) { g.beginPath(); g.moveTo(cx - tw / 2 - gap - len, y); g.lineTo(cx - tw / 2 - gap, y); g.moveTo(cx + tw / 2 + gap, y); g.lineTo(cx + tw / 2 + gap + len, y); g.stroke(); }
  g.fillStyle = color; g.fillText(caps, cx + sp / 2, y + size * 0.04, Math.max(1, room));
  setSpacing(g, 0); g.restore();
}
/** A basil leaf set INTO a horizontal rule at (cx, y): the card's color breaks the rule behind it. */
function leafOnRule(g: Ctx, cx: number, y: number, size: number) {
  g.save(); g.fillStyle = BISTRO_CARD; g.fillRect(cx - size * 0.75, y - size * 0.55, size * 1.5, size * 1.1); g.restore();
  drawBasil(g, cx - size / 2, y - size / 2, size, TASTE_INK);
}

/** The cue as a menu card: square corners, a double rule, the text centered in the title face, a chapter heading set into the
 *  top rule (else the basil leaf there), the other ornament on the bottom rule. `r` is the box clip-short.ts laid out (the foot
 *  and the width are kept; the card grows up and out of it, the text rises a little so the bottom rule has room). */
export function drawBistroCue(g: Ctx, r: { x: number; y: number; w: number; h: number }, size: number, label: string | undefined, alpha: number, drawText: (shiftY: number) => void, minSize: number) {
  const rule = Math.max(1, size / 28), ex = size * 0.35, top = size * 0.9;
  const x = r.x - ex, y = r.y - top, w = r.w + 2 * ex, h = r.h + top;
  g.save(); g.globalAlpha = Math.min(1, alpha);
  doubleRule(g, x, y, w, h, rule);
  drawText(-size * 0.3);
  const es = Math.max(minSize, size * 0.62);
  if (label) { headingOnRule(g, x + w / 2, y + rule / 2, label, es, w - 2 * size); leafOnRule(g, x + w / 2, y + h - rule / 2, size * 0.8); }
  else leafOnRule(g, x + w / 2, y + rule / 2, size * 0.8);
  g.restore();
  return { x, y, w, h };
}

/** The legend kinds the jar label draws (a round swatch each); the others (lines, trees, size circles) keep the kit's drawing. */
export const bistroLegendFits = (items: { kind?: string }[]) => items.every((it) => !it.kind || it.kind === 'text' || it.kind === 'point' || it.kind === 'poly' || it.kind === 'hex');

/** The step key as a spice-jar label: a rounded-tab shape in the card's color (opaque), a double rule, the title in spaced small
 *  capitals, the note in an italic serif, each row a round swatch in its exact color with an ink ring, the name, a dot leader and
 *  the spice word ("Restaurant ..... paprika" from "Restaurant: paprika"). `b` is the kit's box (gapLegendBox); returns the rect. */
/** The ring of a bead / bar / leaf: the ink by default; an item's own `ring` (a darker shade of its color) when the story sets one. */
export const BISTRO_RING = TASTE_INK;
export interface BistroKeyItem { label: string; color: string; kind?: string; shape?: string; ground?: string; ring?: string }
export function drawBistroLegend(g: Ctx, b: { w: number; size: number; pad: number; row: number }, place: (bw: number, bh: number) => { x: number; y: number }, title: string, items: BistroKeyItem[], alpha: number, h: number, swatch?: (it: BistroKeyItem, x: number, y: number, s: number) => boolean, pyramid?: BistroPyramid | null, lead?: BistroShort | null, cols = 1) {
  // a box with no data swatch only DESCRIBES: nothing is drawn
  const leadA = lead ? Math.min(1, lead.alpha) : 0, hasBody = !!pyramid || items.some((it) => it.kind !== 'text') || (!!lead && items.some((it) => it.kind === 'text'));   // a note under the short rows is the block's own row, not a new zone
  if (Math.max(alpha, leadA) <= 0 || (!hasBody && !lead)) return null;
  if (!hasBody) alpha = 0;
  const { size, row } = b, small = Math.max(size, 18 * (h / 1080)), padX = b.pad * 1.7, padY = b.pad * 1.25, rule = Math.max(1, size / 28);
  const face = `500 ${size * 1.05}px ${BISTRO_BODY}`, italic = `italic 500 ${small}px ${BISTRO_BODY}`, tsize = size * 1.1;
  const m = (t: string, f: string) => { g.save(); g.font = f; const v = g.measureText(t).width; g.restore(); return v; };
  const parts = (it: { label: string }) => { const k = it.label.lastIndexOf(': '); return k > 0 ? { name: it.label.slice(0, k), word: it.label.slice(k + 2) } : { name: it.label, word: '' }; };
  const sw = size * 0.9, symW = sw + size * 0.5;
  const rows = items.filter((it) => it.kind !== 'text');
  let need = 0;
  for (const it of rows) { const { name, word } = parts(it); need = Math.max(need, symW + m(name, face) + (word ? size * 2.2 + m(word, italic.replace(`${small}px`, `${size}px`)) : 0)); }
  g.save(); g.font = `600 ${tsize}px ${BISTRO_CAPS}`; setSpacing(g, tsize * 0.14); need = Math.max(need, g.measureText(title.toUpperCase()).width + 2 * tsize); setSpacing(g, 0); g.restore();
  for (const r of lead?.rows ?? []) need = Math.max(need, symW + m(r.label, face));   // the pill is as wide as its rows' natural text, never squeezed
  const hasNote = items.some((it) => it.kind === 'text');
  // a note under the short rows only (step 8): the pill keeps the rows' width (at least 13 text sizes), the note wraps inside it
  const noteOnly = !!lead && !pyramid && !rows.length && items.some((it) => it.kind === 'text');
  const bw = noteOnly ? Math.min(b.w, Math.max(need, size * 13) + 2 * padX) : hasNote || pyramid ? b.w : lead && !hasBody ? need + 2 * padX : Math.min(b.w, need + 2 * padX);   // The pill alone is as wide as its rows, so the share keeps its decimal (32.6%, as on the spices step)
  const wrapNote = (t: string) => { const out: string[] = []; let cur = ''; for (const word of t.split(' ')) { const next = cur ? `${cur} ${word}` : word; if (cur && m(next, italic) > bw - 2 * padX) { out.push(cur); cur = word; } else cur = next; } if (cur) out.push(cur); return out; };
  const noteLines = new Map<typeof items[number], string[]>(); for (const it of items) if (it.kind === 'text') noteLines.set(it, wrapNote(it.label));
  const noteH = (it: typeof items[number]) => (noteLines.get(it)?.length ?? 0) * small * 1.32 + small * 0.35;
  // the pyramid: the one-line "what it shows", then a label and a bar per level
  const subLines = pyramid ? wrapNote(pyramid.sub) : [], levelH = size * 1.2 + size * 0.62 + size * 0.28, pyH = pyramid ? subLines.length * small * 1.32 + small * 0.4 + pyramid.bars.length * levelH + size * 0.3 : 0;
  const nCols = Math.max(1, Math.min(cols, rows.length || 1)), titleH = title ? tsize * 1.9 : 0, bodyH = hasBody ? titleH + pyH + items.reduce((a, it) => a + (it.kind === 'text' ? noteH(it) : 0), 0) + (pyramid ? 0 : Math.ceil(rows.length / nCols) * row) : 0;
  // the short spice rows (a bead and "Restaurants 32.6%"), largest first, stacked above the body as ONE block
  const leadRow = size * 1.4, leadH = lead ? lead.rows.length * leadRow + (hasBody ? size * 0.9 : 0) : 0;
  // with a lead the card is whole from the first frame (the lead is already there from the step before); only the body's text fades in
  const bh = 2 * padY + leadH + bodyH;
  const rad = Math.min(size * 2.2, bh / 2.5), pos = place(bw, bh), L = pos.x + padX, R = pos.x + bw - padX;
  g.save(); g.globalAlpha = Math.min(1, Math.max(alpha, leadA));
  doubleRule(g, pos.x, pos.y, bw, bh, rule, rad);
  g.textBaseline = 'top'; g.textAlign = 'left';
  if (lead) {
    g.save(); g.globalAlpha = leadA; g.textBaseline = 'middle';
    lead.rows.forEach((r, i) => {
      const cy = pos.y + padY + i * leadRow + leadRow * 0.45;
      g.fillStyle = r.color; g.strokeStyle = r.ring ?? BISTRO_RING; g.lineWidth = Math.max(1.5, size * 0.07); g.beginPath(); g.arc(L + sw / 2, cy, sw * 0.46, 0, Math.PI * 2); g.fill(); g.stroke();
      // natural width, never scaled: the whole-percent form when the decimal would not fit the room
      g.font = face; g.fillStyle = TASTE_INK; g.fillText(!hasBody || m(r.label, face) <= R - L - symW ? r.label : r.alt, L + symW, cy + size * 0.04);
    });
    if (hasBody) { const ly = pos.y + padY + lead.rows.length * leadRow + size * 0.3; g.strokeStyle = BISTRO_RULE; g.lineWidth = Math.max(1, rule); g.beginPath(); g.moveTo(L, ly); g.lineTo(R, ly); g.stroke(); }
    g.restore(); g.textBaseline = 'top';
  }
  if (!hasBody) { g.restore(); return { x: pos.x, y: pos.y, w: bw, h: bh }; }
  g.globalAlpha = Math.min(1, alpha);
  const yTop = pos.y + padY + leadH;
  // the title, spaced small capitals centered, a short ink rule each side
  if (title) { const cy = yTop + tsize * 0.55; g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = `600 ${tsize}px ${BISTRO_CAPS}`; setSpacing(g, tsize * 0.14);
    const cap = title.toUpperCase(), tw = g.measureText(cap).width, gap = tsize * 0.5, len = Math.max(0, Math.min(tsize * 1.4, (R - L - tw) / 2 - gap));
    g.fillStyle = TASTE_ACCENT; g.fillText(cap, pos.x + bw / 2 + tsize * 0.07, cy, R - L); setSpacing(g, 0);
    g.strokeStyle = TASTE_INK; g.lineWidth = Math.max(1, rule); if (len > 2) { g.beginPath(); g.moveTo(pos.x + bw / 2 - tw / 2 - gap - len, cy); g.lineTo(pos.x + bw / 2 - tw / 2 - gap, cy); g.moveTo(pos.x + bw / 2 + tw / 2 + gap, cy); g.lineTo(pos.x + bw / 2 + tw / 2 + gap + len, cy); g.stroke(); }
    g.textBaseline = 'top'; g.textAlign = 'left'; }
  let y = yTop + titleH;
  if (pyramid) {
    g.font = italic; g.fillStyle = BISTRO_SOFT; subLines.forEach((t, k) => g.fillText(t, L, y + k * small * 1.32)); y += subLines.length * small * 1.32 + small * 0.4;
    // widest at the bottom: sorted by share, each bar's width proportional to its share (the widest takes the full width)
    const sorted = [...pyramid.bars].sort((p, q) => q.share - p.share), top = Math.max(...sorted.map((q) => q.share)), full = R - L, cx = pos.x + bw / 2, a0 = g.globalAlpha;
    const order = [...sorted].reverse();   // the narrowest first, at the top
    order.forEach((bar, k) => {
      const k2 = order.length - 1 - k;   // 0 = the bottom bar (the largest), which lands first
      g.globalAlpha = a0 * Math.min(1, Math.max(0, (pyramid.landed - k2 * 0.12) / (1 - 0.12 * (order.length - 1)))), g.textAlign = 'center'; g.textBaseline = 'top';
      // the direct label, centered over its bar; one that is wider than the label's room shrinks to fit (never under 14 px at 1080p)
      g.font = face; const lw = g.measureText(bar.label).width, fit = lw > full ? Math.max(14 * (h / 1080), size * full / lw) : size;
      g.font = `500 ${fit * 1.05}px ${BISTRO_BODY}`; g.fillStyle = TASTE_INK; g.fillText(bar.label, cx, y + k * levelH + (size - fit) * 0.5, full);
      const bwid = Math.max(size * 0.4, full * (bar.share / top)), by = y + k * levelH + size * 1.2;
      g.fillStyle = bar.color; g.fillRect(cx - bwid / 2, by, bwid, size * 0.62);
      g.strokeStyle = bar.ring ?? BISTRO_RING; g.lineWidth = Math.max(1.5, size * 0.07); g.strokeRect(cx - bwid / 2, by, bwid, size * 0.62);
    });
    g.globalAlpha = a0; g.textAlign = 'left'; y += pyramid.bars.length * levelH + size * 0.3;
  }
  for (const it of items) if (it.kind === 'text') { g.font = italic; g.fillStyle = BISTRO_SOFT; noteLines.get(it)!.forEach((t, k) => g.fillText(t, L, y + k * small * 1.32)); y += noteH(it); }
  // the rows, in `nCols` columns (the compact form of the tall formats: two columns), each column filled top to bottom
  const perCol = Math.ceil(rows.length / nCols), colW = (R - L) / nCols;
  if (!pyramid) rows.forEach((it, idx) => {
    const c = Math.floor(idx / perCol), r0 = idx % perCol, Lc = L + c * colW, Rc = Lc + colW - (c < nCols - 1 ? size * 0.5 : 0), yy = y + r0 * row;
    const cy = yy + row * 0.4, { name, word } = parts(it), ring = it.ring ?? BISTRO_RING;
    // the bead: round, its exact color, a ring (the ink by default; a pale one keeps 3:1 against the card)
    if (!swatch?.(it, Lc, cy - sw / 2, sw)) {
      g.fillStyle = it.color; g.strokeStyle = ring; g.lineWidth = Math.max(1.5, size * 0.07);
      if (word) { g.beginPath(); g.arc(Lc + sw / 2, cy, sw * 0.46, 0, Math.PI * 2); g.fill(); g.stroke(); }
      else { const x0 = Lc, y0 = cy - sw / 2; g.beginPath(); g.moveTo(x0, y0 + sw); g.quadraticCurveTo(x0, y0, x0 + sw, y0); g.quadraticCurveTo(x0 + sw, y0 + sw, x0, y0 + sw); g.closePath(); g.fill(); g.stroke(); }   // a leaf: the cabbage's classes
    }
    g.font = face; g.fillStyle = TASTE_INK; g.textBaseline = 'middle'; g.fillText(name, Lc + symW, cy + size * 0.04);
    if (word) {
      g.font = `italic 500 ${size}px ${BISTRO_BODY}`; const ww = g.measureText(word).width, nameEnd = Lc + symW + m(name, face) + size * 0.4, wordX = Rc - ww;
      g.fillStyle = BISTRO_SOFT; g.textAlign = 'right'; g.fillText(word, Rc, cy + size * 0.04); g.textAlign = 'left';
      // the dot leader between the name and the spice word
      g.fillStyle = BISTRO_SOFT; const step = Math.max(4, size * 0.3), rr = Math.max(0.9, size * 0.045);
      for (let dx = nameEnd + step / 2; dx < wordX - size * 0.4; dx += step) { g.beginPath(); g.arc(dx, cy + size * 0.32, rr, 0, Math.PI * 2); g.fill(); }
    }
    g.textBaseline = 'top';
  });
  g.restore();
  return { x: pos.x, y: pos.y, w: bw, h: bh };
}

/** The spices step's key as a small pyramid: one bar per kind, `share` the manifest's own percent (never typed),
 *  `label` the direct label ("Restaurants · paprika · 32.6 %"), `color` the exact spice color, `sub` the "what it
 *  shows" line, `landed` 0..1 how far the beads have fallen (the bars fade in with them). */
/** The spice rows in their SHORT form: a bead in the spice color and "Restaurants 32.6%", largest share first; it stays
 *  from the step after the spices on, stacked over the cabbage legend as one block. */
export interface BistroShort { rows: { label: string; /** the same in whole percent, for a pill too narrow for the decimal */ alt: string; color: string; ring?: string }[]; alpha: number }
export interface BistroPyramid { bars: { label: string; color: string; share: number; ring?: string }[]; sub: string; landed: number }
export const PYRAMID_KINDS = ['restaurant', 'cafe', 'bakery', 'fast_food', 'other'] as const;
export const PYRAMID_NAMES: Record<Lang, string[]> = {
  en: ['Restaurants', 'Cafes', 'Bakeries', 'Fast food', 'Other'],
  ro: ['Restaurante', 'Cafenele', 'Brutării', 'Fast-food', 'Altele'],
};
/** The shares of the five kinds from the place's manifest (`dish-places.kind_<kind>_pct`), in the kinds' order; null when any is
 *  missing (a share the manifest does not have is never computed or typed). */
export function pyramidShares(manifest: unknown): number[] | null {
  const st = (manifest as Record<string, { stats?: Record<string, unknown> }> | null | undefined)?.['dish-places']?.stats;
  const v = PYRAMID_KINDS.map((k) => st?.[`kind_${k}_pct`]);
  return v.every((x) => typeof x === 'number' && Number.isFinite(x) && x > 0) ? (v as number[]) : null;
}
/** A percent from the language's own number formatter: "32.6%" (EN), "32,6 %" (RO: the decimal comma, a space before the sign). */
export const pctText = (v: number, lang: Lang) => `${new Intl.NumberFormat(lang === 'ro' ? 'ro-RO' : 'en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(v)}${lang === 'ro' ? ' %' : '%'}`;
/** The pyramid for a key of five spice rows ("Restaurant: paprika", ... in the kinds' order), or null. */
export function bistroPyramid(items: { label: string; color: string; ring?: string }[], manifest: unknown, lang: Lang, sub: string, landed: number): BistroPyramid | null {
  const shares = pyramidShares(manifest);
  if (!shares || items.length !== PYRAMID_KINDS.length || !items.every((it) => it.label.includes(': '))) return null;
  return { sub, landed, bars: items.map((it, i) => ({ share: shares[i], color: it.color, ring: it.ring, label: `${PYRAMID_NAMES[lang][i]} · ${it.label.slice(it.label.lastIndexOf(': ') + 2)} · ${pctText(shares[i], lang)}` })) };
}

/** The source line as a menu footer: no box, a fine rule above it in the rule color, small italic serif in the soft ink. */
export const BISTRO_SOURCE_FONT = (size: number) => `italic 500 ${size * 1.05}px ${BISTRO_BODY}`;
export function drawBistroSourceRule(g: Ctx, x: number, y: number, w: number, size: number, alpha: number) {
  if (alpha <= 0) return;
  g.save(); g.globalAlpha = Math.min(1, alpha); g.strokeStyle = TASTE_INK; g.lineWidth = Math.max(1, size / 20);
  g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y); g.stroke();
  g.strokeStyle = BISTRO_RULE; g.lineWidth = Math.max(0.5, size / 40); g.beginPath(); g.moveTo(x, y + Math.max(2, size / 8)); g.lineTo(x + w, y + Math.max(2, size / 8)); g.stroke();
  g.restore();
}

// ---- the charts ---------------------------------------------------------------------------------------------------------

/** The chart in the day's palette: a categories chart's lit bar (the story's `lit`, else the one named by `current`, else the
 *  first: the claim of the headline) in the accent #6E1E3F, every other bar in the neutral gray, ALL outlined in the ink so a
 *  pale bar keeps 3:1 on the card; the value at each bar's end and the name beside it are the chart's own direct labels. An
 *  'ordered' chart already lights its `current` bar in the theme's accent (the same #6E1E3F). */
/** An ordered chart keeps its first rows only, so the names and values read at 1080p (16 rows were 8 px tall). */
export const BISTRO_ORDERED_ROWS = 8;
export function bistroSeries<T extends Series>(sr: T): T {
  if (sr.kind === 'ordered' && sr.x.length > BISTRO_ORDERED_ROWS) return { ...sr, x: sr.x.slice(0, BISTRO_ORDERED_ROWS), values: sr.values.slice(0, BISTRO_ORDERED_ROWS) };
  if (sr.kind !== 'categories') return sr;
  const lit = sr.lit?.length ? sr.lit : [sr.x[sr.current ?? 0]];
  const { barColors: _bc, barStroke: _bs, ink: _ink, ...rest } = sr;
  return { ...rest, lit, barColors: sr.x.map((k) => (lit.includes(k) ? TASTE_ACCENT : TASTE_HEIGHT_SWATCH)), barStroke: TASTE_INK } as unknown as T;
}

// ---- the history card ---------------------------------------------------------------------------------------------------

/** A small two-row TIMELINE card in the menu look, all its copy in the story's `historyCard`: each row a year and a
 *  place ("1690s · Kolozsvár"), a one-line label of the dish and its ingredients in small italic. Row 1 stands from the
 *  start, each later row joins under it `at` seconds into the step with a thin ink arrow between ("later"). One text
 *  zone. */
export interface HistoryNow { card: HistoryCard; /** the card's alpha */ alpha: number; /** each row's alpha (the first is 1: the card's alpha carries it) */ rows: number[] }

const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
export const HISTORY_FADE = 0.35, HISTORY_ROW_FADE = 0.45, HISTORY_FIRST_AT = 0.3;
const rowAt = (card: HistoryCard, i: number) => card.rows[i].at ?? (i === 0 ? HISTORY_FIRST_AT : HISTORY_FIRST_AT + 3.2 * i);

/** The card at `u` seconds into a step of `duration` s; null with none. `fade` false (reduced motion): whole at once. */
export function historyCardAt(card: HistoryCard | undefined, u: number, duration: number, fade = true): HistoryNow | null {
  if (!card?.rows?.length) return null;
  const first = rowAt(card, 0);
  const inA = card.fadeIn === false || !fade ? 1 : ease((u - first) / HISTORY_FADE), outA = card.fadeOut === false || !fade ? 1 : ease((duration - u) / HISTORY_FADE);
  const alpha = Math.min(inA, outA);
  if (alpha <= 0) return null;
  return { card, alpha, rows: card.rows.map((_, i) => (i === 0 || !fade ? 1 : ease((u - rowAt(card, i)) / HISTORY_ROW_FADE))) };
}

export interface HistoryRowLayout { y: number; h: number; headY: number; labelY: number; itemsY: number; items: string[]; head: { year: string; name: string }; label: string }
export interface HistoryLayout {
  rect: { x: number; y: number; w: number; h: number }; size: number; small: number; fine: number; pad: number; rule: number; gap: number; rows: HistoryRowLayout[];
  /** x of the year, x of the name after it, and the full height (every row in). */
  yearX: number; nameX: number; fullH: number;
}
/** Where the card stands and how its rows wrap. 16:9: the right edge of the safe area under `top` (the north rose's foot), 0.3 of
 *  the width; the tall formats centered in the top band, 0.74 of the width. Heads 30 px at 1080p, labels 21, ingredients 19 (never
 *  under the clip's least size). The box is as tall as the rows IN (`alphas`, 0..1 each: a joining row grows it). Pure, with the width measure given. */
export function historyLayout(w: number, h: number, format: Format, card: HistoryCard, lang: Lang, measure: Measure, top?: number, alphas?: number[], area?: { x: number; w: number }): HistoryLayout {
  const s = safeInsets(format), u = Math.min(w, h) / 1080, floor = minPx(w, h);
  // In 16:9 the card keeps to the corner right of the centered plate: narrower, the text at its full size
  const k = 1;
  const size = Math.max(floor, 30 * u * k), small = Math.max(floor, 21 * u * k), fine = Math.max(floor, 19 * u * k), pad = 0.8 * size, rule = Math.max(1, u), gap = size * 1.5;
  const bw = Math.round(area ? area.w : format === '16x9' ? 0.24 * w : 0.74 * w), inner = bw - 2 * pad;
  const x = area ? area.x : format === '16x9' ? w * (1 - s.right) - bw : (w - bw) / 2, y0 = top ?? s.top * h;
  const hf = `600 ${size}px ${BISTRO_FACE}`, itf = `italic 500 ${fine}px ${BISTRO_BODY}`;
  const yearW = Math.max(...card.rows.map((r) => measure(r.year, hf))), dotW = measure(' · ', hf);
  let y = y0 + pad; const laid: HistoryRowLayout[] = [];
  card.rows.forEach((r, i) => {
    if (i > 0) y += gap;
    const head = { year: r.year, name: r.name }, label = r.label[lang], items = wrap(r.items[lang].join(', '), itf, inner, measure);
    const headY = y, labelY = headY + size * 1.3, itemsY = labelY + small * 1.4, h2 = size * 1.3 + small * 1.4 + items.length * fine * 1.35;
    laid.push({ y, h: h2, headY, labelY, itemsY, items, head, label });
    y += h2;
  });
  const fullH = y + pad - y0;
  // the visible height: the first row whole, each later row (and the gap before it) as far as it has come in
  const a = alphas ?? card.rows.map(() => 1);
  const hNow = 2 * pad + laid.reduce((acc, r, i) => acc + (i === 0 ? r.h : (r.h + gap) * Math.min(1, Math.max(0, a[i] ?? 1))), 0);
  return { rect: { x, y: y0, w: bw, h: hNow }, size, small, fine, pad, rule, gap, rows: laid, yearX: x + pad, nameX: x + pad + yearW + dotW, fullH };
}

/** Draws the card: the page's color, a double rule in the ink (as the cartouche), per row the year in the accent and the place in
 *  the title face, the label, the ingredients in small italic soft ink; between the rows a thin ink arrow pointing down ("later"). */
export function drawHistoryCard(g: Ctx, w: number, h: number, format: Format, now: HistoryNow, lang: Lang, c: CardColors, alpha: number, top?: number, area?: { x: number; w: number }) {
  void c;
  const a = alpha * now.alpha;
  if (a <= 0.002) return null;
  const measure: Measure = (t, f) => { g.font = f; return g.measureText(t).width; };
  const L = historyLayout(w, h, format, now.card, lang, measure, top, now.rows, area);
  g.save(); g.globalAlpha *= Math.min(1, a);
  doubleRule(g, L.rect.x, L.rect.y, L.rect.w, L.rect.h, L.rule);
  g.textAlign = 'left'; g.textBaseline = 'top';
  const base = g.globalAlpha;
  L.rows.forEach((r, i) => {
    g.globalAlpha = base * (i === 0 ? 1 : now.rows[i]);
    if (i > 0 && now.rows[i] > 0.002) {
      // the thin ink arrow between the rows: a line down with a small head
      const ax = L.yearX + L.size * 0.9, y1 = r.headY - L.gap * 0.22, y0 = L.rows[i - 1].y + L.rows[i - 1].h + L.gap * 0.22;
      g.strokeStyle = TASTE_INK; g.lineWidth = Math.max(1.2, L.size / 20); g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(ax, y0); g.lineTo(ax, y1); g.moveTo(ax - L.size * 0.2, y1 - L.size * 0.25); g.lineTo(ax, y1); g.lineTo(ax + L.size * 0.2, y1 - L.size * 0.25); g.stroke();
    }
    // A line is drawn only once the growing card holds it (the second row comes in with the card, never outside it)
    const bottom = L.rect.y + L.rect.h - L.pad * 0.5, fits = (y: number, px: number) => y + px <= bottom;
    g.font = `600 ${L.size}px ${BISTRO_FACE}`;
    if (fits(r.headY, L.size)) {
      g.fillStyle = TASTE_ACCENT; g.fillText(r.head.year, L.yearX, r.headY);
      g.fillStyle = BISTRO_SOFT; g.fillText(' · ', L.nameX - g.measureText(' · ').width, r.headY);
      g.fillStyle = TASTE_INK; g.fillText(r.head.name, L.nameX, r.headY);
    }
    g.font = `500 ${L.small}px ${BISTRO_BODY}`; g.fillStyle = TASTE_INK; if (fits(r.labelY, L.small)) g.fillText(r.label, L.yearX, r.labelY);
    // Ink and accent at full strength, AA on the card (#2B3A42 is 10:1, #6E1E3F 10:1)
    g.font = `italic 500 ${L.fine}px ${BISTRO_BODY}`; g.fillStyle = TASTE_INK;
    r.items.forEach((t, k) => { const y = r.itemsY + k * L.fine * 1.35; if (fits(y, L.fine)) g.fillText(t, L.yearX, y); });
  });
  g.restore();
  return { ...L.rect };
}

/** The short spice rows from the spices key's items (in the kinds' order) and the manifest; null with a share missing. */
export function bistroShort(items: { label: string; color: string; ring?: string }[], manifest: unknown, lang: Lang, alpha: number): BistroShort | null {
  const shares = pyramidShares(manifest);
  if (!shares || items.length !== PYRAMID_KINDS.length || !items.every((it) => it.label.includes(': '))) return null;
  const rows = items.map((it, i) => ({ share: shares[i], color: it.color, ring: it.ring, label: `${PYRAMID_NAMES[lang][i]} ${pctText(shares[i], lang)}`, alt: `${PYRAMID_NAMES[lang][i]} ${pctText(Math.round(shares[i]), lang).replace('.0', '').replace(',0', '')}` })).sort((a, b) => b.share - a.share);
  return { alpha, rows: rows.map(({ label, alt, color, ring }) => ({ label, alt, color, ring })) };
}
