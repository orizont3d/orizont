// The mechanism is the start view's hand-over (globe-start/start-view.ts, core/handoff.ts: two globes matched on
// screen, then a cross-fade), turned into a function of the clip's time so that Play and the export draw the same
// frame:
// - the Art scene's camera is not flown on its own: on every frame it is set from the map's own view (where the
//   view's center falls on the frame, the globe's radius in px and the camera's distance in px, all read from the
//   map's projection of three points), so the two globes agree at every t and the fade can happen anywhere;
import { mapGlobeOutlinePx } from './handoff';
import { HOME_TRANSITION } from './home-flight';

export interface ArtGlobeLook {
  enabled: boolean;
  /** Seconds into the step after the globe's at which the cross-fade starts when the camera's path is not known (or
   *  never brings the silhouette past the frame), and the fade's length. */
  fadeAt: number; fade: number;
  /** True: the fade starts when the globe's silhouette has passed the frame's edges (edgeFadeStart). */
  edge: boolean;
  /** The ripple ring at the place's event, from the start of the fade: seconds (0 = none) and the radius it reaches (px on the 1080 px frame). */
  ripple: number; rippleSize: number;
  /** True: the events on the far side show through the planet, as in the original (off: a dot seen through the globe reads at a wrong place). */
  through: boolean;
  /** The land faces over the globe (the original's earthLand meshes); the country lines are always drawn. */
  land: boolean;
  /** The page behind the globe (the original's page is black). */
  bg: string;
}
export const ART_GLOBE: ArtGlobeLook = { enabled: false, fadeAt: 1, fade: HOME_TRANSITION.fadeS, edge: true, ripple: 1.2, rippleSize: 64, through: false, land: true, bg: '#000000' };

type Steps = { steps: { duration: number; fx?: unknown }[] };
const lookOf = (st: { fx?: unknown } | undefined): ArtGlobeLook | null => {
  const own = (st?.fx as { artGlobe?: Partial<ArtGlobeLook> } | undefined)?.artGlobe;
  return own?.enabled ? { ...ART_GLOBE, ...own } : null;
};
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

export interface ArtGlobeState {
  look: ArtGlobeLook;
  /** The scene's opacity over the map (1 on its own steps, falling to 0 over the fade). */
  alpha: number;
  /** The seconds since the first of the globe's steps in a row began: the clock of its pulses (it keeps counting through the fade). */
  clock: number;
  /** Seconds into the step after the globe's (null on the globe's own steps). */
  after: number | null;
}

// -- the hand-over at the frame's edge ---- The criterion: the fade starts when the silhouette (the limb) of the globe
// has passed the far pair of the frame's edges, that is when the radius of its disc on screen reaches half of the
// frame's LONGER side (left and right in 16:9, top and bottom in 9:16 and 4:5). From then on the frame holds no whole
// outline to compare, only the last of the space in its corners, and that goes during the short fade; the two grounds
// under it are the same color (the theme's). In 16:9 on a map 1440 px tall the criterion is met at zoom 4.3 over
// Romania (Europe from Ireland to the Caspian, about zoom 4.2). The disc is MapLibre's globe as its own camera sees it
// (core/handoff.ts mapGlobeOutlinePx: the camera 1.5 heights over the view's center), at the frame's center: exact for
// a view without pitch, which the opening flight is.

/** The clip's camera as a function of its time (lng, lat, zoom, bearing, pitch) and the map's size in its own (CSS)
 *  pixels: what the hand-over is computed from, the same in Play and in the export. */
export interface EdgeView { camAt: (t: number) => readonly number[]; w: number; h: number }

/** The radius of the globe's disc on screen over half of the frame's longer side: 1 or more = the silhouette has
 *  passed the far pair of edges. */
export function limbPast(cam: readonly number[], w: number, h: number): number {
  return mapGlobeOutlinePx(cam[2], h, cam[1]) / (Math.max(w, h) / 2);
}

/** The first second in [from, to] at which the silhouette has passed the frame's edges (to 1 ms); `from` when it
 *  already has, null when it never does. A scan at 30 steps a second, then a bisection: a function of the camera's
 *  path alone. */
export function edgeFadeStart(view: EdgeView, from: number, to: number): number | null {
  const past = (t: number) => limbPast(view.camAt(t), view.w, view.h) >= 1;
  if (!(view.w > 0) || !(view.h > 0) || !(to >= from)) return null;
  if (past(from)) return from;
  const n = Math.max(1, Math.ceil((to - from) * 30));
  for (let k = 1; k <= n; k++) {
    const t = from + ((to - from) * k) / n;
    if (!past(t)) continue;
    let lo = from + ((to - from) * (k - 1)) / n, hi = t;
    while (hi - lo > 0.001) { const mid = (lo + hi) / 2; if (past(mid)) hi = mid; else lo = mid; }
    return hi;
  }
  return null;
}

/** The atmosphere's strength (0-1) for a view: whole while the globe is well inside the frame, gone by the time its
 *  silhouette passes the edges (from 0.8 to 0.97 of that), so the fade that follows has no rim to lose. A function
 *  of the camera alone. */
export function rimAt(cam: readonly number[], w: number, h: number): number {
  return 1 - smooth((limbPast(cam, w, h) - 0.8) / 0.17);
}

/** How opaque the Art scene was drawn on the clip's last frame (0: not drawn), for what the frame writes over it
 *  (the country's name during the zoom, which the map's own label carries after the hand-over). */
let artShown = 0;
export function setArtGlobeShown(a: number) { artShown = a; }
export const artGlobeShownNow = () => artShown;
/** The country's name over the Art globe: from this zoom of the camera it comes in over half a level. */
export const nameShown = (zoom: number, from: number, until = 5) => smooth((zoom - from) / 0.5) * (1 - smooth((zoom - until) / 0.5));

const edgeStarts = new WeakMap<object, Map<string, number>>();
/** Seconds into step `i` (the step after the globe's, starting at `start`) at which the fade begins. */
function fadeStartIn(s: Steps, i: number, start: number, look: ArtGlobeLook, view?: EdgeView): number {
  if (!look.edge || !view) return look.fadeAt;
  let m = edgeStarts.get(s);
  if (!m) { m = new Map(); edgeStarts.set(s, m); }
  const key = `${i}|${view.w}|${view.h}`;
  let at = m.get(key);
  if (at === undefined) {
    // the last millisecond of the step is the next step's first view on a cut: kept out
    const t = edgeFadeStart(view, start, start + Math.max(0, s.steps[i].duration - 0.002));
    at = t === null ? look.fadeAt : t - start;
    m.set(key, at);
  }
  return at;
}

/** The Art globe at `t` seconds of the clip: null where it is not drawn (a clip without it, a step that neither has
 *  it nor follows one that has it, the fade over). `still`: reduced motion, a cut at the end of its steps. `view`:
 *  the camera's path and the map's size, for the hand-over at the frame's edge. */
export function artGlobeAt(s: Steps, t: number, still = false, view?: EdgeView): ArtGlobeState | null {
  let start = 0, run: number | null = null;
  for (let i = 0; i < s.steps.length; i++) {
    const st = s.steps[i], look = lookOf(st), inStep = t < start + st.duration || i === s.steps.length - 1;
    if (look) {
      run = run ?? start;
      if (inStep) return { look, alpha: 1, clock: Math.max(0, t - run), after: null };
    } else {
      const before = run !== null ? lookOf(s.steps[i - 1]) : null;
      if (inStep) {
        if (!before || still) return null;
        const after = t - start, alpha = 1 - smooth((after - fadeStartIn(s, i, start, before, view)) / Math.max(0.001, before.fade));
        return alpha > 0 ? { look: before, alpha, clock: Math.max(0, t - run!), after } : null;
      }
      run = null;
    }
    start += st.duration;
  }
  return null;
}

/** The second of the clip at which the scene has gone (the end of the fade after the globe's last step in the first
 *  run), null for a clip without it or one that ends on it. */
export function artGlobeEnd(s: Steps, still = false, view?: EdgeView): number | null {
  let start = 0;
  for (let i = 0; i < s.steps.length; i++) {
    const look = lookOf(s.steps[i]);
    start += s.steps[i].duration;
    if (look && i + 1 < s.steps.length && !lookOf(s.steps[i + 1])) return still ? start : start + fadeStartIn(s, i + 1, start, look, view) + look.fade;
  }
  return null;
}

export function rippleRing(s: number): { inner: number; outer: number } | null {
  if (!(s > 0) || s >= 1) return null;
  return { inner: 0.4 + s * 0.6, outer: 0.5 + s * 0.5 };
}

/** The ripple at `t` seconds of the clip: the share of its run (0-1) and the look, null outside it (and always under
 *  reduced motion: its final state is no ring). It starts with the cross-fade. */
export function rippleAt(s: Steps, t: number, still = false, view?: EdgeView): { share: number; look: ArtGlobeLook } | null {
  if (still) return null;
  let start = 0;
  for (let i = 0; i < s.steps.length; i++) {
    const st = s.steps[i], before = i > 0 && !lookOf(st) ? lookOf(s.steps[i - 1]) : null;
    if (t < start + st.duration || i === s.steps.length - 1) {
      if (!before || before.ripple <= 0) return null;
      const share = (t - start - fadeStartIn(s, i, start, before, view)) / before.ripple;
      return share > 0 && share < 1 ? { share, look: before } : null;
    }
    start += st.duration;
  }
  return null;
}

// ---- the camera: the map's own view, read from three projected points ----

/** Where a point `angle` radians from the view's center falls from that center on the screen (px), for a globe of
 *  radius `R` px seen by a camera `c` px over the center (MapLibre's globe: its camera stands at its "camera to
 *  center distance" over the surface, so the perspective's focal length is that distance). */
export const screenOffset = (angle: number, R: number, c: number) => (c * R * Math.sin(angle)) / (c + R * (1 - Math.cos(angle)));

/** The angle of the second, far point: seven tenths of the way to the horizon of a globe of radius `R` px seen from
 *  1.5 frame heights (MapLibre's default), so it is in view and far enough to measure the perspective. */
export const farAngle = (R: number, h: number) => 0.7 * Math.acos(1 / (1 + (1.5 * h) / Math.max(1e-6, R)));

export interface ArtCamera {
  /** The globe's radius on the frame and the camera's distance over the view's center, px. */
  R: number; c: number;
  /** The camera of the Art scene (unit globe): its distance from the globe's center in radii and its vertical field, degrees. */
  distance: number; fovDeg: number;
}

/** The Art scene's camera from the map's view: `near` px is where a point `delta` radians from the center falls,
 *  `far` px a point `eps` radians away (null: not measured, MapLibre's default perspective is taken). The camera
 *  then shows the unit globe exactly as the map shows its own: the same radius, the same perspective. */
export function artCamera(near: number, delta: number, far: number | null, eps: number, h: number): ArtCamera | null {
  if (!(near > 0) || !(delta > 0) || !(h > 0)) return null;
  const c0 = 1.5 * h;
  let R = near / delta, c = c0;
  // two rounds: the radius from the near point needs the distance, the distance from the far point needs the radius
  for (let k = 0; k < 3; k++) {
    if (far !== null && far > 0 && eps > 0) {
      const lost = R * Math.sin(eps) - far;
      const got = lost > 1e-9 ? (far * R * (1 - Math.cos(eps))) / lost : NaN;
      c = Number.isFinite(got) && got > 0.4 * h && got < 8 * h ? got : c0;
    }
    R = (near * (c + R * (1 - Math.cos(delta)))) / (c * Math.sin(delta));
  }
  return { R, c, distance: 1 + c / R, fovDeg: (2 * Math.atan(h / 2 / c) * 180) / Math.PI };
}

/** A place on the Art scene's unit globe (x toward longitude 180, y north, z toward 90 east). */
export function artPosition(lng: number, lat: number, radius = 1): [number, number, number] {
  const phi = ((90 - lat) * Math.PI) / 180, theta = (lng * Math.PI) / 180;
  return [-(radius * Math.sin(phi) * Math.cos(theta)), radius * Math.cos(phi), radius * Math.sin(phi) * Math.sin(theta)];
}

/** True when a place on the unit globe is on the side the camera sees (in front of the horizon). */
export const artVisible = (p: [number, number, number], cam: [number, number, number]) => p[0] * cam[0] + p[1] * cam[1] + p[2] * cam[2] > 1;

/** A ring of the original (5 degrees or less between two points: threeGeoJson.js needsInterpolation), so a line
 *  follows the globe and does not cut through it. */
export function densify(ring: number[][], maxDeg = 5): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[i + 1];
    out.push([a[0], a[1]]);
    if (!b) break;
    const n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / maxDeg);
    for (let k = 1; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}

export const artGlobeNote = (lang: 'ro' | 'en') => (lang === 'ro'
  ? 'Globul World Earthquakes Art: fiecare cutremur apare o singură dată, la momentul lui; mărimea este o arie (x3,2 pe unitate de magnitudine).'
  : 'The World Earthquakes Art globe: each earthquake appears once, at its own time; the size is an area (x3.2 per magnitude unit).');
