// The hypsometric tint: the local range, the ramp, the expression and the four lights.
import { describe, expect, it } from 'vitest';
import { altitudeTicks } from './hypso';
import { colourAt, heightRange, hypsoExpression, multiLight, rampOf } from './hypso';

describe('hypsometric tint', () => {
  it('stretches to the percentiles of the heights in view, not to one peak', () => {
    const v = Array.from({ length: 101 }, (_, i) => 300 + i); // 300..400
    v.push(2500); // a single peak
    const r = heightRange(v, 2)!;
    expect(r.min).toBe(302); expect(r.max).toBeLessThan(410);
    expect(heightRange([], 2)).toBeNull();
    expect(heightRange([5, 5, NaN], 2)).toEqual({ min: 5, max: 6 });
  });
  it('takes the token\'s colours when they are all colours, the theme\'s otherwise', () => {
    expect(rampOf('#000, #ffffff', ['#111111'])).toEqual(['#000', '#ffffff']);
    expect(rampOf('', ['#111111', '#222222'])).toEqual(['#111111', '#222222']);
    expect(rampOf('red, blue', ['#111111', '#222222'])).toEqual(['#111111', '#222222']);
  });
  it('walks the ramp and writes an interpolate expression from min to max', () => {
    expect(colourAt(['#000000', '#ffffff'], 0.5)).toBe('#808080');
    expect(colourAt(['#000000', '#ffffff'], 2)).toBe('#ffffff');
    const e = hypsoExpression(300, 500, ['#000000', '#ffffff'], 1, 4);
    expect(e.slice(0, 3)).toEqual(['interpolate', ['linear'], ['elevation']]);
    expect(e[3]).toBe(300); expect(e[4]).toBe('#000000');
    expect(e[e.length - 2]).toBe(500); expect(e[e.length - 1]).toBe('#ffffff');
    expect(e.length).toBe(3 + 2 * 5);
    // gamma > 1 spends more of the ramp on the low ground: the middle stop is lighter.
    expect(hypsoExpression(0, 100, ['#000000', '#ffffff'], 2, 2)[6]).not.toBe('#808080');
  });
  it('lights from four directions around the sun, and from the north-west at night', () => {
    expect(multiLight(180, true).direction).toEqual([135, 180, 225, 270]);
    expect(multiLight(20, true).direction).toEqual([335, 20, 65, 110]);
    expect(multiLight(180, false).direction).toEqual([270, 315, 0, 45]);
    expect(multiLight(180, true).altitude).toHaveLength(4);
  });
});

describe('coloured lights on the terrain (finish F1)', async () => {
  const { colouredLights, multiLight } = await import('./hypso');
  const { validateStyleMin } = await import('@maplibre/maplibre-gl-style-spec');
  it('gives one colour per light, warm from the sun, and is a valid MapLibre hillshade', () => {
    const day = colouredLights(true), ml = multiLight(200, true);
    expect(day.highlight).toHaveLength(ml.direction.length);
    expect(day.shadow).toHaveLength(ml.direction.length);
    const warm = (h: string) => parseInt(h.slice(1, 3), 16) - parseInt(h.slice(5, 7), 16);
    expect(warm(day.highlight[1])).toBeGreaterThan(0);
    expect(warm(day.highlight[3])).toBeLessThan(0);
    const style = { version: 8, sources: { dem: { type: 'raster-dem', tiles: ['https://example.org/{z}/{x}/{y}.png'] } }, layers: [{ id: 'h', type: 'hillshade', source: 'dem', paint: {
      'hillshade-method': 'multidirectional', 'hillshade-illumination-direction': ml.direction, 'hillshade-illumination-altitude': ml.altitude,
      'hillshade-highlight-color': day.highlight, 'hillshade-shadow-color': day.shadow } }] };
    expect(validateStyleMin(style as never).map((e) => e.message)).toEqual([]);
    expect(colouredLights(false).highlight).toHaveLength(4);
  });
});

describe('valley fog on the flat map (finish F6)', async () => {
  const { validateStyleMin } = await import('@maplibre/maplibre-gl-style-spec');
  it('is a valid colour-relief from opaque at the floor to clear above', () => {
    const color = ['interpolate', ['linear'], ['elevation'], 330, 'rgba(255, 255, 255, 0.75)', 385, 'rgba(255, 255, 255, 0.3375)', 440, 'rgba(255, 255, 255, 0)'];
    const style = { version: 8, sources: { dem: { type: 'raster-dem', tiles: ['https://example.org/{z}/{x}/{y}.png'] } }, layers: [{ id: 'v', type: 'color-relief', source: 'dem', paint: { 'color-relief-color': color, 'color-relief-opacity': 1 } }] };
    expect(validateStyleMin(style as never).map((e) => e.message)).toEqual([]);
  });
});

describe('the altitude bar (F24)', () => {
  it('labels the ends and round heights between, four to seven in all', () => {
    expect(altitudeTicks(312, 1097)).toEqual([312, 400, 600, 800, 1000, 1097]);
    expect(altitudeTicks(0, 45)).toEqual([0, 10, 20, 30, 40, 45]);
    const t = altitudeTicks(200, 2300);
    expect(t[0]).toBe(200); expect(t[t.length - 1]).toBe(2300);
    expect(t.length).toBeGreaterThanOrEqual(4); expect(t.length).toBeLessThanOrEqual(7);
  });
  it('a flat range gives one label', () => { expect(altitudeTicks(500, 500)).toEqual([500]); });
});
