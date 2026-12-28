// Play's progress with the clip's ending in it. The ending (the fly-out to the globe, the cross-fade, the hold) is
// the last section of the bar: a mark of its own, the time counted to its end, a seek past the steps lands in it.
// Pure: the story and the times in.
import { endHoldOf } from './constellation';
import { endsOnCut, hasEnding } from './story-ending';
import { ENDING, endingFadeOf, endingFlyOf, endingLength } from './ending';

type Ends = { day: number; place?: string; clip?: { endingFly?: number; endHold?: number; ending?: 'cut' | 'none' } };

export const endingSecondsOf = (story: Ends, reducedMotion: boolean): number => (hasEnding(story) ? endingLength(endHoldOf(story, ENDING.hold), reducedMotion ? 'still' : endsOnCut(story) ? 'cut' : 'fly', endingFlyOf(story), endingFadeOf(story as never)) : 0);

export interface SeekTarget { /** The step landed in, or the steps' count for the ending. */ step: number; /** Seconds into it. */ into: number; ending: boolean }

/** Where a seek to `time` (seconds of the whole clip, its ending included) lands: a step (the steps left out of the
 *  clip passed over) or, past `total`, the ending. */
export function seekTarget(time: number, steps: { duration: number; clip?: boolean }[], total: number, endingSeconds: number): SeekTarget {
  if (endingSeconds > 0 && time >= total) return { step: steps.length, into: Math.min(endingSeconds - 0.001, Math.max(0, time - total)), ending: true };
  let i = 0, start = 0, at = 0;
  for (let k = 0; k < steps.length; k++) {
    if (steps[k].clip === false) continue;
    if (at <= time) { i = k; start = at; }
    at += steps[k].duration;
  }
  return { step: i, into: Math.max(0, time - start), ending: false };
}

/** The marks on the bar, as shares of its width: each step shown in the clip at its start, then the ending's. */
export function playMarks(steps: { duration: number; clip?: boolean }[], total: number, endingSeconds: number): { at: number; step: number; ending: boolean }[] {
  const all = total + endingSeconds, out: { at: number; step: number; ending: boolean }[] = [];
  let start = 0;
  steps.forEach((st, i) => { if (st.clip === false) return; out.push({ at: start / all, step: i, ending: false }); start += st.duration; });
  if (endingSeconds > 0) out.push({ at: total / all, step: steps.length, ending: true });
  return out;
}
