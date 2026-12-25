// The reveal by year: the rise of a building, the counter's pace, the run's length.
import { describe, expect, it } from 'vitest';
import { revealSeconds, riseFactor, yearAfter } from './reveal';

describe('reveal by year', () => {
  it('a building is absent before its year, rises over `rise` years, then stands whole; no year = always whole', () => {
    expect(riseFactor(1950, 1949, 3)).toBe(0);
    expect(riseFactor(1950, 1951.5, 3)).toBeCloseTo(0.5);
    expect(riseFactor(1950, 1960, 3)).toBe(1);
    expect(riseFactor(1950, 1950, 0)).toBe(1); expect(riseFactor(1950, 1949.9, 0)).toBe(0);
    expect(riseFactor(NaN, 1900, 3)).toBe(1);
  });
  it('the counter runs at its pace from the first year to the last and holds there', () => {
    expect(yearAfter(1850, 2026, 8, 0)).toBe(1850);
    expect(yearAfter(1850, 2026, 8, 10)).toBe(1930);
    expect(yearAfter(1850, 2026, 8, 100)).toBe(2026);
    expect(yearAfter(2026, 1850, 8, 5)).toBe(1850); // a backwards range collapses to its end
    expect(revealSeconds(1850, 2026, 8, 1.5)).toBeCloseTo(23.5);
    expect(revealSeconds(2000, 2000, 8, 1.5)).toBe(1.5);
  });
});
