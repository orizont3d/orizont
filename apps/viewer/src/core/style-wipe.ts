// The transition between two styles: the last frame of the style that goes is kept and wiped away over the style
// that comes, along a soft diagonal edge, on the shared clock (the export draws the same frames twice). Pure:
// where the edge stands at a progress, so the shader and the tests agree.
export interface StyleWipeLook { enabled: boolean; seconds: number; angle: number; softness: number }
export const STYLE_WIPE: StyleWipeLook = { enabled: false, seconds: 0.9, angle: 35, softness: 0.12 };

/** The edge's place along the wipe's direction at progress k (0..1): it starts before 0 and ends past 1 by the
 *  softness, so the first and the last pixels are fully wiped too. */
export const wipeEdge = (k: number, softness: number) => -softness + (1 + 2 * softness) * Math.min(1, Math.max(0, k));
/** The old frame's share at `u` (0..1 along the direction) when the edge is at `edge`: gone where the edge has passed
 *  (u below it), whole where it has not come yet, soft across twice the softness. */
export function wipeAlpha(u: number, edge: number, softness: number): number {
  const t = Math.min(1, Math.max(0, (u - (edge - softness)) / (2 * softness)));
  return t * t * (3 - 2 * t);
}
