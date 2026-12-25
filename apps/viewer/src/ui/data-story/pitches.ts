// The count is calculated and rounded, the pitches drawn as small outlines in a grid, the last one cut to its
// fraction; they appear in turn on the clock (reduced motion: all at once). A step asks for it with `fx.pitches: {
// enabled: true, of: 'hero' | 'parking' }`.
import type { Manifest } from '@orizont3d/data/manifest';
import type { Format } from '../../core/series-cards';
import type { Lang } from '../../core/types';
import { campsFor } from './camps';
import { fmt, inkFor, ramp, roundRect, safeArea, stat, textPx, windowAlpha, wrapText, type Ctx, type L10n, type Rect } from './common';

/** A convention of the game, not a number of the data. */
export const PITCH = { l: 105, w: 68, source: 'FIFA' } as const;
export const PITCH_HA = (PITCH.l * PITCH.w) / 1e4;

export interface PitchesLook { enabled: boolean; of?: 'hero' | 'parking'; at?: number; to?: number }
export interface PitchesNow { count: number; shown: number; head: string; sub: string; alpha: number }

const T = {
  hero: { en: 'the largest surface car park', ro: 'cea mai mare parcare la sol' },
  parking: { en: 'every surface car park', ro: 'toate parcările la sol' },
  head: { en: 'about {n} football pitches', ro: 'cam {n} terenuri de fotbal' },
  sub: { en: '{what}, {ha} ha; a pitch of 105 x 68 m (FIFA), calculated', ro: '{what}, {ha} ha; un teren de 105 x 68 m (FIFA), calculat' },
} satisfies Record<string, L10n>;

export function pitchesAt(look: PitchesLook | undefined, u: number, duration: number, manifest: Manifest | null, lang: Lang, reduced = false): PitchesNow | null {
  if (!look?.enabled) return null;
  const of = look.of ?? 'hero', ha = stat(manifest, of === 'hero' ? 'utopia.hero_ha' : 'utopia.parking_ha');
  if (ha === null) return null;
  const at = look.at ?? 0.5, to = look.to ?? duration - 0.3, alpha = windowAlpha(u, at, to, reduced);
  if (alpha <= 0) return null;
  const count = ha / PITCH_HA, round = count < 20 ? Math.round(count) : Math.round(count / 10) * 10;
  return {
    count, alpha, shown: count * ramp(u, at + 0.3, at + 0.3 + Math.min(2.5, 0.25 * Math.ceil(count)), reduced),
    head: T.head[lang].replace('{n}', fmt(round, lang, 0)),
    sub: T.sub[lang].replace('{what}', T[of][lang]).replace('{ha}', fmt(ha, lang, 2)),
  };
}

export function pitchesBox(w: number, h: number, format: Format): Rect {
  // As narrow as the 86 ha chart, a little into the left margin. Smaller, top right, under the clip's top row, the
  // pitches two by two, clear of the short line's room at the bottom
  const a = safeArea(w, h, format), bw = format === '16x9' ? a.w * 0.28 : a.w * 0.56, bh = Math.min(a.h * 0.34, bw * 0.82);
  return { x: a.x + a.w - bw, y: a.y + a.h * (format === '16x9' ? 0.14 : 0.16), w: bw, h: bh };
}

/** The grid: as many columns as keep the pitches' 105:68 shape in the room, filled row by row. Pure. */
export function pitchGrid(n: number, roomW: number, roomH: number): { cols: number; pw: number; ph: number } {
  const cells = Math.max(1, Math.ceil(n));
  let best = { cols: 1, pw: 0, ph: 0 };
  for (let cols = 1; cols <= cells; cols++) {
    const rows = Math.ceil(cells / cols), pw = Math.min(roomW / cols / 1.2, (roomH / rows / 1.2) * (PITCH.l / PITCH.w));
    if (pw > best.pw) best = { cols, pw, ph: (pw * PITCH.w) / PITCH.l };
  }
  return best;
}

export function drawPitches(g: Ctx, w: number, h: number, c: PitchesNow, colors: { ui: string; bg?: string }, box: Rect) {
  const px = textPx(w, h), ink = inkFor(colors.bg), camps = campsFor(colors.bg), pad = px * 0.9;
  g.save(); g.globalAlpha = c.alpha;
  roundRect(g, box.x, box.y, box.w, box.h, px * 0.6); g.fillStyle = ink.card; g.fill();
  g.textBaseline = 'top'; g.fillStyle = ink.text; g.font = `700 ${Math.round(px * 1.2)}px ${colors.ui}`; g.fillText(c.head, box.x + pad, box.y + pad);
  g.font = `400 ${Math.round(px * 0.78)}px ${colors.ui}`; g.fillStyle = ink.muted;
  const sub = wrapText(g, c.sub, box.w - pad * 2).slice(0, 2);
  sub.forEach((l, k) => g.fillText(l, box.x + pad, box.y + pad + px * 1.55 + k * px * 0.9));
  const top = box.y + pad + px * 1.75 + sub.length * px * 0.9, room = { w: box.w - pad * 2, h: box.y + box.h - pad - top };
  const { cols, pw, ph } = pitchGrid(c.count, room.w, room.h);
  g.strokeStyle = camps.green; g.fillStyle = camps.green; g.lineWidth = Math.max(1, px * 0.08);
  for (let i = 0; i < Math.ceil(c.count); i++) {
    const part = Math.min(1, c.shown - i); if (part <= 0) break;
    const x = box.x + pad + (i % cols) * pw * 1.2, y = top + Math.floor(i / cols) * ph * 1.2, frac = Math.min(1, c.count - i);
    g.globalAlpha = c.alpha * 0.35 * part; g.fillRect(x, y, pw * frac, ph);
    g.globalAlpha = c.alpha * part; g.strokeRect(x, y, pw * frac, ph);
    if (frac === 1 && pw > px * 1.5) { g.beginPath(); g.moveTo(x + pw / 2, y); g.lineTo(x + pw / 2, y + ph); g.stroke(); }
  }
  g.restore();
}

export const pitchesText = (c: PitchesNow) => `${c.head} (${c.sub})`;
