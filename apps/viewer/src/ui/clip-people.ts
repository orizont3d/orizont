// Two clip overlays for a share of people and a question that stops the clip. `people`: a row of N silhouettes,
// `lit` of them in the accent, the rest dim, with a short label under them ("~7 in 10"): a rounded share read at
// a glance; the exact figure stays in the note / howToRead, "estimated". `veil`: the map dimmed under a dark
// glass for a moment, so a question stands alone on the frame. Both on the step's own seconds, faded in and out
// over FADE; the same drawing in the Play preview and the export.
import { safeInsets, type Format } from '../core/series-cards';
import type { Lang } from '../core/types';
import type { CardColors } from './draw-cards';
import { lineFont } from './clip-short';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

import type { PeopleRow, Veil } from '../core/story-card-types';
export type { PeopleRow, Veil };

export const FADE = 0.35;
/** The veil's darkness by default (the map still there, its colours muted). */
export const VEIL_ALPHA = 0.62;

/** 0..1: a window [at, to] at `u` seconds into the step, faded in and out over FADE (hard edges without fading). */
export function windowAlpha(u: number, at: number, to: number, fade = true): number {
  if (u < at || u > to) return 0;
  if (!fade) return 1;
  return Math.max(0, Math.min(1, (u - at) / FADE, (to - u) / FADE));
}

/** The row's layout: one figure's height (at least 44 px at 1080 x 1920), the gap, the row's left and its
 *  baseline, centred between the safe sides, over the map in the frame's upper middle (the review: low, above
 *  the short line, its panel ran into a two-row line; the step's key and the chart keep the lower right). */
export function peopleLayout(w: number, h: number, format: Format, of: number) {
  const s = safeInsets(format);
  const L = format === '16x9' ? 0 : s.left * w, R = format === '16x9' ? w : w - s.right * w;
  const { size } = lineFont(w, h, format);
  // Night: the row a little smaller, 80 % of the first size, never under 44 px.
  const fig = Math.max(44 * (Math.min(w, h) / 1080), (format === '16x9' ? 0.06 : 0.056) * Math.min(w, h));
  const gap = fig * 0.28;
  const width = of * fig * 0.5 + (of - 1) * gap;
  const scale = width > (R - L) * 0.9 ? ((R - L) * 0.9) / width : 1;
  const f = fig * scale, gp = gap * scale, rowW = of * f * 0.5 + (of - 1) * gp;
  const base = (format === '16x9' ? 0.36 : 0.4) * h;
  return { fig: f, gap: gp, left: L + (R - L - rowW) / 2, base, labelSize: size, panelBottom: base + size * 1.1 * 1.6 + f * 0.35 };
}

/** One standing figure, `hgt` px tall, its feet at (x, y): a head and a rounded body. */
function figure(g: Ctx, x: number, y: number, hgt: number) {
  const head = hgt * 0.17, bodyW = hgt * 0.5, bodyH = hgt * 0.6;
  g.beginPath(); g.arc(x + bodyW / 2, y - bodyH - head * 1.15, head, 0, Math.PI * 2); g.fill();
  const r = bodyW * 0.42, top = y - bodyH;
  g.beginPath();
  g.moveTo(x, y); g.lineTo(x, top + r); g.quadraticCurveTo(x, top, x + r, top); g.lineTo(x + bodyW - r, top);
  g.quadraticCurveTo(x + bodyW, top, x + bodyW, top + r); g.lineTo(x + bodyW, y); g.closePath(); g.fill();
}

export function drawPeople(g: Ctx, w: number, h: number, format: Format, row: PeopleRow, lang: Lang, c: CardColors, alpha: number) {
  if (alpha <= 0) return;
  const { fig, gap, left, base, labelSize } = peopleLayout(w, h, format, row.of);
  g.save();
  g.globalAlpha = alpha;
  // A glass under the row, as the cards have, so the figures read over any map.
  const pad = fig * 0.35, rowW = row.of * fig * 0.5 + (row.of - 1) * gap;
  g.fillStyle = c.panel;
  g.beginPath();
  g.roundRect(left - pad, base - fig - pad * 1.2, rowW + 2 * pad, fig + labelSize * 1.6 + pad * 2, pad * 0.6);
  g.fill();
  for (let i = 0; i < row.of; i++) {
    g.fillStyle = i < row.lit ? c.accent : c.muted ?? c.secondary;
    g.globalAlpha = alpha * (i < row.lit ? 1 : 0.55);
    figure(g, left + i * (fig * 0.5 + gap), base, fig);
  }
  g.globalAlpha = alpha;
  g.fillStyle = c.text;
  g.font = `600 ${labelSize}px ${c.ui}`;
  g.textAlign = 'center';
  g.textBaseline = 'top';
  g.fillText(row.label[lang], left + rowW / 2, base + labelSize * 0.35);
  g.restore();
}

/** The dark glass over the whole frame (drawn first, under every card and line). */
export function drawVeil(g: Ctx, w: number, h: number, bg: string, alpha: number) {
  if (alpha <= 0) return;
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.restore();
}
