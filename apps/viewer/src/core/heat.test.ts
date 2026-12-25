// The lit zones' look: the module's own colours by default, a ramp spread over the density, curves scaled.
import { describe, expect, it } from 'vitest';
import { HEAT, heatColor, scaleCurve } from './heat';

describe('heat', () => {
  const own = ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', 1, '#fff'];
  it('keeps the module colours with an empty ramp', () => {
    expect(heatColor(HEAT, own)).toBe(own);
    expect(heatColor({ ...HEAT, ramp: ' , ' }, own)).toBe(own);
  });
  it('spreads a ramp from 0.25 to 1 over a transparent start', () => {
    expect(heatColor({ ...HEAT, ramp: '#f0f, #0ff, #fff' }, own)).toEqual(['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', 0.25, '#f0f', 0.625, '#0ff', 1, '#fff']);
    expect(heatColor({ ...HEAT, ramp: '#f0f' }, own)).toEqual(['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', 0.25, '#f0f', 1, '#f0f']);
  });
  it('scales the values of a zoom curve, not its zooms', () => {
    const c = ['interpolate', ['linear'], ['zoom'], 11, 14, 15, 36];
    expect(scaleCurve(c, 1)).toBe(c);
    expect(scaleCurve(c, 2)).toEqual(['interpolate', ['linear'], ['zoom'], 11, 28, 15, 72]);
  });
});
