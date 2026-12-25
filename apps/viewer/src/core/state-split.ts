// In 16:9 the divider stands up (today on the left), in 9:16 and 4:5 it lies across (today on top), so each half
// keeps a usable shape. The two pictures are two renders of the same camera (the export draws the frame twice, the
// effect's state switched, e.g. fx.parkGrow state 'today' / 'hero'); here the divider's place on the clip's clock and
// the halves. Reduced motion: the divider at its place from the first frame. Pure; ui/state-split-draw.ts composites.
import type { Format } from './series-cards';

export interface StateSplit { ratio: number; slide: number; labels: { before: Record<'en' | 'ro', string>; after: Record<'en' | 'ro', string> } }
export const STATE_SPLIT: StateSplit = { ratio: 0.5, slide: 0.9, labels: { before: { en: 'Today', ro: 'Azi' }, after: { en: 'Scenario', ro: 'Scenariu' } } };

/** Whether the divider stands up (a wide frame) or lies across (a tall one). */
export const splitAxis = (format: Format) => (format === '16x9' || format === '1x1' ? 'x' : 'y') as 'x' | 'y';

/** The divider's place (0..1 across the frame along its axis) `u` seconds into the step: from the far edge (all
 *  scenario) to `ratio` over `slide` seconds, smoothstep; `still`: at `ratio` at once. */
export function dividerAt(u: number, look: StateSplit = STATE_SPLIT, still = false): number {
  if (still) return look.ratio;
  const k = Math.min(1, Math.max(0, u / look.slide)), e = k * k * (3 - 2 * k);
  return look.ratio * e; // 0 = no "today" shown yet; ratio = today takes its share
}

/** The two halves in pixels: `before` (today) from the frame's start to the divider, `after` beyond it. */
export function halves(w: number, h: number, format: Format, at: number) {
  const ax = splitAxis(format);
  return ax === 'x'
    ? { axis: ax, before: { x: 0, y: 0, w: at * w, h }, after: { x: at * w, y: 0, w: (1 - at) * w, h }, line: [[at * w, 0], [at * w, h]] as [number, number][] }
    : { axis: ax, before: { x: 0, y: 0, w, h: at * h }, after: { x: 0, y: at * h, w, h: (1 - at) * h }, line: [[0, at * h], [w, at * h]] as [number, number][] };
}
