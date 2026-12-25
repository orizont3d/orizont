import { describe, expect, it } from 'vitest';
import { layoutRing, overlaps } from './start-ring-layout';

describe('the start ring\'s cards never cover each other', () => {
  const sizes: [string, number, number, number, boolean][] = [
    ['1920x1080', 1920, 1080, 0, false], ['1920x1080 with the panel', 1920, 1080, 360, false],
    ['1080x1350', 1080, 1350, 0, false], ['1440x900', 1440, 900, 0, false], ['2560x1440', 2560, 1440, 0, false],
    ['390x844', 390, 844, 0, true],
  ];
  for (const [name, W, H, left, narrow] of sizes) {
    it(name, () => {
      for (const turn of [0, 0.1, 0.3]) {
        const cards = layoutRing(1, turn, W, H, left, narrow);
        expect(cards).toHaveLength(30);
        expect(overlaps(cards), `${name} turn ${turn}`).toBeNull();
        const lowest = Math.max(...cards.map((c) => c.y + c.h / 2));
        expect(lowest).toBeLessThanOrEqual(H - 80 * (H / 1440) + 0.5);
      }
    });
  }
  it('keeps today\'s card the largest', () => {
    for (const [W, H] of [[1920, 1080], [1080, 1350], [2560, 1440]]) {
      const cards = layoutRing(1, 0, W, H, 0, false);
      const today = cards.find((c) => c.day === 1)!;
      expect(Math.max(...cards.map((c) => c.w)), `${W}x${H}`).toBe(today.w);
    }
  });
});

describe('the clip ending\'s ring', () => {
  it('has no two cards over each other and keeps above the text, in 16:9 and 9:16', () => {
    const end169 = layoutRing(1, 0, 2560, 1440, 0, false, { base: 1440 * 0.085, cy: 0.42, rx: 0.4, ry: 0.26, bottom: 0.74 });
    const end916 = layoutRing(1, 0, 1080, 1920, 0, false, { base: 1080 * 0.15, cy: 0.42, rx: 0.44, ry: 0.12, bottom: 0.62 });
    for (const [cards, H, bottom] of [[end169, 1440, 0.74], [end916, 1920, 0.62]] as const) {
      expect(overlaps(cards)).toBeNull();
      expect(Math.max(...cards.map((c) => c.y + c.h / 2))).toBeLessThanOrEqual(H * bottom + 0.5);
    }
  });
});
