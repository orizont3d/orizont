import { type Story } from '../stories';
import { stepAt } from './step-at';

/** The hectares' rise at t: seconds into a step that shows them as columns
 *  (`fx.hectareRise.enabled`, running or standing); null elsewhere. */
export function hectareRiseAt(s: Story, t: number): number | null {
  const { i, start } = stepAt(s, t);
  const h = (s.steps[i]?.fx as { hectareRise?: { enabled?: boolean } } | undefined)?.hectareRise;
  return h?.enabled ? Math.max(0, t - start) : null;
}
