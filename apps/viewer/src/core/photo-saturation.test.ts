import { describe, expect, it } from 'vitest';
import { photoSaturation } from '../../../../modules/_shared/photo-saturation.ts';

describe('the photo regains its colour close in', () => {
  it('is drained far out and back to its own saturation near', () => {
    expect(photoSaturation({ saturation: 0.05, farSaturation: -0.55, farZoom: 12, nearZoom: 16 })).toEqual(['interpolate', ['linear'], ['zoom'], 12, -0.55, 16, 0.05]);
  });
  it('is a constant when the range or the difference is empty', () => {
    expect(photoSaturation({ saturation: 0.05, farSaturation: 0.05, farZoom: 12, nearZoom: 16 })).toBe(0.05);
    expect(photoSaturation({ saturation: 0.05, farSaturation: -0.5, farZoom: 16, nearZoom: 16 })).toBe(0.05);
  });
});
