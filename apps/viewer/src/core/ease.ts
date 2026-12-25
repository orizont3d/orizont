// The camera's easings, shared by the live flights (map/use-camera.ts) and the export (video-timeline.ts).
import type { NamedEase } from './stories';

/** A CSS cubic-bezier(x1, y1, x2, y2) as a function of x (0..1): Newton's method on the curve's x, then its y. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const xOf = (t: number) => ((ax * t + bx) * t + cx) * t;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const d = (3 * ax * t + 2 * bx) * t + cx;
      if (Math.abs(d) < 1e-6) break;
      t = Math.min(1, Math.max(0, t - (xOf(t) - x) / d));
    }
    return ((ay * t + by) * t + cy) * t;
  };
}

/** A move whose speed
 *  rises on a raised cosine over the first `a` of its time, runs even, and settles over the last `b`. Its speed and its
 *  acceleration start and end at zero (no jerk at a key), and its peak is 1 / (1 - (a + b) / 2) of the mean speed. */
export function glide(a: number, b: number): (x: number) => number {
  const v = 1 / (1 - (a + b) / 2);
  const ramp = (t: number, r: number) => (r > 0 ? v * (t / 2 - (r / (2 * Math.PI)) * Math.sin((Math.PI * t) / r)) : 0);
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    if (x < a) return ramp(x, a);
    if (x > 1 - b) return 1 - ramp(1 - x, b);
    return v * (a / 2 + x - a);
  };
}
/** The clip's moves: off a key over a quarter of the move, an even pace, onto the next key over a longer third
 *  (the landing slower than the start, a heavy camera settling); peak 1.43 times the mean speed. */
export const GLIDE_IN = 0.25, GLIDE_OUT = 0.35;
export const GLIDE = glide(GLIDE_IN, GLIDE_OUT);

/** The easings of a move. `camera` (the default) is the design system's --ease-camera, cubic-bezier(.45, 0, .15, 1):
 *  a slow start and a long landing, the same curve live (use-camera's flyTo) and in the export. */
export const EASE: Record<NamedEase, (x: number) => number> = {
  camera: cubicBezier(0.45, 0, 0.15, 1),
  inOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2),
  linear: (x) => x,
  in: (x) => x * x * x,
  out: (x) => 1 - (1 - x) ** 3,
  // The clip's long flights: a quarter speeding up (a sine ramp), an even pace, a quarter slowing down; its
  // peak speed is 4/3 of the mean (the camera curve's is about 3), so a long move fits the clip's speed limits sooner.
  cruise: (x) => {
    const a = 0.25, v = 1 / (1 - a), ramp = (t: number) => v * (t / 2 - (a / (2 * Math.PI)) * Math.sin((Math.PI * t) / a));
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    return x < a ? ramp(x) : x > 1 - a ? 1 - ramp(1 - x) : v * (a / 2 + x - a);
  },
};
