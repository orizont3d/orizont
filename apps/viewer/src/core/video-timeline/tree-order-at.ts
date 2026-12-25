import { type Story } from '../stories';
import { stepAt } from './step-at';

/** The trees' order at t: seconds into a step that lights them in order (`fx.treeOrder.seconds`), lights its first
 *  point (`first`) or brings the crowns in later; null elsewhere. */
export function treeOrderAt(s: Story, t: number): number | null {
  const { i, start } = stepAt(s, t);
  const o = (s.steps[i]?.fx as { treeOrder?: { seconds?: number; first?: unknown; crownsAt?: number | false; opening?: unknown; hero?: unknown } } | undefined)?.treeOrder;
  const runs = !!o && ((o.seconds ?? 0) > 0 || !!o.first || !!o.opening || !!o.hero || (typeof o.crownsAt === 'number' && o.crownsAt > 0));
  return runs ? Math.max(0, t - start) : null;
}
