// A note on the map, the kit's annotation style (a fine line from the place to a short text, light halo,
// the clip's UI font at 18 px or more at 1080p), on the clock of a step (`step.mapNotes`: from `at` to `to` seconds), pointing at a place read from the manifest
// (`{anchor}.border_lng` / `border_lat`). The text only from {layer.key} placeholders: one unread hides the note (null over wrong). No time is added to the step.
import { fillNumbers, type Manifest } from '@orizont3d/data/manifest';
import type { Lang } from '../../core/types';
import type { CardColors } from '../draw-cards';
import { warmInkFor } from '@orizont3d/data/text-marks';
import type { Ctx } from './step-at-time';
import { strokeLeader } from '../leader';

import type { MapNote } from '../../core/story-card-types';
export type { MapNote };
export interface MapNoteNow { lng: number; lat: number; text: string; alpha: number; warm?: boolean; side?: 'left' | 'right'; rise?: number }
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

export function mapNotesAt(notes: MapNote[] | undefined, u: number, manifest: Manifest | null, lang: Lang): MapNoteNow[] {
  const out: MapNoteNow[] = [];
  for (const n of notes ?? []) {
    const alpha = smooth((u - n.at) / 0.3) * smooth((n.to - u) / 0.3);
    if (alpha <= 0) continue;
    const st = (manifest as unknown as Record<string, { stats?: Record<string, unknown> }> | null)?.[n.anchor]?.stats;
    const lng = st?.[`${n.pin ?? 'border'}_lng`], lat = st?.[`${n.pin ?? 'border'}_lat`];
    const text = fillNumbers(n.text[lang], manifest, lang, null);
    if (typeof lng !== 'number' || typeof lat !== 'number' || /\{[\w-]+\.[\w-]+\}/.test(text)) continue;
    out.push({ lng, lat, text, alpha, ...(n.warm ? { warm: true } : {}), ...(n.side ? { side: n.side } : {}), ...(n.rise !== undefined ? { rise: n.rise } : {}) });
  }
  return out;
}

export interface NoteLayout { size: number; lines: string[]; left: boolean; bx: number; by: number; rect: { x: number; y: number; w: number; h: number } }
/** Where a note stands: the text block (3 lines at most), to the side of the place the frame has more room on, and the rectangle the block and its fine line cover (nothing else of the frame may meet it). */
export function noteLayout(g: Ctx, w: number, h: number, at: [number, number], text: string, c: Pick<CardColors, 'ui'>, opts: { side?: 'left' | 'right'; rise?: number } = {}): NoteLayout {
  const size = Math.max(Math.round(h * 0.022), 18 * (h / 1080)), maxW = w * 0.3, left = opts.side ? opts.side === 'left' : at[0] > w * 0.55;
  g.font = `600 ${size}px ${c.ui}`;
  const lines: string[] = []; let cur = '';
  for (const word of text.split(' ')) { const next = cur ? `${cur} ${word}` : word; if (cur && g.measureText(next).width > maxW) { lines.push(cur); cur = word; } else cur = next; }
  if (cur) lines.push(cur);
  const bx = at[0] + (left ? -size * 2.6 : size * 2.6), by = at[1] - size * (opts.rise ?? 3), tw = Math.max(...lines.map((t) => g.measureText(t).width)) + size * 0.4, th = lines.length * size * 1.3;
  const x0 = Math.min(at[0], left ? bx - size * 0.4 - tw : bx), x1 = Math.max(at[0], left ? bx : bx + size * 0.4 + tw);
  return { size, lines, left, bx, by, rect: { x: x0, y: Math.min(at[1], by - th / 2), w: x1 - x0, h: Math.max(at[1], by + th / 2) - Math.min(at[1], by - th / 2) } };
}

/** Draws one note: the text block 3 lines at most, to the side of the place the frame has more room on, joined to it by a fine line (vertical, then horizontal: ui/leader.ts). `at` is the place in frame pixels. */
export function drawMapNote(g: Ctx, w: number, h: number, at: [number, number], n: MapNoteNow, c: CardColors, alpha: number) {
  const a = alpha * n.alpha;
  if (a <= 0 || at[0] < 0 || at[1] < 0 || at[0] > w || at[1] > h) return;
  g.save(); g.globalAlpha = a; g.textBaseline = 'middle';
  const { size, lines, left, bx, by } = noteLayout(g, w, h, at, n.text, c, { side: n.side, rise: n.rise });
  g.font = `600 ${size}px ${c.ui}`;
  const ink = n.warm ? (c.warm ?? warmInkFor(c.panel)).ink : c.text;
  g.strokeStyle = ink; g.lineWidth = Math.max(1, size * (n.warm ? 0.07 : 0.06)); strokeLeader(g, at, [bx, by]);   // Vertical up from the place, then horizontal to the text, never a diagonal
  g.textAlign = left ? 'right' : 'left'; g.lineJoin = 'round';
  lines.forEach((t, i) => { const y = by + (i - (lines.length - 1) / 2) * size * 1.3, x = bx + (left ? -size * 0.4 : size * 0.4); g.lineWidth = size * 0.3; g.strokeStyle = c.panel; g.strokeText(t, x, y); g.fillStyle = ink; g.fillText(t, x, y); });
  g.restore();
}
