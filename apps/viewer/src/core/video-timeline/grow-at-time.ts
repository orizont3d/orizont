import { type Story } from '../stories';
import { stepAt } from './step-at';
import { growAt } from '../view-mode';

/** The sea of sound's relief at t: seconds into a step that shows it (`fx.soundRelief.enabled`); null elsewhere. */
export function soundReliefAt(s: Story, t: number): number | null {
  const { i, start } = stepAt(s, t);
  const d = (s.steps[i]?.fx as { soundRelief?: { enabled?: boolean } } | undefined)?.soundRelief;
  return d?.enabled ? Math.max(0, t - start) : null;
}

/** The buildings' and the terrain's growth at t (0 flat .. 1 full), null where no step of the story asks for a view. */
export function growAtTime(s: Story, t: number): number | null {
  if (!s.steps.some((st) => st.view)) return null;
  const { i, start } = stepAt(s, t);
  return growAt(s, i, t - start);
}
