// The geometry of a 'grouped' chart with printed values, pure, in the
// chart's viewBox units (W wide). The row label column is as wide as its longest label measured (0.6 em a character, a little over the sans' digits),
// with 8 units to the bars; a chart of one row whose range is already in its title has no label column (`rowLabels: false`). Tested on every grouped
// chart of every manifest: no label box meets a bar box.
import type { Series } from '@orizont3d/data/manifest';
import type { Lang } from './types';

export type Box = { x: number; y: number; w: number; h: number };
export const CHAR_EM = 0.6;

export function groupedLayout(series: Pick<Series, 'x' | 'values' | 'values2' | 'showValues' | 'directLabels' | 'keys' | 'grow' | 'unit'> & { rowLabels?: boolean }, W: number, minFont = 9, text: (v: number | null, i: number, which: 'a' | 'b') => string = (v) => String(v ?? '')) {
  const vals = !!series.showValues, fs = Math.max(9, minFont), k = vals ? fs / 9 : 1;
  const rowH = vals ? 30 * k : 18, top = vals ? 4 : 3;
  const labels = series.rowLabels === false ? [] : series.x.map((x) => String(x));
  const labelW = labels.length ? Math.max(...labels.map((t) => t.length)) * CHAR_EM * fs : 0;
  const left = vals ? (labels.length ? 2 + labelW + 8 : 4) : 4;
  const bw = vals ? W - left - (series.directLabels ? 128 : 64) * k : W - 130;
  const a = series.values.map((v) => (typeof v === 'number' ? v : null)), b = (series.values2 ?? []).map((v) => (typeof v === 'number' ? v : null));
  const max = Math.max(1e-9, ...a.map((x) => x ?? 0), ...b.map((x) => x ?? 0)), grow = series.grow ?? 1;
  const len = (v: number | null) => Math.max(1, ((v ?? 0) / max) * bw * grow);
  const rows = a.map((v, i) => {
    const y0 = top + i * rowH;
    const label: Box | null = labels.length ? { x: 2, y: y0 + 14 * k - fs * 0.8, w: labels[i].length * CHAR_EM * fs, h: fs } : null;
    const barA: Box = { x: left, y: y0 + 2, w: len(v), h: 9 * k }, barB: Box = { x: left, y: y0 + 14 * k, w: len(b[i]), h: 9 * k };
    const tA = text(v, i, 'a'), tB = text(b[i], i, 'b');
    const valA: Box = { x: barA.x + barA.w + 4, y: y0 + 10 * k - fs * 0.8, w: tA.length * CHAR_EM * fs, h: fs }, valB: Box = { x: barB.x + barB.w + 4, y: y0 + 22 * k - fs * 0.8, w: tB.length * CHAR_EM * fs, h: fs };
    return { label, labelText: labels[i] ?? '', barA, barB, valA, valB, tA, tB };
  });
  return { vals, fs, k, rowH, top, left, bw, len, rows, h: 6 + a.length * rowH };
}

export const meets = (p: Box, q: Box) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
export type GroupedLang = Lang;
