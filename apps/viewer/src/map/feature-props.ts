// One mapped feature's own attributes as the map has them (the clip's feature cartouche, ui/clip-short.ts),
// from the loaded tiles of its layer's source; null until its tile is in.
import type { Map as MLMap } from 'maplibre-gl';

export function featureProps(m: MLMap, layerId: string, id: string): Record<string, unknown> | null {
  const layer = m.getLayer(layerId);
  if (!layer?.source) return null;
  const sourceLayer = (layer as { sourceLayer?: string }).sourceLayer;
  const f = m.querySourceFeatures(layer.source, { ...(sourceLayer ? { sourceLayer } : {}), filter: ['==', ['get', 'id'], id] })[0];
  return f ? { ...f.properties } : null;
}
