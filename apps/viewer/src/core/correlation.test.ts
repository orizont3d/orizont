import { describe, expect, it } from 'vitest';
import { correlate, matrix, pairText } from './correlation';

const x = [1, 2, 3, 4, 5, 6];
describe('correlation matrix', () => {
  it('perfect lines give +1 and -1', () => {
    expect(correlate(x, x.map((v) => 2 * v + 1)).r).toBeCloseTo(1, 12);
    expect(correlate(x, x.map((v) => -v)).r).toBeCloseTo(-1, 12);
  });
  it('Spearman sees a monotone curve that Pearson does not call perfect', () => {
    const y = x.map((v) => v ** 4);
    expect(correlate(x, y, 'spearman').r).toBeCloseTo(1, 12);
    expect(correlate(x, y).r!).toBeLessThan(1);
  });
  it('pairs with a missing value are dropped and counted; too few pairs or no variation is null, not 0', () => {
    expect(correlate([1, 2, null, 4, 5, 6], [2, 4, 6, 8, null, 12])).toMatchObject({ n: 4, r: null });
    expect(correlate([1, 1, 1, 1, 1, 1], x).r).toBeNull();
    expect(correlate([1, 2], [2, 4]).n).toBe(2);
  });
  it('the matrix is square and symmetric', () => {
    const m = matrix([{ id: 'a', values: x }, { id: 'b', values: [3, 1, 4, 1, 5, 9] }]);
    expect(m.length).toBe(2);
    expect(m[0][1].r).toBe(m[1][0].r);
    expect(m[0][0].r).toBeCloseTo(1, 12);
  });
  it('words', () => {
    expect(pairText({ r: 0.616, n: 18 }, 'spearman', 'en')).toBe('r = 0.62 on 18 units (Spearman)');
    expect(pairText({ r: null, n: 3 }, 'pearson', 'ro')).toBe('nu se poate calcula (3 perechi)');
  });
});
