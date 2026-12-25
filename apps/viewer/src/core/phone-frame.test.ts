import { describe, expect, it } from 'vitest';
import { phoneRect } from './phone-frame';

describe('the phone frame export', () => {
  it('centres a phone 84 % of the frame tall with its screen inside the bezel', () => {
    const p = phoneRect(1080, 1920);
    expect(p.ph).toBe(Math.round(1920 * 0.84));
    expect(Math.abs(p.x + p.pw / 2 - 540)).toBeLessThanOrEqual(1);
    expect(p.screen.x).toBeGreaterThan(p.x);
    expect(p.screen.y + p.screen.h).toBeLessThan(p.y + p.ph);
  });
});
