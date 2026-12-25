// The unit chart of the green objects in the clip frame, and its dots flying to the map (core/green-dots.ts has the
// layout, the clock and the positions). A glass panel at the kit chart card's place (its size, its text minimum) holds
// the headline, the dek, one column of dots per year and the years' ticks; the dots settle on the master year clock
// and then fly, each to the centroid of its object on the map, where it dissolves into the polygon (the map's side
// lights the polygons as they land). One motion at a time: the camera of this step is still while they fly. Under
// reduced motion nothing is drawn here (the polygons are on the map in full).
import { clipYear } from './clip-year';
import { KIT_GREEN } from '../../core/kit-colors';
import { strokeLeader } from '../leader';
import { PANEL_FADE, PANEL_OUT, columnSpots, restShare, dotAt, dotsOf, plotOf, timesOf, unitDotsOf, type Dot, type Plot, type Rect, type Times } from '../../core/green-dots';
import { fillMarked, fillNumbers, type Manifest } from '@orizont3d/data/manifest';
import { drawMarked, wrapMarked } from '../marked-text';
import type { Story, StoryStep } from '../../core/stories';
import type { Lang } from '../../core/types';
import type { Format } from '../../core/series-cards';
import type { CardColors } from '../draw-cards';
import { KIT_CARD, cardBottomMaxNow } from '../clip-card';
import type { Ctx } from './step-at-time';

export interface GreenDotsFrame { manifest: Manifest | null; project?: (p: [number, number]) => [number, number] | null; grow?: boolean; area?: { x: number; y: number }; roomBottom?: number }

/** The panel's rect: the kit card's size (26 % x 32 % of the frame in 16:9, 72 % x 36 % in 4:5 and 9:16), left in the safe area in 16:9, centred in the band of its height. */
export function panelRect(w: number, h: number, format: string, area: { x: number; y: number } | undefined, roomBottom: number | undefined): Rect {
  const lim = format === '16x9' ? KIT_CARD.wide : KIT_CARD.tall, pw = lim.w * w;
  const top = area?.y ?? h * 0.08, bottom = format !== '16x9' && cardBottomMaxNow() > 0 ? Math.min(roomBottom ?? h * 0.9, cardBottomMaxNow()) : roomBottom ?? h * 0.9;
  const phMax = format !== '16x9' ? Math.max(0.2 * h, bottom - top) : Infinity, ph = Math.min(lim.h * h, phMax);
  // In the tall formats the panel stands at the top of its room, never centered down onto the cue
  const x = format === '16x9' ? (area?.x ?? w * 0.04) : (w - pw) / 2, y = format === '16x9' ? Math.min(Math.max(top, (top + bottom) / 2 - ph / 2), Math.max(top, bottom - ph)) : top;
  return { x, y, w: pw, h: ph };
}

export function wrapLines(g: Ctx, text: string, font: string, maxW: number): string[] { return wrap(g, text, font, maxW); }
function wrap(g: Ctx, text: string, font: string, maxW: number): string[] { return wrapMarked(text, font, maxW, (t, f) => { g.font = f; return g.measureText(t).width; }); }

/** The layout of a step's dots in a frame (positions in the columns, the clock); the plot sits under the text in the panel. Pure given the context's text metrics. */
export interface DotsLayout { panel: Rect; plot: Plot; spots: [number, number][]; times: Times; dots: Dot[]; head: string[]; dek: string[]; size: number; tickY: number }
export function layoutDots(g: Ctx, w: number, h: number, format: string, step: StoryStep, manifest: Manifest | null, lang: Lang, dots: Dot[], yearsPerSecond: number, area?: { x: number; y: number }, roomBottom?: number): DotsLayout {
  const panel = panelRect(w, h, format, area, roomBottom), size = Math.max(18 * (h / 1080), h * 0.0167), pad = size * 0.8, textW = panel.w - 2 * pad;
  const fill = (s?: string) => (s ? fillMarked(s, manifest, lang, null) : '');
  g.save(); g.font = `600 ${size}px sans-serif`;
  const head = wrap(g, fill(step.chartHeadline?.[lang]), `600 ${size}px sans-serif`, textW);
  g.font = `400 ${size}px sans-serif`;
  const dek = wrap(g, fill(step.chartDek?.[lang]), `400 ${size}px sans-serif`, textW);
  g.restore();
  const textH = (head.length + dek.length) * size * 1.3 + size * 0.5, tickH = size * 1.5;
  const box: Rect = { x: panel.x + pad, y: panel.y + pad + textH, w: textW, h: Math.max(size * 3, panel.h - 2 * pad - textH - tickH) };
  const plot = plotOf(dots, box);
  return { panel, plot, spots: columnSpots(dots, plot), times: timesOf(dots, yearsPerSecond), dots, head, dek, size, tickY: box.y + box.h + size * 1.15 };
}

/** Draws the panel and the dots at the clip's `time`; returns whether it drew. `startNow` is the step's start. */
export function drawGreenDots(g: Ctx, w: number, h: number, format: Format, p: { step: StoryStep; clip: Story; time: number; startNow: number; quiet: number; lang: Lang; colors: CardColors; f: GreenDotsFrame }): boolean {
  const { step, clip, time, startNow, quiet, lang, colors, f } = p;
  const s = step.unitDots ? unitDotsOf(clip, time) : null;
  if (!s || f.grow === false) return false;
  const dots = dotsOf(f.manifest, s.spec);
  if (!dots.length) return false;
  const L = layoutDots(g, w, h, format, step, f.manifest, lang, dots, s.yearsPerSecond, f.area, f.roomBottom), u = time - startNow;
  // the panel stays to the end of the step (the kit's reading time after the animation), out with a fade before the cut
  const panelA = Math.max(0, Math.min(1, u / PANEL_FADE, (step.duration - u) / PANEL_OUT)) * quiet;
  if (panelA <= 0) return false;
  // the panel: glass, the headline and the dek in the clip's UI face, the years' ticks
  if (panelA > 0) {
    g.save(); g.globalAlpha = panelA * 0.8; g.fillStyle = colors.panel; g.strokeStyle = colors.border; g.lineWidth = 1;
    g.beginPath(); g.roundRect(L.panel.x, L.panel.y, L.panel.w, L.panel.h, L.size * 0.5); g.fill(); g.stroke();
    g.globalAlpha = panelA; g.textBaseline = 'top'; g.textAlign = 'left';
    const x = L.panel.x + L.size * 0.8; let y = L.panel.y + L.size * 0.8;
    g.fillStyle = colors.text; for (const t of L.head) { drawMarked(g, t, x, y, 'left', `600 ${L.size}px ${colors.ui}`, colors.panel, colors.warm); y += L.size * 1.3; }
    y += L.size * 0.2; g.fillStyle = colors.secondary; for (const t of L.dek) { drawMarked(g, t, x, y, 'left', `400 ${L.size}px ${colors.ui}`, colors.panel, colors.warm); y += L.size * 1.3; }
    g.fillStyle = colors.text; g.font = `${L.size}px ${colors.mono}`; g.textBaseline = 'middle'; g.textAlign = 'center';
    const ys = L.plot.years, ticks = [ys[0], ys[Math.round((ys.length - 1) / 3)], ys[Math.round(2 * (ys.length - 1) / 3)], ys[ys.length - 1]];
    // No big year counter; the current year stands out on the axis (bold, the accent, a small mark on its column)
    const yNow = clipYear(clip, time, undefined, f.manifest).value, cur = yNow !== undefined ? Math.min(ys[ys.length - 1], Math.max(ys[0], Math.floor(yNow))) : undefined;
    for (const t of ticks) if (cur === undefined || Math.abs(t - cur) > 2) g.fillText(String(t), L.plot.box.x + (t - ys[0] + 0.5) * L.plot.colW, L.tickY);
    if (cur !== undefined) {
      const cx = L.plot.box.x + (cur - ys[0] + 0.5) * L.plot.colW;
      g.font = `700 ${L.size}px ${colors.mono}`; g.fillStyle = colors.accent; g.fillText(String(cur), cx, L.tickY);
      g.beginPath(); g.moveTo(cx - L.size * 0.3, L.tickY - L.size * 0.75); g.lineTo(cx + L.size * 0.3, L.tickY - L.size * 0.75); g.lineTo(cx, L.tickY - L.size * 0.4); g.closePath(); g.fill();
    }
    g.restore();
  }
  // the dots stay in their columns (dimmed while their copies fly); the copies fly over the map, a thin light ring keeps them readable over the polygons
  const rest = restShare(u, L.times), minR = 1.6 * (h / 1080), rr = Math.max(L.plot.r, minR);
  g.save(); g.fillStyle = KIT_GREEN; g.strokeStyle = colors.text; g.lineWidth = Math.max(0.6, L.plot.r * 0.18);
  const dot = (x: number, y: number, r: number, a: number, ring: boolean) => { g.globalAlpha = a; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); if (ring) g.stroke(); };
  L.dots.forEach((d, i) => {
    const t = { settle: L.times.settle[i], start: L.times.start[i], land: L.times.land[i] };
    const col = dotAt(Math.min(u, t.start - 1e-6), t, L.spots[i], null, rr);
    if (col) dot(col.x, col.y, col.r, col.alpha * rest * panelA, false);
    if (u >= t.start) {
      const to = f.project ? f.project([d.lng, d.lat]) : null, now = dotAt(u, t, L.spots[i], to ? [to[0] * w, to[1] * h] : null, rr);
      if (now) dot(now.x, now.y, now.r, now.alpha * quiet, now.flying);
    }
  });
  g.restore();
  // the note on the column of the jump, from the moment that column is whole
  const note = step.unitDots?.note, yr = note ? (f.manifest as unknown as Record<string, { stats?: Record<string, unknown> }> | null)?.[note.year.split('.')[0]]?.stats?.[note.year.split('.')[1]] : undefined;
  if (note && typeof yr === 'number') {
    const ci = L.dots.map((d, i) => (d.year === yr ? i : -1)).filter((i) => i >= 0), text = fillNumbers(note.text[lang], f.manifest, lang, null);
    if (ci.length && !/\{[\w-]+\.[\w-]+\}/.test(text)) {
      const whole = Math.max(...ci.map((i) => L.times.settle[i])), a = Math.max(0, Math.min(1, (u - whole) / 0.3)) * panelA;
      const col = yr - L.plot.years[0], right = L.plot.box.x + col * L.plot.colW - L.size * 0.4, top = Math.min(...ci.map((i) => L.spots[i][1]));
      if (a > 0) {
        // The note's first line on the height of the column's top, a HORIZONTAL line from its end to the column
        // (ui/leader.ts)
        const y0 = top - L.plot.r;
        g.save(); g.globalAlpha = a; g.font = `600 ${L.size}px ${colors.ui}`; g.textAlign = 'right'; g.textBaseline = 'middle';
        const lines = wrapLines(g, text, `600 ${L.size}px ${colors.ui}`, Math.max(L.size * 6, right - L.plot.box.x));
        g.fillStyle = colors.text; g.strokeStyle = colors.text; g.lineWidth = Math.max(1, L.size * 0.06);
        lines.forEach((t, k) => g.fillText(t, right, y0 + k * L.size * 1.25));
        strokeLeader(g, [right + L.size * 0.1, y0], [L.plot.box.x + (col + 0.5) * L.plot.colW, y0]);
        g.restore();
      }
    }
  }
  return true;
}
