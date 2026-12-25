// The page behavior of the blocks as pure functions (the components only wire them to events): keys, the play clock,
// and which sidecar panel is the current one. Tested without a DOM.
import type { TimelineBlock } from './model';
import { clampPct } from './model';
import { snapTime } from './frames';

/** The divider after a key (WAI-ARIA slider pattern): arrows 1, Shift+arrow or Page keys 10, Home 0, End 100. Null =
 *  the key is not the slider's (the page keeps it). */
export function swipeKey(value: number, key: string, shift = false): number | null {
  const big = 10, small = shift ? 10 : 1;
  switch (key) {
    case 'ArrowLeft': case 'ArrowDown': return clampPct(value - small);
    case 'ArrowRight': case 'ArrowUp': return clampPct(value + small);
    case 'PageDown': return clampPct(value - big);
    case 'PageUp': return clampPct(value + big);
    case 'Home': return 0;
    case 'End': return 100;
    default: return null;
  }
}

/** The divider under a pointer at `x` inside a box from `left` with `width`. */
export const swipeFromPointer = (x: number, left: number, width: number) => (width > 0 ? clampPct(((x - left) / width) * 100) : 50);

/** The timeline value after a key (arrows one step, Page keys a tenth of the range, Home / End the ends). */
export function timelineKey(b: TimelineBlock, value: number, key: string): number | null {
  const [a, z] = b.range, page = Math.max(b.every, snapTime(b, a + (z - a) / 10) - a);
  switch (key) {
    case 'ArrowLeft': case 'ArrowDown': return snapTime(b, value - b.every);
    case 'ArrowRight': case 'ArrowUp': return snapTime(b, value + b.every);
    case 'PageDown': return snapTime(b, value - page);
    case 'PageUp': return snapTime(b, value + page);
    case 'Home': return a;
    case 'End': return z;
    default: return null;
  }
}

/** The play clock: the value `elapsed` seconds after `from`, snapped; `done` at the end of the range (play stops there,
 *  it does not loop: a loop would be motion the reader did not ask for). */
export function timelineTick(b: TimelineBlock, from: number, elapsed: number): { value: number; done: boolean } {
  const value = snapTime(b, from + Math.max(0, elapsed) * b.perSecond);
  return { value, done: value >= b.range[1] };
}

/** The tour stop after a key on the tour's controls (arrows previous / next, Home / End the first / last). */
export function tourKey(stop: number, count: number, key: string): number | null {
  if (!count) return null;
  switch (key) {
    case 'ArrowLeft': case 'ArrowUp': return Math.max(0, stop - 1);
    case 'ArrowRight': case 'ArrowDown': return Math.min(count - 1, stop + 1);
    case 'Home': return 0;
    case 'End': return count - 1;
    default: return null;
  }
}

/** The sidecar's current panel from what the observer last saw of each panel: the one most in view, the earlier on a
 *  tie; the current one stays when nothing is in view (no jump while scrolling between panels). */
export function sidecarCurrent(ratios: readonly number[], current: number): number {
  let best = -1, at = current;
  ratios.forEach((v, k) => { if (v > best + 1e-9) { best = v; at = k; } });
  return best > 0 ? at : current;
}
