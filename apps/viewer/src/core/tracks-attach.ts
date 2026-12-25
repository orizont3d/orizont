// Puts each step's camera keys on the step, with the fly and duration of the full clip they were written
// against (core/tracks.ts). Done once at load, after the story is paced, so the cuts (which copy steps) carry the keys along.
import type { Story } from './stories';
import { flyOfStep } from './tracks';

/** `all` (the editor, `?edit=1` on the dev server): every step gets a camTrack, empty where the story has none, so the editor can change its keys in
 *  place and every copy of the step (the clip, the cuts) sees the change at once. An empty one changes nothing. */
export function attachTracks(s: Story, all = false): Story {
  const t = s.tracks;
  if (!t && !all) return s;
  return { ...s, steps: s.steps.map((st, i) => { const c = t?.steps[String(i)]?.camera; return c || all ? { ...st, camTrack: { keys: c ? { ...c.keys } : {}, fly: flyOfStep(i, st.duration, st.fly), duration: st.duration } } : st; }) };
}
