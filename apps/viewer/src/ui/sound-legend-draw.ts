// The clip's permanent legend for the sound layers, bottom left above the source row, in the clip's language, large
// enough to read on a phone in 16:9, 4:5 and 9:16 (core/sound-legend.ts says which and when). The estimate's ramp in
// dB with 53 and 70 marked (and the sweep's marker), the railway apart; the cloud's two lines; the quieter streets'
// one symbol; the agreement's four categories solid / dashed / dotted; the official Ln bands; for the split view, the
// two models' legends side by side with the line's labels at the top of the frame.
import type { Format } from '../core/series-cards';
import { safeInsets } from '../core/series-cards';
import type { Lang } from '../core/types';
import type { CardColors } from './draw-cards';
import { ESTIMATE_BANDS, ESTIMATE_MARKS, ESTIMATE_RAMP, OFFICIAL_RAMP, SOUND_LEGEND_TEXT, type SoundLegendFrame } from '../core/sound-legend';
import { AGREE } from '../core/sound-agree';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export interface Box { x: number; y: number; w: number; h: number }

/** The text size and unit on a w x h frame (larger than the source row: it must read on a phone). */
export function legendUnit(_w: number, h: number, format: Format) {
  const k = format === '4x5' ? 0.85 : format === '1x1' ? 0.8 : format === '9x16' ? 0.62 : 1;
  const u = (h / 100) * k;
  return { u, size: Math.max(1.7 * u, 15) };
}

/** The legend's box for `kind`, its foot at `above` (the source row's top), from the safe area's left. Pure. */
export function soundLegendBox(w: number, h: number, format: Format, kind: SoundLegendFrame['kind'], above: number): Box & { size: number; pad: number; row: number } {
  const s = safeInsets(format), { u, size } = legendUnit(w, h, format), pad = 0.9 * u, row = size * 1.45;
  const free = w * (1 - s.left - s.right);
  const rows = kind === 'estimate' ? 4.4 : kind === 'cloud' ? 4.4 : kind === 'quiet' ? 1 : kind === 'agree' ? 5 : kind === 'official' ? 3.4 : kind === 'grid' ? 5 : kind === 'roofs' ? 6 : kind === 'split' ? 7.8 : 3.4;
  const bw = Math.min(free, (kind === 'split' ? 23 : kind === 'agree' ? 22 : kind === 'roofs' ? 24 : 21) * size);
  const bh = 2 * pad + rows * row;
  return { x: s.left * w, y: above - bh, w: bw, h: bh, size, pad, row };
}

function ramp(g: Ctx, x: number, y: number, bw: number, bh: number, stops: [number, string][], lo: number, hi: number, stepped: boolean) {
  const at = (db: number) => x + ((db - lo) / (hi - lo)) * bw;
  if (stepped) {
    stops.forEach(([d, c], i) => { const x1 = at(Math.min(hi, stops[i + 1]?.[0] ?? hi)); g.fillStyle = c; g.fillRect(at(d), y, Math.max(0, x1 - at(d)), bh); });
  } else {
    const gr = g.createLinearGradient(x, 0, x + bw, 0);
    for (const [d, c] of stops) gr.addColorStop(Math.min(1, Math.max(0, (d - lo) / (hi - lo))), c);
    g.fillStyle = gr; g.fillRect(x, y, bw, bh);
  }
  return at;
}

function estimate(g: Ctx, b: { L: number; R: number; y: number; size: number; row: number }, t: (typeof SOUND_LEGEND_TEXT)['en'], c: CardColors, mark: number | null | undefined, sweep: number | null | undefined, title = t.estimate, withRail = true) {
  const { L, R, size, row } = b;
  let y = b.y;
  g.fillStyle = c.text; g.font = `600 ${size}px ${c.ui}`; g.fillText(title, L, y, R - L);
  y += row;
  const lo = 45, hi = 80, bh = size * 0.9, banded = title !== t.cloud, at = ramp(g, L, y, R - L, bh, banded ? ESTIMATE_BANDS : ESTIMATE_RAMP, lo, hi, banded);
  g.font = `500 ${size * 0.85}px ${c.ui}`; g.textAlign = 'center';
  for (const d of banded ? [45, 50, 55, 60, 65, 70, 75, 80, ...(mark != null && mark % 5 ? [mark] : [])] : [45, ...ESTIMATE_MARKS, 80]) {
    const xx = at(d), strong = d === mark;
    g.strokeStyle = c.text; g.lineWidth = strong ? Math.max(2, size * 0.18) : Math.max(1, size * 0.08);
    g.beginPath(); g.moveTo(xx, y - (strong ? size * 0.3 : 0)); g.lineTo(xx, y + bh + size * 0.25); g.stroke();
    g.fillStyle = c.text; g.font = `${strong ? 700 : 500} ${size * 0.85}px ${c.ui}`;
    g.fillText(d === 45 ? '<50' : d === 80 ? '' : String(d), Math.min(R - size, Math.max(L + size, xx)), y + bh + size * 0.35);
  }
  if (sweep != null) {
    const xx = at(Math.max(lo, Math.min(hi, sweep)));
    g.fillStyle = '#ffffff'; g.beginPath(); // White, not the clip's cyan (no colour beside the noise ramp's)
    g.moveTo(xx, y - size * 0.1); g.lineTo(xx - size * 0.4, y - size * 0.7); g.lineTo(xx + size * 0.4, y - size * 0.7); g.closePath(); g.fill();
  }
  g.textAlign = 'left';
  y += bh + size * 1.5;
  if (withRail) {
    g.strokeStyle = ESTIMATE_RAMP[4][1]; g.lineWidth = Math.max(3, size * 0.25); g.setLineDash([]);
    g.beginPath(); g.moveTo(L, y + size * 0.55); g.lineTo(L + size * 1.4, y + size * 0.55); g.stroke();
    g.fillStyle = c.text; g.font = `500 ${size}px ${c.ui}`; g.fillText(t.rail, L + size * 1.9, y, R - L - size * 1.9);
  }
}

function official(g: Ctx, b: { L: number; R: number; y: number; size: number; row: number }, t: (typeof SOUND_LEGEND_TEXT)['en'], c: CardColors, mark: number | null | undefined, edges = false, titleL = b.L) {
  const { L, R, size, row } = b;
  let y = b.y;
  g.fillStyle = c.text; g.font = `600 ${size}px ${c.ui}`; g.fillText(t.official, titleL, y, R - titleL);
  y += row;
  const bh = size * 0.9, at = ramp(g, L, y, R - L, bh, OFFICIAL_RAMP, 50, 85, true);
  g.textAlign = 'center';
  for (const [d] of OFFICIAL_RAMP) {
    const strong = d === mark;
    g.fillStyle = c.text; g.font = `${strong ? 700 : 500} ${size * (edges ? 0.85 : 0.8)}px ${c.ui}`;
    // On the estimate's own axis, each number at its band's lower edge, as ours
    if (edges) { g.strokeStyle = c.text; g.lineWidth = Math.max(1, size * 0.08); g.beginPath(); g.moveTo(at(d), y); g.lineTo(at(d), y + bh + size * 0.25); g.stroke(); }
    g.fillText(edges && d === 80 ? '80+' : String(d), edges ? at(d) : Math.min(R - size, Math.max(L + size * 0.6, at(d + 2.5))), y + bh + size * 0.35);
  }
  if (mark != null) { g.strokeStyle = c.text; g.lineWidth = Math.max(2, size * 0.18); g.beginPath(); g.moveTo(at(mark), y - size * 0.3); g.lineTo(at(mark), y + bh + size * 0.25); g.stroke(); }
  g.textAlign = 'left';
}

/** Draws the legend at `alpha`; returns its box (for the layout checks), or null. */
export function drawSoundLegend(g: Ctx, w: number, h: number, format: Format, lang: Lang, f: SoundLegendFrame, c: CardColors, above: number, sweep?: number | null, split?: number | null): Box | null {
  if (f.alpha <= 0) return null;
  const t = SOUND_LEGEND_TEXT[lang], b = soundLegendBox(w, h, format, f.kind, above), { size, pad, row } = b;
  const L = b.x + pad, R = b.x + b.w - pad;
  g.save();
  g.globalAlpha = 0.9 * f.alpha; g.fillStyle = c.panel; g.fillRect(b.x, b.y, b.w, b.h);
  g.globalAlpha = f.alpha; g.textBaseline = 'top'; g.textAlign = 'left';
  const y0 = b.y + pad;
  if (f.kind === 'estimate') estimate(g, { L, R, y: y0, size, row }, t, c, f.mark, sweep);
  else if (f.kind === 'cloud') {
    estimate(g, { L, R, y: y0, size, row }, t, c, null, null, t.cloud, false);
    g.fillStyle = c.text; g.font = `500 ${size}px ${c.ui}`; g.fillText(t.cloud2, L, y0 + row + size * 2.5, R - L);
  } else if (f.kind === 'quiet') {
    g.strokeStyle = ESTIMATE_RAMP[0][1]; g.lineWidth = Math.max(3, size * 0.25);
    g.beginPath(); g.moveTo(L, y0 + size * 0.55); g.lineTo(L + size * 1.4, y0 + size * 0.55); g.stroke();
    g.fillStyle = c.text; g.font = `600 ${size}px ${c.ui}`; g.fillText(t.quiet, L + size * 1.9, y0, R - L - size * 1.9);
  } else if (f.kind === 'agree') {
    g.fillStyle = c.text; g.font = `600 ${size}px ${c.ui}`; g.fillText(`${t.agree} (${t.agreeVs})`, L, y0, R - L);
    // The category coming in now in full white, the ones not on the map yet dimmed
    const shownN = f.shown ?? AGREE.length;
    AGREE.forEach((a, i) => {
      g.save(); if (i >= shownN) g.globalAlpha *= 0.35;
      const y = y0 + row * (i + 1), dash = a.id === 'official_only' ? [size * 0.6, size * 0.4] : a.id === 'ours_only' ? [size * 0.05, size * 0.4] : [];
      g.strokeStyle = a.color; g.lineWidth = Math.max(3, size * 0.25); g.lineCap = a.id === 'ours_only' ? 'round' : 'butt'; g.setLineDash(dash);
      g.beginPath(); g.moveTo(L, y + size * 0.55); g.lineTo(L + size * 1.6, y + size * 0.55); g.stroke();
      g.setLineDash([]); g.lineCap = 'butt';
      g.fillStyle = c.text; g.font = `${i === shownN - 1 && shownN < AGREE.length + 1 ? 700 : 500} ${size}px ${c.ui}`; g.fillText(a.label[lang], L + size * 2.1, y, R - L - size * 2.1);
      g.restore();
    });
  } else if (f.kind === 'official') official(g, { L, R, y: y0, size, row }, t, c, f.mark);
  else if (f.kind === 'grid' || f.kind === 'roofs') {
    // The lines' widths by kind (modules/energie), the pulses, the roofs
    const gold = '#ffd166';
    g.fillStyle = c.text; g.font = `600 ${size}px ${c.ui}`; g.fillText(t.grid, L, y0, R - L);
    const items: [string, number][] = [[t.kindLine, 0.2], [t.kindCable, 0.14], [t.kindMinor, 0.08]];
    items.forEach(([label, wk], i) => {
      const y = y0 + row * (i + 1);
      g.strokeStyle = gold; g.lineWidth = Math.max(1.5, size * wk); g.lineCap = 'round';
      g.beginPath(); g.moveTo(L, y + size * 0.55); g.lineTo(L + size * 1.6, y + size * 0.55); g.stroke();
      g.fillStyle = c.text; g.font = `500 ${size}px ${c.ui}`; g.fillText(label, L + size * 2.1, y, R - L - size * 2.1);
    });
    let y = y0 + row * (items.length + 1);
    const gr = g.createRadialGradient(L + size * 0.8, y + size * 0.55, 0, L + size * 0.8, y + size * 0.55, size * 0.7);
    gr.addColorStop(0, '#fffbe8'); gr.addColorStop(0.35, gold); gr.addColorStop(1, 'rgba(255,209,102,0)');
    g.fillStyle = gr; g.fillRect(L, y - size * 0.2, size * 1.6, size * 1.5);
    g.fillStyle = c.text; g.font = `500 ${size}px ${c.ui}`; g.fillText(t.pulses, L + size * 2.1, y, R - L - size * 2.1);
    if (f.kind === 'roofs') {
      y += row;
      g.fillStyle = '#dcb562'; g.fillRect(L + size * 0.2, y + size * 0.1, size * 1.2, size * 0.9);
      g.fillStyle = c.text; g.fillText(t.roofs, L + size * 2.1, y, R - L - size * 2.1);
    }
  }
  else if (f.kind === 'split') {
    // The two models' legends one under the other, ours on top, on ONE axis of dB (45 to 85, the same width for 5 dB,
    // 50 above 50): "<50" only ours, "80+" only the official; then the note on comparing them.
    const band = (R - L) / 8;
    estimate(g, { L, R: R - band, y: y0, size, row }, t, c, null, null, `◀ ${t.ours}`, false);
    official(g, { L: L + band, R, y: y0 + row * 3.6, size, row }, { ...t, official: `${t.officialDay} ▶` }, c, null, true, L);
    g.fillStyle = c.text; g.font = `500 ${size * 0.8}px ${c.ui}`; g.textAlign = 'left';
    g.fillText(t.splitNote, L, y0 + row * 6.4, R - L);
  }
  g.restore();
  // The split view's line and its two labels, at the top of the frame.
  if (f.kind === 'split' && split != null) drawSplitLine(g, w, h, format, lang, c, split, f.alpha);
  return b;
}

/** The split view's dividing line over the whole frame and the two models' names on either side of it, at the top. */
export function drawSplitLine(g: Ctx, w: number, h: number, format: Format, lang: Lang, c: CardColors, x: number, alpha: number) {
  const t = SOUND_LEGEND_TEXT[lang], s = safeInsets(format), { u, size } = legendUnit(w, h, format), X = Math.round(w * x);
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = '#ffffff'; g.fillRect(X - Math.max(1, u * 0.15), 0, Math.max(2, u * 0.3), h);
  g.font = `700 ${size * 1.1}px ${c.ui}`; g.textBaseline = 'top';
  const y = s.top * h + size * 3.2, pad = size * 0.5;
  const tag = (text: string, right: boolean) => {
    const tw = g.measureText(text).width, bx = right ? X + size : X - size - tw - 2 * pad;
    if (bx < 0 || bx + tw + 2 * pad > w) return;
    g.fillStyle = c.panel; g.globalAlpha = 0.9 * alpha; g.fillRect(bx, y, tw + 2 * pad, size * 1.6);
    g.globalAlpha = alpha; g.fillStyle = c.text; g.fillText(text, bx + pad, y + size * 0.25);
  };
  tag(t.ours, false); tag(t.officialDayTag, true);
  g.restore();
}
