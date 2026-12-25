// The motion kit, part 2: stagger. Many elements start one after another: by their index, from an end or from the
// middle, or in the order of a `field` (core/motion-kit/field.ts). Pure: the delays are numbers of seconds, the same
// for the same input.
import { clamp01 } from './ease';

export type StaggerFrom = 'start' | 'end' | 'center' | 'edges';
export interface StaggerLook {
  /** Seconds between two neighbors' starts. */
  each: number;
  /** Where the wave starts. */
  from: StaggerFrom;
  /** When above 0: the whole wave fits in this many seconds, whatever `each` says (many elements, one length). */
  total: number;
}
export const STAGGER: StaggerLook = { each: 0.08, from: 'start', total: 0 };

/** The place 0..n-1 of element i in the wave. */
function orderOf(i: number, n: number, from: StaggerFrom): number {
  const mid = (n - 1) / 2;
  return from === 'end' ? n - 1 - i : from === 'center' ? Math.abs(i - mid) : from === 'edges' ? mid - Math.abs(i - mid) : i;
}

/** The start delay of each of n elements, in seconds, never negative; the first of the wave starts at 0. */
export function staggerDelays(n: number, look: Partial<StaggerLook> = {}): number[] {
  const each = Math.max(0, look.each ?? STAGGER.each), from = look.from ?? STAGGER.from, total = look.total ?? STAGGER.total;
  if (n <= 0) return [];
  const order = Array.from({ length: n }, (_, i) => orderOf(i, n, from));
  const min = Math.min(...order), span = Math.max(...order) - min;
  const step = total > 0 && span > 0 ? Math.min(each, total / span) : each;
  return order.map((o) => (o - min) * step);
}

/** Delays from a field's values (0..1 each, core/motion-kit/field.ts): value 0 starts first, value 1 starts `spread`
 *  seconds later. The order of the values is the order of the starts. */
export const delaysFromField = (values: number[], spread: number) => values.map((v) => clamp01(v) * Math.max(0, spread));

/** Delays by rank: the smallest key starts first, each next one `each` seconds later; equal keys start together. */
export function delaysByRank(keys: number[], look: Partial<StaggerLook> = {}): number[] {
  const sorted = [...new Set(keys)].sort((a, b) => a - b);
  const d = staggerDelays(sorted.length, { ...look, from: 'start' });
  const at = new Map(sorted.map((k, i) => [k, d[i]]));
  return keys.map((k) => at.get(k) ?? 0);
}

/** How long the whole wave lasts: the last start plus one element's own length. */
export const staggerSeconds = (delays: number[], seconds: number) => (delays.length ? Math.max(...delays) + Math.max(0, seconds) : 0);
