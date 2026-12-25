// The legend model: one entry per class with its range as text and its count, and the "no data" entry kept apart.
// Pure and language-aware; the UI draws it and the table alternative reads the same numbers.
import { classOf } from './classify';
import { NO_DATA_FILL } from './ramps';

export type LegendLang = 'en' | 'ro';

export interface LegendClass { index: number; color: string; from: number; to: number; count: number; text: string; lastClass: boolean }
export interface LegendNoData { color: string; count: number; text: string }
export interface Legend {
  classes: LegendClass[];
  /** Always present, even with a count of 0, and never a class: it is drawn apart and never colored like a value. */
  noData: LegendNoData;
  /** Rows that were counted: classes + no data = total. */
  total: number;
  /** One sentence for a screen reader. */
  summary: string;
}

const LOCALE: Record<LegendLang, string> = { en: 'en-US', ro: 'ro-RO' };

/** The fewest decimals (0 to 6) that keep every edge distinct and within 1 % of the narrowest class of what is printed. */
export function decimalsFor(breaks: readonly number[]): number {
  const widths = breaks.slice(1).map((b, i) => b - breaks[i]).filter((w) => w > 0);
  const tol = widths.length ? Math.min(...widths) * 0.01 : 0;
  for (let d = 0; d <= 6; d++) {
    const r = breaks.map((b) => Number(b.toFixed(d)));
    const distinct = breaks.every((b, i) => i === 0 || b <= breaks[i - 1] || r[i] > r[i - 1]);
    if (distinct && breaks.every((b, i) => Math.abs(b - r[i]) <= tol)) return d;
  }
  return 6;
}

export function formatNumber(v: number, decimals: number, lang: LegendLang): string {
  return new Intl.NumberFormat(LOCALE[lang], { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: true }).format(v);
}

export function rangeText(from: number, to: number, last: boolean, decimals: number, lang: LegendLang): string {
  const a = formatNumber(from, decimals, lang), b = formatNumber(to, decimals, lang);
  if (lang === 'ro') return last ? `de la ${a} la ${b}` : `de la ${a} până sub ${b}`;
  return last ? `${a} to ${b}` : `${a} to under ${b}`;
}

export function buildLegend(values: readonly (number | null | undefined)[], breaks: readonly number[], colors: readonly string[], lang: LegendLang): Legend {
  const k = Math.max(1, breaks.length - 1);
  const counts = new Array<number>(k).fill(0);
  let nulls = 0;
  for (const v of values) { const c = classOf(v, breaks); if (c < 0) nulls++; else counts[Math.min(c, k - 1)]++; }
  const d = decimalsFor(breaks);
  const single = breaks.length === 2 && breaks[0] === breaks[1];
  const classes: LegendClass[] = counts.map((count, i) => ({
    index: i, color: colors[Math.min(i, colors.length - 1)], from: breaks[i], to: breaks[i + 1], count, lastClass: i === k - 1,
    text: single ? formatNumber(breaks[0], d, lang) : rangeText(breaks[i], breaks[i + 1], i === k - 1, d, lang),
  }));
  const noDataText = lang === 'ro' ? 'Fără date' : 'No data';
  const total = values.length;
  const summary = lang === 'ro'
    ? `${classes.length} clase, ${total - nulls} zone cu valoare, ${nulls} fără date.`
    : `${classes.length} classes, ${total - nulls} areas with a value, ${nulls} with no data.`;
  return { classes, noData: { color: NO_DATA_FILL, count: nulls, text: noDataText }, total, summary };
}
