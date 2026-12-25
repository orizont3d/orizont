// In scroll mode the fractional progress through a step drives what the play mode runs on a timer: the light's
// clock from the step's `t` to `t2`, and the epochs of an `epochRun` step. The same scroll position always gives the
// same moment, forwards or back. Under reduced motion nothing sweeps: the clock stays at the step's `t` and the epochs
// at the full, final picture (`epoch` undefined), changing only from one step to the next.
import { clockShare } from './clock-curve';
import { placeTime, wallClock } from './time';
import type { StoryStep } from './stories';

const clamp01 = (k: number) => Math.min(1, Math.max(0, k));

/** The local time at fraction `k` (0..1) through a step that runs its clock; the step's own `t` otherwise. */
export function clockAtProgress(step: Pick<StoryStep, 't' | 't2' | 'tSlow'>, k: number, timezone: string, reducedMotion = false): string | undefined {
  if (!step.t) return undefined;
  if (!step.t2 || reducedMotion) return step.t;
  const a = placeTime(step.t, timezone).getTime(), b = placeTime(step.t2, timezone).getTime();
  const w = wallClock(new Date(a + (b - a) * clockShare(k, step.tSlow)), timezone);
  return `${w.date}T${String(w.hours).padStart(2, '0')}:${String(w.minutes).padStart(2, '0')}`;
}

/** The epoch shown at fraction `k` through an `epochRun` step: the values in turn, equal shares; undefined (every epoch) under reduced motion. */
export function epochAtProgress(values: number[], k: number, reducedMotion = false): number | undefined {
  if (reducedMotion || values.length === 0) return undefined;
  return values[Math.min(values.length - 1, Math.floor(clamp01(k) * values.length))];
}

/** Does the step's clock or epochs sweep (so the scroll has to scrub them)? */
export const scrubs = (step: Pick<StoryStep, 't' | 't2' | 'epochRun'>) => !!(step.t && step.t2) || !!step.epochRun;
