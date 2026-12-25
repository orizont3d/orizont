import { describe, expect, it } from 'vitest';
import { marchPattern } from './route';

describe('the marching dashes', () => {
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  it('keeps the period and shows one dash as it shifts', () => {
    for (const s of [0, 0.5, 2.4, 3, 3.5, 7.1]) {
      const p = marchPattern(s);
      expect(sum(p)).toBeCloseTo(3.6);
      const dashes = p.filter((_, i) => i % 2 === 0);
      expect(sum(dashes)).toBeCloseTo(1.2);
    }
  });
  it('splits a dash across the period end', () => {
    expect(marchPattern(3)).toEqual([0.6000000000000001, 2.4, 0.5999999999999999]);
    expect(marchPattern(0)).toEqual([0, 0, 1.2, 2.4]);
  });
});
