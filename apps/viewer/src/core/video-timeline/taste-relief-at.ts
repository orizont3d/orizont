import { type Story } from '../stories';
import { setTasteFlagAge } from '../taste-relief';
import { stepAt } from './step-at';

type Fx = { tasteRelief?: { enabled?: boolean; content?: string; flag?: { enabled?: boolean } } } | undefined;
const flies = (s: Story, i: number) => { const d = (s.steps[i]?.fx as Fx)?.tasteRelief; return !!d?.enabled && d.content === 'cabbage' && d.flag?.enabled === true; };

/** How long it has already stood when the step at t starts (s), in THIS clip (any cut): the durations of the steps
 *  just before it, back to the first of the unbroken run that shows the flag. The paper's breath runs on that plus
 *  the step's own seconds, so its phase is continuous across the steps of every cut (no offset is typed in the
 *  story). 0 on the run's first step and on a step without the flag. */
export function flagAgeAt(s: Story, t: number): number {
  const { i } = stepAt(s, t);
  if (!flies(s, i)) return 0;
  let age = 0;
  for (let j = i - 1; j >= 0 && flies(s, j); j--) age += s.steps[j].duration;
  return age;
}

/** The surface of taste at t: seconds into a step that shows it (`fx.tasteRelief.enabled`); null elsewhere. The
 *  preview and the export push it into core/taste-relief.ts setTasteReliefClock frame by frame; on the way the
 *  flag's age in this clip is noted for the layer (setTasteFlagAge: the same function of the clip and t). */
export function tasteReliefAt(s: Story, t: number): number | null {
  const { i, start } = stepAt(s, t);
  const d = (s.steps[i]?.fx as Fx)?.tasteRelief;
  setTasteFlagAge(d?.enabled ? flagAgeAt(s, t) : null);
  return d?.enabled ? Math.max(0, t - start) : null;
}
