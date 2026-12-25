// How the clip goes into a step. `entry` on a step: 'fly' (the default, the camera flies as always), 'dissolve' or
// 'cut' (the camera cuts, no dissolve; the same as the older `cut: true`). A dissolve only where the two views do not
// touch (another place, or another part of the map whose frame does not overlap the one before): between views of the
// same map the camera keeps flying, so a dissolve asked there is played as a flight. Under reduced motion
// `clip.reducedMotion: "dissolve"` makes every step one still frame (as "stills") joined by dissolves instead of plain
// cuts. A story without `entry` and without that value is untouched: the same object comes back (core/content.ts reads
// every story through `withEntries`).
import { metresPerPixel } from './scale';
import type { Story, StoryStep } from './stories';
// The one file, not the barrel (core/video-timeline.ts), as content.ts
import { stepAt } from './video-timeline/step-at';

export type Entry = 'fly' | 'dissolve' | 'cut';

/** Seconds the old frame takes to dissolve into the new one (0.4-0.5 s in the idea). */
export const DISSOLVE_S = 0.45;

/** The width of the frame the contiguity is measured on, in px (the 16:9 export's, 1920). */
const FRAME_W = 1920;

/** Metres between two points on the sphere. */
function metres(a: [number, number], b: [number, number]): number {
  const r = Math.PI / 180, R = 6371008.8;
  const dLat = (b[1] - a[1]) * r, dLng = (b[0] - a[0]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Whether two steps' views touch: the same place and their frames' half widths (at their zooms) reach each other. A
 *  jump between views that do not touch is one a flight cannot carry (another city, another part of the map). */
export function contiguous(a: Pick<StoryStep, 'cam' | 'place'>, b: Pick<StoryStep, 'cam' | 'place'>, place: string): boolean {
  if ((a.place ?? place) !== (b.place ?? place)) return false;
  const half = (s: Pick<StoryStep, 'cam'>) => (FRAME_W / 2) * metresPerPixel(s.cam[1], s.cam[2]);
  return metres([a.cam[0], a.cam[1]], [b.cam[0], b.cam[1]]) <= half(a) + half(b);
}

/** How the clip goes into step `i` as played: what the step asks for, a dissolve between views that touch played as a
 *  flight; the first step of the clip (and steps left out of it) have none. */
export function entryOf(s: Story, i: number): Entry {
  const st = s.steps[i];
  if (!st || st.clip === false) return 'fly';
  let p = i - 1;
  while (p >= 0 && s.steps[p].clip === false) p--;
  if (p < 0) return 'fly';
  const want = st.entry ?? (st.cut ? 'cut' : 'fly');
  // A step that sets
  // its own dissolve (a hold or a length) dissolves even between touching views; the flight there showed the map
  // still loading.
  const own = st.dissolveHold !== undefined || st.dissolveS !== undefined;
  if (want === 'dissolve') return !own && contiguous(s.steps[p], st, s.place) ? 'fly' : 'dissolve';
  return want;
}

/** The story with each step's entry as it plays: a dissolve or a cut lands at once (`cut: true`, the clip's existing
 *  camera cut), a dissolve between touching views becomes a flight (`entry` dropped). The same object when no step asks
 *  for an entry. */
export function withEntries<S extends Story>(s: S): S {
  if (!s.steps.some((st) => st.entry !== undefined)) return s;
  const steps = s.steps.map((st, i) => {
    if (st.entry === undefined) return st;
    const e = entryOf(s, i);
    if (e === 'fly') { const { entry: _, ...rest } = st; void _; return rest as StoryStep; }
    return { ...st, entry: e, cut: true };
  });
  return { ...s, steps };
}

/** The link's say, for a look before a story is written (`entry=dissolve`, in Play and the export alike): every step
 *  that asks for nothing dissolves in where its view does not touch the one before (the rest still fly). The story
 *  itself when the link says nothing. */
export function withLinkEntries<S extends Story>(s: S, search: string): S {
  if (new URLSearchParams(search).get('entry') !== 'dissolve') return s;
  return withEntries({ ...s, steps: s.steps.map((st, i) => (i > 0 && st.entry === undefined && !st.cut ? { ...st, entry: 'dissolve' as const } : st)) });
}

/** Whether a clip has anything to dissolve (an entry, or reduced motion's dissolves): the export keeps its last frame
 *  only then. */
export const dissolves = (clip: Story, reduced = false) => (reduced && clip.clip?.reducedMotion === 'dissolve') || clip.steps.some((st, i) => i > 0 && st.entry === 'dissolve');

/** How much of the old frame is left over the new one at the clip's `t` (1 at the step's first frame, 0 once the
 *  dissolve is done, and on every step that does not dissolve). Eased (smoothstep), a function of the clip time alone. */
export function dissolveAt(clip: Story, t: number, reduced = false): number {
  const { i, start } = stepAt(clip, t);
  if (i === 0) return 0;
  const on = clip.steps[i].entry === 'dissolve' || (reduced && clip.clip?.reducedMotion === 'dissolve');
  if (!on) return 0;
  // A step may hold the old frame whole for `dissolveHold` s
  // (the new view's tiles and volumes load under it), then dissolve over `dissolveS` s. Still a function of the clip time.
  const st = clip.steps[i] as { dissolveHold?: number; dissolveS?: number };
  const hold = Math.max(0, st.dissolveHold ?? 0), len = Math.max(0.05, st.dissolveS ?? DISSOLVE_S);
  if (t - start < hold && t >= start) return 1;
  const u = (t - start - hold) / len;
  if (u >= 1 || u < 0) return 0;
  return 1 - u * u * (3 - 2 * u);
}

/** The step index of the clip at `t` (for the frame kept as the old one). */
export const clipStepAt = (clip: Story, t: number) => stepAt(clip, t).i;

/** Under reduced motion, a clip whose steps dissolve into each other is played as still frames (core/video-timeline.ts
 *  cameraAt reads `reducedMotion: "stills"`): the same clip with that value, made once per clip (the flights' cache is
 *  per story object). */
const stillsMemo = new WeakMap<Story, Story>();
export function stillsOf(clip: Story): Story {
  if (clip.clip?.reducedMotion !== 'dissolve') return clip;
  let v = stillsMemo.get(clip);
  if (!v) { v = { ...clip, clip: { ...clip.clip, reducedMotion: 'stills' } }; stillsMemo.set(clip, v); }
  return v;
}
