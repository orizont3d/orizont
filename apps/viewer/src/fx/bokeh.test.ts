import { describe, expect, it } from 'vitest';
import { BOKEH, cocPx, hexDist } from './bokeh';
import { fxDefaults } from '../core/fx';

describe('#71 the lamps\' bokeh', () => {
  it('is off by default', () => { expect(fxDefaults().bokeh.enabled).toBe(false); });
  it('draws nothing at the focus, grows away from it both ways, clamped', () => {
    expect(cocPx(BOKEH, 100, 100, 1080)).toBe(0);
    const near = cocPx(BOKEH, 20, 100, 1080), far = cocPx(BOKEH, 1000, 100, 1080);
    expect(near).toBeGreaterThan(0); expect(far).toBeGreaterThan(0);
    expect(cocPx(BOKEH, 1, 100, 1080)).toBeCloseTo(BOKEH.max * 1080, 6);
    expect(cocPx(BOKEH, -5, 100, 1080)).toBe(0);
    expect(cocPx(BOKEH, 105, 100, 1080)).toBe(0); // within the depth of field: under minPx
  });
  it('is a hexagon of radius 1', () => {
    expect(hexDist(0, 1)).toBeCloseTo(1, 6); expect(hexDist(1, 0)).toBeCloseTo(0.866, 3); expect(hexDist(0.5, 0.5)).toBeLessThan(1);
  });
});
