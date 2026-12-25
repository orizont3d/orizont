// Tilt-shift: the mask down the frame and the blur in pixels.
import { describe, expect, it } from 'vitest';
import { blurPx, maskStops } from './tilt-shift';

const alphaAt = (stops: [number, number][], y: number) => {
  for (let i = 0; i < stops.length - 1; i++) {
    const [a, va] = stops[i], [b, vb] = stops[i + 1];
    if (y >= a && y <= b) return b === a ? vb : va + ((vb - va) * (y - a)) / (b - a);
  }
  return stops[stops.length - 1][1];
};

describe('tilt-shift mask', () => {
  it('is sharp in the band, blurred at the edges, ramped in between', () => {
    const s = maskStops(0.5, 0.2, 0.2);
    expect(alphaAt(s, 0.5)).toBe(0); expect(alphaAt(s, 0.41)).toBe(0);
    expect(alphaAt(s, 0)).toBe(1); expect(alphaAt(s, 1)).toBe(1);
    expect(alphaAt(s, 0.3)).toBeCloseTo(0.5); expect(alphaAt(s, 0.7)).toBeCloseTo(0.5);
    for (let i = 1; i < s.length; i++) expect(s[i][0]).toBeGreaterThanOrEqual(s[i - 1][0]);
  });
  it('keeps the edge partly sharp when the ramp runs past it, and sharp when the band covers it', () => {
    const s = maskStops(0.2, 0.2, 0.3); // band 0.1..0.3, the ramp above would start at -0.2
    expect(alphaAt(s, 0)).toBeCloseTo(1 / 3, 5);
    expect(alphaAt(maskStops(0.05, 0.3, 0.1), 0)).toBe(0);
  });
  it('turns the blur into pixels of the frame height', () => {
    expect(blurPx({ blur: 0.6 }, 1080)).toBeCloseTo(6.48); expect(blurPx({ blur: 0 }, 1080)).toBe(0);
  });
});
