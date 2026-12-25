import { describe, expect, it } from 'vitest';
import { decades, yearShare } from './year-scrub';

describe('the city year by year', () => {
  it('counts the buildings by decade, the empty decades in between, the unknown apart', () => {
    const d = decades([{ year: 1885 }, { year: 1889 }, { year: 1912 }, { year: null }, { year: 0 }, {}], 2026)!;
    expect(d.bins.map((b) => [b.decade, b.count])).toEqual([[1880, 2], [1890, 0], [1900, 0], [1910, 1]]);
    expect(d.unknown).toBe(3);
    expect(d.min).toBe(1885);
    expect(d.max).toBe(2026);
    expect(d.peak).toBe(2);
  });
  it('has nothing to show without a single real year (never a guessed one)', () => {
    expect(decades([{ year: null }, {}], 2026)).toBeNull();
    expect(decades([{ year: 2999 }], 2026)).toBeNull();
  });
  it('places a year on the slider', () => {
    expect(yearShare({ min: 1800, max: 2000 }, 1900)).toBe(0.5);
    expect(yearShare({ min: 1800, max: 2000 }, 1700)).toBe(0);
  });
});
