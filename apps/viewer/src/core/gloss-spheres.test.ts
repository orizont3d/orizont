import { describe, expect, it } from 'vitest';
import { pillText, thinPoints } from './gloss-spheres';

describe('the event poster look', () => {
  it('writes the pill with the day of the thirty, or the tour name alone', () => {
    expect(pillText(1, 'Points', 'en')).toBe('Day 1/30 · Points');
    expect(pillText(12, 'Puncte', 'ro')).toBe('Ziua 12/30 · Puncte');
    expect(pillText(0, 'Tour', 'en')).toBe('Tour');
  });

  it('keeps each point once and spreads a cap evenly through the list', () => {
    const pts = Array.from({ length: 1000 }, (_, i) => [i, 0] as [number, number]);
    const thin = thinPoints([...pts, [0, 0]], 100);
    expect(thin).toHaveLength(100);
    expect(thin[99][0]).toBeGreaterThan(900);
    expect(thinPoints([[1, 1], [1, 1], [2, 2]], 10)).toEqual([[1, 1], [2, 2]]);
  });
});
