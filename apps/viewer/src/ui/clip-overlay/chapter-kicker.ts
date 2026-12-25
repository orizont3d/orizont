// The chapter title ("2 · What do we know about the money?"). It comes in with a short fade and a small drop as the
// chapter starts (whole at once under reduced motion) and stays over every step of the chapter. The top-left legends
// stand BELOW it (gap-legend.ts setLegendTop), in every format. Layout is pure (tested, and in the placement report).
import { safeInsets, type Format } from '../../core/series-cards';
import type { CardColors } from '../draw-cards';
import type { Ctx } from './step-at-time';
import { warmInkFor } from '@orizont3d/data/text-marks';

type Measure = (text: string, font: string) => number;
export const CHAPTER_K = 1.4;

/** The title's box: `cue` the cue's type size in px. */
export function chapterTitleLayout(w: number, h: number, format: Format, text: string, ui: string, measure: Measure, cue: number) {
  const s = safeInsets(format), safeW = w * (1 - s.left - s.right);
  let size = Math.round(cue * CHAPTER_K), lines: string[] = [], font = '';
  for (;;) {
    const pad = size * 0.35, maxW = safeW - 2 * pad; font = `700 ${size}px ${ui}`; lines = []; let cur = '';
    for (const word of text.split(' ')) { const next = cur ? `${cur} ${word}` : word; if (cur && measure(next, font) > maxW) { lines.push(cur); cur = word; } else cur = next; }
    if (cur) lines.push(cur);
    // A title on two lines is broken where the two lines are most even, never leaving a word alone
    if (lines.length === 2) {
      const words = text.split(' '); let best = lines, bestW = Math.max(...lines.map((t) => measure(t, font)));
      for (let n = 1; n < words.length; n++) { const a = words.slice(0, n).join(' '), b = words.slice(n).join(' '), m = Math.max(measure(a, font), measure(b, font)); if (m <= maxW && m < bestW - 0.5) { best = [a, b]; bestW = m; } }
      lines = best;
    }
    if (lines.length <= 2 || size <= cue) break;
    size = Math.max(cue, Math.round(size * 0.92));
  }
  const pad = size * 0.35, tw = Math.max(...lines.map((t) => measure(t, font))), bw = tw + 2 * pad, bh = lines.length * size * 1.2 + 2 * pad;
  return { x: s.left * w + (safeW - bw) / 2, y: s.top * h, w: bw, h: bh, size, pad, font, lines };
}
/** Where the top-left legends start when a chapter title shows: under it, with a small gap. */
export const belowChapter = (lay: { y: number; h: number }, h: number) => lay.y + lay.h + 0.012 * h;

export function drawChapterTitle(g: Ctx, w: number, h: number, format: Format, text: string, cue: number, c: CardColors, alpha: number, fade: boolean) {
  if (alpha <= 0 || !text) return;
  const measure = (t: string, f: string) => { g.font = f; return g.measureText(t).width; };
  const L = chapterTitleLayout(w, h, format, text, c.ui, measure, cue), dy = fade ? -(1 - Math.min(1, alpha)) * L.size * 0.4 : 0;
  g.save(); g.globalAlpha = Math.min(1, alpha) * 0.92;
  g.fillStyle = c.panel; g.beginPath(); g.roundRect(L.x, L.y + dy, L.w, L.h, L.size * 0.3); g.fill();
  g.globalAlpha = Math.min(1, alpha); g.textAlign = 'center'; g.textBaseline = 'top'; g.font = L.font; g.fillStyle = c.text;
  L.lines.forEach((t, i) => g.fillText(t, L.x + L.w / 2, L.y + dy + L.pad + i * L.size * 1.2 + L.size * 0.08));
  g.restore();
}

/** The step's information label ("SOURCE · what it shows") under the chapter title (or at the title's place when the
 *  step has no chapter), the same style on the whole clip: 0.8 times the cue's type, centered in the safe area, one
 *  line (two at most), on the cue's panel. */
export function infoLayout(w: number, _h: number, format: Format, text: string, ui: string, measure: Measure, cue: number, top: number) {
  const s = safeInsets(format), safeW = w * (1 - s.left - s.right), size = Math.round(cue * 0.8), pad = size * 0.3, font = `500 ${size}px ${ui}`;
  const lines: string[] = []; let cur = '';
  for (const word of text.split(' ')) { const next = cur ? `${cur} ${word}` : word; if (cur && measure(next, font) > safeW - 2 * pad) { lines.push(cur); cur = word; } else cur = next; }
  if (cur) lines.push(cur);
  const tw = Math.max(...lines.map((t) => measure(t, font))), bw = tw + 2 * pad, bh = lines.length * size * 1.2 + 2 * pad;
  return { x: s.left * w + (safeW - bw) / 2, y: top, w: bw, h: bh, size, pad, font, lines };
}

export function drawInfo(g: Ctx, w: number, h: number, format: Format, text: string, cue: number, top: number, c: CardColors, alpha: number, role?: { text: string; ink: string }) {
  if (alpha <= 0 || !text) return;
  const measure = (t: string, f: string) => { g.font = f; return g.measureText(t).width; };
  const full = role ? `${text} · ${role.text}` : text;
  const L = infoLayout(w, h, format, full, c.ui, measure, cue, top);
  g.save(); g.globalAlpha = Math.min(1, alpha) * 0.88;
  g.fillStyle = c.panel; g.beginPath(); g.roundRect(L.x, L.y, L.w, L.h, L.size * 0.3); g.fill();
  g.globalAlpha = Math.min(1, alpha); g.textAlign = 'left'; g.textBaseline = 'top'; g.font = L.font;
  const muted = c.muted ?? c.secondary ?? c.text;
  L.lines.forEach((t, i) => {
    const y = L.y + L.pad + i * L.size * 1.2 + L.size * 0.08, lw = g.measureText(t).width, x0 = L.x + (L.w - lw) / 2;
    // The role at the end in its own ink (green: with a place; warm: not on the map), set in 600 so it reads without
    // the color too
    if (role && i === L.lines.length - 1 && t.endsWith(role.text)) {
      const head = t.slice(0, t.length - role.text.length);
      g.fillStyle = muted; g.fillText(head, x0, y);
      g.font = L.font.replace(/^500/, '600'); g.fillStyle = role.ink; g.fillText(role.text, x0 + g.measureText(head).width, y); g.font = L.font;
    } else { g.fillStyle = muted; g.fillText(t, x0, y); }
  });
  g.restore();
}

/** The role's ink: green for 'place' (data with a place on the map), the warm accent for 'noplace' and 'gap' (what is not on the map), neutral otherwise. */
export function roleInk(kind: string, c: CardColors, green: { light: string; dark: string }): string | null {
  const darkPanel = /^#?([0-9a-f]{2})/i.test(c.panel) && parseInt(c.panel.replace('#', '').slice(0, 2), 16) < 0x60;
  if (kind === 'place') return darkPanel ? green.light : green.dark;
  if (kind === 'noplace' || kind === 'gap') return (c.warm ?? warmInkFor(c.panel)).ink;
  return null;
}
