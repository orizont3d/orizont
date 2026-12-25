import { describe, expect, it } from 'vitest';
import { filteredPulse, PULSE_GLSL } from './pattern-glsl';

describe('filteredPulse', () => {
  it('is the plain pulse up close', () => {
    expect(filteredPulse(3.5, 0.3, 0.8, 0.01)).toBeCloseTo(1, 9);
    expect(filteredPulse(3.1, 0.3, 0.8, 0.01)).toBeCloseTo(0, 9);
  });
  it('is the exact mean once a period is smaller than a pixel', () => {
    for (const t of [0.13, 7.77, 41.2]) expect(filteredPulse(t, 0.3, 0.8, 8)).toBeCloseTo(0.5, 6);
  });
  it('covers an edge by the share of the pixel inside', () => {
    expect(filteredPulse(0.3, 0.3, 0.8, 0.1)).toBeCloseTo(0.5, 6);
  });
  it('matches the GLSL it twins', () => {
    expect(PULSE_GLSL).toContain('floor(t) * (b - a) + clamp(fract(t), a, b) - a');
  });
});
