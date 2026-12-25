// Puts a theme's own map credit (core/style-credit.ts: CARTO on Voyager) into MapLibre's attribution control, the way
// every layer of ours credits itself: a source that carries the attribution, used by one layer that draws nothing (an
// empty GeoJSON), so the control lists it while the theme is on and drops it when the theme goes.
import type { Map as MLMap } from 'maplibre-gl';
import type { Theme } from '../core/types';
import { mapCreditHtml } from '../core/style-credit';

export const STYLE_CREDIT = 'od-style-credit';
type M = Pick<MLMap, 'getLayer' | 'removeLayer' | 'getSource' | 'removeSource' | 'addSource' | 'addLayer'>;

export function syncStyleCredit(m: M, theme: Pick<Theme, 'credit'>): void {
  const html = mapCreditHtml(theme);
  const had = m.getSource(STYLE_CREDIT) as { attribution?: string } | undefined;
  if (had && had.attribution === html && m.getLayer(STYLE_CREDIT)) return;
  if (m.getLayer(STYLE_CREDIT)) m.removeLayer(STYLE_CREDIT);
  if (had) m.removeSource(STYLE_CREDIT);
  if (!html) return;
  m.addSource(STYLE_CREDIT, { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, attribution: html });
  m.addLayer({ id: STYLE_CREDIT, type: 'circle', source: STYLE_CREDIT, paint: { 'circle-radius': 0, 'circle-opacity': 0 } });
}
