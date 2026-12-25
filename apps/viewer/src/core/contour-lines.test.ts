// The vector contours step like the raster ones, every fifth an index contour, and stay off unless asked.
import { describe, expect, it } from 'vitest';
import { contourInterval, contourThresholds } from './relief-analysis';
import { fxDefaults } from './fx';
import { FX_FAMILIES } from './fx-families';

describe('vector contours', () => {
  it('use the raster contours\' interval at each zoom, the index contour five times it', () => {
    for (const [z, [minor, major]] of Object.entries(contourThresholds())) {
      expect(minor).toBe(contourInterval(Number(z)));
      expect(major).toBe(minor * 5);
    }
    expect(contourThresholds()[14]).toEqual([10, 50]);
  });
  it('are off by default, labelled when on, and in the tune panel', () => {
    expect(fxDefaults().contourLines).toMatchObject({ enabled: false, labels: true, color: '' });
    expect(FX_FAMILIES.some((f) => f.id === 'contourLines')).toBe(true);
  });
});
