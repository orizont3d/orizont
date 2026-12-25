// The cloud's opacity measured on the vertical column.
import { describe, expect, it } from 'vitest';
import { columnFactor, NOISE_VOLUME } from './noise-volume';

describe('the cloud on the vertical column (cumulusColumn)', () => {
  const H = 60, dens = 0.004;
  const alphaAt = (pitchDeg: number, column: number) => {
    const dirZ = Math.cos((pitchDeg * Math.PI) / 180), path = H / dirZ;
    return 1 - Math.exp(-dens * path * columnFactor(dirZ, column));
  };
  it('the same cell reads alike seen straight down and at pitch 75', () => {
    expect(alphaAt(75, 3)).toBeCloseTo(alphaAt(0, 3), 6);
  });
  it('along the ray (0) the steep foreground stays thinner than a grazing view, as before', () => {
    expect(columnFactor(0.3, 0)).toBe(1);
    expect(alphaAt(75, 0)).toBeGreaterThan(alphaAt(0, 0));
  });
  it('the horizon is capped (|dir.z| never under 0.15): no opaque wall', () => {
    expect(columnFactor(0.01, 3)).toBeCloseTo(0.45, 6);
    expect(alphaAt(89.5, 3)).toBeLessThan(1 - Math.exp(-dens * (H / Math.cos((89.5 * Math.PI) / 180))));
  });
  it('on by default, three times the column', () => expect(NOISE_VOLUME.cumulusColumn).toBe(3));
});
