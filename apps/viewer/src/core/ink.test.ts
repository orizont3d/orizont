// The ink tone: more steps in the shade, none in the sun; the sun's direction in the local frame.
import { describe, expect, it } from 'vitest';
import { INK, sunLocal, toneLevel, wallShade } from './ink';

describe('ink', () => {
  it('counts the tone steps from the thresholds', () => {
    expect(toneLevel(0.9, INK.thresholds)).toBe(0);
    expect(toneLevel(0.6, INK.thresholds)).toBe(1);
    expect(toneLevel(0.3, INK.thresholds)).toBe(2);
    expect(toneLevel(0.1, INK.thresholds)).toBe(3);
  });
  it('puts the sun east at sunrise, south at noon, and up at 90 degrees', () => {
    const [ex, ey] = sunLocal(90, 0); expect(ex).toBeCloseTo(1); expect(ey).toBeCloseTo(0);
    const [sx, sy, sz] = sunLocal(180, 45); expect(sx).toBeCloseTo(0); expect(sy).toBeCloseTo(-0.7071); expect(sz).toBeCloseTo(0.7071);
    expect(sunLocal(0, 90)[2]).toBeCloseTo(1);
  });
  it('a wall facing the sun is lit, one facing away is in half shade, and at night every wall is even', () => {
    const sun = sunLocal(180, 30);
    expect(wallShade([0, -1, 0], sun)).toBeGreaterThan(0.85);
    expect(wallShade([0, 1, 0], sun)).toBeCloseTo(0.35);
    expect(wallShade([0, 1, 0], sunLocal(0, -10))).toBe(0.45);
  });
});
