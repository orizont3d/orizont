// The kit's two title cards. The OPENING card (the thread's headline and its dek, the first
// seconds of the clip) and the TAKEAWAY card (three big figures with a label under each, near the end, before the question). One grid, one
// accent color, the clip's UI font; the figures only from {layer.stat} placeholders (a placeholder left unfilled hides the card: null over wrong).
import { fillMarked, type Manifest } from '@orizont3d/data/manifest';
import { drawMarked, wrapMarked } from './marked-text';
import { safeInsets, type Format } from '../core/series-cards';
import type { Lang } from '../core/types';
import type { CardColors } from './draw-cards';
import type { Ctx } from './clip-overlay/step-at-time';

import type { KitCard } from '../core/story-card-types';
export type { KitCard };
export interface KitCardNow { kind: 'open' | 'takeaway'; headline?: string; dek?: string; items?: { value: string; label: string }[]; alpha: number }
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const left = (t: string) => /\{[\w-]+\.[\w-]+\}/.test(t);

/** The card's text and opacity `u` s into a step of `duration` s (it fades in over 0.35 s from `at` and out over 0.35 s before `to`); null with none or with a figure unread. */
export function kitCardAt(card: KitCard | undefined, u: number, duration: number, manifest: Manifest | null, lang: Lang): KitCardNow | null {
  if (!card) return null;
  const at = card.at ?? 0.3, to = card.to ?? duration - 0.3;
  const alpha = smooth((u - at) / 0.35) * smooth((to - u) / 0.35);
  if (alpha <= 0) return null;
  const fill = (t: string) => fillMarked(t, manifest, lang, null);
  const items = (card.items ?? []).slice(0, 3).map((i) => ({ value: fill(i.value), label: fill(i.label[lang]) }));
  const headline = card.headline ? fill(card.headline[lang]) : undefined, dek = card.dek ? fill(card.dek[lang]) : undefined;
  if (items.some((i) => left(i.value) || left(i.label)) || (headline && left(headline)) || (dek && left(dek))) return null;
  return { kind: card.kind, ...(headline ? { headline } : {}), ...(dek ? { dek } : {}), ...(items.length ? { items } : {}), alpha };
}

/** The sizes on a frame: the big figure about 7 % of the short side, the label 2.4 % (never under 18 px at 1080p), the headline 5 %, the dek 2.6 %. */
export const kitCardSizes = (w: number, h: number) => { const s = Math.min(w, h), k = h / 1080; return { big: Math.round(s * 0.07), label: Math.max(Math.round(s * 0.024), 18 * k), head: Math.round(s * 0.05), dek: Math.max(Math.round(s * 0.026), 18 * k) }; };

/** The panel's box: centered, 62 % of the frame's width in 16:9 and 88 % in the tall formats, inside the safe area. */
export function kitCardBox(w: number, h: number, format: Format, contentH: number) {
  const s = safeInsets(format), bw = Math.min(w * (1 - s.left - s.right), w * (format === '16x9' ? 0.62 : 0.88));
  return { x: (w - bw) / 2, y: Math.max(s.top * h, (h - contentH) / 2 - 0.04 * h), w: bw, h: contentH };
}

export function drawKitCard(g: Ctx, w: number, h: number, format: Format, k: KitCardNow, c: CardColors, alpha: number) {
  const a = alpha * k.alpha; if (a <= 0) return;
  const z = kitCardSizes(w, h), pad = z.label * 1.1, fam = c.display ?? c.ui;
  g.save(); g.textBaseline = 'top'; g.textAlign = 'center';
  const measure = (t: string, font: string) => { g.font = font; return g.measureText(t).width; };
  const wrap = (t: string, font: string, max: number) => wrapMarked(t, font, max, measure);
  if (k.kind === 'open') {
    const bw0 = kitCardBox(w, h, format, 0).w, inner = bw0 - 2 * pad, hf = `700 ${z.head}px ${fam}`, df = `500 ${z.dek}px ${c.ui}`;
    const hl = wrap(k.headline ?? '', hf, inner), dl = wrap(k.dek ?? '', df, inner), ch = pad * 2 + hl.length * z.head * 1.2 + (dl.length ? z.dek * 0.6 + dl.length * z.dek * 1.35 : 0);
    const b = kitCardBox(w, h, format, ch);
    g.globalAlpha = 0.92 * a; g.fillStyle = c.panel; g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, z.label * 0.8); g.fill();
    g.globalAlpha = a; g.fillStyle = c.accent; hl.forEach((t, i) => drawMarked(g, t, w / 2, b.y + pad + i * z.head * 1.2, 'center', hf, c.panel, c.warm));
    g.fillStyle = c.text; dl.forEach((t, i) => drawMarked(g, t, w / 2, b.y + pad + hl.length * z.head * 1.2 + z.dek * 0.6 + i * z.dek * 1.35, 'center', df, c.panel, c.warm));
  } else {
    const items = k.items ?? [], n = Math.max(1, items.length), tall = format !== '16x9';
    const bw0 = kitCardBox(w, h, format, 0).w, colW = tall ? bw0 - 2 * pad : (bw0 - 2 * pad) / n, bf = `800 ${z.big}px ${fam}`, lf = `500 ${z.label}px ${c.ui}`;
    const cols = items.map((i) => ({ big: i.value, lines: wrap(i.label, lf, colW * 0.92) }));
    const colH = (cc: { lines: string[] }) => z.big * 1.15 + cc.lines.length * z.label * 1.3;
    const ch = pad * 2 + (tall ? cols.reduce((s, cc) => s + colH(cc) + pad * 0.6, -pad * 0.6) : Math.max(...cols.map(colH)));
    const b = kitCardBox(w, h, format, ch);
    g.globalAlpha = 0.92 * a; g.fillStyle = c.panel; g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, z.label * 0.8); g.fill();
    g.globalAlpha = a; let y = b.y + pad;
    cols.forEach((cc, i) => {
      const cx = tall ? w / 2 : b.x + pad + colW * (i + 0.5);
      g.fillStyle = c.accent; g.font = bf; g.fillText(cc.big, cx, y, colW * 0.96);
      g.fillStyle = c.text; cc.lines.forEach((t, j) => drawMarked(g, t, cx, y + z.big * 1.15 + j * z.label * 1.3, 'center', lf, c.panel, c.warm));
      if (tall) y += colH(cc) + pad * 0.6;
    });
  }
  g.restore();
}
