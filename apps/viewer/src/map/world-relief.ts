// The world's shaded relief in the topographic sheet's palette on the map's own globe, the same recolored raster the
// morph draws on its mesh (the pipeline's world-relief step: Natural Earth Shaded Relief Basic 1:50m, public domain,
// level A), fading out toward the sheet as the camera comes down onto the country. The source is a raster tile
// pyramid in Web Mercator (data/world/relief-topo.pmtiles, WebP, 512 px, z0-3: 4096 px round the world at z3,
// over-zoomed after), not an image source: an image source takes four corners and stretches the picture between them
// in Web Mercator, so it would need its own Mercator picture, stops at +-85.05 degrees and leaves the globe's polar
// caps empty, and holds the whole picture in memory; the map draws raster tiles on the globe to the poles and loads
// only the tiles in view. Over the basemap's fills and its hillshade, under the graticule and the labels. On when
// fx.worldRelief is on.
import type { Map as MLMap } from 'maplibre-gl';
import { dataUrl } from '@orizont3d/data/data';
import { fxOf } from '../core/fx';
import type { Theme } from '../core/types';

export const WORLD_RELIEF_SRC = 'fx:world-relief', WORLD_RELIEF = 'fx:world-relief';
/** The layers this one stays under when they are already on the map (map/graticule.ts). */
const OVER = ['fx:graticule-cross-lines', 'fx:graticule-lines'];

/** The layer's opacity by the zoom: in full up to `fadeFrom`, gone at `fadeTo`. */
export const worldReliefOpacity = (look: { opacity: number; fadeFrom: number; fadeTo: number }): unknown[] => {
  const from = Math.max(0, look.fadeFrom), to = Math.max(from + 0.1, look.fadeTo), full = Math.max(0, Math.min(1, look.opacity));
  return ['interpolate', ['linear'], ['zoom'], from, full, to, 0];
};

export function setWorldRelief(m: MLMap, theme: Theme, before?: string) {
  const look = fxOf(theme).worldRelief;
  if (!look.enabled || !look.src) { if (m.getLayer(WORLD_RELIEF)) m.removeLayer(WORLD_RELIEF); if (m.getSource(WORLD_RELIEF_SRC)) m.removeSource(WORLD_RELIEF_SRC); return; }
  if (!m.getSource(WORLD_RELIEF_SRC)) m.addSource(WORLD_RELIEF_SRC, { type: 'raster', url: `pmtiles://${dataUrl(look.src)}`, tileSize: 512, attribution: 'Shaded relief: Natural Earth' });
  const opacity = worldReliefOpacity(look), to = Math.max(Math.max(0, look.fadeFrom) + 0.1, look.fadeTo);
  if (m.getLayer(WORLD_RELIEF)) { m.setPaintProperty(WORLD_RELIEF, 'raster-opacity', opacity as never); m.setLayerZoomRange(WORLD_RELIEF, 0, to); return; }
  const under = OVER.find((id) => m.getLayer(id)) ?? (before && m.getLayer(before) ? before : undefined);
  m.addLayer({ id: WORLD_RELIEF, type: 'raster', source: WORLD_RELIEF_SRC, maxzoom: to, paint: { 'raster-opacity': opacity as never, 'raster-fade-duration': 0, 'raster-resampling': 'linear' } }, under);
}
