// The motion kit, part 5: the trim path. Any line or polygon outline draws itself: only the part between two shares
// of its length is shown, with a head (the freshly drawn end) and, when asked, a tail (the line behind the head is
// let go, a short stroke running along the path). Works on any list of points: frame pixels for the clip's canvas,
// [lng, lat] for a map source. Pure; core/route-draw.ts stays the ribbon's own (bits measured on the camera's spine).
import { clamp01 } from './ease';

export type Pt = [number, number];

/** The cumulative length at every point. */
export function cumulative(pts: Pt[]): number[] {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return cum;
}
export const pathLength = (pts: Pt[]) => (pts.length ? cumulative(pts)[pts.length - 1] : 0);

/** A polygon's ring as a closed path (its first point repeated at the end when it is not). */
export function closedPath(ring: Pt[]): Pt[] {
  if (ring.length < 2) return ring.slice();
  const a = ring[0], b = ring[ring.length - 1];
  return a[0] === b[0] && a[1] === b[1] ? ring.slice() : [...ring, a];
}

/** The point at a share (0..1) of the path's length. */
export function pointAtShare(pts: Pt[], share: number, cum = cumulative(pts)): Pt | null {
  if (!pts.length) return null;
  const d = clamp01(share) * cum[cum.length - 1];
  for (let i = 1; i < pts.length; i++) {
    if (d <= cum[i]) { const seg = cum[i] - cum[i - 1], t = seg > 0 ? (d - cum[i - 1]) / seg : 0; return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]; }
  }
  return pts[pts.length - 1];
}

/** The part of the path between the shares `start` and `end` of its length (0..1): its points, the cut ends
 *  interpolated. Empty when the part has no length. */
export function trimPath(pts: Pt[], start: number, end: number): Pt[] {
  const s = clamp01(Math.min(start, end)), e = clamp01(Math.max(start, end));
  if (pts.length < 2 || e - s <= 0) return [];
  const cum = cumulative(pts), total = cum[cum.length - 1];
  if (!(total > 0)) return [];
  const d0 = s * total, d1 = e * total, out: Pt[] = [pointAtShare(pts, s, cum)!];
  for (let i = 1; i < pts.length - 1; i++) if (cum[i] > d0 && cum[i] < d1) out.push(pts[i]);
  out.push(pointAtShare(pts, e, cum)!);
  return out;
}

export interface TrimLook {
  /** 'draw': the line stays drawn behind the head. 'run': only a stroke `tail` long runs along the path and leaves it. */
  mode: 'draw' | 'run';
  /** The head's length as a share of the path: the freshly drawn end, stroked a little wider (never another color). */
  head: number;
  /** The running stroke's length as a share of the path (`run` only). */
  tail: number;
}
export const TRIM: TrimLook = { mode: 'draw', head: 0.04, tail: 0.25 };

export interface TrimWindow { start: number; end: number; /** where the head begins (equal to `end` when there is none) */ headStart: number }

/** What is shown at progress k (0..1, already eased). `draw`: from the start to k. `run`: a stroke `tail` long that
 *  enters at the start, runs, and has left the far end at k = 1. Null k (reduced motion): the whole line, no head. */
export function trimWindow(k: number | null, look: Partial<TrimLook> = {}): TrimWindow {
  if (k === null) return { start: 0, end: 1, headStart: 1 };
  const mode = look.mode ?? TRIM.mode, head = Math.max(0, look.head ?? TRIM.head), p = clamp01(k);
  if (mode === 'run') {
    const tail = Math.max(0.01, Math.min(1, look.tail ?? TRIM.tail)), front = p * (1 + tail);
    const end = Math.min(1, front), start = clamp01(front - tail);
    return { start, end, headStart: Math.max(start, end - head) };
  }
  // the head fades away as the line completes, so the finished line is even
  return { start: 0, end: p, headStart: p >= 1 ? 1 : Math.max(0, p - head) };
}

/** The share of the path's length a window shows. */
export const trimShare = (w: TrimWindow) => Math.max(0, w.end - w.start);
