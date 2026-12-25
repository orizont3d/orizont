// On the clip's clock; under reduced motion no growth, the dark simply fades. A transition, not data. Pure: the
// hole's scale and the veil's opacity at a time, and the scaled ring.
import type { Story } from '../core/stories';
import { smooth, stepAt } from './step-clock';

export interface ShapeRevealLook { enabled: boolean; src: string; /** Seconds into the step: [start, open]. */ at: [number, number]; /** The hole's scale when open. */ grow: number; /** Veil colour and opacity at the start. */ color: string; opacity: number }
export const SHAPE_REVEAL: ShapeRevealLook = { enabled: false, src: '', at: [0.2, 1.8], grow: 40, color: '#05070b', opacity: 0.92 };

export interface RevealState { scale: number; opacity: number }

export function revealAt(look: ShapeRevealLook, into: number, reduced = false): RevealState | null {
  if (!look.enabled) return null;
  const k = smooth((into - look.at[0]) / Math.max(0.05, look.at[1] - look.at[0]));
  if (k >= 1) return null;
  // The hole grows on an ease-in (it opens slowly, then fast); the veil thins over the last third.
  const scale = reduced ? 1 : 1 + (look.grow - 1) * k * k;
  const opacity = look.opacity * (reduced ? 1 - k : 1 - smooth((k - 0.66) / 0.34));
  return { scale, opacity };
}

export function shapeRevealAt(s: Pick<Story, 'steps'>, t: number, reduced = false): (RevealState & { src: string; color: string }) | null {
  const st = stepAt(s, t);
  const f = st?.fx.shapeReveal as Partial<ShapeRevealLook> | undefined;
  if (!st || !f?.enabled || !f.src) return null;
  const look = { ...SHAPE_REVEAL, ...f, enabled: true } as ShapeRevealLook;
  const r = revealAt(look, st.into, reduced);
  return r && { ...r, src: look.src, color: look.color };
}

/** The ring scaled by `k` about its centroid (the vertices' mean), in the same units. */
export function scaleRing(ring: [number, number][], k: number): [number, number][] {
  const n = ring.length - (ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? 1 : 0);
  let cx = 0, cy = 0;
  for (let i = 0; i < n; i++) { cx += ring[i][0]; cy += ring[i][1]; }
  cx /= n; cy /= n;
  return ring.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
}

let state: (RevealState & { src: string; color: string }) | null = null;
export const shapeRevealNow = () => state;
export function setShapeReveal(s: typeof state) { state = s; }
