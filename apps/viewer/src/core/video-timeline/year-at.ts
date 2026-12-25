import { type Story } from '../stories';
import { stepAt } from './step-at';

export const FADE = 0.4;
export const window_ = (t: number, a: number, b: number) => Math.max(0, Math.min(1, (t - a) / FADE, (b - t) / FADE));

/** How visible each card is at t (0 to 1), for a clip of `total` seconds, among the cards asked for. */
/** The reveal's year at `t` seconds into the story (M3): a step with `epochRun` runs the counter from the first to the
 *  last of `values` over the step at the pace of the look (then holds the last); a step with `epoch` holds that year;
 *  any other step has no counter. */
export function yearAt(s: Story, t: number, values: number[], yearsPerSecond: number): number | undefined {
  if (!values.length) return undefined;
  const { i, start } = stepAt(s, t);
  const st = s.steps[i];
  if (st.epochRun) {
    // A step may set its own years (fx.reveal.from / to) and a still before the
    // counter starts (fx.reveal.delay, s), as the demo's 2.5 s at 1250 and its scrub back to one building's year.
    const r = (st.fx as { reveal?: { from?: number; to?: number; delay?: number } } | undefined)?.reveal;
    const from = r?.from ?? values[0], to = r?.to ?? values[values.length - 1];
    return Math.min(to, from + yearsPerSecond * Math.max(0, t - start - (r?.delay ?? 0)));
  }
  if (st.epoch !== undefined) return st.epoch;
  return undefined;
}
