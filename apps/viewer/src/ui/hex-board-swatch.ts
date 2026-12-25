// The hex board's legend swatches, drawn as the board draws its symbols. Same signature as drawSwatch, so the clip key
// delegates with one line: if (isBoardShape(shape)) return drawBoardSwatch(g, shape, color, x, y, s, u, ink); Pure
// canvas, the same in Play and in the export.
import { boardLegend, type HexBoardLook } from '../core/hex-board';
import { LOWPOLY_SWATCHES } from './lowpoly-swatches';
import type { Lang } from '../core/types';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const BOARD_SHAPES = ['hex', 'hex-hatch', 'prism', 'tree', 'house', 'hex-dirt2', 'hex-sand', 'hex-grass', 'hex-dirt', 'hex-stone', 'hex-water', 'hex-outline'] as const;

const swatchImg = new Map<string, HTMLImageElement>();
if (typeof Image !== 'undefined') for (const [k, url] of Object.entries(LOWPOLY_SWATCHES)) { const im = new Image(); im.src = url; swatchImg.set(k, im); }
/** Each material's own color (core/hex-board.ts LOWPOLY_TINTS): another color on a material shape tints it. */
const MATERIAL_TINT: Record<string, string> = { dirt2: '#302319', sand: '#f4ca83', grass: '#76ad49', dirt: '#6e513c', stone: '#909192', water: '#55aaff' };
export type BoardShape = typeof BOARD_SHAPES[number];
export const isBoardShape = (s: unknown): s is BoardShape => (BOARD_SHAPES as readonly unknown[]).includes(s);

/** The six corners of a pointy-top hexagon of radius r around (cx, cy). */
export function hexCorners(cx: number, cy: number, r: number): [number, number][] {
  return Array.from({ length: 6 }, (_, k) => {
    const a = Math.PI / 6 + (k * Math.PI) / 3;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as [number, number];
  });
}

/** One swatch in the square (x, y, s); `rim` is the board's neutral tone (the sides and the outline of a top face). */
export function drawBoardSwatch(g: Ctx, shape: BoardShape, color: string, x: number, y: number, s: number, u: number, ink: string, rim = '#b6ac9e') {
  const cx = x + s / 2, cy = y + s / 2, r = s * 0.48;
  const hexPath = (rr: number, oy = 0) => { g.beginPath(); hexCorners(cx, cy + oy, rr).forEach(([px, py], k) => (k ? g.lineTo(px, py) : g.moveTo(px, py))); g.closePath(); };
  g.save();
  g.lineWidth = Math.max(1, 1.2 * u);
  if (shape.startsWith('hex-') && shape !== 'hex-hatch' && shape !== 'hex-outline') {
    const im = swatchImg.get(shape.slice(4)), side = s * 0.16, rr = r * 0.9;
    g.save(); hexPath(rr, side / 2); g.fillStyle = '#3b2f24'; g.fill(); g.restore();
    g.save(); hexPath(rr, -side / 2); g.clip();
    // A material in another color than its own (a purple class): the color, the material's texture multiplied
    // over it, as the tray draws it.
    const own = MATERIAL_TINT[shape.slice(4)], tinted = own !== undefined && own !== color.toLowerCase();
    if (tinted) { g.fillStyle = color; g.fill(); if (im && im.complete && im.naturalWidth) { g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.45; g.drawImage(im, cx - rr, cy - rr - side / 2, 2 * rr, 2 * rr); } }
    else if (im && im.complete && im.naturalWidth) g.drawImage(im, cx - rr, cy - rr - side / 2, 2 * rr, 2 * rr); else { g.fillStyle = color; g.fill(); }
    g.restore();
    hexPath(rr, -side / 2); g.strokeStyle = 'rgba(38, 50, 46, 0.55)'; g.stroke();
  } else if (shape === 'hex-outline') {
    // A cell with no value, only its outline (as on the population's tray)
    hexPath(r * 0.9); g.strokeStyle = color; g.lineWidth = Math.max(1, 1.6 * u); g.stroke();
  } else if (shape === 'hex') {
    hexPath(r); g.fillStyle = color; g.fill(); g.strokeStyle = rim; g.stroke();
  } else if (shape === 'hex-hatch') {
    // the neutral tone, the no-data gray in diagonal stripes, clipped to the hexagon
    hexPath(r); g.fillStyle = rim; g.fill(); g.save(); hexPath(r); g.clip();
    g.strokeStyle = color; g.lineWidth = Math.max(1, 1.2 * u);
    for (let k = -s; k < s; k += s / 4) { g.beginPath(); g.moveTo(x + k, y + s); g.lineTo(x + k + s, y); g.stroke(); }
    g.restore(); hexPath(r); g.strokeStyle = color; g.stroke();
  } else if (shape === 'prism') {
    // a short prism seen from the side: two shaded faces under a top in the same tone
    const top = s * 0.26, h = s * 0.42;
    g.fillStyle = color; g.globalAlpha = 0.76; g.fillRect(x + s * 0.08, cy - h / 2 + top / 2, s * 0.42, h); g.globalAlpha = 1;
    g.fillRect(x + s * 0.5, cy - h / 2 + top / 2, s * 0.42, h);
    g.beginPath(); g.ellipse(cx, cy - h / 2 + top / 2, s * 0.42, top / 2, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = ink; g.lineWidth = Math.max(1, u); g.stroke();
  } else if (shape === 'tree') {
    // three cones of three sides, radii 1.5 / 1.15 / 0.8 at 0 / 0.6 / 1.25 of a cone's height
    g.fillStyle = color;
    const h = s * 0.42, base = y + s * 0.98, unit = s * 0.2;
    [[1.5, 0], [1.15, 0.6], [0.8, 1.25]].forEach(([rr, at]) => {
      const b = base - at * h * 0.62; g.beginPath(); g.moveTo(cx - rr * unit, b); g.lineTo(cx + rr * unit, b); g.lineTo(cx, b - h); g.closePath(); g.fill();
    });
  } else if (shape === 'house') {
    g.fillStyle = color;
    const w = s * 0.62, wh = s * 0.36, bx = cx - w / 2, by = y + s * 0.94 - wh;
    g.fillRect(bx, by, w, wh);
    g.beginPath(); g.moveTo(bx - s * 0.06, by); g.lineTo(cx, by - s * 0.32); g.lineTo(bx + w + s * 0.06, by); g.closePath(); g.fill();
  }
  g.restore();
}

/** The key's items for a board step, from the board's own legend (core/hex-board.ts boardLegend), in the clip key's
 *  item format plus the board shape: what the story's `key.items` carry. */
export function boardKeyItems(look: Pick<HexBoardLook, 'heightMode' | 'exaggeration' | 'sideColor' | 'pieces'>): { color: string; label: Record<Lang, string>; shape: BoardShape }[] {
  return boardLegend(look).map((r) => ({ color: r.color, label: r.label, shape: r.shape === 'side' ? 'prism' : r.shape }));
}
