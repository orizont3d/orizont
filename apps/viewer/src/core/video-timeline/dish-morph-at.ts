import { type Story } from '../stories';
import { stepAt } from './step-at';

/** The map-to-dish morph at t: seconds into a step that shows it (`fx.dishMorph.enabled`); null elsewhere. The
 *  preview and the export push it into core/dish-morph.ts setDishClock frame by frame. */
export function dishMorphAt(s: Story, t: number): number | null {
  const { i, start } = stepAt(s, t);
  const d = (s.steps[i]?.fx as { dishMorph?: { enabled?: boolean } } | undefined)?.dishMorph;
  return d?.enabled ? Math.max(0, t - start) : null;
}
