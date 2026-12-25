// The regional analysis page's numbers beyond the table (SPEC O3, O7, O8): the median and the median absolute deviation
// (MAD) of a group, where one unit sits against them (as ONS's subnational explorer: above / below the median, in MADs,
// never a rank), the change between two years (absolute and relative; percentage points for percentages), and the small
// multiples' common scale. Pure.
import { MIN_POPULATION } from '../per-capita';
import type { RegionalIndicator, Value } from './aggregate';

export const median = (xs: readonly number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Median absolute deviation (unscaled): the median of |x - median|. */
export const mad = (xs: readonly number[]): number | null => {
  const m = median(xs);
  return m === null ? null : median(xs.map((x) => Math.abs(x - m)));
};

export const nums = (vs: readonly Value[]): number[] => vs.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

export interface Position { value: number; median: number; diff: number; mads: number | null; side: 'above' | 'below' | 'at'; n: number }

/** Where `value` sits against the group's median: the difference and how many MADs it is (null when the MAD is 0). */
export function position(value: number, group: readonly Value[]): Position | null {
  const xs = nums(group);
  const m = median(xs), d = mad(xs);
  if (m === null) return null;
  const diff = value - m;
  return { value, median: m, diff, mads: d ? diff / d : null, side: diff > 0 ? 'above' : diff < 0 ? 'below' : 'at', n: xs.length };
}

export interface Change { from: number; to: number; absolute: number; relative: number | null; unit: 'pp' | 'same' }

/** The change from `a` to `b`: for a percentage the difference is in percentage points and no "percent of a percent"
 *  is given; for anything else the absolute difference and the relative change in percent (null from 0). */
export function change(i: RegionalIndicator, a: number, b: number): Change {
  if (i.unit === '%') return { from: a, to: b, absolute: b - a, relative: null, unit: 'pp' };
  return { from: a, to: b, absolute: b - a, relative: a === 0 ? null : ((b - a) / a) * 100, unit: 'same' };
}

/** Units below MIN_POPULATION residents: a rate or a density there is unstable; kept in the table, never named at an end. */
export function unstable(i: RegionalIndicator, pop: number | null | undefined): boolean {
  return (i.measure === 'rate' || i.measure === 'density' || i.measure === 'share') && typeof pop === 'number' && pop < MIN_POPULATION;
}

/** Small multiples: the panels whose indicators share a unit share one domain (the same scale); others keep their own. */
export function sharedDomains(panels: { id: string; unit: string; values: readonly Value[] }[]): Record<string, [number, number] | null> {
  const byUnit = new Map<string, number[]>();
  for (const p of panels) byUnit.set(p.unit, [...(byUnit.get(p.unit) ?? []), ...nums(p.values)]);
  return Object.fromEntries(panels.map((p) => {
    const xs = byUnit.get(p.unit)!;
    return [p.id, xs.length ? [Math.min(...xs), Math.max(...xs)] as [number, number] : null];
  }));
}
