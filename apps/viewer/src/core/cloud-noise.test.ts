import { describe, expect, it } from 'vitest';
import { cloudNoise3D, hash3, perlin, worley } from './cloud-noise';

describe('cloud noise', () => {
  it('is deterministic', () => {
    expect(hash3(1, 2, 3)).toBe(hash3(1, 2, 3));
    expect(Array.from(cloudNoise3D(8))).toEqual(Array.from(cloudNoise3D(8)));
  });
  it('hash stays in [0, 1)', () => {
    for (let i = -50; i < 50; i++) { const h = hash3(i, i * 7, -i * 3); expect(h).toBeGreaterThanOrEqual(0); expect(h).toBeLessThan(1); }
  });
  it('tiles: the value at a coordinate equals the value one period further', () => {
    for (const [x, y, z] of [[0.3, 1.7, 2.2], [3.9, 0.1, 1.5]]) {
      expect(worley(x, y, z, 4)).toBeCloseTo(worley(x + 4, y, z + 4, 4), 9);
      expect(perlin(x, y, z, 4)).toBeCloseTo(perlin(x, y + 4, z, 4), 9);
    }
  });
  it('fills every channel with a spread of values', () => {
    const d = cloudNoise3D(16);
    for (let c = 0; c < 4; c++) {
      let lo = 255, hi = 0;
      for (let k = c; k < d.length; k += 4) { lo = Math.min(lo, d[k]); hi = Math.max(hi, d[k]); }
      expect(hi - lo).toBeGreaterThan(100);
    }
  });
});
