// How many device pixels a full-screen canvas of our own gets: the screen's own ratio, at most 2, and at most about
// 6 million pixels in all, so a large screen at 2x (2560 x 1440 css px = 14.7 M) does not draw four times the pixels
// of a common one. The map's canvas has its own governor (map/quality.ts); exports set their own size.
export const PIXEL_BUDGET = 6e6;

export function canvasDpr(w: number, h: number, device = typeof devicePixelRatio === 'number' ? devicePixelRatio : 1): number {
  const ratio = Math.min(device || 1, 2);
  if (!(w > 0 && h > 0)) return ratio;
  return Math.min(ratio, Math.sqrt(PIXEL_BUDGET / (w * h)));
}
