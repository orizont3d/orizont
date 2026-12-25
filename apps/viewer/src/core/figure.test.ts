import { describe, expect, it } from 'vitest';
import { FIGURE, gait, STRIDE_M } from './figure';

describe('the person on the map', () => {
  it('standing: no swing, no bob', () => expect(gait(null)).toEqual({ leg: 0, arm: 0, bob: 0 }));
  it('walking: one cycle per stride, arms opposite the legs, the same pose for the same distance', () => {
    const a = gait(STRIDE_M / 4), b = gait(STRIDE_M / 4 + STRIDE_M);
    expect(a.leg).toBeCloseTo(0.45, 9);
    expect(a.arm).toBeCloseTo(-0.35, 9);
    expect(b.leg).toBeCloseTo(a.leg, 9);
  });
  it('off by default', () => expect(FIGURE).toMatchObject({ enabled: false, walker: false }));
});
