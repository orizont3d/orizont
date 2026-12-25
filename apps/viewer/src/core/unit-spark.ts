// A small trend line per row of the neighbourhood table, with the same numbers said as text (the table is the
// accessible list; a sparkline alone would be a picture). The path comes from kpi.ts's sparkRuns (nulls break the line);
// the text names the first and last known values and the change, and says "no trend" when fewer than two are known.
import type { Lang } from './types';
import { sparkRuns } from './kpi';

const fmtNum = (v: number, lang: Lang) => new Intl.NumberFormat(lang === 'ro' ? 'ro-RO' : 'en-US', { maximumFractionDigits: 1, useGrouping: 'always' as never }).format(v);

export interface SparkSpec { label: Record<Lang, string>; /** One name per value (the years). */ labels: string[]; /** Values by row id; a row absent here has no trend. */ byRow: Record<string, (number | null)[]> }

/** SVG path data for the runs of a row's series in a w x h box. */
export function sparkPath(values: (number | null)[], w: number, h: number): string {
  return sparkRuns(values, w, h).map((run) => run.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')).join('');
}

/** "2011: 5,200; 2021: 6,100 (+17%)", or "no trend" when fewer than two values are known; values in between are not listed. */
export function sparkText(values: (number | null)[] | undefined, labels: string[], lang: Lang): string {
  const known = (values ?? []).map((v, i) => [v, labels[i] ?? String(i)] as const).filter((p): p is readonly [number, string] => typeof p[0] === 'number' && Number.isFinite(p[0]));
  if (known.length < 2) return lang === 'ro' ? 'fără evoluție' : 'no trend';
  const [first, last] = [known[0], known[known.length - 1]];
  const pct = first[0] !== 0 ? Math.round(((last[0] - first[0]) / Math.abs(first[0])) * 100) : null;
  const change = pct === null ? '' : ` (${pct > 0 ? '+' : ''}${pct}%)`;
  return `${first[1]}: ${fmtNum(first[0], lang)}; ${last[1]}: ${fmtNum(last[0], lang)}${change}`;
}
