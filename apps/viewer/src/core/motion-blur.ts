// Motion blur at export: each output frame is the mean of SUBFRAMES map renders, taken at times spread across the
// shutter and centred on the frame's own time (so the cards, drawn at that time, stay on the blurred picture).
// 180 degrees is a shutter open for half the frame. Pure: the export drives its clock from these times.

/** Sub-frames per output frame. */
export const SUBFRAMES = 8;

/** The shutter angle in degrees; 180 is the film standard, a shutter open for half of the frame. */
export const SHUTTER_DEGREES = 180;

/** The seconds between two sub-frames: the shutter's open time over the sub-frames. */
export const subStep = (fps: number, n = SUBFRAMES, shutter = SHUTTER_DEGREES) => (shutter / 360) / (fps * n);

/**
 * The times (seconds) of the sub-frames of the frame at `time`: `n` samples at the middle of equal slices of the
 * shutter, centred on `time`. They stay inside [lo, hi] (the frame's step, or the clip), so a blurred frame never
 * mixes two steps at a cut. `n` = 1 is the sharp frame: `[time]`.
 */
export function subFrameTimes(time: number, fps: number, n = SUBFRAMES, shutter = SHUTTER_DEGREES, lo = 0, hi = Infinity): number[] {
  if (n <= 1) return [time];
  const step = subStep(fps, n, shutter);
  return Array.from({ length: n }, (_, i) => Math.min(hi, Math.max(lo, time + (i - (n - 1) / 2) * step)));
}

/** The weight of sub-frame `k` (0-based) in a running mean: drawn with this alpha over the mean of the first `k`. */
export const meanWeight = (k: number) => 1 / (k + 1);
