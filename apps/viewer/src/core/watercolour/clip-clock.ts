// The watercolour on a clip's timeline: which step's look is painting at a moment, and since when.
import { watercolourOf, type WatercolourLook } from './look';

/** The watercolour of a clip at `time`: the look of the step there and when its painting began. Consecutive steps
 *  with the same look share one painting and one clock (the finished painting held over the next steps); the clock
 *  starts when the first of them has landed (its `fly` seconds after its start). Null: no watercolour now. */
export function watercolourAt(steps: { duration: number; fx?: unknown; fly?: number }[], time: number): { look: WatercolourLook; start: number; first: number } | null {
  let acc = 0, i = -1, start = 0;
  for (let k = 0; k < steps.length; k++) { if (time >= acc) { i = k; start = acc; } acc += steps[k].duration; }
  if (i < 0) return null;
  const look = watercolourOf(steps[i].fx);
  if (!look.enabled) return null;
  const key = JSON.stringify(look);
  let first = i;
  while (first > 0 && JSON.stringify(watercolourOf(steps[first - 1].fx)) === key) { first--; start -= steps[first].duration; }
  return { look, start: start + (steps[first].fly ?? 0), first };
}
