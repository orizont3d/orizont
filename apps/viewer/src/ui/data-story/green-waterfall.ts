// The bars rise in turn on the step's clock; reduced motion draws them in full. A step asks for it with
// `fx.greenWaterfall: { enabled: true, at?: s, to?: s }`.
import type { Manifest } from '@orizont3d/data/manifest';
import type { Format } from '../../core/series-cards';
import type { Lang } from '../../core/types';
import { campsFor } from './camps';
import { fmt, inkFor, ramp, roundRect, safeArea, stats, textPx, windowAlpha, wrapText, type Ctx, type L10n, type Rect } from './common';

export interface GreenWaterfallLook { enabled: boolean; at?: number; to?: number }
export interface WaterfallBar { label: string; from: number; to: number; grown: number; camp: 'green' | 'asphalt'; value: string }
export interface GreenWaterfallNow { title: string; bars: WaterfallBar[]; gain: string; note: string; max: number; alpha: number }

const T = {
  title: { en: 'Green in Cluj-Napoca, hectares', ro: 'Verde în Cluj-Napoca, hectare' },
  parks: { en: 'parks mapped today', ro: 'parcuri cartate azi' },
  parking: { en: '+ surface car parks', ro: '+ parcări la sol' },
  total: { en: 'the scenario', ro: 'scenariul' },
  note: { en: 'OpenStreetMap; the total is their sum', ro: 'OpenStreetMap; totalul e suma lor' },
} satisfies Record<string, L10n>;

/** The chart `u` seconds into a step of `duration` s; null without the look or the numbers. */
export function greenWaterfallAt(look: GreenWaterfallLook | undefined, u: number, duration: number, manifest: Manifest | null, lang: Lang, reduced = false): GreenWaterfallNow | null {
  if (!look?.enabled) return null;
  const n = stats(manifest, { parks: 'utopia.parks_ha', parking: 'utopia.parking_ha', gain: 'utopia.parking_gain_pct' });
  if (!n) return null;
  const at = look.at ?? 0.5, to = look.to ?? duration - 0.3;
  const alpha = windowAlpha(u, at, to, reduced);
  if (alpha <= 0) return null;
  const sum = Math.round((n.parks + n.parking) * 10) / 10;
  const g1 = ramp(u, at + 0.2, at + 1.4, reduced), g2 = ramp(u, at + 1.4, at + 2.6, reduced), g3 = ramp(u, at + 2.6, at + 3.4, reduced);
  return {
    title: T.title[lang], max: sum, alpha, note: T.note[lang], gain: `+${fmt(n.gain, lang, 0)}%`,
    bars: [
      { label: T.parks[lang], from: 0, to: n.parks, grown: g1, camp: 'green', value: fmt(n.parks, lang) },
      { label: T.parking[lang], from: n.parks, to: sum, grown: g2, camp: 'asphalt', value: `+${fmt(n.parking, lang)}` },
      { label: T.total[lang], from: 0, to: sum, grown: g3, camp: 'green', value: fmt(sum, lang) },
    ],
  };
}

/** Its default card: the lower half of the safe area's left column (City may pass the step card's chart box). */
export function waterfallBox(w: number, h: number, format: Format): Rect {
  const a = safeArea(w, h, format), cw = format === '16x9' ? a.w * 0.27 : a.w * 0.56, ch = Math.min(a.h * 0.36, (format === '16x9' ? cw * 0.95 : cw * 0.8));
  return { x: a.x + a.w - cw, y: a.y + a.h * (format === '16x9' ? 0.14 : 0.16), w: cw, h: ch };
}

/** Drawn as a glass card: the title, three columns on a common scale from zero, the carried bar floating on the parks;
 *  the car parks' bar in the asphalt while it rises, green once it has landed. */
export function drawGreenWaterfall(g: Ctx, w: number, h: number, c: GreenWaterfallNow, colors: { ui: string; bg?: string }, box: Rect) {
  const px = textPx(w, h), ink = inkFor(colors.bg), camps = campsFor(colors.bg), pad = px * 0.9;
  g.save();
  g.globalAlpha = c.alpha;
  roundRect(g, box.x, box.y, box.w, box.h, px * 0.6); g.fillStyle = ink.card; g.fill();
  g.textBaseline = 'top'; g.fillStyle = ink.text; g.font = `600 ${px}px ${colors.ui}`;
  g.fillText(c.title, box.x + pad, box.y + pad);
  const top = box.y + pad + px * 3.2, base = box.y + box.h - pad - px * 3.4, plotH = base - top;
  const colW = (box.w - pad * 2) / 3, barW = colW * 0.56;
  const y = (v: number) => base - (v / c.max) * plotH;
  c.bars.forEach((b, i) => {
    const x = box.x + pad + i * colW + (colW - barW) / 2;
    const yTo = y(b.from + (b.to - b.from) * b.grown), yFrom = y(b.from);
    g.fillStyle = b.camp === 'asphalt' && b.grown < 1 ? camps.asphalt : camps.green;
    if (b.grown > 0) g.fillRect(x, yTo, barW, yFrom - yTo);
    // the carry line from the parks' top to the next column
    if (i < 2 && b.grown >= 1) { g.strokeStyle = ink.muted; g.lineWidth = Math.max(1, px * 0.08); g.setLineDash([px * 0.3, px * 0.3]); g.beginPath(); g.moveTo(x + barW, y(b.to)); g.lineTo(x + colW, y(b.to)); g.stroke(); g.setLineDash([]); }
    g.globalAlpha = c.alpha * Math.min(1, b.grown * 2);
    g.fillStyle = ink.text; g.font = `700 ${px}px ${colors.ui}`; g.textAlign = 'center';
    g.fillText(b.value, x + barW / 2, yTo - px * 1.3);
    g.font = `500 ${Math.round(px * 0.85)}px ${colors.ui}`; g.fillStyle = ink.muted;
    wrapText(g, b.label, colW * 0.96).slice(0, 2).forEach((line, k) => g.fillText(line, x + barW / 2, base + px * 0.4 + k * px * 0.95));
    g.globalAlpha = c.alpha; g.textAlign = 'left';
  });
  // the gain, beside the total once it stands
  const last = c.bars[2];
  if (last.grown >= 1) { g.fillStyle = camps.green; g.font = `700 ${px}px ${colors.ui}`; g.textAlign = 'right'; g.fillText(c.gain, box.x + box.w - pad, box.y + pad); g.textAlign = 'left'; }
  g.fillStyle = ink.muted; g.font = `400 ${Math.round(px * 0.75)}px ${colors.ui}`;
  g.fillText(c.note, box.x + pad, box.y + box.h - pad - px * 0.8);
  g.strokeStyle = ink.muted; g.lineWidth = 1; g.beginPath(); g.moveTo(box.x + pad, base); g.lineTo(box.x + box.w - pad, base); g.stroke();
  g.restore();
}

/** The chart as a sentence for alt text and the list view. */
export function greenWaterfallText(c: GreenWaterfallNow): string {
  const [a, b, s] = c.bars;
  return `${c.title}: ${a.label} ${a.value}; ${b.label} ${b.value}; ${s.label} ${s.value} (${c.gain}). ${c.note}.`;
}
