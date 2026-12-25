// The split export's drawing: the raw frame over its part of the finished one, then the divider and the two
// labels ("DATA" / "MAP") at the top of each part, in the cards' type.
import { splitAt, type SplitLook } from '../core/split';
import type { CardColors } from './draw-cards';
import type { Lang } from '../core/types';

type G = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
const T = { ro: ['DATE', 'HARTA'], en: ['DATA', 'MAP'] };

export function drawSplitRaw(g: G, raw: OffscreenCanvas, w: number, h: number, look: SplitLook) {
  const { vertical, at, rawFirst } = splitAt(w, h, look);
  g.save(); g.globalAlpha = 1;
  if (vertical) { const [x0, x1] = rawFirst ? [0, at] : [at, w]; g.drawImage(raw, x0, 0, x1 - x0, h, x0, 0, x1 - x0, h); }
  else { const [y0, y1] = rawFirst ? [0, at] : [at, h]; g.drawImage(raw, 0, y0, w, y1 - y0, 0, y0, w, y1 - y0); }
  g.restore();
}

export function drawSplitChrome(g: G, w: number, h: number, look: SplitLook, c: CardColors, lang: Lang, names?: [string, string]) {
  const { vertical, at, rawFirst } = splitAt(w, h, look);
  const u = h / 1080;
  const d = Math.max(1, look.divider * u);
  g.save(); g.globalAlpha = 1;
  g.fillStyle = c.text;
  if (vertical) g.fillRect(at - d / 2, 0, d, h); else g.fillRect(0, at - d / 2, w, d);
  if (look.labels) {
    const pair = names ?? (T[lang] as [string, string]);
    const [a, b] = rawFirst ? pair : [pair[1], pair[0]];
    g.font = `600 ${Math.round(16 * u)}px ${c.mono}`; g.textBaseline = 'top';
    const tag = (text: string, x: number, y: number) => {
      const tw = g.measureText(text).width, pad = 8 * u;
      g.fillStyle = c.panel; g.fillRect(x, y, tw + 2 * pad, 16 * u + 2 * pad);
      g.fillStyle = c.text; g.fillText(text, x + pad, y + pad);
    };
    // Beside the cut, so they stay clear of the title and the cartouche in the corners.
    if (vertical) { const y = h * 0.5 - 20 * u; tag(a, at - d - g.measureText(a).width - 40 * u, y); tag(b, at + d + 24 * u, y); }
    else { const x = w * 0.5 - 30 * u; tag(a, x, at - d - 56 * u); tag(b, x, at + d + 24 * u); }
  }
  g.restore();
}
