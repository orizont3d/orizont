// Classification of numeric values into 3 to 7 classes. Every method returns `breaks`: the lower edge of the first class
// (the minimum), the edges between classes, and the upper edge of the last class (the maximum). Class i covers
// [breaks[i], breaks[i+1]); the last class also includes its upper edge. Nulls are never classified: they are "no data".

import { parseNumber, type DecimalConvention } from './numbers';

export type Method = 'equal' | 'quantile' | 'jenks' | 'manual';
export const MIN_CLASSES = 3, MAX_CLASSES = 7;

export interface Classification {
  method: Method;
  /** Edges, ascending, length = classes + 1. */
  breaks: number[];
  /** The number of classes asked for (or implied by the manual edges). */
  requested: number;
  /** Plain notes when the result differs from the request (fewer distinct values, tied edges merged, sampling). */
  notes: string[];
}
export type ClassifyResult = { ok: true; value: Classification } | { ok: false; error: 'classes-range' | 'no-values' | 'manual-invalid'; detail?: string };

const finite = (values: readonly (number | null | undefined)[]) => values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

/** Linear-interpolated quantile of a sorted array (the "type 7" definition, as in R, NumPy and spreadsheets). */
export function quantileSorted(s: readonly number[], p: number): number {
  if (s.length === 1) return s[0];
  const h = (s.length - 1) * p, lo = Math.floor(h), hi = Math.ceil(h);
  return s[lo] + (s[hi] - s[lo]) * (h - lo);
}

export function equalIntervalBreaks(min: number, max: number, k: number): number[] {
  return Array.from({ length: k + 1 }, (_, i) => (i === k ? max : min + ((max - min) * i) / k));
}

export function quantileBreaks(sorted: readonly number[], k: number): number[] {
  return Array.from({ length: k + 1 }, (_, i) => (i === 0 ? sorted[0] : i === k ? sorted[sorted.length - 1] : quantileSorted(sorted, i / k)));
}

/**
 * Jenks natural breaks (Fisher's exact optimization of the within-class sum of squared deviations), by dynamic programming.
 * `sorted` is ascending with at least `k` distinct values. O(k n^2) in time, O(k n) in memory.
 */
export function jenksBreaks(sorted: readonly number[], k: number): number[] {
  const n = sorted.length;
  // lower[c][j]: start index (0-based) of the last class in the best split of sorted[0..j] into c+1 classes; cost[c][j]: its SSD.
  const cost: number[][] = Array.from({ length: k }, () => new Array<number>(n).fill(Infinity));
  const start: number[][] = Array.from({ length: k }, () => new Array<number>(n).fill(0));
  // Prefix sums give the SSD of any run in O(1).
  const s1 = new Float64Array(n + 1), s2 = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) { s1[i + 1] = s1[i] + sorted[i]; s2[i + 1] = s2[i] + sorted[i] * sorted[i]; }
  const ssd = (a: number, b: number) => { const m = b - a + 1, sum = s1[b + 1] - s1[a]; return s2[b + 1] - s2[a] - (sum * sum) / m; };
  for (let j = 0; j < n; j++) cost[0][j] = ssd(0, j);
  for (let c = 1; c < k; c++) {
    for (let j = c; j < n; j++) {
      for (let i = c; i <= j; i++) {
        const v = cost[c - 1][i - 1] + ssd(i, j);
        if (v < cost[c][j]) { cost[c][j] = v; start[c][j] = i; }
      }
    }
  }
  const breaks = new Array<number>(k + 1);
  breaks[k] = sorted[n - 1];
  let j = n - 1;
  for (let c = k - 1; c >= 0; c--) { const i = c === 0 ? 0 : start[c][j]; breaks[c] = sorted[i]; j = i - 1; }
  return breaks;
}

/** Interior edges typed by the person ("10; 25; 50"), read with the stated decimal convention. Returns the numbers or the first text that is not one. */
export function parseBreakList(text: string, convention: DecimalConvention | null): { edges: number[]; bad: string | null } {
  const parts = text.split(/;|,\s+|\s+/).map((p) => p.trim()).filter(Boolean);
  const edges: number[] = [];
  for (const p of parts) {
    const c = parseNumber(p, convention);
    if (c.value === null) return { edges: [], bad: p };
    edges.push(c.value);
  }
  return { edges, bad: null };
}

const JENKS_CAP = 3000;

export function classify(values: readonly (number | null | undefined)[], method: Method, k: number, manual?: readonly number[]): ClassifyResult {
  const v = finite(values).sort((a, b) => a - b);
  if (!v.length) return { ok: false, error: 'no-values' };
  const min = v[0], max = v[v.length - 1];
  const notes: string[] = [];
  if (method === 'manual') {
    const e = [...(manual ?? [])];
    if (e.length + 1 < MIN_CLASSES || e.length + 1 > MAX_CLASSES) return { ok: false, error: 'classes-range', detail: `${e.length + 1}` };
    for (let i = 0; i < e.length; i++) if (!Number.isFinite(e[i]) || (i > 0 && e[i] <= e[i - 1])) return { ok: false, error: 'manual-invalid', detail: 'edges must be numbers in ascending order, without repeats' };
    if (e[0] <= min) notes.push('The first edge is not above the smallest value, so the first class is empty.');
    if (e[e.length - 1] > max) notes.push('The last edge is above the largest value, so the last class is empty.');
    return { ok: true, value: { method, breaks: [Math.min(min, e[0]), ...e, Math.max(max, e[e.length - 1])], requested: e.length + 1, notes } };
  }
  if (!Number.isInteger(k) || k < MIN_CLASSES || k > MAX_CLASSES) return { ok: false, error: 'classes-range', detail: String(k) };
  const distinct = new Set(v).size;
  let breaks: number[];
  if (min === max) {
    breaks = [min, max];
    notes.push('All values are equal, so there is a single class.');
  } else if (method === 'equal') {
    breaks = equalIntervalBreaks(min, max, k);
  } else if (method === 'quantile') {
    breaks = quantileBreaks(v, k);
  } else {
    const kk = Math.min(k, distinct);
    if (kk < k) notes.push(`Only ${distinct} distinct values, so ${kk} classes.`);
    let sample: number[] = v;
    if (v.length > JENKS_CAP) {
      sample = Array.from({ length: JENKS_CAP }, (_, i) => v[Math.round((i * (v.length - 1)) / (JENKS_CAP - 1))]);
      notes.push(`Natural breaks were computed on ${JENKS_CAP} values spread evenly through the ${v.length} sorted values.`);
    }
    breaks = jenksBreaks(sample, kk);
  }
  // Interior edges that repeat an earlier edge are merged; the upper edge stays (a last class may be a single value).
  const merged = [breaks[0]];
  for (let i = 1; i < breaks.length - 1; i++) if (breaks[i] > merged[merged.length - 1]) merged.push(breaks[i]);
  merged.push(breaks[breaks.length - 1]);
  if (merged.length < breaks.length && min !== max && method !== 'jenks') notes.push(`Tied edges were merged: ${merged.length - 1} classes instead of ${k}.`);
  return { ok: true, value: { method, breaks: merged, requested: k, notes } };
}

/** The class index of a value, or -1 for null / not finite ("no data"). */
export function classOf(value: number | null | undefined, breaks: readonly number[]): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return -1;
  const last = breaks.length - 2;
  if (last < 0) return 0;
  if (value < breaks[0]) return 0;
  for (let i = last; i >= 0; i--) if (value >= breaks[i]) return i;
  return 0;
}
