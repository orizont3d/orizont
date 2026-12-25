export const IMAGE_FADE = 0.8;

/** The image's opacity `u` seconds into its own step of `duration`; `after`: seconds into the next step (null: not there yet). */
export function imageAlpha(u: number, duration: number, after: number | null, fade = true, fadeIn = IMAGE_FADE): number {
  if (after !== null) return fade ? Math.max(0, 1 - after / IMAGE_FADE) : 0;
  if (u < 0 || u > duration) return 0;
  // A picture may dissolve in over its own seconds.
  return fade ? Math.min(1, u / Math.max(0.05, fadeIn)) : 1;
}

/** Cover-fit: the image's drawn box over a frame w x h (centred, the frame filled, the overflow cut). */
export function coverBox(iw: number, ih: number, w: number, h: number): { x: number; y: number; w: number; h: number } {
  const k = Math.max(w / iw, h / ih), dw = iw * k, dh = ih * k;
  return { x: (w - dw) / 2, y: (h - dh) / 2, w: dw, h: dh };
}

// A step after the picture's can keep it, shrunk into the frame's top-right corner and
// semi-transparent, over the map seen from the picture's own angle: a comparison, not a cut. `inset` on that step's
// image: the width as a share of the frame, the opacity it settles at, the seconds it takes (eased), the margin.
// `side: 'left'` = the picture as the frame's left half (its aspect kept, centred
// vertically, up to the frame's height), the map in the right half: the 1617 engraving beside today's hills.
export const IMAGE_INSET: { width: number; alpha: number; seconds: number; margin: number; side: 'top-right' | 'left' | 'bottom-right'; /** Seconds the picture stays full-frame before shrinking. */ hold: number } = { width: 0.4, alpha: 0.62, seconds: 1.2, margin: 0.025, side: 'top-right', hold: 0 };
export type ImageInset = Partial<typeof IMAGE_INSET>;
const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** The inset's box: top-right, `width` of the frame (never taller than 45 % of the frame), the picture's aspect kept. */
export function insetBox(iw: number, ih: number, w: number, h: number, inset: ImageInset = {}): { x: number; y: number; w: number; h: number } {
  const o = { ...IMAGE_INSET, ...inset }, m = o.margin * w;
  let bw = w * o.width, bh = (bw * ih) / iw;
  if (o.side === 'left') {
    if (bh > h - 2 * m) { bh = h - 2 * m; bw = (bh * iw) / ih; }
    return { x: m, y: (h - bh) / 2, w: bw, h: bh };
  }
  if (bh > h * 0.45) { bh = h * 0.45; bw = (bh * iw) / ih; }
  // The bottom-right inset sits above the source row (about 2.4 margins up).
  if (o.side === 'bottom-right') return { x: w - m - bw, y: h - 2.4 * m - bh, w: bw, h: bh };
  // The film large, centered at the top, under the top safe margin
  if ((o.side as string) === 'top-center') return { x: (w - bw) / 2, y: h * 0.08, w: bw, h: bh };
  return { x: w - m - bw, y: m, w: bw, h: bh };
}

/** Seconds the full picture stays before it may
 *  shrink: its own `hold`, or longer until the map under it is ready (`readyAt`, seconds into the step; null = not yet,
 *  then `elapsed` so far), never more than `cap` seconds past the hold. Pure. */
export function holdUntil(hold: number, readyAt: number | null, elapsed: number, cap = 3): number {
  return Math.min(hold + cap, Math.max(hold, readyAt ?? elapsed));
}

/** The picture's box and opacity on a frame: full cover (fading in) without `inset`; with it, from the full cover
 *  to the inset over its seconds, the opacity to the inset's; `after` seconds into the next step: fading out in place. */
export function imageFrame(iw: number, ih: number, w: number, h: number, duration: number, u: number, after: number | null, inset?: ImageInset, fade = true, fadeIn = IMAGE_FADE): { box: { x: number; y: number; w: number; h: number }; alpha: number } {
  const cover = coverBox(iw, ih, w, h);
  if (!inset) return { box: cover, alpha: imageAlpha(u, duration, after, fade, fadeIn) };
  const o = { ...IMAGE_INSET, ...inset }, small = insetBox(iw, ih, w, h, inset);
  if (after !== null) return { box: small, alpha: o.alpha * (fade ? Math.max(0, 1 - after / IMAGE_FADE) : 0) };
  // An inset with the shortest move (0.1 s) and no hold starts in its corner, fading in there, never passing through
  // the full frame.
  if (o.seconds <= 0.1 && !o.hold) return { box: small, alpha: o.alpha * (fade ? Math.min(1, Math.max(0, u / Math.max(0.05, fadeIn))) : 1) };
  const k = fade ? ease((u - o.hold) / o.seconds) : 1;
  const lerp = (a: number, b: number) => a + (b - a) * k;
  return { box: { x: lerp(cover.x, small.x), y: lerp(cover.y, small.y), w: lerp(cover.w, small.w), h: lerp(cover.h, small.h) }, alpha: 1 + (o.alpha - 1) * k };
}
