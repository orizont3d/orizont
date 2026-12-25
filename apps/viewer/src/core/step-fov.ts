// A step's lens. `fov` on a step is the map's vertical field of view in degrees, or one of the lenses below; the
// clip moves it with the rest of the camera (over the flight into the step, on the camera's easing, even steps in the
// camera's distance), the export and Play setting it on the map each frame (map/mirror-map.ts follows the main map's).
// A story where no step names one never touches the map's field of view: MapLibre's own (36.87 degrees) stays.
//
// The lenses, as the vertical angle of a full-frame camera (24 mm tall) at a focal length, the normal one MapLibre's
// own: wide 24 mm, normal (MapLibre, about 36 mm), portrait 85 mm, tele 200 mm, plan the near-orthographic 1 degree of
// the plan mode (core/plan.ts).
//
// Vertigo (M9, the dolly zoom), the 15-minute probe: MapLibre keeps a zoom's scale on the ground at the centre whatever
// the field of view and moves the camera instead (its transform: cameraToCenterDistance = 0.5 / tan(fov / 2) x height),
// so a field of view changed at a fixed zoom IS a dolly zoom: the subject at the centre keeps its size, the perspective
// of what stands around it widens or flattens. Feasible with what is here (a step's fov changing over its hold); not
// built as a story field and not seen on a clip yet, so not promised: the limits to try are the sky showing at a wide
// angle and high pitch (core/camera-presets.ts noSkyPitch), and the camera's distance (x 5.6 from normal to tele) at a
// narrow one.
import { stepEase } from './motion-kit/step-ease';
import { DEFAULT_FOV, PLAN_FOV } from './plan';
import type { Story, StoryStep } from './stories';
import { followFov } from './follow';
import { stepAt } from './video-timeline';

export type Lens = 'wide' | 'normal' | 'portrait' | 'tele' | 'plan';

/** The vertical angle of a full-frame (24 mm tall) camera at a focal length in mm. */
const fullFrame = (mm: number) => (2 * Math.atan(12 / mm) * 180) / Math.PI;

export const LENSES: Record<Lens, number> = {
  wide: fullFrame(24),
  normal: DEFAULT_FOV,
  portrait: fullFrame(85),
  tele: fullFrame(200),
  plan: PLAN_FOV,
};

/** A step's field of view in degrees (its lens's), undefined when it names none. */
export function fovOf(st: Pick<StoryStep, 'fov'>): number | undefined {
  const f = st.fov;
  if (f === undefined) return undefined;
  return typeof f === 'number' ? f : LENSES[f];
}

/** Whether a story moves the field of view at all (only then does the clip set it on the map). */
export const usesFov = (s: Story) => s.steps.some((st) => st.fov !== undefined || st.follow?.chase !== undefined);

/** The lenses a story uses. A number counts as its own lens. */
export const lensesOf = (s: Story) => [...new Set(s.steps.map((st) => st.fov).filter((f) => f !== undefined).map(String))];

/** Even steps in the camera's distance between two angles (tan of the half angle, in log), at k (0..1). */
const between = (from: number, to: number, k: number) => {
  const half = (d: number) => Math.log(Math.tan((d * Math.PI) / 360));
  return (Math.atan(Math.exp(half(from) + (half(to) - half(from)) * k)) * 360) / Math.PI;
};

/** The field of view at the clip's `t`: null for a story that names none (the map's own stays); else the step's (or
 *  the normal one), moved from the step before's over the flight into it, on the camera's easing (as cameraAt's
 *  `fly`). `still` (reduced motion): the step's own at once. */
export function fovAt(clip: Story, t: number, still = false): number | null {
  if (!usesFov(clip)) return null;
  const { i, start, d } = stepAt(clip, t);
  // A chase camera's own field of view (it widens with the vehicle's speed, core/chase-camera.ts); the step after
  // it starts from the one the chase ended on.
  const st = clip.steps[i], to = followFov(st.follow, t - start, d) ?? fovOf(st) ?? DEFAULT_FOV;
  if (i === 0 || still) return to;
  const prev = clip.steps[i - 1];
  const from = followFov(prev.follow, prev.duration, prev.duration) ?? fovOf(prev) ?? DEFAULT_FOV;
  if (from === to) return to;
  const fly = Math.max(0.001, Math.min(d, st.fly ?? Math.min(3, d * 0.6)));
  const u = t - start;
  if (u >= fly) return to;
  return between(from, to, stepEase(st)(Math.max(0, u / fly)));
}

/** The link's lenses, for a look before a story is written (`lens=2:tele,4:wide`, steps counted from 1, a lens or degrees;
 *  in Play and the export alike). The story itself when the link names none. */
export function withLinkLens<S extends Story>(s: S, search: string): S {
  const v = new URLSearchParams(search).get('lens');
  if (!v) return s;
  const want = new Map<number, StoryStep['fov']>();
  for (const part of v.split(',')) {
    const m = /^(\d+):(wide|normal|portrait|tele|plan|\d+(?:\.\d+)?)$/.exec(part.trim());
    if (!m) continue;
    const lens = m[2] in LENSES ? (m[2] as Lens) : Math.min(150, Math.max(0.1, Number(m[2])));
    want.set(Number(m[1]) - 1, lens);
  }
  if (![...want.keys()].some((i) => s.steps[i])) return s;
  return { ...s, steps: s.steps.map((st, i) => (want.has(i) ? { ...st, fov: want.get(i) } : st)) };
}
