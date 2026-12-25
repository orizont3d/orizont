// The split composited on the frame. The scenario's render is already on `g`; today's is drawn over the "before"
// half, then the divider (a light line with a dark halo) and the two labels in the cards' small caps, each inside
// the safe area of its half, on a dark pill so they read over any map (contrast above 4.5:1).
import { halves, STATE_SPLIT, type StateSplit } from '../core/state-split';
import { safeInsets, type Format } from '../core/series-cards';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function drawStateSplit(g: Ctx, today: CanvasImageSource, w: number, h: number, format: Format, at: number, lang: 'en' | 'ro', look: StateSplit = STATE_SPLIT) {
  if (at <= 0.001) return;
  const hv = halves(w, h, format, at), b = hv.before;
  g.save();
  g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.clip();
  g.drawImage(today, 0, 0, w, h);
  g.restore();
  const px = Math.max(2, Math.round(Math.min(w, h) / 360));
  g.save();
  g.lineCap = 'butt';
  for (const [c, lw] of [['rgba(0,0,0,0.55)', px * 3], ['#f4efe6', px]] as const) {
    g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(hv.line[0][0], hv.line[0][1]); g.lineTo(hv.line[1][0], hv.line[1][1]); g.stroke();
  }
  const s = safeInsets(format), font = Math.round(Math.min(w, h) * 0.028);
  g.font = `600 ${font}px Inter, system-ui, sans-serif`; g.textBaseline = 'middle';
  const pill = (text: string, x: number, y: number, right: boolean) => {
    const tw = g.measureText(text).width, padX = font * 0.6, ph = font * 1.7, x0 = right ? x - tw - 2 * padX : x;
    g.fillStyle = 'rgba(12,16,24,0.78)'; g.beginPath(); g.roundRect(x0, y - ph / 2, tw + 2 * padX, ph, ph / 2); g.fill();
    g.fillStyle = '#ffffff'; g.fillText(text, x0 + padX, y);
  };
  const top = s.top * h + font * 1.2;
  if (hv.axis === 'x') {
    if (b.w > font * 6) pill(look.labels.before[lang].toUpperCase(), Math.max(s.left * w, 0) + font * 0.2, top, false);
    pill(look.labels.after[lang].toUpperCase(), w - s.right * w - font * 0.2, top, true);
  } else {
    if (b.h > font * 3) pill(look.labels.before[lang].toUpperCase(), s.left * w, top, false);
    pill(look.labels.after[lang].toUpperCase(), s.left * w, hv.after.y + font * 1.4, false);
  }
  g.restore();
}

/** The divider and each half's clock and count, over a frame whose two halves the traffic layers drew (each its own
 *  schematic map of the corridor). The divider stops at `stop` px (above the cue and the sources, x split); each
 *  half's pill sits by the divider, at the top of a wide frame (the legend and the clock keep the outer corners), at
 *  the divider's two sides in a tall one; the count large under its pill. */
export function drawSplitDivider(g: Ctx, w: number, h: number, _format: Format, at: number, labels: { before: string; after: string; beforeCount?: string; afterCount?: string }, alpha = 1, stop = h) {
  if (at <= 0.001 || alpha <= 0) return;
  const wide = w >= h, px = Math.max(2, Math.round(Math.min(w, h) / 360));
  const font = Math.max(18 * (Math.min(w, h) / 1080), Math.round(Math.min(w, h) * 0.024)), big = font * 1.05;
  g.save(); g.globalAlpha = alpha; g.lineCap = 'butt';
  const X = at * w, Y = at * h;
  for (const [c, lw] of [['rgba(0,0,0,0.55)', px * 3], ['#f4efe6', px]] as const) {
    g.strokeStyle = c; g.lineWidth = lw; g.beginPath();
    if (wide) { g.moveTo(X, 0); g.lineTo(X, stop); } else { g.moveTo(0, Y); g.lineTo(w, Y); }
    g.stroke();
  }
  g.textBaseline = 'middle';
  const pill = (text: string, x: number, y: number, right: boolean) => {
    g.font = `600 ${font}px Inter, system-ui, sans-serif`;
    const tw = g.measureText(text).width, padX = font * 0.6, ph = font * 1.7, x0 = right ? x - tw - 2 * padX : x;
    g.fillStyle = 'rgba(12,16,24,0.82)'; g.beginPath(); g.roundRect(x0, y - ph / 2, tw + 2 * padX, ph, ph / 2); g.fill();
    g.fillStyle = '#ffffff'; g.fillText(text, x0 + padX, y);
    return ph;
  };
  // Each half's clock and count centred in the half, under its outer corners' legend and clock: in a wide frame low
  // in the half, just above the cue; in a tall one by the divider, the count under the clock.
  const centred = (text: string, cx: number, y: number, weight: number, size: number) => {
    g.font = `${weight} ${size}px Inter, system-ui, sans-serif`; g.textAlign = 'center';
    if (weight >= 700) { g.lineWidth = Math.max(3, size / 8); g.strokeStyle = 'rgba(8,10,16,0.85)'; g.strokeText(text, cx, y); g.fillStyle = '#ffffff'; g.fillText(text, cx, y); }
    g.textAlign = 'left';
  };
  const pillAt = (text: string, cx: number, y: number) => { g.font = `600 ${font}px Inter, system-ui, sans-serif`; const tw = g.measureText(text).width; pill(text, cx - tw / 2 - font * 0.6, y, false); };
  if (wide) {
    const yP = stop - font * 4.2, yC = yP + font * 1.9, cl = X / 2, cr = X + (w - X) / 2;
    pillAt(labels.before, cl, yP); pillAt(labels.after, cr, yP);
    if (labels.beforeCount) centred(labels.beforeCount, cl, yC, 700, big);
    if (labels.afterCount) centred(labels.afterCount, cr, yC, 700, big);
  } else {
    const cx = w / 2;
    pillAt(labels.before, cx, Y - font * 3.4); if (labels.beforeCount) centred(labels.beforeCount, cx, Y - font * 1.5, 700, big);
    pillAt(labels.after, cx, Y + font * 1.6); if (labels.afterCount) centred(labels.afterCount, cx, Y + font * 3.5, 700, big);
  }
  g.restore();
}
