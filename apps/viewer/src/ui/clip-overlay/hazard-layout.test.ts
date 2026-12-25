// The clip's elements never overlap each other. The hazard looks' own boxes (the region step's timeline, the
// legends, the events' cards) are placed by hazard-layout.ts against the boxes already in the frame; here the
// rule is checked as geometry on 16:9, 4:5 and 9:16, with the chart card where each format has it.
import { describe, expect, it } from 'vitest';
import { safeInsets, type Format } from '../../core/series-cards';
import { barBox, boxesHit, freePlace, type Box } from './hazard-layout';

const FRAMES: [Format, number, number][] = [['16x9', 1920, 1080], ['4x5', 1080, 1350], ['9x16', 1080, 1920]];
/** Chart cards as the story's formats have them: at the left foot (16:9), across the width at the foot or at the top. */
const cardsOf = (w: number, _h: number, b: Box): Box[] => [
  { x: b.x, y: b.y + b.h * 0.45, w: w * 0.36, h: b.h * 0.55 },
  { x: b.x, y: b.y + b.h * 0.55, w: b.w, h: b.h * 0.45 },
  { x: b.x, y: b.y, w: b.w, h: b.h * 0.4 },
  { x: b.x + b.w * 0.6, y: b.y + b.h * 0.5, w: b.w * 0.4, h: b.h * 0.5 },
];

describe('the hazard looks never overlap the clip\'s other boxes', () => {
  for (const [format, w, h] of FRAMES) {
    const s = safeInsets(format), u = h / 100, foot = h - s.bottom * h - 6 * u;
    const bounds: Box = { x: s.left * w, y: s.top * h, w: w - (s.left + s.right) * w, h: foot - s.top * h };
    for (const [n, card] of cardsOf(w, h, bounds).entries()) {
      it(`${format}, chart card ${n}: the timeline, a legend and three event cards are clear of the card and of each other, inside the band`, () => {
        const taken: Box[] = [card];
        const bar = barBox(bounds, 6 * u, 0.3 * w, taken, 1.2 * u);
        if (bar) { expect(boxesHit(bar, card)).toBe(false); expect(bar.w).toBeGreaterThanOrEqual(0.3 * w); expect(bar.y + bar.h).toBeLessThanOrEqual(foot + 0.5); expect(bar.x).toBeGreaterThanOrEqual(bounds.x - 0.5); expect(bar.x + bar.w).toBeLessThanOrEqual(bounds.x + bounds.w + 0.5); taken.push(bar); }
        const legend = freePlace([{ x: bounds.x + bounds.w - 30 * u, y: foot - 12 * u, w: 30 * u, h: 12 * u }], bounds, taken, 0.8 * u);
        if (legend) { for (const t of taken) expect(boxesHit(legend, t)).toBe(false); taken.push(legend); }
        for (const [px, py] of [[0.52, 0.5], [0.55, 0.52], [0.5, 0.56]]) {
          const bw = 22 * u, bh = 7 * u, x = px * w, y = py * h;
          const box = freePlace([{ x, y: y - bh / 2, w: bw, h: bh }, { x: x - bw, y: y - bh / 2, w: bw, h: bh }, { x: x - bw / 2, y, w: bw, h: bh }, { x: x - bw / 2, y: y - bh, w: bw, h: bh }], bounds, taken, 0.6 * u);
          if (!box) continue;
          for (const t of taken) expect(boxesHit(box, t)).toBe(false);
          expect(box.y + box.h).toBeLessThanOrEqual(foot + 0.5);
          taken.push(box);
        }
      });
    }
    it(`${format}: beside a card at the foot the bar shrinks; under a full-width card at the top it keeps the width; with no room it is not drawn`, () => {
      const [left, , top] = cardsOf(w, h, bounds);
      const beside = barBox(bounds, 6 * u, 0.3 * w, [left], 1.2 * u)!;
      expect(beside.x).toBeGreaterThanOrEqual(left.x + left.w + 1.2 * u - 0.5);
      expect(barBox(bounds, 6 * u, 0.3 * w, [top], 1.2 * u)!.w).toBeCloseTo(bounds.w, 6);
      expect(barBox(bounds, 6 * u, 0.3 * w, [{ ...bounds }], 1.2 * u)).toBeNull();
      expect(freePlace([{ x: bounds.x, y: bounds.y, w: 10, h: 10 }], bounds, [{ ...bounds }], 1)).toBeNull();
    });
  }
});
