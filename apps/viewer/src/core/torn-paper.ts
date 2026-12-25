// Torn paper: the frame covered by a sheet of paper (the Editorial look) that tears open from its middle on the
// clip's clock, the 3D city of today seen through the tear (with the growth reveal it rises in it). The outline is a
// noisy closed curve, the same on every run (an export is a function of time); ui/torn-paper-draw.ts paints it.

export const TEAR = {
  enabled: false,
  /** Seconds before the tear starts, and to open it to its widest. */
  delay: 0.6,
  open: 4,
  /** The widest opening, share of the frame's half-diagonal (above 1: the sheet tears away entirely); 0.62 keeps the
   *  sheet round the city, a tear and not a frame. */
  widest: 0.62,
  /** The tear's centre, share of the frame. */
  cx: 0.5,
  cy: 0.55,
  /** How ragged the edge is (0 smooth, 1 very). */
  rough: 0.55,
  /** The paper (a warm sheet that stands apart from the theme's background; '' = the background), its fibres'
   *  strength, the shadow on the city at the edge. */
  paper: '#efe3c8',
  fibres: 0.75,
  shadow: 0.55,
  seed: 7,
};
export type TearLook = typeof TEAR;

/** 13:40: the tear's clock ran from the step's start while the drawing beneath was
 *  still being read (up to 2.5 s): once read, the hole jumped to a third of the frame at once. The tear now counts
 *  from the moment the drawing beneath is ready (`baked`), the step's start only when it was ready from the first. Pure. */
export function tearFrom(stepStart: number, baked: number | null): number { return baked ?? stepStart; }

/** 13:46 ("today's map drawn progressively as the burnt paper advances, not coloured at once"): inside
 *  the hole the pen's lines stand right behind the edge; the colour (the washes) follows as a wave, its front the same
 *  outline lagging WASH_LAG of the tear's seconds behind, so the centre is coloured before the edge reaches half.
 *  `washProgress` 0..1 like tearProgress; `tearSpan` the seconds until the wash is whole too (the old frame is kept
 *  that long). Pure, the same in Play and the export. */
/** 14:09 (the portal's irregular edge back, in ink and paper): the portal's cut as a closed outline, a
 *  circle with noise on the angle (the same on every run), `n` points. Pure. */
export function raggedCircle(x: number, y: number, r: number, seed = 7, n = 180): [number, number][] {
  const out: [number, number][] = [];
  if (r <= 0) return out;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + 0.035 * (0.5 * Math.sin(a * 7 + seed) + 0.3 * Math.sin(a * 13 + seed * 1.7) + 0.2 * Math.sin(a * 29 + seed * 0.7)) + 0.008 * Math.sin(a * 61 + seed * 2.3);
    out.push([x + Math.cos(a) * r * k, y + Math.sin(a) * r * k]);
  }
  return out;
}

export const WASH_LAG = 0.3;
export function washProgress(seconds: number, t: number): number { return tearProgress(seconds, t - WASH_LAG * seconds); }
export const tearSpan = (seconds: number) => seconds * (1 + WASH_LAG);

/** The cause was the curve. tearOpen eases out (a quick rip that slows: half open in a fifth of its time), and the
 *  clock jumped ahead when the next drawing came late. 0..1. */
export function tearProgress(seconds: number, t: number): number {
  const x = Math.max(0, Math.min(1, t / Math.max(0.01, seconds)));
  return Math.pow(x, 1.6);
}

/** How open the tear is at `t` seconds, 0..1 (eased: a quick rip that slows). */
export function tearOpen(look: Pick<TearLook, 'delay' | 'open'>, t: number): number {
  const x = Math.max(0, Math.min(1, (t - look.delay) / Math.max(0.01, look.open)));
  return 1 - Math.pow(1 - x, 3);
}

/** The outline of the tear when it is `open` (0..1) open, in pixels of a w x h frame: `n` points, counter-clockwise. */
export function tearOutline(look: Pick<TearLook, 'widest' | 'cx' | 'cy' | 'rough' | 'seed'>, open: number, w: number, h: number, n = 220): [number, number][] {
  if (open <= 0) return [];
  const R = (Math.hypot(w, h) / 2) * look.widest * open;
  const cx = w * look.cx, cy = h * look.cy;
  const s = look.seed;
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    // Large lobes (the tear's shape), smaller teeth, and fine fibres; wider than tall, like a rip along the sheet.
    const lobes = 0.22 * Math.sin(a * 2 + s) + 0.14 * Math.sin(a * 3 + s * 1.7) + 0.08 * Math.sin(a * 5 + s * 2.3);
    const teeth = 0.06 * Math.sin(a * 17 + s * 3.1) + 0.04 * Math.sin(a * 31 + s * 0.7);
    const fibre = 0.025 * Math.sin(a * 73 + s * 5.3) * Math.sin(a * 11 + s);
    const r = R * Math.max(0.2, 1 + look.rough * (lobes + teeth + fibre));
    out.push([cx + Math.cos(a) * r * 1.25, cy + Math.sin(a) * r * 0.8]);
  }
  return out;
}
