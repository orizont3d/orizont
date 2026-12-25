// Cirrus, stage 2: the two things that follow the road, both pure functions of the metres ridden on the
// line, so they are the same on every render and after any seek (nothing is kept from the frame before):
// - the lean into a bend, from the line's curvature over the 12 m before and behind the point (the window also smooths
//   the noise of a recorded track), the speed's square over the curvature against gravity, at most 20 degrees;
// - the short light trail behind the tail, 24 points at 0.5 m taken from the LINE at d - 1.1 - k * 0.5 (12 m), not
//   from where the bike has been.
import { carAlong } from './follow';

const M_LAT = 110540;
const mLng = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);
const G = 9.81;

export const LEAN_MAX_DEG = 20;
/** Metres each side of the point over which the bend is read. */
export const LEAN_WINDOW_M = 12;
/** A hang-off: the rider leans this much further than the machine (a fraction of its angle). */
export const RIDER_EXTRA_LEAN = 0.3;
/** Stage 4: 14 points at 0.5 m (7.6 m with the 1.1 m behind the tail; 24 over 12.6 m before). */
export const TRAIL = { n: 14, step: 0.5, behind: 1.1, width: 0.12, opacity: 0.7 } as const;
/** A trail point in metres east / north of the vehicle, `z` metres over the road (the tail bar's height, leaning). */
export interface TrailPoint { x: number; y: number; z: number }

/** Stage 3: the trail's ribbon as light, not paint; stage 4: the ribbon faces the camera. For `points`
 *  (oldest first, metres east / north of the vehicle, `z` over the road) two triangles per segment, each vertex ON the
 *  centre line (the two of a pair are the same point): the shader pushes them apart across the view by `side` x `width`
 *  (half, metres), perpendicular to `dir` (the line's direction there) and to the eye, so the ribbon is never seen
 *  edge-on (after spite's MeshLine, MIT: a line as a strip widened towards the camera; written here, no dependency).
 *  `along` is 0 at the oldest point and 1 at the newest, for the fade. The width shrinks towards the tail: `width` at
 *  the newest point, `width x taper` at the oldest. Empty for fewer than two points. */
export function trailRibbon(points: { x: number; y: number; z?: number }[], width: number, taper = 0.3): { positions: Float32Array; along: Float32Array; side: Float32Array; width: Float32Array; dir: Float32Array } {
  const n = points.length;
  if (n < 2) return { positions: new Float32Array(0), along: new Float32Array(0), side: new Float32Array(0), width: new Float32Array(0), dir: new Float32Array(0) };
  const pos: number[] = [], al: number[] = [], sd: number[] = [], wd: number[] = [], dr: number[] = [];
  const at = (i: number) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)];
    const dx = b.x - a.x, dy = b.y - a.y, dz = (b.z ?? 0) - (a.z ?? 0), len = Math.hypot(dx, dy, dz) || 1;
    const t = i / (n - 1);
    return { t, w: (width * (taper + (1 - taper) * t)) / 2, d: [dx / len, dy / len, dz / len] as const };
  };
  const push = (i: number, s: number) => {
    const p = points[i], { t, w, d } = at(i);
    pos.push(p.x, p.y, p.z ?? 0); al.push(t); sd.push(s); wd.push(w); dr.push(...d);
  };
  for (let i = 0; i < n - 1; i++) {
    push(i, 1); push(i, -1); push(i + 1, 1);
    push(i + 1, 1); push(i, -1); push(i + 1, -1);
  }
  return { positions: new Float32Array(pos), along: new Float32Array(al), side: new Float32Array(sd), width: new Float32Array(wd), dir: new Float32Array(dr) };
}

type Line = [number, number][];
const wrap = (a: number) => ((a + 540) % 360) - 180;

/** The point `d` metres along the line in the metres east / north of the line's first point (its lane, held at the ends). */
function metresAt(line: Line, d: number): [number, number] {
  const p = carAlong(line, d), k = mLng(line[0][1]);
  return [(p.lng - line[0][0]) * k, (p.lat - line[0][1]) * M_LAT];
}

/** Signed bank in degrees (positive = right turn, as the vehicle layer's roll) at `d` metres, riding at `speed` m/s.
 *  Zero where the line gives no direction (the ends, a standstill). */
export function leanAt(line: Line, d: number, speed: number, maxDeg = LEAN_MAX_DEG): number {
  if (line.length < 2 || !(speed > 0)) return 0;
  const L = LEAN_WINDOW_M;
  const a = metresAt(line, d - L), b = metresAt(line, d), c = metresAt(line, d + L);
  const l0 = Math.hypot(b[0] - a[0], b[1] - a[1]), l1 = Math.hypot(c[0] - b[0], c[1] - b[1]);
  if (l0 < L / 2 || l1 < L / 2) return 0; // held at an end: no bend to read
  const h0 = (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI, h1 = (Math.atan2(c[0] - b[0], c[1] - b[1]) * 180) / Math.PI;
  const kappa = (wrap(h1 - h0) * Math.PI) / 180 / ((l0 + l1) / 2); // rad per metre, signed
  const lean = (Math.atan2(speed * speed * kappa, G) * 180) / Math.PI;
  return Math.max(-maxDeg, Math.min(maxDeg, lean));
}

/** The trail's points in metres east / north of the point at `d`, oldest first (so the ribbon fades towards the tail);
 *  shorter near the start of the line, where there is no road behind. Stage 4: the points are where the tail
 *  bar WAS, `height` m over the road and leaning with the machine there (the bar swings sideways by height x sin(lean),
 *  to the right of the line's direction when the lean is positive), so the streak follows the bike into a bend. */
export function trailAt(line: Line, d: number, speed = 0, height = 0): TrailPoint[] {
  const [x0, y0] = metresAt(line, d);
  const out: TrailPoint[] = [];
  for (let k = TRAIL.n - 1; k >= 0; k--) {
    const back = TRAIL.behind + k * TRAIL.step;
    if (d - back < 0) continue;
    const [x, y] = metresAt(line, d - back);
    const lean = height > 0 ? (leanAt(line, d - back, speed) * Math.PI) / 180 : 0;
    const b = (carAlong(line, d - back).bearing * Math.PI) / 180; // right of the direction of travel: (cos b, -sin b)
    const s = height * Math.sin(lean);
    out.push({ x: x - x0 + Math.cos(b) * s, y: y - y0 - Math.sin(b) * s, z: height * Math.cos(lean) });
  }
  return out;
}
