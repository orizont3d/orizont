// The clip key's swatch of an access mark, drawn from the very geometry the map's image uses
// (core/access-look.ts markPart), so the key shows the symbol as the map draws it (ziua-19-legenda.md, rule 2). The mark only, in
// the swatch's colour (the key's panel is its ground; the map's halo is not drawn here). Pure canvas, the same in Play and export.
import { MARK_PX, markPart, type MarkShape } from '../core/access-look';

export const ACCESS_KEY_SHAPES = ['half', 'square', 'hollow', 'tick', 'sound'] as const;
export type AccessKeyShape = (typeof ACCESS_KEY_SHAPES)[number];

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** The share (0..1) of a swatch cell covered by the mark: 3 x 3 samples of markPart on the mark's 24 px grid. */
export function swatchCover(shape: MarkShape, i: number, j: number, cells: number): number {
  let hit = 0;
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
    if (markPart(shape, ((i + (a + 0.5) / 3) / cells) * MARK_PX, ((j + (b + 0.5) / 3) / cells) * MARK_PX) === 2) hit++;
  }
  return hit / 9;
}

/** Fills the square (x, y, s) with the mark in the current fill style, one cell per device pixel (at most 48 cells a side). */
export function drawAccessSwatch(g: Ctx, shape: AccessKeyShape, x: number, y: number, s: number, _u: number) {
  const cells = Math.max(12, Math.min(48, Math.round(s))), d = s / cells, a0 = g.globalAlpha;
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    const c = swatchCover(shape, i, j, cells);
    if (c <= 0) continue;
    g.globalAlpha = a0 * c;
    g.fillRect(x + i * d, y + j * d, d + 0.02, d + 0.02);
  }
  g.globalAlpha = a0;
}
