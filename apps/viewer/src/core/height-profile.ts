// The height profile along the line grows with the ribbon drawing it (core/ribbon-draw.ts). The
// clip draws it from images made once, PROFILE_STEPS + 1 of them along the ride; Play draws the same steps.

/** How many steps the profile grows in, the ride's start (0) to its end. */
export const PROFILE_STEPS = 40;

/** The step of the profile at the ribbon's head `k` (0..1); -1, the profile in full (no head: a later step, or
 *  reduced motion). */
export const profileStep = (k: number | null | undefined): number => (typeof k === 'number' ? Math.max(0, Math.min(PROFILE_STEPS, Math.round(k * PROFILE_STEPS))) : -1);

/** The chart's cursor (a fractional index into the series' `n` values) at a step; undefined in full. */
export const profileCursor = (step: number, n: number): number | undefined => (step < 0 ? undefined : (step / PROFILE_STEPS) * Math.max(0, n - 1));
