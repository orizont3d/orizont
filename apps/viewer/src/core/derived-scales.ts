// A story never types a map scale "1:N" by hand: the scale where the map's data ends is read from the camera of the
// step that goes below it (the first step with the close-up on), so a changed camera cannot leave a wrong "1:130" in a
// counter or a note. A story writes `"dataEnds": "auto"` in a step's scaleCounter and `{dataEnds}` in a text, and this
// fills both once, at load.
import { roundRatio, scaleRatio } from './scale';
import type { Story } from './stories';

export const DATA_ENDS_TOKEN = '{dataEnds}';

/** N of the "1:N" at which the step with the close-up begins (its first camera), or 0 when no step has one. */
export function dataEndsOf(steps: readonly { cam: readonly number[]; fx?: unknown }[]): number {
  const s = steps.find((st) => (st.fx as { closeup?: { enabled?: boolean } } | undefined)?.closeup?.enabled);
  return s && s.cam.length >= 3 ? roundRatio(scaleRatio(s.cam[1], s.cam[2])) : 0;
}

const fill = (v: unknown, n: number): unknown => {
  if (typeof v === 'string') return v.includes(DATA_ENDS_TOKEN) ? v.split(DATA_ENDS_TOKEN).join(`1:${n}`) : v;
  if (Array.isArray(v)) return v.map((x) => fill(x, n));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'dataEnds' && x === 'auto' ? n : fill(x, n)]));
  return v;
};
const uses = (s: Story) => JSON.stringify(s.steps).includes('"dataEnds":"auto"') || JSON.stringify(s.steps).includes(DATA_ENDS_TOKEN);

/** The story with its derived scales filled in; a story that asks for none comes back as it is. */
export function withDerivedScales(s: Story): Story {
  if (!uses(s)) return s;
  const n = dataEndsOf(s.steps);
  return { ...s, steps: fill(s.steps, n) as Story['steps'] };
}
