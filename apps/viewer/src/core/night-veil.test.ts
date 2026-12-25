// The night veil follows the Sun: nothing by day, full at night, smooth through dusk; off when disabled.
import { describe, expect, it } from 'vitest';
import { NIGHT_VEIL, nightVeilAlpha } from './night-veil';

const on = { ...NIGHT_VEIL, enabled: true };
describe('the night veil over the clip', () => {
  it('nothing by day, the full opacity at night, between at dusk', () => {
    expect(nightVeilAlpha(30, on)).toBe(0);
    expect(nightVeilAlpha(2, on)).toBe(0);
    expect(nightVeilAlpha(-6, on)).toBeCloseTo(on.max, 6);
    expect(nightVeilAlpha(-20, on)).toBeCloseTo(on.max, 6);
    const dusk = nightVeilAlpha(-2, on);
    expect(dusk).toBeGreaterThan(0); expect(dusk).toBeLessThan(on.max);
    expect(nightVeilAlpha(-1, on)).toBeLessThan(nightVeilAlpha(-3, on));
  });
  it('off: never a veil', () => {
    expect(nightVeilAlpha(-20, NIGHT_VEIL)).toBe(0);
  });
});
