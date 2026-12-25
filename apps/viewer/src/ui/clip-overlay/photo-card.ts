// A small photo card tied to a point on the map by a fine leader line. One per step at most (`step.photoCard`).
// Everything it says comes from the manifest entry the pipeline wrote for the photos (`photos-23`: the copy's size,
// the point = the original's GPS, the "what it shows" line); the step names only the photo's id and its file. The card
// stands in a top corner of the frame's safe area, never over the middle of the map (the prisms' core), and under it
// one line says what the photo shows. A photo with no point (a Commons photo whose page gives no location) is drawn
// with no leader: null over wrong. Pure layout and drawing from its arguments (no clock of its own, no random, no DOM
// state), so Play and the export paint the same pixels; the picture is decoded before the first frame
// (ui/clip-images.ts), like the chart images.
import type { Manifest } from '@orizont3d/data/manifest';
import { safeInsets, type Format } from '../../core/series-cards';
import type { Lang } from '../../core/types';
import type { CardColors } from '../draw-cards';
import { strokeLeader } from '../leader';
import type { Ctx } from './step-at-time';
import type { PhotoCard } from '../../core/story-card-types';
export type { PhotoCard };


export interface PhotoRow { id: string; file: string; w: number; h: number; lng: number | null; lat: number | null; caption: Record<Lang, string> }
export interface PhotoNow { row: PhotoRow; title: string | null; caption: string; alpha: number; side: 'left' | 'right' }

const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
export const PHOTO_FADE = 0.3;

/** The photo's row in the manifest, or null when the entry or the photo is not there (the card is then left out). */
export function photoRowOf(manifest: Manifest | null, card: Pick<PhotoCard, 'id' | 'key'>): PhotoRow | null {
  const rows = (manifest as unknown as Record<string, { stats?: { photos?: PhotoRow[] } }> | null)?.[card.key ?? 'photos-23']?.stats?.photos;
  const row = Array.isArray(rows) ? rows.find((r) => r.id === card.id) : undefined;
  return row && row.w > 0 && row.h > 0 && row.caption?.en && row.caption?.ro ? row : null;
}

/** The card at `u` seconds into a step of `duration` s: its row, texts and opacity; null when it is not shown. */
export function photoCardAt(card: PhotoCard | undefined, u: number, duration: number, manifest: Manifest | null, lang: Lang, fade = true): PhotoNow | null {
  if (!card || card.storyOnly) return null;
  const row = photoRowOf(manifest, card);
  if (!row) return null;
  const at = card.at ?? 0.6, to = card.to ?? Math.max(at + 1, duration - 0.4);
  const alpha = fade ? smooth((u - at) / PHOTO_FADE) * smooth((to - u) / PHOTO_FADE) : u >= at && u <= to ? 1 : 0;
  if (alpha <= 0) return null;
  return { row, title: card.title?.[lang] ?? null, caption: row.caption[lang], alpha, side: card.side ?? 'left' };
}

export interface PhotoLayout {
  /** The whole card (picture and text). */
  rect: { x: number; y: number; w: number; h: number };
  /** The picture inside it. */
  pic: { x: number; y: number; w: number; h: number };
  size: number; lines: string[]; titleY: number | null; textY: number; pad: number;
}

/** The share of the frame's width the card takes, by format (a small card: the map stays the hero). */
export const PHOTO_WIDTH: Record<string, number> = { '16x9': 0.2, '4x5': 0.27, '1x1': 0.27, '9x16': 0.36 };
/** The middle of the map no card may cover (the prisms' core), as shares of the frame. */
export const MAP_CORE = { x: 0.36, y: 0.34, w: 0.28, h: 0.3 };

/** Where the card stands: a top corner of the safe area, `top` px lower when something stands there already. The
 *  picture keeps its proportions (never taller than 24 % of the frame: a tall photo is narrowed, not cropped). */
export function photoCardLayout(g: Ctx, w: number, h: number, format: Format, p: Pick<PhotoNow, 'row' | 'title' | 'caption' | 'side'>, c: Pick<CardColors, 'ui'>, top = 0): PhotoLayout {
  const s = safeInsets(format), size = Math.max(Math.round(h * (format === '16x9' ? 0.02 : 0.016)), Math.round(18 * (h / 1080))), pad = Math.round(size * 0.5);
  const core = { x: MAP_CORE.x * w, y: MAP_CORE.y * h, w: MAP_CORE.w * w, h: MAP_CORE.h * h };
  const build = (k: number): PhotoLayout => {
    let pw = Math.round(w * (PHOTO_WIDTH[format] ?? 0.2) * k), ph = Math.round(pw * (p.row.h / p.row.w));
    const maxH = Math.round(h * 0.24 * k);
    if (ph > maxH) { ph = maxH; pw = Math.round(ph * (p.row.w / p.row.h)); }
    g.font = `500 ${size}px ${c.ui}`;
    const lines: string[] = []; let cur = '';
    for (const word of p.caption.split(' ')) { const next = cur ? `${cur} ${word}` : word; if (cur && g.measureText(next).width > pw) { lines.push(cur); cur = word; } else cur = next; }
    if (cur) lines.push(cur);
    // The whole caption, the card grows with it (six lines at most: a longer one ends on a whole word and an ellipsis,
    // never in the middle of a sentence without a sign)
    const shown = lines.length > 6 ? [...lines.slice(0, 5), `${lines[5]}…`] : lines;
    const lh = size * 1.3, th = (p.title ? lh : 0) + shown.length * lh;
    const cw = pw + 2 * pad, ch = ph + th + 3 * pad;
    const x = p.side === 'right' ? Math.round(w * (1 - s.right)) - cw : Math.round(w * s.left), y = Math.round(h * s.top) + top;
    const titleY = p.title ? y + pad + ph + pad + lh / 2 : null;
    return { rect: { x, y, w: cw, h: ch }, pic: { x: x + pad, y: y + pad, w: pw, h: ph }, size, lines: shown, titleY, textY: y + pad + ph + pad + (p.title ? lh : 0) + lh / 2, pad };
  };
  // the card never stands over the middle of the map: a picture that would reach it (a tall photo in a tall frame) is made smaller, the type never
  const over = (r: PhotoLayout['rect']) => r.x < core.x + core.w && core.x < r.x + r.w && r.y < core.y + core.h && core.y < r.y + r.h;
  let L = build(1);
  for (let k = 0.9; over(L.rect) && k >= 0.45; k -= 0.1) L = build(k);
  return L;
}

/** Where the leader leaves the card for a point at `at` (frame px): the middle of its bottom edge when the point is
 *  below the card, else the middle of the side facing the point. */
export function leaderEnd(rect: PhotoLayout['rect'], at: [number, number]): [number, number] {
  if (at[1] > rect.y + rect.h) return [rect.x + rect.w / 2, rect.y + rect.h];
  return at[0] > rect.x + rect.w ? [rect.x + rect.w, rect.y + rect.h / 2] : [rect.x, rect.y + rect.h / 2];
}

/** Draws the card: a panel with a 1 px rule and square corners, the picture, the title and the "what it shows" line;
 *  a dot on the point and a fine leader (vertical, then horizontal: ui/leader.ts) when the photo has one in the frame.
 *  `at`: the point in frame px, null when the photo has none or the map does not show it. */
export function drawPhotoCard(g: Ctx, w: number, h: number, format: Format, p: PhotoNow, img: CanvasImageSource | undefined, at: [number, number] | null, c: CardColors, alpha: number, top = 0): PhotoLayout | null {
  const a = alpha * p.alpha;
  if (a <= 0 || !img) return null;
  const L = photoCardLayout(g, w, h, format, p, c, top), { rect, pic, size } = L;
  g.save(); g.globalAlpha = a;
  const inside = at && at[0] >= 0 && at[1] >= 0 && at[0] <= w && at[1] <= h && !(at[0] >= rect.x && at[0] <= rect.x + rect.w && at[1] >= rect.y && at[1] <= rect.y + rect.h);
  if (at && inside) {
    const end = leaderEnd(rect, at), r = Math.max(3, size * 0.28);
    g.strokeStyle = c.panel; g.lineWidth = Math.max(3, size * 0.2); strokeLeader(g, at, end);   // a paper casing, so the line reads over any cell
    g.strokeStyle = c.text; g.lineWidth = Math.max(1, size * 0.07); strokeLeader(g, at, end);
    g.beginPath(); g.arc(at[0], at[1], r + Math.max(1.5, size * 0.1), 0, Math.PI * 2); g.fillStyle = c.panel; g.fill();
    g.beginPath(); g.arc(at[0], at[1], r, 0, Math.PI * 2); g.fillStyle = c.text; g.fill();
  }
  g.fillStyle = c.panel; g.fillRect(rect.x, rect.y, rect.w, rect.h);
  g.strokeStyle = c.text; g.lineWidth = 1; g.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);
  g.drawImage(img, pic.x, pic.y, pic.w, pic.h);
  g.textBaseline = 'middle'; g.textAlign = 'left';
  if (p.title && L.titleY !== null) { g.font = `700 ${size}px ${c.ui}`; g.fillStyle = c.text; g.fillText(p.title, pic.x, L.titleY); }
  g.font = `500 ${size}px ${c.ui}`; g.fillStyle = c.secondary;
  L.lines.forEach((t, i) => g.fillText(t, pic.x, L.textY + i * size * 1.3));
  g.restore();
  return L;
}
