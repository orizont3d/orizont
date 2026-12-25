// The chromatic hillshade: three lights round an azimuth, a color each; screen and multiply; valid MapLibre.
import { describe, expect, it } from 'vitest';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { CHROMATIC_HILLSHADE, chromaticColors, chromaticLights } from './chromatic-hillshade';
import { fxDefaults } from './fx';

describe('the chromatic hillshade', () => {
  it('is off by default and has its defaults in fx.chromaticHillshade', () => {
    expect(CHROMATIC_HILLSHADE.enabled).toBe(false);
    expect(fxDefaults().chromaticHillshade).toEqual(CHROMATIC_HILLSHADE);
  });
  it('lights from three directions round a fixed azimuth, one color per light, over black shadows (screen)', () => {
    const c = chromaticLights({ ...CHROMATIC_HILLSHADE, azimuth: 315, spread: 120, altitude: 35 });
    expect(c.direction).toEqual([195, 315, 75]);
    expect(c.altitude).toEqual([35, 35, 35]);
    expect(c.highlight).toEqual(['#ff5a4d', '#ffd24d', '#4d8dff']);
    expect(c.shadow).toEqual(['#000000', '#000000', '#000000']);
  });
  it('follows the Sun while it is up and falls back to the north-west at night', () => {
    expect(chromaticLights(CHROMATIC_HILLSHADE, { azimuth: 100.4, altitude: 12 }).direction).toEqual([340, 100, 220]);
    expect(chromaticLights(CHROMATIC_HILLSHADE, { azimuth: 100.4, altitude: -5 }).direction).toEqual([195, 315, 75]);
    expect(chromaticLights(CHROMATIC_HILLSHADE).direction).toEqual([195, 315, 75]);
  });
  it('puts the colors in the shadows under white lights in multiply, with the look\'s base when given', () => {
    const m = chromaticLights({ ...CHROMATIC_HILLSHADE, blend: 'multiply' });
    expect(m.shadow).toEqual(['#ff5a4d', '#ffd24d', '#4d8dff']); expect(m.highlight).toEqual(['#ffffff', '#ffffff', '#ffffff']);
    expect(chromaticLights({ ...CHROMATIC_HILLSHADE, base: '#10131c' }).shadow).toEqual(['#10131c', '#10131c', '#10131c']);
    expect(chromaticLights({ ...CHROMATIC_HILLSHADE, base: 'navy' }).shadow[0]).toBe('#000000');
  });
  it('keeps the spread and the altitude inside their bounds', () => {
    const c = chromaticLights({ ...CHROMATIC_HILLSHADE, azimuth: 0, spread: 999, altitude: 0 });
    expect(c.direction).toEqual([180, 0, 180]); expect(c.altitude).toEqual([5, 5, 5]);
  });
  it('reads three hex colors, else the defaults', () => {
    expect(chromaticColors('#aa0000, #00aa00 ,#0000aa,#ffffff')).toEqual(['#aa0000', '#00aa00', '#0000aa']);
    expect(chromaticColors('#aa0000,#00aa00')).toEqual(['#ff5a4d', '#ffd24d', '#4d8dff']);
    expect(chromaticColors('red,green,blue')).toEqual(['#ff5a4d', '#ffd24d', '#4d8dff']);
  });
  it('is a valid multidirectional hillshade for MapLibre', () => {
    const c = chromaticLights(CHROMATIC_HILLSHADE, { azimuth: 140, altitude: 20 });
    const style = { version: 8, sources: { dem: { type: 'raster-dem', tiles: ['https://example.org/{z}/{x}/{y}.png'], encoding: 'terrarium' } }, layers: [{ id: 'h', type: 'hillshade', source: 'dem', paint: { 'hillshade-method': 'multidirectional', 'hillshade-illumination-direction': c.direction, 'hillshade-illumination-altitude': c.altitude, 'hillshade-highlight-color': c.highlight, 'hillshade-shadow-color': c.shadow, 'hillshade-exaggeration': CHROMATIC_HILLSHADE.strength } }] };
    expect(validateStyleMin(style as never).map((e) => e.message)).toEqual([]);
  });
});
