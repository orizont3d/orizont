// Tilt-shift drawn into an export frame: the map with a touch of saturation, then a blurred copy masked by a
// vertical gradient (blurred at the edges, sharp in the band). Canvas 2D `filter`; where the browser has none,
// the frame is drawn as is (and the export says so once).
import { blurPx, maskStops, type TiltShiftLook } from '../core/tilt-shift';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function canFilter(g: Ctx): boolean { return typeof (g as { filter?: unknown }).filter === 'string'; }

/** Draws `src` into `g` (w x h) with the tilt-shift; `scratch` is a reusable canvas of the same size. */
export function drawTiltShift(g: Ctx, src: CanvasImageSource, w: number, h: number, look: TiltShiftLook, scratch: OffscreenCanvas) {
  if (!canFilter(g)) { g.drawImage(src, 0, 0, w, h); return; }
  g.save();
  g.filter = look.saturation !== 1 ? `saturate(${look.saturation})` : 'none';
  g.drawImage(src, 0, 0, w, h);
  g.restore();
  const px = blurPx(look, h);
  if (px <= 0) return;
  const s = scratch.getContext('2d')!;
  s.save();
  s.globalCompositeOperation = 'copy';
  s.filter = `blur(${px.toFixed(2)}px)${look.saturation !== 1 ? ` saturate(${look.saturation})` : ''}`;
  s.drawImage(src, 0, 0, w, h);
  s.filter = 'none';
  // Keep the blurred copy only where the mask says so.
  s.globalCompositeOperation = 'destination-in';
  const grad = s.createLinearGradient(0, 0, 0, h);
  for (const [o, a] of maskStops(look.focusY, look.band, look.feather)) grad.addColorStop(o, `rgba(0,0,0,${a})`);
  s.fillStyle = grad;
  s.fillRect(0, 0, w, h);
  s.restore();
  g.drawImage(scratch, 0, 0);
}
