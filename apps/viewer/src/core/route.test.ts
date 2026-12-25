// The route ribbon's geometry: distances, the share done, the landing approach.
import { describe, expect, it } from 'vitest';
import { approachRoute, cumulative, metres, progressAt, progressAtIndex, sliceRoute } from './route';

describe('route', () => {
  const route: [number, number][] = [[23.5, 46.7], [23.6, 46.7], [23.6, 46.8]];
  const cum = cumulative(route);
  it('measures along the line', () => {
    expect(metres([0, 0], [0, 1])).toBeCloseTo(111195, -2);
    expect(cum[0]).toBe(0); expect(cum[2]).toBeGreaterThan(cum[1]);
  });
  it('finds the share done at the nearest point, clamped to the ends', () => {
    expect(progressAt(route, cum, [23.5, 46.7])).toBe(0);
    expect(progressAt(route, cum, [23.6, 46.8])).toBe(1);
    expect(progressAt(route, cum, [23.6, 46.7])).toBeCloseTo(cum[1] / cum[2], 3);
    expect(progressAt(route, cum, [23.55, 46.701])).toBeCloseTo((cum[1] / 2) / cum[2], 2); // beside the first leg
    expect(progressAt(route, cum, [23.4, 46.7])).toBe(0); // before the start
    expect(progressAt([[0, 0]], [0], [0, 0])).toBe(0);
  });
  it('turns a fractional vertex index into the share done', () => {
    expect(progressAtIndex(cum, 0)).toBe(0); expect(progressAtIndex(cum, 2)).toBe(1);
    expect(progressAtIndex(cum, 0.5)).toBeCloseTo((cum[1] / 2) / cum[2], 6);
    expect(progressAtIndex(cum, 9)).toBe(1);
  });
  it('builds the approach out on the runway\'s line, then the runway', () => {
    const a: [number, number] = [23.67112, 46.7845], b: [number, number] = [23.69635, 46.79024];
    const r = approachRoute(a, b, 8000);
    expect(r).toHaveLength(3); expect(r[1]).toEqual(a); expect(r[2]).toEqual(b);
    expect(metres(r[0], a)).toBeCloseTo(8000, -2);
    // On the line: the outer point, the threshold and the far end are aligned (west-south-west of the threshold).
    expect(r[0][0]).toBeLessThan(a[0]); expect(r[0][1]).toBeLessThan(a[1]);
  });
  it('cuts the route at the share done', () => {
    expect(sliceRoute(route, cum, 0)).toEqual([route[0], route[0]]);
    expect(sliceRoute(route, cum, 1)).toEqual(route);
    const half = sliceRoute(route, cum, (cum[1] / 2) / cum[2]);
    expect(half).toHaveLength(2);
    expect(half[1][0]).toBeCloseTo(23.55, 6); expect(half[1][1]).toBeCloseTo(46.7, 6);
    const past = sliceRoute(route, cum, (cum[1] + (cum[2] - cum[1]) / 2) / cum[2]);
    expect(past).toHaveLength(3); expect(past[1]).toEqual(route[1]); expect(past[2][1]).toBeCloseTo(46.75, 6);
    expect(sliceRoute([[0, 0]], [0], 0.5)).toEqual([[0, 0], [0, 0]]);
  });
});
