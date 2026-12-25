// The clip's cover drawn over its frame: one card in the clip's own style (the step card's glass, its border and
// radius, the eyebrow in the mono face and the accent, the line in the titles' face), inside the format's safe area,
// at the top of the frame so the map's moment keeps its centre; the source line at the foot as the clip draws it.
// Loaded by the Play preview in a cover still only.
import { safeInsets, type Format } from '../core/series-cards';
import { blurUnder, type CardColors } from './draw-cards';
import { minPx, unitOf, wrapText } from './clip-layout';
import { BISTRO_CAPS, basilSize, drawBasil } from './clip-overlay/bistro';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Measure = (text: string, font: string) => number;

export interface CoverLayout {
  card: { x: number; y: number; w: number; h: number; r: number; pad: number };
  eyebrow: { text: string; font: string; y: number; size: number };
  lines: { text: string; y: number }[];
  lineFont: string;
  lineSize: number;
  /** An optional subtitle under the line, smaller, in the secondary ink */
  dek?: { lines: { text: string; y: number }[]; font: string; size: number };
  /** The basil leaf in the card's top right corner, the text kept clear of it. */
  ornament?: { x: number; y: number; size: number; ink: string };
  /** The title set on the table's white space, no card: centered, a double rule above and below, the leaf between. */
  menu?: boolean;
}

/** Where the cover's card and its text stand in a w x h frame of `format`: the card inside the safe area at its top
 *  left (the full safe width in the phone formats), the line as large as the clip's title (larger on a tall phone
 *  frame), wrapped, never under the clip's least text size. Pure, with the width measure given. */
export function coverLayout(w: number, h: number, format: Format, eyebrow: string, line: string, measure: Measure, fonts: { ui: string; mono: string; display?: string; ornament?: { ink: string } }, dek?: string | null): CoverLayout {
  const s = safeInsets(format), u = unitOf(h, format);
  const L = s.left * w, R = w - s.right * w, T = s.top * h;
  const tall = format === '9x16';
  const least = minPx(w, h);
  const eyebrowSize = Math.max(least, (tall ? 2.1 : 1.7) * u), lineSize = Math.max(least, (tall ? 7.2 : 4.8) * u);
  const pad = 2.2 * u;
  // 16:9: the card over the left half, the moment on the right; the phone and square formats: the safe width.
  const maxW = format === '16x9' ? Math.min(R - L, 0.5 * w) : R - L;
  // The ornament's room at the card's right (the text wraps clear of it)
  const menu = !!fonts.ornament, orn = fonts.ornament ? basilSize(w, h) : 0, ornRoom = orn && !menu ? orn + 0.6 * 2.2 * u : 0;
  const ef = menu ? `600 ${eyebrowSize * 1.25}px ${BISTRO_CAPS}` : `600 ${eyebrowSize}px ${fonts.mono}`, lf = `600 ${lineSize}px ${fonts.display ?? fonts.ui}`;
  let wrapped = wrapText(line, lf, maxW - 2 * pad - ornRoom, measure);
  // Lines of about the same length, the narrowest width that keeps their number (no word left alone on the last
  // one)
  if (wrapped.length > 1) {
    let lo = (maxW - 2 * pad - ornRoom) * 0.3, hi = maxW - 2 * pad - ornRoom;
    for (let i = 0; i < 16; i++) { const mid = (lo + hi) / 2; if (wrapText(line, lf, mid, measure).length > wrapped.length) lo = mid; else hi = mid; }
    wrapped = wrapText(line, lf, hi, measure);
  }
  const lh = lineSize * 1.15;
  const dekSize = Math.max(least, lineSize * 0.5), df = `500 ${dekSize}px ${fonts.ui}`, dlh = dekSize * 1.3;
  const dekLines = dek ? wrapText(dek, df, Math.max(...wrapped.map((l) => measure(l, lf)), (maxW - 2 * pad) * 0.6), measure) : [];
  const textW = Math.max(measure(eyebrow, ef), ...wrapped.map((l) => measure(l, lf)), ...dekLines.map((l) => measure(l, df)));
  const cw = menu ? maxW : Math.min(maxW, textW + 2 * pad + ornRoom);
  const dekH = dekLines.length ? 0.9 * u + dekLines.length * dlh : 0;
  // menu: the leaf on the top rule's line, then the eyebrow, the title, the dek
  const lead = menu ? orn + 1.4 * u : 0, x0 = menu && format === '16x9' ? (w - cw) / 2 : L;
  const ch = lead + pad + eyebrowSize * 1.3 + 1.2 * u + wrapped.length * lh + dekH + pad;
  const top = T + lead + pad + eyebrowSize * 1.3 + 1.2 * u, dekTop = top + wrapped.length * lh + 0.9 * u;
  return {
    ...(dekLines.length ? { dek: { lines: dekLines.map((text, i) => ({ text, y: dekTop + i * dlh + (dlh - dekSize) / 2 })), font: df, size: dekSize } } : {}),
    card: { x: x0, y: T, w: cw, h: ch, r: menu ? 0 : 0.9 * u, pad },
    ...(menu ? { menu: true } : {}),
    ...(fonts.ornament ? { ornament: menu ? { x: x0 + (cw - orn) / 2, y: T + pad * 0.5, size: orn, ink: fonts.ornament.ink } : { x: L + cw - pad - orn, y: T + pad * 0.8, size: orn, ink: fonts.ornament.ink } } : {}),
    eyebrow: { text: eyebrow, font: ef, y: T + lead + pad, size: eyebrowSize },
    lines: wrapped.map((text, i) => ({ text, y: top + i * lh + (lh - lineSize) / 2 })),
    lineFont: lf,
    lineSize,
  };
}

/** The cover's card on the frame (`blur`: the map under the glass blurred, as the export's cards). */
export function drawCover(g: Ctx, w: number, h: number, format: Format, eyebrow: string, line: string, c: CardColors, blur = true, dek?: string | null) {
  const measure: Measure = (t, f) => { g.font = f; return g.measureText(t).width; };
  const lay = coverLayout(w, h, format, eyebrow, line, measure, c, dek);
  const { x, y, w: cw, h: ch, r, pad } = lay.card;
  g.save();
  g.textBaseline = 'top';
  if (lay.menu) {
    // the title typeset on the table itself (no card): ink on the pale table, a double rule above and below, everything centered
    const cx = x + cw / 2, u = unitOf(h, format), rl = Math.max(1, u * 0.1);
    const rules = (yy: number) => { g.strokeStyle = '#2B3A42'; g.lineWidth = rl; g.beginPath(); g.moveTo(x, yy); g.lineTo(x + cw, yy); g.stroke(); g.strokeStyle = '#D9CDB6'; g.lineWidth = Math.max(0.5, rl / 2); g.beginPath(); g.moveTo(x, yy + 4 * rl); g.lineTo(x + cw, yy + 4 * rl); g.stroke(); };
    rules(y); rules(y + ch - 4 * rl);
    g.textAlign = 'center'; g.font = lay.eyebrow.font; g.fillStyle = c.accent; (g as { letterSpacing?: string }).letterSpacing = `${(lay.eyebrow.size * 0.2).toFixed(2)}px`;
    g.fillText(lay.eyebrow.text.toUpperCase(), cx, lay.eyebrow.y, cw - 2 * pad); (g as { letterSpacing?: string }).letterSpacing = '0px';
    g.font = lay.lineFont; g.fillStyle = '#2B3A42';
    for (const l of lay.lines) g.fillText(l.text, cx, l.y, cw - 2 * pad);
    if (lay.ornament) drawBasil(g, lay.ornament.x, lay.ornament.y, lay.ornament.size, lay.ornament.ink);
    if (lay.dek) { g.font = lay.dek.font; g.fillStyle = '#2B3A42'; for (const l of lay.dek.lines) g.fillText(l.text, cx, l.y, cw - 2 * pad); }
    g.restore();
    return;
  }
  if (blur) blurUnder(g, { x, y, w: cw, h: ch }, 1.5 * unitOf(h, format), r);
  g.fillStyle = c.panel; g.beginPath(); g.roundRect(x, y, cw, ch, r); g.fill();
  g.strokeStyle = c.border; g.lineWidth = Math.max(1, 0.1 * unitOf(h, format)); g.beginPath(); g.roundRect(x, y, cw, ch, r); g.stroke();
  g.font = lay.eyebrow.font; g.fillStyle = c.accent; g.fillText(lay.eyebrow.text, x + pad, lay.eyebrow.y, cw - 2 * pad);
  g.font = lay.lineFont; g.fillStyle = c.text;
  for (const l of lay.lines) g.fillText(l.text, x + pad, l.y, cw - 2 * pad);
  if (lay.ornament) drawBasil(g, lay.ornament.x, lay.ornament.y, lay.ornament.size, lay.ornament.ink);
  if (lay.dek) { g.font = lay.dek.font; g.fillStyle = c.secondary ?? c.text; for (const l of lay.dek.lines) g.fillText(l.text, x + pad, l.y, cw - 2 * pad); }
  g.restore();
}
