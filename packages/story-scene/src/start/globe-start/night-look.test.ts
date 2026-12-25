import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NIGHT_CLOUD_HI, NIGHT_CLOUD_LO, NIGHT_DAY_FILL, cloudAlpha, cloudNightWeight, nightFill } from './utils/night';

const FLOOR = 53 / 255;

describe('the start globe\'s night look', () => {
  it('lifts the night ocean with the day texture at 0.25 and leaves the day side as it is', () => {
    expect(NIGHT_DAY_FILL).toBe(0.25);
    expect(nightFill(0, 0.4, 0)).toBeCloseTo(0.1);
    expect(nightFill(0.2, 0.4, 0)).toBeCloseTo(0.3);
    expect(nightFill(0.2, 0.4, 1)).toBeCloseTo(0.4);
  });
  it('keeps the terminator soft: the night weight of the clouds is a gradient', () => {
    expect(cloudNightWeight(0.5)).toBe(0);
    expect(cloudNightWeight(-0.5)).toBe(1);
    const mid = cloudNightWeight(-0.05);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
  });
  it('night clouds: the alpha floor disappears, the dense patches stay, nothing is faded out', () => {
    expect(NIGHT_CLOUD_LO).toBeGreaterThan(FLOOR);
    expect(cloudAlpha(FLOOR, 0.4, -1)).toBe(0);
    expect(cloudAlpha(1, 0.4, -1)).toBeCloseTo(0.4);
    expect(cloudAlpha(NIGHT_CLOUD_HI, 0.4, -1)).toBeCloseTo(0.4);
  });
  it('day side: opacity x alpha, untouched', () => {
    expect(cloudAlpha(FLOOR, 0.4, 1)).toBeCloseTo(0.4 * FLOOR);
    expect(cloudAlpha(0.6, 0.4, 1)).toBeCloseTo(0.24);
  });
  it('the shaders take the shared constants', () => {
    expect(readFileSync(new URL('./shaders/terminator.frag', import.meta.url), 'utf8')).toMatch(/uNightDayFill/);
    expect(readFileSync(new URL('./scene/surface.ts', import.meta.url), 'utf8')).toMatch(/uNightDayFill: \{ value: NIGHT_DAY_FILL/);
  });
});
