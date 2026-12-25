// The hero figure reads its number from the manifest and fades in and out on the step's
// clock; a placeholder that cannot be filled draws nothing (null over wrong).
import { describe, expect, it } from 'vitest';
import { heroFigureAt } from './hero-figure';

const m = { utopia: { stats: { parking_ha: 86 } } } as never;
const fig = { value: '{utopia.parking_ha}', unit: { en: 'ha', ro: 'ha' }, label: { en: 'of car parks', ro: 'de parcări' }, at: 1 };
describe('the hero figure', () => {
  it('the number from the manifest, its unit and place, in full between its fades', () => {
    expect(heroFigureAt(fig, 3, 8, m, 'en')).toEqual({ value: '86', unit: 'ha', label: 'of car parks', alpha: 1 });
    expect(heroFigureAt(fig, 0.5, 8, m, 'en')).toBeNull();
    expect(heroFigureAt(fig, 7.9, 8, m, 'en')).toBeNull();
  });
  it('nothing without the number', () => {
    expect(heroFigureAt(fig, 3, 8, null, 'en')).toBeNull();
    expect(heroFigureAt(undefined, 3, 8, m, 'en')).toBeNull();
  });
});

// In 4:5 and 9:16 the figure (top right) stood over the neighbours' tall card.
// Now it steps under the card when they would meet, keeps its side, and stays above the source row; with no card (or
// a card elsewhere, 16:9's on the left) it keeps its corner.
import { heroBox, heroSizes, HERO_GAP } from './hero-figure';
import { cardArea, sourceRow, TALL_FOOT, TALL_LINE_ROOM, type Rect } from './clip-layout';
import type { Format } from '../core/series-cards';
const meets = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
describe('the hero figure keeps clear of the step card', () => {
  const F: [Format, number, number][] = [['4x5', 1080, 1350], ['9x16', 1080, 1920], ['16x9', 1920, 1080], ['4x5', 864, 1080], ['9x16', 608, 1080]];
  for (const [fmt, w, h] of F) {
    it(`${fmt} ${w}x${h}: under the tallest card, never on it, above the source row`, () => {
      const area = cardArea(w, h, fmt);
      const foot = Math.min(TALL_FOOT * h, sourceRow(w, h, fmt).above - TALL_LINE_ROOM * h);
      const card: Rect = area.top ? { x: area.x, y: area.y, w: area.w, h: foot - area.y } : { x: area.x, y: area.y, w: area.w, h: area.maxH };
      const { big } = heroSizes(w, h), nw = 5 * big, lw = 10 * big * 0.4;
      for (const right of [true, false]) {
        const b = heroBox(w, h, fmt, nw, lw, right, card), alone = heroBox(w, h, fmt, nw, lw, right);
        expect(meets(b, card), `${right ? 'right' : 'left'}`).toBe(false);
        expect(b.y + b.h).toBeLessThanOrEqual(sourceRow(w, h, fmt).above);
        if (!meets(alone, card)) expect(b).toEqual(alone);
        // the top formats: under the card, on its side
        else if (area.top) { expect(b.x).toBe(alone.x); expect(b.y).toBeCloseTo(card.y + card.h + HERO_GAP * h, 6); }
      }
    });
  }
});

import { heroInk } from './hero-figure';
describe("the hero figure's ink follows the map", () => {
  it('white on a dark map, near-black on a light one, white when the background is unknown', () => {
    expect(heroInk('#0b1220').fill).toBe('#ffffff');
    expect(heroInk('#f2efe9').fill).toBe('#14181c');
    expect(heroInk(undefined).fill).toBe('#ffffff'); expect(heroInk('#000').fill).toBe('#ffffff'); expect(heroInk('#fff').fill).toBe('#14181c');
  });
});
