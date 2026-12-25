// A label drawn inside a segment (a tile of the treemap, a piece of a stacked bar) is written only if it fits: the
// text's measured width against the segment's. Never clipped, never over its neighbour; the legend, the tooltip and
// the accessible name carry every name and share anyway.
type Measure = (text: string, fontPx: number) => number;

let ctx: CanvasRenderingContext2D | null | undefined;

/** The width of `text` at `fontPx` in the chart's mono face: the canvas's measure where there is one (a browser), else
 *  0.62 em a character (the server render, a test). */
export const textWidth: Measure = (text, fontPx) => {
  ctx ??= typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (ctx) {
    ctx.font = `600 ${fontPx}px monospace`;
    return ctx.measureText(text).width || text.length * fontPx * 0.62;
  }
  return text.length * fontPx * 0.62;
};

/** True when `text` fits in `boxW` with `pad` on each side; an empty text or a box with no width never does. */
export function labelFits(text: string, boxW: number, fontPx: number, pad = 3, measure: Measure = textWidth): boolean {
  return text.length > 0 && boxW > 2 * pad && measure(text, fontPx) <= boxW - 2 * pad;
}
