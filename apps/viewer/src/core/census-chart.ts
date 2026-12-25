// The censuses as points on a true time line ('census' form). A census counts the population on one day every ten-odd
// years: a dot per census, its value written beside it, no line between (nothing was measured in between), the years
// with no traced value left out of the drawing (null over wrong; the table says "-"). The censuses whose definition
// breaks the series are starred (`star`), the footnote (`note`) written under the axis; the ones the story speaks of
// lit (`lit`); the Landsat epoch on screen a faint vertical mark (`mark`). Pure: ui/ChartMore.tsx draws it,
// ui/clip-overlay.ts picks the mark on the clip's clock.
import type { Series } from '@orizont3d/data/manifest';
import type { Epoch, SatelliteLook } from './satellite-epochs';
import type { Story } from './stories';

/** The drawing's own width (the charts' 300) and its label metrics: the mono text runs about 0.6 em a character
 *  (wider than the span chart's 0.52, the digits of a mono font are a full cell). */
export const CENSUS_W = 300;
export const charWidth = (fs: number) => fs * 0.6;

export interface CensusPoint { year: number; value: number; lit: boolean; star: boolean }

/** The censuses with a value, in time order. */
export function censusPoints(series: Pick<Series, 'x' | 'values' | 'lit' | 'star'>): CensusPoint[] {
  const lit = new Set((series.lit ?? []).map(Number)), star = new Set((series.star ?? []).map(Number));
  return series.x.map((x, i) => ({ year: Number(x), value: series.values[i] }))
    .filter((p): p is { year: number; value: number } => Number.isFinite(p.year) && typeof p.value === 'number' && Number.isFinite(p.value))
    .sort((a, b) => a.year - b.year)
    .map((p) => ({ ...p, lit: lit.has(p.year), star: star.has(p.year) }));
}

export interface Box { x0: number; x1: number; y0: number; y1: number }
export interface CensusLabel { text: string; x: number; y: number; anchor: 'start' | 'middle' | 'end'; box: Box; lit: boolean }
export interface CensusLayout {
  h: number; L: number; R: number; T: number; B: number; fs: number;
  dots: { year: number; cx: number; cy: number; lit: boolean }[];
  labels: CensusLabel[];
  ticks: { text: string; x: number; anchor: 'start' | 'middle' | 'end' }[];
  mark: { x: number; label: { text: string; x: number; y: number; anchor: 'start' | 'end' } } | null;
  note: { text: string; y: number } | null;
}

const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** A text's box and anchor, centred on `x` unless that would cross the drawing's edges (then flush to the edge). */
function placed(text: string, x: number, y: number, fs: number, L: number, R: number): { x: number; anchor: 'start' | 'middle' | 'end'; box: Box } {
  const w = text.length * charWidth(fs);
  if (x - w / 2 < L) return { x: L, anchor: 'start', box: { x0: L, x1: L + w, y0: y - fs * 0.8, y1: y + fs * 0.2 } };
  if (x + w / 2 > R) return { x: R, anchor: 'end', box: { x0: R - w, x1: R, y0: y - fs * 0.8, y1: y + fs * 0.2 } };
  return { x, anchor: 'middle', box: { x0: x - w / 2, x1: x + w / 2, y0: y - fs * 0.8, y1: y + fs * 0.2 } };
}

/** The geometry of the chart at label size `fs` (the drawing's units; 9 in the app, more in the clip): the scale from
 *  zero (a population read by the dots' heights), x on the calendar (1966 to 1977 is 11 years, 2011 to 2021 ten),
 *  each value above its dot, moved under it when it would meet the one before; the mark's label in a row of its own
 *  at the top, so it never meets a value. */
export function censusLayout(series: Pick<Series, 'x' | 'values' | 'lit' | 'star' | 'mark' | 'note'>, fmt: (v: number) => string, fs = 9, noteText?: string): CensusLayout {
  const k = fs / 9, W = CENSUS_W, L = 8, R = W - 8;
  const pts = censusPoints(series);
  const note = noteText ?? null;
  const T = 34 * k, plot = 72, B = T + plot, tickY = B + 14 * k, h = Math.round(tickY + (note ? 16 * k : 4 * k) + 2);
  const years = [...pts.map((p) => p.year), ...(series.mark ? [series.mark.x] : [])];
  const lo = years.length ? Math.min(...years) : 0, hi = years.length ? Math.max(...years) : 1;
  // A few years' room at each end, so a dot's label centres on it rather than leaning on the edge.
  const pad = Math.max(2, (hi - lo) * 0.06), a = lo - pad, b = hi + pad;
  const xOf = (year: number) => L + ((year - a) / Math.max(1e-9, b - a)) * (R - L);
  const max = Math.max(1, ...pts.map((p) => p.value));
  const yOf = (v: number) => B - (v / max) * (B - T);
  const dots = pts.map((p) => ({ year: p.year, cx: xOf(p.year), cy: yOf(p.value), lit: p.lit }));
  const labels: CensusLabel[] = [];
  pts.forEach((p, i) => {
    const text = `${fmt(p.value)}${p.star ? '*' : ''}`;
    const above = placed(text, dots[i].cx, dots[i].cy - 5 * k, fs, L, R);
    const prev = labels[labels.length - 1];
    // Under its dot when it would meet the label before (and there is room above the axis), else above as drawn.
    const below = placed(text, dots[i].cx, dots[i].cy + 13 * k, fs, L, R);
    const use = prev && overlaps(prev.box, above.box) && below.box.y1 < B - 1 && !overlaps(prev.box, below.box) ? { ...below, y: dots[i].cy + 13 * k } : { ...above, y: dots[i].cy - 5 * k };
    labels.push({ text, x: use.x, y: use.y, anchor: use.anchor, box: use.box, lit: p.lit });
  });
  const ticks = pts.map((p) => { const t = placed(String(p.year), xOf(p.year), tickY, fs, L, R); return { text: String(p.year), x: t.x, anchor: t.anchor }; });
  let mark: CensusLayout['mark'] = null;
  if (series.mark) {
    const mx = xOf(series.mark.x), w = series.mark.label.length * charWidth(fs);
    // The label beside the line, on the side with room: to its left near the right edge, else to its right.
    const left = mx + 4 * k + w > R;
    mark = { x: mx, label: { text: series.mark.label, x: left ? mx - 4 * k : mx + 4 * k, y: 12 * k, anchor: left ? 'end' : 'start' } };
  }
  return { h, L, R, T, B, fs, dots, labels, ticks, mark, note: note ? { text: note, y: h - 4 * k } : null };
}

/** Whether any two of the chart's texts meet (values, years, the mark's label): a test of the layout, not drawn. */
export function censusCollisions(lay: CensusLayout): number {
  const boxes: Box[] = lay.labels.map((l) => l.box);
  const fs = lay.fs, tickY = lay.B + 14 * (fs / 9);
  for (const t of lay.ticks) { const w = t.text.length * charWidth(fs), x0 = t.anchor === 'start' ? t.x : t.anchor === 'end' ? t.x - w : t.x - w / 2; boxes.push({ x0, x1: x0 + w, y0: tickY - fs * 0.8, y1: tickY + fs * 0.2 }); }
  if (lay.mark) { const m = lay.mark.label, w = m.text.length * charWidth(fs), x0 = m.anchor === 'start' ? m.x : m.x - w; boxes.push({ x0, x1: x0 + w, y0: m.y - fs * 0.8, y1: m.y + fs * 0.2 }); }
  let n = 0;
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (overlaps(boxes[i], boxes[j])) n++;
  return n;
}

/** The label of the mark at a Landsat epoch, the same words as the frame's own ("Landsat · 2025"). */
export const epochMark = (year: number) => ({ x: year, label: `Landsat · ${year}` });

/** The Landsat years a step shows, in its order (core/satellite-epochs.ts: its `years`, else every epoch oldest first);
 *  none on a step without the satellite. */
export function stepEpochYears(st: Pick<Story['steps'][number], 'fx'>, epochs: Pick<Epoch, 'year'>[]): number[] {
  const f = (st.fx as { satellite?: SatelliteLook } | undefined)?.satellite;
  if (!f?.enabled) return [];
  return f.years?.length ? f.years.filter((y) => epochs.some((e) => e.year === y)) : epochs.map((e) => e.year).sort((a, b) => a - b);
}

/** The epoch in front at a frame of satelliteAt (the last layer at least half as opaque as the first), or null. */
export function frontYear(r: { layers: { year: number; opacity: number }[] } | null): number | null {
  if (!r?.layers.length) return null;
  const op = r.layers[0].opacity;
  let front = 0;
  for (let i = 0; i < r.layers.length; i++) if (r.layers[i].opacity >= 0.5 * op) front = i;
  return r.layers[front].year;
}
