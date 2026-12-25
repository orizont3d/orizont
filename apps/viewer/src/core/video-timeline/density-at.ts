import { type Story } from '../stories';
import { stepAt } from './step-at';

/** The density relief at t: seconds into a step that shows it (`fx.densityRelief.enabled`); null elsewhere. */
export function densityAt(s: Story, t: number): number | null {
  const { i, start } = stepAt(s, t);
  const d = (s.steps[i]?.fx as { densityRelief?: { enabled?: boolean } } | undefined)?.densityRelief;
  return d?.enabled ? Math.max(0, t - start) : null;
}
