// Rates need a known positive population; small units are flagged and left out of the ends; counts add up or say so.
import { describe, expect, it } from 'vitest';
import { crossCheck, ranking, rate, unitRates, type UnitCount } from './per-capita';

const units: UnitCount[] = [
  { id: 'a', name: 'A', count: 30, population: 10000 },
  { id: 'b', name: 'B', count: 5, population: 100 },     // 50 per 1,000, but 100 residents: unstable
  { id: 'c', name: 'C', count: 12, population: 2000 },
  { id: 'd', name: 'D', count: 7, population: null },    // no population: no rate
  { id: 'e', name: 'E', count: null, population: 3000 }, // no count: no rate
];

describe('rates per 1,000', () => {
  it('count over population, null when either is missing or the population is not positive', () => {
    expect(rate(30, 10000)).toBe(3);
    expect(rate(0, 1000)).toBe(0);            // a real zero stays zero
    expect(rate(5, 0)).toBeNull(); expect(rate(5, null)).toBeNull(); expect(rate(null, 5)).toBeNull(); expect(rate(NaN, 5)).toBeNull();
    expect(rate(3, 1000, 100000)).toBe(300);
  });
  it('flags the unstable small units and keeps them out of the ranking, listed after it', () => {
    const r = unitRates(units);
    expect(r.find((x) => x.id === 'b')!.unstable).toBe(true);
    const { ranked, unranked } = ranking(r);
    expect(ranked.map((x) => x.id)).toEqual(['c', 'a']);
    expect(unranked.map((x) => x.id).sort()).toEqual(['b', 'd', 'e']);
  });
  it('cross-check: the units add up to the total, or the difference is stated', () => {
    expect(crossCheck(units, 54)).toMatchObject({ ok: true, sum: 54, missing: 1, difference: 0 });
    expect(crossCheck(units, 60)).toMatchObject({ ok: false, difference: -6 });
    expect(crossCheck(units, 56, 0.05).ok).toBe(true);
  });
});
