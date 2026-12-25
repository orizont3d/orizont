import { type Story } from '../stories';
import { chooseApex, flightAt, overviewOf, planFlight, type Flight, zoomBefore } from './pace-story';
import { stepCam } from './clip-story';
import { landsAt } from './windup-at';
import { stepAt, type Cam } from './step-at';
import { directView } from './direct-view';
import { EASE } from '../ease';
import { camOffsetAt } from '../tracks';

/** Each step's flight, planned once per story (and per reduced motion): the frames only read it. */
const flights = new WeakMap<Story, Map<string, Flight>>();
function flightInto(s: Story, i: number, start: number, still: boolean): Flight {
  let m = flights.get(s);
  if (!m) { m = new Map(); flights.set(s, m); }
  const key = `${i}${still ? 's' : ''}`;
  let f = m.get(key);
  if (!f) {
    const st = s.steps[i], prev = s.steps[i - 1];
    const from = stepCam(s, i - 1, prev.duration, start - prev.duration, still), to = stepCam(s, i, 0, start, still);
    // A paced flight keeps the overview the pacing chose; an unpaced one asking for the arc finds its own.
    const apex = st.arc ? st.apex ?? chooseApex(overviewOf(s), from, to, st) : null;
    f = planFlight(from, to, st, apex, still, zoomBefore(s.steps, i - 1, landsAt(s, i - 1)));
    m.set(key, f);
  }
  return f;
}

function baseCameraAt(s: Story, t: number, still = false): Cam {
  const { i, start, d } = stepAt(s, t);
  // A story whose reduced motion is still frames: each step its last view, cut to the next (no flight).
  if (still && s.clip?.reducedMotion === 'stills') return stepCam(s, i, d, start, true);
  const st = s.steps[i], u = t - start;
  const to = stepCam(s, i, u, start, still);
  if (i === 0) return [...to] as Cam;
  const fly = Math.max(0.001, Math.min(d, st.fly ?? Math.min(3, d * 0.6)));
  if (u >= fly) return [...to] as Cam;
  const prev = s.steps[i - 1];
  // A followed car moves under the flight: the straight blend onto where it is.
  if (st.follow || prev.follow) {
    const from = stepCam(s, i - 1, prev.duration, start - prev.duration, still);
    return directView(from, to, EASE.camera(Math.min(1, Math.max(0, u / fly))));
  }
  return flightAt(flightInto(s, i, start, still), u, fly);
}

/** The camera at t: the step's own (baseCameraAt) plus the offset its keyframe tracks give (editor MVP; core/tracks.ts).
 *  A step with no track returns the base camera untouched, so a story without `tracks` plays exactly as before; reduced motion plays none. */
export function cameraAt(s: Story, t: number, still = false): Cam {
  const cam = baseCameraAt(s, t, still);
  if (still) return cam;
  const { i, start, d } = stepAt(s, t), st = s.steps[i];
  if (!st.camTrack) return cam;
  const o = camOffsetAt(st.camTrack, t - start, i === 0 ? 0 : Math.max(0.001, Math.min(d, st.fly ?? Math.min(3, d * 0.6))), d);
  return [cam[0] + o.lng, cam[1] + o.lat, cam[2] + o.zoom, (cam[3] + o.bearing + 360) % 360, Math.min(85, Math.max(0, cam[4] + o.pitch))];
}
