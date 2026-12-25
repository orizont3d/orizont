// 17:50: the species named on the map, on the tallest tree of each (core/tree-labels.ts), small, with a pin from the
// tree's projected top through the app's one leader function (ui/leader.ts strokeLeader, vertical then horizontal),
// clear of the top-left legend, the bottom-left height legend, the cue box, the chapter title, the tallest tree's mark
// and each other.
import type { Format } from '../../core/series-cards';
import { safeInsets } from '../../core/series-cards';
import type { Lang } from '../../core/types';
import { placeTreeLabels, treeLabelText, type Box, type PlacedLabel, type TreeLabelAnchor } from '../../core/tree-labels';
import { strokeLeader } from '../leader';
import { gapLegendBox } from '../gap-legend';
import type { CardColors } from '../draw-cards';
import type { Ctx } from './step-at-time';

/** The labels' text size: 14 px at 1080p or the legend's 0.85, whichever is larger. */
export const treeLabelSize = (w: number, h: number) => Math.max(14 * (h / 1080), gapLegendBox(w, h, '16x9').size * 0.85);

let last: PlacedLabel[] = [];
/** For the checks: the labels placed on the frame drawn last. */
export const lastTreeLabels = () => last;
export function drawTreeLabels(g: Ctx, w: number, h: number, format: Format, anchors: TreeLabelAnchor[], lang: Lang, topOf: (a: TreeLabelAnchor) => [number, number] | null, obstacles: Box[], c: CardColors, alpha: number): PlacedLabel[] {
  if (alpha <= 0 || !anchors.length) return [];
  const size = treeLabelSize(w, h), s = safeInsets(format), font = `600 ${size}px ${c.ui}`;
  g.save(); g.font = font;
  const items = anchors.flatMap((a) => { const top = topOf(a); if (!top || top[0] < 0 || top[1] < 0 || top[0] > w || top[1] > h) return []; const text = treeLabelText(a.model, lang); return [{ model: a.model, text, top, width: g.measureText(text).width }]; });
  const placed = placeTreeLabels(items, size, obstacles, { x: s.left * w, y: s.top * h, w: w * (1 - s.left - s.right), h: h * (1 - s.top - s.bottom) });
  g.globalAlpha = alpha; g.strokeStyle = c.text; g.lineWidth = Math.max(1, size * 0.07);
  for (const p of placed) strokeLeader(g, p.top, p.end);
  g.textBaseline = 'middle'; g.lineJoin = 'round';
  for (const p of placed) {
    g.textAlign = p.side === 'right' ? 'left' : 'right';
    const tx = p.end[0] + (p.side === 'right' ? size * 0.3 : -size * 0.3);
    g.lineWidth = size * 0.3; g.strokeStyle = c.panel; g.strokeText(p.text, tx, p.end[1]);
    g.fillStyle = c.text; g.fillText(p.text, tx, p.end[1]);
  }
  g.restore();
  last = placed;
  return placed;
}
