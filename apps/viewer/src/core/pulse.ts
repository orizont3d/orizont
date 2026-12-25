// Pulse rings on the shared clock: rings that grow out of a point and fade, `count` of them evenly spaced in time,
// on the story's focus. Pure timing here; map/story-marks.ts draws them as an animated icon.

/** fx.pulse.*. Off by default. Colour empty = the theme's accent. */
export const PULSE = { enabled: false, period: 2.4, scale: 1, width: 2, color: '', count: 2 };
export type PulseLook = typeof PULSE;

/** Ring i of `count` at `seconds`: its radius as a share of the icon's (0..1) and its opacity (1 at the start, 0 at the edge). */
export function ringAt(seconds: number, i: number, count: number, period: number): { r: number; alpha: number } {
  const k = ((seconds / Math.max(0.1, period) + i / Math.max(1, count)) % 1 + 1) % 1;
  return { r: 0.12 + 0.88 * k, alpha: Math.pow(1 - k, 1.6) };
}
