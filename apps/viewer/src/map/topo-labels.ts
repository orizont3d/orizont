// The few names the sheet writes (pipeline step topo-labels, all from OSM): the city and the village in Cormorant SC,
// the river along its line in the italic serif, as water names are set on the Romanian and most European sheets; ink
// on the paper, the river's in the hydrography's blue-grey. No figures.
import type { Map as MLMap } from 'maplibre-gl';
import { dataUrl } from '@orizont3d/data/data';
import { fxOf } from '../core/fx';
import type { Place, Theme } from '../core/types';
import { TURISTIC_FONTS } from './turistic/glyphs';

/** The sheet's label colors (each >= 4.5:1 against the halo it stands on: 13.3 and 4.7). */
export const LABEL_INK = '#2b2420', LABEL_WATER = '#2f6f9f', LABEL_HALO = '#f4efe4';
const SRC = 'fx:topo-labels', PLACES = 'fx:topo-labels-places', RIVER = 'fx:topo-labels-river';

export function setTopoLabels(m: MLMap, place: Place, theme: Theme) {
  const on = fxOf(theme).topoLabels.enabled;
  if (!on) { for (const id of [PLACES, RIVER]) if (m.getLayer(id)) m.removeLayer(id); if (m.getSource(SRC)) m.removeSource(SRC); return; }
  if (m.getLayer(PLACES)) return;
  m.addSource(SRC, { type: 'geojson', data: dataUrl(`data/${place.id}/topo-labels.geojson`) });
  // Ink #2b2420, water #2f6f9f, a 2 px halo of the paper
  const halo = { 'text-halo-color': LABEL_HALO, 'text-halo-width': 2, 'text-halo-blur': 0.5 };
  m.addLayer({ id: PLACES, type: 'symbol', source: SRC, filter: ['!=', ['get', 'kind'], 'river'],
    layout: { 'text-field': ['get', 'name'], 'text-font': [TURISTIC_FONTS.zone], 'text-size': ['match', ['get', 'kind'], 'city', 22, 14], 'text-letter-spacing': 0.12, 'text-allow-overlap': true, 'text-pitch-alignment': 'viewport' },
    paint: { 'text-color': LABEL_INK, ...halo } });
  m.addLayer({ id: RIVER, type: 'symbol', source: SRC, filter: ['==', ['get', 'kind'], 'river'],
    layout: { 'symbol-placement': 'line', 'symbol-spacing': 600, 'text-field': ['get', 'name'], 'text-font': [TURISTIC_FONTS.peak], 'text-size': 14, 'text-letter-spacing': 0.08, 'text-max-angle': 30, 'text-pitch-alignment': 'viewport' },
    paint: { 'text-color': LABEL_WATER, ...halo } });
}
