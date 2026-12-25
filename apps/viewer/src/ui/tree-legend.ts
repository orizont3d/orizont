// The legend of the trees on the hexagons: two or three reference trees
// side by side on one ground line, each at the height the map gives a hexagon of that many species (core/step-legend.ts,
// kind 'trees'), a dotted line from each top to its value, the unit said once. The same layout rule as the prisms
// (heightLegendLayout): a value stays only if its line is a row from the larger ones kept. Bottom left, over `foot`.
// The reference trees are the PICTURE of the model itself (core/tree-thumbs.ts: the generic tree, the most
// frequent on the map), at most three scales, their feet on one line, each exactly its value's height on the map; the drawn
// icon only while there is no picture (no WebGL, the tests).
import type { Format } from '../core/series-cards';
import { heightLegendLayout } from '../core/step-legend';
import type { CardColors } from './draw-cards';
import { noteLegendRect, gapLegendBox, type LegendRect } from './gap-legend';
import { thumbAspect, thumbRect, treeThumb, type TreeThumb } from '../core/tree-thumbs';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export const TREE_GLYPH = { crown: '#6f9a57', trunk: '#6b5844', widthShare: 0.62, trunkShare: 0.3 };

/** The legend's box and where each kept tree stands (pure, for the tests): x of its axis, its height and width in px. */
/** At most this many reference trees. */
export const TREE_SCALES = 3;
export function treeLegendLayout(trees: { h: number; value: number }[], S: number, size: number, widthShare: number = TREE_GLYPH.widthShare) {
  const lay = heightLegendLayout(trees, S, size * 1.4), gap = size * 0.45;
  let x = 0;
  const at = lay.kept.slice(0, TREE_SCALES).map((k) => { const tw = Math.max(size * 0.5, k.h * widthShare); const cx = x + tw / 2; x += tw + gap; return { ...k, cx, tw }; });
  return { at, iconsW: x, height: lay.height };
}

export function drawTreeLegend(g: Ctx, w: number, h: number, format: Format, row: { label: string; unit?: string; scale?: number; model?: string; trees?: { h: number; value: number; text: string }[] }, c: CardColors, alpha: number, foot: number, thumb: TreeThumb | undefined = treeThumb(row.model)): LegendRect | undefined {
  if (alpha <= 0 || !row.trees?.length) return;
  const b = gapLegendBox(w, h, format), { size, pad } = b, S = row.scale ?? h / 1080;
  const lay = treeLegendLayout(row.trees, S, size, thumb ? thumbAspect(thumb) : TREE_GLYPH.widthShare);
  if (!lay.at.length) return;
  const lineW = Math.max(1.2, 1.3 * S);
  g.save();
  g.font = `500 ${size}px ${c.ui}`;
  const texts = lay.at.map((k) => `${row.trees!.find((q) => q.value === k.value)!.text}${k.unit && row.unit ? ` ${row.unit}` : ''}`);
  const labelW = Math.max(...texts.map((t) => g.measureText(t).width));
  const x2 = lay.iconsW + Math.max(8, size * 0.6), bodyW = x2 + size * 0.4 + labelW;
  // A title wider than the block breaks after its "; " into two lines
  g.font = `600 ${size}px ${c.ui}`;
  const whole = g.measureText(row.label).width;
  const titles = whole > bodyW * 1.1 && row.label.includes('; ') ? (() => { const i = row.label.indexOf('; '); return [row.label.slice(0, i + 1), row.label.slice(i + 2)]; })() : [row.label];
  const titleW = Math.max(...titles.map((t) => g.measureText(t).width));
  const innerW = Math.max(titleW, bodyW), bw = innerW + 2 * pad, topPad = size * 0.7, titleH = size * 1.45 + (titles.length - 1) * size * 1.25;
  const bh = 2 * pad + titleH + topPad + lay.height + size * 0.6, x = b.x, y = foot - bh;
  noteLegendRect({ x, y, w: bw, h: bh });
  g.globalAlpha = 0.9 * alpha; g.fillStyle = c.panel; g.fillRect(x, y, bw, bh);
  g.globalAlpha = alpha; g.textBaseline = 'top'; g.textAlign = 'left'; g.fillStyle = c.text; titles.forEach((t, i) => g.fillText(t, x + pad, y + pad + i * size * 1.25, innerW));
  const base = y + pad + titleH + topPad + lay.height;
  g.font = `500 ${size}px ${c.ui}`;
  // the ground line under the trees
  g.strokeStyle = c.text; g.lineWidth = Math.max(1, size * 0.05); g.beginPath(); g.moveTo(x + pad, base); g.lineTo(x + pad + lay.iconsW, base); g.stroke();
  lay.at.forEach((k, i) => {
    const cx = x + pad + k.cx, trunk = k.h * TREE_GLYPH.trunkShare, crownH = k.h - trunk * 0.6;
    if (thumb) { const r = thumbRect(thumb, cx, base, k.h); g.drawImage(thumb.img, r.x, r.y, r.w, r.h); }
    else {
    g.fillStyle = TREE_GLYPH.trunk; g.fillRect(cx - Math.max(1, k.tw * 0.06), base - trunk, Math.max(2, k.tw * 0.12), trunk);
    g.fillStyle = TREE_GLYPH.crown; g.beginPath(); g.ellipse(cx, base - k.h + crownH / 2, k.tw / 2, crownH / 2, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = c.text; g.lineWidth = Math.max(1, size * 0.05); g.stroke();
    }
    g.strokeStyle = c.text;
    // the dotted line from the tree's top to the right past the last tree, the value after its end
    g.setLineDash([lineW * 2, lineW * 2]); g.lineWidth = lineW; g.beginPath(); g.moveTo(cx, base - k.h); g.lineTo(x + pad + x2, base - k.h); g.stroke(); g.setLineDash([]);
    g.fillStyle = c.text; g.textBaseline = 'middle'; g.fillText(texts[i], x + pad + x2 + size * 0.3, base - k.h); g.textBaseline = 'top';
  });
  g.restore();
  return { x, y, w: bw, h: bh };
}
