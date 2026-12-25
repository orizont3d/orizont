// The split 9:16 frame: the map band drawn from the 16:9 map frame, the series label above it, and under it the day's
// number, the hook word by word (the current word in the accent) and the source.
import type { Cards } from '../core/series-cards';
import type { CardColors } from './draw-cards';
import { dayLabel, stackLayout, subtitleAt, type StackLook } from '../core/stack916';

type G = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function drawStack(g: G, w: number, h: number, map: CanvasImageSource, cards: Cards, t: number, look: StackLook, c: CardColors, lang: 'ro' | 'en') {
  const l = stackLayout(w, h, look);
  const u = w / 100;
  g.fillStyle = c.panel; g.fillRect(0, 0, w, h);
  g.drawImage(map, l.map.x, l.map.y, l.map.w, l.map.h);
  g.textBaseline = 'alphabetic';
  // The series label and the place, above the map.
  g.fillStyle = c.accent; g.font = `600 ${3.4 * u}px ${c.mono}`;
  g.fillText(dayLabel(cards.title.day, lang).toUpperCase(), 5 * u, l.label.h * 0.45);
  g.fillStyle = c.text; g.font = `600 ${5.2 * u}px ${c.display ?? c.ui}`;
  g.fillText(cards.title.title, 5 * u, l.label.h * 0.85, w - 10 * u);
  // The day's number, big, at the top of the panel.
  let y = l.panel.y + 14 * u;
  if (cards.number) {
    g.fillStyle = c.text; g.font = `700 ${14 * u}px ${c.display ?? c.ui}`;
    g.fillText(cards.number.value, 5 * u, y, w - 10 * u);
    y += 6 * u;
    g.fillStyle = c.secondary; g.font = `${3.6 * u}px ${c.ui}`;
    g.fillText(cards.number.label, 5 * u, y, w - 10 * u);
    y += 12 * u;
  }
  // The hook, word by word: the words said so far wrap; the current one in the accent.
  const sub = subtitleAt(cards.hook, t, look);
  g.font = `600 ${6.4 * u}px ${c.ui}`;
  let x = 5 * u;
  const line = 8.2 * u;
  sub.words.forEach((word, i) => {
    const ww = g.measureText(`${word} `).width;
    if (x + ww > w - 5 * u) { x = 5 * u; y += line; }
    g.fillStyle = i === sub.current ? c.accent : c.text;
    g.fillText(word, x, y);
    x += ww;
  });
  // The source at the foot.
  if (cards.source) {
    g.fillStyle = c.secondary; g.font = `${2.4 * u}px ${c.mono}`;
    g.fillText(cards.source, 5 * u, h - 5 * u, w - 10 * u);
  }
}
