// The UV lamp breathes on the clock, a pure function of the time; off by default.
import { describe, expect, it } from 'vitest';
import { UV_LAMP, lampRadius } from './uv-lamp';
import { fxDefaults } from './fx';

describe('the UV lamp', () => {
  it('breathes around its radius on a six-second period, still with no breath', () => {
    expect(lampRadius(0, UV_LAMP)).toBe(220);
    expect(lampRadius(1.5, UV_LAMP)).toBeCloseTo(220 * 1.12, 6);
    expect(lampRadius(4.5, UV_LAMP)).toBeCloseTo(220 * 0.88, 6);
    expect(lampRadius(7, { radius: 100, breath: 0 })).toBe(100);
    expect(fxDefaults().uvLamp.enabled).toBe(false);
  });
});
