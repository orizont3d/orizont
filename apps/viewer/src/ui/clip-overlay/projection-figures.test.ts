import { describe, expect, it } from 'vitest';
import { figureAlpha, numberOf, squareSides } from './projection-figures';

describe('Story 22 figure cards', () => {
  it('draws the two squares with their AREAS in proportion (a comparison of areas, not of lengths)', () => {
    const [a, b] = squareSides(174.876, 372.794, 200);
    expect(b).toBe(200);
    expect((b * b) / (a * a)).toBeCloseTo(372.794 / 174.876, 9);
  });
  it('reads its numbers from the manifest only, and draws nothing for a missing key', () => {
    const m = { 'urban-expansion': { stats: { cluj_area_km2: 174.876 } } } as never;
    expect(numberOf(m, 'urban-expansion.cluj_area_km2')).toBe(174.876);
    expect(numberOf(m, 'urban-expansion.nope')).toBeNull();
    expect(numberOf(null, 'stereo70.convergence_deg')).toBeNull();
  });
  it('fades in from `at` and out before the step ends, the same second the same opacity', () => {
    expect(figureAlpha(0, 10, 2)).toBe(0);
    expect(figureAlpha(5, 10, 2)).toBe(1);
    expect(figureAlpha(9.9, 10, 2)).toBe(0);
    expect(figureAlpha(2.2, 10, 2)).toBe(figureAlpha(2.2, 10, 2));
  });
});
