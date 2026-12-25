import { CAMERA_CAPS, cameraDelta } from './camera-delta';
import { type Cam } from './step-at';

/** The share of the caps a move takes per unit of its progress, at its fastest: the seconds it needs at capped speed.
 *  `at(u)` is the view at progress u (0..1), eased as it plays. */
export function secondsAtCaps(at: (u: number) => readonly number[], n = 480): number {
  let need = 0, prev = at(0);
  for (let j = 1; j <= n; j++) {
    const c = at(j / n), d = cameraDelta(prev, c);
    need = Math.max(need, (d.zoom * n) / CAMERA_CAPS.zoom, (d.bearing * n) / CAMERA_CAPS.bearing, (d.pitch * n) / CAMERA_CAPS.pitch, (d.pan * n) / CAMERA_CAPS.pan);
    prev = c;
  }
  // A little room for the frames between the samples.
  return need * 1.04;
}
export const MIN_HOLD = 1.2, APEX_HOLD = 1.3, OVERVIEW_RISE = 1.5;
export const ANTICIPATION = { seconds: 0.35, share: 0.04, after: 2 } as const;
export const MIN_MOVE = 1.5, REVERSAL_GAP = 2;
export const VISIBLE = { zoom: 0.1, bearing: 2, pitch: 2, pan: 40 } as const;
export const BIG = { zoom: 2, pan: 1920 } as const;
/** Whether a move from `a` to `b` changes the frame visibly. */
export const visibleMove = (a: readonly number[], b: readonly number[]) => { const d = cameraDelta(a, b); return d.zoom >= VISIBLE.zoom || d.bearing >= VISIBLE.bearing || d.pitch >= VISIBLE.pitch || d.pan >= VISIBLE.pan; };
/** The anticipation's reach: 4 % of the camera's distance (zoom levels), 4 % of the 1920 px frame (the slide), and at
 *  most this share of the move's own progress. */
export const ANT_ZOOM = Math.log2(1 + ANTICIPATION.share), ANT_PAN = ANTICIPATION.share * 1920, ANT_MAX = 0.08;

export const shortTurn = (d: number) => ((((d + 540) % 360) + 360) % 360) - 180;
const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * Math.PI) / 360));
const latOf = (y: number) => ((2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180) / Math.PI;
export function directView(a: Cam, b: Cam, k: number, q = k): Cam {
  if (k >= 1 && q >= 1) return [...b] as Cam;
  if (k === 0 && q <= 0) return [...a] as Cam;
  const kc = Math.min(1, Math.max(0, q)), dz = b[2] - a[2], z = a[2] + dz * k;
  const p = Math.abs(dz) < 1e-3 ? k : (2 ** -z - 2 ** -a[2]) / (2 ** -b[2] - 2 ** -a[2]);
  const ya = mercY(a[1]), yb = mercY(b[1]);
  return [a[0] + (b[0] - a[0]) * p, latOf(ya + (yb - ya) * p), z, (a[3] + shortTurn(b[3] - a[3]) * kc + 360) % 360, a[4] + (b[4] - a[4]) * kc];
}
