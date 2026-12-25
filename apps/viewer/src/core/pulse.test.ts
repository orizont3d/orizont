// Pulse rings: they grow and fade, evenly spaced, the same at the same time.
import { describe, expect, it } from 'vitest';
import { PULSE, ringAt } from './pulse';

describe('pulse rings', () => {
  it('grows from the centre and fades to the edge over a period', () => {
    expect(ringAt(0, 0, 1, 2).r).toBeCloseTo(0.12); expect(ringAt(0, 0, 1, 2).alpha).toBe(1);
    expect(ringAt(1.999, 0, 1, 2).r).toBeGreaterThan(0.99); expect(ringAt(1.999, 0, 1, 2).alpha).toBeLessThan(0.01);
  });
  it('spaces the rings evenly and repeats', () => {
    expect(ringAt(0, 1, 2, 2).r).toBeCloseTo(0.12 + 0.88 * 0.5);
    expect(ringAt(5, 0, 2, 2)).toEqual(ringAt(1, 0, 2, 2));
    expect(PULSE.enabled).toBe(false);
  });
});
