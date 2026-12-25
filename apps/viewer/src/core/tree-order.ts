// Cluj's OSM trees light up one by one in the order they were mapped, the order of their node ids (no dates: OSM's ids
// rise with time, the creation dates are not in our data). The step's `fx.treeOrder.ids` are the id quantiles of the
// place's trees (ids[0] the first, ids[n] the last, equal shares between), measured from the OSM extract, so the light
// reaches every tree in even time. Pure timing here, as the contour rise: the export sets the step's seconds frame by
// frame (video-timeline.ts treeOrderAt), the live map runs its own clock.
let current: number | null = null;
let listener: ((s: number) => void) | null = null;
/** Seconds into the step (null: no export is driving it). */
export function setTreeOrder(s: number | null) { if (s === current) return; current = s; if (s !== null) listener?.(s); }
export const treeOrderNow = () => current;
export function onTreeOrder(fn: ((s: number) => void) | null) { listener = fn; }
// The share of the mapped trees lit (0..1, null: none running), for the chart that follows the lighting.
const progressFns = new Set<(k: number | null) => void>();
export function publishTreeProgress(k: number | null) { for (const f of progressFns) f(k); }
export function onTreeProgress(fn: (k: number | null) => void): () => void { progressFns.add(fn); return () => { progressFns.delete(fn); }; }
/** The yearly counts the bloom's pace follows: the years counted (`x`, on 1 January),
 *  the counts (trees.mapped_by_year), and the extract's own count and the moment it was read as a fractional year
 *  (`now`): the trees mapped since the series' last 1 January, so the sweep fills to today. */
export interface BloomSeries { x: number[]; values: (number | null)[]; now?: { year: number; count: number } }
// The place's trees mapped by year (the manifest's cumulative series), set by the app: the bloom's pace (core/tree-bloom.ts).
let series: BloomSeries | null = null;
export function setTreeSeries(s: BloomSeries | null) { series = s; }
export const treeSeries = () => series;
/** The bloom series of a place's manifest: trees.mapped_by_year, and the trees layer's count on the day it was read. */
export function bloomSeriesOf(trees: { count?: number; extracted?: string | null; series?: { id: string; x: (number | string)[]; values: (number | null)[] }[] } | undefined | null): BloomSeries | null {
  const sr = trees?.series?.find((x) => x.id === 'mapped_by_year');
  if (!sr) return null;
  const d = trees?.extracted ? Date.parse(trees.extracted) : NaN;
  const now = Number.isFinite(d) && typeof trees?.count === 'number' ? (() => { const y = new Date(d).getUTCFullYear(), a = Date.UTC(y, 0, 1), b = Date.UTC(y + 1, 0, 1); return { year: y + (d - a) / (b - a), count: trees.count! }; })() : undefined;
  return { x: sr.x.map(Number), values: sr.values, ...(now ? { now } : {}) };
}

/** The year a cumulative series reaches the share k of its last value (the chart's cursor during the lighting). */
export function yearIndexAt(k: number, values: (number | null)[]): number {
  const last = Number(values[values.length - 1] ?? 0);
  if (!last) return values.length - 1;
  const i = values.findIndex((v) => Number(v ?? 0) / last >= k - 1e-9);
  return i < 0 ? values.length - 1 : i;
}

/** The node id reached at progress k (0..1): along the quantiles, linear between them; past the last at k = 1. */
export function idAt(k: number, ids: number[]): number {
  if (ids.length < 2) return Infinity;
  if (k >= 1) return Infinity;
  if (k <= 0) return ids[0] - 1;
  const x = k * (ids.length - 1), i = Math.floor(x), f = x - i;
  return ids[i] + (ids[i + 1] - ids[i]) * f;
}
