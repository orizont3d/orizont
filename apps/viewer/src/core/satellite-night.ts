// The night lights seen from orbit (fx.satelliteNight): NASA's Black Marble 2016 composite (GIBS, public domain) as a
// raster over the map at regional zooms, fading out as the view comes close (its cells are about 500 m). A picture of
// the light that reaches a satellite, the other half of "what is mapped": no lamp count comes from it. Pure: the
// look, the tiles and the layer; set on the map with the ground glow (map/ground-glow.ts).

export interface SatelliteNightLook {
  enabled: boolean;
  opacity: number;
  /** Whole up to this zoom, gone by the next. */
  fadeFrom: number;
  fadeTo: number;
}

export const SATELLITE_NIGHT: SatelliteNightLook = { enabled: false, opacity: 0.95, fadeFrom: 9.5, fadeTo: 11 };

export const SATELLITE_NIGHT_SOURCE = 'fx:satellite-night';
export const SATELLITE_NIGHT_TILES = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png';
export const satelliteNightSource = () => ({ type: 'raster' as const, tiles: [SATELLITE_NIGHT_TILES], tileSize: 256, maxzoom: 8, attribution: 'Night lights: NASA Black Marble 2016 (GIBS)' });

/** The raster layer: `opacity` (0..1) up to `fadeFrom`, nothing from `fadeTo` (kept after `fadeFrom`). */
export function satelliteNightLayer(look: Pick<SatelliteNightLook, 'opacity' | 'fadeFrom' | 'fadeTo'>) {
  const o = Math.min(1, Math.max(0, look.opacity)), from = look.fadeFrom, to = Math.max(from + 0.1, look.fadeTo);
  return { id: SATELLITE_NIGHT_SOURCE, type: 'raster' as const, source: SATELLITE_NIGHT_SOURCE, paint: { 'raster-opacity': ['interpolate', ['linear'], ['zoom'], from, o, to, 0] as unknown as number, 'raster-fade-duration': 0 } };
}
