// The bloom kernel: symmetric, normalised, wider with a larger sigma.
import { describe, expect, it } from 'vitest';
import { blurStep, gaussianKernel } from './bloom';

describe('gaussianKernel', () => {
  it('sums to one across both sides and peaks at the centre', () => {
    const k = gaussianKernel(9);
    expect(k).toHaveLength(5);
    expect(k[0] + 2 * (k[1] + k[2] + k[3] + k[4])).toBeCloseTo(1, 9);
    expect(k[0]).toBeGreaterThan(k[1]); expect(k[4]).toBeGreaterThan(0);
    expect(gaussianKernel(1)).toEqual([1]);
  });
  it('a larger sigma spreads the weight outwards; the step grows with the radius', () => {
    expect(gaussianKernel(9, 4)[4]).toBeGreaterThan(gaussianKernel(9, 1)[4]);
    expect(blurStep(1, 960)).toBeCloseTo(3.5 / 960);
    expect(blurStep(0, 960)).toBeCloseTo(0.5 / 960);
  });
});
