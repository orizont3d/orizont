import { prepareClipEnd } from './prepare-clip-end';
import { type Story } from '../../core/stories';
import { type Ctx } from './step-at-time';
import { safeInsets, type Format } from '../../core/series-cards';
import { type Lang } from '../../core/types';
import { type CardColors } from '../draw-cards';
import { rampOf } from '../../../../../modules/crestere';
import { shortRoom } from '../clip-short';

export type ClipEnd = Awaited<ReturnType<typeof prepareClipEnd>>;

/** How visible the epochs' bar is at `t` (0..1): on the steps with `epochBar`, faded over 0.4 s at the changes. */
export function epochBarAt(clip: Story, t: number): number {
  let start = 0;
  for (let i = 0; i < clip.steps.length; i++) {
    const d = clip.steps[i].duration, on = !!clip.steps[i].epochBar, was = i > 0 && !!clip.steps[i - 1].epochBar;
    if (t < start + d || i === clip.steps.length - 1) {
      if (!on) return was ? Math.max(0, 1 - (t - start) / 0.4) : 0;
      return was ? 1 : Math.min(1, (t - start) / 0.4);
    }
    start += d;
  }
  return 0;
}
const BAR_TEXT = { ro: { title: 'Prima construire', before: 'înainte de 1975', after: '2020' }, en: { title: 'First built-up', before: 'before 1975', after: '2020' } };
/** The ten epochs as one bar (the growth module's ramp, before 1975 to 2020), its ends named and 2000 marked, at the
 *  right of the frame above the short lines, inside the safe area; sized on the frame's short side so 9:16 reads it. */
export function drawEpochBar(g: Ctx, w: number, h: number, format: Format, lang: Lang, c: CardColors, alpha: number, rows: number, name?: string) {
  if (name === 'classes') return drawClassBar(g, w, h, format, lang, c, alpha, rows);
  const ramp = rampOf(name).dark, s = safeInsets(format), u = Math.min(w, h) / 1080;
  const fs = Math.round(22 * u), pad = 14 * u, sw = 34 * u, bh = 16 * u, bw = sw * ramp.length;
  const boxW = bw + 2 * pad, boxH = pad + fs * 1.3 + 6 * u + bh + 6 * u + fs * 1.3 + pad;
  const x = w * (1 - s.right) - boxW, y = shortRoom(w, h, format, rows).bottom - boxH;
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = c.panel; g.beginPath(); g.roundRect(x, y, boxW, boxH, 10 * u); g.fill();
  g.textBaseline = 'top'; g.font = `600 ${fs}px ${c.mono}`; g.fillStyle = c.secondary;
  g.fillText(BAR_TEXT[lang].title.toUpperCase(), x + pad, y + pad, bw);
  const by = y + pad + fs * 1.3 + 6 * u;
  ramp.forEach((col, i) => { g.fillStyle = col; g.fillRect(x + pad + i * sw, by, sw, bh); });
  // 2000: the boundary between the cold and the red.
  g.fillStyle = c.text; g.fillRect(x + pad + 6 * sw - u, by - 4 * u, 2 * u, bh + 8 * u);
  g.font = `500 ${fs}px ${c.ui}`; g.fillStyle = c.text;
  const ly = by + bh + 6 * u;
  g.textAlign = 'left'; g.fillText(BAR_TEXT[lang].before, x + pad, ly);
  g.textAlign = 'center'; g.fillText('2000', x + pad + 6 * sw, ly);
  g.textAlign = 'right'; g.fillText(BAR_TEXT[lang].after, x + pad + bw, ly);
  g.restore();
}

const CLASS_TEXT = { ro: ['înainte de 1975', '1975-2000', 'după 2000'], en: ['before 1975', '1975-2000', 'after 2000'] };
/** The three classes as three swatches with their names, the same place as the bar. */
function drawClassBar(g: Ctx, w: number, h: number, format: Format, lang: Lang, c: CardColors, alpha: number, rows: number) {
  const cols = rampOf('classes').dark, picks = [cols[0], cols[1], cols[6]], s = safeInsets(format), u = Math.min(w, h) / 1080;
  const fs = Math.round(22 * u), pad = 14 * u, sw = 26 * u, rowH = fs * 1.5;
  g.save(); g.font = `500 ${fs}px ${c.ui}`;
  const tw = Math.max(...CLASS_TEXT[lang].map((t) => g.measureText(t).width), g.measureText(BAR_TEXT[lang].title.toUpperCase()).width);
  const boxW = pad * 2 + sw + 10 * u + tw, boxH = pad * 2 + fs * 1.3 + 6 * u + rowH * 3;
  const x = w * (1 - s.right) - boxW, y = shortRoom(w, h, format, rows).bottom - boxH;
  g.globalAlpha = alpha;
  g.fillStyle = c.panel; g.beginPath(); g.roundRect(x, y, boxW, boxH, 10 * u); g.fill();
  g.textBaseline = 'top'; g.font = `600 ${fs}px ${c.mono}`; g.fillStyle = c.secondary;
  g.fillText(BAR_TEXT[lang].title.toUpperCase(), x + pad, y + pad);
  g.font = `500 ${fs}px ${c.ui}`;
  picks.forEach((col, i) => {
    const ry = y + pad + fs * 1.3 + 6 * u + i * rowH;
    g.fillStyle = col; g.fillRect(x + pad, ry + (rowH - sw * 0.7) / 2, sw, sw * 0.7);
    g.strokeStyle = '#e6edf3'; g.globalAlpha = alpha * 0.6; g.lineWidth = Math.max(1, u); g.strokeRect(x + pad, ry + (rowH - sw * 0.7) / 2, sw, sw * 0.7); g.globalAlpha = alpha;
    g.fillStyle = c.text; g.fillText(CLASS_TEXT[lang][i], x + pad + sw + 10 * u, ry + (rowH - fs) / 2);
  });
  g.restore();
}
