// The line is resampled and smoothed into a spine (a moving mean over 240 m, twice: no corner for the camera to jolt
// at, the ends kept), and the camera's centre slides along it ahead of the ribbon's head: `lead` metres ahead at the
// start, none at the end, where the head arrives under it. The ribbon (map/transit-ribbon.ts) measures its pieces on
// the same spine, so the head and the camera share one progress. Pure; read by core/video-timeline.ts.
import type { StoryStep } from './stories';

type Cam = [number, number, number, number, number];
type Pt = [number, number];
export interface Spine { pts: Pt[]; cum: number[]; length: number }

const M = 111320;
const spines = new WeakMap<Pt[], Spine>();

/** The line as a spine: resampled every `step` metres, smoothed over `win` metres (twice), its cumulative metres. */
export function spineOf(line: Pt[], step = 10, win = 240): Spine {
  const hit = spines.get(line);
  if (hit) return hit;
  const k = Math.cos((line[0][1] * Math.PI) / 180);
  const dist = (a: Pt, b: Pt) => Math.hypot((b[0] - a[0]) * k * M, (b[1] - a[1]) * M);
  let pts: Pt[] = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], n = Math.max(1, Math.ceil(dist(a, b) / step));
    for (let j = 1; j <= n; j++) pts.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]);
  }
  const h = Math.max(1, Math.round(win / 2 / step));
  for (let pass = 0; pass < 2; pass++) {
    pts = pts.map((_, i) => {
      // The window shrinks at the ends (symmetric), so the first and the last point stay where they are.
      const w = Math.min(h, i, pts.length - 1 - i);
      let x = 0, y = 0;
      for (let j = i - w; j <= i + w; j++) { x += pts[j][0]; y += pts[j][1]; }
      return [x / (2 * w + 1), y / (2 * w + 1)] as Pt;
    });
  }
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i - 1], pts[i]));
  const s = { pts, cum, length: cum[cum.length - 1] };
  spines.set(line, s);
  return s;
}

/** The point `d` metres along the spine (held at its ends). */
export function pointOn(s: Spine, d: number): Pt {
  const { pts, cum } = s;
  if (d <= 0) return pts[0];
  if (d >= s.length) return pts[pts.length - 1];
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= d) lo = m; else hi = m; }
  const u = (d - cum[lo]) / (cum[hi] - cum[lo] || 1);
  return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * u, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * u];
}

/** The step's camera at its move's progress k (0..1): the centre on the spine `lead` metres ahead of the head (k of the
 *  way), the lead shrinking to none at the end; the step's own view at k = 0 (its centre's offset from the spine fades
 *  out with k); zoom, bearing and pitch by the step's `hold`, with the same progress. */
export function alongView(st: StoryStep, k: number, kc = k): Cam {
  const a = st.along!, s = spineOf(a.line), lead = Math.min(a.lead ?? 0, s.length);
  const p = pointOn(s, lead + (s.length - lead) * k), p0 = pointOn(s, lead), w = 1 - k;
  const [lng, lat, z, b, pitch] = st.cam, h = st.hold ?? {};
  return [p[0] + (lng - p0[0]) * w, p[1] + (lat - p0[1]) * w, z + (h.zoom ?? 0) * k, (b + (h.bearing ?? 0) * kc + 360) % 360, Math.min(85, Math.max(0, pitch + (h.pitch ?? 0) * kc))];
}
