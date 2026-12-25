// A step's hero figure: one big number with its unit and
// the place it belongs to, top left in every format, with no panel behind it (a soft shadow keeps it readable on the
// map); faded in after `at` s and out before `to` s (or the step's end). The number only through a {layer.stat}
// placeholder; a placeholder left unfilled draws nothing (null over wrong).
import type { Manifest } from '@orizont3d/data/manifest';
import { fillNumbers } from '@orizont3d/data/manifest';
import { safeInsets, type Format } from '../core/series-cards';
import { sourceRow, type Rect } from './clip-layout';
import type { Lang } from '../core/types';

import type { HeroFigure } from '../core/story-card-types';
export type { HeroFigure };
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** The figure's text and opacity `u` s into a step of `duration` s; null without a figure or with a number unread. */
export function heroFigureAt(fig: HeroFigure | undefined, u: number, duration: number, manifest: Manifest | null, lang: Lang): { value: string; unit: string; label: string; alpha: number; right?: boolean; centre?: boolean } | null {
  if (!fig) return null;
  const value = fillNumbers(fig.value, manifest, lang, null);
  if (/\{[\w-]+\.[\w-]+\}/.test(value)) return null;
  const at = fig.at ?? 0.4, to = fig.to ?? duration - 0.3;
  const alpha = smooth((u - at) / 0.5) * smooth((to - u) / 0.4);
  return alpha > 0 ? { value, unit: fig.unit[lang], label: fig.label[lang], alpha, ...(fig.corner === 'tr' ? { right: true } : {}), ...(fig.corner === 'c' ? { centre: true } : {}) } : null;
}

/** The figure's sizes: the number at 6 % of the frame's short side (about 65 px at 1080p), the unit and place at 40 %. */
export const heroSizes = (w: number, h: number) => { const big = Math.round(Math.min(w, h) * 0.06); return { big, small: Math.round(big * 0.4) }; };
/** The gap kept between the figure and the card it steps under. */
export const HERO_GAP = 0.015;

/** Where the figure's block stands (pure): its corner of the safe area, or right under `avoid`, the step's card, when
 *  the two would meet; the block keeps its side. `numberW` / `labelW`: the measured widths of the number with its unit
 *  and of the place. */
export function heroBox(w: number, h: number, format: Format, numberW: number, labelW: number, right: boolean, avoid?: Rect, centre = false): Rect {
  const s = safeInsets(format), { big, small } = heroSizes(w, h);
  const bw = Math.max(numberW, labelW), bh = big * 1.08 + small * 1.25;
  if (centre) return { x: (w - bw) / 2, y: (h - bh) / 2 - 0.04 * h, w: bw, h: bh };
  const xOf = (r: boolean) => (r ? w - s.right * w - 0.01 * w - bw : s.left * w + 0.01 * w), top = s.top * h + 0.02 * h;
  const box = (x: number, y: number): Rect => ({ x, y, w: bw, h: bh });
  const meets = (b: Rect) => !!avoid && b.x < avoid.x + avoid.w && b.x + b.w > avoid.x && b.y < avoid.y + avoid.h && b.y + b.h > avoid.y;
  const corner = box(xOf(right), top);
  if (!meets(corner)) return corner;
  // Under the card on its own side; no room there (above the source row): the other corner.
  const under = box(corner.x, avoid!.y + avoid!.h + HERO_GAP * h);
  if (under.y + bh <= sourceRow(w, h, format).above) return under;
  return box(xOf(!right), top);
}

/** The figure's ink and its shadow
 *  from the map's background, white with a dark shadow on a dark map, near-black with a light glow on a light one. */
export function heroInk(bg?: string): { fill: string; shadow: string } {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec((bg ?? '').trim());
  if (!m) return { fill: '#ffffff', shadow: 'rgba(0,0,0,0.55)' };
  const hex = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
  const n = parseInt(hex, 16), lin = (c: number) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return L > 0.35 ? { fill: '#14181c', shadow: 'rgba(255,255,255,0.85)' } : { fill: '#ffffff', shadow: 'rgba(0,0,0,0.55)' };
}

/** Drawn inside the format's safe area, top left (or right): the number large, the unit beside it at a third, the place
 *  under it; under the step's card (`avoid`) when they would meet. */
export function drawHeroFigure(g: Ctx, w: number, h: number, format: Format, f: { value: string; unit: string; label: string; alpha: number; right?: boolean; centre?: boolean }, colors: { ui: string; display?: string; bg?: string }, avoid?: Rect) {
  const { big, small } = heroSizes(w, h);
  const fam = colors.display ?? colors.ui;
  g.save();
  g.globalAlpha = f.alpha;
  g.textBaseline = 'top';
  const ink = heroInk(colors.bg);
  g.shadowColor = ink.shadow; g.shadowBlur = big * 0.25;
  g.fillStyle = ink.fill;
  g.font = `700 ${big}px ${fam}`;
  const vw = g.measureText(f.value).width;
  g.font = `600 ${small}px ${fam}`;
  const uw = g.measureText(f.unit).width + small * 0.35;
  g.font = `500 ${small}px ${colors.ui}`;
  const lw = g.measureText(f.label).width;
  const { x, y } = heroBox(w, h, format, vw + uw, lw, !!f.right, avoid, !!f.centre);
  // Each line stroked in the shadow colour
  // (about 3-4 px at 1080 p) under a wider soft glow, then filled.
  const halo = (text: string, tx: number, ty: number, size: number) => {
    g.save(); g.shadowBlur = size * 0.6; g.shadowColor = ink.shadow; g.strokeStyle = ink.shadow; g.lineJoin = 'round';
    g.lineWidth = Math.max(3, size * 0.14); g.strokeText(text, tx, ty); g.restore();
    g.fillText(text, tx, ty);
  };
  g.font = `700 ${big}px ${fam}`;
  halo(f.value, x, y, big * 0.5);
  g.font = `600 ${small}px ${fam}`;
  halo(f.unit, x + vw + small * 0.35, y + big - small * 1.15, small);
  g.font = `500 ${small}px ${colors.ui}`;
  g.globalAlpha = f.alpha * 0.92;
  halo(f.label, x, y + big * 1.08, small);
  g.restore();
}
