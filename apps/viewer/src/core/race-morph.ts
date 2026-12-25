// After the race of the neighbourhoods, the same card turns into the
// comparison of each neighbourhood's old and new parts (the growth's `units_compare`: the share of the estimated
// residents over 300 m from a stop), the rows moving by name, the bars shrinking to the line between two dots; then
// the units lit one after another, in step with their outlines on the map (spotlight.outlines). On the clip's clock.
import type { Manifest, RaceMorph } from '@orizont3d/data/manifest';
import type { Lang } from './types';

export interface ChartMorph {
  /** The comparison's series, `layer.id`. */
  to: string;
  /** When the morph starts and how long it takes, seconds into the step. */
  at: number; in: number;
  /** The units kept: at least `minPeople` estimated new residents, the first `top` by the difference, and `exception`
   *  always (after them when not among them, in the accent). */
  minPeople?: number; top?: number; exception?: string;
  /** The units lit, each set from its time (one at a time, then together). */
  lit?: { names: string[]; at: number }[];
  label: Record<Lang, string>; legend: Record<Lang, [string, string]>;
  /** A short note on the legend's row, under the card's title (e.g. "straight line"). */
  sub?: Record<Lang, string>;
  /** The place's credit keys the comparison adds to the source line once it is on. */
  credits?: string[];
}
/** The morph's frames between the race and the comparison (one image each in the clip). */
export const MORPH_FRAMES = 12;

interface CompareRow { name: string; small?: boolean; new_people?: number; far300_old_pct: number | null; far300_new_pct: number | null; far300_diff_pct: number | null }

/** The comparison's rows for the card, from the manifest (none without the series). */
export function morphRows(spec: ChartMorph, manifest: Manifest | null): RaceMorph['rows'] {
  const [layer, id] = spec.to.split('.');
  const sr = (manifest as unknown as Record<string, { series?: { id: string; rows?: CompareRow[] }[] }> | null)?.[layer]?.series?.find((x) => x.id === id);
  const all = (sr?.rows ?? []).filter((r) => !r.small && r.far300_old_pct !== null && r.far300_new_pct !== null && r.far300_diff_pct !== null);
  const kept = all.filter((r) => (r.new_people ?? 0) >= (spec.minPeople ?? 0)).sort((a, b) => b.far300_diff_pct! - a.far300_diff_pct!);
  const top = kept.slice(0, spec.top ?? 6);
  const ex = spec.exception ? all.find((r) => r.name === spec.exception) : undefined;
  if (ex && !top.includes(ex)) top.push(ex);
  return top.map((r) => ({ name: r.name, a: r.far300_old_pct!, b: r.far300_new_pct! }));
}

/** Which of the card's images at `s` seconds into the step: the race (null), a morph frame, or a lit state (-1: none). */
export function morphAt(spec: ChartMorph, s: number): { frame: number } | { lit: number } | null {
  if (s < spec.at) return null;
  const t = (s - spec.at) / Math.max(1e-6, spec.in);
  if (t < 1) return { frame: Math.max(1, Math.min(MORPH_FRAMES - 1, Math.round(t * MORPH_FRAMES))) };
  let lit = -1;
  (spec.lit ?? []).forEach((l, j) => { if (s >= l.at) lit = j; });
  return { lit };
}

/** The series' morph for one image. */
export function morphOf(spec: ChartMorph, rows: RaceMorph['rows'], at: { frame: number } | { lit: number }): RaceMorph {
  const t = 'frame' in at ? at.frame / MORPH_FRAMES : 1, lit = 'lit' in at && at.lit >= 0 ? spec.lit![at.lit].names : undefined;
  return { t, rows, lit, exception: spec.exception, label: spec.label, legend: spec.legend, ...(spec.sub ? { sub: spec.sub } : {}) };
}
export const morphKey = (chart: string, at: { frame: number } | { lit: number }) => ('frame' in at ? `${chart}:m${at.frame}` : `${chart}:l${at.lit}`);

/** A unit's two shares on the map, as the card writes them (rounded, the old then the new). */
export const shareLabel = (a: number, b: number) => `${Math.round(a)}% \u2192 ${Math.round(b)}%`;
/** Every unit's shares from the comparison's series (`layer.id`), by name; empty without it. */
export function unitShares(manifest: Manifest | null, series = 'growth.units_compare'): Map<string, string> {
  const [layer, id] = series.split('.');
  const sr = (manifest as unknown as Record<string, { series?: { id: string; rows?: CompareRow[] }[] }> | null)?.[layer]?.series?.find((x) => x.id === id);
  const out = new Map<string, string>();
  for (const r of sr?.rows ?? []) if (r.far300_old_pct !== null && r.far300_new_pct !== null) out.set(r.name, shareLabel(r.far300_old_pct, r.far300_new_pct));
  return out;
}
