// The country's outline in the fly-out (core/country-border.ts): two layers over the map's globe, its line and its
// name, at the opacity of the moment; removed when the ending is over.
import type { Map as MLMap } from 'maplibre-gl';
import { COUNTRY_BORDER } from '../core/country-border';

export const BORDER_LINE = 'fx:country-border', BORDER_LABEL = 'fx:country-border-label';
const SRC = 'fx:country-border';

export function setCountryBorder(m: MLMap, alpha: number, lang: 'ro' | 'en', color = '#ffffff') {
  if (!m.getStyle()) return;
  if (alpha <= 0 && !m.getLayer(BORDER_LINE)) return;
  if (!m.getSource(SRC)) m.addSource(SRC, { type: 'geojson', data: `${import.meta.env.BASE_URL}${COUNTRY_BORDER.url}` });
  if (!m.getLayer(BORDER_LINE)) m.addLayer({ id: BORDER_LINE, type: 'line', source: SRC, filter: ['==', ['get', 'kind'], 'outline'], paint: { 'line-color': color, 'line-width': 1.4, 'line-opacity': 0 } });
  if (!m.getLayer(BORDER_LABEL)) m.addLayer({ id: BORDER_LABEL, type: 'symbol', source: SRC, filter: ['==', ['get', 'kind'], 'label'], layout: { 'text-field': ['get', lang === 'ro' ? 'name_ro' : 'name_en'], 'text-font': ['Noto Sans Regular'], 'text-size': 15, 'text-letter-spacing': 0.12, 'text-allow-overlap': true, 'text-ignore-placement': true }, paint: { 'text-color': color, 'text-halo-color': 'rgba(0,0,0,0.6)', 'text-halo-width': 1.2, 'text-opacity': 0 } });
  m.setLayoutProperty(BORDER_LABEL, 'text-field', ['get', lang === 'ro' ? 'name_ro' : 'name_en']);
  m.setPaintProperty(BORDER_LINE, 'line-opacity', alpha);
  m.setPaintProperty(BORDER_LABEL, 'text-opacity', alpha);
}

export function clearCountryBorder(m: MLMap) {
  if (!m.getStyle()) return;
  for (const id of [BORDER_LABEL, BORDER_LINE]) if (m.getLayer(id)) m.removeLayer(id);
  if (m.getSource(SRC)) m.removeSource(SRC);
}
