// The step card of the clip: the app's own story card (index.css `.play-card`: "01 / 07", the step's title, its text,
// and here the key line `sub` highlighted) drawn on the frame, in the whole of its text for the whole of its step,
// changing with a short cross-fade (none with reduced motion). The step's chart lives in the same card, under the
// text, the card's full width (never a panel of its own over the map's centre); without step text (the clean variant)
// the chart has the card alone. The same drawing for the export and the Play preview; where it sits and what it leaves
// room for is ui/clip-layout.ts. Loaded with the export and the preview, never by the entry.
import { plainMarks } from '../core/marks';
import { fillNumbers, type Manifest } from '@orizont3d/data/manifest';
import type { Format } from '../core/series-cards';
import { stepBody, type Story } from '../core/stories';
import type { Lang } from '../core/types';
import { CHART_GLASS } from './clip-theme';
import { clipShows } from '../core/clip-shows';
import { chartShows } from '../core/chart-shows';
import { isBistro, kitChartCard } from '../core/bistro-style';
import { GLOBE_CHART_FACE, GLOBE_RADIUS, drawGlobeGlass, isGlobeCard } from './clip-overlay/snowglobe-card';
import { blurUnder, type CardColors } from './draw-cards';
import { clipSourceRows } from './clip-source';
import { shortRoom } from './clip-short';
import { boxedChart, tallChart } from './tall-chart';
import { brandBox, brandsDay, cardFont, cardRect, chartRect, fitCards, type CardArea, type CardFit, type CardText, type Rect, type Room } from './clip-layout';
import { cardFocus, focusFilter, type TextIn } from './text-focus';
import { drawMotionLines, textMotionNow, type TextMotion } from './motion-text-draw';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** The change between two steps' cards, in seconds: the old one out, then the new one in. */
export const CARD_FADE = 0.5;

/** The clip's step cards, set once for a frame size and a language; `bare`: the charts alone, no step text. */
export interface StepCards { area: CardArea; fits: CardFit[]; sheetH: number; room: Room; w: number; h: number; format: Format; bare?: boolean; /** The rows the clip's source line keeps at the foot (ui/clip-source.ts); 1 without. */ rows?: number; /** 'blur' = each card comes into focus (ui/text-focus.ts); absent = the plain cross-fade. */ textIn?: TextIn }

/** A step's chart as its card names it: the series' title (and a note under it), from the manifest. The series' note
 *  is its source, and the clip's source row names the chart's dataset while it is on, in its short form
 *  (core/clip-credits.ts creditKeysAt): the card no longer repeats it under the chart. */
export type ChartOf = (st: Story['steps'][number]) => { title: string; note?: string | null; shows?: string | null } | null;
export const chartOfManifest = (manifest: Manifest | null, lang: Lang, shows = false): ChartOf => (st) => {
  const [layer, id] = (st.chart ?? '').split('.');
  const sr = st.chart ? manifest?.[layer]?.series?.find((x) => x.id === id) : undefined;
  // A step's own headline and dek replace the series' title and add what is measured, under the plot
  const fill = (t: string) => plainMarks(fillNumbers(t, manifest, lang));
  // The line under the title that says WHAT THE CHART SHOWS (the unit, how to read it), core/chart-shows.ts
  const what = sr && shows ? chartShows(sr, lang) : null;
  return sr ? { title: st.chartHeadline?.[lang] ? fill(st.chartHeadline[lang]) : sr.label[lang], ...(what ? { shows: what } : {}), ...(st.chartDek?.[lang] ? { note: fill(st.chartDek[lang]) } : {}) } : null;
};

/** Whether a clip's step cards are bare (the chart alone, no step text): in the variants without step text, and in a
 *  clip that speaks in short lines, whose chart still goes in a card, never loose. */
export const cardsBare = (caption: 'card' | 'subtitle' | 'none', clip: Pick<Story, 'clip'>) => caption !== 'card' || clip.clip?.text === 'short';

/** The texts of a clip's steps as the card shows them: placeholders filled from the manifest, marks as " (1)", and the
 *  step's chart where the manifest has its series (`chartOf`). `bare`: no step text, the charts alone. */
export function cardTexts(clip: Story, manifest: Manifest | null, lang: Lang, chartOf: ChartOf = chartOfManifest(manifest, lang), bare = false, shareOf?: (st: Story['steps'][number]) => number | undefined): CardText[] {
  const plain = (t: string) => plainMarks(fillNumbers(t, manifest, lang));
  return clip.steps.map((st, i) => {
    const chart = chartOf(st);
    return {
      no: `${String(i + 1).padStart(2, '0')} / ${String(clip.steps.length).padStart(2, '0')}`,
      title: st.title?.[lang] || undefined,
      text: plain(stepBody(st, lang)),
      sub: st.sub?.[lang] ? plain(st.sub[lang]) : undefined,
      ...(st.use?.[lang] ? { use: plain(st.use[lang]) } : {}),
      ...(chart ? { chart: (st.chartShare ?? shareOf?.(st)) ? { ...chart, share: st.chartShare ?? shareOf!(st) } : chart } : {}),
      ...(bare ? { bare } : {}),
    };
  });
}

/** Sets every step's card for a frame of w x h (measured on `g`, once the card's fonts are loaded). `bare`: the clip
 *  carries no step text, only the charts get a card; `captions`: the clean variant's foot kept free. In 9:16 and 4:5
 *  the cards' zone starts under the corner's timecode and weather where the clip shows them. */
export function prepareStepCards(g: Ctx, clip: Story, manifest: Manifest | null, lang: Lang, w: number, h: number, format: Format, c: Pick<CardColors, 'ui' | 'mono'>, opts: { bare?: boolean; captions?: boolean; /** The link's choice over the story's `clip.textIn`. */ textIn?: TextIn } = {}): StepCards {
  const measure = (text: string, font: string) => { g.font = font; return g.measureText(text).width; };
  const brand = brandsDay(clip.day) ? brandBox(w, h, format, opts.captions) : null;
  const rows = clipSourceRows(g, clip, lang, w, h, format, c.mono, opts.captions, brand ? brand.w + brand.gap : 0);
  const shows = clipShows(clip);
  // A tall chart (dots, traces, circle of time) takes the box of its own proportions (ui/tall-chart.ts), the card
  // grows to hold it
  const kitOn = kitChartCard(clip);
  const shareOf = (st: Story['steps'][number]) => { const [layer, id] = (st.chart ?? '').split('.'), sr = st.chart ? manifest?.[layer]?.series?.find((x) => x.id === id) : undefined; return sr ? (kitOn ? boxedChart(sr, st.fx, lang, w, h, format, !!(st.fx as { quakeHistory?: { flames?: boolean } } | undefined)?.quakeHistory?.flames)?.share : undefined) ?? tallChart(sr, lang, w, h, format, kitOn)?.share : undefined; };
  const texts = cardTexts(clip, manifest, lang, chartOfManifest(manifest, lang, isBistro(clip)), !!opts.bare, shareOf);
  // A step that gives its card its own box in this format (fx.chartBox) keeps the card's text at its size (the box
  // scales the whole card; nothing is shrunk to a height first)... and its text at the step's own factor where the box
  // names one (`text`: the headline at its level of the hierarchy after the box's scale)
  texts.forEach((t, i) => { const box = (clip.steps[i]?.fx as { chartBox?: Record<string, { text?: number }> } | undefined)?.chartBox?.[format]; if (t && box) { (t as { freeH?: boolean }).freeH = true; if (box.text && box.text > 0) (t as { boost?: number }).boost = box.text; } });
  // The snow globe's card is measured in its own faces (clip.cardStyle)
  const { area: at, fits, sheetH, room } = fitCards(texts, w, h, format, isGlobeCard(clip) ? { ui: c.ui, mono: c.mono, chartFace: GLOBE_CHART_FACE } : c, measure, opts.captions, rows, shows, kitChartCard(clip), kitTextTopOf(clip.clip as { kitTextTop?: number; kitTextTopFor?: Partial<Record<Format, number>> } | undefined, format));
  // A clip in short lines keeps its line at the foot, so the 1:1's sheet stands above the line's place
  // (ui/clip-short.ts shortRoom), not on the source row under it.
  const area = at.sheet && clip.clip?.text === 'short' ? { ...at, bottom: Math.min(at.bottom, shortRoom(w, h, format, rows).bottom) } : at;
  return { area, fits, sheetH, room, w, h, format, rows, ...(opts.bare ? { bare: true } : {}), ...((opts.textIn ?? clip.clip?.textIn) === 'blur' ? { textIn: 'blur' as const } : {}) };
}

/** The step's chart drawn in its card: the image (for its cursor) and how far its turn in the lane has come. */
export interface CardChartNow { /** The card in the snow globe's style, its glass edge and its faces (ui/clip-overlay/snowglobe-card.ts). */ look?: 'snowglobe'; /** The boxed card's own top (px), from fx.chartBox[format].top. */ kitTopAt?: number; /** The card at the kit's size, left in the safe area (KIT_CARD). */ kit?: boolean; /** The kit's card with the roomier limits (KIT_CARD_ROOMY). */ roomy?: boolean; /** The story's own kit limits (`clip.kitCard`: 30 % x 35 % in 16:9) */ lims?: { wide: { w: number; h: number }; tall: { w: number; h: number; /** The tall card at the top of its band, under the legend, the map's middle left free */ at?: 'top'; /** its top at least this share of the frame's height (under the legend) */ y?: number } }; /** The kit card's own box on a step in 4:5 and 9:16 (fx.chartBox): its share of the frame's width, the corner it stands in ('tl' | 'tr'), and the y it starts under (the chapter's title). */ kitW?: number; kitAt?: 'tl' | 'tr' | 'tc'; kitTop?: number; /** The card stands on the lowest line it may reach (its bottom on the timeline's foot). */ kitBottom?: boolean; /** ... and the most of the frame's height it takes (a band at the top: the map keeps the rest). */ kitH?: number; img: CanvasImageSource & { width: number; height: number }; alpha: number; /** Another title crossfading over the series' own (k 0..1), fitted to its lines. */ title?: { text: string; k: number }; /** A second drawing crossfading over the first in the same place (k 0..1), the card's height eased between theirs */ img2?: { img: CanvasImageSource & { width: number; height: number }; k: number }; /** Another note crossfading over the series' own (k 0..1) */ note?: { text: string; k: number }; /** The bare card's own size in 4:5 and 16:9. */ scale?: number; /** The bare card's glass opacity (BARE_GLASS by default). */ glass?: number; /** The scaled card kept inside the frame (moved, or made smaller only if it must). */ fit?: boolean; /** A kit card of a tall form (dots, traces, circle of time) may grow to the safe band, limited by the kit's width only. */ tall?: boolean }

/** The step card's shape for its body text size (px): its corner radius and border width, half and a sixteenth of the
 *  body (a 16 px text: 8 px and 1 px; the Map Stories page's cards take it, in em of their text); the snow globe's card
 *  its own radius. */
export const CARD_SHAPE = { radius: 0.5, border: 0.0625 } as const;
export function cardShape(body: number, globe = false): { radius: number; border: number } {
  return { radius: body * (globe ? GLOBE_RADIUS : CARD_SHAPE.radius), border: Math.max(1, body * CARD_SHAPE.border) };
}

function drawFit(g: Ctx, fit: CardFit, r: Rect, c: CardColors, alpha: number, chart?: CardChartNow | null, glass = 1, textIn: TextMotion | null = null) {
  if (alpha <= 0) return;
  const globe = chart?.look === 'snowglobe';
  // WCAG AA on the glass card (its slate tint under the thin Inter Light dek measured ~3.2:1): a darker slate, >= 5:1
  if (globe) c = { ...c, muted: '#4a5563', secondary: '#4a5563' };
  const f = { ui: c.ui, mono: c.mono, ...(globe ? { chartFace: GLOBE_CHART_FACE } : {}) };
  const text = c.text, key = c.accent;
  const { radius, border } = cardShape(fit.body, globe);
  g.save();
  g.globalAlpha = alpha;
  g.textBaseline = 'top';
  g.globalAlpha = alpha * glass; g.fillStyle = c.panel; g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, radius); g.fill(); g.globalAlpha = alpha;
  if (globe) drawGlobeGlass(g, r, radius, fit.body, alpha);
  else { g.strokeStyle = c.border; g.lineWidth = border; g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, radius); g.stroke(); }
  const x = r.x + fit.padX, inner = r.w - 2 * fit.padX;
  let y = r.y + fit.padY;
  if (!fit.bare) { g.font = cardFont.no(fit.noPx, f); g.fillStyle = key; g.fillText(fit.no, x, y, inner); y += fit.noPx * 1.3 + fit.gap; }
  if (fit.title.length) {
    g.font = cardFont.title(fit.titlePx, f); g.fillStyle = text;
    for (const ln of fit.title) { g.fillText(ln, x, y + (fit.lh.title - fit.titlePx) / 2, inner); y += fit.lh.title; }
    y += fit.gap;
  }
  g.font = cardFont.text(fit.body, f); g.fillStyle = text;
  // fx.motion.text (ui/motion-text-draw.ts): the card coming in has its text enter unit by unit; at rest, as always
  const textTop = y;
  if (!drawMotionLines(g, fit.text, (k) => [x, textTop + k * fit.lh.text + (fit.lh.text - fit.body) / 2], 'left', cardFont.text(fit.body, f), c.panel, c.warm, textIn)) for (const [k, ln] of fit.text.entries()) g.fillText(ln, x, textTop + k * fit.lh.text + (fit.lh.text - fit.body) / 2, inner);
  y += fit.text.length * fit.lh.text;
  if (fit.sub.length) {
    y += fit.gap;
    const bx = x + fit.bar + fit.body * 0.7;
    g.fillStyle = key; g.fillRect(x, y, fit.bar, fit.sub.length * fit.lh.sub);
    g.font = cardFont.sub(fit.body, f); g.fillStyle = key;
    for (const ln of fit.sub) { g.fillText(ln, bx, y + (fit.lh.sub - fit.body) / 2, inner - bx + x); y += fit.lh.sub; }
  }
  // What the map at this level is used for, small and secondary, under the text.
  if (fit.use?.length) {
    y += fit.gap;
    g.font = cardFont.use(fit.usePx ?? fit.body, f); g.fillStyle = c.muted ?? c.secondary ?? text;
    for (const ln of fit.use) { g.fillText(ln, x, y + ((fit.lh.use ?? fit.body) - (fit.usePx ?? fit.body)) / 2, inner); y += fit.lh.use ?? fit.body; }
  }
  // The chart under the text, in its turn of the lane (after the camera has landed): its title, the drawing at the
  // card's full inner width (no taller than its box, at its own proportions: the card as tall as the drawing), its
  // note; the space kept meanwhile.
  const cr = chartRect(fit, r), ch = fit.chart;
  if (cr && ch && chart && chart.alpha > 0) {
    // Inside the card's glass while the card grows to hold it.
    g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, radius); g.clip();
    g.globalAlpha = alpha * Math.min(1, chart.alpha);
    let ty = cr.y - ch.gap - ch.title.length * ch.titlePx * 1.3;
    g.font = cardFont.chartTitle(ch.titlePx, f); g.fillStyle = text;
    const showsH = ch.showsH ?? 0;
    ty -= showsH;
    const swap = chart.title && chart.title.k > 0 ? chart.title : null, ty0 = ty, a0 = g.globalAlpha;
    if (swap) g.globalAlpha = a0 * (1 - swap.k);
    for (const ln of ch.title) { g.fillText(ln, x, ty + ch.titlePx * 0.15, inner); ty += ch.titlePx * 1.3; }
    if (swap) {
      // The other title in the same lines (greedy wrap; the last line squeezed by fillText's width if it must be).
      g.globalAlpha = a0 * swap.k;
      const lines: string[] = [];
      for (const word of swap.text.split(' ')) {
        const last = lines.length - 1;
        if (last >= 0 && last < ch.title.length - 1 && g.measureText(`${lines[last]} ${word}`).width > inner) lines.push(word);
        else if (last >= 0) lines[last] = `${lines[last]} ${word}`; else lines.push(word);
      }
      lines.forEach((ln, i) => g.fillText(ln, x, ty0 + i * ch.titlePx * 1.3 + ch.titlePx * 0.15, inner));
      g.globalAlpha = a0;
    }
    // The line under the title that says what the chart shows, in the small muted face, over the drawing
    if (ch.shows?.length) { g.font = cardFont.chartNote(ch.notePx, f); g.fillStyle = c.muted ?? c.secondary; ch.shows.forEach((ln, i) => g.fillText(ln, x, ty + ch.gap * 0.4 + i * ch.notePx * 1.35 + ch.notePx * 0.175, inner)); }
    const a1 = g.globalAlpha, two = chart.img2 && chart.img2.k > 0 ? chart.img2 : null;
    const { iw, ih: ih1 } = imageFit(chart.img, cr.w, cr.h);
    if (two) g.globalAlpha = a1 * (1 - two.k);
    g.drawImage(chart.img, cr.x + (cr.w - iw) / 2, cr.y, iw, ih1);
    lastChart = { ...onCanvas(g, cr.x + (cr.w - iw) / 2, cr.y, iw, ih1), alpha: a1 * (two ? 1 - two.k : 1) };
    let ih = ih1;
    if (two) {
      // The second drawing over the first, at the card's top of the chart, the note under the taller of the two as
      // they cross
      const f2 = imageFit(two.img, cr.w, cr.h);
      g.globalAlpha = a1 * two.k; g.drawImage(two.img, cr.x + (cr.w - f2.iw) / 2, cr.y, f2.iw, f2.ih); g.globalAlpha = a1;
      lastChart.second = { ...onCanvas(g, cr.x + (cr.w - f2.iw) / 2, cr.y, f2.iw, f2.ih), alpha: a1 * two.k };
      ih = ih1 + (f2.ih - ih1) * two.k;
    }
    g.font = cardFont.chartNote(ch.notePx, f); g.fillStyle = c.muted ?? c.secondary;
    const nswap = chart.note && chart.note.k > 0 ? chart.note : null;
    if (nswap) g.globalAlpha = a1 * (1 - nswap.k);
    ch.note.forEach((ln, i) => g.fillText(ln, x, cr.y + ih + ch.gap + i * ch.notePx * 1.35 + ch.notePx * 0.175, inner));
    if (nswap) {
      g.globalAlpha = a1 * nswap.k;
      const lines: string[] = [];
      for (const word of nswap.text.split(' ')) {
        const last = lines.length - 1;
        if (last >= 0 && last < Math.max(1, ch.note.length) - 1 && g.measureText(`${lines[last]} ${word}`).width > inner) lines.push(word);
        else if (last >= 0) lines[last] = `${lines[last]} ${word}`; else lines.push(word);
      }
      lines.forEach((ln, i) => g.fillText(ln, x, cr.y + ih + ch.gap + i * ch.notePx * 1.35 + ch.notePx * 0.175, inner));
      g.globalAlpha = a1;
    }
  }
  g.restore();
}

/** Where the chart drawing itself stood on the canvas in the last drawStepCard, in canvas pixels after the context's
 *  transform, with its alpha (and the second drawing's while two cross). Read by the frame (draw-clip-frame.ts), which
 *  publishes it as globalThis.__clipChart; nothing is drawn differently. */
export interface ChartRect { x: number; y: number; w: number; h: number; alpha: number; second?: { x: number; y: number; w: number; h: number; alpha: number } }
let lastChart: ChartRect | null = null;
export const resetChartRect = () => { lastChart = null; };
export const chartRectNow = (): ChartRect | null => lastChart;
function onCanvas(g: Ctx, x: number, y: number, w: number, h: number) {
  const m = typeof (g as { getTransform?: unknown }).getTransform === 'function' ? (g as unknown as CanvasRenderingContext2D).getTransform() : null;
  if (!m) return { x, y, w, h };
  const px = (u: number, v: number) => [m.a * u + m.c * v + m.e, m.b * u + m.d * v + m.f];
  const [x0, y0] = px(x, y), [x1, y1] = px(x + w, y + h);
  return { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) };
}

/** The drawing fitted into a box `bw` x `bh`: the box's full width at its own proportions, no taller than the box. */
export const imageFit = (img: { width: number; height: number }, bw: number, bh: number) => {
  const k = Math.min(bw / img.width, bh / img.height);
  return { iw: img.width * k, ih: img.height * k };
};

/** Where step `i`'s card stands and how tall it is as drawn. The chart's part of the card is there only while its
 *  chart is (`chart`, its turn in the lane): the card grows with the chart's fade in and gives the room back with its
 *  fade out, and none at all in a step whose chart never shows; a drawing lower than its box takes only its own
 *  height. A bare card (the chart alone) is drawn whole, with its chart. */
export function shownRect(s: StepCards, i: number, chart: CardChartNow | null): Rect {
  const r = rectOf(s, i), fit = s.fits[i], ch = fit?.chart;
  if (!ch) return r;
  const ihOf = (img: { width: number; height: number }) => imageFit(img, r.w - 2 * fit.padX, ch.boxH).ih;
  // The drawing's height eased between the two charts' as they cross
  const low = chart ? ch.boxH - (chart.img2 && chart.img2.k > 0 ? ihOf(chart.img) + (ihOf(chart.img2.img) - ihOf(chart.img)) * chart.img2.k : ihOf(chart.img)) : 0;
  const a = s.bare ? 1 : chart ? Math.max(0, Math.min(1, chart.alpha)) : 0;
  const cut = a * low + (1 - a) * ch.block;
  if (cut <= 0) return r;
  // 16:9 centres its card in the frame's height, the 1:1 stands it on the foot, the top formats hang it from the top.
  return { ...r, h: r.h - cut, y: s.area.top ? r.y : s.area.sheet ? r.y + cut : r.y + cut / 2 };
}

/** Where step `i`'s card is drawn in its frame. */
export const rectOf = (s: StepCards, i: number): Rect => cardRect(s.area, s.h, s.format, s.fits[i].h, s.fits[i].lead);

/** The card of step `i`, `age` seconds into it. The previous card fades out over the first half of `CARD_FADE`, then
 *  this one fades in over the second half, never two texts in the box at once (the first step's fades in from nothing).
 *  `fade` false (reduced motion): the cards swap at once. */
export function cardAlphas(age: number, first: boolean, fade = true): { prev: number; now: number } {
  if (!fade) return { prev: 0, now: 1 };
  const half = CARD_FADE / 2;
  if (first) return { prev: 0, now: Math.max(0, Math.min(1, age / half)) };
  return { prev: Math.max(0, Math.min(1, 1 - age / half)), now: Math.max(0, Math.min(1, (age - half) / half)) };
}

/** `dim`: how much of the card shows while the 9:16 big words take its place (ui/clip-overlay.ts: out before they come). */
/** A bare chart card's glass opacity and, in 4:5 and 16:9, its size. */
// The bare chart's glass from the band every chart keeps, CHART_GLASS in ui/clip-theme.ts.
export const BARE_GLASS = CHART_GLASS.bare, BARE_SCALE = 0.72;

/** The video kit's chart card. 16:9: at most 26 % of the frame's width and 32 % of its height, with its title and axes;
 *  4:5 and 9:16: at most 65 % of the width and 32 % of the height. Its text keeps its minimum (the title as the cue,
 *  the years and values at 18 px at 1080p): what does not fit is cut from the card (a shorter title, an annotation),
 *  never shrunk. */
/** The boost of a kit card's text in the top formats: the clip's own per format (`kitTextTopFor`), else its one factor. */
export const kitTextTopOf = (c: { kitTextTop?: number; kitTextTopFor?: Partial<Record<Format, number>> } | undefined, format: Format) => c?.kitTextTopFor?.[format] ?? c?.kitTextTop ?? 0;
export const KIT_CARD = { wide: { w: 0.26, h: 0.32 }, tall: { w: 0.72, h: 0.36 } } as const;
/** A chart card with a headline, a "what it shows" line and a dek of its own (the bistro theme) is taller than the
 *  kit's 32 % of the height allows without shrinking its drawing to a sliver (8 % of the width in 16:9): it may take
 *  more of the height (the room the step leaves it, the legend above and the cue below, still decides: drawStepCard),
 *  and 30 % of the width. */
export const KIT_CARD_ROOMY = { wide: { w: 0.3, h: 0.58 }, tall: { w: 0.8, h: 0.42 } } as const;
export function kitCardScale(frame: { w: number; h: number; format: string }, card: { w: number; h: number }, roomy = false, own?: { wide: { w: number; h: number }; tall: { w: number; h: number } }): number {
  const lims = own ?? (roomy ? KIT_CARD_ROOMY : KIT_CARD), lim = frame.format === '16x9' ? lims.wide : lims.tall;
  return Math.min((lim.w * frame.w) / card.w, (lim.h * frame.h) / card.h);
}

/** Returns the card's rect as drawn on screen (none drawn: undefined), for what must keep clear of it (the hero figure). */
/** The lowest the top-left legend reaches on this step (px, with its gap); 0 = none. Set per frame by draw-clip-frame.
 */
let cardTopMin = 0;
export function setCardTopMin(px: number) { cardTopMin = Number.isFinite(px) && px > 0 ? px : 0; }
/** The highest the cue box reaches on this step, less a gap (px); 0 = none. Set per frame by draw-clip-frame in the
 * tall formats. */
let cardBottomMax = 0;
export function setCardBottomMax(px: number) { cardBottomMax = Number.isFinite(px) && px > 0 ? px : 0; }
export const cardBottomMaxNow = () => cardBottomMax;
export function drawStepCard(g: Ctx, s: StepCards, i: number, age: number, c: CardColors, fade = true, blur = false, chart: CardChartNow | null = null, dim = 1): Rect | undefined {
  const fit = s.fits[i];
  if (dim <= 0) return undefined;
  if (s.bare) {
    // The chart alone (no step text): its card comes and goes with the chart's turn in the lane.
    const a = fit?.chart && chart ? Math.min(1, chart.alpha) * dim : 0;
    if (!fit || a <= 0) return undefined;
    // The chart's card glass at BARE_GLASS, the map seen through it (blurred under it in the export), and in 4:5 and
    // 16:9 the card at BARE_SCALE of its size, held at the corner nearest the frame's edges so it stays inside the
    // safe area; 9:16 keeps its size.
    const r0 = shownRect(s, i, chart);
    if (chart?.kit) {
      const top = Math.max(s.area.y, cardTopMin), bottom = cardBottomMax > 0 ? Math.min(s.room.bottom, cardBottomMax) : s.room.bottom;
      // A step may give the card its own box in the tall formats (fx.chartBox: a share of the width, in a top corner,
      // under the chapter's title)
      const boxed = s.format !== '16x9' && !!chart.kitW && chart.kitW > 0, top1 = chart.kitTopAt !== undefined ? Math.max(s.area.y * 0.5, chart.kitTopAt) : Math.max(top, chart.kitTop ?? 0);   // Fx.chartBox[format].top, a step's own top
      // in 16:9 a step's box only widens the card where it stands (the left of the safe area), e.g. the seismograms
      const wider = s.format === '16x9' && !!chart.kitW && chart.kitW > 0;
      const kitK = boxed ? Math.min((chart.kitW! * s.w) / r0.w, chart.kitH && chart.kitH > 0 ? (chart.kitH * s.h) / r0.h : Infinity) : wider ? Math.min((chart.kitW! * s.w) / r0.w, chart.kitH && chart.kitH > 0 ? (chart.kitH * s.h) / r0.h : Infinity) : chart.tall ? ((s.format === '16x9' ? KIT_CARD.wide.w : KIT_CARD.tall.w) * s.w) / r0.w : kitCardScale(s, r0, chart.roomy, chart.lims), k = Math.min(kitK, Math.max(0.3, (bottom - top1) / r0.h));
      const w = r0.w * k, h = r0.h * k;
      const x = boxed ? (chart.kitAt === 'tr' ? s.w - s.area.x - w : chart.kitAt === 'tc' ? (s.w - w) / 2 : s.area.x) : s.format === '16x9' ? s.area.x : (s.w - w) / 2, y = boxed ? top1 : s.format !== '16x9' && chart.lims?.tall.at === 'top' ? Math.max(top1, (chart.lims.tall.y ?? 0) * s.h) : chart.kitBottom ? Math.max(top1, bottom - h) : Math.min(Math.max(top1, (top1 + bottom) / 2 - h / 2), Math.max(top1, bottom - h));
      const r = { x, y, w, h };
      if (blur && a > 0.5) blurUnder(g, r, fit.body * k, cardShape(fit.body, chart.look === 'snowglobe').radius * k);
      g.save(); g.translate(x, y); g.scale(k, k); g.translate(-r0.x, -r0.y);
      drawFit(g, fit, r0, c, a, { ...chart!, alpha: 1 }, chart?.glass ?? BARE_GLASS);
      g.restore();
      return r;
    }
    let k = s.format === '9x16' ? 1 : chart?.scale ?? BARE_SCALE;
    let ax = r0.x + r0.w / 2 < s.w / 2 ? r0.x : r0.x + r0.w, ay = r0.y + r0.h / 2 < s.h / 2 ? r0.y : r0.y + r0.h;
    if (chart?.fit && k !== 1) {
      // A large card stays inside the frame: from the safe top to the source row, never wider than the safe width;
      // its anchor moved so its top lands in that band.
      const top = s.area.y, bottom = s.room.bottom, right = s.w - s.area.x;
      k = Math.min(k, (bottom - top) / r0.h, (right - s.area.x) / r0.w);
      ax = r0.x;
      const hk = r0.h * k, y = Math.min(Math.max(top, (top + bottom) / 2 - hk / 2), bottom - hk);
      ay = (y - r0.y * k) / (1 - k);
    }
    const r = { x: ax + (r0.x - ax) * k, y: ay + (r0.y - ay) * k, w: r0.w * k, h: r0.h * k };
    if (blur && a > 0.5) blurUnder(g, r, fit.body * k, fit.body * 0.5 * k);
    g.save(); g.translate(ax, ay); g.scale(k, k); g.translate(-ax, -ay);
    drawFit(g, fit, r0, c, a, { ...chart!, alpha: 1 }, chart?.glass ?? BARE_GLASS);
    g.restore();
    return r;
  }
  // A card that waits (the first step's `cardAfter`): nothing yet.
  if (!fit || age < 0) return undefined;
  // In the focus-in mode the new card sharpens from a blur as it comes in (a short fade under reduced motion).
  const focus = s.textIn === 'blur' ? cardFocus(age, i === 0, fade, s.h) : null;
  const a = focus ?? cardAlphas(age, i === 0, fade);
  const prev = a.prev > 0 && i > 0 ? s.fits[i - 1] : undefined;
  // The card going out: its chart's turn ended before its step did (the chart never leaves its step), so no room.
  const prevRect = prev ? shownRect(s, i - 1, null) : null, now = shownRect(s, i, chart);
  // Only the card on screen has its glass blurred: the old one's while it leaves, the new one's once it comes.
  if (blur && prev && prevRect && a.prev * dim > 0.5) blurUnder(g, prevRect, prev.body, prev.body * 0.5);
  if (blur && a.now * dim > 0.5) blurUnder(g, now, fit.body, fit.body * 0.5);
  if (prev && prevRect) drawFit(g, prev, prevRect, c, a.prev * dim);
  const shown = a.now * dim > 0 ? now : prev && prevRect ? prevRect : undefined;
  const soft = focus && 'filter' in g ? focusFilter(focus.blur) : 'none';
  // fx.motion.text: the text's clock starts when the old card has left (half of CARD_FADE; at once on the first card)
  const tm = textMotionNow(), textIn = tm ? { ...tm, age: tm.age - (i === 0 || !fade ? 0 : CARD_FADE / 2) } : null;
  if (soft === 'none') { drawFit(g, fit, now, c, a.now * dim, chart, 1, textIn); return shown; }
  g.save(); g.filter = soft; drawFit(g, fit, now, c, a.now * dim, chart, 1, textIn); g.restore();
  return shown;
}
