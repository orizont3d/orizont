// Where the step card and what it makes room for sit in a clip frame, one pure source (no canvas) for the drawing
// (ui/clip-card.ts, draw-cards.ts, chart-image.ts) and for the tests. The card is the app's own step card (index.css
// `.play-card`): on the left like the desktop story panel in 16:9, a bottom sheet like the phone's in 1:1. The other
// cards keep to the room it leaves (`Room`): their left edge in 16:9, the foot above the source row in the phone
// formats.
import { safeInsets, type Format } from '../core/series-cards';

export interface Rect { x: number; y: number; w: number; h: number }
/** The width in px of a text in a CSS font shorthand (the canvas measures; the tests estimate). */
export type Measure = (text: string, font: string) => number;

/** The clip's text is never smaller than this at 1080 px on the frame's short side (14 px at 1080p). */
export const MIN_TEXT = 14;
export const minPx = (w: number, h: number) => (MIN_TEXT * Math.min(w, h)) / 1080;

/** The unit of the series cards: 1% of the frame's height, smaller in the formats with less room (as draw-cards). */
export const unitOf = (h: number, format: Format) => (h / 100) * ({ '16x9': 1, '4x5': 0.78, '1x1': 0.7, '9x16': 0.52 }[format]);
/** The phone formats: the other cards keep to the foot (above the source row), not beside the card. */
export const isSheet = (format: Format) => format !== '16x9';
/** The formats whose step card stands at the top of the frame (9:16 and 4:5); 1:1 keeps its bottom sheet. */
export const isTop = (format: Format) => format === '9x16' || format === '4x5';
/** The band of the frame's height kept free map in the top formats: the step card, its chart, the short line and the
 *  big words all stand above `top` (and the platform's zone is below `bottom`). */
export const TOP_BAND = { top: 0.35, bottom: 0.75 } as const;
/** The room a tall chart card leaves above the source row for the clip's short line (two rows), a share of the height. */
export const TALL_LINE_ROOM = 0.09;
/** A tall chart card's foot in 9:16 and 4:5, a share of the height: above the legend's and the number card's
 *  corners (their boxes start at about 62% and 71% of the frame), the map seen under it. */
export const TALL_FOOT = 0.6;
/** The top card's type, as shares of the frame's width (its short side, 1080 px): the title and the short line 3.2%,
 *  the text 2.6%; never under 14 px at 1080 (minPx). */
export const TOP_TYPE = { title: 0.032, text: 0.026 } as const;

/** The timecode's text size: 1.7 units, never under the clip's smallest text (ui/draw-cards.ts drawTimecode). */
export const timecodeSize = (w: number, h: number, format: Format) => Math.max(1.7 * unitOf(h, format), minPx(w, h));
/** The timecode's box at the top right: its text and its padding. */
export const timecodeHeight = (w: number, h: number, format: Format) => timecodeSize(w, h, format) + 1.6 * unitOf(h, format);
/** In 4:5 the weather card stands at the foot, right, above the source row (75 to 83% of the height, under the
 *  free band): under the timecode its four lines would leave the top card too little room for a long step. */
export const weatherAtFoot = (format: Format) => format === '4x5';
/** The weather card (drawWeatherCard): under the timecode at the top right, or (weatherAtFoot) standing on `foot`, the
 *  source row's top; its text size, line height, and the height of `lines` lines. */
export function weatherBox(w: number, h: number, format: Format, below: boolean, lines = 4, foot?: number) {
  const u = unitOf(h, format), size = Math.max(1.6 * u, minPx(w, h)), pad = 0.8 * u, lh = 1.45 * size;
  const bh = lines * lh + 2 * pad - (lh - size);
  const y = weatherAtFoot(format) && foot !== undefined ? foot - bh : safeInsets(format).top * h + (below ? timecodeSize(w, h, format) + 2 * pad + 0.6 * u : 0);
  return { y, size, pad, lh, h: bh };
}
/** Which of the top right corner's cards a clip shows (core/clip-shows.ts): the top card's zone starts under them. */
export interface CornerShows { timecode?: boolean; weather?: boolean }
/** Where the top formats' zone starts: under the top safe area, and under the timecode and the weather card of the
 *  top right corner when the clip shows them, a gap below. */
export function topStart(w: number, h: number, format: Format, shows: CornerShows = {}) {
  const Tp = safeInsets(format).top * h, gap = 1.2 * unitOf(h, format);
  if (shows.weather && !weatherAtFoot(format)) { const b = weatherBox(w, h, format, !!shows.timecode); return b.y + b.h + gap; }
  return shows.timecode ? Tp + timecodeHeight(w, h, format) + gap : Tp;
}

/** The source line's row: the last line inside the safe area, right-aligned at its bottom right,
 *  just above the zone the platform keeps (its captions, its buttons); in every format and variant. Every card stands
 *  above it (`above`), the data lane and the step card too: nothing shares its row. `captions`: the clean YouTube
 *  variant (core/series-cards.ts safeInsets).: `rows`, the rows a clip's longest source line takes (it names
 *  every dataset of the frame, ui/clip-source.ts), the same for the whole clip; they grow upwards. */
// The X cut's source row type (cutClips.x.creditScale), set per frame by draw-clip-frame
let sourceScale = 1;
export const setSourceScale = (k: number | undefined) => { sourceScale = k && k > 0 ? k : 1; };
/** 17:45: a clip's own bottom inset for the source row on 4:5 (`clip.sourceBottom`, share of the height). */
let sourceBottom: Partial<Record<string, number>> = {};
export const setSourceBottom = (b: Partial<Record<string, number>> | undefined) => { sourceBottom = b ?? {}; };
/** 18:34: the source row starts right of the legend + scale block (`clip.sourceLeft`, share of the width). */
let sourceLeft: Partial<Record<string, number>> = {};
export const setSourceLeft = (b: Partial<Record<string, number>> | undefined) => { sourceLeft = b ?? {}; };
/** A clip's named layout (`clip.layout`), the settings a story would otherwise write one by one. 'harta-turistica':
 *  the short line at 0.85 of its size on 4:5 and 9:16, the source row centered on two rows, 3.5 % from the foot in
 *  4:5, 3 % in 16:9 and above the apps' last 15 % in 9:16. The fonts, weights and colors of the line and of the source
 *  row are the kit's, the same for every clip. The story's own settings come over the layout's. The tourist map's
 *  furniture (`clip.furniture`) is not part of it. */
export const CLIP_LAYOUTS: Record<string, { lineScaleTall: number; sourceBottom: Record<string, number>; sourceCenter: boolean }> = {
  'harta-turistica': { lineScaleTall: 0.85, sourceBottom: { '4x5': 0.035, '16x9': 0.03, '9x16': 0.15 }, sourceCenter: true },
};
export function clipSettingsOf<T extends object>(cc: T | undefined): T & { lineScaleTall?: number; sourceBottom?: Record<string, number>; sourceCenter?: boolean } {
  const preset = CLIP_LAYOUTS[(cc as { layout?: string } | undefined)?.layout ?? ''];
  return { ...(preset ?? {}), ...(cc ?? {}) } as T & { lineScaleTall?: number; sourceBottom?: Record<string, number>; sourceCenter?: boolean };
}
/** 18:48: the source row centered on the frame's axis (`clip.sourceCenter`). */
export let sourceCenter = false;
/** A centered source row that would reach the logo's room at the right moves left until it is clear of it. */
export let sourceClearLogo = false;
/** How much of the frame's width the centred row may take (half by default). */
export let sourceCenterShare = 0.52;
export const setSourceCenter = (v: boolean | undefined, clear = false, share = 0.52) => { sourceCenter = !!v; sourceClearLogo = !!v && clear; sourceCenterShare = share; };
export const SOURCE_MIN = 16;
export const sourcePx = (w: number, h: number) => (SOURCE_MIN * Math.min(w, h)) / 1080;
export function sourceRow(w: number, h: number, format: Format, captions = false, rows = 1) {
  const s = safeInsets(format, captions), u = unitOf(h, format);
  // Never under SOURCE_MIN px at 1080 on the short side, whatever the cut's scale
  const size = Math.max(1.35 * u * sourceScale, minPx(w, h), sourcePx(w, h)), lh = size * 1.25, rowH = size + 1 * u + (Math.max(1, rows) - 1) * lh;
  const L = (sourceLeft[format] ?? s.left) * w, R = w - s.right * w, B = h - (sourceBottom[format] ?? s.bottom) * h;
  return { size, L, R, B, y: B - rowH, h: rowH, above: B - rowH - 2 * u, rows: Math.max(1, rows), lh };
}

export const BRAND_FROM_DAY = 8;
export const BRAND_ALPHA = 0.7;
export const BRAND_URL = 'maptheclouds.com';
/** The mark's width over its height (public/brand/maptheclouds-mark-*.svg, its viewBox 1890 x 441). */
export const BRAND_ASPECT = 1890 / 441;
export const brandsDay = (day: number) => day >= BRAND_FROM_DAY;
export function brandBox(w: number, h: number, format: Format, captions = false, rows = 1) {
  const f = sourceRow(w, h, format, captions, rows), u = unitOf(h, format);
  const markH = 2.75 * u, urlSize = Math.max(0.9 * f.size, minPx(w, h)), bh = markH + 0.2 * u + urlSize;
  // The address measured wide (0.66 em a character, a mono face's advance and some), the gap to the credits doubled
  const bw = Math.max(markH * BRAND_ASPECT, 0.66 * urlSize * BRAND_URL.length);
  return { x: f.R - bw, y: f.B - bh, w: bw, h: bh, markH, urlSize, gap: 2.4 * u };
}

/** The source line cut into rows no wider than `max` px, between credits ("; "), the label on the first; a credit
 *  wider than a row stays whole (drawn narrower). Pure, with the width measure given. */
export function sourceRows(text: string, max: number, widthOf: (t: string) => number): string[] {
  const parts = text.split('; ');
  const rows: string[] = [];
  let row = '';
  parts.forEach((p, k) => {
    const piece = k < parts.length - 1 ? `${p};` : p;
    const next = row ? `${row} ${piece}` : piece;
    if (row && widthOf(next) > max) { rows.push(row); row = piece; } else row = next;
  });
  if (row) rows.push(row);
  return rows;
}

/** The source line made to fit `maxRows` rows of `max` px, by a fixed order that keeps every source's name:
 *  1. the text in parentheses goes (not "(c)"); 2. a licence after a comma goes (", ODbL", ", CC BY 4.0"; "© OpenStreetMap
 *  contributors" itself stays whole); 3. a credit's lead label goes ("Terrain: ", "Fog observations: "). Each step is
 *  applied to every credit at once, and the first that fits is kept; when none fits, the shortest is kept and wraps
 *  onto more rows (a source is never dropped, nothing is cut mid-name). `label`: "Source" in the line's language. */
const LICENCE = /,\s*(?:ODbL|CC0|CC[ -]BY(?:[ -](?:SA|NC|ND))*(?:[ -]\d(?:\.\d)?)?|OGL|PDDL)\s*$/i;
const LEAD = /^[A-Za-zĂÂÎȘȚăâîșț][A-Za-zĂÂÎȘȚăâîșț ]{0,30}:\s+/;
export const SOURCE_SHORTENINGS: ((credit: string) => string)[] = [
  // The relief credit keeps its full wording on every format (AWS Terrain Tiles, with the data's own sources)
  (c) => (/AWS Terrain Tiles/.test(c) ? c : c.replace(/\s*\((?!c\))[^()]*\)/gi, '').trim()),
  (c) => c.replace(LICENCE, '').trim(),
  (c) => (/^\s*(©|\(c\))/i.test(c) ? c : c.replace(LEAD, '')),
];
const OWN_LABEL = /^(\p{Lu}\p{Ll}[\p{L} ]{0,29}):\s+(?=\S)(?!.*:\s)/u;
const SOURCES: Record<string, string> = { Source: 'Sources', Sursa: 'Surse' };
let pluralAll = false;
export const setSourcePlural = (on: boolean | undefined) => { pluralAll = !!on; };
export function fitSourceLine(label: string, credits: string, max: number, widthOf: (t: string) => number, maxRows = 2, compact?: (credit: string) => string | undefined): string {
  let parts = credits.split('; ');
  const own = OWN_LABEL.test(parts[0]) && !/^Dat[ae]:/.test(parts[0]), head = (own || pluralAll) && parts.length > 1 ? SOURCES[label] ?? label : label;
  const first = () => (own ? parts[0].replace(OWN_LABEL, (_m, l: string) => `${l[0].toLocaleLowerCase()}${l.slice(1)} `) : parts[0]);
  const line = () => `${head}: ${[first(), ...parts.slice(1)].join('; ')}`;
  if (sourceRows(line(), max, widthOf).length <= maxRows) return line();
  if (compact) {
    const swaps = parts.map((p, i) => ({ i, to: compact(p) })).filter((x): x is { i: number; to: string } => !!x.to && x.to !== parts[x.i])
      .sort((a, b) => (widthOf(parts[b.i]) - widthOf(b.to)) - (widthOf(parts[a.i]) - widthOf(a.to)) || a.i - b.i);
    const swapped = new Set<number>();
    for (const { i, to } of swaps) {
      parts[i] = to; swapped.add(i);
      if (sourceRows(line(), max, widthOf).length <= maxRows) return line();
    }
    const lead = SOURCE_SHORTENINGS[2];
    parts = parts.map((p, i) => (swapped.has(i) ? p : lead(p) || p));
    return line();
  }
  for (const step of SOURCE_SHORTENINGS) {
    parts = parts.map((p) => step(p) || p);
    if (sourceRows(line(), max, widthOf).length <= maxRows) break;
  }
  return line();
}

/** The north indicator's slot (draw-clip-frame.ts drawCompass), bottom right just above `foot` (the source
 *  row's top): the short line keeps clear of it (clip-short.ts shortLineLayout), in Play and in the export alike. */
export function compassBox(w: number, h: number, format: Format, foot: number) {
  const S = h / 1080, r = 18 * S, s = safeInsets(format), cx = w * (1 - s.right) - r - 4 * S, cy = foot - r - 8 * S;
  return { cx, cy, r, x: cx - r, y: cy - r, w: 2 * r, h: 2 * r, gap: 8 * S };
}

/** What the other cards keep to: `left` the x they start at, `bottom` the y they end at; `sheet` the card is a bottom
 *  sheet (or at the top: the phone formats, the cards at the foot); `right` the y the right side's foot cards (the
 *  legend) end at, above the 4:5 weather card. */
export interface Room { left: number; bottom: number; sheet: boolean; right?: number }

/** The card's text blocks as the app shows them: "01 / 07", the step's title (none: left out), its text, its key line;
 *  The step's chart under them, inside the same card (its title, the drawing, its note). `bare`:
 *  the clip carries no step text (the clean variant, the burned subtitle), the card holds the chart alone. */
export interface CardText { no: string; title?: string; text: string; sub?: string; /** "Used for: ...", small, secondary. */ use?: string; chart?: { title: string; note?: string | null; /** The line under the title that says what the chart shows (core/chart-shows.ts). */ shows?: string | null; /** The drawing's height as a share of the card's width (a tall chart, the step's chartShare); shrunk to fit as any. */ share?: number }; bare?: boolean; /** The top formats: the room kept above the card in its zone (a clip in short lines: its step's line, ui/clip-short.ts). */ lead?: number }

/** The card's geometry for a frame: where it sits, how far it may grow, the text size it starts from and may shrink to. */
export interface CardArea {
  x: number; y: number; w: number; maxH: number; base: number; floor: number; lh: number; sheet: boolean; /** The lowest y the card reaches: above the source row. */ bottom: number;
  /** The card stands at the top of the frame, its zone from `y` to the free band (9:16, 4:5). */ top?: boolean;
  /** The title's size against the text's (the top card: 3.2 / 2.6). */ titleK?: number;
}

/** `captions`: the clean variant's foot kept free (core/series-cards.ts safeInsets). `start`: in the top formats, where
 *  the card's zone starts (topStart: under the timecode and the weather where the clip shows them). */
export function cardArea(w: number, h: number, format: Format, captions = false, rows = 1, start?: number): CardArea {
  const s = safeInsets(format, captions);
  const L = s.left * w, R = w - s.right * w, Tp = s.top * h, B = sourceRow(w, h, format, captions, rows).above;
  if (!isSheet(format)) {
    // The desktop story panel: clamp(320px, 34vw, 460px) at 1080p, the text 16 px / 1.62 (index.css .play-story, .play-card).
    const S = h / 1080;
    return { x: L, y: Tp, w: 460 * S, maxH: B - Tp, base: 16 * S, floor: Math.max(14 * S, minPx(w, h)), lh: 1.62, sheet: false, bottom: B };
  }
  if (isTop(format)) {
    // At the top, the safe width, under the top safe area (and the corner's timecode and weather), down to the
    // free band at most; the text 2.6% of the width, the title 3.2%, shrinking for a long step down to 14 px at 1080.
    const y = Math.max(Tp, start ?? Tp);
    return { x: L, y, w: R - L, maxH: TOP_BAND.top * h - y, base: w * TOP_TYPE.text, floor: minPx(w, h), lh: 1.4, sheet: true, bottom: B, top: true, titleK: TOP_TYPE.title / TOP_TYPE.text };
  }
  // The 1:1: the phone's bottom sheet (.is-narrow .play-story, 15 px / 1.5), scaled up to the frame: the text 3.2% of
  // its width, shrinking for a long step down to 1.8% of it; the sheet takes at most the lower half of the frame.
  return { x: L, y: B, w: R - L, maxH: h * 0.5, base: w * 0.032, floor: Math.max(w * 0.018, minPx(w, h)), lh: 1.5, sheet: true, bottom: B };
}

/** A text onto lines no wider than `max` in `font`; a single word too wide keeps its own line. */
export function wrapText(text: string, font: string, max: number, measure: Measure): string[] {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    // Split on ASCII spaces only, so a no-break space keeps "8 h 32 min" whole
    for (const word of para.split(/[ \t\r]+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && measure(next, font) > max) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

/** The step's chart in its card: its title's and note's lines and sizes, the drawing's box (full inner width, `share` of
 *  the card's width tall), where that box starts below the card's top, and the gap between the chart's parts. */
export interface CardChart { title: string[]; note: string[]; /** The "what it shows" lines under the title, and their height (with the gap under them), kept in `y` and `block`. */ shows?: string[]; showsH?: number; titlePx: number; notePx: number; boxH: number; share: number; y: number; gap: number; /** The chart's whole part of the card (its title, the drawing, its note and the gap above them): what a step whose chart does not show leaves out. */ block: number }
/** The chart's height as a share of the card's width (about 35 to 40%), and the least it may shrink to
 *  when a long step leaves no more room (tested: only in the square 1:1). */
export const CHART_SHARE = 0.38, CHART_SHARE_MIN = 0.28;
/** The top card's chart (9:16, 4:5), the card's zone ending at the free band: about 30% of the card's width, as
 *  low as 16% for a long step in 4:5 (the drawing then keeps its own proportions at that height, centred). */
export const CHART_SHARE_TOP = 0.3, CHART_SHARE_TOP_MIN = 0.16;

/** A card with its text set: the size it settled on, its lines and its height. */
export interface CardFit {
  w: number; h: number; body: number; noPx: number; padX: number; padY: number; gap: number; bar: number;
  no: string; title: string[]; text: string[]; sub: string[]; /**  */ use?: string[]; usePx?: number;
  /** The title's size (the text's, or larger in the top card). */ titlePx: number;
  lh: { title: number; text: number; sub: number; use?: number };
  /** The top formats: the room kept above the card in its zone (CardText.lead). */ lead?: number;
  /** The step's chart inside the card (none without one); `bare`: the chart alone, no step text. */
  chart?: CardChart; bare?: boolean;
  /** The card does not fit its room even at the smallest text size (never, with the stories as they are: tested). */
  overflow: boolean;
}

export interface CardFonts { ui: string; mono: string; /** The chart card's own faces, its headline and its dek (ui/clip-overlay/snowglobe-card.ts). */ chartFace?: { title: string; note: string; noteWeight: number } }
export const cardFont = {
  no: (px: number, f: CardFonts) => `500 ${px}px ${f.mono}`,
  title: (px: number, f: CardFonts) => `600 ${px}px ${f.ui}`,
  text: (px: number, f: CardFonts) => `400 ${px}px ${f.ui}`,
  sub: (px: number, f: CardFonts) => `600 ${px}px ${f.ui}`,
  use: (px: number, f: CardFonts) => `400 ${px}px ${f.ui}`,
  chartTitle: (px: number, f: CardFonts) => `600 ${px}px ${f.chartFace?.title ?? f.ui}`,
  chartNote: (px: number, f: CardFonts) => `${f.chartFace?.noteWeight ?? 500} ${px}px ${f.chartFace?.note ?? f.ui}`,
};

/** The text set at size `body` in a card `area.w` wide, its chart (if any) `share` of the width tall. */
function setCard(t: CardText, area: CardArea, w: number, h: number, body: number, f: CardFonts, measure: Measure, share = CHART_SHARE): CardFit {
  const padX = body * 1, padY = body * 0.875, gap = body * 0.5, bar = body * 0.2;
  const noPx = Math.max(body * 0.875, minPx(w, h), sourcePx(w, h)), titlePx = body * (area.titleK ?? 1);
  const inner = area.w - 2 * padX;
  const usePx = Math.max(body * 0.8, minPx(w, h));
  const lh = { title: titlePx * 1.3, text: body * area.lh, sub: body * 1.4, use: usePx * 1.35 };
  const bare = !!t.bare;
  const title = t.title && !bare ? wrapText(t.title, cardFont.title(titlePx, f), inner, measure) : [];
  const text = bare ? [] : wrapText(t.text, cardFont.text(body, f), inner, measure);
  const sub = t.sub && !bare ? wrapText(t.sub, cardFont.sub(body, f), inner - bar - body * 0.7, measure) : [];
  const use = t.use && !bare ? wrapText(t.use, cardFont.use(usePx, f), inner, measure) : [];
  const blocks = [bare ? 0 : noPx * 1.3, title.length * lh.title, text.length * lh.text, sub.length * lh.sub, use.length * lh.use].filter((x) => x > 0);
  let chart: CardChart | undefined;
  if (t.chart) {
    // Under the text, the card's full inner width: its title, the drawing, its note (the source).
    const titlePx = Math.max(body * 0.875, minPx(w, h)), notePx = Math.max(body * 0.75, minPx(w, h)), cg = gap * 0.6;
    const ct = t.chart.title ? wrapText(t.chart.title, cardFont.chartTitle(titlePx, f), inner, measure) : [];
    const note = t.chart.note ? wrapText(t.chart.note, cardFont.chartNote(notePx, f), inner, measure) : [];
    const shows = t.chart.shows ? wrapText(t.chart.shows, cardFont.chartNote(notePx, f), inner, measure) : [], showsH = shows.length ? cg * 0.4 + shows.length * notePx * 1.35 : 0;
    const boxH = share * area.w;
    const before = blocks.reduce((a, b) => a + b, 0) + gap * blocks.length;
    const part = ct.length * titlePx * 1.3 + showsH + cg + boxH + (note.length ? cg + note.length * notePx * 1.35 : 0);
    // Without step text the chart's part is the whole card's content (nothing to leave out but the card itself).
    chart = { title: ct, note, ...(shows.length ? { shows, showsH } : {}), titlePx, notePx, boxH, share, y: padY + before + ct.length * titlePx * 1.3 + showsH + cg, gap: cg, block: part + (blocks.length ? gap : 0) };
    blocks.push(part);
  }
  const hh = 2 * padY + blocks.reduce((a, b) => a + b, 0) + gap * (blocks.length - 1);
  return { w: area.w, h: hh, body, noPx, padX, padY, gap, bar, no: t.no, title, text, sub, ...(use.length ? { use, usePx } : {}), titlePx, lh, overflow: false, ...(chart ? { chart } : {}), ...(bare ? { bare } : {}), ...(t.lead ? { lead: t.lead } : {}) };
}

export function fitCard(t: CardText, area: CardArea, w: number, h: number, f: CardFonts, measure: Measure, maxH = area.maxH - (t.lead ?? 0)): CardFit {
  let body = area.base, share = t.chart?.share ?? (area.top ? CHART_SHARE_TOP : CHART_SHARE), fit = setCard(t, area, w, h, body, f, measure, share);
  const shrink = (floor: number) => { while (fit.h > maxH && body > floor) { body = Math.max(floor, body - 0.5); fit = setCard(t, area, w, h, body, f, measure, share); } };
  const lower = (least: number) => { while (fit.h > maxH && share > least + 1e-9) { share = Math.max(least, share - 0.01); fit = setCard(t, area, w, h, body, f, measure, share); } };
  shrink(area.floor);
  // The top card: its chart down to the least share first (the text keeps its size longer), then the text.
  if (t.chart && area.top) { lower(CHART_SHARE_TOP_MIN); shrink(minPx(w, h)); }
  else if (t.chart) { lower(0.35); shrink(minPx(w, h)); lower(CHART_SHARE_MIN); }
  return { ...fit, overflow: fit.h > maxH + 0.01 };
}

/** Where the step's chart is drawn inside its card at `r`: the card's full inner width, under its text. */
export function chartRect(fit: CardFit, r: Rect): Rect | null {
  return fit.chart ? { x: r.x + fit.padX, y: r.y + fit.chart.y, w: r.w - 2 * fit.padX, h: fit.chart.boxH } : null;
}

/** Every step's card, and the sheet's room in the 1:1 (the tallest card: what stands above it keeps still from step to
 *  step).: each card takes its own height, from its content, in every format: no card keeps
 *  room for a chart it does not have. `start`: the top formats' zone (topStart). */
/** The kit card's text, over the default card's: the dek (0.75 of the body) lands at 18 px after the kit's scale of about 1. */
export const KIT_TEXT_BOOST = 1.5;
export function fitCards(texts: CardText[], w: number, h: number, format: Format, f: CardFonts, measure: Measure, captions = false, rows = 1, shows: CornerShows = {}, kit = false, kitTextTop = 0) {
  const area0 = cardArea(w, h, format, captions, rows, isTop(format) ? topStart(w, h, format, shows) : undefined);
  // The card's text starts larger, so after the kit's scale the headline is the cue's size and the dek and the axes 18 px at 1080p (the least)
  // In 4:5 and 9:16 the card's text is boosted only where the clip asks (`clip.kitTextTop`), so no other story changes
  const area = kit && !area0.top ? { ...area0, base: area0.base * KIT_TEXT_BOOST } : kit && area0.top && kitTextTop > 0 ? { ...area0, base: area0.base * kitTextTop } : area0;
  // In 9:16 and 4:5 a tall chart (its step's chartShare) takes the frame's width and its
  // height down to the free band's foot (TOP_BAND.bottom, above the short line), the map seen faintly through its glass.
  const tallFoot = Math.min(TALL_FOOT * h, sourceRow(w, h, format, captions, rows).above - TALL_LINE_ROOM * h);
  const fits = texts.map((t) => fitCard(t, (t as { boost?: number }).boost ? { ...area0, base: area0.base * (t as { boost?: number }).boost! } : area, w, h, f, measure, (t as { freeH?: boolean }).freeH ? Infinity : area.top && t.chart?.share ? tallFoot - area.y - (t.lead ?? 0) : undefined));
  // A bare card (the chart alone) shows only on a step with a chart: the sheet is the tallest of those.
  const sheetH = area.sheet ? Math.max(0, ...fits.filter((x) => !x.bare || x.chart).map((x) => x.h)) : 0;
  return { area, fits, sheetH, room: roomOf(w, h, format, area, sheetH, captions, rows, shows) };
}

/** What the other cards keep to, with the card in place: right of it in 16:9, above the 1:1's sheet, the foot above
 *  the source row in the top formats (the card is at the top). */
export function roomOf(w: number, h: number, format: Format, area: CardArea, sheetH: number, captions = false, rows = 1, shows: CornerShows = {}): Room {
  const s = safeInsets(format, captions), B = sourceRow(w, h, format, captions, rows).above;
  if (!area.sheet) return { left: area.x + area.w + 2.2 * unitOf(h, format), bottom: B, sheet: false };
  if (area.top) return { left: s.left * w, bottom: B, sheet: true, ...(shows.weather && weatherAtFoot(format) ? { right: weatherBox(w, h, format, false, 4, B).y - 1.2 * unitOf(h, format) } : {}) };
  return { left: s.left * w, bottom: B - sheetH - 1.6 * unitOf(h, format), sheet: true };
}

/** Where a card of height `ch` is drawn: centred in the frame's height beside the story in 16:9 (as the app centres
 *  the card in its panel), at the top of its zone in 9:16 and 4:5 (under `lead`, a short line's room), standing on the
 *  foot of the safe area in the 1:1; above the source row. */
export function cardRect(area: CardArea, h: number, format: Format, ch: number, lead = 0): Rect {
  const s = safeInsets(format), Tp = s.top * h, B = area.bottom;
  if (area.top) return { x: area.x, y: area.y + lead, w: area.w, h: ch };
  if (area.sheet) return { x: area.x, y: B - ch, w: area.w, h: ch };
  return { x: area.x, y: Tp + (B - Tp - ch) / 2, w: area.w, h: ch };
}

/** The weather card only once the clip's title card has gone (in 9:16 the two share the frame's top). */
export const weatherAfterTitle = (titleVisibility: number) => !(titleVisibility > 0);

/** The big words of a step (9:16 only): 2 to 4 words over the map, centred in the upper third of the frame, never under
 *  7% of its height (readable on a phone), clear of TikTok's and Reels' own interface: the top 12% and the bottom 20%
 *  stay free, and the safe sides (the buttons on the right).: they take the step card's place in
 *  its top zone while they show (the card faded out meanwhile, one idea per frame), never lower than the free band. */
// 15 % smaller at the most (8.5 % of the height, was 10 %), the 7 % floor kept.
export const BIG = { min: 0.07, max: 0.085, top: 0.12, bottom: 0.2, lines: 3, lh: 1.05 } as const;
export const bigWordsFont = (px: number, family: string) => `700 ${px}px ${family}`;
export const bigWordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

export interface BigWordsFit { size: number; lines: string[]; lh: number; x: number; y: number; w: number; h: number; cx: number; overflow: boolean }

/** Where the big words stand and how big: the largest size from 10% of the frame's height down to 7% at which they fit
 *  the safe width on at most three lines, and the zone above the free band; the block centred on the safe width and on
 *  the upper third below the top 12% (pushed down, never up, when it is taller). `from`: the zone's top under a clip's
 *  short line (it stays: the line keeps its reading time). Null outside 9:16 (16:9 and 4:5 carry none). */
export function bigWordsFit(text: string, w: number, h: number, format: Format, family: string, measure: Measure, from = 0): BigWordsFit | null {
  if (format !== '9x16' || !text.trim()) return null;
  const s = safeInsets(format);
  const L = s.left * w, R = w - s.right * w, max = R - L;
  let size = BIG.max * h, lines: string[] = [];
  // In the top zone, between the top 12% (or `from`: under a clip's short line) and the free band.
  const top = Math.max(BIG.top * h, from);
  const fits = () => lines.length <= BIG.lines && lines.every((l) => measure(l, bigWordsFont(size, family)) <= max) && lines.length * size * BIG.lh <= TOP_BAND.top * h - top + 1e-6;
  for (; ; size = Math.max(BIG.min * h, size - 0.0025 * h)) {
    lines = wrapText(text, bigWordsFont(size, family), max, measure);
    if (fits() || size <= BIG.min * h) break;
  }
  const lh = size * BIG.lh, bh = lines.length * lh;
  const cy = (top + h / 3) / 2;
  const y = Math.max(top, cy - bh / 2);
  const bw = Math.max(...lines.map((l) => measure(l, bigWordsFont(size, family))));
  const cx = (L + R) / 2;
  return { size, lines, lh, x: cx - bw / 2, y, w: bw, h: bh, cx, overflow: !fits() || y + bh > h * TOP_BAND.top };
}
