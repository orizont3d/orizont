// Paints the city of letters over a finished export frame: the frame read at one sample per cell (a downscaled copy),
// then redrawn as glyphs on black.
import { glyphOf, type AsciiLook } from '../core/ascii';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
let small: OffscreenCanvas | null = null;

export function drawAscii(g: Ctx, w: number, h: number, look: AsciiLook) {
  const cell = Math.max(4, Math.round(look.cell * (h / 1080)));
  const cols = Math.floor(w / cell), rows = Math.floor(h / cell);
  if (!small || small.width !== cols || small.height !== rows) small = new OffscreenCanvas(cols, rows);
  const sg = small.getContext('2d', { willReadFrequently: true })!;
  sg.drawImage(g.canvas as CanvasImageSource, 0, 0, cols, rows);
  const px = sg.getImageData(0, 0, cols, rows).data;
  g.save();
  g.fillStyle = '#000000'; g.fillRect(0, 0, w, h);
  g.fillStyle = look.color; g.font = `600 ${cell}px ui-monospace, monospace`; g.textBaseline = 'top';
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const i = (y * cols + x) * 4;
    const l = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
    const c = glyphOf(l);
    if (c !== ' ') g.fillText(c, x * cell, y * cell);
  }
  g.restore();
}
