import { type Story } from '../stories';
import { stepAt } from './step-at';
import { holdProgress } from './hold-progress';

export function morphAt(s: Story, t: number): number | null {
  const { i, start } = stepAt(s, t);
  return s.steps[i]?.morph ? holdProgress(s, i, t - start) : null;
}
