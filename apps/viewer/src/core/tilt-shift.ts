// Tilt-shift on the export frame: a band in focus across the frame, the rest blurred more and more towards the
// edges, a touch more saturation: the "miniature city" look, without depth (a band, not a depth of field). Pure
// numbers here; ui/tilt-shift-draw.ts composites it with Canvas 2D filters.

/** fx.tiltShift.*. Off by default. */
export const TILT_SHIFT = {
  enabled: false,
  /** The band's centre, 0 top .. 1 bottom of the frame. */
  focusY: 0.55,
  /** The band's height in focus, share of the frame. */
  band: 0.22,
  /** The ramp from sharp to fully blurred, share of the frame, on each side of the band. */
  feather: 0.18,
  /** Blur at the edges, % of the frame height. */
  blur: 0.6,
  /** Saturation of the whole frame (1 = as is). */
  saturation: 1.15,
};
export type TiltShiftLook = typeof TILT_SHIFT;

/** The blurred layer's opacity down the frame, as gradient stops [offset 0..1, alpha 0..1]: 1 at the edges, 0 in the
 *  band, a linear ramp of `feather` on each side; clamped inside the frame and sorted. */
export function maskStops(focusY: number, band: number, feather: number): [number, number][] {
  const c = (x: number) => Math.min(1, Math.max(0, x));
  const top = c(focusY - band / 2), bottom = c(focusY + band / 2);
  const f = Math.max(1e-6, feather);
  // Alpha at the frame's edge: 1 when the whole ramp fits, less when the ramp runs past the edge, 0 when the band covers it.
  const edgeTop = c(top / f), edgeBottom = c((1 - bottom) / f);
  const stops: [number, number][] = [[0, edgeTop]];
  if (top - f > 0) stops.push([top - f, 1]);
  stops.push([top, 0], [bottom, 0]);
  if (bottom + f < 1) stops.push([bottom + f, 1]);
  stops.push([1, edgeBottom]);
  return stops;
}

/** The blur radius in pixels for a frame of height h. */
export function blurPx(look: Pick<TiltShiftLook, 'blur'>, h: number): number {
  return Math.max(0, (look.blur / 100) * h);
}
