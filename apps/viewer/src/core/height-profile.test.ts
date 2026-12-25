import { describe, expect, it } from 'vitest';
import { PROFILE_STEPS, profileCursor, profileStep } from './height-profile';

describe('the height profile grows with the ribbon', () => {
  it('from nothing at the station square to the whole line at the ride\'s end, only forward', () => {
    expect(profileStep(0)).toBe(0);
    expect(profileStep(1)).toBe(PROFILE_STEPS);
    let last = -1;
    for (let k = 0; k <= 1; k += 0.01) { const s = profileStep(k); expect(s).toBeGreaterThanOrEqual(last); last = s; }
    expect(profileCursor(0, 114)).toBe(0);
    expect(profileCursor(PROFILE_STEPS, 114)).toBe(113);
  });
  it('in full without a head (a later step, reduced motion)', () => {
    expect(profileStep(null)).toBe(-1);
    expect(profileStep(undefined)).toBe(-1);
    expect(profileCursor(-1, 114)).toBeUndefined();
  });
});
