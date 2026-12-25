// The cool air rises only where the green has reached, and the card says the measured gap.
import { describe, expect, it } from 'vitest';
import { COOL_AIR, coolAt, coolCard } from './cool-air';

describe('the cool air over the new parks', () => {
  it('is invisible where the wave has not reached, within its height elsewhere', () => {
    expect(coolAt(3, 5, 0, COOL_AIR).a).toBe(0);
    for (let s = 1; s < 30; s++) for (let t = 0; t < 30; t += 2.7) { const c = coolAt(s, t, 1, COOL_AIR); expect(c.z).toBeGreaterThanOrEqual(5); expect(c.z).toBeLessThanOrEqual(5 + COOL_AIR.height); expect(c.a).toBeLessThanOrEqual(0.4); }
    expect(coolAt(9, 4.2, 1, COOL_AIR)).toEqual(coolAt(9, 4.2, 1, COOL_AIR));
  });
  it('writes the manifest gap on the card, nothing without it', () => {
    expect(coolCard({ gap_c: 5.7 }, 'en')[0]).toBe('-5.7 °C');
    expect(coolCard({ gap_c: 5.7 }, 'ro')[0]).toBe('-5,7 °C');
    expect(coolCard({}, 'en')).toEqual([]);
  });
});
