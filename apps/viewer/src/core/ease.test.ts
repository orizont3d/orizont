import { describe, expect, it } from 'vitest';
import { cubicBezier, EASE } from './ease';

describe('the camera easing', () => {
  it('matches the CSS curve cubic-bezier(.45, 0, .15, 1)', () => {
    const f = EASE.camera;
    expect(f(0)).toBe(0);
    expect(f(1)).toBe(1);
    // A slow start and a long landing: under the line early, well over it late.
    expect(f(0.2)).toBeLessThan(0.12);
    expect(f(0.5)).toBeGreaterThan(0.6);
    expect(f(0.8)).toBeGreaterThan(0.95);
    for (let x = 0; x < 1; x += 0.05) expect(f(x + 0.05)).toBeGreaterThanOrEqual(f(x));
  });
  it('is the identity for the linear bezier', () => {
    const lin = cubicBezier(1 / 3, 1 / 3, 2 / 3, 2 / 3);
    for (const x of [0.1, 0.37, 0.5, 0.9]) expect(lin(x)).toBeCloseTo(x, 5);
  });
});
