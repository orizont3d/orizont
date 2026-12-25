import { describe, expect, it } from 'vitest';
import { clipToSpan, cutIntervals, sectionPlane, signedDistance, slabY, type P2 } from './section-plane';

const plane = sectionPlane([0, 0], [100, 0])!;

describe('section plane', () => {
  it('is null for a zero-length line, else has a unit direction and a left-hand normal', () => {
    expect(sectionPlane([1, 1], [1, 1])).toBeNull();
    expect(plane.dir).toEqual([1, 0]); expect(plane.normal).toEqual([-0, 1]); expect(plane.length).toBe(100);
    expect(signedDistance(plane, [50, 3])).toBe(3);
    expect(signedDistance(plane, [50, -2])).toBe(-2);
  });
  it('cuts a square footprint into one interval of its width', () => {
    const sq: P2[] = [[20, -5], [40, -5], [40, 5], [20, 5]];
    const iv = cutIntervals(plane, sq);
    expect(iv).toHaveLength(1); expect(iv[0][0]).toBeCloseTo(20, 9); expect(iv[0][1]).toBeCloseTo(40, 9);
  });
  it('cuts a U shaped (concave) footprint into two intervals, the gap left open', () => {
    const u: P2[] = [[0, -5], [30, -5], [30, 5], [20, 5], [20, -2], [10, -2], [10, 5], [0, 5]];
    const iv = cutIntervals(plane, u);
    expect(iv.map(([s, e]) => [Math.round(s), Math.round(e)])).toEqual([[0, 10], [20, 30]]);
  });
  it('a footprint off the line gives nothing; a vertex on the line is counted once', () => {
    expect(cutIntervals(plane, [[20, 3], [40, 3], [40, 8], [20, 8]])).toEqual([]);
    const diamond: P2[] = [[10, 0], [20, 6], [30, 0], [20, -6]];
    const iv = cutIntervals(plane, diamond);
    expect(iv).toHaveLength(1); expect(iv[0][0]).toBeCloseTo(10, 9); expect(iv[0][1]).toBeCloseTo(30, 9);
  });
  it('clips to the plane span', () => {
    expect(clipToSpan(plane, [[-10, 5], [95, 120], [150, 160]])).toEqual([[0, 5], [95, 100]]);
  });
  it('the slab eases from the street down to the metro and stays within them', () => {
    expect(slabY(0, 0, -12)).toBe(0); expect(slabY(1, 0, -12)).toBe(-12);
    expect(slabY(0.5, 0, -12)).toBeCloseTo(-6, 9);
    expect(slabY(2, 0, -12)).toBe(-12); expect(slabY(-1, 0, -12)).toBe(0);
  });
});
