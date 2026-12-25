import { describe, expect, it } from 'vitest';
import { idAt, yearIndexAt } from './tree-order';


describe('the trees in the order they were mapped', () => {
  it('reaches nothing at 0, every tree at the end, half the trees at the middle', () => {
    const ids = [10, 20, 30, 40, 50];
    expect(idAt(0, ids)).toBeLessThan(10);
    expect(idAt(0.5, ids)).toBe(30);
    expect(idAt(1, ids)).toBe(Infinity);
  });
  it('the chart\'s cursor reaches a year when its share of the trees is lit', () => {
    const values = [0, 38, 57, 1286, 1386, 3636, 5541];
    expect(yearIndexAt(0, values)).toBe(0);
    expect(yearIndexAt(0.2, values)).toBe(3);
    expect(yearIndexAt(0.5, values)).toBe(5);
    expect(yearIndexAt(1, values)).toBe(6);
  });
});
