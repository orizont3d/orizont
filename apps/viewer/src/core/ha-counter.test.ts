// The counter counts the hero's hectares, then the city's, and ends on the manifest's total.
import { describe, expect, it } from 'vitest';
import { counterAt, reachedShare } from './ha-counter';

const stats = { hero_ha: 2.93, parking_ha: 86 };
const S = (hero: number, city: number, square = 0) => ({ asphalt: 1 - hero, hero, city, square });

describe('the hectares counter', () => {
  it('says nothing on today', () => { expect(counterAt(S(0, 0), 0, stats, 'en').alpha).toBe(0); });
  it('counts the hero up to its exact hectares', () => {
    const half = counterAt(S(0.5, 0), 0, stats, 'en');
    expect(half.lines[0]).toBe('1.5 ha');
    expect(counterAt(S(1, 0), 0, stats, 'en').lines[0]).toBe('2.93 ha');
    expect(counterAt(S(1, 0), 0, stats, 'ro').lines[0]).toBe('2,93 ha');
  });
  it('counts the city from the hero up to the total, never below the hero', () => {
    expect(counterAt(S(1, 0.01), 0, stats, 'en').lines[0]).toBe('2.9 ha');
    expect(counterAt(S(1, 0.5), 0.5, stats, 'en').lines[0]).toBe('43.0 ha');
    expect(counterAt(S(1, 1), 1, stats, 'en').lines[0]).toBe('86 ha');
  });
  it('fades as the square comes in', () => { expect(counterAt(S(1, 1, 1), 1, stats, 'en').alpha).toBe(0); });
  it('reaches the car parks in order of distance, all of them at the end', () => {
    const d = [100, 1000, 5000], ha = [1, 2, 3];
    expect(reachedShare(d, ha, 5000, 0)).toBe(0);
    expect(reachedShare(d, ha, 5000, 0.1)).toBeCloseTo(1 / 6);
    expect(reachedShare(d, ha, 5000, 1)).toBe(1);
  });
  it('stays silent without the numbers', () => { expect(counterAt(S(1, 1), 1, {}, 'en').alpha).toBe(0); });
});
