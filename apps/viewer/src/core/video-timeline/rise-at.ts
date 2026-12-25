import { type Story } from '../stories';
import { stepAt } from './step-at';
import { riseOf } from '../contour-rise';

/** The schematic network's progress at t: a morph step goes from the geographic (0) to the schematic (1) over
 *  its time after landing; any other step shows the schematic as it is (null). */
/** The relief's rise at t: on a step whose contour lines rise (`fx.contourLines.rise`), the seconds into
 *  that step (0 to its duration; the map reads its sequence from them, core/contour-rise.ts valleyAt); any other
 *  step: null (the map shows the final state). */
export function riseAt(s: Story, t: number): number | null {
  const { i, start } = stepAt(s, t);
  return riseOf(s.steps, i, t - start);
}
