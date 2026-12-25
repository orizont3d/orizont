// Each day: a dot at its place with the day's number, and, while it is read, its label in the hand of the map's notes
// (Caveat, OFL) on a halo of the paper, never a box. The count at the end stands in the middle of the free map. Data
// colours are not used: the theme's ink, and its accent for the dots.
import type { Format } from '../../core/series-cards';
import { safeInsets } from '../../core/series-cards';
import { labelPlace, type Box, type NotesNow } from '../../core/decision-notes';
import type { CardColors } from '../draw-cards';
import type { Ctx } from './step-at-time';

/** The hand's family as index.css declares it; the UI face stands in until it has loaded. */
export const HAND_FAMILY = 'Caveat';
export const handFont = (px: number, ui: string) => `500 ${px}px ${HAND_FAMILY}, ${ui}`;
/** The label's size: 4% of the frame's short side (a hand reads smaller than a UI face), never under 18 px at 1080. */
export const handSize = (w: number, h: number) => Math.max(Math.round(Math.min(w, h) * 0.04), Math.ceil((18 * Math.min(w, h)) / 1080));
/** The day number's size beside its dot (never under 18 px at 1080). */
export const daySize = (w: number, h: number) => Math.max(Math.round(handSize(w, h) * 0.7), Math.ceil((18 * Math.min(w, h)) / 1080));

/** The part of the frame the notes may stand on: the format's safe area. */
export function notesSafe(w: number, h: number, format: Format): Box {
  const s = safeInsets(format);
  return { x: s.left * w, y: s.top * h, w: w - (s.left + s.right) * w, h: h - (s.top + s.bottom) * h };
}

export function drawDecisionNotes(g: Ctx, w: number, h: number, format: Format, now: NotesNow, project: (p: [number, number]) => [number, number] | null, c: CardColors, alpha: number) {
  if (alpha <= 0) return;
  const size = handSize(w, h), small = daySize(w, h), safe = notesSafe(w, h, format), paper = c.bg ?? c.panel;
  g.save(); g.textBaseline = 'middle'; g.lineJoin = 'round';
  const halo = (text: string, x: number, y: number, px: number) => { g.lineWidth = px * 0.28; g.strokeStyle = paper; g.strokeText(text, x, y); g.fillStyle = c.text; g.fillText(text, x, y); };
  for (const n of now.notes) {
    const q = project(n.at);
    if (!q) continue;
    const pt: [number, number] = [q[0] * w, q[1] * h];
    if (pt[0] < 0 || pt[1] < 0 || pt[0] > w || pt[1] > h) continue;
    g.globalAlpha = alpha * n.mark;
    g.beginPath(); g.arc(pt[0], pt[1], small * 0.22, 0, Math.PI * 2); g.fillStyle = c.accent; g.fill(); g.lineWidth = small * 0.08; g.strokeStyle = paper; g.stroke();
    g.font = handFont(small, c.ui); g.textAlign = 'center';
    halo(String(n.day), pt[0], pt[1] + small * 0.85, small);
    if (!n.text) continue;
    g.globalAlpha = alpha * n.alpha; g.font = handFont(size, c.ui); g.textAlign = 'left';
    const at = labelPlace(pt, g.measureText(n.full).width, size, safe);
    halo(n.text, at.x, at.y, size);
  }
  if (now.count) {
    const px = Math.round(size * 1.5);
    g.globalAlpha = alpha * now.count.alpha; g.font = handFont(px, c.ui); g.textAlign = 'center';
    halo(now.count.text, safe.x + safe.w / 2, safe.y + safe.h * 0.5, px);
  }
  g.restore();
}
