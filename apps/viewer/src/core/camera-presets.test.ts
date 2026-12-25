import { describe, expect, it } from 'vitest';
import { LOOK_UP, MAP_FOV, noSkyPitch } from './camera-presets';

describe('the oblique camera without sky', () => {
  it('tilts to just under the horizon at the top edge of the frame', () => {
    expect((MAP_FOV * 180) / Math.PI).toBeCloseTo(36.87, 1);
    expect(noSkyPitch()).toBeCloseTo(71.07, 1);
    expect(noSkyPitch((40 * Math.PI) / 180)).toBeCloseTo(69.5, 5);
  });
});

describe('the look-up camera', () => {
  it('stands low and tilts to the map limit', () => {
    expect(LOOK_UP.pitch).toBe(85);
    expect(LOOK_UP.zoom).toBeGreaterThan(17.5);
  });
});
