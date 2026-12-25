import { describe, expect, it } from 'vitest';
import { yearCursor } from './prepare-clip-end';

// The chart's cursor follows the map's own year, to a quarter of a year, in full when there is no year or the run has
// ended.
describe('the stock\'s cursor follows the epoch run\'s year', () => {
  const xs = [2008, 2009, 2010, 2011, 2012];
  it('is the year\'s index, quarter by quarter', () => {
    expect(yearCursor(2008, xs)).toBe(0);
    expect(yearCursor(2009.3, xs)).toBe(1.25);
    expect(yearCursor(2010, xs)).toBe(2);
  });
  it('is -1 (in full) with no year and when the run has reached the last year', () => {
    expect(yearCursor(undefined, xs)).toBe(-1);
    expect(yearCursor(2012, xs)).toBe(-1);
    expect(yearCursor(2030, xs)).toBe(-1);
    expect(yearCursor(2010, [])).toBe(-1);
  });
});
