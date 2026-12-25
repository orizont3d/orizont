// A car park breathes only once the wave has passed it.
import { describe, expect, it } from 'vitest';
import { PARK_BREATH, breathOf } from './park-breath';

describe('the car parks breathing', () => {
  it('stays dark before the wave and glows after it, within its strength', () => {
    expect(breathOf(3000, 5000, 1, 0.2, 3, PARK_BREATH).a).toBe(0);
    for (let t = 0; t < 12; t += 0.9) { const b = breathOf(3000, 5000, 1, 1, t, PARK_BREATH); expect(b.a).toBeGreaterThan(0); expect(b.a).toBeLessThanOrEqual(PARK_BREATH.strength); }
  });
  it('is larger for a larger car park', () => { expect(breathOf(10, 5000, 2.9, 1, 0, PARK_BREATH).size).toBeGreaterThan(breathOf(10, 5000, 0.1, 1, 0, PARK_BREATH).size); });
});
