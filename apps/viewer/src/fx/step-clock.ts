// The seconds into the step a clip time `t` falls in, and that step's fx, the same walk as core/park-grow.ts
// (the last step keeps the time past its end). Pure: the export draws the same frame twice.
import type { Story } from '../core/stories';

export function stepAt(s: Pick<Story, 'steps'>, t: number): { index: number; into: number; fx: Record<string, unknown> } | null {
  let start = 0;
  for (let i = 0; i < s.steps.length; i++) {
    const st = s.steps[i];
    if (t < start + st.duration || i === s.steps.length - 1) return { index: i, into: Math.max(0, t - start), fx: (st.fx ?? {}) as Record<string, unknown> };
    start += st.duration;
  }
  return null;
}

export const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
