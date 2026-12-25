// The clip's short text: a story with `clip.text: 'short'` says in its clip only each
// step's short line(s) (`short`), one at a time, small and low in the frame; the steps' long texts stay in the app (the
// Play page's step card, the scroll mode, the slides). A line comes in `at` seconds into its step (the lines of a step
// share it evenly without), stays until the next line comes in (it may run into the next step, the camera already
// moving on) or until `to` seconds into its step, and fades in and out. The clip's last line rides the ending's fly-out
// and leaves before the end card's own words come in (never on screen with the globe's day, the weight line or the
// signature). Pure timing, one source for the Play preview, the export and the subtitle files.
import type { Story } from './stories';
import type { Lang } from './types';
import { landedAt } from './landing';

/** Seconds a line takes to come in or go. */
export const LINE_FADE = 0.3;

export const isShort = (s: Pick<Story, 'clip'>) => s.clip?.text === 'short';

export interface LineSlot { step: number; line: number; text: Record<Lang, string>; sub?: Record<Lang, string>; start: number; end: number }

/** Every short line of a clip on its clock: where it starts and ends (seconds). Empty for a story without short text. */
export function lineSlots(clip: Story): LineSlot[] {
  if (!isShort(clip)) return [];
  const out: (LineSlot & { to?: number })[] = [];
  let acc = 0;
  const withStep = (clip as { day?: number }).day !== undefined && ((clip as { day?: number }).day ?? 0) >= 29;
  clip.steps.forEach((st, i) => {
    const lines = st.short ?? [];
    const stepEnd = acc + st.duration;
    lines.forEach((ln, j) => {
      // Inside its step, after the line before it (a cut that shortens the step keeps the lines in order).
      // On a
      // step whose lines wait for the camera (`fx.lineAfterLanding: N`), the lines from N on are timed FROM THE LANDING
      // (their `at` counts from the second the camera stops); the ones before are said during the flight
      const wait = (st.fx as { lineAfterLanding?: boolean | number } | undefined)?.lineAfterLanding;
      const landing = typeof wait === 'number' && j >= wait ? landedAt(clip, acc, st.duration) : 0;
      const at = Math.min(landing + (ln.at ?? (j * st.duration) / lines.length), Math.max(0, st.duration - 0.5));
      const start = Math.max(acc + at, out[out.length - 1]?.start ?? 0);
      out.push({ step: i, line: j, text: ln.text, ...(ln.sub ? { sub: ln.sub } : {}), start, end: Infinity, to: ln.to !== undefined ? acc + Math.min(ln.to, st.duration) : withStep ? stepEnd : undefined });
    });
    acc += st.duration;
  });
  // A line ends where the next one starts (or at its own `to`); the last one with the clip. With clip.holdLastLine the
  // LAST line ignores its own `to` and stays to the clip's end, where the ending takes it on (one continuous
  // interval); other days unchanged
  const hold = !!(clip.clip as { holdLastLine?: boolean } | undefined)?.holdLastLine;
  return out.map(({ to, ...s }, k) => ({ ...s, end: hold && k === out.length - 1 ? acc : Math.min(to ?? Infinity, out[k + 1]?.start ?? acc) }));
}

/** The line on screen at `time` seconds into the clip and how visible it is (0..1); `fade` false (reduced motion):
 *  in and out at once. `ending`: seconds into the clip's ending (core/ending.ts), during which the last line stays
 *  until `leaveBy` (the end card's words) and fades out before it. */
export function lineAt(slots: LineSlot[], time: number, fade = true, ending?: { t: number; leaveBy: number }): { slot: LineSlot; alpha: number } | null {
  if (ending) {
    const last = slots[slots.length - 1];
    if (!last || !fade) return null;
    const a = Math.min(1, Math.max(0, (ending.leaveBy - ending.t) / LINE_FADE));
    return a > 0 ? { slot: last, alpha: a } : null;
  }
  const last = slots[slots.length - 1];
  for (const s of slots) {
    if (time < s.start || time >= s.end) continue;
    if (!fade) return { slot: s, alpha: 1 };
    // In over the first LINE_FADE, out over the last (the next line comes in once this one has gone); the clip's last
    // line stays whole to the clip's end (the ending takes it on).
    const a = Math.min(1, (time - s.start) / LINE_FADE, s === last ? 1 : (s.end - time) / LINE_FADE);
    return { slot: s, alpha: Math.max(0, a) };
  }
  return null;
}
