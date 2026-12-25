// The trend text says the first and last known values and the change; a row with fewer than two says "no trend".
import { describe, expect, it } from 'vitest';
import { sparkPath, sparkText } from './unit-spark';

describe('a trend per table row', () => {
  it('text: first and last known values with the change', () => {
    expect(sparkText([5200, null, 6100], ['2011', '2016', '2021'], 'en')).toBe('2011: 5,200; 2021: 6,100 (+17%)');
    expect(sparkText([100, 80], ['2011', '2021'], 'ro')).toBe('2011: 100; 2021: 80 (-20%)');
  });
  it('no trend with fewer than two known values or no row at all (never a flat line)', () => {
    expect(sparkText([null, 3, null], ['a', 'b', 'c'], 'en')).toBe('no trend');
    expect(sparkText(undefined, [], 'ro')).toBe('fără evoluție');
    expect(sparkPath([null, 3], 60, 18)).toBe('');
  });
  it('no percentage when the first value is 0', () => {
    expect(sparkText([0, 5], ['a', 'b'], 'en')).toBe('a: 0; b: 5');
  });
  it('the path breaks at a missing value', () => {
    const d = sparkPath([1, 2, null, 3, 4], 60, 18);
    expect(d.match(/M/g)!.length).toBe(2);
  });
});
