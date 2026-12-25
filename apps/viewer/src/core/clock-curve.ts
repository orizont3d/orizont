// A step's clock from `t` to `t2` may slow towards its end (`tSlow`); one curve for
// every place that reads that clock (the clip's clock, the dawn front's, the scroll scrub), and its inverse.

/** The share of the step's time span reached at the share `k` (0..1) of its duration. */
export const clockShare = (k: number, tSlow?: number) => { const x = Math.min(1, Math.max(0, k)); return tSlow && tSlow > 1 ? 1 - Math.pow(1 - x, tSlow) : x; };
/** The share of the duration at which the clock reaches the share `p` of its span (the inverse of clockShare). */
export const clockShareInverse = (p: number, tSlow?: number) => { const x = Math.min(1, Math.max(0, p)); return tSlow && tSlow > 1 ? 1 - Math.pow(1 - x, 1 / tSlow) : x; };

/** A step's clock by knots [share of the step's duration, share of its span], piecewise linear and monotone (the ride
 *  fast, the queue's minutes faster, back to the real pace); without, clockShare. */
export function clockShareCurve(k: number, tSlow?: number, curve?: [number, number][]): number {
  if (!curve || curve.length < 2) return clockShare(k, tSlow);
  const x = Math.min(1, Math.max(0, k));
  for (let i = 1; i < curve.length; i++) {
    const [a, pa] = curve[i - 1], [b, pb] = curve[i];
    if (x <= b) return pa + (pb - pa) * ((x - a) / Math.max(1e-9, b - a));
  }
  return curve[curve.length - 1][1];
}
