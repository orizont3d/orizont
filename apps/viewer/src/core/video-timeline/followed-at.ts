import { type Story } from '../stories';
import { stepAt } from './step-at';
import { followedCar, hourOf } from '../follow';
import { clockAt } from './clock-at';

/** The car followed at `t`, or null outside a follow step (the export hands it to the cars layer each frame). */
export function followedAt(s: Story, t: number) {
  const { i, start } = stepAt(s, t);
  const st = s.steps[i];
  return st?.follow && !st.follow.vehicle ? followedCar(st.follow, t - start, hourOf(clockAt(s, t))) : null;
}
