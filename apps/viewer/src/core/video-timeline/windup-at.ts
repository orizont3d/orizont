import { type Story } from '../stories';

/** When step i's camera has landed (seconds into the step): the big words and the step's chart wait for it. */
export const landsAt = (s: Story, i: number) => (i === 0 ? 0 : Math.max(0, Math.min(s.steps[i].duration, s.steps[i].fly ?? Math.min(3, s.steps[i].duration * 0.6))));

/** Zoom levels for a camera 5 % farther away. */
export const PULL_BACK = Math.log2(1.05);
/** The share of the wind-up `x` seconds into a step of `d` seconds whose last `seconds` ease 5 % closer, to a
 *  stop at its end (smoothstep: no jump in place or speed). */
export function windupAt(x: number, d: number, seconds: number): number {
  if (!(seconds > 0)) return 0;
  const t = Math.min(1, Math.max(0, (x - (d - seconds)) / seconds));
  return t * t * (3 - 2 * t);
}
