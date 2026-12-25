// The leaf's points stay within its outline; the morph shows only between today and the park.
import { describe, expect, it } from 'vitest';
import { leafPoint, morphAt } from './morph-leaf';

describe('the leaf of particles', () => {
  it('places every point within the leaf', () => {
    for (let i = 0; i < 420; i++) { const [x, y] = leafPoint(i, 420, 170); expect(Math.abs(y)).toBeLessThanOrEqual(85.0001); expect(Math.abs(x)).toBeLessThanOrEqual(170 * 0.38); }
  });
  it('shows only between today and the grown park', () => {
    expect(morphAt(1, 0).a).toBe(0);
    expect(morphAt(0.5, 0.2).a).toBeGreaterThan(0);
    expect(morphAt(0, 1).a).toBe(0);
    expect(morphAt(0, 0.5).u).toBe(1);
  });
});
