// The challenge's numbers and the key capsule drawn into a drive clip's frame (Canvas 2D). The stopwatch and the km
// are the real ones (core/race-clip.ts); the capsule lights the keys really held at that moment.
import type { Format } from '../core/series-cards';
import { safeInsets } from '../core/series-cards';
import type { Input } from '../core/drive';
import type { Lang } from '../core/types';
import type { CardColors } from './draw-cards';
import { formatTimer } from '../core/race-clip';

type G = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Which capsule keys are lit for the held input (W / S throttle, A / D steer, Space the brake). */
export function litKeys(i: Input | null): Set<string> {
  const on = new Set<string>();
  if (!i) return on;
  if (i.throttle > 0.2) on.add('W');
  if (i.throttle < -0.2) on.add('S');
  if (i.steer < -0.2) on.add('A');
  if (i.steer > 0.2) on.add('D');
  if (i.brake) on.add('Space');
  return on;
}

export interface RaceHud { timer: number; km: number; keys: Input | null; finished: boolean; to: string }

export function drawRaceHud(g: G, w: number, h: number, format: Format, hud: RaceHud, lang: Lang, c: CardColors) {
  const k = format === '4x5' ? 0.78 : format === '1x1' ? 0.7 : format === '9x16' ? 0.52 : 1;
  const u = (h / 100) * k;
  const s = safeInsets(format);
  g.save();
  g.textBaseline = 'alphabetic';
  // The stopwatch, top right: big, tabular; the km and the destination under it.
  const big = 6.2 * u, small = 2.0 * u, pad = 1.2 * u;
  g.font = `600 ${big}px ${c.mono}`;
  const time = formatTimer(hud.timer);
  const line2 = `${hud.km.toFixed(2).replace('.', lang === 'ro' ? ',' : '.')} km · ${hud.to}`;
  const tw = g.measureText(time).width;
  g.font = `500 ${small}px ${c.mono}`;
  const bw = Math.max(tw, g.measureText(line2).width) + 2 * pad;
  const bh = big + small + 3 * pad;
  const x = w * (1 - s.right) - bw, y = h * s.top;
  g.globalAlpha = 0.85; g.fillStyle = c.panel;
  g.beginPath(); g.roundRect(x, y, bw, bh, 1.2 * u); g.fill();
  g.globalAlpha = 1; g.fillStyle = c.text;
  g.font = `600 ${big}px ${c.mono}`; g.textAlign = 'right';
  g.fillText(time, x + bw - pad, y + pad + big * 0.9);
  g.font = `500 ${small}px ${c.mono}`; g.fillStyle = c.secondary;
  g.fillText(line2, x + bw - pad, y + 2 * pad + big + small * 0.8);
  // The key capsule, bottom centre: W A S D and Space, the held ones filled.
  const lit = litKeys(hud.keys);
  const keys = ['W', 'A', 'S', 'D', 'Space'];
  const kh = 4.2 * u, gap = 0.8 * u;
  g.font = `600 ${2.2 * u}px ${c.mono}`; g.textAlign = 'center';
  const widths = keys.map((key) => (key === 'Space' ? Math.max(kh * 2.4, g.measureText(key).width + 2 * pad) : kh));
  const total = widths.reduce((a, b) => a + b, 0) + gap * (keys.length - 1);
  let kx = (w - total) / 2;
  const ky = h * (1 - s.bottom) - kh;
  keys.forEach((key, i) => {
    const on = lit.has(key), kw = widths[i];
    g.globalAlpha = on ? 1 : 0.8;
    g.fillStyle = on ? c.text : c.panel;
    g.beginPath(); g.roundRect(kx, ky, kw, kh, 0.8 * u); g.fill();
    g.lineWidth = Math.max(1, 0.15 * u); g.strokeStyle = c.text; g.globalAlpha = on ? 1 : 0.5; g.stroke();
    g.globalAlpha = 1; g.fillStyle = on ? c.panel : c.text;
    g.fillText(key, kx + kw / 2, ky + kh * 0.66);
    kx += kw + gap;
  });
  g.restore();
}
