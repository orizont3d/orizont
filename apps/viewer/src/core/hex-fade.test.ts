import { describe, expect, it } from 'vitest';
import { hexOpacity } from '../../../../modules/hexagoane/index.ts';

describe('the hexagons fade closer in', () => {
  it('is whole to fadeFrom and faint by fadeTo', () => {
    expect(hexOpacity({ opacity: 0.94, fadeFrom: 15, fadeTo: 16.5, fadeMin: 0.12 })).toEqual(['interpolate', ['linear'], ['zoom'], 15, 0.94, 16.5, 0.12]);
  });
  it('stays constant when the range is empty, and never brightens', () => {
    expect(hexOpacity({ opacity: 0.8, fadeFrom: 16, fadeTo: 16, fadeMin: 0.1 })).toBe(0.8);
    expect(hexOpacity({ opacity: 0.3, fadeFrom: 15, fadeTo: 16, fadeMin: 0.5 })).toEqual(['interpolate', ['linear'], ['zoom'], 15, 0.3, 16, 0.3]);
  });
});
