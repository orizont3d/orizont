// The stars stay behind the map's globe (its space transparent) while the clip is on the globe projection; the still's
// own globe is always under the map's, which only grows. The first step holds its first view for the opening's length,
// so the clip's own times (music, lines, cuts) do not move. Pure. `bareBelow` ("from the globe to the county all at
// once"): the fly-out's bare look (the stars behind the globe, the plain fills alone) only while the globe does not
// fill the frame; above it the map fills in on the way down instead of all at once at the county. The reverse flight
// takes OPENING.fly seconds, not the ending's own length (the ending's clock is run at that pace), after a short still
// on the end card's globe. A short still, then the reverse flight at the descent's own speed from its first frame (no
// ease-in), 1 s for the ~1.2 zoom levels from the end card's globe to the first view (~1.1 levels a second, the first
// step's own pace: globe to county).
export const OPENING = { still: 0.3, fly: 1.0, bareBelow: 4 } as const;

export const opensOnGlobe = (story: { clip?: { opening?: string } }) => story.clip?.opening === 'globe';

/** The opening's length with a fly-out of `flyS` seconds. */
export const openingSeconds = () => OPENING.still + OPENING.fly;

/** The ending's own time (its fly-out `flyS` long) mirrored at the clip's time `u`: `flyS` at the start (the landing,
 *  the end card whole), down to 0 (the first step's view) at the opening's end, at the opening's own pace; null after. */
export function openingEndT(u: number, flyS: number, ease: (x: number) => number = (x) => x, slope = 0): number | null {
  if (!(flyS > 0) || u >= openingSeconds()) return null;
  const k = Math.min(1, Math.max(0, (u - OPENING.still) / OPENING.fly));
  // The camera leaves the landing
  // at rest and reaches the first view at the descent's own speed (`slope`, openingSlope), the first step carrying the
  // move on without a still or an ease-in (pace-story continues); the ending's eased progress read back to its time.
  return flyS * easeInverse(ease, 1 - arrive(k, slope));
}

/** 0 to 1 over u in [0, 1], leaving and arriving with slope `s` (a cubic Hermite; monotone for s in [0, 3]); s = 1 is
 *  a constant pace.: no longer leaving at rest, the zoom keeps one pace from the globe to the map. */
export function arrive(u: number, s: number): number {
  const x = Math.min(1, Math.max(0, u)), k = Math.min(3, Math.max(0, s));
  return (2 * k - 2) * x * x * x + (3 - 3 * k) * x * x + k * x;
}

/** The x in [0, 1] where a monotone ease reaches `e`. */
export function easeInverse(ease: (x: number) => number, e: number): number {
  let lo = 0, hi = 1;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (ease(mid) < e) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

/** The arrival's slope that matches the descent: its zoom speed at the opening's end (`zoomPerS`) over the flight's
 *  mean (the zoom from the landing to the first view, over OPENING.fly). */
export const openingSlope = (zoomPerS: number, landZ: number, firstZ: number) => (firstZ - landZ > 1e-6 ? Math.max(0, (zoomPerS * OPENING.fly) / (firstZ - landZ)) : 0);
