import { type Story } from '../stories';
import { stepAt } from './step-at';

/** The visible area's reveal at t: seconds into a step that shows it (`fx.viewshedReveal.enabled`); null
 *  elsewhere. */
export function viewshedRevealAt(s: Story, t: number): number | null {
  const { i, start } = stepAt(s, t);
  const d = (s.steps[i]?.fx as { viewshedReveal?: { enabled?: boolean } } | undefined)?.viewshedReveal;
  return d?.enabled ? Math.max(0, t - start) : null;
}
