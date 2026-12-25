import { safeInsets, type Format } from '../core/series-cards';
import { minPx, wrapText, type Measure } from './clip-layout';
import type { CardColors } from './draw-cards';
import type { Ctx } from './clip-overlay/step-at-time';

export interface LakeCaptionLayout { x: number; yTitle: number; ySub: number; title: string[]; sub: string[]; titleFont: string; subFont: string; size: number; subSize: number; band: { y: number; h: number } }

/** Where the caption goes for a frame `w` x `h` in `format`: the title's size about 2.6 % of the frame's height in
 *  16:9, the sub about 0.55 of it, both wrapped to 55 % of the width (85 % in portrait). */
export function lakeCaptionLayout(w: number, h: number, format: Format, title: string, sub: string, ui: string, measure: Measure): LakeCaptionLayout {
  const s = safeInsets(format), wide = format === '16x9';
  const k = (wide ? h : Math.min(w, h)) / 1440;
  const size = Math.max(minPx(w, h), 54 * k), subSize = Math.max(minPx(w, h), 30 * k);
  const titleFont = `650 ${size}px ${ui}`, subFont = `400 ${subSize}px ${ui}`;
  const x = Math.max(s.left * w, 110 * k);
  const maxW = Math.min(1300 * k, w * (1 - s.right) - x);
  const tl = title ? wrapText(title, titleFont, maxW, measure) : [], sl = sub ? wrapText(sub, subFont, maxW, measure) : [];
  const bottom = h - Math.max(s.bottom * h, 110 * k);
  const ySub = bottom - sl.length * subSize * 1.25;
  const yTitle = ySub - (sl.length ? 10 * k : 0) - tl.length * size * 1.15;
  return { x, yTitle, ySub, title: tl, sub: sl, titleFont, subFont, size, subSize, band: { y: yTitle, h: bottom - yTitle } };
}

export function drawLakeCaption(g: Ctx, w: number, h: number, format: Format, title: string, sub: string, c: CardColors, alpha: number) {
  if (alpha <= 0 || (!title && !sub)) return;
  const measure: Measure = (t, f) => { g.font = f; return g.measureText(t).width; };
  const L = lakeCaptionLayout(w, h, format, title, sub, c.ui, measure);
  g.save();
  g.globalAlpha = Math.min(1, alpha);
  g.textAlign = 'left'; g.textBaseline = 'top';
  // the film's text-shadow: 0 1px 2px rgba(0,0,0,0.55), 0 0 18px rgba(0,0,0,0.35), drawn as two passes
  const k = L.size / 54;
  const pass = (color: string, blur: number, dy: number) => {
    g.shadowColor = color; g.shadowBlur = blur * k; g.shadowOffsetY = dy * k;
    g.fillStyle = '#ffffff'; g.font = L.titleFont;
    L.title.forEach((t, i) => g.fillText(t, L.x, L.yTitle + i * L.size * 1.15));
    g.globalAlpha = Math.min(1, alpha) * 0.92; g.font = L.subFont;
    L.sub.forEach((t, i) => g.fillText(t, L.x, L.ySub + i * L.subSize * 1.25));
    g.globalAlpha = Math.min(1, alpha);
  };
  pass('rgba(0,0,0,0.35)', 18, 0);
  pass('rgba(0,0,0,0.55)', 2, 1);
  g.restore();
}
