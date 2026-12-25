import { describe, expect, it } from 'vitest';
import { lightPixel, lightShade, RELIEF_LIGHT } from './relief-light';

describe('relief with no light direction', () => {
  it('weights the three baked layers and windows the result', () => {
    const k = RELIEF_LIGHT;
    expect(lightShade(0, 0, 0, k)).toBe(0);
    expect(lightShade(255, 255, 255, k)).toBeCloseTo(Math.min(1, (0.85 - 0.18) / 0.64), 9);
    expect(lightShade(255, 0, 0, { ...k, texture: 1, sky: 0, hillshade: 0, lo: 0, hi: 1 })).toBe(1);
  });
  it('darkens the hollows, lifts the ridges, leaves the middle clear', () => {
    expect(lightPixel(0.5, RELIEF_LIGHT)[3]).toBe(0);
    expect(lightPixel(0, RELIEF_LIGHT)).toEqual([0, 0, 0, Math.round(0.55 * 255)]);
    expect(lightPixel(1, RELIEF_LIGHT)[0]).toBe(255);
  });
});

import { lakeTint } from './relief-light';

describe('the lakes\' stylised depth tint', () => {
  it('is the water colour at the shore and darkens towards the middle', () => {
    expect(lakeTint('#6fa8dc', 0, 0.8)).toBe('#6fa8dc');
    expect(lakeTint('#6fa8dc', 4, 1)).toBe('#1b3a52');
    expect(lakeTint('#6fa8dc', 2, 0.8) < lakeTint('#6fa8dc', 1, 0.8)).toBe(true); // darker hex sorts lower here (same hue family)
    expect(lakeTint('nonsense', 0, 1)).toBe('#6fa8dc');
  });
});
