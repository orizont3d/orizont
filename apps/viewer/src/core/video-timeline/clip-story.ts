import { type Story } from '../stories';
import { type Cam } from './step-at';
import { followCamera, hourOf } from '../follow';
import { clockAt } from './clock-at';
import { alongPath } from '../camera-arc';
import { holdProgress } from './hold-progress';
import { paceStory, spanAt, viewOfStep, carriesOn } from './pace-story';
import { ANT_MAX, ANT_ZOOM } from './direct-view';
import { PULL_BACK, windupAt } from './windup-at';
import { alongView } from '../along';
import { heavyFollowCamera } from '../heavy-follow';

/** Where step i's camera is `u` seconds into it: its own view (moving on by `hold` once landed, E2), or riding with
 *  the followed car. `still` (reduced motion): the step's own move is not played, the camera stands where it ends
 *  (no orbit, no crane). */
export function stepCam(s: Story, i: number, u: number, startOf: number, still = false): Cam {
  const st = s.steps[i];
  if (st.follow) return st.follow.smooth ? heavyFollowCamera(st.follow, u, st.duration, hourOf(clockAt(s, startOf + u))) : followCamera(st.follow, u, st.duration, hourOf(clockAt(s, startOf + u)));
  if (st.path?.length) return alongPath([st.cam, ...st.path], still ? 1 : holdProgress(s, i, u), { start: carriesOn(s, i), end: carriesOn(s, i + 1) });
  const cam = viewOfStep(st);
  if (!st.hold && !st.along) return cam;
  const h = st.hold ?? {};
  let k = still ? 1 : holdProgress(s, i, u);
  const kc = k;
  // The anticipation (`hold.anticipate`): the zoom first gives back 4 % the other way (a crane down pulls back), eased
  // out and in, then the move runs from there; none under reduced motion, none for a move without zoom.
  if (!still && h.anticipate && h.zoom) {
    const w = spanAt(s, i), eps = Math.min(ANT_MAX, ANT_ZOOM / Math.abs(h.zoom)), x = u - (w.from - w.ant);
    k = x < w.ant ? (x <= 0 ? 0 : (-eps * (1 - Math.cos((Math.PI * x) / w.ant))) / 2) : -eps + (1 + eps) * k;
  }
  // The wind-up at the step's end, 5 % closer, before the ending's fly-out pulls away.
  const wind = still || !h.windup ? 0 : PULL_BACK * windupAt(u, st.duration, h.windup);
  // A line travelled, its centre and zoom on k (the anticipation too), its bearing and pitch on kc.
  if (st.along) { const c = alongView(st, k, kc); c[2] += wind; return c; }
  const [lng, lat, zoom, bearing, pitch] = cam;
  return [lng, lat, zoom + (h.zoom ?? 0) * k + wind, (bearing + (h.bearing ?? 0) * kc + 360) % 360, Math.min(85, Math.max(0, pitch + (h.pitch ?? 0) * kc))];
}

/** The clip's story: the steps marked `clip: false` stay in the scroll and the slides only. */
export function clipStory(s: Story, keep: 'full' | 'cut' = 'full'): Story {
  const paced = paceStory(s);
  // The lines for the cuts alone (`only: 'cut'`) are not said in the full clip; a cut (cutFor) asks for the
  // clip with the cut lines kept and the full-only ones dropped instead.
  const drop = keep === 'full' ? 'cut' : 'full';
  const steps = paced.steps.filter((st) => st.clip !== false).map((st) => (st.short?.some((ln) => ln.only === drop) ? { ...st, short: st.short.filter((ln) => ln.only !== drop) } : st));
  return steps.length === paced.steps.length && steps.every((st, i) => st === paced.steps[i]) ? paced : { ...paced, steps };
}
