// The city growing year by year: the buildings in view counted by decade for
// the histogram over the year slider, the slider's range, and the eras to jump to. Only real years: a building
// without one is counted apart (grey, always shown), never given a year.

export interface Decades { bins: { decade: number; count: number }[]; unknown: number; min: number; max: number; peak: number }

/** The decades of the buildings' years (one row per building), oldest first, with the empty decades between; `now`
 *  the current year (the caller's clock: core code reads no wall clock). */
export function decades(rows: Record<string, unknown>[], now: number): Decades | null {
  const count = new Map<number, number>();
  let unknown = 0, lo = Infinity, hi = -Infinity;
  for (const r of rows) {
    const y = typeof r.year === 'number' && Number.isFinite(r.year) && r.year > 0 && r.year <= now ? r.year : null;
    if (y === null) { unknown++; continue; }
    const d = Math.floor(y / 10) * 10;
    count.set(d, (count.get(d) ?? 0) + 1);
    lo = Math.min(lo, y); hi = Math.max(hi, y);
  }
  if (!count.size) return null;
  const bins: Decades['bins'] = [];
  for (let d = Math.floor(lo / 10) * 10; d <= hi; d += 10) bins.push({ decade: d, count: count.get(d) ?? 0 });
  return { bins, unknown, min: lo, max: Math.max(hi, now), peak: Math.max(...bins.map((b) => b.count)) };
}

/** The share (0..1) of the slider at `year` between min and max. */
export const yearShare = (d: Pick<Decades, 'min' | 'max'>, year: number) => (d.max > d.min ? Math.min(1, Math.max(0, (year - d.min) / (d.max - d.min))) : 1);
