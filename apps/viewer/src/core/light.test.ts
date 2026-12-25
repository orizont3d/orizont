// The cheap physical light: the defaults keep today's light, the boost and the exposure act, kelvin colours.
import { describe, expect, it } from 'vitest';
import { dayLight, kelvinToHex, windowShare } from './light';
import { fxDefaults } from './fx';

describe('city light', () => {
  const fx = fxDefaults().light;
  it('keeps today\'s intensity with the defaults', () => {
    for (const [alt, day] of [[40, 1], [10, 0.3], [3, 0]]) expect(dayLight(alt, day, fx)).toBeCloseTo(fx.dayIntensity + fx.dayGain * day, 10);
    expect(fx.hemiIntensity).toBe(0); expect(fx.rakingBoost).toBe(0); expect(fx.exposure).toBe(1);
  });
  it('boosts a low sun only, and scales with the exposure', () => {
    const f = { ...fx, rakingBoost: 0.3 };
    expect(dayLight(10, 0.3, f)).toBeGreaterThan(dayLight(10, 0.3, fx));
    expect(dayLight(45, 1, f)).toBeCloseTo(dayLight(45, 1, fx), 10);
    expect(dayLight(45, 1, { ...fx, exposure: 0.5 })).toBeCloseTo(dayLight(45, 1, fx) * 0.5, 10);
  });
  it('turns kelvin into the black-body colour: warm at 2700 K, near white at 6500 K', () => {
    expect(kelvinToHex(2700)).toMatch(/^#ff[a-f0-9]{4}$/);
    const [r, , b] = [1, 3, 5].map((i) => parseInt(kelvinToHex(2700).slice(i, i + 2), 16));
    expect(r).toBeGreaterThan(b);
    const w = kelvinToHex(6500); expect(parseInt(w.slice(5, 7), 16)).toBeGreaterThan(230);
  });
  it('scales the window share inside 0..1', () => {
    expect(windowShare(0.4, 1)).toBe(0.4); expect(windowShare(0.4, 2)).toBeCloseTo(0.8); expect(windowShare(0.8, 2)).toBe(1);
  });
});
