// The valley mist: the inverted relief as a veil, its density, its color and its hours by the Sun; valid MapLibre.
import { describe, expect, it } from 'vitest';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { VALLEY_MIST, mistColor, mistExpression, mistShare } from './valley-mist';
import { fxDefaults } from './fx';

describe('the valley mist', () => {
  it('is off by default, as it was (floor 330 m, 110 m deep, 0.75 at the floor), in fx.valleyFog', () => {
    expect(fxDefaults().valleyFog).toEqual(VALLEY_MIST);
    expect(VALLEY_MIST).toMatchObject({ enabled: false, floor: 330, depth: 110, opacity: 0.75, color: '', density: 1, bySun: false });
  });
  it('is opaque at the floor, 45% of it half way up and clear at the top', () => {
    expect(mistExpression(VALLEY_MIST, '#ffffff')).toEqual(['interpolate', ['linear'], ['elevation'], 330, 'rgba(255, 255, 255, 0.75)', 385, 'rgba(255, 255, 255, 0.338)', 440, 'rgba(255, 255, 255, 0)']);
  });
  it('thickens and thins with the density, capped at 0.95, none at 0', () => {
    expect(mistExpression({ ...VALLEY_MIST, density: 0.5 }, '#8ea3b8')[4]).toBe('rgba(142, 163, 184, 0.375)');
    expect(mistExpression({ ...VALLEY_MIST, density: 2 }, '#ffffff')[4]).toBe('rgba(255, 255, 255, 0.95)');
    expect(mistExpression({ ...VALLEY_MIST, density: 0 }, '#ffffff')[4]).toBe('rgba(255, 255, 255, 0)');
  });
  it('keeps its heights ascending whatever the depth', () => {
    const e = mistExpression({ ...VALLEY_MIST, depth: 0 }, '#ffffff');
    expect(e[3] as number).toBeLessThan(e[5] as number); expect(e[5] as number).toBeLessThan(e[7] as number);
  });
  it('takes the look\'s color, else white by day and a night blue on a dark map', () => {
    expect(mistColor({ color: '' }, 'light')).toBe('#ffffff'); expect(mistColor({ color: '' }, 'dark')).toBe('#8ea3b8');
    expect(mistColor({ color: '#ffd9c0' }, 'dark')).toBe('#ffd9c0'); expect(mistColor({ color: 'pink' }, 'light')).toBe('#ffffff');
  });
  it('is whole at any hour unless it follows the Sun', () => {
    for (const alt of [-40, -5, 0, 30, 60]) expect(mistShare(alt, VALLEY_MIST)).toBe(1);
  });
  it('by the Sun: none in the night, rising before sunrise, whole round it, burnt off as the Sun climbs', () => {
    const look = { ...VALLEY_MIST, bySun: true };
    expect(mistShare(-30, look)).toBe(0); expect(mistShare(-10, look)).toBe(0);
    expect(mistShare(-6.5, look)).toBeCloseTo(0.5, 6);
    expect(mistShare(-3, look)).toBe(1); expect(mistShare(0, look)).toBe(1); expect(mistShare(4, look)).toBe(1);
    expect(mistShare(9, look)).toBeCloseTo(0.5, 6);
    expect(mistShare(14, look)).toBe(0); expect(mistShare(50, look)).toBe(0);
    let last = 0; for (let a = -10; a <= -3; a += 0.5) { const v = mistShare(a, look); expect(v).toBeGreaterThanOrEqual(last); last = v; }
  });
  it('is a valid color-relief for MapLibre', () => {
    const style = { version: 8, sources: { dem: { type: 'raster-dem', tiles: ['https://example.org/{z}/{x}/{y}.png'], encoding: 'terrarium' } }, layers: [{ id: 'fx:valley-fog', type: 'color-relief', source: 'dem', paint: { 'color-relief-color': mistExpression(VALLEY_MIST, '#ffffff'), 'color-relief-opacity': mistShare(2, { ...VALLEY_MIST, bySun: true }) } }] };
    expect(validateStyleMin(style as never).map((e) => e.message)).toEqual([]);
  });
});
