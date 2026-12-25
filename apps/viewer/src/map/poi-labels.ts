// The place's points of interest labelled on the close steps (core/poi-labels.ts): a symbol layer on the pipeline's
// pois.pmtiles, placed by MapLibre's collision, the kinds by rank; its own source, so the day needs no services
// module. Not a basemap POI layer: the clip's declutter leaves it alone (map/clip-declutter.ts), and the cards'
// shield keeps it from under the cards.
import type { Map as MLMap } from 'maplibre-gl';
import { dataUrl } from '@orizont3d/data/data';
import { fxOf } from '../core/fx';
import { poiFilter, poiSortKey } from '../core/poi-labels';
import type { Place, Theme } from '../core/types';

const SRC = 'fx:pois', LAYER = 'fx:poi-labels', SHIELD = 'od:cards:block';

export function setPoiLabels(m: MLMap, place: Place, theme: Theme, before?: string) {
  const look = fxOf(theme).poiLabels, src = place.sources.pois;
  if (!look.enabled || !src || src.kind !== 'pmtiles') { if (m.getLayer(LAYER)) m.removeLayer(LAYER); return; }
  if (!m.getSource(SRC)) m.addSource(SRC, { type: 'vector', url: `pmtiles://${dataUrl(src.url)}` });
  const ink = theme.ui?.['text-primary'] ?? theme.palette.ink, halo = theme.ui?.['surface-raised'] ?? theme.palette.bg;
  const size = fxOf(theme).labels.size * look.size;
  if (m.getLayer(LAYER)) { m.setFilter(LAYER, poiFilter(look) as never); m.setPaintProperty(LAYER, 'text-color', ink); m.setPaintProperty(LAYER, 'text-halo-color', halo); return; }
  m.addLayer({
    id: LAYER, type: 'symbol', source: SRC, 'source-layer': 'pois', minzoom: look.minZoom, filter: poiFilter(look) as never,
    layout: {
      'text-field': ['get', 'name'], 'text-font': theme.fonts?.labels ?? ['Noto Sans Regular'], 'text-size': size, 'text-max-width': 9, 'text-line-height': 1.15,
      'text-anchor': 'top', 'text-offset': [0, 0.6], 'text-variable-anchor': ['top', 'bottom', 'left', 'right'], 'text-padding': 6,
      'symbol-sort-key': poiSortKey(look) as never, 'text-allow-overlap': false, 'text-ignore-placement': false, 'text-optional': false,
    },
    paint: { 'text-color': ink, 'text-halo-color': halo, 'text-halo-width': 1.4, 'text-halo-blur': 0.4, 'text-opacity': 0.95 },
  // Under the cards' shield when a clip has one (placed first, so no label lands under a card).
  }, before && m.getLayer(before) ? before : m.getLayer(SHIELD) ? SHIELD : undefined);
}
