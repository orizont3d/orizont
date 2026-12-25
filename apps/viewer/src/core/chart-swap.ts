// A second chart in the same step card. A step's `fx.chart2: { id, at, in }` (`id` a manifest
// series as `chart` names one, <layer>.<series id>) takes the card's chart over `in` seconds (0.6 by default) from `at` seconds into
// the step: the two drawings crossfade in place, the chart's title and note with them, the card's height eased between theirs.
// Pure here; ui/clip-overlay/prepare-charts.ts draws the second image, draw-clip-frame.ts passes the share to the card.
import type { Story } from './stories';

type StepLike = Story['steps'][number];
export interface Chart2 { id: string; at: number; in?: number; /** the card's chart title and note for the second chart, as `chartHeadline` / `chartDek` (from keys) */ headline?: Record<'en' | 'ro', string>; dek?: Record<'en' | 'ro', string> }
export const CHART2_IN_S = 0.6;

export function chart2Of(st: StepLike | undefined): Chart2 | null {
  const c = (st?.fx as { chart2?: Chart2 } | undefined)?.chart2;
  return c && typeof c.id === 'string' && /^[\w-]+\.[\w-]+$/.test(c.id) && typeof c.at === 'number' ? c : null;
}

/** The second chart's share of the card `u` seconds into the step: 0 before `at`, 1 once it is in (at once under reduced motion). */
export function chart2Share(st: StepLike | undefined, u: number, reducedMotion = false): number {
  const c = chart2Of(st);
  if (!c || u < c.at) return 0;
  const dur = typeof c.in === 'number' && c.in > 0 ? c.in : CHART2_IN_S;
  return reducedMotion ? 1 : Math.min(1, (u - c.at) / dur);
}
