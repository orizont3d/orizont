// A tall chart (the dots, the seismograms, the circle of time) was scaled
// down into a card of fixed height until its text was unreadable. Now the card grows to the chart's own proportions:
// the drawing's box is as tall as the chart is (its share of the card's width), limited only by the card's room; when
// that room is short the chart's ROW SPACING is tightened first (rowK, down to 0.6), never its text. Prepared once per
// (series, frame) and used by both the card's layout (clip-card.ts) and the chart's raster (clip-overlay/prepare-charts.ts),
// so the box and the image agree.
import type { Series } from '@orizont3d/data/manifest';
import type { Lang } from '../core/types';
import type { Format } from '../core/series-cards';
import { CHART_SHARE, CHART_SHARE_TOP, cardArea, minPx } from './clip-layout';
import { svgOf } from './chart-image';

/** The chart box may take this share of the card's room (the rest: its text, title and dek). */
export const TALL_BOX = 0.6;
const ROW_MIN = 0.6;
/** The forms that grow (also in the video kit's chart cards). */
export const TALL_FORMS = ['dots', 'traces', 'radialTime'];
/** The kit card's room for the box: the safe band, less its title and dek. */
export const TALL_BOX_KIT = 0.7;

export interface TallChart { /** height over width of the drawing at `rowK` */ aspect: number; rowK: number; /** the box's height as a share of the card's width (CardText.chart.share) */ share: number; /** the raster's width in px */ width: number; /** the chart's text size in the frame, px (width of the card's drawing over the drawing's 300 units) */ textPx: number }

const aspectOf = (series: Series, lang: Lang, least: number, width: number, rowK: number) => {
  const svg = svgOf({ ...series, rowK } as Series, lang, Math.max(9, (least * 300) / width));
  const box = svg.match(/viewBox="([\d.\s-]+)"/)?.[1].split(/\s+/).map(Number);
  return box && box.length === 4 && box[2] > 0 ? box[3] / box[2] : 0;
};

/** Whether the series is tall for its card in this frame (its natural box over the default share) and, if so, its box
 *  and the row spacing that fits the card's room; null for a chart of the usual proportions. */
export function tallChart(series: Series, lang: Lang, w: number, h: number, format: Format, kit = false): TallChart | null {
  if (!TALL_FORMS.includes(series.form ?? '')) return null;
  const area = cardArea(w, h, format), width = Math.round(area.w - 2 * area.base);
  // the kit's chart is drawn at 18 px at 1080p after its scale (the same least as ui/clip-overlay/prepare-charts.ts)
  const kitK = Math.min(1, ((format === '16x9' ? 0.26 : 0.72) * w) / Math.max(1, area.w));
  const least = kit ? (18 / Math.max(0.2, kitK) * Math.min(w, h)) / 1080 : minPx(w, h);
  const usual = (area.top ? CHART_SHARE_TOP : CHART_SHARE) * area.w / width;
  const maxBox = ((kit ? TALL_BOX_KIT : TALL_BOX) * area.maxH) / width;
  let rowK = 1, aspect = aspectOf(series, lang, least, width, 1);
  if (!(aspect > usual)) return null;
  // tighten the rows (bisection) until the box fits the room; a chart whose rows do not move (the circle) keeps its size
  if (aspect > maxBox) {
    let lo = ROW_MIN, hi = 1;
    if (aspectOf(series, lang, least, width, lo) >= aspect - 1e-9) { rowK = 1; }
    else { for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (aspectOf(series, lang, least, width, m) > maxBox) hi = m; else lo = m; } rowK = lo; aspect = aspectOf(series, lang, least, width, rowK); }
  }
  // a chart still taller than the room at the tightest rows (more stations than the card can hold) takes the room and no more
  return { aspect, rowK, share: (Math.min(aspect, Math.max(usual, maxBox)) * width) / area.w, width, textPx: least };
}

/** A step that gives its chart card its own box in a format (fx.chartBox: a
 *  share of the frame's width and height) gets its chart DRAWN FOR THAT BOX, so its labels come out at the chart
 *  level of the hierarchy (CHART_LABEL_PX at 1080) once the card stands there, and the card holds no empty room:
 *  the seismograms wider in their own units (compact in 4:5 and 9:16), the circle of the years with its legend under
 *  it across the box's width. One recipe for the raster (prepare-charts.ts) and for the card's layout (clip-card.ts). */
export const CHART_LABEL_PX = 16.8;
/** The forecast and the years drawn for a room over the kit card's scale (~0.77), so their text clears 16 px at
 *  1080 and the card grows to hold them (it replaces a fixed 4:5 height). */
const KIT_45 = 0.76;
export function boxedChart(series: Series, fx: unknown, lang: Lang, w: number, h: number, format: Format, flames = false): { own: Series; minFont: number; aspect: number; share: number; width: number } | null {
  const box = (fx as { chartBox?: Record<string, { w?: number; h?: number }> } | undefined)?.chartBox?.[format];
  if (!box?.w || !['traces', 'radialTime', 'meteo', 'year'].includes(series.form ?? '')) return null;
  // The year and the forecast are drawn for their box in 4:5 and 9:16; in 16:9 the box's own size and text factor
  // hold them (a drawing of the box's proportions there grew the card past the frame and moved the line, R1)
  const area = cardArea(w, h, format), width = Math.round(area.w - 2 * area.base), unit = Math.min(w, h) / 1080;
  const fw = box.w * w * 0.94, label = CHART_LABEL_PX * unit, tall = format !== '16x9';
  let own: Series, minFont = 9;
  if (series.form === 'year') {
    const tight = tall ? { yearRow: 16, yearTop: 32 } : {};
    const natural = svgOf({ ...series, ...tight } as Series, lang, minFont).match(/viewBox="([\d.\s-]+)"/)?.[1].split(/\s+/).map(Number);
    const roomH = Math.max(80 * unit, (box.h ?? 0.3) * h - 150 * unit) / (format === '4x5' ? KIT_45 : 1);
    if (!natural || natural.length !== 4 || !(natural[3] > 0)) return null;
    own = { ...series, ...tight, yearVW: Math.min(900, Math.max(natural[2], (natural[3] * width) / roomH)) } as unknown as Series;
  } else if (series.form === 'meteo') {
    // The forecast's columns spread over the box: the drawing as wide as the box's own proportions ask for
    // (its height fixed by its rows), never narrower than its own 420 units
    const natural = svgOf(series, lang, minFont).match(/viewBox="([\d.\s-]+)"/)?.[1].split(/\s+/).map(Number);
    const roomH = Math.max(80 * unit, (box.h ?? 0.3) * h - 150 * unit) / (format === '4x5' ? KIT_45 : 1);
    if (natural && natural.length === 4 && natural[3] > 0) own = { ...series, meteoVW: Math.min(1000, Math.max(natural[2], (natural[3] * width) / roomH)) } as unknown as Series;
    else return null;
  } else if (series.form === 'traces') own = { ...series, rowK: Math.min(0.7, (series as { rowK?: number }).rowK ?? 1), wideK: Math.max(1, (9 * fw) / (300 * label)), ...(tall ? { compact: true } : {}) } as Series;
  else {
    // the circle: 248 units of drawing and 7.33 per unit of type for the legend's rows; the type's size so the legend
    // is at the label size when the drawing fills the box's height, the drawing as wide as the box at that scale
    const imgH = Math.max(120 * unit, (box.h ?? 0.5) * h - 70 * unit);
    minFont = Math.max(9, imgH / label > 8 ? 248 / (imgH / label - 7.33) : 9);
    own = { ...series, glow: flames, stackW: Math.max(224, 24.6 * minFont + 16, Math.min((fw * minFont) / label, 41 * minFont)) } as Series;
  }
  const svg = svgOf(own, lang, minFont), vb = svg.match(/viewBox="([\d.\s-]+)"/)?.[1].split(/\s+/).map(Number);
  const aspect = vb && vb.length === 4 && vb[2] > 0 ? vb[3] / vb[2] : 0;
  return aspect > 0 ? { own, minFont, aspect, share: (aspect * width) / area.w, width } : null;
}
