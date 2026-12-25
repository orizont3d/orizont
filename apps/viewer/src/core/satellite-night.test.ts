import { describe, expect, it } from 'vitest';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { SATELLITE_NIGHT, SATELLITE_NIGHT_SOURCE, satelliteNightLayer, satelliteNightSource } from './satellite-night';
import { fxDefaults } from './fx';

describe('the night lights from orbit (fx.satelliteNight)', () => {
  it('is off by default and has its defaults in fx.satelliteNight', () => {
    expect(SATELLITE_NIGHT.enabled).toBe(false);
    expect(fxDefaults().satelliteNight).toEqual(SATELLITE_NIGHT);
  });
  it('reads the 2016 composite, to its last zoom, with its credit', () => {
    const s = satelliteNightSource();
    expect(s.tiles[0]).toContain('VIIRS_Black_Marble/default/2016-01-01');
    expect(s.maxzoom).toBe(8);
    expect(s.attribution).toContain('NASA Black Marble 2016');
  });
  it('fades out between its two zooms, the second kept after the first, the opacity within 0..1', () => {
    expect(satelliteNightLayer(SATELLITE_NIGHT).paint['raster-opacity']).toEqual(['interpolate', ['linear'], ['zoom'], 9.5, 0.95, 11, 0]);
    expect(satelliteNightLayer({ opacity: 3, fadeFrom: 9, fadeTo: 8 }).paint['raster-opacity']).toEqual(['interpolate', ['linear'], ['zoom'], 9, 1, 9.1, 0]);
  });
  it('is valid MapLibre', () => {
    const style = { version: 8, sources: { [SATELLITE_NIGHT_SOURCE]: satelliteNightSource() }, layers: [satelliteNightLayer(SATELLITE_NIGHT)] };
    expect(validateStyleMin(style as never).map((e) => e.message)).toEqual([]);
  });
});
