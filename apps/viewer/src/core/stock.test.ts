import { describe, expect, it } from 'vitest';
import { jumpsOf, stockCursor } from './stock';

// Cluj's trees on 1 January (the shape of trees.mapped_by_year): +1,229 in 2017, a small drop in 2018, +2,250 in 2023.
const values = [0, 40, 60, 1289, 1270, 1500, 2100, 2600, 4850, 5541];

describe('a stock as a cumulative step line', () => {
  it('names the largest rise and the second, never the drop', () => {
    expect(jumpsOf(values)).toEqual([{ i: 8, rise: 2250 }, { i: 3, rise: 1229 }]);
    expect(jumpsOf([5, 4, 3])).toEqual([]);
    expect(jumpsOf([0, null, 10])).toEqual([]);
  });
  it('grows from the first year to the last with the share of the trees, monotonic', () => {
    expect(stockCursor(0, values)).toBe(0);
    expect(stockCursor(1, values)).toBe(values.length - 1);
    expect(stockCursor(4850 / 5541, values)).toBeCloseTo(8, 9);
    let prev = 0;
    for (let i = 0; i <= 200; i++) { const c = stockCursor(i / 200, values); expect(c).toBeGreaterThanOrEqual(prev); prev = c; }
    expect(stockCursor(0.5, [0])).toBe(0);
  });
});

import { placeNotes } from './stock';
describe('the step line\'s annotations', () => {
  it('keeps the largest and drops the one that would touch it', () => {
    const out = placeNotes([{ key: 8, x: 150, w: 70 }, { key: 9, x: 175, w: 70 }], 8, 292, 10);
    expect(out.map((p) => p.key)).toEqual([8]);
  });
  it('keeps both when a line height apart', () => {
    const out = placeNotes([{ key: 3, x: 80, w: 60 }, { key: 9, x: 200, w: 60 }], 8, 292, 10);
    expect(out.map((p) => p.key)).toEqual([3, 9]);
    expect(out[1].x0 - out[0].x1).toBeGreaterThanOrEqual(10);
  });
  it('stays inside the chart', () => {
    const [p] = placeNotes([{ key: 1, x: 290, w: 80 }], 8, 292, 10);
    expect(p.x1).toBeLessThanOrEqual(292);
    expect(p.x0).toBeGreaterThanOrEqual(8);
  });
});

import { growShare } from './stock';
describe('the bars\' growth', () => {
  it('starts at zero, eases out in tenths, and is -1 (whole) once done or when not asked', () => {
    expect(growShare(0, { seconds: 2 })).toBe(0);
    expect(growShare(0.2, { seconds: 2, delay: 0.2 })).toBe(0);
    expect(growShare(0.5, { seconds: 2 })).toBeGreaterThan(0.5);   // eased out
    expect(growShare(2, { seconds: 2 })).toBe(-1);
    expect(growShare(1, undefined)).toBe(-1);
  });
});
